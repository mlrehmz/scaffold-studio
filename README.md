# Scaffold Studio

**Draw a workflow. Collaborate with a local model. Export an implementation brief.**

Scaffold Studio is a local UML activity editor. Draw a workflow, ask LFM3 to add blocks or suggest changes, and export a Markdown implementation brief for a coding agent. Rust validates every saved graph and model edit.

The broader architecture, scaffolding, and agent-workflow experiments are available in the **Design** and **Process** tabs.

<div align="center">
  <img src="docs/images/conversation-markdown.png" alt="UML activity canvas with a formatted assistant conversation" width="49%">
  <img src="docs/images/export-markdown.png" alt="Rendered Markdown workflow export in the editor" width="49%">
</div>

*Current Activity editor, conversation, and Markdown preview. Both screenshots use fixed browser-regression content; they do not show generated model output.*

[Product](#what-the-workspace-does) · [Architecture](#architecture) · [Quick start](#try-it-locally) · [Code map](#activity-editor-code-map) · [Verification](#validation-and-current-limits)

### The larger vision

This concept illustration shows where the project is heading. One nested, language-neutral design model should describe the software and the coding agent’s workflow, then produce both a project scaffold and linked agent instructions. Dashed proposals remain reviewable; shared rules check changes across the workflow.

![Concept illustration of Scaffold Studio's shared software design model producing an agent workflow, rule checks, and a project scaffold with linked notes](docs/images/scaffold-studio-vision.png)

*Concept illustration of the intended product direction; it is not a screenshot of the current prototype.*

## Why this project exists

Coding agents can produce useful code, but they need context and boundaries. Scaffold Studio makes those boundaries visible and testable:

- A visual design records components, relationships, and architectural rules.
- A proposal previews changes before they affect the design.
- Rust checks proposals against the same rules every time.
- A scaffold and linked notes give implementation work a planned shape.

The goal is not to make the model the architect or the authority. The goal is to give people a clear design surface and give agents a constrained, reviewable path through the work.

## What the workspace does

- Explore a sample software design on a node canvas, inspect relationships, drill into nested boxes, and move boxes around. Canvas positions are saved separately from the design model.
- Use the Scratchpad as a persistent design conversation: review your messages, the assistant's proposal and reasoning summary, and the Rust verdict before accepting or rejecting. The local NanoI1 model receives semantically retrieved prior turns and saved preferences as context. The Activity assistant runs on LFM3.
- Record speech into the Scratchpad, transcribe it locally with Whisper, edit the transcript, and then submit it like typed text. Recording never submits or accepts a proposal by itself.
- Enforce architectural rules in the Rust core, including dependency constraints, cycle checks, member limits, and locked boxes.
- Inspect a derived implementation process, its generated agent notes, lint results, and estimated note-token counts.
- Edit UML activity diagrams on a visual canvas, with activity, decision, merge, fork/join, start, and final nodes plus labeled control flows. Rust validates the structured JSON, and Bun atomically saves its revision locally.
- Draft Markdown implementation guidance from a validated activity diagram with the local model; incomplete or unavailable model output uses the deterministic Rust rendering.
- Generate and type-check a TypeScript scaffold from a design.
- Compare source markers and imports with the design to report drift.
- Replay a neutral JSONL trace to measure which planned notes were read.
- Detect Strategy-pattern smells, expand a pattern into reviewable commands, and convert a hand-authored sketch reading into a proposal.
- Print a CSV score row from compiler, drift, and replay results. This is an evaluation utility; it does not run an agent or claim an experimental result.

The Activity editor uses compact icon tools, a labeled block palette, neutral surfaces, and a dot-grid canvas. Canvas nodes grow to fit long descriptions, and node sizing is shared with the ELK layout input. Node positions stay in React Flow during a drag and save after release, so movement does not wait on a server request each frame. API failures report the route and HTTP status when a server or proxy returns an empty or malformed body. See the [product plan](docs/PRODUCT_PLAN.md) for the browser and performance acceptance checks.

## Architecture

```mermaid
flowchart LR
    Person[Person] -->|design and intent| UI[React canvas]
    UI <--> API[Bun server]
    API -->|local SLM request| Model[NanoI1 CPU or LFM3]
    UI -->|recorded audio| API
    API -->|local CPU transcription| Speech[faster-whisper]
    API -->|proposal JSON| Core[Rust core and CLI]
    Core -->|verdict, scaffold, checks| API
    Core <--> Design[(design.toml)]
    API <--> Local[(.studio state)]
    Core --> Notes[Generated scaffold and agent notes]
```

Rust is the authority for design validity. In the Design workflow, Bun owns HTTP handling, proposal flow, saved conversation context, and server-side undo. In Activity, React owns gestures, selection, camera, local recovery, and session undo; Bun owns the versioned document and request lifecycle; Rust validates every semantic edit. The React app also runs local conversation embeddings in a web worker. It does not reimplement architectural rules.

Neutral sample inputs and regression fixtures are versioned under `examples/` and `core/crates/studio-core/tests/`. Mutable designs, conversation memory, and generated notes stay under the ignored `.studio/` directory. Activity camera and layout state stay in the browser.

### How an Activity edit travels

The Activity editor follows the same trust boundary for hand edits and model proposals:

```mermaid
sequenceDiagram
    actor Person
    participant Browser as React canvas and chat
    participant Server as Bun workspace
    participant Model as Local LFM3 runtime
    participant Core as Rust studio CLI
    participant Disk as Local workspace file

    Person->>Browser: Instruction and selected blocks
    Browser->>Server: Request ID, base revision, instruction
    Server->>Model: Current graph, relevant history, instruction
    loop While the model is generating
        Model-->>Server: Structured response chunks
        Server-->>Browser: Visible reply text
    end
    Server->>Core: Candidate graph and operations
    Core-->>Server: Validated candidate or error
    Server->>Disk: Atomic versioned save
    Server-->>Browser: Result, preview, or actionable error
```

Bun captures the document revision before inference. Reply text can stream while operation data stays buffered; Rust validates the complete candidate before it can change the graph. Additions may commit as one editor action. Changes and removals become a review preview, and approval checks the revision again. A write goes to a temporary file and is renamed into place. Editing allows incomplete drafts; Markdown export requires a complete activity. Canvas layout and undo stay in browser state, separate from the semantic document revision.

| Part | Responsibility | Main tools |
|---|---|---|
| `core/` | Design model, commands, validation, rules, scaffold generation, drift, replay, patterns, sketch conversion | Rust, Cargo |
| `app/server/` | HTTP API, proposal lifecycle, process and note endpoints, saved layout | Bun, TypeScript |
| `app/web/` | Design and activity canvases, process view, chat, and local embeddings | React, React Flow, Vite, Transformers.js |
| `.studio/` | Local working design, process files, notes, layout, and conversation memory | TOML, Markdown, JSON |

### Activity editor code map

Start at the workspace view, then follow the request boundary toward the Rust core. Each module owns one stage of the interaction.

| File | Responsibility |
|---|---|
| [`ActivityWorkspaceView.tsx`](app/web/src/ActivityWorkspaceView.tsx) | Composes the canvas, block palette, inspector, assistant, save, and export controls. |
| [`ActivityCanvas.tsx`](app/web/src/ActivityCanvas.tsx) | Renders UML nodes and directed flows, and handles pointer and keyboard canvas interactions. |
| [`useActivityWorkspace.ts`](app/web/src/useActivityWorkspace.ts) | Owns browser draft recovery, selection, local layout, gesture-level undo, and assistant requests. |
| [`activityClient.ts`](app/web/src/activityClient.ts) | Encodes workspace requests and decodes streamed chat events. |
| [`activityGraph.ts`](app/web/src/activityGraph.ts) · [`activityPlacement.ts`](app/web/src/activityPlacement.ts) | Translate the semantic graph for layout and place model-added nodes without replacing existing positions. |
| [`ActivityAssistant.tsx`](app/web/src/ActivityAssistant.tsx) · [`MarkdownContent.tsx`](app/web/src/MarkdownContent.tsx) | Render the conversation and safe, GitHub-flavored Markdown. |
| [`activityWorkspace.ts`](app/server/src/activityWorkspace.ts) · [`activityTypes.ts`](app/server/src/activityTypes.ts) | Own Bun routes, version checks, document persistence, and the shared wire types. |
| [`activityInference.ts`](app/server/src/activityInference.ts) · [`activitySpec.ts`](app/server/src/activitySpec.ts) | Stream local model output, define command instructions, and draft Markdown with a deterministic fallback. |
| [`activityTelemetry.ts`](app/server/src/activityTelemetry.ts) | Record bounded local timing and outcome events without document or prompt content. |
| [`activity.rs`](core/crates/studio-core/src/activity.rs) · [`activity_edit.rs`](core/crates/studio-core/src/activity_edit.rs) | Define the activity JSON model and validate draft edits and export-ready graphs. |

Activity unit tests live beside the relevant TypeScript modules; Rust validator cases are in `core/crates/studio-core/tests/activity_edit.rs` and `activity_spec.rs`.

## Try it locally

Requirements: Rust/Cargo, [Bun](https://bun.sh), `make`, and `uv` for local inference.

```bash
make setup        # install web and server dependencies
make test         # Rust tests, Bun tests, and TypeScript checks
make model-lfm3   # terminal 1: local LFM3 CPU runtime
make server       # terminal 2: API on http://localhost:3001
make web          # terminal 3: UI on http://localhost:5173
```

Open <http://localhost:5173>. The **Activity** workspace starts with a sample order workflow. Choose a UML block and place it on the canvas, connect handles, and select a block or flow to edit its label. Drag a selected arrow endpoint to reconnect it; its guard stays attached. Save the workflow before closing the editor. The workspace stores the semantic document and chat locally in `.studio/activity.json.workspace.json`; the browser remembers canvas geometry separately.

Open the assistant to ask LFM3 a question or request a diagram edit. Your message appears immediately, and the reply streams as formatted Markdown, including tables, lists, quotes, and code blocks. Enter sends; Shift+Enter inserts a new line. Stop retains the partial reply. Rust validates the complete command batch. The workspace applies valid additions and shows a preview for edits or removals of existing content. **Undo** restores the previous editor action. **Export** checks the saved workflow for completeness and creates a Markdown preview. Download it as `README.md`. If LFM3 is unavailable, export uses the deterministic Rust flow reference.

The **Design** and **Process** tabs retain the prototype workflows. The Design Scratchpad uses its existing NanoI1 setup. Use the [local AI guide](docs/LOCAL_AI.md) for model paths and optional speech transcription. [Product plan](docs/PRODUCT_PLAN.md) · [Interface design](DESIGN.md)

## CLI highlights

The `studio` binary exposes the core workflow directly:

```text
studio check <design.toml>
studio evaluate <design.toml> <proposal.json>
studio scaffold <design.toml> <out_dir>
studio drift <design.toml> <project_dir>
studio replay <process.toml> <notes_dir> <trace.jsonl>
studio score <project_dir> <design.toml> <process.toml> <trace.jsonl>
studio activity <activity.json> <spec.md>
```

Run `studio` without arguments for the full usage text. `studio score` prints one CSV row containing TypeScript compiler errors, design/code drift count, and trace adherence. It does not run an agent or claim an experiment result. `studio activity examples/shop/order_activity.json /tmp/order-spec.md` prints the validated structured diagram as JSON and writes a Markdown specification.

## Validation and current limits

This is an actively developed prototype. Rust owns graph validity; model output is an untrusted proposal. The Activity workspace supports incomplete drafts, atomic saves, revision checks, reviewed updates and removals, and deterministic Markdown export when inference fails.

The verified repository gate includes 71 Rust tests, 29 server tests, 13 web tests, and TypeScript checks. The production web build passes. A current Chromium regression verifies keyboard placement and undo, keyboard Connect, inline guard save/reload, and the assistant open and closed with no page errors. The conversation regression uses a deterministic streaming runtime to check immediate messages, Markdown formatting, interruption, history reload, and export rendering.

On an Intel Core i5-8250U, the current 100-node/150-flow browser profile measured a 16.8 ms p95 frame interval for drag, and 50 ms for pan during LFM3 inference. The 16.7 ms target remains open. The request reached first content in 17.11 seconds and was cancelled after 25.18 seconds. See the [browser verification report](docs/activity-browser-verification.md) for workload, runtime, and dropped-frame counts.

A three-prompt CPU comparison produced three exact edits with schema-constrained LFM3 and zero with NanoI1's native runtime. The sample is small and the runtime constraints differ. See the [protocol and model evaluation](docs/activity-protocol-research.md) for timings, memory, and limitations.

Activity undo is held in the browser session. Saved graph and chat data stay on disk, while layout and draft recovery stay in browser storage. The Design and Process tabs retain earlier architecture and scaffolding experiments. Darija speech accuracy, retrieval quality, touch input, and broader usability are unvalidated; sketch import currently accepts structured readings rather than images. The proposed multi-condition coding-agent experiment has not been run.

## Project map

| Document | What it covers |
|---|---|
| [`DESIGN.md`](DESIGN.md) | Current interface principles, UML symbols, tool states, conversation, and reduced motion. |
| [`docs/PRODUCT_PLAN.md`](docs/PRODUCT_PLAN.md) | Product scope, state ownership, protocol behavior, and release gates. |
| [`docs/canvas-research.md`](docs/canvas-research.md) · [`docs/canvas-prototype-comparison.md`](docs/canvas-prototype-comparison.md) | Interaction references and the comparison that informed the canvas layout. |
| [`docs/canvas-sketches.md`](docs/canvas-sketches.md) | Editable architecture and interaction sketch references. |
| [`docs/LOCAL_AI.md`](docs/LOCAL_AI.md) | Local model setup and runtime boundaries. |
| [`docs/activity-protocol-research.md`](docs/activity-protocol-research.md) | Versioned command protocol, failure cases, CPU model measurements, and limits. |
| [`docs/activity-browser-verification.md`](docs/activity-browser-verification.md) | Browser interactions, screenshots, performance measurements, and reproduction notes. |
