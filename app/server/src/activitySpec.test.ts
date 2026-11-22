import { afterEach, expect, test } from "bun:test";
import { draftActivitySpec } from "./activitySpec";
import type { ActivityDiagram } from "./types";

const diagram: ActivityDiagram = {
  title: "Checkout",
  nodes: [{ id: "start", kind: "initial", label: "Start", description: "" }],
  flows: [],
};

const originalFetch = globalThis.fetch;
afterEach(() => { globalThis.fetch = originalFetch; });

test("activity generation sends structured JSON with its instructions and returns Markdown", async () => {
  let request: Record<string, unknown> = {};
  globalThis.fetch = Object.assign(async (_input: RequestInfo | URL, init?: RequestInit) => {
    request = JSON.parse(String(init?.body));
    return Response.json({ choices: [{ message: { content: "# Checkout\n\n## Requirements\n- Show the checkout.\n- Start" } }] });
  }, { preconnect: async () => {} });

  const result = await draftActivitySpec(diagram, "# Checkout\n\n- Start", true);

  expect(result).toEqual({ markdown: "# Checkout\n\n## Requirements\n- Show the checkout.\n- Start", source: "model" });
  expect(JSON.stringify(request)).toContain("Create implementation guidance in Markdown");
  const messages = request.messages as { content: string }[];
  expect(JSON.parse(messages[1].content).title).toBe("Checkout");
});

test("invalid model output returns the validated deterministic Markdown", async () => {
  globalThis.fetch = Object.assign(async () => Response.json({ choices: [{ message: { content: "not markdown" } }] }), { preconnect: async () => {} });

  const result = await draftActivitySpec(diagram, "# Checkout\n\n- Start", true);

  expect(result).toEqual({ markdown: "# Checkout\n\n- Start", source: "template" });
});

test("rules mode returns deterministic Markdown without calling the model", async () => {
  let called = false;
  globalThis.fetch = Object.assign(async () => { called = true; throw new Error("unexpected model call"); }, { preconnect: async () => {} });

  const result = await draftActivitySpec(diagram, "# Checkout\n\n- Start", false);

  expect(called).toBe(false);
  expect(result.source).toBe("template");
});
