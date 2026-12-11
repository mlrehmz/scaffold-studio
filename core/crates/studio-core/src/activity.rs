//! Serializable UML activity graph types and their core invariants.
//!
//! This module owns semantic nodes and flows. Canvas positions are browser state and do not belong here.
use crate::validate::is_valid_id;
use serde::{Deserialize, Serialize};
use std::collections::{HashMap, HashSet};

/// UML activity node kinds accepted by the document and command protocol.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum ActivityNodeKind {
    Initial,
    Action,
    Decision,
    Merge,
    Fork,
    Join,
    Final,
}

impl ActivityNodeKind {
    fn as_str(self) -> &'static str {
        match self {
            Self::Initial => "initial",
            Self::Action => "action",
            Self::Decision => "decision",
            Self::Merge => "merge",
            Self::Fork => "fork",
            Self::Join => "join",
            Self::Final => "final",
        }
    }
}

/// A stable-ID activity node with a user-facing label and optional implementation detail.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct ActivityNode {
    pub id: String,
    pub kind: ActivityNodeKind,
    pub label: String,
    #[serde(default)]
    pub description: String,
}

/// A directed control flow; `label` carries an optional branch guard.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct ActivityFlow {
    pub from: String,
    pub to: String,
    #[serde(default)]
    pub label: String,
}

/// Semantic activity graph. Layout and camera state are persisted separately by the browser.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct ActivityDiagram {
    pub title: String,
    pub nodes: Vec<ActivityNode>,
    pub flows: Vec<ActivityFlow>,
}

impl ActivityDiagram {
    /// Parse JSON and check the core node, ID, and flow invariants.
    pub fn from_json(text: &str) -> Result<Self, Vec<String>> {
        let diagram: ActivityDiagram = serde_json::from_str(text).map_err(|error| vec![error.to_string()])?;
        let errors = diagram.validate();
        if errors.is_empty() {
            Ok(diagram)
        } else {
            Err(errors)
        }
    }

    /// Serialize the semantic graph as readable JSON.
    pub fn to_json(&self) -> Result<String, serde_json::Error> {
        serde_json::to_string_pretty(self)
    }

    /// Render node and flow references in the order stored in the document.
    pub fn to_markdown(&self) -> String {
        let labels: HashMap<&str, &str> = self
            .nodes
            .iter()
            .map(|node| (node.id.as_str(), node.label.as_str()))
            .collect();
        let mut markdown = format!(
            "# {}\n\n## Activity\n\nThe following nodes describe the work to implement. Their order follows the diagram.\n\n",
            self.title
        );
        for node in &self.nodes {
            markdown.push_str(&format!("- **{}** ({})", node.label, node.kind.as_str()));
            if !node.description.trim().is_empty() {
                markdown.push_str(&format!(" — {}", node.description));
            }
            markdown.push('\n');
        }
        markdown.push_str("\n## Control flows\n\n");
        for flow in &self.flows {
            let from = labels.get(flow.from.as_str()).copied().unwrap_or(&flow.from);
            let to = labels.get(flow.to.as_str()).copied().unwrap_or(&flow.to);
            markdown.push_str(&format!("- {from} → {to}"));
            if !flow.label.trim().is_empty() {
                markdown.push_str(&format!(" {}", flow.label));
            }
            markdown.push('\n');
        }
        markdown
    }

    pub(crate) fn validate(&self) -> Vec<String> {
        let mut errors = Vec::new();
        if self.title.trim().is_empty() {
            errors.push("title must not be empty".to_string());
        }
        let mut ids = HashSet::new();
        let mut initial_count = 0;
        let mut final_count = 0;
        for node in &self.nodes {
            if !is_valid_id(&node.id) {
                errors.push(format!("node id `{}` is invalid", node.id));
            }
            if !ids.insert(node.id.as_str()) {
                errors.push(format!("duplicate node id `{}`", node.id));
            }
            if node.label.trim().is_empty() {
                errors.push(format!("node `{}` needs a label", node.id));
            }
            match node.kind {
                ActivityNodeKind::Initial => initial_count += 1,
                ActivityNodeKind::Final => final_count += 1,
                _ => {}
            }
        }
        if initial_count != 1 {
            errors.push("activity needs exactly one initial node".to_string());
        }
        if final_count == 0 {
            errors.push("activity needs at least one final node".to_string());
        }
        let mut outgoing: HashMap<&str, Vec<&ActivityFlow>> = HashMap::new();
        for flow in &self.flows {
            if !ids.contains(flow.from.as_str()) {
                errors.push(format!("flow has unknown node `{}`", flow.from));
            }
            if !ids.contains(flow.to.as_str()) {
                errors.push(format!("flow has unknown node `{}`", flow.to));
            }
            outgoing.entry(flow.from.as_str()).or_default().push(flow);
        }
        for node in &self.nodes {
            let flows = outgoing.get(node.id.as_str()).map(Vec::as_slice).unwrap_or_default();
            if node.kind == ActivityNodeKind::Final && !flows.is_empty() {
                errors.push(format!("final node `{}` cannot have outgoing flows", node.id));
            }
            if node.kind == ActivityNodeKind::Decision
                && (flows.len() < 2 || flows.iter().any(|flow| flow.label.trim().is_empty()))
            {
                errors.push(format!("decision node `{}` needs two labeled outgoing flows", node.id));
            }
            if node.kind == ActivityNodeKind::Initial && flows.is_empty() {
                errors.push(format!("initial node `{}` needs an outgoing flow", node.id));
            }
        }
        errors
    }
}
