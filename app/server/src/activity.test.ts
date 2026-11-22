import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import * as studio from "./studio";

test("the Rust activity seam rejects invalid input and returns validated JSON with Markdown", () => {
  const input = JSON.parse(readFileSync(join(import.meta.dir, "../../../examples/shop/order_activity.json"), "utf8"));

  const result = studio.activity(input);

  expect(result.diagram.title).toBe("Place an order");
  expect(result.diagram.nodes).toHaveLength(6);
  expect(result.markdown).toContain("[invalid]");
  expect(() => studio.activity({ ...input, flows: [{ from: "start", to: "missing", label: "" }] })).toThrow("unknown node");
});
