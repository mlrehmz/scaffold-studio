/** Wire adapter for the versioned activity workspace; graph validity remains in the Rust core. */
import type { ActivityDiagram } from "../../server/src/types";
import type { ActivityTelemetryInput, ActivityWorkspace } from "../../server/src/activityTypes";
export type { ActivityWorkspace as Workspace } from "../../server/src/activityTypes";

export interface Spec { revision: number; markdown: string; source: "model" | "template" }

type ChatEvent =
  | { type: "progress"; stage: string }
  | { type: "reply"; text: string }
  | { type: "error"; error: string; errorCode?: string }
  | { type: "result"; workspace: ActivityWorkspace; reply: string; preview?: ActivityDiagram; addedIds?: string[]; focusIds?: string[] };

const root = "/api/activity-workspace";

async function request(action: string, body?: object, signal?: AbortSignal) {
  const response = await fetch(root + action, body === undefined ? { signal } : {
    method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body), signal,
  });
  if (!response.ok) {
    const detail = await response.json().catch(() => null);
    throw new Error(detail?.error ?? `Activity request failed (HTTP ${response.status}).`);
  }
  return response;
}

async function json<T>(action: string, body?: object): Promise<T> {
  return (await request(action, body)).json();
}

export const activityClient = {
  load: () => json<ActivityWorkspace>(""),
  save: (baseRevision: number, diagram: ActivityDiagram, requestId?: string) => json<ActivityWorkspace>("/save", { baseRevision, diagram, requestId }),
  approve: (baseRevision: number, requestId: string) => json<ActivityWorkspace>("/approve", { baseRevision, requestId }),
  discard: (baseRevision: number, requestId: string) => json<ActivityWorkspace>("/discard", { baseRevision, requestId }),
  export: (baseRevision: number) => json<Spec>("/export", { baseRevision, requestId: crypto.randomUUID() }),
  telemetry: (event: ActivityTelemetryInput) => request("/telemetry", event).catch(() => undefined),
  async chat(baseRevision: number, requestId: string, selectedIds: string[], text: string, signal: AbortSignal, progress: (stage: string) => void, reply: (text: string) => void) {
    const response = await request("/chat", { version: 1, baseRevision, requestId, selectedIds, text }, signal);
    if (!response.body) throw new Error("No response stream from LFM3.");
    const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
    let pending = "";
    try {
      for (;;) {
        const { done, value } = await reader.read();
        if (done) throw new Error("The assistant stream ended without a result.");
        const lines = (pending + value).split("\n");
        pending = lines.pop() ?? "";
        for (const line of lines) {
          if (!line.trim()) continue;
          const event: ChatEvent = JSON.parse(line);
          if (event.type === "progress") progress(event.stage);
          if (event.type === "reply") reply(event.text);
          if (event.type === "error") throw new Error(event.error);
          if (event.type === "result") return event;
        }
      }
    } finally {
      await reader.cancel().catch(() => undefined);
    }
  },
};
