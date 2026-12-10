//! Map sets (`manage_badges`): named lists of maps a badge's rule can be about ("Old school"). Listing them,
//! making one, changing its name, description and maps, and deleting one no badge names. Adding or removing a
//! map marks the badges over the set stale (trigger in migration 0059), so new holders are found; nobody loses
//! a badge (lead, 2026-12-07).

use std::collections::BTreeSet;

use axum::{
    Json,
    extract::{Path, State},
    http::StatusCode,
};
use serde::{Deserialize, Serialize};
use serde_json::json;
use sqlx::{PgConnection, PgPool};
use utoipa::ToSchema;

use super::{
    access::Staff,
    log::{self, StaffAction},
};
use crate::{
    app::AppState,
    error::{ApiError, ErrorBody},
    json_body::JsonBody,
    players::{SteamId64, privileges::Privilege},
};

const MAX_NAME_CHARS: usize = 60;
const MAX_DESCRIPTION_CHARS: usize = 300;
/// Far above any set staff would keep; it bounds one request.
const MAX_MAPS: usize = 2000;

#[derive(Debug, Serialize, Deserialize, ToSchema)]
pub struct MapSet {
    pub id: i64,
    pub name: String,
    pub description: Option<String>,
    /// Map names, alphabetical.
    pub maps: Vec<String>,
    /// The badges whose rules name it, by name.
    pub badges: Vec<String>,
}

/// Every map set with its maps and the badges about it.
#[utoipa::path(
    get,
    path = "/v1/staff/map-sets",
    tag = "staff",
    responses(
        (status = OK, body = Vec<MapSet>),
        (status = UNAUTHORIZED, description = "Not signed in", body = ErrorBody),
        (status = FORBIDDEN, description = "Needs manage_badges", body = ErrorBody),
    ),
)]
pub async fn list_map_sets(
    State(state): State<AppState>,
    staff: Staff,
) -> Result<Json<Vec<MapSet>>, ApiError> {
    staff.require(Privilege::ManageBadges)?;
    let sets = sqlx::query_as!(
        MapSet,
        r#"SELECT s.id, s.name, s.description,
                  coalesce((SELECT array_agg(m.name ORDER BY m.name) FROM map_set_maps sm
                            JOIN maps m ON m.id = sm.map_id WHERE sm.set_id = s.id), '{}') AS "maps!",
                  coalesce((SELECT array_agg(b.name ORDER BY b.name) FROM badges b
                            WHERE jsonb_path_exists(b.rule, '$.** ? (@.kind == "set" && @.set_id == $set)',
                                                    jsonb_build_object('set', s.id))), '{}') AS "badges!"
           FROM map_sets s ORDER BY lower(s.name)"#
    )
    .fetch_all(&state.db)
    .await?;
    Ok(Json(sets))
}

#[derive(Debug, Serialize, Deserialize, ToSchema)]
pub struct NewMapSetRequest {
    /// 1 to 60 characters, unique.
    pub name: String,
    /// Up to 300 characters; null or blank for none.
    pub description: Option<String>,
    /// Map names.
    pub maps: Vec<String>,
}

#[derive(Debug, Serialize, Deserialize, ToSchema)]
pub struct MapSetChange {
    /// 1 to 60 characters, unique.
    pub name: String,
    /// Up to 300 characters; null or blank for none.
    pub description: Option<String>,
    /// Map names to add. Ones already in the set are skipped.
    #[serde(default)]
    pub add: Vec<String>,
    /// Map names to take out. Ones not in the set are skipped.
    #[serde(default)]
    pub remove: Vec<String>,
}

#[derive(Debug, Serialize, Deserialize, ToSchema)]
pub struct CreatedMapSet {
    pub id: i64,
}

/// The name and description, trimmed and checked, and the name not taken by another set.
async fn check_fields<'a>(
    conn: &mut PgConnection,
    name: &'a str,
    description: Option<&'a str>,
    id: Option<i64>,
) -> Result<(&'a str, Option<&'a str>), ApiError> {
    let name = name.trim();
    let description = description.map(str::trim).filter(|text| !text.is_empty());
    if name.is_empty() || name.chars().count() > MAX_NAME_CHARS {
        return Err(ApiError::Invalid(format!(
            "give it a name of 1 to {MAX_NAME_CHARS} characters"
        )));
    }
    if description.is_some_and(|text| text.chars().count() > MAX_DESCRIPTION_CHARS) {
        return Err(ApiError::Invalid(format!(
            "the description is at most {MAX_DESCRIPTION_CHARS} characters"
        )));
    }
    let taken = sqlx::query_scalar!(
        r#"SELECT EXISTS (SELECT 1 FROM map_sets WHERE lower(name) = lower($1) AND id IS DISTINCT FROM $2) AS "taken!""#,
        name,
        id
    )
    .fetch_one(conn)
    .await?;
    if taken {
        return Err(ApiError::Invalid(format!(
            "there is already a map set called {name}"
        )));
    }
    Ok((name, description))
}

