import { expect, test } from "bun:test";
import { activityPrompt } from "./activityInference";

test("keeps selected IDs first and clips context at record boundaries", () => {
  const nodes = Array.from({ length: 200 }, (_, index) => ({
    id: `node_${index}`, kind: "action" as const, label: `Node ${index}`, description: "x".repeat(500),
  }));
  const prompt = activityPrompt(
    { title: "Large workflow", nodes, flows: [{ from: "node_199", to: "node_2", label: "confirmed" }] },
    ["node_199"], ["ordinary turn", "oversized".repeat(1000)], "Explain this action.",
  );
  const lines = prompt.split("\n");
  const json = (line: string) => JSON.parse(line.slice(line.indexOf("[")).replace(/\.$/, ""));
  expect(json(lines[0]).slice(0, 2)).toEqual(["node_199", "node_2"]);
  expect(json(lines[1])).toEqual(["node_199"]);
  expect(json(lines[2]).map(({ id }: { id: string }) => id)).toEqual(["node_2", "node_199"]);
  expect(json(lines[3])).toHaveLength(1);
  expect(json(lines[4])).toEqual(["ordinary turn"]);
});
