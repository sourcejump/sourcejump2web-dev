//! A badge's requirements as players read them, and the maps they involve, made from its rule so the badge
//! dialog can't say something other than what's checked.

use std::{collections::HashMap, fmt::Write};

use sqlx::PgExecutor;

use super::rule::{Goal, Maps, RecordWhen, Rule, Style, Track};

/// What a rule asks, in words, and the maps it names (by name, for links), in the order the rule names them.
/// Rules over a tier range or any map list none: those are open-ended.
#[derive(Debug, PartialEq, Eq)]
pub struct Requirements {
    pub text: String,
    pub maps: Vec<String>,
}

/// The names a rule's text needs: its maps and sets, and the ranked styles.
#[derive(Debug, Default)]
pub struct Names {
    maps: HashMap<i64, String>,
    sets: HashMap<i64, MapSet>,
    /// Key and display name of each ranked style, in the ruleset's order.
    ranked_styles: Vec<(String, String)>,
}

#[derive(Debug)]
struct MapSet {
    name: String,
    /// Map names, alphabetical.
    maps: Vec<String>,
}

#[derive(Debug)]
pub enum NamesError {
    /// The rule names a map or set that doesn't exist.
    Missing(String),
    Database(sqlx::Error),
}

impl From<sqlx::Error> for NamesError {
    fn from(error: sqlx::Error) -> Self {
        Self::Database(error)
    }
}

impl Names {
    /// Reads what `rule` names, failing if a map or set it names doesn't exist.
    pub async fn load(db: impl PgExecutor<'_> + Copy, rule: &Rule) -> Result<Self, NamesError> {
        let (map_ids, set_ids) = rule.references();
        let names = Self::read(db, &map_ids, &set_ids).await?;
        if let Some(missing) = map_ids.iter().find(|id| !names.maps.contains_key(id)) {
            return Err(NamesError::Missing(format!("there is no map {missing}")));
        }
        if let Some(missing) = set_ids.iter().find(|id| !names.sets.contains_key(id)) {
            return Err(NamesError::Missing(format!(
                "there is no map set {missing}"
            )));
        }
        Ok(names)
    }

    /// Reads what any of `rules` name, for listing saved badges: a map or set gone since reads as unknown.
    pub async fn load_all(
        db: impl PgExecutor<'_> + Copy,
        rules: &[&Rule],
    ) -> Result<Self, sqlx::Error> {
        let (mut map_ids, mut set_ids) = (Vec::new(), Vec::new());
        for rule in rules {
            let (maps, sets) = rule.references();
            map_ids.extend(maps);
            set_ids.extend(sets);
        }
        Self::read(db, &map_ids, &set_ids).await
    }

    async fn read(
        db: impl PgExecutor<'_> + Copy,
        map_ids: &[i64],
        set_ids: &[i64],
    ) -> Result<Self, sqlx::Error> {
        let maps: HashMap<i64, String> =
            sqlx::query!("SELECT id, name FROM maps WHERE id = ANY($1)", map_ids)
                .fetch_all(db)
                .await?
                .into_iter()
                .map(|row| (row.id, row.name))
                .collect();
        let sets: HashMap<i64, MapSet> = sqlx::query!(
            r#"SELECT s.id, s.name,
                      coalesce(array_agg(m.name ORDER BY m.name) FILTER (WHERE m.name IS NOT NULL), '{}')
                        AS "maps!"
               FROM map_sets s
               LEFT JOIN map_set_maps sm ON sm.set_id = s.id
               LEFT JOIN maps m ON m.id = sm.map_id
               WHERE s.id = ANY($1)
               GROUP BY s.id"#,
            set_ids
        )
        .fetch_all(db)
        .await?
        .into_iter()
        .map(|row| {
            (
                row.id,
                MapSet {
                    name: row.name,
                    maps: row.maps,
                },
            )
        })
        .collect();
        Ok(Self {
            maps,
            sets,
            ranked_styles: ranked_styles(db).await?,
        })
    }

    /// Key and name of each ranked style, in the ruleset's order, for the staff editor's style list.
    pub fn ranked_styles(&self) -> &[(String, String)] {
        &self.ranked_styles
    }

    /// The keys of the ranked styles, for `Rule::check` and the rule's query.
    pub fn ranked_style_keys(&self) -> Vec<String> {
        self.ranked_styles
            .iter()
            .map(|(key, _)| key.clone())
            .collect()
    }

    fn map(&self, id: i64) -> &str {
        self.maps.get(&id).map_or("an unknown map", String::as_str)
    }

    fn set(&self, id: i64) -> (&str, &[String]) {
        self.sets
            .get(&id)
            .map_or(("an unknown set", &[]), |set| (&set.name, &set.maps))
    }

