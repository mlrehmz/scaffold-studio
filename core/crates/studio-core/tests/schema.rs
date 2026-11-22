//! M1: round trip and bad fixtures. Each bad fixture is a spec for one check.

use studio_core::model::Design;

const SHOP: &str = include_str!(concat!(
    env!("CARGO_MANIFEST_DIR"),
    "/../../../examples/shop/design.toml"
));

#[test]
fn shop_round_trips() {
    let design = Design::from_toml(SHOP).expect("shop is valid");
    let again = Design::from_toml(&design.to_toml()).expect("saved design reloads");
    assert_eq!(design, again);
}

const HEAD: &str = "[project]\nname = \"t\"\ntarget = \"typescript\"\n";

fn box_(id: &str, extra: &str) -> String {
    format!("[[box]]\nid = \"{id}\"\nkind = \"component\"\n{extra}\n")
}

#[test]
fn bad_fixtures_report_expected_path_and_message() {
    // (name, toml, expected path, expected message fragment)
    let cases: Vec<(&str, String, &str, &str)> = vec![
        (
            "duplicate id",
            format!("{HEAD}{}{}", box_("a", ""), box_("a", "")),
            "box[1].id",
            "duplicate",
        ),
        (
            "edge to nowhere",
            format!(
                "{HEAD}{}[[edge]]\nfrom=\"a\"\nto=\"zz\"\nkind=\"calls\"\n",
                box_("a", "")
            ),
            "edge[0].to",
            "unknown box",
        ),
        (
            "missing parent",
            format!("{HEAD}{}", box_("a", "parent = \"nope\"")),
            "box[0].parent",
            "unknown box",
        ),
        (
            "parent loop",
            format!("{HEAD}{}{}", box_("a", "parent = \"b\""), box_("b", "parent = \"a\"")),
            "parent",
            "loops",
        ),
        (
            "rule without reason",
            format!("{HEAD}[[rule]]\nid=\"r\"\nkind=\"no_cycles\"\n"),
            "rule[0].reason",
            "reason",
        ),
        (
            "max_members without max",
            format!("{HEAD}[[rule]]\nid=\"r\"\nkind=\"max_members\"\nreason=\"x\"\n"),
            "rule[0].max",
            "max",
        ),
        (
            "typo in field",
            format!("{HEAD}{}", box_("a", "respnsibility = \"x\"")),
            "",
            "unknown field",
        ),
    ];
    for (name, toml, path, fragment) in cases {
        let issues = Design::from_toml(&toml).expect_err(name);
        assert!(
            issues
                .iter()
                .any(|i| i.path.contains(path) && i.message.contains(fragment)),
            "{name}: got {issues:?}"
        );
    }
}

#[test]
fn all_problems_are_reported_not_just_the_first() {
    let toml = format!("{HEAD}{}{}", box_("a", ""), box_("a", "parent = \"nope\""));
    assert!(Design::from_toml(&toml).unwrap_err().len() >= 2);
}
