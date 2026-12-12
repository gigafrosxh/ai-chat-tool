import { aggregate, demoWorkspace } from "./analytics.js";
import {
  vaultStatus,
  createVault,
  unlockVault,
  saveVault,
  lockVault,
} from "./vault.js";
import { parseTranscript } from "./transcript.js";
import {
  getAgentDesktop,
  pairCompanion,
  disconnectCompanion,
} from "./companion.js";

const names = { codex: "Codex", claude: "Claude", gemini: "Gemini" };

const colors = { codex: "#ff9967", claude: "#b199ff", gemini: "#72d4ae" };
const glyphs = {
  logo: '<path d="m3 17 7-13h4L7 17zm7 0 7-13h4l-7 13z" fill="currentColor" stroke="none"/>',
  dashboard:
    '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
  folder:
    '<path d="M3 7a2 2 0 0 1 2-2h5l2 2h7a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z"/>',
  chat: '<path d="M4 5h16v12H9l-5 4zm4 5h8m-8 3h5"/>',
  chart: '<path d="M3 3v17h18M7 15l4-5 4 2 6-7"/>',
  settings:
    '<circle cx="12" cy="12" r="3"/><path d="m9 3-.8 2.4L6 6l-2 .2-1 3 2 1.8v2L3 15l1 3 2 .2 2.3.8.7 2h5l.8-2 2.3-.8 2-.2 1-3-2-2v-2l2-1.8-1-3-2-.2-2.2-.6L14 3Z"/>',
  layers: '<path d="m3 8 9-5 9 5-9 5zm0 4 9 5 9-5m-18 4 9 5 9-5"/>',
  coins:
    '<ellipse cx="12" cy="6" rx="8" ry="3"/><path d="M4 6v5c0 4 16 4 16 0V6M4 11v5c0 4 16 4 16 0v-5"/>',
  activity: '<path d="M2 12h5l3-8 4 16 3-8h5"/>',
  arrow: '<path d="m9 5 7 7-7 7"/>',
  down: '<path d="m6 9 6 6 6-6"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  calendar:
    '<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M7 3v5m10-5v5M3 11h18"/>',
  menu: '<path d="M3 6h18M3 12h18M3 18h18"/>',
  lock: '<rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3m-4 5v2"/>',
  key: '<circle cx="8" cy="9" r="4"/><path d="m11 12 8 8 3-3-2-2-2 2"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
  monitor:
    '<rect x="3" y="4" width="18" height="13" rx="2"/><path d="M12 17v4m-5 0h10"/>',
  close: '<path d="m6 6 12 12M18 6 6 18"/>',
  codex: '<path d="m8 6-6 6 6 6m8-12 6 6-6 6m-2-15-4 18"/>',
  claude:
    '<path d="m12 2 .5 20M2 12l20-.5M5 4l14 16M4 19 20 5M8 3l8 18M3 8l18 8M3 16l18-8M8 21l8-18"/>',
  gemini:
    '<path d="M12 1c1.8 7.5 3.5 9.2 11 11-7.5 1.8-9.2 3.5-11 11C10.2 15.5 8.5 13.8 1 12c7.5-1.8 9.2-3.5 11-11Z" fill="currentColor" stroke="none"/>',
  import: '<path d="M12 2v12m-5-5 5 5 5-5M4 15v5h16v-5"/>',
  search: '<circle cx="10" cy="10" r="6"/><path d="m15 15 6 6"/>',
  back: '<path d="m14 5-7 7 7 7"/>',
  right: '<path d="M3 12h18m-7-7 7 7-7 7"/>',
  help: '<circle cx="12" cy="12" r="9"/><path d="M9 9a3 3 0 1 1 4 3c-1 .5-1 1-1 2m0 2v1"/>',
};
const icon = (key) =>
  '<svg class="icon" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round">' +
  (glyphs[key] || "") +
  "</svg>";
