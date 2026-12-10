//! A player's profile background, behind their header: one of a map's pictures, placed by the player.
//! `PUT /v1/players/{player}/background` sets your own; `DELETE` removes your own, or anyone's as staff with
//! `manage_bans`, with a reason for the staff log. `GET /v1/backgrounds/maps` finds maps with pictures to choose
//! from: any map staff gave pictures, with a page on the site or not.
//!
//! The background refers to the map's picture rather than copying it, so nothing more is stored, and when staff
//! remove the picture from its map the background goes with it (`ON DELETE CASCADE`).

use axum::{
    Json,
    extract::{Path, Query, State},
    http::{HeaderMap, StatusCode},
};
use serde::{Deserialize, Serialize};
use serde_json::json;
use sqlx::PgConnection;
use utoipa::{IntoParams, ToSchema};

use super::{
    SteamId64,
    privileges::Privilege,
    restrictions::{self, Restriction},
};
use crate::{
    app::AppState,
    auth::sessions::{SignedIn, require_same_origin},
    error::{ApiError, ErrorBody},
    json_body::JsonBody,
    maps::image::MapImage,
    name_search,
    staff::log::{self, StaffAction, check_reason},
    storage::Storage,
};

/// The shortest time between a player's saves.
const SAVE_PAUSE_SECONDS: f64 = 5.0;
/// How many maps a search lists.
const SEARCH_LIMIT: i64 = 8;
const MIN_ZOOM: f32 = 1.0;
const MAX_ZOOM: f32 = 3.0;

/// A profile's background as a header draws it.
#[derive(Debug, Clone, Serialize, Deserialize, ToSchema)]
pub struct ProfileBackground {
    /// The map the picture is of.
    pub map: String,
    pub image: MapImage,
    #[serde(flatten)]
    pub placement: BackgroundPlacement,
}

/// Where the picture sits in the header. It first covers the header, then is scaled by `zoom` about the point
/// (`x`, `y`): that point of the picture stays on the same point of the header, in percent of each.
#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize, ToSchema)]
pub struct BackgroundPlacement {
    /// 0 (left) to 100 (right).
    pub x: f32,
    /// 0 (top) to 100 (bottom).
    pub y: f32,
    /// 1 (the picture just covers the header) to 3.
    pub zoom: f32,
}

impl BackgroundPlacement {
    fn check(self) -> Result<Self, ApiError> {
        let percent = |value: f32| value.is_finite() && (0.0..=100.0).contains(&value);
        if !percent(self.x) || !percent(self.y) {
            return Err(ApiError::Invalid("x and y are 0 to 100".into()));
        }
        if !self.zoom.is_finite() || !(MIN_ZOOM..=MAX_ZOOM).contains(&self.zoom) {
            return Err(ApiError::Invalid("zoom is 1 to 3".into()));
        }
        Ok(self)
    }
}

/// The player's background, if they have one.
pub async fn of(
    conn: &mut PgConnection,
    storage: &Storage,
    player: SteamId64,
) -> Result<Option<ProfileBackground>, sqlx::Error> {
    let row = sqlx::query!(
        r#"SELECT m.name, i.id, i.key, i.focus, b.x, b.y, b.zoom
           FROM player_backgrounds b
           JOIN map_images i ON i.id = b.image_id
           JOIN maps m ON m.id = i.map_id
           WHERE b.player_steamid64 = $1"#,
        player.get()
    )
    .fetch_optional(conn)
    .await?;
    Ok(row.map(|row| ProfileBackground {
        map: row.name,
        image: MapImage::new(storage, row.id, &row.key, row.focus),
        placement: BackgroundPlacement {
            x: row.x,
            y: row.y,
            zoom: row.zoom,
        },
    }))
}

/// A new background: which map picture, and where it sits.
#[derive(Debug, Deserialize, ToSchema)]
#[serde(deny_unknown_fields)]
pub struct BackgroundInput {
    /// One of a map's pictures, by the ID `GET /v1/backgrounds/maps` gives.
    pub image_id: i64,
    #[serde(flatten)]
    pub placement: BackgroundPlacement,
}

