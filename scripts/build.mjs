import { cp, mkdir, readdir, readFile, rm } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { join } from "node:path";

const root = fileURLToPath(new URL("../", import.meta.url));
const dest = join(root, "dist");
await readFile(join(root, "web/index.html"));
await rm(dest, { recursive: true, force: true });
await mkdir(dest);
async function copyAssets(source, target) {
  for (const entry of await readdir(source, { withFileTypes: true })) {
    if (
      entry.name.startsWith(".") ||
      /(?:^|\.)(?:test|spec)(?:\.|$)/.test(entry.name)
    )
      continue;
    const from = join(source, entry.name),
      to = join(target, entry.name);
    if (entry.isDirectory()) {
      await mkdir(to);
      await copyAssets(from, to);
    } else if (
      entry.isFile() &&
      /\.(html|css|m?js|woff2?|png|webp|svg|ico|json)$/.test(entry.name)
    )
      await cp(from, to);
  }
}
await copyAssets(join(root, "web"), dest);
