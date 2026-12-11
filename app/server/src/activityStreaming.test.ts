import { expect, test } from "bun:test";
import { runActivityModel } from "./activityInference";

test("streams Markdown reply prefixes while keeping operations buffered", async () => {
  const original = globalThis.fetch;
  const chunks = ['{"reply":"**Plan', '**\\n\\n- Check', ' the guard","operations":[]}'];
  const encoder = new TextEncoder();
  globalThis.fetch = Object.assign(async () => new Response(new ReadableStream({
    start(controller) {
      for (const content of chunks) {
        const event = `data: ${JSON.stringify({ choices: [{ delta: { content } }] })}\n\n`;
        controller.enqueue(encoder.encode(event.slice(0, 9)));
        controller.enqueue(encoder.encode(event.slice(9)));
      }
      controller.enqueue(encoder.encode("data: [DONE]\n\n"));
      controller.close();
    },
  })), { preconnect: original.preconnect });
  try {
    const replies: string[] = [];
    let firstTokens = 0;
    const output = await runActivityModel("Discuss", "Explain", {
      signal: new AbortController().signal, commands: true,
      firstToken: () => { firstTokens++; }, reply: value => replies.push(value),
    });
    expect(firstTokens).toBe(1);
    expect(replies).toEqual(["**Plan", "**Plan**\n\n- Check", "**Plan**\n\n- Check the guard"]);
    expect(replies.every(reply => !reply.includes("operations"))).toBe(true);
    expect(JSON.parse(output).operations).toEqual([]);
  } finally { globalThis.fetch = original; }
});
