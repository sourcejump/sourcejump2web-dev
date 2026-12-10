//! The badge worker: awards badges as runs arrive, re-checks badges whose run staff invalidated, backfills
//! badges that are new or changed, and checks every badge once a day for anything missed.
//!
//! Runs reach it through the record events (`record_events.rs`), the feed game servers and the Discord posts
//! read: each event is written in the same transaction as the run, so none is lost, and the API is woken
//! when one commits. The worker never runs while a game server waits (lead, 2026-12-07).
//!
//! Each page of events is handled in one transaction with the cursor saved at its end, so a crash repeats a
//! page rather than skipping one, and repeating is harmless: awards are `ON CONFLICT DO NOTHING` and re-checks
//! read the current state. The `badge_worker` row is locked for the page, so a second API process waits
//! instead of handling the same page.
//!
//! Some changes reach a player without a run event of their own: a record they now hold because a faster
//! run was invalidated, or a ban that ended. The daily check finds those.

use std::{
    collections::{HashMap, HashSet},
    ops::AddAssign,
    time::Duration,
};

use chrono::{DateTime, Utc};
use sqlx::{PgConnection, PgPool};

use super::{
    index::{Index, Run},
    query::{self, Award, Purpose, Who},
    requirements::ranked_style_keys,
    rule::Rule,
};
use crate::{
    maps::tiers::tier_count,
    record_events::{Cursor, Kind, caught_up, stream::Wake},
};

const PAGE_SIZE: usize = 500;
/// How often the worker looks for events it wasn't woken for.
const LOOK_AGAIN: Duration = Duration::from_secs(30);
/// How long to wait after the database failed before trying again.
const RETRY: Duration = Duration::from_secs(60);
/// How often stale badges are looked for, and whether the daily check is due.
const CHECK_INTERVAL: Duration = Duration::from_secs(10);
/// Badges backfilled per transaction.
const BACKFILL_BATCH: i64 = 50;

/// What a pass changed, for logs and tests.
#[derive(Debug, Default, Clone, Copy, PartialEq, Eq)]
pub struct Changes {
    pub awarded: u64,
    /// Badges held through a run that was invalidated, kept because another run meets the rule now.
    pub kept: u64,
    pub removed: u64,
}

impl AddAssign for Changes {
    fn add_assign(&mut self, other: Self) {
        self.awarded += other.awarded;
        self.kept += other.kept;
        self.removed += other.removed;
    }
}

/// Follows the record events for as long as the API runs: woken when events commit, and every 30 s in case
/// a wake was missed.
pub async fn run(db: PgPool, mut wake: Wake) {
    let mut worker = Worker::default();
    loop {
        let wait = match worker.catch_up(&db).await {
            Ok(_) => LOOK_AGAIN,
            Err(error) => {
                tracing::error!(%error, "badge worker held back; trying again later");
                RETRY
            }
        };
        tokio::select! {
            changed = wake.changed() => if changed.is_err() {
                // The API is shutting down.
                return;
            },
            () = tokio::time::sleep(wait) => {}
        }
    }
}

/// Backfills stale badges and runs the daily check, for as long as the API runs. Separate from `run`, so a
/// long backfill never holds back badges for new runs.
pub async fn run_checks(db: PgPool) {
    let mut ticks = tokio::time::interval(CHECK_INTERVAL);
    ticks.set_missed_tick_behavior(tokio::time::MissedTickBehavior::Delay);
    loop {
        ticks.tick().await;
        if let Err(error) = backfill_stale(&db).await {
            tracing::error!(%error, "badge backfill failed; trying again later");
        }
        let checked = match daily_check_due(&db).await {
            Ok(true) => check_everything(&db).await.map(Some),
            Ok(false) => Ok(None),
            Err(error) => Err(error),
        };
        match checked {
            Ok(Some(changes)) => tracing::info!(?changes, "checked every badge"),
            Ok(None) => {}
            Err(error) => tracing::error!(%error, "badge daily check failed; trying again later"),
        }
    }
}

/// The index, kept between passes, and the rules version it was built from.
#[derive(Default)]
pub struct Worker {
    index: Option<(i64, Index)>,
}

/// A record event, with what the index needs to know about its run.
// The flags are separate yes/no facts the database answers, not states of one thing.
#[allow(clippy::struct_excessive_bools)]
struct Event {
    tx: i64,
    id: i64,
    kind: Kind,
    run_id: i64,
    player: i64,
    map_id: i64,
    style: String,
    track: i16,
    time: f64,
    finished_at: DateTime<Utc>,
    /// Still valid. If not, a later event says so. A valid run counts even if the player has improved on it
    /// since: the improvement only checks time goals, so this run may be the one that earns the others.
    valid: bool,
    improvement: bool,
    was_record: bool,
    holds_record: bool,
    tier: Option<i16>,
    sets: Vec<i64>,
}

