import { parseHistoryUsage } from "./history-usage.js";

// Parse only chat messages. Tool calls, command output and hidden reasoning are excluded.
const maxSize = 16 * 1024 * 1024;
const uuid = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;

function plainText(content) {
  if (typeof content === "string") return content;
  if (!Array.isArray(content)) return "";
  return content
    .filter(
      (b) =>
        b &&
        !b.thought &&
        typeof b.text === "string" &&
        (!b.type || ["text", "input_text", "output_text"].includes(b.type)),
    )
    .map((b) => b.text)
    .join("\n");
}

export function parseTranscript(source) {
  if (typeof source !== "string" || source.length > maxSize)
    throw new Error("Chatdatei zu groß oder ungültig (maximal 16 MiB).");
  const messages = [];
  const geminiRows = new Map();
  let agent, sessionId, model;
  function add(role, content, at) {
    if (role !== "assistant" && role !== "user") return;
    const text = plainText(content);
    if (!text.trim()) return;
    messages.push({
      role,
      text,
      at:
        typeof at === "string" && Number.isFinite(Date.parse(at))
          ? new Date(at).toISOString()
          : null,
    });
  }
  source = source.replace(/^\uFEFF/, "").trim();
  let object;
  try {
    object = JSON.parse(source);
  } catch {
    /* CLI JSONL is handled below. */
  }
  if (Array.isArray(object?.messages) && typeof object.sessionId === "string") {
    agent = "gemini";
    sessionId = object.sessionId;
    for (const row of object.messages) {
      if (!row) continue;
      if (row.type === "gemini" && row.model) model = row.model;
      add(
        row.type === "gemini" ? "assistant" : row.type,
        row.content,
        row.timestamp,
      );
    }
  } else {
    for (const line of source.split(/\r?\n/)) {
      if (!line.trim()) continue;
      let row;
      try {
        row = JSON.parse(line);
      } catch {
        throw new Error("Die Datei enthält ungültiges JSON.");
      }
      if (!row || typeof row !== "object") continue;
      if (row.projectHash && row.sessionId) {
        agent = "gemini";
        sessionId = row.sessionId;
      }
      if (agent === "gemini") {
        if (row.$set?.messages) {
          geminiRows.clear();
          for (const msg of row.$set.messages) geminiRows.set(msg.id, msg);
        }
        if (row.$set?.sessionId) sessionId = row.$set.sessionId;
        if ("$rewindTo" in row) {
          let trim = !row.$rewindTo;
          for (const id of geminiRows.keys()) {
            if (id === row.$rewindTo) trim = true;
            if (trim) geminiRows.delete(id);
          }
        }
        if (row.id && row.type) geminiRows.set(row.id, row);
        continue;
      }
      if (row.type === "session_meta") {
        agent = "codex";
        sessionId = row.payload?.id;
      }
      if (row.type === "turn_context") model = row.payload?.model || model;
      if (row.type === "response_item" && row.payload?.type === "message") {
        agent = "codex";
        add(row.payload.role, row.payload.content, row.timestamp);
      }
      if (
        ["assistant", "user"].includes(row.type) &&
        row.message &&
        !row.isMeta &&
        !row.isSidechain
      ) {
        agent = "claude";
        sessionId = row.sessionId;
        if (row.message.model) model = row.message.model;
        add(row.type, row.message.content, row.timestamp);
      }
    }
  }
  for (const row of geminiRows.values()) {
    if (row.type === "gemini" && row.model) model = row.model;
    add(
      row.type === "gemini" ? "assistant" : row.type,
      row.content,
      row.timestamp,
    );
  }
  if (!agent || !messages.length)
    throw new Error(
      "Keine Chatnachrichten im unterstützten CLI-Format gefunden.",
    );
  return {
    agent,
    sessionId: uuid.test(sessionId) ? sessionId : null,
    messages,
    events: parseHistoryUsage(
      agent === "gemini" && !Array.isArray(object?.messages)
        ? JSON.stringify({ messages: [...geminiRows.values()] })
        : source,
      agent,
    ),
    model: typeof model === "string" ? model : null,
  };
}
