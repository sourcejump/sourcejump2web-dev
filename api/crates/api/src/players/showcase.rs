use axum::{
    Json,
    extract::{Path, State},
    http::{HeaderMap, StatusCode},
};
use serde::{Deserialize, Serialize};
use serde_json::json;
use utoipa::ToSchema;

use crate::{
    app::AppState,
    auth::sessions::{SignedIn, require_same_origin},
    error::{ApiError, ErrorBody},
    json_body::JsonBody,
    maps::image::MapImage,
    players::{
        SteamId64,
        privileges::Privilege,
        restrictions::{self, Restriction},
    },
    staff::{
        access::Staff,
        log::{self, StaffAction, check_reason},
    },
};

#[derive(Debug, Serialize, Deserialize, ToSchema)]
pub struct ProfileBackground {
    pub map: String,
    pub image: MapImage,
}

#[derive(Debug, Serialize, Deserialize, ToSchema, sqlx::FromRow)]
pub struct ProfileBadge {
    pub id: i64,
    pub title: String,
    pub icon: BadgeIcon,
}

#[derive(Debug, Copy, Clone, Serialize, Deserialize, ToSchema, sqlx::Type)]
#[serde(rename_all = "snake_case")]
#[sqlx(type_name = "text", rename_all = "snake_case")]
pub enum BadgeIcon {
    Badge,
    Star,
    Medal,
    Trophy,
}

#[derive(Debug, Serialize, Deserialize, ToSchema)]
pub struct PlayerShowcase {
    pub background: Option<ProfileBackground>,
    pub badges: Vec<ProfileBadge>,
}

fn parse_player(player: &str) -> Result<SteamId64, ApiError> {
    SteamId64::parse_any(player)
        .ok_or_else(|| ApiError::Invalid(format!("{player:?} is not a SteamID")))
}

#[utoipa::path(
    get,
    path = "/v1/players/{player}/showcase",
    tag = "players",
    params(("player" = String, Path, description = "SteamID64, SteamID2 or SteamID3")),
    responses((status = OK, body = PlayerShowcase), (status = UNPROCESSABLE_ENTITY, body = ErrorBody))
)]
pub async fn get_showcase(
    State(state): State<AppState>,
    Path(player): Path<String>,
) -> Result<Json<PlayerShowcase>, ApiError> {
    let id = parse_player(&player)?.get();
    let (background, badges) = tokio::try_join!(
        sqlx::query_as::<_, (String, i64, String, i16)>(
            "SELECT m.name, i.id, i.key, i.focus FROM players p
             JOIN map_images i ON i.id = p.background_image_id
             JOIN maps m ON m.id = i.map_id WHERE p.steamid64 = $1",
        ).bind(id).fetch_optional(&state.db),
        sqlx::query_as::<_, ProfileBadge>(
            "SELECT id, title, icon FROM player_badges WHERE player_steamid64 = $1 ORDER BY id DESC",
        ).bind(id).fetch_all(&state.db),
    )?;
    Ok(Json(PlayerShowcase {
        background: background.map(|(map, id, key, focus)| ProfileBackground {
            map,
            image: MapImage::new(&state.storage, id, &key, focus),
        }),
        badges,
    }))
}

#[derive(Debug, Deserialize, ToSchema)]
pub struct BackgroundInput {
    /// ID of an existing SourceJump map screenshot. Null restores the default.
    pub image_id: Option<i64>,
}

