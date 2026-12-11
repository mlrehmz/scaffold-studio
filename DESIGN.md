# Scaffold Studio design

The diagram is the workspace. Keep the surrounding tools quiet, and use one accent for the current tool, selected block, and assistant actions.

## Surfaces and typography

Use a cool, neutral paper canvas with a faint dot grid, dark ink for graph structure, and white panels. Use Inter or the system sans-serif for labels, and monospace for IDs and code blocks. Render Markdown as formatted text, including headings, lists, emphasis, quotes, and tables. Use 4, 8, 12, 16, and 24 px spacing increments. Group related controls in a floating toolbar with a fine border and a restrained shadow. Keep tool names available to both pointer and keyboard users.

## Editor

Use compact SVG tools with accessible names and tooltips for selection, pan, Add block, connect, undo, redo, and arrange. Keep zoom at the canvas corner. The left rail opens contextual properties when a block or flow is selected. The compact left block palette pairs every symbol with its name so decision and merge, and fork and join, are distinguishable. Keep the assistant collapsible. Use direct placement at the pointer, pointer-centered zoom, bound connectors, and distinct actions to fit all content or focus the selection.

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

## Conversation

Show user messages as soon as they are sent. Stream the assistant reply into the current message, and render Markdown as it arrives. Keep interrupted replies visible with a stop or failure note. Scroll the conversation while keeping the composer visible. Follow new output only while the reader is near the bottom. Enter sends; Shift+Enter starts a new line. Keep model commands buffered until Rust has checked the complete batch.
