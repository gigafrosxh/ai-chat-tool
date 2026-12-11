import { spawn } from "node:child_process";
import { constants } from "node:fs";
import {
  access,
  mkdtemp,
  readFile,
  rm,
  stat,
  writeFile,
} from "node:fs/promises";
import { delimiter, isAbsolute, join, relative } from "node:path";
import { homedir, tmpdir } from "node:os";

const configs = new Map([
  ["codex", ["codex login", "@openai/codex"]],
  ["claude", ["claude auth login", "@anthropic-ai/claude-code"]],
  ["gemini", ["gemini", "@google/gemini-cli"]],
]);
const uuid = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;

async function executable(file) {
  try {
    await access(file, constants.X_OK);
    return (await stat(file)).isFile();
  } catch {
    return false;
  }
}

async function resolveAgent(agent) {
  const windows = process.platform === "win32";
  const dirs = [
    ...(process.env.PATH || "").split(delimiter),
    join(homedir(), ".local", "bin"),
  ];
  if (!windows) dirs.push("/opt/homebrew/bin", "/usr/local/bin");
  for (const dir of dirs.filter(isAbsolute)) {
    const file = join(dir, windows ? agent + ".exe" : agent);
    if (await executable(file)) return [file, []];
    if (!windows) continue;
    // Run the official npm package's entry point directly. Never invoke cmd.exe.
    const pkg = join(dir, "node_modules", configs.get(agent)[1]);
    try {
      const manifest = JSON.parse(
        await readFile(join(pkg, "package.json"), "utf8"),
      );
      const entry = join(
        pkg,
        typeof manifest.bin === "string" ? manifest.bin : manifest.bin[agent],
      );
      if (relative(pkg, entry).startsWith("..") || !(await executable(entry)))
        continue;
      for (const nodeDir of dirs.filter(isAbsolute)) {
        const node = join(nodeDir, "node.exe");
        if (await executable(node)) return [node, [entry]];
      }
    } catch {
      /* Try the next installation on PATH. */
    }
  }
  return null;
}

export async function providerInfo() {
  return Promise.all(
    [...configs].map(async ([agent, [loginCommand]]) => ({
      agent,
      loginCommand,
      installed: Boolean(await resolveAgent(agent)),
    })),
  );
}

function argsFor(agent, sessionId, policyDir) {
  if (agent === "codex") {
    return [
      "-a",
      "never",
      "exec",
      "--ignore-user-config",
      "--ignore-rules",
      "-c",
      "mcp_servers={}",
      "-c",
      'web_search="disabled"',
      ...[
        "shell_tool",
        "unified_exec",
        "computer_use",
        "hooks",
        "plugins",
        "code_mode_host",
        "multi_agent",
      ].flatMap((feature) => ["--disable", feature]),
      "--sandbox",
      "read-only",
      "--json",
      "--skip-git-repo-check",
      ...(sessionId ? ["resume", sessionId] : []),
      "-",
    ];
  }
  if (agent === "claude") {
    return [
      "-p",
      "--tools",
      "",
      "--strict-mcp-config",
      "--settings",
      '{"disableAllHooks":true}',
      "--output-format",
      "json",
      ...(sessionId ? ["--resume", sessionId] : []),
    ];
  }
  return [
    "--admin-policy",
    join(policyDir, "chat.toml"),
    "--extensions",
    "none",
    "--allowed-mcp-server-names",
    "agentfolio-chat-disabled",
    "--approval-mode",
    "plan",
    "--output-format",
    "stream-json",
    ...(sessionId ? ["--resume", sessionId] : []),
  ];
}

const count = (n) => (Number.isSafeInteger(n) && n >= 0 ? n : 0);
function usageOf(usage, agent) {
  if (
    !Number.isSafeInteger(usage?.input_tokens) ||
    !Number.isSafeInteger(usage.output_tokens)
  )
    return null;
  const cached = count(
    usage.cached_input_tokens ?? usage.cache_read_input_tokens ?? usage.cached,
  );
  const cacheWrite = count(
    usage.cache_write_input_tokens ?? usage.cache_creation_input_tokens,
  );
  return {
    input: Math.max(
      0,
      count(usage.input_tokens) -
        (agent === "claude" ? 0 : cached + cacheWrite),
    ),
    output: count(usage.output_tokens),
    cached,
    cacheWrite,
  };
}

