//! Badges on the staff side (`manage_badges`): reading them all with their rules, previewing a rule (its text
//! and who meets it now), creating and editing badges, and retiring, un-retiring or deleting them. Awards by
//! hand are in `badge_awards.rs`, categories in `badge_categories.rs`, map sets in `map_sets.rs`.
//!
//! Badges are staff data, not migrations (lead, 2026-12-07). A change never takes a badge from anyone: a new
//! or edited rule is marked stale (by trigger) and the worker's backfill only adds holders. Retiring hides a
//! badge and stops awards; holders keep it. Only a badge nobody holds can be deleted.

use axum::{
    Json,
    extract::{Path, Query, State},
    http::StatusCode,
};
use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use serde_json::json;
use sqlx::{PgConnection, PgPool};
use utoipa::{IntoParams, ToSchema};

use super::{
    ChangeError,
    access::Staff,
    log::{self, StaffAction},
};
use crate::{
    app::AppState,
    badges::{
        BadgeArt,
        art::{self, ArtChoice, Drawn},
        query::{self, Purpose, Who},
        requirements::{Names, NamesError},
        rule::Rule,
    },
    error::{ApiError, ErrorBody},
    json_body::JsonBody,
    name_search,
    players::{PlayerRef, SteamId64, privileges::Privilege},
    storage::Storage,
};

const MAX_NAME_CHARS: usize = 40;
const MAX_DESCRIPTION_CHARS: usize = 200;
/// How long counting who meets a rule may take before the preview gives up on the count. Counting a rule
/// over every map and player is the slowest case; a preview is asked for as staff edit, so it must be quick.
const COUNT_LIMIT: &str = "3s";

/// Everything the badges page's Manage view needs.
#[derive(Debug, Serialize, Deserialize, ToSchema)]
pub struct StaffBadges {
    /// In the order the badges page shows them.
    pub categories: Vec<BadgeCategory>,
    /// Retired ones included, by category and position.
    pub badges: Vec<StaffBadge>,
    /// The styles a rule can name, in the ruleset's order.
    pub ranked_styles: Vec<RankedStyle>,
    /// The maps the rules name by ID, for showing them in the editor.
    pub maps: Vec<MapRef>,
}

/// A map by ID, as rules name it.
#[derive(Debug, Serialize, Deserialize, ToSchema)]
pub struct MapRef {
    pub id: i64,
    pub name: String,
}

#[derive(Debug, Serialize, Deserialize, ToSchema)]
pub struct BadgeCategory {
    pub id: i64,
    pub name: String,
    /// How many badges are in it, retired ones included; only an empty category can be deleted.
    pub badges: i64,
}

#[derive(Debug, Serialize, Deserialize, ToSchema)]
pub struct RankedStyle {
    pub key: String,
    pub name: String,
}

#[derive(Debug, Serialize, Deserialize, ToSchema)]
pub struct StaffBadge {
    pub id: i64,
    pub name: String,
    pub description: String,
    pub category_id: i64,
    pub rule: Rule,
    /// The rule in words, as players read it.
    pub requirements: String,
    pub art: BadgeArt,
    pub holders: i32,
    /// Set while it's retired.
    pub retired: Option<Retired>,
    /// Whether everyone is still to be checked against it (new, or its rule or maps changed).
    pub checking: bool,
}

#[derive(Debug, Serialize, Deserialize, ToSchema)]
pub struct Retired {
    pub at: DateTime<Utc>,
    /// Null when retired from the command line.
    pub by: Option<PlayerRef>,
}

