import test from "node:test";
import assert from "node:assert/strict";
import { adminValidation } from "../shared/adminValidation.js";

test("page content accepts long rich text", () => {
  const body = "<p>Privacy policy details.</p>".repeat(1000);
  assert.deepEqual(adminValidation("content_blocks", { block_key: "privacy", body }), {});
});

test("page content still requires a section key", () => {
  assert.ok(adminValidation("content_blocks", { body: "Policy" }).block_key);
});

test("other records retain their existing text validation", () => {
  assert.ok(adminValidation("products", { description: "x".repeat(5001) }).description);
});