impl Worker {
    /// Handles every record event since the saved cursor, a page per transaction.
    pub async fn catch_up(&mut self, db: &PgPool) -> Result<Changes, sqlx::Error> {
        let mut changes = Changes::default();
        loop {
            let mut tx = db.begin().await?;
            let state = sqlx::query!("SELECT tx, id, rules_version FROM badge_worker FOR UPDATE")
                .fetch_one(&mut *tx)
                .await?;
            let index = self.index_for(&mut tx, state.rules_version).await?;
            let after = Cursor {
                tx: state.tx,
                id: state.id,
            };
            let until = caught_up(&mut tx).await?;
            let events = read_events(&mut tx, after, until).await?;
            let full = events.len() == PAGE_SIZE;
            // A full page stops at its last event; otherwise everything before `until` has been read.
            let next = match events.last() {
                Some(last) if full => Cursor {
                    tx: last.tx,
                    id: last.id,
                },
                _ => after.max(until),
            };
            changes += handle(&mut tx, index, &events).await?;
            sqlx::query!("UPDATE badge_worker SET tx = $1, id = $2", next.tx, next.id)
                .execute(&mut *tx)
                .await?;
            tx.commit().await?;
            if !full {
                return Ok(changes);
            }
        }
    }

    async fn index_for(
        &mut self,
        conn: &mut PgConnection,
        version: i64,
    ) -> Result<&Index, sqlx::Error> {
        if self
            .index
            .as_ref()
            .is_none_or(|(built, _)| *built != version)
        {
            let badges = load_rules(conn, None).await?;
            let ranked = ranked_style_keys(&mut *conn).await?;
            let index = Index::build(badges, ranked);
            tracing::info!(badges = index.len(), "badge index built");
            self.index = Some((version, index));
        }
        Ok(&self.index.as_ref().expect("built above").1)
    }
}

async fn read_events(
    conn: &mut PgConnection,
    after: Cursor,
    until: Cursor,
) -> Result<Vec<Event>, sqlx::Error> {
    let tiers_published = tier_count(&mut *conn).await?.is_some();
    let rows = sqlx::query!(
        r#"
        SELECT e.tx, e.id, e.kind AS "kind: Kind", e.run_id, r.player_steamid64, r.map_id, r.style, r.track,
               r.time, r.finished_at, r.was_record, e.previous_time IS NOT NULL AS "improvement!",
               r.invalidated_at IS NULL AS "valid!",
               EXISTS (SELECT 1 FROM world_record_holders h
                       WHERE h.player_steamid64 = r.player_steamid64 AND h.map_id = r.map_id
                         AND h.style = r.style AND h.track = r.track) AND pb.run_id IS NOT NULL
                 AS "holds_record!",
               (SELECT t.tier FROM current_map_tiers t WHERE t.map_id = r.map_id AND t.track = r.track) AS tier,
               ARRAY(SELECT s.set_id FROM map_set_maps s WHERE s.map_id = r.map_id) AS "sets!"
        FROM record_events e
        JOIN runs r ON r.id = e.run_id
        LEFT JOIN personal_bests pb ON pb.run_id = r.id
        WHERE (e.tx, e.id) > ($1, $2) AND e.tx < $3 AND e.kind <> 'replay'
        ORDER BY e.tx, e.id
        LIMIT $4
        "#,
        after.tx,
        after.id,
        until.tx,
        i64::try_from(PAGE_SIZE).expect("small")
    )
    .fetch_all(conn)
    .await?;
    Ok(rows
        .into_iter()
        .map(|row| Event {
            tx: row.tx,
            id: row.id,
            kind: row.kind,
            run_id: row.run_id,
            player: row.player_steamid64,
            map_id: row.map_id,
            style: row.style,
            track: row.track,
            time: row.time,
            finished_at: row.finished_at,
            valid: row.valid,
            improvement: row.improvement,
            was_record: row.was_record,
            holds_record: row.holds_record,
            tier: row.tier.filter(|_| tiers_published),
            sets: row.sets,
        })
        .collect())
}

/// Per player and badge the index matched: the run that settles the rule alone (the earliest), if one does.
type Candidates = HashMap<(i64, i64), Option<(i64, DateTime<Utc>)>>;

/// Awards what the page's new personal bests earned and re-checks badges whose run was invalidated.
async fn handle(
    conn: &mut PgConnection,
    index: &Index,
    events: &[Event],
) -> Result<Changes, sqlx::Error> {
    let mut candidates = Candidates::new();
    // Players who had a run invalidated.
    let mut invalidated = Vec::new();
    for event in events {
        match event.kind {
            Kind::Run if event.valid => {
                let run = Run {
                    map_id: event.map_id,
                    sets: &event.sets,
                    tier: event.tier,
                    style: &event.style,
                    track: event.track,
                    time: event.time,
                    improvement: event.improvement,
                    was_record: event.was_record,
                    holds_record: event.holds_record,
                };
                for found in index.matches(&run) {
                    let settled = candidates
                        .entry((event.player, found.badge_id))
                        .or_default();
                    if found.settled && settled.is_none_or(|(_, at)| event.finished_at < at) {
                        *settled = Some((event.run_id, event.finished_at));
                    }
                }
            }
            Kind::Invalidated => invalidated.push(event.player),
            Kind::Run | Kind::Replay => {}
        }
    }

    let mut changes = Changes::default();
    if !candidates.is_empty() {
        let awards = confirm(conn, index, candidates).await?;
        changes.awarded = insert_awards(conn, &awards).await?;
    }
    if !invalidated.is_empty() {
        changes += recheck_players(conn, &invalidated, index.ranked_styles()).await?;
    }
    Ok(changes)
}

