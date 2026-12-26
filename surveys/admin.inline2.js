const $ = (s, r = document) => r.querySelector(s);
const R = window.SurveyRender, esc = R.esc;
const sb = supabase.createClient(SURVEY_CFG.url, SURVEY_CFG.key, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } });
const st = { user: null, surveys: [], counts: {}, ed: null, res: null, resRows: [], tab: "q" };
const TYPES = { text: "תשובה פתוחה", short: "תשובה קצרה", scale: "סולם (1–5)", choice: "בחירה אחת", multi: "בחירה מרובה", list: "רשימה (כמה שורות)" };
const fillUrl = (id) => new URL("./?s=" + id, location.href).href;
const toast = (t) => { const d = document.createElement("div"); d.className = "toast"; d.setAttribute("role", "status"); d.setAttribute("aria-live", "polite"); d.textContent = t; document.body.appendChild(d); setTimeout(() => d.remove(), 2200); };
const fmt = (d) => new Date(d).toLocaleString("he-IL", { day: "numeric", month: "numeric", year: "2-digit", hour: "2-digit", minute: "2-digit" });

function view(v) {
  ["Auth", "List", "New", "Edit", "Res"].forEach((n) => { $("#v" + n).hidden = n !== v; });
  $("#editFoot").hidden = v !== "Edit"; scrollTo(0, 0);
}
document.addEventListener("click", async (e) => { const g = e.target.closest("[data-go]"); if (g) { if (g.dataset.go === "list") { if (st.ed && st.ed.dirty && !await askConfirm("לצאת בלי לשמור את השינויים?")) return; st.ed = null; loadList(); } } });

/* ---------- התחברות ---------- */
async function boot() {
  const { data } = await sb.auth.getSession();
  if (data && data.session) { st.user = data.session.user; loadList(); } else view("Auth");
  sb.auth.onAuthStateChange((ev, s) => { if (ev === "SIGNED_IN" && s && !st.user) { st.user = s.user; loadList(); } if (ev === "SIGNED_OUT") { st.user = null; view("Auth"); } });
}
$("#login").onclick = async () => {
  const { error } = await sb.auth.signInWithPassword({ email: $("#email").value.trim(), password: $("#pass").value });
  $("#authStatus").className = "status err"; $("#authStatus").textContent = error ? "ההתחברות לא הצליחה: " + error.message : "";
};
$("#google").onclick = () => sb.auth.signInWithOAuth({ provider: "google", options: { redirectTo: location.origin + location.pathname, queryParams: { prompt: "select_account" } } });
$("#logout").onclick = () => sb.auth.signOut({ scope: "local" });

