//! The latest runs, `GET /v1/runs`, for the Activity page: valid runs newest first, narrowed by style, track,
//! a lowest tier, or to world records only. Each run says where it placed on its board when it finished.

use axum::{
    Json,
    extract::{Query, State},
};
use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use sqlx::PgPool;
use utoipa::{IntoParams, ToSchema};

use crate::{
    app::AppState,
    error::{ApiError, ErrorBody},
    maps::{check_page, tiers},
    players::PlayerRef,
    replays::current_policy,
};

const DEFAULT_LIMIT: i64 = 50;
const MAX_LIMIT: i64 = 100;

#[derive(Debug, Deserialize, IntoParams)]
pub struct RecentRunsQuery {
    /// Style key. Left out: every style.
    style: Option<String>,
    /// Left out: both.
    #[param(inline)]
    track: Option<TrackKind>,
    /// Only boards with at least this tier. Boards without a tier are left out once this is set.
    min_tier: Option<i16>,
    /// Only runs that set a world record when they finished.
    records: Option<bool>,
    /// 1 to 100. Default 50.
    limit: Option<i64>,
    /// Skip this many matching runs. Cannot be combined with a cursor.
    offset: Option<i64>,
    /// Continue after this point: a `next_cursor` from an earlier page with the same filters.
    cursor: Option<String>,
}

#[derive(Debug, Clone, Copy, Deserialize, ToSchema)]
#[serde(rename_all = "lowercase")]
pub enum TrackKind {
    /// Track 0.
    Main,
    /// Tracks 1 and up.
    Bonus,
}

#[derive(Debug, Serialize, Deserialize, ToSchema)]
pub struct RecentRuns {
    /// Newest first.
    pub runs: Vec<RecentRun>,
    /// Pass as `cursor` for the runs before these. None at the end.
    pub next_cursor: Option<String>,
    /// How many runs match the filters. Only on the first page (no `cursor`): counting reads every matching
    /// run, which a list that loads a page at a time shouldn't pay for again on each page.
    pub total: Option<i64>,
    /// The requested offset, when supplied.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub offset: Option<i64>,
    /// Number of tiers in force; None while the community hasn't set tiers, and runs then have no tier.
    pub tier_count: Option<i16>,
}

#[derive(Debug, Serialize, Deserialize, ToSchema)]
pub struct RecentRun {
    pub run_id: i64,
    pub player: PlayerRef,
    pub map: String,
    pub style: String,
    /// 0 is the main track, 1 and up are bonuses.
    pub track: i16,
    /// The board's tier. None while tiers aren't in force or staff haven't set this board's.
    pub tier: Option<i16>,
    /// The map's main-track tier, for views that label a bonus run by its map. Only set for runs on a bonus
    /// track; a main-track run's tier is the map's.
    pub main_track_tier: Option<i16>,
    /// Seconds.
    pub time: f64,
    /// By the game server's clock.
    pub finished_at: DateTime<Utc>,
    /// Where the run placed on its board when it finished, counting the valid runs before it; equal times
    /// share a place. None when it didn't beat the player's own best, so it never placed.
    pub placement: Option<i64>,
    /// Faster than every valid run before it on the board. Equalling the record doesn't count.
    pub world_record: bool,
    /// The run that currently holds the record for this map, style and track.
    pub current_record_id: Option<i64>,
    /// The current board record in seconds.
    pub current_record_time: Option<f64>,
    /// Seconds against the board's record when the run finished: negative for a new world record, positive
    /// when slower. None for the board's first run.
    pub gap: Option<f64>,
    /// Whether `GET /v1/replays/{run_id}` serves this run's replay: it's stored and its style's replays are
    /// public.
    pub has_replay: bool,
}

