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
console.log("דיאלוגים: אין confirm()/alert() של הדפדפן");
{
  const { readdir } = await import("fs/promises");
  const files = ["index.html", "sign.html", "surveys/admin.html", "surveys/index.html", ...(await readdir(join(ROOT, "js"))).map((f) => "js/" + f)];
  const hits = [];
  for (const f of files) { const t = await readFile(join(ROOT, f), "utf8"); const m = t.match(/(?<![\w.])(confirm|alert)\(/g); if (m && !(f === "js/dialogs.js")) hits.push(`${f}: ${m.length}`); }
  hits.length ? bad("נשארו: " + hits.join(", ")) : ok("אין confirm()/alert() של הדפדפן");
}

console.log("חיפוש בלשונית טפסים");
await page.evaluate(() => setMode("forms")); await page.fill("#flSearch", "חופש"); await page.waitForTimeout(200);
{ const vis = await page.$$eval("#formsList .form-card-btn[data-open]", (a) => a.filter((b) => b.offsetParent).map((b) => b.dataset.open));
  vis.length === 1 && vis[0] === "hofesh" ? ok("החיפוש מסנן: " + vis.join(",")) : bad("החיפוש: " + vis.join(",")); }
await page.fill("#flSearch", "");

console.log("נעילה והצפנה");
{
  const ctx2 = await browser.newContext({ serviceWorkers: "block" });
  await ctx2.route(/supabase\.co|googleapis|google\.com|gstatic/, (r) => r.abort());
  await ctx2.addInitScript(() => {
    // מדמה שארית גלויה מגרסה קודמת: רץ לפני vault.js, כשהכספת כבר קיימת
    if (localStorage.getItem("sec_vault") && !localStorage.getItem("smk_mig")) { localStorage.setItem("smk_mig", "1"); localStorage.setItem("ck_today", "שארית-גלויה"); }
    if (localStorage.getItem("smk_init")) return; localStorage.setItem("smk_init", "1");
    localStorage.setItem("att_name", "שם סודי"); localStorage.setItem("hofesh_form", JSON.stringify({ v: { x: "טיוטה סודית" } })); localStorage.setItem("other_app", "לא לגעת"); });
  const p2 = await ctx2.newPage(); const e2 = []; p2.on("pageerror", (e) => e2.push(e.message));
  await p2.goto(URL0); await p2.waitForTimeout(1200);
  await p2.evaluate(() => { document.body.classList.remove("locked"); DASHC.open("secCard"); });
  await p2.click("#secOn"); await p2.fill("#secPin1", "246813"); await p2.fill("#secPin2", "246813"); await p2.click("#secSave"); await p2.waitForTimeout(1500);
  const leak = await p2.evaluate(() => { let t = ""; for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); t += k + "=" + Storage.prototype.getItem.call(localStorage, k); } return /שם סודי|טיוטה סודית/.test(t); });
  const sees = await p2.evaluate(() => localStorage.getItem("att_name"));
  !leak && sees === "שם סודי" ? ok("הנתונים נשמרים מוצפנים, והאפליקציה קוראת אותם") : bad(`הצפנה: דליפה=${leak} קריאה=${sees}`);
  await p2.reload(); await p2.waitForTimeout(1000);
  const cold = await p2.isVisible("#svLock"), ran = await p2.evaluate(() => typeof FORMS !== "undefined");
  cold && !ran ? ok("בפתיחה: מסך נעילה בלבד, קוד האפליקציה לא רץ") : bad(`מסך פתיחה: נעול=${cold} רץ=${ran}`);
  await p2.fill("#svPin", "1111"); await p2.click("#svGo"); await p2.waitForTimeout(1500);
  (await p2.isVisible("#svLock")) ? ok("קוד שגוי לא פותח") : bad("קוד שגוי פתח");
  await p2.fill("#svPin", "246813"); await p2.click("#svGo"); await p2.waitForTimeout(2500);
  const nm = await p2.inputValue("#name").catch(() => "");
  nm === "שם סודי" ? ok("קוד נכון פותח, והפרטים במקום") : bad("אחרי פתיחה: " + nm);
  const mig = await p2.evaluate(() => new Promise((r) => setTimeout(() => { let t = ""; for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); t += k + "=" + Storage.prototype.getItem.call(localStorage, k); } r({ leak: /שארית-גלויה/.test(t), read: localStorage.getItem("ck_today") }); }, 500)));
  !mig.leak && mig.read === "שארית-גלויה" ? ok("שארית גלויה מגרסה קודמת נספגה לכספת ונמחקה") : bad("מיגרציה: " + JSON.stringify(mig));
  const ss = await p2.evaluate(() => { let t = ""; for (let i = 0; i < sessionStorage.length; i++) { const k = sessionStorage.key(i); t += k + "=" + sessionStorage.getItem(k); } return t; });
  /שם סודי|טיוטה סודית|sv_h/.test(ss) ? bad("נתונים מפוענחים ב-sessionStorage") : ok("שום נתון מפוענח לא נכתב ל-sessionStorage");
  const ck = await p2.evaluate(() => { localStorage.setItem("ck_today", "החתמה-סודית"); localStorage.setItem("ck_wps", "מקום-סודי"); return new Promise((r) => setTimeout(() => { let t = ""; for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); t += Storage.prototype.getItem.call(localStorage, k); } r(/החתמה-סודית|מקום-סודי/.test(t)); }, 400)); });
  ck ? bad("נתוני נוכחות גלויים") : ok("ck_today ו-ck_wps מוצפנים");
  await p2.evaluate(() => { document.body.classList.remove("locked"); DASHC.open("secCard"); }); await p2.click("#secChange"); await p2.fill("#secPin1", "1234"); await p2.fill("#secPin2", "1234"); await p2.click("#secSave"); await p2.waitForTimeout(300);
  /6 עד 8/.test(await p2.textContent("#secStatus")) ? ok("קוד של 4 ספרות נדחה") : bad("קוד קצר התקבל");
  await p2.evaluate(() => SEC.wipe()); await p2.waitForTimeout(1500);
  const after = await p2.evaluate(() => ({ other: localStorage.getItem("other_app"), vault: !!localStorage.getItem("sec_vault") }));
  after.other === "לא לגעת" && !after.vault ? ok("מחיקת נתונים: רק של האפליקציה הזו") : bad("מחיקה: " + JSON.stringify(after));
  e2.length ? bad("שגיאות בנעילה: " + e2.join(" | ")) : ok("בלי שגיאות JS בנעילה");
  await ctx2.close();
}

