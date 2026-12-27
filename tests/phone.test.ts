import { test } from "node:test";
import assert from "node:assert/strict";
import { nationalPhone, displayCustomerPhone } from "../shared/phone.js";
import { parsePhone } from "../server/auth/customer/otp.js";
import { toE164 } from "../server/services/twilio.js";

test("validates numbers against the selected country and normalizes them", () => {
  assert.equal(nationalPhone("9876543210", "IN"), "+919876543210");
  assert.equal(nationalPhone("07400 123456", "GB"), "+447400123456");
  assert.equal(nationalPhone("2025550123", "US"), "+12025550123");
  assert.equal(nationalPhone("2025550123", "IN"), undefined);
  assert.equal(nationalPhone("+447400123456", "IN"), undefined);
  assert.equal(nationalPhone("123", "GB"), undefined);
  assert.equal(nationalPhone("020 7946 0958", "GB"), undefined);
});

test("keeps existing Indian account keys and sends international numbers unchanged", () => {
  assert.equal(parsePhone("+919876543210"), "9876543210");
  assert.equal(parsePhone("9876543210"), "9876543210");
  assert.equal(parsePhone("+447400123456"), "+447400123456");
  assert.equal(toE164("9876543210"), "+919876543210");
  assert.equal(toE164("+447400123456"), "+447400123456");
  assert.equal(displayCustomerPhone("9876543210"), "+91 9876543210");
  assert.equal(displayCustomerPhone("+447400123456"), "+447400123456");
  assert.throws(() => parsePhone("+44123"));
});
