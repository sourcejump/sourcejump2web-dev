//! Badge categories (`manage_badges`): the groups on the badges page, in an order staff set. Adding, renaming,
//! reordering, and deleting one with no badges. The list itself comes with `GET /v1/staff/badges`.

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

const MAX_NAME_CHARS: usize = 40;

#[derive(Debug, Serialize, Deserialize, ToSchema)]
pub struct CategoryRequest {
    /// 1 to 40 characters, unique.
    pub name: String,
}

#[derive(Debug, Serialize, Deserialize, ToSchema)]
pub struct CreatedCategory {
    pub id: i64,
}

async fn check_name<'a>(
    conn: &mut PgConnection,
    name: &'a str,
    id: Option<i64>,
) -> Result<&'a str, ApiError> {
    let name = name.trim();
    if name.is_empty() || name.chars().count() > MAX_NAME_CHARS {
        return Err(ApiError::Invalid(format!(
            "give it a name of 1 to {MAX_NAME_CHARS} characters"
        )));
    }
    let taken = sqlx::query_scalar!(
        r#"SELECT EXISTS (SELECT 1 FROM badge_categories WHERE lower(name) = lower($1) AND id IS DISTINCT FROM $2) AS "taken!""#,
        name,
        id
    )
    .fetch_one(conn)
    .await?;
    if taken {
        return Err(ApiError::Invalid(format!(
            "there is already a category called {name}"
        )));
    }
    Ok(name)
}

pub async fn create_category(
    db: &PgPool,
    actor: Option<SteamId64>,
    name: &str,
) -> Result<i64, ApiError> {
    let mut tx = db.begin().await?;
    // One category change at a time, so two new ones can't take the same place.
    sqlx::query!("LOCK TABLE badge_categories IN SHARE ROW EXCLUSIVE MODE")
        .execute(&mut *tx)
        .await?;
    let name = check_name(&mut tx, name, None).await?;
    let id = sqlx::query_scalar!(
        "INSERT INTO badge_categories (name, position)
         VALUES ($1, (SELECT coalesce(max(position) + 1, 0) FROM badge_categories)) RETURNING id",
        name
    )
    .fetch_one(&mut *tx)
    .await?;
    log::record(
        &mut tx,
        log::Entry {
            actor,
            action: StaffAction::CreateBadgeCategory,
            target: &id.to_string(),
            reason: None,
            detail: json!({ "name": name }),
        },
    )
    .await?;
    tx.commit().await?;
    Ok(id)
}

/// Add a category, last on the badges page.
#[utoipa::path(
    post,
    path = "/v1/staff/badge-categories",
    tag = "staff",
    request_body = CategoryRequest,
    responses(
        (status = CREATED, body = CreatedCategory),
        (status = UNAUTHORIZED, description = "Not signed in", body = ErrorBody),
        (status = FORBIDDEN, description = "Needs manage_badges, from SourceJump's pages", body = ErrorBody),
        (status = UNPROCESSABLE_ENTITY, description = "No name, too long, or taken", body = ErrorBody),
    ),
)]
pub async fn post_category(
    State(state): State<AppState>,
    staff: Staff,
    JsonBody(request): JsonBody<CategoryRequest>,
) -> Result<(StatusCode, Json<CreatedCategory>), ApiError> {
    staff.require(Privilege::ManageBadges)?;
    let id = create_category(&state.db, Some(staff.steamid64), &request.name).await?;
    Ok((StatusCode::CREATED, Json(CreatedCategory { id })))
}

