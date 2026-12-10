//! Drawing a badge's picture, in the site's style (lead, 2026-12-07): a flat face in the site's surfaces, one
//! clean outline in the material's colour, a soft glow behind the emblem, and the emblem toned onto the
//! material's colours. 256×256 pixels, so it stays sharp at 128 CSS pixels on high-density screens.
//!
//! Every shape is drawn from its signed distance: how far a pixel is from the outline, negative inside. One
//! number per pixel gives the face, the outline (pixels near it) and the rare finishes' inner outline (the
//! same shape, smaller), all smoothly edged, with no drawing library. The geometry comes from the `/dev/badges`
//! mockup (`scripts/badge-mock-art.mjs`), in its 128-unit box, so the two match.

// Pixel positions move between whole and fractional numbers here; all of them are a few hundred at most, far
// inside what f32 holds exactly, and colours are clamped to 0–255 before they become bytes.
#![allow(
    clippy::cast_precision_loss,
    clippy::cast_possible_truncation,
    clippy::cast_sign_loss
)]

use image::{GrayImage, Luma, RgbaImage};

use super::{Background, Frame, Look, Picture, Rgb, emblem};

/// The picture's side in pixels.
pub const SIZE: u32 = 256;
/// Pixels per unit of the 128-unit design box.
const SCALE: f32 = SIZE as f32 / 128.0;
const CENTRE: (f32, f32) = (64.0, 64.0);
/// WebP quality, 0–100: around 10 KB a picture, with clean edges.
const QUALITY: f32 = 82.0;

/// The frame's outline is the shape at 95%, so its stroke fits inside the box.
const OUTER: f32 = 0.95;
const OUTLINE_WIDTH: f32 = 3.0;

/// The site's colours (`web/src/ui/tokens.css`).
const BG: Rgb = [0x0e, 0x16, 0x22];
const SURFACE: Rgb = [0x15, 0x20, 0x30];
const OVERLAY: Rgb = [0x21, 0x32, 0x49];
const BORDER_STRONG: Rgb = [0x34, 0x49, 0x6a];
/// The stars background's sky.
const NIGHT: (Rgb, Rgb) = ([0x1c, 0x23, 0x50], [0x07, 0x0a, 0x1e]);

/// One piece of an outline, from where the last one ended: a straight line, or a quadratic or cubic curve
/// through its control points, to its last point.
#[derive(Debug)]
pub enum Segment {
    Line(f32, f32),
    Quad(f32, f32, f32, f32),
    Cubic(f32, f32, f32, f32, f32, f32),
}

#[derive(Debug)]
pub enum Shape {
    Circle {
        radius: f32,
    },
    Path {
        start: (f32, f32),
        segments: &'static [Segment],
    },
}

/// A frame's geometry, in the 128-unit box: its shape, and the square its emblem sits in (side, and how far
/// above centre), since narrower shapes hold a smaller one.
#[derive(Debug)]
pub struct Outline {
    pub shape: Shape,
    pub emblem_side: f32,
    pub emblem_lift: f32,
}

use Segment::{Cubic, Line, Quad};

static CIRCLE: Outline = Outline {
    shape: Shape::Circle { radius: 60.0 },
    emblem_side: 84.0,
    emblem_lift: 0.0,
};
/// A regular hexagon of radius 62, point up.
static HEXAGON: Outline = Outline {
    shape: Shape::Path {
        start: (64.0, 2.0),
        segments: &[
            Line(117.69, 33.0),
            Line(117.69, 95.0),
            Line(64.0, 126.0),
            Line(10.31, 95.0),
            Line(10.31, 33.0),
            Line(64.0, 2.0),
        ],
    },
    emblem_side: 80.0,
    emblem_lift: 0.0,
};
static SHIELD: Outline = Outline {
    shape: Shape::Path {
        start: (64.0, 4.0),
        segments: &[
            Line(116.0, 20.0),
            Line(116.0, 60.0),
            Cubic(116.0, 92.0, 94.0, 114.0, 64.0, 124.0),
            Cubic(34.0, 114.0, 12.0, 92.0, 12.0, 60.0),
            Line(12.0, 20.0),
            Line(64.0, 4.0),
        ],
    },
    emblem_side: 76.0,
    emblem_lift: 4.0,
};
/// A square on its point, its corners rounded.
static DIAMOND: Outline = Outline {
    shape: Shape::Path {
        start: (64.0, 2.0),
        segments: &[
            Quad(68.0, 2.0, 71.0, 5.0),
            Line(123.0, 57.0),
            Quad(126.0, 64.0, 123.0, 71.0),
            Line(71.0, 123.0),
            Quad(64.0, 128.0, 57.0, 123.0),
            Line(5.0, 71.0),
            Quad(2.0, 64.0, 5.0, 57.0),
            Line(57.0, 5.0),
            Quad(60.0, 2.0, 64.0, 2.0),
        ],
    },
    emblem_side: 62.0,
    emblem_lift: 0.0,
};