/// Set your own profile's background.
#[utoipa::path(
    put,
    path = "/v1/players/{player}/background",
    tag = "players",
    params(("player" = String, Path, description = "SteamID64, SteamID2 or SteamID3")),
    request_body = BackgroundInput,
    responses(
        (status = OK, description = "Saved, as the profile now shows it", body = ProfileBackground),
        (status = UNAUTHORIZED, description = "Not signed in", body = ErrorBody),
        (status = FORBIDDEN, description = "Someone else's profile, banned from editing, or not from SourceJump's pages", body = ErrorBody),
        (status = NOT_FOUND, description = "SourceJump has no such player", body = ErrorBody),
        (status = UNPROCESSABLE_ENTITY, description = "No such map picture, or the placement is out of range", body = ErrorBody),
        (status = TOO_MANY_REQUESTS, description = "Saved a moment ago", body = ErrorBody),
    ),
)]
pub async fn set_player_background(
    State(state): State<AppState>,
    headers: HeaderMap,
    me: SignedIn,
    Path(player): Path<String>,
    JsonBody(input): JsonBody<BackgroundInput>,
) -> Result<Json<ProfileBackground>, ApiError> {
    require_same_origin(&headers, &state.public_url)?;
    let player = parse_player(&player)?;
    if player != me.steamid64 {
        return Err(ApiError::Forbidden(
            "you can only change your own background",
        ));
    }
    let placement = input.placement.check()?;

    let mut tx = state.db.begin().await?;
    // Locks the player's row, so two saves at once take turns and the pause between them holds.
    let current = sqlx::query!(
        r#"SELECT (SELECT b.updated_at > now() - make_interval(secs => $2) FROM player_backgrounds b
                   WHERE b.player_steamid64 = p.steamid64) AS "too_soon?"
           FROM players p WHERE p.steamid64 = $1 FOR UPDATE"#,
        player.get(),
        SAVE_PAUSE_SECONDS
    )
    .fetch_optional(&mut *tx)
    .await?
    .ok_or(ApiError::NotFound("SourceJump has no such player"))?;
    if restrictions::active(&mut tx, player)
        .await?
        .contains(Restriction::NoProfileEdits)
    {
        return Err(ApiError::Forbidden(
            "you're banned from changing your profile",
        ));
    }
    if current.too_soon == Some(true) {
        return Err(ApiError::TooManyRequests(
            "you saved a moment ago; wait a few seconds and try again",
        ));
    }

    let saved = sqlx::query!(
        r#"
        INSERT INTO player_backgrounds (player_steamid64, image_id, x, y, zoom)
        SELECT $1, i.id, $3, $4, $5 FROM map_images i WHERE i.id = $2
        ON CONFLICT (player_steamid64) DO UPDATE SET
            image_id = excluded.image_id, x = excluded.x, y = excluded.y, zoom = excluded.zoom,
            updated_at = now()
        "#,
        player.get(),
        input.image_id,
        placement.x,
        placement.y,
        placement.zoom
    )
    .execute(&mut *tx)
    .await?;
    if saved.rows_affected() == 0 {
        return Err(ApiError::Invalid("there is no such map picture".into()));
    }
    let background = of(&mut tx, &state.storage, player)
        .await?
        .ok_or_else(|| ApiError::Invalid("there is no such map picture".into()))?;
    tx.commit().await?;
    Ok(Json(background))
}

#[derive(Debug, Default, Deserialize, ToSchema)]
#[serde(deny_unknown_fields)]
pub struct RemoveBackgroundInput {
    /// Required when staff remove someone else's background: why, for the staff log.
    #[serde(default)]
    pub reason: Option<String>,
}

