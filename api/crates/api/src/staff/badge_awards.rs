//! Badges by hand (`manage_badges`): checking a pasted list of players, awarding a badge to one or many with a
//! note, taking one from a player with a note, and listing what a player has and how it came.
//!
//! A removed badge stays gone: `player_badge_removals` keeps the pair, and the worker never awards it again
//! (`worker::insert_awards`). Awarding it by hand deletes the pair (lead, 2026-12-07).

use std::collections::HashSet;

use axum::{
    Json,
    extract::{Path, State},
    http::StatusCode,
};
use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use serde_json::json;
use sqlx::PgPool;
use utoipa::ToSchema;

use super::{
    access::Staff,
    log::{self, StaffAction},
};
use crate::{
    app::AppState,
    badges::BadgeArt,
    error::{ApiError, ErrorBody},
    json_body::JsonBody,
    players::{PlayerRef, SteamId64, privileges::Privilege},
};

/// The most players one award names. A list of players from the old site is the largest expected.
const MAX_PLAYERS: usize = 1000;
/// `player_badges.note`'s limit.
const MAX_NOTE_CHARS: usize = 300;

#[derive(Debug, Serialize, Deserialize, ToSchema)]
pub struct AwardCheckRequest {
    /// One player per line: a `SteamID` in any form, or a Steam profile link.
    pub lines: String,
}

#[derive(Debug, Serialize, Deserialize, ToSchema)]
pub struct AwardCheck {
    /// Every non-empty line, in the order given.
    pub lines: Vec<CheckedLine>,
}

#[derive(Debug, Serialize, Deserialize, ToSchema)]
pub struct CheckedLine {
    /// The line as given, trimmed.
    pub text: String,
    pub outcome: LineOutcome,
    /// The player the line names, when SourceJump knows them.
    pub player: Option<PlayerRef>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, ToSchema)]
#[serde(rename_all = "snake_case")]
pub enum LineOutcome {
    /// They get it.
    Award,
    /// They have it already.
    HasIt,
    /// An earlier line named the same player.
    ListedTwice,
    /// A valid `SteamID` of nobody SourceJump has seen.
    Unknown,
    /// A `steamcommunity.com/id/…` link, which needs Steam's Web API to read; SourceJump has no key for it.
    CustomLink,
    /// Not a `SteamID` or a profile link.
    Unreadable,
}

/// What a pasted line names.
enum Line {
    Player(SteamId64),
    CustomLink,
    Unreadable,
}

fn read_line(line: &str) -> Line {
    let path = line
        .trim_start_matches("https://")
        .trim_start_matches("http://")
        .trim_start_matches("www.");
    if let Some(rest) = path.strip_prefix("steamcommunity.com/") {
        let mut parts = rest.split('/');
        return match (parts.next(), parts.next()) {
            (Some("profiles"), Some(id)) => {
                SteamId64::parse_any(id).map_or(Line::Unreadable, Line::Player)
            }
            (Some("id"), Some(_)) => Line::CustomLink,
            _ => Line::Unreadable,
        };
    }
    SteamId64::parse_any(line).map_or(Line::Unreadable, Line::Player)
}

/// Badge name, whether it's retired, locking the row so its holder count can't race a delete.
async fn awardable(conn: &mut sqlx::PgConnection, badge: i64) -> Result<String, ApiError> {
    let row = sqlx::query!(
        r#"SELECT name, retired_at IS NOT NULL AS "retired!" FROM badges WHERE id = $1 FOR SHARE"#,
        badge
    )
    .fetch_optional(conn)
    .await?
    .ok_or(ApiError::NotFound("there is no such badge"))?;
    if row.retired {
        return Err(ApiError::Invalid(
            "it's retired; bring it back to award it".to_owned(),
        ));
    }
    Ok(row.name)
}

