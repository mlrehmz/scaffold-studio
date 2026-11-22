import type { GNode } from "./graph";

export const NODE_W = 210;
export const NODE_H = 96;

export function nodeHeight(node: GNode): number {
  const idLines = Math.ceil(node.id.length / 27);
  const layerLines = node.layer ? Math.ceil(node.layer.length / 30) : 0;
  const textLines = node.text ? Math.ceil(node.text.length / 30) : 0;
  const contentHeight = 16 + idLines * 22 + layerLines * 18 + textLines * 18 + (layerLines + textLines) * 3;
  return Math.max(NODE_H, contentHeight);
}