/* ---------- התראות על תשובות (Web Push + מייל, דרך notify-survey) ---------- */
const NFN = SURVEY_CFG.url + "/functions/v1/notify-survey";
async function nfCall(action) {
  const { data } = await sb.auth.getSession(); const t = data && data.session && data.session.access_token;
  const r = await fetch(NFN, { method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + t, apikey: SURVEY_CFG.key }, body: JSON.stringify({ action }) });
  const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error || ("שגיאה " + r.status)); return j;
}
const u8 = (b64) => { b64 = b64.replace(/-/g, "+").replace(/_/g, "/"); b64 += "=".repeat((4 - b64.length % 4) % 4); return Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)); };
const nfSt = (m, cls) => { const e = $("#ntfStatus"); e.className = "status " + (cls || ""); e.textContent = m || ""; };
async function swReg() { if (!("serviceWorker" in navigator)) return null; return (await navigator.serviceWorker.getRegistration("../")) || navigator.serviceWorker.register("../sw.js", { scope: "../" }); }
async function nfPrefs(patch) {
  const row = Object.assign({ user_id: st.user.id }, patch, { updated_at: new Date().toISOString() });
  const { error } = await sb.from("survey_notify_prefs").upsert(row); if (error) throw error;
}
async function nfSync() {
  const { data: p } = await sb.from("survey_notify_prefs").select("push,email").eq("user_id", st.user.id).maybeSingle();
  const prefs = { push: p ? p.push : true, email: p ? p.email : true };
  let here = false;
  try { const reg = await swReg(); const sub = reg && reg.pushManager && await reg.pushManager.getSubscription();
    if (sub) { const { data } = await sb.from("survey_push_subs").select("id").eq("endpoint", sub.endpoint).maybeSingle(); here = !!data; } } catch (_) {}
  $("#ntfPush").checked = here && prefs.push; $("#ntfMail").checked = prefs.email;
  $("#ntfMailTo").textContent = st.user.email ? "(" + st.user.email + ")" : "";
  const on = $("#ntfPush").checked || $("#ntfMail").checked; $("#ntfChip").textContent = on ? "פועל" : "כבוי"; $("#ntfChip").className = "chip " + (on ? "on" : "off");
}
$("#ntfPush").onchange = async (e) => {
  const want = e.target.checked; nfSt("…");
  try {
    const reg = await swReg();
    if (want) {
      if (!reg || !("PushManager" in window)) throw new Error("הדפדפן הזה לא תומך בהתראות.");
      if ((await Notification.requestPermission()) !== "granted") throw new Error("לא ניתן אישור להתראות. אפשר לאשר בהגדרות האתר בדפדפן.");
      const { publicKey } = await nfCall("key");
      let sub = await reg.pushManager.getSubscription();
      if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: u8(publicKey) });
      const k = sub.toJSON().keys || {};
      const { error } = await sb.from("survey_push_subs").upsert({ user_id: st.user.id, endpoint: sub.endpoint, p256dh: k.p256dh, auth: k.auth, ua: navigator.userAgent.slice(0, 200), updated_at: new Date().toISOString() }, { onConflict: "endpoint" });
      if (error) throw error; await nfPrefs({ push: true, email: $("#ntfMail").checked });
      nfSt("✓ ההתראות הופעלו בטלפון הזה.", "ok");
    } else {
      const sub = reg && await reg.pushManager.getSubscription();
      if (sub) await sb.from("survey_push_subs").delete().eq("endpoint", sub.endpoint);
      nfSt("ההתראות בטלפון הזה כובו.", "ok");
    }
  } catch (err) { e.target.checked = !want; nfSt((err && err.message) || "הפעולה נכשלה.", "err"); }
  nfSync();
};
$("#ntfMail").onchange = async (e) => {
  try { await nfPrefs({ email: e.target.checked, push: true }); nfSt(e.target.checked ? "✓ יישלח מייל על כל תשובה חדשה." : "המיילים כובו.", "ok"); }
  catch (err) { e.target.checked = !e.target.checked; nfSt((err && err.message) || "השמירה נכשלה.", "err"); }
  nfSync();
};
$("#ntfTest").onclick = async () => {
  nfSt("שולח…");
  try { const r = await nfCall("test");
    const parts = []; parts.push(r.sent ? `התראה נשלחה ל-${r.sent} מכשירים` : "אין מכשיר רשום להתראות");
    parts.push(r.email === "sent" ? "מייל נשלח" : r.email === "no key" ? "המייל עוד לא מוגדר בשרת" : "המייל לא נשלח");
    nfSt(parts.join(" · ") + ".", r.sent || r.email === "sent" ? "ok" : "err");
  } catch (err) { nfSt((err && err.message) || "השליחה נכשלה.", "err"); }
};

