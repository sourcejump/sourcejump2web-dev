//! A badge's rule: what earns it, as a typed value stored as tagged JSON in `badges.rule`.
//!
//! A rule is built from four parts: which maps, which style, which track, and the goal. New kinds of badge
//! are new combinations of these parts first, and a new variant only when no combination says it. Every
//! variant has its requirements text (`requirements.rs`) and its query (`query.rs`); the compiler makes sure
//! a new one gets both.

use serde::{Deserialize, Serialize};
use utoipa::ToSchema;

/// The highest tier a rule can name. Far above any tier count the community would pick; it bounds how many
/// tiers one rule spreads over in the worker's index.
pub const MAX_TIER: i16 = 100;
/// The most rules an `All` or `Any` holds, and how deep they nest. Rules are written by staff by hand, so
/// these are far above any real badge; they only keep one badge's query a sensible size.
const MAX_PARTS: usize = 10;
const MAX_DEPTH: usize = 3;

/// What earns a badge.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, ToSchema)]
#[serde(tag = "kind", rename_all = "snake_case", deny_unknown_fields)]
#[schema(as = BadgeRule)]
pub enum Rule {
    /// Finish maps: one, all, at least N, or all within a total time.
    Finish {
        maps: Maps,
        style: Style,
        track: Track,
        goal: Goal,
    },
    /// World records on `count` different boards (map, style and track).
    Record {
        maps: Maps,
        style: Style,
        track: Track,
        count: u32,
        when: RecordWhen,
    },
    /// Every one of these rules.
    All {
        #[schema(no_recursion)]
        rules: Vec<Rule>,
    },
    /// Any one of these rules.
    Any {
        #[schema(no_recursion)]
        rules: Vec<Rule>,
    },
    /// Made a map: named its mapper by staff on the map's page. Not earned by a run, so an invalidation never
    /// takes it, and a mapper changed later keeps it too (lead, 2026-12-09).
    Mapped { maps: Maps },
    /// Awarded by staff only.
    Manual,
}

/// The maps a rule is about.
#[derive(Debug, Clone, PartialEq, Eq, Hash, Serialize, Deserialize, ToSchema)]
#[serde(tag = "kind", rename_all = "snake_case", deny_unknown_fields)]
#[schema(as = RuleMaps)]
pub enum Maps {
    Map {
        map_id: i64,
    },
    /// A staff-kept map set. Its maps at the time of the check count.
    Set {
        set_id: i64,
    },
    /// Maps whose track has a tier from `min` to `max`, as assigned at the time of the check. Matches nothing
    /// while no tier count is published, as tiers aren't shown before then.
    Tiers {
        min: i16,
        max: i16,
    },
    Any,
}

/// Which styles count, and whether the goal must be met on one style or several.
#[derive(Debug, Clone, PartialEq, Eq, Hash, Serialize, Deserialize, ToSchema)]
#[serde(tag = "kind", rename_all = "snake_case", deny_unknown_fields)]
#[schema(as = RuleStyle)]
pub enum Style {
    /// Any styles, mixed: one map on Normal and another on Sideways both count.
    Any,
    /// This style only, by its key.
    Is { style: String },
    /// The whole goal on a single style, whichever it is.
    Same,
    /// The whole goal on each ranked style, as the ruleset ranks them at the time of the check.
    EveryRanked,
}

/// Which tracks count. Tiers are per track, so a tier range is checked against each track's own tier.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize, ToSchema)]
#[serde(tag = "kind", rename_all = "snake_case", deny_unknown_fields)]
#[schema(as = RuleTrack)]
pub enum Track {
    Main,
    Bonus {
        n: i16,
    },
    AnyBonus,
    /// The main track or any bonus.
    Any,
}

/// What a `Finish` rule asks of its maps. A map counts once, however many of its tracks are finished.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, ToSchema)]
#[serde(tag = "kind", rename_all = "snake_case", deny_unknown_fields)]
#[schema(as = RuleGoal)]
pub enum Goal {
    /// Any one of the maps, optionally under a time.
    One { under_ms: Option<u32> },
    /// Every one of the maps, each optionally under a time.
    All { under_ms: Option<u32> },
    /// At least `n` different maps, each optionally under a time.
    AtLeast { n: u32, under_ms: Option<u32> },
    /// Every one of the maps on one style, with the personal bests adding up to under a time.
    Total { under_ms: u32 },
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize, ToSchema)]
#[serde(rename_all = "snake_case")]
pub enum RecordWhen {
    /// Ever set: each run that was the board's record when it was set counts, even if beaten since. Once
    /// earned this way, a badge stays when the records are beaten (lead, 2026-12-07).
    Set,
    /// Held at the same time, right now. Also stays once earned.
    HeldAtOnce,
}

