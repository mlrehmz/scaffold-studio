# Scaffold Studio product plan

Scaffold Studio is a local, CPU-only UML activity editor. Draw a workflow, collaborate with a typed LFM3 assistant, and export an implementation brief as Markdown.

## Investigation and review

The lead owns the plan, contracts, integration, and evidence. Before production coding, run design research, an isolated two-layout canvas prototype, and a protocol and CPU inference proof of concept in parallel. Exercise the same gestures in both prototype layouts. Verify the protocol against the real runtime and against malformed and stale replies. Keep prototype code outside the production tree.

Use the research, prototype, and my-software-design-rules skills. Use tldraw to sketch the editor, architecture, and model-to-canvas path as editable shapes. Capture concrete design choices from [Eraser](https://docs.eraser.io/freeform-diagram-format), [Excalidraw](https://github.com/excalidraw/excalidraw), [tldraw](https://tldraw.dev/sdk-features/camera), [dbdiagram](https://docs.dbdiagram.io/basic-editing-experience/), and the Figma and Raycast files in [Awesome DESIGN.md](https://github.com/VoltAgent/awesome-design-md). Record the selected direction in the root `DESIGN.md`.

After the investigations, freeze the first contracts. Assign production slices with explicit file ownership and have an independent reviewer inspect the integrated behavior. Preserve existing test assertions and use the repository's plan, verification, and commit workflow.

## Editor and document

Use React Flow for the canvas, a floating toolbar, a left block palette and inspector, and a collapsible assistant. Support start, action, decision, merge, fork, join, and end blocks with directed, labeled flows. Provide direct and keyboard placement and connections, in-canvas guard editing, zoom to fit and selection, pointer and trackpad navigation, explicit Arrange, and undo.

React owns transient interaction state. Store stable-ID positions and camera separately from graph semantics. Bun owns versioned saved snapshots, revision, and write order. Rust owns validity and applies command batches to candidate snapshots. Accept incomplete drafts for editing. Require a complete graph for export. Migrate the legacy activity JSON as the initial snapshot when the envelope is absent. Persist atomically and retain the working draft after write errors. Keep module entry points easy to find and document ownership and failure semantics with Rust doc comments and JSDoc.

## Collaboration and export

The cascade is request, context assembly, local LFM3 inference, decode, Rust validation, preview or commit, then canvas animation. Start with the installed LFM3 1.7B Q4_K_M GGUF through loopback llama-server, four threads, and one slot. Compare LFM3 and NanoI1 on matching prompts. Use selected nodes, adjacent flows, and bounded recent turns from a local per-document conversation. Favor current graph facts.

Bind each request to a protocol version, request ID, and base revision. Accept answer, clarification, or typed operation batches. Buffer and validate complete command batches before applying them. Apply valid additions and new connections live as one undoable change. Preview updates and deletions for approval. Recheck revision on commit, deduplicate request IDs, and discard stale or cancelled results. Animate the model cursor from validated operations.

Generate Markdown from a complete, saved revision. Include implementation guidance and a deterministic flow reference from Rust. Show template fallback when inference is unavailable or the document exceeds the model context. Mark output stale after a semantic edit and provide a `README.md` download.

## Release evidence

In a browser, build and export a workflow with a decision, merge, fork, and join. Repeat keyboard and pointer operations with the assistant open and closed. Profile a 100-node, 150-flow fixture with LFM3 idle and generating. The 60 Hz target is a p95 frame interval of 16.7 ms. Report actual latency and dropped frames. Test round trips, incomplete and invalid graphs, stale and cancelled responses, retries, undo, reload, write failures, and model outages. Run `make fmt && make test`.

Record bounded local diagnostics for gestures, validation, saves, model first-token and total latency, command outcomes, and usage counts. Correlate model work by request ID. Exclude prompts, labels, transcripts, and document content. Verify editing and export when telemetry cannot write.
