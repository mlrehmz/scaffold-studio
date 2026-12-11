/** Owns editor state, local recovery, undo, and assistant requests. */
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { useReactFlow, type XYPosition } from "@xyflow/react";
import type { ActivityDiagram, ActivityNodeKind } from "../../server/src/types";
import { activityClient, type Spec, type Workspace } from "./activityClient";
import { kinds, type View } from "./ActivityCanvas";
import { buildActivityGraph } from "./activityGraph";
import { layout } from "./layout";
import { placeModelNodes } from "./activityPlacement";

const viewKey = "scaffold-activity-view-v1";
const draftKey = "scaffold-activity-draft-v1";
const emptyReview = { ids: [], edges: [], removed: [] };
interface Frame { diagram: ActivityDiagram; view: View }

export function useActivityWorkspace() {
  const flow = useReactFlow();
  const [workspace, setWorkspace] = useState<Workspace | null>(null);
  const [draft, setDraft] = useState<ActivityDiagram | null>(null);
  const [view, setView] = useState(readView);
  const latestView = useRef(view);
  latestView.current = view;
  const [undo, setUndo] = useState<Frame[]>([]);
  const [redo, setRedo] = useState<Frame[]>([]);
  const [selected, setSelected] = useState<string | null>(null);
  const [edgeIndex, setEdgeIndex] = useState<number | null>(null);
  const [placing, setPlacing] = useState<ActivityNodeKind | null>(null);
  const [hand, setHand] = useState(false);
  const [connecting, setConnecting] = useState(false);
  const [palette, setPalette] = useState(false);
  const workspaceElement = useRef<HTMLElement | null>(null);
  const [keyboardTarget, setKeyboardTarget] = useState("");
  const [assistant, showAssistant] = useState(false);
  const [text, setText] = useState("");
  const [progress, setProgress] = useState("");
  const [reply, setReply] = useState("");
  const [chatMessages, setChatMessages] = useState<Workspace["messages"]>([]);
  const [preview, setPreview] = useState<{ id: string; diagram: ActivityDiagram } | null>(null);
  const [highlight, setHighlight] = useState<string[]>([]);
  const [spec, setSpec] = useState<Spec | null>(null);
  const [error, setError] = useState("");
  const [confirmNew, setConfirmNew] = useState(false);
  const [busy, setBusy] = useState(false);
  const abort = useRef<AbortController | null>(null);
  const highlightTimer = useRef<number>();
  const dirty = draft !== workspace?.diagram;

  useEffect(() => {
    let active = true;
    activityClient.load().then((state) => {
      if (active) { setWorkspace(state); setDraft(readDraft(state)); setChatMessages(state.messages); }
    }).catch((reason: Error) => { if (active) setError(reason.message); });
    return () => {
      active = false;
      abort.current?.abort();
      window.clearTimeout(highlightTimer.current);
    };
  }, []);

  useEffect(() => {
    try { localStorage.setItem(viewKey, JSON.stringify(view)); }
    catch { setError("Could not save the canvas position."); }
  }, [view]);

  useEffect(() => {
    if (!draft || !workspace) return;
    try {
      if (draft === workspace.diagram) localStorage.removeItem(draftKey);
      else localStorage.setItem(draftKey, JSON.stringify({ revision: workspace.revision, diagram: draft }));
    } catch { setError("Could not keep a local recovery copy. Save the draft before leaving."); }
  }, [draft, workspace]);

  const current = draft ? { diagram: draft, view } : null;
  const activeNode = draft?.nodes.find((node) => node.id === selected);
  const activeEdge = draft && edgeIndex !== null ? draft.flows[edgeIndex] : undefined;
  const visible = preview?.diagram ?? draft;
  const visibleView = useMemo(() => draft && preview ? { ...view, positions: placeModelNodes({ previous: draft,
    next: preview.diagram, positions: view.positions, selected, center: canvasCenter() }) } : view,
  [draft, preview, view, selected]);

  const change = useCallback((next: Frame) => {
    if (!draft) return;
    setUndo((previous) => [...previous.slice(-79), { diagram: draft, view }]);
    setRedo([]);
    setDraft(next.diagram);
    setView(next.view);
  }, [draft, view]);

  const choose = useCallback((id: string | null) => {
    setSelected(id); setEdgeIndex(null); setKeyboardTarget("");
  }, []);
  const chooseEdge = useCallback((index: number) => { setSelected(null); setEdgeIndex(index); }, []);
  const editGuard = useCallback((index: number, label: string) => {
    if (!draft || busy || preview || !draft.flows[index] || draft.flows[index].label === label.trim()) return;
    change({ view, diagram: { ...draft, flows: draft.flows.map((edge, at) =>
      at === index ? { ...edge, label: label.trim() } : edge) } });
  }, [draft, view, change, busy, preview]);
  const cameraChanged = useCallback((camera: NonNullable<View["camera"]>) => {
    setView((previous) => ({ ...previous, camera }));
  }, []);

  const move = useCallback((id: string, point: XYPosition) => {
    if (draft) change({ diagram: draft, view: { ...view, positions: { ...view.positions, [id]: point } } });
  }, [draft, change, view]);

  const place = useCallback((kind: ActivityNodeKind, point: XYPosition) => {
    if (!draft) return;
    const id = "n_" + crypto.randomUUID().replaceAll("-", "_");
    change({ diagram: { ...draft, nodes: [...draft.nodes, { id, kind, label: kinds[kind].label, description: "" }] },
      view: { ...view, positions: { ...view.positions, [id]: point } } });
    setPlacing(null); setPalette(false); setConnecting(false); choose(id);
    void activityClient.telemetry({ type: "usage", action: "placement" });
  }, [draft, change, choose, view]);

  const connect = useCallback((from: string, to: string) => {
    if (!draft || preview || busy) return;
    change({ view, diagram: { ...draft, flows: [...draft.flows, { from, to, label: "" }] } });
    chooseEdge(draft.flows.length);
    void activityClient.telemetry({ type: "usage", action: "connection" });
  }, [draft, preview, busy, change, chooseEdge, view]);

  const reconnect = useCallback((index: number, from: string, to: string) => {
    if (!draft || preview || busy || !draft.flows[index]) return;
    change({ view, diagram: { ...draft, flows: draft.flows.map((edge, at) =>
      at === index ? { ...edge, from, to } : edge) } });
    chooseEdge(index);
  }, [draft, preview, busy, change, chooseEdge, view]);

  const reviewChanges = useMemo(() => draft ? reviewDelta(draft, preview?.diagram) : emptyReview, [draft, preview]);
  const locked = busy || !!preview;
  const staleSpec = spec && workspace && (spec.revision !== workspace.revision || dirty);

  function restore(direction: "undo" | "redo") {
    const source = direction === "undo" ? undo : redo;
    const next = source.at(-1);
    if (!next || !current) return;
    (direction === "undo" ? setUndo : setRedo)(source.slice(0, -1));
    (direction === "undo" ? setRedo : setUndo)((history) => [...history, current]);
    setDraft(next.diagram); setView(next.view); choose(null);
  }

  async function save(state: Workspace, value: ActivityDiagram, requestId?: string) {
    if (value === state.diagram) return state;
    const saved = await activityClient.save(state.revision, value, requestId);
    setWorkspace(saved); setDraft(saved.diagram);
    return saved;
  }

  async function run(action: () => Promise<void>) {
    setBusy(true); setError("");
    try { await action(); }
    catch (reason) { setError(reason instanceof Error ? reason.message : String(reason)); }
    finally { setBusy(false); }
  }

  function indicate(ids: string[]) {
    window.clearTimeout(highlightTimer.current);
    const ordered = [...new Set(ids)];
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setHighlight(ordered); highlightTimer.current = window.setTimeout(() => setHighlight([]), 2200); return;
    }
    let index = 0;
    const moveCursor = () => {
      if (index === ordered.length) { setHighlight([]); return; }
      setHighlight([ordered[index++]]); highlightTimer.current = window.setTimeout(moveCursor, 650);
    };
    moveCursor();
  }

  function ask(event: FormEvent) {
    event.preventDefault();
    if (!workspace || !current || !text.trim()) return;
    const controller = new AbortController();
    abort.current = controller;
    const requestId = crypto.randomUUID();
    const instruction = text.trim();
    let streamedReply = "";
    setChatMessages((messages) => [...messages, { role: "user", content: instruction }]);
    setText(""); setProgress("Waiting for LFM3…"); setReply("");
    void run(async () => {
      try {
        const saved = await save(workspace, current.diagram, requestId);
        const result = await activityClient.chat(saved.revision, requestId, selected ? [selected] : [], instruction, controller.signal,
          (stage) => setProgress(stage === "responding" ? "LFM3 is responding…" : "LFM3 is thinking…"), (value) => { streamedReply = value; setReply(value); });
        if (result.workspace.revision !== saved.revision) {
          setUndo((history) => [...history.slice(-79), { diagram: saved.diagram, view: latestView.current }]); setRedo([]);
        }
        setWorkspace(result.workspace);
        setChatMessages((messages) => [...messages, { role: "assistant", content: result.reply }]);
        const additions = result.addedIds ?? result.workspace.diagram.nodes
          .filter(({ id }) => !saved.diagram.nodes.some((node) => node.id === id)).map(({ id }) => id);
        const positions = placeModelNodes({ previous: saved.diagram, next: result.workspace.diagram,
          positions: latestView.current.positions, selected, center: canvasCenter() });
        setView({ ...latestView.current, positions }); setDraft(result.workspace.diagram);
        if (result.preview) setPreview({ id: requestId, diagram: result.preview });
        indicate(additions.length ? additions : result.focusIds ?? []);
      } catch (reason) {
        const notice = controller.signal.aborted ? "Response stopped." : reason instanceof Error ? reason.message : "The assistant could not finish. Retry your message.";
        setChatMessages((messages) => [...messages, { role: "assistant", content: [streamedReply, `> ${notice}`].filter(Boolean).join("\n\n") }]);
        if (!controller.signal.aborted) throw reason;
      } finally { setProgress(""); setReply(""); abort.current = null; }
    });
  }

  function updateNode(key: "label" | "description", value: string) {
    if (!activeNode || !current || activeNode[key] === value) return;
    change({ ...current, diagram: { ...current.diagram, nodes: current.diagram.nodes.map((node) =>
      node.id === activeNode.id ? { ...node, [key]: value } : node) } });
  }

  function canvasCenter(): XYPosition {
    const bounds = workspaceElement.current?.getBoundingClientRect();
    return bounds ? flow.screenToFlowPosition({ x: bounds.x + bounds.width / 2, y: bounds.y + bounds.height / 2 }) : { x: 320, y: 220 };
  }

  function modelPositions(previous: ActivityDiagram, next: ActivityDiagram) {
    return placeModelNodes({ previous, next, positions: latestView.current.positions, selected, center: canvasCenter() });
  }

  return {
    flow, workspaceElement, workspace, draft, view, current, undo, redo, selected, edgeIndex, activeNode, activeEdge,
    placing, hand, connecting, palette, keyboardTarget, assistant, text, progress, reply, preview, highlight, spec, error,
    confirmNew, busy, dirty, reviewChanges, locked, staleSpec, visible, visibleView,
    setPlacing, setHand, setConnecting, setPalette, setKeyboardTarget, showAssistant, setText, setSpec, setError, setConfirmNew,
    setWorkspace, setDraft, setPreview, change, choose, chooseEdge, editGuard, cameraChanged, move, place,
    connect, reconnect, chatMessages, restore, save, run, ask, indicate, updateNode, canvasCenter, modelPositions,
    latestView: latestView.current, cancelAssistant: () => abort.current?.abort(),
  };
}

