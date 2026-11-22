import type { ConversationMessage, State } from "../../server/src/types";
import type { EmbeddingInput, HistoryEmbedding } from "./api";

interface ChatApi<T> {
  embed(inputs: EmbeddingInput[]): Promise<number[][]>;
  intent(text: string, embedding?: number[], history?: HistoryEmbedding[]): Promise<T>;
}

export async function sendIntentWithMemory<T>(
  text: string,
  state: Pick<State, "conversation" | "localModelEnabled">,
  api: ChatApi<T>,
): Promise<T> {
  if (!state.localModelEnabled) return api.intent(text);

  const history = missingEmbeddings(state.conversation);
  try {
    const vectors = await api.embed([
      { text, kind: "query" },
      ...history.map(({ text }) => ({ text, kind: "document" as const })),
    ]);
    return api.intent(text, vectors[0], history.map((item, index) => ({ index: item.index, embedding: vectors[index + 1] })));
  } catch {
    return api.intent(text);
  }
}

function missingEmbeddings(messages: ConversationMessage[]): { index: number; text: string }[] {
  return messages.flatMap((message, index) => {
    if (message.role !== "user" || message.hasEmbedding) return [];
    const answer = messages[index + 1]?.role === "assistant" ? messages[index + 1].content : "";
    return [{ index, text: `User request: ${message.content}\nAssistant summary: ${answer}` }];
  });
}