#[utoipa::path(
    put,
    path = "/v1/players/{player}/background",
    tag = "players",
    params(("player" = String, Path, description = "The signed-in player")),
    request_body = BackgroundInput,
    responses((status = NO_CONTENT), (status = UNAUTHORIZED, body = ErrorBody),
        (status = FORBIDDEN, body = ErrorBody), (status = UNPROCESSABLE_ENTITY, body = ErrorBody))
)]
pub async fn put_background(
    State(state): State<AppState>,
    headers: HeaderMap,
    me: SignedIn,
    Path(player): Path<String>,
    JsonBody(input): JsonBody<BackgroundInput>,
) -> Result<StatusCode, ApiError> {
    require_same_origin(&headers, &state.public_url)?;
    let player = parse_player(&player)?;
    if player != me.steamid64 {
        return Err(ApiError::Forbidden(
            "you can only change your own background",
        ));
    }
    let mut tx = state.db.begin().await?;
    if let Some(id) = input.image_id {
        let exists =
            sqlx::query_scalar::<_, i64>("SELECT id FROM map_images WHERE id = $1 FOR KEY SHARE")
                .bind(id)
                .fetch_optional(&mut *tx)
                .await?;
        if exists.is_none() {
            return Err(ApiError::Invalid(
                "that map screenshot is no longer available".to_owned(),
            ));
        }
    }
    sqlx::query_scalar::<_, i64>("SELECT steamid64 FROM players WHERE steamid64 = $1 FOR UPDATE")
        .bind(player.get())
        .fetch_one(&mut *tx)
        .await?;
    if restrictions::active(&mut tx, player)
        .await?
        .contains(Restriction::NoProfileEdits)
    {
        return Err(ApiError::Forbidden(
            "you're banned from changing your profile details",
        ));
    }
    sqlx::query("UPDATE players SET background_image_id = $1 WHERE steamid64 = $2")
        .bind(input.image_id)
        .bind(player.get())
        .execute(&mut *tx)
        .await?;
    tx.commit().await?;
    Ok(StatusCode::NO_CONTENT)
}

#[derive(Debug, Deserialize, ToSchema)]
pub struct AwardBadgeInput {
    pub title: String,
    pub icon: BadgeIcon,
    pub reason: String,
}

#[utoipa::path(
    post,
    path = "/v1/staff/players/{player}/badges",
    tag = "staff",
    params(("player" = String, Path, description = "The recipient's SteamID")),
    request_body = AwardBadgeInput,
    responses((status = CREATED, body = ProfileBadge), (status = UNAUTHORIZED, body = ErrorBody),
        (status = FORBIDDEN, body = ErrorBody), (status = NOT_FOUND, body = ErrorBody),
        (status = UNPROCESSABLE_ENTITY, body = ErrorBody))
)]
pub async fn award_badge(
    State(state): State<AppState>,
    staff: Staff,
    Path(player): Path<String>,
    JsonBody(input): JsonBody<AwardBadgeInput>,
) -> Result<(StatusCode, Json<ProfileBadge>), ApiError> {
    staff.require(Privilege::ManagePrivileges)?;
    let player = parse_player(&player)?;
    let reason = check_reason(&input.reason)?;
    let title = input.title.trim();
    if !(1..=48).contains(&title.chars().count()) || title.chars().any(char::is_control) {
        return Err(ApiError::Invalid(
            "give the badge a title of 1 to 48 characters".to_owned(),
        ));
    }
    let mut tx = state.db.begin().await?;
    let exists = sqlx::query_scalar::<_, i64>(
        "SELECT steamid64 FROM players WHERE steamid64 = $1 FOR UPDATE",
    )
    .bind(player.get())
    .fetch_optional(&mut *tx)
    .await?;
    if exists.is_none() {
        return Err(ApiError::NotFound("SourceJump has no such player"));
    }
    let count = sqlx::query_scalar::<_, i64>(
        "SELECT count(*) FROM player_badges WHERE player_steamid64 = $1",
    )
    .bind(player.get())
    .fetch_one(&mut *tx)
    .await?;
    if count >= 24 {
        return Err(ApiError::Invalid(
            "a player can display up to 24 badges".to_owned(),
        ));
    }
    let badge = sqlx::query_as::<_, ProfileBadge>(
        "INSERT INTO player_badges (player_steamid64, title, icon) VALUES ($1, $2, $3)
         ON CONFLICT DO NOTHING RETURNING id, title, icon",
    )
    .bind(player.get())
    .bind(title)
    .bind(input.icon)
    .fetch_optional(&mut *tx)
    .await?
    .ok_or_else(|| ApiError::Invalid("this player already has that badge".to_owned()))?;
    log::record(
        &mut tx,
        log::Entry {
            actor: Some(staff.steamid64),
            action: StaffAction::AwardProfileBadge,
            target: &player.to_string(),
            reason: Some(&reason),
            detail: json!({ "title": title, "icon": input.icon }),
        },
    )
    .await?;
    tx.commit().await?;
    Ok((StatusCode::CREATED, Json(badge)))
}

#[derive(Debug, Deserialize, ToSchema)]
pub struct RemoveBadgeInput {
    pub reason: String,
}

