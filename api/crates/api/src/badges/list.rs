//! `GET /v1/badges`: every badge still awarded, by category, with its requirements in words and, for a
//! signed-in viewer, where they stand on each. Also the badge rows and progress the other badge pages share.

use std::collections::HashMap;

use axum::{Json, extract::State};
use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use serde_json::Value;
use sqlx::PgPool;
use utoipa::ToSchema;

use super::{
    BadgeArt,
    progress::{Progress, progress},
    requirements::{Names, Requirements},
    rule::Rule,
};
use crate::{
    app::AppState,
    auth::sessions::SignedIn,
    error::{ApiError, ErrorBody},
};

#[derive(Debug, Serialize, Deserialize, ToSchema)]
pub struct BadgeList {
    /// In the order staff set; categories with no badge on the page are left out.
    pub categories: Vec<BadgeCategoryList>,
    /// Players with a 2.0 run, which rarity is a share of. Counted by the daily check
    /// (`badge_worker.players`); 0 before the first.
    pub players: i32,
    /// True when the list carries the signed-in viewer's standing on each badge.
    pub signed_in: bool,
}

#[derive(Debug, Serialize, Deserialize, ToSchema)]
pub struct BadgeCategoryList {
    pub id: i64,
    pub name: String,
    pub badges: Vec<BadgeSummary>,
}

#[derive(Debug, Serialize, Deserialize, ToSchema)]
pub struct BadgeSummary {
    pub id: i64,
    pub name: String,
    pub description: String,
    /// What earns it, in words, made from its rule.
    pub requirements: String,
    /// The maps its rule names, in its order; empty for rules over a tier range or any map.
    pub maps: Vec<String>,
    pub art: BadgeArt,
    /// How many players have it.
    pub holders: i32,
    /// The signed-in viewer's standing; none when signed out.
    pub viewer: Option<BadgeStanding>,
}

/// Where a player stands on a badge.
#[derive(Debug, Clone, Serialize, Deserialize, ToSchema)]
pub struct BadgeStanding {
    /// When they earned it; none if they haven't.
    pub earned_at: Option<DateTime<Utc>>,
    /// Maps, boards, styles or parts done towards `total`, from the same query that awards it. 0 of 0 for
    /// badges awarded by staff.
    pub done: u32,
    pub total: u32,
}

/// Every badge that can still be earned, by category. Retired badges aren't listed; their holders keep them.
#[utoipa::path(
    get,
    path = "/v1/badges",
    tag = "badges",
    responses(
        (status = OK, body = BadgeList),
        (status = INTERNAL_SERVER_ERROR, body = ErrorBody),
    ),
)]
pub async fn list_badges(
    State(state): State<AppState>,
    viewer: Option<SignedIn>,
) -> Result<Json<BadgeList>, ApiError> {
    let shown = Shown::load(&state.db, None).await?;
    let standings = match viewer {
        Some(me) => Some(standings(&state.db, &shown, me.steamid64.get()).await?),
        None => None,
    };
    let mut categories: Vec<BadgeCategoryList> = Vec::new();
    for badge in shown.badges {
        let summary = badge.summary(&state, standings.as_ref());
        match categories.last_mut() {
            Some(category) if category.id == badge.category_id => category.badges.push(summary),
            _ => categories.push(BadgeCategoryList {
                id: badge.category_id,
                name: badge.category,
                badges: vec![summary],
            }),
        }
    }
    Ok(Json(BadgeList {
        categories,
        players: players_with_runs(&state.db).await?,
        signed_in: standings.is_some(),
    }))
}

/// A badge as the badge pages read it, with its rule parsed and put in words.
pub struct ShownBadge {
    pub id: i64,
    pub name: String,
    pub description: String,
    pub category_id: i64,
    pub category: String,
    pub rule: Rule,
    pub requirements: Requirements,
    pub art: Value,
    pub image_key: Option<String>,
    pub holders: i32,
    pub retired: bool,
}

/// Badges and the names their rules need.
pub struct Shown {
    pub badges: Vec<ShownBadge>,
    pub names: Names,
}

