# Scaffold Studio design

The diagram is the workspace. Keep the surrounding tools quiet, and use one accent for the current tool, selected block, and assistant actions.

## Surfaces and typography

Use a warm paper canvas with a faint dot grid, ink for graph structure, and near-white panels. Use Inter or the system sans-serif for labels, and monospace for IDs and Markdown. Use 4, 8, 12, 16, and 24 px spacing increments. Group related controls in a floating toolbar with a fine border and a restrained shadow. Keep tool names available to both pointer and keyboard users.

## Editor

The top toolbar contains selection, pan, Add block, connect, undo, arrange, and zoom. The left rail opens contextual properties when a block or flow is selected. The Add block menu pairs every symbol with its name so decision and merge, and fork and join, are distinguishable. Keep the assistant collapsible. Use direct placement at the pointer, pointer-centered zoom, bound connectors, and distinct actions to fit all content or focus the selection.

| UML element | Appearance |
| --- | --- |
| Initial | Filled circle |
| Action | Rounded rectangle with label |
| Decision and merge | Diamond with a label or an accessible name |
| Fork and join | Solid bar with a label or an accessible name |
| Final | Ring with filled center |
| Control flow | Directed line with optional selectable guard label |

## Feedback

Show selection with a visible outline. Distinguish live additions and review previews with both shape treatment and text. Use a named LFM3 cursor to show where an accepted operation landed. Keep the viewport under user control. If reduced motion is set, highlight the affected block without cursor travel. Display save and model failures near the relevant action without covering the graph.

The chosen layout combines the contextual inspector from prototype B with the descriptive tool labels from prototype A. See [Canvas interaction research](docs/canvas-research.md) for the interaction references.
