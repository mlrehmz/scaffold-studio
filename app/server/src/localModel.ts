export interface ModelMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

export async function completeLocally(messages: ModelMessage[], maxTokens: number, responseFormat?: unknown): Promise<string> {
  const endpoint = process.env.STUDIO_MODEL_URL ?? "http://127.0.0.1:9931/v1/chat/completions";
  const response = await fetch(endpoint, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      model: "NanoI1-155M-Instruct",
      temperature: 0.1,
      max_tokens: maxTokens,
      reasoning_effort: "none",
      chat_template_kwargs: { enable_thinking: false },
      ...(responseFormat === undefined ? {} : { response_format: responseFormat }),
      messages,
    }),
    signal: AbortSignal.timeout(20_000),
  });
  if (!response.ok) throw new Error(`local model returned HTTP ${response.status}`);
  const body = await response.text();
  if (!body.trim()) throw new Error(`local model returned an empty response (HTTP ${response.status})`);
  let payload: unknown;
  try {
    payload = JSON.parse(body);
  } catch {
    throw new Error(`local model returned invalid JSON (HTTP ${response.status})`);
  }
  if (!isRecord(payload) || !Array.isArray(payload.choices)) throw new Error("local model returned an invalid response");
  const choice = payload.choices[0];
  if (!isRecord(choice) || !isRecord(choice.message) || typeof choice.message.content !== "string") {
    throw new Error("local model returned no text");
  }
  return choice.message.content;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
