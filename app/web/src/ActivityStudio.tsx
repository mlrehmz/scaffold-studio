import { useEffect, useMemo, useState } from "react";
import type { ActivityDiagram, ActivityNodeKind } from "../../server/src/types";
import { api } from "./api";
import { buildActivityGraph } from "./activityGraph";
import { DiagramCanvas } from "./DiagramCanvas";

const nodeKinds: ActivityNodeKind[] = ["initial", "action", "decision", "merge", "fork", "join", "final"];

function nodeId(label: string, nodes: ActivityDiagram["nodes"]): string {
  const base = label.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "") || "activity";
  let id = base;
  let suffix = 2;
  while (nodes.some((node) => node.id === id)) id = `${base}_${suffix++}`;
  return id;
}

export function ActivityStudio() {
  const [diagram, setDiagram] = useState<ActivityDiagram | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [positions, setPositions] = useState<Record<string, { x: number; y: number }>>({});
  const [newKind, setNewKind] = useState<ActivityNodeKind>("action");
  const [newLabel, setNewLabel] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [flowLabel, setFlowLabel] = useState("");
  const [markdown, setMarkdown] = useState("");
  const [source, setSource] = useState<"model" | "template" | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    api.activity().then((value) => {
      setDiagram(value);
      setFrom(value.nodes[0]?.id ?? "");
      setTo(value.nodes[1]?.id ?? value.nodes[0]?.id ?? "");
    }).catch((reason) => setError(String(reason)));
  }, []);

  const graph = useMemo(() => diagram ? buildActivityGraph(diagram) : { nodes: [], edges: [] }, [diagram]);
  const activeNode = diagram?.nodes.find((node) => node.id === selected);

  function editNode(id: string, field: "label" | "description", value: string) {
    setDiagram((current) => current && ({
      ...current,
      nodes: current.nodes.map((node) => node.id === id ? { ...node, [field]: value } : node),
    }));
  }

  function addNode() {
    if (!diagram || !newLabel.trim()) return;
    const id = nodeId(newLabel, diagram.nodes);
    const next = { ...diagram, nodes: [...diagram.nodes, { id, kind: newKind, label: newLabel.trim(), description: "" }] };
    setDiagram(next);
    setSelected(id);
    setNewLabel("");
    setError("");
  }

  function addFlow() {
    if (!diagram || !from || !to) return;
    setDiagram({ ...diagram, flows: [...diagram.flows, { from, to, label: flowLabel.trim() }] });
    setFlowLabel("");
    setError("");
  }

  function removeNode(id: string) {
    if (!diagram) return;
    const remaining = diagram.nodes.filter((node) => node.id !== id);
    setDiagram({
      ...diagram,
      nodes: remaining,
      flows: diagram.flows.filter((flow) => flow.from !== id && flow.to !== id),
    });
    setFrom(remaining[0]?.id ?? "");
    setTo(remaining[1]?.id ?? remaining[0]?.id ?? "");
    setSelected(null);
  }

  async function saveAndDraft(draft: boolean) {
    if (!diagram) return;
    setBusy(true);
    setError("");
    try {
      const saved = await api.saveActivity(diagram);
      setDiagram(saved);
      if (draft) {
        const result = await api.activitySpec(saved);
        setMarkdown(result.markdown);
        setSource(result.source);
      }
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : String(reason));
    } finally {
      setBusy(false);
    }
  }

  if (!diagram) return <section className="activity-boot">{error || "Loading activity diagram…"}</section>;

  return (
    <section className="activity-studio">
      <div className="activity-canvas">
        <div className="activity-heading"><strong>{diagram.title}</strong><span>UML activity</span></div>
        <DiagramCanvas
          nodes={graph.nodes}
          edges={graph.edges}
          selected={selected}
          positions={positions}
          onSelect={setSelected}
          onPositionSave={(id, x, y) => setPositions((current) => ({ ...current, [id]: { x, y } }))}
        />
      </div>
      <aside className="activity-panel">
        <label htmlFor="activity-title">Activity name</label>
        <input id="activity-title" value={diagram.title} onChange={(event) => setDiagram({ ...diagram, title: event.target.value })} />

        <section className="activity-form">
          <h2>Add node</h2>
          <select aria-label="Node type" value={newKind} onChange={(event) => setNewKind(event.target.value as ActivityNodeKind)}>
            {nodeKinds.map((kind) => <option key={kind}>{kind}</option>)}
          </select>
          <input aria-label="Node label" placeholder="e.g. Validate cart" value={newLabel} onChange={(event) => setNewLabel(event.target.value)} />
          <button type="button" onClick={addNode} disabled={!newLabel.trim()}>Add node</button>
        </section>

        {activeNode && <section className="activity-form">
          <h2>Edit selected node</h2>
          <label htmlFor="node-label">Label</label>
          <input id="node-label" value={activeNode.label} onChange={(event) => editNode(activeNode.id, "label", event.target.value)} />
          <label htmlFor="node-description">What must it do?</label>
          <textarea id="node-description" value={activeNode.description} onChange={(event) => editNode(activeNode.id, "description", event.target.value)} />
          <button className="quiet" type="button" onClick={() => removeNode(activeNode.id)}>Remove node</button>
        </section>}

        <section className="activity-form">
          <h2>Add control flow</h2>
          <select aria-label="Flow from" value={from} onChange={(event) => setFrom(event.target.value)}>
            {diagram.nodes.map((node) => <option key={node.id} value={node.id}>{node.label}</option>)}
          </select>
          <select aria-label="Flow to" value={to} onChange={(event) => setTo(event.target.value)}>
            {diagram.nodes.map((node) => <option key={node.id} value={node.id}>{node.label}</option>)}
          </select>
          <input aria-label="Branch label" placeholder="Branch, e.g. [valid]" value={flowLabel} onChange={(event) => setFlowLabel(event.target.value)} />
          <button type="button" onClick={addFlow} disabled={!diagram.nodes.length}>Add flow</button>
          {diagram.flows.map((flow, index) => <div className="activity-flow" key={`${flow.from}-${flow.to}-${index}`}>
            <span>{diagram.nodes.find((node) => node.id === flow.from)?.label} → {diagram.nodes.find((node) => node.id === flow.to)?.label}</span>
            <input aria-label={`Flow label ${index + 1}`} value={flow.label} onChange={(event) => setDiagram({ ...diagram, flows: diagram.flows.map((item, itemIndex) => itemIndex === index ? { ...item, label: event.target.value } : item) })} />
            <button className="quiet" type="button" aria-label={`Remove flow ${index + 1}`} onClick={() => setDiagram({ ...diagram, flows: diagram.flows.filter((_, itemIndex) => itemIndex !== index) })}>×</button>
          </div>)}
        </section>

        <div className="row">
          <button type="button" onClick={() => void saveAndDraft(false)} disabled={busy}>Save diagram</button>
          <button type="button" onClick={() => void saveAndDraft(true)} disabled={busy}>Draft Markdown</button>
        </div>
        {error && <p className="error">{error}</p>}
        {markdown && <section className="activity-output">
          <h2>Markdown specification <small>({source === "model" ? "local model" : "validated template"})</small></h2>
          <pre>{markdown}</pre>
        </section>}
      </aside>
    </section>
  );
}
