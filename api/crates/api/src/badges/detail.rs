//! `GET /v1/badges/{id}`: one badge for its dialog: requirements with each map (or style) the viewer has done,
//! their progress, how many hold it and who earned it lately, and, opened from someone's profile, how that
//! player earned it. Retired badges answer too: they still show on their holders' profiles.

use axum::{
    Json,
    extract::{Path, Query, State},
};
use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use utoipa::{IntoParams, ToSchema};

use super::{
    BadgeArt,
    list::{Shown, ShownBadge, players_with_runs, progress_of},
    profile::{Earning, held},
    progress::Progress,
    requirements::Names,
    rule::{Maps, Rule, Style},
};
use crate::{
    app::AppState,
    auth::sessions::SignedIn,
    error::{ApiError, ErrorBody},
    players::{PlayerRef, SteamId64},
};

/// Holders listed as having earned it lately.
const RECENT: i64 = 5;

#[derive(Debug, Serialize, Deserialize, ToSchema)]
pub struct BadgeDetail {
    pub id: i64,
    pub name: String,
    pub description: String,
    pub category: String,
    /// What earns it, in words, made from its rule.
    pub requirements: String,
    pub art: BadgeArt,
    pub holders: i32,
    /// Players with a 2.0 run, which `holders` is a share of.
    pub players: i32,
    /// No longer awarded; it stays on its holders' profiles.
    pub retired: bool,
    /// What the rule names one by one: its maps, or for one map on every ranked style, the styles. Each with
    /// the viewer's run on it, if any. Empty for rules over a tier range or any map, and for staff awards.
    pub checklist: Vec<ChecklistItem>,
    /// The signed-in viewer's standing; none when signed out.
    pub viewer: Option<ViewerProgress>,
    /// How the player named in `holder` earned it, when they have it.
    pub holder: Option<HolderEarning>,
    /// The latest to earn it, newest first.
    pub recent: Vec<RecentHolder>,
}

#[derive(Debug, Serialize, Deserialize, ToSchema)]
pub struct ChecklistItem {
    /// A map's name, or a style's.
    pub label: String,
    /// The map to link to.
    pub map: String,
    /// The viewer's run that counts here.
    pub finish: Option<ChecklistFinish>,
}

#[derive(Debug, Serialize, Deserialize, ToSchema)]
pub struct ChecklistFinish {
    pub run_id: i64,
    /// The style's name.
    pub style: String,
    /// Seconds.
    pub time: f64,
}

#[derive(Debug, Serialize, Deserialize, ToSchema)]
pub struct ViewerProgress {
    /// How they earned it, if they have it.
    pub earned: Option<Earning>,
    /// Maps, boards, styles or parts done towards `total`; 0 of 0 for staff awards.
    pub done: u32,
    pub total: u32,
    /// For a total-time goal, their best total once every map is finished, in seconds.
    pub best_total: Option<f64>,
}

#[derive(Debug, Serialize, Deserialize, ToSchema)]
pub struct HolderEarning {
    pub player: PlayerRef,
    pub earned: Earning,
}

#[derive(Debug, Serialize, Deserialize, ToSchema)]
pub struct RecentHolder {
    pub player: PlayerRef,
    pub earned_at: DateTime<Utc>,
}

#[derive(Debug, Deserialize, IntoParams)]
pub struct DetailQuery {
    /// A player whose earning to include, as when the dialog opens from their profile: `SteamID64`, `SteamID2`
    /// or `SteamID3`.
    pub holder: Option<String>,
}

