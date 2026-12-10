//! A player's badges on their profile, in the order they chose, with how each was earned; and the route the
//! owner saves that order with. Retired badges stay here: their holders keep them.

use std::collections::HashMap;

use axum::{
    Json,
    extract::{Path, State},
    http::{HeaderMap, StatusCode},
};
use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use sqlx::PgPool;
use utoipa::ToSchema;

use super::{BadgeArt, requirements::style_names};
use crate::{
    app::AppState,
    auth::sessions::{SignedIn, require_same_origin},
    error::{ApiError, ErrorBody},
    json_body::JsonBody,
    players::{PlayerRef, SteamId64},
};

/// The most badges one order lists. Far above what anyone holds; it bounds the request.
const MAX_ORDER: usize = 1000;

#[derive(Debug, Serialize, Deserialize, ToSchema)]
pub struct ProfileBadges {
    /// In the player's order: the ones they placed first, then the rest by when they were earned.
    pub badges: Vec<ProfileBadge>,
}

#[derive(Debug, Serialize, Deserialize, ToSchema)]
pub struct ProfileBadge {
    pub id: i64,
    pub name: String,
    pub description: String,
    pub art: BadgeArt,
    /// No longer awarded; it stays on its holders' profiles.
    pub retired: bool,
    pub earned: Earning,
}

/// How a player came to have a badge: the run that met its rule, or an award by staff.
#[derive(Debug, Clone, Serialize, Deserialize, ToSchema)]
pub struct Earning {
    /// When the rule was met (the earning run's finish), or when staff awarded it.
    pub earned_at: DateTime<Utc>,
    pub run: Option<BadgeRun>,
    pub awarded_by: Option<PlayerRef>,
    /// The note staff gave with an award.
    pub note: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, ToSchema)]
pub struct BadgeRun {
    pub id: i64,
    pub map: String,
    /// The style's name.
    pub style: String,
    /// Seconds.
    pub time: f64,
}

/// A player's badges, in their order, each with how it was earned.
#[utoipa::path(
    get,
    path = "/v1/players/{player}/badges",
    tag = "badges",
    params(("player" = String, Path, description = "SteamID64, SteamID2 or SteamID3")),
    responses(
        (status = OK, body = ProfileBadges),
        (status = NOT_FOUND, description = "SourceJump has no such player", body = ErrorBody),
        (status = UNPROCESSABLE_ENTITY, description = "Not a SteamID", body = ErrorBody),
    ),
)]
pub async fn player_badges(
    State(state): State<AppState>,
    Path(player): Path<String>,
) -> Result<Json<ProfileBadges>, ApiError> {
    let player = SteamId64::parse_any(&player)
        .ok_or_else(|| ApiError::Invalid(format!("{player:?} is not a SteamID")))?;
    let known = sqlx::query_scalar!(
        r#"SELECT EXISTS (SELECT 1 FROM players WHERE steamid64 = $1) AS "known!""#,
        player.get()
    )
    .fetch_one(&state.db)
    .await?;
    if !known {
        return Err(ApiError::NotFound("SourceJump has no such player"));
    }
    let badges = held(&state, player.get(), None).await?;
    Ok(Json(ProfileBadges { badges }))
}

/// `player`'s badges in their order, or only `badge` if given.
pub async fn held(
    state: &AppState,
    player: i64,
    badge: Option<i64>,
) -> Result<Vec<ProfileBadge>, sqlx::Error> {
    let styles: HashMap<String, String> = style_names(&state.db).await?;
    let rows = sqlx::query!(
        r#"SELECT b.id, b.name, b.description, b.art, b.image_key, b.retired_at IS NOT NULL AS "retired!",
                  h.earned_at, h.note, r.id AS "run_id?", r.style AS "style?", r.time AS "time?",
                  m.name AS "map?", a.steamid64::text AS awarded_by, a.name AS "awarded_by_name?",
                  a.avatar_url AS awarded_by_avatar, a.country_code AS awarded_by_country
           FROM player_badges h
           JOIN badges b ON b.id = h.badge_id
           LEFT JOIN runs r ON r.id = h.run_id
           LEFT JOIN maps m ON m.id = r.map_id
           LEFT JOIN players a ON a.steamid64 = h.awarded_by
           WHERE h.player_steamid64 = $1 AND ($2::bigint IS NULL OR h.badge_id = $2)
           ORDER BY h.position NULLS LAST, h.earned_at, b.id"#,
        player,
        badge
    )
    .fetch_all(&state.db)
    .await?;
    Ok(rows
        .into_iter()
        .map(|row| {
            let run = match (row.run_id, row.style, row.time, row.map) {
                (Some(id), Some(style), Some(time), Some(map)) => Some(BadgeRun {
                    id,
                    map,
                    style: styles.get(&style).cloned().unwrap_or(style),
                    time,
                }),
                _ => None,
            };
            ProfileBadge {
                id: row.id,
                name: row.name,
                description: row.description,
                art: BadgeArt::stored(&state.storage, row.art, row.image_key.as_deref()),
                retired: row.retired,
                earned: Earning {
                    earned_at: row.earned_at,
                    run,
                    awarded_by: PlayerRef::joined(
                        row.awarded_by,
                        row.awarded_by_name,
                        row.awarded_by_avatar,
                        row.awarded_by_country,
                    ),
                    note: row.note,
                },
            }
        })
        .collect())
}

