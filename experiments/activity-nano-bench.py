"""Measure NanoI1 on the three compact LFM3 activity cases with its native CPU runtime."""

import json
import resource
import sys
from pathlib import Path
from time import perf_counter

import torch

ROOT = Path(__file__).resolve().parents[1]
SNAPSHOT = ROOT / ".studio/protocol-bench-hf/models--KiteFishAI--NanoI1-155M-Instruct/snapshots/feea2d5ec128c5bf874a7f788dfad036fc436318"
CASES = [
    ("Add an unconnected action labeled Audit order with ID audit_order.",
     [{"op": "add_node", "id": "audit_order", "kind": "action", "label": "Audit order"}]),
    ("Add an action labeled Record receipt with ID record_receipt. Connect place_order to record_receipt.",
     [{"op": "add_node", "id": "record_receipt", "kind": "action", "label": "Record receipt"},
      {"op": "add_flow", "from_id": "place_order", "to_id": "record_receipt"}]),
    ("Add a directed flow from show_errors to validate_cart with guard [retry].",
     [{"op": "add_flow", "from_id": "show_errors", "to_id": "validate_cart", "label": "[retry]"}]),
]
SYSTEM = (
    'Return only JSON with an "operations" array. '
    'add_node takes op, id, kind, label; add_flow takes op, from_id, to_id, and optional label. '
    'Never copy existing nodes as operations.'
)


def main():
    snapshot = Path(sys.argv[1]).resolve() if len(sys.argv) > 1 else SNAPSHOT
    sys.path.insert(0, str(snapshot))
    import chat
    from modeling_nanoi1 import from_pretrained

    torch.set_num_threads(4)
    torch.set_num_interop_threads(1)
    model, tokenizer = from_pretrained(str(snapshot), device="cpu", dtype=torch.float32)
    diagram = json.loads((ROOT / "examples/shop/order_activity.json").read_text())
    ids = ", ".join(node["id"] for node in diagram["nodes"])

    with torch.inference_mode():
        for request, expected in CASES:
            messages = [{"role": "system", "content": SYSTEM},
                        {"role": "user", "content": f"Existing node IDs (context only): {ids}.\nUser request: {request}\nReturn only operations to satisfy the user request. Never copy existing nodes as operations."}]
            tokens = chat.prompt_ids(tokenizer, messages)
            first_token = None
            start = perf_counter()

            def observe(_token):
                nonlocal first_token
                if first_token is None:
                    first_token = (perf_counter() - start) * 1000

            result = chat.generate(model, tokens, 130, 0, 0.9, 0, 1.0, chat.stop_ids(tokenizer),
                                   model.config["context_len"], observe)
            total = (perf_counter() - start) * 1000
            output = tokenizer.decode(result).strip()
            try:
                actual = json.loads(output)["operations"]
                exact = actual == expected
            except (ValueError, KeyError, TypeError):
                exact = False
            print(json.dumps({"request": request, "first_token_ms": first_token, "total_ms": total,
                              "peak_rss_kib": resource.getrusage(resource.RUSAGE_SELF).ru_maxrss,
                              "exact": exact, "output": output}), flush=True)


if __name__ == "__main__":
    main()