/// The latest valid runs, newest first, a page at a time.
#[utoipa::path(
    get,
    path = "/v1/runs",
    tag = "runs",
    params(RecentRunsQuery),
    responses(
        (status = OK, body = RecentRuns),
        (status = UNPROCESSABLE_ENTITY, description = "Not a valid tier, limit, offset or cursor", body = ErrorBody),
    ),
)]
pub async fn recent_runs(
    State(state): State<AppState>,
    Query(query): Query<RecentRunsQuery>,
) -> Result<Json<RecentRuns>, ApiError> {
    let limit = query.limit.unwrap_or(DEFAULT_LIMIT);
    let offset = query.offset.unwrap_or(0);
    check_page(limit, offset, MAX_LIMIT).map_err(ApiError::Invalid)?;
    if query.offset.is_some() && query.cursor.is_some() {
        return Err(ApiError::Invalid(
            "offset and cursor cannot be combined".to_owned(),
        ));
    }
    if query.min_tier.is_some_and(|tier| tier < 1) {
        return Err(ApiError::Invalid("min_tier must be 1 or more".to_owned()));
    }
    let after = match &query.cursor {
        None => None,
        Some(cursor) => Some(position(&state.db, cursor).await?),
    };
    let tier_count = tiers::tier_count(&state.db).await?;
    // Tiers assigned before a tier count was published aren't in force, so nothing meets a lowest tier.
    if query.min_tier.is_some() && tier_count.is_none() {
        return Ok(Json(RecentRuns {
            runs: Vec::new(),
            next_cursor: None,
            total: after.is_none().then_some(0),
            offset: query.offset,
            tier_count,
        }));
    }

    let total = match after {
        None => Some(total(&state.db, &query, tier_count.is_some()).await?),
        Some(_) => None,
    };
    let mut runs = if total.is_some_and(|total| offset >= total) {
        Vec::new()
    } else {
        page(&state.db, &query, after, limit + 1, tier_count.is_some()).await?
    };
    let limit = usize::try_from(limit).expect("checked to be positive");
    let next_cursor = (runs.len() > limit).then(|| {
        runs.truncate(limit);
        runs.last().map(|run| run.run_id.to_string())
    });
    Ok(Json(RecentRuns {
        runs,
        next_cursor: next_cursor.flatten(),
        total,
        offset: query.offset,
        tier_count,
    }))
}

/// Where a page starts: after the run with this finish time and ID.
type Position = (DateTime<Utc>, i64);

async fn position(db: &PgPool, cursor: &str) -> Result<Position, ApiError> {
    let invalid = || ApiError::Invalid("that cursor isn't from this list".to_owned());
    let run_id: i64 = cursor.parse().map_err(|_| invalid())?;
    let finished_at = sqlx::query_scalar!("SELECT finished_at FROM runs WHERE id = $1", run_id)
        .fetch_optional(db)
        .await?
        .ok_or_else(invalid)?;
    Ok((finished_at, run_id))
}

fn track_kind(query: &RecentRunsQuery) -> Option<&'static str> {
    query.track.map(|track| match track {
        TrackKind::Main => "main",
        TrackKind::Bonus => "bonus",
    })
}

/// How many valid runs match the filters, the same ones `page` applies.
async fn total(
    db: &PgPool,
    query: &RecentRunsQuery,
    tiers_in_force: bool,
) -> Result<i64, sqlx::Error> {
    sqlx::query_scalar!(
        r#"
        SELECT count(*) AS "total!" FROM runs r
        WHERE r.invalidated_at IS NULL
          AND (NOT $4 OR r.was_record)
          AND ($1::text IS NULL OR r.style = $1)
          AND ($2::text IS NULL OR ($2 = 'main') = (r.track = 0))
          AND ($3::smallint IS NULL OR (
              SELECT t.tier FROM map_tiers t
              WHERE $5 AND t.map_id = r.map_id AND t.track = r.track
              ORDER BY t.assigned_at DESC LIMIT 1
          ) >= $3)
        "#,
        query.style,
        track_kind(query),
        query.min_tier,
        query.records.unwrap_or(false),
        tiers_in_force
    )
    .fetch_one(db)
    .await
}

