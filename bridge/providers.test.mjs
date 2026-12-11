import test from "node:test";
import assert from "node:assert/strict";
import { parseReply, runAgent } from "./providers.mjs";
import { parseTranscript } from "./history.mjs";

const id = "550e8400-e29b-41d4-a716-446655440000";
const lines = (...events) => events.map((e) => JSON.stringify(e)).join("\n");
test("Codex preserves thread and counts uncached input exactly once", () => {
  const reply = parseReply(
    "codex",
    lines(
      { type: "thread.started", thread_id: id },
      {
        type: "item.completed",
        item: { type: "agent_message", text: "Hallo" },
      },
      {
        type: "turn.completed",
        usage: { input_tokens: 100, cached_input_tokens: 75, output_tokens: 8 },
      },
    ),
  );
  assert.deepEqual(reply, {
    text: "Hallo",
    sessionId: id,
    model: null,
    usage: { input: 25, cached: 75, output: 8, cacheWrite: 0 },
  });
});
test("Claude separates cache creation and cache reads", () => {
  const reply = parseReply(
    "claude",
    JSON.stringify({
      type: "result",
      subtype: "success",
      result: "OK",
      session_id: id,
      usage: {
        input_tokens: 15,
        output_tokens: 4,
        cache_read_input_tokens: 20,
        cache_creation_input_tokens: 12,
      },
    }),
  );
  assert.deepEqual(reply.usage, {
    input: 15,
    output: 4,
    cached: 20,
    cacheWrite: 12,
  });
});
test("Gemini combines assistant deltas and filters tool and user messages", () => {
  const reply = parseReply(
    "gemini",
    lines(
      { type: "init", session_id: id, model: "gemini" },
      { type: "message", role: "user", content: "Input" },
      { type: "message", role: "assistant", content: "Hal" },
      { type: "message", role: "assistant", content: "lo" },
      {
        type: "result",
        status: "success",
        stats: { input_tokens: 10, cached: 5, output_tokens: 7 },
      },
    ),
  );
  assert.equal(reply.text, "Hallo");
  assert.deepEqual(reply.usage, {
    input: 5,
    cached: 5,
    output: 7,
    cacheWrite: 0,
  });
});
test("refuses failed, partial and malformed replies", () => {
  assert.throws(() => parseReply("codex", lines({ type: "turn.failed" })));
  assert.throws(() => parseReply("claude", "broken"));
});
test("rejects malformed agent/session identifiers before launching anything", async () => {
  for (const params of [
    { agent: "shell" },
    { agent: "codex", sessionId: "--last" },
  ])
    await assert.rejects(
      runAgent({ cwd: process.cwd(), prompt: "hi", ...params }),
      /Ungültige/,
    );
});
test("Codex transcript keeps visible messages only", () => {
  const parsed = parseTranscript(
    lines(
      { type: "session_meta", payload: { id } },
      {
        type: "response_item",
        payload: {
          type: "message",
          role: "user",
          content: [{ type: "input_text", text: "hi" }],
        },
      },
      {
        type: "response_item",
        payload: { type: "function_call_output", output: "private" },
      },
    ),
  );
  assert.equal(parsed.agent, "codex");
  assert.deepEqual(parsed.messages, [{ role: "user", text: "hi", at: null }]);
});
test("Claude transcript ignores tool result content", () => {
  const data = parseTranscript(
    lines(
      {
        type: "user",
        sessionId: id,
        message: { content: [{ type: "tool_result", content: "hidden" }] },
      },
      {
        type: "assistant",
        sessionId: id,
        message: { content: [{ type: "text", text: "hi" }] },
      },
    ),
  );
  assert.equal(data.messages.length, 1);
  assert.equal(data.messages[0].text, "hi");
});
test("Gemini formats yield same visible chat, preserving edited message", () => {
  const msg = {
    id: "x",
    type: "gemini",
    content: [{ text: "hidden", thought: true }, { text: "new" }],
  };
  const header = { projectHash: "example", sessionId: id };
  const data = parseTranscript(JSON.stringify({ ...header, messages: [msg] }));
  assert.deepEqual(
    parseTranscript(lines(header, { ...msg, content: "old" }, msg)),
    data,
  );
  assert.equal(data.messages[0].text, "new");
});
