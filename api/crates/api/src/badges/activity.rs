//! `GET /v1/badges/activity`: badges earned site-wide, newest first, a page at a time; a map's Badges view reads
//! the same list for its own badges (`map.rs`). Players banned from records are left out, as on the boards.

use axum::{
    Json,
    extract::{Query, State},
};
use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use utoipa::{IntoParams, ToSchema};

use super::BadgeArt;
use crate::{
    app::AppState,
    error::{ApiError, ErrorBody},
    players::PlayerRef,
};

/// Earnings per page, as the map boards page their runs.
const PAGE: i64 = 20;

#[derive(Debug, Serialize, Deserialize, ToSchema)]
pub struct BadgeActivity {
    /// Newest first.
    pub earned: Vec<BadgeEarning>,
    /// Pass as `cursor` for older ones. None at the end.
    pub next_cursor: Option<String>,
}

#[derive(Debug, Serialize, Deserialize, ToSchema)]
pub struct BadgeEarning {
    pub player: PlayerRef,
    pub badge: BadgeRef,
    pub earned_at: DateTime<Utc>,
}

/// A badge named in a list: enough to show it and open its dialog.
#[derive(Debug, Serialize, Deserialize, ToSchema)]
pub struct BadgeRef {
    pub id: i64,
    pub name: String,
    pub art: BadgeArt,
}

#[derive(Debug, Deserialize, IntoParams)]
pub struct ActivityQuery {
    /// A `next_cursor` from an earlier page.
    pub cursor: Option<String>,
}

/// Badges earned lately, site-wide.
#[utoipa::path(
    get,
    path = "/v1/badges/activity",
    tag = "badges",
    params(ActivityQuery),
    responses(
        (status = OK, body = BadgeActivity),
        (status = UNPROCESSABLE_ENTITY, description = "Not a valid cursor", body = ErrorBody),
    ),
)]
pub async fn badge_activity(
    State(state): State<AppState>,
    Query(query): Query<ActivityQuery>,
) -> Result<Json<BadgeActivity>, ApiError> {
    Ok(Json(activity_page(&state, None, &query).await?))
}

/// A page of earnings of `badges` (every badge when none), newest first.
pub async fn activity_page(
    state: &AppState,
    badges: Option<&[i64]>,
    query: &ActivityQuery,
) -> Result<BadgeActivity, ApiError> {
    // The cursor is the last earning shown: when, who, which badge. Earnings are ordered by all three, so a page
    // never repeats or skips one, however many share a moment (backfills award many at once).
    let after = query.cursor.as_deref().map(parse_cursor).transpose()?;
    let mut rows = sqlx::query!(
        r#"SELECT p.steamid64, p.name, p.avatar_url, p.country_code,
                  b.id AS badge_id, b.name AS badge_name, b.art, b.image_key, h.earned_at
           FROM player_badges h
           JOIN players p ON p.steamid64 = h.player_steamid64
           JOIN badges b ON b.id = h.badge_id
           WHERE ($1::bigint[] IS NULL OR h.badge_id = ANY($1))
             AND ($2::timestamptz IS NULL
                  OR (h.earned_at, h.player_steamid64, h.badge_id) < ($2, $3::bigint, $4::bigint))
             AND NOT EXISTS (SELECT 1 FROM records_bans r WHERE r.player_steamid64 = h.player_steamid64)
           ORDER BY h.earned_at DESC, h.player_steamid64 DESC, h.badge_id DESC
           LIMIT $5"#,
        badges,
        after.as_ref().map(|c| c.earned_at),
        after.as_ref().map(|c| c.player),
        after.as_ref().map(|c| c.badge),
        PAGE + 1
    )
    .fetch_all(&state.db)
    .await?;
    let next_cursor = if i64::try_from(rows.len()) == Ok(PAGE + 1) {
        rows.pop();
        rows.last().map(|row| {
            format!(
                "{}.{}.{}",
                row.earned_at.timestamp_micros(),
                row.steamid64,
                row.badge_id
            )
        })
    } else {
        None
    };

    Ok(BadgeActivity {
        earned: rows
            .into_iter()
            .map(|row| BadgeEarning {
                player: PlayerRef {
                    steamid64: row.steamid64.to_string(),
                    name: row.name,
                    avatar_url: row.avatar_url,
                    country_code: row.country_code,
                },
                badge: BadgeRef {
                    id: row.badge_id,
                    name: row.badge_name,
                    art: BadgeArt::stored(&state.storage, row.art, row.image_key.as_deref()),
                },
                earned_at: row.earned_at,
            })
            .collect(),
        next_cursor,
    })
}

struct Cursor {
    earned_at: DateTime<Utc>,
    player: i64,
    badge: i64,
}

fn parse_cursor(cursor: &str) -> Result<Cursor, ApiError> {
    let invalid = || ApiError::Invalid("that isn't a badge activity cursor".to_owned());
    let mut parts = cursor.split('.').map(str::parse::<i64>);
    let (Some(Ok(micros)), Some(Ok(player)), Some(Ok(badge)), None) =
        (parts.next(), parts.next(), parts.next(), parts.next())
    else {
        return Err(invalid());
    };
    Ok(Cursor {
        earned_at: DateTime::from_timestamp_micros(micros).ok_or_else(invalid)?,
        player,
        badge,
    })
}
