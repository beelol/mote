use crate::ast::{Declaration, DeclarationKind, DisplayOperand, StringLiteral};
use crate::{
    format_surface, lower_v0, lower_v1, parse_surface, resolve, BindingSnapshot, Diagnostic,
    Manifest,
};

#[derive(Clone, Debug, PartialEq, Eq)]
pub struct ReadOnlyTemplate(String);

impl ReadOnlyTemplate {
    /// Admits a candidate's normalized source for reuse. The caller must supply a
    /// host-owned list of static labels and scope any persisted source before reuse.
    pub fn admit(
        source: &str,
        static_labels: &[&str],
        manifest: &Manifest,
        snapshot: &BindingSnapshot,
    ) -> Result<Option<Self>, Vec<Diagnostic>> {
        let parsed = parse_surface(source)?;
        if !only_read_only(&parsed.screen, static_labels) {
            return Ok(None);
        }
        let resolved = resolve(&parsed, manifest, snapshot)?;
        if lower_v0(&resolved).is_err() {
            lower_v1(&resolved)?;
        }
        Ok(Some(Self(format_surface(&parsed))))
    }

    pub fn as_source(&self) -> &str {
        &self.0
    }
}

fn only_read_only(node: &Declaration, static_labels: &[&str]) -> bool {
    use DeclarationKind::*;
    let allowed = |label: &StringLiteral| static_labels.contains(&label.value.as_str());
    let eligible = match &node.kind {
        Screen(container) => container.title.as_ref().is_none_or(allowed),
        Col { .. } | Row { .. } | Header(_) | Footer(_) | Item(_) => true,
        List(collection) | Table(collection) => collection.selection.is_none(),
        Text(DisplayOperand::Reference(_)) => true,
        Text(DisplayOperand::Literal(label)) | Column { label, .. } => allowed(label),
        _ => false,
    };
    eligible
        && node
            .children()
            .iter()
            .all(|child| only_read_only(child, static_labels))
}