/// Rename a category.
#[utoipa::path(
    put,
    path = "/v1/staff/badge-categories/{id}",
    tag = "staff",
    params(("id" = i64, Path, description = "Category ID")),
    request_body = CategoryRequest,
    responses(
        (status = NO_CONTENT, description = "Renamed"),
        (status = UNAUTHORIZED, description = "Not signed in", body = ErrorBody),
        (status = FORBIDDEN, description = "Needs manage_badges, from SourceJump's pages", body = ErrorBody),
        (status = NOT_FOUND, description = "No such category", body = ErrorBody),
        (status = UNPROCESSABLE_ENTITY, description = "No name, too long, taken, or unchanged", body = ErrorBody),
    ),
)]
pub async fn put_category(
    State(state): State<AppState>,
    staff: Staff,
    Path(id): Path<i64>,
    JsonBody(request): JsonBody<CategoryRequest>,
) -> Result<StatusCode, ApiError> {
    staff.require(Privilege::ManageBadges)?;
    let mut tx = state.db.begin().await?;
    let previous = sqlx::query_scalar!(
        "SELECT name FROM badge_categories WHERE id = $1 FOR UPDATE",
        id
    )
    .fetch_optional(&mut *tx)
    .await?
    .ok_or(ApiError::NotFound("there is no such category"))?;
    let name = check_name(&mut tx, &request.name, Some(id)).await?;
    if name == previous {
        return Err(ApiError::Invalid("that's its name already".to_owned()));
    }
    sqlx::query!(
        "UPDATE badge_categories SET name = $2 WHERE id = $1",
        id,
        name
    )
    .execute(&mut *tx)
    .await?;
    log::record(
        &mut tx,
        log::Entry {
            actor: Some(staff.steamid64),
            action: StaffAction::EditBadgeCategory,
            target: &id.to_string(),
            reason: None,
            detail: json!({ "name": name, "previous": previous }),
        },
    )
    .await?;
    tx.commit().await?;
    Ok(StatusCode::NO_CONTENT)
}

/// Delete a category with no badges in it, retired ones included.
#[utoipa::path(
    delete,
    path = "/v1/staff/badge-categories/{id}",
    tag = "staff",
    params(("id" = i64, Path, description = "Category ID")),
    responses(
        (status = NO_CONTENT, description = "Deleted"),
        (status = UNAUTHORIZED, description = "Not signed in", body = ErrorBody),
        (status = FORBIDDEN, description = "Needs manage_badges, from SourceJump's pages", body = ErrorBody),
        (status = NOT_FOUND, description = "No such category", body = ErrorBody),
        (status = CONFLICT, description = "It has badges", body = ErrorBody),
    ),
)]
pub async fn delete_category(
    State(state): State<AppState>,
    staff: Staff,
    Path(id): Path<i64>,
) -> Result<StatusCode, ApiError> {
    staff.require(Privilege::ManageBadges)?;
    let mut tx = state.db.begin().await?;
    let name = sqlx::query_scalar!(
        "SELECT name FROM badge_categories WHERE id = $1 FOR UPDATE",
        id
    )
    .fetch_optional(&mut *tx)
    .await?
    .ok_or(ApiError::NotFound("there is no such category"))?;
    // A badge moved into it meanwhile would need this row's key lock, which the FOR UPDATE above holds.
    let used = sqlx::query_scalar!(
        r#"SELECT EXISTS (SELECT 1 FROM badges WHERE category_id = $1) AS "used!""#,
        id
    )
    .fetch_one(&mut *tx)
    .await?;
    if used {
        return Err(ApiError::Conflict(
            "it has badges; move them to another category first",
        ));
    }
    sqlx::query!("DELETE FROM badge_categories WHERE id = $1", id)
        .execute(&mut *tx)
        .await?;
    log::record(
        &mut tx,
        log::Entry {
            actor: Some(staff.steamid64),
            action: StaffAction::DeleteBadgeCategory,
            target: &id.to_string(),
            reason: None,
            detail: json!({ "name": name }),
        },
    )
    .await?;
    tx.commit().await?;
    Ok(StatusCode::NO_CONTENT)
}

#[derive(Debug, Serialize, Deserialize, ToSchema)]
pub struct CategoryOrderRequest {
    /// Every category's ID once, in the new order.
    pub categories: Vec<i64>,
}