/// The IDs of these maps by name, refusing a name SourceJump doesn't know.
async fn map_ids(
    conn: &mut PgConnection,
    names: &[String],
) -> Result<Vec<(i64, String)>, ApiError> {
    if names.len() > MAX_MAPS {
        return Err(ApiError::Invalid(format!(
            "a set holds up to {MAX_MAPS} maps"
        )));
    }
    let names: Vec<String> = names
        .iter()
        .map(|name| name.trim().to_owned())
        .collect::<BTreeSet<_>>()
        .into_iter()
        .collect();
    let found: Vec<(i64, String)> = sqlx::query!(
        "SELECT id, name FROM maps WHERE name = ANY($1) ORDER BY name",
        &names
    )
    .fetch_all(conn)
    .await?
    .into_iter()
    .map(|row| (row.id, row.name))
    .collect();
    if let Some(missing) = names
        .iter()
        .find(|name| !found.iter().any(|(_, found)| found == *name))
    {
        return Err(ApiError::Invalid(format!("there is no map {missing}")));
    }
    Ok(found)
}

pub async fn create_map_set(
    db: &PgPool,
    actor: Option<SteamId64>,
    request: &NewMapSetRequest,
) -> Result<i64, ApiError> {
    let mut tx = db.begin().await?;
    let (name, description) =
        check_fields(&mut tx, &request.name, request.description.as_deref(), None).await?;
    let maps = map_ids(&mut tx, &request.maps).await?;
    let id = sqlx::query_scalar!(
        "INSERT INTO map_sets (name, description, created_by) VALUES ($1, $2, $3) RETURNING id",
        name,
        description,
        actor.map(SteamId64::get)
    )
    .fetch_one(&mut *tx)
    .await?;
    let ids: Vec<i64> = maps.iter().map(|(id, _)| *id).collect();
    sqlx::query!(
        "INSERT INTO map_set_maps (set_id, map_id) SELECT $1, unnest($2::bigint[])",
        id,
        &ids
    )
    .execute(&mut *tx)
    .await?;
    log::record(
        &mut tx,
        log::Entry {
            actor,
            action: StaffAction::CreateMapSet,
            target: &id.to_string(),
            reason: None,
            detail: json!({
                "name": name,
                "maps": maps.iter().map(|(_, name)| name).collect::<Vec<_>>(),
            }),
        },
    )
    .await?;
    tx.commit().await?;
    Ok(id)
}

/// Make a map set.
#[utoipa::path(
    post,
    path = "/v1/staff/map-sets",
    tag = "staff",
    request_body = NewMapSetRequest,
    responses(
        (status = CREATED, body = CreatedMapSet),
        (status = UNAUTHORIZED, description = "Not signed in", body = ErrorBody),
        (status = FORBIDDEN, description = "Needs manage_badges, from SourceJump's pages", body = ErrorBody),
        (status = UNPROCESSABLE_ENTITY, description = "A field is refused, or a map is unknown", body = ErrorBody),
    ),
)]
pub async fn post_map_set(
    State(state): State<AppState>,
    staff: Staff,
    JsonBody(request): JsonBody<NewMapSetRequest>,
) -> Result<(StatusCode, Json<CreatedMapSet>), ApiError> {
    staff.require(Privilege::ManageBadges)?;
    let id = create_map_set(&state.db, Some(staff.steamid64), &request).await?;
    Ok((StatusCode::CREATED, Json(CreatedMapSet { id })))
}