/// Narrows the index's matches to badges the player lacks and may be awarded, then awards those the run
/// settled and runs the rest's queries, one query per player.
async fn confirm(
    conn: &mut PgConnection,
    index: &Index,
    candidates: Candidates,
) -> Result<Vec<Award>, sqlx::Error> {
    let (players, badges): (Vec<i64>, Vec<i64>) = candidates.keys().copied().unzip();
    let held: HashSet<(i64, i64)> = sqlx::query!(
        r#"SELECT player_steamid64, badge_id FROM player_badges
           WHERE (player_steamid64, badge_id) IN (SELECT * FROM unnest($1::bigint[], $2::bigint[]))"#,
        &players,
        &badges
    )
    .fetch_all(&mut *conn)
    .await?
    .into_iter()
    .map(|row| (row.player_steamid64, row.badge_id))
    .collect();
    let banned: HashSet<i64> = sqlx::query_scalar!(
        r#"SELECT DISTINCT player_steamid64 AS "player!" FROM records_bans WHERE player_steamid64 = ANY($1)"#,
        &players
    )
    .fetch_all(&mut *conn)
    .await?
    .into_iter()
    .collect();

    let mut awards = Vec::new();
    let mut to_query: HashMap<i64, Vec<(i64, &Rule)>> = HashMap::new();
    for ((player, badge_id), settled) in candidates {
        if held.contains(&(player, badge_id)) || banned.contains(&player) {
            continue;
        }
        match settled {
            Some((run_id, earned_at)) => awards.push(Award {
                badge_id,
                player_steamid64: player,
                run_id: Some(run_id),
                earned_at,
            }),
            None => {
                if let Some(rule) = index.rule(badge_id) {
                    to_query.entry(player).or_default().push((badge_id, rule));
                }
            }
        }
    }
    for (player, rules) in to_query {
        let found = query::awards(
            conn,
            &rules,
            Who::Player(player),
            Purpose::Award,
            index.ranked_styles(),
        )
        .await?;
        awards.extend(found);
    }
    Ok(awards)
}

/// Re-checks every badge these players earned with a run. An invalidated run may have helped meet a badge
/// without being the run that completed it (one map of a set), so all of them are checked, not only those
/// it earned. Invalidations are rare, so this is cheap.
async fn recheck_players(
    conn: &mut PgConnection,
    players: &[i64],
    ranked: &[String],
) -> Result<Changes, sqlx::Error> {
    let held = sqlx::query!(
        "SELECT player_steamid64, badge_id FROM player_badges
         WHERE player_steamid64 = ANY($1) AND run_id IS NOT NULL",
        players
    )
    .fetch_all(&mut *conn)
    .await?;
    let held = held
        .into_iter()
        .map(|row| (row.player_steamid64, row.badge_id));
    recheck(conn, held.collect(), ranked).await
}

/// Re-checks badges players hold against their rules now: one no longer met is removed, and one still met but
/// held through an invalid run moves to the run that meets it now. Manual badges are never re-checked.
async fn recheck(
    conn: &mut PgConnection,
    held: Vec<(i64, i64)>,
    ranked: &[String],
) -> Result<Changes, sqlx::Error> {
    let badge_ids: Vec<i64> = held.iter().map(|&(_, badge)| badge).collect();
    let rules: HashMap<i64, Rule> = load_rules(conn, Some(&badge_ids))
        .await?
        .into_iter()
        .collect();
    let mut by_player: HashMap<i64, Vec<i64>> = HashMap::new();
    for (player, badge) in held {
        by_player.entry(player).or_default().push(badge);
    }
    let mut changes = Changes::default();
    for (player, badges) in by_player {
        // A rule that no longer parses is left alone, and logged by `load_rules`.
        let checked: Vec<(i64, &Rule)> = badges
            .iter()
            .filter_map(|id| rules.get(id).map(|rule| (*id, rule)))
            .collect();
        let met = query::awards(
            conn,
            &checked,
            Who::Player(player),
            Purpose::Recheck,
            ranked,
        )
        .await?;
        for (badge_id, _) in checked {
            match met.iter().find(|award| award.badge_id == badge_id) {
                Some(award) => {
                    // Only a badge held through a run that is no longer valid moves; the rest keep their
                    // run and date.
                    changes.kept += sqlx::query!(
                        "UPDATE player_badges pb SET run_id = $3, earned_at = $4 FROM runs r
                         WHERE pb.player_steamid64 = $1 AND pb.badge_id = $2
                           AND r.id = pb.run_id AND r.invalidated_at IS NOT NULL",
                        player,
                        badge_id,
                        award.run_id,
                        award.earned_at
                    )
                    .execute(&mut *conn)
                    .await?
                    .rows_affected();
                }
                None => {
                    changes.removed += sqlx::query!(
                        "DELETE FROM player_badges
                         WHERE player_steamid64 = $1 AND badge_id = $2 AND run_id IS NOT NULL",
                        player,
                        badge_id
                    )
                    .execute(&mut *conn)
                    .await?
                    .rows_affected();
                }
            }
        }
    }
    Ok(changes)
}