#[derive(Debug, Serialize, Deserialize, ToSchema)]
#[serde(deny_unknown_fields)]
pub struct BadgeOrder {
    /// Badges in the order to show them. Held badges left out follow, by when they were earned.
    pub badge_ids: Vec<i64>,
}

/// Saves the order of the signed-in player's own badges. Only ever their own: there's no player in the path
/// to get wrong.
#[utoipa::path(
    put,
    path = "/v1/me/badges/order",
    tag = "badges",
    request_body = BadgeOrder,
    responses(
        (status = NO_CONTENT, description = "Saved"),
        (status = UNAUTHORIZED, description = "Not signed in", body = ErrorBody),
        (status = FORBIDDEN, description = "Not from SourceJump's pages", body = ErrorBody),
        (status = UNPROCESSABLE_ENTITY, description = "A badge they don't hold, one listed twice, or too many", body = ErrorBody),
    ),
)]
pub async fn put_badge_order(
    State(state): State<AppState>,
    headers: HeaderMap,
    me: SignedIn,
    JsonBody(order): JsonBody<BadgeOrder>,
) -> Result<StatusCode, ApiError> {
    require_same_origin(&headers, &state.public_url)?;
    save_order(&state.db, me.steamid64.get(), &order.badge_ids).await?;
    Ok(StatusCode::NO_CONTENT)
}

