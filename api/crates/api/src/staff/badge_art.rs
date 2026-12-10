//! Badge pictures on the staff side (`manage_badges`): the frames, materials and backgrounds to pick from, the
//! emblem library (search, upload, crop from a map picture) and a preview of a picture before it's saved. The
//! drawing is in `badges/art.rs`; a badge's picture is saved with the badge (`badges.rs`).

use axum::{
    Json,
    body::Bytes,
    extract::{Query, State},
    http::{StatusCode, header},
    response::IntoResponse,
};
use serde::{Deserialize, Serialize};
use serde_json::json;
use sqlx::PgPool;
use utoipa::{IntoParams, ToSchema};

use super::{
    ChangeError,
    access::Staff,
    log::{self, StaffAction},
};
use crate::{
    app::AppState,
    badges::art::{
        self, Background, DrawError, Frame, Material, Picture, Shine,
        emblem::{self, Kind},
    },
    error::{ApiError, ErrorBody},
    json_body::JsonBody,
    maps::image::{LARGE, file_key},
    name_search,
    players::{SteamId64, privileges::Privilege},
    storage::Storage,
};

const MAX_NAME_CHARS: usize = 40;
/// How many emblems a search lists.
const PAGE: i64 = 60;

impl From<DrawError> for ChangeError {
    fn from(error: DrawError) -> Self {
        match error {
            DrawError::NoEmblem => Self::Invalid("there is no such emblem".to_owned()),
            DrawError::Database(error) => Self::Database(error),
            DrawError::Storage(error) => Self::Storage(error),
            DrawError::Drawing(why) => {
                Self::Invalid(format!("the picture couldn't be drawn: {why}"))
            }
        }
    }
}

/// What a badge's picture is made of.
#[derive(Debug, Serialize, Deserialize, ToSchema)]
pub struct ArtOptions {
    pub frames: Vec<FrameOption>,
    /// Common ones first, the rare ones last.
    pub materials: Vec<MaterialOption>,
    pub backgrounds: Vec<BackgroundOption>,
}

#[derive(Debug, Serialize, Deserialize, ToSchema)]
pub struct FrameOption {
    pub key: Frame,
    pub name: String,
}

#[derive(Debug, Serialize, Deserialize, ToSchema)]
pub struct MaterialOption {
    pub key: Material,
    pub name: String,
    /// The outline's colour, `#rrggbb`, for a swatch.
    pub colour: String,
    /// Kept for the hardest badges.
    pub rare: bool,
    pub shine: Shine,
}

#[derive(Debug, Serialize, Deserialize, ToSchema)]
pub struct BackgroundOption {
    pub key: Background,
    pub name: String,
}

/// The frames, materials and backgrounds a badge's picture can use.
#[utoipa::path(
    get,
    path = "/v1/staff/badges/art",
    tag = "staff",
    responses(
        (status = OK, body = ArtOptions),
        (status = UNAUTHORIZED, description = "Not signed in", body = ErrorBody),
        (status = FORBIDDEN, description = "Needs manage_badges", body = ErrorBody),
    ),
)]
pub async fn get_art_options(staff: Staff) -> Result<Json<ArtOptions>, ApiError> {
    staff.require(Privilege::ManageBadges)?;
    Ok(Json(ArtOptions {
        frames: Frame::ALL
            .into_iter()
            .map(|key| FrameOption {
                key,
                name: key.name().to_owned(),
            })
            .collect(),
        materials: Material::ALL
            .into_iter()
            .map(|key| {
                let look = key.look();
                let [r, g, b] = look.line;
                MaterialOption {
                    key,
                    name: look.name.to_owned(),
                    colour: format!("#{r:02x}{g:02x}{b:02x}"),
                    rare: look.rare,
                    shine: look.shine,
                }
            })
            .collect(),
        backgrounds: Background::ALL
            .into_iter()
            .map(|key| BackgroundOption {
                key,
                name: key.name().to_owned(),
            })
            .collect(),
    }))
}