console.log("דפים משניים");
for (const pg of ["sign.html", "surveys/index.html", "surveys/admin.html", "consent/"]) {
  const p3 = await ctx.newPage(); const e3 = [];
  p3.on("pageerror", (e) => e3.push("JS: " + e.message));
  p3.on("console", (m) => { if (m.type() === "error" && /Content Security Policy|Refused to/.test(m.text())) e3.push("CSP: " + m.text().slice(0, 140)); });
  await p3.goto(URL0.replace("index.html", pg)); await p3.waitForTimeout(1500);
  e3.length ? bad(`${pg}: ${e3.join(" | ")}`) : ok(`${pg} נטען בלי שגיאות`); await p3.close();
}

console.log("עבודה בלי אינטרנט");
{
  const ctx4 = await browser.newContext({ acceptDownloads: true });
  await ctx4.route(/supabase\.co|googleapis|google\.com|gstatic/, (r) => r.abort());
  await ctx4.addInitScript(() => { if (localStorage.getItem("smk4")) return; localStorage.setItem("smk4", "1"); localStorage.setItem("my_forms", JSON.stringify(["maanak", "hofesh"])); localStorage.setItem("att_name", "בדיקה"); localStorage.setItem("att_tz", "000000018"); });
  const p4 = await ctx4.newPage(); const e4 = []; p4.on("pageerror", (e) => e4.push(e.message));
  await p4.goto(URL0); await p4.waitForFunction(() => navigator.serviceWorker && navigator.serviceWorker.controller, null, { timeout: 30000 }).catch(() => {});
  await p4.waitForTimeout(4000);   // שהשמירה מראש תסתיים
  const cached = await p4.evaluate(async () => { const c = await caches.open((await caches.keys()).find((k) => k.startsWith("mmale-tfasim"))); const want = ["lib/docx.umd.js", "lib/exceljs.min.js", "lib/pdf.worker.min.js", "lib/mammoth.browser.min.js", "js/main.js", "surveys/admin.html", "sign.html"];
    const miss = []; for (const w of want) if (!(await c.match(new URL(w, location.href).href))) miss.push(w); return miss; });
  cached.length ? bad("לא נשמרו מראש: " + cached.join(", ")) : ok("כל הספריות והדפים נשמרו מראש");
  await ctx4.setOffline(true); await p4.reload(); await p4.waitForTimeout(2000);
  const up = await p4.evaluate(() => typeof FORMS !== "undefined");
  up ? ok("האפליקציה עולה בלי אינטרנט") : bad("לא עלתה בלי אינטרנט");
  if (up) {
    await p4.evaluate(() => { document.body.classList.remove("locked"); setMode("maanak"); }); await p4.waitForTimeout(300);
    await p4.click(await p4.evaluate(() => FORMS.maanak.btn)); await p4.waitForTimeout(400);
    const dl = p4.waitForEvent("download", { timeout: 15000 }).catch(() => null); await p4.click("#preOk"); const d = await dl;
    d ? ok("הפקת Word בלי אינטרנט: " + d.suggestedFilename()) : bad("הפקת Word בלי אינטרנט נכשלה");
  }
  e4.length ? bad("שגיאות אופליין: " + e4.join(" | ")) : ok("בלי שגיאות JS באופליין");
  await ctx4.close();
}
await browser.close(); srv.close();
console.log(fails.length ? `\n${fails.length} בדיקות נכשלו` : "\nכל הבדיקות עברו");
process.exit(fails.length ? 1 : 0);
