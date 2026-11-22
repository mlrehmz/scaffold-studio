//! Process view: derives implementation steps from the design.

use crate::model::{Design, DesignBox, Kind, Rule, RuleKind};
use crate::rules::side_matches;
use serde::{Deserialize, Serialize};
use std::collections::BTreeSet;

/// The five fields every helper step must have. The notes linter checks them.
/// `#[serde(default)]`: a missing field loads as empty, so the LINTER reports it
/// instead of the TOML parser failing with a vague error.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, Default)]
#[serde(default, deny_unknown_fields)]
pub struct HelperAgent {
    pub spawn_when: String,
    pub do_not_spawn_when: String, // default meaning: "do it yourself"
    pub context_files: Vec<String>,
    pub return_format: String, // must state a length limit
    pub must_not_touch: Vec<String>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Step {
    pub id: String,
    #[serde(rename = "box")]
    pub box_id: String,
    #[serde(default)]
    pub trigger: String,
    #[serde(default)]
    pub finish: Vec<String>, // done-list
    #[serde(default)]
    pub tools: Vec<String>, // attached per step, never globally
    /// true while the text was machine-written and not yet reviewed by a human.
    #[serde(default)]
    pub draft: bool,
    // NB: keep this field LAST. TOML needs plain values before sub-tables, so a
    // sub-table field placed earlier makes `to_toml` fail with "values must be emitted before tables".
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub helper_agent: Option<HelperAgent>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, Default)]
#[serde(deny_unknown_fields)]
pub struct Process {
    // TOML key is singular on purpose: `[[step]]`.
    #[serde(default, rename = "step")]
    pub steps: Vec<Step>,
}

impl Process {
    pub fn from_toml(text: &str) -> Result<Process, String> {
        let p: Process = toml::from_str(text).map_err(|e| e.to_string())?;
        let mut seen = BTreeSet::new();
        for (i, s) in p.steps.iter().enumerate() {
            if !crate::validate::is_valid_id(&s.id) {
                return Err(format!("step[{i}].id: use only letters, digits, `_` and `-`"));
            }
            if !seen.insert(s.id.as_str()) {
                return Err(format!("step[{i}].id: duplicate id `{}`", s.id));
            }
        }
        Ok(p)
    }

    pub fn to_toml(&self) -> String {
        toml::to_string_pretty(self).expect("a Process is always serializable")
    }
}

/// One step per component/module, ordered leaves first: a box comes after everything
/// it calls or uses. Ties are broken by id, so the output is deterministic.
/// If a cycle makes that impossible, the smallest remaining id goes next
/// (the `no_cycles` rule reports the cycle itself).
pub fn derive_process(design: &Design) -> Result<Process, String> {
    let boxes: Vec<&DesignBox> = design
        .boxes
        .iter()
        .filter(|b| matches!(b.kind, Kind::Component | Kind::Module))
        .collect();

    let mut remaining: BTreeSet<&str> = boxes.iter().map(|b| b.id.as_str()).collect();
    let mut placed: BTreeSet<&str> = BTreeSet::new();
    let mut order: Vec<&str> = Vec::new();

    while !remaining.is_empty() {
        // Ready = every box it depends on (among the remaining ones) is already placed.
        let next = remaining
            .iter()
            .copied()
            .find(|id| {
                design
                    .edges
                    .iter()
                    .filter(|e| e.from == *id && e.kind.is_dependency())
                    .all(|e| e.to == *id || !remaining.contains(e.to.as_str()))
            })
            .or_else(|| remaining.iter().next().copied()); // cycle fallback
        let id = next.expect("remaining is not empty");
        remaining.remove(id);
        placed.insert(id);
        order.push(id);
    }

    let steps = order
        .into_iter()
        .map(|id| step_for(design, design.find(id).expect("id came from design")))
        .collect();
    Ok(Process { steps })
}

fn step_for(design: &Design, b: &DesignBox) -> Step {
    let mut finish = vec![format!("every TODO(step: {}) marker is resolved", b.id)];
    for rule in design.rules.iter().filter(|r| rule_touches(design, r, b)) {
        finish.push(format!("rule {} holds: {}", rule.id, rule.reason));
        finish.push(format!("test: {} holds", rule.id)); // every test traces to one rule
    }
    let trigger = if b.responsibility.trim().is_empty() {
        format!("When implementing the {} box.", b.id)
    } else {
        format!("When implementing the {} box: {}", b.id, b.responsibility)
    };
    Step {
        id: b.id.clone(),
        box_id: b.id.clone(),
        trigger,
        finish,
        tools: vec![],
        draft: true,
        helper_agent: None,
    }
}