/// Who each line names and whether they'd get the badge, before awarding it. Changes nothing.
#[utoipa::path(
    post,
    path = "/v1/staff/badges/{id}/awards/check",
    tag = "staff",
    params(("id" = i64, Path, description = "Badge ID")),
    request_body = AwardCheckRequest,
    responses(
        (status = OK, body = AwardCheck),
        (status = UNAUTHORIZED, description = "Not signed in", body = ErrorBody),
        (status = FORBIDDEN, description = "Needs manage_badges, from SourceJump's pages", body = ErrorBody),
        (status = NOT_FOUND, description = "No such badge", body = ErrorBody),
        (status = UNPROCESSABLE_ENTITY, description = "Retired, or over 1,000 lines", body = ErrorBody),
    ),
)]
pub async fn check_awards(
    State(state): State<AppState>,
    staff: Staff,
    Path(badge): Path<i64>,
    JsonBody(request): JsonBody<AwardCheckRequest>,
) -> Result<Json<AwardCheck>, ApiError> {
    staff.require(Privilege::ManageBadges)?;
    let texts: Vec<&str> = request
        .lines
        .lines()
        .map(str::trim)
        .filter(|line| !line.is_empty())
        .collect();
    if texts.len() > MAX_PLAYERS {
        return Err(ApiError::Invalid(format!(
            "give up to {MAX_PLAYERS} lines at a time"
        )));
    }
    let mut conn = state.db.acquire().await?;
    awardable(&mut conn, badge).await?;
    let read: Vec<Line> = texts.iter().map(|text| read_line(text)).collect();
    let ids: Vec<i64> = read
        .iter()
        .filter_map(|line| match line {
            Line::Player(id) => Some(id.get()),
            _ => None,
        })
        .collect();
    let known = sqlx::query!(
        r#"SELECT p.steamid64, p.name, p.avatar_url, p.country_code,
                  EXISTS (SELECT 1 FROM player_badges h
                          WHERE h.player_steamid64 = p.steamid64 AND h.badge_id = $2) AS "has_it!"
           FROM players p WHERE p.steamid64 = ANY($1)"#,
        &ids,
        badge
    )
    .fetch_all(&mut *conn)
    .await?;
    let mut seen = HashSet::new();
    let lines = texts
        .into_iter()
        .zip(read)
        .map(|(text, line)| {
            let (outcome, player) = match line {
                Line::CustomLink => (LineOutcome::CustomLink, None),
                Line::Unreadable => (LineOutcome::Unreadable, None),
                Line::Player(id) => match known.iter().find(|row| row.steamid64 == id.get()) {
                    None => (LineOutcome::Unknown, None),
                    Some(row) => {
                        let outcome = if !seen.insert(row.steamid64) {
                            LineOutcome::ListedTwice
                        } else if row.has_it {
                            LineOutcome::HasIt
                        } else {
                            LineOutcome::Award
                        };
                        let player = PlayerRef {
                            steamid64: row.steamid64.to_string(),
                            name: row.name.clone(),
                            avatar_url: row.avatar_url.clone(),
                            country_code: row.country_code.clone(),
                        };
                        (outcome, Some(player))
                    }
                },
            };
            CheckedLine {
                text: text.to_owned(),
                outcome,
                player,
            }
        })
        .collect();
    Ok(Json(AwardCheck { lines }))
}

#[derive(Debug, Serialize, Deserialize, ToSchema)]
pub struct AwardRequest {
    /// Players SourceJump knows, by `SteamID64`, up to 1,000. Those who have it already are skipped.
    pub players: Vec<String>,
    /// Why they get it, 1 to 300 characters; kept with each award and in the staff log.
    pub note: String,
}

#[derive(Debug, Serialize, Deserialize, ToSchema)]
pub struct AwardResult {
    /// How many players got it.
    pub awarded: i64,
}