/// Draw a picture without saving it, for the editor's preview.
#[utoipa::path(
    post,
    path = "/v1/staff/badges/art/preview",
    tag = "staff",
    request_body = Picture,
    responses(
        (status = OK, description = "The picture as a 256×256 WebP", content_type = "image/webp", body = PictureFile),
        (status = UNAUTHORIZED, description = "Not signed in", body = ErrorBody),
        (status = FORBIDDEN, description = "Needs manage_badges, from SourceJump's pages", body = ErrorBody),
        (status = UNPROCESSABLE_ENTITY, description = "No such emblem", body = ErrorBody),
    ),
)]
pub async fn preview_art(
    State(state): State<AppState>,
    staff: Staff,
    JsonBody(picture): JsonBody<Picture>,
) -> Result<impl IntoResponse, ApiError> {
    staff.require(Privilege::ManageBadges)?;
    let (webp, _) = art::render(&state.db, &state.storage, picture)
        .await
        .map_err(ChangeError::from)?;
    Ok((
        [
            (header::CONTENT_TYPE, "image/webp"),
            (header::CACHE_CONTROL, "no-store"),
        ],
        webp,
    ))
}

/// A picture's bytes. Only describes a body for the API schema.
#[derive(ToSchema)]
#[schema(value_type = String, format = Binary)]
#[expect(dead_code, reason = "only describes a body for the API schema")]
pub struct PictureFile(Vec<u8>);

/// An emblem in the library.
#[derive(Debug, Serialize, Deserialize, ToSchema)]
pub struct Emblem {
    pub id: i64,
    pub name: String,
    pub kind: EmblemKind,
    /// The emblem's file as stored, before toning: 512×512 WebP.
    pub url: String,
    /// The map a photo was cropped from.
    pub map: Option<String>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, ToSchema)]
#[serde(rename_all = "snake_case")]
pub enum EmblemKind {
    /// A cut-out picture, toned onto the frame's material.
    Cutout,
    /// A crop of a map picture, filling the frame as it is.
    Photo,
}

impl From<Kind> for EmblemKind {
    fn from(kind: Kind) -> Self {
        match kind {
            Kind::Cutout => Self::Cutout,
            Kind::Photo => Self::Photo,
        }
    }
}

#[derive(Debug, Deserialize, IntoParams)]
pub struct EmblemSearch {
    /// Part of an emblem's name; empty lists the newest.
    #[serde(default)]
    q: String,
}

/// Emblems whose names contain the search, those starting with it first; the newest without a search.
#[utoipa::path(
    get,
    path = "/v1/staff/badges/emblems",
    tag = "staff",
    params(EmblemSearch),
    responses(
        (status = OK, body = Vec<Emblem>),
        (status = UNAUTHORIZED, description = "Not signed in", body = ErrorBody),
        (status = FORBIDDEN, description = "Needs manage_badges", body = ErrorBody),
    ),
)]
pub async fn list_emblems(
    State(state): State<AppState>,
    staff: Staff,
    Query(search): Query<EmblemSearch>,
) -> Result<Json<Vec<Emblem>>, ApiError> {
    staff.require(Privilege::ManageBadges)?;
    let q = search.q.trim();
    let contains = name_search::contains_pattern(q);
    let starts = &contains[1..];
    let rows = sqlx::query!(
        r#"SELECT e.id, e.name, e.kind, e.key, m.name AS "map?"
           FROM badge_emblems e LEFT JOIN maps m ON m.id = e.map_id
           WHERE e.name ILIKE $1
           ORDER BY e.name ILIKE $2 DESC, CASE WHEN $3 THEN e.id END DESC, e.name, e.id
           LIMIT $4"#,
        contains,
        starts,
        q.is_empty(),
        PAGE
    )
    .fetch_all(&state.db)
    .await?;
    Ok(Json(
        rows.into_iter()
            .filter_map(|row| {
                Some(Emblem {
                    id: row.id,
                    name: row.name,
                    kind: Kind::from_name(&row.kind)?.into(),
                    url: state.storage.public_url(&row.key),
                    map: row.map,
                })
            })
            .collect(),
    ))
}

