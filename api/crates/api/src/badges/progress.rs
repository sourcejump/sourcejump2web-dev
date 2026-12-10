//! How far one player is towards badges: a count (3 of 10 maps), whether the rule holds, and the runs that
//! count towards it. Read with the award query's own steps (`query::push_ranked`), so progress counts exactly
//! the runs an award would: valid 2.0 personal bests, never pre-2.0 runs.
//!
//! One query per rule part returns the `ranked` rows: one per map (per board for records)
//! the player has towards it. Rules over a tier range or any map can count thousands of maps, so for those
//! only each group's last row comes back, which carries the count and total. Whether the goal is met is then
//! worked out here from those counts, the same way `query::push_met` does in SQL; the tests compare the two.

use std::collections::HashMap;

use futures_util::{StreamExt, TryStreamExt, stream};
use sqlx::{FromRow, PgPool, Postgres, QueryBuilder};

use super::{
    query::{self, GoalKey, Need, Who},
    rule::{Maps, Rule, Style},
};

/// A player's standing towards one badge's rule.
#[derive(Debug, Clone, PartialEq)]
pub struct Progress {
    /// Maps, boards or styles done, towards `total`. For `All` the parts met, for `Any` the furthest part's.
    pub done: u32,
    pub total: u32,
    /// The rule holds now. A badge someone holds may no longer meet it (a record beaten): holding stays.
    pub met: bool,
    /// For a total-time goal, the best total so far once every map is finished, in seconds.
    pub best_total: Option<f64>,
    /// The runs that count, for rules naming maps; empty for a tier range or any map.
    pub finishes: Vec<Finish>,
}

/// A run that counts towards a rule: the earliest that qualified on its map (per style when the rule counts
/// per style).
#[derive(Debug, Clone, PartialEq)]
pub struct Finish {
    pub map: String,
    pub style: String,
    pub run_id: i64,
    pub time: f64,
}

/// Rule parts read at once, each on its own connection. One part per query: unions of many parts plan
/// badly here (on the bench DB, 198 parts took 1.4 s in batches of 50 and 37 ms one by one; four at once
/// brought the heaviest player from 98 ms to 39 ms).
const PARTS_AT_ONCE: usize = 4;

#[derive(Debug, FromRow)]
struct Row {
    badge_id: i64,
    part: i32,
    style: Option<String>,
    map: Option<String>,
    run_id: Option<i64>,
    time: Option<f64>,
    units: Option<i64>,
    total: Option<f64>,
    /// How many maps "all" means now, on its own row.
    need: Option<i64>,
}

/// One `Finish` or `Record` part of a badge's rule, numbered in the rule's depth-first order.
struct Leaf<'a> {
    badge_id: i64,
    part: i32,
    goal: GoalKey<'a>,
    need: Need,
}

/// `player`'s progress towards each badge, by badge ID. Manual badges have none.
pub async fn progress(
    db: &PgPool,
    rules: &[(i64, &Rule)],
    player: i64,
    ranked_styles: &[String],
) -> Result<HashMap<i64, Progress>, sqlx::Error> {
    let mut leaves = Vec::new();
    for &(badge_id, rule) in rules {
        collect_leaves(badge_id, rule, &mut 0, &mut leaves);
    }
    // Built up front: with the reads made inside the stream, the compiler can't prove it `Send` for every
    // lifetime, as the router needs.
    let reads: Vec<_> = leaves
        .iter()
        .map(|leaf| read_part(db, leaf, player, ranked_styles))
        .collect();
    let found: Vec<Vec<Row>> = stream::iter(reads)
        .buffer_unordered(PARTS_AT_ONCE)
        .try_collect()
        .await?;
    let mut rows: HashMap<(i64, i32), Vec<Row>> = HashMap::new();
    for row in found.into_iter().flatten() {
        rows.entry((row.badge_id, row.part)).or_default().push(row);
    }
    let leaves: HashMap<(i64, i32), &Leaf> =
        leaves.iter().map(|l| ((l.badge_id, l.part), l)).collect();
    let mut progress = HashMap::new();
    for &(badge_id, rule) in rules {
        let mut next = 0;
        if let Some(p) = evaluate(badge_id, rule, &mut next, &leaves, &rows, ranked_styles) {
            progress.insert(badge_id, p);
        }
    }
    Ok(progress)
}

/// The `ranked` rows of one rule part.
async fn read_part(
    db: &PgPool,
    leaf: &Leaf<'_>,
    player: i64,
    ranked: &[String],
) -> Result<Vec<Row>, sqlx::Error> {
    build(leaf, player, ranked)
        .build_query_as()
        .fetch_all(db)
        .await
}