impl Rule {
    /// Whether the rule makes sense, given the styles the ruleset ranks now. Maps and sets it names are checked
    /// when its text is made (`requirements::Names::load`), which reads them anyway.
    pub fn check(&self, ranked_styles: &[String]) -> Result<(), String> {
        self.check_at(ranked_styles, 1)
    }

    fn check_at(&self, ranked_styles: &[String], depth: usize) -> Result<(), String> {
        match self {
            Self::Finish {
                maps,
                style,
                track,
                goal,
            } => {
                maps.check()?;
                style.check(ranked_styles)?;
                track.check()?;
                goal.check(maps, style, *track)
            }
            Self::Record {
                maps,
                style,
                track,
                count,
                when: _,
            } => {
                maps.check()?;
                style.check(ranked_styles)?;
                track.check()?;
                if *count == 0 {
                    return Err("a record rule needs a count of at least 1".into());
                }
                Ok(())
            }
            Self::All { rules } | Self::Any { rules } => {
                if depth >= MAX_DEPTH {
                    return Err(format!("rules nest at most {MAX_DEPTH} deep"));
                }
                if !(2..=MAX_PARTS).contains(&rules.len()) {
                    return Err(format!("\"all\" and \"any\" take 2 to {MAX_PARTS} rules"));
                }
                for rule in rules {
                    if matches!(rule, Self::Manual | Self::Mapped { .. }) {
                        return Err(
                            "\"awarded by staff\" and \"made a map\" can't be part of another rule"
                                .into(),
                        );
                    }
                    rule.check_at(ranked_styles, depth + 1)?;
                }
                Ok(())
            }
            Self::Mapped { maps } => match maps {
                Maps::Tiers { .. } => Err("\"made a map\" names a map, a set or any map".into()),
                _ => Ok(()),
            },
            Self::Manual => Ok(()),
        }
    }

    /// The map and set IDs the rule names, for checking they exist and loading their names.
    pub fn references(&self) -> (Vec<i64>, Vec<i64>) {
        let (mut maps, mut sets) = (Vec::new(), Vec::new());
        self.collect_references(&mut maps, &mut sets);
        (maps, sets)
    }

    fn collect_references(&self, map_ids: &mut Vec<i64>, set_ids: &mut Vec<i64>) {
        match self {
            Self::Finish { maps, .. } | Self::Record { maps, .. } | Self::Mapped { maps } => {
                match maps {
                    Maps::Map { map_id } => map_ids.push(*map_id),
                    Maps::Set { set_id } => set_ids.push(*set_id),
                    Maps::Tiers { .. } | Maps::Any => {}
                }
            }
            Self::All { rules } | Self::Any { rules } => {
                for rule in rules {
                    rule.collect_references(map_ids, set_ids);
                }
            }
            Self::Manual => {}
        }
    }
}

impl Maps {
    fn check(&self) -> Result<(), String> {
        match self {
            Self::Tiers { min, max } if *min < 1 || min > max || *max > MAX_TIER => Err(format!(
                "a tier range runs from tier 1 up to {MAX_TIER} at most, lowest first"
            )),
            _ => Ok(()),
        }
    }
}

impl Style {
    fn check(&self, ranked_styles: &[String]) -> Result<(), String> {
        match self {
            Self::Is { style } if !ranked_styles.contains(style) => {
                Err(format!("\"{style}\" is not a ranked style"))
            }
            _ => Ok(()),
        }
    }
}

impl Track {
    fn check(self) -> Result<(), String> {
        match self {
            Self::Bonus { n } if n < 1 => Err("bonuses are numbered from 1".into()),
            _ => Ok(()),
        }
    }
}

impl Goal {
    fn check(self, maps: &Maps, style: &Style, track: Track) -> Result<(), String> {
        if let Self::One { under_ms } | Self::All { under_ms } | Self::AtLeast { under_ms, .. } =
            self
            && under_ms == Some(0)
        {
            return Err("a time limit must be above 0".into());
        }
        match self {
            Self::AtLeast { n: 0, .. } => Err("\"at least\" needs at least 1 map".into()),
            Self::AtLeast { n, .. } if n > 1 && matches!(maps, Maps::Map { .. }) => {
                Err("one map can't be finished more than once as different maps".into())
            }
            // Every map on the site is a moving target that grows with each new map.
            Self::All { .. } if *maps == Maps::Any => {
                Err("\"all maps\" needs a map, a set or a tier range".into())
            }
            Self::Total { under_ms } => {
                if under_ms == 0 {
                    return Err("a time limit must be above 0".into());
                }
                if !matches!(maps, Maps::Map { .. } | Maps::Set { .. }) {
                    return Err("a total time needs a map or a set".into());
                }
                // A sum over mixed styles or several tracks per map compares times of different things.
                if *style == Style::Any {
                    return Err("a total time needs one style".into());
                }
                if !matches!(track, Track::Main | Track::Bonus { .. }) {
                    return Err("a total time needs the main track or one bonus".into());
                }
                Ok(())
            }
            _ => Ok(()),
        }
    }
}

