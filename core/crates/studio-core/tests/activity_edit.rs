use serde_json::{json, Value};
use studio_core::activity_edit::{edit, parse_draft, parse_export};

const EXAMPLE: &str = include_str!("../../../../examples/shop/order_activity.json");
const EMPTY: &str = r#"{"title":"New workflow","nodes":[],"flows":[]}"#;

fn batch(diagram: &str, operations: Value) -> String {
    json!({ "diagram": serde_json::from_str::<Value>(diagram).expect("fixture JSON"), "operations": operations })
        .to_string()
}

#[test]
fn an_incomplete_draft_round_trips_but_cannot_export() {
    let draft = parse_draft(EMPTY).expect("valid draft");
    assert_eq!(
        parse_draft(&draft.to_json().expect("serialized")).expect("round trip"),
        draft
    );
    assert!(parse_export(EMPTY).expect_err("incomplete").contains("initial"));
}

#[test]
fn additive_batches_are_live_and_mixed_batches_need_review() {
    let add = json!({"op":"add_node","id":"invoice","kind":"action","label":"Send invoice"});
    let connect = json!({"op":"add_flow","from":"place_order","to":"invoice"});
    let added = edit(&batch(EXAMPLE, json!([add, connect]))).expect("additions");
    assert!(!added.requires_review);
    assert_eq!(added.diagram.flows.last().expect("new flow").to, "invoice");

    let remove = json!({"op":"remove_node","id":"place_order"});
    let mixed = edit(&batch(EXAMPLE, json!([add, remove]))).expect("mixed");
    assert!(mixed.requires_review);
    assert!(mixed
        .diagram
        .flows
        .iter()
        .all(|flow| flow.from != "place_order" && flow.to != "place_order"));
}

#[test]
fn validates_the_whole_batch_and_rejects_unknown_fields() {
    let add = json!({"op":"add_node","id":"next","kind":"action","label":"Next"});
    let dangling = json!({"op":"add_flow","from":"next","to":"missing"});
    assert!(edit(&batch(EMPTY, json!([add, dangling])))
        .expect_err("invalid batch")
        .contains("missing"));

    let extra = json!({"op":"add_node","id":"next","kind":"action","label":"Next","script":"unused"});
    assert!(edit(&batch(EMPTY, json!([extra])))
        .expect_err("unknown field")
        .contains("unknown field"));
}

#[test]
fn update_and_remove_flow_use_the_original_guard() {
    let rename =
        json!({"op":"update_flow","from":"cart_valid","to":"place_order","label":"[valid]","new_label":"[approved]"});
    let old_guard = json!({"op":"remove_flow","from":"cart_valid","to":"place_order","label":"[valid]"});
    assert!(edit(&batch(EXAMPLE, json!([rename, old_guard])))
        .expect_err("wrong guard")
        .contains("unknown flow"));

    let updated = edit(&batch(EXAMPLE, json!([rename]))).expect("renamed flow");
    assert!(updated.requires_review);
    assert!(updated.diagram.flows.iter().any(|flow| flow.label == "[approved]"));
}

#[test]
fn export_requires_connected_nodes_and_complete_forks() {
    parse_export(EXAMPLE).expect("legacy example");
    let node = json!({"op":"add_node","id":"fork","kind":"fork","label":"Parallel work"});
    let entry = json!({"op":"add_flow","from":"place_order","to":"fork"});
    let exit = json!({"op":"add_flow","from":"fork","to":"finish"});
    let result = edit(&batch(EXAMPLE, json!([node, entry, exit]))).expect("draft");
    let draft = result.diagram.to_json().expect("serialize draft");
    assert!(parse_export(&draft)
        .expect_err("only one fork branch")
        .contains("incomplete control flows"));

    let result = edit(&batch(EXAMPLE, json!([node]))).expect("isolated draft");
    assert!(parse_export(&result.diagram.to_json().expect("serialize draft"))
        .expect_err("unreachable")
        .contains("path from start"));
}

#[test]
fn complete_parallel_and_guarded_paths_have_a_deterministic_reference() {
    let graph = json!({
        "title": "Checkout",
        "nodes": [
            {"id":"start","kind":"initial","label":"Start"},
            {"id":"decision","kind":"decision","label":"Payment needed?"},
            {"id":"fork","kind":"fork","label":"Parallel work"},
            {"id":"charge","kind":"action","label":"Charge card"},
            {"id":"reserve","kind":"action","label":"Reserve stock"},
            {"id":"join","kind":"join","label":"Wait for both"},
            {"id":"merge","kind":"merge","label":"Continue"},
            {"id":"done","kind":"final","label":"Done"}
        ],
        "flows": [
            {"from":"start","to":"decision"},
            {"from":"decision","to":"fork","label":"[yes]"},
            {"from":"decision","to":"merge","label":"[no]"},
            {"from":"fork","to":"charge"},
            {"from":"fork","to":"reserve"},
            {"from":"charge","to":"join"},
            {"from":"reserve","to":"join"},
            {"from":"join","to":"merge"},
            {"from":"merge","to":"done"}
        ]
    });
    let markdown = parse_export(&graph.to_string())
        .expect("complete workflow")
        .to_markdown();
    for line in [
        "Payment needed? → Parallel work [yes]",
        "Payment needed? → Continue [no]",
        "Parallel work → Charge card",
        "Parallel work → Reserve stock",
        "Charge card → Wait for both",
        "Reserve stock → Wait for both",
    ] {
        assert!(markdown.contains(line), "missing reference: {line}");
    }
}
