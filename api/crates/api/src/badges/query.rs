//! Each badge rule as one SQL query: who meets it, with the run that earned it. The same query runs for one
//! player (after their run, or to re-check an invalidation) and for everyone (a new badge, a re-tier or set
//! edit, the nightly check), so awards can't depend on how they were found.
//!
//! The query reads only valid 2.0 data: `personal_bests` holds valid runs only, `runs.was_record` is false for
//! invalid runs, and pre-2.0 runs live in their own tables. Players a ban keeps off the boards are never
//! awarded a badge, but keep those they have (`Purpose`).
//!
//! Every value from the rule is a bound parameter; only fixed SQL text is pushed as text.
//!
//! How a `Finish` or `Record` rule reads, step by step:
//! 1. `src`: the player's personal bests (or record runs, or held records) in the rule's maps, style and
//!    track, and under its time limit.
//! 2. `firsts`: the earliest per map (per board for records), and per style when the goal is on one style.
//! 3. `ranked`: those numbered in the order they were finished. The goal is met at the Nth, which is the
//!    earning run: N is 1 for one map, the count for "at least", the number of maps for "all". Badges that
//!    differ only in N (a ladder of 10, 25, 50 maps) share one pass and pick their own row.
//! 4. Per player: for `Same` the earliest style to meet it; for `EveryRanked` the latest, once every
//!    ranked style has.
//!
//! The earning run is one of the player's current personal bests, so for an award found later (a new badge,
//! the nightly check) the date is when that run was set, which can be after the rule was first met. Awards
//! made as runs arrive use the arriving run.

use chrono::{DateTime, Utc};
use sqlx::{FromRow, Postgres, QueryBuilder};

use super::rule::{Goal, Maps, RecordWhen, Rule, Style, Track};

#[derive(Debug, Clone, Copy)]
pub enum Who {
    Player(i64),
    Everyone,
}

/// Why the rule is checked. Banned players are never awarded a badge, but a badge they have is kept if the
/// rule still holds: a ban takes them off the boards, not their badges.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Purpose {
    Award,
    Recheck,
}

/// A player who meets a badge's rule, and the run that made them meet it: none for a map they made.
#[derive(Debug, PartialEq, Eq, FromRow)]
pub struct Award {
    pub badge_id: i64,
    pub player_steamid64: i64,
    pub run_id: Option<i64>,
    pub earned_at: DateTime<Utc>,
}

/// How many parts (a group of badges, or one badge) one query checks. Checking several at once saves a round
/// trip each, which is most of the cost of a one-player check; the limit keeps each query a sensible size.
const PARTS_PER_QUERY: usize = 50;

/// Everyone `who` names that meets each badge's rule now, by badge, then in the order they earned it; for
/// `Purpose::Award`, only those who don't have it yet. Manual rules award nobody. `ranked_styles` are the keys the ruleset ranks, for `Style::EveryRanked`.
pub async fn awards(
    conn: &mut sqlx::PgConnection,
    rules: &[(i64, &Rule)],
    who: Who,
    purpose: Purpose,
    ranked_styles: &[String],
) -> Result<Vec<Award>, sqlx::Error> {
    let plan = Plan::new(rules);
    let mut awards = Vec::new();
    for batch in plan.batches() {
        awards.extend(batch.awards(conn, who, purpose, ranked_styles).await?);
    }
    Ok(awards)
}

/// Rules grouped into the parts their queries check, so a long check (every badge, for everyone) can store
/// each query's awards as it goes. Grouping works across all the rules given, so plan them all at once.
pub struct Plan<'a>(Vec<Part<'a>>);

/// The parts one query checks.
pub struct Batch<'p, 'a>(&'p [Part<'a>]);

impl<'a> Plan<'a> {
    pub fn new(rules: &[(i64, &'a Rule)]) -> Self {
        Self(plan(rules))
    }

    pub fn batches(&self) -> impl Iterator<Item = Batch<'_, 'a>> {
        self.0.chunks(PARTS_PER_QUERY).map(Batch)
    }
}

impl Batch<'_, '_> {
    pub async fn awards(
        &self,
        conn: &mut sqlx::PgConnection,
        who: Who,
        purpose: Purpose,
        ranked_styles: &[String],
    ) -> Result<Vec<Award>, sqlx::Error> {
        build(self.0, who, purpose, ranked_styles)
            .build_query_as()
            .fetch_all(conn)
            .await
    }
}

/// One part of a query: badges whose rules differ only in how many maps or boards they need, read in one pass
/// (a ladder such as 10, 25, 50 and 100 maps, or many badges over one tier), or one badge's whole rule.
enum Part<'a> {
    Goal {
        goal: GoalKey<'a>,
        targets: Vec<(i64, Need)>,
    },
    Whole {
        badge_id: i64,
        rule: &'a Rule,
    },
}

/// What a group of badges reads: everything about a `Finish` or `Record` rule but its count.
#[derive(Clone, Copy, PartialEq, Eq, Hash)]
pub(super) struct GoalKey<'a> {
    pub source: Source,
    pub maps: &'a Maps,
    pub style: &'a Style,
    pub track: Track,
}

