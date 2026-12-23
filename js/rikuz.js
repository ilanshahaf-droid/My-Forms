/* ================= ריכוז הדרכות – נושאי הדרכות (דף שנתי לכל מודרך) ================= */
(function(){
const RK_TPL = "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";
const TOPICS = [["t1","פסיכו-דיאגנוסטיקה"],["t2","אבחון והתערבות במערכת"],["t3","טיפול"],["t4","אחר"]];
const DURS = ["30 דק'","45 דק'","60 דק'","75 דק'","90 דק'"];
const RK = { rows: [], files: [], last: null, lastPdf: null };
const p2 = n => String(n).padStart(2,"0");
const e = s => esc(s == null ? "" : s);
const dmy = iso => { if(!iso) return ""; const [y,m,d] = iso.split("-"); return `${+d}/${+m}/${y.slice(2)}`; };   // קצר, כדי שייכנס בעמודה הצרה
const todayIso = () => { const n = new Date(); return `${n.getFullYear()}-${p2(n.getMonth()+1)}-${p2(n.getDate())}`; };
const normName = s => String(s||"").replace(/["'״׳`]/g,"").replace(/\s+/g," ").trim();

/* ---------- שנת הדרכה: שנת לימודים, ספטמבר עד אוגוסט ---------- */
function gem(n){   // 5787 -> תשפ"ז
  n %= 1000; let s = "";
  for(const [v,l] of [[400,"ת"],[300,"ש"],[200,"ר"],[100,"ק"]]) while(n >= v){ s += l; n -= v; }
  if(n === 15) s += "טו"; else if(n === 16) s += "טז";
  else { for(const [v,l] of [[90,"צ"],[80,"פ"],[70,"ע"],[60,"ס"],[50,"נ"],[40,"מ"],[30,"ל"],[20,"כ"],[10,"י"]]) if(n >= v){ s += l; n -= v; break; }
    if(n) s += "אבגדהוזחט"[n-1]; }
  return s.length > 1 ? s.slice(0,-1) + '"' + s.slice(-1) : s + "'";
}
const yLabel = y => gem(+y + 3761);
const yNow = () => { const n = new Date(); return n.getMonth() >= 8 ? n.getFullYear() : n.getFullYear() - 1; };
const yRange = y => ({ from: `${y}-09-01`, to: `${+y+1}-08-31` });
const curY = () => +$("#rkYear").value || yNow();
$("#rkYear").innerHTML = (() => { let o = ""; for(let y = yNow() + 1; y >= 2018; y--) o += `<option value="${y}">${yLabel(y)} (${y}–${String(y+1).slice(2)})</option>`; return o; })();

/* ---------- טיוטה ---------- */
// הטיוטה נשמרת במכשיר וגם בענן, כך שהדף זהה בכל מכשיר ודפדפן
const readLocal = () => { try{ return JSON.parse(localStorage.getItem("rk_draft")||"null"); }catch(_){ return null; } };
function saveDraft(){
  const d = { y: curY(), name: $("#rkName").value, rows: RK.rows, t: Date.now() };
  try{ localStorage.setItem("rk_draft", JSON.stringify(d)); }catch(_){}
  schedulePush();
}
let pushTimer = null;
function schedulePush(){ clearTimeout(pushTimer); pushTimer = setTimeout(pushDraft, 1500); }
async function pushDraft(){
  if(!cloud.user) return; const d = readLocal(); if(!d) return;
  let nw = null; try{ nw = JSON.parse(localStorage.getItem("rk_new")||"null"); }catch(_){}
  try{ await cloud.sb.storage.from(BUCKET).upload(P("rikuz/draft.json"), new Blob([JSON.stringify({ ...d, nw })], { type: "application/json" }), { upsert: true, contentType: "application/json" }); }catch(_){}
}
async function pullDraft(){   // אם בענן יש גרסה חדשה יותר של הדף – טוענים אותה
  if(!cloud.user) return;
  try{
    const { data } = await cloud.sb.storage.from(BUCKET).download(P("rikuz/draft.json")); if(!data) return pushDraft();
    const r = JSON.parse(await data.text()), l = readLocal() || {};
    if(!r || !Array.isArray(r.rows)) return;
    const localEmpty = !(l.rows && l.rows.length), newer = (r.t || 0) > (l.t || 0);
    if(!localEmpty && !r.rows.length){ pushDraft(); return; }   // דף ריק מהענן לא מוחק פגישות שיש במכשיר
    if(!localEmpty && !l.t){   // סנכרון ראשון ממכשיר שהקליד לפני העדכון: מאחדים, לא מוחקים
      if(normName(l.name) === normName(r.name) && +l.y === +r.y){
        const seen = new Set(), all = [...l.rows, ...r.rows].filter(x => { const k = JSON.stringify(x); if(seen.has(k)) return false; seen.add(k); return true; });
        RK.rows = all; sortRows(); saveDraft(); render(); setStatus("#rkRowsStatus", `הדף אוחד עם הענן (${all.length} פגישות).`, "ok");
      } else saveDraft();
      return;
    }
    if(!(newer || (localEmpty && r.rows.length))){ if((l.t || 0) > (r.t || 0)) pushDraft(); return; }
    try{ localStorage.setItem("rk_draft", JSON.stringify({ y: r.y, name: r.name, rows: r.rows, t: r.t || Date.now() }));
      if(r.nw) localStorage.setItem("rk_new", JSON.stringify(r.nw)); }catch(_){}
    loadDraft(); fillDatalist(); fillInsts(); render(); cloudNote();
    if(r.rows.length) setStatus("#rkRowsStatus", `הדף עודכן מהענן (${r.rows.length === 1 ? "פגישה אחת" : r.rows.length + " פגישות"}).`, "ok");
  }catch(_){}
}
function loadDraft(){
  const d = readLocal();
  $("#rkYear").value = String(d && d.y || yNow()); if(!$("#rkYear").value) $("#rkYear").value = String(yNow());
  $("#rkName").value = d && d.name || ""; RK.rows = d && d.rows || [];
}

/* ---------- מודרכים ---------- */
function fillDatalist(){
  const names = new Set(RK.files.map(f => f.name)); try{ const d = JSON.parse(localStorage.getItem("rk_draft")||"null"); if(d && d.name) names.add(d.name); }catch(_){}
  $("#rkMentees").innerHTML = [...names].filter(Boolean).sort((a,b) => a.localeCompare(b,"he")).map(n => `<option value="${e(n)}">`).join("");
}

/* ---------- מוסדות חינוכיים: נלמדים מההקלדה, ואפשר גם להגדיר ---------- */
// לכל מודרך רשימה משלו: { "שם המודרך": ["מוסד", ...] }
const curKey = () => normName($("#rkName").value);
function instMap(){ try{ const v = JSON.parse(localStorage.getItem("rk_insts")||"{}"); return v && !Array.isArray(v) && typeof v === "object" ? v : {}; }catch(_){ return {}; } }
const insts = () => (curKey() && instMap()[curKey()]) || [];
function saveMap(m, push){
  try{ localStorage.setItem("rk_insts", JSON.stringify(m)); }catch(_){}
  fillInsts();
  if(push && cloud.user) cloud.sb.storage.from(BUCKET).upload(P("rikuz/insts.json"), new Blob([JSON.stringify(m)], {type:"application/json"}), {upsert:true, contentType:"application/json"}).catch(()=>{});
}
function setInsts(list, push){ const k = curKey(); if(!k) return; const m = instMap(); m[k] = list; saveMap(m, push); }
function learnInst(v){   // מוסד חדש נוסף לרשימה של המודרך; מוסד קיים עולה לראש הרשימה
  v = String(v||"").trim(); if(!v || !curKey()) return;
  const l = insts().slice(), i = l.findIndex(x => normName(x) === normName(v));
  if(i === 0) return; if(i > 0) l.splice(i,1); l.unshift(v); setInsts(l, true);
}
function seedInsts(){   // מוסדות מהפגישות שכבר בדף
  if(!curKey()) return; const l = insts().slice(); let ch = false;
  RK.rows.forEach(r => { const v = (r.inst||"").trim(); if(v && !l.some(x => normName(x) === normName(v))){ l.push(v); ch = true; } });
  if(ch) setInsts(l, true); else fillInsts();
}
async function pullInsts(){
  if(!cloud.user) return;
  try{ const {data} = await cloud.sb.storage.from(BUCKET).download(P("rikuz/insts.json"));
    if(data){ const cl = JSON.parse(await data.text()); if(cl && !Array.isArray(cl) && typeof cl === "object"){ saveMap(cl, false); seedInsts(); } }
    else if(Object.keys(instMap()).length) saveMap(instMap(), true); }catch(_){}
}
function fillInsts(){
  const l = insts(), nm = $("#rkName").value.trim();
  $("#rkInstWho").textContent = nm || "המודרך";
  $("#rkInstNew").disabled = $("#rkInstAdd").disabled = !nm;
  $("#rkInsts").innerHTML = l.map(n => `<option value="${e(n)}">`).join("");
  $("#rkInstCount").textContent = l.length ? `(${l.length})` : "";
  $("#rkInstList").innerHTML = l.length ? l.map((n,i) => `<span class="rk-chip">${e(n)}<button type="button" class="x" data-del="${i}" aria-label="הסרת ${e(n)}">✕</button></span>`).join("")
    : `<div class="hint" style="margin:0">${nm ? "עוד אין מוסדות. הם נוספים לבד כשכותבים מוסד בפגישה, או כאן." : "קודם כותבים את שם המודרך."}</div>`;
}
$("#rkInstList").addEventListener("click", ev => { const b = ev.target.closest("[data-del]"); if(!b) return; const l = insts(); l.splice(+b.dataset.del,1); setInsts(l, true); });
$("#rkInstAdd").onclick = () => { const v = $("#rkInstNew").value.trim(); if(!v) return; const l = insts();
  if(!l.some(x => normName(x) === normName(v))) l.push(v); setInsts(l, true); $("#rkInstNew").value = ""; $("#rkInstNew").focus(); };
$("#rkInstNew").addEventListener("keydown", ev => { if(ev.key === "Enter"){ ev.preventDefault(); $("#rkInstAdd").click(); } });

/* ---------- מפגש חדש בראש הדף, פעם בשבוע ---------- */
const isoOf = x => `${x.getFullYear()}-${p2(x.getMonth()+1)}-${p2(x.getDate())}`;
const addDays = (iso, n) => { const x = new Date(iso + "T12:00:00"); x.setDate(x.getDate() + n); return isoOf(x); };
const weekStart = iso => { const x = new Date(iso + "T12:00:00"); return addDays(iso, -x.getDay()); };   // השבוע מתחיל ביום ראשון
const skipKey = () => `${curY()}|${normName($("#rkName").value)}|${weekStart(todayIso())}`;
function guessDate(){   // אותו יום בשבוע כמו הפגישה האחרונה, בשבוע הנוכחי
  const t = todayIso(), ws = weekStart(t), last = RK.rows.filter(r => r.date).map(r => r.date).sort().pop();
  if(last && last < ws){ const x = new Date(last + "T12:00:00"); const d = addDays(ws, x.getDay()); return d; }
  return t;
}
function blankNew(){ const last = RK.rows.filter(r => r.date).slice().sort((a,b) => a.date.localeCompare(b.date)).pop() || {};
  return { date: guessDate(), dur: last.dur || "45 דק'", inst: last.inst || "", t1: false, t2: false, t3: false, t4: false, content: "" }; }
const getNew = () => { try{ return JSON.parse(localStorage.getItem("rk_new")||"null"); }catch(_){ return null; } };
const putNew = v => { try{ v ? localStorage.setItem("rk_new", JSON.stringify(v)) : localStorage.removeItem("rk_new"); }catch(_){} schedulePush(); };
function weekDue(){   // פותחים אוטומטית: יש מודרך, השבוע בתוך שנת ההדרכה, עוד אין פגישה השבוע, ולא נדחה
  const name = $("#rkName").value.trim(), t = todayIso(), { from, to } = yRange(curY()), ws = weekStart(t), we = addDays(ws, 6);
  if(!name || t < from || t > to) return false;
  if(RK.rows.some(r => r.date && r.date >= ws && r.date <= we)) return false;
  try{ if(localStorage.getItem("rk_skip") === skipKey()) return false; }catch(_){}
  return true;
}
function renderNew(){
  const box = $("#rkNew"); let n = getNew();
  if(!n && weekDue()){ n = blankNew(); n.auto = true; putNew(n); }
  if(!n){ box.innerHTML = ""; box.hidden = true; return; }
  box.hidden = false;
  box.innerHTML = `<div class="rk-newcard">
    <div class="rk-newh">✍️ ${n.auto ? "המפגש של השבוע" : "מפגש חדש"}</div>
    <div class="hd-grid">
      <div><label class="f">תאריך</label><input type="date" data-n="date" value="${e(n.date)}"></div>
      <div><label class="f">משך הפגישה</label><input type="text" data-n="dur" list="rkDurs" value="${e(n.dur)}"></div>
    </div>
    <label class="f">המוסד החינוכי הנדון</label><input type="text" data-n="inst" list="rkInsts" value="${e(n.inst)}" placeholder="בוחרים מהרשימה או כותבים">
    <label class="f">נושא ההדרכה</label>
    <div class="opts rk-topics">${TOPICS.map(([k,l]) => `<label><input type="checkbox" data-n="${k}" ${n[k] ? "checked" : ""}> ${l}</label>`).join("")}</div>
    <label class="f">תוכן הפגישה</label><textarea data-n="content" rows="4">${e(n.content)}</textarea>
    <div class="bar"><button type="button" class="primary" id="rkNewSave">💾 שמירה</button><button type="button" class="x" id="rkNewSkip">${n.auto ? "לא היה מפגש השבוע" : "ביטול"}</button></div>
  </div>`;
}
function onNew(ev){ const el = ev.target.closest("[data-n]"); if(!el) return; const n = getNew() || blankNew();
  n[el.dataset.n] = el.type === "checkbox" ? el.checked : el.value; putNew(n); }
$("#rkNew").addEventListener("input", onNew);
$("#rkNew").addEventListener("change", onNew);
$("#rkNew").addEventListener("click", async ev => {
  if(ev.target.id === "rkNewSave"){
    const n = getNew(); if(!n) return;
    if(!n.date) return setStatus("#rkRowsStatus", "חסר תאריך למפגש.", "err");
    if(!$("#rkName").value.trim()) return setStatus("#rkRowsStatus", "קודם כותבים את שם המודרך למעלה.", "err");
    const { auto, ...row } = n; RK.rows.push(row); sortRows(); learnInst(row.inst);
    putNew(null); saveDraft(); render();
    const i = RK.rows.indexOf(row);
    setStatus("#rkRowsStatus", `המפגש נשמר כפגישה ${i + 1} (${dmy(row.date)}).`, "ok"); focusRow(i);
  }
  if(ev.target.id === "rkNewSkip"){
    const n = getNew();
    if(n && (n.content||"").trim() && !await askConfirm("לסגור בלי לשמור? מה שהוקלד יימחק.")) return;
    if(n && n.auto){ try{ localStorage.setItem("rk_skip", skipKey()); }catch(_){} }
    putNew(null); renderNew();
  }
});
$("#rkAdd").onclick = () => {
  if(!getNew()){ const n = blankNew(); if(RK.rows.some(r => r.date === n.date)) n.date = todayIso(); putNew(n); }
  renderNew(); const box = $("#rkNew"); box.scrollIntoView({ behavior: "smooth", block: "start" });
  const f = box.querySelector('[data-n="content"]'); if(f) setTimeout(() => f.focus({ preventScroll: true }), 350);
};

/* ---------- הפגישות השמורות (לפי סדר כרונולוגי) ---------- */
function render(){
  renderNew();
  const box = $("#rkRows");
  if(!RK.rows.length){ box.innerHTML = '<div class="empty">עוד אין פגישות בדף הזה.</div>'; return; }
  box.innerHTML = RK.rows.map((r,i) => `<div class="hd-row rk-row" data-i="${i}">
    <div class="rk-rh">פגישה ${i+1}</div>
    <div class="hd-grid">
      <div><label class="f">תאריך</label><input type="date" data-k="date" value="${e(r.date)}"></div>
      <div><label class="f">משך הפגישה</label><input type="text" data-k="dur" list="rkDurs" value="${e(r.dur)}"></div>
    </div>
    <label class="f">המוסד החינוכי הנדון</label><input type="text" data-k="inst" list="rkInsts" value="${e(r.inst)}">
    <label class="f">נושא ההדרכה</label>
    <div class="opts rk-topics">${TOPICS.map(([k,l]) => `<label><input type="checkbox" data-k="${k}" ${r[k] ? "checked" : ""}> ${l}</label>`).join("")}</div>
    <label class="f">תוכן הפגישה</label><textarea data-k="content" rows="3">${e(r.content)}</textarea>
    <div class="bar"><button type="button" class="x" data-act="del">✕ מחיקה</button></div>
  </div>`).join("");
}
const sortRows = () => RK.rows.sort((a,b) => (a.date||"9").localeCompare(b.date||"9"));
function onEdit(ev){
  const el = ev.target.closest("[data-k]"), row = ev.target.closest(".rk-row"); if(!el || !row) return;
  const r = RK.rows[+row.dataset.i]; r[el.dataset.k] = el.type === "checkbox" ? el.checked : el.value; saveDraft();
  if(ev.type === "change" && el.dataset.k === "inst") learnInst(el.value);
  if(ev.type === "change" && el.dataset.k === "date"){ sortRows(); saveDraft(); render(); focusRow(RK.rows.indexOf(r)); }   // תאריך שהשתנה – הפגישה עוברת למקומה
}
$("#rkRows").addEventListener("change", onEdit);
$("#rkRows").addEventListener("input", onEdit);
$("#rkRows").addEventListener("click", async ev => {
  const b = ev.target.closest("[data-act]"), row = ev.target.closest(".rk-row"); if(!b || !row) return;
  const i = +row.dataset.i;
  if(b.dataset.act === "del"){ if((RK.rows[i].content||"").trim() && !await askConfirm("למחוק את הפגישה? יש בה תוכן.")) return; RK.rows.splice(i,1); render(); saveDraft(); }
});
function focusRow(i, field){
  const el = document.querySelector(`.rk-row[data-i="${i}"]`); if(!el) return;
  el.scrollIntoView({ behavior: "smooth", block: "center" }); el.classList.add("hd-new"); setTimeout(() => el.classList.remove("hd-new"), 2200);
  if(field){ const f = el.querySelector(`[data-k="${field}"]`); if(f) setTimeout(() => f.focus({ preventScroll: true }), 350); }
}

/* ---------- ענן: קובץ לכל שנה + מודרך, עם גרסאות לפי תאריך ---------- */
// שם המודרך נשמר בשם הקובץ בקידוד base64url (בשמות קבצים בענן אי אפשר להשתמש בעברית)
const enc = s => btoa(unescape(encodeURIComponent(s))).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/,"");
const dec = s => decodeURIComponent(escape(atob(s.replace(/-/g,"+").replace(/_/g,"/") + "===".slice((s.length + 3) % 4))));
const DIR = "rikuz/reports";
const stampNow = () => { const n = new Date(); return `${n.getFullYear()}${p2(n.getMonth()+1)}${p2(n.getDate())}-${p2(n.getHours())}${p2(n.getMinutes())}${p2(n.getSeconds())}`; };
const stampTxt = s => `${+s.slice(6,8)}.${+s.slice(4,6)}.${s.slice(2,4)}, ${s.slice(9,11)}:${s.slice(11,13)}`;
const base = f => `${f.y}__${enc(f.name)}__${f.stamp}`;
async function listCloud(){
  if(!cloud.user){ RK.files = []; return; }
  const { data } = await cloud.sb.storage.from(BUCKET).list(P(DIR), { limit: 1000 });
  const by = {};
  (data || []).forEach(f => { const m = f.name.match(/^(\d{4})__(.+)__(\d{8}-\d{4,6})\.(docx|json)$/); if(!m) return;
    let name; try{ name = dec(m[2]); }catch(_){ return; }
    const k = m[1] + "|" + m[3] + "|" + m[2];
    const x = by[k] = by[k] || { y: +m[1], name, stamp: m[3], t: 0 }; x[m[4]] = true;
    x.t = Math.max(x.t, Date.parse(f.updated_at || f.created_at || "") || 0); });
  RK.files = Object.values(by).filter(x => x.docx).sort((a,b) => b.stamp.localeCompare(a.stamp));
}
const versionsOf = (y, name) => RK.files.filter(f => f.y === +y && normName(f.name) === normName(name));
function cloudNote(){
  const name = $("#rkName").value.trim(), y = curY(), v = name ? versionsOf(y, name) : [];
  $("#rkVerNote").textContent = !cloud.user ? "לא מחוברים לענן – הקובץ יורד למכשיר בלבד." :
    !name ? "" : v.length ? `בענן ${v.length === 1 ? "יש גרסה אחת" : "יש " + v.length + " גרסאות"} של הדף הזה. האחרונה: ${stampTxt(v[0].stamp)}.` : "זה הקובץ הראשון של המודרך לשנה הזאת.";
  const box = $("#rkCloudNote"), key = v.length && v[0].json ? base(v[0]) : "";
  if(box.dataset.k === key) return;   // בלי לבנות מחדש: אחרת לחיצה על הכפתור אובדת כשהשדה מאבד פוקוס
  box.dataset.k = key;
  if(key){ box.className = "status"; box.innerHTML = `בענן שמור דף של ${e(name)} לשנת ${yLabel(y)} (${stampTxt(v[0].stamp)}). <button type="button" class="x" id="rkLoadLatest">טען לעריכה</button>`;
    $("#rkLoadLatest").onclick = async () => { if(RK.rows.length && !await askConfirm("לטעון את הגרסה מהענן במקום הפגישות שברשימה?")) return; loadFromCloud(v[0]); }; }
  else box.innerHTML = "";
}
async function loadFromCloud(f){
  setStatus("#filesStatus", "טוען…");
  const { data } = await cloud.sb.storage.from(BUCKET).download(P(`${DIR}/${base(f)}.json`));
  if(!data) return setStatus("#filesStatus", "הטעינה נכשלה.", "err");
  try{ const j = JSON.parse(await data.text()); RK.rows = j.rows || []; $("#rkYear").value = String(j.y || f.y); $("#rkName").value = j.name || f.name; }
  catch(_){ return setStatus("#filesStatus", "הקובץ השמור פגום.", "err"); }
  seedInsts(); { const n = getNew(); if(n && n.auto && !(n.content||"").trim()) putNew(null); }
  saveDraft(); setMode("rikuz"); render(); cloudNote(); setStatus("#filesStatus", "");
  setStatus("#rkRowsStatus", `נטען מהענן: ${f.name}, ${yLabel(f.y)} (גרסה ${stampTxt(f.stamp)}). אפשר להוסיף פגישות ולהפיק מחדש.`, "ok");
}
$("#rkName").addEventListener("input", fillInsts);
["#rkYear","#rkName"].forEach(s => $(s).addEventListener("change", () => { saveDraft(); cloudNote(); fillInsts(); const n = getNew(); if(n && n.auto && !(n.content||"").trim()) putNew(null); renderNew(); }));

/* ---------- מילוי התבנית ---------- */
function b64bytes(b){ const s = atob(b), u = new Uint8Array(s.length); for(let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return u; }
const MARK = "X";
async function buildDocx(data){
  const zip = await JSZip.loadAsync(b64bytes(RK_TPL));
  const doc = new DOMParser().parseFromString(await zip.file("word/document.xml").async("string"), "application/xml");
  const setT = (t, v) => { t.textContent = v; t.setAttributeNS("http://www.w3.org/XML/1998/namespace", "xml:space", "preserve"); };
  [...doc.getElementsByTagNameNS(W, "t")].forEach(t => {
    if(t.textContent === "שנת הדרכה: ") setT(t, "שנת הדרכה: " + data.yearLabel + "      ");
    if(t.textContent.trim() === "שם המודרך:") setT(t, "שם המודרך: " + data.name);
  });
  const tbl = doc.getElementsByTagNameNS(W, "tbl")[0], trs = [...tbl.getElementsByTagNameNS(W, "tr")];
  const D = trs[1].cloneNode(true), C = trs[2].cloneNode(true);
  trs.slice(1).forEach(tr => tr.remove());
  const run = (p, text, sz) => {
    const r = doc.createElementNS(W, "w:r"), rp = doc.createElementNS(W, "w:rPr");
    rp.appendChild(doc.createElementNS(W, "w:rtl"));
    if(sz) ["w:sz","w:szCs"].forEach(n => { const x = doc.createElementNS(W, n); x.setAttributeNS(W, "w:val", String(sz)); rp.appendChild(x); });
    r.appendChild(rp);
    String(text).split("\n").forEach((line, i) => { if(i) r.appendChild(doc.createElementNS(W, "w:br")); const t = doc.createElementNS(W, "w:t"); setT(t, line); r.appendChild(t); });
    p.appendChild(r);
  };
  const center = p => { let ppr = p.getElementsByTagNameNS(W, "pPr")[0]; if(!ppr){ ppr = doc.createElementNS(W, "w:pPr"); p.insertBefore(ppr, p.firstChild); }
    if(ppr.getElementsByTagNameNS(W, "jc").length) return; const jc = doc.createElementNS(W, "w:jc"); jc.setAttributeNS(W, "w:val", "center");
    const rpr = ppr.getElementsByTagNameNS(W, "rPr")[0]; rpr ? ppr.insertBefore(jc, rpr) : ppr.appendChild(jc); };
  const rows = data.rows.slice(); while(rows.length < 24) rows.push(null);
  rows.forEach((r, i) => {
    const d = D.cloneNode(true), c = C.cloneNode(true);
    if(r){
      const vals = [String(i + 1), dmy(r.date), r.dur, r.inst, ...TOPICS.map(([k]) => r[k] ? MARK : "")];
      [...d.getElementsByTagNameNS(W, "tc")].forEach((tc, ci) => { const p = tc.getElementsByTagNameNS(W, "p")[0];
        if(ci !== 3) center(p); if(vals[ci]) run(p, vals[ci], 20); });
      const content = (r.content || "").trim();
      if(content){ const p = c.getElementsByTagNameNS(W, "p")[0]; run(p, " " + content); }
    }
    tbl.appendChild(d); tbl.appendChild(c);
  });
  zip.file("word/document.xml", new XMLSerializer().serializeToString(doc));
  return zip.generateAsync({ type: "blob", mimeType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document" });
}
function pdfHtml(data){
  const head = ["מס' פגישה","תאריך","משך הפגישה","המוסד החינוכי הנדון", ...TOPICS.map(t => t[1])];
  const rows = data.rows.slice(); while(rows.length < 6) rows.push(null);
  return `<div class="ck-report rk-report" dir="rtl"><h1 style="font-size:19px;text-align:right">דף ריכוז הדרכות – נושאי הדרכות</h1>
    <p style="font-size:14px;margin:10px 0 14px"><b>שנת הדרכה:</b> ${e(data.yearLabel)} &nbsp;&nbsp;&nbsp; <b>שם המודרך:</b> ${e(data.name)}</p>
    <table><thead><tr>${head.map(h => `<th>${h}</th>`).join("")}</tr></thead>
    ${rows.map((r, i) => `<tbody><tr>${(r ? [i + 1, dmy(r.date), r.dur, r.inst, ...TOPICS.map(([k]) => r[k] ? "✓" : "")] : ["","","","","","","",""])
        .map(v => `<td style="height:20px">${e(v)}</td>`).join("")}</tr>
      <tr><td colspan="8" class="nt" style="white-space:pre-wrap;height:22px"><b>תוכן הפגישה:</b> ${r ? e((r.content||"").trim()) : ""}</td></tr></tbody>`).join("")}</table></div>`;
}
function collect(){
  const name = $("#rkName").value.trim(); if(!name) throw new Error("יש לכתוב את שם המודרך.");
  const y = curY(), rows = RK.rows.filter(r => r.date || (r.content||"").trim()).slice().sort((a,b) => (a.date||"9").localeCompare(b.date||"9"));
  if(!rows.length) throw new Error('עוד אין פגישות. לחצו "+ הוספת פגישה".');
  return { y, yearLabel: yLabel(y), name, rows };
}

/* ---------- הפקה ---------- */
$("#rkMake").onclick = async () => {
  const btn = $("#rkMake"); btn.disabled = true; setStatus("#rkStatus", "בונה את הקובץ…");
  try{
    if(!window.JSZip) throw new Error("ספריית הוורד לא נטענה. בדוק את החיבור לאינטרנט ונסה שוב.");
    const data = collect(), blob = await buildDocx(data), n = new Date();
    const fname = `ריכוז_הדרכות_${data.name.replace(/[\\/:*?"<>|]/g,"").replace(/\s+/g,"_")}_${data.yearLabel.replace('"',"״")}_${n.getDate()}.${n.getMonth()+1}.${String(n.getFullYear()).slice(2)}.docx`;
    RK.last = new File([blob], fname, { type: blob.type });
    const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = fname; document.body.appendChild(a); a.click(); a.remove();
    $("#rkDrive").hidden = !(typeof driveOn === "function" && driveOn());
    sortRows(); render(); saveDraft();
    let msg = `הקובץ מוכן: ${data.rows.length === 1 ? "פגישה אחת" : data.rows.length + " פגישות"}.`;
    if(cloud.user){
      await listCloud().catch(() => {});
      const mode = (document.querySelector('input[name="rkSave"]:checked') || {}).value || "replace";
      const old = versionsOf(data.y, data.name)[0], f = { y: data.y, name: data.name, stamp: stampNow() };
      const up = await cloud.sb.storage.from(BUCKET).upload(P(`${DIR}/${base(f)}.docx`), blob, { upsert: true, contentType: blob.type });
      if(!up.error){
        await cloud.sb.storage.from(BUCKET).upload(P(`${DIR}/${base(f)}.json`), new Blob([JSON.stringify({ v:1, y: data.y, name: data.name, rows: RK.rows })], { type: "application/json" }), { upsert: true, contentType: "application/json" });
        if(mode === "replace" && old && old.stamp !== f.stamp) await cloud.sb.storage.from(BUCKET).remove([P(`${DIR}/${base(old)}.docx`), P(`${DIR}/${base(old)}.json`)]);
        msg += mode === "replace" && old ? " עודכן בענן (במקום הגרסה הקודמת)." : old ? " נשמר בענן כגרסה נוספת." : " נשמר בענן.";
      } else msg += " השמירה בענן נכשלה.";
      await rkRenderFiles().catch(() => {});
    }
    const pend = getNew(); if(pend && (pend.content||"").trim()) msg += " שים לב: המפגש החדש שבראש הדף עוד לא נשמר ולא נכלל בקובץ.";
    setStatus("#rkStatus", msg, "ok");
    RK.lastPdf = null; $("#rkPdf").hidden = true;
    try{ const pdf = await CK.htmlPdf(pdfHtml(data)); RK.lastPdf = new File([pdf], fname.replace(/\.docx$/, ".pdf"), { type: "application/pdf" });
      pdfFiles.rikuz = { file: RK.lastPdf, url: "" }; $("#rkPdf").hidden = false; }catch(_){}
  }catch(err){ setStatus("#rkStatus", err.message || "יצירת הקובץ נכשלה.", "err"); }
  btn.disabled = false;
};
$("#rkPdf").onclick = async () => {
  const f = RK.lastPdf; if(!f) return;
  if(navigator.canShare && navigator.canShare({ files: [f] })){ try{ const r = await shareFileRobust(f, "rikuz"); if(r) return; }catch(_){} }
  openFileFallback(f, "rikuz");
};
driveButton("#rkDrive", "#rkStatus", () => RK.last, "rikuz");

/* ---------- תיקיית הקבצים ---------- */
async function rkRenderFiles(){
  const box = $("#fileListRikuz"); if(!box || !cloud.user) return;
  await listCloud(); fillDatalist(); cloudNote();
  const docs = {}; RK.files.forEach(f => { const k = f.y + "|" + normName(f.name); (docs[k] = docs[k] || []).push(f); });
  const keys = Object.keys(docs).sort((a,b) => { const [ya,na] = a.split("|"), [yb,nb] = b.split("|"); return yb - ya || na.localeCompare(nb,"he"); });
  const cnt = $("#folderRikuzCount"); if(cnt) cnt.textContent = keys.length ? (keys.length === 1 ? "דף אחד" : `${keys.length} דפים`) : "ריק – עדיין אין קבצים";
  const top = RK.files.slice().sort((a,b) => b.t - a.t)[0];
  window.lastReports = { ...(window.lastReports || {}), rikuz: top ? { name: top.name, t: top.t, sub: `${top.name} · ${yLabel(top.y)}` } : null }; renderDash();
  box.innerHTML = keys.length ? "" : '<div class="folder-empty">עדיין אין קבצים בתיקייה הזאת.</div>';
  keys.forEach(k => {
    const vs = docs[k], f0 = vs[0], div = document.createElement("div"); div.className = "month";
    div.innerHTML = `<h3>${e(f0.name)} · ${yLabel(f0.y)}</h3>`;
    vs.forEach((f, i) => {
      const bar = document.createElement("div"); bar.className = "bar rk-ver";
      bar.innerHTML = `<span class="rk-vl">${i ? "גרסה קודמת" : "אחרונה"} · ${stampTxt(f.stamp)}</span>`;
      const add = (label, fn, cls) => { const b = document.createElement("button"); b.type = "button"; b.textContent = label; if(cls) b.className = cls; b.onclick = fn; bar.appendChild(b); };
      add("⬇ וורד", () => cloudDownload(`${DIR}/${base(f)}.docx`, `ריכוז_הדרכות_${f.name.replace(/\s+/g,"_")}_${yLabel(f.y).replace('"',"״")}_${stampTxt(f.stamp).split(",")[0]}.docx`));
      if(f.json) add("טען לעריכה", () => loadFromCloud(f), i ? "" : "primary");
      add("מחק", async () => { if(!await askConfirm(`למחוק את הגרסה מ-${stampTxt(f.stamp)} של ${f.name}?`)) return;
        await cloud.sb.storage.from(BUCKET).remove([P(`${DIR}/${base(f)}.docx`), P(`${DIR}/${base(f)}.json`)]); rkRenderFiles(); }, "del");
      div.appendChild(bar);
    });
    box.appendChild(div);
  });
}
const origRender = renderFiles;
renderFiles = async function(){ await origRender(); try{ await rkRenderFiles(); }catch(_){} };

/* ---------- אתחול ---------- */
loadDraft();
try{ if(Array.isArray(JSON.parse(localStorage.getItem("rk_insts")||"{}"))) localStorage.removeItem("rk_insts"); }catch(_){}   // הרשימה הכללית מהגרסה הקודמת
seedInsts();
fillDatalist(); fillInsts(); render(); cloudNote();
window.RKF = { collect, pdfHtml, buildDocx, gem, yLabel, enc, dec, RK, render, listCloud,
  enter(){ fillDatalist(); fillInsts(); render(); cloudNote(); if(cloud.user){ pullDraft(); rkRenderFiles().catch(() => {}); pullInsts(); } }, pullDraft };
if(cloud.user){ pullDraft(); rkRenderFiles().catch(() => {}); pullInsts(); }
setTimeout(() => pullDraft(), 3000);   // אחרי שההתחברות לענן הושלמה
document.addEventListener("visibilitychange", () => { if(document.visibilityState === "visible" && document.body.dataset.mode === "rikuz") pullDraft(); });
window.addEventListener("pagehide", () => { if(pushTimer){ clearTimeout(pushTimer); pushDraft(); } });
})();