/// One badge for its dialog.
#[utoipa::path(
    get,
    path = "/v1/badges/{id}",
    tag = "badges",
    params(("id" = i64, Path), DetailQuery),
    responses(
        (status = OK, body = BadgeDetail),
        (status = NOT_FOUND, description = "No such badge", body = ErrorBody),
        (status = UNPROCESSABLE_ENTITY, description = "`holder` isn't a SteamID", body = ErrorBody),
    ),
)]
pub async fn badge_detail(
    State(state): State<AppState>,
    viewer: Option<SignedIn>,
    Path(id): Path<i64>,
    Query(query): Query<DetailQuery>,
) -> Result<Json<BadgeDetail>, ApiError> {
    let holder = match query.holder.as_deref() {
        Some(text) => Some(
            SteamId64::parse_any(text)
                .ok_or_else(|| ApiError::Invalid(format!("{text:?} is not a SteamID")))?,
        ),
        None => None,
    };
    let shown = Shown::load(&state.db, Some(id)).await?;
    let badge = shown
        .badges
        .first()
        .ok_or(ApiError::NotFound("there is no such badge"))?;

    let (viewer, progress) = match viewer {
        Some(me) => {
            let earned = held(&state, me.steamid64.get(), Some(id))
                .await?
                .pop()
                .map(|b| b.earned);
            let progress = progress_of(&state.db, badge, &shown.names, me.steamid64.get()).await?;
            let standing = ViewerProgress {
                earned,
                done: progress.as_ref().map_or(0, |p| p.done),
                total: progress.as_ref().map_or(0, |p| p.total),
                best_total: progress.as_ref().and_then(|p| p.best_total),
            };
            (Some(standing), progress)
        }
        None => (None, None),
    };
    let holder = match holder {
        Some(player) => holder_earned(&state, player.get(), id).await?,
        None => None,
    };

    Ok(Json(BadgeDetail {
        id,
        name: badge.name.clone(),
        description: badge.description.clone(),
        category: badge.category.clone(),
        requirements: badge.requirements.text.clone(),
        art: badge.art(&state),
        holders: badge.holders,
        players: players_with_runs(&state.db).await?,
        retired: badge.retired,
        checklist: checklist(badge, &shown.names, progress.as_ref()),
        viewer,
        holder,
        recent: recent(&state, id).await?,
    }))
}

/// The rule's maps in its order, or for one map on every ranked style, the ranked styles; each with the
/// viewer's run from their progress.
fn checklist(badge: &ShownBadge, names: &Names, progress: Option<&Progress>) -> Vec<ChecklistItem> {
    let finishes = progress.map_or(&[][..], |p| p.finishes.as_slice());
    let finish = |f: &super::progress::Finish| ChecklistFinish {
        run_id: f.run_id,
        style: names.style(&f.style),
        time: f.time,
    };
    if let Rule::Finish {
        maps: Maps::Map { .. },
        style: Style::EveryRanked,
        ..
    } = badge.rule
        && let [map] = badge.requirements.maps.as_slice()
    {
        return names
            .ranked_styles()
            .iter()
            .map(|(key, name)| ChecklistItem {
                label: name.clone(),
                map: map.clone(),
                finish: finishes.iter().find(|f| &f.style == key).map(finish),
            })
            .collect();
    }
    badge
        .requirements
        .maps
        .iter()
        .map(|map| ChecklistItem {
            label: map.clone(),
            map: map.clone(),
            finish: finishes.iter().find(|f| &f.map == map).map(finish),
        })
        .collect()
}

async fn holder_earned(
    state: &AppState,
    player: i64,
    badge: i64,
) -> Result<Option<HolderEarning>, ApiError> {
    let Some(earned) = held(state, player, Some(badge))
        .await?
        .pop()
        .map(|b| b.earned)
    else {
        return Ok(None);
    };
    let row = sqlx::query!(
        "SELECT steamid64::text AS \"steamid64!\", name, avatar_url, country_code FROM players WHERE steamid64 = $1",
        player
    )
    .fetch_one(&state.db)
    .await?;
    Ok(Some(HolderEarning {
        player: PlayerRef {
            steamid64: row.steamid64,
            name: row.name,
            avatar_url: row.avatar_url,
            country_code: row.country_code,
        },
        earned,
    }))
}

