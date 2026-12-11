import http from "node:http";
import { randomBytes, timingSafeEqual } from "node:crypto";
import { realpath, stat } from "node:fs/promises";
import { basename, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { parseArgs } from "node:util";
import { providerInfo, runAgent } from "../bridge/providers.mjs";

const HOST = "127.0.0.1";
const PORT = 43129;
const maxBody = 256 * 1024;
const agents = new Set(["codex", "claude", "gemini"]);

function allowedOrigin(value) {
  const url = new URL(value);
  const local = ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
  if (
    value !== url.origin ||
    !(url.protocol === "https:" || (local && url.protocol === "http:"))
  ) {
    throw Error(
      "Origin muss ein genauer HTTPS-Ursprung ohne Pfad sein. Lokal ist HTTP mit localhost erlaubt.",
    );
  }
  return value;
}
function httpError(status, message) {
  return Object.assign(new Error(message), { status });
}
async function readJson(req) {
  if (
    req.headers["content-type"]?.split(";")[0].trim().toLowerCase() !==
    "application/json"
  ) {
    throw httpError(415, "JSON erforderlich.");
  }
  const chunks = [];
  let size = 0;
  for await (const chunk of req.iterator({ destroyOnReturn: false })) {
    size += chunk.length;
    if (size > maxBody) throw httpError(413, "Nachricht zu groß.");
    chunks.push(chunk);
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } catch {
    throw httpError(400, "Ungültiges JSON.");
  }
}
function send(res, status, data) {
  if (res.destroyed || res.writableEnded) return;
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8" });
  res.end(data ? JSON.stringify(data) : undefined);
}

export function companion({
  origin,
  cwd,
  token,
  providers = providerInfo,
  run = runAgent,
}) {
  allowedOrigin(origin);
  const expected = Buffer.from("Bearer " + token);
  const sessions = new Map();
  let active = false;
  let windowStart = 0,
    requests = 0;
  const server = http.createServer(
    { maxHeaderSize: 8192, headersTimeout: 10000, requestTimeout: 20000 },
    async (req, res) => {
      res.setHeader("Cache-Control", "no-store");
      res.setHeader("X-Content-Type-Options", "nosniff");
      try {
        if (
          req.headers.host !== HOST + ":" + req.socket.localPort ||
          req.headers.origin !== origin
        ) {
          throw httpError(403, "Ursprung nicht freigegeben.");
        }
        const method =
          req.url === "/providers" ? "GET" : req.url === "/run" ? "POST" : null;
        if (!method) throw httpError(404, "Unbekannter Pfad.");
        res.setHeader("Access-Control-Allow-Origin", origin);
        res.setHeader(
          "Vary",
          "Origin, Access-Control-Request-Method, Access-Control-Request-Headers, Access-Control-Request-Private-Network",
        );
        if (req.method === "OPTIONS") {
          const headers = (req.headers["access-control-request-headers"] || "")
            .toLowerCase()
            .split(",")
            .map((x) => x.trim());
          if (
            req.headers["access-control-request-method"] !== method ||
            !headers.includes("authorization") ||
            headers.some((x) => !["authorization", "content-type"].includes(x))
          ) {
            throw httpError(403, "Vorabanfrage abgelehnt.");
          }
          res.setHeader("Access-Control-Allow-Methods", method);
          res.setHeader(
            "Access-Control-Allow-Headers",
            "Authorization, Content-Type",
          );
          if (
            req.headers["access-control-request-private-network"] === "true"
          ) {
            res.setHeader("Access-Control-Allow-Private-Network", "true");
          }
          send(res, 204);
          return;
        }
        if (req.method !== method)
          throw httpError(405, "Methode nicht erlaubt.");
        const given = Buffer.from(req.headers.authorization || "");
        if (
          given.length !== expected.length ||
          !timingSafeEqual(given, expected)
        )
          throw httpError(401, "Kopplungscode ungültig.");
        if (Date.now() - windowStart >= 60000) {
          windowStart = Date.now();
          requests = 0;
        }
        if (++requests > 120) throw httpError(429, "Zu viele Anfragen.");
        if (method === "GET") {
          send(res, 200, {
            providers: await providers(),
            projectName: basename(cwd),
          });
          return;
        }
        if (active) throw httpError(409, "Ein Agent antwortet bereits.");
        active = true;
        const controller = new AbortController();
        res.once("close", () => controller.abort());
        try {
          const body = await readJson(req);
          if (
            !body ||
            Object.keys(body).some(
              (k) => !["agent", "sessionId", "prompt"].includes(k),
            ) ||
            !agents.has(body.agent) ||
            typeof body.prompt !== "string" ||
            !body.prompt.trim() ||
            body.prompt.length > 64000
          ) {
            throw httpError(400, "Ungültige Chat-Anfrage.");
          }
          if (
            body.sessionId != null &&
            sessions.get(body.sessionId) !== body.agent
          ) {
            throw httpError(
              400,
              "Sitzung unbekannt. Bitte einen neuen Chat starten.",
            );
          }
          if (body.sessionId == null && sessions.size >= 256)
            throw httpError(
              409,
              "Sitzungslimit erreicht. Companion neu starten.",
            );
          const answer = await run(
            {
              agent: body.agent,
              prompt: body.prompt,
              sessionId: body.sessionId,
              cwd,
            },
            { signal: controller.signal },
          );
          if (answer.sessionId) {
            if (body.sessionId && answer.sessionId !== body.sessionId)
              sessions.delete(body.sessionId);
            sessions.set(answer.sessionId, body.agent);
          }
          send(res, 200, answer);
        } finally {
          active = false;
        }
      } catch (error) {
        // The response must never contain server paths, CLI stderr, or secrets.
        send(res, error.status ?? 502, {
          error: error.status
            ? error.message
            : "Anbieteraufruf fehlgeschlagen. Prüfe CLI-Anmeldung, Version und Kontingent im Terminal.",
        });
      }
    },
  );
  server.maxConnections = 16;
  server.maxRequestsPerSocket = 120;
  return server;
}
async function start() {
  const { values } = parseArgs({
    options: { origin: { type: "string" }, project: { type: "string" } },
  });
  if (!values.origin || !values.project)
    throw Error(
      "Aufruf: node companion/server.mjs --origin https://deine-domain.at --project ./projekt",
    );
  const cwd = await realpath(resolve(values.project));
  if (!(await stat(cwd)).isDirectory())
    throw Error("Projekt muss ein Ordner sein.");
  const token = randomBytes(32).toString("base64url");
  const server = companion({ origin: values.origin, cwd, token });
  server.once("error", (err) => {
    console.error("Companion konnte nicht starten:", err.code);
    process.exitCode = 1;
  });
  server.listen(PORT, HOST, () => {
    console.log(
      "Agentfolio Companion · " + values.origin + " · Projekt " + basename(cwd),
    );
    console.log(
      "Privater Kopplungscode (nur in Agentfolio eingeben): " + token,
    );
    console.log("Strg+C beendet die Verbindung.");
  });
}
if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  start().catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
}
