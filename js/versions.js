/* ================= גרסאות: עדכון או שמירה נוספת, בכל הטפסים ================= */
(function(){
const e = s => esc(s == null ? "" : s);
const p2 = n => String(n).padStart(2,"0");
const stampOf = d => `${d.getFullYear()}${p2(d.getMonth()+1)}${p2(d.getDate())}-${p2(d.getHours())}${p2(d.getMinutes())}${p2(d.getSeconds())}`;
const stampTxt = s => `${+s.slice(6,8)}.${+s.slice(4,6)}.${s.slice(2,4)}, ${s.slice(9,11)}:${s.slice(11,13)}`;

// טפסים חודשיים: קובץ אחד לכל חודש. אפשר לשמור את הקודם כגרסה לפני שמעדכנים.
const MONTHLY = { work: ["#make", "כרטיס הנוכחות"], gefen: ["#gMake", "דוח גפ\"ן"], hadracha: ["#hdMake", "תיעוד ההדרכה"] };
// טפסים חד-פעמיים: כשטוענים טופס לעריכה – לעדכן אותו או לשמור כטופס חדש
const ONEOFF = { maanak: "#mMake", hofesh: "#hMake", absence: "#abMake", outside: "#owMake", custom: "#cuMake" };

function addChoice(btnSel, k, html){
  const btn = $(btnSel); if(!btn) return; const bar = btn.closest(".bar");
  const fs = document.createElement("fieldset"); fs.className = "grp ver-choice"; fs.id = "ver_" + k; fs.innerHTML = html;
  bar.before(fs);
}
Object.entries(MONTHLY).forEach(([k, [sel, what]]) => addChoice(sel, k, `<legend>אם החודש כבר שמור בענן</legend><div class="opts mf-opts">
  <label><input type="radio" name="ver_${k}" value="replace" checked> לעדכן את הקובץ של החודש</label>
  <label><input type="radio" name="ver_${k}" value="add"> לעדכן, ולשמור גם את הגרסה הקודמת (לפי תאריך)</label></div>
  <p class="hint" style="margin:6px 0 0">למשל כשמתקנים ${what} שכבר הוגש, ורוצים לשמור גם את מה שהוגש.</p>`));
Object.entries(ONEOFF).forEach(([k, sel]) => addChoice(sel, k, `<legend>הטופס כבר שמור בענן</legend><div class="opts mf-opts">
  <label><input type="radio" name="ver_${k}" value="replace" checked> לעדכן את הטופס הקיים</label>
  <label><input type="radio" name="ver_${k}" value="add"> לשמור כטופס חדש (הקיים נשאר)</label></div>`));
const choice = k => (document.querySelector(`input[name="ver_${k}"]:checked`) || {}).value || "replace";
function syncOneoff(){ Object.keys(ONEOFF).forEach(k => { const el = $("#ver_" + k); if(el) el.hidden = !(FORMS[k] && FORMS[k].editing); }); }
document.addEventListener("click", () => requestAnimationFrame(syncOneoff)); syncOneoff();
const resetChoice = k => { const r = document.querySelector(`input[name="ver_${k}"][value="replace"]`); if(r) r.checked = true; };

async function exists(dir, name){
  const { data } = await cloud.sb.storage.from(BUCKET).list(P(dir), { limit: 1000 });
  return (data || []).find(f => f.name === name) || null;
}
// מעתיקים את הקובץ הנוכחי של החודש לתיקיית הגרסאות, עם התאריך שבו נשמר
async function keepPrev(dir, ym){
  const cur = await exists(dir, ym + ".docx"); if(!cur) return false;
  const st = stampOf(new Date(Date.parse(cur.updated_at || cur.created_at || "") || Date.now()));
  for(const ext of ["docx","json"]){
    const r = await cloud.sb.storage.from(BUCKET).download(P(`${dir}/${ym}.${ext}`)); if(!r.data) continue;
    await cloud.sb.storage.from(BUCKET).upload(P(`${dir}/versions/${ym}_${st}.${ext}`), r.data, { upsert: true, contentType: ext === "docx" ? DOCX_MIME : "application/json" });
  }
  return true;
}
const keep = k => choice(k) === "add";
const asNew = k => choice(k) === "add";

/* ---------- גרסאות קודמות בתיקיות הקבצים ---------- */
const VDIRS = { work: ["work/reports", "#fileListWork"], gefen: ["gefen/reports", "#fileListGefen"], hadracha: ["hadracha/reports", "#fileListHadracha"] };
const NAMES = { work: "כרטיס_נוכחות", gefen: "דיווח_גפן", hadracha: "תיעוד_הדרכה" };
async function drawVersions(k){
  const [dir, boxSel] = VDIRS[k], box = $(boxSel); if(!box) return;
  const { data } = await cloud.sb.storage.from(BUCKET).list(P(dir + "/versions"), { limit: 1000 });
  const by = {};
  (data || []).forEach(f => { const m = f.name.match(/^(\d{4}-\d{2})_(\d{8}-\d{6})\.(docx|json)$/); if(!m) return;
    ((by[m[1]] = by[m[1]] || {})[m[2]] = by[m[1]][m[2]] || {})[m[3]] = true; });
  box.querySelectorAll(".month[data-ym]").forEach(div => {
    const ym = div.dataset.ym, vs = by[ym]; div.querySelector(".ver-list")?.remove(); if(!vs) return;
    const stamps = Object.keys(vs).filter(s => vs[s].docx).sort().reverse(); if(!stamps.length) return;
    const det = document.createElement("details"); det.className = "ver-list";
    det.innerHTML = `<summary>גרסאות קודמות (${stamps.length})</summary>`;
    stamps.forEach(st => {
      const row = document.createElement("div"); row.className = "bar ver-row";
      row.innerHTML = `<span class="rk-vl">נשמרה ב-${stampTxt(st)}</span>`;
      const add = (label, fn, cls) => { const b = document.createElement("button"); b.type = "button"; b.textContent = label; if(cls) b.className = cls; b.onclick = fn; row.appendChild(b); };
      const base = `${dir}/versions/${ym}_${st}`;
      add("⬇", () => cloudDownload(base + ".docx", `${NAMES[k]}_${ym}_גרסה_${stampTxt(st).split(",")[0]}.docx`));
      if(vs[st].json) add("טען לעריכה", () => k === "hadracha" ? HDF.loadFromCloud(ym, base + ".json") : cloudLoadSnap(k, { snap: base + ".json" }, ym));
      add("מחק", async () => { if(!await askConfirm(`למחוק את הגרסה מ-${stampTxt(st)}?`)) return;
        await cloud.sb.storage.from(BUCKET).remove([P(base + ".docx"), P(base + ".json")]); drawVersions(k); }, "del");
      det.appendChild(row);
    });
    div.appendChild(det);
  });
}
const origRender = renderFiles;
renderFiles = async function(){ await origRender(); if(cloud.user) for(const k of Object.keys(VDIRS)){ try{ await drawVersions(k); }catch(_){} } };

window.VER = { keep, asNew, keepPrev, resetChoice, syncOneoff, drawVersions };
})();