/// Every badge with its rule, the categories and the ranked styles.
#[utoipa::path(
    get,
    path = "/v1/staff/badges",
    tag = "staff",
    responses(
        (status = OK, body = StaffBadges),
        (status = UNAUTHORIZED, description = "Not signed in", body = ErrorBody),
        (status = FORBIDDEN, description = "Needs manage_badges", body = ErrorBody),
    ),
)]
pub async fn list_staff_badges(
    State(state): State<AppState>,
    staff: Staff,
) -> Result<Json<StaffBadges>, ApiError> {
    staff.require(Privilege::ManageBadges)?;
    let categories = sqlx::query_as!(
        BadgeCategory,
        r#"SELECT c.id, c.name, (SELECT count(*) FROM badges b WHERE b.category_id = c.id) AS "badges!"
           FROM badge_categories c ORDER BY c.position, c.id"#
    )
    .fetch_all(&state.db)
    .await?;
    let rows = sqlx::query!(
        r#"SELECT b.id, b.name, b.description, b.category_id, b.rule, b.art, b.image_key, b.holders, b.retired_at,
                  b.stale_at IS NOT NULL AS "checking!",
                  r.steamid64::text AS "retired_by?", r.name AS "retired_by_name?",
                  r.avatar_url AS retired_by_avatar, r.country_code AS retired_by_country
           FROM badges b
           JOIN badge_categories c ON c.id = b.category_id
           LEFT JOIN players r ON r.steamid64 = b.retired_by
           ORDER BY c.position, c.id, b.position, b.id"#
    )
    .fetch_all(&state.db)
    .await?;
    let rules: Vec<Option<Rule>> = rows
        .iter()
        .map(|row| serde_json::from_value(row.rule.clone()).ok())
        .collect();
    let names = Names::load_all(&state.db, &rules.iter().flatten().collect::<Vec<_>>()).await?;
    let badges: Vec<StaffBadge> = rows
        .into_iter()
        .zip(rules)
        // Rules are checked when saved; one that no longer parses was written by hand, and is logged by the
        // worker. Staff can't edit it here, so it isn't listed.
        .filter_map(|(row, rule)| {
            let rule = rule?;
            Some(StaffBadge {
                id: row.id,
                name: row.name,
                description: row.description,
                category_id: row.category_id,
                requirements: rule.requirements(&names).text,
                rule,
                art: BadgeArt::stored(&state.storage, row.art, row.image_key.as_deref()),
                holders: row.holders,
                retired: row.retired_at.map(|at| Retired {
                    at,
                    by: log::player_ref(
                        row.retired_by,
                        row.retired_by_name,
                        row.retired_by_avatar,
                        row.retired_by_country,
                    ),
                }),
                checking: row.checking,
            })
        })
        .collect();
    let mut map_ids: Vec<i64> = badges
        .iter()
        .flat_map(|badge| badge.rule.references().0)
        .collect();
    map_ids.sort_unstable();
    map_ids.dedup();
    let maps = sqlx::query_as!(
        MapRef,
        "SELECT id, name FROM maps WHERE id = ANY($1) ORDER BY name",
        &map_ids
    )
    .fetch_all(&state.db)
    .await?;
    let ranked_styles = names
        .ranked_styles()
        .iter()
        .map(|(key, name)| RankedStyle {
            key: key.clone(),
            name: name.clone(),
        })
        .collect();
    Ok(Json(StaffBadges {
        categories,
        badges,
        ranked_styles,
        maps,
    }))
}

#[derive(Debug, Deserialize, IntoParams)]
pub struct MapSearch {
    /// Part of a map's name.
    q: String,
}

/// Up to 20 maps whose names contain the search, with their IDs, for picking a map for a rule or a set.
#[utoipa::path(
    get,
    path = "/v1/staff/badges/maps",
    tag = "staff",
    params(MapSearch),
    responses(
        (status = OK, body = Vec<MapRef>),
        (status = UNAUTHORIZED, description = "Not signed in", body = ErrorBody),
        (status = FORBIDDEN, description = "Needs manage_badges", body = ErrorBody),
    ),
)]
pub async fn search_maps(
    State(state): State<AppState>,
    staff: Staff,
    Query(search): Query<MapSearch>,
) -> Result<Json<Vec<MapRef>>, ApiError> {
    staff.require(Privilege::ManageBadges)?;
    let q = search.q.trim();
    if q.is_empty() {
        return Ok(Json(Vec::new()));
    }
    let contains = name_search::contains_pattern(q);
    // "%search%" less its first "%": names starting with the search come first.
    let starts = &contains[1..];
    let maps = sqlx::query_as!(
        MapRef,
        r#"SELECT id, name FROM maps WHERE name ILIKE $1
           ORDER BY name ILIKE $2 DESC, name LIMIT 20"#,
        contains,
        starts
    )
    .fetch_all(&state.db)
    .await?;
    Ok(Json(maps))
}

#[derive(Debug, Serialize, Deserialize, ToSchema)]
pub struct PreviewRequest {
    pub rule: Rule,
}

#[derive(Debug, Serialize, Deserialize, ToSchema)]
pub struct BadgePreview {
    /// The rule in words, as players will read it.
    pub requirements: String,
    /// The maps it names, in its order; empty for a tier range or any map.
    pub maps: Vec<String>,
    /// How many players meet the rule now (banned players left out). Null when counting took too long; the
    /// badge is still awarded to them, in the background.
    pub qualifying: Option<i64>,
}

/// The rule in words and how many players meet it now, for the editor's preview. Awards nothing.
#[utoipa::path(
    post,
    path = "/v1/staff/badges/preview",
    tag = "staff",
    request_body = PreviewRequest,
    responses(
        (status = OK, body = BadgePreview),
        (status = UNAUTHORIZED, description = "Not signed in", body = ErrorBody),
        (status = FORBIDDEN, description = "Needs manage_badges, from SourceJump's pages", body = ErrorBody),
        (status = UNPROCESSABLE_ENTITY, description = "The rule is refused; the error says why", body = ErrorBody),
    ),
)]
pub async fn preview_badge(
    State(state): State<AppState>,
    staff: Staff,
    JsonBody(request): JsonBody<PreviewRequest>,
) -> Result<Json<BadgePreview>, ApiError> {
    staff.require(Privilege::ManageBadges)?;
    let names = checked(&state.db, &request.rule).await?;
    let requirements = request.rule.requirements(&names);
    let qualifying = qualifying(&state.db, &request.rule, &names.ranked_style_keys()).await?;
    Ok(Json(BadgePreview {
        requirements: requirements.text,
        maps: requirements.maps,
        qualifying,
    }))
}

