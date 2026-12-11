/** Shows the activity workspace inside React Flow's coordinate context. */
import { ActivityWorkspaceView } from "./ActivityWorkspaceView";
import { ReactFlowProvider } from "./ActivityCanvas";
import { useActivityWorkspace } from "./useActivityWorkspace";
import "./activityWorkspace.css";

export function ActivityStudio() {
  return <ReactFlowProvider><ActivityWorkspace /></ReactFlowProvider>;
}

function ActivityWorkspace() {
  const model = useActivityWorkspace();
  return <ActivityWorkspaceView model={model} />;
}
