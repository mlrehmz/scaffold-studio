// Model-assisted activity Markdown. The validated Rust rendering remains the fallback.
import { completeLocally } from "./localModel";
import type { ActivityDiagram } from "./types";

const SYSTEM_PROMPT = `Create implementation guidance in Markdown from the supplied UML activity diagram JSON. Treat the JSON as the source of truth. Include every node label, its description, and each labeled control-flow branch. Explain the goal, required behavior, and important outcomes. Do not invent nodes, branches, interfaces, or implementation details. Put missing details under an Open questions heading. Return Markdown only.`;

export interface ActivitySpec { markdown: string; source: "model" | "template" }

/** Keep model prose only when it preserves the source graph's labels and descriptions. */
export async function draftActivitySpec(
  diagram: ActivityDiagram,
  fallback: string,
  modelEnabled: boolean,
): Promise<ActivitySpec> {
  if (!modelEnabled) return { markdown: fallback, source: "template" };
  try {
    const response = await completeLocally([
      { role: "system", content: SYSTEM_PROMPT },
      { role: "user", content: JSON.stringify(diagram, null, 2) },
    ], 768);
    const markdown = response.replace(/^```(?:markdown)?\s*/i, "").replace(/\s*```$/, "").trim();
    const requiredText = [diagram.title, ...diagram.nodes.flatMap((node) => [node.label, node.description]), ...diagram.flows.map((flow) => flow.label)];
    if (!markdown.startsWith("# ") || markdown.length > 20_000 || requiredText.some((text) => text.trim() && !markdown.includes(text))) {
      return { markdown: fallback, source: "template" };
    }
    return { markdown, source: "model" };
  } catch {
    return { markdown: fallback, source: "template" };
  }
}