pub fn outline(frame: Frame) -> &'static Outline {
    match frame {
        Frame::Circle => &CIRCLE,
        Frame::Hexagon => &HEXAGON,
        Frame::Shield => &SHIELD,
        Frame::Diamond => &DIAMOND,
    }
}

/// An outline ready to measure distances to: curves flattened into short straight lines.
enum Measured {
    Circle(f32),
    Polygon(Vec<(f32, f32)>),
}

impl Measured {
    fn new(shape: &Shape) -> Self {
        match shape {
            Shape::Circle { radius } => Self::Circle(*radius),
            Shape::Path { start, segments } => {
                let mut points = vec![*start];
                let mut at = *start;
                for segment in *segments {
                    match *segment {
                        Line(x, y) => points.push((x, y)),
                        Quad(cx, cy, x, y) => {
                            for step in 1..=8 {
                                let t = step as f32 / 8.0;
                                let u = 1.0 - t;
                                points.push((
                                    u * u * at.0 + 2.0 * u * t * cx + t * t * x,
                                    u * u * at.1 + 2.0 * u * t * cy + t * t * y,
                                ));
                            }
                        }
                        Cubic(c1x, c1y, c2x, c2y, x, y) => {
                            for step in 1..=16 {
                                let t = step as f32 / 16.0;
                                let u = 1.0 - t;
                                points.push((
                                    u * u * u * at.0
                                        + 3.0 * u * u * t * c1x
                                        + 3.0 * u * t * t * c2x
                                        + t * t * t * x,
                                    u * u * u * at.1
                                        + 3.0 * u * u * t * c1y
                                        + 3.0 * u * t * t * c2y
                                        + t * t * t * y,
                                ));
                            }
                        }
                    }
                    at = *points.last().expect("starts with a point");
                }
                // The path ends where it started; the closing edge is implied.
                points.pop();
                Self::Polygon(points)
            }
        }
    }

    /// Signed distance from a point to the outline, in units: negative inside.
    fn distance(&self, (px, py): (f32, f32)) -> f32 {
        match self {
            Self::Circle(radius) => ((px - CENTRE.0).hypot(py - CENTRE.1)) - radius,
            Self::Polygon(points) => {
                // Distance to the nearest edge, and whether the point is inside by crossings (even-odd).
                let mut nearest = f32::MAX;
                let mut inside = false;
                let mut previous = points[points.len() - 1];
                for &point in points {
                    let (ex, ey) = (previous.0 - point.0, previous.1 - point.1);
                    let (wx, wy) = (px - point.0, py - point.1);
                    let along = ((wx * ex + wy * ey) / (ex * ex + ey * ey)).clamp(0.0, 1.0);
                    let (bx, by) = (wx - ex * along, wy - ey * along);
                    nearest = nearest.min(bx * bx + by * by);
                    if (point.1 > py) != (previous.1 > py)
                        && px
                            < (previous.0 - point.0) * (py - point.1) / (previous.1 - point.1)
                                + point.0
                    {
                        inside = !inside;
                    }
                    previous = point;
                }
                if inside {
                    -nearest.sqrt()
                } else {
                    nearest.sqrt()
                }
            }
        }
    }

    /// The distance to the outline scaled by `factor` about the centre.
    fn distance_scaled(&self, (px, py): (f32, f32), factor: f32) -> f32 {
        let point = (
            CENTRE.0 + (px - CENTRE.0) / factor,
            CENTRE.1 + (py - CENTRE.1) / factor,
        );
        self.distance(point) * factor
    }
}

