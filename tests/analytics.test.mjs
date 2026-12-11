import test from "node:test";
import assert from "node:assert/strict";
import { aggregate, demoWorkspace, priceEvent } from "../web/analytics.js";

const now = new Date(2026, 9, 26, 13);
const event = {
  at: now.toISOString(),
  agent: "claude",
  projectId: "p",
  model: "m",
  input: 1000000,
  output: 10000,
  cached: 100000,
  cacheWrite: 50000,
};
const prices = { m: { input: 3, output: 15, cached: 0.3, cacheWrite: 3.75 } };

test("rechnet jede Tokenart einmal und behandelt fehlende Preise getrennt", () => {
  const sum = aggregate([event, { ...event, model: "unknown" }], {
    now,
    prices,
    usdToEur: 0.9,
  });
  assert.equal(sum.total.tokens, 2320000);
  assert.equal(sum.total.unpriced, 1);
  assert.ok(Math.abs(sum.total.usd - 3.3675) < 1e-10);
  assert.equal(sum.byProject.p.eur, sum.total.usd * 0.9);
  assert.equal(sum.byAgent.claude.count, 2);
  assert.equal(priceEvent({ ...event, cached: -1 }, prices), null);
  assert.equal(priceEvent({ ...event, model: "__proto__" }, prices), null);
});
test("filtert nach lokalen Kalendertagen, Agent und Projekt", () => {
  const previous = new Date(2026, 9, 25, 0).toISOString();
  const older = new Date(2026, 9, 24, 23, 59).toISOString();
  const events = [
    event,
    { ...event, at: previous },
    { ...event, at: older },
    { ...event, agent: "codex" },
    { ...event, projectId: "x" },
    { ...event, at: "invalid" },
  ];
  const { daily, total } = aggregate(events, {
    days: 2,
    now,
    prices,
    projectId: "p",
    agent: "claude",
  });
  assert.deepEqual(
    daily.map((x) => x.count),
    [1, 1],
  );
  assert.equal(total.count, 2);
  assert.equal(total.eur, null);
});
test("Demodaten sind reproduzierbar und referenzieren bekannte Projekte und Preise", () => {
  const data = demoWorkspace(now);
  assert.deepEqual(data, demoWorkspace(now));
  const { total } = aggregate(data.events, { ...data, now });
  assert.ok(total.tokens > 1200000);
  assert.equal(total.unpriced, 0);
  assert.ok(
    data.events.every((e) => data.projects.some((p) => p.id === e.projectId)),
  );
});