fn collect_leaves<'a>(badge_id: i64, rule: &'a Rule, next: &mut i32, out: &mut Vec<Leaf<'a>>) {
    match rule {
        Rule::All { rules } | Rule::Any { rules } => {
            for rule in rules {
                collect_leaves(badge_id, rule, next, out);
            }
        }
        Rule::Mapped { .. } | Rule::Manual => {}
        Rule::Finish { .. } | Rule::Record { .. } => {
            let (goal, need) = query::leaf(rule).expect("a finish or record rule is a leaf");
            out.push(Leaf {
                badge_id,
                part: *next,
                goal,
                need,
            });
            *next += 1;
        }
    }
}

/// Whether a rule names its maps one by one (a map or a set), so each map's run is worth listing.
fn names_maps(maps: &Maps) -> bool {
    matches!(maps, Maps::Map { .. } | Maps::Set { .. })
}

fn build(leaf: &Leaf, player: i64, ranked: &[String]) -> QueryBuilder<Postgres> {
    let mut query = QueryBuilder::new("SELECT ");
    query
        .push_bind(leaf.badge_id)
        .push("::bigint AS badge_id, ")
        .push_bind(leaf.part)
        .push(
            "::int AS part, x.style, m.name AS map, x.run_id, x.time, x.units, x.total, \
             NULL::bigint AS need FROM (",
        );
    query::push_ranked(&mut query, &leaf.goal, Who::Player(player), ranked);
    query.push(" SELECT * FROM ranked");
    if !names_maps(leaf.goal.maps) {
        query.push(" WHERE n = units");
    }
    query.push(") x LEFT JOIN maps m ON m.id = x.map_id");
    if let Need::AllMaps | Need::Total { .. } = leaf.need {
        query
            .push(" UNION ALL SELECT ")
            .push_bind(leaf.badge_id)
            .push("::bigint, ")
            .push_bind(leaf.part)
            .push("::int, NULL, NULL, NULL, NULL, NULL, NULL, ");
        query::push_map_count(&mut query, leaf.goal.maps, leaf.goal.track);
        query.push("::bigint");
    }
    query
}

fn evaluate(
    badge_id: i64,
    rule: &Rule,
    next: &mut i32,
    leaves: &HashMap<(i64, i32), &Leaf>,
    rows: &HashMap<(i64, i32), Vec<Row>>,
    ranked: &[String],
) -> Option<Progress> {
    match rule {
        Rule::Mapped { .. } | Rule::Manual => None,
        Rule::Finish { .. } | Rule::Record { .. } => {
            let key = (badge_id, *next);
            *next += 1;
            let leaf = leaves.get(&key)?;
            Some(evaluate_leaf(
                leaf,
                rows.get(&key).map_or(&[], Vec::as_slice),
                ranked,
            ))
        }
        Rule::All { rules } | Rule::Any { rules } => {
            let parts: Vec<Progress> = rules
                .iter()
                .filter_map(|r| evaluate(badge_id, r, next, leaves, rows, ranked))
                .collect();
            let finishes = parts.iter().flat_map(|p| p.finishes.clone()).collect();
            if let Rule::All { .. } = rule {
                let met = parts.iter().filter(|p| p.met).count();
                Some(Progress {
                    done: count(met),
                    total: count(parts.len()),
                    met: !parts.is_empty() && met == parts.len(),
                    best_total: None,
                    finishes,
                })
            } else {
                // The part closest to done stands for the rule.
                let best = parts.iter().max_by(|a, b| {
                    (a.met, share(a))
                        .partial_cmp(&(b.met, share(b)))
                        .unwrap_or(std::cmp::Ordering::Equal)
                })?;
                Some(Progress {
                    finishes,
                    ..best.clone()
                })
            }
        }
    }
}

fn share(p: &Progress) -> f64 {
    if p.total == 0 {
        0.0
    } else {
        f64::from(p.done) / f64::from(p.total)
    }
}

fn count(n: usize) -> u32 {
    u32::try_from(n).unwrap_or(u32::MAX)
}

/// A group of `ranked` rows: all of the player's, or one style's for per-style goals.
#[derive(Default)]
struct Group {
    units: i64,
    total: f64,
}

