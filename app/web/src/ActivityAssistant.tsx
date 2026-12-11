/** Shows chat messages and streams the reply. The workspace owns each turn. */
import { useEffect, useRef, type FormEvent, type KeyboardEvent } from "react";
import type { Workspace } from "./activityClient";
import { MarkdownContent } from "./MarkdownContent";
import "./activityConversation.css";

interface Props {
  messages: Workspace["messages"];
  progress: string;
  reply: string;
  pendingMessage?: string;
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
  onClose?: () => void;
}

export function ActivityAssistant(props: Props) {
  return <aside className="uml-assistant uml-panel" aria-label="LFM3 assistant">
    <div className="conversation-header">
      <div><h2>Workflow assistant</h2><span>LFM3 · on your device</span></div>
      {props.onClose && <button type="button" className="conversation-close" aria-label="Close assistant"
        title="Close assistant" onClick={props.onClose}>×</button>}
    </div>
    <ConversationLog messages={props.messages} pendingMessage={props.pendingMessage} reply={props.reply} progress={props.progress} />
    {props.review && <ConversationReview review={props.review} busy={props.busy} onApply={props.onApply} onDiscard={props.onDiscard} />}
    <ConversationComposer {...props} />
  </aside>;
}

function ConversationLog(props: Pick<Props, "messages" | "pendingMessage" | "reply" | "progress">) {
  const scroll = useRef<HTMLDivElement>(null);
  const follow = useRef(true);
  useEffect(() => {
    if (follow.current && scroll.current) scroll.current.scrollTop = scroll.current.scrollHeight;
  }, [props.messages, props.pendingMessage, props.reply, props.progress]);
  const empty = !props.messages.length && !props.pendingMessage && !props.reply && !props.progress;
  return <div className="uml-chat-log conversation-log" role="log" aria-label="Conversation" aria-live="polite"
    aria-relevant="additions text" ref={scroll} onScroll={(event) => {
      const element = event.currentTarget;
      follow.current = element.scrollHeight - element.scrollTop - element.clientHeight < 64;
    }}>
    {empty && <div className="conversation-empty">
      <span className="conversation-empty-mark" aria-hidden>◇</span>
      <h3>Build the workflow together</h3>
      <p>Ask a question, describe a step, or explore what should happen next.</p>
      <span>Try “What should happen if payment fails?”</span>
    </div>}
    {props.messages.map((message, index) => <ConversationMessage key={index} role={message.role} text={message.content} />)}
    {props.pendingMessage && <ConversationMessage role="user" text={props.pendingMessage} />}
    {props.reply && <ConversationMessage role="assistant" text={props.reply} streaming={!!props.progress} />}
    {props.progress && <div className="conversation-progress" role="status">
      <span className="conversation-progress-dot" aria-hidden />{props.progress}
    </div>}
  </div>;
}

function ConversationMessage({ role, text, streaming = false }: { role: "user" | "assistant"; text: string; streaming?: boolean }) {
  return <article className={`conversation-message conversation-message-${role}`} aria-label={role === "user" ? "Your message" : "Assistant message"}>
    <span className="conversation-author">{role === "user" ? "You" : "Assistant"}</span>
    <div className="conversation-message-content">
      {role === "assistant" ? <MarkdownContent text={text} /> : text}
      {streaming && <span className="conversation-stream-cursor" aria-hidden />}
    </div>
  </article>;
}

function ConversationReview(props: { review: NonNullable<Props["review"]>; busy: boolean; onApply: () => void; onDiscard: () => void }) {
  return <div className="uml-review conversation-review">
    <p>Review the proposed diagram before applying it.</p>
    {props.review.removed.length > 0 && <p>Removed blocks: {props.review.removed.join(", ")}</p>}
    {props.review.before !== props.review.after && <p>Control flows: {props.review.before} → {props.review.after}</p>}
    <div><button className="uml-primary" disabled={props.busy} onClick={props.onApply}>Apply changes</button>
      <button disabled={props.busy} onClick={props.onDiscard}>Discard preview</button></div>
  </div>;
}

function ConversationComposer(props: Props) {
  function keyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key !== "Enter" || event.shiftKey || event.nativeEvent.isComposing) return;
    event.preventDefault();
    if (!props.locked && props.text.trim()) event.currentTarget.form?.requestSubmit();
  }
  return <form className="conversation-compose" onSubmit={props.onAsk}>
    <label htmlFor="uml-ask">{props.selected ? "Ask about selected block" : "Ask about the workflow"}</label>
    <div className="conversation-input-wrap">
      <textarea id="uml-ask" rows={2} value={props.text} onChange={(event) => props.onText(event.target.value)}
        onKeyDown={keyDown} maxLength={2000} placeholder={props.selected ? "Ask about this block…" : "Describe your workflow…"} />
      {props.progress ? <button type="button" className="conversation-send" onClick={props.onCancel}
        aria-label="Cancel" title="Stop response"><svg viewBox="0 0 20 20" aria-hidden><rect x="5" y="5" width="10" height="10" rx="2" /></svg></button>
        : <button type="submit" className="conversation-send" disabled={props.locked || !props.text.trim()}
          aria-label="Send" title="Send message"><svg viewBox="0 0 20 20" aria-hidden><path d="M10 15V5m-5 5 5-5 5 5" /></svg></button>}
    </div>
    <span className="conversation-compose-hint">Enter to send · Shift + Enter for a new line</span>
  </form>;
}