/// "Before" a run means earlier on its board in WR history's order: finish time, then ID; whether it was a
/// record is the stored `was_record` (`leaderboards/world_records.rs`). `prior` and placements read the
/// board's earlier runs through the `runs_map` index. Tiers — and the map's main-track tier for bonus runs
/// — are probed per run from `map_tiers`, read newest first; joining `current_map_tiers` instead measured
/// 290 ms for `min_tier` on the beta's 3,000 runs (2026-11-10), 5 ms this way.
async fn page(
    db: &PgPool,
    query: &RecentRunsQuery,
    after: Option<Position>,
    limit: i64,
    tiers_in_force: bool,
) -> Result<Vec<RecentRun>, sqlx::Error> {
    let rows = sqlx::query!(
        r#"
        WITH listed AS (
            SELECT r.id, r.map_id, r.style, r.track, r.player_steamid64, r.time, r.finished_at, r.was_record, tier.tier, main_tier.tier AS main_track_tier
            FROM runs r
            LEFT JOIN LATERAL (SELECT t.tier FROM map_tiers t WHERE $7 AND t.map_id = r.map_id AND t.track = r.track ORDER BY t.assigned_at DESC LIMIT 1) tier ON true
            LEFT JOIN LATERAL (SELECT t.tier FROM map_tiers t WHERE $7 AND r.track > 0 AND t.map_id = r.map_id AND t.track = 0 ORDER BY t.assigned_at DESC LIMIT 1) main_tier ON true
            WHERE r.invalidated_at IS NULL
              AND (NOT $4 OR r.was_record)
              AND ($1::text IS NULL OR r.style = $1)
              AND ($2::text IS NULL OR ($2 = 'main') = (r.track = 0))
              AND ($3::smallint IS NULL OR tier.tier >= $3)
              AND ($5::timestamptz IS NULL OR (r.finished_at, r.id) < ($5, $6::bigint))
            ORDER BY r.finished_at DESC, r.id DESC
            LIMIT $8 OFFSET $9
        )
        SELECT l.id, l.style, l.track, l.time, l.finished_at, l.was_record, l.tier AS "tier?", l.main_track_tier AS "main_track_tier?", prior.best AS "best?",
               m.name AS map, place.placement AS "placement?",
               current_record.run_id AS "current_record_id?", current_record.time AS "current_record_time?",
               EXISTS (SELECT 1 FROM replays rp WHERE rp.run_id = l.id AND rp.stored_key IS NOT NULL)
                   AS "stored!",
               p.steamid64::text AS "steamid64!", p.name, p.avatar_url, p.country_code
        FROM listed l
        CROSS JOIN LATERAL (
            SELECT min(e.time) AS best FROM runs e
            WHERE e.map_id = l.map_id AND e.style = l.style AND e.track = l.track
              AND e.invalidated_at IS NULL AND (e.finished_at, e.id) < (l.finished_at, l.id)
        ) prior
        LEFT JOIN LATERAL (
            SELECT pb.run_id, pb.time FROM personal_bests pb
            WHERE pb.map_id = l.map_id AND pb.style = l.style AND pb.track = l.track
            ORDER BY pb.time, pb.finished_at, pb.run_id
            LIMIT 1
        ) current_record ON true
        JOIN maps m ON m.id = l.map_id
        JOIN players p ON p.steamid64 = l.player_steamid64
        LEFT JOIN LATERAL (
            SELECT 1 + count(*) AS placement FROM (
                SELECT 1 FROM runs e
                WHERE e.map_id = l.map_id AND e.style = l.style AND e.track = l.track
                  AND e.invalidated_at IS NULL AND (e.finished_at, e.id) < (l.finished_at, l.id)
                  AND e.player_steamid64 <> l.player_steamid64
                GROUP BY e.player_steamid64
                HAVING min(e.time) < l.time
            ) faster
        ) place ON NOT EXISTS (
            SELECT 1 FROM runs e
            WHERE e.map_id = l.map_id AND e.style = l.style AND e.track = l.track
              AND e.invalidated_at IS NULL AND (e.finished_at, e.id) < (l.finished_at, l.id)
              AND e.player_steamid64 = l.player_steamid64 AND e.time <= l.time
        )
        ORDER BY l.finished_at DESC, l.id DESC
        "#,
        query.style,
        track_kind(query),
        query.min_tier,
        query.records.unwrap_or(false),
        after.map(|(finished_at, _)| finished_at),
        after.map(|(_, run_id)| run_id),
        tiers_in_force,
        limit,
        query.offset.unwrap_or(0)
    )
    .fetch_all(db)
    .await?;
    let policy = current_policy(&mut *db.acquire().await?).await?;

    Ok(rows
        .into_iter()
        .map(|row| {
            RecentRun {
                has_replay: row.stored && policy.is_public(&row.style),
                run_id: row.id,
                player: PlayerRef {
                    steamid64: row.steamid64,
                    name: row.name,
                    avatar_url: row.avatar_url,
                    country_code: row.country_code,
                },
                map: row.map,
                style: row.style,
                track: row.track,
                tier: row.tier,
                main_track_tier: row.main_track_tier,
                time: row.time,
                finished_at: row.finished_at,
                placement: row.placement,
                world_record: row.was_record,
                current_record_id: row.current_record_id,
                current_record_time: row.current_record_time,
                // Rounded to the millisecond, as in WR history.
                gap: row
                    .best
                    .map(|best| ((row.time - best) * 1000.0).round() / 1000.0),
            }
        })
        .collect())
}

#[cfg(test)]
mod tests {
    use serde_json::{Value, json};
    use sqlx::PgPool;

    use super::RecentRuns;
    use crate::{
        maps::MapName,
        policies::{Policy, TiersPolicy},
        runs::tests::{run, setup},
        staff, test_client,
    };

