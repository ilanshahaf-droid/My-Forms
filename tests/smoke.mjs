// בדיקות smoke ל"הטפסים שלי": פותח כל טופס, מוודא שאין שגיאות JS/CSP, ומפיק קובץ מכל טופס Word.
// הרצה: npm i -D playwright && npx playwright install chromium && node tests/smoke.mjs
import { chromium } from "playwright";
import { createServer } from "http";
import { readFile } from "fs/promises";
import { extname, join, dirname } from "path";
import { fileURLToPath } from "url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const TYPES = { ".html": "text/html", ".js": "application/javascript", ".json": "application/json", ".png": "image/png", ".jpg": "image/jpeg", ".pdf": "application/pdf", ".css": "text/css" };
const srv = createServer(async (req, res) => {
  const p = decodeURIComponent(new URL(req.url, "http://x").pathname); const f = join(ROOT, p.endsWith("/") ? p + "index.html" : p);
  try { const b = await readFile(f); res.writeHead(200, { "Content-Type": TYPES[extname(f)] || "application/octet-stream" }); res.end(b); }
  catch { res.writeHead(404); res.end(); }
}).listen(0);
const URL0 = `http://localhost:${srv.address().port}/index.html`;

const fails = []; const ok = (m) => console.log("  ✓ " + m); const bad = (m) => { fails.push(m); console.log("  ✗ " + m); };
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 412, height: 900 }, acceptDownloads: true, serviceWorkers: "block" });
await ctx.route(/supabase\.co|googleapis|google\.com|gstatic/, (r) => r.abort());   // בלי רשת חיצונית
await ctx.addInitScript(() => {
  if (sessionStorage.getItem("smk")) return; sessionStorage.setItem("smk", "1"); localStorage.clear();
  localStorage.setItem("att_name", "ישראל בדיקה"); localStorage.setItem("att_tz", "000000018");
  const c = document.createElement("canvas"); c.width = 200; c.height = 60; const x = c.getContext("2d"); x.beginPath(); x.moveTo(10, 40); x.lineTo(190, 20); x.stroke();
  localStorage.setItem("att_sig", c.toDataURL());
});
const page = await ctx.newPage();
const errs = [];
page.on("pageerror", (e) => errs.push("JS: " + e.message));
page.on("console", (m) => { if (m.type() === "error" && /Content Security Policy|Refused to/.test(m.text())) errs.push("CSP: " + m.text()); });
await page.goto(URL0); await page.waitForTimeout(1500);
console.log("טעינה"); errs.length ? bad("שגיאות בטעינה: " + errs.join(" | ")) : ok("האפליקציה נטענה בלי שגיאות");

const modes = await page.$$eval(".form-card-btn[data-open]", (a) => a.map((b) => b.dataset.open));
await page.evaluate((ms) => localStorage.setItem("my_forms", JSON.stringify(ms)), modes);
await page.reload(); await page.waitForTimeout(1200);
// בלי חשבון האפליקציה נעולה למסך הכניסה – בבדיקה פותחים אותה כדי לבדוק את הטפסים עצמם
const unlock = () => page.evaluate(() => { document.body.classList.remove("locked"); if (window.syncFormUi) syncFormUi(); });
await unlock();
console.log("פתיחת כל טופס (" + modes.length + ")");
for (const m of modes) {
  errs.length = 0;
  await page.evaluate((k) => setMode(k), m); await page.waitForTimeout(250);
  const vis = await page.evaluate((k) => [...document.querySelectorAll(".tab.m-" + k)].some((e) => e.offsetParent), m);
  if (!vis) bad(`${m}: אין מקטע גלוי`); else if (errs.length) bad(`${m}: ${errs.join(" | ")}`); else ok(m);
}
console.log("הפקת קובץ מכל טופס Word");
for (const k of await page.evaluate(() => Object.keys(FORMS))) {
  errs.length = 0;
  await page.evaluate((m) => setMode(m), k); await page.waitForTimeout(250);
  const btn = await page.evaluate((m) => FORMS[m].btn, k);
  await page.click(btn); await page.waitForTimeout(300);
  const dlgOpen = await page.isVisible("dialog.pre-dlg[open]");
  if (!dlgOpen) { bad(`${k}: מסך "בדיקה לפני הפקה" לא נפתח`); continue; }
  const disabled = await page.isDisabled("#preOk");
  if (disabled) { ok(`${k}: הבדיקה חוסמת הפקה של טופס ריק (כצפוי)`); await page.click('dialog.pre-dlg [value="fix"]'); continue; }
  const dl = page.waitForEvent("download", { timeout: 15000 }).catch(() => null);
  await page.click("#preOk"); const d = await dl;
  if (errs.length) bad(`${k}: ${errs.join(" | ")}`); else if (!d) bad(`${k}: לא הופק קובץ`); else ok(`${k}: הופק ${d.suggestedFilename()}`);
}
console.log("טפסים שבונים PDF");
errs.length = 0;
await page.evaluate(() => setMode("stu")); await page.fill("#stName", "בדיקה"); await page.fill("#stDate", "2026-12-20");
await page.click("#stMake"); await page.waitForTimeout(4000);
const stuMsg = await page.textContent("#stStatus2");
/מוכן/.test(stuMsg) && !errs.length ? ok("טופסי ועדה: PDF נבנה") : bad("טופסי ועדה: " + stuMsg + " " + errs.join(" | "));
errs.length = 0;
await page.evaluate(() => setMode("docsign")); await page.setInputFiles("#dsFile", join(ROOT, "stu_n8.pdf")); await page.waitForTimeout(4000);
const pages = await page.$$eval(".ds-page", (a) => a.length);
pages && !errs.length ? ok(`חתימה על מסמך: נטענו ${pages} עמודים`) : bad("חתימה על מסמך: " + errs.join(" | "));
console.log("דיאלוג אישור במקום confirm()");
const native = await page.evaluate(() => /(?<![\w.])confirm\(/.test([...document.scripts].map((s) => s.textContent).join("\n")));
native ? bad("נשאר confirm() של הדפדפן") : ok("אין confirm() של הדפדפן");
await browser.close(); srv.close();
console.log(fails.length ? `\n${fails.length} בדיקות נכשלו` : "\nכל הבדיקות עברו");
process.exit(fails.length ? 1 : 0);