export function parseReply(agent, stdout) {
  let text = "",
    sessionId = null,
    usage = null,
    model = null,
    completed = false;
  if (agent === "claude") {
    const r = JSON.parse(stdout);
    if (r.type === "result" && !r.is_error && r.subtype === "success") {
      text = r.result;
      sessionId = r.session_id;
      usage = usageOf(r.usage, agent);
      model = Object.keys(r.modelUsage || {}).join(", ") || null;
      completed = true;
    }
  } else {
    for (const line of stdout.split(/\r?\n/).filter(Boolean)) {
      const e = JSON.parse(line);
      if (e.type === "thread.started") sessionId = e.thread_id;
      if (e.type === "init") {
        sessionId = e.session_id;
        model = e.model;
      }
      if (e.type === "item.completed" && e.item?.type === "agent_message")
        text += (text ? "\n\n" : "") + e.item.text;
      if (e.type === "message" && e.role === "assistant") text += e.content;
      if (
        e.type === "turn.completed" ||
        (e.type === "result" && e.status === "success")
      ) {
        usage = usageOf(e.usage || e.stats, agent);
        completed = true;
      }
    }
  }
  if (!completed || typeof text !== "string" || !text.trim())
    throw new Error("Die CLI hat keine vollständige Antwort geliefert.");
  return {
    text,
    sessionId: uuid.test(sessionId) ? sessionId : null,
    model,
    usage,
  };
}

export async function runAgent(
  { agent, prompt, sessionId, cwd },
  { signal } = {},
) {
  if (
    !configs.has(agent) ||
    typeof prompt !== "string" ||
    !prompt.trim() ||
    prompt.length > 64000 ||
    !isAbsolute(cwd) ||
    (sessionId != null && !uuid.test(sessionId))
  )
    throw new Error("Ungültige Chat-Anfrage.");
  const command = await resolveAgent(agent);
  if (!command)
    throw new Error(
      "Die offizielle CLI ist nicht installiert oder im PATH verfügbar.",
    );
  const policyDir =
    agent === "gemini"
      ? await mkdtemp(join(tmpdir(), "agentfolio-policy-"))
      : null;
  try {
    if (policyDir)
      await writeFile(
        join(policyDir, "chat.toml"),
        '[[rule]]\ntoolName = "*"\ndecision = "deny"\npriority = 999\n',
        { mode: 0o600 },
      );
    return await runProcess(command, argsFor(agent, sessionId, policyDir), {
      cwd,
      signal,
      agent,
      prompt,
    });
  } finally {
    if (policyDir) await rm(policyDir, { recursive: true, force: true });
  }
}

async function runProcess(command, args, { cwd, signal, agent, prompt }) {
  const timeout = AbortSignal.timeout(180000);
  const stdout = await new Promise((resolve, reject) => {
    const child = spawn(command[0], [...command[1], ...args], {
      cwd,
      windowsHide: true,
      shell: false,
      stdio: ["pipe", "pipe", "ignore"],
      signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
    });
    let bytes = 0;
    const chunks = [];
    child.stdout.on("data", (chunk) => {
      bytes += chunk.length;
      if (bytes <= 8 * 1024 * 1024) chunks.push(chunk);
      else {
        child.kill();
        reject(new Error("Die CLI-Ausgabe überschreitet das Größenlimit."));
      }
    });
    child.on("error", () =>
      reject(
        new Error(
          "Die CLI konnte nicht gestartet werden oder der Aufruf wurde beendet.",
        ),
      ),
    );
    child.on("close", (code) => {
      if (code !== 0)
        reject(
          new Error(
            "CLI-Aufruf fehlgeschlagen. Prüfe Version, Anmeldung und Kontingent im Terminal.",
          ),
        );
      else resolve(Buffer.concat(chunks).toString("utf8"));
    });
    child.stdin.on("error", () => {}); // Failure is reported by close/error.
    child.stdin.end(prompt);
  });
  return parseReply(agent, stdout);
}