fn checked_name(name: &str) -> Result<&str, ChangeError> {
    let name = name.trim();
    if name.is_empty() || name.chars().count() > MAX_NAME_CHARS {
        return Err(ChangeError::Invalid(format!(
            "give the emblem a name of 1 to {MAX_NAME_CHARS} characters"
        )));
    }
    Ok(name)
}

/// Stores a processed emblem and adds it to the library, logged. A picture already there is refused.
async fn add_emblem(
    db: &PgPool,
    storage: &Storage,
    actor: Option<SteamId64>,
    name: &str,
    kind: Kind,
    processed: emblem::Processed,
    map: Option<(i64, String)>,
) -> Result<Emblem, ChangeError> {
    let existing = sqlx::query_scalar!(
        "SELECT name FROM badge_emblems WHERE key = $1",
        processed.key
    )
    .fetch_optional(db)
    .await?;
    if let Some(existing) = existing {
        return Err(ChangeError::Invalid(format!(
            "that picture is already in the library, as {existing}"
        )));
    }
    storage
        .put_immutable(&processed.key, "image/webp", None, processed.webp)
        .await
        .map_err(ChangeError::Storage)?;
    let mut tx = db.begin().await?;
    let id = sqlx::query_scalar!(
        "INSERT INTO badge_emblems (name, kind, key, map_id, added_by) VALUES ($1, $2, $3, $4, $5) RETURNING id",
        name,
        kind.name(),
        processed.key,
        map.as_ref().map(|(id, _)| *id),
        actor.map(SteamId64::get)
    )
    .fetch_one(&mut *tx)
    .await
    .map_err(|error| match ChangeError::from(error) {
        // Two staff adding the same picture at once.
        ChangeError::Stale => ChangeError::Invalid("that picture is already in the library".to_owned()),
        other => other,
    })?;
    let map_name = map.map(|(_, name)| name);
    log::record(
        &mut tx,
        log::Entry {
            actor,
            action: StaffAction::AddBadgeEmblem,
            target: &id.to_string(),
            reason: None,
            detail: json!({ "name": name, "kind": kind.name(), "map": map_name }),
        },
    )
    .await?;
    tx.commit().await?;
    Ok(Emblem {
        id,
        name: name.to_owned(),
        kind: kind.into(),
        url: storage.public_url(&processed.key),
        map: map_name,
    })
}

/// Adds a cut-out emblem from an upload (or a file, from the command line).
pub async fn add_cutout(
    db: &PgPool,
    storage: &Storage,
    actor: Option<SteamId64>,
    name: &str,
    upload: Vec<u8>,
) -> Result<Emblem, ChangeError> {
    let name = checked_name(name)?;
    let processed = tokio::task::spawn_blocking(move || emblem::cut_out(&upload))
        .await
        .map_err(|error| ChangeError::Invalid(format!("the image couldn't be processed: {error}")))?
        .map_err(ChangeError::Invalid)?;
    add_emblem(db, storage, actor, name, Kind::Cutout, processed, None).await
}

#[derive(Debug, Deserialize, IntoParams)]
pub struct EmblemUploadParams {
    /// 1 to 40 characters, for finding it again.
    name: String,
}

/// The picture's bytes, sent as the whole request body. Only describes the body for the API schema.
#[derive(ToSchema)]
#[schema(value_type = String, format = Binary)]
#[expect(
    dead_code,
    reason = "only describes the request body for the API schema"
)]
pub struct EmblemUpload(Vec<u8>);

