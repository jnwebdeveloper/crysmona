import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";
import { pool } from "../server/lib/db.js";
import {
  appMode,
  demoMode,
  smsEnabled,
  requestOtp,
  verifyOtp,
  parsePhone,
} from "../server/auth/customer/otp.js";

// Runs fn with the given env overrides (undefined deletes), restoring env afterwards.
async function withEnv(
  env: Record<string, string | undefined>,
  fn: () => Promise<void>,
) {
  const previous = { ...process.env };
  for (const [key, value] of Object.entries(env))
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  try {
    await fn();
  } finally {
    for (const key of Object.keys(process.env))
      if (!(key in previous)) delete process.env[key];
    Object.assign(process.env, previous);
  }
}

const twilio = {
  TWILIO_ACCOUNT_SID: "ACtest",
  TWILIO_AUTH_TOKEN: "token",
  TWILIO_VERIFY_SERVICE_SID: "VAtest",
};

// Fakes the database: `state.recent` controls the 10-minute lookup in verifyOtp,
// `state.throttled` the 30-second send limit, `state.deleted` records quota refunds.
function fakeDb(t: TestContext) {
  const state = { recent: true, throttled: false, deleted: 0 };
  t.mock.method(
    pool,
    "connect",
    async () =>
      ({
        query: async (sql: string) => {
          if (sql.includes("count(*) FILTER"))
            return {
              rows: [
                { recent: state.throttled ? 1 : 0, phone_hour: 0, ip_hour: 0 },
              ],
            };
          return { rows: [{ id: "request-1" }] };
        },
        release() {},
      }) as any,
  );
  t.mock.method(pool, "query", async (sql: string) => {
    if (sql.startsWith("DELETE")) {
      state.deleted++;
      return { rows: [], rowCount: 1 } as any;
    }
    return {
      rows: state.recent ? [{ exists: 1 }] : [],
      rowCount: state.recent ? 1 : 0,
    } as any;
  });
  return state;
}

test("APP_MODE defaults and validation", async () => {
  await withEnv({ APP_MODE: undefined, NODE_ENV: "production" }, async () =>
    assert.equal(appMode(), "local"),
  );
  await withEnv({ APP_MODE: undefined, NODE_ENV: "development" }, async () =>
    assert.equal(appMode(), "local"),
  );
  await withEnv({ APP_MODE: " Stag " }, async () =>
    assert.equal(appMode(), "stag"),
  );
  await withEnv({ APP_MODE: "production" }, async () =>
    assert.throws(() => appMode(), /APP_MODE must be one of/),
  );
});

for (const mode of ["local", "stag"]) {
  test(`APP_MODE=${mode} uses the fixed code and never calls Twilio`, async (t) => {
    await withEnv({ APP_MODE: mode, NODE_ENV: "production", ...twilio }, async () => {
      t.mock.method(globalThis, "fetch", async () => {
        throw new Error("SMS must not be called");
      });
      const db = fakeDb(t);
      assert.equal(demoMode(), true);
      assert.equal(smsEnabled(), false);
      assert.deepEqual(await requestOtp("9876543210", "test-ip"), {
        demoCode: "123456",
      });
      await verifyOtp("9876543210", "123456");
      await assert.rejects(verifyOtp("9876543210", "000000"), /incorrect/);
      db.recent = false;
      await assert.rejects(verifyOtp("9876543210", "123456"), /Request a new/);
      db.throttled = true;
      await assert.rejects(requestOtp("9876543210", "test-ip"), /30 seconds/);
      assert.equal((globalThis.fetch as any).mock.callCount(), 0);
      assert.throws(() => parsePhone("123"), /valid phone number/);
    });
  });
}

test("APP_MODE=prod sends and checks codes through Twilio, never the fixed code", async (t) => {
  await withEnv({ APP_MODE: "prod", ...twilio }, async () => {
    let approve = true;
    const calls: string[] = [];
    t.mock.method(globalThis, "fetch", async (url: string) => {
      calls.push(url);
      return new Response(
        JSON.stringify({ status: approve ? "approved" : "pending" }),
        { status: 200 },
      );
    });
    fakeDb(t);
    assert.equal(demoMode(), false);
    assert.equal(smsEnabled(), true);
    assert.deepEqual(await requestOtp("9876543210", "test-ip"), {});
    assert.match(calls[0], /verify\.twilio\.com\/v2\/Services\/VAtest\/Verifications$/);
    await verifyOtp("9876543210", "654321");
    assert.match(calls[1], /VerificationCheck$/);
    approve = false;
    await assert.rejects(verifyOtp("9876543210", "123456"), /incorrect/);
  });
});

test("APP_MODE=prod without Twilio rejects login and refunds the send quota", async (t) => {
  await withEnv(
    {
      APP_MODE: "prod",
      TWILIO_ACCOUNT_SID: undefined,
      TWILIO_AUTH_TOKEN: undefined,
      TWILIO_VERIFY_SERVICE_SID: undefined,
    },
    async () => {
      const db = fakeDb(t);
      assert.equal(smsEnabled(), false);
      await assert.rejects(requestOtp("9876543210", "test-ip"), /unavailable/);
      assert.equal(db.deleted, 1);
      await assert.rejects(verifyOtp("9876543210", "123456"), /unavailable/);
    },
  );
});
