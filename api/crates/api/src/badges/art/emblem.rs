//! Badge emblems: the library staff pick from (`badge_emblems`). Two kinds:
//! - a cut-out: a picture on a transparent background (generated with `scripts/badge-emblems.py`, or a staff
//!   member's own), trimmed and centred in a 512-pixel square, and toned onto a material's colours as it's drawn;
//! - a photo: a square crop of one of a map's pictures, which fills the frame as it is. It's kept as its own
//!   file, so the badge doesn't change if the map's picture is replaced.
//!
//! Each is stored once as WebP under a name from its content (`badges/emblems/<hash>.webp`), lossless for
//! cut-outs so toning has every detail to work with. Uploads are checked here, once: type, size, dimensions.

// Pixel positions and colour sums move between whole and fractional numbers; all are clamped to their
// range before they become bytes.
#![allow(
    clippy::cast_precision_loss,
    clippy::cast_possible_truncation,
    clippy::cast_sign_loss
)]

use std::io::Cursor;

use image::{
    ImageFormat, ImageReader, Limits, Rgba, RgbaImage,
    imageops::{self, FilterType},
};

use super::{Rgb, short_hash};

/// The largest upload accepted, in bytes. A 2048-pixel PNG emblem is well under this.
pub const MAX_UPLOAD_BYTES: usize = 4 * 1024 * 1024;
/// An upload's shorter side may be no smaller: below this an emblem looks soft at the size it's drawn.
pub const MIN_SIDE: u32 = 128;
/// An upload's longer side may be no larger; bounds what the decoder allocates.
pub const MAX_SIDE: u32 = 4096;
/// A stored emblem's side, in pixels: twice what the largest frame draws it at.
pub const STORED: u32 = 512;
/// How much of the stored square a cut-out's longer side fills, as `badge-emblems.py split` does.
const FILL: f32 = 0.84;
/// A map crop's side may be no smaller, in pixels of the map picture's 1920×1080 file.
pub const MIN_CROP: u32 = 256;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Kind {
    Cutout,
    Photo,
}

impl Kind {
    pub fn name(self) -> &'static str {
        match self {
            Self::Cutout => "cutout",
            Self::Photo => "photo",
        }
    }

    pub fn from_name(name: &str) -> Option<Self> {
        [Self::Cutout, Self::Photo]
            .into_iter()
            .find(|kind| kind.name() == name)
    }
}

/// An emblem ready to store.
#[derive(Debug)]
pub struct Processed {
    pub webp: Vec<u8>,
    pub key: String,
}

impl Processed {
    fn new(webp: Vec<u8>) -> Self {
        let key = format!("badges/emblems/{}.webp", short_hash(&webp));
        Self { webp, key }
    }
}

/// Reads an upload and makes it a cut-out emblem. The error is a sentence for the staff member.
pub fn cut_out(upload: &[u8]) -> Result<Processed, String> {
    if upload.len() > MAX_UPLOAD_BYTES {
        return Err("the image is over 4 MB".to_owned());
    }
    let mut reader = ImageReader::new(Cursor::new(upload))
        .with_guessed_format()
        .map_err(|_| "the image couldn't be read".to_owned())?;
    if !matches!(
        reader.format(),
        Some(ImageFormat::Png | ImageFormat::Jpeg | ImageFormat::WebP)
    ) {
        return Err("upload a PNG, JPEG or WebP image".to_owned());
    }
    let mut limits = Limits::default();
    limits.max_image_width = Some(MAX_SIDE);
    limits.max_image_height = Some(MAX_SIDE);
    limits.max_alloc = Some(256 * 1024 * 1024);
    reader.limits(limits);
    let image = reader
        .decode()
        .map_err(|_| {
            format!(
                "the image couldn't be read; it may be damaged or over {MAX_SIDE} pixels a side"
            )
        })?
        .to_rgba8();
    let (width, height) = image.dimensions();
    if width.min(height) < MIN_SIDE {
        return Err(format!(
            "the image is {width}×{height}; it needs at least {MIN_SIDE} pixels a side"
        ));
    }

    let keyed = if has_transparency(&image) {
        image
    } else {
        key_out(image)?
    };
    let Some((left, top, right, bottom)) = visible_box(&keyed) else {
        return Err("nothing is left once the background is removed".to_owned());
    };
    let trimmed = imageops::crop_imm(&keyed, left, top, right - left, bottom - top).to_image();
    let scale = STORED as f32 * FILL / trimmed.width().max(trimmed.height()) as f32;
    let fitted = resize(
        &trimmed,
        ((trimmed.width() as f32 * scale).round() as u32).max(1),
        ((trimmed.height() as f32 * scale).round() as u32).max(1),
    );
    let mut square = RgbaImage::new(STORED, STORED);
    imageops::overlay(
        &mut square,
        &fitted,
        i64::from((STORED - fitted.width()) / 2),
        i64::from((STORED - fitted.height()) / 2),
    );
    clear_hidden(&mut square);
    Ok(Processed::new(
        webp::Encoder::from_rgba(&square, STORED, STORED)
            .encode_lossless()
            .to_vec(),
    ))
}