/// Add an emblem to the library: the request body is the picture (PNG, JPEG or WebP, up to 4 MB, 128 to 4096
/// pixels a side) on a transparent background or one plain colour, which is removed. SourceJump trims it,
/// centres it in a 512-pixel square and tones it onto each badge's material as it draws.
#[utoipa::path(
    post,
    path = "/v1/staff/badges/emblems",
    tag = "staff",
    params(EmblemUploadParams),
    request_body(content = EmblemUpload, content_type = "image/*"),
    responses(
        (status = CREATED, body = Emblem),
        (status = UNAUTHORIZED, description = "Not signed in", body = ErrorBody),
        (status = FORBIDDEN, description = "Needs manage_badges, from SourceJump's pages", body = ErrorBody),
        (status = PAYLOAD_TOO_LARGE, description = "Over 4 MB"),
        (status = UNPROCESSABLE_ENTITY, description = "Not a usable picture, or already in the library; the error says why", body = ErrorBody),
    ),
)]
pub async fn post_emblem(
    State(state): State<AppState>,
    staff: Staff,
    Query(params): Query<EmblemUploadParams>,
    body: Bytes,
) -> Result<(StatusCode, Json<Emblem>), ApiError> {
    staff.require(Privilege::ManageBadges)?;
    let emblem = add_cutout(
        &state.db,
        &state.storage,
        Some(staff.steamid64),
        &params.name,
        body.to_vec(),
    )
    .await?;
    Ok((StatusCode::CREATED, Json(emblem)))
}

/// A square of one of a map's pictures, in pixels of its 1920×1080 file.
#[derive(Debug, Serialize, Deserialize, ToSchema)]
pub struct MapCropRequest {
    /// The map picture's ID.
    pub image_id: i64,
    pub left: u32,
    pub top: u32,
    /// At least 256.
    pub side: u32,
    /// Defaults to the map's name.
    pub name: Option<String>,
}

/// Add a photo emblem: a square crop of one of a map's pictures, kept as its own file, for a map badge.
#[utoipa::path(
    post,
    path = "/v1/staff/badges/emblems/map-crop",
    tag = "staff",
    request_body = MapCropRequest,
    responses(
        (status = CREATED, body = Emblem),
        (status = UNAUTHORIZED, description = "Not signed in", body = ErrorBody),
        (status = FORBIDDEN, description = "Needs manage_badges, from SourceJump's pages", body = ErrorBody),
        (status = NOT_FOUND, description = "No such map picture", body = ErrorBody),
        (status = UNPROCESSABLE_ENTITY, description = "The crop is too small or outside the picture, or already in the library", body = ErrorBody),
    ),
)]
pub async fn post_map_crop(
    State(state): State<AppState>,
    staff: Staff,
    JsonBody(request): JsonBody<MapCropRequest>,
) -> Result<(StatusCode, Json<Emblem>), ApiError> {
    staff.require(Privilege::ManageBadges)?;
    let picture = sqlx::query!(
        "SELECT i.key, m.id AS map_id, m.name AS map FROM map_images i JOIN maps m ON m.id = i.map_id WHERE i.id = $1",
        request.image_id
    )
    .fetch_optional(&state.db)
    .await?
    .ok_or(ApiError::NotFound("there is no such map picture"))?;
    let name = checked_name(request.name.as_deref().unwrap_or(&picture.map))?.to_owned();
    let file = state
        .storage
        .get(&file_key(&picture.key, LARGE))
        .await
        .map_err(ChangeError::Storage)?;
    let (left, top, side) = (request.left, request.top, request.side);
    let processed = tokio::task::spawn_blocking(move || emblem::crop_photo(&file, left, top, side))
        .await
        .map_err(|error| ChangeError::Invalid(format!("the picture couldn't be cropped: {error}")))?
        .map_err(ChangeError::Invalid)?;
    let emblem = add_emblem(
        &state.db,
        &state.storage,
        Some(staff.steamid64),
        &name,
        Kind::Photo,
        processed,
        Some((picture.map_id, picture.map)),
    )
    .await?;
    Ok((StatusCode::CREATED, Json(emblem)))
}

#[cfg(test)]
mod tests {
    use axum::{body::Body, http::Request};
    use serde_json::{Value, json};
    use sqlx::PgPool;