/// Awards a badge by hand, clearing any earlier removal for these players. One staff log entry lists them all.
pub async fn award(
    db: &PgPool,
    actor: Option<SteamId64>,
    badge: i64,
    players: &[SteamId64],
    note: &str,
) -> Result<i64, ApiError> {
    let note = note.trim();
    if note.is_empty() || note.chars().count() > MAX_NOTE_CHARS {
        return Err(ApiError::Invalid(format!(
            "give a note of 1 to {MAX_NOTE_CHARS} characters"
        )));
    }
    if players.is_empty() || players.len() > MAX_PLAYERS {
        return Err(ApiError::Invalid(format!(
            "name 1 to {MAX_PLAYERS} players"
        )));
    }
    let ids: Vec<i64> = players.iter().map(|id| id.get()).collect();
    let mut tx = db.begin().await?;
    let name = awardable(&mut tx, badge).await?;
    let known: i64 = sqlx::query_scalar!(
        r#"SELECT count(DISTINCT steamid64) AS "n!" FROM players WHERE steamid64 = ANY($1)"#,
        &ids
    )
    .fetch_one(&mut *tx)
    .await?;
    if usize::try_from(known).expect("small") != ids.iter().collect::<HashSet<_>>().len() {
        return Err(ApiError::Invalid(
            "some of these players aren't on SourceJump; check the list again".to_owned(),
        ));
    }
    let awarded = sqlx::query!(
        r#"INSERT INTO player_badges (player_steamid64, badge_id, earned_at, awarded_by, note)
           SELECT DISTINCT p, $2::bigint, now(), $3::bigint, $4 FROM unnest($1::bigint[]) AS p
           ON CONFLICT DO NOTHING
           RETURNING player_steamid64, (SELECT name FROM players WHERE steamid64 = player_steamid64) AS "name!""#,
        &ids,
        badge,
        actor.map(SteamId64::get),
        note
    )
    .fetch_all(&mut *tx)
    .await?;
    if awarded.is_empty() {
        return Err(ApiError::Invalid(
            "everyone listed has it already".to_owned(),
        ));
    }
    let given: Vec<i64> = awarded.iter().map(|row| row.player_steamid64).collect();
    sqlx::query!(
        "DELETE FROM player_badge_removals WHERE badge_id = $1 AND player_steamid64 = ANY($2)",
        badge,
        &given
    )
    .execute(&mut *tx)
    .await?;
    log::record(
        &mut tx,
        log::Entry {
            actor,
            action: StaffAction::AwardBadge,
            target: &badge.to_string(),
            reason: Some(note),
            detail: json!({
                "name": name,
                "players": given.iter().map(ToString::to_string).collect::<Vec<_>>(),
                "names": awarded.iter().map(|row| &row.name).collect::<Vec<_>>(),
            }),
        },
    )
    .await?;
    tx.commit().await?;
    Ok(i64::try_from(given.len()).expect("small"))
}

/// Award a badge by hand to one or more players, with a note.
#[utoipa::path(
    post,
    path = "/v1/staff/badges/{id}/awards",
    tag = "staff",
    params(("id" = i64, Path, description = "Badge ID")),
    request_body = AwardRequest,
    responses(
        (status = OK, body = AwardResult),
        (status = UNAUTHORIZED, description = "Not signed in", body = ErrorBody),
        (status = FORBIDDEN, description = "Needs manage_badges, from SourceJump's pages", body = ErrorBody),
        (status = NOT_FOUND, description = "No such badge", body = ErrorBody),
        (status = UNPROCESSABLE_ENTITY, description = "Retired; no note; an unknown player; or everyone has it", body = ErrorBody),
    ),
)]
pub async fn post_awards(
    State(state): State<AppState>,
    staff: Staff,
    Path(badge): Path<i64>,
    JsonBody(request): JsonBody<AwardRequest>,
) -> Result<Json<AwardResult>, ApiError> {
    staff.require(Privilege::ManageBadges)?;
    let players = request
        .players
        .iter()
        .map(|text| {
            SteamId64::parse_any(text)
                .ok_or_else(|| ApiError::Invalid(format!("{text:?} is not a SteamID")))
        })
        .collect::<Result<Vec<_>, _>>()?;
    let awarded = award(
        &state.db,
        Some(staff.steamid64),
        badge,
        &players,
        &request.note,
    )
    .await?;
    Ok(Json(AwardResult { awarded }))
}

#[derive(Debug, Serialize, Deserialize, ToSchema)]
pub struct RemoveBadgeRequest {
    /// Why, 1 to 500 characters; kept in the staff log.
    pub note: String,
}

