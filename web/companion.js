const endpoint = "http://127.0.0.1:43129";
let paired = null;

async function request(path, token, body) {
  let response;
  try {
    response = await fetch(endpoint + path, {
      method: body ? "POST" : "GET",
      mode: "cors",
      credentials: "omit",
      cache: "no-store",
      redirect: "error",
      referrerPolicy: "no-referrer",
      headers: {
        Authorization: "Bearer " + token,
        ...(body ? { "Content-Type": "application/json" } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(body ? 195000 : 10000),
    });
  } catch {
    throw new Error(
      "Lokaler Companion nicht erreichbar. Startbefehl, freigegebene Website und Browserberechtigung für lokale Verbindungen prüfen.",
    );
  }
  const data = await response.json();
  if (!response.ok)
    throw new Error(
      typeof data.error === "string" ? data.error : "Verbindung abgelehnt.",
    );
  return data;
}

export async function pairCompanion(value) {
  const token = value.trim();
  if (!token || token.length > 256)
    throw new Error(
      "Bitte den Kopplungscode aus dem lokalen Terminal eingeben.",
    );
  const info = await request("/providers", token);
  if (!Array.isArray(info.providers) || typeof info.projectName !== "string")
    throw new Error("Unerwartete Antwort des Companion.");
  const project = { id: crypto.randomUUID(), name: info.projectName };
  const sessions = new Map();
  paired = Object.freeze({
    providers: async () => (await request("/providers", token)).providers,
    chooseProject: async () => ({ ...project }),
    run: async ({ projectId, agent, prompt, sessionId }) => {
      if (projectId !== project.id)
        throw new Error(
          "Bitte den freigegebenen Projektordner erneut verbinden.",
        );
      const current = sessions.get(sessionId) === agent ? sessionId : undefined;
      const answer = await request("/run", token, {
        agent,
        prompt,
        sessionId: current,
      });
      if (current) sessions.delete(current);
      if (answer.sessionId) sessions.set(answer.sessionId, agent);
      return answer;
    },
  });
  return paired;
}

export function disconnectCompanion() {
  paired = null;
}
export function getAgentDesktop() {
  return globalThis.agentDesktop ?? paired;
}