/// Crops a square from a map picture (its 1920×1080 file) and makes it a photo emblem.
pub fn crop_photo(picture: &[u8], left: u32, top: u32, side: u32) -> Result<Processed, String> {
    let image = image::load_from_memory_with_format(picture, ImageFormat::WebP)
        .map_err(|_| "the map's picture couldn't be read".to_owned())?
        .to_rgba8();
    let (width, height) = image.dimensions();
    if side < MIN_CROP {
        return Err(format!("crop at least {MIN_CROP} pixels square"));
    }
    if left.checked_add(side).is_none_or(|right| right > width)
        || top.checked_add(side).is_none_or(|bottom| bottom > height)
    {
        return Err(format!(
            "the crop must lie inside the picture ({width}×{height})"
        ));
    }
    let crop = imageops::crop_imm(&image, left, top, side, side).to_image();
    let square = resize(&crop, STORED, STORED);
    Ok(Processed::new(
        webp::Encoder::from_rgba(&square, STORED, STORED)
            .encode(90.0)
            .to_vec(),
    ))
}

/// A stored emblem's pixels.
pub fn decode_stored(webp: &[u8]) -> Result<RgbaImage, String> {
    Ok(image::load_from_memory_with_format(webp, ImageFormat::WebP)
        .map_err(|error| format!("reading the emblem: {error}"))?
        .to_rgba8())
}

/// Whether a picture already has a transparent background: at least 1% of it see-through.
fn has_transparency(image: &RgbaImage) -> bool {
    let clear = image.pixels().filter(|pixel| pixel[3] < 128).count();
    clear * 100 >= image.pixels().len()
}

/// Makes a plain background transparent: the colour of the four corners, with a soft edge. A picture whose
/// corners differ has no plain background to remove.
fn key_out(mut image: RgbaImage) -> Result<RgbaImage, String> {
    let (width, height) = image.dimensions();
    let corners = [
        (0, 0),
        (width - 1, 0),
        (0, height - 1),
        (width - 1, height - 1),
    ]
    .map(|(x, y)| image.get_pixel(x, y).0.map(f32::from));
    let background = [0, 1, 2].map(|i| corners.iter().map(|corner| corner[i]).sum::<f32>() / 4.0);
    let distance = |pixel: [f32; 4]| {
        ((pixel[0] - background[0]).powi(2)
            + (pixel[1] - background[1]).powi(2)
            + (pixel[2] - background[2]).powi(2))
        .sqrt()
    };
    if corners.iter().any(|corner| distance(*corner) > 40.0) {
        return Err("give it a transparent background, or one plain colour".to_owned());
    }
    for pixel in image.pixels_mut() {
        let away = distance(pixel.0.map(f32::from));
        let alpha = ((away - 30.0) / 50.0).clamp(0.0, 1.0);
        pixel[3] = (f32::from(pixel[3]) * alpha).round() as u8;
    }
    Ok(image)
}

