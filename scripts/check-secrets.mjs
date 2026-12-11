// Scan tracked files and new, non-ignored files, without logging matched data.
import { execFileSync } from "node:child_process";
import { readFileSync, lstatSync, existsSync } from "node:fs";

const files = execFileSync(
  "git",
  ["ls-files", "-co", "--exclude-standard", "-z"],
  { encoding: "utf8" },
)
  .split("\0")
  .filter(Boolean);
const credentials = [
  /-----BEGIN (?:[A-Z]+ )*PRIVATE KEY-----/,
  /\bgh[pousr]_[a-zA-Z0-9]{30,}/,
  /\bgithub_pat_[A-Za-z0-9_]{40,}/,
  /\bsk-(?:proj-|ant-|svcacct-)?[A-Za-z0-9_-]{32,}/,
  /\bAIza[0-9A-Za-z_-]{35}/,
  /\bAKIA[0-9A-Z]{16}/,
  /\bxox[baprs]-[A-Za-z0-9-]{24,}/,
];
for (const path of files) {
  if (!existsSync(path)) continue;
  const forbidden =
    /(?:^|\/)(?:\.env(?:\.(?!example$).+)?|auth\.json|credentials\.json|id_(?:rsa|ed25519)|[^/]+\.(?:pfx|p12|key|pem|jsonl))$/i.test(
      path,
    );
  const stat = lstatSync(path);
  const unsupported = stat.isSymbolicLink() || stat.size > 12_000_000;
  const content = unsupported ? "" : readFileSync(path, "utf8");
  if (
    forbidden ||
    unsupported ||
    credentials.some((pattern) => pattern.test(content))
  ) {
    console.error(
      "Bitte Datei vor Veröffentlichung prüfen:",
      JSON.stringify(path),
    );
    process.exitCode = 1;
  }
}
