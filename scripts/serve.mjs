// Serves the production build on this computer only, the way GitHub Pages would.
import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import path from "node:path";

const out = path.resolve("out");
const base = process.env.NEXT_PUBLIC_BASE_PATH || "";
const port = Number(process.argv[2] ?? process.env.PORT) || 4173;
const types = {
  ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".json": "application/json",
  ".webmanifest": "application/manifest+json", ".svg": "image/svg+xml", ".png": "image/png", ".ico": "image/x-icon",
  ".woff2": "font/woff2", ".txt": "text/plain; charset=utf-8",
};

createServer(async (req, res) => {
  const send = (status, file, body) => res.writeHead(status, { "content-type": types[path.extname(file)] ?? "application/octet-stream" }).end(body);
  try {
    const url = decodeURIComponent(new URL(req.url, "http://localhost").pathname);
    if (!url.startsWith(`${base}/`)) throw new Error("outside base path");
    const file = path.join(out, url.slice(base.length), url.endsWith("/") ? "index.html" : "");
    if (!file.startsWith(out + path.sep)) throw new Error("outside build folder");
    send(200, file, await readFile(file));
  } catch {
    send(404, "404.html", await readFile(path.join(out, "404.html")).catch(() => "Not found. Run the build first."));
  }
}).listen(port, "127.0.0.1", () => console.log(`Ready on http://localhost:${port}${base}/`));