/// Renames a set, changes its description, and adds and removes maps, as one change. Taking adds and removes
/// rather than the whole list means two staff editing the same set at once both keep their changes.
pub async fn change_map_set(
    db: &PgPool,
    actor: Option<SteamId64>,
    id: i64,
    change: &MapSetChange,
) -> Result<(), ApiError> {
    let mut tx = db.begin().await?;
    let current = sqlx::query!(
        "SELECT name, description FROM map_sets WHERE id = $1 FOR UPDATE",
        id
    )
    .fetch_optional(&mut *tx)
    .await?
    .ok_or(ApiError::NotFound("there is no such map set"))?;
    let (name, description) = check_fields(
        &mut tx,
        &change.name,
        change.description.as_deref(),
        Some(id),
    )
    .await?;
    let add = map_ids(&mut tx, &change.add).await?;
    let remove = map_ids(&mut tx, &change.remove).await?;
    let add_ids: Vec<i64> = add.iter().map(|(id, _)| *id).collect();
    let remove_ids: Vec<i64> = remove.iter().map(|(id, _)| *id).collect();
    let added = sqlx::query_scalar!(
        r#"INSERT INTO map_set_maps (set_id, map_id) SELECT $1, unnest($2::bigint[])
           ON CONFLICT DO NOTHING
           RETURNING (SELECT name FROM maps WHERE id = map_id) AS "name!""#,
        id,
        &add_ids
    )
    .fetch_all(&mut *tx)
    .await?;
    let removed = sqlx::query_scalar!(
        r#"DELETE FROM map_set_maps WHERE set_id = $1 AND map_id = ANY($2)
           RETURNING (SELECT name FROM maps WHERE id = map_id) AS "name!""#,
        id,
        &remove_ids
    )
    .fetch_all(&mut *tx)
    .await?;
    let renamed = name != current.name;
    let described = description != current.description.as_deref();
    if !renamed && !described && added.is_empty() && removed.is_empty() {
        return Err(ApiError::Invalid("nothing changed".to_owned()));
    }
    if renamed || described {
        sqlx::query!(
            "UPDATE map_sets SET name = $2, description = $3, edited_at = now(), edited_by = $4 WHERE id = $1",
            id,
            name,
            description,
            actor.map(SteamId64::get)
        )
        .execute(&mut *tx)
        .await?;
    } else {
        sqlx::query!(
            "UPDATE map_sets SET edited_at = now(), edited_by = $2 WHERE id = $1",
            id,
            actor.map(SteamId64::get)
        )
        .execute(&mut *tx)
        .await?;
    }
    let mut detail = json!({
        "name": name,
        "added": added,
        "removed": removed,
        "description_changed": described,
    });
    if renamed {
        detail["previous_name"] = json!(current.name);
    }
    log::record(
        &mut tx,
        log::Entry {
            actor,
            action: StaffAction::EditMapSet,
            target: &id.to_string(),
            reason: None,
            detail,
        },
    )
    .await?;
    tx.commit().await?;
    Ok(())
}

/// Change a map set: its name, description, and maps added or taken out. Badges about the set are checked
/// again for new holders; nobody loses one.
#[utoipa::path(
    put,
    path = "/v1/staff/map-sets/{id}",
    tag = "staff",
    params(("id" = i64, Path, description = "Map set ID")),
    request_body = MapSetChange,
    responses(
        (status = NO_CONTENT, description = "Changed"),
        (status = UNAUTHORIZED, description = "Not signed in", body = ErrorBody),
        (status = FORBIDDEN, description = "Needs manage_badges, from SourceJump's pages", body = ErrorBody),
        (status = NOT_FOUND, description = "No such map set", body = ErrorBody),
        (status = UNPROCESSABLE_ENTITY, description = "A field is refused, a map is unknown, or nothing changed", body = ErrorBody),
    ),
)]
pub async fn put_map_set(
    State(state): State<AppState>,
    staff: Staff,
    Path(id): Path<i64>,
    JsonBody(change): JsonBody<MapSetChange>,
) -> Result<StatusCode, ApiError> {
    staff.require(Privilege::ManageBadges)?;
    change_map_set(&state.db, Some(staff.steamid64), id, &change).await?;
    Ok(StatusCode::NO_CONTENT)
}

/// Delete a map set no badge's rule names.
#[utoipa::path(
    delete,
    path = "/v1/staff/map-sets/{id}",
    tag = "staff",
    params(("id" = i64, Path, description = "Map set ID")),
    responses(
        (status = NO_CONTENT, description = "Deleted"),
        (status = UNAUTHORIZED, description = "Not signed in", body = ErrorBody),
        (status = FORBIDDEN, description = "Needs manage_badges, from SourceJump's pages", body = ErrorBody),
        (status = NOT_FOUND, description = "No such map set", body = ErrorBody),
        (status = CONFLICT, description = "A badge's rule names it", body = ErrorBody),
    ),
)]
pub async fn delete_map_set(
    State(state): State<AppState>,
    staff: Staff,
    Path(id): Path<i64>,
) -> Result<StatusCode, ApiError> {
    staff.require(Privilege::ManageBadges)?;
    let mut tx = state.db.begin().await?;
    // A badge being saved with a rule naming this set holds a key-share lock on the row
    // (`badges::check_request`), so this waits for it and then sees it below.
    let name = sqlx::query_scalar!("SELECT name FROM map_sets WHERE id = $1 FOR UPDATE", id)
        .fetch_optional(&mut *tx)
        .await?
        .ok_or(ApiError::NotFound("there is no such map set"))?;
    let used = sqlx::query_scalar!(
        r#"SELECT EXISTS (SELECT 1 FROM badges b
                          WHERE jsonb_path_exists(b.rule, '$.** ? (@.kind == "set" && @.set_id == $set)',
                                                  jsonb_build_object('set', $1::bigint))) AS "used!""#,
        id
    )
    .fetch_one(&mut *tx)
    .await?;
    if used {
        return Err(ApiError::Conflict(
            "a badge's rule names this set; change the badge first",
        ));
    }
    let maps = sqlx::query_scalar!(
        r#"SELECT m.name FROM map_set_maps sm JOIN maps m ON m.id = sm.map_id
           WHERE sm.set_id = $1 ORDER BY m.name"#,
        id
    )
    .fetch_all(&mut *tx)
    .await?;
    sqlx::query!("DELETE FROM map_sets WHERE id = $1", id)
        .execute(&mut *tx)
        .await?;
    log::record(
        &mut tx,
        log::Entry {
            actor: Some(staff.steamid64),
            action: StaffAction::DeleteMapSet,
            target: &id.to_string(),
            reason: None,
            detail: json!({ "name": name, "maps": maps }),
        },
    )
    .await?;
    tx.commit().await?;
    Ok(StatusCode::NO_CONTENT)
}

