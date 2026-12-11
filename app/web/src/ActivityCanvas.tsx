/** Renders UML shapes and handles browser-local canvas gestures. */
import {
  Background, BaseEdge, EdgeLabelRenderer, getBezierPath, Handle, MarkerType, Position, ReactFlow, ReactFlowProvider,
  useNodesState, useReactFlow, type Connection, type Edge, type EdgeProps, type Node, type NodeProps,
  type Viewport, type XYPosition,
} from "@xyflow/react";
import { memo, useEffect, useMemo, useRef, type CSSProperties } from "react";
import type { ActivityDiagram, ActivityNode, ActivityNodeKind } from "../../server/src/types";
import { activityClient } from "./activityClient";

export const kinds: Record<ActivityNodeKind, { label: string; mark: string }> = {
  initial: { label: "Start", mark: "●" }, action: { label: "Action", mark: "▢" },
  decision: { label: "Decision", mark: "◇" }, merge: { label: "Merge", mark: "◇" },
  fork: { label: "Fork", mark: "━" }, join: { label: "Join", mark: "━" },
  final: { label: "End", mark: "◉" },
};
export const activityNodeKinds: ActivityNodeKind[] = ["initial", "action", "decision", "merge", "fork", "join", "final"];

export interface View { positions: Record<string, XYPosition>; camera?: Viewport }

interface Props {
  diagram: ActivityDiagram;
  view: View;
  selected: string | null;
  edgeIndex: number | null;
  placing: ActivityNodeKind | null;
  hand: boolean;
  connecting: boolean;
  pending: boolean;
  connectDisabled: boolean;
  previewIds: string[];
  previewEdges: number[];
  highlight: string[];
  onPlace: (kind: ActivityNodeKind, point: XYPosition) => void;
  onSelect: (id: string | null) => void;
  onEdge: (index: number) => void;
  onConnect: (from: string, to: string) => void;
  onReconnect: (index: number, from: string, to: string) => void;
  onEditGuard: (index: number, label: string) => void;
  onMove: (id: string, point: XYPosition) => void;
  onCamera: (camera: Viewport) => void;
}

type Shape = Node<{ item: ActivityNode; highlight: boolean; preview: boolean }, "uml">;
type ActivityEdge = Edge<{ label: string; index: number; preview: boolean; disabled: boolean; onSelect: (index: number) => void; onEdit: (index: number, label: string) => void }, "uml">;

const UmlShape = memo(function UmlShape({ data }: NodeProps<Shape>) {
  const { item, highlight, preview } = data;
  return (
    <div className={`uml-shape uml-${item.kind}${highlight ? " uml-highlight" : ""}${preview ? " uml-suggested" : ""}`} aria-label={`${kinds[item.kind].label}: ${item.label}`}>
      {item.kind !== "initial" && <Handle type="target" position={Position.Top} />}
      <span className="uml-symbol" aria-hidden />
      <strong>{item.label}</strong>
      {highlight && <span className="uml-cursor" aria-label="LFM3 changed this block">↖ LFM3</span>}
      {item.kind !== "final" && <Handle type="source" position={Position.Bottom} />}
    </div>
  );
});
const nodeTypes = { uml: UmlShape };

const ActivityFlowEdge = memo(function ActivityFlowEdge(props: EdgeProps<ActivityEdge>) {
  const [path, labelX, labelY] = getBezierPath(props);
  const label = props.data?.label ?? "";
  const edit = (value: string) => props.data?.onEdit(props.data.index, value);
  const position: CSSProperties = { transform: `translate(-50%, -50%) translate(${labelX}px, ${labelY}px)`, pointerEvents: "all" };
  return <>
    <BaseEdge id={props.id} path={path} markerEnd={props.markerEnd} style={props.style}
      className={props.data?.preview ? "uml-edge-suggested" : undefined} />
    <EdgeLabelRenderer>
      {props.selected ? <input aria-label="Branch guard on canvas" className="uml-edge-label uml-edge-label-edit"
        disabled={props.data?.disabled} key={props.id + label} defaultValue={label} placeholder="Add guard" style={position}
        onClick={(event) => event.stopPropagation()} onBlur={(event) => edit(event.target.value)}
        onKeyDown={(event) => { if (event.key === "Enter") event.currentTarget.blur(); }} />
        : label && <button type="button" className="uml-edge-label" style={position}
          onClick={(event) => { event.stopPropagation(); props.data?.onSelect(props.data.index); }}>
          {label}
        </button>}
    </EdgeLabelRenderer>
  </>;
});
const edgeTypes = { uml: ActivityFlowEdge };
const initialFit = { padding: 0.25, maxZoom: 1 };