/* ---------- רשימה ---------- */
async function loadList() {
  view("List"); $("#list").innerHTML = '<div class="card empty">טוען…</div>';
  const [{ data: sv, error }, { data: rs }] = await Promise.all([
    sb.from("survey_forms").select("id,title,active,created_at,updated_at,definition").eq("owner", st.user.id).order("created_at", { ascending: false }),
    sb.from("survey_responses").select("survey_id,created_at")
  ]);
  nfSync().catch(() => {});
  if (error) { $("#list").innerHTML = `<div class="card empty">שגיאה בטעינה: ${esc(error.message)}</div>`; return; }
  st.surveys = sv || []; st.counts = {};
  (rs || []).forEach((r) => { const c = st.counts[r.survey_id] || (st.counts[r.survey_id] = { n: 0, last: null }); c.n++; if (!c.last || r.created_at > c.last) c.last = r.created_at; });
  const want = new URLSearchParams(location.search).get("res");
  if (want) { history.replaceState(null, "", location.pathname); const ws = st.surveys.find((x) => x.id === want); if (ws) { setTimeout(() => openResults(ws), 0); } }
  if (!st.surveys.length) { $("#list").innerHTML = '<div class="card empty">עוד אין שאלונים. אפשר להעלות קובץ Word של שאלון ולהפוך אותו לשאלון מקוון.</div>'; return; }
  $("#list").innerHTML = st.surveys.map((s) => {
    const c = st.counts[s.id] || { n: 0 }; const nq = R.allQuestions(s.definition || {}).length;
    return `<div class="card sv" data-id="${s.id}"><h3>${esc(s.title)}</h3>
      <div class="chips"><span class="chip ${s.active ? "on" : "off"}">${s.active ? "פתוח למילוי" : "סגור למילוי"}</span><span class="chip">${c.n} תשובות</span><span class="chip">${nq} שאלות</span>${c.last ? `<span class="chip">אחרונה: ${fmt(c.last)}</span>` : ""}</div>
      <div class="row">
        <button class="btn sm" data-a="res">תוצאות</button>
        <button class="btn ghost sm" data-a="copy">העתקת קישור</button>
        <button class="btn ghost sm" data-a="wa">שליחה בוואטסאפ</button>
        <button class="btn ghost sm" data-a="open">פתיחת השאלון</button>
        <button class="btn ghost sm" data-a="edit">עריכה</button>
        <button class="btn ghost sm" data-a="toggle">${s.active ? "סגירה למילוי" : "פתיחה למילוי"}</button>
        <button class="btn danger sm" data-a="clear" ${c.n ? "" : "disabled"}>מחיקת התשובות</button>
        <button class="btn danger sm" data-a="del">מחיקת השאלון</button>
      </div></div>`;
  }).join("");
}
$("#list").addEventListener("click", async (e) => {
  const b = e.target.closest("[data-a]"); if (!b) return;
  const id = b.closest("[data-id]").dataset.id; const s = st.surveys.find((x) => x.id === id); const a = b.dataset.a;
  if (a === "copy") { await navigator.clipboard.writeText(fillUrl(id)).catch(() => prompt("העתיקו את הקישור:", fillUrl(id))); toast("הקישור הועתק"); }
  if (a === "wa") window.open("https://wa.me/?text=" + encodeURIComponent(`${s.title}\nאשמח שתמלאו את השאלון בקישור:\n${fillUrl(id)}`), "_blank");
  if (a === "open") window.open(fillUrl(id), "_blank");
  if (a === "edit") openEditor(s);
  if (a === "res") openResults(s);
  if (a === "toggle") { const { error } = await sb.from("survey_forms").update({ active: !s.active, updated_at: new Date().toISOString() }).eq("id", id); if (error) showAlert(error.message); loadList(); }
  if (a === "clear") {
    const n = (st.counts[id] || {}).n || 0;
    if (!await askConfirm(`למחוק לצמיתות את כל ${n} התשובות לשאלון "${s.title}"?\nלא ניתן לשחזר. כדאי לייצא לאקסל לפני כן.`)) return;
    const { error } = await sb.from("survey_responses").delete().eq("survey_id", id); if (error) showAlert(error.message); else toast("התשובות נמחקו"); loadList();
  }
  if (a === "del") {
    if (!await askConfirm(`למחוק לצמיתות את השאלון "${s.title}" ואת כל התשובות שלו?\nלא ניתן לשחזר.`)) return;
    const { error } = await sb.from("survey_forms").delete().eq("id", id); if (error) showAlert(error.message); else toast("השאלון נמחק"); loadList();
  }
});