impl GoalKey<'_> {
    /// Whether the goal is counted per style (`Same`, `EveryRanked`) rather than over all styles together.
    pub fn per_style(&self) -> bool {
        matches!(self.style, Style::Same | Style::EveryRanked)
    }

    /// The columns `ranked` counts within.
    fn group(&self) -> &'static str {
        if self.per_style() {
            "player, style"
        } else {
            "player"
        }
    }
}

#[derive(Clone, Copy, PartialEq, Eq, Hash)]
pub(super) enum Source {
    /// Personal bests, under the time limit if there is one.
    Finish {
        under_ms: Option<u32>,
    },
    Record(RecordWhen),
}

/// When a badge's goal is met, counting maps (or boards) in the order they were finished.
#[derive(Clone, Copy)]
pub(super) enum Need {
    /// At the Nth.
    Count(i64),
    /// At the last of the rule's maps.
    AllMaps,
    /// At the last of the rule's maps, if their times add up to under this.
    Total { under_ms: u32 },
}

/// Splits rules into parts, grouping counts over the same maps, style, track and time limit.
fn plan<'a>(rules: &[(i64, &'a Rule)]) -> Vec<Part<'a>> {
    let mut parts = Vec::new();
    let mut grouped: std::collections::HashMap<GoalKey<'a>, usize> =
        std::collections::HashMap::new();
    for &(badge_id, rule) in rules {
        let Some((goal, need)) = leaf(rule) else {
            if let Rule::All { .. } | Rule::Any { .. } | Rule::Mapped { .. } = rule {
                parts.push(Part::Whole { badge_id, rule });
            }
            continue;
        };
        // Only plain counts share a pass; "all maps" and totals have conditions of their own.
        if let Need::Count(_) = need
            && let Some(&i) = grouped.get(&goal)
            && let Part::Goal { targets, .. } = &mut parts[i]
        {
            targets.push((badge_id, need));
            continue;
        }
        if let Need::Count(_) = need {
            grouped.insert(goal, parts.len());
        }
        parts.push(Part::Goal {
            goal,
            targets: vec![(badge_id, need)],
        });
    }
    parts
}

/// A `Finish` or `Record` rule as what it reads and when it's met; `None` for `All`, `Any` and `Manual`.
pub(super) fn leaf(rule: &Rule) -> Option<(GoalKey<'_>, Need)> {
    match rule {
        Rule::Finish {
            maps,
            style,
            track,
            goal,
        } => {
            let (under_ms, need) = match *goal {
                Goal::One { under_ms } => (under_ms, Need::Count(1)),
                Goal::AtLeast { n, under_ms } => (under_ms, Need::Count(i64::from(n))),
                Goal::All { under_ms } => (under_ms, Need::AllMaps),
                Goal::Total { under_ms } => (None, Need::Total { under_ms }),
            };
            let goal = GoalKey {
                source: Source::Finish { under_ms },
                maps,
                style,
                track: *track,
            };
            Some((goal, need))
        }
        Rule::Record {
            maps,
            style,
            track,
            count,
            when,
        } => {
            let goal = GoalKey {
                source: Source::Record(*when),
                maps,
                style,
                track: *track,
            };
            Some((goal, Need::Count(i64::from(*count))))
        }
        Rule::All { .. } | Rule::Any { .. } | Rule::Mapped { .. } | Rule::Manual => None,
    }
}

/// One query for these parts.
fn build(parts: &[Part], who: Who, purpose: Purpose, ranked: &[String]) -> QueryBuilder<Postgres> {
    let mut query = QueryBuilder::new(
        "SELECT q.badge_id, q.player AS player_steamid64, q.run_id, q.earned_at FROM (",
    );
    for (i, part) in parts.iter().enumerate() {
        if i > 0 {
            query.push(" UNION ALL ");
        }
        match part {
            Part::Goal { goal, targets } => push_goal(&mut query, goal, targets, who, ranked),
            Part::Whole { badge_id, rule } => {
                query
                    .push("SELECT ")
                    .push_bind(*badge_id)
                    .push("::bigint AS badge_id, player, run_id, earned_at FROM (");
                push_rule(&mut query, rule, who, ranked);
                query.push(") r");
            }
        }
    }
    query.push(") q");
    // Awards skip what the player has, so a check that finds nothing new sends nothing back.
    if purpose == Purpose::Award {
        query.push(
            " WHERE NOT EXISTS (SELECT 1 FROM records_bans b WHERE b.player_steamid64 = q.player) \
             AND NOT EXISTS (SELECT 1 FROM player_badges h \
                             WHERE h.player_steamid64 = q.player AND h.badge_id = q.badge_id)",
        );
    }
    query.push(" ORDER BY q.badge_id, q.earned_at, q.player");
    query
}

