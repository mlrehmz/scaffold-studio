//! Structural checks on a Design. Architecture rules live in `rules.rs`.

use crate::model::{Design, RuleKind};
use serde::Serialize;
use std::collections::HashSet;

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct Issue {
    /// Where the problem is, e.g. `edge[2].to`.
    pub path: String,
    pub message: String,
}

impl Issue {
    pub fn new(path: impl Into<String>, message: impl Into<String>) -> Issue {
        Issue {
            path: path.into(),
            message: message.into(),
        }
    }
}

/// Ids become file names (`src/<id>.ts`, `steps/NN-<id>.md`) and TOML keys, so keep them boring:
/// ASCII letters, digits, `_` and `-`, at least one character. Single source of truth: use this everywhere.
pub fn is_valid_id(id: &str) -> bool {
    !id.is_empty() && id.chars().all(|c| c.is_ascii_alphanumeric() || c == '_' || c == '-')
}

pub fn validate(d: &Design) -> Vec<Issue> {
    let mut out = Vec::new();

    if d.project.name.trim().is_empty() {
        out.push(Issue::new("project.name", "must not be empty"));
    }

    // Boxes: non-empty unique ids, existing parents, no parent cycles.
    let mut seen = HashSet::new();
    for (i, b) in d.boxes.iter().enumerate() {
        if !is_valid_id(&b.id) {
            out.push(Issue::new(
                format!("box[{i}].id"),
                "use only letters, digits, `_` and `-`",
            ));
        } else if !seen.insert(b.id.as_str()) {
            out.push(Issue::new(format!("box[{i}].id"), format!("duplicate id `{}`", b.id)));
        }
        if let Some(p) = &b.parent {
            if d.find(p).is_none() {
                out.push(Issue::new(format!("box[{i}].parent"), format!("unknown box `{p}`")));
            } else if has_parent_cycle(d, &b.id) {
                out.push(Issue::new(format!("box[{i}].parent"), "parent chain loops back"));
            }
        }
    }

    // Edges point at real boxes.
    for (i, e) in d.edges.iter().enumerate() {
        if d.find(&e.from).is_none() {
            out.push(Issue::new(
                format!("edge[{i}].from"),
                format!("unknown box `{}`", e.from),
            ));
        }
        if d.find(&e.to).is_none() {
            out.push(Issue::new(format!("edge[{i}].to"), format!("unknown box `{}`", e.to)));
        }
    }

    // Rules: unique ids, a reason, and the fields each kind needs.
    let mut rule_ids = HashSet::new();
    for (i, r) in d.rules.iter().enumerate() {
        if !rule_ids.insert(r.id.as_str()) {
            out.push(Issue::new(format!("rule[{i}].id"), format!("duplicate id `{}`", r.id)));
        }
        if r.reason.trim().is_empty() {
            out.push(Issue::new(format!("rule[{i}].reason"), "every rule needs a reason"));
        }
        match r.kind {
            RuleKind::ForbidEdge => {
                if r.from.is_none() && r.from_layer.is_none() {
                    out.push(Issue::new(
                        format!("rule[{i}]"),
                        "forbid_edge needs `from` or `from_layer`",
                    ));
                }
                if r.to.is_none() && r.to_layer.is_none() {
                    out.push(Issue::new(format!("rule[{i}]"), "forbid_edge needs `to` or `to_layer`"));
                }
            }
            RuleKind::MaxMembers => {
                if r.max.is_none() {
                    out.push(Issue::new(format!("rule[{i}].max"), "max_members needs `max`"));
                }
            }
            RuleKind::NoCycles => {}
        }
    }
    out
}

fn has_parent_cycle(d: &Design, start: &str) -> bool {
    let mut current = start;
    // A chain longer than the number of boxes must repeat a box.
    for _ in 0..=d.boxes.len() {
        match d.find(current).and_then(|b| b.parent.as_deref()) {
            Some(p) if p == start => return true,
            Some(p) => current = p,
            None => return false,
        }
    }
    true
}