/** Keeps chat-only renders out of React Flow. */
export const ActivityCanvas = memo(function ActivityCanvas(props: Props) {
  const flow = useReactFlow<Shape>();
  const projection = useMemo<Shape[]>(() => props.diagram.nodes.map((item, index) => ({
    id: item.id, type: "uml", ariaLabel: item.label,
    position: props.view.positions[item.id] ?? { x: 260 + index % 3 * 190, y: 80 + Math.floor(index / 3) * 140 },
    selected: props.selected === item.id,
    data: { item, highlight: props.highlight.includes(item.id), preview: props.previewIds.includes(item.id) },
  })), [props.diagram.nodes, props.view.positions, props.selected, props.highlight, props.previewIds]);
  const [nodes, setNodes, onNodesChange] = useNodesState<Shape>(projection);
  useEffect(() => setNodes(projection), [projection, setNodes]);
  const edges = useMemo<ActivityEdge[]>(() => props.diagram.flows.map((item, index) => ({
    id: String(index), type: "uml", source: item.from, target: item.to,
    selected: props.edgeIndex === index, data: { label: item.label, index, preview: props.previewEdges.includes(index), disabled: props.connectDisabled, onSelect: props.onEdge, onEdit: props.onEditGuard },
    markerEnd: { type: MarkerType.ArrowClosed, width: 17, height: 17, color: "var(--ink-soft)" },
  })), [props.diagram.flows, props.edgeIndex, props.previewEdges, props.onEdge, props.onEditGuard, props.connectDisabled]);
  const gesture = useFrameSample();

  function connect({ source, target }: Connection) {
    if (source && target) props.onConnect(source, target);
  }

  return (
    <ReactFlow<Shape, ActivityEdge> nodes={nodes} edges={edges} nodeTypes={nodeTypes} edgeTypes={edgeTypes}
      className={props.connecting ? "uml-connecting" : undefined}
      edgesReconnectable={!props.connectDisabled} reconnectRadius={18}
      onReconnect={(edge, connection) => { if (connection.source && connection.target) props.onReconnect(Number(edge.id), connection.source, connection.target); }}
      onNodesChange={onNodesChange} onConnect={connect} onNodeClick={(_, node) => props.onSelect(node.id)}
      onEdgeClick={(_, edge) => props.onEdge(Number(edge.id))}
      onEdgeDoubleClick={(_, edge) => props.onEdge(Number(edge.id))}
      onPaneClick={(event) => props.placing ? props.onPlace(props.placing, flow.screenToFlowPosition({ x: event.clientX, y: event.clientY })) : props.onSelect(null)}
      nodesDraggable={!props.hand && !props.pending} nodesConnectable={!props.hand && !props.connectDisabled}
      onNodeDragStart={() => gesture.start("drag")} onNodeDragStop={(_, node) => { gesture.stop(); props.onMove(node.id, node.position); }}
      onMoveStart={(event) => { if (event) gesture.start("pan"); }} onMoveEnd={(event, camera) => { if (event) gesture.stop(); props.onCamera(camera); }}
      defaultViewport={props.view.camera} fitView={!props.view.camera} fitViewOptions={initialFit} panOnDrag={props.hand ? true : [1, 2]}
      minZoom={0.15} maxZoom={2.5} panOnScroll={props.hand} zoomOnScroll={!props.hand} zoomOnPinch deleteKeyCode={null}
      proOptions={{ hideAttribution: true }}>
      <Background color="var(--grid)" gap={22} size={1} />
    </ReactFlow>
  );
});

export { ReactFlowProvider };

function useFrameSample() {
  const frame = useRef(0);
  const samples = useRef<number[]>([]);
  const last = useRef(0);
  const started = useRef(0);
  const action = useRef<"drag" | "pan">("pan");
  useEffect(() => () => cancelAnimationFrame(frame.current), []);

  function tick(now: number) {
    if (last.current && samples.current.length < 360) samples.current.push(now - last.current);
    last.current = now;
    frame.current = requestAnimationFrame(tick);
  }

  return {
    start(kind: "drag" | "pan") {
      if (frame.current) return;
      samples.current = [];
      last.current = 0;
      started.current = performance.now();
      action.current = kind;
      frame.current = requestAnimationFrame(tick);
    },
    stop() {
      cancelAnimationFrame(frame.current);
      frame.current = 0;
      const sorted = samples.current.sort((a, b) => a - b);
      if (sorted.length) void activityClient.telemetry({
        type: "gesture", action: action.current, durationMs: performance.now() - started.current,
        p95FrameMs: sorted[Math.ceil(sorted.length * 0.95) - 1], count: sorted.length,
      });
    },
  };
}
