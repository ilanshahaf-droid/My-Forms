/* Service Worker – הטפסים שלי PWA (כולל עבודה בלי אינטרנט) */
// הגרסה מתעדכנת אוטומטית (tools/sw-version.mjs) לפי תוכן כל הקבצים שנשמרים מראש
const CACHE = "mmale-tfasim-badccb4364";
const PRECACHE = [
  "./",
  "./index.html",
  "./index.handlers.js",
  "./index.inline1.js",
  "./index.inline2.js",
  "./index.inline3.js",
  "./index.inline4.js",
  "./app.css",
  "./manifest.json",
  "./icon-192.png",
  "./icon-512.png",
  "./icon-maskable-512.png",
  "./apple-touch-icon.png",
  "./favicon-32.png",
  "./favicon-16.png",
  "./logo.png",
  "./shortcut-in.png",
  "./shortcut-out.png",
  "./shortcut-consent.png",
  "./outside_work_form.pdf",
  "./stu_n8.pdf",
  "./stu_n612.pdf",
  // הקוד של האפליקציה
  "./js/vault.js",
  "./js/dialogs.js",
  "./js/templates.js",
  "./js/main.js",
  "./js/clock.js",
  "./js/hadracha.js",
  "./js/rikuz.js",
  "./js/preview.js",
  "./js/manager-sign.js",
  "./js/docsign.js",
  "./js/students.js",
  "./js/ux.js",
  "./js/versions.js",
  "./js/design.js",
  // הדפים המשניים
  "./sign.html",
  "./consent/",
  "./consent/index.html",
  "./consent/index.inline1.js",
  "./surveys/admin.html",
  "./surveys/admin.inline1.js",
  "./surveys/admin.inline2.js",
  "./surveys/index.html",
  "./surveys/index.inline1.js",
  "./surveys/config.js",
  "./surveys/parser.js",
  "./surveys/render.js",
  "./surveys/survey.css"
];
// הספריות נשמרות בתוך האתר עצמו (lib/) ולא נטענות מ-CDN – כדי שאף שרת חיצוני לא יוכל להחליף אותן.
// כולן נשמרות מראש, כך שגם הפקת Word/Excel/PDF וחתימה עובדות בפעם הראשונה בלי אינטרנט.
const LIBS = [
  "./lib/supabase.min.js",
  "./lib/591.supabase.js",
  "./lib/jszip.min.js",
  "./lib/xlsx.full.min.js",
  "./lib/jspdf.umd.min.js",
  "./lib/pdf.min.js",
  "./lib/pdf.worker.min.js",
  "./lib/pdf-lib.min.js",
  "./lib/docx.umd.js",
  "./lib/exceljs.min.js",
  "./lib/html2canvas.min.js",
  "./lib/mammoth.browser.min.js"
];
// שרתים שמותר לשמור מהם עותק (ספריות וגופנים). Supabase ו-Google API לא נשמרים לעולם.
const CDN = /^(cdn\.jsdelivr\.net|cdnjs\.cloudflare\.com|fonts\.googleapis\.com|fonts\.gstatic\.com|unpkg\.com)$/;

self.addEventListener("install", (e) => {
  e.waitUntil((async () => {
    const c = await caches.open(CACHE);
    await Promise.all(PRECACHE.map((u) => c.add(u).catch(() => {})));      // קובץ חסר לא מפיל את ההתקנה
    await Promise.all(LIBS.map((u) => c.add(u).catch(() => {})));
    await self.skipWaiting();
  })());
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

const put = (req, res) => { if (res && (res.ok || res.type === "opaque")) { const c = res.clone(); caches.open(CACHE).then((x) => x.put(req, c)); } return res; };
// מפתח שמירה לדף: רק שורש האפליקציה נשמר כ-index.html הראשי; תיקיות אחרות (consent/) נשמרות בנפרד
const ROOT = new URL("./", self.location).pathname;
const pageKey = (url) => url.pathname === ROOT ? "./index.html" : url.origin + url.pathname + (/\/$/.test(url.pathname) ? "index.html" : "");
const timeout = (ms) => new Promise((_, rej) => setTimeout(() => rej(new Error("timeout")), ms));

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);

  // דף האפליקציה: קודם מהרשת (כדי לקבל גרסה חדשה מיד), ובלי חיבור – מהעותק השמור.
  // ignoreSearch: גם index.html?ck=in (קיצורי הדרך) נפתח בלי חיבור.
  if (req.mode === "navigate") {
    e.respondWith((async () => {
      try {
        const res = await Promise.race([fetch(req, { cache: "no-cache" }), timeout(4000)]);
        if (res && res.ok) {   // נשמר לפי שם הדף, בלי הפרמטרים (?ck=in)
          const c = res.clone();
          caches.open(CACHE).then((x) => x.put(pageKey(url), c));
        }
        return res;
      } catch (_) {
        return (await caches.match(pageKey(url))) || (await caches.match(req, { ignoreSearch: true })) || (await caches.match("./index.html")) || (await caches.match("./")) || Response.error();
      }
    })());
    return;
  }

  // קבצים של האתר עצמו (אייקונים, לוגו): מהעותק השמור, ומתעדכנים ברקע.
  if (url.origin === self.location.origin) {
    e.respondWith(caches.match(req).then((cached) => {
      const net = fetch(req).then((res) => put(req, res)).catch(() => cached);
      return cached || net;
    }));
    return;
  }

  // ספריות וגופנים מ-CDN: גרסאות קבועות, אז מהעותק השמור קודם.
  if (CDN.test(url.hostname)) {
    e.respondWith(caches.match(req).then((cached) => cached || fetch(req).then((res) => put(req, res))));
    return;
  }

  // כל השאר (Supabase, Google): רק מהרשת.
});

/* ---------- התראות בדחיפה (תשובה חדשה לשאלון) ---------- */
self.addEventListener("push", (e) => {
  let d = {}; try { d = e.data ? e.data.json() : {}; } catch (_) { d = { body: e.data ? e.data.text() : "" }; }
  e.waitUntil(self.registration.showNotification(d.title || "הטפסים שלי", {
    body: d.body || "", tag: d.tag || "my-forms", renotify: true, dir: "rtl", lang: "he",
    icon: "icon-192.png", badge: "icon-192.png", data: { url: d.url || "./" }
  }));
});
self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  const url = new URL((e.notification.data && e.notification.data.url) || "./", self.registration.scope).href;
  e.waitUntil((async () => {
    const all = await clients.matchAll({ type: "window", includeUncontrolled: true });
    for (const c of all) { if (c.url.split("#")[0] === url && "focus" in c) return c.focus(); }
    return clients.openWindow(url);
  })());
});
