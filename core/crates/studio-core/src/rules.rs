//! Architecture rules. Pure: a Design in, a list of violations out.

use crate::model::{Design, Rule, RuleKind};
use serde::Serialize;
use std::collections::{BTreeMap, BTreeSet};

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct Violation {
    pub rule_id: String,
    pub message: String,
    /// Boxes to paint red on the canvas.
    pub boxes: Vec<String>,
}

pub fn check_rules(d: &Design) -> Vec<Violation> {
    let mut out = Vec::new();
    for r in &d.rules {
        match r.kind {
            RuleKind::ForbidEdge => out.extend(forbid_edge(d, r)),
            RuleKind::NoCycles => out.extend(no_cycles(d, r)),
            RuleKind::MaxMembers => out.extend(max_members(d, r)),
        }
    }
    out
}

/// A rule side matches when every field it specifies (id and/or layer) matches.
pub(crate) fn side_matches(d: &Design, box_id: &str, id: &Option<String>, layer: &Option<String>) -> bool {
    id.as_ref().map_or(true, |i| i == box_id) && layer.as_deref().map_or(true, |l| d.layer_of(box_id) == Some(l))
}

fn forbid_edge(d: &Design, r: &Rule) -> Vec<Violation> {
    d.edges
        .iter()
        .filter(|e| side_matches(d, &e.from, &r.from, &r.from_layer))
        .filter(|e| side_matches(d, &e.to, &r.to, &r.to_layer))
        .map(|e| Violation {
            rule_id: r.id.clone(),
            message: format!("{} -> {} is forbidden: {}", e.from, e.to, r.reason),
            boxes: vec![e.from.clone(), e.to.clone()],
        })
        .collect()
}

/// One violation per group of boxes that can reach each other via calls/uses.
fn no_cycles(d: &Design, r: &Rule) -> Vec<Violation> {
    let mut next: BTreeMap<&str, Vec<&str>> = BTreeMap::new();
    for e in &d.edges {
        if e.kind.is_dependency() {
            next.entry(e.from.as_str()).or_default().push(e.to.as_str());
        }
    }
    // Everything reachable from `start` in one or more steps.
    let reach = |start: &str| -> BTreeSet<String> {
        let mut seen = BTreeSet::new();
        let mut stack: Vec<&str> = next.get(start).cloned().unwrap_or_default();
        while let Some(n) = stack.pop() {
            if seen.insert(n.to_string()) {
                stack.extend(next.get(n).cloned().unwrap_or_default());
            }
        }
        seen
    };

    let mut grouped: BTreeSet<String> = BTreeSet::new();
    let mut out = Vec::new();
    let mut ids: Vec<&str> = d.boxes.iter().map(|b| b.id.as_str()).collect();
    ids.sort();
    for id in ids {
        if grouped.contains(id) {
            continue;
        }
        let from_id = reach(id);
        if !from_id.contains(id) {
            continue; // not on any cycle
        }
        let group: Vec<String> = from_id
            .iter()
            .filter(|m| reach(m).contains(id))
            .cloned()
            .chain(std::iter::once(id.to_string()))
            .collect::<BTreeSet<_>>()
            .into_iter()
            .collect();
        grouped.extend(group.iter().cloned());
        out.push(Violation {
            rule_id: r.id.clone(),
            message: format!("cycle between {}: {}", group.join(", "), r.reason),
            boxes: group,
        });
    }
    out
}

fn max_members(d: &Design, r: &Rule) -> Vec<Violation> {
    let max = r.max.unwrap_or(usize::MAX);
    d.boxes
        .iter()
        .filter(|b| b.members.len() > max)
        .map(|b| Violation {
            rule_id: r.id.clone(),
            message: format!("{} has {} members (max {}): {}", b.id, b.members.len(), max, r.reason),
            boxes: vec![b.id.clone()],
        })
        .collect()
}