#[cfg(test)]
mod tests {
    use serde_json::json;

    use super::*;

    fn ranked() -> Vec<String> {
        vec!["normal".into(), "sw".into()]
    }

    fn finish(maps: Maps, style: Style, track: Track, goal: Goal) -> Rule {
        Rule::Finish {
            maps,
            style,
            track,
            goal,
        }
    }

    #[test]
    fn rules_are_stored_as_tagged_json() {
        let rule = finish(
            Maps::Tiers { min: 10, max: 10 },
            Style::Is { style: "sw".into() },
            Track::Main,
            Goal::One { under_ms: None },
        );
        let stored = json!({
            "kind": "finish",
            "maps": { "kind": "tiers", "min": 10, "max": 10 },
            "style": { "kind": "is", "style": "sw" },
            "track": { "kind": "main" },
            "goal": { "kind": "one", "under_ms": null },
        });
        assert_eq!(serde_json::to_value(&rule).unwrap(), stored);
        assert_eq!(serde_json::from_value::<Rule>(stored).unwrap(), rule);
        assert_eq!(
            serde_json::to_value(Rule::Manual).unwrap(),
            json!({ "kind": "manual" })
        );
    }

    #[test]
    fn unknown_kinds_and_fields_are_refused() {
        assert!(serde_json::from_value::<Rule>(json!({ "kind": "teleport" })).is_err());
        let mut extra = json!({
            "kind": "finish", "maps": { "kind": "any" }, "style": { "kind": "any" },
            "track": { "kind": "main" }, "goal": { "kind": "one", "under_ms": null },
        });
        assert!(serde_json::from_value::<Rule>(extra.clone()).is_ok());
        extra["hidden"] = json!(true);
        assert!(serde_json::from_value::<Rule>(extra).is_err());
        assert!(
            serde_json::from_value::<Maps>(json!({ "kind": "map", "map_id": 1, "name": "x" }))
                .is_err()
        );
    }

    #[test]
    fn sensible_rules_pass_and_others_say_why() {
        let ok = finish(
            Maps::Set { set_id: 1 },
            Style::Same,
            Track::Main,
            Goal::Total { under_ms: 180_000 },
        );
        assert_eq!(ok.check(&ranked()), Ok(()));

        let refused = [
            finish(
                Maps::Any,
                Style::Is { style: "bw".into() },
                Track::Main,
                Goal::One { under_ms: None },
            ),
            finish(
                Maps::Tiers { min: 5, max: 3 },
                Style::Any,
                Track::Main,
                Goal::One { under_ms: None },
            ),
            finish(
                Maps::Any,
                Style::Any,
                Track::Main,
                Goal::All { under_ms: None },
            ),
            finish(
                Maps::Set { set_id: 1 },
                Style::Any,
                Track::Main,
                Goal::Total { under_ms: 1 },
            ),
            finish(
                Maps::Set { set_id: 1 },
                Style::Same,
                Track::Any,
                Goal::Total { under_ms: 1 },
            ),
            finish(
                Maps::Any,
                Style::Any,
                Track::Bonus { n: 0 },
                Goal::One { under_ms: None },
            ),
            finish(
                Maps::Any,
                Style::Any,
                Track::Main,
                Goal::AtLeast {
                    n: 0,
                    under_ms: None,
                },
            ),
            finish(
                Maps::Any,
                Style::Any,
                Track::Main,
                Goal::One { under_ms: Some(0) },
            ),
            Rule::Any {
                rules: vec![ok.clone()],
            },
            Rule::All {
                rules: vec![ok.clone(), Rule::Manual],
            },
            Rule::Any {
                rules: vec![ok.clone(), Rule::Mapped { maps: Maps::Any }],
            },
            Rule::Mapped {
                maps: Maps::Tiers { min: 1, max: 2 },
            },
            Rule::All {
                rules: vec![
                    Rule::Any {
                        rules: vec![
                            Rule::All {
                                rules: vec![ok.clone(), ok.clone()],
                            },
                            ok.clone(),
                        ],
                    },
                    ok.clone(),
                ],
            },
        ];
        for rule in refused {
            assert!(rule.check(&ranked()).is_err(), "{rule:?} passed");
        }
    }

    #[test]
    fn references_name_every_map_and_set() {
        let rule = Rule::Any {
            rules: vec![
                finish(
                    Maps::Map { map_id: 3 },
                    Style::Any,
                    Track::Main,
                    Goal::One { under_ms: None },
                ),
                Rule::Record {
                    maps: Maps::Set { set_id: 7 },
                    style: Style::Any,
                    track: Track::Main,
                    count: 1,
                    when: RecordWhen::Set,
                },
            ],
        };
        assert_eq!(rule.references(), (vec![3], vec![7]));
    }
}