/// Loads what the rule names and checks it, refusing it with the reason staff read under the editor.
async fn checked(db: &PgPool, rule: &Rule) -> Result<Names, ChangeError> {
    let names = Names::load(db, rule).await.map_err(|error| match error {
        NamesError::Missing(why) => ChangeError::Invalid(why),
        NamesError::Database(error) => ChangeError::Database(error),
    })?;
    rule.check(&names.ranked_style_keys())
        .map_err(ChangeError::Invalid)?;
    Ok(names)
}

/// How many players meet `rule` now, or None if counting it takes longer than `COUNT_LIMIT`. Runs the rule's
/// query for everyone (`query.rs`), the one the backfill uses, in a read-only transaction.
async fn qualifying(db: &PgPool, rule: &Rule, ranked: &[String]) -> Result<Option<i64>, ApiError> {
    if *rule == Rule::Manual {
        return Ok(Some(0));
    }
    let mut tx = db.begin().await?;
    sqlx::query("SET TRANSACTION READ ONLY")
        .execute(&mut *tx)
        .await?;
    sqlx::query("SELECT set_config('statement_timeout', $1, true)")
        .bind(COUNT_LIMIT)
        .execute(&mut *tx)
        .await?;
    // Badge 0 doesn't exist, so nobody is left out for holding it already.
    match query::awards(&mut tx, &[(0, rule)], Who::Everyone, Purpose::Award, ranked).await {
        Ok(awards) => Ok(Some(i64::try_from(awards.len()).expect("fits"))),
        // 57014: cancelled by the statement timeout.
        Err(sqlx::Error::Database(error)) if error.code().as_deref() == Some("57014") => Ok(None),
        Err(error) => Err(error.into()),
    }
}

#[derive(Debug, Serialize, Deserialize, ToSchema)]
pub struct BadgeRequest {
    /// 1 to 40 characters, unique.
    pub name: String,
    /// 1 to 200 characters.
    pub description: String,
    pub category_id: i64,
    pub rule: Rule,
    /// Its picture, drawn when it's saved. A badge saved before pictures were drawn may keep its placeholder.
    pub art: ArtChoice,
}

/// A badge as staff sent it, checked.
struct Badge<'a> {
    name: &'a str,
    description: &'a str,
    category: String,
    requirements: String,
}

async fn check_request<'a>(
    conn: &mut PgConnection,
    db: &PgPool,
    request: &'a BadgeRequest,
    id: Option<i64>,
) -> Result<Badge<'a>, ChangeError> {
    let name = request.name.trim();
    let description = request.description.trim();
    if name.is_empty() || name.chars().count() > MAX_NAME_CHARS {
        return Err(ChangeError::Invalid(format!(
            "give it a name of 1 to {MAX_NAME_CHARS} characters"
        )));
    }
    if description.is_empty() || description.chars().count() > MAX_DESCRIPTION_CHARS {
        return Err(ChangeError::Invalid(format!(
            "give it a description of 1 to {MAX_DESCRIPTION_CHARS} characters"
        )));
    }
    let taken = sqlx::query_scalar!(
        r#"SELECT EXISTS (SELECT 1 FROM badges WHERE lower(name) = lower($1) AND id IS DISTINCT FROM $2) AS "taken!""#,
        name,
        id
    )
    .fetch_one(&mut *conn)
    .await?;
    if taken {
        return Err(ChangeError::Invalid(format!(
            "there is already a badge called {name}"
        )));
    }
    let category = sqlx::query_scalar!(
        "SELECT name FROM badge_categories WHERE id = $1",
        request.category_id
    )
    .fetch_optional(&mut *conn)
    .await?
    .ok_or_else(|| ChangeError::Invalid("there is no such category".to_owned()))?;
    let names = checked(db, &request.rule).await?;
    // Holds the sets the rule names until this is saved, so none can be deleted in between (`map_sets.rs`).
    let mut set_ids = request.rule.references().1;
    set_ids.sort_unstable();
    set_ids.dedup();
    let locked = sqlx::query_scalar!(
        "SELECT id FROM map_sets WHERE id = ANY($1) FOR KEY SHARE",
        &set_ids
    )
    .fetch_all(&mut *conn)
    .await?;
    if locked.len() != set_ids.len() {
        return Err(ChangeError::Invalid(
            "a map set it names was just deleted".to_owned(),
        ));
    }
    Ok(Badge {
        name,
        description,
        category,
        requirements: request.rule.requirements(&names).text,
    })
}

#[derive(Debug, Serialize, Deserialize, ToSchema)]
pub struct CreatedBadge {
    pub id: i64,
}

