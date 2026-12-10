//! Badge pictures: a frame of one shape in one material, a background, and an emblem, drawn by the API into a
//! small WebP (`draw.rs`) when staff save a badge. The frame set and materials are the lead's pick
//! (`docs/plans/badges.md`, 2026-12-07): four shapes, ten materials, three of them rare.
//!
//! The choices are kept in `badges.art`; the drawn file in `badges.image_key`, named by its content so caches
//! keep it for good; and what it was drawn from in `badges.image_made_from`, a fingerprint of the definitions
//! below and the emblem's file. Changing a shape, a material or `draw.rs` changes the fingerprint, and the pass
//! at startup (`redraw_outdated`) draws every badge that uses it again: definitions live in code, so they only
//! change with a deploy. Shine and shifting colour are added by the site with CSS, so the files stay still.
//!
//! Emblems (`emblem.rs`) are a library in `badge_emblems`, with their files in storage: cut-out pictures,
//! toned onto the material's colours as they're drawn, and square crops of map pictures, drawn as they are.

pub mod draw;
pub mod emblem;

use std::fmt::Write;

use serde::{Deserialize, Serialize};
use serde_json::Value;
use sha2::{Digest, Sha256};
use sqlx::PgPool;
use utoipa::ToSchema;

use crate::storage::{Storage, StorageError};

/// Raise when `draw.rs` changes how pictures look, so every badge is drawn again.
const DESIGN: u32 = 1;

/// A frame's shape. By convention (not enforced): circle for map badges, hexagon for records, shield for skill
/// and milestones, diamond for awards by staff.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, ToSchema)]
#[serde(rename_all = "snake_case")]
pub enum Frame {
    Circle,
    Hexagon,
    Shield,
    Diamond,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, ToSchema)]
#[serde(rename_all = "snake_case")]
pub enum Material {
    Bronze,
    Silver,
    Gold,
    Platinum,
    Emerald,
    Ruby,
    Sapphire,
    Obsidian,
    Crystal,
    Holographic,
}

/// What fills the frame behind the emblem.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, ToSchema)]
#[serde(rename_all = "snake_case")]
pub enum Background {
    /// The site's raised surface.
    Plain,
    /// The surface warmed with the material's colour.
    Tinted,
    /// Faint rays from the centre in the material's colour.
    Rays,
    /// A night sky.
    Stars,
}

/// How the site animates a picture, never the file itself; off for players who turn motion off.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, ToSchema)]
#[serde(rename_all = "snake_case")]
pub enum Shine {
    None,
    /// A band of light crosses it now and then.
    Sweep,
    /// The sweep, and its colours slowly shift.
    Shift,
}

pub type Rgb = [u8; 3];

/// How a material looks. Colours come from the site's tokens (`web/src/ui/tokens.css`) where one fits.
#[derive(Debug)]
pub struct Look {
    pub name: &'static str,
    /// The outline's colour, and the glow's.
    pub line: Rgb,
    /// Colours the outline runs through from top left to bottom right, for finishes that shimmer.
    pub gradient: &'static [Rgb],
    /// Shadow, body and highlight: an emblem's brightness is mapped onto these.
    pub ramp: [Rgb; 3],
    /// The face's centre and edge colours, when not the site's surfaces.
    pub face: Option<(Rgb, Rgb)>,
    /// Kept for the hardest badges; drawn with a second, inner outline so it reads as rare standing still.
    pub rare: bool,
    pub shine: Shine,
}

impl Material {
    pub const ALL: [Self; 10] = [
        Self::Bronze,
        Self::Silver,
        Self::Gold,
        Self::Platinum,
        Self::Emerald,
        Self::Ruby,
        Self::Sapphire,
        Self::Obsidian,
        Self::Crystal,
        Self::Holographic,
    ];

    pub fn look(self) -> &'static Look {
        match self {
            Self::Bronze => &BRONZE,
            Self::Silver => &SILVER,
            Self::Gold => &GOLD,
            Self::Platinum => &PLATINUM,
            Self::Emerald => &EMERALD,
            Self::Ruby => &RUBY,
            Self::Sapphire => &SAPPHIRE,
            Self::Obsidian => &OBSIDIAN,
            Self::Crystal => &CRYSTAL,
            Self::Holographic => &HOLOGRAPHIC,
        }
    }
}