impl Shown {
    /// Badges still awarded in page order, or the one badge `id` (retired or not). A rule that no longer
    /// parses is never awarded (`worker::load_rules` logs it), so it isn't shown either.
    pub async fn load(db: &PgPool, id: Option<i64>) -> Result<Self, sqlx::Error> {
        let rows = sqlx::query!(
            r#"SELECT b.id, b.name, b.description, b.rule, b.art, b.image_key, b.holders,
                      b.retired_at IS NOT NULL AS "retired!", c.id AS category_id, c.name AS category
               FROM badges b JOIN badge_categories c ON c.id = b.category_id
               WHERE CASE WHEN $1::bigint IS NULL THEN b.retired_at IS NULL ELSE b.id = $1 END
               ORDER BY c.position, c.id, b.position, b.id"#,
            id
        )
        .fetch_all(db)
        .await?;
        let parsed: Vec<_> = rows
            .into_iter()
            .filter_map(|row| Some((serde_json::from_value::<Rule>(row.rule.clone()).ok()?, row)))
            .collect();
        let names =
            Names::load_all(db, &parsed.iter().map(|(rule, _)| rule).collect::<Vec<_>>()).await?;
        let badges = parsed
            .into_iter()
            .map(|(rule, row)| ShownBadge {
                requirements: rule.requirements(&names),
                rule,
                id: row.id,
                name: row.name,
                description: row.description,
                category_id: row.category_id,
                category: row.category,
                art: row.art,
                image_key: row.image_key,
                holders: row.holders,
                retired: row.retired,
            })
            .collect();
        Ok(Self { badges, names })
    }
}

impl ShownBadge {
    pub fn art(&self, state: &AppState) -> BadgeArt {
        BadgeArt::stored(&state.storage, self.art.clone(), self.image_key.as_deref())
    }

    pub fn summary(
        &self,
        state: &AppState,
        standings: Option<&HashMap<i64, BadgeStanding>>,
    ) -> BadgeSummary {
        BadgeSummary {
            id: self.id,
            name: self.name.clone(),
            description: self.description.clone(),
            requirements: self.requirements.text.clone(),
            maps: self.requirements.maps.clone(),
            art: self.art(state),
            holders: self.holders,
            viewer: standings.map(|s| s.get(&self.id).cloned().unwrap_or(BadgeStanding::NONE)),
        }
    }
}

impl BadgeStanding {
    const NONE: Self = Self {
        earned_at: None,
        done: 0,
        total: 0,
    };
}

/// A player's standing on each of `shown`'s badges: what they hold, and their progress on the rest.
pub async fn standings(
    db: &PgPool,
    shown: &Shown,
    player: i64,
) -> Result<HashMap<i64, BadgeStanding>, sqlx::Error> {
    let ids: Vec<i64> = shown.badges.iter().map(|b| b.id).collect();
    let held: HashMap<i64, DateTime<Utc>> = sqlx::query!(
        "SELECT badge_id, earned_at FROM player_badges WHERE player_steamid64 = $1 AND badge_id = ANY($2)",
        player,
        &ids
    )
    .fetch_all(db)
    .await?
    .into_iter()
    .map(|row| (row.badge_id, row.earned_at))
    .collect();
    // Progress only for badges still to earn: a held badge shows when it was earned instead.
    let open: Vec<(i64, &Rule)> = shown
        .badges
        .iter()
        .filter(|b| !held.contains_key(&b.id))
        .map(|b| (b.id, &b.rule))
        .collect();
    let found = progress(db, &open, player, &shown.names.ranked_style_keys()).await?;
    Ok(shown
        .badges
        .iter()
        .map(|badge| {
            let p = found.get(&badge.id);
            let standing = BadgeStanding {
                earned_at: held.get(&badge.id).copied(),
                done: p.map_or(0, |p| p.done),
                total: p.map_or(0, |p| p.total),
            };
            (badge.id, standing)
        })
        .collect())
}

/// One player's full progress on one badge, for its dialog.
pub async fn progress_of(
    db: &PgPool,
    badge: &ShownBadge,
    names: &Names,
    player: i64,
) -> Result<Option<Progress>, sqlx::Error> {
    let mut found = progress(
        db,
        &[(badge.id, &badge.rule)],
        player,
        &names.ranked_style_keys(),
    )
    .await?;
    Ok(found.remove(&badge.id))
}

/// Players with a 2.0 run, as the daily check last counted them (`badge_worker.players`).
pub async fn players_with_runs(db: &PgPool) -> Result<i32, sqlx::Error> {
    sqlx::query_scalar!("SELECT players FROM badge_worker")
        .fetch_one(db)
        .await
}
