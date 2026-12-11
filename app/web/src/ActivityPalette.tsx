/** Shows the activity blocks that can be placed on the canvas. */
import { useReactFlow } from "@xyflow/react";
import { activityNodeKinds, kinds } from "./ActivityCanvas";
import type { ActivityNodeKind } from "../../server/src/types";

interface Props {
  placing: ActivityNodeKind | null;
  disabled: boolean;
  active: boolean;
  onSelect: (kind: ActivityNodeKind) => void;
  onPlace: (kind: ActivityNodeKind, point: { x: number; y: number }) => void;
}

export function ActivityPalette({ placing, disabled, active, onSelect, onPlace }: Props) {
  const flow = useReactFlow();
  return <aside className="uml-palette uml-panel" data-active={active} aria-label="UML block palette">
    <h2>Blocks</h2>
    {activityNodeKinds.map((kind) => <button key={kind} title={`Place ${kinds[kind].label.toLowerCase()}`} aria-pressed={placing === kind} disabled={disabled}
      onClick={(event) => {
        if (event.detail !== 0) { onSelect(kind); return; }
        const workspace = event.currentTarget.closest(".uml-workspace")?.getBoundingClientRect();
        if (workspace) onPlace(kind, flow.screenToFlowPosition({ x: workspace.x + workspace.width / 2, y: workspace.y + workspace.height / 2 }));
      }}>
      <span aria-hidden>{kinds[kind].mark}</span>{kinds[kind].label}
    </button>)}
  </aside>;
}
