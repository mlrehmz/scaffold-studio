/** Place only newly added model blocks from validated flows, preserving every existing browser position. */
import type { ActivityDiagram } from "../../server/src/types";
import type { XYPosition } from "@xyflow/react";

interface PlacementInput {
  previous: ActivityDiagram,
  next: ActivityDiagram,
  positions: Record<string, XYPosition>,
  selected: string | null,
  center: XYPosition,
}

export function placeModelNodes(input: PlacementInput): Record<string, XYPosition> {
  const { previous, next, positions: current, selected, center } = input;
  const positions = { ...current };
  const existing = new Set(previous.nodes.map(({ id }) => id));
  const added = next.nodes.filter(({ id }) => !existing.has(id));
  for (let index = 0; index < added.length; index++) {
    const node = added[index];
    const incoming = next.flows.filter(({ to }) => to === node.id).map(({ from }) => from);
    const outgoing = next.flows.filter(({ from }) => from === node.id).map(({ to }) => to);
    const source = incoming.find((id) => positions[id]);
    const target = outgoing.find((id) => positions[id]);
    const anchor = source ?? target ?? (selected && positions[selected] ? selected : "");
    const point = anchor ? positions[anchor] : center;
    const siblings = source ? added.filter((item) => next.flows.some((edge) => edge.from === source && edge.to === item.id)) : [];
    const siblingIndex = siblings.findIndex(({ id }) => id === node.id);
    const horizontal = siblings.length > 1 ? (siblingIndex - (siblings.length - 1) / 2) * 190 : 0;
    positions[node.id] = source && target
      ? { x: (positions[source].x + positions[target].x) / 2, y: (positions[source].y + positions[target].y) / 2 }
      : source ? { x: point.x + horizontal, y: point.y + 130 }
        : target ? { x: point.x, y: point.y - 130 }
          : anchor ? { x: point.x + 190 + index * 28, y: point.y }
            : { x: center.x + index * 28, y: center.y + index * 110 };
  }
  return positions;
}