/* ---------- שאלון חדש ---------- */
$("#newBtn").onclick = () => { $("#paste").value = ""; $("#newStatus").textContent = ""; $("#file").value = ""; view("New"); };
$("#file").onchange = async (e) => {
  const f = e.target.files[0]; if (!f) return;
  $("#newStatus").className = "status"; $("#newStatus").textContent = "קורא את הקובץ…";
  try {
    const r = await mammoth.convertToHtml({ arrayBuffer: await f.arrayBuffer() });
    startEdit(null, parseSurveyText(docHtmlToText(r.value)));
  } catch (err) { $("#newStatus").className = "status err"; $("#newStatus").textContent = "לא הצלחתי לקרוא את הקובץ. אפשר להעתיק את הטקסט שלו ולהדביק כאן."; }
};
$("#fromPaste").onclick = () => { const t = $("#paste").value.trim(); if (!t) { $("#paste").focus(); return; } startEdit(null, parseSurveyText(t)); };
$("#fromBlank").onclick = () => startEdit(null, { title: "שאלון חדש", sections: [{ title: "", questions: [{ id: "q1", num: "1", type: "text", text: "", hint: "" }] }] });

/* ---------- עריכה ---------- */
function openEditor(s) { startEdit(s.id, JSON.parse(JSON.stringify(Object.assign({ title: s.title }, s.definition || {}))), (st.counts[s.id] || {}).n || 0); }
function startEdit(id, def, nResp = 0) {
  def.nameMode = def.nameMode || "optional"; def.sections = def.sections || [];
  st.ed = { id, def, nResp, dirty: !id };
  $("#editWarn").innerHTML = nResp ? `<div class="card" style="background:var(--amber-bg);color:var(--amber);border:none">לשאלון כבר יש ${nResp} תשובות. שינוי נוסח שאלה לא מוחק תשובות, אבל מחיקת שאלה תסתיר את התשובות שניתנו לה.</div>` : "";
  renderEditor(); view("Edit");
}
function nextId(def) { let m = 0; R.allQuestions(def).forEach((q) => { const n = +String(q.id).replace(/\D/g, ""); if (n > m) m = n; }); return "q" + (m + 1); }
function renumber(def) { let n = 0; def.sections.forEach((s) => s.questions.forEach((q, i) => { if (q.sub && (i > 0 || n > 0)) q.num = String(n); else { q.sub = false; q.num = String(++n); } })); }
const L = (q) => R.qLabel(q);

