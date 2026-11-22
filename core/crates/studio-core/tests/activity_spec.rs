use studio_core::activity::ActivityDiagram;

const ACTIVITY: &str = r#"
{
  "title": "Place an order",
  "nodes": [
    { "id": "start", "kind": "initial", "label": "Start", "description": "" },
    { "id": "validate", "kind": "action", "label": "Validate cart", "description": "Check that the cart has items." },
    { "id": "decision", "kind": "decision", "label": "Cart valid?", "description": "" },
    { "id": "place_order", "kind": "action", "label": "Place order", "description": "Save the order." },
    { "id": "reject", "kind": "action", "label": "Reject cart", "description": "Show the validation errors." },
    { "id": "final", "kind": "final", "label": "Done", "description": "" }
  ],
  "flows": [
    { "from": "start", "to": "validate", "label": "" },
    { "from": "validate", "to": "decision", "label": "" },
    { "from": "decision", "to": "place_order", "label": "[valid]" },
    { "from": "decision", "to": "reject", "label": "[invalid]" },
    { "from": "place_order", "to": "final", "label": "" },
    { "from": "reject", "to": "final", "label": "" }
  ]
}
"#;

#[test]
fn valid_activity_becomes_structured_json_and_markdown() {
    let activity = ActivityDiagram::from_json(ACTIVITY).expect("valid activity diagram");

    assert!(activity
        .to_json()
        .expect("serializes")
        .contains("\"kind\": \"decision\""));
    assert!(activity.to_markdown().contains("Check that the cart has items."));
    assert!(activity.to_markdown().contains("Cart valid? → Place order [valid]"));
}

#[test]
fn invalid_flow_is_reported_before_markdown_is_written() {
    let invalid = ACTIVITY.replace("\"to\": \"validate\"", "\"to\": \"missing\"");

    let errors = ActivityDiagram::from_json(&invalid).expect_err("unknown flow target must fail");

    assert!(errors.iter().any(|error| error.contains("unknown node `missing`")));
}
