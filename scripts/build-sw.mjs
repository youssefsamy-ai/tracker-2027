// Finishes the build: fixes Windows export paths, then lists every built file in the
// service worker so the whole app works offline.
import { createHash } from "node:crypto";
import { readdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import path from "node:path";

const out = path.resolve("out");
const base = process.env.NEXT_PUBLIC_BASE_PATH || "";

// On Windows, Next writes "__next.a/b.txt" where the browser requests "__next.a.b.txt".
// Linux builds have no such folders, so this does nothing there.
const entries = await readdir(out, { recursive: true, withFileTypes: true });
const folders = entries.filter((e) => e.isDirectory() && e.name.startsWith("__next.")).map((e) => path.join(e.parentPath, e.name));
for (const folder of folders) {
  for (const entry of await readdir(folder, { recursive: true, withFileTypes: true })) {
    if (!entry.isFile()) continue;
    const file = path.join(entry.parentPath, entry.name);
    await rename(file, `${folder}.${path.relative(folder, file).split(path.sep).join(".")}`);
  }
  await rm(folder, { recursive: true });
}

const files = (await readdir(out, { recursive: true, withFileTypes: true }))
  .filter((f) => f.isFile() && !f.name.startsWith(".") && f.name !== "sw.js")
  .map((f) => path.relative(out, path.join(f.parentPath, f.name)).split(path.sep).join("/"))
  .sort();

const template = await readFile("scripts/sw.template.js", "utf8");
const hash = createHash("sha256").update(template);
for (const file of files) hash.update(file).update(await readFile(path.join(out, file)));

// encodeURI keeps "$" as browsers send it, so the cached address matches the request.
const urls = files.map((f) => `${base}/${encodeURI(f.replace(/(^|\/)index\.html$/, "$1"))}`);
await writeFile(
  path.join(out, "sw.js"),
  template
    .replace("__VERSION__", () => hash.digest("hex").slice(0, 16))
    .replace("__SCOPE__", () => base || "/")
    .replace('["__FILES__"]', () => JSON.stringify(urls)),
);
console.log(`Service worker lists ${urls.length} files.`);
