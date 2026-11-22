import { expect, test } from "bun:test";
import { nodeHeight } from "./nodeSize";

test("short box labels keep the compact canvas size", () => {
  expect(nodeHeight({ id: "web", layer: "ui", text: "Shows the shop page", ghost: false, bad: false, locked: false })).toBe(96);
});

test("long box descriptions grow the canvas node", () => {
  expect(nodeHeight({
    id: "refunds_service",
    layer: "domain",
    text: "Process refunds for orders placed via checkout, including status updates and payment reversals.",
    ghost: false,
    bad: false,
    locked: false,
  })).toBeGreaterThan(96);
});
