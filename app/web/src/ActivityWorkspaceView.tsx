/** Renders the canvas, inspector, assistant, and document actions. */
import { useReactFlow } from "@xyflow/react";
import type { KeyboardEvent } from "react";
import type { ActivityDiagram } from "../../server/src/types";
import { activityClient } from "./activityClient";
import { ActivityAssistant } from "./ActivityAssistant";
import { ActivityCanvas, kinds, type View } from "./ActivityCanvas";
import { ActivityPalette } from "./ActivityPalette";
import { buildActivityGraph } from "./activityGraph";
import { layout } from "./layout";
import type { ActivityWorkspaceModel } from "./useActivityWorkspace";

type ReadyModel = ActivityWorkspaceModel & {
  workspace: NonNullable<ActivityWorkspaceModel["workspace"]>;
  draft: ActivityDiagram;
  current: { diagram: ActivityDiagram; view: View };
};

export function ActivityWorkspaceView({ model }: { model: ActivityWorkspaceModel }) {
  if (!model.workspace || !model.draft || !model.current) return <p className="activity-boot">{model.error || "Loading activity workspace…"}</p>;
  return <LoadedWorkspace model={{ ...model, workspace: model.workspace, draft: model.draft, current: model.current }} />;
}

function LoadedWorkspace({ model }: { model: ReadyModel }) {
  const flow = useReactFlow();
  return <section className="uml-workspace" ref={model.workspaceElement} onKeyDown={(event) => handleWorkspaceKey(event, model)}>
    <ActivityCanvas diagram={model.visible ?? model.draft} view={model.visibleView} selected={model.selected} edgeIndex={model.edgeIndex}
      placing={model.locked ? null : model.placing} hand={model.hand} connecting={model.connecting} pending={!!model.preview} connectDisabled={model.locked}
      previewIds={model.reviewChanges.ids} previewEdges={model.reviewChanges.edges} highlight={model.highlight}
      onPlace={model.place} onSelect={model.choose} onEdge={model.chooseEdge} onConnect={model.connect}
      onEditGuard={model.editGuard} onCamera={model.cameraChanged} onMove={model.move} />
    <ActivityToolbar model={model} flow={flow} />
    <ActivityDock model={model} />
    <ActivityZoom flow={flow} selected={model.selected} />
    <ActivityActions model={model} />
    {model.placing && <div className="uml-placement">Click the canvas to place {kinds[model.placing].label.toLowerCase()}. Esc cancels.</div>}
    {!model.placing && model.connecting && <div className="uml-placement">Drag from a block handle to connect. Esc exits.</div>}
    {model.assistant && <AssistantPanel model={model} />}
    {model.spec && <ActivityExport model={model} />}
    {model.error && <div role="alert" className="uml-error uml-panel">{model.error} <button onClick={() => model.setError("")}>Dismiss</button></div>}
  </section>;
}

function ActivityToolbar({ model, flow }: { model: ReadyModel; flow: ReturnType<typeof useReactFlow> }) {
  return <div className="uml-toolbar" role="toolbar" aria-label="Activity tools">
    <button aria-pressed={!model.hand && !model.connecting} onClick={() => { model.setHand(false); model.setConnecting(false); model.setPlacing(null); model.setPalette(false); }}>Select</button>
    <button aria-pressed={model.hand} onClick={() => { model.setHand(true); model.setConnecting(false); model.setPlacing(null); model.setPalette(false); }}>Hand</button>
    <button aria-pressed={model.connecting} onClick={() => { model.setHand(false); model.setConnecting(!model.connecting); model.setPlacing(null); model.setPalette(false); }}>Connect</button>
    <button aria-pressed={model.palette} disabled={model.locked} onClick={() => model.setPalette(!model.palette)}>＋ Add block</button>
    <button disabled={model.locked || !model.undo.length} onClick={() => model.restore("undo")}>Undo</button>
    <button disabled={model.locked || !model.redo.length} onClick={() => model.restore("redo")}>Redo</button>
    <button disabled={model.locked} onClick={() => void model.run(async () => {
      const graph = buildActivityGraph(model.current.diagram);
      const positions = await layout(graph.nodes, graph.edges);
      model.change({ ...model.current, view: { ...model.view, positions } });
      window.requestAnimationFrame(() => void flow.fitView({ padding: 0.22 }));
    })}>Arrange</button>
  </div>;
}