/// Remove a profile's background: your own, or as staff with `manage_bans`, anyone's.
#[utoipa::path(
    delete,
    path = "/v1/players/{player}/background",
    tag = "players",
    params(("player" = String, Path, description = "SteamID64, SteamID2 or SteamID3")),
    request_body = RemoveBackgroundInput,
    responses(
        (status = NO_CONTENT, description = "Removed, or there was none"),
        (status = UNAUTHORIZED, description = "Not signed in", body = ErrorBody),
        (status = FORBIDDEN, description = "Someone else's background without `manage_bans`, or not from SourceJump's pages", body = ErrorBody),
        (status = UNPROCESSABLE_ENTITY, description = "A staff removal has no reason", body = ErrorBody),
    ),
)]
pub async fn remove_player_background(
    State(state): State<AppState>,
    headers: HeaderMap,
    me: SignedIn,
    Path(player): Path<String>,
    JsonBody(input): JsonBody<RemoveBackgroundInput>,
) -> Result<StatusCode, ApiError> {
    require_same_origin(&headers, &state.public_url)?;
    let player = parse_player(&player)?;
    // Staff removals are checked before anything is read, so nobody learns more from a refusal.
    let reason = if player == me.steamid64 {
        None
    } else if me.privileges.contains(Privilege::ManageBans) {
        Some(check_reason(input.reason.as_deref().unwrap_or_default())?)
    } else {
        return Err(ApiError::Forbidden(
            "you can only remove your own background",
        ));
    };

    let mut tx = state.db.begin().await?;
    let removed = sqlx::query!(
        r#"DELETE FROM player_backgrounds b USING map_images i, maps m
           WHERE b.player_steamid64 = $1 AND i.id = b.image_id AND m.id = i.map_id
           RETURNING m.name AS map, i.id AS image_id"#,
        player.get()
    )
    .fetch_optional(&mut *tx)
    .await?;
    if let (Some(removed), Some(reason)) = (removed, reason) {
        let entry = log::Entry {
            actor: Some(me.steamid64),
            action: StaffAction::RemovePlayerBackground,
            target: &player.to_string(),
            reason: Some(&reason),
            detail: json!({ "map": removed.map, "image": removed.image_id }),
        };
        log::record(&mut tx, entry).await?;
    }
    tx.commit().await?;
    Ok(StatusCode::NO_CONTENT)
}

fn parse_player(player: &str) -> Result<SteamId64, ApiError> {
    SteamId64::parse_any(player)
        .ok_or_else(|| ApiError::Invalid(format!("{player:?} is not a SteamID")))
}

#[derive(Debug, Deserialize, IntoParams)]
pub struct BackgroundMapSearch {
    /// Part of a map's name; spaces count as underscores.
    pub q: String,
}

/// A map to take a background from, with its pictures.
#[derive(Debug, Serialize, Deserialize, ToSchema)]
pub struct BackgroundMap {
    pub name: String,
    /// In the map's order, the cover first.
    pub images: Vec<MapImage>,
}

/// Maps with pictures whose name contains the search: those starting with it first, then by name. Up to 8.
#[utoipa::path(
    get,
    path = "/v1/backgrounds/maps",
    tag = "players",
    params(BackgroundMapSearch),
    responses((status = OK, body = Vec<BackgroundMap>)),
)]
pub async fn background_maps(
    State(state): State<AppState>,
    Query(search): Query<BackgroundMapSearch>,
) -> Result<Json<Vec<BackgroundMap>>, ApiError> {
    let Some(q) = name_search::as_map_name(&search.q) else {
        return Ok(Json(Vec::new()));
    };
    let rows = sqlx::query!(
        r#"
        WITH found AS (
            SELECT m.id, m.name FROM maps m
            WHERE m.name ILIKE $1 AND EXISTS (SELECT 1 FROM map_images i WHERE i.map_id = m.id)
            ORDER BY m.name NOT LIKE $2 || '%', m.name
            LIMIT $3
        )
        SELECT f.name, i.id, i.key, i.focus FROM found f JOIN map_images i ON i.map_id = f.id
        ORDER BY f.name NOT LIKE $2 || '%', f.name, i.position
        "#,
        name_search::contains_pattern(&q),
        q,
        SEARCH_LIMIT
    )
    .fetch_all(&state.db)
    .await?;
    let mut maps: Vec<BackgroundMap> = Vec::new();
    for row in rows {
        let image = MapImage::new(&state.storage, row.id, &row.key, row.focus);
        match maps.last_mut() {
            Some(map) if map.name == row.name => map.images.push(image),
            _ => maps.push(BackgroundMap {
                name: row.name,
                images: vec![image],
            }),
        }
    }
    Ok(Json(maps))
}

