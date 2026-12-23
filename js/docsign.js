/* ================= חתימה על מסמך (PDF או תמונה) ================= */
(function(){
const PDFJS = "lib/pdf.min.js";
const PDFJS_WORKER = "lib/pdf.worker.min.js";
const PDFLIB = "lib/pdf-lib.min.js";
const DS = { kind: null, bytes: null, pages: [], items: [], fields: [], sel: null, cur: null, tapMode: false, file: null, padSig: null, docs: [] };
const e = s => esc(s == null ? "" : s);
const loaded = {};
const loadScript = src => loaded[src] = loaded[src] || new Promise((res, rej) => { const s = document.createElement("script"); s.src = src; s.onload = res; s.onerror = () => { delete loaded[src]; rej(new Error("lib")); }; document.head.appendChild(s); });
const dmyFull = () => { const n = new Date(); return `${n.getDate()}/${n.getMonth()+1}/${n.getFullYear()}`; };
const uid = () => Math.random().toString(36).slice(2, 9);

/* ---------- טעינת המסמך ---------- */
$("#dsFile").onchange = async ev => {
  const f = ev.target.files[0]; ev.target.value = ""; if(!f) return;
  if((DS.items.length || DS.fields.some(filledF)) && !await askConfirm("להחליף את המסמך הנוכחי? מה שמילאת והחתימות יימחקו.")) return;
  if($("#dsFillDlg").open) $("#dsFillDlg").close(); setTapMode(false);
  setStatus("#dsLoadStatus", "טוען את המסמך…");
  try{
    const isPdf = f.type === "application/pdf" || /\.pdf$/i.test(f.name);
    DS.items = []; DS.fields = []; DS.cur = null; DS.sel = null; DS.file = null; DS.pages = []; DS.lastPage = null;
    if(isPdf){
      await loadScript(PDFJS); pdfjsLib.GlobalWorkerOptions.workerSrc = PDFJS_WORKER;
      DS.kind = "pdf"; DS.bytes = new Uint8Array(await f.arrayBuffer());
      const pdf = await pdfjsLib.getDocument({ data: DS.bytes.slice() }).promise;
      for(let i = 1; i <= pdf.numPages; i++){
        const pg = await pdf.getPage(i), v1 = pg.getViewport({ scale: 1 }), sc = Math.min(2.2, 1400 / v1.width), vp = pg.getViewport({ scale: sc });
        const c = document.createElement("canvas"); c.width = Math.round(vp.width); c.height = Math.round(vp.height);
        await pg.render({ canvasContext: c.getContext("2d"), viewport: vp }).promise;
        DS.pages.push({ src: c.toDataURL("image/jpeg", 0.85), w: v1.width, h: v1.height });
        try{ await detectFields(pg, v1, i - 1); }catch(_){}
      }
      dedupe(); autofill();
    } else {
      if(!/^image\//.test(f.type)) throw new Error("type");
      const url = URL.createObjectURL(f), im = await loadImg(url).catch(() => null); URL.revokeObjectURL(url);
      if(!im) throw new Error(/heic|heif/i.test(f.type + f.name) ? "heic" : "img");
      // התמונה נשמרת כ-JPEG ברוחב סביר
      const k = Math.min(1, 2000 / Math.max(im.naturalWidth, im.naturalHeight)), c = document.createElement("canvas");
      c.width = Math.round(im.naturalWidth * k); c.height = Math.round(im.naturalHeight * k);
      const x = c.getContext("2d"); x.fillStyle = "#fff"; x.fillRect(0, 0, c.width, c.height); x.drawImage(im, 0, 0, c.width, c.height);
      const src = c.toDataURL("image/jpeg", 0.9);
      DS.kind = "img"; DS.bytes = b64ToBytes(src.split(",")[1]);
      DS.pages.push({ src, w: 595, h: 595 * c.height / c.width, px: [c.width, c.height] });
    }
    if(!$("#dsName").value.trim() || $("#dsName").dataset.auto === "1"){ $("#dsName").value = f.name.replace(/\.[^.]+$/, "").replace(/[_]+/g, " ").trim(); $("#dsName").dataset.auto = "1"; }
    renderPages(); $("#ds2").hidden = $("#ds3").hidden = false; resetOut(); saveDraftNow();
    const nf = DS.fields.length, na = DS.fields.filter(f => f.auto).length;
    setStatus("#dsLoadStatus", (DS.pages.length === 1 ? "המסמך נטען." : `המסמך נטען: ${DS.pages.length} עמודים.`) +
      (nf ? ` זוהו ${nf === 1 ? "שדה אחד" : nf + " שדות"} למילוי${na ? `, ${na} מולאו מ"הפרטים שלי"` : ""}.` : DS.kind === "pdf" ? " לא זוהו שדות – אפשר לכתוב על הדף בכל מקום." : ""), "ok");
    setTimeout(() => $("#ds2").scrollIntoView({ behavior: "smooth", block: "start" }), 100);
  }catch(err){
    const m = err.message === "lib" ? "ספריית ה-PDF לא נטענה. בדוק את החיבור לאינטרנט ונסה שוב." :
      err.message === "heic" ? "פורמט HEIC לא נתמך. צלם כ-JPEG או שמור את התמונה כ-JPEG ונסה שוב." :
      err.message === "type" ? "אפשר לטעון קובץ PDF או תמונה. קובץ וורד צריך לשמור קודם כ-PDF." :
      /password|encrypt/i.test(err.message || "") ? "ה-PDF מוגן בסיסמה, ואי אפשר לחתום עליו." : "טעינת המסמך נכשלה.";
    setStatus("#dsLoadStatus", m, "err");
  }
};
$("#dsName").addEventListener("input", () => { $("#dsName").dataset.auto = "0"; draftSoon(); });

/* ---------- עמודים ופריטים ---------- */
function renderPages(){
  $("#dsPages").innerHTML = DS.pages.map((p, i) => `<div class="ds-page" data-p="${i}" style="aspect-ratio:${p.w}/${p.h}"><img class="bg" src="${p.src}" alt="עמוד ${i+1}"><span class="pn">${i+1}/${DS.pages.length}</span></div>`).join("");
  DS.items.forEach(drawItem); drawFields(); setTimeout(() => { if(window.syncItemBarDS) syncItemBarDS(); }, 0);
}
function pageEl(i){ return document.querySelector(`.ds-page[data-p="${i}"]`); }
function drawItem(it){
  let el = document.getElementById("dsi_" + it.id);
  if(!el){ el = document.createElement("div"); el.className = "ds-item"; el.id = "dsi_" + it.id;
    el.innerHTML = `<img src="${it.src}" alt=""><span class="del" role="button" aria-label="מחיקה">✕</span><span class="rs" aria-hidden="true">⤡</span>`; pageEl(it.page).appendChild(el); bindItem(el, it); }
  const pg = DS.pages[it.page];
  el.style.left = (it.x * 100) + "%"; el.style.top = (it.y * 100) + "%"; el.style.width = (it.w * 100) + "%";
  el.style.height = (it.w * it.ar * pg.w / pg.h * 100) + "%";
  el.classList.toggle("sel", DS.sel === it.id);
}
function select(id){ DS.sel = id; document.querySelectorAll(".ds-item").forEach(el => el.classList.toggle("sel", el.id === "dsi_" + id)); syncItemBar(); }
/* ---- מסמך של כמה עמודים: לאיזה עמוד ייכנס פריט חדש, והעברה / העתקה של פריט בין עמודים ---- */
window.syncItemBarDS = () => syncItemBar();
function syncItemBar(){
  const it = DS.items.find(x => x.id === DS.sel), n = DS.pages.length, bar = $("#dsItemBar");
  bar.hidden = !it; $("#dsIbPages").hidden = n < 2; $("#dsZoom").hidden = !n;
  if(it && n > 1){ bar.querySelector('[data-ia="prev"]').disabled = it.page === 0; bar.querySelector('[data-ia="next"]').disabled = it.page === n - 1; }
  syncPageInfo();
}
function syncPageInfo(){
  const el = $("#dsPageInfo"), n = DS.pages.length; el.hidden = n < 2; if(n < 2) return;
  const it = DS.items.find(x => x.id === DS.sel);
  el.textContent = it ? `הפריט שנבחר נמצא בעמוד ${it.page + 1} מתוך ${n}` : `חתימה / תאריך / טקסט חדשים ייכנסו לעמוד ${visiblePage() + 1} מתוך ${n} (העמוד שעל המסך)`;
}
let pgInfoT; document.addEventListener("scroll", () => { if(document.body.dataset.mode !== "docsign") return; clearTimeout(pgInfoT); pgInfoT = setTimeout(syncPageInfo, 120); }, { passive: true });
function itemToPage(it, p){
  const pg = DS.pages[p], h = it.w * it.ar * pg.w / pg.h; it.page = p; it.y = Math.min(1 - h, Math.max(0, it.y));
  const el = document.getElementById("dsi_" + it.id); if(el) pageEl(p).appendChild(el); drawItem(it);
}
/* ---- זום על המסמך: מגדילים את הדפים, והחתימות (שממוקמות באחוזים) גדלות איתם ---- */
const ZOOMS = [1, 1.5, 2, 2.5, 3]; let zoomI = 0;
function setZoom(i){
  i = Math.max(0, Math.min(ZOOMS.length - 1, i)); const wrap = $("#dsZoomWrap"), pages = $("#dsPages");
  const it = DS.items.find(x => x.id === DS.sel), el = it && document.getElementById("dsi_" + it.id);
  // נקודת העיגון: הפריט שנבחר, או אמצע המסך
  const r0 = pages.getBoundingClientRect(), ax = el ? null : (innerWidth / 2 - r0.left) / r0.width, ay = el ? null : (innerHeight / 2 - r0.top) / r0.height;
  zoomI = i; pages.style.width = (ZOOMS[i] * 100) + "%"; $("#dsZoomLbl").textContent = Math.round(ZOOMS[i] * 100) + "%";
  $("#dsZoom").querySelector('[data-z="-1"]').disabled = i === 0; $("#dsZoom").querySelector('[data-z="1"]').disabled = i === ZOOMS.length - 1;
  if(el) el.scrollIntoView({ block: "center", inline: "center" });
  else { const r1 = pages.getBoundingClientRect(); scrollBy(0, r1.top + ay * r1.height - innerHeight / 2); wrap.scrollLeft += (r1.left + ax * r1.width) - innerWidth / 2; }
  syncPageInfo();
}
$("#dsZoom").addEventListener("click", ev => { const b = ev.target.closest("[data-z]"); if(!b) return; const z = +b.dataset.z; setZoom(z ? zoomI + z : 0); });
/* ---- גודל והזזה עדינה של הפריט שנבחר ---- */
function itemScale(it, k){
  const pg = DS.pages[it.page], hOf = w => w * it.ar * pg.w / pg.h, cx = it.x + it.w / 2, cy = it.y + hOf(it.w) / 2;
  let w = Math.max(0.03, Math.min(1, it.w * k)); if(hOf(w) > 1) w = pg.h / pg.w / it.ar;
  it.w = w; it.x = Math.min(1 - w, Math.max(0, cx - w / 2)); it.y = Math.min(1 - hOf(w), Math.max(0, cy - hOf(w) / 2)); drawItem(it); resetOut();
}
function itemNudge(it, dx, dy){
  const pg = DS.pages[it.page], h = it.w * it.ar * pg.w / pg.h, st = 0.004 / ZOOMS[zoomI] * 1.5;
  it.x = Math.min(1 - it.w, Math.max(0, it.x + dx * st)); it.y = Math.min(1 - h, Math.max(0, it.y + dy * st * pg.w / pg.h)); drawItem(it);
}
let nudgeT = null;
$("#dsItemBar").addEventListener("pointerdown", ev => {
  const b = ev.target.closest("[data-nx],[data-ny]"); if(!b) return; ev.preventDefault();
  const it = DS.items.find(x => x.id === DS.sel); if(!it) return; const dx = +(b.dataset.nx || 0), dy = +(b.dataset.ny || 0);
  itemNudge(it, dx, dy); clearInterval(nudgeT); let n = 0;
  nudgeT = setInterval(() => { if(++n > 4) itemNudge(it, dx, dy); }, 70);   // החזקה – הזזה רציפה
  const stop = () => { clearInterval(nudgeT); nudgeT = null; resetOut(); removeEventListener("pointerup", stop); removeEventListener("pointercancel", stop); };
  addEventListener("pointerup", stop); addEventListener("pointercancel", stop);
});
$("#dsItemBar").addEventListener("click", ev => {
  const b = ev.target.closest("[data-ia]"); if(!b) return; const it = DS.items.find(x => x.id === DS.sel); if(!it) return;
  if(b.dataset.ia === "smaller" || b.dataset.ia === "bigger"){ itemScale(it, b.dataset.ia === "bigger" ? 1.15 : 1 / 1.15); return; }
  if(b.dataset.ia === "prev" || b.dataset.ia === "next"){
    itemToPage(it, it.page + (b.dataset.ia === "next" ? 1 : -1)); select(it.id);
    const el = document.getElementById("dsi_" + it.id); if(el) el.scrollIntoView({ behavior: "smooth", block: "center" });
  } else {
    let n = 0;
    DS.pages.forEach((pg, p) => { if(p === it.page || DS.items.some(z => z.page === p && z.src === it.src && Math.abs(z.x - it.x) < .01 && Math.abs(z.y - it.y) < .01)) return;
      const c = { ...it, id: uid(), page: p }; DS.items.push(c); itemToPage(c, p); n++; });
    select(it.id); setStatus("#dsStatus", n ? `הפריט הועתק ל-${n} עמודים נוספים, באותו מקום.` : "הפריט כבר נמצא בכל העמודים.", "ok");
  }
  resetOut();
});
document.addEventListener("pointerdown", ev => { if(document.body.dataset.mode === "docsign" && !ev.target.closest(".ds-item") && !ev.target.closest(".ds-tools")) select(null); });
function bindItem(el, it){
  el.querySelector(".del").addEventListener("pointerdown", ev => { ev.stopPropagation(); ev.preventDefault();
    DS.items = DS.items.filter(x => x !== it); el.remove(); select(null); resetOut(); });
  const drag = (ev, mode) => {
    ev.preventDefault(); ev.stopPropagation(); select(it.id);
    let box = pageEl(it.page).getBoundingClientRect(), sx = ev.clientX, sy = ev.clientY, o = { x: it.x, y: it.y, w: it.w };
    const tgt = window; const pid = ev.pointerId;
    let pg = DS.pages[it.page]; const hOf = w => w * it.ar * pg.w / pg.h;
    const mv = m => {
      if(m.pointerId !== pid) return;
      if(mode === "move"){   // האצבע עברה לעמוד אחר – החתימה עוברת איתה
        const els = [...document.querySelectorAll(".ds-page")], ni = els.findIndex(p => { const r = p.getBoundingClientRect(); return m.clientY >= r.top && m.clientY <= r.bottom; });
        if(ni >= 0 && ni !== it.page){
          const gx = (sx - box.left) / box.width - o.x, gy = (sy - box.top) / box.height - o.y, nb = els[ni].getBoundingClientRect();
          it.page = ni; pg = DS.pages[ni]; els[ni].appendChild(el);
          it.x = Math.min(1 - it.w, Math.max(0, (m.clientX - nb.left) / nb.width - gx)); it.y = Math.min(1 - hOf(it.w), Math.max(0, (m.clientY - nb.top) / nb.height - gy));
          box = nb; sx = m.clientX; sy = m.clientY; o = { x: it.x, y: it.y, w: it.w }; drawItem(it); syncItemBar(); return; }
      }
      const dx = (m.clientX - sx) / box.width, dy = (m.clientY - sy) / box.height;
      if(mode === "move"){ it.x = Math.min(1 - it.w, Math.max(0, o.x + dx)); it.y = Math.min(1 - hOf(it.w), Math.max(0, o.y + dy)); }
      else { // הידית בפינה השמאלית-תחתונה: מגדילים שמאלה ולמטה, הפינה הימנית-עליונה נשארת במקום
        const right = o.x + o.w; let w = Math.max(0.05, Math.min(right, o.w - dx)); if(o.y + hOf(w) > 1) w = (1 - o.y) * pg.h / pg.w / it.ar;
        it.w = w; it.x = right - w; }
      drawItem(it);
    };
    const up = u => { if(u.pointerId !== pid) return; tgt.removeEventListener("pointermove", mv); tgt.removeEventListener("pointerup", up); tgt.removeEventListener("pointercancel", up); resetOut(); };
    tgt.addEventListener("pointermove", mv); tgt.addEventListener("pointerup", up); tgt.addEventListener("pointercancel", up);
  };
  el.addEventListener("pointerdown", ev => { if(!ev.target.closest(".rs") && !ev.target.closest(".del")) drag(ev, "move"); });
  el.querySelector(".rs").addEventListener("pointerdown", ev => drag(ev, "size"));
}
function visiblePage(){   // העמוד שנגעו בו לאחרונה (אם הוא עדיין על המסך), אחרת העמוד שבאמצע המסך
  const els = [...document.querySelectorAll(".ds-page")], on = i => { const r = els[i] && els[i].getBoundingClientRect(); return r && r.bottom > 40 && r.top < innerHeight - 40; };
  if(DS.lastPage != null && on(DS.lastPage)) return DS.lastPage;
  const mid = innerHeight / 2; let best = 0, bd = Infinity;
  els.forEach((el, i) => { const r = el.getBoundingClientRect(), dd = r.top <= mid && r.bottom >= mid ? 0 : Math.min(Math.abs(r.top - mid), Math.abs(r.bottom - mid)); if(dd < bd){ bd = dd; best = i; } });
  return best;
}
$("#dsPages").addEventListener("pointerdown", ev => { const pg = ev.target.closest(".ds-page"); if(pg) DS.lastPage = +pg.dataset.p; });
document.addEventListener("scroll", () => { DS.lastPage = null; }, { passive: true });
async function addItem(src, wFrac){
  const im = await loadImg(src); const page = visiblePage(), pg = DS.pages[page], ar = im.naturalHeight / im.naturalWidth;
  const w = wFrac, h = w * ar * pg.w / pg.h, el = pageEl(page), r = el.getBoundingClientRect();
  const midY = Math.min(1, Math.max(0, ((Math.min(r.bottom, innerHeight) + Math.max(r.top, 0)) / 2 - r.top) / r.height));
  const near = DS.items.filter(z => z.page === page && Math.abs(z.y - (midY - h / 2)) < 0.12).length;   // לא לערום פריטים זה על זה
  const midX = Math.min(1, Math.max(0, ((Math.min(r.right, innerWidth) + Math.max(r.left, 0)) / 2 - r.left) / r.width));
  const it = { id: uid(), page, src, ar, w, x: Math.min(1 - w, Math.max(0, midX - w / 2)), y: Math.min(1 - h, Math.max(0, midY - h / 2 + near * 0.07)) };
  DS.items.push(it); drawItem(it); select(it.id); resetOut();
  if(DS.pages.length > 1) setStatus("#dsStatus", `נוסף לעמוד ${page + 1}. אפשר לגרור לעמוד אחר, או להשתמש בכפתורי העמודים.`, "ok");
}
function textPng(t){
  const c = document.createElement("canvas"), x = c.getContext("2d"), f = '700 64px Arimo, Arial, sans-serif';
  x.font = f; const w = Math.ceil(x.measureText(t).width) + 16; c.width = w; c.height = 86;
  x.font = f; x.direction = "rtl"; x.textAlign = "center"; x.textBaseline = "middle"; x.fillStyle = "#0b1d4d"; x.fillText(t, w / 2, 45);
  return c.toDataURL("image/png");
}
document.querySelector(".ds-tools").addEventListener("click", async ev => {
  const b = ev.target.closest("[data-tool]"); if(!b || !DS.pages.length) return; const t = b.dataset.tool;
  if(t === "mysig"){ const s = store.get("att_sig"); if(!s) return setStatus("#dsLoadStatus", 'אין חתימה שמורה. אפשר להוסיף אותה ב"הפרטים שלי" בלוח הבקרה, או לחתום ביד.', "err"); await addItem(s, 0.22); }
  if(t === "draw") openPad();
  if(t === "date") await addItem(textPng(dmyFull()), 0.16);
  if(t === "text"){ $("#dsAddF").hidden = true; setTapMode(DS.tapMode ? false : "text"); }
  if(t === "field"){ const a = $("#dsAddF"); a.hidden = !a.hidden; if(a.hidden) setTapMode(false); }
});
$("#dsAddF").addEventListener("click", ev => { const b = ev.target.closest("[data-addk]"); if(!b) return;
  $("#dsAddF").hidden = true; setTapMode(b.dataset.addk || false); });

/* ---------- חתימה ביד ---------- */
let pctx = null, pdrawn = false;
function openPad(){
  const dlg = $("#dsPadDlg"); dlg.showModal();
  const cv = $("#dsPad"), r = cv.getBoundingClientRect(), dpr = Math.max(1, devicePixelRatio || 1);
  cv.width = r.width * dpr; cv.height = r.height * dpr; pctx = cv.getContext("2d"); pctx.scale(dpr, dpr);
  pctx.lineWidth = 2.6; pctx.lineCap = pctx.lineJoin = "round"; pctx.strokeStyle = "#0b1d4d"; pctx.fillStyle = "#0b1d4d";
  pdrawn = false; $("#dsPadPh").hidden = false;
}
(function(){
  const cv = $("#dsPad"); let last = null;
  const pt = ev => { const b = cv.getBoundingClientRect(); return [ev.clientX - b.left, ev.clientY - b.top]; };
  cv.addEventListener("pointerdown", ev => { cv.setPointerCapture(ev.pointerId); last = pt(ev); pctx.beginPath(); pctx.arc(last[0], last[1], 1.2, 0, 7); pctx.fill(); pdrawn = true; $("#dsPadPh").hidden = true; });
  cv.addEventListener("pointermove", ev => { if(!last) return; const p = pt(ev); pctx.beginPath(); pctx.moveTo(last[0], last[1]); pctx.lineTo(p[0], p[1]); pctx.stroke(); last = p; });
  ["pointerup","pointercancel"].forEach(t => cv.addEventListener(t, () => { last = null; }));
  $("#dsPadClear").onclick = () => { pctx.save(); pctx.setTransform(1,0,0,1,0,0); pctx.clearRect(0,0,cv.width,cv.height); pctx.restore(); pdrawn = false; $("#dsPadPh").hidden = false; };
})();
function trimmed(cv){
  const w = cv.width, h = cv.height, d = cv.getContext("2d").getImageData(0, 0, w, h).data; let x0 = w, y0 = h, x1 = -1, y1 = -1;
  for(let y = 0; y < h; y++) for(let x = 0; x < w; x++) if(d[(y*w + x)*4 + 3] > 20){ if(x < x0) x0 = x; if(x > x1) x1 = x; if(y < y0) y0 = y; if(y > y1) y1 = y; }
  if(x1 < 0) return null; const p = 6; x0 = Math.max(0, x0 - p); y0 = Math.max(0, y0 - p); x1 = Math.min(w - 1, x1 + p); y1 = Math.min(h - 1, y1 + p);
  const o = document.createElement("canvas"); o.width = x1 - x0 + 1; o.height = y1 - y0 + 1; o.getContext("2d").drawImage(cv, x0, y0, o.width, o.height, 0, 0, o.width, o.height);
  return o.toDataURL("image/png");
}
$("#dsPadDlg").addEventListener("close", async () => {
  if($("#dsPadDlg").returnValue !== "ok" || !pdrawn) return;
  const src = trimmed($("#dsPad")); if(!src) return; DS.padSig = src;
  const f = DS.padTarget && DS.fields.find(z => z.id === DS.padTarget); DS.padTarget = null;
  if(f){ f.value = src; drawField(f); fillInfo(); resetOut(); openFill(f.id); } else await addItem(src, 0.22);
});

/* ---------- שדות למילוי: זיהוי, מילוי, ציור ב-PDF ---------- */
// מקורות: "acro" – שדות אמיתיים של PDF; "line" – קווים ריקים (____ / ....); "manual" – נגיעה בדף
const GENERIC = /^(text|field|untitled|check ?(box)?|button|fill|radio|combo|list|dropdown|sign(ature)?|טקסט|שדה)[\s_-]*\d*$/i;
const BLANK = /_{3,}|\.{6,}|…{2,}/;   // בלי g: לפיצול ולהחלפה
const blankG = () => /_{3,}|\.{6,}|…{2,}/g;   // חדש לכל לולאה
const cleanLabel = (s, head) => String(s || "").replace(/_{2,}|\.{3,}|…+/g, " ").replace(/[:\s]+$/,"").replace(/^[:\s]+/,"").replace(/\s+/g," ").trim()
  .replace(/(^|\s)([\u05d0-\u05ea])\.([\u05d0-\u05ea])(?=\s|$)/g, (m, a, x, y) => a + y + "." + x)   // "ז.ת" שהתהפך -> "ת.ז"
  .replace(/^(.{40}).+$/, head ? "$1…" : "$&").slice(head ? 0 : -40);
const mctx = document.createElement("canvas").getContext("2d");
function posFrac(str, i){ mctx.font = "20px Arial, sans-serif"; const all = mctx.measureText(str).width || 1; return mctx.measureText(str.slice(0, i)).width / all; }
// טבלאות: פס כותרת (מלבן נמוך עם טקסט) – השדה הוא התא הריק שמעליו, או השורות הריקות שמתחתיו (כותרת של טבלה)
async function detectCells(pg, texts, frac, pi){
  const OPS = pdfjsLib.OPS, ol = await pg.getOperatorList(), H = [], R = [];
  let ctm = [1,0,0,1,0,0]; const st = [];
  const mul = (m, n) => [m[0]*n[0]+m[2]*n[1], m[1]*n[0]+m[3]*n[1], m[0]*n[2]+m[2]*n[3], m[1]*n[2]+m[3]*n[3], m[0]*n[4]+m[2]*n[5]+m[4], m[1]*n[4]+m[3]*n[5]+m[5]];
  const T = (x, y) => [ctm[0]*x + ctm[2]*y + ctm[4], ctm[1]*x + ctm[3]*y + ctm[5]];
  ol.fnArray.forEach((fn, i) => { const a = ol.argsArray[i];
    if(fn === OPS.save) st.push(ctm.slice()); else if(fn === OPS.restore) ctm = st.pop() || ctm; else if(fn === OPS.transform) ctm = mul(ctm, a);
    else if(fn === OPS.constructPath){ const ops = a[0], ar = a[1]; let j = 0, cur = null;
      ops.forEach(op => {
        if(op === OPS.rectangle){ const p1 = T(ar[j], ar[j+1]), p2 = T(ar[j] + ar[j+2], ar[j+1] + ar[j+3]); j += 4;
          const x0 = Math.min(p1[0], p2[0]), x1 = Math.max(p1[0], p2[0]), y0 = Math.min(p1[1], p2[1]), y1 = Math.max(p1[1], p2[1]);
          R.push({ x0, x1, y0, y1 }); if(x1 - x0 > 15){ H.push({ x0, x1, y: y0 }, { x0, x1, y: y1 }); } }
        else if(op === OPS.moveTo){ cur = T(ar[j], ar[j+1]); j += 2; }
        else if(op === OPS.lineTo){ const p = T(ar[j], ar[j+1]); j += 2; if(cur && Math.abs(p[1] - cur[1]) < 0.8 && Math.abs(p[0] - cur[0]) > 15) H.push({ x0: Math.min(p[0], cur[0]), x1: Math.max(p[0], cur[0]), y: (p[1] + cur[1]) / 2 }); cur = p; }
        else if(op === OPS.curveTo) j += 6; else if(op === OPS.curveTo2 || op === OPS.curveTo3) j += 4;
      }); }
  });
  if(!H.length) return;
  const isMark = s => /^[-✗✘✓✔×xX○◯☐□▢❑*]+$/.test(s.trim());
  const textIn = (x0, x1, y0, y1) => texts.some(t => { if(isMark(t.str)) return false; const cy = t.y + t.h * 0.35; return Math.min(t.x + t.w, x1) - Math.max(t.x, x0) > 2 && cy > y0 && cy < y1; });
  const covers = (h, x0, x1) => Math.min(h.x1, x1) - Math.max(h.x0, x0) > (x1 - x0) * 0.6;
  const strips = R.filter(r => r.y1 - r.y0 > 6 && r.y1 - r.y0 < 20 && r.x1 - r.x0 > 20).map(r => ({ ...r, txt: texts.filter(t => !isMark(t.str) && t.x + t.w / 2 > r.x0 && t.x + t.w / 2 < r.x1 && t.y > r.y0 - 1 && t.y < r.y1 - 2) }))
    .filter(r => r.txt.length && r.txt.every(t => t.h < 12) && r.y0 > 28);   // לא בשולי הדף (מספר עמוד וכו')
  const add = (x0, x1, y0, y1, label) => { const r = frac([x0 + 1.5, y0 + 1, x1 - 1.5, y1 - 1]);
    DS.fields.push({ id: uid(), src: "line", page: pi, ...r, label, kind: /חתימ/.test(label) ? "sig" : "text", value: "", cell: true }); };
  strips.forEach(S => {
    const label = cleanLabel(S.txt.sort((a, b) => b.y - a.y || b.x - a.x).map(t => t.str).join(" ").replace(/\*/g, ""));
    const up = H.filter(h => h.y > S.y1 + 2 && covers(h, S.x0, S.x1)).sort((a, b) => a.y - b.y)[0];
    if(up && up.y - S.y1 >= 8 && up.y - S.y1 <= 46 && !textIn(S.x0, S.x1, S.y1 + 0.5, up.y - 0.5) && !strips.some(o => o !== S && o.y0 > S.y1 && o.y0 < up.y && covers(o, S.x0, S.x1))){
      add(S.x0, S.x1, S.y1, up.y, label); return; }
    // כותרת של טבלה: שורות ריקות מתחת
    let top = S.y0, row = 0; const rows = [];
    while(row < 12){
      const dn = H.filter(h => h.y < top - 2 && covers(h, S.x0, S.x1)).sort((a, b) => b.y - a.y)[0];
      if(!dn || top - dn.y < 8 || top - dn.y > 40 || textIn(S.x0, S.x1, dn.y + 0.5, top - 0.5) || strips.some(o => o !== S && o.y1 > dn.y + 1 && o.y0 < top - 1 && covers(o, S.x0, S.x1))) break;
      row++; rows.push([dn.y, top]); top = dn.y;
    }
    if(rows.length >= 2) rows.forEach(([y0, y1], k) => add(S.x0, S.x1, y0, y1, `${label} – שורה ${k + 1}`));
  });
}
async function detectFields(pg, v1, pi){
  const W = v1.width, H = v1.height;
  const frac = r => { const [a,b,c,d] = v1.convertToViewportRectangle(r); const x0 = Math.min(a,c), x1 = Math.max(a,c), y0 = Math.min(b,d), y1 = Math.max(b,d);
    return { x: x0 / W, y: y0 / H, w: (x1 - x0) / W, h: (y1 - y0) / H }; };
  let tc = null; try{ tc = await pg.getTextContent(); }catch(_){}
  const texts = (tc ? tc.items : []).filter(t => t.str && t.str.trim()).map(t => ({ str: t.str, dir: t.dir, x: t.transform[4], y: t.transform[5], w: t.width, h: Math.hypot(t.transform[2], t.transform[3]) || t.height || 10 }));
  // כותרת לשדה: טקסט באותה שורה – קודם מימין (עברית), אחר כך משמאל, ואם אין – מעל
  const words = () => texts.filter(t => !/^[\ue000-\uf8ff○◯☐□▢❑✗✘✓✔]+$/.test(t.str.trim()));   // בלי סמלים (עיגולים, ✗)
  const labelNear = (x0, x1, yb, h) => {
    const same = words().filter(t => Math.abs(t.y - yb) < Math.max(h, t.h) * 0.45 && t.str.replace(blankG(), "").trim());
    let best = null, bd = 1e9;
    same.forEach(t => { const d = t.x - x1; if(d > -3 && d < 260 && d < bd){ bd = d; best = t; } });
    if(best) return cleanLabel(best.str.split(BLANK).filter(z => z.trim()).pop());
    bd = 1e9; same.forEach(t => { const d = x0 - (t.x + t.w); if(d > -3 && d < 200 && d < bd){ bd = d; best = t; } });
    if(best) return cleanLabel(best.str.split(BLANK).filter(z => z.trim())[0]);
    bd = 1e9; words().forEach(t => { const d = t.y - yb; if(d > 0 && d < h * 2.6 && t.x < x1 + 20 && t.x + t.w > x0 - 20 && d < bd){ bd = d; best = t; } });
    return best ? cleanLabel(best.str) : "";
  };
  let anns = []; try{ anns = await pg.getAnnotations(); }catch(_){}
  const wid = anns.filter(a => a.subtype === "Widget" && a.fieldType && !a.hidden && !a.pushButton && !a.readOnly);
  const radios = {};
  wid.forEach(a => {
    const r = frac(a.rect), nm = String(a.fieldName || ""), last = nm.split(".").pop();
    let label = a.alternativeText || (last && !GENERIC.test(last) ? last.replace(/[_]+/g, " ").trim() : "");
    if(!label){ const yb = Math.min(a.rect[1], a.rect[3]); label = labelNear(Math.min(a.rect[0], a.rect[2]), Math.max(a.rect[0], a.rect[2]), yb + 2, Math.abs(a.rect[3] - a.rect[1])); }
    const base = { id: uid(), src: "acro", name: nm, page: pi, ...r, label: cleanLabel(label) };
    const isSig = /חתימ/.test(label) || /^sign(ature)?[\s_-]*\d*$/i.test(last);
    if(a.fieldType === "Tx") DS.fields.push({ ...base, kind: isSig ? "sig" : "text", value: typeof a.fieldValue === "string" ? a.fieldValue : "" });
    else if(a.fieldType === "Sig") DS.fields.push({ ...base, kind: "sig", value: "" });
    else if(a.fieldType === "Ch") DS.fields.push({ ...base, kind: "select", options: (a.options || []).map(o => o.displayValue || o.exportValue), value: [].concat(a.fieldValue || [])[0] || "" });
    else if(a.fieldType === "Btn" && a.radioButton){
      const g = radios[nm] = radios[nm] || { ...base, kind: "radio", options: [], value: "" };
      const opt = String(a.buttonValue || ""); g.options.push({ value: opt, page: pi, ...r, label: labelNear(Math.min(a.rect[0], a.rect[2]), Math.max(a.rect[0], a.rect[2]), Math.min(a.rect[1], a.rect[3]) + 2, Math.abs(a.rect[3] - a.rect[1])) || opt });
      if(a.fieldValue && a.fieldValue === a.buttonValue) g.value = opt;
    }
    else if(a.fieldType === "Btn") DS.fields.push({ ...base, kind: "check", value: !!(a.fieldValue && a.fieldValue !== "Off") });
  });
  Object.values(radios).forEach(g => { const o = g.options[0]; Object.assign(g, { page: o.page, x: o.x, y: o.y, w: o.w, h: o.h, label: g.label || "בחירה" }); DS.fields.push(g); });
  if(wid.length) return;
  // אין שדות אמיתיים: 1) טבלאות – תא ריק ליד פס כותרת; 2) קווים ריקים; 3) עיגולים וריבועי סימון
  try{ await detectCells(pg, texts, frac, pi); }catch(_){}
  const GLY = /^[\ue000-\uf8ff○◯☐□▢❑]$/;
  texts.filter(t => GLY.test(t.str.trim())).forEach(t => {
    const sz = Math.max(t.w, t.h * 0.8), same = texts.filter(z => z !== t && !GLY.test(z.str.trim()) && Math.abs(z.y - t.y) < t.h * 0.6);
    let best = null, bd = 30;
    same.forEach(z => { const g = Math.min(Math.abs(z.x + z.w - t.x), Math.abs(t.x + sz - z.x)); if(g < bd){ bd = g; best = z; } });
    const r = frac([t.x, t.y - t.h * 0.12, t.x + sz, t.y + t.h * 0.88]);
    if(!DS.fields.some(f => f.page === pi && Math.abs(f.x - r.x) < 0.004 && Math.abs(f.y - r.y) < 0.004))
      DS.fields.push({ id: uid(), src: "line", page: pi, ...r, label: best ? cleanLabel(best.str, true) : "", kind: "check", value: false });
  });
  texts.forEach(t => {
    const n = t.str.length, re = blankG(); let m, prev = 0;
    while((m = re.exec(t.str))){
      const a = m.index, b = a + m[0].length; let x0, x1;
      const fa = posFrac(t.str, a), fb = posFrac(t.str, b);   // לפי רוחב התווים האמיתי (נקודות צרות מאותיות)
      if(t.dir === "rtl"){ x1 = t.x + t.w - fa * t.w; x0 = t.x + t.w - fb * t.w; } else { x0 = t.x + fa * t.w; x1 = t.x + fb * t.w; }
      if(x1 - x0 >= 18){
        // הכותרת שמימין לקו: בשורה הפוכה (ltr) היא אחרי הקו במחרוזת, בשורה רגילה (rtl) – לפניו
        const nb = blankG(); nb.lastIndex = b; const nx = nb.exec(t.str), next = nx ? nx.index : n;
        const right = cleanLabel(t.dir === "rtl" ? t.str.slice(prev, a) : t.str.slice(b, next)), left = cleanLabel(t.dir === "rtl" ? t.str.slice(b, next) : t.str.slice(prev, a));
        const label = right || labelNear(x0, x1, t.y, t.h) || left;
        DS.fields.push({ id: uid(), src: "line", page: pi, ...frac([x0, t.y - t.h * 0.22, x1, t.y + t.h * 1.0]), label, kind: /חתימ/.test(label) ? "sig" : "text", value: "" });
      }
      prev = b;
    }
    const cb = /[☐□▢❑]/g; let c; if(t.str.trim().length <= 1) return;
    while((c = cb.exec(t.str))){
      const a = c.index, cw = t.w / n, cx = t.dir === "rtl" ? t.x + t.w - (a + 1) * cw : t.x + a * cw, sz = Math.max(cw, t.h * 0.8);
      const lab = cleanLabel(t.str.slice(a + 1).split(/[☐□▢❑]/)[0]) || labelNear(cx, cx + sz, t.y, t.h);
      DS.fields.push({ id: uid(), src: "line", page: pi, ...frac([cx, t.y - t.h * 0.1, cx + sz, t.y + t.h * 0.85]), label: lab, kind: "check", value: false });
    }
  });
}
function dedupe(){
  const ov = (a, b) => a.page === b.page && Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x) > 0.3 * Math.min(a.w, b.w) && Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y) > 0.3 * Math.min(a.h, b.h);
  DS.fields = DS.fields.filter(f => !(f.cell && DS.fields.some(g => !g.cell && g.kind !== "check" && ov(f, g))));
}
// מילוי אוטומטי מ"הפרטים שלי"
function autofill(){
  const name = (store.get("att_name") || "").trim(), tz = (store.get("att_tz") || "").trim(), parts = name.split(/\s+/);
  const used = {};   // השם והת.ז שלי – רק בשדה הראשון מכל סוג (השאר שייכים לאנשים אחרים בטופס), ולא בשורות של טבלה
  fieldOrder().forEach(f => {
    if(f.kind !== "text" || f.value || / – שורה \d+$/.test(f.label)) return; const l = f.label; let v = "", key = "";
    if(/שם\s*פרטי/.test(l) && !/משפחה/.test(l)){ v = parts[0] || ""; key = "first"; }
    else if(/שם\s*ה?משפחה/.test(l) && !/פרטי/.test(l)){ v = parts.slice(1).join(" "); key = "last"; }
    else if(/^שם$|שם\s*מלא|שם\s*פרטי\s*ו|שם\s*ה?(עובד|מבקש|מטפל|פסיכולוג|חותם|ממלא|מגיש)/.test(l)){ v = name; key = "name"; }
    else if(/ת\.?\s?ז|ז\.\s?ת|תעודת\s*זהות|מס(פר|[׳'])?\s*זהות/.test(l)){ v = tz; key = "tz"; }
    else if(/^תאריך$|^תאריך\s*(החתימה|הבקשה|מילוי|היום)/.test(l)) v = dmyFull();
    if(key){ if(used[key]) return; used[key] = true; }
    if(v){ f.value = v; f.auto = true; }
  });
}
const fieldOrder = () => DS.fields.slice().sort((a,b) => a.page - b.page || (Math.abs(a.y - b.y) > 0.008 ? a.y - b.y : (b.x + b.w) - (a.x + a.w)));
const filledF = f => f.kind === "check" ? f.value === true : !!f.value;
function drawField(f){
  let el = document.getElementById("dsf_" + f.id), pgEl = pageEl(f.page); if(!pgEl) return;
  if(!el){ el = document.createElement("div"); el.id = "dsf_" + f.id; el.className = "ds-field"; pgEl.appendChild(el); bindField(el, f); }
  const pg = DS.pages[f.page];
  el.className = `ds-field k-${f.kind}${filledF(f) ? " filled" : ""}${f.auto ? " auto" : ""}${DS.cur === f.id ? " cur" : ""}${f.moving ? " moving" : ""}`;
  Object.assign(el.style, { left: f.x * 100 + "%", top: f.y * 100 + "%", width: f.w * 100 + "%", height: f.h * 100 + "%",
    fontSize: `max(7px, ${Math.min(f.h * pg.h / pg.w * 100 * 0.68, 12 / pg.w * 100).toFixed(2)}cqw)` });
  el.title = f.label || "";
  if(f.kind === "radio"){ el.innerHTML = ""; drawRadioOpts(f); el.style.display = "none"; return; }
  el.innerHTML = f.kind === "check" ? (f.value ? "✓" : "") : f.kind === "sig" ? (f.value ? `<img src="${f.value}" alt="">` : '<span class="ph">חתימה</span>') : f.value ? e(f.value) : "";
}
function drawRadioOpts(f){
  f.options.forEach((o, i) => { const id = "dsf_" + f.id + "_" + i; let el = document.getElementById(id), pgEl = pageEl(o.page); if(!pgEl) return;
    if(!el){ el = document.createElement("div"); el.id = id; pgEl.appendChild(el); bindField(el, f, true); }
    const pg = DS.pages[o.page];
    el.className = `ds-field k-radio${f.value ? " filled" : ""}${DS.cur === f.id ? " cur" : ""}`;
    Object.assign(el.style, { left: o.x * 100 + "%", top: o.y * 100 + "%", width: o.w * 100 + "%", height: o.h * 100 + "%", fontSize: `max(7px, ${(o.h * pg.h / pg.w * 100 * 0.8).toFixed(2)}cqw)` });
    el.textContent = f.value === o.value ? "✓" : ""; });
}
function bindField(el, f, fixed){
  // נגיעה רגילה פותחת את השדה, וגלילה מעל השדות גוללת את הדף. הזזה – רק אחרי "הזזת השדה" בחלון המילוי.
  el.addEventListener("click", ev => { if(DS.tapMode || f.moving || DS.justMoved) return; ev.stopPropagation(); openFill(f.id); });
  el.addEventListener("pointerdown", ev => {
    if(!f.moving || fixed) return; ev.preventDefault(); ev.stopPropagation();
    const box = pageEl(f.page).getBoundingClientRect(), sx = ev.clientX, sy = ev.clientY, o = { x: f.x, y: f.y }; let moved = false;
    el.setPointerCapture(ev.pointerId);
    const mv = m => { if(!moved && Math.hypot(m.clientX - sx, m.clientY - sy) < 6) return; moved = true;
      f.x = Math.min(1 - f.w, Math.max(0, o.x + (m.clientX - sx) / box.width)); f.y = Math.min(1 - f.h, Math.max(0, o.y + (m.clientY - sy) / box.height)); drawField(f); };
    const up = () => { el.removeEventListener("pointermove", mv); el.removeEventListener("pointerup", up); el.removeEventListener("pointercancel", up);
      if(moved){ resetOut(); return; }
      f.moving = false; drawField(f); DS.justMoved = true; setTimeout(() => { DS.justMoved = false; }, 350);   // נגיעה בלי גרירה – סיום ההזזה
      setStatus("#dsLoadStatus", "השדה הוזז.", "ok"); openFill(f.id); };
    el.addEventListener("pointermove", mv); el.addEventListener("pointerup", up); el.addEventListener("pointercancel", up);
  });
}
function drawFields(){ DS.fields.forEach(drawField); fillInfo(); }
function fillInfo(){
  const n = DS.fields.length, done = DS.fields.filter(filledF).length;
  $("#dsFillBar").hidden = !n;
  $("#dsFillGo").textContent = done === 0 ? `📝 מילוי השדות (${n})` : done < n ? `📝 המשך מילוי (${done}/${n})` : `📝 עריכת השדות (${n})`;
  $("#dsFillInfo").textContent = n ? (DS.fields.some(f => f.src === "acro") ? "בטופס יש שדות מובנים למילוי." : "השדות זוהו לפי הקווים הריקים בטופס – אפשר להזיז שדה, להסיר, או להוסיף ב\"כתיבה על הדף\".") : "";
}

/* ---------- חלון המילוי (בתחתית המסך, הדף נשאר גלוי) ---------- */
function openFill(id){
  const list = fieldOrder(), i = list.findIndex(f => f.id === id), f = list[i]; if(!f) return;
  const prevCur = DS.cur; DS.cur = id; [prevCur, id].forEach(x => { const z = DS.fields.find(q => q.id === x); if(z) drawField(z); });
  const dlg = $("#dsFillDlg"); if(!dlg.open) dlg.show(); document.body.classList.add("ds-filling"); placeSheet();
  $("#dsfPos").textContent = `שדה ${i + 1} מתוך ${list.length}${f.auto ? " · מולא אוטומטית" : ""}`;
  $("#dsfLabel").textContent = f.label || (f.kind === "sig" ? "חתימה" : f.kind === "check" ? "סימון" : "שדה בלי כותרת");
  const body = $("#dsfBody"), chips = `<div class="dsf-chips">${[["השם שלי", store.get("att_name")], ["ת.ז", store.get("att_tz")], ["התאריך היום", dmyFull()]].filter(c => c[1]).map(c => `<button type="button" data-chip="${e(c[1])}">${c[0]}</button>`).join("")}</div>`;
  if(f.kind === "text") body.innerHTML = `<input type="text" id="dsfIn" name="f${Date.now().toString(36)}" value="${e(f.value)}" enterkeyhint="next" autocomplete="off" autocorrect="off" spellcheck="false">${chips}`;   // בלי הצעות של הדפדפן מעל המקלדת
  else if(f.kind === "select") body.innerHTML = `<select id="dsfIn"><option value="">—</option>${f.options.map(o => `<option ${o === f.value ? "selected" : ""}>${e(o)}</option>`).join("")}</select>`;
  else if(f.kind === "check") body.innerHTML = `<label class="chk" style="font-size:17px"><input type="checkbox" id="dsfIn" ${f.value ? "checked" : ""} style="width:24px;height:24px"> מסומן</label>`;
  else if(f.kind === "radio") body.innerHTML = `<div class="opts">${f.options.map((o, k) => `<label><input type="radio" name="dsfR" value="${k}" ${f.value === o.value ? "checked" : ""}> ${e(o.label || o.value)}</label>`).join("")}</div>`;
  else body.innerHTML = `<div class="dsf-sigprev">${f.value ? `<img src="${f.value}" alt="">` : '<span class="hint" style="margin:0">עוד לא נחתם</span>'}</div>
    <div class="bar" style="margin-top:0"><button type="button" data-sig="mine">✍️ החתימה שלי</button><button type="button" data-sig="draw">🖊️ חתימה ביד</button>${f.value ? '<button type="button" class="x" data-sig="clear">ניקוי</button>' : ""}</div>`;
  $("#dsfPrev").disabled = i === 0; $("#dsfNext").textContent = i === list.length - 1 ? "סיום" : "הבא";
  $("#dsfAdjGo").hidden = f.kind === "radio"; if(f.kind === "radio") dlg.classList.remove("adj");
  const inEl = $("#dsfIn"); if(inEl && f.kind === "text") setTimeout(() => inEl.focus({ preventScroll: true }), 60);
  const el = document.getElementById("dsf_" + f.id) || document.getElementById("dsf_" + f.id + "_0");
  // השדה צריך להיראות מעל החלון (ומעל המקלדת, אם היא פתוחה)
  const keep = () => { if(!el) return; const vv = window.visualViewport, top = (vv ? vv.offsetTop : 0) + (parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--navh")) || 0), vh = (vv ? vv.height + vv.offsetTop : innerHeight) - top;
    const r = el.getBoundingClientRect(), room = top + vh - dlg.getBoundingClientRect().height;
    if(r.top < top + 60 || r.bottom > room - 16) window.scrollBy({ top: r.top - top - Math.max(60, (room - top) / 2 - r.height), behavior: "smooth" }); };
  keep(); setTimeout(() => { placeSheet(); keep(); }, 450);   // שוב אחרי שהמקלדת סיימה להיפתח
}
const curF = () => DS.fields.find(f => f.id === DS.cur);
function commit(){
  const f = curF(); if(!f) return; const inEl = $("#dsfIn");
  if(f.kind === "text" || f.kind === "select"){ const v = inEl.value.trim(); if(v !== f.value){ f.value = v; f.auto = false; } }
  else if(f.kind === "check") f.value = inEl.checked;
  else if(f.kind === "radio"){ const r = document.querySelector('input[name="dsfR"]:checked'); f.value = r ? f.options[+r.value].value : ""; }
  drawField(f); fillInfo(); resetOut();
}
function step(d){
  commit(); const list = fieldOrder(), i = list.findIndex(f => f.id === DS.cur), n = list[i + d];
  if(n) openFill(n.id); else closeFill();
}
function closeFill(){
  commit(); const dlg = $("#dsFillDlg"); if(dlg.open) dlg.close(); const p = DS.cur; DS.cur = null; const f = DS.fields.find(q => q.id === p); if(f) drawField(f);
  const empty = DS.fields.filter(f => !filledF(f) && f.kind !== "check").length;
  setStatus("#dsLoadStatus", empty ? `נשארו ${empty === 1 ? "שדה אחד ריק" : empty + " שדות ריקים"} (אפשר להשאיר ריקים).` : "כל השדות מולאו.", empty ? "" : "ok");
}
// נגיעה מחוץ לחלון ומחוץ לשדות סוגרת אותו, כדי שלא יסתיר את כפתורי השמירה
// "click" ולא "pointerdown": גלילה של הדף לא סוגרת את החלון – רק נגיעה קצרה מחוץ לו
document.addEventListener("click", ev => { const d = $("#dsFillDlg"); if(d.open && !ev.target.closest("#dsFillDlg") && !ev.target.closest(".ds-field") && !ev.target.closest("#dsPadDlg") && !ev.target.closest(".ds-tools")) closeFill(); }, true);
// כשהמקלדת פתוחה – החלון עולה מעליה (אחרת הוא נשאר מאחורי המקלדת ולא רואים אותו)
function placeSheet(){
  const d = $("#dsFillDlg"), vv = window.visualViewport; if(!d.open || !vv) return;
  const hidden = Math.max(0, window.innerHeight - vv.height - vv.offsetTop);   // הגובה שהמקלדת מסתירה
  d.style.bottom = hidden + "px"; d.style.maxHeight = Math.max(160, vv.height * 0.6) + "px";
  document.body.style.paddingBottom = (d.getBoundingClientRect().height + hidden + 40) + "px";   // מקום לגלול גם את השדות שבתחתית הדף
}
if(window.visualViewport){ visualViewport.addEventListener("resize", placeSheet); visualViewport.addEventListener("scroll", placeSheet); }
$("#dsFillDlg").addEventListener("close", () => { document.body.style.paddingBottom = ""; document.body.classList.remove("ds-filling"); $("#dsFillDlg").classList.remove("adj"); });
$("#dsfAdjGo").onclick = () => { const d = $("#dsFillDlg"); d.classList.add("adj"); document.activeElement && document.activeElement.blur && document.activeElement.blur();
  setTimeout(() => { placeSheet(); const f = curF(), el = f && (document.getElementById("dsf_" + f.id) || document.getElementById("dsf_" + f.id + "_0")); if(!el) return;
    const navh = parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--navh")) || 0, r = el.getBoundingClientRect(), bottom = d.getBoundingClientRect().top;
    window.scrollBy({ top: r.top + r.height / 2 - (navh + bottom) / 2, behavior: "smooth" }); }, 60); };   // השדה באמצע השטח הפנוי
$("#dsfAdjDone").onclick = () => { $("#dsFillDlg").classList.remove("adj"); setTimeout(placeSheet, 30); };
$("#dsfNext").onclick = () => step(1);
$("#dsfPrev").onclick = () => step(-1);
$("#dsFillDlg").addEventListener("close", () => { if(DS.cur){ commit(); const p = DS.cur; DS.cur = null; const f = DS.fields.find(q => q.id === p); if(f) drawField(f); } });
$("#dsFillDlg").addEventListener("keydown", ev => { if(ev.key === "Enter" && ev.target.id === "dsfIn"){ ev.preventDefault(); step(1); } });
$("#dsfBody").addEventListener("click", ev => {
  const c = ev.target.closest("[data-chip]"); if(c){ $("#dsfIn").value = c.dataset.chip; commit(); return; }
  const s = ev.target.closest("[data-sig]"), f = curF(); if(!s || !f) return;
  if(s.dataset.sig === "mine"){ const v = store.get("att_sig"); if(!v) return setStatus("#dsLoadStatus", 'אין חתימה שמורה. אפשר להוסיף ב"הפרטים שלי", או לחתום ביד.', "err"); f.value = v; drawField(f); fillInfo(); resetOut(); openFill(f.id); }
  if(s.dataset.sig === "clear"){ f.value = ""; drawField(f); fillInfo(); resetOut(); openFill(f.id); }
  if(s.dataset.sig === "draw"){ DS.padTarget = f.id; openPad(); }
});
$("#dsfDel").onclick = () => { const f = curF(); if(!f) return; const list = fieldOrder(), i = list.findIndex(z => z.id === f.id);
  DS.fields = DS.fields.filter(z => z !== f); document.querySelectorAll(`[id^="dsf_${f.id}"]`).forEach(x => x.remove()); DS.cur = null; resetOut(); fillInfo();
  const n = fieldOrder()[Math.min(i, DS.fields.length - 1)]; if(n) openFill(n.id); else $("#dsFillDlg").close(); };
$("#dsfMove").onclick = () => { const f = curF(); if(!f) return; commit();
  DS.fields.forEach(z => { if(z.moving && z !== f){ z.moving = false; drawField(z); } });
  f.moving = true; $("#dsFillDlg").close(); drawField(f);
  setStatus("#dsLoadStatus", "גרור את השדה המסומן בכתום למקום הנכון. נגיעה בו בלי לגרור – סיום.", ""); };
/* גודל ומיקום של השדה שבחלון: החתימה / הטקסט בתוכו גדלים וזזים איתו */
function fieldScale(f, k){
  const pg = DS.pages[f.page], cx = f.x + f.w / 2, cy = f.y + f.h / 2, bot = f.y + f.h;
  let kw = k, kh = k;
  // חתימה בשדה צר ורחב: בהגדלה קודם מגביהים (אחרת החתימה נשארת זעירה)
  if(f.kind === "sig" && k > 1 && f.h * pg.h < f.w * pg.w / 3.2){ kw = 1; kh = Math.max(k, (f.h * pg.h + 6) / (f.h * pg.h)); }
  const w = Math.max(0.02, Math.min(1, f.w * kw)), h = Math.max(6 / pg.h, Math.min(1, f.h * kh));
  f.w = w; f.h = h; f.x = Math.min(1 - w, Math.max(0, cx - w / 2));
  f.y = Math.min(1 - h, Math.max(0, f.kind === "sig" ? bot - h : cy - h / 2));   // חתימה נשארת על הקו
  drawField(f);
}
function fieldNudge(f, dx, dy){
  const pg = DS.pages[f.page], st = 0.004 / ZOOMS[zoomI] * 1.5;
  f.x = Math.min(1 - f.w, Math.max(0, f.x + dx * st)); f.y = Math.min(1 - f.h, Math.max(0, f.y + dy * st * pg.w / pg.h)); drawField(f);
}
$("#dsfAdj").addEventListener("pointerdown", ev => {
  const b = ev.target.closest("button"); const f = curF(); if(!b || !f) return; ev.preventDefault();
  const act = () => b.dataset.fs ? fieldScale(f, +b.dataset.fs) : fieldNudge(f, +(b.dataset.fx || 0), +(b.dataset.fy || 0));
  act(); let n = 0; const t = setInterval(() => { if(++n > 4 && !b.dataset.fs) act(); else if(b.dataset.fs && n > 6 && n % 3 === 0) act(); }, 70);
  const stop = () => { clearInterval(t); resetOut(); removeEventListener("pointerup", stop); removeEventListener("pointercancel", stop); };
  addEventListener("pointerup", stop); addEventListener("pointercancel", stop);
});
$("#dsfAdj").addEventListener("click", ev => ev.preventDefault());
$("#dsfRename").onclick = () => { const f = curF(); if(!f) return; const v = prompt("שם השדה:", f.label || ""); if(v != null){ f.label = v.trim(); drawField(f); openFill(f.id); } };
$("#dsFillGo").onclick = () => { const list = fieldOrder(), first = list.find(f => !filledF(f)) || list[0]; if(first) openFill(first.id); };

/* ---------- כתיבה על הדף: נוגעים במקום ומקלידים ---------- */
const TAP_TXT = { text: "גע במקום בדף שבו לכתוב (נגיעה נוספת בכפתור מבטלת).", sig: "גע במקום בדף שבו תהיה החתימה.", date: "גע במקום בדף שבו יהיה התאריך.", check: "גע במקום בדף שבו יהיה הסימון ✓." };
function setTapMode(on){ DS.tapMode = on; document.body.classList.toggle("ds-tapmode", !!on);
  if(on) setStatus("#dsLoadStatus", TAP_TXT[on] || TAP_TXT.text, ""); else setStatus("#dsLoadStatus", ""); }
$("#dsPages").addEventListener("click", ev => {
  if(!DS.tapMode) return; const pgEl = ev.target.closest(".ds-page"); if(!pgEl) return;
  const r = pgEl.getBoundingClientRect(), pi = +pgEl.dataset.p, pg = DS.pages[pi], fx = (ev.clientX - r.left) / r.width, fy = (ev.clientY - r.top) / r.height;
  const kind = DS.tapMode === true ? "text" : DS.tapMode; let f;
  if(kind === "sig" || kind === "check"){   // חתימה / סימון – ממורכזים בנקודה
    const w = kind === "sig" ? 0.3 : 13 / pg.w, h = kind === "sig" ? 34 / pg.h : 13 / pg.h;
    f = { id: uid(), src: "manual", page: pi, kind, label: kind === "sig" ? "חתימה" : "סימון", value: kind === "check", x: Math.min(1 - w, Math.max(0, fx - w / 2)), y: Math.min(1 - h, Math.max(0, fy - h / 2)), w, h };
    if(kind === "sig" && store.get("att_sig")) f.value = store.get("att_sig");
  } else {   // טקסט / תאריך – השדה נפתח שמאלה מהנקודה (כתיבה מימין לשמאל)
    const h = 15 / pg.h, w = kind === "date" ? 0.18 : Math.min(0.4, Math.max(0.12, fx));
    f = { id: uid(), src: "manual", page: pi, kind: "text", label: kind === "date" ? "תאריך" : "", value: kind === "date" ? dmyFull() : "", x: Math.max(0, fx - w), y: Math.min(1 - h, Math.max(0, fy - h / 2)), w, h };
  }
  DS.fields.push(f); setTapMode(false); drawField(f); fillInfo(); resetOut(); openFill(f.id);
});

/* ---------- ציור השדות ב-PDF: כל ערך הופך לתמונה במקום של השדה ---------- */
function valuePng(t, bold){
  const c = document.createElement("canvas"), x = c.getContext("2d"), f = `${bold ? 700 : 400} 72px Arimo, Arial, sans-serif`;
  x.font = f; const w = Math.ceil(x.measureText(t).width) + 8; c.width = Math.max(w, 10); c.height = 92;
  x.font = f; x.direction = "rtl"; x.textAlign = "center"; x.textBaseline = "alphabetic"; x.fillStyle = "#0b1d4d"; x.fillText(t, c.width / 2, 70);
  return { src: c.toDataURL("image/png"), ar: c.height / c.width };
}
async function fieldItems(){
  const out = [];
  const place = (f, box, src, ar, align, minHfrac) => {
    const pg = DS.pages[box.page], k = pg.w / pg.h;   // גובה כשבר מגובה הדף = w * ar * k
    let h = Math.max(box.h * (f.kind === "sig" ? 1 : 0.86), minHfrac || 0), w;
    if(f.kind !== "sig") h = Math.min(h, (f.kind === "check" || f.kind === "radio" ? 11 : 14) / pg.h);   // בתא גבוה – כתב בגודל רגיל
    w = h / (ar * k);
    if(w > box.w * 0.98){ w = box.w * 0.98; h = w * ar * k; }
    if(align !== "center" && w > box.w * 0.94){ w = box.w * 0.94; h = w * ar * k; }
    const x = align === "center" ? box.x + (box.w - w) / 2 : box.x + box.w - w - Math.min(box.w * 0.04, 6 / pg.w);   // רווח קטן מהכותרת
    const y = f.kind === "sig" ? box.y + box.h - h : box.y + (box.h - h) / 2;
    out.push({ page: box.page, src, ar, w, x: Math.max(0, x), y: Math.max(0, y) });
  };
  for(const f of DS.fields){
    if(!filledF(f)) continue;
    if(f.kind === "text" || f.kind === "select"){ const p = valuePng(f.value); place(f, f, p.src, p.ar, "right"); }
    else if(f.kind === "check"){ const p = valuePng("✓", true); place(f, f, p.src, p.ar, "center"); }
    else if(f.kind === "radio"){ const o = f.options.find(z => z.value === f.value); if(o){ const p = valuePng("✓", true); place(f, o, p.src, p.ar, "center"); } }
    else if(f.kind === "sig"){ const im = await loadImg(f.value); const ar = im.naturalHeight / im.naturalWidth; place(f, f, f.value, ar, "center", f.src === "line" && !f.cell ? 0.045 : 0); }
  }
  return out;
}


/* ---------- בניית ה-PDF החתום ---------- */
// מסירים את השדות שמילאנו מרשימת ההערות של כל עמוד ומהטופס, בלי למחוק אובייקטים מהקובץ (מחיקה משאירה בו "חורים")
function dropFields(doc, names){
  const { PDFName, PDFArray, PDFDict } = PDFLib, N = PDFName.of.bind(PDFName), ctx = doc.context;
  const txt = v => v && v.decodeText ? v.decodeText() : (v ? String(v) : "");
  const fullName = d => { const parts = []; let n = d, guard = 0; while(n && guard++ < 20){ const t = n.get(N("T")); if(t) parts.unshift(txt(t)); const p = n.get(N("Parent")); n = p ? ctx.lookup(p) : null; } return parts.join("."); };
  const ours = d => d instanceof PDFDict && d.get(N("Subtype")) === N("Widget") && names.has(fullName(d));
  doc.getPages().forEach(pg => {
    const arr = pg.node.lookup(N("Annots")); if(!(arr instanceof PDFArray)) return;
    const keep = arr.asArray().filter(r => !ours(ctx.lookup(r)));
    if(keep.length !== arr.size()) pg.node.set(N("Annots"), ctx.obj(keep));
  });
  const af = doc.catalog.lookup(N("AcroForm")); if(!(af instanceof PDFDict)) return;
  const fs = af.lookup(N("Fields")); if(!(fs instanceof PDFArray)) return;
  const rest = fs.asArray().filter(r => { const d = ctx.lookup(r), nm = fullName(d); return !(names.has(nm) || [...names].some(x => x.startsWith(nm + "."))); });
  if(rest.length) af.set(N("Fields"), ctx.obj(rest)); else doc.catalog.delete(N("AcroForm"));
}
async function buildPdf(){
  await loadScript(PDFLIB);
  const { PDFDocument, degrees } = PDFLib;
  let doc;
  if(DS.kind === "pdf") doc = await PDFDocument.load(DS.bytes, { ignoreEncryption: true });
  else { doc = await PDFDocument.create(); const im = await doc.embedJpg(DS.bytes), pg = DS.pages[0], p = doc.addPage([pg.w, pg.h]); p.drawImage(im, { x: 0, y: 0, width: pg.w, height: pg.h }); }
  // שדות ה-PDF שמילאנו מוסרים, והערכים מצוירים במקומם (כך גם עברית נראית נכון)
  const acro = new Set(DS.fields.filter(f => f.src === "acro").map(f => f.name));
  if(acro.size){ try{ dropFields(doc, acro); }catch(_){} }
  const pages = doc.getPages(), cache = {};
  for(const it of [...DS.items, ...await fieldItems()]){
    const page = pages[it.page]; if(!page) continue;
    const img = cache[it.src] = cache[it.src] || (it.src.startsWith("data:image/png") ? await doc.embedPng(it.src) : await doc.embedJpg(it.src));
    const cb = page.getCropBox(), rot = ((page.getRotation().angle % 360) + 360) % 360, pw = cb.width, ph = cb.height;
    const DW = (rot === 90 || rot === 270) ? ph : pw, DH = (rot === 90 || rot === 270) ? pw : ph;   // מידות העמוד כפי שהוא מוצג
    const W = it.w * DW, H = W * it.ar, X0 = it.x * DW, YB = it.y * DH + H;   // הפינה השמאלית-תחתונה של הפריט, בתצוגה
    let x, y;
    if(rot === 90){ x = YB; y = X0; } else if(rot === 180){ x = pw - X0; y = YB; } else if(rot === 270){ x = pw - YB; y = ph - X0; } else { x = X0; y = ph - YB; }
    page.drawImage(img, { x: x + cb.x, y: y + cb.y, width: W, height: H, rotate: degrees(rot) });
  }
  return new Blob([await doc.save()], { type: "application/pdf" });
}
function resetOut(){ DS.file = null; ["#dsShare","#dsDl","#dsDrive"].forEach(s => $(s).hidden = true); draftSoon(); }
const fileName = n => (n.replace(/[\\/:*?"<>|]/g, "").trim() || "מסמך_חתום") + ".pdf";

/* ---------- ענן: מסמכים לא מסווגים ---------- */
const DIR = "docs";
async function getIndex(){ try{ const { data } = await cloud.sb.storage.from(BUCKET).download(P(`${DIR}/index.json`)); if(data){ const j = JSON.parse(await data.text()); if(Array.isArray(j.docs)) return j.docs; } }catch(_){} return []; }
async function putIndex(list){ return cloud.sb.storage.from(BUCKET).upload(P(`${DIR}/index.json`), new Blob([JSON.stringify({ docs: list })], { type: "application/json" }), { upsert: true, contentType: "application/json" }); }

$("#dsMake").onclick = async () => {
  if(!DS.pages.length) return setStatus("#dsStatus", "קודם בוחרים מסמך.", "err");
  const name = $("#dsName").value.trim(); if(!name) return setStatus("#dsStatus", "יש לתת שם למסמך.", "err");
  if(!DS.items.length && !DS.fields.some(f => f.kind === "sig" && f.value) && !await askConfirm("לא הוספת חתימה. לשמור בכל זאת?")) return;
  if($("#dsFillDlg").open) closeFill();
  const btn = $("#dsMake"); btn.disabled = true; setStatus("#dsStatus", "בונה את ה-PDF…");
  try{
    const blob = await buildPdf(); DS.file = new File([blob], fileName(name), { type: "application/pdf" });
    let msg = DS.priv ? "ה-PDF מוכן לשליחה. הוא לא נשמר בשום מקום." : "ה-PDF החתום מוכן.";
    if(cloud.user && !DS.priv){
      const id = new Date().toISOString().slice(0,19).replace(/[:T]/g, "-");
      const up = await cloud.sb.storage.from(BUCKET).upload(P(`${DIR}/${id}.pdf`), blob, { upsert: true, contentType: "application/pdf" });
      if(up.error) msg += " השמירה בענן נכשלה.";
      else { const list = await getIndex(); list.unshift({ id, name, at: Date.now(), pages: DS.pages.length }); await putIndex(list); msg += ' נשמר בענן, בתיקייה "מסמכים לא מסווגים".'; dsRenderFiles().catch(() => {}); }
    }
    let can = false; try{ can = !!(navigator.canShare && navigator.canShare({ files: [DS.file] })); }catch(_){}
    $("#dsShare").hidden = !can; $("#dsDl").hidden = DS.priv && can; $("#dsDrive").hidden = DS.priv || !(typeof driveOn === "function" && driveOn());
    if(DS.priv){ $("#dsWipe").hidden = false; if(!can) msg += " במכשיר הזה אין שיתוף ישיר – \"הורד\" שומר עותק במכשיר, ויש למחוק אותו אחרי השליחה."; }
    else pdfFiles.docs = { file: DS.file, url: "" };
    setStatus("#dsStatus", msg, "ok");
  }catch(_){ setStatus("#dsStatus", "יצירת ה-PDF נכשלה. בדוק את החיבור לאינטרנט ונסה שוב.", "err"); }
  btn.disabled = false;
};
async function shareOrOpen(f){ try{ const r = await shareFileRobust(f, "docs"); if(r) return; }catch(_){} openFileFallback(f, "docs"); }
$("#dsShare").onclick = () => DS.file && shareOrOpen(DS.file);
$("#dsDl").onclick = () => DS.file && downloadBlob(DS.file, DS.file.name);
driveButton("#dsDrive", "#dsStatus", () => DS.file, "docs");
$("#dsNew").onclick = async (ev, force) => {
  if(!force && (DS.items.length || DS.fields.some(filledF)) && !DS.file && !await askConfirm("להתחיל מסמך חדש? מה שמילאת והחתימות יימחקו.")) return;
  if($("#dsFillDlg").open) $("#dsFillDlg").close(); setTapMode(false);
  Object.assign(DS, { kind: null, bytes: null, pages: [], items: [], fields: [], cur: null, sel: null, file: null });
  clearDraft();
  $("#dsFillBar").hidden = true;
  $("#dsPages").innerHTML = ""; $("#dsPages").style.width = ""; zoomI = 0; $("#dsName").value = ""; $("#dsName").dataset.auto = "1"; $("#ds2").hidden = $("#ds3").hidden = true;
  setStatus("#dsStatus", ""); setStatus("#dsLoadStatus", ""); window.scrollTo({ top: 0 });
  $("#dsWipe").hidden = true; const fi = $("#dsFile"); if(fi) fi.value = "";
};
/* ---------- אפס שמירה: פרטי תלמידים לא נשמרים בשום מקום ---------- */
function wipeAll(msg){
  $("#dsNew").onclick(null, true);
  try{ pdfFiles.docs = null; }catch(_){}
  setStatus("#dsLoadStatus", msg || "🧹 המסמך נמחק מהזיכרון. לא נשמר ממנו דבר.", "ok");
}
function setPriv(on){
  DS.priv = !!on; $("#dsPriv").checked = DS.priv; document.body.classList.toggle("ds-priv", DS.priv);
  $("#dsPrivBar").hidden = $("#dsPrivNote").hidden = !DS.priv;
  $("#dsMake").textContent = DS.priv ? "📄 הכן PDF לשליחה" : "💾 שמור כ-PDF חתום";
  $("#dsShare").textContent = DS.priv ? "📤 שלח" : "📤 שתף";
  if(DS.priv){ clearDraft(); $("#dsDrive").hidden = true; } else { $("#dsWipe").hidden = true; draftSoon(); }
  try{ localStorage.setItem("ds_priv", DS.priv ? "1" : ""); }catch(_){}   // רק ההעדפה, לא נתונים
}
$("#dsPriv").addEventListener("change", ev => setPriv(ev.target.checked));
$("#dsWipe").onclick = () => wipeAll();
let hiddenAt = 0;
document.addEventListener("visibilitychange", () => {
  if(!DS.priv) return;
  if(document.visibilityState === "hidden") hiddenAt = Date.now();
  else if(hiddenAt && Date.now() - hiddenAt > 10 * 60 * 1000 && DS.pages.length){ hiddenAt = 0; wipeAll("🧹 המסמך נמחק אוטומטית אחרי 10 דקות מחוץ לאפליקציה."); }
});

async function dsRenderFiles(){
  const box = $("#fileListDocs"); if(!box || !cloud.user) return;
  const list = DS.docs = await getIndex();
  const cnt = $("#folderDocsCount"); if(cnt) cnt.textContent = list.length ? (list.length === 1 ? "מסמך אחד" : `${list.length} מסמכים`) : "ריק – עדיין אין מסמכים";
  window.lastReports = { ...(window.lastReports || {}), docs: list[0] ? { name: list[0].name, t: list[0].at } : null }; try{ renderDash(); }catch(_){}
  box.innerHTML = list.length ? "" : '<div class="folder-empty">עדיין אין מסמכים בתיקייה הזאת.</div>';
  list.forEach(d => {
    const div = document.createElement("div"); div.className = "month";
    const dt = new Date(d.at);
    div.innerHTML = `<h3>${e(d.name)}</h3><p class="hint" style="margin:0">${dt.getDate()}.${dt.getMonth()+1}.${dt.getFullYear()}${d.pages > 1 ? ` · ${d.pages} עמודים` : ""}</p><div class="bar"></div>`;
    const bar = div.querySelector(".bar");
    const add = (label, fn, cls) => { const b = document.createElement("button"); b.type = "button"; b.textContent = label; if(cls) b.className = cls; b.onclick = fn; bar.appendChild(b); };
    const fetchFile = async () => { const { data } = await cloud.sb.storage.from(BUCKET).download(P(`${DIR}/${d.id}.pdf`)); return data ? new File([data], fileName(d.name), { type: "application/pdf" }) : null; };
    add("⬇ הורד", async () => { const f = await fetchFile(); if(f) downloadBlob(f, f.name); else setStatus("#filesStatus", "ההורדה נכשלה.", "err"); });
    add("📤 שתף", async () => { const f = await fetchFile(); if(f) shareOrOpen(f); else setStatus("#filesStatus", "ההורדה נכשלה.", "err"); });
    add("שנה שם", async () => { const n = prompt("שם חדש למסמך:", d.name); if(!n || !n.trim() || n.trim() === d.name) return;
      const l = await getIndex(), x = l.find(z => z.id === d.id); if(x){ x.name = n.trim(); await putIndex(l); } dsRenderFiles(); });
    add("מחק", async () => { if(!await askConfirm(`למחוק את "${d.name}" מהענן?`)) return;
      await cloud.sb.storage.from(BUCKET).remove([P(`${DIR}/${d.id}.pdf`)]); await putIndex((await getIndex()).filter(z => z.id !== d.id)); dsRenderFiles(); }, "del");
    box.appendChild(div);
  });
}
const origRender = renderFiles;
renderFiles = async function(){ await origRender(); try{ await dsRenderFiles(); }catch(_){} };

/* ---------- מסמך באמצע: נשמר במכשיר (IndexedDB) וממשיכים מאותה נקודה ---------- */
const IDB = () => new Promise((res, rej) => { const r = indexedDB.open("ds_draft", 1); r.onupgradeneeded = () => r.result.createObjectStore("d"); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
async function idb(mode, fn){ const db = await IDB(); return new Promise((res, rej) => { const tx = db.transaction("d", mode), st = tx.objectStore("d"), q = fn(st); tx.oncomplete = () => { res(q && q.result); db.close(); }; tx.onerror = () => { rej(tx.error); db.close(); }; }); }
let draftT = null;
function draftSoon(){ clearTimeout(draftT); if(DS.priv){ draftT = null; return; } draftT = setTimeout(saveDraftNow, 700); }
async function saveDraftNow(){
  clearTimeout(draftT); draftT = null; if(!DS.pages.length || DS.priv) return;
  const d = { v: 1, t: Date.now(), kind: DS.kind, bytes: DS.bytes, pages: DS.pages, name: $("#dsName").value, nameAuto: $("#dsName").dataset.auto,
    items: DS.items, fields: DS.fields.map(f => ({ ...f, moving: false })) };
  try{ const box = (window.SECV && SECV.active) ? await SECV.sealObj(d) : d; if(box) await idb("readwrite", st => st.put(box, "cur")); }catch(_){}   // נעילה פעילה – הטיוטה נשמרת מוצפנת
}
async function clearDraft(){ clearTimeout(draftT); draftT = null; try{ await idb("readwrite", st => st.delete("cur")); }catch(_){} }
async function restoreDraft(){
  if(DS.pages.length || DS.priv) return; let d = null;
  try{ d = await idb("readonly", st => st.get("cur")); }catch(_){ return; }
  let wasPlain = !!(d && !d.sv);
  if(d && d.sv){ try{ d = window.SECV ? await SECV.openObj(d) : null; }catch(_){ d = null; } }
  if(!d || !d.pages || !d.pages.length || DS.pages.length) return;
  Object.assign(DS, { kind: d.kind, bytes: d.bytes, pages: d.pages, items: d.items || [], fields: d.fields || [], sel: null, cur: null, file: null, lastPage: null });
  $("#dsName").value = d.name || ""; $("#dsName").dataset.auto = d.nameAuto || "0";
  renderPages(); $("#ds2").hidden = $("#ds3").hidden = false;
  const dt = new Date(d.t), filled = DS.fields.filter(filledF).length;
  setStatus("#dsLoadStatus", `ממשיכים מאיפה שעצרת: "${d.name || "מסמך"}" (נשמר ב-${dt.getDate()}.${dt.getMonth()+1}, ${pad2(dt.getHours())}:${pad2(dt.getMinutes())})` +
    (DS.fields.length ? ` · ${filled}/${DS.fields.length} שדות מולאו` : "") + '. להתחלה מחדש – "מסמך חדש".', "ok");
  if(wasPlain && (window.SECV && SECV.active)) saveDraftNow();   // טיוטה ישנה שנשמרה גלויה – נשמרת מחדש מוצפנת
}
// יציאה מהאפליקציה / מעבר לאפליקציה אחרת – שומרים מיד
document.addEventListener("visibilitychange", () => { if(document.visibilityState === "hidden" && draftT) saveDraftNow(); });
window.addEventListener("pagehide", () => { if(draftT) saveDraftNow(); });

try{ if(localStorage.getItem("ds_priv")) setPriv(true); }catch(_){}
window.DSF = { DS, buildPdf, addItem, textPng, renderPages, openFill, fieldOrder, saveDraftNow, restoreDraft, enter(){ restoreDraft(); if(cloud.user) dsRenderFiles().catch(() => {}); } };
restoreDraft();
if(cloud.user) dsRenderFiles().catch(() => {});
})();