async fn recent(state: &AppState, badge: i64) -> Result<Vec<RecentHolder>, sqlx::Error> {
    Ok(sqlx::query!(
        r#"SELECT p.steamid64::text AS "steamid64!", p.name, p.avatar_url, p.country_code, h.earned_at
           FROM player_badges h JOIN players p ON p.steamid64 = h.player_steamid64
           WHERE h.badge_id = $1
           ORDER BY h.earned_at DESC, h.player_steamid64
           LIMIT $2"#,
        badge,
        RECENT
    )
    .fetch_all(&state.db)
    .await?
    .into_iter()
    .map(|row| RecentHolder {
        player: PlayerRef {
            steamid64: row.steamid64,
            name: row.name,
            avatar_url: row.avatar_url,
            country_code: row.country_code,
        },
        earned_at: row.earned_at,
    })
    .collect())
}

#[cfg(test)]
mod tests {
    use axum::{body::Body, http::Request};
    use serde_json::{Value, json};
    use sqlx::PgPool;

    use crate::{
        auth::sessions,
        badges::query::tests::{ALICE, BOB, GABE, make_set, send, setup},
        players::SteamId64,
        test_client,
    };

    async fn badge(db: &PgPool, name: &str, rule: &Value, retired: bool) -> i64 {
        let category: i64 = sqlx::query_scalar(
            "INSERT INTO badge_categories (name) VALUES ('Maps')
             ON CONFLICT (name) DO UPDATE SET name = excluded.name RETURNING id",
        )
        .fetch_one(db)
        .await
        .unwrap();
        sqlx::query_scalar(
            "INSERT INTO badges (name, description, category_id, rule, art, retired_at)
             VALUES ($1, 'd', $2, $3, '{}', CASE WHEN $4 THEN now() END) RETURNING id",
        )
        .bind(name)
        .bind(category)
        .bind(rule)
        .bind(retired)
        .fetch_one(db)
        .await
        .unwrap()
    }

    /// GETs `path`, signed in as `player` when given.
    async fn get(db: &PgPool, path: &str, player: Option<i64>) -> Value {
        let mut request = Request::get(path);
        if let Some(player) = player {
            let token = sessions::create(db, SteamId64::parse_any(&player.to_string()).unwrap())
                .await
                .unwrap();
            request = request.header("cookie", format!("{}={token}", sessions::COOKIE));
        }
        let response = test_client::send(db, request.body(Body::empty()).unwrap()).await;
        assert_eq!(response.status, 200, "{path}");
        response.json()
    }

