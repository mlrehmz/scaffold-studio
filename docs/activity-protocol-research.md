# Activity protocol proof of concept

The original proof tested a small version-1 addition batch against the existing order activity fixture. It sent synthetic requests to local LFM3, buffered its output, decoded candidate operations, and passed a candidate graph to the Rust `studio activity` command. The proof stored candidates in temporary directories and made no changes to saved diagrams. Its scratch harness performed operation mapping and revision checks; the production workspace and Rust edit command described below now own those steps.

## Wire exchange and ownership

A workspace chat request uses `selectedIds` and `text`. Bun checks the saved revision, assembles context, and sends an instruction plus relevant diagram facts to LFM3. For example:

```json
{"version":1,"requestId":"example-1","baseRevision":4,"selectedIds":["place_order"],"text":"Connect place_order to a new action called Record receipt."}
```

The model response includes a reply and typed operations. This illustrative response uses the production `from` and `to` field names:

```json
{
  "operations": [
    {"op":"add_node","id":"record_receipt","kind":"action","label":"Record receipt"},
    {"op":"add_flow","from":"place_order","to":"record_receipt","label":""}
  ],
  "reply":"I added Record receipt after place_order."
}
```

Rust owns operation decoding, candidate application, draft validation, export validation, and edit classification. Draft validation permits unfinished workflows; export validation requires a complete workflow. [Activity editing and validation](../core/crates/studio-core/src/activity_edit.rs)

With a single-slot runtime, capture the snapshot before inference and check the revision again before applying operations. A duplicate request ID is rejected, so a response cannot apply twice. A failure before atomic persistence has no durable graph effect. Cursor animation follows validated additions or the explicit review preview; it does not consume model tokens directly. This design reuses Commander's split between versioned model input, validation, and review. [Commander](https://github.com/mlrehmz/commander)

## Failure probes

| Case | Observed result |
| --- | --- |
| Add a new action to the valid fixture | Rust accepted a 7-node candidate |
| Truncated model JSON | JSON decoding failed before invoking Rust |
| Proposal at revision 1 against revision 2 | Scratch orchestration rejected it as stale before invoking Rust |
| New flow referencing an unknown node | Rust rejected the candidate |
| Model returned four duplicate nodes | Rust rejected the full candidate on duplicates and initial node count |

## LFM3 CPU results

Host was an Intel Core i5-8250U. The installed llama.cpp server identified itself as build 1, commit `4783b11`. It reported LFM3-1.7B Q4_K_M, 4096 context, four threads, and one slot. Peak resident set sampled from `VmHWM` was 1,873,560 KiB (1,830 MiB). The client measured first non-empty content from the SSE response and elapsed time through completion. “Exact” means the decoded list of operations matched the independently written expected edit and the candidate passed Rust. The benchmark runs are sequential, at temperature zero, with one request per case.

| Context | Scenario | First content | Total | Exact |
| --- | --- | ---: | ---: | --- |
| Full graph JSON | Add action | 29,776 ms | 344,733 ms | No |
| Full graph JSON | Add action and connection | 9,248 ms | 20,282 ms | No |
| Full graph JSON | Add guarded flow | 9,610 ms | 21,099 ms | No |
| Plain-text node IDs | Add action | 8,885 ms | 12,750 ms | Yes |
| Plain-text node IDs | Add action and connection | 2,197 ms | 9,580 ms | Yes |
| Plain-text node IDs | Add guarded flow | 5,176 ms | 18,006 ms | Yes |

Both prompts used llama.cpp's schema-constrained response format. In the full-graph runs, the model copied the first four existing nodes into its answer and Rust rejected each candidate. The compact prompt listed existing IDs as context, then gave the user's task on its own line and asked for edits only. It also reduced the output cap from 192 to 130 tokens. These observations justify trying compact context in the next implementation slice. They do not isolate the effect of the output cap, establish a cold-start latency target, or measure sustained load. The first full-graph run was substantially slower than the others. The reason for that outlier was not measured. [llama.cpp server protocol](https://github.com/ggml-org/llama.cpp/blob/master/tools/server/README.md) · CPU Inference Lab’s method of measuring first content, completion latency, and process memory

## Reproduce

Start the installed version with `make model-lfm3` and build the Rust CLI with `make build`. The original scratch harness was temporary and is not distributed. The procedure below describes its prompts and checks.

For a minimal repeat without the scratch harness, send a streaming `/v1/chat/completions` request to `http://127.0.0.1:9931` with model `LFM3-1.7B`, temperature 0 and max_tokens 130. Include `chat_template_kwargs: {"enable_thinking":false}`. As system instruction, give the exact fields of `add_node` and `add_flow` and say to return only an object with an `operations` list. In the user message, list the node IDs from [the fixture](../examples/shop/order_activity.json) on the first line as context only. Request one of these edits on the second line.

- Add an unconnected action labeled Audit order with ID `audit_order`.
- Add an action labeled Record receipt with ID `record_receipt`. Connect `place_order` to `record_receipt`.
- Add a directed flow from `show_errors` to `validate_cart` with guard `[retry]`.

For this scratch reproduction, the response schema uses a strict top-level object and an operations array of 1 to 4 tagged items, with a strict object per variant and values limited to known node kinds. Accumulate only content chunks. Decode the complete result, append the requested nodes and flows to a temporary copy of the graph, and run `core/target/debug/studio activity /tmp/candidate.json /tmp/candidate.md`. Before accepting the result, compare expected operation IDs, kinds, flow endpoints, and labels. Sample process memory from `/proc/<pid>/status`. The proof used the local app fixture, so no user data was sent over the loopback endpoint. The production schema allows up to 12 operations and Rust validates the full candidate before any graph change commits.

## Production path smoke test

The integrated Bun workspace accepted a synthetic request to add an unconnected action with ID `audit_order`. The installed CPU LFM3 runtime returned a command batch using the production schema. Bun streamed generating and responding events, Rust accepted the candidate, and the workspace emitted revision 1 with `addedIds: ["audit_order"]`. This used a disposable local workspace. The smoke test establishes the model-to-save path for one addition. The earlier benchmark table remains the evidence for the three matched LFM3 cases.

## Matched NanoI1 comparison

The pinned NanoI1-155M-Instruct CPU model ran the same three compact requests with four threads, greedy decoding, and a 130-token cap. The NanoI1 runner uses its native token callback. Its peak process RSS was 1,303,776 KiB (1,273 MiB).

| Scenario | First generated token | Total | Exact |
| --- | ---: | ---: | --- |
| Add action | 511 ms | 13,908 ms | No |
| Add action and connection | 450 ms | 12,716 ms | No |
| Add guarded flow | 651 ms | 15,111 ms | No |

The first two responses were pseudo-code. The third began a fenced JSON object but was truncated and repeated existing nodes. All three would fail production decoding. LFM3 got three of three in the earlier compact probe with schema-constrained decoding. NanoI1's native runtime has no equivalent grammar constraint, and its in-process first-token measurement excludes HTTP and SSE. These are matched user requests across two runtime configurations, so the results do not isolate model quality or establish a general speed ranking.

Reproduce from the repository root with the cached pinned snapshot. The script also accepts the path of a different local copy of the same snapshot.

```sh
PYTHONDONTWRITEBYTECODE=1 app/local-ai/.venv/bin/python experiments/activity-nano-bench.py
```