/// Takes a badge from a player, however it came, and keeps it from being awarded to them again.
pub async fn remove(
    db: &PgPool,
    actor: Option<SteamId64>,
    player: SteamId64,
    badge: i64,
    note: &str,
) -> Result<(), ApiError> {
    let note = log::check_reason(note)?;
    let mut tx = db.begin().await?;
    let removed = sqlx::query!(
        r#"DELETE FROM player_badges pb USING badges b
           WHERE pb.player_steamid64 = $1 AND pb.badge_id = $2 AND b.id = pb.badge_id
           RETURNING b.name, pb.run_id IS NOT NULL AS "by_run!""#,
        player.get(),
        badge
    )
    .fetch_optional(&mut *tx)
    .await?
    .ok_or(ApiError::NotFound("they don't have this badge"))?;
    sqlx::query!(
        "INSERT INTO player_badge_removals (player_steamid64, badge_id, removed_by) VALUES ($1, $2, $3)
         ON CONFLICT (player_steamid64, badge_id) DO UPDATE SET removed_at = now(), removed_by = $3",
        player.get(),
        badge,
        actor.map(SteamId64::get)
    )
    .execute(&mut *tx)
    .await?;
    log::record(
        &mut tx,
        log::Entry {
            actor,
            action: StaffAction::RemoveBadge,
            target: &player.to_string(),
            reason: Some(&note),
            detail: json!({ "badge": badge, "name": removed.name, "by_run": removed.by_run }),
        },
    )
    .await?;
    tx.commit().await?;
    Ok(())
}

/// Take a badge from a player, with a note. Neither runs nor the nightly check give it back; awarding it by
/// hand does.
#[utoipa::path(
    post,
    path = "/v1/staff/players/{player}/badges/{id}/remove",
    tag = "staff",
    params(
        ("player" = String, Path, description = "SteamID in any form"),
        ("id" = i64, Path, description = "Badge ID"),
    ),
    request_body = RemoveBadgeRequest,
    responses(
        (status = NO_CONTENT, description = "Removed"),
        (status = UNAUTHORIZED, description = "Not signed in", body = ErrorBody),
        (status = FORBIDDEN, description = "Needs manage_badges, from SourceJump's pages", body = ErrorBody),
        (status = NOT_FOUND, description = "They don't have it", body = ErrorBody),
        (status = UNPROCESSABLE_ENTITY, description = "Not a SteamID, or no note", body = ErrorBody),
    ),
)]
pub async fn post_remove_badge(
    State(state): State<AppState>,
    staff: Staff,
    Path((player, badge)): Path<(String, i64)>,
    JsonBody(request): JsonBody<RemoveBadgeRequest>,
) -> Result<StatusCode, ApiError> {
    staff.require(Privilege::ManageBadges)?;
    let player = SteamId64::parse_any(&player)
        .ok_or_else(|| ApiError::Invalid(format!("{player:?} is not a SteamID")))?;
    remove(
        &state.db,
        Some(staff.steamid64),
        player,
        badge,
        &request.note,
    )
    .await?;
    Ok(StatusCode::NO_CONTENT)
}

#[derive(Debug, Serialize, Deserialize, ToSchema)]
pub struct HeldBadge {
    pub id: i64,
    pub name: String,
    pub art: BadgeArt,
    pub retired: bool,
    /// When the rule was met, or when staff awarded it.
    pub earned_at: DateTime<Utc>,
    /// The run that earned it; null for one awarded by hand.
    pub run: Option<EarningRun>,
    /// Who awarded it by hand; null for one earned by a run, or awarded from the command line.
    pub awarded_by: Option<PlayerRef>,
    /// The note given with an award by hand.
    pub note: Option<String>,
}

#[derive(Debug, Serialize, Deserialize, ToSchema)]
pub struct EarningRun {
    pub id: i64,
    pub map: String,
}

