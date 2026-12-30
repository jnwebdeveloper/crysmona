import { test } from "node:test";
import assert from "node:assert/strict";
import { readInventoryResponse } from "../src/lib/inventoryResponse.js";

test("inventory handles empty and non-JSON responses without a JSON parse error", async () => {
  await assert.rejects(readInventoryResponse(new Response("", { status: 500 })), /API is unavailable/);
  await assert.rejects(readInventoryResponse(new Response("<html>Error</html>", { status: 502 })), /API is unavailable/);
  await assert.rejects(readInventoryResponse(new Response("", { status: 200 })), /invalid response/);
  await assert.rejects(readInventoryResponse(new Response("", { status: 401 })), { status: 401 });
  await assert.rejects(readInventoryResponse(Response.json({ error: "Email or password is incorrect." }, { status: 401 })), /Email or password/);
  assert.deepEqual(await readInventoryResponse(Response.json({ email: "staff@example.com" })), { email: "staff@example.com" });
});