/// How much of a pixel a band of `width` units around an outline covers, from the pixel's distance to it.
fn band(distance: f32, width: f32) -> f32 {
    (0.5 + (width / 2.0 - distance.abs()) * SCALE).clamp(0.0, 1.0)
}

/// How much of a pixel lies inside an outline, from the pixel's distance to it.
fn fill(distance: f32) -> f32 {
    (0.5 - distance * SCALE).clamp(0.0, 1.0)
}

type Colour = [f32; 3];

fn colour(rgb: Rgb) -> Colour {
    rgb.map(f32::from)
}

fn mix(from: Colour, to: Colour, amount: f32) -> Colour {
    [0, 1, 2].map(|i| from[i] + (to[i] - from[i]) * amount)
}

/// The colour at `t` (0–1) along stops spaced evenly.
fn along(stops: &[Rgb], t: f32) -> Colour {
    let span = (stops.len() - 1) as f32;
    let position = t.clamp(0.0, 1.0) * span;
    let index = (position.floor() as usize).min(stops.len() - 2);
    mix(
        colour(stops[index]),
        colour(stops[index + 1]),
        position - index as f32,
    )
}

/// The outline's colour at a point: the material's line, or its gradient from top left to bottom right.
fn outline_colour(look: &Look, (x, y): (f32, f32)) -> Colour {
    if look.gradient.is_empty() {
        colour(look.line)
    } else {
        along(look.gradient, (x + y) / 256.0)
    }
}

/// The same scattered stars for every badge that uses them: (x, y, radius, opacity), as the mockup draws them.
fn stars() -> Vec<(f32, f32, f32, f32)> {
    let mut seed: u64 = 7;
    let mut random = || {
        seed = seed * 16_807 % 2_147_483_647;
        (seed - 1) as f32 / 2_147_483_646.0
    };
    (0..34)
        .map(|_| {
            let radius = 0.3 + random() * 0.9;
            let x = 14.0 + random() * 100.0;
            let y = 14.0 + random() * 100.0;
            let opacity = 0.25 + random() * 0.6;
            (x, y, radius, opacity)
        })
        .collect()
}

/// The emblem on a transparent canvas the picture's size, where the frame shows it, and for a cut-out emblem
/// the soft shadow under it.
fn place_emblem(
    outline: &Outline,
    kind: emblem::Kind,
    look: &Look,
    pixels: &RgbaImage,
) -> (RgbaImage, Option<GrayImage>) {
    let mut canvas = RgbaImage::new(SIZE, SIZE);
    match kind {
        emblem::Kind::Cutout => {
            let side = (outline.emblem_side * SCALE).round() as u32;
            let toned = emblem::tone(pixels, look.ramp);
            let sized = emblem::resize(&toned, side, side);
            let left = ((CENTRE.0 - outline.emblem_side / 2.0) * SCALE).round() as i64;
            let top = ((CENTRE.1 - outline.emblem_side / 2.0 - outline.emblem_lift) * SCALE).round()
                as i64;
            image::imageops::overlay(&mut canvas, &sized, left, top);
            // A drop shadow: the emblem's shape, blurred, 1.5 units lower.
            let offset = (1.5 * SCALE).round() as u32;
            let mut shadow = GrayImage::new(SIZE, SIZE);
            for (x, y, pixel) in canvas.enumerate_pixels() {
                if y + offset < SIZE {
                    shadow.put_pixel(x, y + offset, Luma([pixel[3]]));
                }
            }
            (canvas, Some(image::imageops::blur(&shadow, 1.5 * SCALE)))
        }
        emblem::Kind::Photo => {
            // Fills the inside of the frame; the frame's face cuts it to shape.
            let side = (116.0 * SCALE) as u32;
            let sized = emblem::resize(pixels, side, side);
            let left = (6.0 * SCALE) as i64;
            image::imageops::overlay(&mut canvas, &sized, left, left);
            (canvas, None)
        }
    }
}

