//! `GET /v1/maps/{map}/badges`: the badges whose rules name a map, directly or through a set, for the row on its
//! page and its Badges view. Rules over a tier range or any map aren't listed: they'd be on every page.
//! `GET /v1/maps/{map}/badges/activity`: who earned those badges lately (`activity.rs`).

use axum::{
    Json,
    extract::{Path, Query, State},
};
use serde::{Deserialize, Serialize};
use sqlx::PgPool;
use utoipa::ToSchema;

use super::{
    activity::{ActivityQuery, BadgeActivity, activity_page},
    list::{BadgeSummary, Shown, players_with_runs, standings},
};
use crate::{
    app::AppState,
    auth::sessions::SignedIn,
    error::{ApiError, ErrorBody},
};

#[derive(Debug, Serialize, Deserialize, ToSchema)]
pub struct MapBadges {
    /// In the badges page's order.
    pub badges: Vec<BadgeSummary>,
    /// Players with a 2.0 run, which each badge's `holders` is a share of.
    pub players: i32,
}

/// A map's badges, with the signed-in viewer's standing.
#[utoipa::path(
    get,
    path = "/v1/maps/{map}/badges",
    tag = "badges",
    params(("map" = String, Path)),
    responses(
        (status = OK, body = MapBadges),
        (status = NOT_FOUND, description = "No such map", body = ErrorBody),
    ),
)]
pub async fn map_badges(
    State(state): State<AppState>,
    viewer: Option<SignedIn>,
    Path(map): Path<String>,
) -> Result<Json<MapBadges>, ApiError> {
    let shown = badges_of(&state.db, &map).await?;
    let standings = match viewer {
        Some(me) => Some(standings(&state.db, &shown, me.steamid64.get()).await?),
        None => None,
    };
    Ok(Json(MapBadges {
        badges: shown
            .badges
            .iter()
            .map(|badge| badge.summary(&state, standings.as_ref()))
            .collect(),
        players: players_with_runs(&state.db).await?,
    }))
}

/// Who earned the map's badges lately, newest first, for its Badges view.
#[utoipa::path(
    get,
    path = "/v1/maps/{map}/badges/activity",
    tag = "badges",
    params(("map" = String, Path), ActivityQuery),
    responses(
        (status = OK, body = BadgeActivity),
        (status = NOT_FOUND, description = "No such map", body = ErrorBody),
        (status = UNPROCESSABLE_ENTITY, description = "Not a valid cursor", body = ErrorBody),
    ),
)]
pub async fn map_badge_activity(
    State(state): State<AppState>,
    Path(map): Path<String>,
    Query(query): Query<ActivityQuery>,
) -> Result<Json<BadgeActivity>, ApiError> {
    let ids: Vec<i64> = badges_of(&state.db, &map)
        .await?
        .badges
        .iter()
        .map(|b| b.id)
        .collect();
    Ok(Json(activity_page(&state, Some(&ids), &query).await?))
}

/// The badges still awarded whose rules name the map, itself or through a set it's in.
async fn badges_of(db: &PgPool, map: &str) -> Result<Shown, ApiError> {
    let map_id = sqlx::query_scalar!("SELECT id FROM maps WHERE name = $1", map)
        .fetch_optional(db)
        .await?
        .ok_or(ApiError::NotFound("there is no such map"))?;
    let set_ids = sqlx::query_scalar!("SELECT set_id FROM map_set_maps WHERE map_id = $1", map_id)
        .fetch_all(db)
        .await?;
    let mut shown = Shown::load(db, None).await?;
    shown.badges.retain(|badge| {
        let (maps, sets) = badge.rule.references();
        maps.contains(&map_id) || sets.iter().any(|id| set_ids.contains(id))
    });
    Ok(shown)
}