const fn plain(name: &'static str, line: Rgb, ramp: [Rgb; 3]) -> Look {
    Look {
        name,
        line,
        gradient: &[],
        ramp,
        face: None,
        rare: false,
        shine: Shine::None,
    }
}

static BRONZE: Look = plain(
    "Bronze",
    [0xc7, 0x83, 0x4a],
    [[0x2a, 0x15, 0x08], [0xc7, 0x83, 0x4a], [0xff, 0xe1, 0xc4]],
);
static SILVER: Look = plain(
    "Silver",
    [0xb8, 0xc2, 0xcc],
    [[0x1b, 0x24, 0x33], [0xb8, 0xc2, 0xcc], [0xff, 0xff, 0xff]],
);
static GOLD: Look = plain(
    "Gold",
    [0xe8, 0xb9, 0x31],
    [[0x2a, 0x1d, 0x05], [0xe8, 0xb9, 0x31], [0xff, 0xf4, 0xcc]],
);
static PLATINUM: Look = plain(
    "Platinum",
    [0x00, 0xc8, 0xf0],
    [[0x03, 0x1a, 0x24], [0x00, 0xc8, 0xf0], [0xe6, 0xfb, 0xff]],
);
static EMERALD: Look = plain(
    "Emerald",
    [0x4c, 0xc3, 0x8a],
    [[0x05, 0x26, 0x1a], [0x4c, 0xc3, 0x8a], [0xe2, 0xff, 0xf0]],
);
static RUBY: Look = plain(
    "Ruby",
    [0xf0, 0x6a, 0x6a],
    [[0x2a, 0x08, 0x08], [0xf0, 0x6a, 0x6a], [0xff, 0xe3, 0xe3]],
);
static SAPPHIRE: Look = plain(
    "Sapphire",
    [0x5b, 0x8c, 0xff],
    [[0x06, 0x12, 0x2e], [0x5b, 0x8c, 0xff], [0xe6, 0xee, 0xff]],
);
static OBSIDIAN: Look = Look {
    name: "Obsidian",
    line: [0x8b, 0x6c, 0xff],
    gradient: &[],
    ramp: [[0x14, 0x0a, 0x2a], [0x8b, 0x6c, 0xff], [0xef, 0xe9, 0xff]],
    face: Some(([0x24, 0x1c, 0x3d], [0x0b, 0x08, 0x14])),
    rare: true,
    shine: Shine::Sweep,
};
static CRYSTAL: Look = Look {
    name: "Crystal",
    line: [0x9f, 0xe6, 0xff],
    gradient: &[
        [0xff, 0xff, 0xff],
        [0x9f, 0xe6, 0xff],
        [0xe8, 0xfb, 0xff],
        [0x5f, 0xc4, 0xe8],
        [0xff, 0xff, 0xff],
    ],
    ramp: [[0x0b, 0x22, 0x30], [0x9f, 0xe6, 0xff], [0xff, 0xff, 0xff]],
    face: None,
    rare: true,
    shine: Shine::Sweep,
};
static HOLOGRAPHIC: Look = Look {
    name: "Holographic",
    line: [0xb1, 0x8c, 0xff],
    gradient: &[
        [0xff, 0x7f, 0xcf],
        [0xff, 0xd8, 0x6b],
        [0x6b, 0xff, 0xb0],
        [0x5f, 0xd0, 0xff],
        [0xa6, 0x78, 0xff],
        [0xff, 0x7f, 0xcf],
    ],
    ramp: [[0x1a, 0x14, 0x30], [0xc8, 0xb8, 0xff], [0xff, 0xff, 0xff]],
    face: None,
    rare: true,
    shine: Shine::Shift,
};

impl Frame {
    pub const ALL: [Self; 4] = [Self::Circle, Self::Hexagon, Self::Shield, Self::Diamond];

    pub fn name(self) -> &'static str {
        match self {
            Self::Circle => "Circle",
            Self::Hexagon => "Hexagon",
            Self::Shield => "Shield",
            Self::Diamond => "Diamond",
        }
    }
}

