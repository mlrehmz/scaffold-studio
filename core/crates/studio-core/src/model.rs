//! The design model: what `design.toml` means.
//!
//! Rules of thumb:
//! - A box is identified by `id`, never by its label (renames must not break edges).
//! - Pixels never live here. Positions belong in `layout.toml`.
//! - Unknown fields are errors, so a typo in the TOML is caught, not ignored.

use crate::validate::{validate, Issue};
use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum Kind {
    System,
    Module,
    Component,
    Contract,
    External,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum EdgeKind {
    Calls,
    Implements,
    Publishes,
    Uses,
}

impl Kind {
    /// Does a box of this kind become code (a file)? `external` and `system` are only drawn.
    pub fn has_code(self) -> bool {
        !matches!(self, Kind::External | Kind::System)
    }
}

impl EdgeKind {
    /// `calls` and `uses` are real dependencies: they make imports, order steps, and can form cycles.
    pub fn is_dependency(self) -> bool {
        matches!(self, EdgeKind::Calls | EdgeKind::Uses)
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum RuleKind {
    ForbidEdge,
    NoCycles,
    MaxMembers,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Project {
    pub name: String,
    pub target: String,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct DesignBox {
    pub id: String,
    pub kind: Kind,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub parent: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub layer: Option<String>,
    #[serde(default)]
    pub responsibility: String,
    #[serde(default)]
    pub members: Vec<String>,
    #[serde(default)]
    pub locked: bool,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Edge {
    pub from: String,
    pub to: String,
    pub kind: EdgeKind,
}

/// One flat struct for all rule kinds (simple TOML). `validate` checks that
/// each kind has the fields it needs.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Rule {
    pub id: String,
    pub kind: RuleKind,
    #[serde(default)]
    pub reason: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub from: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub to: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub from_layer: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub to_layer: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub max: Option<usize>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Design {
    pub project: Project,
    // TOML/JSON keys are singular on purpose: `[[box]]`, `[[edge]]`, `[[rule]]`.
    #[serde(default, rename = "box")]
    pub boxes: Vec<DesignBox>,
    #[serde(default, rename = "edge")]
    pub edges: Vec<Edge>,
    #[serde(default, rename = "rule")]
    pub rules: Vec<Rule>,
}

impl Design {
    /// Parse and validate. Returns *all* problems with their paths, not just the first.
    pub fn from_toml(text: &str) -> Result<Design, Vec<Issue>> {
        let design: Design = toml::from_str(text).map_err(|e| vec![Issue::new("", e.to_string())])?;
        let issues = validate(&design);
        if issues.is_empty() {
            Ok(design)
        } else {
            Err(issues)
        }
    }

    pub fn to_toml(&self) -> String {
        toml::to_string_pretty(self).expect("a Design is always serializable")
    }

    pub fn find(&self, id: &str) -> Option<&DesignBox> {
        self.boxes.iter().find(|b| b.id == id)
    }

    pub fn layer_of(&self, id: &str) -> Option<&str> {
        self.find(id).and_then(|b| b.layer.as_deref())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn kind_helpers() {
        assert!(Kind::Component.has_code() && Kind::Contract.has_code());
        assert!(!Kind::External.has_code() && !Kind::System.has_code());
        assert!(EdgeKind::Calls.is_dependency() && EdgeKind::Uses.is_dependency());
        assert!(!EdgeKind::Implements.is_dependency() && !EdgeKind::Publishes.is_dependency());
    }
}
