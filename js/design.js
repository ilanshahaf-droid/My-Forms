/* ================= עיצוב: מצב תצוגה, צבע, גופן, גודל כתב וסדר הטפסים ================= */
(function(){
const ACCENTS = {   // [בהיר: כפתור, הדגשה, רקע רך] [כהה: ...]
  blue:   { name: "כחול",   l: ["#1E40AF","#3B82F6","#EFF6FF"], d: ["#3B82F6","#60A5FA","#1E3A5F"] },
  teal:   { name: "טורקיז", l: ["#0F766E","#14B8A6","#F0FDFA"], d: ["#14B8A6","#2DD4BF","#134E4A"] },
  green:  { name: "ירוק",   l: ["#047857","#10B981","#ECFDF5"], d: ["#10B981","#34D399","#064E3B"] },
  violet: { name: "סגול",   l: ["#6D28D9","#8B5CF6","#F5F3FF"], d: ["#8B5CF6","#A78BFA","#3B2A6B"] },
  pink:   { name: "ורוד",   l: ["#BE185D","#EC4899","#FDF2F8"], d: ["#EC4899","#F472B6","#5B1D3D"] },
  orange: { name: "כתום",   l: ["#C2410C","#F97316","#FFF7ED"], d: ["#F97316","#FB923C","#5A2A0C"] },
  slate:  { name: "אפור",   l: ["#334155","#64748B","#F1F5F9"], d: ["#64748B","#94A3B8","#1E293B"] }
};
const FONTS = {
  Assistant: { name: "אסיסטנט (ברירת מחדל)", g: null },
  Heebo: { name: "היבו", g: "Heebo:wght@400;600;700" },
  Rubik: { name: "רוביק", g: "Rubik:wght@400;600;700" },
  "Varela Round": { name: "ורלה עגול", g: "Varela+Round" },
  Arimo: { name: "ארימו (כמו Arial)", g: null },
  "Frank Ruhl Libre": { name: "פרנק רוהל (עם סריפים)", g: "Frank+Ruhl+Libre:wght@400;700" }
};
const SIZES = [["0.9","קטן"],["1","רגיל"],["1.12","גדול"],["1.25","גדול מאוד"]];
const DEF = { theme: "auto", accent: "blue", font: "Assistant", size: "1", order: [] };
const KEY = "ui_prefs";
let U = { ...DEF };
try{ U = { ...DEF, ...JSON.parse(localStorage.getItem(KEY) || "{}") }; }catch(_){}

function css(){
  const a = ACCENTS[U.accent] || ACCENTS.blue, v = ([b,f,s]) => `--btn:${b};--focus:${f};--blue-soft:${s};`;
  const f = U.font !== "Assistant" ? `body,button,input,select,textarea,h1,h2,h3,.fsub,.ftitle,.dcard .dv,.modes button,.folder-head{font-family:"${U.font}",Arial,sans-serif !important}` : "";
  return `:root{${v(a.l)}}@media (prefers-color-scheme:dark){:root:not([data-theme="light"]){${v(a.d)}}}:root[data-theme="dark"]{${v(a.d)}}` + f
    + (U.size !== "1" ? `body{zoom:${U.size}}` : "");
}
function loadFont(){
  const g = (FONTS[U.font] || {}).g; if(!g || document.getElementById("uiFont_" + g)) return;
  const l = document.createElement("link"); l.rel = "stylesheet"; l.id = "uiFont_" + g;
  l.href = `https://fonts.googleapis.com/css2?family=${g}&display=swap`; document.head.appendChild(l);
}
function apply(){
  const r = document.documentElement;
  if(U.theme === "auto") r.removeAttribute("data-theme"); else r.setAttribute("data-theme", U.theme);
  let st = document.getElementById("uiStyle"); if(!st){ st = document.createElement("style"); st.id = "uiStyle"; document.head.appendChild(st); }
  st.textContent = css(); loadFont();
  applyOrder();
}
/* ---- סדר הטפסים: רשימת הטפסים, הקבצים בענן ולוח הבקרה ---- */
function orderKeys(){ const all = MY_FORMS.map(f => f.k), o = (U.order || []).filter(k => all.includes(k)); return [...o, ...all.filter(k => !o.includes(k))]; }
function applyOrder(){
  const keys = orderKeys();
  const list = document.querySelector(".forms-list");
  if(list) keys.forEach(k => { const b = list.querySelector(`.form-card-btn[data-open="${k}"]`); if(b) list.appendChild(b); });
  const fw = document.getElementById("folderWork"), fp = fw && fw.parentElement;
  if(fp) keys.forEach(k => { const f = MY_FORMS.find(x => x.k === k); const el = f && f.folder && document.getElementById(f.folder); if(el && el.parentElement === fp) fp.appendChild(el); });
}
window.uiOrderKeys = orderKeys;

/* ---- שמירה: במכשיר ובחשבון ---- */
async function push(){
  try{ if(!cloud.user) return true;
    const { error } = await cloud.sb.storage.from(BUCKET).upload(P("settings/ui.json"), new Blob([JSON.stringify(U)], { type: "application/json" }), { upsert: true, contentType: "application/json" });
    return !error; }catch(_){ return false; }
}
async function pull(){
  try{ if(!cloud.user) return;
    const { data } = await cloud.sb.storage.from(BUCKET).download(P("settings/ui.json"));
    if(data){ U = { ...DEF, ...JSON.parse(await data.text()) }; try{ localStorage.setItem(KEY, JSON.stringify(U)); }catch(_){} apply(); draw(); renderDash(); }
    else if(localStorage.getItem(KEY)) push();
  }catch(_){}
}
let tSave;
function save(){
  try{ localStorage.setItem(KEY, JSON.stringify(U)); }catch(_){}
  apply(); draw(); renderDash();
  clearTimeout(tSave); tSave = setTimeout(async () => { const ok = await push(); setStatus("#uiStatus", ok ? "נשמר." : "נשמר במכשיר, אבל השמירה בענן נכשלה.", ok ? "ok" : "err"); setTimeout(() => setStatus("#uiStatus", ""), 2200); }, 500);
}

/* ---- המסך ---- */
function draw(){
  const box = document.getElementById("uiSettings"); if(!box) return;
  document.querySelectorAll('input[name="uiTheme"]').forEach(r => r.checked = r.value === U.theme);
  document.querySelectorAll('input[name="uiSize"]').forEach(r => r.checked = r.value === U.size);
  $("#uiAccent").innerHTML = Object.entries(ACCENTS).map(([k, a]) => `<button type="button" class="ui-sw${k === U.accent ? " on" : ""}" data-acc="${k}" style="--sw:${a.l[0]}" aria-pressed="${k === U.accent}" title="${a.name}"><i></i><span>${a.name}</span></button>`).join("");
  $("#uiFont").innerHTML = Object.entries(FONTS).map(([k, f]) => `<option value="${esc(k)}" ${k === U.font ? "selected" : ""}>${esc(f.name)}</option>`).join("");
  const on = myForms(), keys = orderKeys().filter(k => on.includes(k));
  $("#uiOrder").innerHTML = keys.length ? keys.map((k, i) => { const f = MY_FORMS.find(x => x.k === k);
    return `<div class="ui-ord" data-k="${k}"><span>${esc(f.label)}</span><button type="button" data-mv="-1" aria-label="למעלה" ${i ? "" : "disabled"}>▲</button><button type="button" data-mv="1" aria-label="למטה" ${i < keys.length - 1 ? "" : "disabled"}>▼</button></div>`; }).join("")
    : '<div class="empty">בוחרים טפסים ב"בחירת טפסים", ואז אפשר לסדר אותם כאן.</div>';
}
function wire(){
  document.querySelectorAll('input[name="uiTheme"]').forEach(r => r.addEventListener("change", () => { U.theme = r.value; save(); }));
  document.querySelectorAll('input[name="uiSize"]').forEach(r => r.addEventListener("change", () => { U.size = r.value; save(); }));
  $("#uiAccent").addEventListener("click", ev => { const b = ev.target.closest("[data-acc]"); if(b){ U.accent = b.dataset.acc; save(); } });
  $("#uiFont").addEventListener("change", () => { U.font = $("#uiFont").value; save(); });
  $("#uiOrder").addEventListener("click", ev => { const b = ev.target.closest("[data-mv]"); if(!b) return;
    const on = myForms(), keys = orderKeys(), vis = keys.filter(k => on.includes(k)), k = b.closest(".ui-ord").dataset.k;
    const i = vis.indexOf(k), j = i + (+b.dataset.mv); if(j < 0 || j >= vis.length) return;
    [vis[i], vis[j]] = [vis[j], vis[i]];
    let n = 0; U.order = keys.map(x => on.includes(x) ? vis[n++] : x); save();
    const el = document.querySelector(`#uiOrder .ui-ord[data-k="${k}"] [data-mv="${b.dataset.mv}"]`); if(el && !el.disabled) el.focus(); });
  $("#uiReset").onclick = async () => { if(!await askConfirm("להחזיר את העיצוב והסדר לברירת המחדל?")) return; U = { ...DEF, order: [] }; save(); };
  document.getElementById("mfList").addEventListener("change", () => setTimeout(draw, 0));
}
apply(); wire(); draw(); try{ renderDash(); }catch(_){}
window.UI = { pull, apply, draw };
})();