function renderEditor() {
  const d = st.ed.def; renumber(d);
  let h = `<div class="card"><span class="lbl">כותרת השאלון</span><input data-f="title" value="${esc(d.title)}">
    <span class="lbl">כותרת משנה</span><input data-f="subtitle" value="${esc(d.subtitle || "")}">
    <span class="lbl">כותרת לפתיח</span><input data-f="introTitle" value="${esc(d.introTitle || "")}">
    <span class="lbl">טקסט פתיחה</span><textarea data-f="intro" rows="4">${esc(d.intro || "")}</textarea>
    <span class="lbl">משפט סיום (מוצג בסוף השאלון)</span><textarea data-f="outro" rows="2">${esc(d.outro || "")}</textarea>
    <span class="lbl">שדה שם למילוי</span><select data-f="nameMode">
      <option value="optional"${d.nameMode === "optional" ? " selected" : ""}>שם אופציונלי</option>
      <option value="required"${d.nameMode === "required" ? " selected" : ""}>שם חובה</option>
      <option value="none"${d.nameMode === "none" ? " selected" : ""}>בלי שם (אנונימי)</option></select></div>`;
  d.sections.forEach((s, si) => {
    h += `<div class="card edsec" data-si="${si}"><div class="edq-h"><b>חלק ${si + 1}</b><span>
      <button class="ico" data-e="secUp" title="הזזה למעלה">▲</button><button class="ico" data-e="secDown" title="הזזה למטה">▼</button><button class="ico" data-e="secDel" title="מחיקת החלק">🗑</button></span></div>
      <span class="lbl">כותרת החלק</span><input data-sf="title" value="${esc(s.title || "")}" placeholder="אפשר להשאיר ריק">`;
    s.questions.forEach((q, qi) => {
      h += `<div class="edq" data-qi="${qi}"><div class="edq-h"><b>${q.sub ? `המשך לשאלה ${q.num}` : `שאלה ${q.num}`}</b><span>
        <button class="ico" data-e="qUp">▲</button><button class="ico" data-e="qDown">▼</button><button class="ico" data-e="qDel">🗑</button></span></div>
        <textarea data-qf="text" rows="2" placeholder="נוסח השאלה">${esc(q.text)}</textarea>
        <span class="lbl">הסבר / הנחיה (לא חובה)</span><textarea data-qf="hint" rows="1">${esc(q.hint || "")}</textarea>
        <span class="lbl">סוג תשובה</span><select data-qf="type">${Object.entries(TYPES).map(([k, v]) => `<option value="${k}"${q.type === k ? " selected" : ""}>${v}</option>`).join("")}</select>`;
      if (q.type === "scale") h += `<div class="two"><div><span class="lbl">מ-</span><input type="number" data-qf="min" value="${q.min ?? 1}"></div><div><span class="lbl">עד</span><input type="number" data-qf="max" value="${q.max ?? 5}"></div>
        <div><span class="lbl">תווית לערך הנמוך</span><input data-qf="minLabel" value="${esc(q.minLabel || "")}"></div><div><span class="lbl">תווית לערך הגבוה</span><input data-qf="maxLabel" value="${esc(q.maxLabel || "")}"></div></div>`;
      if (q.type === "choice" || q.type === "multi") h += `<span class="lbl">אפשרויות (אחת בכל שורה)</span><textarea data-qf="options" rows="3">${esc((q.options || []).join("\n"))}</textarea>`;
      if (q.type === "list") h += `<span class="lbl">מספר שורות</span><input type="number" min="1" max="10" data-qf="count" value="${q.count || 3}">
        <span class="lbl">טקסט בתוך השדות (שורה לכל שדה · שורה ריקה = שדה ריק)</span><textarea data-qf="placeholders" rows="3" placeholder="למשל: הדבר הכי חשוב">${esc((q.placeholders || []).join("\n"))}</textarea>`;
      if (q.type === "text" || q.type === "short") h += `<span class="lbl">טקסט בתוך השדה (ריק = שדה ריק)</span><input data-qf="placeholder" value="${esc(q.placeholder ?? "התשובה שלך")}">`;
      h += `<label class="chk"><input type="checkbox" data-qf="required"${q.required ? " checked" : ""}> שאלת חובה</label>
        <label class="chk"><input type="checkbox" data-qf="sub"${q.sub ? " checked" : ""}> המשך של השאלה הקודמת (בלי מספר משלה)</label></div>`;
    });
    h += `<div class="row" style="margin-top:10px"><button class="btn ghost sm" data-e="qAdd">+ שאלה</button></div></div>`;
  });
  h += `<div class="row"><button class="btn ghost" data-e="secAdd">+ חלק חדש</button></div>`;
  $("#editor").innerHTML = h;
}
$("#editor").addEventListener("input", (e) => {
  const t = e.target, d = st.ed.def; st.ed.dirty = true;
  if (t.dataset.f) { d[t.dataset.f] = t.value; return; }
  const sec = t.closest("[data-si]"); if (!sec) return; const s = d.sections[+sec.dataset.si];
  if (t.dataset.sf) { s[t.dataset.sf] = t.value; return; }
  const qe = t.closest("[data-qi]"); if (!qe || !t.dataset.qf) return; const q = s.questions[+qe.dataset.qi]; const k = t.dataset.qf;
  if (k === "required") q.required = t.checked;
  else if (k === "sub") { q.sub = t.checked; renderEditor(); return; }
  else if (k === "options") q.options = t.value.split("\n").map((x) => x.trim()).filter(Boolean);
  else if (k === "placeholders") q.placeholders = t.value.split("\n").map((x) => x.trim());
  else if (["min", "max", "count"].includes(k)) q[k] = +t.value;
  else q[k] = t.value;
  if (k === "type") { if (q.type === "scale") { q.min = q.min ?? 1; q.max = q.max ?? 5; } if ((q.type === "choice" || q.type === "multi") && !q.options) q.options = ["כן", "לא"]; if (q.type === "list") q.count = q.count || 3; renderEditor(); }
});
$("#editor").addEventListener("click", async (e) => {
  const b = e.target.closest("[data-e]"); if (!b) return; const d = st.ed.def; st.ed.dirty = true;
  const sec = b.closest("[data-si]"), si = sec ? +sec.dataset.si : -1, qe = b.closest("[data-qi]"), qi = qe ? +qe.dataset.qi : -1;
  const mv = (arr, i, j) => { if (j < 0 || j >= arr.length) return; [arr[i], arr[j]] = [arr[j], arr[i]]; };
  switch (b.dataset.e) {
    case "secAdd": d.sections.push({ title: "", questions: [{ id: nextId(d), type: "text", text: "", hint: "" }] }); break;
    case "secUp": mv(d.sections, si, si - 1); break;
    case "secDown": mv(d.sections, si, si + 1); break;
    case "secDel": if (!await askConfirm("למחוק את החלק ואת כל השאלות שבו?")) return; d.sections.splice(si, 1); break;
    case "qAdd": d.sections[si].questions.push({ id: nextId(d), type: "text", text: "", hint: "" }); break;
    case "qUp": mv(d.sections[si].questions, qi, qi - 1); break;
    case "qDown": mv(d.sections[si].questions, qi, qi + 1); break;
    case "qDel": if (!await askConfirm("למחוק את השאלה?")) return; d.sections[si].questions.splice(qi, 1); break;
  }
  renderEditor();
});

