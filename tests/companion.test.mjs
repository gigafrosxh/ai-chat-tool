import test from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import { companion } from "../companion/server.mjs";

test("Companion nur für gekoppelten Ursprung, festes Projekt und eigene Sitzungen", async (t) => {
  const origin = "https://agentfolio.example";
  const token = "test-only";
  let calls = 0;
  let release;
  const server = companion({
    origin,
    token,
    cwd: "/chosen/project",
    providers: async () => [{ agent: "codex", installed: true }],
    run: async ({ cwd, prompt, agent }) => {
      assert.equal(cwd, "/chosen/project");
      assert.equal(agent, "codex");
      calls++;
      if (prompt === "wait")
        await new Promise((resolve) => {
          release = resolve;
        });
      return {
        text: "Hallo",
        sessionId: "example-session",
        usage: null,
        model: null,
      };
    },
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => {
    server.closeAllConnections();
    return new Promise((resolve) => server.close(resolve));
  });
  const base = "http://127.0.0.1:" + server.address().port;
  const headers = { origin, authorization: "Bearer " + token };
  const get = (h) => fetch(base + "/providers", { headers: h });
  const run = (body) =>
    fetch(base + "/run", {
      method: "POST",
      headers: { ...headers, "content-type": "application/json" },
      body: JSON.stringify(body),
    });
  assert.equal((await get({ origin })).status, 401);
  assert.equal(
    (await get({ ...headers, origin: "https://other.example" })).status,
    403,
  );
  const mismatch = await import("node:http").then(
    ({ get }) =>
      new Promise((resolve) => {
        get(
          base + "/providers",
          { headers: { ...headers, host: "other.example" } },
          (res) => {
            res.resume();
            resolve(res.statusCode);
          },
        );
      }),
  );
  assert.equal(mismatch, 403);
  const options = await fetch(base + "/run", {
    method: "OPTIONS",
    headers: {
      origin,
      "access-control-request-method": "POST",
      "access-control-request-headers": "authorization, content-type",
      "access-control-request-private-network": "true",
    },
  });
  assert.equal(options.status, 204);
  assert.equal(
    options.headers.get("access-control-allow-private-network"),
    "true",
  );
  assert.equal(options.headers.get("access-control-allow-origin"), origin);
  assert.equal((await (await get(headers)).json()).projectName, "project");
  assert.equal(
    (await run({ agent: "codex", prompt: "hi", cwd: "/other" })).status,
    400,
  );
  assert.equal(
    (await run({ agent: "codex", prompt: "hi", sessionId: "foreign" })).status,
    400,
  );
  assert.equal(
    (await run({ agent: "codex", prompt: "x".repeat(300000) })).status,
    413,
  );
  const waiting = run({ agent: "codex", prompt: "wait" });
  while (!release) await new Promise((resolve) => setTimeout(resolve, 5));
  try {
    assert.equal((await run({ agent: "codex", prompt: "hi" })).status, 409);
  } finally {
    release();
  }
  assert.equal((await waiting).status, 200);
  assert.equal(
    (await run({ agent: "claude", prompt: "hi", sessionId: "example-session" }))
      .status,
    400,
  );
  assert.equal(
    (await run({ agent: "codex", prompt: "hi", sessionId: "example-session" }))
      .status,
    200,
  );
  assert.equal(calls, 2);
});
test("Companion verbietet beliebige HTTP-Ursprünge und Pfade", () => {
  for (const origin of [
    "http://agentfolio.example",
    "https://example.com/a",
    "https://example.com/",
    "null",
    "*",
  ]) {
    assert.throws(() => companion({ origin, cwd: "/test", token: "test" }));
  }
});
