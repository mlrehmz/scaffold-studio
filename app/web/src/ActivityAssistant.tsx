/** Displays the local model conversation and controls for a pending edit. */
import type { FormEvent } from "react";
import type { Workspace } from "./activityClient";

interface Props {
  messages: Workspace["messages"];
  progress: string;
  reply: string;
  selected: boolean;
  text: string;
  locked: boolean;
  busy: boolean;
  review?: { removed: string[]; before: number; after: number };
  onText: (text: string) => void;
  onAsk: (event: FormEvent) => void;
  onCancel: () => void;
  onApply: () => void;
  onDiscard: () => void;
}

export function ActivityAssistant(props: Props) {
  return (
    <aside className="uml-assistant uml-panel" aria-label="LFM3 assistant">
      <h2>LFM3 assistant</h2>
      <div className="uml-chat-log" role="log">
        {props.messages.map((message, index) => <p key={index}><strong>{message.role === "user" ? "You" : "LFM3"}</strong>{message.content}</p>)}
        {props.reply && <p><strong>LFM3</strong>{props.reply}</p>}
        {props.progress && <p role="status">{props.progress} <button onClick={props.onCancel}>Cancel</button></p>}
      </div>
      {props.review && <div className="uml-review">
        <p role="status">Review the proposed diagram before applying it.</p>
        {props.review.removed.length > 0 && <p>Removed blocks: {props.review.removed.join(", ")}</p>}
        {props.review.before !== props.review.after && <p>Control flows: {props.review.before} → {props.review.after}</p>}
        <button disabled={props.busy} onClick={props.onApply}>Apply changes</button>
        <button disabled={props.busy} onClick={props.onDiscard}>Discard preview</button>
      </div>}
      <form onSubmit={props.onAsk}>
        <label htmlFor="uml-ask">{props.selected ? "Ask about selected block" : "Ask about the workflow"}</label>
        <textarea id="uml-ask" value={props.text} onChange={(event) => props.onText(event.target.value)} maxLength={2000}
          placeholder="Add an audit step after payment…" />
        <button className="uml-primary" type="submit" disabled={props.locked || !props.text.trim()}>Send</button>
      </form>
    </aside>
  );
}