function reviewDelta(draft: ActivityDiagram, proposal?: ActivityDiagram) {
  if (!proposal) return { ids: [], edges: [], removed: [] };
  const oldNodes = new Map(draft.nodes.map((node) => [node.id, node]));
  const proposedIds = new Set(proposal.nodes.map(({ id }) => id));
  const ids = proposal.nodes.filter((node) => {
    const before = oldNodes.get(node.id);
    return !before || before.label !== node.label || before.description !== node.description || before.kind !== node.kind;
  }).map(({ id }) => id);
  const oldFlows = new Set(draft.flows.map(({ from, to, label }) => JSON.stringify([from, to, label])));
  const edges = proposal.flows.flatMap(({ from, to, label }, index) => oldFlows.has(JSON.stringify([from, to, label])) ? [] : [index]);
  return { ids, edges, removed: draft.nodes.filter(({ id }) => !proposedIds.has(id)).map(({ label }) => label) };
}

function readDraft(state: Workspace): ActivityDiagram {
  try {
    const saved = JSON.parse(localStorage.getItem(draftKey) ?? "null");
    if (saved?.revision === state.revision && Array.isArray(saved.diagram?.nodes) && Array.isArray(saved.diagram?.flows) &&
        typeof saved.diagram.title === "string") return saved.diagram;
  } catch { /* Keep the saved graph when the recovery copy is broken. */ }
  return state.diagram;
}

function readView(): View {
  try { return JSON.parse(localStorage.getItem(viewKey) ?? "null") ?? { positions: {} }; }
  catch { return { positions: {} }; }
}

export type ActivityWorkspaceModel = ReturnType<typeof useActivityWorkspace>;