/// Stores awards, skipping badges retired since they were found and badges staff removed from the player: every
/// award the worker makes passes here, so neither can come back by any path (lead, 2026-12-07).
async fn insert_awards(conn: &mut PgConnection, awards: &[Award]) -> Result<u64, sqlx::Error> {
    if awards.is_empty() {
        return Ok(0);
    }
    let players: Vec<i64> = awards.iter().map(|a| a.player_steamid64).collect();
    let badges: Vec<i64> = awards.iter().map(|a| a.badge_id).collect();
    let runs: Vec<Option<i64>> = awards.iter().map(|a| a.run_id).collect();
    let dates: Vec<DateTime<Utc>> = awards.iter().map(|a| a.earned_at).collect();
    Ok(sqlx::query!(
        r#"INSERT INTO player_badges (player_steamid64, badge_id, run_id, earned_at)
           SELECT a.* FROM unnest($1::bigint[], $2::bigint[], $3::bigint[], $4::timestamptz[])
             AS a(player, badge, run, earned_at)
           JOIN badges b ON b.id = a.badge AND b.retired_at IS NULL
           WHERE NOT EXISTS (SELECT 1 FROM player_badge_removals r
                             WHERE r.player_steamid64 = a.player AND r.badge_id = a.badge)
           ON CONFLICT DO NOTHING"#,
        &players,
        &badges,
        &runs as &[Option<i64>],
        &dates
    )
    .execute(conn)
    .await?
    .rows_affected())
}

/// The badges' rules: these badges, or every badge still awarded (retired ones are only re-checked). A rule
/// that doesn't parse is logged and left out; rules are checked when saved, so that means one was written by
/// hand or a rule kind was removed from the code.
async fn load_rules(
    conn: &mut PgConnection,
    ids: Option<&[i64]>,
) -> Result<Vec<(i64, Rule)>, sqlx::Error> {
    let rows = sqlx::query!(
        "SELECT id, rule FROM badges
         WHERE ($1::bigint[] IS NULL AND retired_at IS NULL) OR id = ANY($1) ORDER BY id",
        ids as Option<&[i64]>
    )
    .fetch_all(conn)
    .await?;
    Ok(rows
        .into_iter()
        .filter_map(|row| match serde_json::from_value(row.rule) {
            Ok(rule) => Some((row.id, rule)),
            Err(error) => {
                tracing::error!(badge = row.id, %error, "badge rule doesn't parse; skipped");
                None
            }
        })
        .collect())
}

/// Checks everyone against badges marked stale (new, edited, or their maps changed), awarding only, until
/// none are left. A badge changed again during its check stays stale for the next pass.
pub async fn backfill_stale(db: &PgPool) -> Result<Changes, sqlx::Error> {
    let mut changes = Changes::default();
    loop {
        let mut tx = db.begin().await?;
        let stale = sqlx::query!(
            "SELECT id, rule, stale_at AS \"stale_at!\" FROM badges
             WHERE stale_at IS NOT NULL AND retired_at IS NULL
             ORDER BY stale_at, id LIMIT $1",
            BACKFILL_BATCH
        )
        .fetch_all(&mut *tx)
        .await?;
        if stale.is_empty() {
            return Ok(changes);
        }
        let ranked = ranked_style_keys(&mut *tx).await?;
        let rules: Vec<(i64, Rule)> = stale
            .iter()
            .filter_map(|row| match serde_json::from_value(row.rule.clone()) {
                Ok(rule) => Some((row.id, rule)),
                Err(error) => {
                    tracing::error!(badge = row.id, %error, "badge rule doesn't parse; not backfilled");
                    None
                }
            })
            .collect();
        let rules: Vec<(i64, &Rule)> = rules.iter().map(|(id, rule)| (*id, rule)).collect();
        let awards = query::awards(&mut tx, &rules, Who::Everyone, Purpose::Award, &ranked).await?;
        changes.awarded += insert_awards(&mut tx, &awards).await?;
        let ids: Vec<i64> = stale.iter().map(|row| row.id).collect();
        let at: Vec<DateTime<Utc>> = stale.iter().map(|row| row.stale_at).collect();
        sqlx::query!(
            r#"UPDATE badges b SET stale_at = NULL FROM unnest($1::bigint[], $2::timestamptz[]) AS s(id, at)
               WHERE b.id = s.id AND b.stale_at = s.at"#,
            &ids,
            &at
        )
        .execute(&mut *tx)
        .await?;
        tx.commit().await?;
    }
}

async fn daily_check_due(db: &PgPool) -> Result<bool, sqlx::Error> {
    sqlx::query_scalar!(
        r#"SELECT checked_all_at IS NULL OR checked_all_at < now() - interval '1 day' AS "due!"
           FROM badge_worker"#
    )
    .fetch_one(db)
    .await
}