    /// A run by `player` ("gabe" or "ricochet") on `map` and `track`, finishing `at` seconds after the first.
    fn run_by(id: &str, player: &str, map: &str, track: i16, time: f64, at: i64) -> Value {
        let mut body = run(id, time);
        if player == "ricochet" {
            body["player"] = json!({ "steamid64": "76561197960287931", "name": "ricochet" });
        }
        body["map"] = json!(map);
        body["track"] = json!(track);
        body["finished_at"] = json!(1_792_400_000 + at);
        body
    }

    /// (player, map, track, time, placement, world record) per run.
    async fn list(db: &PgPool, query: &str) -> Vec<(String, String, i16, f64, Option<i64>, bool)> {
        let page: RecentRuns = test_client::get(db, &format!("/v1/runs{query}"))
            .await
            .json();
        page.runs
            .into_iter()
            .map(|r| {
                (
                    r.player.name,
                    r.map,
                    r.track,
                    r.time,
                    r.placement,
                    r.world_record,
                )
            })
            .collect()
    }

    fn row(
        player: &str,
        map: &str,
        track: i16,
        time: f64,
        placement: Option<i64>,
        wr: bool,
    ) -> (String, String, i16, f64, Option<i64>, bool) {
        (
            player.to_owned(),
            map.to_owned(),
            track,
            time,
            placement,
            wr,
        )
    }

    #[sqlx::test]
    async fn lists_runs_newest_first_with_their_placement_when_set(db: PgPool) {
        let key = setup(&db).await;
        for body in [
            run_by("a", "gabe", "bhop_badges", 0, 30.0, 0),
            run_by("b", "ricochet", "bhop_badges", 0, 33.0, 10),
            run_by("c", "ricochet", "bhop_badges", 0, 28.0, 20),
            run_by("d", "gabe", "bhop_badges", 0, 31.0, 30),
            run_by("e", "gabe", "bhop_arcane", 1, 9.0, 40),
        ] {
            assert_eq!(
                test_client::post(&db, "/v1/runs", Some(&key), &body)
                    .await
                    .status,
                201
            );
        }

        // gabe's 31.0 didn't beat their own 30.0, so it never placed.
        assert_eq!(
            list(&db, "").await,
            [
                row("gabe", "bhop_arcane", 1, 9.0, Some(1), true),
                row("gabe", "bhop_badges", 0, 31.0, None, false),
                row("ricochet", "bhop_badges", 0, 28.0, Some(1), true),
                row("ricochet", "bhop_badges", 0, 33.0, Some(2), false),
                row("gabe", "bhop_badges", 0, 30.0, Some(1), true),
            ]
        );
        // Each run against the record when it finished.
        let main: RecentRuns = test_client::get(&db, "/v1/runs?track=main").await.json();
        let gaps: Vec<_> = main.runs.iter().map(|r| (r.time, r.gap)).collect();
        assert_eq!(
            gaps,
            [
                (31.0, Some(3.0)),
                (28.0, Some(-2.0)),
                (33.0, Some(3.0)),
                (30.0, None)
            ]
        );
        let records = list(&db, "?records=true&track=main").await;
        assert_eq!(records.len(), 2);
        assert!(
            main.runs
                .iter()
                .all(|run| run.current_record_time == Some(28.0)
                    && run.current_record_id == Some(main.runs[1].run_id))
        );
        // The total counts what the filters match, whatever the page size.
        let total = async |query: &str| {
            let page: RecentRuns = test_client::get(&db, &format!("/v1/runs{query}"))
                .await
                .json();
            page.total
        };
        assert_eq!(total("?limit=1").await, Some(5));
        assert_eq!(total("?records=true&track=main&limit=1").await, Some(2));
        assert_eq!(total("?style=sw").await, Some(0));
        assert_eq!(list(&db, "?track=bonus").await.len(), 1);
        assert_eq!(list(&db, "?style=sw").await.len(), 0);

        // Pages continue where the last one ended.
        let first: RecentRuns = test_client::get(&db, "/v1/runs?limit=2").await.json();
        let cursor = first.next_cursor.unwrap();
        assert_eq!(
            total(&format!("?limit=2&cursor={cursor}")).await,
            None,
            "only the first page counts"
        );
        let rest = list(&db, &format!("?limit=2&cursor={cursor}")).await;
        assert_eq!(
            rest[0],
            row("ricochet", "bhop_badges", 0, 28.0, Some(1), true)
        );
        assert_eq!(test_client::get(&db, "/v1/runs?cursor=x").await.status, 422);
        assert_eq!(test_client::get(&db, "/v1/runs?limit=0").await.status, 422);
        let second: RecentRuns = test_client::get(&db, "/v1/runs?track=main&limit=1&offset=1")
            .await
            .json();
        assert_eq!(second.offset, Some(1));
        assert_eq!(second.total, Some(4));
        assert_eq!(second.runs[0].time, 28.0);
        let past_end: RecentRuns = test_client::get(&db, "/v1/runs?offset=5").await.json();
        assert!(past_end.runs.is_empty());
        assert!(past_end.next_cursor.is_none());
        assert_eq!(
            test_client::get(&db, "/v1/runs?offset=-1").await.status,
            422
        );
        assert_eq!(
            test_client::get(&db, &format!("/v1/runs?offset=0&cursor={cursor}"))
                .await
                .status,
            422
        );

        // An invalidated record leaves the list, and the record it had beaten is the board's best again.
        let run_id: i64 = sqlx::query_scalar("SELECT id FROM runs WHERE server_run_id = 'c'")
            .fetch_one(&db)
            .await
            .unwrap();
        staff::runs::invalidate_run(&db, None, run_id, None)
            .await
            .unwrap();
        let promoted: RecentRuns = test_client::get(&db, "/v1/runs?track=main").await.json();
        assert_eq!(
            promoted.runs[0].current_record_id,
            Some(promoted.runs[2].run_id)
        );
        assert_eq!(promoted.runs[0].current_record_time, Some(30.0));
        assert_eq!(
            list(&db, "?track=main").await,
            [
                row("gabe", "bhop_badges", 0, 31.0, None, false),
                row("ricochet", "bhop_badges", 0, 33.0, Some(2), false),
                row("gabe", "bhop_badges", 0, 30.0, Some(1), true),
            ]
        );
    }