impl Background {
    pub const ALL: [Self; 4] = [Self::Plain, Self::Tinted, Self::Rays, Self::Stars];

    pub fn name(self) -> &'static str {
        match self {
            Self::Plain => "Plain",
            Self::Tinted => "Tinted",
            Self::Rays => "Rays",
            Self::Stars => "Stars",
        }
    }
}

/// A badge's picture as staff choose it, and as `badges.art` stores it. Badges saved before pictures were
/// drawn hold a placeholder icon, which stays until staff pick a picture.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, ToSchema)]
#[serde(untagged)]
pub enum ArtChoice {
    Picture(Picture),
    Placeholder(PlaceholderArt),
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, ToSchema)]
#[serde(deny_unknown_fields)]
pub struct Picture {
    pub frame: Frame,
    pub material: Material,
    pub background: Background,
    /// A `badge_emblems` ID.
    pub emblem: i64,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Default, Serialize, Deserialize, ToSchema)]
#[serde(deny_unknown_fields)]
pub struct PlaceholderArt {
    #[serde(default)]
    pub placeholder: Placeholder,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Default, Serialize, Deserialize, ToSchema)]
#[serde(rename_all = "snake_case")]
pub enum Placeholder {
    Map,
    Trophy,
    Timer,
    Layers,
    Flag,
    #[default]
    Star,
    Award,
    Rocket,
}

impl ArtChoice {
    /// From `badges.art`; anything it can't read shows the default placeholder rather than failing a page.
    pub fn stored(value: Value) -> Self {
        serde_json::from_value(value).unwrap_or(Self::Placeholder(PlaceholderArt::default()))
    }

    pub fn to_value(self) -> Value {
        serde_json::to_value(self).expect("serializes")
    }
}

impl Picture {
    /// The picture in words, for the staff log.
    pub fn describe(self, emblem_name: &str) -> String {
        format!(
            "{} {}, {} background, emblem {} ({emblem_name})",
            self.material.look().name,
            self.frame.name().to_lowercase(),
            self.background.name().to_lowercase(),
            self.emblem
        )
    }
}

/// A badge's picture as clients show it.
#[derive(Debug, Clone, Serialize, Deserialize, ToSchema)]
pub struct BadgeArt {
    /// Set until the badge has a drawn picture.
    pub placeholder: Option<Placeholder>,
    pub picture: Option<DrawnPicture>,
}

#[derive(Debug, Clone, Serialize, Deserialize, ToSchema)]
pub struct DrawnPicture {
    /// A 256×256 WebP with transparency; it never changes, so it may be cached for good.
    pub url: String,
    pub frame: Frame,
    pub material: Material,
    pub background: Background,
    pub emblem: i64,
    pub shine: Shine,
}

impl BadgeArt {
    /// From `badges.art` and `badges.image_key`.
    pub fn stored(storage: &Storage, art: Value, image_key: Option<&str>) -> Self {
        match (ArtChoice::stored(art), image_key) {
            (ArtChoice::Picture(picture), Some(key)) => Self {
                placeholder: None,
                picture: Some(DrawnPicture {
                    url: storage.public_url(key),
                    frame: picture.frame,
                    material: picture.material,
                    background: picture.background,
                    emblem: picture.emblem,
                    shine: picture.material.look().shine,
                }),
            },
            (ArtChoice::Placeholder(placeholder), _) => Self {
                placeholder: Some(placeholder.placeholder),
                picture: None,
            },
            // A picture is always drawn before it's recorded, so this is a badge whose file went missing.
            (ArtChoice::Picture(_), None) => Self {
                placeholder: Some(Placeholder::default()),
                picture: None,
            },
        }
    }
}

/// What a picture is drawn from: the design, the definitions it uses and the emblem's file. A badge whose
/// fingerprint differs from its `image_made_from` is drawn again.
pub fn made_from(picture: Picture, emblem_key: &str) -> String {
    let inputs = format!(
        "{DESIGN}|{:?}|{:?}|{:?}|{emblem_key}",
        draw::outline(picture.frame),
        picture.material.look(),
        picture.background
    );
    short_hash(inputs.as_bytes())
}