/// Pushes a query of `(player, run_id, earned_at)`, one row per player who meets `rule`, for a part of an
/// `All` or `Any`.
fn push_rule(query: &mut QueryBuilder<Postgres>, rule: &Rule, who: Who, ranked: &[String]) {
    match rule {
        Rule::Finish { .. } | Rule::Record { .. } => {
            let [Part::Goal { goal, targets }] = &plan(&[(0, rule)])[..] else {
                unreachable!("a finish or record rule plans as one goal")
            };
            query.push("SELECT player, run_id, earned_at FROM (");
            push_goal(query, goal, targets, who, ranked);
            query.push(") leaf");
        }
        Rule::All { rules } => push_parts(query, rules, true, who, ranked),
        Rule::Any { rules } => push_parts(query, rules, false, who, ranked),
        // Dated from when the map came to SourceJump: when staff named the mapper isn't kept.
        Rule::Mapped { maps } => {
            query.push(
                "SELECT DISTINCT ON (m.mapper_steamid64) m.mapper_steamid64 AS player, NULL::bigint AS run_id, \
                 coalesce(m.listed_at, m.created_at) AS earned_at FROM maps m \
                 WHERE m.mapper_steamid64 IS NOT NULL",
            );
            if let Who::Player(steamid64) = who {
                query
                    .push(" AND m.mapper_steamid64 = ")
                    .push_bind(steamid64);
            }
            match maps {
                Maps::Map { map_id } => {
                    query.push(" AND m.id = ").push_bind(*map_id);
                }
                Maps::Set { set_id } => {
                    query
                        .push(" AND m.id IN (SELECT map_id FROM map_set_maps WHERE set_id = ")
                        .push_bind(*set_id)
                        .push(")");
                }
                // Refused by `Rule::check`.
                Maps::Tiers { .. } => {
                    query.push(" AND false");
                }
                Maps::Any => {}
            }
            query.push(" ORDER BY m.mapper_steamid64, earned_at");
        }
        // Refused inside `All` and `Any` by `Rule::check`.
        Rule::Manual => {
            query.push(
                "SELECT NULL::bigint AS player, NULL::bigint AS run_id, NULL::timestamptz AS earned_at \
                 WHERE false",
            );
        }
    }
}

/// Pushes a query of `(badge_id, player, run_id, earned_at)` for badges sharing `goal`.
fn push_goal(
    query: &mut QueryBuilder<Postgres>,
    goal: &GoalKey,
    targets: &[(i64, Need)],
    who: Who,
    ranked: &[String],
) {
    query.push("SELECT badge_id, player, run_id, earned_at FROM (");
    push_ranked(query, goal, who, ranked);
    query.push(", met AS (");
    push_met(query, goal, targets);
    query.push(") ");
    match goal.style {
        Style::Any | Style::Is { .. } => query.push("SELECT badge_id, player, run_id, earned_at FROM met"),
        Style::Same => query.push(
            "SELECT DISTINCT ON (badge_id, player) badge_id, player, run_id, earned_at FROM met \
             ORDER BY badge_id, player, earned_at, run_id",
        ),
        Style::EveryRanked => query
            .push(
                "SELECT DISTINCT ON (badge_id, player) badge_id, player, run_id, earned_at FROM met \
                 WHERE (badge_id, player) IN \
                 (SELECT badge_id, player FROM met GROUP BY badge_id, player HAVING count(*) = ",
            )
            .push_bind(i64::try_from(ranked.len()).unwrap_or(i64::MAX))
            .push(") ORDER BY badge_id, player, earned_at DESC, run_id DESC"),
    };
    query.push(") goal");
}