/// The background's pattern over the face at a point: faint rays, or stars.
fn pattern(
    background: Background,
    face: Colour,
    point: (f32, f32),
    line: Colour,
    stars: &[(f32, f32, f32, f32)],
) -> Colour {
    match background {
        Background::Rays => {
            // 24 wedges from the centre, every other one faintly in the material's colour, edges smoothed.
            let step = std::f32::consts::TAU / 24.0;
            let angle = (point.1 - CENTRE.1)
                .atan2(point.0 - CENTRE.0)
                .rem_euclid(std::f32::consts::TAU);
            let position = angle / step;
            let frac = position - position.floor();
            let from_centre = (point.0 - CENTRE.0).hypot(point.1 - CENTRE.1);
            let edge = (frac.min(1.0 - frac) * step * from_centre * SCALE + 0.5).clamp(0.0, 1.0);
            let lit = (position.floor() as u32).is_multiple_of(2);
            mix(face, line, 0.09 * if lit { edge } else { 1.0 - edge })
        }
        Background::Stars => stars.iter().fold(face, |c, &(x, y, radius, opacity)| {
            let star = ((radius - (point.0 - x).hypot(point.1 - y)) * SCALE + 0.5).clamp(0.0, 1.0);
            mix(c, [255.0; 3], star * opacity)
        }),
        Background::Plain | Background::Tinted => face,
    }
}

/// Draws a badge's picture as a WebP. The same inputs always give the same bytes.
pub fn draw(picture: Picture, kind: emblem::Kind, emblem_pixels: &RgbaImage) -> Vec<u8> {
    let look = picture.material.look();
    let outline = outline(picture.frame);
    let shape = Measured::new(&outline.shape);
    let (emblem, shadow) = place_emblem(outline, kind, look, emblem_pixels);
    let stars = if picture.background == Background::Stars {
        stars()
    } else {
        Vec::new()
    };
    let (face_centre, face_edge) = match (picture.background, look.face) {
        (Background::Stars, _) => NIGHT,
        (_, Some(face)) => face,
        _ => (OVERLAY, SURFACE),
    };
    let mut face_centre = colour(face_centre);
    if picture.background == Background::Tinted {
        face_centre = mix(face_centre, colour(look.line), 0.22);
    }
    let face_edge = colour(face_edge);
    let line = colour(look.line);
    let (inner_scale, inner_width) = if look.rare { (0.85, 1.5) } else { (0.86, 1.0) };

    let mut out = RgbaImage::new(SIZE, SIZE);
    for (x, y, out_pixel) in out.enumerate_pixels_mut() {
        let point = ((x as f32 + 0.5) / SCALE, (y as f32 + 0.5) / SCALE);
        let distance = shape.distance_scaled(point, OUTER);
        let inside = fill(distance);
        let stroke = band(distance, OUTLINE_WIDTH);
        if inside == 0.0 && stroke == 0.0 {
            continue;
        }
        let from_centre = (point.0 - CENTRE.0).hypot(point.1 - CENTRE.1);

        // The face: a soft radial light from above centre.
        let light = ((point.0 - 64.0).hypot(point.1 - 38.4) / 102.4).clamp(0.0, 1.0);
        let mut c = mix(face_centre, face_edge, light);

        c = pattern(picture.background, c, point, line, &stars);

        let emblem_pixel = emblem.get_pixel(x, y);
        match kind {
            emblem::Kind::Cutout => {
                // The glow behind the emblem.
                if from_centre < 48.0 {
                    c = mix(c, line, 0.22 * (1.0 - from_centre / 48.0));
                }
                if let Some(shadow) = &shadow {
                    c = mix(
                        c,
                        [0.0; 3],
                        f32::from(shadow.get_pixel(x, y)[0]) / 255.0 * 0.5,
                    );
                }
                c = mix(
                    c,
                    colour([emblem_pixel[0], emblem_pixel[1], emblem_pixel[2]]),
                    f32::from(emblem_pixel[3]) / 255.0,
                );
            }
            emblem::Kind::Photo => {
                c = mix(
                    c,
                    colour([emblem_pixel[0], emblem_pixel[1], emblem_pixel[2]]),
                    f32::from(emblem_pixel[3]) / 255.0,
                );
                // Darkens the picture's edge, so it sits inside the frame.
                let reach = ((point.0 - 64.0).hypot(point.1 - 57.6) / 76.8 - 0.55) / 0.45;
                c = mix(c, colour(BG), reach.clamp(0.0, 1.0) * 0.7);
            }
        }

        // The inner line: the rare finishes' second outline, or a quiet edge to the face.
        // Only pixels near the edge can be on it; measuring is the costly part, so the rest skip it.
        let inner = if distance > -12.0 {
            band(shape.distance_scaled(point, inner_scale), inner_width)
        } else {
            0.0
        };
        if inner > 0.0 {
            c = if look.rare {
                mix(c, outline_colour(look, point), inner * 0.7)
            } else {
                mix(c, colour(BORDER_STRONG), inner * 0.8)
            };
        }

        // The outline over the face: the face shows where the outline is partly transparent at its edges.
        let alpha = stroke + inside * (1.0 - stroke);
        let edge = outline_colour(look, point);
        let rgb = [0, 1, 2].map(|i| (edge[i] * stroke + c[i] * inside * (1.0 - stroke)) / alpha);
        *out_pixel = image::Rgba([
            rgb[0].round().clamp(0.0, 255.0) as u8,
            rgb[1].round().clamp(0.0, 255.0) as u8,
            rgb[2].round().clamp(0.0, 255.0) as u8,
            (alpha * 255.0).round() as u8,
        ]);
    }
    webp::Encoder::from_rgba(&out, SIZE, SIZE)
        .encode(QUALITY)
        .to_vec()
}