/// Adds a badge, last in its category. Everyone is checked against it in the background.
pub async fn create_badge(
    db: &PgPool,
    storage: &Storage,
    actor: Option<SteamId64>,
    request: &BadgeRequest,
) -> Result<i64, ChangeError> {
    let mut tx = db.begin().await?;
    let badge = check_request(&mut tx, db, request, None).await?;
    // Drawn and stored before the badge is recorded, so a badge never points at a missing file.
    let drawn = draw_art(db, storage, request.art).await?;
    let picture = describe_art(&mut tx, request.art).await?;
    let id = sqlx::query_scalar!(
        r#"INSERT INTO badges (name, description, category_id, position, rule, art, image_key, image_made_from, created_by)
           VALUES ($1, $2, $3,
                   (SELECT coalesce(max(position) + 1, 0) FROM badges WHERE category_id = $3), $4, $5, $6, $7, $8)
           RETURNING id"#,
        badge.name,
        badge.description,
        request.category_id,
        serde_json::to_value(&request.rule).expect("serializes"),
        request.art.to_value(),
        drawn.as_ref().map(|drawn| drawn.key.as_str()),
        drawn.as_ref().map(|drawn| drawn.made_from.as_str()),
        actor.map(SteamId64::get)
    )
    .fetch_one(&mut *tx)
    .await?;
    log::record(
        &mut tx,
        log::Entry {
            actor,
            action: StaffAction::CreateBadge,
            target: &id.to_string(),
            reason: None,
            detail: json!({
                "name": badge.name,
                "category": badge.category,
                "requirements": badge.requirements,
                "picture": picture,
            }),
        },
    )
    .await?;
    tx.commit().await?;
    Ok(id)
}

/// Create a badge. Everyone who meets its rule gets it shortly after, in the background.
#[utoipa::path(
    post,
    path = "/v1/staff/badges",
    tag = "staff",
    request_body = BadgeRequest,
    responses(
        (status = CREATED, body = CreatedBadge),
        (status = UNAUTHORIZED, description = "Not signed in", body = ErrorBody),
        (status = FORBIDDEN, description = "Needs manage_badges, from SourceJump's pages", body = ErrorBody),
        (status = UNPROCESSABLE_ENTITY, description = "A field or the rule is refused; the error says why", body = ErrorBody),
    ),
)]
pub async fn post_badge(
    State(state): State<AppState>,
    staff: Staff,
    JsonBody(request): JsonBody<BadgeRequest>,
) -> Result<(StatusCode, Json<CreatedBadge>), ApiError> {
    staff.require(Privilege::ManageBadges)?;
    let id = create_badge(&state.db, &state.storage, Some(staff.steamid64), &request).await?;
    Ok((StatusCode::CREATED, Json(CreatedBadge { id })))
}

const NO_BADGE: ChangeError = ChangeError::NotFound("there is no such badge");

/// Changes a badge. A changed rule marks it stale (trigger), so new holders are found; nobody loses it.
pub async fn edit_badge(
    db: &PgPool,
    storage: &Storage,
    actor: Option<SteamId64>,
    id: i64,
    request: &BadgeRequest,
) -> Result<(), ChangeError> {
    let mut tx = db.begin().await?;
    let current = sqlx::query!(
        r#"SELECT b.name, b.description, b.category_id, b.rule, b.art, b.image_key, b.image_made_from,
                  c.name AS category
           FROM badges b JOIN badge_categories c ON c.id = b.category_id
           WHERE b.id = $1 FOR UPDATE OF b"#,
        id
    )
    .fetch_optional(&mut *tx)
    .await?
    .ok_or(NO_BADGE)?;
    let badge = check_request(&mut tx, db, request, Some(id)).await?;
    let rule = serde_json::to_value(&request.rule).expect("serializes");
    let art = request.art.to_value();
    let current_art = ArtChoice::stored(current.art);
    let changed: Vec<&str> = [
        ("name", current.name != badge.name),
        ("description", current.description != badge.description),
        ("category", current.category_id != request.category_id),
        ("art", current_art != request.art),
        ("rule", current.rule != rule),
    ]
    .into_iter()
    .filter_map(|(field, changed)| changed.then_some(field))
    .collect();
    if changed.is_empty() {
        return Err(ChangeError::Unchanged);
    }
    let previous_requirements = match serde_json::from_value::<Rule>(current.rule) {
        Ok(rule) => {
            rule.requirements(&Names::load_all(db, &[&rule]).await?)
                .text
        }
        Err(_) => "a rule that no longer reads".to_owned(),
    };
    // Only a new picture is drawn; anything else keeps the file it has.
    let drawn = if current_art == request.art {
        current.image_key.clone().map(|key| Drawn {
            key,
            made_from: current.image_made_from.unwrap_or_default(),
        })
    } else {
        draw_art(db, storage, request.art).await?
    };
    let previous_picture = describe_art(&mut tx, current_art).await?;
    let picture = describe_art(&mut tx, request.art).await?;
    sqlx::query!(
        r#"UPDATE badges SET name = $2, description = $3, rule = $5, art = $6, edited_at = now(), edited_by = $7,
                  image_key = $8, image_made_from = $9,
                  category_id = $4,
                  position = CASE WHEN category_id = $4 THEN position
                             ELSE (SELECT coalesce(max(position) + 1, 0) FROM badges WHERE category_id = $4) END
           WHERE id = $1"#,
        id,
        badge.name,
        badge.description,
        request.category_id,
        rule,
        art,
        actor.map(SteamId64::get),
        drawn.as_ref().map(|drawn| drawn.key.as_str()),
        drawn.as_ref().map(|drawn| drawn.made_from.as_str())
    )
    .execute(&mut *tx)
    .await?;
    log::record(
        &mut tx,
        log::Entry {
            actor,
            action: StaffAction::EditBadge,
            target: &id.to_string(),
            reason: None,
            detail: json!({
                "name": badge.name,
                "changed": changed,
                "before": {
                    "name": current.name,
                    "description": current.description,
                    "category": current.category,
                    "requirements": previous_requirements,
                    "picture": previous_picture,
                },
                "requirements": badge.requirements,
                "picture": picture,
            }),
        },
    )
    .await?;
    tx.commit().await?;
    if let Some(old) = current.image_key
        && drawn.as_ref().is_none_or(|drawn| drawn.key != old)
    {
        art::delete_if_unused(db, storage, &old).await;
    }
    Ok(())
}