/// Set the order of the categories on the badges page.
#[utoipa::path(
    put,
    path = "/v1/staff/badge-categories/order",
    tag = "staff",
    request_body = CategoryOrderRequest,
    responses(
        (status = NO_CONTENT, description = "Reordered"),
        (status = UNAUTHORIZED, description = "Not signed in", body = ErrorBody),
        (status = FORBIDDEN, description = "Needs manage_badges, from SourceJump's pages", body = ErrorBody),
        (status = UNPROCESSABLE_ENTITY, description = "Doesn't name every category once", body = ErrorBody),
    ),
)]
pub async fn put_category_order(
    State(state): State<AppState>,
    staff: Staff,
    JsonBody(request): JsonBody<CategoryOrderRequest>,
) -> Result<StatusCode, ApiError> {
    staff.require(Privilege::ManageBadges)?;
    let mut tx = state.db.begin().await?;
    sqlx::query!("LOCK TABLE badge_categories IN SHARE ROW EXCLUSIVE MODE")
        .execute(&mut *tx)
        .await?;
    let mut current = sqlx::query_scalar!("SELECT id FROM badge_categories ORDER BY id")
        .fetch_all(&mut *tx)
        .await?;
    let mut given = request.categories.clone();
    given.sort_unstable();
    current.sort_unstable();
    if given != current {
        return Err(ApiError::Invalid(
            "name every category once; reload, as they may have changed".to_owned(),
        ));
    }
    sqlx::query!(
        "UPDATE badge_categories c SET position = (o.position - 1)::smallint
         FROM unnest($1::bigint[]) WITH ORDINALITY AS o(id, position)
         WHERE c.id = o.id",
        &request.categories
    )
    .execute(&mut *tx)
    .await?;
    let ordered = sqlx::query_scalar!("SELECT name FROM badge_categories ORDER BY position, id")
        .fetch_all(&mut *tx)
        .await?;
    log::record(
        &mut tx,
        log::Entry {
            actor: Some(staff.steamid64),
            action: StaffAction::OrderBadgeCategories,
            target: "badge_categories",
            reason: None,
            detail: json!({ "categories": ordered }),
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
    use crate::staff::{
        badges::{
            StaffBadges,
            tests::{STAFF, call, logged, make_badge},
        },
        maps::tests::session,
    };

    #[sqlx::test]
    async fn categories_are_added_renamed_ordered_and_deleted_only_when_empty(db: PgPool) {
        let token = session(&db, STAFF, &[Privilege::ManageBadges]).await;
        // `make_badge` adds "Used category" with a badge in it.
        make_badge(&db, &token, "Used", json!({ "kind": "manual" })).await;
        let add = |name: &'static str| {
            let (db, token) = (db.clone(), token.clone());
            async move {
                let made = call(
                    &db,
                    "POST",
                    "/v1/staff/badge-categories",
                    Some(&token),
                    Some(json!({ "name": name })),
                )
                .await;
                assert_eq!(made.status, 201, "{:?}", made.body);
                made.json::<Value>()["id"].as_i64().unwrap()
            }
        };
        let maps = add("Maps").await;
        assert_eq!(
            call(
                &db,
                "POST",
                "/v1/staff/badge-categories",
                Some(&token),
                Some(json!({ "name": "maps" }))
            )
            .await
            .status,
            422,
            "names are unique whatever their case"
        );
        let path = format!("/v1/staff/badge-categories/{maps}");
        assert_eq!(
            call(
                &db,
                "PUT",
                &path,
                Some(&token),
                Some(json!({ "name": "Map badges" }))
            )
            .await
            .status,
            204
        );

        let listed: StaffBadges = call(&db, "GET", "/v1/staff/badges", Some(&token), None)
            .await
            .json();
        let used = listed.categories[0].id;
        assert_eq!(listed.categories[0].badges, 1);
        let order = "/v1/staff/badge-categories/order";
        assert_eq!(
            call(
                &db,
                "PUT",
                order,
                Some(&token),
                Some(json!({ "categories": [maps] }))
            )
            .await
            .status,
            422
        );
        assert_eq!(
            call(
                &db,
                "PUT",
                order,
                Some(&token),
                Some(json!({ "categories": [maps, used] }))
            )
            .await
            .status,
            204
        );
        let listed: StaffBadges = call(&db, "GET", "/v1/staff/badges", Some(&token), None)
            .await
            .json();
        assert_eq!(listed.categories[0].name, "Map badges");

        let used_path = format!("/v1/staff/badge-categories/{used}");
        assert_eq!(
            call(&db, "DELETE", &used_path, Some(&token), None)
                .await
                .status,
            409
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
                "create_badge_category",
                "edit_badge_category",
                "order_badge_categories",
                "delete_badge_category"
            ]
        );
    }
}