/// The first 12 hex digits of the SHA-256, as map pictures are named.
pub fn short_hash(bytes: &[u8]) -> String {
    let mut hash = String::with_capacity(12);
    for byte in &Sha256::digest(bytes)[..6] {
        write!(hash, "{byte:02x}").expect("writing to a String can't fail");
    }
    hash
}

/// A drawn picture, stored.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Drawn {
    pub key: String,
    pub made_from: String,
}

#[derive(Debug)]
pub enum DrawError {
    /// The picture names an emblem that isn't in the library.
    NoEmblem,
    Database(sqlx::Error),
    Storage(StorageError),
    /// The emblem's file couldn't be read or the picture drawn; a sentence for the log.
    Drawing(String),
}

impl From<sqlx::Error> for DrawError {
    fn from(error: sqlx::Error) -> Self {
        Self::Database(error)
    }
}

/// An emblem as `draw.rs` takes it, read from storage.
pub async fn load_emblem(
    db: &PgPool,
    storage: &Storage,
    id: i64,
) -> Result<(emblem::Kind, String, image::RgbaImage), DrawError> {
    let row = sqlx::query!("SELECT kind, key FROM badge_emblems WHERE id = $1", id)
        .fetch_optional(db)
        .await?
        .ok_or(DrawError::NoEmblem)?;
    let kind = emblem::Kind::from_name(&row.kind).ok_or(DrawError::NoEmblem)?;
    let bytes = storage.get(&row.key).await.map_err(DrawError::Storage)?;
    let pixels = emblem::decode_stored(&bytes).map_err(DrawError::Drawing)?;
    Ok((kind, row.key, pixels))
}

/// Draws a picture without storing it: the WebP bytes and its fingerprint.
pub async fn render(
    db: &PgPool,
    storage: &Storage,
    picture: Picture,
) -> Result<(Vec<u8>, String), DrawError> {
    let (kind, key, pixels) = load_emblem(db, storage, picture.emblem).await?;
    // Drawing takes a few milliseconds of CPU; off the async workers, it doesn't hold up other requests.
    let webp = tokio::task::spawn_blocking(move || draw::draw(picture, kind, &pixels))
        .await
        .map_err(|error| DrawError::Drawing(error.to_string()))?;
    Ok((webp, made_from(picture, &key)))
}

/// Draws a picture and stores it under a name from its content.
pub async fn draw_and_store(
    db: &PgPool,
    storage: &Storage,
    picture: Picture,
) -> Result<Drawn, DrawError> {
    let (webp, made_from) = render(db, storage, picture).await?;
    let key = format!("badges/art/{}.webp", short_hash(&webp));
    storage
        .put_immutable(&key, "image/webp", None, webp)
        .await
        .map_err(DrawError::Storage)?;
    Ok(Drawn { key, made_from })
}

/// Deletes a replaced picture once no badge uses it (badges with the same picture share its file). A failure
/// leaves an unused file behind, which costs little, so it's logged rather than retried.
pub async fn delete_if_unused(db: &PgPool, storage: &Storage, key: &str) {
    let used = sqlx::query_scalar!(
        r#"SELECT EXISTS (SELECT 1 FROM badges WHERE image_key = $1) AS "used!""#,
        key
    )
    .fetch_one(db)
    .await;
    match used {
        Ok(true) => {}
        Ok(false) => {
            if let Err(error) = storage.delete(key).await {
                tracing::warn!(%key, %error, "couldn't delete a replaced badge picture");
            }
        }
        Err(error) => {
            tracing::warn!(%key, %error, "couldn't check whether a badge picture is used");
        }
    }
}