    pub fn style(&self, key: &str) -> String {
        self.ranked_styles
            .iter()
            .find(|(k, _)| k == key)
            .map_or_else(|| key.to_owned(), |(_, name)| name.clone())
    }
}

/// The keys of the styles the newest ruleset ranks.
pub async fn ranked_style_keys(db: impl PgExecutor<'_>) -> Result<Vec<String>, sqlx::Error> {
    Ok(ranked_styles(db)
        .await?
        .into_iter()
        .map(|(key, _)| key)
        .collect())
}

/// Each ranked style's name by its key, for showing a run's style.
pub async fn style_names(db: impl PgExecutor<'_>) -> Result<HashMap<String, String>, sqlx::Error> {
    Ok(ranked_styles(db).await?.into_iter().collect())
}

/// Key and name of each style the newest ruleset ranks, in its order.
async fn ranked_styles(db: impl PgExecutor<'_>) -> Result<Vec<(String, String)>, sqlx::Error> {
    Ok(sqlx::query!(
        r#"SELECT st->>'key' AS "key!", st->>'name' AS "name!"
           FROM (SELECT document FROM rulesets ORDER BY version DESC LIMIT 1) r,
                jsonb_array_elements(r.document->'styles') WITH ORDINALITY AS s(st, position)
           ORDER BY position"#
    )
    .fetch_all(db)
    .await?
    .into_iter()
    .map(|row| (row.key, row.name))
    .collect())
}

impl Rule {
    pub fn requirements(&self, names: &Names) -> Requirements {
        let mut maps = Vec::new();
        let text = self.text(names, &mut maps);
        let mut seen = std::collections::HashSet::new();
        maps.retain(|map| seen.insert(map.clone()));
        Requirements { text, maps }
    }

    fn text(&self, names: &Names, involved: &mut Vec<String>) -> String {
        match self {
            Self::Finish {
                maps,
                style,
                track,
                goal,
            } => {
                involve(maps, names, involved);
                finish_text(maps, style, *track, *goal, names)
            }
            Self::Record {
                maps,
                style,
                track,
                count,
                when,
            } => {
                involve(maps, names, involved);
                record_text(maps, style, *track, *count, *when, names)
            }
            Self::All { rules } => {
                let parts: Vec<String> = rules.iter().map(|r| r.text(names, involved)).collect();
                format!("All of: {}", parts.join("; "))
            }
            Self::Any { rules } => {
                let parts: Vec<String> = rules.iter().map(|r| r.text(names, involved)).collect();
                format!("One of: {}", parts.join("; "))
            }
            Self::Mapped { maps } => match maps {
                Maps::Map { map_id } => format!("Made {}", names.map(*map_id)),
                Maps::Set { set_id } => format!("Made a map in {}", names.set(*set_id).0),
                Maps::Tiers { .. } | Maps::Any => "Made a map on SourceJump".into(),
            },
            Self::Manual => "Awarded by staff".into(),
        }
    }
}

fn involve(maps: &Maps, names: &Names, involved: &mut Vec<String>) {
    match maps {
        Maps::Map { map_id } => involved.push(names.map(*map_id).to_owned()),
        Maps::Set { set_id } => involved.extend(names.set(*set_id).1.iter().cloned()),
        Maps::Tiers { .. } | Maps::Any => {}
    }
}

fn finish_text(maps: &Maps, style: &Style, track: Track, goal: Goal, names: &Names) -> String {
    // Whether the goal is about several maps, which changes how its time and style read.
    let several = match (maps, goal) {
        (Maps::Map { .. }, _) | (_, Goal::One { .. }) => false,
        (_, Goal::AtLeast { n, .. }) => n > 1,
        _ => true,
    };
    let subject = match (maps, goal) {
        (Maps::Map { map_id }, _) => names.map(*map_id).to_owned(),
        (Maps::Set { set_id }, Goal::One { .. }) => format!("any map in {}", names.set(*set_id).0),
        (Maps::Set { set_id }, Goal::All { .. } | Goal::Total { .. }) => {
            let (name, maps) = names.set(*set_id);
            match maps.len() {
                1 => format!("the map in {name}"),
                n => format!("all {n} maps in {name}"),
            }
        }
        (Maps::Set { set_id }, Goal::AtLeast { n, .. }) => {
            format!("{} in {}", different_maps(n), names.set(*set_id).0)
        }
        (Maps::Tiers { min, max }, Goal::One { .. }) => format!("any {} map", tiers(*min, *max)),
        (Maps::Tiers { min, max }, Goal::All { .. } | Goal::Total { .. }) => {
            format!("every {} map", tiers(*min, *max))
        }
        (Maps::Tiers { min, max }, Goal::AtLeast { n, .. }) => {
            format!("{} of {}", different_maps(n), tiers(*min, *max))
        }
        (Maps::Any, Goal::AtLeast { n, .. }) => different_maps(n),
        (Maps::Any, _) => "any map".into(),
    };
    let mut text = format!("Finish {subject}{}", track_text(track));
    match goal {
        Goal::One { under_ms } | Goal::All { under_ms } | Goal::AtLeast { under_ms, .. } => {
            if let Some(ms) = under_ms {
                let each = if several { " each" } else { "" };
                let _ = write!(text, "{each} under {}", limit(ms));
            }
            text += &style_text(style, several, names);
        }
        Goal::Total { under_ms } => {
            text += &style_text(style, false, names);
            let _ = write!(text, ", totalling under {}", limit(under_ms));
        }
    }
    text
}

