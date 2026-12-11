// Extract billing counters only. A transcript can legitimately contain no usage.
const sizeLimit = 16 * 1024 * 1024;
const count = (n) => Number.isSafeInteger(n) && n >= 0;

export function parseHistoryUsage(source, agent) {
  if (typeof source !== "string" || source.length > sizeLimit)
    throw new RangeError("Ungültige Chatgröße.");
  const result = new Map();
  function add(id, timestamp, model, input, output, cached, cacheWrite) {
    if (
      typeof timestamp !== "string" ||
      !Number.isFinite(Date.parse(timestamp))
    )
      return;
    if (![input, output, cached, cacheWrite].every(count)) return;
    result.set(id, {
      at: new Date(timestamp).toISOString(),
      agent,
      model: typeof model === "string" ? model : null,
      input,
      output,
      cached,
      cacheWrite,
    });
  }
  source = source.replace(/^\uFEFF/, "").trim();
  if (agent === "gemini") {
    const { messages } = JSON.parse(source);
    if (!Array.isArray(messages)) return [];
    for (const [i, row] of messages.entries()) {
      if (row?.type !== "gemini" || !row.tokens) continue;
      const t = row.tokens;
      const cached = t.cached ?? 0;
      if (
        ![t.input, t.output, cached, t.tool ?? 0, t.thoughts ?? 0].every(
          count,
        ) ||
        cached > t.input
      )
        continue;
      add(
        row.id ?? i,
        row.timestamp,
        row.model,
        t.input - cached + (t.tool ?? 0),
        t.output + (t.thoughts ?? 0),
        cached,
        0,
      );
    }
    return [...result.values()];
  }
  let model = null;
  let previousSnapshot;
  for (const [i, line] of source.split(/\r?\n/).entries()) {
    if (!line.trim()) continue;
    const row = JSON.parse(line);
    if (agent === "claude") {
      if (
        row?.type !== "assistant" ||
        row.isSidechain ||
        row.isMeta ||
        !row.message?.usage
      )
        continue;
      const u = row.message.usage;
      // Claude can repeat a message ID across content blocks with evolving usage.
      add(
        row.message.id ?? row.uuid ?? i,
        row.timestamp,
        row.message.model,
        u.input_tokens,
        u.output_tokens,
        u.cache_read_input_tokens ?? 0,
        u.cache_creation_input_tokens ?? 0,
      );
    } else if (agent === "codex") {
      if (row?.type === "turn_context") model = row.payload?.model;
      if (row?.type !== "event_msg" || row.payload?.type !== "token_count")
        continue;
      const info = row.payload.info;
      const t = info?.last_token_usage;
      if (!t) continue;
      // Rate-limit updates can repeat a token_count event without a new inference.
      const total = info.total_token_usage;
      const snapshot =
        total &&
        [total.total_tokens, total.input_tokens, total.output_tokens].join("/");
      if (snapshot && snapshot === previousSnapshot) continue;
      previousSnapshot = snapshot;
      const cached = t.cached_input_tokens ?? 0;
      const written = t.cache_write_input_tokens ?? 0;
      if (![t.input_tokens, cached, written].every(count)) continue;
      add(
        i,
        row.timestamp,
        model,
        t.input_tokens - cached - written,
        t.output_tokens,
        cached,
        written,
      );
    }
  }
  return [...result.values()];
}
