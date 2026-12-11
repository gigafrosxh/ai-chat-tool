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