#[cfg(test)]
mod tests {
    use axum::{body::Body, http::Request};
    use serde_json::{Value, json};
    use sqlx::PgPool;

    use crate::{
        auth::sessions,
        players::{
            SteamId64,
            privileges::{self, Privilege, Privileges},
        },
        test_client::{self, TestResponse},
    };

    const GABE: &str = "76561197960287930";
    const NOVA: &str = "76561197960287931";

    async fn player(db: &PgPool, steamid: &str, held: &[Privilege]) -> String {
        let steamid64 = SteamId64::parse_any(steamid).unwrap();
        privileges::grant(db, steamid64, Privileges::of(held))
            .await
            .unwrap();
        sessions::create(db, steamid64).await.unwrap()
    }

    /// A map with two pictures; returns their IDs.
    async fn map_with_pictures(db: &PgPool, name: &str) -> [i64; 2] {
        let ids: Vec<i64> = sqlx::query_scalar(
            "WITH m AS (INSERT INTO maps (name) VALUES ($1) RETURNING id)
             INSERT INTO map_images (map_id, key, position)
             SELECT m.id, 'maps/' || $1 || '/' || k, p FROM m,
                 (VALUES ('aaaaaaaaaaaa', 0), ('bbbbbbbbbbbb', 1)) AS v (k, p)
             RETURNING id",
        )
        .bind(name)
        .fetch_all(db)
        .await
        .unwrap();
        [ids[0], ids[1]]
    }

    async fn send(
        db: &PgPool,
        method: &str,
        token: &str,
        steamid: &str,
        body: Value,
    ) -> TestResponse {
        let request = Request::builder()
            .method(method)
            .uri(format!("/v1/players/{steamid}/background"))
            .header("origin", "https://sourcejump.test")
            .header("content-type", "application/json")
            .header("cookie", format!("{}={token}", sessions::COOKIE))
            .body(Body::from(body.to_string()))
            .unwrap();
        test_client::send(db, request).await
    }

    async fn shown(db: &PgPool, steamid: &str) -> Value {
        test_client::get(db, &format!("/v1/players/{steamid}"))
            .await
            .json::<Value>()["background"]
            .clone()
    }

    #[sqlx::test]
    async fn players_set_and_remove_their_own_background(db: PgPool) {
        let token = player(&db, GABE, &[]).await;
        let [_, second] = map_with_pictures(&db, "bhop_arcane").await;
        assert_eq!(shown(&db, GABE).await, Value::Null);

        let body = json!({ "image_id": second, "x": 25.5, "y": 70, "zoom": 1.5 });
        let saved = send(&db, "PUT", &token, GABE, body).await;
        assert_eq!(saved.status, 200);
        let background = shown(&db, GABE).await;
        assert_eq!(background, saved.json::<Value>());
        assert_eq!(
            (
                &background["map"],
                &background["image"]["id"],
                &background["x"],
                &background["zoom"]
            ),
            (
                &json!("bhop_arcane"),
                &json!(second),
                &json!(25.5),
                &json!(1.5)
            )
        );

        // Right away again is too soon.
        let again = json!({ "image_id": second, "x": 0, "y": 0, "zoom": 1 });
        assert_eq!(send(&db, "PUT", &token, GABE, again).await.status, 429);

        assert_eq!(
            send(&db, "DELETE", &token, GABE, json!({})).await.status,
            204
        );
        assert_eq!(shown(&db, GABE).await, Value::Null);
    }