/// Pushes `WITH src AS (…), firsts AS (…), ranked AS (…)` for `goal`: the steps the module comment describes.
/// `ranked` has one row per map (per board for records) a player counts towards the goal, in the order they
/// were finished, with `n` (its place), `units` (how many in its group) and `total` (their times added up).
/// The award query and the progress query (`progress.rs`) both read it, so they count the same runs.
pub(super) fn push_ranked(
    query: &mut QueryBuilder<Postgres>,
    goal: &GoalKey,
    who: Who,
    ranked: &[String],
) {
    let group = goal.group();
    // What counts once: a map for finishes, a board for records.
    let unit = match goal.source {
        Source::Finish { .. } => "map_id",
        Source::Record(_) => "map_id, style, track",
    };
    query.push("WITH src AS (");
    match goal.source {
        Source::Finish { .. } => query.push(
            "SELECT pb.player_steamid64 AS player, pb.style, pb.map_id, pb.track, pb.run_id, pb.finished_at, \
             pb.time FROM personal_bests pb WHERE true",
        ),
        Source::Record(RecordWhen::Set) => query.push(
            "SELECT pb.player_steamid64 AS player, pb.style, pb.map_id, pb.track, pb.id AS run_id, \
             pb.finished_at, pb.time FROM runs pb WHERE pb.was_record AND pb.invalidated_at IS NULL",
        ),
        Source::Record(RecordWhen::HeldAtOnce) => query.push(
            "SELECT pb.player_steamid64 AS player, pb.style, pb.map_id, pb.track, pb.run_id, pb.finished_at, \
             pb.time FROM world_record_holders h JOIN personal_bests pb \
             USING (player_steamid64, map_id, style, track) WHERE true",
        ),
    };
    if let Who::Player(steamid64) = who {
        query
            .push(" AND pb.player_steamid64 = ")
            .push_bind(steamid64);
    }
    push_maps_filter(query, goal.maps, "pb");
    push_track_filter(query, goal.track, "pb");
    match goal.style {
        Style::Any | Style::Same => {}
        Style::Is { style } => {
            query.push(" AND pb.style = ").push_bind(style.clone());
        }
        Style::EveryRanked => {
            query
                .push(" AND pb.style = ANY(")
                .push_bind(ranked.to_vec())
                .push(")");
        }
    }
    if let Source::Finish { under_ms: Some(ms) } = goal.source {
        query.push(" AND pb.time < ").push_bind(seconds(ms));
    }

    query.push(format!(
        "), firsts AS (SELECT DISTINCT ON ({group}, {unit}) * FROM src \
         ORDER BY {group}, {unit}, finished_at, run_id), \
         ranked AS (SELECT *, row_number() OVER (PARTITION BY {group} ORDER BY finished_at, run_id) AS n, \
         count(*) OVER (PARTITION BY {group}) AS units, sum(time) OVER (PARTITION BY {group}) AS total \
         FROM firsts)"
    ));
}

/// Pushes the `met` query: per badge, the row of `ranked` where its goal is met.
fn push_met(query: &mut QueryBuilder<Postgres>, goal: &GoalKey, targets: &[(i64, Need)]) {
    let counts: Vec<(i64, i64)> = targets
        .iter()
        .filter_map(|&(badge_id, need)| match need {
            Need::Count(n) => Some((badge_id, n)),
            Need::AllMaps | Need::Total { .. } => None,
        })
        .collect();
    if counts.is_empty() {
        // `plan` gives "all maps" and totals a part of their own.
        let [(badge_id, need)] = targets else {
            unreachable!("an all-maps or total goal is planned alone")
        };
        query
            .push("SELECT ")
            .push_bind(*badge_id)
            .push("::bigint AS badge_id, player, style, run_id, finished_at AS earned_at FROM ranked WHERE ");
        if let Need::Total { under_ms } = need {
            // Ordered by finish time, the last map finished is the earning run.
            query.push("n = units AND units = ");
            push_map_count(query, goal.maps, goal.track);
            query.push(" AND total < ").push_bind(seconds(*under_ms));
        } else {
            query.push("n = ");
            push_map_count(query, goal.maps, goal.track);
        }
    } else {
        let (badge_ids, needs): (Vec<i64>, Vec<i64>) = counts.into_iter().unzip();
        query
            .push(
                "SELECT t.badge_id, r.player, r.style, r.run_id, r.finished_at AS earned_at FROM ranked r \
                 JOIN unnest(",
            )
            .push_bind(badge_ids)
            .push("::bigint[], ")
            .push_bind(needs)
            .push("::bigint[]) AS t(badge_id, n) ON r.n = t.n");
    }
}

/// `All` keeps players who meet every part, earned by the part met last; `Any` takes the part met first.
fn push_parts(
    query: &mut QueryBuilder<Postgres>,
    rules: &[Rule],
    all: bool,
    who: Who,
    ranked: &[String],
) {
    query.push("SELECT player, run_id, earned_at FROM (WITH parts AS (");
    for (part, rule) in rules.iter().enumerate() {
        if part > 0 {
            query.push(" UNION ALL ");
        }
        query.push(format!(
            "SELECT {part} AS part, player, run_id, earned_at FROM ("
        ));
        push_rule(query, rule, who, ranked);
        query.push(") p");
    }
    query.push(") SELECT DISTINCT ON (player) player, run_id, earned_at FROM parts ");
    if all {
        query
            .push("WHERE player IN (SELECT player FROM parts GROUP BY player HAVING count(DISTINCT part) = ")
            .push_bind(i64::try_from(rules.len()).unwrap_or(i64::MAX))
            .push(") ORDER BY player, earned_at DESC, run_id DESC");
    } else {
        query.push("ORDER BY player, earned_at, run_id");
    }
    query.push(") parts");
}

/// Keeps rows of `alias` (with `map_id` and `track`) in the rule's maps.
fn push_maps_filter(query: &mut QueryBuilder<Postgres>, maps: &Maps, alias: &str) {
    match maps {
        Maps::Map { map_id } => {
            query
                .push(format!(" AND {alias}.map_id = "))
                .push_bind(*map_id);
        }
        Maps::Set { set_id } => {
            query
                .push(format!(
                    " AND {alias}.map_id IN (SELECT map_id FROM map_set_maps WHERE set_id = "
                ))
                .push_bind(*set_id)
                .push(")");
        }
        Maps::Tiers { min, max } => {
            query
                .push(format!(
                    " AND {TIERS_PUBLISHED} AND EXISTS (SELECT 1 FROM current_map_tiers t \
                     WHERE t.map_id = {alias}.map_id AND t.track = {alias}.track AND t.tier BETWEEN "
                ))
                .push_bind(*min)
                .push(" AND ")
                .push_bind(*max)
                .push(")");
        }
        Maps::Any => {}
    }
}

