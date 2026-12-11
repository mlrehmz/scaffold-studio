# Canvas and collaboration sketches

The architecture, activity example, reference map, and editor wireframe are available as editable shapes on the [Scaffold Studio tldraw board](https://www.tldraw.com/f/0yuWpseXTVNFKtIKTDM9x). The diagram sources below can also be pasted into tldraw.

## Editor

```mermaid
flowchart TD
    Tools["Floating tools · Select · Pan · Connect · Undo · Arrange"]
    Palette["Left rail · Block palette and selection properties"]
    Canvas["Canvas · UML graph, bound arrows, model cursor"]
    Assistant["Collapsible LFM3 panel · Discuss · Review a change"]
    Export["Markdown preview · Source revision · Download"]
    Tools --> Canvas
    Palette --> Canvas
    Canvas <--> Assistant
    Canvas --> Export
```

```mermaid
flowchart TD
    Start((Start)) --> Cart[Validate cart]
    Cart --> Valid{Cart valid?}
    Valid -->|yes| Fork[Fork]
    Valid -->|no| Error[Show error]
    Fork --> Stock[Reserve stock]
    Fork --> Payment[Authorize payment]
    Stock --> Join[Join]
    Payment --> Join
    Join --> Merge{Merge}
    Error --> Merge
    Merge --> End((End))
```

## Architecture

```mermaid
flowchart TD
    Canvas["Canvas and gesture state"] -->|completed geometry edits| Layout["Local view and layout"]
    Canvas -->|graph edit at base revision| Rust["Rust · Validate draft or apply command batch"]
    Rust -->|validated candidate| Store["Bun · Atomic document and revision"]
    Store -->|saved graph| Canvas
    Store --> Context["Context assembly · Selection, adjacent flows, recent turns"]
    Context --> Model["Local LFM3 on CPU"]
    Model -->|versioned operations| Rust
    Rust -->|approved result| Cursor["Automatic additions or reviewed edits"]
    Cursor -->|animate validated operations| Canvas
    Store -->|export-valid snapshot| Markdown["Model brief and deterministic flow reference"]
```
