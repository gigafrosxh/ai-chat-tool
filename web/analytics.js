// Token buckets are mutually exclusive. Rates are USD per million tokens.
const BUCKETS = ["input", "output", "cached", "cacheWrite"];
const finiteRate = (value) =>
  typeof value === "number" && Number.isFinite(value) && value >= 0;
const validCount = (value) => Number.isSafeInteger(value) && value >= 0;

export function priceEvent(event, prices = {}) {
  const rates = Object.hasOwn(prices, event.model)
    ? prices[event.model]
    : undefined;
  let usd = 0;
  if (!validCount(event.input) || !validCount(event.output)) return null;
  for (const bucket of BUCKETS) {
    const tokens = event[bucket] ?? 0;
    if (!validCount(tokens)) return null;
    if (tokens > 0) {
      if (!rates || !finiteRate(rates[bucket])) return null;
      usd += (tokens / 1_000_000) * rates[bucket];
    }
  }
  return usd;
}

function localDay(date) {
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0"),
  ].join("-");
}

function metrics() {
  return {
    input: 0,
    output: 0,
    cached: 0,
    cacheWrite: 0,
    tokens: 0,
    usd: 0,
    eur: 0,
    unpriced: 0,
    unknownUsage: 0,
    count: 0,
  };
}

function accumulate(row, event, usd, usdToEur) {
  row.count++;
  if (!validCount(event.input) || !validCount(event.output)) row.unknownUsage++;
  for (const bucket of BUCKETS) {
    if (validCount(event[bucket])) {
      row[bucket] += event[bucket];
      row.tokens += event[bucket];
    }
  }
  if (usd === null) row.unpriced++;
  else row.usd += usd;
  row.eur = finiteRate(usdToEur) && usdToEur > 0 ? row.usd * usdToEur : null;
}

// Days are consecutive local calendar dates, including today; DST may change their length.
export function aggregate(
  events,
  { days = 30, projectId, agent, now = new Date(), prices = {}, usdToEur } = {},
) {
  if (!Number.isSafeInteger(days) || days < 1 || days > 3660)
    throw new RangeError("Ungültiger Zeitraum (1–3660 Tage).");
  const end = new Date(now);
  if (!Number.isFinite(end.getTime()))
    throw new RangeError("Ungültiger Stichtag.");
  const cursor = new Date(
    end.getFullYear(),
    end.getMonth(),
    end.getDate() - days + 1,
  );
  const daily = [];
  const dates = new Map();
  for (let i = 0; i < days; i++) {
    const row = { date: localDay(cursor), ...metrics() };
    daily.push(row);
    dates.set(row.date, row);
    cursor.setDate(cursor.getDate() + 1);
  }
  const total = metrics();
  const byAgent = Object.create(null);
  const byProject = Object.create(null);
  for (const event of events) {
    if (
      (projectId && event.projectId !== projectId) ||
      (agent && event.agent !== agent)
    )
      continue;
    const at = new Date(event.at);
    const day = dates.get(localDay(at));
    if (!day || at > end) continue;
    const cost = priceEvent(event, prices);
    const agentRow = (byAgent[event.agent] ??= metrics());
    const projectRow = (byProject[event.projectId] ??= metrics());
    for (const row of [total, day, agentRow, projectRow])
      accumulate(row, event, cost, usdToEur);
  }
  return { total, byAgent, byProject, daily };
}

export function demoWorkspace(now = new Date()) {
  const projects = [
    { id: "studio", name: "Designsystem" },
    { id: "portal", name: "Kundenportal" },
    { id: "docs", name: "Wissensbasis" },
  ];
  const conversations = [
    [
      "studio",
      "claude",
      "Komponentenbibliothek",
      "Welche Komponenten brauchen wir zuerst?",
      "Beginnen wir mit Eingabefeldern, Schaltflächen und Dialogen.",
    ],
    [
      "portal",
      "codex",
      "Anmeldung überarbeiten",
      "Wie testen wir den Anmeldefluss?",
      "Wir prüfen Anmeldung, Sitzungsablauf und erneute Freigabe.",
    ],
    [
      "docs",
      "gemini",
      "Suchergebnisse verbessern",
      "Wie strukturieren wir die Suchergebnisse?",
      "Gruppieren wir die Treffer nach Thema und zeigen pro Treffer einen kurzen Auszug.",
    ],
    [
      "studio",
      "codex",
      "Farbkontraste prüfen",
      "Sind alle Aktionen klar erkennbar?",
      "Primäre Aktionen erhalten einen konsistenten Fokusrahmen.",
    ],
    [
      "portal",
      "claude",
      "Einstellungen vereinfachen",
      "Welche Optionen können wir zusammenlegen?",
      "Benachrichtigungen und Ruhezeiten passen in einen gemeinsamen Abschnitt.",
    ],
  ];
  const chats = conversations.map(
    ([projectId, agent, title, prompt, answer], i) => {
      const at = new Date(now.getTime() - (i + 1) * 3_600_000).toISOString();
      return {
        id: "chat-" + i,
        projectId,
        agent,
        title,
        messages: [
          { role: "user", text: prompt, at },
          { role: "assistant", text: answer, at },
        ],
      };
    },
  );
  const prices = {
    "Demo Claude": { input: 3, output: 15, cached: 0.3, cacheWrite: 3.75 },
    "Demo Codex": { input: 2, output: 10, cached: 0.2, cacheWrite: 0 },
    "Demo Gemini": { input: 1, output: 5, cached: 0.1, cacheWrite: 0 },
  };
  const names = {
    claude: "Demo Claude",
    codex: "Demo Codex",
    gemini: "Demo Gemini",
  };
  const events = [];
  // Fixed seed keeps the preview stable between visits.
  let seed = 127;
  const random = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  for (let d = 179; d >= 0; d--) {
    const count = Math.floor(random() * 9);
    for (let j = 0; j < count; j++) {
      const chat = chats[Math.floor(random() * chats.length)];
      const date = new Date(
        now.getFullYear(),
        now.getMonth(),
        now.getDate() - d,
        8 + j,
      );
      if (date > now) continue;
      events.push({
        at: date.toISOString(),
        agent: chat.agent,
        model: names[chat.agent],
        projectId: chat.projectId,
        chatId: chat.id,
        input: Math.floor(random() * 18000),
        output: Math.floor(random() * 4000),
        cached: Math.floor(random() * 12000),
        cacheWrite: chat.agent === "claude" ? Math.floor(random() * 2000) : 0,
      });
    }
  }
  return { projects, chats, events, prices, usdToEur: 0.92 };
}
