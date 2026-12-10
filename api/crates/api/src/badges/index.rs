//! The badge index: which badges a new personal best could earn, answered in memory so most runs cost the
//! worker no query at all.
//!
//! Every `Finish` and `Record` part of every rule becomes a trigger, filed under what it covers: a map, a set,
//! each tier of its range, or any map. A run looks up its map, its map's sets, its track's tier and "any",
//! then checks style, track and time on what those hold. A trigger only says a badge *could* be earned; the
//! badge's query confirms it, except where the run alone settles the rule (`Match::settled`).
//!
//! Built from the badges table and rebuilt whenever a rule changes, never edited in place.

use std::collections::HashMap;

use super::rule::{Goal, Maps, RecordWhen, Rule, Style, Track};

pub struct Index {
    rules: HashMap<i64, Rule>,
    ranked_styles: Vec<String>,
    by_map: HashMap<i64, Vec<Trigger>>,
    by_set: HashMap<i64, Vec<Trigger>>,
    by_tier: HashMap<i16, Vec<Trigger>>,
    any_map: Vec<Trigger>,
}

#[derive(Debug, Clone)]
struct Trigger {
    badge_id: i64,
    style: Style,
    track: Track,
    check: Check,
    /// Whether a run that passes this trigger meets the whole rule: the rule is this one part, and it asks
    /// for one map (or one record) that the run is.
    settles: bool,
}

#[derive(Debug, Clone, Copy)]
enum Check {
    /// `under` in seconds. `timed`: the goal depends on times, so a faster run on a board the player had
    /// already finished can still earn it.
    Finish {
        under: Option<f64>,
        timed: bool,
    },
    RecordSet,
    RecordHeld,
}

/// What the worker knows about a new personal best.
#[derive(Debug)]
pub struct Run<'a> {
    pub map_id: i64,
    /// The map sets the map is in.
    pub sets: &'a [i64],
    /// The tier of the run's map and track, if tiers are published and it has one.
    pub tier: Option<i16>,
    pub style: &'a str,
    pub track: i16,
    pub time: f64,
    /// Whether the player had already finished this board: a faster run, not a new one.
    pub improvement: bool,
    /// Whether it was the board's record when set.
    pub was_record: bool,
    /// Whether the player holds the board's record now.
    pub holds_record: bool,
}

#[derive(Debug, PartialEq, Eq)]
pub struct Match {
    pub badge_id: i64,
    /// The run meets the badge's rule on its own; no query needed.
    pub settled: bool,
}

impl Index {
    /// An index of these badges. Manual rules have no triggers.
    pub fn build(
        badges: impl IntoIterator<Item = (i64, Rule)>,
        ranked_styles: Vec<String>,
    ) -> Self {
        let mut index = Self {
            rules: HashMap::new(),
            ranked_styles,
            by_map: HashMap::new(),
            by_set: HashMap::new(),
            by_tier: HashMap::new(),
            any_map: Vec::new(),
        };
        for (badge_id, rule) in badges {
            index.add(badge_id, &rule, true);
            index.rules.insert(badge_id, rule);
        }
        index
    }

    fn add(&mut self, badge_id: i64, rule: &Rule, whole_rule: bool) {
        let (maps, style, track, check, settles) = match rule {
            Rule::Finish {
                maps,
                style,
                track,
                goal,
            } => {
                let (under, timed) = match *goal {
                    Goal::One { under_ms }
                    | Goal::All { under_ms }
                    | Goal::AtLeast { under_ms, .. } => (under_ms.map(seconds), under_ms.is_some()),
                    Goal::Total { .. } => (None, true),
                };
                let one = matches!(goal, Goal::One { .. });
                (maps, style, *track, Check::Finish { under, timed }, one)
            }
            Rule::Record {
                maps,
                style,
                track,
                count,
                when,
            } => {
                let check = match when {
                    RecordWhen::Set => Check::RecordSet,
                    RecordWhen::HeldAtOnce => Check::RecordHeld,
                };
                (maps, style, *track, check, *count == 1)
            }
            Rule::All { rules } | Rule::Any { rules } => {
                for part in rules {
                    self.add(badge_id, part, false);
                }
                return;
            }
            // Runs never earn these.
            Rule::Mapped { .. } | Rule::Manual => return,
        };
        let trigger = Trigger {
            badge_id,
            style: style.clone(),
            track,
            check,
            // Every ranked style needs the others too.
            settles: whole_rule && settles && *style != Style::EveryRanked,
        };
        match maps {
            Maps::Map { map_id } => self.by_map.entry(*map_id).or_default().push(trigger),
            Maps::Set { set_id } => self.by_set.entry(*set_id).or_default().push(trigger),
            Maps::Tiers { min, max } => {
                // `Rule::check` bounds the range, so this spreads over at most `MAX_TIER` tiers.
                for tier in *min..=*max {
                    self.by_tier.entry(tier).or_default().push(trigger.clone());
                }
            }
            Maps::Any => self.any_map.push(trigger),
        }
    }

    pub fn rule(&self, badge_id: i64) -> Option<&Rule> {
        self.rules.get(&badge_id)
    }

    pub fn ranked_styles(&self) -> &[String] {
        &self.ranked_styles
    }

    pub fn len(&self) -> usize {
        self.rules.len()
    }