/// The box around everything clearly visible: left, top, right, bottom (exclusive).
fn visible_box(image: &RgbaImage) -> Option<(u32, u32, u32, u32)> {
    let mut found: Option<(u32, u32, u32, u32)> = None;
    for (x, y, pixel) in image.enumerate_pixels() {
        if pixel[3] > 24 {
            found = Some(match found {
                None => (x, y, x + 1, y + 1),
                Some((l, t, r, b)) => (l.min(x), t.min(y), r.max(x + 1), b.max(y + 1)),
            });
        }
    }
    found.filter(|(l, t, r, b)| r - l >= 8 && b - t >= 8)
}

/// Fully transparent pixels hold no colour, so they compress to nothing.
fn clear_hidden(image: &mut RgbaImage) {
    for pixel in image.pixels_mut() {
        if pixel[3] == 0 {
            *pixel = Rgba([0, 0, 0, 0]);
        }
    }
}

/// Resizes with the colours weighted by their opacity, so see-through pixels don't leave a dark fringe.
pub fn resize(image: &RgbaImage, width: u32, height: u32) -> RgbaImage {
    let premultiplied = RgbaImage::from_fn(image.width(), image.height(), |x, y| {
        let [r, g, b, a] = image.get_pixel(x, y).0;
        let scale = |channel: u8| ((u16::from(channel) * u16::from(a) + 127) / 255) as u8;
        Rgba([scale(r), scale(g), scale(b), a])
    });
    let mut sized = imageops::resize(&premultiplied, width, height, FilterType::Lanczos3);
    for pixel in sized.pixels_mut() {
        let a = pixel[3];
        if a == 0 {
            *pixel = Rgba([0, 0, 0, 0]);
        } else {
            for channel in 0..3 {
                pixel[channel] = ((u16::from(pixel[channel]) * 255 + u16::from(a) / 2)
                    / u16::from(a))
                .min(255) as u8;
            }
        }
    }
    sized
}

/// Recolours an emblem onto a ramp (shadow, body, highlight), stretching its own brightness range first so its
/// detail survives; as `badge-emblems.py tone` does, so library pictures look as they did in the mockup.
pub fn tone(emblem: &RgbaImage, ramp: [Rgb; 3]) -> RgbaImage {
    let grey = |pixel: &Rgba<u8>| {
        ((u32::from(pixel[0]) * 299 + u32::from(pixel[1]) * 587 + u32::from(pixel[2]) * 114 + 500)
            / 1000) as usize
    };
    let mut histogram = [0usize; 256];
    for pixel in emblem.pixels().filter(|pixel| pixel[3] > 128) {
        histogram[grey(pixel)] += 1;
    }
    let total: usize = histogram.iter().sum();
    // The darkest and brightest 2% are left out, so a few stray pixels don't flatten the rest.
    let cut = total / 50;
    let mut running = 0;
    let low = histogram.iter().position(|count| {
        running += count;
        running > cut
    });
    running = 0;
    let high = histogram.iter().rposition(|count| {
        running += count;
        running > cut
    });
    let (low, high) = match (low, high) {
        (Some(low), Some(high)) if high > low => (low as f32, high as f32),
        _ => (0.0, 255.0),
    };
    let [dark, mid, light] = ramp.map(|rgb| rgb.map(f32::from));
    RgbaImage::from_fn(emblem.width(), emblem.height(), |x, y| {
        let pixel = emblem.get_pixel(x, y);
        let value = ((grey(pixel) as f32 - low) * 255.0 / (high - low)).clamp(0.0, 255.0);
        let (from, to, t) = if value <= 127.0 {
            (dark, mid, value / 127.0)
        } else {
            (mid, light, (value - 127.0) / 128.0)
        };
        let channel = |i: usize| (from[i] + (to[i] - from[i]) * t).round().clamp(0.0, 255.0) as u8;
        Rgba([channel(0), channel(1), channel(2), pixel[3]])
    })
}

#[cfg(test)]
pub mod tests {
    use image::{DynamicImage, RgbImage};

    use super::*;

    fn encode(image: &DynamicImage, format: ImageFormat) -> Vec<u8> {
        let mut bytes = Cursor::new(Vec::new());
        image.write_to(&mut bytes, format).unwrap();
        bytes.into_inner()
    }

