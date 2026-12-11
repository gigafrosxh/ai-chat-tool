import { createServer } from "node:http";
import { fileURLToPath } from "node:url";
import { assetResponse } from "../desktop/assets.mjs";
const port = Number(process.env.PORT ?? 3000);
const root = fileURLToPath(new URL("../web/", import.meta.url));
createServer(async (req, res) => {
  try {
    const response = await assetResponse(
      root,
      new URL(req.url, "http://localhost"),
    );
    res.writeHead(response.status, Object.fromEntries(response.headers));
    res.end(Buffer.from(await response.arrayBuffer()));
  } catch {
    res.writeHead(400).end();
  }
}).listen(port, "127.0.0.1", () => console.log("Agentfolio auf Port", port));