/// Checks everyone against every badge, awarding only, and re-checks the badges of players with runs
/// invalidated since the last check or held through invalid runs: invalidations the worker had no event for.
pub async fn check_everything(db: &PgPool) -> Result<Changes, sqlx::Error> {
    let mut conn = db.acquire().await?;
    let ranked = ranked_style_keys(&mut *conn).await?;
    let mut changes = Changes::default();
    // All rules at once, so badges differing only in a count share a pass wherever their IDs fall.
    let rules = load_rules(&mut conn, None).await?;
    let rules: Vec<(i64, &Rule)> = rules.iter().map(|(id, rule)| (*id, rule)).collect();
    let plan = query::Plan::new(&rules);
    for batch in plan.batches() {
        let awards = batch
            .awards(&mut conn, Who::Everyone, Purpose::Award, &ranked)
            .await?;
        changes.awarded += insert_awards(&mut conn, &awards).await?;
    }
    // Invalidating a run that wasn't a personal best writes no event (game servers never had it), so players
    // with a run invalidated since the last check are re-checked here, with any held through an invalid run.
    let drifted = sqlx::query_scalar!(
        r#"SELECT player_steamid64 AS "player!" FROM runs
           WHERE invalidated_at >= coalesce((SELECT checked_all_at FROM badge_worker), '-infinity')
           UNION
           SELECT pb.player_steamid64 FROM player_badges pb
           JOIN runs r ON r.id = pb.run_id WHERE r.invalidated_at IS NOT NULL"#
    )
    .fetch_all(&mut *conn)
    .await?;
    changes += recheck_players(&mut conn, &drifted, &ranked).await?;
    sqlx::query!(
        "UPDATE badge_worker SET checked_all_at = now(),
         players = (SELECT count(DISTINCT player_steamid64) FROM personal_bests)"
    )
    .execute(&mut *conn)
    .await?;
    Ok(changes)
}

#[cfg(test)]
mod tests {
    use sqlx::PgPool;

    use super::{Changes, Worker, backfill_stale, check_everything};
    use crate::{
        badges::{
            query::tests::{ALICE, BOB, GABE, ONE, finish, make_set, map_id, send, setup},
            rule::{Goal, Maps, RecordWhen, Rule, Style, Track},
        },
        staff::runs::{invalidate_run, restore_run},
    };

    /// Adds a badge, already checked against everyone so only the worker's own passes award it.
    async fn badge(db: &PgPool, name: &str, rule: &Rule) -> i64 {
        sqlx::query(
            "INSERT INTO badge_categories (name) VALUES ('Test') ON CONFLICT (name) DO NOTHING",
        )
        .execute(db)
        .await
        .unwrap();
        sqlx::query_scalar(
            "INSERT INTO badges (name, description, category_id, rule, stale_at)
             SELECT $1, 'Test.', id, $2, NULL FROM badge_categories RETURNING id",
        )
        .bind(name)
        .bind(serde_json::to_value(rule).unwrap())
        .fetch_one(db)
        .await
        .unwrap()
    }

    /// Who has which badge: (badge, player, earning run's server ID), sorted.
    async fn held(db: &PgPool) -> Vec<(String, String, String)> {
        sqlx::query_as(
            "SELECT b.name, p.name, coalesce(r.server_run_id, '-') FROM player_badges pb
             JOIN badges b ON b.id = pb.badge_id
             JOIN players p ON p.steamid64 = pb.player_steamid64
             LEFT JOIN runs r ON r.id = pb.run_id
             ORDER BY 1, 2",
        )
        .fetch_all(db)
        .await
        .unwrap()
    }

    fn row(badge: &str, player: &str, run: &str) -> (String, String, String) {
        (badge.into(), player.into(), run.into())
    }

    async fn run_id(db: &PgPool, server_run_id: &str) -> i64 {
        sqlx::query_scalar("SELECT id FROM runs WHERE server_run_id = $1")
            .bind(server_run_id)
            .fetch_one(db)
            .await
            .unwrap()
    }

    /// A worker pass once every transaction begun so far has ended. Events are read only from transactions
    /// older than every one still running in the whole Postgres cluster (`record_events.rs`), so other tests'
    /// databases can hold them back for a moment.
    async fn pass(worker: &mut Worker, db: &PgPool) -> Changes {
        let begun: i64 = sqlx::query_scalar("SELECT pg_current_xact_id()::text::bigint")
            .fetch_one(db)
            .await
            .unwrap();
        for _ in 0..500 {
            let oldest_running: i64 =
                sqlx::query_scalar("SELECT pg_snapshot_xmin(pg_current_snapshot())::text::bigint")
                    .fetch_one(db)
                    .await
                    .unwrap();
            if oldest_running > begun {
                return worker.catch_up(db).await.unwrap();
            }
            tokio::time::sleep(std::time::Duration::from_millis(20)).await;
        }
        panic!("transactions in other databases ran for over 10 s");
    }