    #[sqlx::test]
    async fn bad_backgrounds_and_other_profiles_are_refused(db: PgPool) {
        let gabe = player(&db, GABE, &[]).await;
        player(&db, NOVA, &[]).await;
        let [first, _] = map_with_pictures(&db, "bhop_arcane").await;
        for body in [
            json!({ "image_id": first + 100, "x": 50, "y": 50, "zoom": 1 }),
            json!({ "image_id": first, "x": 101, "y": 50, "zoom": 1 }),
            json!({ "image_id": first, "x": 50, "y": -1, "zoom": 1 }),
            json!({ "image_id": first, "x": 50, "y": 50, "zoom": 0.5 }),
            json!({ "image_id": first, "x": 50, "y": 50, "zoom": 4 }),
            json!({ "image_id": first, "x": 50, "y": 50, "zoom": 1, "url": "elsewhere" }),
        ] {
            assert_eq!(
                send(&db, "PUT", &gabe, GABE, body.clone()).await.status,
                422,
                "{body}"
            );
        }
        let fine = json!({ "image_id": first, "x": 50, "y": 50, "zoom": 1 });
        assert_eq!(send(&db, "PUT", &gabe, NOVA, fine).await.status, 403);
    }

    #[sqlx::test]
    async fn staff_remove_others_backgrounds_with_a_reason_and_a_log_entry(db: PgPool) {
        let gabe = player(&db, GABE, &[]).await;
        let nova = player(&db, NOVA, &[Privilege::ManageBans]).await;
        let [first, _] = map_with_pictures(&db, "bhop_arcane").await;
        let body = json!({ "image_id": first, "x": 50, "y": 50, "zoom": 1 });
        send(&db, "PUT", &gabe, GABE, body).await;

        assert_eq!(
            send(&db, "DELETE", &gabe, NOVA, json!({})).await.status,
            403
        );
        assert_eq!(
            send(&db, "DELETE", &nova, GABE, json!({})).await.status,
            422
        );
        let reason = json!({ "reason": "Offensive" });
        assert_eq!(send(&db, "DELETE", &nova, GABE, reason).await.status, 204);
        assert_eq!(shown(&db, GABE).await, Value::Null);
        let detail: Value = sqlx::query_scalar(
            "SELECT detail FROM staff_log WHERE action = 'remove_player_background' AND target = $1",
        )
        .bind(GABE)
        .fetch_one(&db)
        .await
        .unwrap();
        assert_eq!(detail, json!({ "map": "bhop_arcane", "image": first }));
    }

    #[sqlx::test]
    async fn a_removed_map_picture_takes_its_backgrounds_along(db: PgPool) {
        let gabe = player(&db, GABE, &[]).await;
        let [first, _] = map_with_pictures(&db, "bhop_arcane").await;
        let body = json!({ "image_id": first, "x": 50, "y": 50, "zoom": 1 });
        send(&db, "PUT", &gabe, GABE, body).await;
        sqlx::query("DELETE FROM map_images WHERE id = $1")
            .bind(first)
            .execute(&db)
            .await
            .unwrap();
        assert_eq!(shown(&db, GABE).await, Value::Null);
    }

    #[sqlx::test]
    async fn the_search_finds_maps_with_pictures(db: PgPool) {
        map_with_pictures(&db, "bhop_arcane").await;
        map_with_pictures(&db, "kz_bhop_arcane2").await;
        sqlx::query("INSERT INTO maps (name) VALUES ('bhop_arcane_nopics')")
            .execute(&db)
            .await
            .unwrap();
        let found: Value = test_client::get(&db, "/v1/backgrounds/maps?q=Bhop%20arc")
            .await
            .json();
        let names: Vec<&str> = found
            .as_array()
            .unwrap()
            .iter()
            .map(|map| map["name"].as_str().unwrap())
            .collect();
        assert_eq!(names, ["bhop_arcane", "kz_bhop_arcane2"]);
        assert_eq!(found[0]["images"].as_array().unwrap().len(), 2);
    }
}
