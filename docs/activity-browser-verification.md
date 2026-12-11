# Activity browser verification

Earlier checkout verification used Chromium Headless Shell 156.0.8078.4 on the development laptop (Intel Core i5-8250U, 4 physical cores, 8 logical CPUs). Vite served the activity editor and proxied the real Bun API. Bun invoked the compiled Rust CLI. The test backend used a disposable directory and the installed LFM3 model on loopback. The linked checkout screenshots and older measurements predate the latest palette, toolbar, and inline guard refinements. The final performance refresh below measures the current production build. The current interaction check verifies the palette, Connect tool, and guard save/reload separately.

## Checkout workflow

From an empty workspace, Chromium placed Start, Decision, Fork, two parallel Actions, an error Action, Join, Merge, and End. The verifier exercised pointer placement, keyboard placement and undo, a pointer handle-to-handle connection, accessible selector connections, and guard editing. The real save endpoint persisted nine nodes and ten flows. It retained both guard labels and the parallel branches.

- [Assistant closed](images/activity-assistant-closed.png)
- [Assistant open](images/activity-assistant-open.png)

Two live assistant runs on the completed checkout produced invalid batches. The first included a flow with an empty endpoint, and the second attempted to add a second Start. Rust rejected both, the browser displayed each validation error, and the stored revision did not change. The first run reached first model content in 12.75 seconds and completed in 29.04 seconds. The second took 9.14 seconds and 16.30 seconds, respectively.

With the two-thread runtime, a subsequent production-browser turn added exactly one action, `audit_order`. The cursor appeared on the new block. Rust accepted the command, Bun advanced the saved revision from 10 to 11, and Undo followed by Save and reload restored the nine original nodes. The request took 21.12 seconds to first content and 33.45 seconds total. [Model cursor screenshot](images/activity-model-cursor.png)

## Current interaction regression

On December 11, 2026, Chromium Headless Shell 159.0.8154.6 verified the current editor against a disposable Bun workspace and the real Rust validator. The backend used rules mode to isolate editor input and persistence from inference. The run placed an Action with Enter from the left palette, undid it, activated the toolbar Connect tool with Enter, connected Start to Finish using the inspector keyboard controls, edited `[ready]` in the canvas guard input, and confirmed that the saved guard survived reload. It opened the assistant and reported no page errors.

- [Current assistant closed](images/interaction-assistant-closed.png)
- [Current assistant open](images/interaction-assistant-open.png)

The run passed. It does not reverify live model edits, the model cursor, pointer handle connections, or export. Those earlier checks remain described above.

## Conversation and manual editing refresh

The next interface pass uses compact icon tools, neutral surfaces, a smaller block palette, and a conversation panel with a fixed composer and a scrolling message list. Messages and exports render Markdown through react-markdown and remark-gfm. Raw model HTML is not executed.

The Chromium regression uses a deterministic streaming model double through the real Bun inference adapter. It checks an immediate user message, visible partial reply before completion, headings, emphasis, tables and code blocks, a composer inside the viewport, preserved next-turn text, and a disabled inline guard while a request is pending. It then stops a reply, confirms its partial text remains visible, reloads persisted chat, and verifies formatted export. This checks the interface and protocol handoff; it does not measure LFM3 output quality or latency.

- [Formatted conversation](images/conversation-markdown.png)
- [Formatted export](images/export-markdown.png)

A pointer check sampled eight drag positions: each moved the block and changed the attached arrow path, and the block did not snap back after release. A separate reconnection check drags a selected arrow target to another block, saves through Rust while keeping the guard, and undoes the change in one step. These passing cases do not explain every manual freeze reported by the user; broader gesture coverage remains useful.

For a repeat, use a fresh disposable backend, run `bun experiments/activity-browser/model-double.ts` instead of LFM3 on port 9931, and run `node experiments/activity-browser/conversation.cjs` with the browser variables described below. The model double deliberately emits fixed sample Markdown. Run `node experiments/activity-browser/reconnect.cjs` against a separate disposable workspace because it replaces the graph.

## Canvas performance

The benchmark seeds 100 nodes and 150 flows through the real save endpoint and checks Chromium renders all 100 and 150 at the test camera. Each gesture moves the pointer through 70 positions. The verifier checks actual node movement during drag and camera movement during pan. It records `requestAnimationFrame` intervals and estimates missed 60 Hz frames by rounding each interval to multiples of 16.67 ms. The target is p95 at or below 16.7 ms.

| Runtime | Condition | Gesture | Intervals | p95 | Estimated missed frames |
| --- | --- | --- | ---: | ---: | ---: |
| LFM3, 4 CPU threads, one slot | Idle | Drag | 210 | 16.8 ms | 4 |
| LFM3, 4 CPU threads, one slot | Idle | Pan | 189 | 16.8 ms | 6 |
| LFM3, 4 CPU threads, one slot | Inference pending | Drag | 314 | 33.3 ms | 39 |
| LFM3, 4 CPU threads, one slot | Inference pending | Pan | 253 | 50.0 ms | 93 |