/// Draws and stores the picture staff chose; nothing for a placeholder.
async fn draw_art(
    db: &PgPool,
    storage: &Storage,
    choice: ArtChoice,
) -> Result<Option<Drawn>, ChangeError> {
    match choice {
        ArtChoice::Picture(picture) => Ok(Some(art::draw_and_store(db, storage, picture).await?)),
        ArtChoice::Placeholder(_) => Ok(None),
    }
}

/// A badge's picture in words, for the staff log.
async fn describe_art(conn: &mut PgConnection, choice: ArtChoice) -> Result<String, sqlx::Error> {
    Ok(match choice {
        ArtChoice::Picture(picture) => {
            let emblem = sqlx::query_scalar!(
                "SELECT name FROM badge_emblems WHERE id = $1",
                picture.emblem
            )
            .fetch_optional(conn)
            .await?;
            picture.describe(emblem.as_deref().unwrap_or("missing"))
        }
        ArtChoice::Placeholder(placeholder) => format!(
            "placeholder icon ({})",
            serde_json::to_value(placeholder.placeholder)
                .expect("serializes")
                .as_str()
                .unwrap_or("star")
        ),
    })
}

/// Change a badge. A new rule only adds holders: nobody loses the badge.
#[utoipa::path(
    put,
    path = "/v1/staff/badges/{id}",
    tag = "staff",
    params(("id" = i64, Path, description = "Badge ID")),
    request_body = BadgeRequest,
    responses(
        (status = NO_CONTENT, description = "Saved"),
        (status = UNAUTHORIZED, description = "Not signed in", body = ErrorBody),
        (status = FORBIDDEN, description = "Needs manage_badges, from SourceJump's pages", body = ErrorBody),
        (status = NOT_FOUND, description = "No such badge", body = ErrorBody),
        (status = UNPROCESSABLE_ENTITY, description = "A field or the rule is refused, or nothing changed", body = ErrorBody),
    ),
)]
pub async fn put_badge(
    State(state): State<AppState>,
    staff: Staff,
    Path(id): Path<i64>,
    JsonBody(request): JsonBody<BadgeRequest>,
) -> Result<StatusCode, ApiError> {
    staff.require(Privilege::ManageBadges)?;
    edit_badge(
        &state.db,
        &state.storage,
        Some(staff.steamid64),
        id,
        &request,
    )
    .await?;
    Ok(StatusCode::NO_CONTENT)
}

#[derive(Debug, Serialize, Deserialize, ToSchema)]
pub struct RetireRequest {
    /// Optional, up to 500 characters; kept in the staff log.
    pub note: Option<String>,
}

/// Retires or brings back a badge. Bringing one back marks it stale, so the backfill awards what was missed
/// while it was retired (lead, 2026-12-07).
pub async fn set_retired(
    db: &PgPool,
    actor: Option<SteamId64>,
    id: i64,
    retire: bool,
    note: Option<&str>,
) -> Result<(), ChangeError> {
    let mut tx = db.begin().await?;
    let current = sqlx::query!(
        "SELECT name, retired_at IS NOT NULL AS \"retired!\" FROM badges WHERE id = $1 FOR UPDATE",
        id
    )
    .fetch_optional(&mut *tx)
    .await?
    .ok_or(NO_BADGE)?;
    if current.retired == retire {
        return Err(ChangeError::Invalid(
            if retire {
                "it's retired already"
            } else {
                "it isn't retired"
            }
            .to_owned(),
        ));
    }
    sqlx::query!(
        "UPDATE badges SET retired_at = CASE WHEN $2 THEN now() END, retired_by = CASE WHEN $2 THEN $3::bigint END,
                stale_at = CASE WHEN $2 THEN stale_at ELSE now() END
         WHERE id = $1",
        id,
        retire,
        actor.map(SteamId64::get)
    )
    .execute(&mut *tx)
    .await?;
    log::record(
        &mut tx,
        log::Entry {
            actor,
            action: if retire {
                StaffAction::RetireBadge
            } else {
                StaffAction::UnretireBadge
            },
            target: &id.to_string(),
            reason: note,
            detail: json!({ "name": current.name }),
        },
    )
    .await?;
    tx.commit().await?;
    Ok(())
}

