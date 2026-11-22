# Scaffold Studio

**Design the software. Design the agent’s working context. Keep the rules in code.**

Scaffold Studio is an early-stage visual workbench for turning a software design into an implementation-ready scaffold. A person describes boxes, contracts, and rules; the system prepares a reviewable proposal, checks it with a deterministic Rust gatekeeper, and can generate source files and linked notes for a coding agent.

The project explores a practical question: **can an agent work inside an explicit design and task context, while a small deterministic core stays responsible for deciding whether proposed changes are valid?**

> **Project status: foundation prototype.** The v0 foundation is implemented and locally testable. This is active work, not a finished or production-ready product. The Scratchpad now selects NanoI1-155M-Instruct through a pinned local CPU runtime by default; the existing LFM3 download remains available. Model quality and latency still need measurement. Real sketch recognition, measured experiments, and large-graph performance work remain open.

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

## What the prototype does

- Explore a sample software design on a node canvas, inspect relationships, drill into nested boxes, and move boxes around. Canvas positions are saved separately from the design model.
- Use the Scratchpad as a persistent design conversation: review your messages, the assistant's proposal and reasoning summary, and the Rust verdict before accepting or rejecting. The local NanoI1 model receives semantically retrieved prior turns and saved preferences as context. LFM3 remains installed as an alternate local runtime.
- Record speech into the Scratchpad, transcribe it locally with Whisper, edit the transcript, and then submit it like typed text. Recording never submits or accepts a proposal by itself.
- Enforce architectural rules in the Rust core, including dependency constraints, cycle checks, member limits, and locked boxes.
- Inspect a derived implementation process, its generated agent notes, lint results, and estimated note-token counts.
- Edit UML activity diagrams on a visual canvas, with activity, decision, merge, fork/join, start, and final nodes plus labeled control flows. Rust validates and stores the structured JSON locally.
- Draft Markdown implementation guidance from a validated activity diagram with the local model; incomplete or unavailable model output uses the deterministic Rust rendering.
- Generate and type-check a TypeScript scaffold from a design.
- Compare source markers and imports with the design to report drift.
- Replay a neutral JSONL trace to measure which planned notes were read.
- Detect Strategy-pattern smells, expand a pattern into reviewable commands, and convert a hand-authored sketch reading into a proposal.
- Print a CSV score row from compiler, drift, and replay results. This is an evaluation utility; it does not run an agent or claim an experimental result.

The interface uses a high-contrast Solarized-inspired palette and a drafting-grid canvas. Canvas nodes grow to fit long descriptions, and node sizing is shared with the ELK layout input. Node positions stay in React Flow during a drag and save after release, so movement does not wait on a server request each frame. API failures report the route and HTTP status when a server or proxy returns an empty or malformed body. Browser testing covers prompt review and a small graph; large-graph performance has not been measured.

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

Rust is the authority for design validity. The server owns HTTP handling, proposal flow, saved conversation context, and in-memory undo history. The React app renders server state, collects interactions, and runs local conversation embeddings in a web worker; it does not reimplement architectural rules.

Neutral sample inputs and regression fixtures are versioned under `examples/` and `core/crates/studio-core/tests/`. Mutable designs, layouts, conversation memory, and generated notes stay under the ignored `.studio/` directory.

| Part | Responsibility | Main tools |
|---|---|---|
| `core/` | Design model, commands, validation, rules, scaffold generation, drift, replay, patterns, sketch conversion | Rust, Cargo |
| `app/server/` | HTTP API, proposal lifecycle, process and note endpoints, saved layout | Bun, TypeScript |
| `app/web/` | Design and activity canvases, process view, chat, and local embeddings | React, React Flow, Vite, Transformers.js |
| `.studio/` | Local working design, process files, notes, layout, and conversation memory | TOML, Markdown, JSON |

## Try it locally

