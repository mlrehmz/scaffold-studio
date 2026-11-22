import { useMemo } from "react";
import type { State } from "../../server/src/types";
import { buildGraph } from "./graph";
import { DiagramCanvas } from "./DiagramCanvas";

interface Props {
  state: State;
  selected: string | null;
  onSelect: (id: string | null) => void;
  open: string | null;
  onOpen: (id: string) => void;
  onPositionSave: (id: string, x: number, y: number) => void;
}

export function Canvas({ state, selected, onSelect, open, onOpen, onPositionSave }: Props) {
  const graph = useMemo(() => buildGraph(state, open), [state, open]);
  return (
    <DiagramCanvas
      nodes={graph.nodes}
      edges={graph.edges}
      selected={selected}
      positions={state.layout}
      onSelect={onSelect}
      onOpen={onOpen}
      onPositionSave={onPositionSave}
    />
  );
}