/// Retire a badge: it leaves the badges page and is no longer awarded. Holders keep it.
#[utoipa::path(
    post,
    path = "/v1/staff/badges/{id}/retire",
    tag = "staff",
    params(("id" = i64, Path, description = "Badge ID")),
    request_body = RetireRequest,
    responses(
        (status = NO_CONTENT, description = "Retired"),
        (status = UNAUTHORIZED, description = "Not signed in", body = ErrorBody),
        (status = FORBIDDEN, description = "Needs manage_badges, from SourceJump's pages", body = ErrorBody),
        (status = NOT_FOUND, description = "No such badge", body = ErrorBody),
        (status = UNPROCESSABLE_ENTITY, description = "Retired already, or the note is too long", body = ErrorBody),
    ),
)]
pub async fn post_retire_badge(
    State(state): State<AppState>,
    staff: Staff,
    Path(id): Path<i64>,
    JsonBody(request): JsonBody<RetireRequest>,
) -> Result<StatusCode, ApiError> {
    staff.require(Privilege::ManageBadges)?;
    let note = request
        .note
        .as_deref()
        .filter(|note| !note.trim().is_empty())
        .map(log::check_reason)
        .transpose()?;
    set_retired(&state.db, Some(staff.steamid64), id, true, note.as_deref()).await?;
    Ok(StatusCode::NO_CONTENT)
}

/// Bring a retired badge back. It shows on the badges page again, and players who met it meanwhile get it.
#[utoipa::path(
    post,
    path = "/v1/staff/badges/{id}/unretire",
    tag = "staff",
    params(("id" = i64, Path, description = "Badge ID")),
    responses(
        (status = NO_CONTENT, description = "Back"),
        (status = UNAUTHORIZED, description = "Not signed in", body = ErrorBody),
        (status = FORBIDDEN, description = "Needs manage_badges, from SourceJump's pages", body = ErrorBody),
        (status = NOT_FOUND, description = "No such badge", body = ErrorBody),
        (status = UNPROCESSABLE_ENTITY, description = "It isn't retired", body = ErrorBody),
    ),
)]
pub async fn post_unretire_badge(
    State(state): State<AppState>,
    staff: Staff,
    Path(id): Path<i64>,
) -> Result<StatusCode, ApiError> {
    staff.require(Privilege::ManageBadges)?;
    set_retired(&state.db, Some(staff.steamid64), id, false, None).await?;
    Ok(StatusCode::NO_CONTENT)
}

/// Deletes a badge nobody holds (lead, 2026-12-07: retire, don't delete, unless nobody has it).
pub async fn delete_badge(db: &PgPool, actor: Option<SteamId64>, id: i64) -> Result<(), ApiError> {
    let mut tx = db.begin().await?;
    let current = sqlx::query!(
        "SELECT name, rule, holders FROM badges WHERE id = $1 FOR UPDATE",
        id
    )
    .fetch_optional(&mut *tx)
    .await?
    .ok_or(ApiError::NotFound("there is no such badge"))?;
    // Hand awards lock the badge row too (`badge_awards.rs`). A worker award racing this waits on the row,
    // then fails on the missing badge and is retried with an index rebuilt without it.
    if current.holders > 0 {
        return Err(ApiError::Conflict(
            "players have this badge; retire it instead",
        ));
    }
    let requirements = match serde_json::from_value::<Rule>(current.rule) {
        Ok(rule) => {
            rule.requirements(&Names::load_all(db, &[&rule]).await?)
                .text
        }
        Err(_) => "a rule that no longer reads".to_owned(),
    };
    sqlx::query!("DELETE FROM badges WHERE id = $1", id)
        .execute(&mut *tx)
        .await?;
    log::record(
        &mut tx,
        log::Entry {
            actor,
            action: StaffAction::DeleteBadge,
            target: &id.to_string(),
            reason: None,
            detail: json!({ "name": current.name, "requirements": requirements }),
        },
    )
    .await?;
    tx.commit().await?;
    Ok(())
}

/// Delete a badge nobody has. One that players have can only be retired.
#[utoipa::path(
    delete,
    path = "/v1/staff/badges/{id}",
    tag = "staff",
    params(("id" = i64, Path, description = "Badge ID")),
    responses(
        (status = NO_CONTENT, description = "Deleted"),
        (status = UNAUTHORIZED, description = "Not signed in", body = ErrorBody),
        (status = FORBIDDEN, description = "Needs manage_badges, from SourceJump's pages", body = ErrorBody),
        (status = NOT_FOUND, description = "No such badge", body = ErrorBody),
        (status = CONFLICT, description = "Players have it", body = ErrorBody),
    ),
)]
pub async fn delete_badge_route(
    State(state): State<AppState>,
    staff: Staff,
    Path(id): Path<i64>,
) -> Result<StatusCode, ApiError> {
    staff.require(Privilege::ManageBadges)?;
    delete_badge(&state.db, Some(staff.steamid64), id).await?;
    Ok(StatusCode::NO_CONTENT)
}