function ActivityDock({ model }: { model: ReadyModel }) {
  return <div className="uml-left-dock">
    <ActivityTitle model={model} />
    <ActivityPalette placing={model.placing} disabled={model.locked} active={model.palette}
      onSelect={(kind) => { model.setPlacing(kind); model.setHand(false); model.setConnecting(false); model.setPalette(false); }} onPlace={model.place} />
    <ActivityInspector model={model} />
  </div>;
}

function ActivityTitle({ model }: { model: ReadyModel }) {
  return <div className="uml-title uml-panel">
    <div className="uml-title-caption">UML activity <button disabled={model.locked}
      onClick={() => model.setConfirmNew(!model.confirmNew)}>New</button></div>
    {model.confirmNew && <div className="uml-new" role="group" aria-label="New activity">
      <p>Start a blank draft? Undo restores this diagram until the editor closes.</p>
      <button onClick={() => {
        model.change({ diagram: { title: "Untitled activity", nodes: [], flows: [] }, view: { positions: {}, camera: model.view.camera } });
        model.choose(null); model.setConfirmNew(false);
      }}>Start blank</button>
      <button onClick={() => model.setConfirmNew(false)}>Cancel</button>
    </div>}
    <input aria-label="Activity name" key={model.draft.title} defaultValue={model.draft.title} disabled={model.locked}
      onBlur={(event) => {
        const title = event.target.value.trim();
        if (title && title !== model.current.diagram.title) model.change({ ...model.current, diagram: { ...model.current.diagram, title } });
        else event.target.value = model.current.diagram.title;
      }} />
    <span>{model.dirty ? "Unsaved draft" : `Saved · revision ${model.workspace.revision}`}</span>
  </div>;
}

function ActivityInspector({ model }: { model: ReadyModel }) {
  if ((!model.activeNode && !model.activeEdge) || model.preview) return null;
  return <aside className="uml-inspector uml-panel" aria-label="Selection properties">
    {model.activeNode && <>
      <h2>{kinds[model.activeNode.kind].label}</h2>
      <label>Label<input key={model.activeNode.id + model.activeNode.label} defaultValue={model.activeNode.label} disabled={model.locked}
        onBlur={(event) => model.updateNode("label", event.target.value)} /></label>
      <label>Description<textarea key={model.activeNode.id + model.activeNode.description} defaultValue={model.activeNode.description}
        disabled={model.locked} onBlur={(event) => model.updateNode("description", event.target.value)} /></label>
      <label>Connect to<select value={model.keyboardTarget} disabled={model.locked}
        onChange={(event) => model.setKeyboardTarget(event.target.value)}>
        <option value="">Choose a block</option>
        {model.draft.nodes.filter((node) => node.id !== model.activeNode?.id)
          .map((node) => <option key={node.id} value={node.id}>{node.label}</option>)}
      </select></label>
      <button disabled={model.locked || !model.keyboardTarget} onClick={() => connectSelected(model)}>Connect</button>
      <button disabled={model.locked} onClick={() => removeNode(model)}>Remove block</button>
    </>}
    {model.activeEdge && <>
      <h2>Control flow</h2>
      <label>Branch guard<input key={model.edgeIndex + ":" + model.activeEdge.label} defaultValue={model.activeEdge.label} disabled={model.locked}
        onBlur={(event) => model.editGuard(model.edgeIndex ?? -1, event.target.value)} /></label>
      <button disabled={model.locked} onClick={() => removeFlow(model)}>Remove flow</button>
    </>}
  </aside>;
}

function removeNode(model: ReadyModel) {
  const id = model.activeNode?.id;
  if (!id) return;
  model.change({ ...model.current, diagram: { ...model.current.diagram,
    nodes: model.current.diagram.nodes.filter((node) => node.id !== id),
    flows: model.current.diagram.flows.filter((edge) => edge.from !== id && edge.to !== id) } });
  model.choose(null);
}

function connectSelected(model: ReadyModel) {
  const id = model.activeNode?.id;
  if (id && model.keyboardTarget) model.connect(id, model.keyboardTarget);
}

function removeFlow(model: ReadyModel) {
  if (model.edgeIndex === null) return;
  model.change({ ...model.current, diagram: { ...model.current.diagram,
    flows: model.current.diagram.flows.filter((_, index) => index !== model.edgeIndex) } });
  model.choose(null);
}

