//! Validate activity drafts and apply command batches without changing the input.
use crate::activity::{ActivityDiagram, ActivityFlow, ActivityNode, ActivityNodeKind};
use crate::validate::is_valid_id;
use serde::{Deserialize, Serialize};
use std::collections::{HashMap, HashSet};

#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields)]
struct Input {
    diagram: ActivityDiagram,
    operations: Vec<Operation>,
}

#[derive(Debug, Deserialize)]
#[serde(tag = "op", rename_all = "snake_case", deny_unknown_fields)]
enum Operation {
    AddNode {
        id: String,
        kind: ActivityNodeKind,
        label: String,
        #[serde(default)]
        description: String,
    },
    AddFlow {
        from: String,
        to: String,
        #[serde(default)]
        label: String,
    },
    UpdateNode {
        id: String,
        kind: Option<ActivityNodeKind>,
        label: Option<String>,
        description: Option<String>,
    },
    RemoveNode {
        id: String,
    },
    UpdateFlow {
        from: String,
        to: String,
        #[serde(default)]
        label: String,
        new_label: String,
    },
    RemoveFlow {
        from: String,
        to: String,
        #[serde(default)]
        label: String,
    },
}

/// A validated candidate graph and whether destructive or in-place edits need review.
#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ActivityEdit {
    /// The full candidate after applying the ordered operation batch.
    pub diagram: ActivityDiagram,
    /// True when the batch updates or removes existing nodes or flows.
    pub requires_review: bool,
}

/// Parse a draft that may lack nodes or connections.
pub fn parse_draft(text: &str) -> Result<ActivityDiagram, String> {
    let diagram = serde_json::from_str(text).map_err(|error| error.to_string())?;
    validate_draft(&diagram)?;
    Ok(diagram)
}

/// Apply an ordered batch to a draft, validate the result, and mark updates/removals for review.
pub fn edit(text: &str) -> Result<ActivityEdit, String> {
    let Input {
        mut diagram,
        operations,
    } = serde_json::from_str(text).map_err(|error| error.to_string())?;
    validate_draft(&diagram)?;
    let mut requires_review = false;
    for operation in operations {
        requires_review |= !matches!(operation, Operation::AddNode { .. } | Operation::AddFlow { .. });
        apply(&mut diagram, operation)?;
    }
    validate_draft(&diagram)?;
    Ok(ActivityEdit {
        diagram,
        requires_review,
    })
}

/// Parse a complete activity that can be described in an implementation brief.
pub fn parse_export(text: &str) -> Result<ActivityDiagram, String> {
    let diagram = parse_draft(text)?;
    let errors = diagram.validate();
    if !errors.is_empty() {
        return Err(errors.join("; "));
    }
    validate_complete(&diagram)?;
    Ok(diagram)
}

fn validate_draft(diagram: &ActivityDiagram) -> Result<(), String> {
    if diagram.title.trim().is_empty() {
        return Err("title must not be empty".into());
    }
    let mut nodes = HashMap::new();
    let mut starts = 0;
    for node in &diagram.nodes {
        if !is_valid_id(&node.id) || node.label.trim().is_empty() {
            return Err(format!("node `{}` needs a valid ID and label", node.id));
        }
        if nodes.insert(node.id.clone(), node.kind).is_some() {
            return Err(format!("duplicate node id `{}`", node.id));
        }
        starts += usize::from(node.kind == ActivityNodeKind::Initial);
    }
    if starts > 1 {
        return Err("activity may have only one initial node".into());
    }
    let mut connections = HashSet::new();
    for flow in &diagram.flows {
        validate_flow(flow, &nodes)?;
        if !connections.insert((&flow.from, &flow.to, &flow.label)) {
            return Err(format!(
                "duplicate flow `{}` → `{}` with label `{}`",
                flow.from, flow.to, flow.label
            ));
        }
    }
    Ok(())
}