#[cfg(test)]
pub(crate) mod tests {
    use axum::{body::Body, http::Request};
    use serde_json::{Value, json};
    use sqlx::PgPool;

    use super::*;
    use crate::{
        auth::sessions,
        badges::query::tests::{ALICE, GABE, send as send_run, setup},
        staff::maps::tests::session,
        test_client::{self, TestResponse},
    };

    pub(crate) const STAFF: &str = "76561197960287940";

    /// A request from our own pages with `token`'s session.
    pub(crate) async fn call(
        db: &PgPool,
        method: &str,
        path: &str,
        token: Option<&str>,
        body: Option<Value>,
    ) -> TestResponse {
        let mut request = Request::builder()
            .method(method)
            .uri(path)
            .header("origin", "https://sourcejump.test")
            .header("content-type", "application/json");
        if let Some(token) = token {
            request = request.header("cookie", format!("{}={token}", sessions::COOKIE));
        }
        let request = request
            .body(body.map_or_else(Body::empty, |b| Body::from(b.to_string())))
            .unwrap();
        test_client::send(db, request).await
    }

    /// The staff log's actions, oldest first.
    pub(crate) async fn logged(db: &PgPool) -> Vec<(String, String, Option<String>)> {
        sqlx::query_as("SELECT action, target, reason FROM staff_log ORDER BY id")
            .fetch_all(db)
            .await
            .unwrap()
    }

    pub(crate) fn finish_any_map() -> Value {
        json!({ "kind": "finish", "maps": { "kind": "any" }, "style": { "kind": "any" },
                "track": { "kind": "main" }, "goal": { "kind": "one", "under_ms": null } })
    }

    /// A category and a badge in it, made through the routes; returns the badge's ID.
    pub(crate) async fn make_badge(db: &PgPool, token: &str, name: &str, rule: Value) -> i64 {
        let category = call(
            db,
            "POST",
            "/v1/staff/badge-categories",
            Some(token),
            Some(json!({ "name": format!("{name} category") })),
        )
        .await;
        assert_eq!(category.status, 201, "{:?}", category.body);
        let category: Value = category.json();
        let body = json!({ "name": name, "description": "Test.", "category_id": category["id"],
                           "rule": rule, "art": { "placeholder": "trophy" } });
        let made = call(db, "POST", "/v1/staff/badges", Some(token), Some(body)).await;
        assert_eq!(made.status, 201, "{:?}", made.body);
        made.json::<Value>()["id"].as_i64().unwrap()
    }

    #[sqlx::test]
    async fn every_badge_route_needs_manage_badges(db: PgPool) {
        let maps = session(&db, STAFF, &[Privilege::ManageMaps]).await;
        let routes = [
            ("GET", "/v1/staff/badges"),
            ("POST", "/v1/staff/badges"),
            ("POST", "/v1/staff/badges/preview"),
            ("GET", "/v1/staff/badges/maps?q=a"),
            ("PUT", "/v1/staff/badges/1"),
            ("DELETE", "/v1/staff/badges/1"),
            ("POST", "/v1/staff/badges/1/retire"),
            ("POST", "/v1/staff/badges/1/unretire"),
            ("POST", "/v1/staff/badges/1/awards/check"),
            ("POST", "/v1/staff/badges/1/awards"),
            ("GET", "/v1/staff/players/76561197960287930/badges"),
            (
                "POST",
                "/v1/staff/players/76561197960287930/badges/1/remove",
            ),
            ("POST", "/v1/staff/badge-categories"),
            ("PUT", "/v1/staff/badge-categories/order"),
            ("PUT", "/v1/staff/badge-categories/1"),
            ("DELETE", "/v1/staff/badge-categories/1"),
            ("GET", "/v1/staff/map-sets"),
            ("POST", "/v1/staff/map-sets"),
            ("PUT", "/v1/staff/map-sets/1"),
            ("DELETE", "/v1/staff/map-sets/1"),
        ];
        // Bodies that would be accepted, so only the privilege can refuse them.
        let body = json!({ "name": "x", "description": "x", "category_id": 1, "rule": { "kind": "manual" },
                           "art": {}, "note": "x", "lines": "", "players": [], "categories": [], "maps": [] });
        for (method, path) in routes {
            let refused = call(&db, method, path, Some(&maps), Some(body.clone())).await;
            assert_eq!(refused.status, 403, "{method} {path}");
            let signed_out = call(&db, method, path, None, Some(body.clone())).await;
            assert_eq!(signed_out.status, 401, "{method} {path}");
        }
        assert_eq!(logged(&db).await.len(), 0);
    }