$("#preview").onclick = () => { R.renderSurvey($("#pvForm"), st.ed.def); $("#pv").hidden = false; };
$("#pvClose").onclick = () => { $("#pv").hidden = true; };

$("#save").onclick = async () => {
  const d = st.ed.def; const title = (d.title || "").trim();
  if (!title) { showAlert("צריך כותרת לשאלון."); return; }
  d.sections.forEach((s) => { s.questions = s.questions.filter((q) => (q.text || "").trim()); });
  d.sections = d.sections.filter((s) => s.questions.length || (s.title || "").trim());
  if (!R.allQuestions(d).length) { showAlert("אין בשאלון אף שאלה."); return; }
  renumber(d);
  const definition = Object.assign({}, d); delete definition.title;
  const b = $("#save"); b.disabled = true; b.textContent = "שומר…";
  let res;
  if (st.ed.id) res = await sb.from("survey_forms").update({ title, definition, updated_at: new Date().toISOString() }).eq("id", st.ed.id).select("id").single();
  else res = await sb.from("survey_forms").insert({ title, definition, owner: st.user.id }).select("id").single();
  b.disabled = false; b.textContent = "שמירת השאלון";
  if (res.error) { showAlert("השמירה לא הצליחה: " + res.error.message); return; }
  const isNew = !st.ed.id; st.ed = null; await loadList(); toast(isNew ? "השאלון נשמר ופתוח למילוי" : "השינויים נשמרו");
};