fn record_text(
    maps: &Maps,
    style: &Style,
    track: Track,
    count: u32,
    when: RecordWhen,
    names: &Names,
) -> String {
    let mut text = match (when, count) {
        (RecordWhen::Set, 1) => "Set a world record".to_owned(),
        (RecordWhen::Set, n) => format!("Set world records on {n} different boards"),
        (RecordWhen::HeldAtOnce, 1) => "Hold a world record".to_owned(),
        (RecordWhen::HeldAtOnce, n) => format!("Hold {n} world records at the same time"),
    };
    let _ = match maps {
        Maps::Map { map_id } => write!(text, " on {}", names.map(*map_id)),
        Maps::Set { set_id } => write!(text, " on maps in {}", names.set(*set_id).0),
        Maps::Tiers { min, max } => write!(text, " on {} maps", tiers(*min, *max)),
        Maps::Any if count == 1 => write!(text, " on any map"),
        Maps::Any => Ok(()),
    };
    text += &track_text(track);
    text += &match style {
        Style::Any if count == 1 => ", any style".into(),
        Style::Any => ", any styles".into(),
        _ => style_text(style, count > 1, names),
    };
    text
}

fn different_maps(n: u32) -> String {
    if n == 1 {
        "1 map".into()
    } else {
        format!("{n} different maps")
    }
}

fn tiers(min: i16, max: i16) -> String {
    if min == max {
        format!("tier {min}")
    } else {
        format!("tier {min}–{max}")
    }
}

fn track_text(track: Track) -> String {
    match track {
        Track::Main => String::new(),
        Track::Bonus { n } => format!(" (bonus {n})"),
        Track::AnyBonus => " (a bonus)".into(),
        Track::Any => " (main or a bonus)".into(),
    }
}

fn style_text(style: &Style, several: bool, names: &Names) -> String {
    match style {
        Style::Any if several => ", on any styles".into(),
        Style::Any => " on any style".into(),
        Style::Is { style } => format!(" on {}", names.style(style)),
        Style::Same => " on one style".into(),
        Style::EveryRanked => format!(" on all {} ranked styles", names.ranked_styles.len()),
    }
}

