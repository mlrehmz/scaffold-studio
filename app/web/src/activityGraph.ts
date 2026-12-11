import type { ActivityDiagram } from "../../server/src/types";
import type { GEdge, GNode } from "./graph";

/** Map semantic activity nodes and flows to layout input without storing canvas coordinates in the graph. */
export function buildActivityGraph(diagram: ActivityDiagram): { nodes: GNode[]; edges: GEdge[] } {
  return {
    nodes: diagram.nodes.map((node) => ({
      id: node.id,
      label: node.label,
      layer: node.kind,
      text: node.description,
      shape: node.kind,
      width: node.kind === "initial" || node.kind === "final" ? 92 : node.kind === "decision" || node.kind === "merge" ? 156 : 210,
      ghost: false,
      bad: false,
      locked: false,
    })),
    edges: diagram.flows.map((flow, index) => ({
      id: `${flow.from}|${flow.to}|${index}`,
      from: flow.from,
      to: flow.to,
      kind: flow.label,
      ghost: false,
      bad: false,
    })),
  };
}
