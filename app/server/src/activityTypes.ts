/** Types shared by the activity server and browser client. */
import type { ActivityDiagram } from "./types";

export interface WorkspaceMessage { role: "user" | "assistant"; content: string }

/** Saved document envelope. The revision tracks semantic diagram changes, not browser layout. */
export interface ActivityWorkspace {
  version: 1;
  revision: number;
  diagram: ActivityDiagram;
  messages: WorkspaceMessage[];
  processed?: string[];
}

/** Allowlisted client diagnostics; this wire type contains no labels, prompts, or message text. */
export type ActivityTelemetryInput =
  | { type: "gesture"; action: "drag" | "pan"; durationMs: number; p95FrameMs: number; count: number }
  | { type: "usage"; action: "placement" | "connection" | "assistant_edit" | "export" };

/** Stable error categories used to report actionable workspace failures to the browser. */
export type ActivityErrorCode =
  | "invalid_snapshot" | "invalid_candidate" | "stale_revision" | "write_failed"
  | "malformed_model_response" | "model_unavailable" | "cancelled" | "activity_failed";
