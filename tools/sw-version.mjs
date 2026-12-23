// מעדכן את גרסת ה-cache ב-sw.js לפי תוכן כל הקבצים שנשמרים מראש (PRECACHE + LIBS).
// כל שינוי בקובץ כלשהו → גרסה חדשה → הטלפון מוריד את כל הקבצים מחדש. הרצה: node tools/sw-version.mjs
import { readFile, writeFile } from "fs/promises";
import { createHash } from "crypto";
import { join, dirname } from "path";
import { fileURLToPath } from "url";
const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const sw = await readFile(join(ROOT, "sw.js"), "utf8");
const list = [...sw.matchAll(/"\.\/([^"]*)"/g)].map((m) => m[1]).filter((p) => p && !p.endsWith("/"));
const h = createHash("sha256");
for (const p of [...new Set(list)].sort()) { h.update(p); h.update(await readFile(join(ROOT, p))); }
const ver = "mmale-tfasim-" + h.digest("hex").slice(0, 10);
const out = sw.replace(/const CACHE = "[^"]*";/, `const CACHE = "${ver}";`);
if (out !== sw) { await writeFile(join(ROOT, "sw.js"), out); console.log("sw.js →", ver); } else console.log("sw.js כבר מעודכן:", ver);