    const fn changes(awarded: u64, kept: u64, removed: u64) -> Changes {
        Changes {
            awarded,
            kept,
            removed,
        }
    }

    #[sqlx::test]
    async fn awards_badges_as_runs_arrive_once_each(db: PgPool) {
        let key = setup(&db).await;
        let mut worker = Worker::default();
        send(&db, &key, "g0", GABE, "bhop_a", "normal", 0, 50.0, 0).await;
        // g0 is handled before any badge exists. New badges are backfilled for runs like it, not the worker.
        assert_eq!(pass(&mut worker, &db).await, Changes::default());
        let a = map_id(&db, "bhop_a").await;
        badge(&db, "A", &finish(Maps::Map { map_id: a }, Style::Any, ONE)).await;
        let under_40 = Goal::One {
            under_ms: Some(40_000),
        };
        badge(
            &db,
            "A fast",
            &finish(Maps::Map { map_id: a }, Style::Any, under_40),
        )
        .await;
        let two = Goal::AtLeast {
            n: 2,
            under_ms: None,
        };
        badge(&db, "Two maps", &finish(Maps::Any, Style::Any, two)).await;
        let record = Rule::Record {
            maps: Maps::Any,
            style: Style::Any,
            track: Track::Main,
            count: 1,
            when: RecordWhen::Set,
        };
        badge(&db, "Record", &record).await;

        // Gabe improves on a board he had: only time goals and records look at it.
        send(&db, &key, "g1", GABE, "bhop_a", "normal", 0, 45.0, 1).await;
        send(&db, &key, "a1", ALICE, "bhop_a", "sw", 0, 39.0, 2).await;
        send(&db, &key, "a2", ALICE, "bhop_b", "sw", 0, 60.0, 3).await;
        assert_eq!(pass(&mut worker, &db).await, changes(5, 0, 0));
        assert_eq!(
            held(&db).await,
            [
                row("A", "alice", "a1"),
                row("A fast", "alice", "a1"),
                row("Record", "alice", "a1"),
                row("Record", "gabe", "g1"),
                row("Two maps", "alice", "a2"),
            ]
        );
        // Nothing new: nothing changes.
        assert_eq!(pass(&mut worker, &db).await, Changes::default());
        let earned_at: chrono::DateTime<chrono::Utc> = sqlx::query_scalar(
            "SELECT pb.earned_at FROM player_badges pb JOIN runs r ON r.id = pb.run_id
             WHERE r.server_run_id = 'a2'",
        )
        .fetch_one(&db)
        .await
        .unwrap();
        assert_eq!(earned_at.timestamp(), 1_792_400_003);
    }

    #[sqlx::test]
    async fn new_and_changed_badges_are_backfilled_and_set_and_tier_edits_count(db: PgPool) {
        let key = setup(&db).await;
        send(&db, &key, "g1", GABE, "bhop_a", "normal", 0, 30.0, 1).await;
        send(&db, &key, "g2", GABE, "bhop_b", "normal", 0, 30.0, 2).await;
        send(&db, &key, "a1", ALICE, "bhop_a", "normal", 0, 31.0, 3).await;
        let a = map_id(&db, "bhop_a").await;
        let set = make_set(&db, "Pair", &["bhop_a"]).await;
        let id = badge(&db, "A", &finish(Maps::Map { map_id: a }, Style::Any, ONE)).await;
        let all = Goal::All { under_ms: None };
        badge(
            &db,
            "Pair",
            &finish(Maps::Set { set_id: set }, Style::Any, all),
        )
        .await;
        let tier_3 = finish(Maps::Tiers { min: 3, max: 3 }, Style::Any, ONE);
        badge(&db, "Tier 3", &tier_3).await;
        sqlx::query("UPDATE badges SET stale_at = now() WHERE id = $1")
            .bind(id)
            .execute(&db)
            .await
            .unwrap();
        assert_eq!(backfill_stale(&db).await.unwrap(), changes(2, 0, 0));
        assert_eq!(
            held(&db).await,
            [row("A", "alice", "a1"), row("A", "gabe", "g1")]
        );
        // Adding bhop_b to the set marks its badge: the pair is now both maps, and only gabe has both.
        sqlx::query("INSERT INTO map_set_maps (set_id, map_id) VALUES ($1, $2)")
            .bind(set)
            .bind(map_id(&db, "bhop_b").await)
            .execute(&db)
            .await
            .unwrap();
        // Tier 3 for bhop_b: nothing until a tier count is published, then the re-tier marks the tier badge.
        sqlx::query(
            "INSERT INTO policies (name, version, value) VALUES ('tiers', 1, '{\"count\": 5}')",
        )
        .execute(&db)
        .await
        .unwrap();
        sqlx::query("INSERT INTO map_tiers (map_id, track, tier) SELECT id, 0, 3 FROM maps WHERE name = 'bhop_b'")
            .execute(&db)
            .await
            .unwrap();
        assert_eq!(backfill_stale(&db).await.unwrap(), changes(2, 0, 0));
        assert_eq!(
            held(&db).await,
            [
                row("A", "alice", "a1"),
                row("A", "gabe", "g1"),
                row("Pair", "gabe", "g2"),
                row("Tier 3", "gabe", "g2"),
            ]
        );
        // A tier outside the range marks nothing.
        sqlx::query("INSERT INTO map_tiers (map_id, track, tier) SELECT id, 0, 5 FROM maps WHERE name = 'bhop_a'")
            .execute(&db)
            .await
            .unwrap();
        let stale: i64 =
            sqlx::query_scalar("SELECT count(*) FROM badges WHERE stale_at IS NOT NULL")
                .fetch_one(&db)
                .await
                .unwrap();
        assert_eq!(stale, 0);
        // A rule edit marks the badge; it only adds holders.
        let b = map_id(&db, "bhop_b").await;
        sqlx::query("UPDATE badges SET rule = $2 WHERE id = $1")
            .bind(id)
            .bind(serde_json::to_value(finish(Maps::Map { map_id: b }, Style::Any, ONE)).unwrap())
            .execute(&db)
            .await
            .unwrap();
        assert_eq!(backfill_stale(&db).await.unwrap(), changes(0, 0, 0));
        assert_eq!(held(&db).await.len(), 4);
    }

