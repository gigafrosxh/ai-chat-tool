import {
  app,
  BrowserWindow,
  dialog,
  ipcMain,
  protocol,
  session,
} from "electron";
import { randomUUID } from "node:crypto";
import { basename, join } from "node:path";
import { open, realpath } from "node:fs/promises";
import { providerInfo, runAgent } from "../bridge/providers.mjs";
import { parseTranscript } from "../bridge/history.mjs";
import { verifyWindow } from "./smoke.mjs";
import { assetResponse } from "./assets.mjs";

protocol.registerSchemesAsPrivileged([
  {
    scheme: "agentfolio",
    privileges: { standard: true, secure: true, supportFetchAPI: true },
  },
]);
const home = "agentfolio://workspace/index.html";
const projects = new Map(),
  pending = new Map();
let window;
function handler(name, callback) {
  ipcMain.handle(name, (event, ...args) => {
    if (
      !window ||
      event.sender !== window.webContents ||
      event.senderFrame !== window.webContents.mainFrame ||
      event.senderFrame.url !== home
    )
      throw Error("Unbekannter Aufrufer.");
    return callback(...args);
  });
}
function start() {
  protocol.handle("agentfolio", (request) =>
    new URL(request.url).hostname === "workspace"
      ? assetResponse(join(app.getAppPath(), "dist"), request.url)
      : new Response(null, { status: 403 }),
  );
  session.defaultSession.setPermissionRequestHandler(
    (_contents, _permission, respond) => respond(false),
  );
  handler("providers", () => providerInfo());
  handler("choose-project", async () => {
    const picked = await dialog.showOpenDialog(window, {
      title: "Projektordner für lokale Agenten auswählen",
      properties: ["openDirectory"],
    });
    if (picked.canceled) return null;
    const dir = await realpath(picked.filePaths[0]);
    for (const [id, path] of projects)
      if (path === dir) return { id, name: basename(dir) };
    const id = randomUUID();
    projects.set(id, dir);
    return { id, name: basename(dir) };
  });
  handler("run-agent", async ({ projectId, agent, prompt, sessionId }) => {
    const cwd = projects.get(projectId);
    if (
      !cwd ||
      !["codex", "claude", "gemini"].includes(agent) ||
      typeof prompt !== "string" ||
      !prompt.trim() ||
      prompt.length > 64000 ||
      (sessionId != null &&
        (typeof sessionId !== "string" ||
          !/^[A-Za-z0-9_-]{1,128}$/.test(sessionId)))
    )
      throw Error(
        "Projekt oder Nachricht ungültig. Bitte Projektordner auswählen.",
      );
    if (pending.has(projectId))
      throw Error("In diesem Projekt antwortet bereits ein Agent.");
    const controller = new AbortController();
    pending.set(projectId, controller);
    try {
      return await runAgent(
        { agent, cwd, prompt, sessionId },
        { signal: controller.signal },
      );
    } finally {
      pending.delete(projectId);
    }
  });
  handler("import-history", async () => {
    const picked = await dialog.showOpenDialog(window, {
      title: "Lokalen Chatverlauf importieren",
      properties: ["openFile"],
      filters: [{ name: "Transkript", extensions: ["json", "jsonl"] }],
    });
    if (picked.canceled) return null;
    const file = await open(picked.filePaths[0], "r");
    try {
      const size = (await file.stat()).size;
      if (size > 16 * 1024 * 1024) throw Error("Datei ist größer als 16 MiB.");
      const source = await file.readFile("utf8");
      return parseTranscript(source);
    } finally {
      await file.close();
    }
  });
  function createWindow() {
    window = new BrowserWindow({
      width: 1320,
      height: 880,
      minWidth: 640,
      show: false,
      webPreferences: {
        preload: join(import.meta.dirname, "preload.cjs"),
        contextIsolation: true,
        sandbox: true,
        nodeIntegration: false,
        webSecurity: true,
        webviewTag: false,
      },
    });
    window.removeMenu();
    window.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
    window.webContents.on("will-navigate", (e) => e.preventDefault());
    window.webContents.on("will-attach-webview", (e) => e.preventDefault());
    window.once("ready-to-show", () => window.show());
    window.on("closed", () => {
      window = null;
      for (const controller of pending.values()) controller.abort();
      projects.clear();
    });
    if (process.argv.includes("--agentfolio-smoke")) {
      const timeout = setTimeout(() => app.exit(1), 45000);
      window
        .loadURL(home)
        .then(() => verifyWindow(window))
        .then(() => {
          clearTimeout(timeout);
          app.exit(0);
        })
        .catch((error) => {
          console.error(error);
          app.exit(1);
        });
    } else window.loadURL(home);
  }
  createWindow();
  app.on("activate", () => {
    if (!window) createWindow();
  });
  app.on("window-all-closed", () => {
    if (process.platform !== "darwin") app.quit();
  });
}
app
  .whenReady()
  .then(start)
  .catch((error) => {
    console.error(error);
    app.exit(1);
  });