    use super::super::badges::tests::{STAFF, logged, make_badge};
    use crate::{
        app::AppState,
        auth::sessions,
        badges::art::emblem::tests::disc_png,
        players::privileges::Privilege,
        staff::maps::tests::session,
        test_client::{self, TestResponse},
    };

    /// Sends through `state`, so the files it stores can be checked; `body` is a picture or JSON.
    async fn send(
        state: &AppState,
        method: &str,
        path: &str,
        token: Option<&str>,
        body: Option<(&str, Vec<u8>)>,
    ) -> TestResponse {
        let mut request = Request::builder()
            .method(method)
            .uri(path)
            .header("origin", "https://sourcejump.test");
        if let Some(token) = token {
            request = request.header("cookie", format!("{}={token}", sessions::COOKIE));
        }
        if let Some((content_type, _)) = &body {
            request = request.header("content-type", *content_type);
        }
        let body = body.map_or_else(Body::empty, |(_, bytes)| Body::from(bytes));
        test_client::send_to(state.clone(), request.body(body).unwrap()).await
    }

    fn json_body(value: &Value) -> (&'static str, Vec<u8>) {
        ("application/json", value.to_string().into_bytes())
    }

    fn text(response: &TestResponse) -> String {
        String::from_utf8_lossy(&response.body).into_owned()
    }

    async fn category(db: &PgPool) -> i64 {
        sqlx::query_scalar!("SELECT id FROM badge_categories ORDER BY id LIMIT 1")
            .fetch_one(db)
            .await
            .unwrap()
    }

    #[sqlx::test]
    async fn every_picture_route_needs_manage_badges(db: PgPool) {
        let state = AppState::for_tests(db.clone());
        let maps_only = session(&db, STAFF, &[Privilege::ManageMaps]).await;
        let picture =
            json!({ "frame": "circle", "material": "gold", "background": "plain", "emblem": 1 });
        let crop = json!({ "image_id": 1, "left": 0, "top": 0, "side": 300 });
        for token in [None, Some(maps_only.as_str())] {
            let expected = if token.is_none() { 401 } else { 403 };
            for (method, path, body) in [
                ("GET", "/v1/staff/badges/art", None),
                ("GET", "/v1/staff/badges/emblems?q=", None),
                (
                    "POST",
                    "/v1/staff/badges/art/preview",
                    Some(json_body(&picture)),
                ),
                (
                    "POST",
                    "/v1/staff/badges/emblems/map-crop",
                    Some(json_body(&crop)),
                ),
                (
                    "POST",
                    "/v1/staff/badges/emblems?name=x",
                    Some(("image/png", disc_png(300, true))),
                ),
            ] {
                let response = send(&state, method, path, token, body).await;
                assert_eq!(response.status, expected, "{method} {path}");
            }
        }
        assert!(state.storage.objects.lock().unwrap().is_empty());
        assert_eq!(logged(&db).await.len(), 0);
    }

