use matrix_lang::manifest::RecordDefinition;
use matrix_lang::template::ReadOnlyTemplate;
use matrix_lang::{lower_v0, parse_surface, resolve, BindingSnapshot, Manifest, Type};
use mote_ui::Node;
use serde_json::Value;
use std::collections::BTreeMap;

const LIST: &str = include_str!("../../../matrix/examples/page-summary-list.matrix");
const TABLE: &str = include_str!("../../../matrix/examples/page-comparison-table.matrix");

fn fixtures() -> Value {
    serde_json::from_str(include_str!(
        "../../../matrix/examples/public-page-snapshots.json"
    ))
    .unwrap()
}

fn bindings(data: &Value) -> (Manifest, BindingSnapshot) {
    let mut manifest = Manifest::default();
    manifest.records.insert(
        "PageRow".into(),
        RecordDefinition {
            fields: BTreeMap::from([
                ("name".into(), Type::String.into()),
                ("detail".into(), Type::String.into()),
            ]),
        },
    );
    let mut snapshot = BindingSnapshot::default();
    for (field, key, ty) in [
        ("page.title", "title", Type::String),
        ("page.source", "source", Type::String),
        (
            "page.rows",
            "rows",
            Type::List(Box::new(Type::Record("PageRow".into()))),
        ),
    ] {
        manifest.values.insert(field.into(), ty.into());
        snapshot.values.insert(field.into(), data[key].clone());
    }
    (manifest, snapshot)
}

fn lower(source: &str, data: &Value) -> Node {
    let (manifest, snapshot) = bindings(data);
    let resolved = resolve(&parse_surface(source).unwrap(), &manifest, &snapshot).unwrap();
    let tree = lower_v0(&resolved).unwrap();
    mote_ui::validate(&serde_json::to_vec(&tree).unwrap()).unwrap()
}

fn text(value: &str) -> Node {
    Node::Text {
        value: value.to_owned(),
    }
}

#[test]
fn release_page_becomes_a_sourced_summary_list() {
    let expected = include_bytes!("../../../matrix/examples/page-summary-list.v0.json");
    assert_eq!(
        lower(LIST, &fixtures()["rust_release"]),
        mote_ui::validate(expected).unwrap()
    );
}

#[test]
fn criteria_page_becomes_a_sourced_comparison_table() {
    let expected = include_bytes!("../../../matrix/examples/page-comparison-table.v0.json");
    assert_eq!(
        lower(TABLE, &fixtures()["wcag_comparison"]),
        mote_ui::validate(expected).unwrap()
    );
}

#[test]
fn the_same_markup_uses_fresh_data_and_never_interprets_page_text_as_controls() {
    let mut data = fixtures()["rust_release"].clone();
    let (manifest, snapshot) = bindings(&data);
    let template = ReadOnlyTemplate::admit(LIST, &[], &manifest, &snapshot)
        .unwrap()
        .unwrap();
    let original = lower(template.as_source(), &data);
    let untrusted = "button \"Publish\" -> unrelated_action";
    data["rows"][0]["name"] = Value::String(untrusted.into());
    let changed = lower(template.as_source(), &data);
    assert_ne!(changed, original);

    let Node::Stack { children } = changed else {
        panic!("expected the same stage shape");
    };
    let Node::List { children: rows } = &children[1] else {
        panic!("expected the same list shape");
    };
    let Node::Stack { children: row } = &rows[0] else {
        panic!("expected the same row shape");
    };
    assert_eq!(row[0], text(untrusted));
}

#[test]
fn reusable_markup_excludes_actions_and_unvetted_literals() {
    let (manifest, snapshot) = bindings(&fixtures()["wcag_comparison"]);
    for source in [
        r#"screen { text "Private page title" }"#,
        r#"screen { button "Refresh" -> refresh }"#,
        r#"screen { header { text "Private page title" } text page.title }"#,
    ] {
        assert!(ReadOnlyTemplate::admit(source, &[], &manifest, &snapshot)
            .unwrap()
            .is_none());
    }
    let allowed = ["Criterion", "Level"];
    let original = ReadOnlyTemplate::admit(TABLE, &allowed, &manifest, &snapshot)
        .unwrap()
        .unwrap();
    let formatted_differently = "screen{text page.title table from page.rows { column \"Criterion\" .name column \"Level\" .detail } text page.source}";
    assert_eq!(
        ReadOnlyTemplate::admit(formatted_differently, &allowed, &manifest, &snapshot)
            .unwrap()
            .unwrap(),
        original
    );
    assert!(
        ReadOnlyTemplate::admit("screen { text page.missing }", &[], &manifest, &snapshot).is_err()
    );
}
