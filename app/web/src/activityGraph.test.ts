import { expect, test } from "bun:test";
import { buildActivityGraph } from "./activityGraph";
import type { ActivityDiagram } from "../../server/src/types";

test("activity nodes keep UML kinds and branch labels in the graph", () => {
  const diagram: ActivityDiagram = {
    title: "Order",
    nodes: [
      { id: "start", kind: "initial", label: "Start", description: "" },
      { id: "valid", kind: "decision", label: "Cart valid?", description: "" },
      { id: "merge", kind: "merge", label: "Continue", description: "" },
      { id: "finish", kind: "final", label: "Finish", description: "" },
    ],
    flows: [{ from: "valid", to: "finish", label: "[valid]" }],
  };

  const graph = buildActivityGraph(diagram);

  expect(graph.nodes.map((node) => [node.id, node.shape])).toEqual([
    ["start", "initial"], ["valid", "decision"], ["merge", "merge"], ["finish", "final"],
  ]);
  expect(graph.nodes[1].width).toBe(156);
  expect(graph.edges[0].kind).toBe("[valid]");
});