    #[sqlx::test]
    async fn staff_add_an_emblem_preview_and_save_a_picture(db: PgPool) {
        let state = AppState::for_tests(db.clone());
        let session_token = session(&db, STAFF, &[Privilege::ManageBadges]).await;
        let token = Some(session_token.as_str());
        let upload = |name: &str, bytes: Vec<u8>| {
            let path = format!("/v1/staff/badges/emblems?name={name}");
            let state = state.clone();
            async move { send(&state, "POST", &path, token, Some(("image/png", bytes))).await }
        };

        let options = send(&state, "GET", "/v1/staff/badges/art", token, None).await;
        assert_eq!(options.status, 200);
        assert_eq!(
            options.json::<Value>()["materials"]
                .as_array()
                .unwrap()
                .len(),
            10
        );

        // Bad uploads are refused and add nothing; the same picture is only added once.
        let refused = upload("Junk", b"not a picture".to_vec()).await;
        assert_eq!(refused.status, 422);
        let added = upload("Disc", disc_png(400, true)).await;
        assert_eq!(added.status, 201, "{}", text(&added));
        let emblem = added.json::<Value>()["id"].as_i64().unwrap();
        let again = upload("Again", disc_png(400, true)).await;
        assert_eq!(again.status, 422);
        assert!(
            text(&again).contains("already in the library, as Disc"),
            "{}",
            text(&again)
        );
        let found = send(&state, "GET", "/v1/staff/badges/emblems?q=dis", token, None).await;
        assert_eq!(found.json::<Value>().as_array().unwrap().len(), 1);

        // The preview draws without storing anything new.
        let stored = state.storage.objects.lock().unwrap().len();
        let picture = json!({ "frame": "hexagon", "material": "crystal", "background": "rays", "emblem": emblem });
        let preview = send(
            &state,
            "POST",
            "/v1/staff/badges/art/preview",
            token,
            Some(json_body(&picture)),
        )
        .await;
        assert_eq!(preview.status, 200, "{}", text(&preview));
        assert_eq!(&preview.body[8..12], b"WEBP");
        assert_eq!(state.storage.objects.lock().unwrap().len(), stored);
        let missing = json!({ "frame": "hexagon", "material": "gold", "background": "plain", "emblem": emblem + 99 });
        let missing = send(
            &state,
            "POST",
            "/v1/staff/badges/art/preview",
            token,
            Some(json_body(&missing)),
        )
        .await;
        assert_eq!(missing.status, 422);

        // A badge saved with a picture gets its file, and the change is logged in words.
        let id = make_badge(&db, &session_token, "Pictured", json!({ "kind": "manual" })).await;
        let edit = |art: &Value| json!({ "name": "Pictured", "description": "Test.", "rule": { "kind": "manual" }, "art": art });
        let mut body = edit(&picture);
        body["category_id"] = json!(category(&db).await);
        let saved = send(
            &state,
            "PUT",
            &format!("/v1/staff/badges/{id}"),
            token,
            Some(json_body(&body)),
        )
        .await;
        assert_eq!(saved.status, 204, "{}", text(&saved));
        let key = sqlx::query_scalar!("SELECT image_key FROM badges WHERE id = $1", id)
            .fetch_one(&db)
            .await
            .unwrap()
            .unwrap();
        assert!(state.storage.objects.lock().unwrap().contains_key(&key));
        let detail = sqlx::query_scalar!(
            "SELECT detail FROM staff_log WHERE action = 'edit_badge' ORDER BY id DESC LIMIT 1"
        )
        .fetch_one(&db)
        .await
        .unwrap();
        assert_eq!(detail["changed"], json!(["art"]));
        assert_eq!(
            detail["picture"],
            format!("Crystal hexagon, rays background, emblem {emblem} (Disc)")
        );
        assert_eq!(detail["before"]["picture"], "placeholder icon (trophy)");
        assert!(
            logged(&db)
                .await
                .iter()
                .any(|(action, _, _)| action == "add_badge_emblem")
        );

        // The public list shows the drawn picture.
        let list = send(&state, "GET", "/v1/badges", None, None)
            .await
            .json::<Value>();
        let art = &list["categories"][0]["badges"][0]["art"];
        assert_eq!(art["picture"]["shine"], "sweep");
        assert!(art["picture"]["url"].as_str().unwrap().ends_with(&key));

        // A new picture replaces the file; the old one goes, as no other badge uses it.
        let mut body = edit(
            &json!({ "frame": "hexagon", "material": "gold", "background": "rays", "emblem": emblem }),
        );
        body["category_id"] = json!(category(&db).await);
        let saved = send(
            &state,
            "PUT",
            &format!("/v1/staff/badges/{id}"),
            token,
            Some(json_body(&body)),
        )
        .await;
        assert_eq!(saved.status, 204);
        assert!(!state.storage.objects.lock().unwrap().contains_key(&key));
    }

