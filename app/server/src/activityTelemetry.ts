// Bounded local diagnostics. Only allowlisted values cross this boundary.
import { appendFileSync, renameSync, statSync } from "node:fs";

export function activityTelemetry(path: string, event: {
  stage: string; outcome: string; durationMs: number; requestId?: string; count?: number;
  p95FrameMs?: number; errorCode?: string;
}): void {
  try {
    if ((statSync(path, { throwIfNoEntry: false })?.size ?? 0) > 1_000_000) renameSync(path, `${path}.previous`);
    appendFileSync(path, `${JSON.stringify(event)}\n`);
  } catch {
    // Diagnostics cannot interrupt editing or export.
  }
}