#[cfg(test)]
mod tests {
    use image::Rgba;

    use super::*;
    use crate::badges::art::Material;

    /// A plain disc, standing in for an emblem.
    fn disc() -> RgbaImage {
        RgbaImage::from_fn(512, 512, |x, y| {
            let inside = (x as f32 - 256.0).hypot(y as f32 - 256.0) < 200.0;
            if inside {
                Rgba([200, 120, 40, 255])
            } else {
                Rgba([0, 0, 0, 0])
            }
        })
    }

    fn decode(webp: &[u8]) -> RgbaImage {
        image::load_from_memory_with_format(webp, image::ImageFormat::WebP)
            .unwrap()
            .to_rgba8()
    }

    #[test]
    fn the_same_picture_draws_the_same_bytes() {
        let picture = Picture {
            frame: Frame::Shield,
            material: Material::Holographic,
            background: Background::Stars,
            emblem: 1,
        };
        let first = draw(picture, emblem::Kind::Cutout, &disc());
        assert_eq!(first, draw(picture, emblem::Kind::Cutout, &disc()));
    }

    #[test]
    fn every_frame_and_material_draws_a_small_transparent_square() {
        // Every frame with every material, the backgrounds taking turns: drawing is slow in a debug build.
        let disc = disc();
        for frame in Frame::ALL {
            for (index, material) in Material::ALL.into_iter().enumerate() {
                let background = Background::ALL[index % Background::ALL.len()];
                let picture = Picture {
                    frame,
                    material,
                    background,
                    emblem: 1,
                };
                let webp = draw(picture, emblem::Kind::Cutout, &disc);
                assert!(webp.len() < 20_000, "{picture:?}: {} bytes", webp.len());
                let image = decode(&webp);
                assert_eq!(image.dimensions(), (SIZE, SIZE));
                // Corners are outside every shape; the centre is the emblem.
                assert_eq!(image.get_pixel(0, 0)[3], 0, "{picture:?}");
                assert_eq!(image.get_pixel(128, 128)[3], 255, "{picture:?}");
            }
        }
    }

    #[test]
    fn a_photo_fills_the_frame() {
        let photo = RgbaImage::from_pixel(512, 512, Rgba([255, 0, 0, 255]));
        let picture = Picture {
            frame: Frame::Circle,
            material: Material::Ruby,
            background: Background::Plain,
            emblem: 1,
        };
        let image = decode(&draw(picture, emblem::Kind::Photo, &photo));
        let centre = image.get_pixel(128, 128);
        assert!(centre[0] > 200 && centre[1] < 60, "{centre:?}");
    }

    #[test]
    fn distances_are_negative_inside_and_grow_outside() {
        for frame in Frame::ALL {
            let shape = Measured::new(&outline(frame).shape);
            assert!(shape.distance(CENTRE) < -40.0, "{frame:?}");
            assert!(shape.distance((0.0, 0.0)) > 0.0, "{frame:?}");
            // Scaling the shape down moves its edge in.
            assert!(shape.distance_scaled((64.0, 8.0), 0.8) > 0.0, "{frame:?}");
        }
    }
}