    /// The badges this run could earn, each once, in badge order.
    pub fn matches(&self, run: &Run) -> Vec<Match> {
        let lists = [self.by_map.get(&run.map_id), Some(&self.any_map)]
            .into_iter()
            .chain(run.sets.iter().map(|set| self.by_set.get(set)))
            .chain([run.tier.and_then(|tier| self.by_tier.get(&tier))])
            .flatten();
        let mut found: HashMap<i64, bool> = HashMap::new();
        for trigger in lists.flatten() {
            if self.passes(trigger, run) {
                *found.entry(trigger.badge_id).or_default() |= trigger.settles;
            }
        }
        let mut matches: Vec<Match> = found
            .into_iter()
            .map(|(badge_id, settled)| Match { badge_id, settled })
            .collect();
        matches.sort_by_key(|m| m.badge_id);
        matches
    }

    fn passes(&self, trigger: &Trigger, run: &Run) -> bool {
        let style = match &trigger.style {
            Style::Any | Style::Same => true,
            Style::Is { style } => style == run.style,
            Style::EveryRanked => self.ranked_styles.iter().any(|s| s == run.style),
        };
        let track = match trigger.track {
            Track::Main => run.track == 0,
            Track::Bonus { n } => run.track == n,
            Track::AnyBonus => run.track > 0,
            Track::Any => true,
        };
        style
            && track
            && match trigger.check {
                // A faster time on a finished board adds no map, so only time goals can change.
                Check::Finish { under, timed } => {
                    (timed || !run.improvement) && under.is_none_or(|under| run.time < under)
                }
                Check::RecordSet => run.was_record,
                Check::RecordHeld => run.holds_record,
            }
    }
}

fn seconds(ms: u32) -> f64 {
    f64::from(ms) / 1000.0
}

#[cfg(test)]
mod tests {
    use super::*;

    fn run(map_id: i64) -> Run<'static> {
        Run {
            map_id,
            sets: &[],
            tier: None,
            style: "normal",
            track: 0,
            time: 50.0,
            improvement: false,
            was_record: false,
            holds_record: false,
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

    const ONE: Goal = Goal::One { under_ms: None };

    fn index() -> Index {
        Index::build(
            [
                (1, finish(Maps::Map { map_id: 7 }, Style::Any, ONE)),
                (
                    2,
                    finish(
                        Maps::Map { map_id: 7 },
                        Style::Any,
                        Goal::One {
                            under_ms: Some(40_000),
                        },
                    ),
                ),
                (
                    3,
                    finish(
                        Maps::Set { set_id: 1 },
                        Style::Any,
                        Goal::All { under_ms: None },
                    ),
                ),
                (
                    4,
                    finish(
                        Maps::Tiers { min: 4, max: 6 },
                        Style::Is { style: "sw".into() },
                        ONE,
                    ),
                ),
                (
                    5,
                    finish(
                        Maps::Any,
                        Style::Any,
                        Goal::AtLeast {
                            n: 100,
                            under_ms: None,
                        },
                    ),
                ),
                (
                    6,
                    Rule::Record {
                        maps: Maps::Any,
                        style: Style::Any,
                        track: Track::Main,
                        count: 1,
                        when: RecordWhen::Set,
                    },
                ),
                (
                    7,
                    Rule::All {
                        rules: vec![
                            finish(Maps::Map { map_id: 7 }, Style::Any, ONE),
                            finish(Maps::Map { map_id: 8 }, Style::Any, ONE),
                        ],
                    },
                ),
                (8, Rule::Manual),
                (9, finish(Maps::Map { map_id: 7 }, Style::EveryRanked, ONE)),
            ],
            vec!["normal".into(), "sw".into()],
        )
    }

    fn ids(matches: &[Match]) -> Vec<(i64, bool)> {
        matches.iter().map(|m| (m.badge_id, m.settled)).collect()
    }

    #[test]
    fn a_run_finds_the_badges_it_could_earn() {
        let index = index();
        assert_eq!(index.len(), 9);
        // Map 7 on normal, 50 s: not under 40, the every-style badge needs more, the pair needs map 8.
        assert_eq!(
            ids(&index.matches(&run(7))),
            [(1, true), (5, false), (7, false), (9, false)]
        );
        let fast = Run {
            time: 39.0,
            was_record: true,
            ..run(7)
        };
        assert_eq!(
            ids(&index.matches(&fast)),
            [
                (1, true),
                (2, true),
                (5, false),
                (6, true),
                (7, false),
                (9, false)
            ]
        );
        let in_set_and_tier = Run {
            sets: &[1, 2],
            tier: Some(5),
            style: "sw",
            ..run(30)
        };
        assert_eq!(
            ids(&index.matches(&in_set_and_tier)),
            [(3, false), (4, true), (5, false)]
        );
        // A bonus run matches no main-track rule.
        assert_eq!(ids(&index.matches(&Run { track: 1, ..run(7) })), []);
    }

    #[test]
    fn a_faster_time_on_a_finished_board_only_matters_to_time_goals_and_records() {
        let index = index();
        let improved = Run {
            improvement: true,
            time: 39.0,
            was_record: true,
            ..run(7)
        };
        assert_eq!(ids(&index.matches(&improved)), [(2, true), (6, true)]);
    }
}