    #[sqlx::test]
    async fn staff_preview_create_edit_retire_and_delete_badges(db: PgPool) {
        let key = setup(&db).await;
        send_run(&db, &key, "g1", GABE, "bhop_a", "normal", 0, 30.0, 1).await;
        send_run(&db, &key, "a1", ALICE, "bhop_b", "sw", 0, 40.0, 2).await;
        let token = session(&db, STAFF, &[Privilege::ManageBadges]).await;

        // The preview says the rule in words and counts who meets it.
        let preview = call(
            &db,
            "POST",
            "/v1/staff/badges/preview",
            Some(&token),
            Some(json!({ "rule": finish_any_map() })),
        )
        .await;
        assert_eq!(preview.status, 200, "{:?}", preview.body);
        let preview: BadgePreview = preview.json();
        assert_eq!(preview.requirements, "Finish any map on any style");
        assert_eq!(preview.qualifying, Some(2));
        // A refused rule answers with the reason, in the check's words.
        let refused = json!({ "rule": { "kind": "finish", "maps": { "kind": "any" }, "style": { "kind": "any" },
            "track": { "kind": "main" }, "goal": { "kind": "all", "under_ms": null } } });
        let refused = call(
            &db,
            "POST",
            "/v1/staff/badges/preview",
            Some(&token),
            Some(refused),
        )
        .await;
        assert_eq!(refused.status, 422);
        assert!(
            String::from_utf8_lossy(&refused.body).contains("needs a map, a set or a tier range")
        );

        let id = make_badge(&db, &token, "Any map", finish_any_map()).await;
        let listed: StaffBadges = call(&db, "GET", "/v1/staff/badges", Some(&token), None)
            .await
            .json();
        assert_eq!(listed.badges.len(), 1);
        assert!(
            listed.badges[0].checking,
            "a new badge waits for its backfill"
        );
        assert_eq!(listed.ranked_styles.len(), 3);
        // The name is taken whatever its case.
        let category = listed.badges[0].category_id;
        let taken = json!({ "name": "ANY MAP", "description": "x", "category_id": category,
                            "rule": { "kind": "manual" }, "art": {} });
        assert_eq!(
            call(&db, "POST", "/v1/staff/badges", Some(&token), Some(taken))
                .await
                .status,
            422
        );

        let edit = json!({ "name": "Any map", "description": "Any map at all.", "category_id": category,
                           "rule": finish_any_map(), "art": { "placeholder": "trophy" } });
        let path = format!("/v1/staff/badges/{id}");
        assert_eq!(
            call(&db, "PUT", &path, Some(&token), Some(edit.clone()))
                .await
                .status,
            204
        );
        assert_eq!(
            call(&db, "PUT", &path, Some(&token), Some(edit))
                .await
                .status,
            422,
            "unchanged"
        );

        // A manual award, then retire: it leaves the public list, can't be awarded, and can't be deleted.
        let award = json!({ "players": [GABE.to_string()], "note": "For testing." });
        let awards = format!("/v1/staff/badges/{id}/awards");
        assert_eq!(
            call(&db, "POST", &awards, Some(&token), Some(award.clone()))
                .await
                .status,
            200
        );
        let retire = format!("/v1/staff/badges/{id}/retire");
        let note = json!({ "note": "Replaced." });
        assert_eq!(
            call(&db, "POST", &retire, Some(&token), Some(note.clone()))
                .await
                .status,
            204
        );
        assert_eq!(
            call(&db, "POST", &retire, Some(&token), Some(note))
                .await
                .status,
            422
        );
        let public: Value = call(&db, "GET", "/v1/badges", None, None).await.json();
        assert_eq!(public["categories"], json!([]));
        assert_eq!(
            call(&db, "POST", &awards, Some(&token), Some(award))
                .await
                .status,
            422
        );
        assert_eq!(
            call(&db, "DELETE", &path, Some(&token), None).await.status,
            409
        );
        sqlx::query("UPDATE badges SET stale_at = NULL")
            .execute(&db)
            .await
            .unwrap();
        let unretire = format!("/v1/staff/badges/{id}/unretire");
        assert_eq!(
            call(&db, "POST", &unretire, Some(&token), None)
                .await
                .status,
            204
        );
        let stale: bool = sqlx::query_scalar("SELECT stale_at IS NOT NULL FROM badges")
            .fetch_one(&db)
            .await
            .unwrap();
        assert!(stale, "un-retiring backfills what was missed");

        // Nobody holding it, it can be deleted.
        let remove = format!("/v1/staff/players/{GABE}/badges/{id}/remove");
        let why = json!({ "note": "Testing removal." });
        assert_eq!(
            call(&db, "POST", &remove, Some(&token), Some(why))
                .await
                .status,
            204
        );
        assert_eq!(
            call(&db, "DELETE", &path, Some(&token), None).await.status,
            204
        );

        let actions: Vec<String> = logged(&db).await.into_iter().map(|(a, ..)| a).collect();
        assert_eq!(
            actions,
            [
                "create_badge_category",
                "create_badge",
                "edit_badge",
                "award_badge",
                "retire_badge",
                "unretire_badge",
                "remove_badge",
                "delete_badge"
            ]
        );
        let edit: Value =
            sqlx::query_scalar("SELECT detail FROM staff_log WHERE action = 'edit_badge'")
                .fetch_one(&db)
                .await
                .unwrap();
        assert_eq!(edit["changed"], json!(["description"]));
        assert_eq!(edit["before"]["description"], json!("Test."));
    }
}