/// Tiers mean nothing until the community has a tier count, so a tier rule matches no map before then
/// (`maps/tiers.rs`).
const TIERS_PUBLISHED: &str = "(SELECT value->>'count' FROM policies WHERE name = 'tiers' ORDER BY version DESC LIMIT 1) IS NOT NULL";

fn push_track_filter(query: &mut QueryBuilder<Postgres>, track: Track, alias: &str) {
    match track {
        Track::Main => {
            query.push(format!(" AND {alias}.track = 0"));
        }
        Track::Bonus { n } => {
            query.push(format!(" AND {alias}.track = ")).push_bind(n);
        }
        Track::AnyBonus => {
            query.push(format!(" AND {alias}.track > 0"));
        }
        Track::Any => {}
    }
}

/// How many maps "all" means, counted when the query runs: a set's maps now, or the maps with a track in the
/// tier range now.
pub(super) fn push_map_count(query: &mut QueryBuilder<Postgres>, maps: &Maps, track: Track) {
    match maps {
        Maps::Map { .. } => {
            query.push("1");
        }
        Maps::Set { set_id } => {
            query
                .push("(SELECT count(*) FROM map_set_maps WHERE set_id = ")
                .push_bind(*set_id)
                .push(")");
        }
        Maps::Tiers { min, max } => {
            query
                .push("(SELECT count(DISTINCT t.map_id) FROM current_map_tiers t WHERE t.tier BETWEEN ")
                .push_bind(*min)
                .push(" AND ")
                .push_bind(*max);
            push_track_filter(query, track, "t");
            query.push(")");
        }
        // Refused by `Rule::check`: every map on the site has no fixed count.
        Maps::Any => {
            query.push("0");
        }
    }
}

fn seconds(ms: u32) -> f64 {
    f64::from(ms) / 1000.0
}

#[cfg(test)]
pub(crate) mod tests {
    use serde_json::json;
    use sqlx::PgPool;

    use super::{Purpose, Who, awards};
    use crate::{
        badges::rule::{Goal, Maps, RecordWhen, Rule, Style, Track},
        runs::tests::backdate,
        servers::keys,
        test_client,
    };

    pub(crate) const GABE: i64 = 76_561_197_960_287_930;
    pub(crate) const ALICE: i64 = 76_561_197_960_287_931;
    pub(crate) const BOB: i64 = 76_561_197_960_287_932;

    fn ranked() -> Vec<String> {
        ["normal", "sw", "w"].map(String::from).to_vec()
    }

