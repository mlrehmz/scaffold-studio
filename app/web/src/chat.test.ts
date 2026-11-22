import { expect, test } from "bun:test";
import type { State } from "../../server/src/types";
import type { EmbeddingInput, HistoryEmbedding } from "./api";
import { sendIntentWithMemory } from "./chat";

const state = (localModelEnabled: boolean): Pick<State, "conversation" | "localModelEnabled"> => ({
  localModelEnabled,
  conversation: [
    { role: "user", content: "I prefer nested modules.", hasEmbedding: false },
    { role: "assistant", content: "I will keep modules nested." },
  ],
});

test("a message reaches the server when local embedding fails", async () => {
  let submitted: { text: string; embedding?: number[]; history?: HistoryEmbedding[] } | undefined;
  const result = await sendIntentWithMemory("hi", state(true), {
    embed: async (_inputs: EmbeddingInput[]) => { throw new Error("model download failed"); },
    intent: async (text, embedding, history) => {
      submitted = { text, embedding, history };
      return "response";
    },
  });

  expect(submitted).toEqual({ text: "hi", embedding: undefined, history: undefined });
  expect(result).toBe("response");
});

test("the rules proposer does not wait for local embeddings", async () => {
  let embedded = false;
  let submitted = false;
  await sendIntentWithMemory("hi", state(false), {
    embed: async () => { embedded = true; return []; },
    intent: async (text) => { submitted = text === "hi"; return "response"; },
  });
  expect(embedded).toBe(false);
  expect(submitted).toBe(true);
});

test("a message includes the query and missing history embeddings when available", async () => {
  let submitted: { text: string; embedding?: number[]; history?: HistoryEmbedding[] } | undefined;
  const queryVector = Array.from({ length: 256 }, () => 1);
  const historyVector = Array.from({ length: 256 }, () => 2);
  const result = await sendIntentWithMemory("build an API module", state(true), {
    embed: async (inputs) => {
      expect(inputs.map((input) => input.kind)).toEqual(["query", "document"]);
      return [queryVector, historyVector];
    },
    intent: async (text, embedding, history) => {
      submitted = { text, embedding, history };
      return "response";
    },
  });

  expect(submitted).toEqual({
    text: "build an API module",
    embedding: queryVector,
    history: [{ index: 0, embedding: historyVector }],
  });
  expect(result).toBe("response");
});
