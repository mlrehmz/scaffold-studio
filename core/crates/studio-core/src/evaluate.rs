//! The gatekeeper: `evaluate(design, proposal) -> Verdict`.
//!
//! Two traps handled here:
//! 1. Apply ALL commands to a copy first, then check rules on the result
//!    (three commands can be valid only together).
//! 2. Report only NEW violations, so an already-messy design does not blame the AI.

use crate::command::{apply, Command, Proposal};
use crate::model::Design;
use crate::rules::{check_rules, Violation};
use serde::Serialize;

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct Verdict {
    /// True only if every command applied and no new rule violation appeared.
    pub ok: bool,
    /// Commands that could not be applied (bad id, locked box, ...).
    pub errors: Vec<String>,
    /// Violations introduced by this proposal.
    pub violations: Vec<Violation>,
    /// Questions the proposer wants the human to answer.
    pub questions: Vec<String>,
    /// The design after the proposal. Present when all commands applied,
    /// even if it violates rules, so the UI can draw it in red.
    pub preview: Option<Design>,
}

impl Verdict {
    fn rejected(error: String) -> Verdict {
        Verdict {
            ok: false,
            errors: vec![error],
            violations: vec![],
            questions: vec![],
            preview: None,
        }
    }
}

pub fn evaluate(design: &Design, proposal: &Proposal) -> Verdict {
    let mut preview = design.clone();
    let mut errors = Vec::new();
    let mut questions = Vec::new();

    for (i, cmd) in proposal.commands.iter().enumerate() {
        if let Command::AskQuestion { text } = cmd {
            questions.push(text.clone());
        }
        match apply(&preview, cmd) {
            Ok(next) => preview = next,
            Err(e) => errors.push(format!("command {}: {e}", i + 1)),
        }
    }
    if !errors.is_empty() {
        return Verdict {
            ok: false,
            errors,
            violations: vec![],
            questions,
            preview: None,
        };
    }

    let before = check_rules(design);
    let violations: Vec<Violation> = check_rules(&preview)
        .into_iter()
        .filter(|v| !before.contains(v))
        .collect();

    Verdict {
        ok: violations.is_empty(),
        errors,
        violations,
        questions,
        preview: Some(preview),
    }
}

/// Same as `evaluate`, but takes raw JSON. Bad JSON or an unknown `op`
/// becomes a rejected Verdict, so callers always get a Verdict back.
pub fn evaluate_json(design: &Design, proposal_json: &str) -> Verdict {
    match serde_json::from_str::<Proposal>(proposal_json) {
        Ok(p) => evaluate(design, &p),
        Err(e) => Verdict::rejected(format!("invalid proposal: {e}")),
    }
}
