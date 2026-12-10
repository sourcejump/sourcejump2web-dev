//! `GET /v1/badges/collectors`: players by how many badges they earned by runs (`badge_collectors`, kept by
//! triggers), most first. Staff awards don't count, so nobody climbs it by hand (lead, 2026-12-09). Players
//! banned from records are left out, as on the boards. Equal counts share a place.

use axum::{
    Json,
    extract::{Query, State},
};
use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use utoipa::{IntoParams, ToSchema};

use super::{BadgeArt, activity::BadgeRef};
use crate::{
    app::AppState,
    auth::sessions::SignedIn,
    error::{ApiError, ErrorBody},
    players::PlayerRef,
};

/// Players per page, as the players list pages.
const PAGE: i64 = 50;

#[derive(Debug, Serialize, Deserialize, ToSchema)]
pub struct Collectors {
    pub players: Vec<Collector>,
    /// Pass as `cursor` for the next page. None at the end.
    pub next_cursor: Option<String>,
    /// Everyone on the board.
    pub total: i64,
    /// The signed-in viewer's own place, when they have earned a badge.
    pub viewer: Option<Collector>,
}

#[derive(Debug, Serialize, Deserialize, ToSchema)]
pub struct Collector {
    /// 1 for the most; equal counts share a place.
    pub place: i64,
    pub player: PlayerRef,
    /// Badges earned by runs.
    pub earned: i32,
    /// The last of them they earned.
    pub latest: Option<LatestBadge>,
}

#[derive(Debug, Serialize, Deserialize, ToSchema)]
pub struct LatestBadge {
    pub badge: BadgeRef,
    pub earned_at: DateTime<Utc>,
}

#[derive(Debug, Deserialize, IntoParams)]
pub struct CollectorsQuery {
    /// A `next_cursor` from an earlier page.
    pub cursor: Option<String>,
}

/// Players by badges earned by runs, most first.
#[utoipa::path(
    get,
    path = "/v1/badges/collectors",
    tag = "badges",
    params(CollectorsQuery),
    responses(
        (status = OK, body = Collectors),
        (status = UNPROCESSABLE_ENTITY, description = "Not a valid cursor", body = ErrorBody),
    ),
)]
pub async fn collectors(
    State(state): State<AppState>,
    viewer: Option<SignedIn>,
    Query(query): Query<CollectorsQuery>,
) -> Result<Json<Collectors>, ApiError> {
    // The cursor is how many were shown: a board like this is read from the top and rarely far down.
    let offset = match query.cursor.as_deref() {
        None => 0,
        Some(cursor) => cursor
            .parse::<i64>()
            .ok()
            .filter(|n| *n >= 0)
            .ok_or_else(|| ApiError::Invalid("that isn't a collectors cursor".to_owned()))?,
    };
    let mut rows = sqlx::query!(
        r#"WITH board AS (
               SELECT c.player_steamid64, c.earned FROM badge_collectors c
               WHERE c.earned > 0
                 AND NOT EXISTS (SELECT 1 FROM records_bans r WHERE r.player_steamid64 = c.player_steamid64)),
           page AS (
               SELECT b.player_steamid64, b.earned,
                      1 + (SELECT count(*) FROM board above WHERE above.earned > b.earned) AS place,
                      (SELECT count(*) FROM board) AS total
               FROM board b
               ORDER BY b.earned DESC, b.player_steamid64
               OFFSET $1 LIMIT $2)
           SELECT pg.earned, pg.place AS "place!", pg.total AS "total!",
                  p.steamid64, p.name, p.avatar_url, p.country_code,
                  l.badge_id AS "latest_id?", l.name AS "latest_name?", l.art AS "latest_art?",
                  l.image_key AS latest_image_key, l.earned_at AS "latest_at?"
           FROM page pg
           JOIN players p ON p.steamid64 = pg.player_steamid64
           LEFT JOIN LATERAL (
               SELECT h.badge_id, bd.name, bd.art, bd.image_key, h.earned_at
               FROM player_badges h JOIN badges bd ON bd.id = h.badge_id
               WHERE h.player_steamid64 = pg.player_steamid64 AND h.awarded_by IS NULL
               ORDER BY h.earned_at DESC LIMIT 1) l ON true
           ORDER BY pg.earned DESC, pg.player_steamid64"#,
        offset,
        PAGE + 1
    )
    .fetch_all(&state.db)
    .await?;
    let next_cursor = (i64::try_from(rows.len()) == Ok(PAGE + 1)).then(|| {
        rows.pop();
        (offset + PAGE).to_string()
    });
    let total = match rows.first() {
        Some(row) => row.total,
        None => {
            sqlx::query_scalar!(r#"SELECT count(*) AS "n!" FROM badge_collectors WHERE earned > 0"#)
                .fetch_one(&state.db)
                .await?
        }
    };

    let viewer = match viewer {
        Some(me) => viewer_place(&state, me.steamid64.get()).await?,
        None => None,
    };

    Ok(Json(Collectors {
        players: rows
            .into_iter()
            .map(|row| Collector {
                place: row.place,
                player: PlayerRef {
                    steamid64: row.steamid64.to_string(),
                    name: row.name,
                    avatar_url: row.avatar_url,
                    country_code: row.country_code,
                },
                earned: row.earned,
                latest: match (
                    row.latest_id,
                    row.latest_name,
                    row.latest_art,
                    row.latest_at,
                ) {
                    (Some(id), Some(name), Some(art), Some(earned_at)) => Some(LatestBadge {
                        badge: BadgeRef {
                            id,
                            name,
                            art: BadgeArt::stored(
                                &state.storage,
                                art,
                                row.latest_image_key.as_deref(),
                            ),
                        },
                        earned_at,
                    }),
                    _ => None,
                },
            })
            .collect(),
        next_cursor,
        total,
        viewer,
    }))
}

/// The signed-in viewer's place, when they have earned a badge by a run. Shown as a line of text, without their
/// latest badge.
async fn viewer_place(state: &AppState, player: i64) -> Result<Option<Collector>, sqlx::Error> {
    Ok(sqlx::query!(
            r#"SELECT c.earned, p.steamid64, p.name, p.avatar_url, p.country_code,
                      1 + (SELECT count(*) FROM badge_collectors above
                           WHERE above.earned > c.earned
                             AND NOT EXISTS (SELECT 1 FROM records_bans r
                                             WHERE r.player_steamid64 = above.player_steamid64)) AS "place!"
               FROM badge_collectors c JOIN players p ON p.steamid64 = c.player_steamid64
               WHERE c.player_steamid64 = $1 AND c.earned > 0"#,
            player
        )
        .fetch_optional(&state.db)
        .await?
        .map(|row| Collector {
            place: row.place,
            player: PlayerRef {
                steamid64: row.steamid64.to_string(),
                name: row.name,
                avatar_url: row.avatar_url,
                country_code: row.country_code,
            },
            earned: row.earned,
            latest: None,
        }))
}
