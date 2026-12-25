/* ================= שעון נוכחות ================= */
(function(){
const ABSENCES = [
  { v: "מחלה", icon: "🤒" }, { v: "מחלת ילד", icon: "🧒" }, { v: "חופש", icon: "🏖️" },
  { v: "מילואים", icon: "🎖️" }, { v: "השתלמות", icon: "📚" },
  { v: "בדיקות לילד עם צרכים מיוחדים", icon: "🩺", partial: true }, { v: "אחר", icon: "📝" }
];
const isPartial = a => !!(ABSENCES.find(x => x.v === a) || {}).partial;   // היעדרות לשעות (משעה–עד שעה), באותו יום עם עבודה
const STD_DAY = 504;   // יום תקן בק.ש.ר: 8.40 שעות = 8:24
const normAbs = a => a === "חופשה" ? "חופש" : a;   // שם קודם של הסוג
const absIcon = a => (ABSENCES.find(x => x.v === a) || { icon: "📝" }).icon;
const PALETTE = ["#2563EB","#059669","#D97706","#7C3AED","#DC2626","#0891B2","#DB2777","#65A30D"];
let WORKPLACES = [];   // [{name, color}] – מוגדר ע"י המשתמש ונשמר בענן
try{ WORKPLACES = JSON.parse(localStorage.getItem("ck_wps") || "[]"); }catch(_){ WORKPLACES = []; }
const TBL = "clock_entries";
const DAYS = ["ראשון","שני","שלישי","רביעי","חמישי","שישי","שבת"];
const p2 = n => String(n).padStart(2,"0");
const isoDate = d => `${d.getFullYear()}-${p2(d.getMonth()+1)}-${p2(d.getDate())}`;
const hhmm = d => `${p2(d.getHours())}:${p2(d.getMinutes())}`;
const t5 = t => t ? String(t).slice(0,5) : "";
const parseISO = s => { const [y,m,d] = s.split("-").map(Number); return new Date(y,m-1,d); };
const heDate = s => { const d = parseISO(s); return `${p2(d.getDate())}/${p2(d.getMonth()+1)}/${d.getFullYear()}`; };
const dowOf = s => DAYS[parseISO(s).getDay()];
const mLabel = ym => HEB_MONTHS[+ym.slice(5,7)-1]+" "+ym.slice(0,4);
const wpColor = n => (WORKPLACES.find(w => wpKey(w.name) === wpKey(n)) || {color:"#64748B"}).color;
const wpKey = n => String(n || "").replace(/["'״׳`.\s]/g, "");
const canonWp = n => { const k = wpKey(n), w = WORKPLACES.find(x => wpKey(x.name) === k); return w ? w.name : n; };
const shortName = n => String(n).replace(/["'״׳.]/g, "").trim();
const e = s => esc(s == null ? "" : s);
// דקות עבודה בלבד – רשומת היעדרות (גם חלקית, עם שעות) לא נספרת כשעות עבודה
function minutesOf(x){ return x && x.absence ? 0 : rawMin(x); }
const absMin = x => x && x.absence && isPartial(normAbs(x.absence)) ? rawMin(x) : 0;
function rawMin(x){
  if(!x.time_in || !x.time_out) return 0;
  const [a,b] = t5(x.time_in).split(":").map(Number), [c,d] = t5(x.time_out).split(":").map(Number);
  let m = (c*60+d) - (a*60+b); if(m < 0) m += 1440; return m;
}
const fmtHM = m => `${Math.floor(m/60)}:${p2(m%60)}`;
const hrsNum = m => Math.round(m/60*100)/100;
const fmtDec = m => hrsNum(m).toFixed(2);
function range(ym){ const [y,m] = ym.split("-").map(Number); return { from:`${y}-${p2(m)}-01`, to:`${y}-${p2(m)}-${p2(new Date(y,m,0).getDate())}` }; }
const sortE = a => a.sort((x,y) => (x.work_date+(x.absence && !x.time_in ? "" : t5(x.time_in))).localeCompare(y.work_date+(y.absence && !y.time_in ? "" : t5(y.time_in))));

/* ---------- נתונים: ענן כשמחוברים, אחרת במכשיר ---------- */
// cloud מוגדר ב-const בסקריפט הראשי, ולכן אינו window.cloud – בודקים אותו ישירות
const cloudReady = () => { try{ return !!(cloud && cloud.sb && cloud.user); }catch(_){ return false; } };
const local = {
  all(){ try{ return JSON.parse(localStorage.getItem("ck_entries")||"[]"); }catch(_){ return []; } },
  save(a){ try{ localStorage.setItem("ck_entries", JSON.stringify(a)); }catch(_){} }
};
const tmo = p => Promise.race([p, new Promise((_,rej) => setTimeout(() => rej(new Error("network timeout")), 9000))]);
const isNetErr = err => !navigator.onLine || /fetch|network|load failed|timeout|offline/i.test((err && (err.message || err.details)) || String(err));
const fixAbs = list => (list || []).map(x => x && x.absence === "חופשה" ? { ...x, absence: "חופש" } : x);
const db = {
  async list(from,to){
    if(!cloudReady()) return fixAbs(sortE(local.all().filter(x => x.work_date>=from && x.work_date<=to)));
    const {data,error} = await tmo(cloud.sb.from(TBL).select("*").gte("work_date",from).lte("work_date",to).order("work_date").order("time_in"));
    if(error) throw error; return fixAbs(data);
  },
  async open(){
    if(!cloudReady()) return sortE(local.all().filter(x => !x.time_out && !x.absence && x.time_in)).pop() || null;
    const {data,error} = await tmo(cloud.sb.from(TBL).select("*").is("time_out",null).not("time_in","is",null).order("work_date",{ascending:false}).order("time_in",{ascending:false}).limit(1));
    if(error) throw error; return data[0] || null;
  },
  async insert(r){
    if(!cloudReady()){ const a = local.all(), row = {...r, id: (crypto.randomUUID ? crypto.randomUUID() : String(Date.now()))}; a.push(row); local.save(a); return row; }
    const {data,error} = await tmo(cloud.sb.from(TBL).insert(r).select().single()); if(error) throw error; return data;
  },
  async update(id,p){
    if(!cloudReady()){ const a = local.all(), i = a.findIndex(x => x.id === id); if(i<0) throw new Error("הדיווח לא נמצא"); a[i] = {...a[i],...p}; local.save(a); return a[i]; }
    const {data,error} = await tmo(cloud.sb.from(TBL).update({...p, updated_at:new Date().toISOString()}).eq("id",id).select().single()); if(error) throw error; return data;
  },
  async remove(id){
    if(!cloudReady()){ local.save(local.all().filter(x => x.id !== id)); return; }
    const {error} = await tmo(cloud.sb.from(TBL).delete().eq("id",id)); if(error) throw error;
  }
};
function errMsg(err){ const m = (err && err.message) || String(err);
  if(isNetErr(err)) return "אין חיבור לאינטרנט. נסה שוב כשהחיבור יחזור.";
  if(/permission denied|does not exist|relation/i.test(m)) return "הטבלה clock_entries עדיין לא קיימת או בלי הרשאות. צריך להריץ את קובץ ה-SQL ב-Supabase.";
  return "שגיאה: " + m; }

/* ---------- עבודה בלי אינטרנט: תור החתמות שממתינות לענן ---------- */
const OB = {
  get(){ try{ return JSON.parse(localStorage.getItem("ck_outbox") || "[]"); }catch(_){ return []; } },
  set(a){ try{ localStorage.setItem("ck_outbox", JSON.stringify(a)); }catch(_){} }
};
function cacheOpen(){ try{ localStorage.setItem("ck_open", JSON.stringify(st.open || null)); if(cloudReady()) localStorage.setItem("ck_cache_owner", cloud.user.id); }catch(_){} }
function cachedOpen(){ try{ return JSON.parse(localStorage.getItem("ck_open") || "null"); }catch(_){ return null; } }
function offlinePunch(now, note){
  const q = OB.get(), today = isoDate(now);
  if(st.open && st.open.work_date === today){
    const id = st.open.id, ins = q.find(x => x.t === "ins" && x.tmp === id);
    if(ins){ ins.row.time_out = hhmm(now); ins.row.note = note; }
    else q.push({ t: "upd", id, patch: { time_out: hhmm(now), note } });
    st.open = null;
  } else {
    if(!st.wp) throw new Error("קודם צריך להגדיר מקום עבודה.");
    const tmp = "tmp-" + Date.now(), row = { work_date: today, workplace: st.wp, time_in: hhmm(now), time_out: null, note };
    q.push({ t: "ins", tmp, row }); st.open = { ...row, id: tmp, pending: true };
  }
  OB.set(q); cacheOpen();
}
let flushing = null;
function flushOutbox(){
  if(flushing) return flushing;
  flushing = (async () => {
    let q = OB.get(), done = 0; if(!q.length || !cloudReady() || !navigator.onLine) return 0;
    const map = {};
    try{
      while(q.length){
        const it = q[0];
        if(it.t === "ins"){
          const { data, error } = await tmo(cloud.sb.from(TBL).insert(it.row).select().single()); if(error) throw error;
          map[it.tmp] = data.id;
          if(st.open && st.open.id === it.tmp) st.open = data;
        } else {
          const id = map[it.id] || it.id;
          if(!String(id).startsWith("tmp-")){ const { error } = await tmo(cloud.sb.from(TBL).update({ ...it.patch, updated_at: new Date().toISOString() }).eq("id", id)); if(error) throw error; }
        }
        q.shift(); done++;
        q.forEach(x => { if(x.t === "upd" && map[x.id]) x.id = map[x.id]; });
        OB.set(q);
      }
    }catch(err){ OB.set(q); if(!isNetErr(err)) statusAll(errMsg(err), "err"); }
    return done;
  })().finally(() => { flushing = null; });
  return flushing;
}
function pendingNote(){
  const n = OB.get().length;
  document.querySelectorAll(".ck-pending").forEach(el => { el.hidden = !n; el.textContent = n ? (n === 1 ? "⏳ החתמה אחת ממתינה לסנכרון – תעלה לענן כשיהיה חיבור" : `⏳ ${n} החתמות ממתינות לסנכרון – יעלו לענן כשיהיה חיבור`) : ""; });
}
/* רשימת היום כשאין חיבור: המטמון האחרון + ההחתמות שבתור */
function offlineToday(t){
  let list = []; try{ const c = JSON.parse(localStorage.getItem("ck_today") || "null"); if(c && c.date === t) list = c.list; }catch(_){}
  list = list.map(x => ({ ...x }));
  OB.get().forEach(it => {
    if(it.t === "ins" && it.row.work_date === t) list.push({ ...it.row, id: it.tmp, pending: true });
    if(it.t === "upd"){ const x = list.find(y => y.id === it.id); if(x) Object.assign(x, it.patch, { pending: true }); }
  });
  return sortE(list);
}

/* ---------- מצב ---------- */
const st = { filter: null, wp: localStorage.getItem("ck_wp") || "", open: null, month: isoDate(new Date()).slice(0,7), today: [], monthList: [], editing: null };

/* ---------- היום (מסך מלא + כרטיס מהיר בלוח הבקרה) ---------- */
const VIEWS = [
  { chips:"#ckChips",  note:"#ckNote",  bin:"#ckIn",  bout:"#ckOut",  live:"#ckLive",  liveText:"#ckLiveText",  status:"#ckTodayStatus", stale:"#ckStale" },
  { chips:"#ckQChips", note:"#ckQNote", bin:"#ckQIn", bout:"#ckQOut", live:"#ckQLive", liveText:"#ckQLiveText", status:"#ckQStatus",     stale:"#ckQStale" }
];
const statusAll = (msg, kind) => VIEWS.forEach(v => setStatus(v.status, msg, kind));
function renderChips(){
  if(!WORKPLACES.some(w => w.name === st.wp)) st.wp = WORKPLACES.length ? WORKPLACES[0].name : "";
  const html = WORKPLACES.length ? WORKPLACES.map(w =>
    `<button type="button" class="ck-chip" style="--wp:${w.color}" aria-pressed="${w.name===st.wp}" data-wp="${e(w.name)}">${e(w.name)}</button>`).join("")
    : `<div class="ck-warn" style="grid-column:1/-1;margin:0">עוד לא הוגדרו מקומות עבודה.<br><button type="button" class="ck-setup">הגדרת מקומות העבודה שלי</button></div>`;
  VIEWS.forEach(v => { $(v.chips).innerHTML = html; const b = $(v.chips).querySelector(".ck-setup"); if(b) b.onclick = goPlaces;
    $(v.bin).disabled = !WORKPLACES.length; });
}
VIEWS.forEach(v => {
  $(v.chips).addEventListener("click", async ev => {
    const b = ev.target.closest(".ck-chip"); if(!b) return;
    st.wp = b.dataset.wp; try{ localStorage.setItem("ck_wp", st.wp); }catch(_){} renderChips();
    if(st.open && st.open.work_date === isoDate(new Date()) && st.open.workplace !== st.wp){
      try{ st.open = await db.update(st.open.id, {workplace: st.wp}); renderStatus(); loadToday(); statusAll("מקום העבודה עודכן","ok"); }
      catch(err){ statusAll(errMsg(err), "err"); }
    }
  });
  $(v.note).addEventListener("input", () => VIEWS.forEach(o => { if(o !== v) $(o.note).value = $(v.note).value; }));
  $(v.note).addEventListener("change", async () => {
    if(!st.open || st.open.work_date !== isoDate(new Date())) return;
    try{ st.open = await db.update(st.open.id, {note: $(v.note).value.trim() || null}); loadToday(); statusAll("ההערה נשמרה","ok"); }
    catch(err){ statusAll(errMsg(err), "err"); }
  });
  $(v.bin).addEventListener("click", () => punchIn(v));
  $(v.bout).addEventListener("click", () => punchOut(v));
});
function tick(){
  const mode = document.body.dataset.mode; if(mode !== "clock" && mode !== "dash") return;
  const n = new Date();
  $("#ckTime").textContent = hhmm(n); $("#ckQTime").textContent = hhmm(n);
  $("#ckDate").textContent = `יום ${DAYS[n.getDay()]}, ${n.getDate()} ב${HEB_MONTHS[n.getMonth()]} ${n.getFullYear()}`;
  if(st.open) document.querySelectorAll(".ck-elapsed").forEach(el => { el.textContent = fmtHM(minutesOf({time_in: st.open.time_in, time_out: hhmm(n)})); });
  const dl = $("#ckTodayList .ck-daylive");
  if(dl) dl.textContent = fmtHM(+dl.dataset.closed + (st.open && st.open.work_date === isoDate(n) ? minutesOf({time_in: st.open.time_in, time_out: hhmm(n)}) : 0));
}
function renderStatus(){
  const today = isoDate(new Date()), o = st.open, on = !!(o && o.work_date === today);
  VIEWS.forEach(v => {
    const stale = $(v.stale), bin = $(v.bin), bout = $(v.bout); stale.hidden = true;
    if(o && !on){
      stale.hidden = false;
      stale.innerHTML = `נשאר דיווח פתוח מ-${heDate(o.work_date)} (${e(o.workplace)}, כניסה <span class="ck-num">${t5(o.time_in)}</span>).<br><button type="button" class="ck-fix">הזנת שעת יציאה</button>`;
      stale.querySelector(".ck-fix").onclick = () => openEditor(o);
    }
    if(on){
      bin.className = "ck-big in dim"; bout.className = "ck-big out"; $(v.live).hidden = false;
      $(v.liveText).innerHTML = `בעבודה ב${e(o.workplace)} מאז <span class="ck-num">${t5(o.time_in)}</span> · <span class="ck-num ck-elapsed"></span>`;
      if(document.activeElement !== $(v.note)) $(v.note).value = o.note || "";
    } else {
      bin.className = "ck-big in"; bout.className = "ck-big out dim"; $(v.live).hidden = true;
    }
  });
  if(on && o.workplace !== st.wp){ st.wp = o.workplace; renderChips(); }
  tick(); updateBadge();
}
function updateBadge(){
  const b = document.querySelector('[data-ckbadge]'); if(!b) return;
  const on = st.open && st.open.work_date === isoDate(new Date());
  b.className = "badge " + (on ? "pending" : "new"); b.textContent = on ? "בעבודה" : "דיווח יומי";
}
let busy = false;
async function clockToggle(v){
  if(busy) return; busy = true;
  const now = new Date(), today = isoDate(now), note = $(v.note).value.trim() || null;
  const wasIn = !!(st.open && st.open.work_date === today);
  try{
    if(cloudReady()){
      offlinePunch(now, note);               // נרשם מיד בטלפון
      if(wasIn) VIEWS.forEach(o => { $(o.note).value = ""; });
      if(navigator.vibrate) navigator.vibrate(40);
      statusAll(`✓ ${wasIn ? "יציאה" : "כניסה"} נרשמה ב-${hhmm(now)}${wasIn ? "" : " · " + st.wp}`, "ok");
      st.today = offlineToday(today); renderToday(); renderStatus(); pendingNote();
      if(typeof renderDash === "function") renderDash();
      busy = false;
      if(navigator.onLine){                  // ועולה לענן ברקע
        await flushOutbox(); cacheOpen(); pendingNote();
        if(!OB.get().length){ try{ st.today = await db.list(today, today); localStorage.setItem("ck_today", JSON.stringify({ date: today, list: st.today })); }catch(_){} renderToday(); }
        loadStats();
      } else statusAll(`✓ ${wasIn ? "יציאה" : "כניסה"} נרשמה ב-${hhmm(now)} (נשמר בטלפון, יעלה לענן כשיהיה חיבור)`, "ok");
      return;
    }
    if(wasIn){
      await db.update(st.open.id, {time_out: hhmm(now), note});
      st.open = null; VIEWS.forEach(o => { $(o.note).value = ""; });
      statusAll(`✓ יציאה נרשמה ב-${hhmm(now)}`, "ok");
    } else {
      if(!st.wp) throw new Error("קודם צריך להגדיר מקום עבודה.");
      st.open = await db.insert({work_date: today, workplace: st.wp, time_in: hhmm(now), time_out: null, note});
      statusAll(`✓ כניסה נרשמה ב-${hhmm(now)} · ${st.wp}`, "ok");
    }
    if(navigator.vibrate) navigator.vibrate(40);
    renderStatus(); loadToday(); if(typeof renderDash === "function") renderDash();
  }catch(err){ statusAll(errMsg(err), "err"); }
  busy = false;
}
/* שני כפתורים קבועים: כניסה ויציאה, תמיד זמינים */
async function punchIn(v){
  if(busy) return;
  const today = isoDate(new Date()), o = st.open;
  if(o && o.work_date === today){   // כבר בעבודה – סוגרים את הנוכחי ופותחים חדש (למשל מעבר בין מקומות)
    if(!(await askConfirm(`כבר רשומה כניסה ב-${t5(o.time_in)} (${o.workplace}). לרשום עכשיו יציאה ממנה, ומיד כניסה חדשה ב${st.wp}?`, { ok: "כן, כניסה חדשה", cancel: "ביטול", danger: false }))) return;
    await clockToggle(v);
  }
  await clockToggle(v);
}
async function punchOut(v){
  if(busy) return;
  const now = new Date(), today = isoDate(now), o = st.open;
  if(o && o.work_date === today) return clockToggle(v);
  if(o && o.work_date !== today) return openEditor(o);   // נשאר דיווח פתוח מיום קודם – משלימים לו יציאה
  /* לא נרשמה כניסה היום: פותחים דיווח עם שעת היציאה של עכשיו, וממלאים רק את שעת הכניסה */
  openEditor(null, today);
  $("#ckDlgTitle").textContent = "יציאה בלי כניסה – מה הייתה שעת הכניסה?";
  $("#ckEdOut").value = hhmm(now); $("#ckEdIn").value = "";
  setTimeout(() => { try{ $("#ckEdIn").focus(); }catch(_){} }, 60);
}
$("#ckQMore").onclick = () => setMode("clock");
function entryRow(x, withDate){
  const d = parseISO(x.work_date);
  return `<button type="button" class="ck-entry" data-id="${e(x.id)}">
    <span class="ck-d">${withDate ? `${d.getDate()}<small>${DAYS[d.getDay()]}</small>` : `<span class="ck-num">${t5(x.time_in)}</span>`}</span>
    <span><span class="ck-pill" style="--wp:${wpColor(x.workplace)}">${e(x.workplace)}</span><span class="ck-times ck-num">${t5(x.time_in)}–${x.time_out ? t5(x.time_out) : "…"}</span></span>
    <span>${x.pending ? '<span title="ממתין לסנכרון">⏳</span> ' : ""}${x.time_out ? `<span class="ck-hrs ck-num">${fmtHM(minutesOf(x))}</span>` : '<span class="ck-open">פתוח</span>'}</span>
    ${x.note ? `<span class="ck-note">${e(x.note)}</span>` : ""}
  </button>`;
}
async function loadToday(){
  const t = isoDate(new Date());
  try{
    st.today = await db.list(t,t);
    if(cloudReady()) try{ localStorage.setItem("ck_today", JSON.stringify({ date: t, list: st.today })); }catch(_){}
    if(OB.get().length) st.today = offlineToday(t);
  }catch(err){ st.today = isNetErr(err) ? offlineToday(t) : []; if(!isNetErr(err)) setStatus("#ckTodayStatus", errMsg(err), "err"); }
  renderToday();
}
function ttRow(x){
  if(x.absence) return `<tr class="ck-trow ck-abs" data-id="${e(x.id)}" tabindex="0" style="--wp:${wpColor(x.workplace)}">
      <td class="wp"><span class="ck-rwp">${e(canonWp(x.workplace))}</span>${x.note ? `<span class="ck-tnote">${e(x.note)}</span>` : ""}</td>
      <td colspan="3"><span class="ck-absbadge">${absIcon(x.absence)} ${e(x.absence)}</span>${absMin(x) ? ` <span class="ck-abshrs">${absHrsTxt(x)}</span>` : ""}</td></tr>`;
  return `<tr class="ck-trow" data-id="${e(x.id)}" tabindex="0" style="--wp:${wpColor(x.workplace)}">
      <td class="wp"><span class="ck-rwp">${e(canonWp(x.workplace))}</span>${x.note ? `<span class="ck-tnote">${e(x.note)}</span>` : ""}</td>
      <td class="ck-num">${t5(x.time_in)}</td>
      <td class="ck-num">${x.time_out ? t5(x.time_out) : '<span class="ck-open">פתוח</span>'}</td>
      <td class="ck-num">${x.pending ? '<span title="ממתין לסנכרון">⏳</span>' : ""}${x.time_out ? fmtHM(minutesOf(x)) : `<span class="ck-elapsed"></span>`}</td></tr>`;
}
const TT_HEAD = `<thead><tr><th>מקום</th><th>כניסה</th><th>יציאה</th><th>סה״כ</th></tr></thead>`;
function renderToday(){
  const list = st.today || []; Object.assign(REC, absRec(list).byId);
  if(!list.length){ $("#ckTodayList").innerHTML = '<div class="empty">עוד אין דיווחים היום</div>'; return; }
  const now = hhmm(new Date());
  const tot = list.reduce((a, x) => a + minutesOf(x.time_out ? x : { time_in: x.time_in, time_out: now }), 0);
  $("#ckTodayList").innerHTML = `<table class="ck-tt">${TT_HEAD}<tbody>` + list.map(ttRow).join("") +
    `</tbody><tfoot><tr><td colspan="3">סה״כ היום</td><td class="ck-num ck-daylive" data-closed="${list.reduce((a, x) => a + (x.time_out ? minutesOf(x) : 0), 0)}">${fmtHM(tot)}</td></tr></tfoot></table>`;
  tick();
}

/* ---------- שעות נוספות בק.ש.ר: ביום עבודה, מה שמעל יום התקן (8:24) ועד שעתיים נוספות = 125%, מעבר לזה (מעל 10:24) = 150% ---------- */
const isKsr = w => /ק\.?\s*ש\.?\s*ר/.test(w || "");
function otOfDays(dayMin){ let h125 = 0, h150 = 0;
  Object.values(dayMin).forEach(m => { h125 += Math.max(0, Math.min(m, STD_DAY + 120) - STD_DAY); h150 += Math.max(0, m - STD_DAY - 120); });
  return { h125, h150 }; }
function otOf(list){   // רשומות שעון (work_date, time_in, time_out)
  const day = {}; list.forEach(x => { if(x.absence || !x.time_out || !isKsr(canonWp(x.workplace))) return; day[x.work_date] = (day[x.work_date] || 0) + minutesOf(x); });
  return otOfDays(day); }
/* היעדרות לשעות בק.ש.ר: מוכרת רק ההשלמה ליום תקן (8:24 פחות שעות העבודה באותו יום). בשאר המקומות – כל השעות. */
let REC = {};   // id → דקות מוכרות, לתצוגה ברשימות
function absRec(list){
  const days = {}; let act = 0, rec = 0; const byId = {};
  list.forEach(x => { const k = isKsr(canonWp(x.workplace)) ? x.work_date : null;
    if(x.absence){ const m = absMin(x); if(!m) return; if(!k){ act += m; rec += m; byId[x.id] = m; return; } (days[k] = days[k] || { w: 0, a: [] }).a.push(x); }
    else if(k) (days[k] = days[k] || { w: 0, a: [] }).w += minutesOf(x); });
  Object.values(days).forEach(d => { let room = Math.max(0, STD_DAY - d.w);
    sortE(d.a).forEach(x => { const m = absMin(x), r = Math.min(m, room); room -= r; byId[x.id] = r; act += m; rec += r; }); });
  return { act, rec, byId };
}
const absHrsTxt = x => { const m = absMin(x), r = REC[x.id], b = v => `<bdi dir="ltr">${v}</bdi>`, span = b(`${t5(x.time_in)}–${t5(x.time_out)}`);
  return r != null && r !== m ? `בפועל ${b(fmtHM(m))} (${span}) · מוכרות ${b(fmtHM(r))}` : `${b(fmtHM(m))} (${span})`; };
/* פירוט שעות בכרטיס ק.ש.ר: 100% ו-125% תמיד, 150% רק כשיש; שעות:דקות ולצידן עשרוני */
const otRows = (tot, o) => `<span class="ck-otg ck-num">` + [["100%", tot - o.h125 - o.h150], ["125%", o.h125], ...(o.h150 ? [["150%", o.h150]] : [])]
  .map(([l, m]) => `<bdi dir="ltr" class="l">${l}</bdi><bdi dir="ltr" class="v">${fmtHM(m)}</bdi><bdi dir="ltr" class="d">${fmtDec(m)}</bdi>`).join("") + `</span>`;
const otTxt = o => `125%: ${fmtHM(o.h125)} · 150%: ${fmtHM(o.h150)}`;
/* ---------- יומן ---------- */
const daysTxt = n => n === 1 ? "יום אחד" : `${n} ימים`;
function summarize(list){
  const by = {}; let total = 0; const days = new Set(), abs = {};
  list.forEach(x => { const w = canonWp(x.workplace);
    (by[w] = by[w] || {min:0, days:new Set(), abs:0});
    if(x.absence){ abs[x.absence] = (abs[x.absence] || 0) + 1; by[w].abs++; return; }
    const m = minutesOf(x); total += m; days.add(x.work_date); by[w].min += m; by[w].days.add(x.work_date); });
  return {by, total, days: days.size, abs};
}
// שורות 125% / 150% בתחתית הרשימה – כשמוצג ק.ש.ר (מסונן) או כשיש בחודש דיווחים של ק.ש.ר
function otFoot(list, f){
  if(f ? !isKsr(f) : !list.some(x => isKsr(canonWp(x.workplace)))) return "";
  const o = otOf(list), lb = f ? "" : " (ק.ש.ר)";
  const ksrMin = list.filter(x => isKsr(canonWp(x.workplace))).reduce((a, x) => a + minutesOf(x), 0);
  const ks = list.filter(x => isKsr(canonWp(x.workplace)));
  const vac = new Set(ks.filter(x => normAbs(x.absence) === "חופש").map(x => x.work_date)).size * STD_DAY, ar = absRec(ks), pa = ar.act;
  const extra = (vac ? `<tr class="ck-otrow ck-xrow"><td colspan="3">שעות חופשה${lb} – לא כלולות בסה״כ</td><td class="ck-num">${fmtHM(vac)}</td></tr>` : "")
    + (pa ? `<tr class="ck-otrow ck-xrow"><td colspan="3">היעדרות מוכרת לבדיקות לילד${lb}${ar.rec !== pa ? ` (בפועל ${fmtHM(pa)})` : ""} – לא כלולה בסה״כ</td><td class="ck-num">${fmtHM(ar.rec)}</td></tr>` : "");
  return `<tr class="ck-otrow"><td colspan="3">מתוכן שעות רגילות${lb}</td><td class="ck-num">${fmtHM(ksrMin - o.h125 - o.h150)}</td></tr><tr class="ck-otrow"><td colspan="3">מתוכן שעות 125%${lb}</td><td class="ck-num">${fmtHM(o.h125)}</td></tr>${o.h150 ? `<tr class="ck-otrow"><td colspan="3">מתוכן שעות 150%${lb}</td><td class="ck-num">${fmtHM(o.h150)}</td></tr>` : ""}` + extra;
}
function renderMonthList(){
  const f = st.filter, list = st.monthList.filter(x => !f || canonWp(x.workplace) === f);
  document.querySelectorAll("#ckSum [data-f]").forEach(b => b.setAttribute("aria-pressed", (b.dataset.f || null) === (f || null) ? "true" : "false"));
  $("#ckFilterNote").hidden = !f;
  if(f) $("#ckFilterNote").innerHTML = `מוצגים רק הדיווחים של <b>${e(f)}</b> · <button type="button" class="x" id="ckClearF">הצג הכול</button>`;
  if(f) $("#ckClearF").onclick = () => { st.filter = null; renderMonthList(); };
  if(!list.length){ $("#ckMonthList").innerHTML = `<div class="empty">${f ? "אין דיווחים של " + e(f) + " בחודש הזה" : "אין דיווחים בחודש הזה"}</div>`; return; }
  Object.assign(REC, absRec(st.monthList).byId);
  const byDay = {}; list.forEach(x => (byDay[x.work_date] = byDay[x.work_date] || []).push(x));
  const today = isoDate(new Date()), total = list.reduce((a, x) => a + minutesOf(x), 0);
  $("#ckMonthList").innerHTML = `<table class="ck-tt ck-month">${TT_HEAD}` + Object.keys(byDay).sort().map(dt => {
    const items = byDay[dt], d = parseISO(dt), tot = items.reduce((a, x) => a + minutesOf(x), 0), onlyAbs = items.every(x => x.absence);
    return `<tbody class="ck-dayblock${dt === today ? " today" : ""}${onlyAbs ? " absday" : ""}"><tr class="ck-dayrow" data-date="${dt}" tabindex="0" title="ההחתמות של היום והוספת דיווח"><td colspan="3"><b>יום ${DAYS[d.getDay()]}</b> <span class="ck-num">${d.getDate()}.${d.getMonth()+1}</span>${dt === today ? ' <span class="ck-today">היום</span>' : ""}</td><td class="ck-num">${onlyAbs ? absIcon(items[0].absence) : fmtHM(tot)}</td></tr>` +
      items.map(ttRow).join("") + `</tbody>`;
  }).join("") + `<tfoot><tr><td colspan="3">סה״כ ${f ? e(f) : "החודש"}</td><td class="ck-num">${fmtHM(total)}</td></tr>${otFoot(list, f)}</tfoot></table>`;
}
async function loadMonth(){
  $("#ckMonthTitle").textContent = mLabel(st.month);
  $("#ckThisWrap").hidden = st.month === isoDate(new Date()).slice(0,7);
  if(!$("#ckMPick").hidden){ pickY = +st.month.slice(0,4); renderPick(); }
  const {from,to} = range(st.month);
  try{ st.monthList = await db.list(from,to); }catch(err){ st.monthList = []; $("#ckSum").innerHTML = ""; $("#ckMonthList").innerHTML = `<div class="empty">${e(errMsg(err))}</div>`; return; }
  const s = summarize(st.monthList);
  const places = [...WORKPLACES, ...Object.keys(s.by).filter(n => !WORKPLACES.some(w => w.name === n)).map(n => ({name:n, color:"#64748B"}))];
  if(st.filter && !places.some(w => w.name === st.filter)) st.filter = null;
  const absTxt = Object.entries(s.abs).map(([k, n]) => `${absIcon(k)} ${k} ${n}`).join(" · ");
  $("#ckSum").innerHTML = `<button type="button" class="ck-card all" data-f=""><b class="ck-num">${fmtHM(s.total)}<small>${fmtDec(s.total)}</small></b><span>הכול · ${daysTxt(s.days)} עבודה${absTxt ? " · " + absTxt : ""}</span></button>` +
    places.map(w => { const x = s.by[w.name], ot = isKsr(w.name) ? otOf(st.monthList.filter(y => canonWp(y.workplace) === w.name)) : null;
      return `<button type="button" class="ck-card" data-f="${e(w.name)}" style="--wp:${w.color}"><b class="ck-num">${x ? fmtHM(x.min) : "0:00"}<small>${fmtDec(x ? x.min : 0)}</small></b><span><i class="ck-sw"></i>${e(w.name)} · ${daysTxt(x ? x.days.size : 0)}</span>${ot ? otRows(st.monthList.filter(y => !y.absence && canonWp(y.workplace) === w.name).reduce((a, y) => a + minutesOf(y), 0), ot) : ""}</button>`; }).join("");
  renderMonthList();
}
$("#ckSum").addEventListener("click", ev => {
  const b = ev.target.closest("[data-f]"); if(!b) return;
  const f = b.dataset.f || null; st.filter = (f && st.filter === f) ? null : f; renderMonthList();
});
function shiftMonth(k){ const [y,m] = st.month.split("-").map(Number), d = new Date(y, m-1+k, 1); st.month = `${d.getFullYear()}-${p2(d.getMonth()+1)}`; loadMonth(); }
$("#ckPrev").onclick = () => shiftMonth(-1);
$("#ckNext").onclick = () => shiftMonth(1);
const curYM = () => isoDate(new Date()).slice(0,7);
let pickY = 0;
function renderPick(){
  $("#ckYear").textContent = pickY;
  const cur = curYM();
  $("#ckMGrid").innerHTML = HEB_MONTHS.map((n, i) => { const ym = `${pickY}-${p2(i+1)}`;
    return `<button type="button" data-ym="${ym}" class="${ym === cur ? "now" : ""}" aria-current="${ym === st.month}">${n}</button>`; }).join("");
}
function togglePick(show){
  const box = $("#ckMPick"); show = show ?? box.hidden;
  box.hidden = !show; $("#ckMonthBtn").setAttribute("aria-expanded", show);
  if(show){ pickY = +st.month.slice(0,4); renderPick(); }
}
$("#ckMonthBtn").onclick = () => togglePick();
$("#ckYPrev").onclick = () => { pickY--; renderPick(); };
$("#ckYNext").onclick = () => { pickY++; renderPick(); };
$("#ckMGrid").addEventListener("click", ev => { const b = ev.target.closest("[data-ym]"); if(!b) return; st.month = b.dataset.ym; togglePick(false); loadMonth(); });
$("#ckThisMonth").onclick = () => { st.month = curYM(); togglePick(false); loadMonth(); };

/* ---------- עריכה ---------- */
$("#ckEdAbsType").innerHTML = ABSENCES.map((a, i) => `<label><input type="radio" name="ckAbsType" value="${e(a.v)}" ${i ? "" : "checked"}> ${a.icon} ${e(a.v)}</label>`).join("");
function setKind(k){
  const r = document.querySelector(`input[name="ckKind"][value="${k}"]`); if(r) r.checked = true;
  const abs = k === "absence";
  const part = abs && isPartial((document.querySelector('input[name="ckAbsType"]:checked') || {}).value);
  $("#ckEdTimes").hidden = abs && !part; $("#ckEdAbs").hidden = !abs;
  $("#ckEdInLbl").textContent = part ? "משעה" : "כניסה"; $("#ckEdOutLbl").textContent = part ? "עד שעה" : "יציאה";
  $("#ckEdNoteLbl").textContent = abs ? "סיבה / הערה" : "מיקום / הערה";
  $("#ckEdNote").placeholder = abs ? "למשל: שפעת, אישור מחלה יישלח" : "";
}
document.querySelectorAll('input[name="ckKind"]').forEach(r => r.addEventListener("change", () => setKind(r.value)));
// בחירת היעדרות חלקית: מציעים את השעות שמשלימות את היום ליום תקן (8:24), מסוף העבודה של אותו יום
$("#ckEdAbsType").addEventListener("change", () => {
  setKind("absence");
  const t = (document.querySelector('input[name="ckAbsType"]:checked') || {}).value; if(!isPartial(t) || st.editing) return;
  const d = $("#ckEdDate").value, wp = $("#ckEdWp").value;
  const work = [...(st.monthList || []), ...(st.today || [])].filter((x, i, a) => x.work_date === d && !x.absence && x.time_out && canonWp(x.workplace) === canonWp(wp) && a.findIndex(y => y.id === x.id) === i);
  const done = work.reduce((a, x) => a + minutesOf(x), 0), end = work.map(x => t5(x.time_out)).sort().pop();
  if(end && done < STD_DAY){ const [h, m] = end.split(":").map(Number), z = h * 60 + m + (STD_DAY - done);
    $("#ckEdIn").value = end; $("#ckEdOut").value = `${p2(Math.floor(z / 60) % 24)}:${p2(z % 60)}`; }
});
function openEditor(x, date, kind){
  st.editing = x || null;
  kind = x ? (x.absence ? "absence" : "work") : (kind || "work");
  $("#ckDlgTitle").textContent = x ? "עריכת דיווח" : kind === "absence" ? "דיווח היעדרות" : "הוספת דיווח ידני";
  setKind(kind);
  { const a = normAbs(x && x.absence) || ABSENCES[0].v, rs = [...document.querySelectorAll('input[name="ckAbsType"]')];
    (rs.find(r => r.value === a) || rs.find(r => r.value === "אחר")).checked = true; }
  setKind(kind);   // אחרי בחירת סוג ההיעדרות – בהיעדרות לשעות מופיעים שדות השעות
  $("#ckEdDate").value = x ? x.work_date : (date || isoDate(new Date()));
  const names = WORKPLACES.map(w => w.name); if(x && !names.includes(x.workplace)) names.push(x.workplace);
  $("#ckEdWp").innerHTML = names.map(n => `<option>${e(n)}</option>`).join("");
  $("#ckEdWp").value = x ? x.workplace : st.wp;
  $("#ckEdIn").value = x && x.time_in ? t5(x.time_in) : "08:00";
  $("#ckEdOut").value = x ? t5(x.time_out) : "";
  $("#ckEdNote").value = x ? (x.note || "") : "";
  $("#ckEdDel").hidden = !x;
  $("#ckDlg").returnValue = "";
  $("#ckDlg").showModal();
}
const findE = id => [...st.today, ...st.monthList, ...(st.dayList || []), st.open].find(x => x && x.id === id);
/* ---------- חלון יום: כל ההחתמות של היום + הוספת כניסה / היעדרות לאותו יום ---------- */
async function openDay(d){
  st.dayOpen = d;
  let list = [];
  try{ list = sortE(await db.list(d, d)); }catch(err){ list = sortE((st.monthList || []).filter(x => x.work_date === d)); }
  st.dayList = list; Object.assign(REC, absRec(list).byId);
  const dd = parseISO(d), tot = list.reduce((a, x) => a + minutesOf(x), 0);
  $("#ckDayTitle").textContent = `יום ${DAYS[dd.getDay()]} ${dd.getDate()}.${dd.getMonth()+1}.${dd.getFullYear()}`;
  $("#ckDayList").innerHTML = list.length ? `<table class="ck-tt">${TT_HEAD}<tbody>${list.map(ttRow).join("")}</tbody><tfoot><tr><td colspan="3">סה״כ היום</td><td class="ck-num">${fmtHM(tot)}</td></tr></tfoot></table>`
    : '<div class="empty">אין דיווחים ביום הזה</div>';
  const dlg = $("#ckDayDlg"); dlg.returnValue = ""; if(!dlg.open) dlg.showModal();
}
const dayTo = fn => { const d = st.dayOpen; $("#ckDayDlg").close("edit"); fn(d); };
$("#ckDayAdd").onclick = () => dayTo(d => openEditor(null, d));
$("#ckDayAbs").onclick = () => dayTo(d => openEditor(null, d, "absence"));
$("#ckDayList").addEventListener("click", ev => { const r = ev.target.closest(".ck-trow"); if(!r) return; const x = findE(r.dataset.id); if(!x) return;
  if(x.pending || String(x.id).startsWith("tmp-")) return void askConfirm("ההחתמה הזאת עוד לא עלתה לענן. אפשר לערוך אותה אחרי הסנכרון.", { ok: "הבנתי", cancel: "סגירה", danger: false });
  dayTo(() => openEditor(x)); });
$("#ckDayDlg").addEventListener("close", () => { if($("#ckDayDlg").returnValue !== "edit") st.dayOpen = null; });
$("#ckMonthList").addEventListener("click", ev => { const r = ev.target.closest(".ck-dayrow"); if(r) openDay(r.dataset.date); });
$("#ckMonthList").addEventListener("keydown", ev => { const r = ev.target.closest(".ck-dayrow"); if(r && ev.key === "Enter") openDay(r.dataset.date); });
$("#ckTodayList").addEventListener("keydown", ev => { if(ev.key === "Enter" && ev.target.closest(".ck-trow")) ev.target.click(); });
["#ckTodayList","#ckMonthList"].forEach(sel => $(sel).addEventListener("click", ev => {
  const r = ev.target.closest(".ck-entry, .ck-row, .ck-trow"); if(r){ const x = findE(r.dataset.id);
    if(x && (x.pending || String(x.id).startsWith("tmp-"))) return statusAll("ההחתמה הזאת עוד לא עלתה לענן. אפשר לערוך אותה אחרי הסנכרון.", "err");
    if(x) openEditor(x); } }));
$("#ckAddToday").onclick = () => openEditor(null);
$("#ckAbsToday").onclick = () => openEditor(null, isoDate(new Date()), "absence");
$("#ckQAbs").onclick = () => openEditor(null, isoDate(new Date()), "absence");
$("#ckAbsMonth").onclick = () => { const t = isoDate(new Date()); openEditor(null, t.startsWith(st.month) ? t : st.month + "-01", "absence"); };
$("#ckAddMonth").onclick = () => { const t = isoDate(new Date()); openEditor(null, t.startsWith(st.month) ? t : st.month + "-01"); };
$("#ckDlg").addEventListener("close", async () => {
  const act = $("#ckDlg").returnValue, x = st.editing;
  try{
    if(act === "delete" && x){ if(!await askConfirm("למחוק את הדיווח?")){ if(st.dayOpen) openDay(st.dayOpen); return; } await db.remove(x.id); }
    else if(act === "save"){
      const abs = document.querySelector('input[name="ckKind"]:checked').value === "absence";
      if(!$("#ckEdDate").value) throw new Error("צריך לבחור תאריך.");
      if(!abs && !$("#ckEdIn").value) throw new Error("צריך שעת כניסה.");
      const absT = abs ? document.querySelector('input[name="ckAbsType"]:checked').value : null, part = abs && isPartial(absT);
      if(part && (!$("#ckEdIn").value || !$("#ckEdOut").value)) throw new Error("בהיעדרות לשעות צריך משעה ועד שעה.");
      const row = abs
        ? {work_date: $("#ckEdDate").value, workplace: $("#ckEdWp").value, time_in: part ? $("#ckEdIn").value : null, time_out: part ? $("#ckEdOut").value : null, absence: absT, note: $("#ckEdNote").value.trim() || null}
        : {work_date: $("#ckEdDate").value, workplace: $("#ckEdWp").value, time_in: $("#ckEdIn").value, time_out: $("#ckEdOut").value || null, absence: null, note: $("#ckEdNote").value.trim() || null};
      if(x) await db.update(x.id, row); else await db.insert(row);
    } else { if(st.dayOpen) openDay(st.dayOpen); return; }
    await refresh();
    if(st.dayOpen) openDay(st.dayOpen);
  }catch(err){
    const m = (err && err.message) || "";
    const msg = /absence|null value in column "time_in"/i.test(m) ? "כדי לשמור ימי היעדרות צריך להריץ פעם אחת את הקובץ absence_update.sql ב-Supabase." : errMsg(err);
    setStatus("#ckTodayStatus", msg, "err"); askConfirm(msg, { ok: "הבנתי", cancel: "סגירה", danger: false });
  }
});

/* ---------- דו"ח ---------- */
function opts(){
  return {
    month: $("#ckRepMonth").value,
    workplaces: [...document.querySelectorAll("#ckRepWps input:checked")].map(i => i.value),
    allCount: document.querySelectorAll("#ckRepWps input").length,
    grouping: document.querySelector('input[name="ckGroup"]:checked').value,
    dow: $("#ckOptDow").checked, hours: $("#ckOptHours").checked, note: $("#ckOptNote").checked,
    summary: $("#ckOptSummary").checked, id: $("#ckOptId").checked, sign: $("#ckOptSign").checked, sig: $("#ckOptSig").checked,
    fmt: document.querySelector('input[name="ckFmt"]:checked').value,
    name: (store.get("att_name") || "").trim(), tz: (store.get("att_tz") || "").trim(), sigData: store.get("att_sig") || null
  };
}
function buildReport(o, entries){
  entries = entries.map(x => ({ ...x, workplace: canonWp(x.workplace), absence: normAbs(x.absence) }));
  const rows = sortE(entries.filter(x => o.workplaces.includes(x.workplace))).map(x => ({
    date: heDate(x.work_date), dow: dowOf(x.work_date), workplace: x.workplace, in: x.absence ? (absMin(x) ? t5(x.time_in) : "") : t5(x.time_in),
    out: x.absence ? (absMin(x) ? t5(x.time_out) : "") : x.time_out ? t5(x.time_out) : "—", minutes: minutesOf(x), absMin: absMin(x), id: x.id, absence: x.absence || "",
    // ביום היעדרות: בהערה מופיע סוג ההיעדרות, ואם נבחר "אחר" – הסיבה שנכתבה ידנית
    note: x.absence ? (x.absence === "אחר" ? (x.note || "אחר") : x.absence + (absMin(x) ? ` (${fmtHM(absMin(x))} שעות היעדרות)` : "") + (x.note && x.absence !== "אחר" ? " – " + x.note : "")) : (x.note || ""), iso: x.work_date }));
  const cum = {};
  rows.forEach(r => { r.reg = r.o125 = r.o150 = 0; if(r.absence || r.out === "—") return;
    if(!isKsr(r.workplace)){ r.reg = r.minutes; return; }
    const a = cum[r.iso] || 0, b = a + r.minutes, ov = (lo, hi) => Math.max(0, Math.min(b, hi) - Math.max(a, lo));
    r.reg = ov(0, STD_DAY); r.o125 = ov(STD_DAY, STD_DAY + 120); r.o150 = ov(STD_DAY + 120, 1e9); cum[r.iso] = b; });
  const anyOt = rows.some(r => isKsr(r.workplace));
  { const recId = absRec(entries.filter(x => o.workplaces.includes(x.workplace))).byId;
    rows.forEach((r, i) => { r.absRec = r.absMin ? (recId[r.id] != null ? recId[r.id] : r.absMin) : 0;
      if(r.absMin && r.absRec !== r.absMin) r.note = r.note.replace(` (${fmtHM(r.absMin)} שעות היעדרות)`, ` (${fmtHM(r.absMin)} שעות היעדרות, מוכרות ${fmtHM(r.absRec)})`); }); }
  const mk = (wp, rs) => { const abs = {}; rs.forEach(r => { if(r.absence) abs[r.absence] = (abs[r.absence] || 0) + 1; });
    const sum = k => rs.reduce((a,r) => a + (r[k] || 0), 0), hasOt = rs.some(r => isKsr(r.workplace));
    const vacMin = new Set(rs.filter(r => r.absence === "חופש" && isKsr(r.workplace)).map(r => r.iso)).size * STD_DAY;
    return {workplace: wp, rows: rs, vacMin, partMin: sum("absMin"), partRec: sum("absRec"), reg: sum("reg"), h125: sum("o125"), h150: sum("o150"), hasOt, totalMin: rs.reduce((a,r) => a + r.minutes, 0), days: new Set(rs.filter(r => !r.absence).map(r => r.iso)).size,
      absDays: new Set(rs.filter(r => r.absence).map(r => r.iso)).size, abs}; };
  const groups = o.grouping === "byWp" ? o.workplaces.map(w => mk(w, rows.filter(r => r.workplace === w))).filter(g => g.rows.length) : [mk(null, rows)];
  const cols = [{k:"date",h:"תאריך",w:12}];
  if(o.dow) cols.push({k:"dow",h:"יום",w:8});
  if(o.grouping !== "byWp") cols.push({k:"workplace",h:"מקום עבודה",w:13});
  cols.push({k:"in",h:"כניסה",w:8},{k:"out",h:"יציאה",w:8});
  if(o.hours) cols.push({k:"hours",h:"סה״כ שעות",w:10});
  if(o.hours && anyOt) cols.push({k:"reg",h:"מתוכן רגילות",w:10},{k:"o125",h:"מתוכן 125%",w:9},{k:"o150",h:"מתוכן 150%",w:9});
  if(o.note) cols.push({k:"note",h:"מיקום / הערה",w:34});
  if(anyOt && o.hours){ cols[0].w = 15; const nc = cols.find(c => c.k === "note"); if(nc) nc.w = 20; }   // עם עמודות החלוקה – התאריך לא נשבר לשתי שורות
  return { title: "דו״ח נוכחות חודשי", month: mLabel(o.month), ym: o.month,
    wpText: o.workplaces.length === o.allCount ? "כל מקומות העבודה" : o.workplaces.join(", "),
    groups, summary: o.workplaces.map(w => mk(w, rows.filter(r => r.workplace === w))), all: mk(null, rows), cols, o };
}
const OTK = { reg: "reg", o125: "o125", o150: "o150" };
const cellVal = (r,k) => k === "hours" ? (r.absence || r.out === "—" ? "" : fmtHM(r.minutes))
  : OTK[k] ? (r.absence || r.out === "—" || (k !== "reg" && !r[k]) ? "" : fmtHM(r[k])) : r[k];
// עמודות 125% / 150% מופיעות בסיכום רק כשק.ש.ר בין המקומות של הדו"ח
const otCols = rep => rep.summary.some(s => s.hasOt);
const otCell = (s, k) => k === "reg" ? fmtHM(s.reg) : s.hasOt ? fmtHM(s[k]) : "—";
const OT_NOTE = "סה״כ השעות כולל את כל שעות העבודה: השעות הרגילות + שעות 125% + שעות 150%.";
// שורות מתחת לסיכום: שעות חופשה (יום תקן 8:24 לכל יום חופש בק.ש.ר) והיעדרות לשעות – לא כלולות בסה"כ השעות
const xtraLines = rep => [ rep.all.vacMin ? `שעות חופשה (לא כלולות בסה״כ השעות): ${fmtHM(rep.all.vacMin)}` : "",
  rep.all.partMin ? `שעות היעדרות מוכרות – בדיקות לילד עם צרכים מיוחדים (לא כלולות בסה״כ השעות): ${fmtHM(rep.all.partRec)}` + (rep.all.partRec !== rep.all.partMin ? ` (בפועל ${fmtHM(rep.all.partMin)}; מוכרת ההשלמה ליום תקן של 8:24)` : "") : "" ].filter(Boolean);
const absSummary = g => Object.entries(g.abs || {}).map(([k, n]) => `${k}: ${n}`).join(", ");
const totalCells = (rep, g) => { const hi = rep.cols.findIndex(c => c.k === "hours");
  const GK = { reg: "reg", o125: "h125", o150: "h150" };
  return hi < 0 ? null : rep.cols.map((c,i) => i===0 ? "סה״כ" : i===hi ? fmtHM(g.totalMin) : GK[c.k] ? fmtHM(g[GK[c.k]]) : i===1 ? `${g.days} ימים` : ""); };
const metaText = rep => `שם העובד: ${rep.o.name || "__________"}` + (rep.o.id && rep.o.tz ? `   ·   ת.ז.: ${rep.o.tz}` : "");
const madeOn = () => "הופק: " + heDate(isoDate(new Date()));
function fileBase(rep){
  const wp = rep.o.workplaces.length === rep.o.allCount ? "כל המקומות" : rep.o.workplaces.map(shortName).join("-");
  return `דוח נוכחות ${rep.ym} ${wp}`.replace(/[\\/:*?"<>|]/g, "");
}

function reportHTML(rep){
  const table = g => {
    const tot = totalCells(rep, g);
    return `<table><thead><tr>${rep.cols.map(c => `<th>${c.h}</th>`).join("")}</tr></thead><tbody>` +
      (g.rows.map(r => `<tr>${rep.cols.map(c => `<td class="${c.k==="note"?"nt":""}">${e(cellVal(r,c.k))}</td>`).join("")}</tr>`).join("") || `<tr><td colspan="${rep.cols.length}">אין דיווחים</td></tr>`) +
      (tot ? `<tr class="tot">${tot.map(v => `<td>${e(v)}</td>`).join("")}</tr>` : "") + `</tbody></table>`;
  };
  let h = `<div class="ck-report" dir="rtl"><h1>${rep.title}</h1><div class="sub">${e(rep.month)} · ${e(rep.wpText)}</div>
    <div class="meta"><span>${e(metaText(rep))}</span><span>${madeOn()}</span></div>`;
  rep.groups.forEach(g => { if(g.workplace) h += `<h2>${e(g.workplace)}</h2>`; h += table(g); });
  if(!rep.groups.length) h += "<p>אין דיווחים לחודש ולמקומות שנבחרו.</p>";
  if(rep.o.summary){
    h += `<h2>סיכום</h2><table><thead><tr><th>מקום עבודה</th><th>ימי עבודה</th><th>סה״כ שעות</th><th>שעות (עשרוני)</th>${otCols(rep) ? "<th>מתוכן רגילות</th><th>מתוכן 125%</th><th>מתוכן 150%</th>" : ""}<th>ימי היעדרות</th></tr></thead><tbody>` +
      rep.summary.map(s => `<tr><td>${e(s.workplace)}</td><td>${s.days}</td><td>${fmtHM(s.totalMin)}</td><td>${fmtDec(s.totalMin)}</td>${otCols(rep) ? `<td>${otCell(s,"reg")}</td><td>${otCell(s,"h125")}</td><td>${otCell(s,"h150")}</td>` : ""}<td>${e(absSummary(s) || "—")}</td></tr>`).join("") +
      `<tr class="tot"><td>סה״כ</td><td>${rep.all.days}</td><td>${fmtHM(rep.all.totalMin)}</td><td>${fmtDec(rep.all.totalMin)}</td>${otCols(rep) ? `<td>${otCell(rep.all,"reg")}</td><td>${otCell(rep.all,"h125")}</td><td>${otCell(rep.all,"h150")}</td>` : ""}<td>${e(absSummary(rep.all) || "—")}</td></tr></tbody></table>` +
      (otCols(rep) ? `<p class="otnote">${OT_NOTE}</p>` : "") + xtraLines(rep).map(l => `<p class="otnote">${e(l)}</p>`).join("");
  }
  if(rep.o.sign) h += `<div class="sign"><div>${rep.o.sig && rep.o.sigData ? `<img src="${e(rep.o.sigData)}" alt="">` : ""}<div class="ln">חתימת העובד</div></div><div><div class="ln">חתימת הממונה</div></div></div>`;
  return h + "</div>";
}

/* טעינת ספריות רק כשצריך */
const LIBS = { docx: [["lib/docx.umd.js","docx"]],
  xlsx: [["lib/exceljs.min.js","ExcelJS"]],
  pdf: [["lib/html2canvas.min.js","html2canvas"],
        ["lib/jspdf.umd.min.js","jspdf"]] };
function needLib(fmt){
  return Promise.all(LIBS[fmt].map(([src, g]) => window[g] ? null : new Promise((res, rej) => {
    const s = document.createElement("script"); s.src = src;
    s.onload = () => res(); s.onerror = () => rej(new Error("טעינת ספריית הייצוא נכשלה. בדוק חיבור לאינטרנט.")); document.head.appendChild(s); })));
}
async function sigInfo(dataUrl){
  if(!dataUrl) return null;
  const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = dataUrl; }).catch(() => null);
  if(!img) return null;
  const h = 48, w = Math.round(img.width * h / img.height);
  const b64 = dataUrl.split(",")[1], bin = atob(b64), bytes = new Uint8Array(bin.length);
  for(let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return { bytes, b64, w, h };
}

async function makeDocx(rep){
  const D = window.docx, font = "Arial", NAVY = "1C2541", LINE = "C9D3E0";
  // בפסקה מימין לשמאל (bidirectional) וורד מפרש "LEFT" כ"תחילת השורה" = ימין
  const START = D.AlignmentType.LEFT, CENTER = D.AlignmentType.CENTER;
  const run = (t, o) => new D.TextRun({ text: String(t == null ? "" : t), rightToLeft: true, font, size: o.size || 20, bold: !!o.bold, color: o.color });
  const P = (t, o = {}) => new D.Paragraph({ bidirectional: true, alignment: o.align || START, spacing: { after: o.after == null ? 80 : o.after, before: o.before || 0 }, children: [run(t, o)] });
  const bd = { style: D.BorderStyle.SINGLE, size: 4, color: LINE }, borders = { top: bd, bottom: bd, left: bd, right: bd };
  const cell = (t, o = {}) => new D.TableCell({ borders, verticalAlign: D.VerticalAlign.CENTER,
    width: o.w ? { size: o.w, type: D.WidthType.PERCENTAGE } : undefined,
    shading: o.fill ? { fill: o.fill, type: D.ShadingType.CLEAR, color: "auto" } : undefined,
    margins: { top: 50, bottom: 50, left: 80, right: 80 },
    children: [P(t, { align: o.align || CENTER, after: 0, bold: o.bold, color: o.color, size: 18 })] });
  const table = (heads, rows, widths, tot) => new D.Table({ visuallyRightToLeft: true, width: { size: 100, type: D.WidthType.PERCENTAGE },
    rows: [ new D.TableRow({ tableHeader: true, children: heads.map((h,i) => cell(h, { fill: NAVY, color: "FFFFFF", bold: true, w: widths[i] })) }),
      ...rows.map((r, ri) => new D.TableRow({ cantSplit: true, children: r.map((v,i) => cell(v, { w: widths[i], fill: ri % 2 ? "F3F6FA" : undefined, align: heads[i] === "מיקום / הערה" ? START : CENTER })) })),
      ...(tot ? [new D.TableRow({ children: tot.map((v,i) => cell(v, { w: widths[i], fill: "E3EAF3", bold: true })) })] : []) ] });
  const sw = rep.cols.reduce((a,c) => a + c.w, 0), widths = rep.cols.map(c => Math.round(c.w / sw * 100));
  const ch = [
    P(rep.title, { align: CENTER, size: 36, bold: true, color: NAVY, after: 40 }),
    P(`${rep.month} · ${rep.wpText}`, { align: CENTER, size: 22, color: "444444", after: 200 }),
    P(`${metaText(rep)}          ${madeOn()}`, { after: 200 })
  ];
  rep.groups.forEach(g => {
    if(g.workplace) ch.push(P(g.workplace, { size: 26, bold: true, color: NAVY, before: 200 }));
    ch.push(table(rep.cols.map(c => c.h), g.rows.map(r => rep.cols.map(c => cellVal(r, c.k))), widths, totalCells(rep, g)));
  });
  if(!rep.groups.length) ch.push(P("אין דיווחים לחודש ולמקומות שנבחרו."));
  if(rep.o.summary){
    ch.push(P("סיכום", { size: 26, bold: true, color: NAVY, before: 300 }));
    const oc = otCols(rep), ot = s => oc ? [otCell(s,"reg"), otCell(s,"h125"), otCell(s,"h150")] : [];
    ch.push(table(["מקום עבודה","ימי עבודה","סה״כ שעות","שעות (עשרוני)", ...(oc ? ["מתוכן רגילות","מתוכן 125%","מתוכן 150%"] : []), "ימי היעדרות"],
      rep.summary.map(s => [s.workplace, String(s.days), fmtHM(s.totalMin), fmtDec(s.totalMin), ...ot(s), absSummary(s) || "—"]), oc ? [17,10,11,11,11,10,10,20] : [24,15,15,16,30],
      ["סה״כ", String(rep.all.days), fmtHM(rep.all.totalMin), fmtDec(rep.all.totalMin), ...ot(rep.all), absSummary(rep.all) || "—"]));
    if(oc) ch.push(P(OT_NOTE, { size: 18, before: 80 }));
    xtraLines(rep).forEach(l => ch.push(P(l, { size: 18, before: 40 })));
  }
  if(rep.o.sign){
    ch.push(P("", { after: 500 }));
    const sig = rep.o.sig ? await sigInfo(rep.o.sigData) : null;
    const kids = [run("חתימת העובד: ", {})];
    if(sig) kids.push(new D.ImageRun({ data: sig.bytes, transformation: { width: sig.w, height: sig.h } }));
    else kids.push(run("____________________", {}));
    kids.push(run("          חתימת הממונה: ____________________", {}));
    ch.push(new D.Paragraph({ bidirectional: true, alignment: START, children: kids }));
  }
  const doc = new D.Document({ creator: rep.o.name || "שעון נוכחות", title: `${rep.title} ${rep.month}`,
    styles: { default: { document: { run: { font, rightToLeft: true } } } },
    sections: [{ properties: { page: { size: { width: 11906, height: 16838 }, margin: { top: 900, bottom: 900, left: 900, right: 900 } } }, children: ch }] });
  return D.Packer.toBlob(doc);
}

async function makeXlsx(rep){
  const wb = new ExcelJS.Workbook(); wb.creator = rep.o.name || "שעון נוכחות";
  const NAVY = "FF1C2541", thin = { style: "thin", color: { argb: "FFC9D3E0" } }, box = { top: thin, bottom: thin, left: thin, right: thin };
  const fill = c => ({ type: "pattern", pattern: "solid", fgColor: { argb: c } });
  const setRow = (ws, ri, vals) => { const row = ws.getRow(ri); vals.forEach((v,i) => { row.getCell(i+1).value = v; }); return row; };
  const sig = rep.o.sign && rep.o.sig ? await sigInfo(rep.o.sigData) : null;
  const sheets = rep.o.grouping === "byWp" && rep.groups.length ? rep.groups : [rep.groups[0] || { workplace: null, rows: [], totalMin: 0, days: 0 }];
  sheets.forEach(g => {
    const name = (g.workplace || "נוכחות").replace(/[\\/*?:\[\]]/g, "").slice(0,31) || "נוכחות";
    const ws = wb.addWorksheet(name, { views: [{ rightToLeft: true, state: "frozen", ySplit: 4 }],
      pageSetup: { paperSize: 9, orientation: "portrait", fitToPage: true, fitToWidth: 1, fitToHeight: 0 } });
    const n = rep.cols.length;
    ws.columns = rep.cols.map(c => ({ width: c.k === "note" ? 34 : c.w + 2 }));
    ws.mergeCells(1,1,1,n); const t = ws.getCell(1,1); t.value = `${rep.title} · ${rep.month}`; t.font = { bold: true, size: 16, color: { argb: NAVY } }; t.alignment = { horizontal: "center" };
    ws.mergeCells(2,1,2,n); const s2 = ws.getCell(2,1); s2.value = `${metaText(rep)} · ${g.workplace || rep.wpText}`; s2.alignment = { horizontal: "center" }; s2.font = { color: { argb: "FF444444" } };
    const hr = setRow(ws, 4, rep.cols.map(c => c.h)); hr.height = 22;
    hr.eachCell(c => { c.font = { bold: true, color: { argb: "FFFFFFFF" } }; c.fill = fill(NAVY); c.alignment = { horizontal: "center", vertical: "middle" }; c.border = box; });
    let ri = 5;
    g.rows.forEach(r => {
      const row = setRow(ws, ri, rep.cols.map(c => c.k === "hours" ? (r.absence || r.out === "—" ? null : hrsNum(r.minutes))
        : OTK[c.k] ? (r.absence || r.out === "—" || (c.k !== "reg" && !r[c.k]) ? null : hrsNum(r[c.k])) : r[c.k]));
      rep.cols.forEach((c, ci) => { const x = row.getCell(ci+1); x.border = box;
        x.alignment = { horizontal: c.k === "note" ? "right" : "center", vertical: "middle", wrapText: c.k === "note", readingOrder: "rtl" };
        if(c.k === "hours" || OTK[c.k]) x.numFmt = "0.00"; if((ri-5) % 2) x.fill = fill("FFF3F6FA"); });
      ri++;
    });
    const hi = rep.cols.findIndex(c => c.k === "hours"), tr = ws.getRow(ri);
    tr.getCell(1).value = "סה״כ"; if(n > 1) tr.getCell(2).value = `${g.days} ימים`;
    if(hi >= 0){ const L = ws.getColumn(hi+1).letter; tr.getCell(hi+1).value = g.rows.length ? { formula: `SUM(${L}5:${L}${ri-1})`, result: hrsNum(g.totalMin) } : 0; tr.getCell(hi+1).numFmt = "0.00"; }
    rep.cols.forEach((c, ci) => { if(!OTK[c.k]) return; const L = ws.getColumn(ci+1).letter, v = { reg: g.reg, o125: g.h125, o150: g.h150 }[c.k];
      tr.getCell(ci+1).value = g.rows.length ? { formula: `SUM(${L}5:${L}${ri-1})`, result: hrsNum(v) } : 0; tr.getCell(ci+1).numFmt = "0.00"; });
    for(let i = 1; i <= n; i++){ const c = tr.getCell(i); c.font = { bold: true }; c.border = box; c.alignment = { horizontal: "center" }; c.fill = fill("FFE3EAF3"); }
    if(rep.o.sign){
      ws.getCell(ri+3, 1).value = "חתימת העובד:"; ws.getCell(ri+3, Math.max(3, n-1)).value = "חתימת הממונה: ______________";
      if(sig){ const id = wb.addImage({ base64: sig.b64, extension: "png" }); ws.addImage(id, { tl: { col: 1, row: ri+1.6 }, ext: { width: sig.w, height: sig.h } }); }
      else ws.getCell(ri+3, 2).value = "______________";
    }
  });
  if(rep.o.summary){
    const ws = wb.addWorksheet("סיכום", { views: [{ rightToLeft: true }] });
    const oc = otCols(rep), NC = oc ? 8 : 5;
    ws.columns = oc ? [{ width: 18 }, { width: 12 }, { width: 14 }, { width: 14 }, { width: 14 }, { width: 13 }, { width: 13 }, { width: 26 }] : [{ width: 18 }, { width: 12 }, { width: 14 }, { width: 14 }, { width: 26 }];
    ws.mergeCells(oc ? "A1:H1" : "A1:E1"); const t = ws.getCell("A1"); t.value = `סיכום · ${rep.month}`; t.font = { bold: true, size: 15, color: { argb: NAVY } }; t.alignment = { horizontal: "center" };
    const h = setRow(ws, 3, ["מקום עבודה","ימי עבודה","סה״כ שעות","שעות (עשרוני)", ...(oc ? ["מתוכן רגילות","מתוכן 125%","מתוכן 150%"] : []), "ימי היעדרות"]);
    h.eachCell(c => { c.font = { bold: true, color: { argb: "FFFFFFFF" } }; c.fill = fill(NAVY); c.alignment = { horizontal: "center" }; c.border = box; });
    let r = 4;
    [...rep.summary, { ...rep.all, workplace: "סה״כ", tot: true }].forEach(s => {
      const row = setRow(ws, r++, [s.workplace, s.days, fmtHM(s.totalMin), hrsNum(s.totalMin), ...(oc ? [otCell(s,"reg"), otCell(s,"h125"), otCell(s,"h150")] : []), absSummary(s) || "—"]);
      for(let i = 1; i <= NC; i++){ const c = row.getCell(i); c.border = box; c.alignment = { horizontal: "center" }; if(s.tot){ c.font = { bold: true }; c.fill = fill("FFE3EAF3"); } }
      row.getCell(4).numFmt = "0.00";
    });
    [...(oc ? [OT_NOTE] : []), ...xtraLines(rep)].forEach((l, i) => { const nr = ws.getRow(r + 1 + i).getCell(1); nr.value = l; nr.font = { italic: true, color: { argb: "FF555555" } }; });
  }
  const buf = await wb.xlsx.writeBuffer();
  return new Blob([buf], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
}

async function makePdf(rep){ return htmlPdf(reportHTML(rep)); }
async function htmlPdf(html){
  await needLib("pdf");
  // הדו"ח מצויר לתמונה ומחולק לעמודי A4 – בלי לחתוך שורה באמצע.
  // הוא מונח בפינה העליונה של הדף (מאחורי התוכן) ולא מחוץ למסך, אחרת הצילום יוצא ריק.
  const host = document.createElement("div");
  host.style.cssText = "position:absolute;left:0;top:0;width:820px;z-index:-1;background:#fff;pointer-events:none";
  host.innerHTML = html; document.body.appendChild(host);
  const el = host.firstElementChild;
  try{
    if(document.fonts && document.fonts.ready) await document.fonts.ready;
    const scale = 2, top0 = el.getBoundingClientRect().top;
    const canvas = await html2canvas(el, { scale, backgroundColor: "#ffffff", useCORS: true, logging: false,
      scrollX: 0, scrollY: -window.scrollY, windowWidth: 900, windowHeight: Math.max(1200, el.scrollHeight + 40) });
    // נקודות שבהן מותר לשבור עמוד: סוף כל שורה / כותרת / שורת חתימה
    const breaks = [...el.querySelectorAll("tr, h1, h2, .meta, .sign, p")].map(n => Math.round((n.getBoundingClientRect().bottom - top0) * scale)).sort((a, b) => a - b);
    const { jsPDF } = window.jspdf;
    const pdf = new jsPDF({ unit: "mm", format: "a4", orientation: "portrait" });
    const M = 8, pw = 210 - 2 * M, ph = 297 - 2 * M, pagePx = Math.floor(canvas.width * ph / pw);
    let y = 0, first = true;
    while(y < canvas.height - 2){
      let end = Math.min(canvas.height, y + pagePx);
      if(end < canvas.height){ const ok = breaks.filter(b => b > y + 40 && b <= end); if(ok.length) end = ok[ok.length - 1]; }
      const part = document.createElement("canvas"); part.width = canvas.width; part.height = end - y;
      const cx = part.getContext("2d"); cx.fillStyle = "#fff"; cx.fillRect(0, 0, part.width, part.height);
      cx.drawImage(canvas, 0, y, canvas.width, end - y, 0, 0, canvas.width, end - y);
      if(!first) pdf.addPage(); first = false;
      pdf.addImage(part.toDataURL("image/jpeg", 0.95), "JPEG", M, M, pw, (end - y) * pw / canvas.width);
      y = end;
    }
    return pdf.output("blob");
  } finally { host.remove(); }
}

const MIME = { docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", pdf: "application/pdf" };
async function generate(){
  const o = opts();
  if(!o.month) throw new Error("יש לבחור חודש");
  if(!o.workplaces.length) throw new Error("יש לבחור לפחות מקום עבודה אחד");
  await needLib(o.fmt);
  const {from,to} = range(o.month), rep = buildReport(o, await db.list(from,to));
  const blob = o.fmt === "docx" ? await makeDocx(rep) : o.fmt === "xlsx" ? await makeXlsx(rep) : await makePdf(rep);
  return new File([blob], `${fileBase(rep)}.${o.fmt}`, { type: MIME[o.fmt] });
}
function download(f){ const a = document.createElement("a"); a.href = URL.createObjectURL(f); a.download = f.name;
  document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); }
$("#ckMake").onclick = async () => {
  const b = $("#ckMake"); b.disabled = true; setStatus("#ckRepStatus","מכין את הקובץ…");
  try{ const f = await generate(); download(f); setStatus("#ckRepStatus", `הקובץ "${f.name}" ירד.`, "ok"); }
  catch(err){ setStatus("#ckRepStatus", err.message || String(err), "err"); }
  b.disabled = false;
};
$("#ckDrive").onclick = async () => {
  const b = $("#ckDrive");
  if(!(typeof driveOn === "function" && driveOn())) return setStatus("#ckRepStatus","ההתחברות ל-Google לא נטענה. רענן ונסה שוב.","err");
  let tokenP; try{ tokenP = driveToken(); }catch(_){ return setStatus("#ckRepStatus","ההתחברות ל-Google לא נטענה. רענן ונסה שוב.","err"); }
  tokenP.catch(() => {});
  b.disabled = true; setStatus("#ckRepStatus","מכין את הקובץ…");
  try{
    const f = await generate();
    setStatus("#ckRepStatus","מתחבר ל-Google Drive…"); await tokenP;
    setStatus("#ckRepStatus","מעלה לדרייב…");
    let r; try{ r = await driveUpload(f, "clock"); }catch(err){ if(err && err.code === "auth"){ await driveToken(); r = await driveUpload(f, "clock"); } else throw err; }
    const folder = `${DRIVE_ROOT} / ${driveFolderName("clock")}`;
    $("#ckRepStatus").className = "status ok";
    $("#ckRepStatus").innerHTML = `נשמר בדרייב, בתיקייה ${e(folder)}. ` + (r && r.webViewLink ? `<a href="${e(r.webViewLink)}" target="_blank" rel="noopener">פתח בדרייב</a>` : "");
  }catch(err){
    const t = (err && (err.type || err.error)) || "";
    setStatus("#ckRepStatus", /popup_closed|access_denied|popup_failed/.test(t) ? "ההתחברות ל-Google בוטלה. לחץ שוב כדי לנסות." : (err && err.message && !/^drive /.test(err.message) ? err.message : "השמירה בדרייב נכשלה. נסה שוב בעוד רגע."), "err");
  }finally{ b.disabled = false; }
};
if(navigator.canShare) $("#ckShare").hidden = false;
$("#ckShare").onclick = async () => {
  setStatus("#ckRepStatus","מכין את הקובץ…");
  try{ const f = await generate();
    if(navigator.canShare && navigator.canShare({ files: [f] })){
      try{ await shareFileRobust(f, "clock"); setStatus("#ckRepStatus",""); }
      catch(e){ openFileFallback(f, "clock"); setStatus("#ckRepStatus","הדפדפן הזה לא מאפשר לשתף את הקובץ ישירות, אז הוא ירד לטלפון. בהודעה שקופצת לוחצים \"פתח\", ומשם משתפים.","err"); }
    }
    else { download(f); setStatus("#ckRepStatus","הטלפון לא מאפשר לשתף את סוג הקובץ הזה, אז הוא ירד למכשיר.","ok"); }
  }catch(err){ if(!err || err.name !== "AbortError") setStatus("#ckRepStatus", err.message || String(err), "err"); else setStatus("#ckRepStatus",""); }
};
let pvT;
function renderPreview(){
  if(!$("#ckPrevBox").open) return;
  clearTimeout(pvT); pvT = setTimeout(async () => {
    const o = opts(); if(!o.month) return; const {from,to} = range(o.month);
    try{ $("#ckPreview").innerHTML = reportHTML(buildReport(o, await db.list(from,to))); }catch(err){ $("#ckPreview").textContent = errMsg(err); }
  }, 150);
}
$("#ckReport").addEventListener("change", renderPreview);
$("#ckPrevBox").addEventListener("toggle", renderPreview);

/* ---------- מקומות העבודה שלי ---------- */
const PLACES_FILE = () => P("clock/settings.json");
let placesFor = null;   // לאיזה משתמש כבר נטענו ההגדרות
function setPlaces(list){
  WORKPLACES = list.filter(w => w && w.name).map((w,i) => ({ name: String(w.name).trim(), color: w.color || PALETTE[i % PALETTE.length] }));
  try{ localStorage.setItem("ck_wps", JSON.stringify(WORKPLACES)); }catch(_){}
}
async function pushPlaces(){
  if(!cloudReady()) return;
  const blob = new Blob([JSON.stringify({ workplaces: WORKPLACES })], { type: "application/json" });
  const { error } = await cloud.sb.storage.from(BUCKET).upload(PLACES_FILE(), blob, { upsert: true, contentType: "application/json" });
  if(error) throw error;
}
async function derivePlaces(){   // משתמש ותיק בלי הגדרות: לוקחים את המקומות מהדיווחים הקיימים
  let names = [];
  if(cloudReady()){ const { data } = await cloud.sb.from(TBL).select("workplace").limit(2000); names = (data || []).map(x => x.workplace); }
  else names = local.all().map(x => x.workplace);
  const cnt = {}; names.filter(Boolean).forEach(n => cnt[n] = (cnt[n] || 0) + 1);
  return Object.keys(cnt).sort((a,b) => cnt[b] - cnt[a]).map(name => ({ name }));
}
/* דיווחים שהשם שלהם שונה רק בגרשיים/נקודות (למשל שפ"ח מול שפ''ח) מאוחדים לשם שבהגדרות */
let unifiedFor = null;
async function unifyNames(){
  const who = cloudReady() ? cloud.user.id : "local";
  if(unifiedFor === who || !WORKPLACES.length) return; unifiedFor = who;
  try{
    let names;
    if(cloudReady()){ const { data, error } = await tmo(cloud.sb.from(TBL).select("workplace").limit(5000)); if(error) throw error; names = (data || []).map(x => x.workplace); }
    else names = local.all().map(x => x.workplace);
    if(cloudReady()){ await tmo(cloud.sb.from(TBL).update({ absence: "חופש" }).eq("absence", "חופשה")); }
    else local.save(local.all().map(x => x.absence === "חופשה" ? { ...x, absence: "חופש" } : x));
    for(const n of [...new Set(names)]){
      const c = canonWp(n); if(c === n) continue;
      if(cloudReady()){ const { error } = await tmo(cloud.sb.from(TBL).update({ workplace: c }).eq("workplace", n)); if(error) throw error; }
      else local.save(local.all().map(x => x.workplace === n ? { ...x, workplace: c } : x));
    }
  }catch(_){ unifiedFor = null; }
}
async function loadPlaces(){
  const who = cloudReady() ? cloud.user.id : "local";
  if(placesFor === who) return; placesFor = who;
  try{
    if(cloudReady()){
      const { data } = await cloud.sb.storage.from(BUCKET).download(PLACES_FILE());
      const mine = localStorage.getItem("ck_wps_owner") === who;
      if(data){
        const j = JSON.parse(await data.text()), cloudList = j.workplaces || [];
        // פעם ראשונה במכשיר הזה: מצרפים מקומות שהוגדרו בו לפני הסנכרון
        const extra = mine ? [] : WORKPLACES.filter(w => !cloudList.some(c => c.name === w.name));
        setPlaces([...cloudList, ...extra]); if(extra.length) await pushPlaces();
        try{ localStorage.setItem("ck_wps_owner", who); }catch(_){}
        return;
      }
      if(WORKPLACES.length){ await pushPlaces(); try{ localStorage.setItem("ck_wps_owner", who); }catch(_){} return; }
    }
    if(!WORKPLACES.length){ const d = await derivePlaces(); if(d.length){ setPlaces(d); await pushPlaces(); } }
    if(cloudReady()) try{ localStorage.setItem("ck_wps_owner", who); }catch(_){}
  }catch(_){ /* נשארים עם מה שיש במכשיר */ }
}
function renderPlaces(){
  const box = $("#ckPlaceList");
  box.innerHTML = WORKPLACES.length ? WORKPLACES.map((w,i) => `<div class="ck-place">
      <button type="button" class="ck-color" style="background:${w.color}" data-i="${i}" aria-label="החלפת צבע"></button>
      <input type="text" value="${e(w.name)}" data-i="${i}" aria-label="שם מקום העבודה">
      <button type="button" class="x" data-del="${i}" aria-label="מחיקת ${e(w.name)}">✕</button></div>`).join("")
    : '<div class="empty">עדיין אין מקומות עבודה. הוסיפו את הראשון כאן למטה.</div>';
}
async function placesChanged(msg){
  try{ await pushPlaces(); setStatus("#ckPlaceStatus", msg, "ok"); }
  catch(err){ setStatus("#ckPlaceStatus", "נשמר במכשיר, אבל השמירה בענן נכשלה.", "err"); }
  renderPlaces(); renderChips(); renderStatus(); buildRepWps(); if(document.body.dataset.mode === "clock") loadMonth();
}
$("#ckPlaceAdd").onclick = () => {
  const name = $("#ckPlaceNew").value.trim();
  if(!name) return setStatus("#ckPlaceStatus", "כתבו שם למקום העבודה.", "err");
  if(WORKPLACES.some(w => wpKey(w.name) === wpKey(name))) return setStatus("#ckPlaceStatus", "המקום הזה כבר ברשימה.", "err");
  setPlaces([...WORKPLACES, { name, color: PALETTE[WORKPLACES.length % PALETTE.length] }]);
  if(!st.wp){ st.wp = name; try{ localStorage.setItem("ck_wp", name); }catch(_){} }
  $("#ckPlaceNew").value = ""; placesChanged(`"${name}" נוסף.`);
};
$("#ckPlaceNew").addEventListener("keydown", ev => { if(ev.key === "Enter"){ ev.preventDefault(); $("#ckPlaceAdd").click(); } });
$("#ckPlaceList").addEventListener("click", async ev => {
  const c = ev.target.closest(".ck-color");
  if(c){ const w = WORKPLACES[+c.dataset.i], k = PALETTE.indexOf(w.color); w.color = PALETTE[(k + 1) % PALETTE.length]; setPlaces(WORKPLACES); placesChanged("הצבע עודכן."); return; }
  const d = ev.target.closest("[data-del]");
  if(d){ const w = WORKPLACES[+d.dataset.del];
    if(!await askConfirm(`להסיר את "${w.name}" מהרשימה?\nהדיווחים הקיימים לא יימחקו.`)) return;
    setPlaces(WORKPLACES.filter((_,i) => i !== +d.dataset.del)); placesChanged(`"${w.name}" הוסר מהרשימה.`); }
});
$("#ckPlaceList").addEventListener("change", async ev => {
  const inp = ev.target.closest("input[data-i]"); if(!inp) return;
  const w = WORKPLACES[+inp.dataset.i], old = w.name, name = inp.value.trim();
  if(!name || name === old){ inp.value = old; return; }
  if(WORKPLACES.some(x => x.name === name)){ inp.value = old; return setStatus("#ckPlaceStatus", "כבר יש מקום בשם הזה.", "err"); }
  w.name = name; setPlaces(WORKPLACES);
  if(st.wp === old){ st.wp = name; try{ localStorage.setItem("ck_wp", name); }catch(_){} }
  try{   // שינוי שם מעדכן גם את הדיווחים הקיימים
    if(cloudReady()){ const { error } = await cloud.sb.from(TBL).update({ workplace: name }).eq("workplace", old); if(error) throw error; }
    else local.save(local.all().map(x => x.workplace === old ? { ...x, workplace: name } : x));
    if(st.open && st.open.workplace === old) st.open.workplace = name;
  }catch(err){ setStatus("#ckPlaceStatus", errMsg(err), "err"); }
  placesChanged(`השם עודכן ל"${name}", כולל בדיווחים הקיימים.`);
});
function goPlaces(){
  setMode("clock");
  setTimeout(() => { $("#ckPlaces").scrollIntoView({ behavior: "smooth", block: "start" }); $("#ckPlaceNew").focus({ preventScroll: true }); }, 150);
}

/* תיבות הסימון של הדו"ח: המקומות שלי + מקומות שמופיעים בדיווחי החודש */
const repOff = new Set();
async function buildRepWps(){
  const box = $("#ckRepWps");
  box.querySelectorAll("input").forEach(i => { if(i.checked) repOff.delete(i.value); else repOff.add(i.value); });
  const names = WORKPLACES.map(w => w.name), m = $("#ckRepMonth").value;
  if(m){ try{ const { from, to } = range(m); (await db.list(from, to)).forEach(x => { const c = canonWp(x.workplace); if(c && !names.includes(c)) names.push(c); }); }catch(_){} }
  box.innerHTML = names.length ? names.map(n => `<label><input type="checkbox" value="${e(n)}" ${repOff.has(n) ? "" : "checked"}> ${e(n)}</label>`).join("")
    : '<span class="hint" style="margin:0">אין עדיין מקומות עבודה.</span>';
}
$("#ckRepMonth").addEventListener("change", async () => { await buildRepWps(); renderPreview(); });

/* ---------- כרטיס נוכחות: מקור השעות (שעון הנוכחות / אקסל / ידני) ---------- */
const SRC_LBL = { clock: "השעון שלי", excel: "אקסל" };
function showSrc(v){
  S.hrsSrc = v;
  const r = document.querySelector(`input[name="hrsSrc"][value="${v}"]`); if(r) r.checked = true;
  $("#srcClock").hidden = v !== "clock"; $("#srcExcel").hidden = v !== "excel"; $("#srcManual").hidden = v !== "manual";
}
function workMonth(){ return `${calY}-${p2(calM)}`; }
async function loadFromClock(){
  const m = $("#srcMonth").value; if(!m) return setStatus("#s3status", "בחר חודש.", "err");
  setStatus("#s3status", "טוען משעון הנוכחות…");
  let list;
  try{ const { from, to } = range(m); list = await db.list(from, to); }catch(err){ return setStatus("#s3status", errMsg(err), "err"); }
  // רק הדיווחים של מקום העבודה שהכרטיס שייך אליו (למשל שפ"ח) – לא ימים במקומות אחרים
  const wp = $("#srcWp").value; if(wp) list = list.filter(x => canonWp(x.workplace) === wp);
  const map = {};
  list.forEach(x => {
    if(x.absence){   // יום היעדרות: יום בלי שעות, וסוג ההיעדרות בהערה (מחלה / חופשה מזוהים אוטומטית)
      const p = map[x.work_date] || (map[x.work_date] = { in: "", out: "", notes: [], zero: false });
      const n = x.absence === "אחר" ? (x.note || "אחר") : normAbs(x.absence); if(!p.notes.includes(n)) p.notes.unshift(n);
      if(!p.in && !p.out) p.zero = true;
      return;
    }
    const tin = t5(x.time_in), tout = t5(x.time_out); if(!tin && !tout) return;
    const p = map[x.work_date] || (map[x.work_date] = { in: "", out: "", notes: [], zero: false });
    p.zero = false;
    if(tin && (!p.in || tin < p.in)) p.in = tin;
    if(tout && (!p.out || tout > p.out)) p.out = tout;
    const n = (x.note || "").trim(); if(n && !p.notes.includes(n)) p.notes.push(n);   // רק ההערה, בלי שם מקום העבודה
  });
  S.excel = map;
  const n = Object.keys(map).length;
  setStatus("#s3status", n ? `נטענו ${n} ימים של ${wp || "כל המקומות"} משעון הנוכחות (${mLabel(m)}).` : `אין דיווחים של ${wp || "כל המקומות"} בשעון הנוכחות ב${mLabel(m)}.`, n ? "ok" : "err");
  if(!S.clock.length){ calY = +m.slice(0,4); calM = +m.slice(5,7); }
  refreshFromExcel(); autoMonth(); renderCal(); renderRows(); renderCheck(); markDone();
}
document.querySelectorAll('input[name="hrsSrc"]').forEach(r => r.addEventListener("change", () => {
  showSrc(r.value); store.set("att_hrs_src", r.value, true);
  if(r.value === "clock") loadFromClock();
  if(r.value === "manual"){ S.excel = {}; refreshFromExcel(); renderCal(); renderRows(); renderCheck(); markDone();
    setStatus("#s3status", "השעות שנלקחו אוטומטית נוקו. השעות שהזנת ידנית נשארו.", "ok"); }
  if(r.value === "excel") setStatus("#s3status", "");
}));
function fillSrcWp(){
  const sel = $("#srcWp"), keep = sel.value || store.get("att_card_wp") || "";
  sel.innerHTML = WORKPLACES.map(w => `<option>${e(w.name)}</option>`).join("") + '<option value="">כל המקומות</option>';
  sel.value = WORKPLACES.some(w => w.name === keep) || keep === "" && store.get("att_card_wp") === "" ? keep : (WORKPLACES[0] ? WORKPLACES[0].name : "");
}
$("#srcWp").addEventListener("change", () => { store.set("att_card_wp", $("#srcWp").value, true); loadFromClock(); });
$("#srcClockLoad").onclick = loadFromClock;
$("#srcMonth").addEventListener("change", loadFromClock);
$("#srcMonth").value = workMonth();
showSrc("clock");   // השעות להשלמה: רק משעון הנוכחות של האפליקציה
/* ---------- דוח גפ"ן: השורות משעון הנוכחות ---------- */
function fillGWp(){
  const sel = $("#gSrcWp"), keep = sel.value || store.get("att_gefen_wp") || (WORKPLACES.find(w => /גפ/.test(w.name)) || {}).name || "";
  sel.innerHTML = WORKPLACES.map(w => `<option>${e(w.name)}</option>`).join("");
  if(WORKPLACES.some(w => w.name === keep)) sel.value = keep;
}
async function loadGefenFromClock(){
  const m = $("#gSrcMonth").value, wp = $("#gSrcWp").value;
  if(!m) return setStatus("#gStatus", "בחר חודש.", "err");
  if(!wp) return setStatus("#gStatus", "אין מקום עבודה. מוסיפים מקומות עבודה במסך השעון.", "err");
  setStatus("#gStatus", "טוען משעון הנוכחות…");
  let list;
  try{ const { from, to } = range(m); list = await db.list(from, to); }catch(err){ return setStatus("#gStatus", errMsg(err), "err"); }
  list = list.filter(x => canonWp(x.workplace) === wp && !x.absence && (x.time_in || x.time_out));
  G.rows = list.map(x => ({ date: x.work_date, in: t5(x.time_in), out: t5(x.time_out), brk: 0 })).sort((a,b) => (a.date + a.in).localeCompare(b.date + b.in));
  G.monthAuto = true; gAutoMonth(); if(!G.rows.length) $("#gMonth").value = mLabel(m); renderG();
  const open = G.rows.filter(r => !r.in || !r.out).length;
  setStatus("#gStatus", G.rows.length ? `נטענו ${G.rows.length} דיווחים של ${wp} (${mLabel(m)}), סה"כ ${fmtHM(G.rows.reduce((a,r) => a + minutesOf({ time_in: r.in, time_out: r.out }), 0))} שעות.` + (open ? ` ב-${open} מהם חסרה שעה.` : "")
    : `אין דיווחים של ${wp} בשעון הנוכחות ב${mLabel(m)}.`, G.rows.length && !open ? "ok" : "err");
}
$("#gSrcLoad").onclick = loadGefenFromClock;
$("#gSrcMonth").addEventListener("change", loadGefenFromClock);
$("#gSrcWp").addEventListener("change", () => { store.set("att_gefen_wp", $("#gSrcWp").value, true); loadGefenFromClock(); });
$("#gSrcMonth").value = workMonth();
window.CKW = {
  // כשנכנסים לטופס: רשימת מקומות העבודה מתעדכנת, ואם הטופס ריק – נטען מהשעון
  enter(m){
    if(m === "work"){ fillSrcWp(); if(S.clock.length) loadFromClock(); }
    if(m === "gefen"){ fillGWp(); if(!G.rows.length) loadGefenFromClock(); }
  },
  srcText(){ return S.hrsSrc === "clock" ? `בשעון הנוכחות שלך באפליקציה (${$("#srcWp").value || "כל המקומות"})` : S.hrsSrc === "excel" ? "בקובץ האקסל" : "בשעות שהזנת"; },
  afterClockFile(){ $("#srcMonth").value = workMonth(); if(S.hrsSrc === "clock") loadFromClock(); },
  excelLoaded(){},
  label(){ return SRC_LBL[S.hrsSrc] || "אקסל"; }
};

/* ---------- אתחול ---------- */
(function initReport(){
  const n = new Date(), d = n.getDate() <= 5 ? new Date(n.getFullYear(), n.getMonth()-1, 1) : n;
  $("#ckRepMonth").value = `${d.getFullYear()}-${p2(d.getMonth()+1)}`;
  const f = localStorage.getItem("ck_fmt"); if(f){ const r = document.querySelector(`input[name="ckFmt"][value="${f}"]`); if(r) r.checked = true; }
  document.querySelectorAll('input[name="ckFmt"]').forEach(r => r.addEventListener("change", () => { try{ localStorage.setItem("ck_fmt", r.value); }catch(_){} }));
})();
/* דיווחים שנשמרו במכשיר בלבד (לפני ההתחברות / לפני התיקון) עולים לחשבון */
async function migrateLocal(){
  if(!cloudReady()) return 0;
  const loc = local.all(); if(!loc.length) return 0;
  const dates = loc.map(x => x.work_date).sort();
  const { data: have, error } = await cloud.sb.from(TBL).select("work_date,time_in,workplace").gte("work_date", dates[0]).lte("work_date", dates[dates.length-1]);
  if(error) throw error;
  const key = x => x.work_date + "|" + t5(x.time_in) + "|" + x.workplace;
  const seen = new Set((have || []).map(key));
  const rows = loc.filter(x => !seen.has(key(x))).map(x => ({ work_date: x.work_date, workplace: x.workplace, time_in: x.time_in ? t5(x.time_in) : null, time_out: x.time_out ? t5(x.time_out) : null, note: x.note || null, ...(x.absence ? { absence: x.absence } : {}) }));
  if(rows.length){ const { error: e2 } = await cloud.sb.from(TBL).insert(rows); if(e2) throw e2; }
  local.save([]);
  return rows.length;
}
async function doRefresh(){
  const t = isoDate(new Date());
  if(cloudReady() && navigator.onLine){
    const n = await flushOutbox(); if(n) statusAll(n === 1 ? "✓ ההחתמה שנרשמה בלי חיבור עלתה לענן." : `✓ ${n} החתמות שנרשמו בלי חיבור עלו לענן.`, "ok");
  }
  // 1) מצב השעון ורשימת היום – בבת אחת, ומיד למסך
  if(OB.get().length && cloudReady()){ st.open = cachedOpen(); st.today = offlineToday(t); }
  else {
    const [o, l] = await Promise.allSettled([db.open(), db.list(t, t)]);
    if(o.status === "fulfilled"){ st.open = o.value; if(cloudReady()) cacheOpen(); }
    else if(cloudReady() && isNetErr(o.reason)) st.open = cachedOpen();
    else { st.open = null; setStatus("#ckTodayStatus", errMsg(o.reason), "err"); }
    if(l.status === "fulfilled"){ st.today = l.value; if(cloudReady()) try{ localStorage.setItem("ck_today", JSON.stringify({ date: t, list: st.today })); localStorage.setItem("ck_cache_owner", cloud.user.id); }catch(_){} }
    else st.today = offlineToday(t);
  }
  renderChips(); renderStatus(); renderToday(); pendingNote();
  if(typeof renderDash === "function") renderDash();
  // 2) כל השאר ברקע
  if(cloudReady() && navigator.onLine){
    try{ const m = await migrateLocal(); if(m){ statusAll(`${m} דיווחים מהמכשיר הזה הועלו לחשבון.`, "ok"); again = true; } }
    catch(err){ if(!isNetErr(err)) statusAll(errMsg(err), "err"); }
  }
  await loadPlaces(); renderChips(); renderPlaces(); fillSrcWp();
  if(navigator.onLine) await unifyNames();
  buildRepWps();
  await loadStats();
  if(document.body.dataset.mode === "clock"){ try{ await loadMonth(); }catch(_){} renderPreview(); }
}
/* נתוני החודש הנוכחי ללוח הבקרה */
async function loadStats(){
  try{ const { from, to } = range(isoDate(new Date()).slice(0,7)); const s = summarize(await db.list(from, to));
    window.CK.stats = { total: s.total, days: s.days, abs: s.abs }; if(typeof renderDash === "function") renderDash(); }catch(_){}
}
/* בדיקה קלה של מצב השעון בלבד – לסנכרון מהיר בין מכשירים */
async function quickSync(){
  if(refreshing || busy || !cloudReady() || !navigator.onLine || OB.get().length || document.visibilityState !== "visible") return;
  const t = isoDate(new Date());
  try{
    const [o, l] = await Promise.all([db.open(), db.list(t, t)]);
    const changed = JSON.stringify([o && o.id, o && o.workplace, l.map(x => x.id + x.time_out + x.workplace + x.note)]) !==
                    JSON.stringify([st.open && st.open.id, st.open && st.open.workplace, (st.today || []).map(x => x.id + x.time_out + x.workplace + x.note)]);
    if(!changed) return;
    st.open = o; st.today = l; cacheOpen();
    try{ localStorage.setItem("ck_today", JSON.stringify({ date: t, list: l })); }catch(_){}
    renderStatus(); renderToday(); if(typeof renderDash === "function") renderDash();
    if(document.body.dataset.mode === "clock") loadMonth();
  }catch(_){}
}
setInterval(quickSync, 15000);
let refreshing = null, again = false;
function refresh(){
  if(refreshing){ again = true; return refreshing; }
  refreshing = (async () => { try{ do{ again = false; await doRefresh(); } while(again); } finally { refreshing = null; } })();
  return refreshing;
}
window.addEventListener("online", () => refresh());
window.addEventListener("offline", () => statusAll("אין חיבור לאינטרנט – אפשר להחתים כרגיל, וההחתמות יעלו לענן אחר כך.", ""));

/* ---------- קיצורי דרך: ?ck=in / ?ck=out / ?ck=toggle ---------- */
async function shortcutAction(){
  const a = new URLSearchParams(location.search).get("ck"); if(!a) return;
  try{ history.replaceState(null, "", location.pathname + location.hash); }catch(_){}
  setMode("dash"); window.scrollTo({ top: 0 });
  const usesCloud = (() => { try{ return cloudOn(); }catch(_){ return false; } })();
  for(let i = 0; i < 60 && usesCloud && !cloudReady(); i++) await new Promise(r => setTimeout(r, 100));
  if(usesCloud && !cloudReady()) return statusAll("צריך להתחבר לחשבון לפני ההחתמה.", "err");
  await refresh();
  const on = !!(st.open && st.open.work_date === isoDate(new Date()));
  if(a === "in" && on) return statusAll(`כבר בעבודה ב${st.open.workplace} מאז ${t5(st.open.time_in)}.`, "ok");
  if(a === "out" && !on) return statusAll("אין כניסה פתוחה היום.", "err");
  await clockToggle(VIEWS[1]);
}
setInterval(tick, 1000);
document.addEventListener("visibilitychange", () => { if(document.visibilityState === "visible" && ["clock","dash"].includes(document.body.dataset.mode)) refresh(); });
window.addEventListener("focus", () => quickSync());

window.CK = {
  refresh, enter: refresh, buildReport, reportHTML, makeDocx, makeXlsx, htmlPdf, needLib, db, st, get WORKPLACES(){ return WORKPLACES; }, setPlaces,
  dashActs(acts){ const o = st.open; if(!o || o.work_date === isoDate(new Date())) return;
    const today = o.work_date === isoDate(new Date());
    acts.unshift({ text: today ? `שעון נוכחות – בעבודה ב${o.workplace}` : "שעון נוכחות – דיווח פתוח מיום קודם",
      time: today ? `מאז ${t5(o.time_in)}` : `${heDate(o.work_date)} · חסרה שעת יציאה`, dot: "warn", go: () => setMode("clock") }); }
};
renderChips();
(function instantStart(){   // מציגים מיד את המצב האחרון שנשמר במכשיר, ומעדכנים מהענן ברקע
  try{
    const owner = localStorage.getItem("ck_cache_owner"), u = (typeof storedUser === "function") ? storedUser() : null;
    if(!owner || !u || u.id !== owner) return;
    const t = isoDate(new Date());
    st.open = cachedOpen(); st.today = offlineToday(t);
    renderStatus(); renderToday(); pendingNote();
  }catch(_){}
})();
if(location.hash === "#clock") setMode("clock");
if(new URLSearchParams(location.search).get("ck")) shortcutAction(); else refresh();
})();