    #[sqlx::test]
    async fn pages_show_each_viewer_their_own_progress(db: PgPool) {
        let key = setup(&db).await;
        send(&db, &key, "1", GABE, "bhop_a", "normal", 0, 30.0, 1).await;
        send(&db, &key, "2", GABE, "bhop_b", "sw", 0, 40.0, 2).await;
        send(&db, &key, "3", ALICE, "bhop_a", "normal", 0, 31.0, 3).await;
        send(&db, &key, "4", BOB, "bhop_c", "normal", 0, 31.0, 4).await;
        let set = make_set(&db, "ab", &["bhop_a", "bhop_b"]).await;
        let rule = json!({"kind": "finish", "maps": {"kind": "set", "set_id": set}, "style": {"kind": "any"},
                          "track": {"kind": "main"}, "goal": {"kind": "all", "under_ms": null}});
        let both = badge(&db, "Both", &rule, false).await;
        let retired = badge(&db, "Old", &json!({"kind": "manual"}), true).await;
        sqlx::query(
            "INSERT INTO player_badges (player_steamid64, badge_id, earned_at, run_id)
             SELECT $1, $2, finished_at, id FROM runs WHERE server_run_id = '2'",
        )
        .bind(GABE)
        .bind(both)
        .execute(&db)
        .await
        .unwrap();
        sqlx::query(
            "INSERT INTO player_badges (player_steamid64, badge_id, earned_at, awarded_by, note)
             VALUES ($1, $2, now(), $1, 'cup')",
        )
        .bind(GABE)
        .bind(retired)
        .execute(&db)
        .await
        .unwrap();

        // The badges page: the retired badge is gone; signed out there's no standing.
        let page = get(&db, "/v1/badges", None).await;
        let names: Vec<&str> = page["categories"][0]["badges"]
            .as_array()
            .unwrap()
            .iter()
            .map(|b| b["name"].as_str().unwrap())
            .collect();
        assert_eq!(names, ["Both"]);
        assert_eq!(page["signed_in"], false);
        assert_eq!(page["categories"][0]["badges"][0]["viewer"], Value::Null);
        let alice = get(&db, "/v1/badges", Some(ALICE)).await;
        let standing = &alice["categories"][0]["badges"][0]["viewer"];
        assert_eq!(
            (standing["done"].as_u64(), standing["total"].as_u64()),
            (Some(1), Some(2))
        );
        assert_eq!(standing["earned_at"], Value::Null);

        // On Gabe's profile the retired badge stays.
        let profile = get(&db, &format!("/v1/players/{GABE}/badges"), None).await;
        assert_eq!(profile["badges"].as_array().unwrap().len(), 2);
        assert_eq!(profile["badges"][0]["earned"]["run"]["map"], "bhop_b");

        // The dialog from Gabe's profile, as Alice: Gabe's earning, Alice's own checklist.
        let detail = get(
            &db,
            &format!("/v1/badges/{both}?holder={GABE}"),
            Some(ALICE),
        )
        .await;
        assert_eq!(detail["holder"]["player"]["name"], "gabe");
        assert_eq!(detail["holder"]["earned"]["run"]["style"], "Sideways");
        assert_eq!(detail["viewer"]["done"], 1);
        assert_eq!(detail["viewer"]["earned"], Value::Null);
        let checklist: Vec<(String, bool)> = detail["checklist"]
            .as_array()
            .unwrap()
            .iter()
            .map(|i| {
                (
                    i["label"].as_str().unwrap().to_owned(),
                    i["finish"].is_object(),
                )
            })
            .collect();
        assert_eq!(
            checklist,
            [("bhop_a".to_owned(), true), ("bhop_b".to_owned(), false)]
        );
        assert_eq!(detail["recent"][0]["player"]["name"], "gabe");
        let retired_detail = get(&db, &format!("/v1/badges/{retired}"), None).await;
        assert_eq!(retired_detail["retired"], true);
        assert_eq!(retired_detail["viewer"], Value::Null);

        // The map page: bhop_a's badge through its set; bhop_c has none.
        let map = get(&db, "/v1/maps/bhop_a/badges", Some(BOB)).await;
        assert_eq!(map["badges"][0]["name"], "Both");
        let other = get(&db, "/v1/maps/bhop_c/badges", None).await;
        assert_eq!(other, json!({"badges": [], "players": 0}));

        // Who earned the map's badges: gabe's "Both" through the set, not his retired, unrelated "Old". A cursor
        // past his earning leaves nothing.
        let earned = get(&db, "/v1/maps/bhop_a/badges/activity", None).await;
        assert_eq!(earned["earned"].as_array().unwrap().len(), 1);
        assert_eq!(earned["earned"][0]["player"]["name"], "gabe");
        assert_eq!(earned["earned"][0]["badge"]["id"], both);
        assert_eq!(earned["next_cursor"], Value::Null);
        let micros = chrono::DateTime::parse_from_rfc3339(
            earned["earned"][0]["earned_at"].as_str().unwrap(),
        )
        .unwrap()
        .timestamp_micros();
        let past = get(
            &db,
            &format!("/v1/maps/bhop_a/badges/activity?cursor={micros}.{GABE}.{both}"),
            None,
        )
        .await;
        assert_eq!(past["earned"], json!([]));
        let junk = Request::get("/v1/badges/activity?cursor=junk")
            .body(Body::empty())
            .unwrap();
        assert_eq!(test_client::send(&db, junk).await.status, 422);

        // Site-wide: both of gabe's. Collectors count only the run-earned one.
        let all = get(&db, "/v1/badges/activity", None).await;
        assert_eq!(all["earned"].as_array().unwrap().len(), 2);
        let board = get(&db, "/v1/badges/collectors", Some(GABE)).await;
        assert_eq!(board["total"], 1);
        assert_eq!(board["players"][0]["player"]["name"], "gabe");
        assert_eq!(board["players"][0]["earned"], 1);
        assert_eq!(board["viewer"]["place"], 1);
    }
}