Requirements: Rust/Cargo, [Bun](https://bun.sh), `make`, and `uv` for local inference.

```bash
make setup       # install web and server dependencies
make test        # Rust tests, Bun tests, and TypeScript checks
make local-ai-setup # install the CPU model runtime
make model       # start NanoI1; first run downloads its pinned snapshot
make server      # terminal 1: API on http://localhost:3001; keep running
make web         # terminal 2: UI on http://localhost:5173; keep running
```

Open <http://localhost:5173> while both processes are running; Vite forwards `/api` requests to the Bun server on port 3001. The server copies `examples/shop/design.toml` to the ignored `.studio/design.toml` on first run. It may also create derived process notes there. Delete `.studio/` to reset the sample and its local state.

For local text proposals, speech transcription, or both, follow the [local AI guide](docs/LOCAL_AI.md). Run `make model`, `make local-server`, and `make web` in three terminals for NanoI1 on CPU. LFM3 remains on disk and can be selected with `make model-lfm3`. To use the built-in rule-based proposer, set `STUDIO_PROPOSER=rules` when starting the server. Speech transcription requires the Whisper model cache.

In the **Design** view, select a box to inspect it, double-click a box to drill into it, and drag a box to arrange the canvas. In **Scratchpad**, enter a request such as `add payments`, send it for a proposal, and review the commands and verdict. Accept applies a valid proposal; Reject discards it. With the local model enabled, try a request such as `add a refunds service under checkout`. The exact proposal depends on model output.

To check rule enforcement, submit `link web to orders_db`; the sample design’s constraints should reject the forbidden dependency. Undo restores the previous design change while the server remains running. The **Activity** view starts with a sample order workflow. Add or edit nodes, connect them with labeled flows, save the diagram, then draft a Markdown specification. The server asks the configured local model to describe the validated activity; if the response omits diagram details or the model is unavailable, it returns a deterministic template. Diagrams are kept in `.studio/activity.json`. The **Process** view shows derived steps and note lint results. These core workflows are available without enabling speech; voice recording additionally needs a browser microphone permission and the local Whisper setup.

The `.studio/` files are ignored by Git and contain local design, process, notes, layout, and conversation state. Conversation history is capped at 40 messages, including proposal accept/reject feedback. The local proposer is enabled by default; set `STUDIO_PROPOSER=rules` to use the deterministic proposer. Greetings get a direct reply, supported `add` and `link` intents use the fast deterministic path, and empty or malformed model responses fall back to deterministic handling. Other requests go to NanoI1. The first Scratchpad request lazy-loads Google's EmbeddingGemma 2 text encoder (Q4, about 175 MB) in a web worker; the bundled ONNX WebAssembly runtime adds about 23.5 MB before compression. The worker uses WebGPU when it works and falls back to CPU/WASM. It stores normalized 256-dimensional vectors with turns; the server retrieves up to four matching turns and sends them with saved preferences to the selected local text model. If embeddings take more than 15 seconds to start, chat continues with lexical retrieval while the worker keeps loading for a later request. Model files are cached locally; conversation text stays on this machine and is not sent to Hugging Face. Saved preference notes remain user-edited; accepted and rejected proposals provide additional examples. See [the local AI guide](docs/LOCAL_AI.md) for model setup, hardware details, and limits.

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

## Quality and current limits

The repository’s `make test` command runs the Rust suite, server tests and type check, and web tests and type check. NanoI1 is served by a pinned Python/PyTorch CPU adapter using its 155M instruction checkpoint; proposals still pass through the Rust gatekeeper. LFM3 files remain in the existing user model directory and can be run with `make model-lfm3`. The local model's response quality and CPU latency have not yet been benchmarked. A synthetic Arabic audio sample returned text through the transcription path, but its wording was inaccurate; this only verifies the handoff, not transcription quality. These checks are not a broad usability study. Some UI behaviors still need focused browser checks.

This is still a foundation prototype. Undo history lasts only while the server is running. Conversation memory and semantic retrieval are stored locally; retrieval quality, embedding latency, and preference behavior have not been benchmarked with users. NanoI1 used about 1 GB of resident memory on this machine; an earlier oversized structured prompt took over 60 seconds, so post-tuning latency still needs measurement. The first use needs model downloads. Proposal quality and Whisper accuracy for Darija have not been benchmarked. Sketch input is hand-authored rather than image-recognized. The multi-condition agent experiment has not been run. Small-graph dragging and the activity workflow have focused browser checks, but large-graph latency, touch input, and broader usability still need measurement. The app has not had broad user or deployment testing.