    /// A square PNG: a disc on a transparent background, or on a plain colour.
    pub fn disc_png(side: u32, transparent: bool) -> Vec<u8> {
        let image = RgbaImage::from_fn(side, side, |x, y| {
            let centre = side as f32 / 2.0;
            if (x as f32 - centre).hypot(y as f32 - centre) < side as f32 / 4.0 {
                Rgba([220, 160, 40, 255])
            } else if transparent {
                Rgba([0, 0, 0, 0])
            } else {
                Rgba([0, 255, 0, 255])
            }
        });
        encode(&DynamicImage::ImageRgba8(image), ImageFormat::Png)
    }

    #[test]
    fn a_cut_out_is_trimmed_and_centred_in_the_stored_square() {
        for transparent in [true, false] {
            let processed = cut_out(&disc_png(600, transparent)).unwrap();
            let stored = decode_stored(&processed.webp).unwrap();
            assert_eq!(stored.dimensions(), (STORED, STORED));
            assert_eq!(stored.get_pixel(0, 0)[3], 0);
            assert_eq!(stored.get_pixel(256, 256)[3], 255);
            // The disc fills 84% of the square once trimmed.
            let (left, _, right, _) = visible_box(&stored).unwrap();
            let filled = (right - left) as f32 / STORED as f32;
            assert!((0.8..0.88).contains(&filled), "{filled}");
            assert!(processed.key.starts_with("badges/emblems/"));
        }
    }

    #[test]
    fn bad_uploads_are_refused() {
        // Not a picture, or a kind not taken.
        assert!(cut_out(b"not an image").is_err());
        let gif = b"GIF89a\x01\x00\x01\x00\x00\x00\x00;";
        assert!(cut_out(gif).unwrap_err().contains("PNG, JPEG or WebP"));
        // Too large a file, too small a picture.
        assert!(
            cut_out(&vec![0; MAX_UPLOAD_BYTES + 1])
                .unwrap_err()
                .contains("4 MB")
        );
        assert!(cut_out(&disc_png(100, true)).unwrap_err().contains("128"));
        // A busy background, with nothing plain to remove.
        let busy = RgbImage::from_fn(300, 300, |x, y| {
            image::Rgb([(x * 255 / 299) as u8, (y * 255 / 299) as u8, 90])
        });
        let busy = encode(&DynamicImage::ImageRgb8(busy), ImageFormat::Png);
        assert!(cut_out(&busy).unwrap_err().contains("plain colour"));
        // Nothing but background.
        let empty = encode(
            &DynamicImage::ImageRgba8(RgbaImage::new(300, 300)),
            ImageFormat::Png,
        );
        assert!(cut_out(&empty).unwrap_err().contains("nothing is left"));
    }

    #[test]
    fn the_same_upload_gets_the_same_name() {
        let upload = disc_png(400, true);
        assert_eq!(cut_out(&upload).unwrap().key, cut_out(&upload).unwrap().key);
    }

    #[test]
    fn a_crop_must_lie_inside_the_picture() {
        let picture = webp::Encoder::from_rgba(
            &RgbaImage::from_pixel(1920, 1080, Rgba([9, 9, 9, 255])),
            1920,
            1080,
        )
        .encode(80.0)
        .to_vec();
        let photo = crop_photo(&picture, 100, 100, 800).unwrap();
        assert_eq!(
            decode_stored(&photo.webp).unwrap().dimensions(),
            (STORED, STORED)
        );
        assert!(crop_photo(&picture, 1500, 0, 800).is_err());
        assert!(crop_photo(&picture, 0, 0, 100).is_err());
        assert!(crop_photo(&picture, u32::MAX, 0, 800).is_err());
    }

    #[test]
    fn toning_maps_brightness_onto_the_ramp() {
        let ramp = [[10, 0, 0], [100, 50, 0], [250, 240, 230]];
        let emblem = RgbaImage::from_fn(10, 1, |x, _| {
            let v = (x * 28) as u8;
            Rgba([v, v, v, 255])
        });
        let toned = tone(&emblem, ramp);
        assert_eq!(toned.get_pixel(0, 0).0, [10, 0, 0, 255]);
        assert_eq!(toned.get_pixel(9, 0).0, [250, 240, 230, 255]);
    }
}