The idle measurements were near one display interval. Both concurrent measurements missed the 16.7 ms target. The assistant request was cancelled after both gestures at 12.69 seconds. The runtime had yet to emit its first content token, so these results measure contention during prompt processing and apply to that phase only.

### CPU affinity probe

The probe pinned the model and its two compute threads to physical cores 0 and 1. It pinned Chromium to the other two physical cores and their sibling threads. A frontend build overlapped the probe, making these samples unsuitable for an isolated comparison with the four-thread baseline.

| Condition | Gesture | Intervals | p95 | Estimated missed frames |
| --- | --- | ---: | ---: | ---: |
| Idle | Drag | 236 | 33.3 ms | 21 |
| Idle | Pan | 207 | 33.3 ms | 20 |
| Inference pending | Drag | 170 | 16.8 ms | 7 |
| Inference pending | Pan | 223 | 50.0 ms | 54 |
| Token decoding | Drag | 255 | 16.8 ms | 38 |
| Token decoding | Pan | 239 | 66.6 ms | 126 |

The two-thread runtime emitted its first content token at 34.03 seconds and accepted cancellation at 46.22 seconds. Pan still missed the frame target during both inference phases.

### Clean two-thread comparison

A later run removed the overlapping build. The model was pinned to physical CPUs 0 and 1 with two inference threads. Chromium was pinned to CPUs 2, 3, 6, and 7. It rendered the same 100 nodes and 150 flows. This isolates the model and browser across the four physical cores on the measured laptop, but remains a host-specific tuning probe.

| Condition | Gesture | Intervals | p95 | Estimated missed frames |
| --- | --- | ---: | ---: | ---: |
| Idle | Drag | 183 | 16.8 ms | 7 |
| Idle | Pan | 169 | 16.7 ms | 2 |
| Inference pending | Drag | 210 | 16.8 ms | 6 |
| Inference pending | Pan | 208 | 33.3 ms | 20 |
| Token decoding | Drag | 219 | 16.8 ms | 9 |
| Token decoding | Pan | 196 | 33.4 ms | 39 |

The two-thread layout brought drag to one frame during inference. Pan remained at two frames per p95 sample during both inference phases, so the 16.7 ms release target is still unmet. First content took 25.54 seconds. The request was cancelled after 34.11 seconds. This is a tuning result, not evidence that the default four-thread command meets the target.

### Final UI refresh

The approved localhost run used Chromium Headless Shell 159.0.8154.6, the production Vite build, a 1440×1000 viewport, the default four-thread/one-slot LFM3 server, and the 100-node/150-flow fixture. The browser confirmed that all nodes and flows rendered. The newest [browser capture](images/activity-performance-100-node.png) shows the assistant open with the stress fixture.

| Condition | Gesture | Intervals | p95 | Estimated missed frames |
| --- | --- | ---: | ---: | ---: |
| Idle | Drag | 146 | 16.8 ms | 1 |
| Idle | Pan | 140 | 16.8 ms | 2 |
| Inference pending | Drag | 196 | 16.8 ms | 8 |
| Inference pending | Pan | 162 | 50.0 ms | 74 |
| Token decoding | Drag | 179 | 16.8 ms | 2 |
| Token decoding | Pan | 184 | 50.0 ms | 75 |

The run reached first content in 17.11 seconds. It was cancelled after 25.18 seconds, so this run did not measure completed response latency. Drag stayed near one frame, but pan reached three frames per p95 sample while LFM3 generated. The 16.7 ms release target remains unmet. This run did not measure model memory. The earlier model benchmark recorded 1,830 MiB peak resident memory; that was a separate run.

## Reproduce

Start an app backend with a disposable `STUDIO_DESIGN`, then build and serve Vite preview on `127.0.0.1:4173`. Start the installed `make model-lfm3` runtime. Install Playwright Core in the benchmark environment and install its Chromium headless shell. Set `STUDIO_PLAYWRIGHT_CORE` and `STUDIO_BROWSER_EXECUTABLE` when using an existing Playwright install and shell binary, then run the scripts below from the repository root.

```sh
node experiments/activity-browser/interactions.cjs
node experiments/activity-browser/checkout.cjs
node experiments/activity-browser/performance.cjs
```

The scripts replace the graph of whichever test backend Vite proxies to. The disposable directory isolates it from active project state. Use `STUDIO_BROWSER_URL` to target another preview, `STUDIO_PLAYWRIGHT_CORE` to use an existing Playwright Core installation, `STUDIO_BROWSER_EXECUTABLE` to select the Chromium binary, and `STUDIO_BROWSER_EVIDENCE` to select the output directory.