async fn save_order(db: &PgPool, player: i64, ids: &[i64]) -> Result<(), ApiError> {
    if ids.len() > MAX_ORDER {
        return Err(ApiError::Invalid(format!(
            "at most {MAX_ORDER} badges can be ordered"
        )));
    }
    let mut unique = ids.to_vec();
    unique.sort_unstable();
    unique.dedup();
    if unique.len() != ids.len() {
        return Err(ApiError::Invalid("a badge is listed twice".to_owned()));
    }
    let mut tx = db.begin().await?;
    // Locks the player's badges, so an award or removal landing now waits rather than half-applies.
    let held: Vec<i64> = sqlx::query_scalar!(
        "SELECT badge_id FROM player_badges WHERE player_steamid64 = $1 FOR UPDATE",
        player
    )
    .fetch_all(&mut *tx)
    .await?;
    if let Some(missing) = ids.iter().find(|id| !held.contains(id)) {
        return Err(ApiError::Invalid(format!(
            "you don't have badge {missing}; reload to see your badges as they are now"
        )));
    }
    sqlx::query!(
        "UPDATE player_badges SET position = NULL WHERE player_steamid64 = $1",
        player
    )
    .execute(&mut *tx)
    .await?;
    sqlx::query!(
        "UPDATE player_badges h SET position = o.position::smallint
         FROM unnest($2::bigint[]) WITH ORDINALITY AS o(id, position)
         WHERE h.player_steamid64 = $1 AND h.badge_id = o.id",
        player,
        ids
    )
    .execute(&mut *tx)
    .await?;
    tx.commit().await?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use axum::{body::Body, http::Request};
    use sqlx::PgPool;

    use crate::{
        auth::sessions,
        badges::query::tests::{ALICE, GABE, send, setup},
        players::SteamId64,
        test_client,
    };

    async fn badge(db: &PgPool, name: &str, retired: bool) -> i64 {
        let category: i64 = sqlx::query_scalar(
            "INSERT INTO badge_categories (name) VALUES ('Test')
             ON CONFLICT (name) DO UPDATE SET name = excluded.name RETURNING id",
        )
        .fetch_one(db)
        .await
        .unwrap();
        sqlx::query_scalar(
            "INSERT INTO badges (name, description, category_id, rule, art, retired_at)
             VALUES ($1, 'd', $2, '{\"kind\": \"manual\"}', '{}', CASE WHEN $3 THEN now() END) RETURNING id",
        )
        .bind(name)
        .bind(category)
        .bind(retired)
        .fetch_one(db)
        .await
        .unwrap()
    }

    async fn give(db: &PgPool, player: i64, badge: i64, days_ago: i32) {
        sqlx::query(
            "INSERT INTO player_badges (player_steamid64, badge_id, earned_at, awarded_by, note)
             VALUES ($1, $2, now() - make_interval(days => $3), $1, 'n')",
        )
        .bind(player)
        .bind(badge)
        .bind(days_ago)
        .execute(db)
        .await
        .unwrap();
    }

    async fn order(db: &PgPool, player: i64) -> Vec<String> {
        let shown = test_client::get(db, &format!("/v1/players/{player}/badges")).await;
        assert_eq!(shown.status, 200);
        let body: serde_json::Value = shown.json();
        body["badges"]
            .as_array()
            .unwrap()
            .iter()
            .map(|b| b["name"].as_str().unwrap().to_owned())
            .collect()
    }

    async fn token(db: &PgPool, player: i64) -> String {
        sessions::create(db, SteamId64::parse_any(&player.to_string()).unwrap())
            .await
            .unwrap()
    }

    /// PUTs an order with `token`'s session, from our own pages unless `origin` is false.
    async fn put(db: &PgPool, token: Option<&str>, ids: &[i64], origin: bool) -> u16 {
        let mut request =
            Request::put("/v1/me/badges/order").header("content-type", "application/json");
        if origin {
            request = request.header("origin", "https://sourcejump.test");
        }
        if let Some(token) = token {
            request = request.header("cookie", format!("{}={token}", sessions::COOKIE));
        }
        let body = serde_json::json!({ "badge_ids": ids }).to_string();
        test_client::send(db, request.body(Body::from(body)).unwrap())
            .await
            .status
    }

    #[sqlx::test]
    async fn the_owner_orders_their_own_badges_and_nobody_else_can(db: PgPool) {
        let key = setup(&db).await;
        send(&db, &key, "1", GABE, "bhop_a", "normal", 0, 30.0, 1).await;
        send(&db, &key, "2", ALICE, "bhop_a", "normal", 0, 31.0, 2).await;
        let first = badge(&db, "first", false).await;
        let second = badge(&db, "second", false).await;
        let old = badge(&db, "old", true).await;
        give(&db, GABE, first, 3).await;
        give(&db, GABE, second, 2).await;
        give(&db, GABE, old, 1).await;
        give(&db, ALICE, first, 1).await;
        // Unordered: by when earned. Retired badges stay on the profile.
        assert_eq!(order(&db, GABE).await, ["first", "second", "old"]);

        let gabe = token(&db, GABE).await;
        let alice = token(&db, ALICE).await;
        assert_eq!(put(&db, Some(&gabe), &[old, first], true).await, 204);
        assert_eq!(order(&db, GABE).await, ["old", "first", "second"]);

        // Signed out, from another site, or naming a badge they don't hold: refused, and nothing changes.
        assert_eq!(put(&db, None, &[first], true).await, 401);
        assert_eq!(put(&db, Some(&gabe), &[first], false).await, 403);
        assert_eq!(put(&db, Some(&alice), &[second, first], true).await, 422);
        assert_eq!(put(&db, Some(&gabe), &[first, first], true).await, 422);
        assert_eq!(order(&db, GABE).await, ["old", "first", "second"]);
        // Alice's order touches only hers.
        assert_eq!(put(&db, Some(&alice), &[first], true).await, 204);
        assert_eq!(order(&db, GABE).await, ["old", "first", "second"]);
        // An empty order goes back to by-date.
        assert_eq!(put(&db, Some(&gabe), &[], true).await, 204);
        assert_eq!(order(&db, GABE).await, ["first", "second", "old"]);
        assert_eq!(
            test_client::get(&db, "/v1/players/76561197960287999/badges")
                .await
                .status,
            404
        );
    }
}