/// The badges a player has and how each came, for their Manage view. Retired ones included.
#[utoipa::path(
    get,
    path = "/v1/staff/players/{player}/badges",
    tag = "staff",
    params(("player" = String, Path, description = "SteamID in any form")),
    responses(
        (status = OK, body = Vec<HeldBadge>),
        (status = UNAUTHORIZED, description = "Not signed in", body = ErrorBody),
        (status = FORBIDDEN, description = "Needs manage_badges", body = ErrorBody),
        (status = UNPROCESSABLE_ENTITY, description = "Not a SteamID", body = ErrorBody),
    ),
)]
pub async fn list_player_badges(
    State(state): State<AppState>,
    staff: Staff,
    Path(player): Path<String>,
) -> Result<Json<Vec<HeldBadge>>, ApiError> {
    staff.require(Privilege::ManageBadges)?;
    let player = SteamId64::parse_any(&player)
        .ok_or_else(|| ApiError::Invalid(format!("{player:?} is not a SteamID")))?;
    let rows = sqlx::query!(
        r#"SELECT b.id, b.name, b.art, b.image_key, b.retired_at IS NOT NULL AS "retired!", pb.earned_at, pb.note,
                  pb.run_id, m.name AS "map?",
                  a.steamid64::text AS "awarded_by?", a.name AS "awarded_by_name?",
                  a.avatar_url AS awarded_by_avatar, a.country_code AS awarded_by_country
           FROM player_badges pb
           JOIN badges b ON b.id = pb.badge_id
           LEFT JOIN runs r ON r.id = pb.run_id
           LEFT JOIN maps m ON m.id = r.map_id
           LEFT JOIN players a ON a.steamid64 = pb.awarded_by
           WHERE pb.player_steamid64 = $1
           ORDER BY pb.earned_at DESC, b.id"#,
        player.get()
    )
    .fetch_all(&state.db)
    .await?;
    Ok(Json(
        rows.into_iter()
            .map(|row| HeldBadge {
                id: row.id,
                name: row.name,
                art: BadgeArt::stored(&state.storage, row.art, row.image_key.as_deref()),
                retired: row.retired,
                earned_at: row.earned_at,
                run: row
                    .run_id
                    .zip(row.map)
                    .map(|(id, map)| EarningRun { id, map }),
                awarded_by: log::player_ref(
                    row.awarded_by,
                    row.awarded_by_name,
                    row.awarded_by_avatar,
                    row.awarded_by_country,
                ),
                note: row.note,
            })
            .collect(),
    ))
}

#[cfg(test)]
mod tests {
    use serde_json::{Value, json};
    use sqlx::PgPool;

    use super::*;
    use crate::{
        badges::query::tests::{ALICE, GABE, send as send_run, setup},
        staff::{
            badges::tests::{STAFF, call, finish_any_map, logged, make_badge},
            maps::tests::session,
        },
    };

