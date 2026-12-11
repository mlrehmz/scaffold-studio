import { expect, test } from "bun:test";
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createActivityWorkspace } from "./activityWorkspace";

const sample = join(import.meta.dir, "../../../examples/shop/order_activity.json");
function post(body: unknown): Request {
  return new Request("http://localhost/activity", { method: "POST", body: JSON.stringify(body) });
}
function turn(requestId: string, baseRevision: number) {
  return { version: 1, requestId, baseRevision, selectedIds: [], text: "Edit this diagram." };
}

test("applies additions, reviews changes, and rejects stale and duplicate turns", async () => {
  const folder = mkdtempSync(join(tmpdir(), "activity-workspace-"));
  try {
    const legacy = join(folder, "activity.json");
    let operations: object[] = [{ op: "add_node", id: "audit", kind: "action", label: "Audit" }];
    const route = createActivityWorkspace(legacy, sample, true, async (_system, _input, options) => {
      options.reply?.("Proposed");
      return JSON.stringify({ reply: "Proposed edit", operations });
    });
    const added = await route(post(turn("add", 0)), "/chat");
    const events = await added.text();
    expect(events).toContain('{"type":"reply","text":"Proposed"}');
    expect(events).toContain('"addedIds":["audit"]');
    expect((await route(post(turn("add", 1)), "/chat")).status).toBe(422);
    expect((await route(post(turn("stale", 0)), "/chat")).status).toBe(409);
    operations = [{ op: "update_node", id: "audit", label: "Audit order" }];
    const pending = await route(post(turn("edit", 1)), "/chat");
    expect(await pending.text()).toContain('"preview"');
    const approved = await route(post({ requestId: "edit", baseRevision: 1 }), "/approve");
    expect(await approved.json()).toMatchObject({ revision: 2, diagram: { nodes: expect.arrayContaining([expect.objectContaining({ label: "Audit order" })]) } });
    operations = [{ op: "update_node", id: "audit", label: "Discarded label" }];
    const rejected = await route(post(turn("reject", 2)), "/chat");
    expect(await rejected.text()).toContain('"preview"');
    expect((await route(post({ requestId: "reject", baseRevision: 2 }), "/discard")).status).toBe(200);
    expect((await route(post({ requestId: "reject", baseRevision: 2 }), "/approve")).status).toBe(422);
    const reload = createActivityWorkspace(legacy, sample, false);
    expect(await (await reload(new Request("http://localhost/activity"), "")).json()).toMatchObject({ revision: 2 });
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
});

test("persisted edits and deterministic export survive a telemetry write failure", async () => {
  const folder = mkdtempSync(join(tmpdir(), "activity-workspace-"));
  try {
    const legacy = join(folder, "activity.json");
    const route = createActivityWorkspace(legacy, sample, false);
    mkdirSync(`${legacy}.telemetry.jsonl`);
    const draft = { title: "Draft", nodes: [], flows: [] };
    expect((await route(post({ baseRevision: 0, diagram: draft }), "/save")).status).toBe(200);
    expect((await route(post({ baseRevision: 1 }), "/export")).status).toBe(422);
    const workspace = `${legacy}.workspace.json`;
    rmSync(workspace);
    writeFileSync(legacy, JSON.stringify({ title: "Done", nodes: [{ id: "s", kind: "initial", label: "Start" }, { id: "e", kind: "final", label: "End" }], flows: [{ from: "s", to: "e" }] }));
    expect(await (await route(post({ baseRevision: 0 }), "/export")).json()).toMatchObject({ source: "template", markdown: expect.stringContaining("Start → End") });
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
});

test("discard late model edits after an intervening save or cancellation", async () => {
  const folder = mkdtempSync(join(tmpdir(), "activity-workspace-"));
  try {
    let complete: (value: string) => void = () => {};
    const route = createActivityWorkspace(join(folder, "activity.json"), sample, true, () => new Promise((resolve) => { complete = resolve; }));
    const result = JSON.stringify({ reply: "Added", operations: [{ op: "add_node", id: "late", kind: "action", label: "Late" }] });
    const stale = await route(post(turn("stale", 0)), "/chat");
    const saved = await route(post({ baseRevision: 0, diagram: { title: "New draft", nodes: [], flows: [] } }), "/save");
    expect(saved.status).toBe(200);
    complete(result);
    expect(await stale.text()).toContain("The activity changed");

    const cancelled = await route(post(turn("cancelled", 1)), "/chat");
    await cancelled.body?.cancel();
    complete(result);
    await Promise.resolve();
    const current = await (await route(new Request("http://localhost/activity"), "")).json();
    expect(current).toMatchObject({ revision: 1, diagram: { title: "New draft", nodes: [] }, messages: [] });
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
});

test("an interrupted document write leaves the previous revision available", async () => {
  const folder = mkdtempSync(join(tmpdir(), "activity-workspace-"));
  try {
    const legacy = join(folder, "activity.json");
    const route = createActivityWorkspace(legacy, sample, false);
    const draft = { title: "Draft", nodes: [], flows: [] };
    expect((await route(post({ baseRevision: 0, diagram: draft }), "/save")).status).toBe(200);

    const obstruction = `${legacy}.workspace.json.tmp`;
    mkdirSync(obstruction);
    const replacement = { ...draft, title: "Changed draft" };
    const failed = await route(post({ baseRevision: 1, diagram: replacement }), "/save");
    expect(await failed.json()).toMatchObject({ error: expect.stringContaining("Could not save") });

    const beforeRetry = await route(new Request("http://localhost/activity"), "");
    expect(await beforeRetry.json()).toMatchObject({ revision: 1, diagram: draft });
    rmSync(obstruction, { recursive: true });
    const retried = await route(post({ baseRevision: 1, diagram: replacement }), "/save");
    expect(await retried.json()).toMatchObject({ revision: 2, diagram: replacement });
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
});

test("rejects malformed stored workspaces through the Rust draft validator", async () => {
  const folder = mkdtempSync(join(tmpdir(), "activity-workspace-"));
  try {
    const legacy = join(folder, "activity.json");
    const path = `${legacy}.workspace.json`;
    writeFileSync(path, JSON.stringify({ version: 1, revision: 0, diagram: { title: "Broken", nodes: [{ id: "bad id", kind: "action", label: "Bad" }], flows: [] }, messages: [] }));
    const route = createActivityWorkspace(legacy, sample, false);
    const response = await route(new Request("http://localhost/activity"), "");
    expect(response.status).toBe(422);
    expect(await response.json()).toMatchObject({ errorCode: "invalid_snapshot" });
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
});

test("malformed, rejected, and unavailable model responses preserve the saved revision", async () => {
  const cases = [
    { errorCode: "malformed_model_response", infer: async () => "not JSON" },
    { errorCode: "invalid_candidate", infer: async () => JSON.stringify({ reply: "No change", operations: [{ op: "remove_node", id: "missing" }] }) },
    { errorCode: "model_unavailable", infer: async () => { throw new Error("Local model is unavailable. Start LFM3 and retry."); } },
  ];
  for (const [index, item] of cases.entries()) {
    const folder = mkdtempSync(join(tmpdir(), "activity-workspace-"));
    try {
      const legacy = join(folder, "activity.json");
      const route = createActivityWorkspace(legacy, sample, true, item.infer);
      const before = await (await route(new Request("http://localhost/activity"), "")).json();
      const response = await route(post(turn(`case_${index}`, 0)), "/chat");
      const events = await response.text();
      expect(events).toContain(`"errorCode":"${item.errorCode}"`);
      const diagnostics = readFileSync(`${legacy}.telemetry.jsonl`, "utf8");
      expect(diagnostics).toContain(`"requestId":"case_${index}"`);
      expect(diagnostics).not.toContain("Edit this diagram.");
      const after = await (await route(new Request("http://localhost/activity"), "")).json();
      expect(after).toEqual(before);
    } finally {
      rmSync(folder, { recursive: true, force: true });
    }
  }
});

test("reports model timeouts without changing the saved revision", async () => {
  const folder = mkdtempSync(join(tmpdir(), "activity-workspace-"));
  try {
    const legacy = join(folder, "activity.json");
    const route = createActivityWorkspace(legacy, sample, true, async () => {
      throw new DOMException("The operation timed out", "TimeoutError");
    });
    const before = await (await route(new Request("http://localhost/activity"), "")).json();
    const response = await route(post(turn("timeout", 0)), "/chat");
    const events = await response.text();
    expect(events).toContain('"errorCode":"model_unavailable"');
    expect(events).toContain("The local model timed out. Check llama-server and retry.");
    expect(await (await route(new Request("http://localhost/activity"), "")).json()).toEqual(before);
    expect(readFileSync(`${legacy}.telemetry.jsonl`, "utf8")).toContain('"errorCode":"model_unavailable"');
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
});

test("records bounded gesture and usage telemetry without labels", async () => {
  const folder = mkdtempSync(join(tmpdir(), "activity-workspace-"));
  try {
    const legacy = join(folder, "activity.json");
    const route = createActivityWorkspace(legacy, sample, false);
    await route(post({ type: "usage", action: "placement", label: "Private block label" }), "/telemetry");
    await route(post({ type: "gesture", action: "pan", durationMs: 180, p95FrameMs: 17, count: 12 }), "/telemetry");
    await route(post({ type: "gesture", action: "pan", durationMs: 90000, p95FrameMs: 17, count: 12 }), "/telemetry");
    const records = readFileSync(`${legacy}.telemetry.jsonl`, "utf8");
    expect(records).toContain('"stage":"usage","outcome":"placement"');
    expect(records).toContain('"stage":"gesture","outcome":"pan","durationMs":180');
    expect(records).not.toContain("Private block label");
    expect(records).not.toContain("90000");
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
});