const esc = (x) =>
  String(x ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
const fmt = (n) =>
  new Intl.NumberFormat("de-DE", {
    notation: n >= 1000000 ? "compact" : "standard",
    maximumFractionDigits: n >= 1000000 ? 2 : 0,
  }).format(n);
const short = (n) =>
  n >= 1000
    ? (n / 1000).toLocaleString("de-DE", { maximumFractionDigits: 0 }) + "k"
    : fmt(n);
const money = (n, currency) =>
  n == null
    ? "–"
    : new Intl.NumberFormat("de-DE", { style: "currency", currency }).format(n);
const day = (s) =>
  new Date(s.length === 10 ? s + "T12:00:00" : s).toLocaleDateString("de-DE", {
    day: "numeric",
    month: "short",
  });

const demo = demoWorkspace();
const empty = () => ({
  projects: [],
  chats: [],
  events: [],
  prices: {},
  usdToEur: null,
});
let data = demo,
  view = "Übersicht",
  real = false,
  days = 30,
  heatDays = 180,
  chartMode = "Tag",
  project = "",
  agent = "",
  chatId = "",
  noticeTimer,
  lockTimer,
  running = false,
  epoch = 0;
const bindings = new Map();
const shell = document.querySelector("#shell"),
  dialog = document.querySelector("#dialog");
const action = (id, label, i, cls = "btn") =>
  '<button type="button" class="' +
  cls +
  '" data-action="' +
  id +
  '">' +
  (i ? icon(i) : "") +
  esc(label) +
  "</button>";
const option = (v, t, selected) =>
  '<option value="' +
  esc(v) +
  '" ' +
  (String(v) === String(selected) ? "selected" : "") +
  ">" +
  esc(t) +
  "</option>";
const projectOptions = (v) =>
  data.projects.map((p) => option(p.id, p.name, v)).join("");
const agentOptions = (v) =>
  Object.keys(names)
    .map((k) => option(k, names[k], v))
    .join("");
const agentIcon = (k) =>
  '<span class="provider-icon ' + esc(k) + '">' + icon(k) + "</span>";
function notify(msg) {
  const n = document.querySelector("#notice");
  n.textContent = msg;
  clearTimeout(noticeTimer);
  noticeTimer = setTimeout(() => (n.textContent = ""), 5500);
}
function safeStatus() {
  try {
    return vaultStatus();
  } catch {
    return { exists: true, unlocked: false, method: null };
  }
}
function lock() {
  epoch++;
  lockVault();
  disconnectCompanion();
  bindings.clear();
  real = false;
  data = demo;
  project = "";
  agent = "";
  chatId = "";
  view = "Übersicht";
  running = false;
  close();
  render();
  notify("Tresor gesperrt. Beispieldaten werden angezeigt.");
}
function resetTimer() {
  clearTimeout(lockTimer);
  if (real) lockTimer = setTimeout(lock, 15 * 60 * 1000);
}
for (const event of ["pointerdown", "keydown"])
  document.addEventListener(event, resetTimer, { passive: true });
function go(next) {
  view = next;
  chatId = "";
  shell.classList.remove("menu-open");
  render();
  window.scrollTo(0, 0);
}
function render() {
  const nav = (label, i) =>
    '<button class="nav ' +
    (view === label ? "active" : "") +
    '" data-page="' +
    label +
    '" ' +
    (view === label ? 'aria-current="page"' : "") +
    ">" +
    icon(i) +
    label +
    "</button>";
  const title = chatId ? "Chat" : view;
  shell.innerHTML =
    '<div class="shell"><aside><div class="brand"><span class="brand-mark">' +
    icon("logo") +
    '</span>Agentfolio</div><button class="workspace-button" data-action="vault"><span class="ws-icon">' +
    icon("layers") +
    "</span><span><strong>" +
    (real ? "Mein Workspace" : "Demo-Workspace") +
    "</strong><small>" +
    (real ? "Privater Tresor" : "Beispieldaten") +
    "</small></span>" +
    icon("down") +
    '</button><div class="side-label">Workspace</div>' +
    nav("Übersicht", "dashboard") +
    nav("Projekte", "folder") +
    nav("Chats", "chat") +
    nav("Statistiken", "chart") +
    '<div class="side-label">Agenten</div>' +
    Object.keys(names)
      .map(
        (k) =>
          '<button class="nav agent-nav" data-agent="' +
          k +
          '">' +
          icon(k) +
          names[k] +
          "</button>",
      )
      .join("") +
    '<div class="side-bottom">' +
    nav("Einstellungen", "settings") +
    '<div class="profile"><span class="av">' +
    icon(real ? "lock" : "user") +
    "</span><span><strong>" +
    (real ? "Privater Workspace" : "Lokales Profil") +
    "</strong><small>" +
    (real ? "Tresor entsperrt" : "Gastzugang") +
    '</small></span><button class="iconbtn" data-action="vault" aria-label="Tresor verwalten">' +
    icon(real ? "lock" : "key") +
    '</button></div></div></aside><button class="menu-shade" data-action="menu" aria-label="Menü schließen"></button><div class="layout"><header class="topbar"><button class="iconbtn mobile-menu" data-action="menu" aria-label="Menü öffnen">' +
    icon("menu") +
    '</button><div class="crumb"><span>Workspace</span>' +
    icon("arrow") +
    "<b>" +
    esc(title) +
    '</b></div><div class="top-actions"><span class="status"><i class="dot green"></i>Lokal</span><button class="iconbtn" data-page="Einstellungen" aria-label="Einstellungen öffnen">' +
    icon("settings") +
    '</button></div></header><main id="main" tabindex="-1">' +
    (chatId
      ? chatDetail()
      : view === "Einstellungen"
        ? settings()
        : view === "Projekte"
          ? projectsPage()
          : view === "Chats"
            ? chatsPage()
            : dashboard()) +
    "</main></div></div>";
  document.title = title + " · Agentfolio";
}
function heading(title, sub, buttons = "") {
  return (
    '<div class="heading"><div><h1>' +
    esc(title) +
    '</h1><p class="subtitle">' +
    esc(sub) +
    '</p></div><div class="actions">' +
    buttons +
    "</div></div>"
  );
}
function selectBox(key, opts, i, aria) {
  return (
    '<label class="select-box">' +
    icon(i) +
    '<select data-change="' +
    key +
    '" aria-label="' +
    aria +
    '">' +
    opts +
    "</select></label>"
  );
}
const period = () =>
  selectBox(
    "days",
    [7, 30, 90, 180, 365]
      .map((d) => option(d, "Letzte " + d + " Tage", days))
      .join(""),
    "calendar",
    "Analysezeitraum",
  );
const contextFilters = () =>
  selectBox(
    "project",
    option("", "Alle Projekte", project) + projectOptions(project),
    "folder",
    "Projektfilter",
  ) +
  selectBox(
    "agent",
    option("", "Alle Agenten", agent) + agentOptions(agent),
    "layers",
    "Agentenfilter",
  );
function stat(label, value, note, i, color, series) {
  const a = series.slice(-14),
    max = Math.max(...a, 1),
    p = a
      .map(
        (n, j) =>
          ((j * 61) / Math.max(1, a.length - 1)).toFixed(1) +
          "," +
          (27 - (24 * n) / max).toFixed(1),
      )
      .join(" ");
  return (
    '<section class="card stat"><div class="stat-title"><span class="tile ' +
    color +
    '">' +
    icon(i) +
    "</span>" +
    label +
    '</div><p class="stat-value">' +
    esc(value) +
    '</p><p class="stat-footer">' +
    esc(note) +
    '</p><svg class="spark" aria-hidden="true" viewBox="0 0 62 30"><polyline points="' +
    p +
    '" stroke="' +
    { purple: "#b199ff", green: "#73d7ab", blue: "#85adff", "": "#ff9967" }[
      color
    ] +
    '" stroke-width="1.5" fill="none"/></svg></section>'
  );
}
const metrics = (d = days, a = agent) =>
  aggregate(data.events, {
    days: d,
    projectId: project,
    agent: a,
    prices: data.prices,
    usdToEur: data.usdToEur,
  });
function dashboard() {
  const m = metrics(),
    t = m.total,
    n = Object.keys(m.byProject).length,
    analysis = view === "Statistiken";
  return (
    heading(
      view,
      analysis
        ? "Verbrauch und API-Gegenwerte nach Projekt und Agent."
        : "Deine Agenten, Projekte und Nutzung auf einen Blick.",
      period() + action("newChat", "Neuer Chat", "plus", "btn primary"),
    ) +
    (analysis || agent || project
      ? '<div class="actions filters">' + contextFilters() + "</div>"
      : "") +
    '<div class="stats">' +
    stat(
      "Token-Verbrauch",
      fmt(t.tokens),
      "inkl. Cache-Tokens",
      "layers",
      "",
      m.daily.map((x) => x.tokens),
    ) +
    stat(
      "API-Gegenwert",
      t.unpriced === t.count && t.count ? "–" : money(t.usd, "USD"),
      t.unpriced
        ? t.unpriced + " ohne Preis"
        : money(t.eur, "EUR") + " umgerechnet",
      "coins",
      "green",
      m.daily.map((x) => x.usd),
    ) +
    stat(
      "Agenten-Aufrufe",
      fmt(t.count),
      "im Zeitraum",
      "activity",
      "purple",
      m.daily.map((x) => x.count),
    ) +
    stat(
      "Aktive Projekte",
      fmt(n),
      "mit Agenten-Aktivität",
      "folder",
      "blue",
      [],
    ) +
    "</div>" +
    '<div class="grid">' +
    lineChart(m.daily) +
    agentChart(m) +
    heatmap() +
    recentChats() +
    "</div>" +
    (analysis ? projectBreakdown(m) : "") +
    (t.unknownUsage
      ? '<p class="notice-text">Für ' +
        t.unknownUsage +
        " Aufrufe fehlen Tokenzahlen.</p>"
      : "")
  );
}
function lineChart(rows) {
  let values = rows;
  if (chartMode === "Woche") {
    values = [];
    for (let i = 0; i < rows.length; i += 7) {
      const part = rows.slice(i, i + 7);
      values.push({
        date: part[0].date,
        input: part.reduce((a, r) => a + r.input + r.cached + r.cacheWrite, 0),
        output: part.reduce((a, r) => a + r.output, 0),
        cached: 0,
        cacheWrite: 0,
      });
    }
  }
  const inp = values.map((r) => r.input + r.cached + r.cacheWrite),
    out = values.map((r) => r.output);
  const raw = Math.max(...inp, ...out, 1),
    unit = 10 ** Math.floor(Math.log10(raw)),
    max = Math.ceil(raw / unit) * unit;
  const left = 40,
    right = 615,
    top = 10,
    bottom = 162;
  const x = (i) => left + ((right - left) * i) / Math.max(1, values.length - 1);
  const y = (n) => bottom - ((bottom - top) * n) / max;
  function path(arr) {
    return arr
      .map((n, i) => (i ? "L" : "M") + x(i).toFixed(2) + " " + y(n).toFixed(2))
      .join(" ");
  }
  const area =
    path(inp) +
    " L" +
    x(inp.length - 1) +
    " " +
    bottom +
    " L" +
    left +
    " " +
    bottom +
    " Z";
  const lines = Array.from({ length: 5 }, (_, i) => {
    const v = (max * i) / 4;
    return (
      '<line class="gridline" x1="' +
      left +
      '" x2="' +
      right +
      '" y1="' +
      y(v) +
      '" y2="' +
      y(v) +
      '"/><text x="0" y="' +
      (y(v) + 3) +
      '">' +
      short(v) +
      "</text>"
    );
  }).join("");
  const ticks = [
    ...new Set(
      Array.from({ length: 5 }, (_, i) =>
        Math.round((i * (values.length - 1)) / 4),
      ),
    ),
  ]
    .map(
      (j, i, arr) =>
        '<text x="' +
        x(j) +
        '" y="184" text-anchor="' +
        (i === 0 ? "start" : i === arr.length - 1 ? "end" : "middle") +
        '">' +
        day(values[j].date) +
        "</text>",
    )
    .join("");
  return (
    '<section class="card panel"><div class="panel-head"><div><h2>Token-Verlauf</h2><p class="sub">Eingabe und Ausgabe im Zeitverlauf</p></div><div class="seg">' +
    ["Tag", "Woche"]
      .map(
        (v) =>
          '<button data-mode="' +
          v +
          '" class="' +
          (v === chartMode ? "selected" : "") +
          '" aria-pressed="' +
          (v === chartMode) +
          '">' +
          v +
          "</button>",
      )
      .join("") +
    '</div></div><div class="legend"><span><i class="dot"></i>Eingabe inkl. Cache</span><span><i class="dot purple"></i>Ausgabe</span></div><svg class="chart" role="img" aria-label="Token-Verlauf in ' +
    values.length +
    ' Abschnitten" viewBox="0 0 625 191" preserveAspectRatio="none"><defs><linearGradient id="fade" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#ff9967" stop-opacity=".35"/><stop offset="100%" stop-color="#ff9967" stop-opacity=".025"/></linearGradient></defs>' +
    lines +
    '<path d="' +
    area +
    '" fill="url(#fade)"/><path d="' +
    path(inp) +
    '" fill="none" stroke="#ff9967" stroke-width="2.6" stroke-linejoin="round"/><path d="' +
    path(out) +
    '" fill="none" stroke="#b199ff" stroke-width="2" stroke-linejoin="round"/>' +
    ticks +
    "</svg></section>"
  );
}
function agentChart(m) {
  let offset = 0;
  const share = (k) =>
    ((m.byAgent[k]?.tokens || 0) / Math.max(1, m.total.tokens)) * 100;
  const arcs = Object.keys(names)
    .map((k) => {
      const v = share(k),
        o = offset;
      offset += v;
      return (
        '<circle cx="60" cy="60" r="47" fill="none" stroke="' +
        colors[k] +
        '" stroke-width="11" pathLength="100" stroke-dasharray="' +
        Math.max(v - 1.2, 0) +
        " " +
        (100 - Math.max(v - 1.2, 0)) +
        '" stroke-dashoffset="' +
        -o +
        '" transform="rotate(-90 60 60)"/>'
      );
    })
    .join("");
  return (
    '<section class="card panel"><div class="panel-head"><div><h2>Agentenverteilung</h2><p class="sub">Anteil am Token-Verbrauch</p></div>' +
    icon("layers") +
    '</div><div class="donut-wrap"><svg class="donut" viewBox="0 0 120 120" aria-hidden="true"><circle cx="60" cy="60" r="47" fill="none" stroke="#303136" stroke-width="11"/>' +
    arcs +
    '</svg><div class="donut-label"><b>' +
    Object.keys(m.byAgent).length +
    '</b><small>Agenten</small></div></div><div class="distribution">' +
    Object.keys(names)
      .map(
        (k) =>
          '<button data-agent="' +
          k +
          '"><i class="dot ' +
          { codex: "", claude: "purple", gemini: "green" }[k] +
          '"></i><span>' +
          names[k] +
          "</span><b>" +
          Math.round(share(k)) +
          " %</b></button>",
      )
      .join("") +
    "</div></section>"
  );
}
function heatmap() {
  const rows = metrics(heatDays).daily,
    max = Math.max(...rows.map((r) => r.tokens), 1),
    blank = (new Date(rows[0].date + "T12:00").getDay() + 6) % 7;
  const cells = rows
    .map(
      (r) =>
        '<i data-level="' +
        (r.tokens ? Math.max(1, Math.ceil((r.tokens / max) * 4)) : 0) +
        '" title="' +
        day(r.date) +
        " · " +
        fmt(r.tokens) +
        ' Tokens"></i>',
    )
    .join("");
  return (
    '<section class="card panel"><div class="panel-head"><div><h2>Aktivitäts-Heatmap</h2><p class="sub">Täglicher Token-Verbrauch</p></div>' +
    selectBox(
      "heatDays",
      [30, 90, 180, 365].map((d) => option(d, d + " Tage", heatDays)).join(""),
      "calendar",
      "Heatmap-Zeitraum",
    ) +
    '</div><div class="heat"><div class="heat-days"><span>Mo</span><span>Mi</span><span>Fr</span><span>So</span></div><div class="heat-grid">' +
    "<i data-blank></i>".repeat(blank) +
    cells +
    '</div></div><div class="heat-labels tiny"><span>' +
    day(rows[0].date) +
    "</span><span>" +
    day(rows.at(-1).date) +
    '</span></div><div class="heat-key">Weniger<i class="swatch"></i><i class="swatch l1"></i><i class="swatch l2"></i><i class="swatch l3"></i><i class="swatch l4"></i>Mehr</div></section>'
  );
}
function filteredChats() {
  return data.chats
    .filter(
      (c) =>
        (!agent || agent === c.agent) && (!project || project === c.projectId),
    )
    .sort((a, b) =>
      (b.messages.at(-1)?.at || "").localeCompare(a.messages.at(-1)?.at || ""),
    );
}
function chatRow(c) {
  return (
    '<button class="row" data-chat="' +
    esc(c.id) +
    '">' +
    agentIcon(c.agent) +
    '<span class="row-main"><strong>' +
    esc(c.title) +
    "</strong><small>" +
    esc(names[c.agent]) +
    " · " +
    esc(data.projects.find((p) => p.id === c.projectId)?.name) +
    "</small></span>" +
    icon("arrow") +
    "</button>"
  );
}
function recentChats() {
  return (
    '<section class="card panel"><div class="panel-head"><div><h2>Letzte Chats</h2><p class="sub">Zuletzt bearbeitete Unterhaltungen</p></div><button class="link" data-page="Chats">Alle</button></div>' +
    (filteredChats().slice(0, 3).map(chatRow).join("") ||
      '<p class="empty">Keine Chats in dieser Auswahl.</p>') +
    "</section>"
  );
}
function projectBreakdown(m) {
  return (
    '<section class="card panel bottom-panel"><h2>Verbrauch pro Projekt</h2>' +
    data.projects
      .filter((p) => !project || p.id === project)
      .map((p) => {
        const r = m.byProject[p.id];
        return (
          '<button class="row" data-project="' +
          esc(p.id) +
          '"><span class="row-main"><strong>' +
          esc(p.name) +
          "</strong></span><small>" +
          fmt(r?.tokens || 0) +
          " Tokens · " +
          (r?.unpriced ? "Teilbetrag " : "") +
          money(r?.usd || 0, "USD") +
          "</small>" +
          icon("arrow") +
          "</button>"
        );
      })
      .join("") +
    "</section>"
  );
}
function projectsPage() {
  return (
    heading(
      "Projekte",
      "Deine Arbeitsbereiche und zugehörigen Unterhaltungen.",
      action("newProject", "Neues Projekt", "plus", "btn primary"),
    ) +
    '<div class="list">' +
    (data.projects
      .map(
        (p) =>
          '<button class="card item-card spread" data-project="' +
          esc(p.id) +
          '"><span class="project-icon">' +
          icon("folder") +
          '</span><span class="row-main"><b>' +
          esc(p.name) +
          '</b><small class="sub"> · ' +
          data.chats.filter((c) => c.projectId === p.id).length +
          " Chats</small></span>" +
          icon("arrow") +
          "</button>",
      )
      .join("") ||
      '<p class="empty">Lege dein erstes Projekt an, um Chats zuzuordnen.</p>') +
    "</div>"
  );
}
function chatsPage() {
  return (
    heading(
      "Chats",
      "Unterhaltungen und Entscheidungen in deinen Projekten.",
      action("import", "Chat importieren", "import") +
        action("newChat", "Neuer Chat", "plus", "btn primary"),
    ) +
    '<div class="actions filters">' +
    contextFilters() +
    '</div><section class="card panel"><h2>Projekt-Chats</h2>' +
    (filteredChats().map(chatRow).join("") ||
      '<p class="empty">Keine Chats in dieser Auswahl.</p>') +
    "</section>"
  );
}
function chatDetail() {
  const c = data.chats.find((x) => x.id === chatId);
  if (!c) return chatsPage();
  const p = data.projects.find((x) => x.id === c.projectId);
  return (
    action("backChats", "Alle Chats", "back", "link back") +
    heading(
      c.title,
      p.name + " · " + names[c.agent],
      action("newChat", "Neuer Chat", "plus"),
    ) +
    '<section class="card panel conversation"><div class="inline conversation-header">' +
    agentIcon(c.agent) +
    "<h2>" +
    esc(names[c.agent]) +
    "</h2></div>" +
    (c.messages
      .map(
        (m) =>
          '<article class="message ' +
          (m.role === "user" ? "user" : "") +
          '"><strong>' +
          esc(m.role === "user" ? "Du" : names[c.agent]) +
          "</strong>" +
          (m.at ? ' <small class="tiny">' + esc(day(m.at)) + "</small>" : "") +
          "<p>" +
          esc(m.text) +
          "</p></article>",
      )
      .join("") ||
      '<p class="empty">Schreibe die erste Anweisung an ' +
        esc(names[c.agent]) +
        ".</p>") +
    (!real
      ? '<p class="notice-text">Beispielunterhaltung. Öffne deinen Tresor, um eigene Chats zu starten.</p>'
      : !getAgentDesktop()
        ? '<p class="notice-text">Verbinde den lokalen Companion in den Einstellungen oder öffne die Desktop-App, um Nachrichten zu senden.</p>'
        : "") +
    (running
      ? '<div class="reply-pending" role="status"><span class="typing-dots" aria-hidden="true"><i></i><i></i><i></i></span>' +
        esc(names[c.agent]) +
        " antwortet …</div>"
      : "") +
    '<form class="form" id="send"><label>Anweisung oder Entscheidung<textarea name="prompt" required maxlength="64000" placeholder="Nachricht an ' +
    esc(names[c.agent]) +
    ' …"></textarea></label><div class="actions"><button class="btn primary" ' +
    (running ? "disabled" : "") +
    ">" +
    icon("right") +
    "Nachricht senden" +
    '</button></div><p class="error" role="alert"></p></form></section>'
  );
}
function settings() {
  const connected = !!getAgentDesktop(),
    status = safeStatus(),
    models = [
      ...new Set([
        ...Object.keys(data.prices),
        ...data.events.map((x) => x.model).filter(Boolean),
      ]),
    ];
  return (
    heading(
      "Einstellungen",
      "Verbindungen, Zugangsschutz und API-Gegenwerte verwalten.",
    ) +
    '<div class="settings-grid"><section class="card panel"><h2>Privater Tresor</h2><p class="sub">Speichert Projekte, Nachrichten und Verbrauch verschlüsselt auf diesem Gerät. Nach 15 Minuten Inaktivität sperrt er sich automatisch.</p>' +
    action(
      "vault",
      real
        ? "Tresor sperren"
        : status.exists
          ? "Tresor entsperren"
          : "Tresor einrichten",
      "lock",
    ) +
    '</section><section class="card panel"><h2>Lokale Agenten verbinden</h2><p class="sub">Installiere die Agenten-CLIs auf deinem Rechner. Melde dich dort mit deinem Anbieter-Konto an und starte den Agentfolio-Companion für deinen Projektordner.</p>' +
    (connected
      ? '<span class="badge">Verbunden</span> ' +
        (!window.agentDesktop ? action("disconnect", "Trennen") : "") +
        action("providers", "CLI-Status prüfen")
      : '<form class="form" id="pair"><label>Token aus dem Companion<input name="token" type="password" required autocomplete="off"></label><button class="btn">Verbinden</button></form>') +
    '<div id="providers"></div></section><section class="card panel"><h2>Modellpreise</h2><p class="sub">USD pro Million Tokens laut gewähltem API-Tarif. Der Gegenwert ist eine Schätzung für die API-Nutzung. Demo-Tarife dienen als Beispiel.</p><form class="form" id="prices"><label>Modell<input list="models" id="rate-model" name="model" required maxlength="160" placeholder="Exakte Modell-ID"><datalist id="models">' +
    models.map((k) => option(k, k, "")).join("") +
    "</datalist></label>" +
    [
      ["input", "Eingabe ohne Cache"],
      ["output", "Ausgabe"],
      ["cached", "Cache-Lesen"],
      ["cacheWrite", "Cache-Schreiben"],
    ]
      .map(
        ([k, t]) =>
          "<label>" +
          t +
          '<input name="' +
          k +
          '" type="number" step="any" min="0" required></label>',
      )
      .join("") +
    '<button class="btn">Tarif speichern</button></form></section><section class="card panel"><h2>Wechselkurs</h2><p class="sub">Der eingegebene Kurs gilt für alle angezeigten EUR-Schätzungen.</p><form class="form" id="exchange"><label>EUR pro USD<input name="rate" type="number" step="any" min="0.000001" required value="' +
    esc(data.usdToEur ?? "") +
    '"></label><button class="btn">Wechselkurs speichern</button></form></section></div>'
  );
}
function close() {
  if (dialog.open) dialog.close();
  dialog.replaceChildren();
}
function modal(title, body) {
  close();
  dialog.innerHTML =
    '<div class="dialog-head"><h2 id="modal-title">' +
    esc(title) +
    '</h2><button class="iconbtn" data-action="close" aria-label="Schließen">' +
    icon("close") +
    "</button></div>" +
    body +
    '<p class="error" role="alert"></p>';
  dialog.setAttribute("aria-labelledby", "modal-title");
  dialog.showModal();
}
function vaultModal() {
  if (real) {
    lock();
    return;
  }
  const s = safeStatus();
  modal(
    s.exists ? "Tresor entsperren" : "Privaten Workspace einrichten",
    '<p class="sub">Der lokale Tresor schützt deine Daten auf diesem Gerät. Bewahre deinen Zugang sicher auf. Das Löschen der Browserdaten entfernt den Tresor.</p><form class="form" id="vault">' +
      (s.exists
        ? ""
        : '<label>Entsperrmethode<select name="method" data-change="method">' +
          option("passkey", "Passkey", "passkey") +
          option("password", "Passwort", "passkey") +
          "</select></label>") +
      '<label id="password-label" class="' +
      (s.method === "password" ? "" : "hide") +
      '">Passwort (mind. 16 Zeichen)<input name="password" type="password" autocomplete="' +
      (s.exists ? "current-password" : "new-password") +
      '" minlength="16"></label><button class="btn primary">' +
      icon("lock") +
      (s.exists ? "Entsperren" : "Tresor anlegen") +
      "</button></form>",
  );
}
function requiresReal() {
  if (real) return true;
  vaultModal();
  return false;
}
function projectModal() {
  if (requiresReal())
    modal(
      "Neues Projekt",
      '<form class="form" id="project"><label>Projektname<input name="name" required maxlength="100" placeholder="z. B. Kundenportal" autofocus></label><button class="btn primary">Projekt anlegen</button></form>',
    );
}
function newChatModal(importing) {
  if (!requiresReal()) return;
  if (!data.projects.length) {
    projectModal();
    notify("Lege zuerst dein Projekt an.");
    return;
  }
  modal(
    importing ? "Projekt-Chat importieren" : "Neuer Chat",
    '<form class="form" id="' +
      (importing ? "import" : "newChat") +
      '"><label>Projekt<select name="project" required>' +
      projectOptions(project) +
      "</select></label>" +
      (importing
        ? '<p class="sub">Lokale Protokolle von Codex, Claude Code oder Gemini CLI (JSON oder JSONL, bis 16 MiB).</p><label>Datei auswählen<input type="file" name="file" accept=".json,.jsonl" required></label>'
        : '<label>Agent<select name="agent">' +
          agentOptions(agent) +
          '</select></label><label>Chat-Titel<input name="title" maxlength="160" required placeholder="Woran arbeitest du?"></label>') +
      '<button class="btn primary">' +
      (importing ? "Importieren" : "Chat anlegen") +
      "</button></form>",
  );
}
async function mutate(fn) {
  const snapshot = structuredClone(data),
    generation = epoch;
  fn(snapshot);
  await saveVault(snapshot);
  if (!real || epoch !== generation) throw Error("Der Tresor wurde gesperrt.");
  data = snapshot;
}
let mutationQueue = Promise.resolve();
function update(fn) {
  const e = epoch;
  const job = mutationQueue.then(() => {
    if (!real || epoch !== e) throw Error("Tresor gesperrt.");
    return mutate(fn);
  });
  mutationQueue = job.catch(() => {});
  return job;
}
async function submit(form) {
  const vals = new FormData(form),
    v = (k) => String(vals.get(k) || "").trim();
  switch (form.id) {
    case "vault": {
      const s = safeStatus();
      let saved = null;
      if (s.exists)
        saved = await unlockVault(String(vals.get("password") || ""));
      else await createVault(v("method"), String(vals.get("password") || ""));
      epoch++;
      real = true;
      data = saved || empty();
      project = "";
      agent = "";
      chatId = "";
      close();
      resetTimer();
      render();
      notify("Privater Workspace geöffnet.");
      break;
    }
    case "project": {
      if (!v("name")) throw Error("Projektname fehlt.");
      const id = crypto.randomUUID();
      await update((d) => d.projects.push({ name: v("name"), id }));
      close();
      project = id;
      go("Projekte");
      break;
    }
    case "newChat": {
      if (!v("title")) throw Error("Titel fehlt.");
      const id = crypto.randomUUID();
      await update((d) =>
        d.chats.push({
          id,
          title: v("title"),
          projectId: v("project"),
          agent: v("agent"),
          messages: [],
        }),
      );
      close();
      view = "Chats";
      chatId = id;
      render();
      break;
    }
    case "import": {
      const e = epoch,
        file = vals.get("file");
      if (!file || file.size > 16 * 1024 * 1024)
        throw Error("Datei ist zu groß.");
      const source = await file.text(),
        c = parseTranscript(source),
        digest = await crypto.subtle.digest(
          "SHA-256",
          new TextEncoder().encode(source),
        );
      const signature = Array.from(new Uint8Array(digest), (n) =>
          n.toString(16).padStart(2, "0"),
        ).join(""),
        id = crypto.randomUUID();
      if (epoch !== e) throw Error("Tresor gesperrt.");
      await update((d) => {
        if (
          d.chats.some(
            (x) =>
              x.agent === c.agent &&
              (x.signature === signature ||
                (c.sessionId && c.sessionId === x.sessionId)),
          )
        )
          throw Error("Dieser Chat wurde bereits importiert.");
        d.chats.push({
          id,
          signature,
          projectId: v("project"),
          agent: c.agent,
          sessionId: c.sessionId,
          messages: c.messages,
          title: (c.messages[0]?.text || file.name).slice(0, 100),
        });
        for (const event of c.events || [])
          d.events.push({
            ...event,
            agent: c.agent,
            chatId: id,
            projectId: v("project"),
          });
      });
      close();
      chatId = id;
      view = "Chats";
      render();
      notify("Chat importiert.");
      break;
    }
    case "pair": {
      await pairCompanion(v("token"));
      form.reset();
      render();
      notify("Companion verbunden.");
      break;
    }
    case "prices": {
      if (!requiresReal()) return;
      const model = v("model");
      if (!model) throw Error("Modell-ID fehlt.");
      const rate = Object.fromEntries(
        ["input", "output", "cached", "cacheWrite"].map((k) => [
          k,
          Number(v(k)),
        ]),
      );
      if (Object.values(rate).some((n) => !Number.isFinite(n) || n < 0))
        throw Error("Ungültiger Preis.");
      await update((d) =>
        Object.defineProperty(d.prices, model, {
          value: rate,
          enumerable: true,
          writable: true,
          configurable: true,
        }),
      );
      render();
      notify("Modellpreis gespeichert.");
      break;
    }
    case "exchange": {
      if (!requiresReal()) return;
      const rate = Number(v("rate"));
      if (!Number.isFinite(rate) || rate <= 0)
        throw Error("Ungültiger Wechselkurs.");
      await update((d) => {
        d.usdToEur = rate;
      });
      render();
      notify("Wechselkurs gespeichert.");
      break;
    }
    case "send": {
      if (!requiresReal()) return;
      const api = getAgentDesktop();
      if (!api) {
        go("Einstellungen");
        notify("Verbinde zuerst den lokalen Companion.");
        return;
      }
      if (running) return;
      const e = epoch,
        c = data.chats.find((x) => x.id === chatId),
        prompt = v("prompt");
      if (!prompt) throw Error("Nachricht ist leer.");
      let saved = false;
      running = true;
      try {
        if (!bindings.has(c.projectId)) {
          const selected = await api.chooseProject();
          if (!selected) return;
          if (epoch !== e) throw Error("Tresor gesperrt.");
          bindings.set(c.projectId, selected.id);
        }
        render();
        const result = await api.run({
          projectId: bindings.get(c.projectId),
          agent: c.agent,
          prompt,
          ...(c.sessionId ? { sessionId: c.sessionId } : {}),
        });
        if (e !== epoch) return;
        await update((d) => {
          const target = d.chats.find((x) => x.id === c.id),
            at = new Date().toISOString();
          target.messages.push(
            { role: "user", text: prompt, at },
            { role: "assistant", text: result.text, at },
          );
          target.sessionId = result.sessionId || target.sessionId;
          d.events.push({
            at,
            agent: c.agent,
            model: result.model,
            projectId: c.projectId,
            chatId: c.id,
            ...(result.usage || {}),
          });
        });
        saved = true;
        notify("Antwort gespeichert.");
      } finally {
        if (e === epoch) {
          running = false;
          render();
          if (!saved && chatId === c.id) {
            const field = document.querySelector("#send textarea");
            if (field) field.value = prompt;
          }
        }
      }
      break;
    }
  }
}
async function launch(a) {
  if (a === "menu") {
    shell.classList.toggle("menu-open");
    return;
  }
  if (a === "vault") return vaultModal();
  if (a === "close") return close();
  if (a === "newProject") return projectModal();
  if (a === "newChat" || a === "import") return newChatModal(a === "import");
  if (a === "backChats") return go("Chats");
  if (a === "disconnect") {
    disconnectCompanion();
    bindings.clear();
    render();
    return;
  }
  if (a === "providers") {
    const rows = await getAgentDesktop().providers();
    const el = document.querySelector("#providers");
    if (el)
      el.innerHTML = rows
        .map(
          (r) =>
            '<div class="row"><span>' +
            esc(names[r.agent]) +
            "<br><code>" +
            esc(r.loginCommand) +
            "</code></span><small>" +
            (r.installed ? "Installiert" : "Fehlt") +
            "</small></div>",
        )
        .join("");
  }
}
function errorMsg(err) {
  const msg = String(err?.message || err);
  const target = dialog.open ? dialog.querySelector(".error") : null;
  if (target) target.textContent = msg;
  else notify(msg);
}
document.addEventListener("click", (e) => {
  const b = e.target.closest("button");
  if (!b) return;
  if (b.dataset.action) {
    launch(b.dataset.action).catch(errorMsg);
    return;
  }
  if (b.dataset.page) {
    project = "";
    agent = "";
    go(b.dataset.page);
    return;
  }
  if (b.dataset.agent) {
    agent = b.dataset.agent;
    project = "";
    go("Statistiken");
    return;
  }
  if (b.dataset.project) {
    project = b.dataset.project;
    agent = "";
    go("Chats");
    return;
  }
  if (b.dataset.chat) {
    chatId = b.dataset.chat;
    view = "Chats";
    render();
    window.scrollTo(0, 0);
    return;
  }
  if (b.dataset.mode) {
    chartMode = b.dataset.mode;
    render();
  }
});
document.addEventListener("change", (e) => {
  const el = e.target,
    k = el.dataset.change;
  if (k === "method") {
    const show = el.value === "password";
    document.querySelector("#password-label").classList.toggle("hide", !show);
    dialog.querySelector("[name=password]").required = show;
    return;
  }
  if (el.id === "rate-model") {
    const r = Object.hasOwn(data.prices, el.value) ? data.prices[el.value] : {};
    for (const b of ["input", "output", "cached", "cacheWrite"])
      el.form.elements[b].value = r[b] ?? "";
    return;
  }
  if (!k) return;
  if (k === "days") days = Number(el.value);
  if (k === "heatDays") heatDays = Number(el.value);
  if (k === "agent") agent = el.value;
  if (k === "project") project = el.value;
  render();
});
document.addEventListener("submit", async (e) => {
  e.preventDefault();
  const f = e.target,
    b = f.querySelector("button");
  if (b) b.disabled = true;
  try {
    await submit(f);
  } catch (err) {
    errorMsg(err);
  } finally {
    if (b) b.disabled = false;
  }
});
dialog.addEventListener("close", () => {
  if (!dialog.open) dialog.replaceChildren();
});
window.addEventListener("pagehide", () => {
  if (real) lock();
});
render();