#[utoipa::path(
    delete,
    path = "/v1/staff/players/{player}/badges/{id}",
    tag = "staff",
    params(("player" = String, Path, description = "The recipient's SteamID"), ("id" = i64, Path, description = "Badge ID")),
    request_body = RemoveBadgeInput,
    responses((status = NO_CONTENT), (status = UNAUTHORIZED, body = ErrorBody),
        (status = FORBIDDEN, body = ErrorBody), (status = NOT_FOUND, body = ErrorBody),
        (status = UNPROCESSABLE_ENTITY, body = ErrorBody))
)]
pub async fn remove_badge(
    State(state): State<AppState>,
    staff: Staff,
    Path((player, id)): Path<(String, i64)>,
    JsonBody(input): JsonBody<RemoveBadgeInput>,
) -> Result<StatusCode, ApiError> {
    staff.require(Privilege::ManagePrivileges)?;
    let player = parse_player(&player)?;
    let reason = check_reason(&input.reason)?;
    let mut tx = state.db.begin().await?;
    let badge = sqlx::query_as::<_, ProfileBadge>(
        "DELETE FROM player_badges WHERE player_steamid64 = $1 AND id = $2 RETURNING id, title, icon",
    ).bind(player.get()).bind(id).fetch_optional(&mut *tx).await?
        .ok_or(ApiError::NotFound("no such badge on this player"))?;
    log::record(
        &mut tx,
        log::Entry {
            actor: Some(staff.steamid64),
            action: StaffAction::RemoveProfileBadge,
            target: &player.to_string(),
            reason: Some(&reason),
            detail: json!({ "title": badge.title, "icon": badge.icon }),
        },
    )
    .await?;
    tx.commit().await?;
    Ok(StatusCode::NO_CONTENT)
}

#[cfg(test)]
mod tests {
    use axum::{
        body::Body,
        http::{Method, Request},
    };
    use serde_json::Value;
    use sqlx::PgPool;

    use super::*;
    use crate::{
        auth::sessions,
        players::{
            ensure_exists,
            privileges::{self, Privileges},
        },
        test_client::{self, TestResponse},
    };

    const PLAYER: &str = "76561197960287930";
    const OTHER: &str = "76561197960287931";
    const ADMIN: &str = "76561197960287932";

    async fn session(db: &PgPool, id: &str, held: &[Privilege]) -> String {
        let player = SteamId64::parse_any(id).unwrap();
        ensure_exists(db, player).await.unwrap();
        if !held.is_empty() {
            privileges::grant(db, player, Privileges::of(held))
                .await
                .unwrap();
        }
        sessions::create(db, player).await.unwrap()
    }

    async fn request(
        db: &PgPool,
        method: Method,
        path: &str,
        token: Option<&str>,
        origin: Option<&str>,
        body: Value,
    ) -> TestResponse {
        let mut request = Request::builder()
            .method(method)
            .uri(path)
            .header("content-type", "application/json");
        if let Some(token) = token {
            request = request.header("cookie", format!("{}={token}", sessions::COOKIE));
        }
        if let Some(origin) = origin {
            request = request.header("origin", origin);
        }
        test_client::send(db, request.body(Body::from(body.to_string())).unwrap()).await
    }

