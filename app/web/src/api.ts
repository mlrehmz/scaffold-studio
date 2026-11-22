// Calls to the Bun server. Every call returns the full State; the UI only renders it.
import type { ActivityDiagram, Lint, NoteTokenCount, Process, State } from "../../server/src/types";

export interface ProcessView { process: Process; lints: Lint[]; note_tokens: NoteTokenCount[] }
export interface EmbeddingInput { text: string; kind: "query" | "document" }
export interface HistoryEmbedding { index: number; embedding: number[] }
export interface ActivitySpec { diagram: ActivityDiagram; markdown: string; source: "model" | "template" }

let embeddingWorker: Worker | null = null;
let embeddingRequestId = 0;
const EMBEDDING_TIMEOUT_MS = 15_000;
const embeddingRequests = new Map<number, {
  resolve: (vectors: number[][]) => void;
  reject: (error: Error) => void;
  timeout: ReturnType<typeof setTimeout>;
}>();

function createEmbeddingWorker(): Worker {
  const worker = new Worker(new URL("./embedding.worker.ts", import.meta.url), { type: "module" });
  worker.addEventListener("message", (event: MessageEvent<{ id: number; vectors?: number[][]; error?: string }>) => {
    const request = embeddingRequests.get(event.data.id);
    if (!request) return;
    embeddingRequests.delete(event.data.id);
    clearTimeout(request.timeout);
    if (event.data.error) request.reject(new Error(event.data.error));
    else request.resolve(event.data.vectors ?? []);
  });
  worker.addEventListener("error", (event) => {
    for (const request of embeddingRequests.values()) {
      clearTimeout(request.timeout);
      request.reject(new Error(event.message));
    }
    embeddingRequests.clear();
    worker.terminate();
    embeddingWorker = null;
  });
  return worker;
}

function embed(inputs: EmbeddingInput[]): Promise<number[][]> {
  embeddingWorker ??= createEmbeddingWorker();
  const id = ++embeddingRequestId;
  return new Promise((resolve, reject) => {
    const timeout = setTimeout(() => {
      embeddingRequests.delete(id);
      reject(new Error("local memory model is still loading; continuing without semantic retrieval"));
    }, EMBEDDING_TIMEOUT_MS);
    embeddingRequests.set(id, { resolve, reject, timeout });
    embeddingWorker?.postMessage({ id, inputs });
  });
}

async function call(method: "GET" | "POST", path: string, body?: unknown): Promise<State> {
  const res = await fetch(`/api/${path}`, {
    method,
    headers: { "content-type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return readJson<State>(res, `${method} /api/${path}`);
}

async function readJson<T>(response: Response, route: string): Promise<T> {
  const body = await response.text();
  if (!body.trim()) throw new Error(`${route} returned an empty response (HTTP ${response.status})`);

  let data: unknown;
  try {
    data = JSON.parse(body);
  } catch {
    throw new Error(`${route} returned invalid JSON (HTTP ${response.status})`);
  }

  if (!response.ok) {
    const message = typeof data === "object" && data !== null && !Array.isArray(data) && "error" in data && typeof data.error === "string"
      ? data.error
      : `${route} failed (HTTP ${response.status})`;
    throw new Error(message);
  }
  return data as T;
}

export const api = {
  state: () => call("GET", "state"),
  activity: async (): Promise<ActivityDiagram> => {
    const res = await fetch("/api/activity");
    return readJson<ActivityDiagram>(res, "GET /api/activity");
  },
  saveActivity: async (diagram: ActivityDiagram): Promise<ActivityDiagram> => {
    const res = await fetch("/api/activity", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ diagram }),
    });
    return readJson<ActivityDiagram>(res, "POST /api/activity");
  },
  intent: (text: string, embedding?: number[], historyEmbeddings?: HistoryEmbedding[]) =>
    call("POST", "intent", { text, embedding, historyEmbeddings }),
  embed,
  preferences: (preferences: string) => call("POST", "preferences", { preferences }),
  activitySpec: async (diagram: ActivityDiagram): Promise<ActivitySpec> => {
    const res = await fetch("/api/activity/spec", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ diagram }),
    });
    return readJson<ActivitySpec>(res, "POST /api/activity/spec");
  },
  accept: () => call("POST", "accept"),
  reject: () => call("POST", "reject"),
  undo: () => call("POST", "undo"),
  setLocked: (id: string, locked: boolean) => call("POST", `${locked ? "lock" : "unlock"}/${id}`),
  savePosition: (id: string, x: number, y: number) => call("POST", "layout", { id, x, y }),
  process: async (): Promise<ProcessView> => {
    const res = await fetch("/api/process");
    return readJson<ProcessView>(res, "GET /api/process");
  },
  transcribe: async (audio: Blob): Promise<string> => {
    const form = new FormData();
    form.append("audio", audio, "recording.webm");
    const res = await fetch("/api/transcribe", { method: "POST", body: form });
    const data = await readJson<{ text?: string }>(res, "POST /api/transcribe");
    if (typeof data.text !== "string") throw new Error("speech service returned no transcript");
    return data.text;
  },
};