/// A rule "touches" a box if changes to that box could violate it.
fn rule_touches(design: &Design, rule: &Rule, b: &DesignBox) -> bool {
    match rule.kind {
        RuleKind::ForbidEdge => {
            side_matches(design, &b.id, &rule.from, &rule.from_layer)
                || side_matches(design, &b.id, &rule.to, &rule.to_layer)
        }
        RuleKind::MaxMembers => true,
        RuleKind::NoCycles => design
            .edges
            .iter()
            .any(|e| e.kind.is_dependency() && (e.from == b.id || e.to == b.id)),
    }
}

/// Keep every step of `existing` untouched (your edits win), then append derived
/// steps whose id is missing. Never overwrites, never deletes.
pub fn merge_process(existing: Process, derived: Process) -> Process {
    let have: BTreeSet<String> = existing.steps.iter().map(|s| s.id.clone()).collect();
    let mut steps = existing.steps;
    steps.extend(derived.steps.into_iter().filter(|s| !have.contains(&s.id)));
    Process { steps }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::model::EdgeKind;

    fn shop() -> Design {
        let text = include_str!(concat!(
            env!("CARGO_MANIFEST_DIR"),
            "/../../../examples/shop/design.toml"
        ));
        Design::from_toml(text).unwrap()
    }

    #[test]
    fn shop_steps_are_leaves_first() {
        let ids: Vec<String> = derive_process(&shop())
            .unwrap()
            .steps
            .into_iter()
            .map(|s| s.id)
            .collect();
        assert_eq!(ids, ["orders_db", "checkout", "web"]);
    }

    #[test]
    fn derive_is_deterministic() {
        assert_eq!(derive_process(&shop()).unwrap(), derive_process(&shop()).unwrap());
    }

    #[test]
    fn every_step_traces_to_a_box_and_every_rule_gets_a_test_item() {
        let p = derive_process(&shop()).unwrap();
        let web = p.steps.iter().find(|s| s.id == "web").unwrap();
        assert_eq!(web.box_id, "web");
        assert!(
            web.finish.contains(&"test: r1 holds".to_string()),
            "web is the interface side of r1"
        );
        let checkout = p.steps.iter().find(|s| s.id == "checkout").unwrap();
        assert!(
            !checkout.finish.iter().any(|f| f.contains("r1")),
            "r1 does not touch the domain layer"
        );
        assert!(p.steps.iter().all(|s| s.draft), "machine-written text is marked draft");
    }

    #[test]
    fn cycles_do_not_hang() {
        let mut d = shop();
        d.edges.push(crate::model::Edge {
            from: "orders_db".into(),
            to: "web".into(),
            kind: EdgeKind::Calls,
        });
        assert_eq!(derive_process(&d).unwrap().steps.len(), 3);
    }

    #[test]
    fn toml_round_trip_including_helper_agent() {
        let mut p = derive_process(&shop()).unwrap();
        p.steps[0].helper_agent = Some(HelperAgent {
            spawn_when: "x".into(),
            ..Default::default()
        });
        assert_eq!(Process::from_toml(&p.to_toml()).unwrap(), p);
    }

    #[test]
    fn duplicate_step_ids_are_rejected() {
        let text = "[[step]]\nid=\"a\"\nbox=\"a\"\n[[step]]\nid=\"a\"\nbox=\"a\"\n";
        assert!(Process::from_toml(text).unwrap_err().contains("duplicate"));
    }

    #[test]
    fn merge_adds_missing_steps_and_never_overwrites_edits() {
        let derived = derive_process(&shop()).unwrap();
        let mut existing = Process {
            steps: vec![derived.steps[1].clone()],
        }; // checkout only
        existing.steps[0].trigger = "my own words".into();
        existing.steps[0].draft = false;
        let merged = merge_process(existing, derived);
        assert_eq!(merged.steps.len(), 3);
        assert_eq!(merged.steps[0].trigger, "my own words");
        assert!(!merged.steps[0].draft);
        assert_eq!(
            merged.steps[0].id, "checkout",
            "existing order is kept; new steps come after"
        );
    }
}