/// Draws again every badge whose picture was drawn from definitions that have since changed. Runs once at
/// startup, since definitions only change with a deploy; a badge that fails is logged and keeps its old file.
pub async fn redraw_outdated(db: PgPool, storage: Storage) {
    let rows = match sqlx::query!(
        r#"SELECT b.id, b.art, b.image_key, b.image_made_from, e.key AS "emblem_key?"
           FROM badges b
           LEFT JOIN badge_emblems e ON e.id = (b.art->>'emblem')::bigint
           WHERE b.art ? 'frame'"#
    )
    .fetch_all(&db)
    .await
    {
        Ok(rows) => rows,
        Err(error) => {
            tracing::error!(%error, "couldn't list badge pictures to redraw");
            return;
        }
    };
    let mut redrawn = 0;
    for row in rows {
        let ArtChoice::Picture(picture) = ArtChoice::stored(row.art) else {
            continue;
        };
        let Some(emblem_key) = row.emblem_key else {
            tracing::error!(
                badge = row.id,
                "a badge's emblem is missing; its picture isn't redrawn"
            );
            continue;
        };
        if row.image_made_from.as_deref() == Some(made_from(picture, &emblem_key).as_str()) {
            continue;
        }
        let drawn = match draw_and_store(&db, &storage, picture).await {
            Ok(drawn) => drawn,
            Err(error) => {
                tracing::error!(badge = row.id, ?error, "couldn't redraw a badge's picture");
                continue;
            }
        };
        // Only if staff haven't changed the picture meanwhile; their save drew it already.
        let updated = sqlx::query!(
            r#"UPDATE badges SET image_key = $2, image_made_from = $3
               WHERE id = $1 AND image_made_from IS NOT DISTINCT FROM $4"#,
            row.id,
            drawn.key,
            drawn.made_from,
            row.image_made_from
        )
        .execute(&db)
        .await;
        match updated {
            Ok(result) if result.rows_affected() == 1 => {
                redrawn += 1;
                if let Some(old) = row.image_key.filter(|old| *old != drawn.key) {
                    delete_if_unused(&db, &storage, &old).await;
                }
            }
            Ok(_) => delete_if_unused(&db, &storage, &drawn.key).await,
            Err(error) => {
                tracing::error!(badge = row.id, %error, "couldn't record a redrawn badge picture");
            }
        }
    }
    if redrawn > 0 {
        tracing::info!(
            redrawn,
            "redrew badge pictures after a change to their frame or material"
        );
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn stored_art_reads_both_forms_and_falls_back() {
        let picture = ArtChoice::stored(serde_json::json!({
            "frame": "hexagon", "material": "gold", "background": "plain", "emblem": 3
        }));
        assert!(matches!(
            picture,
            ArtChoice::Picture(Picture { emblem: 3, .. })
        ));
        let placeholder = ArtChoice::stored(serde_json::json!({ "placeholder": "timer" }));
        assert_eq!(
            placeholder,
            ArtChoice::Placeholder(PlaceholderArt {
                placeholder: Placeholder::Timer
            })
        );
        // A picture missing a field isn't half-read as a placeholder.
        let broken = ArtChoice::stored(serde_json::json!({ "frame": "hexagon" }));
        assert_eq!(broken, ArtChoice::Placeholder(PlaceholderArt::default()));
        assert_eq!(
            ArtChoice::stored(serde_json::json!({})),
            ArtChoice::Placeholder(PlaceholderArt::default())
        );
    }

    #[test]
    fn the_fingerprint_follows_every_input() {
        let picture = Picture {
            frame: Frame::Hexagon,
            material: Material::Gold,
            background: Background::Plain,
            emblem: 1,
        };
        let base = made_from(picture, "badges/emblems/a.webp");
        assert_eq!(base, made_from(picture, "badges/emblems/a.webp"));
        assert_ne!(base, made_from(picture, "badges/emblems/b.webp"));
        assert_ne!(
            base,
            made_from(
                Picture {
                    frame: Frame::Shield,
                    ..picture
                },
                "badges/emblems/a.webp"
            )
        );
        assert_ne!(
            base,
            made_from(
                Picture {
                    material: Material::Ruby,
                    ..picture
                },
                "badges/emblems/a.webp"
            )
        );
        assert_ne!(
            base,
            made_from(
                Picture {
                    background: Background::Rays,
                    ..picture
                },
                "badges/emblems/a.webp"
            )
        );
        // The emblem's ID doesn't matter, only its file: two IDs can't share a file.
        assert_eq!(
            base,
            made_from(
                Picture {
                    emblem: 2,
                    ..picture
                },
                "badges/emblems/a.webp"
            )
        );
    }
}