fn evaluate_leaf(leaf: &Leaf, rows: &[Row], ranked: &[String]) -> Progress {
    let need = match leaf.need {
        Need::Count(n) => n,
        Need::AllMaps | Need::Total { .. } => rows.iter().find_map(|r| r.need).unwrap_or(0),
    };
    let per_style = leaf.goal.per_style();
    let mut groups: HashMap<&str, Group> = HashMap::new();
    let mut finishes = Vec::new();
    for row in rows.iter().filter(|r| r.need.is_none()) {
        let key = if per_style {
            row.style.as_deref().unwrap_or_default()
        } else {
            ""
        };
        let group = groups.entry(key).or_default();
        group.units = row.units.unwrap_or(0);
        group.total = row.total.unwrap_or(0.0);
        if names_maps(leaf.goal.maps)
            && let (Some(map), Some(style), Some(run_id), Some(time)) =
                (&row.map, &row.style, row.run_id, row.time)
        {
            finishes.push(Finish {
                map: map.clone(),
                style: style.clone(),
                run_id,
                time,
            });
        }
    }
    // As `query::push_met`: a count is met at the Nth, "all" at the set's size now (never for an empty
    // set), a total once every map is in and the times add up to under the limit.
    let met = |g: &Group| match leaf.need {
        Need::Count(n) => g.units >= n,
        Need::AllMaps => need > 0 && g.units >= need,
        Need::Total { under_ms } => {
            need > 0 && g.units == need && g.total < f64::from(under_ms) / 1000.0
        }
    };
    let done_of = |g: &Group| u32::try_from(g.units.min(need).max(0)).unwrap_or(0);
    let total = u32::try_from(need.max(0)).unwrap_or(0);
    let best_total = |g: &Group| {
        (matches!(leaf.need, Need::Total { .. }) && need > 0 && g.units == need).then_some(g.total)
    };

    match leaf.goal.style {
        Style::EveryRanked => {
            let styles_met = ranked
                .iter()
                .filter(|style| groups.get(style.as_str()).is_some_and(met))
                .count();
            Progress {
                done: count(styles_met),
                total: count(ranked.len()),
                met: !ranked.is_empty() && styles_met == ranked.len(),
                best_total: None,
                finishes,
            }
        }
        Style::Same => {
            // The style closest to the goal stands for it; its runs are the ones listed.
            let best = groups.iter().max_by(|(_, a), (_, b)| {
                (met(a), a.units, -a.total)
                    .partial_cmp(&(met(b), b.units, -b.total))
                    .unwrap_or(std::cmp::Ordering::Equal)
            });
            match best {
                Some((style, group)) => Progress {
                    done: done_of(group),
                    total,
                    met: met(group),
                    best_total: best_total(group),
                    finishes: finishes.into_iter().filter(|f| f.style == *style).collect(),
                },
                None => Progress {
                    done: 0,
                    total,
                    met: false,
                    best_total: None,
                    finishes,
                },
            }
        }
        Style::Any | Style::Is { .. } => {
            let group = groups.remove("").unwrap_or_default();
            Progress {
                done: done_of(&group),
                total,
                met: met(&group),
                best_total: best_total(&group),
                finishes,
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use sqlx::PgPool;

    use super::progress;
    use crate::badges::{
        query::{
            Purpose, Who, awards,
            tests::{ALICE, BOB, GABE, make_set, map_id, send, setup},
        },
        rule::{Goal, Maps, RecordWhen, Rule, Style, Track},
    };

    fn ranked() -> Vec<String> {
        ["normal", "sw", "w"].map(String::from).to_vec()
    }

    fn finish(maps: Maps, style: Style, goal: Goal) -> Rule {
        Rule::Finish {
            maps,
            style,
            track: Track::Main,
            goal,
        }
    }

    /// Every player's progress agrees with the award query on whether each rule holds.
    async fn agrees(db: &PgPool, rules: &[Rule]) {
        let numbered: Vec<(i64, &Rule)> = (1..).zip(rules).collect();
        let mut conn = db.acquire().await.unwrap();
        for player in [GABE, ALICE, BOB] {
            let found = progress(db, &numbered, player, &ranked()).await.unwrap();
            let awarded = awards(
                &mut conn,
                &numbered,
                Who::Player(player),
                Purpose::Recheck,
                &ranked(),
            )
            .await
            .unwrap();
            for &(id, rule) in &numbered {
                let met = found.get(&id).is_some_and(|p| p.met);
                let has = awarded.iter().any(|a| a.badge_id == id);
                assert_eq!(met, has, "player {player}, {rule:?}: {:?}", found.get(&id));
            }
        }
    }

    #[sqlx::test]
    async fn progress_counts_what_awards_count(db: PgPool) {
        let key = setup(&db).await;
        // Gabe: a, b on normal, c on sw. Alice: a on sw only. Bob: nothing.
        send(&db, &key, "1", GABE, "bhop_a", "normal", 0, 30.0, 1).await;
        send(&db, &key, "2", GABE, "bhop_b", "normal", 0, 40.0, 2).await;
        send(&db, &key, "3", GABE, "bhop_c", "sw", 0, 50.0, 3).await;
        send(&db, &key, "4", ALICE, "bhop_a", "sw", 0, 25.0, 4).await;
        let set = make_set(&db, "abc", &["bhop_a", "bhop_b", "bhop_c"]).await;
        let a = map_id(&db, "bhop_a").await;
        let set_maps = || Maps::Set { set_id: set };

        let rules = vec![
            finish(set_maps(), Style::Any, Goal::All { under_ms: None }),
            finish(set_maps(), Style::Same, Goal::All { under_ms: None }),
            finish(
                set_maps(),
                Style::Any,
                Goal::AtLeast {
                    n: 2,
                    under_ms: None,
                },
            ),
            finish(
                Maps::Any,
                Style::Any,
                Goal::AtLeast {
                    n: 3,
                    under_ms: None,
                },
            ),
            finish(
                Maps::Map { map_id: a },
                Style::EveryRanked,
                Goal::One { under_ms: None },
            ),
            finish(
                Maps::Map { map_id: a },
                Style::Any,
                Goal::One {
                    under_ms: Some(28_000),
                },
            ),
            finish(set_maps(), Style::Any, Goal::Total { under_ms: 130_000 }),
            Rule::Record {
                maps: Maps::Any,
                style: Style::Any,
                track: Track::Main,
                count: 2,
                when: RecordWhen::Set,
            },
            Rule::All {
                rules: vec![
                    finish(
                        Maps::Map { map_id: a },
                        Style::Any,
                        Goal::One { under_ms: None },
                    ),
                    finish(set_maps(), Style::Any, Goal::All { under_ms: None }),
                ],
            },
        ];
        agrees(&db, &rules).await;

        let numbered: Vec<(i64, &Rule)> = (1..).zip(&rules).collect();
        let gabe = progress(&db, &numbered, GABE, &ranked()).await.unwrap();
        let line = |id: i64| (gabe[&id].done, gabe[&id].total, gabe[&id].met);
        assert_eq!(line(1), (3, 3, true));
        // On one style, normal is furthest: two of three.
        assert_eq!(line(2), (2, 3, false));
        assert_eq!(gabe[&2].finishes.len(), 2);
        assert_eq!(line(4), (3, 3, true));
        // One of three ranked styles on bhop_a.
        assert_eq!(line(5), (1, 3, false));
        // 30 s isn't under 28 s: not counted.
        assert_eq!(line(6), (0, 1, false));
        assert_eq!(gabe[&7].best_total, Some(120.0));
        assert!(gabe[&7].met);
        assert_eq!(line(9), (2, 2, true));
        let set_finishes: Vec<&str> = gabe[&1].finishes.iter().map(|f| f.map.as_str()).collect();
        assert_eq!(set_finishes, ["bhop_a", "bhop_b", "bhop_c"]);

        let bob = progress(&db, &numbered, BOB, &ranked()).await.unwrap();
        assert_eq!((bob[&1].done, bob[&1].total), (0, 3));
        assert!(bob.values().all(|p| !p.met && p.finishes.is_empty()));
    }

    #[sqlx::test]
    async fn pre_2_0_runs_never_count(db: PgPool) {
        let key = setup(&db).await;
        send(&db, &key, "1", GABE, "bhop_a", "normal", 0, 30.0, 1).await;
        let a = map_id(&db, "bhop_a").await;
        // Alice's pre-2.0 run on the same map, as the old site's import keeps it.
        sqlx::query(
            "INSERT INTO legacy_maps (id, name, points, has_runs) VALUES (1, 'bhop_a', 0, true)",
        )
        .execute(&db)
        .await
        .unwrap();
        sqlx::query("INSERT INTO legacy_players (steamid64, name) VALUES ($1, 'alice')")
            .bind(ALICE)
            .execute(&db)
            .await
            .unwrap();
        sqlx::query(
            "INSERT INTO legacy_runs (id, map_id, player_steamid64, player_name, server_hostname, time, sync, \
             strafes, jumps, initial_record) VALUES (1, 1, $1, 'alice', 'old', 20.0, 90, 10, 10, true)",
        )
        .bind(ALICE)
        .execute(&db)
        .await
        .unwrap();
        let rules = [finish(
            Maps::Map { map_id: a },
            Style::Any,
            Goal::One { under_ms: None },
        )];
        let numbered: Vec<(i64, &Rule)> = (1..).zip(&rules).collect();
        let alice = progress(&db, &numbered, ALICE, &ranked()).await.unwrap();
        assert_eq!((alice[&1].done, alice[&1].met), (0, false));
    }
}