    #[sqlx::test]
    async fn a_pasted_list_is_checked_then_awarded_and_a_removal_sticks(db: PgPool) {
        let key = setup(&db).await;
        send_run(&db, &key, "g1", GABE, "bhop_a", "normal", 0, 30.0, 1).await;
        send_run(&db, &key, "a1", ALICE, "bhop_a", "normal", 0, 31.0, 2).await;
        let token = session(&db, STAFF, &[Privilege::ManageBadges]).await;
        let id = make_badge(&db, &token, "Old site", json!({ "kind": "manual" })).await;

        let lines = [
            GABE.to_string(),
            format!("https://steamcommunity.com/profiles/{ALICE}/"),
            "STEAM_0:0:11101".to_owned(), // gabe again
            "https://steamcommunity.com/id/someone".to_owned(),
            "76561198999999999".to_owned(),
            "gabe".to_owned(),
        ]
        .join("\n");
        let check = format!("/v1/staff/badges/{id}/awards/check");
        let checked: AwardCheck = call(
            &db,
            "POST",
            &check,
            Some(&token),
            Some(json!({ "lines": lines })),
        )
        .await
        .json();
        let outcomes: Vec<LineOutcome> = checked.lines.iter().map(|line| line.outcome).collect();
        assert_eq!(
            outcomes,
            [
                LineOutcome::Award,
                LineOutcome::Award,
                LineOutcome::ListedTwice,
                LineOutcome::CustomLink,
                LineOutcome::Unknown,
                LineOutcome::Unreadable
            ]
        );
        assert_eq!(checked.lines[1].player.as_ref().unwrap().name, "alice");

        let awards = format!("/v1/staff/badges/{id}/awards");
        let no_note = json!({ "players": [GABE.to_string()], "note": " " });
        assert_eq!(
            call(&db, "POST", &awards, Some(&token), Some(no_note))
                .await
                .status,
            422
        );
        let unknown = json!({ "players": ["76561198999999999"], "note": "x" });
        assert_eq!(
            call(&db, "POST", &awards, Some(&token), Some(unknown))
                .await
                .status,
            422
        );
        let both = json!({ "players": [GABE.to_string(), ALICE.to_string()], "note": "Top of the old site." });
        let awarded: AwardResult = call(&db, "POST", &awards, Some(&token), Some(both.clone()))
            .await
            .json();
        assert_eq!(awarded.awarded, 2);
        assert_eq!(
            call(&db, "POST", &awards, Some(&token), Some(both))
                .await
                .status,
            422,
            "both have it"
        );

        // Each player's log shows the award, and their Manage view lists the badge with its note.
        let gabe_log: Value = call(
            &db,
            "GET",
            &format!("/v1/staff/players/{GABE}/log"),
            Some(&session(&db, STAFF, &[Privilege::ManageBans]).await),
            None,
        )
        .await
        .json();
        assert_eq!(gabe_log["entries"][0]["action"], json!("award_badge"));
        let held: Vec<HeldBadge> = call(
            &db,
            "GET",
            &format!("/v1/staff/players/{GABE}/badges"),
            Some(&token),
            None,
        )
        .await
        .json();
        assert_eq!(held[0].note.as_deref(), Some("Top of the old site."));
        assert_eq!(held[0].awarded_by.as_ref().unwrap().steamid64, STAFF);

        // A run-earned badge removed stays removed, through the worker's backfill too.
        let any = make_badge(&db, &token, "Any map", finish_any_map()).await;
        crate::badges::worker::backfill_stale(&db).await.unwrap();
        let remove = format!("/v1/staff/players/{GABE}/badges/{any}/remove");
        assert_eq!(
            call(
                &db,
                "POST",
                &remove,
                Some(&token),
                Some(json!({ "note": "" }))
            )
            .await
            .status,
            422
        );
        assert_eq!(
            call(
                &db,
                "POST",
                &remove,
                Some(&token),
                Some(json!({ "note": "Cheated." }))
            )
            .await
            .status,
            204
        );
        assert_eq!(
            call(
                &db,
                "POST",
                &remove,
                Some(&token),
                Some(json!({ "note": "Again." }))
            )
            .await
            .status,
            404
        );
        sqlx::query("UPDATE badges SET stale_at = now()")
            .execute(&db)
            .await
            .unwrap();
        crate::badges::worker::backfill_stale(&db).await.unwrap();
        crate::badges::worker::check_everything(&db).await.unwrap();
        let has = |db: PgPool| async move {
            sqlx::query_scalar::<_, bool>(
                "SELECT EXISTS (SELECT 1 FROM player_badges WHERE player_steamid64 = $1 AND badge_id = $2)",
            )
            .bind(GABE)
            .bind(any)
            .fetch_one(&db)
            .await
            .unwrap()
        };
        assert!(!has(db.clone()).await);
        // Awarding it by hand gives it back and clears the removal.
        let back = json!({ "players": [GABE.to_string()], "note": "Cleared on appeal." });
        assert_eq!(
            call(
                &db,
                "POST",
                &format!("/v1/staff/badges/{any}/awards"),
                Some(&token),
                Some(back)
            )
            .await
            .status,
            200
        );
        assert!(has(db.clone()).await);
        let removals: i64 = sqlx::query_scalar("SELECT count(*) FROM player_badge_removals")
            .fetch_one(&db)
            .await
            .unwrap();
        assert_eq!(removals, 0);

        let remove_entry = logged(&db)
            .await
            .into_iter()
            .find(|(action, ..)| action == "remove_badge")
            .unwrap();
        assert_eq!(
            remove_entry,
            (
                "remove_badge".to_owned(),
                GABE.to_string(),
                Some("Cheated.".to_owned())
            )
        );
    }
}