function ActivityZoom({ flow, selected }: { flow: ReturnType<typeof useReactFlow>; selected: string | null }) {
  return <div className="uml-zoom uml-panel" role="group" aria-label="Canvas zoom">
    <button onClick={() => void flow.zoomOut()} aria-label="Zoom out">−</button>
    <button onClick={() => void flow.fitView({ padding: 0.22 })}>Fit</button>
    <button disabled={!selected} onClick={() => selected && void flow.fitView({ nodes: [{ id: selected }], maxZoom: 1.25 })}>Focus</button>
    <button onClick={() => void flow.zoomIn()} aria-label="Zoom in">＋</button>
  </div>;
}

function ActivityActions({ model }: { model: ReadyModel }) {
  return <div className="uml-actions uml-panel">
    <button disabled={model.locked || !model.dirty} onClick={() => void model.run(async () => { await model.save(model.workspace, model.current.diagram); })}>Save</button>
    <button className="uml-primary" disabled={model.locked} onClick={() => void model.run(async () => {
      const saved = await model.save(model.workspace, model.current.diagram);
      model.setSpec(await activityClient.export(saved.revision));
      void activityClient.telemetry({ type: "usage", action: "export" });
    })}>Export Markdown</button>
    <button aria-expanded={model.assistant} onClick={() => model.showAssistant(!model.assistant)}>LFM3</button>
  </div>;
}

function AssistantPanel({ model }: { model: ReadyModel }) {
  const preview = model.preview;
  return <ActivityAssistant messages={model.workspace.messages} progress={model.progress} reply={model.reply}
    selected={!!model.selected} text={model.text} onText={model.setText} onAsk={model.ask}
    onCancel={model.cancelAssistant} busy={model.busy} locked={model.locked}
    review={preview ? { removed: model.reviewChanges.removed, before: model.draft.flows.length, after: preview.diagram.flows.length } : undefined}
    onApply={() => {
      if (!preview) return;
      void model.run(async () => {
        const saved = await activityClient.approve(model.workspace.revision, preview.id);
        model.change({ diagram: saved.diagram, view: { ...model.latestView,
          positions: model.modelPositions(model.draft, saved.diagram) } });
        model.setWorkspace(saved); model.setPreview(null); model.indicate(model.reviewChanges.ids);
      });
    }} onDiscard={() => {
      if (!preview) return;
      void model.run(async () => {
        await activityClient.discard(model.workspace.revision, preview.id); model.setPreview(null);
      });
    }} />;
}

function ActivityExport({ model }: { model: ReadyModel }) {
  const spec = model.spec;
  if (!spec) return null;
  return <aside className="uml-export uml-panel" aria-label="Markdown preview">
    <h2>Markdown preview</h2>
    <p>{spec.source === "model" ? "LFM3 and verified flows" : "Verified template"} · revision {spec.revision}{model.staleSpec && " · stale"}</p>
    <pre>{spec.markdown}</pre>
    <button disabled={!!model.staleSpec} onClick={() => download(spec.markdown)}>Download README.md</button>
    <button onClick={() => model.setSpec(null)}>Close</button>
  </aside>;
}

function handleWorkspaceKey(event: KeyboardEvent<HTMLElement>, model: ReadyModel) {
  if (!(event.target instanceof Element) || event.target.closest("input,textarea,select,[contenteditable]")) return;
  if (event.key === "Escape") { model.setPlacing(null); model.setConnecting(false); model.setPalette(false); model.choose(null); }
  if (event.key === "Enter" || event.key === " ") selectCanvasTarget(event, model);
  if (!model.locked && (event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "z") {
    event.preventDefault(); model.restore(event.shiftKey ? "redo" : "undo");
  }
}

function selectCanvasTarget(event: KeyboardEvent<HTMLElement>, model: ReadyModel) {
  const target = event.target;
  if (!(target instanceof Element)) return;
  const id = target.closest(".react-flow__node")?.getAttribute("data-id");
  const edge = target.closest(".react-flow__edge")?.getAttribute("data-id");
  if (id) model.choose(id);
  if (edge !== null && edge !== undefined) model.chooseEdge(Number(edge));
  if (id || edge !== undefined) event.preventDefault();
}

function download(markdown: string) {
  const url = URL.createObjectURL(new Blob([markdown], { type: "text/markdown" }));
  const link = document.createElement("a");
  link.href = url; link.download = "README.md"; link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
