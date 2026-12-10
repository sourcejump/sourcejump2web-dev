//! Badges: achievements players earn by meeting a badge's rule, or that staff award by hand. The design and
//! the lead's decisions are in `docs/plans/badges.md`.
//!
//! A rule (`rule.rs`) is the source of truth for both what a badge says (`requirements.rs`) and who has
//! earned it (`query.rs`), so the two can't disagree.

pub mod activity;
pub mod art;
pub mod collectors;
pub mod detail;
pub mod index;
pub mod list;
pub mod map;
pub mod profile;
pub mod progress;
pub mod query;
pub mod requirements;
pub mod rule;
pub mod worker;

pub use art::BadgeArt;
use query::{Award, Who};
use requirements::{Names, NamesError, Requirements};
use rule::Rule;
use sqlx::PgPool;
use utoipa_axum::{router::OpenApiRouter, routes};

use crate::app::AppState;

pub fn routes() -> OpenApiRouter<AppState> {
    OpenApiRouter::new()
        .routes(routes!(list::list_badges))
        .routes(routes!(detail::badge_detail))
        .routes(routes!(profile::player_badges))
        .routes(routes!(profile::put_badge_order))
        .routes(routes!(map::map_badges))
        .routes(routes!(map::map_badge_activity))
        .routes(routes!(activity::badge_activity))
        .routes(routes!(collectors::collectors))
}

/// A rule tried against the data without awarding anything: its text and who meets it now.
pub struct Trial {
    pub requirements: Requirements,
    pub awards: Vec<Award>,
}

/// Parses and checks a rule from JSON, then reads its text and who meets it. For `badges try`, and the shape
/// staff tools will use to preview a rule.
pub async fn try_rule(db: &PgPool, json: &str, who: Who) -> Result<Trial, String> {
    let rule: Rule = serde_json::from_str(json).map_err(|error| format!("not a rule: {error}"))?;
    let names = Names::load(db, &rule).await.map_err(|error| match error {
        NamesError::Missing(why) => why,
        NamesError::Database(error) => error.to_string(),
    })?;
    let ranked = names.ranked_style_keys();
    rule.check(&ranked)?;
    let mut conn = db.acquire().await.map_err(|error| error.to_string())?;
    let awards = query::awards(
        &mut conn,
        &[(0, &rule)],
        who,
        query::Purpose::Award,
        &ranked,
    )
    .await
    .map_err(|error| error.to_string())?;
    Ok(Trial {
        requirements: rule.requirements(&names),
        awards,
    })
}

#[cfg(test)]
mod tests {
    use sqlx::PgPool;

    use super::{query::Who, try_rule};
    use crate::runs::tests::setup;

    #[sqlx::test]
    async fn a_rule_naming_a_missing_map_or_an_unranked_style_is_refused(db: PgPool) {
        setup(&db).await;
        let missing = r#"{"kind": "finish", "maps": {"kind": "map", "map_id": 999},
            "style": {"kind": "any"}, "track": {"kind": "main"}, "goal": {"kind": "one", "under_ms": null}}"#;
        assert_eq!(
            try_rule(&db, missing, Who::Everyone).await.err().as_deref(),
            Some("there is no map 999")
        );
        let unranked = r#"{"kind": "finish", "maps": {"kind": "any"},
            "style": {"kind": "is", "style": "bw"}, "track": {"kind": "main"}, "goal": {"kind": "one", "under_ms": null}}"#;
        assert_eq!(
            try_rule(&db, unranked, Who::Everyone)
                .await
                .err()
                .as_deref(),
            Some("\"bw\" is not a ranked style")
        );
        let manual = try_rule(&db, r#"{"kind": "manual"}"#, Who::Everyone)
            .await
            .unwrap();
        assert_eq!(manual.requirements.text, "Awarded by staff");
        assert_eq!(manual.awards.len(), 0);
    }
}
