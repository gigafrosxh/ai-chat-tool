import { readFile } from "node:fs/promises";
import { join, extname } from "node:path";
const types = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css",
  ".js": "text/javascript",
  ".mjs": "text/javascript",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".webp": "image/webp",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
  ".ico": "image/x-icon",
  ".json": "application/json",
};
export async function assetResponse(root, url) {
  const name =
    decodeURIComponent(new URL(url).pathname).slice(1) || "index.html";
  if (
    name.split("/").some((part) => !/^[\w-][\w.-]*$/.test(part)) ||
    !Object.hasOwn(types, extname(name))
  )
    return new Response(null, { status: 404 });
  try {
    return new Response(await readFile(join(root, name)), {
      headers: {
        "Content-Type": types[extname(name)],
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": "no-store",
      },
    });
  } catch {
    return new Response(null, { status: 404 });
  }
}