    #[sqlx::test]
    async fn bonus_runs_say_their_maps_main_track_tier(db: PgPool) {
        // Until tiers are in force, no run has one.
        async fn tiers(db: &PgPool) -> Vec<(i16, Option<i16>, Option<i16>)> {
            let page: RecentRuns = test_client::get(db, "/v1/runs").await.json();
            page.runs
                .iter()
                .map(|r| (r.track, r.tier, r.main_track_tier))
                .collect()
        }

        let key = setup(&db).await;
        for body in [
            run_by("a", "gabe", "bhop_badges", 0, 30.0, 0),
            run_by("b", "gabe", "bhop_badges", 1, 9.0, 10),
        ] {
            assert_eq!(
                test_client::post(&db, "/v1/runs", Some(&key), &body)
                    .await
                    .status,
                201
            );
        }

        assert_eq!(tiers(&db).await, [(1, None, None), (0, None, None)]);

        staff::policies::publish_policy(
            &db,
            None,
            None,
            &Policy::Tiers(TiersPolicy { count: 5 }),
            None,
        )
        .await
        .unwrap();
        staff::maps::set_tier(
            &db,
            None,
            &MapName::try_from("bhop_badges".to_owned()).unwrap(),
            0,
            3,
        )
        .await
        .unwrap();
        // The bonus run carries its map's main-track tier; the main run's own tier is the map's.
        assert_eq!(tiers(&db).await, [(1, None, Some(3)), (0, Some(3), None)]);
    }

    #[sqlx::test]
    async fn a_lowest_tier_needs_tiers_in_force(db: PgPool) {
        let key = setup(&db).await;
        for body in [
            run_by("a", "gabe", "bhop_badges", 0, 30.0, 0),
            run_by("b", "gabe", "bhop_arcane", 0, 20.0, 10),
        ] {
            test_client::post(&db, "/v1/runs", Some(&key), &body).await;
        }
        assert_eq!(list(&db, "?min_tier=1").await.len(), 0);
        assert_eq!(
            test_client::get(&db, "/v1/runs?min_tier=0").await.status,
            422
        );

        staff::policies::publish_policy(
            &db,
            None,
            None,
            &Policy::Tiers(TiersPolicy { count: 5 }),
            None,
        )
        .await
        .unwrap();
        for (map, tier) in [("bhop_badges", 3), ("bhop_arcane", 1)] {
            let map = MapName::try_from(map.to_owned()).unwrap();
            staff::maps::set_tier(&db, None, &map, 0, tier)
                .await
                .unwrap();
        }
        let page: RecentRuns = test_client::get(&db, "/v1/runs?min_tier=2").await.json();
        assert_eq!(page.tier_count, Some(5));
        let shown: Vec<_> = page.runs.iter().map(|r| (r.map.as_str(), r.tier)).collect();
        assert_eq!(shown, [("bhop_badges", Some(3))]);
        assert_eq!(page.total, Some(1));
    }
}
