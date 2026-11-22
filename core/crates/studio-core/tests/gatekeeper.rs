//! M2: table-driven tests for commands, rules and the verdict.

use studio_core::{evaluate::evaluate_json, evaluate::Verdict, model::Design};

const SHOP: &str = include_str!(concat!(
    env!("CARGO_MANIFEST_DIR"),
    "/../../../examples/shop/design.toml"
));

fn shop() -> Design {
    Design::from_toml(SHOP).unwrap()
}

fn proposal(commands: &str) -> String {
    format!(r#"{{"id":"p","source":"user","commands":{commands}}}"#)
}

fn run(design: &Design, commands: &str) -> Verdict {
    evaluate_json(design, &proposal(commands))
}

const ADD_PAYMENTS: &str =
    r#"{"op":"add_node","id":"payments","kind":"component","layer":"domain","responsibility":"Charges cards"}"#;

#[test]
fn valid_proposal_is_ok_and_previews_the_new_box() {
    let v = run(&shop(), &format!("[{ADD_PAYMENTS}]"));
    assert!(v.ok, "{v:?}");
    assert!(v.preview.unwrap().find("payments").is_some());
}

#[test]
fn ui_to_database_is_blocked_by_r1() {
    let v = run(
        &shop(),
        r#"[{"op":"add_edge","from":"web","to":"orders_db","kind":"calls"}]"#,
    );
    assert!(!v.ok);
    assert_eq!(v.violations[0].rule_id, "r1");
    assert!(v.preview.is_some(), "preview is kept so the UI can draw it red");
}

#[test]
fn a_cycle_is_blocked_by_r2() {
    let v = run(
        &shop(),
        r#"[{"op":"add_edge","from":"checkout","to":"web","kind":"calls"}]"#,
    );
    assert!(!v.ok);
    assert_eq!(v.violations[0].rule_id, "r2");
}

#[test]
fn an_eighth_member_is_blocked_by_r3() {
    let seven: Vec<String> = (1..=7)
        .map(|i| format!(r#"{{"op":"add_member","node":"web","signature":"m{i}()"}}"#))
        .collect();
    assert!(run(&shop(), &format!("[{}]", seven.join(","))).ok, "seven is allowed");
    let eight = format!(
        "{},{}",
        seven.join(","),
        r#"{"op":"add_member","node":"web","signature":"m8()"}"#
    );
    let v = run(&shop(), &format!("[{eight}]"));
    assert!(!v.ok);
    assert_eq!(v.violations[0].rule_id, "r3");
}

#[test]
fn locked_box_cannot_change() {
    let mut d = shop();
    d.boxes.iter_mut().find(|b| b.id == "checkout").unwrap().locked = true;
    for cmd in [
        r#"{"op":"add_member","node":"checkout","signature":"x()"}"#,
        r#"{"op":"add_edge","from":"web","to":"checkout","kind":"uses"}"#,
        r#"{"op":"add_node","id":"child","kind":"component","parent":"checkout"}"#,
    ] {
        let v = run(&d, &format!("[{cmd}]"));
        assert!(!v.ok && v.errors[0].contains("locked"), "{cmd}: {v:?}");
    }
}

#[test]
fn unknown_op_and_extra_fields_are_rejected() {
    for cmd in [
        r#"{"op":"delete_everything"}"#,
        r#"{"op":"add_member","node":"web","signature":"x()","bonus":1}"#,
    ] {
        let v = run(&shop(), &format!("[{cmd}]"));
        assert!(!v.ok && v.errors[0].starts_with("invalid proposal"), "{cmd}: {v:?}");
    }
}

#[test]
fn commands_can_be_valid_only_together() {
    // The edge needs the node added earlier in the same proposal.
    let v = run(
        &shop(),
        &format!(r#"[{ADD_PAYMENTS},{{"op":"add_edge","from":"checkout","to":"payments","kind":"calls"}}]"#),
    );
    assert!(v.ok, "{v:?}");
}

#[test]
fn bad_ids_and_duplicates_are_command_errors() {
    for cmd in [
        r#"{"op":"add_edge","from":"web","to":"ghost","kind":"calls"}"#,
        r#"{"op":"add_edge","from":"web","to":"checkout","kind":"calls"}"#, // already exists
        r#"{"op":"add_node","id":"web","kind":"component"}"#,
        r#"{"op":"add_node","id":"../evil","kind":"component"}"#, // ids become file names
        r#"{"op":"add_node","id":"has space","kind":"component"}"#,
        r#"{"op":"add_node","id":"","kind":"component"}"#,
    ] {
        assert!(!run(&shop(), &format!("[{cmd}]")).ok, "{cmd}");
    }
}

#[test]
fn only_new_violations_are_blamed_on_the_proposal() {
    let mut d = shop();
    d.edges.push(studio_core::model::Edge {
        from: "web".into(),
        to: "orders_db".into(),
        kind: studio_core::model::EdgeKind::Calls,
    }); // already broken before the proposal
    let v = run(&d, &format!("[{ADD_PAYMENTS}]"));
    assert!(
        v.ok,
        "pre-existing r1 violation must not block an unrelated proposal: {v:?}"
    );
}

#[test]
fn ask_question_changes_nothing_and_surfaces_the_question() {
    let d = shop();
    let v = run(&d, r#"[{"op":"ask_question","text":"Which layer?"}]"#);
    assert!(v.ok);
    assert_eq!(v.questions, ["Which layer?"]);
    assert_eq!(v.preview.unwrap(), d);
}