#[cfg(test)]
mod tests {
    use serde_json::{Value, json};
    use sqlx::PgPool;

    use super::*;
    use crate::{
        badges::query::tests::{GABE, send as send_run, setup},
        staff::{
            badges::tests::{STAFF, call, logged, make_badge},
            maps::tests::session,
        },
    };

    #[sqlx::test]
    async fn sets_are_made_changed_and_deleted_only_when_no_badge_names_them(db: PgPool) {
        let key = setup(&db).await;
        for (id, map) in [("g1", "bhop_a"), ("g2", "bhop_b"), ("g3", "bhop_c")] {
            send_run(&db, &key, id, GABE, map, "normal", 0, 30.0, 1).await;
        }
        let token = session(&db, STAFF, &[Privilege::ManageBadges]).await;
        let unknown = json!({ "name": "Pair", "maps": ["bhop_a", "bhop_nope"] });
        let refused = call(
            &db,
            "POST",
            "/v1/staff/map-sets",
            Some(&token),
            Some(unknown),
        )
        .await;
        assert_eq!(refused.status, 422);
        assert!(String::from_utf8_lossy(&refused.body).contains("there is no map bhop_nope"));
        let pair =
            json!({ "name": "Pair", "description": "Two maps.", "maps": ["bhop_a", "bhop_b"] });
        let made = call(&db, "POST", "/v1/staff/map-sets", Some(&token), Some(pair)).await;
        assert_eq!(made.status, 201);
        let id = made.json::<Value>()["id"].as_i64().unwrap();
        let rule = json!({ "kind": "finish", "maps": { "kind": "set", "set_id": id }, "style": { "kind": "any" },
                           "track": { "kind": "main" }, "goal": { "kind": "all", "under_ms": null } });
        make_badge(&db, &token, "Pair", rule).await;

        let path = format!("/v1/staff/map-sets/{id}");
        let change = json!({ "name": "Trio", "description": "Two maps.", "add": ["bhop_c"], "remove": ["bhop_a"] });
        assert_eq!(
            call(&db, "PUT", &path, Some(&token), Some(change.clone()))
                .await
                .status,
            204
        );
        assert_eq!(
            call(&db, "PUT", &path, Some(&token), Some(change))
                .await
                .status,
            422,
            "nothing changed"
        );
        let sets: Vec<MapSet> = call(&db, "GET", "/v1/staff/map-sets", Some(&token), None)
            .await
            .json();
        assert_eq!(sets[0].maps, ["bhop_b", "bhop_c"]);
        assert_eq!(sets[0].badges, ["Pair"]);
        let detail: Value =
            sqlx::query_scalar("SELECT detail FROM staff_log WHERE action = 'edit_map_set'")
                .fetch_one(&db)
                .await
                .unwrap();
        assert_eq!(detail["added"], json!(["bhop_c"]));
        assert_eq!(detail["removed"], json!(["bhop_a"]));
        assert_eq!(detail["previous_name"], json!("Pair"));
        // The map's own log shows the set change.
        let maps_token = session(&db, STAFF, &[Privilege::ManageMaps]).await;
        let map_log: Value = call(
            &db,
            "GET",
            "/v1/staff/maps/bhop_c/log",
            Some(&maps_token),
            None,
        )
        .await
        .json();
        assert_eq!(map_log["entries"][0]["action"], json!("edit_map_set"));

        assert_eq!(
            call(&db, "DELETE", &path, Some(&token), None).await.status,
            409,
            "a badge names it"
        );
        sqlx::query("DELETE FROM badges")
            .execute(&db)
            .await
            .unwrap();
        assert_eq!(
            call(&db, "DELETE", &path, Some(&token), None).await.status,
            204
        );
        let actions: Vec<String> = logged(&db).await.into_iter().map(|(a, ..)| a).collect();
        assert!(actions.ends_with(&["edit_map_set".to_owned(), "delete_map_set".to_owned()]));
    }
}
