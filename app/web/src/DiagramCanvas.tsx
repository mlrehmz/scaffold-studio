import { Background, Controls, ReactFlow, useEdgesState, useNodesState, type Edge, type Node } from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import { useEffect, useMemo, useState } from "react";
import { layout } from "./layout";
import { nodeHeight, nodeWidth } from "./nodeSize";
import type { GEdge, GNode } from "./graph";

const EMPTY_POSITIONS: Record<string, { x: number; y: number }> = {};

interface Props {
  nodes: GNode[];
  edges: GEdge[];
  selected: string | null;
  positions?: Record<string, { x: number; y: number }>;
  onSelect: (id: string | null) => void;
  onOpen?: (id: string) => void;
  onPositionSave?: (id: string, x: number, y: number) => void;
}

export function DiagramCanvas({ nodes: graphNodes, edges: graphEdges, selected, positions = EMPTY_POSITIONS, onSelect, onOpen, onPositionSave }: Props) {
  const shape = useMemo(() => JSON.stringify({
    nodes: graphNodes.map((node) => [node.id, node.shape, nodeWidth(node), nodeHeight(node)]),
    edges: graphEdges.map((edge) => edge.id),
  }), [graphNodes, graphEdges]);
  const [placed, setPlaced] = useState<{ shape: string; positions: Record<string, { x: number; y: number }> } | null>(null);
  const [nodes, setNodes, onNodesChange] = useNodesState<Node>([]);
  const [edges, setEdges] = useEdgesState<Edge>([]);

  useEffect(() => {
    let cancelled = false;
    layout(graphNodes, graphEdges).then((next) => !cancelled && setPlaced({ shape, positions: next }));
    return () => { cancelled = true; };
  }, [shape]);

  useEffect(() => {
    if (!placed || placed.shape !== shape) return;
    setNodes((current) => graphNodes.map((node) => ({
      id: node.id,
      position: positions[node.id] ?? current.find((item) => item.id === node.id)?.position ?? placed.positions[node.id] ?? { x: 0, y: 0 },
      width: nodeWidth(node),
      height: nodeHeight(node),
      selected: node.id === selected,
      className: ["box", node.shape && `activity-${node.shape}`, node.ghost && "ghost", node.bad && "bad", node.locked && "locked"].filter(Boolean).join(" "),
      data: {
        label: (
          <div className="box-body">
            {node.shape === "initial" || node.shape === "final" ? <span className="activity-symbol" aria-label={node.shape} /> : null}
            <strong>{node.label ?? node.id}</strong>
            {node.layer && <span className="layer">{node.layer}</span>}
            {node.text && <p>{node.text}</p>}
          </div>
        ),
      },
    })));
    setEdges(graphEdges.map((edge) => {
      const color = edge.bad ? "var(--danger)" : edge.ghost ? "var(--accent)" : "var(--ink-soft)";
      return {
        id: edge.id,
        source: edge.from,
        target: edge.to,
        label: edge.kind,
        style: { stroke: color, strokeWidth: 2, strokeDasharray: edge.ghost ? "6 5" : undefined },
        labelStyle: { fill: color, fontSize: 12 },
      };
    }));
  }, [shape, placed, graphNodes, graphEdges, positions, selected, setNodes, setEdges]);

  if (!placed || placed.shape !== shape) return null;

  return (
    <ReactFlow
      nodes={nodes}
      edges={edges}
      onNodesChange={onNodesChange}
      onNodeClick={(_, node) => onSelect(node.id)}
      onNodeDoubleClick={onOpen ? (_, node) => onOpen(node.id) : undefined}
      onNodeDragStop={onPositionSave ? (_, node) => onPositionSave(node.id, node.position.x, node.position.y) : undefined}
      onPaneClick={() => onSelect(null)}
      nodesDraggable
      nodesConnectable={false}
      onlyRenderVisibleElements
      fitView
      proOptions={{ hideAttribution: true }}
    >
      <Background gap={24} color="var(--grid)" />
      <Controls showInteractive={false} />
    </ReactFlow>
  );
}