fn validate_flow(flow: &ActivityFlow, nodes: &HashMap<String, ActivityNodeKind>) -> Result<(), String> {
    let from = nodes
        .get(&flow.from)
        .ok_or_else(|| format!("flow has unknown node `{}`", flow.from))?;
    let to = nodes
        .get(&flow.to)
        .ok_or_else(|| format!("flow has unknown node `{}`", flow.to))?;
    if *from == ActivityNodeKind::Final || *to == ActivityNodeKind::Initial {
        return Err(format!(
            "flow `{}` → `{}` points in an invalid direction for a terminal node",
            flow.from, flow.to
        ));
    }
    Ok(())
}

fn validate_complete(diagram: &ActivityDiagram) -> Result<(), String> {
    let mut outgoing = HashMap::<String, Vec<String>>::new();
    let mut incoming = HashMap::<String, Vec<String>>::new();
    for flow in &diagram.flows {
        outgoing.entry(flow.from.clone()).or_default().push(flow.to.clone());
        incoming.entry(flow.to.clone()).or_default().push(flow.from.clone());
    }
    let from_start = reachable(diagram, ActivityNodeKind::Initial, &outgoing);
    let to_end = reachable(diagram, ActivityNodeKind::Final, &incoming);
    for node in &diagram.nodes {
        if !from_start.contains(&node.id) || !to_end.contains(&node.id) {
            return Err(format!("node `{}` needs a path from start and to an end", node.id));
        }
        let before = incoming.get(node.id.as_str()).map_or(0, Vec::len);
        let after = outgoing.get(node.id.as_str()).map_or(0, Vec::len);
        let valid = match node.kind {
            ActivityNodeKind::Fork => before == 1 && after >= 2,
            ActivityNodeKind::Join | ActivityNodeKind::Merge => before >= 2 && after == 1,
            _ => true,
        };
        if !valid {
            return Err(format!("node `{}` has incomplete control flows", node.id));
        }
    }
    Ok(())
}

fn reachable(
    diagram: &ActivityDiagram,
    start: ActivityNodeKind,
    edges: &HashMap<String, Vec<String>>,
) -> HashSet<String> {
    let mut pending: Vec<_> = diagram
        .nodes
        .iter()
        .filter(|node| node.kind == start)
        .map(|node| node.id.clone())
        .collect();
    let mut visited = HashSet::new();
    while let Some(id) = pending.pop() {
        if visited.insert(id.clone()) {
            pending.extend(edges.get(&id).into_iter().flatten().cloned());
        }
    }
    visited
}

fn apply(diagram: &mut ActivityDiagram, operation: Operation) -> Result<(), String> {
    match operation {
        Operation::AddNode {
            id,
            kind,
            label,
            description,
        } => diagram.nodes.push(ActivityNode {
            id,
            kind,
            label,
            description,
        }),
        Operation::AddFlow { from, to, label } => diagram.flows.push(ActivityFlow { from, to, label }),
        Operation::UpdateNode {
            id,
            kind,
            label,
            description,
        } => {
            let node = diagram
                .nodes
                .iter_mut()
                .find(|node| node.id == id)
                .ok_or_else(|| format!("unknown node `{id}`"))?;
            if let Some(kind) = kind {
                node.kind = kind;
            }
            if let Some(label) = label {
                node.label = label;
            }
            if let Some(description) = description {
                node.description = description;
            }
        }
        Operation::RemoveNode { id } => {
            let index = diagram
                .nodes
                .iter()
                .position(|node| node.id == id)
                .ok_or_else(|| format!("unknown node `{id}`"))?;
            diagram.nodes.remove(index);
            diagram.flows.retain(|flow| flow.from != id && flow.to != id);
        }
        Operation::UpdateFlow {
            from,
            to,
            label,
            new_label,
        } => {
            let index = flow_index(diagram, &ActivityFlow { from, to, label })?;
            diagram.flows[index].label = new_label;
        }
        Operation::RemoveFlow { from, to, label } => {
            let index = flow_index(diagram, &ActivityFlow { from, to, label })?;
            diagram.flows.remove(index);
        }
    }
    Ok(())
}

fn flow_index(diagram: &ActivityDiagram, flow: &ActivityFlow) -> Result<usize, String> {
    diagram.flows.iter().position(|entry| entry == flow).ok_or_else(|| {
        format!(
            "unknown flow `{}` → `{}` with label `{}`",
            flow.from, flow.to, flow.label
        )
    })
}
