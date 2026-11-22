import { expect, test } from "bun:test";
import { api } from "./api";

test("empty API error bodies report the route and HTTP status", async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = Object.assign(async () => new Response(null, { status: 502, statusText: "Bad Gateway" }), {
    preconnect: () => {},
  }) as typeof fetch;

  try {
    await expect(api.state()).rejects.toThrow("GET /api/state returned an empty response (HTTP 502)");
  } finally {
    globalThis.fetch = originalFetch;
  }
});