/// A time limit: `0:40`, `3:00`, `1:02.500`, `1:00:00`.
fn limit(ms: u32) -> String {
    let (fraction, seconds) = (ms % 1000, ms / 1000);
    let (s, m, h) = (seconds % 60, seconds / 60 % 60, seconds / 3600);
    let clock = if h > 0 {
        format!("{h}:{m:02}:{s:02}")
    } else {
        format!("{m}:{s:02}")
    };
    if fraction == 0 {
        clock
    } else {
        format!("{clock}.{fraction:03}")
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn names() -> Names {
        let lego = ["bhop_lego", "bhop_lego2", "bhop_lego3"];
        Names {
            maps: HashMap::from([
                (1, "bhop_monster_beta".into()),
                (2, "bhop_arcane".into()),
                (3, "bhop_eazy".into()),
            ]),
            sets: HashMap::from([
                (
                    1,
                    MapSet {
                        name: "Lego".into(),
                        maps: lego.map(String::from).to_vec(),
                    },
                ),
                (
                    2,
                    MapSet {
                        name: "Old school".into(),
                        maps: (0..50).map(|i| format!("bhop_old{i}")).collect(),
                    },
                ),
            ]),
            ranked_styles: [
                "normal", "scroll", "hsw", "sw", "ad", "w", "400vel", "lowgrav", "autosync",
            ]
            .map(|key| {
                let name = if key == "sw" { "Sideways" } else { key };
                (key.to_owned(), name.to_owned())
            })
            .to_vec(),
        }
    }

    fn finish(maps: Maps, style: Style, goal: Goal) -> Rule {
        Rule::Finish {
            maps,
            style,
            track: Track::Main,
            goal,
        }
    }

    fn text(rule: &Rule) -> String {
        rule.requirements(&names()).text
    }

    fn sideways() -> Style {
        Style::Is { style: "sw".into() }
    }

    /// The badges in the mockup at /dev/badges, whose text was written by hand first. One case per badge.
    #[allow(clippy::too_many_lines)]
    #[test]
    fn reads_like_the_mockup() {
        let cases = [
            (
                finish(
                    Maps::Set { set_id: 1 },
                    Style::Any,
                    Goal::All { under_ms: None },
                ),
                "Finish all 3 maps in Lego, on any styles",
            ),
            (
                finish(
                    Maps::Set { set_id: 2 },
                    Style::Any,
                    Goal::All { under_ms: None },
                ),
                "Finish all 50 maps in Old school, on any styles",
            ),
            (
                finish(
                    Maps::Map { map_id: 2 },
                    Style::EveryRanked,
                    Goal::One { under_ms: None },
                ),
                "Finish bhop_arcane on all 9 ranked styles",
            ),
            (
                finish(
                    Maps::Map { map_id: 1 },
                    Style::Any,
                    Goal::One {
                        under_ms: Some(40_000),
                    },
                ),
                "Finish bhop_monster_beta under 0:40 on any style",
            ),
            (
                finish(
                    Maps::Set { set_id: 1 },
                    Style::Same,
                    Goal::Total { under_ms: 180_000 },
                ),
                "Finish all 3 maps in Lego on one style, totalling under 3:00",
            ),
            (
                finish(
                    Maps::Tiers { min: 10, max: 10 },
                    Style::Any,
                    Goal::One { under_ms: None },
                ),
                "Finish any tier 10 map on any style",
            ),
            (
                finish(
                    Maps::Tiers { min: 10, max: 10 },
                    sideways(),
                    Goal::One { under_ms: None },
                ),
                "Finish any tier 10 map on Sideways",
            ),
            (
                finish(
                    Maps::Any,
                    Style::Any,
                    Goal::AtLeast {
                        n: 100,
                        under_ms: None,
                    },
                ),
                "Finish 100 different maps, on any styles",
            ),
            (
                finish(
                    Maps::Any,
                    Style::Is { style: "w".into() },
                    Goal::AtLeast {
                        n: 25,
                        under_ms: None,
                    },
                ),
                "Finish 25 different maps on w",
            ),
            (
                Rule::Record {
                    maps: Maps::Any,
                    style: Style::Any,
                    track: Track::Main,
                    count: 1,
                    when: RecordWhen::Set,
                },
                "Set a world record on any map, any style",
            ),
            (
                Rule::Record {
                    maps: Maps::Any,
                    style: sideways(),
                    track: Track::Main,
                    count: 1,
                    when: RecordWhen::Set,
                },
                "Set a world record on any map on Sideways",
            ),
            (
                Rule::Record {
                    maps: Maps::Any,
                    style: Style::Any,
                    track: Track::Main,
                    count: 10,
                    when: RecordWhen::HeldAtOnce,
                },
                "Hold 10 world records at the same time, any styles",
            ),
            (Rule::Manual, "Awarded by staff"),
            (Rule::Mapped { maps: Maps::Any }, "Made a map on SourceJump"),
            (
                Rule::Mapped {
                    maps: Maps::Map { map_id: 2 },
                },
                "Made bhop_arcane",
            ),
        ];
        for (rule, expected) in cases {
            assert_eq!(text(&rule), expected);
        }
    }

    #[test]
    fn tracks_ranges_limits_and_combinations_read_plainly() {
        let rule = Rule::Any {
            rules: vec![
                Rule::Finish {
                    maps: Maps::Tiers { min: 4, max: 6 },
                    style: Style::Any,
                    track: Track::Bonus { n: 1 },
                    goal: Goal::AtLeast {
                        n: 5,
                        under_ms: Some(62_500),
                    },
                },
                finish(
                    Maps::Map { map_id: 3 },
                    sideways(),
                    Goal::One { under_ms: None },
                ),
            ],
        };
        assert_eq!(
            text(&rule),
            "One of: Finish 5 different maps of tier 4–6 (bonus 1) each under 1:02.500, on any styles; \
             Finish bhop_eazy on Sideways"
        );
        assert_eq!(limit(3_600_000), "1:00:00");
    }

    #[test]
    fn lists_the_maps_a_rule_names_once_each() {
        let rule = Rule::All {
            rules: vec![
                finish(
                    Maps::Map { map_id: 3 },
                    Style::Any,
                    Goal::One { under_ms: None },
                ),
                finish(
                    Maps::Set { set_id: 1 },
                    Style::Any,
                    Goal::All { under_ms: None },
                ),
                finish(
                    Maps::Tiers { min: 1, max: 2 },
                    Style::Any,
                    Goal::One { under_ms: None },
                ),
                finish(
                    Maps::Map { map_id: 3 },
                    sideways(),
                    Goal::One { under_ms: None },
                ),
            ],
        };
        assert_eq!(
            rule.requirements(&names()).maps,
            ["bhop_eazy", "bhop_lego", "bhop_lego2", "bhop_lego3"]
        );
    }
}
