import { test } from "node:test";
import assert from "node:assert/strict";
import { parseTranscript } from "../web/transcript.js";

test("CLI import ignores tools and preserves chat text as data", () => {
  const sessionId = "9cbd67a2-a5c5-4998-98b0-62ff3017a184";
  const source = [
    { type: "session_meta", payload: { id: sessionId } },
    {
      type: "response_item",
      payload: {
        type: "message",
        role: "user",
        content: [{ type: "input_text", text: "<b>Projekt</b>" }],
      },
    },
    {
      type: "response_item",
      payload: { type: "function_call_output", output: "internal" },
    },
    {
      type: "response_item",
      payload: {
        type: "message",
        role: "assistant",
        content: [{ type: "output_text", text: "Antwort" }],
      },
    },
  ]
    .map((row) => JSON.stringify(row))
    .join("\n");
  const imported = parseTranscript(source);
  assert.equal(imported.agent, "codex");
  assert.equal(imported.sessionId, sessionId);
  assert.deepEqual(
    imported.messages.map(({ role, text }) => [role, text]),
    [
      ["user", "<b>Projekt</b>"],
      ["assistant", "Antwort"],
    ],
  );
});

test("import includes reported token counters alongside Claude messages", () => {
  const row = {
    type: "assistant",
    timestamp: "2026-03-12T12:00:00Z",
    message: {
      content: "Antwort",
      model: "test-model",
      usage: { input_tokens: 80, output_tokens: 20 },
    },
  };
  const chat = parseTranscript(JSON.stringify(row));
  assert.equal(chat.events.length, 1);
  assert.equal(chat.events[0].input, 80);
  assert.equal(chat.events[0].output, 20);
  assert.equal(chat.events[0].model, "test-model");
});
