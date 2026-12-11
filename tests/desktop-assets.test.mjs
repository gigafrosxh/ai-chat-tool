import { test } from "node:test";
import assert from "node:assert/strict";
import { assetResponse } from "../desktop/assets.mjs";
import { fileURLToPath } from "node:url";
const root = fileURLToPath(new URL("../web/", import.meta.url));
test("serves the local UI with a declared MIME type", async () => {
  const response = await assetResponse(
    root,
    "agentfolio://workspace/index.html",
  );
  assert.equal(response.status, 200);
  assert.match(response.headers.get("content-type"), /^text\/html/);
});
test("blocks hidden files, path separators and non-assets", async () => {
  for (const path of [
    "%2e%2e%2fpackage.json",
    ".git/config",
    "unknown.exe",
    "foo%5cbar.js",
  ]) {
    assert.equal(
      (await assetResponse(root, "agentfolio://workspace/" + path)).status,
      404,
    );
  }
});