    #[sqlx::test]
    async fn naming_a_mapper_awards_made_a_map_badges_and_they_stay(db: PgPool) {
        let key = setup(&db).await;
        send(&db, &key, "g1", GABE, "bhop_a", "normal", 0, 30.0, 1).await;
        send(&db, &key, "a1", ALICE, "bhop_b", "normal", 0, 30.0, 2).await;
        // Bob makes maps but hasn't finished one here.
        send(&db, &key, "b1", BOB, "bhop_c", "normal", 0, 30.0, 3).await;
        let set = make_set(&db, "Pair", &["bhop_b"]).await;
        badge(&db, "Mapper", &Rule::Mapped { maps: Maps::Any }).await;
        badge(
            &db,
            "Pair mapper",
            &Rule::Mapped {
                maps: Maps::Set { set_id: set },
            },
        )
        .await;
        let name_mapper = |map: &'static str, mapper: i64| {
            let db = db.clone();
            async move {
                sqlx::query("UPDATE maps SET mapper_steamid64 = $2 WHERE name = $1")
                    .bind(map)
                    .bind(mapper)
                    .execute(&db)
                    .await
                    .unwrap();
            }
        };
        name_mapper("bhop_a", BOB).await;
        assert_eq!(backfill_stale(&db).await.unwrap(), changes(1, 0, 0));
        assert_eq!(held(&db).await, [row("Mapper", "bob", "-")]);
        name_mapper("bhop_b", BOB).await;
        assert_eq!(backfill_stale(&db).await.unwrap(), changes(1, 0, 0));
        // Naming someone else keeps bob's badges (lead, 2026-12-09), and the daily check finds nothing to take.
        name_mapper("bhop_a", GABE).await;
        name_mapper("bhop_b", GABE).await;
        assert_eq!(backfill_stale(&db).await.unwrap(), changes(2, 0, 0));
        assert_eq!(check_everything(&db).await.unwrap(), changes(0, 0, 0));
        assert_eq!(
            held(&db).await,
            [
                row("Mapper", "bob", "-"),
                row("Mapper", "gabe", "-"),
                row("Pair mapper", "bob", "-"),
                row("Pair mapper", "gabe", "-"),
            ]
        );
    }

    #[sqlx::test]
    async fn an_invalidated_run_takes_badges_it_was_needed_for(db: PgPool) {
        let key = setup(&db).await;
        let mut worker = Worker::default();
        pass(&mut worker, &db).await;
        send(&db, &key, "g0", GABE, "bhop_a", "normal", 0, 40.0, 0).await;
        let a = map_id(&db, "bhop_a").await;
        let set = make_set(&db, "Pair", &["bhop_a"]).await;
        badge(&db, "A", &finish(Maps::Map { map_id: a }, Style::Any, ONE)).await;
        let all = Goal::All { under_ms: None };
        badge(
            &db,
            "Pair",
            &finish(Maps::Set { set_id: set }, Style::Any, all),
        )
        .await;
        send(&db, &key, "g1", GABE, "bhop_a", "normal", 0, 30.0, 1).await;
        send(&db, &key, "g2", GABE, "bhop_b", "normal", 0, 30.0, 2).await;
        sqlx::query("INSERT INTO map_set_maps (set_id, map_id) VALUES ($1, $2)")
            .bind(set)
            .bind(map_id(&db, "bhop_b").await)
            .execute(&db)
            .await
            .unwrap();
        pass(&mut worker, &db).await;
        backfill_stale(&db).await.unwrap();
        // g0 earned A, though g1 had replaced it as his personal best by the time the worker looked.
        assert_eq!(
            held(&db).await,
            [row("A", "gabe", "g0"), row("Pair", "gabe", "g2")]
        );

        // g0 goes: it was no longer his personal best, so no event says so, and the daily check finds it. A was
        // held through it, but g1 still meets it, so A moves to g1.
        invalidate_run(&db, None, run_id(&db, "g0").await, Some("test"))
            .await
            .unwrap();
        assert_eq!(pass(&mut worker, &db).await, Changes::default());
        assert_eq!(check_everything(&db).await.unwrap(), changes(0, 1, 0));
        assert_eq!(
            held(&db).await,
            [row("A", "gabe", "g1"), row("Pair", "gabe", "g2")]
        );
        // g1 goes too: no valid run on bhop_a is left. The pair was earned by g2, but needed bhop_a.
        invalidate_run(&db, None, run_id(&db, "g1").await, Some("test"))
            .await
            .unwrap();
        assert_eq!(pass(&mut worker, &db).await, changes(0, 0, 2));
        assert_eq!(held(&db).await, []);
        // Restored, it earns them again; the pair is completed by the later of its two maps' runs.
        restore_run(&db, None, run_id(&db, "g1").await, Some("test"))
            .await
            .unwrap();
        assert_eq!(pass(&mut worker, &db).await, changes(2, 0, 0));
        assert_eq!(
            held(&db).await,
            [row("A", "gabe", "g1"), row("Pair", "gabe", "g2")]
        );
    }

    #[sqlx::test]
    async fn banned_players_are_not_awarded_and_the_daily_check_finds_what_was_missed(db: PgPool) {
        let key = setup(&db).await;
        let mut worker = Worker::default();
        pass(&mut worker, &db).await;
        badge(&db, "Any map", &finish(Maps::Any, Style::Any, ONE)).await;
        send(&db, &key, "a1", ALICE, "bhop_a", "normal", 0, 30.0, 1).await;
        // Bob's run arrives just before his ban, which keeps him off the boards but leaves his runs.
        send(&db, &key, "b1", BOB, "bhop_a", "normal", 0, 30.0, 2).await;
        sqlx::raw_sql(sqlx::AssertSqlSafe(format!(
            "WITH log AS (INSERT INTO staff_log (action, target) VALUES ('ban', '{BOB}') RETURNING id)
             INSERT INTO bans (player_steamid64, restrictions, reason, log_id, ends_at)
             SELECT {BOB}, 1, 'test', id, now() + interval '1 hour' FROM log"
        )))
        .execute(&db)
        .await
        .unwrap();
        pass(&mut worker, &db).await;
        assert_eq!(held(&db).await, [row("Any map", "alice", "a1")]);

        // The ban ends with no event of its own; the daily check awards it.
        sqlx::query("UPDATE bans SET lifted_at = now(), lift_reason = 'test'")
            .execute(&db)
            .await
            .unwrap();
        assert_eq!(check_everything(&db).await.unwrap(), changes(1, 0, 0));
        assert_eq!(
            held(&db).await,
            [row("Any map", "alice", "a1"), row("Any map", "bob", "b1")]
        );
        assert_eq!(check_everything(&db).await.unwrap(), Changes::default());
        assert!(!super::daily_check_due(&db).await.unwrap());
        // Rarity's share is of the players with a 2.0 run, counted by the check.
        let players = crate::badges::list::players_with_runs(&db).await.unwrap();
        assert_eq!(players, 2);
    }

    #[sqlx::test]
    async fn retired_badges_and_removed_ones_are_never_awarded(db: PgPool) {
        let key = setup(&db).await;
        let mut worker = Worker::default();
        pass(&mut worker, &db).await;
        let any = badge(&db, "Any map", &finish(Maps::Any, Style::Any, ONE)).await;
        let retired = badge(&db, "Retired", &finish(Maps::Any, Style::Any, ONE)).await;
        sqlx::query("UPDATE badges SET retired_at = now() WHERE id = $1")
            .bind(retired)
            .execute(&db)
            .await
            .unwrap();
        send(&db, &key, "a1", ALICE, "bhop_a", "normal", 0, 30.0, 1).await;
        send(&db, &key, "g1", GABE, "bhop_a", "normal", 0, 30.0, 2).await;
        // Staff had removed "Any map" from alice.
        sqlx::query(
            "INSERT INTO player_badge_removals (player_steamid64, badge_id) VALUES ($1, $2)",
        )
        .bind(ALICE)
        .bind(any)
        .execute(&db)
        .await
        .unwrap();
        pass(&mut worker, &db).await;
        assert_eq!(held(&db).await, [row("Any map", "gabe", "g1")]);
        // Neither the backfill nor the daily check brings either back.
        sqlx::query("UPDATE badges SET stale_at = now()")
            .execute(&db)
            .await
            .unwrap();
        backfill_stale(&db).await.unwrap();
        check_everything(&db).await.unwrap();
        assert_eq!(held(&db).await, [row("Any map", "gabe", "g1")]);
        // Un-retired and marked stale, as the staff route does, the backfill awards what was missed.
        sqlx::query("UPDATE badges SET retired_at = NULL, stale_at = now() WHERE id = $1")
            .bind(retired)
            .execute(&db)
            .await
            .unwrap();
        assert_eq!(backfill_stale(&db).await.unwrap(), changes(2, 0, 0));
    }
}