    #[sqlx::test]
    async fn staff_crop_a_map_picture_into_a_photo_emblem(db: PgPool) {
        let state = AppState::for_tests(db.clone());
        let token = session(&db, STAFF, &[Privilege::ManageBadges]).await;
        let image = sqlx::query_scalar!(
            "WITH m AS (INSERT INTO maps (name) VALUES ('bhop_crop') RETURNING id)
             INSERT INTO map_images (map_id, key, position) SELECT id, 'maps/bhop_crop/0123456789ab', 0 FROM m RETURNING id"
        )
        .fetch_one(&db)
        .await
        .unwrap();
        let picture = image::RgbaImage::from_pixel(1920, 1080, image::Rgba([40, 90, 160, 255]));
        let webp = webp::Encoder::from_rgba(&picture, 1920, 1080)
            .encode(80.0)
            .to_vec();
        state
            .storage
            .objects
            .lock()
            .unwrap()
            .insert("maps/bhop_crop/0123456789ab-1920.webp".to_owned(), webp);

        let outside = json!({ "image_id": image, "left": 1800, "top": 0, "side": 400 });
        let outside = send(
            &state,
            "POST",
            "/v1/staff/badges/emblems/map-crop",
            Some(&token),
            Some(json_body(&outside)),
        )
        .await;
        assert_eq!(outside.status, 422, "{}", text(&outside));
        let missing = json!({ "image_id": image + 1, "left": 0, "top": 0, "side": 400 });
        let missing = send(
            &state,
            "POST",
            "/v1/staff/badges/emblems/map-crop",
            Some(&token),
            Some(json_body(&missing)),
        )
        .await;
        assert_eq!(missing.status, 404);

        let crop = json!({ "image_id": image, "left": 600, "top": 100, "side": 800 });
        let added = send(
            &state,
            "POST",
            "/v1/staff/badges/emblems/map-crop",
            Some(&token),
            Some(json_body(&crop)),
        )
        .await;
        assert_eq!(added.status, 201, "{}", text(&added));
        let emblem: Value = added.json();
        assert_eq!(emblem["kind"], "photo");
        assert_eq!(emblem["name"], "bhop_crop");
        assert_eq!(emblem["map"], "bhop_crop");
        let detail =
            sqlx::query_scalar!("SELECT detail FROM staff_log WHERE action = 'add_badge_emblem'")
                .fetch_one(&db)
                .await
                .unwrap();
        assert_eq!(
            detail,
            json!({ "name": "bhop_crop", "kind": "photo", "map": "bhop_crop" })
        );
    }

    #[sqlx::test]
    async fn a_changed_definition_redraws_the_picture(db: PgPool) {
        let state = AppState::for_tests(db.clone());
        let token = session(&db, STAFF, &[Privilege::ManageBadges]).await;
        let added = send(
            &state,
            "POST",
            "/v1/staff/badges/emblems?name=Disc",
            Some(&token),
            Some(("image/png", disc_png(400, true))),
        )
        .await;
        let emblem = added.json::<Value>()["id"].as_i64().unwrap();
        let id = make_badge(&db, &token, "Pictured", json!({ "kind": "manual" })).await;
        let body = json!({ "name": "Pictured", "description": "Test.", "category_id": category(&db).await,
                           "rule": { "kind": "manual" },
                           "art": { "frame": "circle", "material": "ruby", "background": "plain", "emblem": emblem } });
        let saved = send(
            &state,
            "PUT",
            &format!("/v1/staff/badges/{id}"),
            Some(&token),
            Some(json_body(&body)),
        )
        .await;
        assert_eq!(saved.status, 204);
        // As if the ruby or circle definition had changed since it was drawn.
        sqlx::query!(
            "UPDATE badges SET image_made_from = 'old' WHERE id = $1",
            id
        )
        .execute(&db)
        .await
        .unwrap();
        crate::badges::art::redraw_outdated(db.clone(), state.storage.clone()).await;
        let made_from = sqlx::query_scalar!("SELECT image_made_from FROM badges WHERE id = $1", id)
            .fetch_one(&db)
            .await
            .unwrap();
        assert_ne!(made_from.as_deref(), Some("old"));
        assert!(made_from.is_some());
    }
}