/* ---------- תוצאות ---------- */
async function openResults(s) {
  st.res = s; st.tab = "q"; view("Res"); $("#resTitle").textContent = s.title; $("#res").innerHTML = '<div class="card empty">טוען…</div>';
  document.querySelectorAll(".tabs button").forEach((x) => x.classList.toggle("on", x.dataset.tab === "q"));
  const { data, error } = await sb.from("survey_responses").select("id,respondent_name,answers,created_at").eq("survey_id", s.id).order("created_at");
  if (error) { $("#res").innerHTML = `<div class="card empty">${esc(error.message)}</div>`; return; }
  st.resRows = data || []; renderResults();
}
document.querySelectorAll(".tabs button").forEach((b) => b.onclick = () => { st.tab = b.dataset.tab; document.querySelectorAll(".tabs button").forEach((x) => x.classList.toggle("on", x === b)); renderResults(); });
const who = (r, i) => r.respondent_name ? r.respondent_name : "ממלא/ת " + (i + 1);
const ansText = (q, v) => v == null ? "" : Array.isArray(v) ? (q.type === "list" ? v.filter(Boolean).map((x, i) => `${i + 1}. ${x}`).join("\n") : v.join(", ")) : String(v);

function renderResults() {
  const s = st.res, def = s.definition || {}, rows = st.resRows, qs = R.allQuestions(def);
  if (!rows.length) { $("#res").innerHTML = '<div class="card empty">עוד אין תשובות לשאלון הזה.</div>'; return; }
  let h = `<div class="card row" style="justify-content:space-between"><div><div class="big">${rows.length}</div><div class="muted">תשובות</div></div><div class="muted" style="font-size:14px">ראשונה: ${fmt(rows[0].created_at)}<br>אחרונה: ${fmt(rows[rows.length - 1].created_at)}</div></div>`;
  if (st.tab === "q") {
    (def.sections || []).forEach((sec) => {
      h += `<div class="card">${sec.title ? `<h2>${esc(sec.title)}</h2>` : ""}`;
      sec.questions.forEach((q) => {
        h += `<div class="rq"><div class="rq-t">${esc(L(q))}. ${esc(q.text)}</div>`;
        if (q.type === "scale" || q.type === "choice" || q.type === "multi") {
          const keys = q.type === "scale" ? Array.from({ length: (+q.max || 5) - (+q.min || 1) + 1 }, (_, i) => String((+q.min || 1) + i)) : (q.options || []);
          const cnt = Object.fromEntries(keys.map((k) => [k, 0])); let tot = 0, sum = 0, n = 0;
          rows.forEach((r) => { const v = r.answers[q.id]; (Array.isArray(v) ? v : v == null ? [] : [v]).forEach((x) => { cnt[String(x)] = (cnt[String(x)] || 0) + 1; tot++; if (q.type === "scale") { sum += +x; n++; } }); });
          const mx = Math.max(1, ...Object.values(cnt));
          if (q.type === "scale") h += `<div class="muted" style="margin-top:4px">ממוצע: <b style="color:var(--ink)">${n ? (sum / n).toFixed(2) : "—"}</b> · ${n} ענו${q.minLabel ? ` · 1 = ${esc(q.minLabel)}, ${esc(q.max)} = ${esc(q.maxLabel)}` : ""}</div>`;
          h += `<div class="dist">${Object.entries(cnt).map(([k, c]) => `<div><span>${esc(k)}</span><span><i style="width:${(c / mx) * 100}%"></i></span><span>${c}</span></div>`).join("")}</div>`;
        } else {
          const list = rows.map((r, i) => ({ r, i, t: ansText(q, r.answers[q.id]) })).filter((x) => x.t.trim());
          h += list.length ? list.map((x) => `<div class="ans"><small>${esc(who(x.r, x.i))}</small>${esc(x.t)}</div>`).join("") : '<div class="muted" style="font-size:14px">אין תשובות לשאלה זו</div>';
        }
        h += `</div>`;
      });
      h += `</div>`;
    });
  } else {
    rows.forEach((r, i) => {
      h += `<div class="card"><div class="row" style="justify-content:space-between"><h2>${esc(who(r, i))}</h2><span class="muted" style="font-size:13px">${fmt(r.created_at)}</span></div>`;
      qs.forEach((q) => { const t = ansText(q, r.answers[q.id]); h += `<div class="rq"><div class="rq-t">${esc(L(q))}. ${esc(q.text)}</div><div class="ans">${t ? esc(t) : '<span class="muted">—</span>'}</div></div>`; });
      h += `<div class="row" style="margin-top:8px"><button class="btn danger sm" data-del="${r.id}">מחיקת התשובה הזו</button></div></div>`;
    });
  }
  $("#res").innerHTML = h;
}
$("#res").addEventListener("click", async (e) => {
  const b = e.target.closest("[data-del]"); if (!b) return;
  if (!await askConfirm("למחוק את התשובה הזו לצמיתות?")) return;
  const { error } = await sb.from("survey_responses").delete().eq("id", b.dataset.del);
  if (error) { showAlert(error.message); return; }
  st.resRows = st.resRows.filter((r) => r.id !== b.dataset.del); renderResults(); toast("התשובה נמחקה");
});
$("#xlsx").onclick = () => {
  const s = st.res, def = s.definition || {}, qs = R.allQuestions(def);
  const head = ["#", "שם", "תאריך", ...qs.map((q) => `${L(q)}. ${q.text}`)];
  const data = [head, ...st.resRows.map((r, i) => [i + 1, r.respondent_name || "", fmt(r.created_at), ...qs.map((q) => ansText(q, r.answers[q.id]))])];
  const wb = XLSX.utils.book_new(); const ws = XLSX.utils.aoa_to_sheet(data);
  ws["!cols"] = head.map((_, i) => ({ wch: i < 3 ? 14 : 40 })); ws["!views"] = [{ RTL: true }];
  wb.Workbook = { Views: [{ RTL: true }] };
  XLSX.utils.book_append_sheet(wb, ws, "תשובות");
  const sc = qs.filter((q) => q.type === "scale");
  if (sc.length) {
    const sum = [["שאלה", "ממוצע", "מספר משיבים"], ...sc.map((q) => { const v = st.resRows.map((r) => r.answers[q.id]).filter((x) => x != null); return [`${L(q)}. ${q.text}`, v.length ? +(v.reduce((a, b) => a + +b, 0) / v.length).toFixed(2) : "", v.length]; })];
    const ws2 = XLSX.utils.aoa_to_sheet(sum); ws2["!cols"] = [{ wch: 60 }, { wch: 10 }, { wch: 14 }]; ws2["!views"] = [{ RTL: true }];
    XLSX.utils.book_append_sheet(wb, ws2, "סיכום סולמות");
  }
  XLSX.writeFile(wb, (s.title.replace(/[\\/:*?"<>|]/g, "").slice(0, 60) || "שאלון") + " - תשובות.xlsx");
};
$("#copyAll").onclick = async () => {
  const s = st.res, def = s.definition || {}, qs = R.allQuestions(def);
  let t = `${s.title}\n${st.resRows.length} תשובות\n\n`;
  qs.forEach((q) => { t += `שאלה ${L(q)}: ${q.text}\n`; st.resRows.forEach((r, i) => { const a = ansText(q, r.answers[q.id]); if (a) t += `- ${who(r, i)}: ${a.replace(/\n/g, " / ")}\n`; }); t += "\n"; });
  await navigator.clipboard.writeText(t).then(() => toast("כל התשובות הועתקו"), () => prompt("העתיקו:", t));
};

boot();
