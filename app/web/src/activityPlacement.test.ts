import { expect, test } from "bun:test";
import type { ActivityDiagram } from "../../server/src/types";
import { placeModelNodes } from "./activityPlacement";

const current: ActivityDiagram = {
  title: "Checkout",
  nodes: [
    { id: "fork", kind: "fork", label: "Parallel work", description: "" },
    { id: "join", kind: "join", label: "Complete", description: "" },
  ],
  flows: [{ from: "fork", to: "join", label: "" }],
};

test("places a connected addition between its existing source and target", () => {
  const audit: ActivityDiagram["nodes"][number] = { id: "audit", kind: "action", label: "Audit", description: "" };
  const next = { ...current,
    nodes: [...current.nodes, audit],
    flows: [{ from: "fork", to: "audit", label: "" }, { from: "audit", to: "join", label: "" }],
  };
  const positions = placeModelNodes({
    previous: current, next,
    positions: { fork: { x: 100, y: 20 }, join: { x: 300, y: 280 } },
    selected: "fork", center: { x: 0, y: 0 },
  });
  expect(positions.audit).toEqual({ x: 200, y: 150 });
});

test("places an unconnected addition beside the selected block", () => {
  const note: ActivityDiagram["nodes"][number] = { id: "note", kind: "action", label: "Note", description: "" };
  const next = { ...current, nodes: [...current.nodes, note] };
  const positions = placeModelNodes({
    previous: current, next, positions: { fork: { x: 90, y: 50 } },
    selected: "fork", center: { x: 500, y: 400 },
  });
  expect(positions.note).toEqual({ x: 280, y: 50 });
});
