import test from "node:test";
import assert from "node:assert/strict";
import { parseHistoryUsage } from "../web/history-usage.js";
const at = "2026-03-02T18:00:00Z";
const lines = (...rows) => rows.map((row) => JSON.stringify(row)).join("\n");
test("Codex verwendet letzte Inferenz und zählt wiederholte Gesamtzähler nur einmal", () => {
  const turn = { type: "turn_context", payload: { model: "test" } };
  const row = {
    type: "event_msg",
    timestamp: at,
    payload: {
      type: "token_count",
      info: {
        total_token_usage: { total_tokens: 125 },
        last_token_usage: {
          input_tokens: 100,
          output_tokens: 25,
          cached_input_tokens: 10,
          cache_write_input_tokens: 5,
        },
      },
    },
  };
  const result = parseHistoryUsage(lines(turn, row, row), "codex");
  assert.equal(result.length, 1);
  assert.deepEqual(
    [result[0].input, result[0].cached, result[0].cacheWrite, result[0].output],
    [85, 10, 5, 25],
  );
});
test("Claude ordnet mehrere Inhaltsblöcke demselben Aufruf zu", () => {
  function block(output) {
    return {
      type: "assistant",
      timestamp: at,
      message: {
        id: "shared",
        model: "test",
        usage: {
          input_tokens: 41,
          output_tokens: output,
          cache_creation_input_tokens: 5,
          cache_read_input_tokens: 25,
        },
      },
    };
  }
  const result = parseHistoryUsage(lines(block(3), block(9)), "claude");
  assert.equal(result.length, 1);
  assert.equal(result[0].output, 9);
  assert.equal(result[0].input, 41);
});
test("Gemini addiert separat ausgewiesene Denk- und Werkzeugtokens", () => {
  const result = parseHistoryUsage(
    JSON.stringify({
      messages: [
        {
          type: "gemini",
          timestamp: at,
          model: "test",
          tokens: { input: 80, output: 12, cached: 40, thoughts: 20, tool: 7 },
        },
      ],
    }),
    "gemini",
  );
  assert.deepEqual(
    [result[0].input, result[0].cached, result[0].output],
    [47, 40, 32],
  );
});
