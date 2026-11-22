import type { GNode } from "./graph";

export const NODE_W = 210;
export const NODE_H = 96;

export function nodeWidth(node: GNode): number {
  return node.width ?? NODE_W;
}

export function nodeHeight(node: GNode): number {
  if (node.shape === "fork" || node.shape === "join") return 18;
  if (node.shape === "initial" || node.shape === "final") return 66;
  const charsPerLine = Math.max(8, Math.floor((nodeWidth(node) - 28) / 6.5));
  const idLines = Math.ceil((node.label ?? node.id).length / charsPerLine);
  const layerLines = node.layer ? Math.ceil(node.layer.length / charsPerLine) : 0;
  const textLines = node.text ? Math.ceil(node.text.length / charsPerLine) : 0;
  const contentHeight = 16 + idLines * 22 + layerLines * 18 + textLines * 18 + (layerLines + textLines) * 3;
  return Math.max(NODE_H, contentHeight);
}