    /// Ranks normal, sw and w, and returns a server key.
    pub(crate) async fn setup(db: &PgPool) -> String {
        sqlx::query(
            r#"INSERT INTO rulesets (version, document) VALUES (1, '{
                "plugin": {"min_version": "0.0.0"}, "cvars": {}, "plugins": {"required": [], "forbidden": []},
                "styles": [{"key": "normal", "name": "Normal", "settings": {}},
                           {"key": "sw", "name": "Sideways", "settings": {}},
                           {"key": "w", "name": "W-Only", "settings": {}}],
                "zones": {"source_url": "http://localhost", "controlled_types": []}, "features": {}
            }')"#,
        )
        .execute(db)
        .await
        .unwrap();
        let key = keys::issue(db, "Test server").await.unwrap().key;
        backdate(db).await;
        key
    }

    /// Submits run `id` through the ingest, so personal bests and records are kept as they really are. `at`
    /// orders the runs' finish times.
    #[allow(clippy::too_many_arguments)]
    pub(crate) async fn send(
        db: &PgPool,
        key: &str,
        id: &str,
        steamid64: i64,
        map: &str,
        style: &str,
        track: i16,
        time: f64,
        at: i64,
    ) {
        let name = match steamid64 {
            GABE => "gabe",
            ALICE => "alice",
            _ => "bob",
        };
        let mut body = crate::runs::tests::run(id, time);
        body["player"] = json!({ "steamid64": steamid64.to_string(), "name": name });
        body["map"] = json!(map);
        body["style"] = json!(style);
        body["track"] = json!(track);
        body["finished_at"] = json!(1_792_400_000 + at);
        let sent = test_client::post(db, "/v1/runs", Some(key), &body).await;
        assert_eq!(sent.status, 201, "{:?}", sent.body);
    }

    pub(crate) async fn map_id(db: &PgPool, name: &str) -> i64 {
        sqlx::query_scalar("SELECT id FROM maps WHERE name = $1")
            .bind(name)
            .fetch_one(db)
            .await
            .unwrap()
    }

    pub(crate) async fn make_set(db: &PgPool, name: &str, maps: &[&str]) -> i64 {
        let id: i64 = sqlx::query_scalar("INSERT INTO map_sets (name) VALUES ($1) RETURNING id")
            .bind(name)
            .fetch_one(db)
            .await
            .unwrap();
        sqlx::query(
            "INSERT INTO map_set_maps (set_id, map_id) SELECT $1, id FROM maps WHERE name = ANY($2)",
        )
        .bind(id)
        .bind(maps)
        .execute(db)
        .await
        .unwrap();
        id
    }

    /// Who meets `rule`, as (player, the earning run's server ID) in the order they earned it. Also checks
    /// that asking for each player alone gives exactly their row of the everyone query.
    async fn who(db: &PgPool, rule: &Rule) -> Vec<(String, String)> {
        assert_eq!(rule.check(&ranked()), Ok(()), "{rule:?}");
        let mut conn = db.acquire().await.unwrap();
        // The rule twice in one query, as the worker checks several badges at once: both answer the same.
        let rules = [(1, rule), (2, rule)];
        let both = awards(&mut conn, &rules, Who::Everyone, Purpose::Award, &ranked())
            .await
            .unwrap();
        let (everyone, again): (Vec<_>, Vec<_>) = both.into_iter().partition(|a| a.badge_id == 1);
        assert_eq!(everyone.len(), again.len());
        for player in [GABE, ALICE, BOB] {
            let alone = awards(
                &mut conn,
                &rules[..1],
                Who::Player(player),
                Purpose::Award,
                &ranked(),
            )
            .await
            .unwrap();
            let expected: Vec<_> = everyone
                .iter()
                .filter(|e| e.player_steamid64 == player)
                .collect();
            assert_eq!(alone.iter().collect::<Vec<_>>(), expected, "{rule:?}");
        }
        let mut named = Vec::new();
        for e in everyone {
            named.push(
                sqlx::query_as(
                    "SELECT p.name, r.server_run_id FROM runs r JOIN players p
                     ON p.steamid64 = r.player_steamid64 WHERE r.id = $1",
                )
                .bind(e.run_id)
                .fetch_one(db)
                .await
                .unwrap(),
            );
        }
        named
    }

    pub(crate) fn pair(player: &str, run: &str) -> (String, String) {
        (player.to_owned(), run.to_owned())
    }

    pub(crate) fn finish(maps: Maps, style: Style, goal: Goal) -> Rule {
        Rule::Finish {
            maps,
            style,
            track: Track::Main,
            goal,
        }
    }

    pub(crate) const ONE: Goal = Goal::One { under_ms: None };

    #[sqlx::test]
    async fn one_map_under_a_time(db: PgPool) {
        let key = setup(&db).await;
        send(&db, &key, "g1", GABE, "bhop_monster", "normal", 0, 45.0, 1).await;
        send(&db, &key, "a1", ALICE, "bhop_monster", "sw", 0, 38.0, 2).await;
        // A bonus doesn't count for a main-track rule.
        send(&db, &key, "b1", BOB, "bhop_monster", "normal", 1, 10.0, 3).await;
        let monster = Maps::Map {
            map_id: map_id(&db, "bhop_monster").await,
        };
        let under_40 = finish(
            monster.clone(),
            Style::Any,
            Goal::One {
                under_ms: Some(40_000),
            },
        );
        assert_eq!(who(&db, &under_40).await, [pair("alice", "a1")]);
        assert_eq!(
            who(&db, &finish(monster.clone(), Style::Any, ONE)).await,
            [pair("gabe", "g1"), pair("alice", "a1")]
        );
        let bonus = Rule::Finish {
            maps: monster,
            style: Style::Any,
            track: Track::AnyBonus,
            goal: ONE,
        };
        assert_eq!(who(&db, &bonus).await, [pair("bob", "b1")]);
    }

    #[sqlx::test]
    async fn a_set_on_mixed_styles_one_style_and_a_total(db: PgPool) {
        let key = setup(&db).await;
        send(&db, &key, "g1", GABE, "bhop_lego", "normal", 0, 60.0, 1).await;
        send(&db, &key, "g2", GABE, "bhop_lego2", "sw", 0, 60.0, 2).await;
        send(&db, &key, "g3", GABE, "bhop_lego3", "normal", 0, 60.0, 3).await;
        send(&db, &key, "a1", ALICE, "bhop_lego", "w", 0, 50.0, 4).await;
        send(&db, &key, "a2", ALICE, "bhop_lego2", "w", 0, 70.0, 5).await;
        send(&db, &key, "a3", ALICE, "bhop_lego3", "w", 0, 50.0, 6).await;
        // Bob has two of three.
        send(&db, &key, "b1", BOB, "bhop_lego", "normal", 0, 40.0, 7).await;
        send(&db, &key, "b2", BOB, "bhop_lego2", "normal", 0, 40.0, 8).await;
        let lego = Maps::Set {
            set_id: make_set(&db, "Lego", &["bhop_lego", "bhop_lego2", "bhop_lego3"]).await,
        };
        let all = Goal::All { under_ms: None };
        assert_eq!(
            who(&db, &finish(lego.clone(), Style::Any, all)).await,
            [pair("gabe", "g3"), pair("alice", "a3")]
        );
        assert_eq!(
            who(&db, &finish(lego.clone(), Style::Same, all)).await,
            [pair("alice", "a3")]
        );
        let each_under_a_minute = Goal::All {
            under_ms: Some(60_000),
        };
        assert_eq!(
            who(&db, &finish(lego.clone(), Style::Any, each_under_a_minute)).await,
            []
        );
        // Alice's three add up to 170 s.
        let total = |s| finish(lego.clone(), Style::Same, Goal::Total { under_ms: s });
        assert_eq!(who(&db, &total(171_000)).await, [pair("alice", "a3")]);
        assert_eq!(who(&db, &total(170_000)).await, []);
        let in_set = finish(
            lego.clone(),
            Style::Any,
            Goal::AtLeast {
                n: 2,
                under_ms: None,
            },
        );
        assert_eq!(
            who(&db, &in_set).await,
            [pair("gabe", "g2"), pair("alice", "a2"), pair("bob", "b2")]
        );

        // A map added to the set: nobody has all of it now.
        send(&db, &key, "g4", GABE, "bhop_lego4", "normal", 0, 60.0, 9).await;
        let Maps::Set { set_id } = lego else {
            unreachable!()
        };
        sqlx::query("INSERT INTO map_set_maps (set_id, map_id) VALUES ($1, $2)")
            .bind(set_id)
            .bind(map_id(&db, "bhop_lego4").await)
            .execute(&db)
            .await
            .unwrap();
        assert_eq!(
            who(&db, &finish(lego, Style::Any, all)).await,
            [pair("gabe", "g4")]
        );
    }

    #[sqlx::test]
    async fn counts_of_different_maps_and_every_ranked_style(db: PgPool) {
        let key = setup(&db).await;
        send(&db, &key, "g1", GABE, "bhop_arcane", "normal", 0, 30.0, 1).await;
        send(&db, &key, "g2", GABE, "bhop_arcane", "sw", 0, 30.0, 2).await;
        send(&db, &key, "g3", GABE, "bhop_arcane", "w", 0, 30.0, 3).await;
        send(&db, &key, "g4", GABE, "bhop_eazy", "w", 0, 30.0, 4).await;
        send(&db, &key, "a1", ALICE, "bhop_arcane", "normal", 0, 30.0, 5).await;
        send(&db, &key, "a2", ALICE, "bhop_arcane", "sw", 0, 30.0, 6).await;
        let at_least = |n, style| finish(Maps::Any, style, Goal::AtLeast { n, under_ms: None });
        // The same map on three styles is one map.
        assert_eq!(
            who(&db, &at_least(2, Style::Any)).await,
            [pair("gabe", "g4")]
        );
        assert_eq!(who(&db, &at_least(3, Style::Any)).await, []);
        assert_eq!(
            who(&db, &at_least(2, Style::Is { style: "w".into() })).await,
            [pair("gabe", "g4")]
        );
        assert_eq!(
            who(&db, &at_least(2, Style::Same)).await,
            [pair("gabe", "g4")]
        );
        // A ladder in one query: each badge picks its own row of the same pass.
        let ladder = [
            at_least(1, Style::Any),
            at_least(2, Style::Any),
            at_least(3, Style::Any),
        ];
        let rules: Vec<(i64, &Rule)> = (1..).zip(&ladder).collect();
        assert_eq!(super::plan(&rules).len(), 1);
        let mut conn = db.acquire().await.unwrap();
        let found = awards(&mut conn, &rules, Who::Everyone, Purpose::Award, &ranked())
            .await
            .unwrap();
        let found: Vec<(i64, i64)> = found
            .iter()
            .map(|a| (a.badge_id, a.player_steamid64))
            .collect();
        assert_eq!(found, [(1, GABE), (1, ALICE), (2, GABE)]);
        let arcane = Maps::Map {
            map_id: map_id(&db, "bhop_arcane").await,
        };
        assert_eq!(
            who(&db, &finish(arcane, Style::EveryRanked, ONE)).await,
            [pair("gabe", "g3")]
        );
    }

    #[sqlx::test]
    async fn tier_ranges_count_once_tiers_are_published(db: PgPool) {
        let key = setup(&db).await;
        send(&db, &key, "g1", GABE, "bhop_hard", "normal", 0, 30.0, 1).await;
        send(&db, &key, "a1", ALICE, "bhop_easy", "normal", 0, 30.0, 2).await;
        sqlx::query(
            "INSERT INTO map_tiers (map_id, track, tier) SELECT id, 0, 10 FROM maps WHERE name = 'bhop_hard'
             UNION ALL SELECT id, 0, 2 FROM maps WHERE name = 'bhop_easy'",
        )
        .execute(&db)
        .await
        .unwrap();
        let tier_10 = finish(Maps::Tiers { min: 10, max: 10 }, Style::Any, ONE);
        assert_eq!(who(&db, &tier_10).await, []);

        sqlx::query(
            "INSERT INTO policies (name, version, value) VALUES ('tiers', 1, '{\"count\": 10}')",
        )
        .execute(&db)
        .await
        .unwrap();
        assert_eq!(who(&db, &tier_10).await, [pair("gabe", "g1")]);
        let every_low = finish(
            Maps::Tiers { min: 1, max: 5 },
            Style::Any,
            Goal::All { under_ms: None },
        );
        assert_eq!(who(&db, &every_low).await, [pair("alice", "a1")]);
    }

    #[sqlx::test]
    async fn records_set_stay_counted_and_records_held_are_now(db: PgPool) {
        let key = setup(&db).await;
        send(&db, &key, "g1", GABE, "bhop_a", "normal", 0, 30.0, 1).await;
        send(&db, &key, "g2", GABE, "bhop_b", "normal", 0, 30.0, 2).await;
        // Alice takes bhop_a's record from gabe; bob's run is never a record.
        send(&db, &key, "a1", ALICE, "bhop_a", "normal", 0, 29.0, 3).await;
        send(&db, &key, "b1", BOB, "bhop_a", "normal", 0, 35.0, 4).await;
        let record = |count, when| Rule::Record {
            maps: Maps::Any,
            style: Style::Any,
            track: Track::Main,
            count,
            when,
        };
        assert_eq!(
            who(&db, &record(1, RecordWhen::Set)).await,
            [pair("gabe", "g1"), pair("alice", "a1")]
        );
        assert_eq!(
            who(&db, &record(2, RecordWhen::Set)).await,
            [pair("gabe", "g2")]
        );
        assert_eq!(
            who(&db, &record(1, RecordWhen::HeldAtOnce)).await,
            [pair("gabe", "g2"), pair("alice", "a1")]
        );
        assert_eq!(who(&db, &record(2, RecordWhen::HeldAtOnce)).await, []);
    }

    #[sqlx::test]
    async fn all_and_any_combine_parts_and_banned_players_never_qualify(db: PgPool) {
        let key = setup(&db).await;
        send(&db, &key, "g1", GABE, "bhop_a", "normal", 0, 30.0, 1).await;
        send(&db, &key, "g2", GABE, "bhop_b", "normal", 0, 30.0, 2).await;
        send(&db, &key, "a1", ALICE, "bhop_b", "normal", 0, 31.0, 3).await;
        let a = finish(
            Maps::Map {
                map_id: map_id(&db, "bhop_a").await,
            },
            Style::Any,
            ONE,
        );
        let b = finish(
            Maps::Map {
                map_id: map_id(&db, "bhop_b").await,
            },
            Style::Any,
            ONE,
        );
        let both = Rule::All {
            rules: vec![a.clone(), b.clone()],
        };
        let either = Rule::Any { rules: vec![a, b] };
        assert_eq!(who(&db, &both).await, [pair("gabe", "g2")]);
        assert_eq!(
            who(&db, &either).await,
            [pair("gabe", "g1"), pair("alice", "a1")]
        );

        sqlx::raw_sql(sqlx::AssertSqlSafe(format!(
            "WITH log AS (INSERT INTO staff_log (action, target) VALUES ('ban', '{GABE}') RETURNING id)
             INSERT INTO bans (player_steamid64, restrictions, reason, log_id)
             SELECT {GABE}, 1, 'test', id FROM log"
        )))
        .execute(&db)
        .await
        .unwrap();
        assert_eq!(who(&db, &either).await, [pair("alice", "a1")]);
    }

    #[sqlx::test]
    async fn holder_counts_follow_awards(db: PgPool) {
        let key = setup(&db).await;
        send(&db, &key, "g1", GABE, "bhop_a", "normal", 0, 30.0, 1).await;
        send(&db, &key, "a1", ALICE, "bhop_a", "normal", 0, 31.0, 2).await;
        sqlx::raw_sql(sqlx::AssertSqlSafe(format!(
            "INSERT INTO badge_categories (name) VALUES ('Maps');
             INSERT INTO badges (name, description, category_id, rule)
             SELECT 'A', 'bhop_a.', id, '{{\"kind\": \"manual\"}}' FROM badge_categories;
             INSERT INTO player_badges (player_steamid64, badge_id, earned_at, run_id)
             SELECT player_steamid64, (SELECT id FROM badges), finished_at, id FROM runs;
             DELETE FROM player_badges WHERE player_steamid64 = {ALICE};"
        )))
        .execute(&db)
        .await
        .unwrap();
        let holders: i32 = sqlx::query_scalar("SELECT holders FROM badges")
            .fetch_one(&db)
            .await
            .unwrap();
        assert_eq!(holders, 1);
    }
}