    #[sqlx::test]
    async fn background_uses_a_screenshot_even_with_no_runs_and_resets_when_deleted(db: PgPool) {
        let player = session(&db, PLAYER, &[]).await;
        let other = session(&db, OTHER, &[]).await;
        let map = sqlx::query_scalar::<_, i64>(
            "INSERT INTO maps (name) VALUES ('bhop_unplayed') RETURNING id",
        )
        .fetch_one(&db)
        .await
        .unwrap();
        let image = sqlx::query_scalar::<_, i64>("INSERT INTO map_images (map_id, key, position) VALUES ($1, 'maps/bhop_unplayed/abcdef012345', 0) RETURNING id").bind(map).fetch_one(&db).await.unwrap();
        let endpoint = format!("/v1/players/{PLAYER}/background");
        let showcase = format!("/v1/players/{PLAYER}/showcase");
        let origin = Some("https://sourcejump.test");
        let input = json!({ "image_id": image });
        assert_eq!(
            request(&db, Method::PUT, &endpoint, None, origin, input.clone())
                .await
                .status,
            401
        );
        assert_eq!(
            request(
                &db,
                Method::PUT,
                &endpoint,
                Some(&other),
                origin,
                input.clone()
            )
            .await
            .status,
            403
        );
        assert_eq!(
            request(
                &db,
                Method::PUT,
                &endpoint,
                Some(&player),
                Some("https://elsewhere.test"),
                input.clone()
            )
            .await
            .status,
            403
        );
        assert_eq!(
            request(
                &db,
                Method::PUT,
                &endpoint,
                Some(&player),
                origin,
                json!({"image_id": -1})
            )
            .await
            .status,
            422
        );
        assert_eq!(
            request(
                &db,
                Method::PUT,
                &endpoint,
                Some(&player),
                origin,
                input.clone()
            )
            .await
            .status,
            204
        );
        let saved = test_client::get(&db, &showcase)
            .await
            .json::<PlayerShowcase>()
            .background
            .unwrap();
        assert_eq!(saved.map, "bhop_unplayed");
        assert_eq!(saved.image.id, image);
        assert_eq!(
            request(
                &db,
                Method::PUT,
                &endpoint,
                Some(&player),
                origin,
                json!({"image_id": null})
            )
            .await
            .status,
            204
        );
        assert!(
            test_client::get(&db, &showcase)
                .await
                .json::<PlayerShowcase>()
                .background
                .is_none()
        );
        assert_eq!(
            request(&db, Method::PUT, &endpoint, Some(&player), origin, input)
                .await
                .status,
            204
        );
        sqlx::query("DELETE FROM map_images WHERE id = $1")
            .bind(image)
            .execute(&db)
            .await
            .unwrap();
        assert!(
            test_client::get(&db, &showcase)
                .await
                .json::<PlayerShowcase>()
                .background
                .is_none()
        );
    }

    #[sqlx::test]
    async fn staff_privilege_controls_badges_and_preserves_the_audit_log(db: PgPool) {
        session(&db, PLAYER, &[]).await;
        session(&db, OTHER, &[]).await;
        let admin = session(&db, ADMIN, &[Privilege::ManagePrivileges]).await;
        let moderator = session(&db, "76561197960287933", &[Privilege::ManageBans]).await;
        let endpoint = format!("/v1/staff/players/{PLAYER}/badges");
        let showcase = format!("/v1/players/{PLAYER}/showcase");
        let origin = Some("https://sourcejump.test");
        let input = json!({ "title": " Tournament finalist ", "icon": "trophy", "reason": "Placed in the finals" });
        assert_eq!(
            request(
                &db,
                Method::POST,
                &endpoint,
                Some(&moderator),
                origin,
                input.clone()
            )
            .await
            .status,
            403
        );
        let created = request(
            &db,
            Method::POST,
            &endpoint,
            Some(&admin),
            origin,
            input.clone(),
        )
        .await;
        assert_eq!(
            created.status,
            201,
            "{}",
            String::from_utf8_lossy(&created.body)
        );
        let badge = created.json::<ProfileBadge>();
        assert_eq!(badge.title, "Tournament finalist");
        assert_eq!(
            request(&db, Method::POST, &endpoint, Some(&admin), origin, input)
                .await
                .status,
            422
        );
        assert_eq!(
            test_client::get(&db, &showcase)
                .await
                .json::<PlayerShowcase>()
                .badges
                .len(),
            1
        );

        let remove = format!("{endpoint}/{}", badge.id);
        let wrong = format!("/v1/staff/players/{OTHER}/badges/{}", badge.id);
        let why = json!({ "reason": "Correcting the award list" });
        assert_eq!(
            request(
                &db,
                Method::DELETE,
                &remove,
                Some(&moderator),
                origin,
                why.clone()
            )
            .await
            .status,
            403
        );
        assert_eq!(
            request(
                &db,
                Method::DELETE,
                &wrong,
                Some(&admin),
                origin,
                why.clone()
            )
            .await
            .status,
            404
        );
        assert_eq!(
            request(&db, Method::DELETE, &remove, Some(&admin), origin, why)
                .await
                .status,
            204
        );
        assert!(
            test_client::get(&db, &showcase)
                .await
                .json::<PlayerShowcase>()
                .badges
                .is_empty()
        );
        let actions = sqlx::query_scalar::<_, String>(
            "SELECT action FROM staff_log WHERE target = $1 ORDER BY id",
        )
        .bind(PLAYER)
        .fetch_all(&db)
        .await
        .unwrap();
        assert_eq!(actions, ["award_profile_badge", "remove_profile_badge"]);
    }
}
