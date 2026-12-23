/* ================= חתימת מנהלת על בקשת יציאה לחופש ================= */
(function(){
const SG = { list: [], files: {}, missing: false, loading: false };
const e = s => esc(s == null ? "" : s);
const dm = iso => { if(!iso) return ""; const d = new Date(String(iso).length === 10 ? iso + "T12:00:00" : iso); return `${d.getDate()}.${d.getMonth()+1}`; };
const ALPH = "abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const newToken = () => { const a = new Uint8Array(32); crypto.getRandomValues(a); return Array.from(a, b => ALPH[b % ALPH.length]).join(""); };
const linkOf = t => new URL("sign.html#t=" + t, location.href.split("#")[0]).href;
const msgOf = r => { const s = r.summary || {};
  return `שלום, מצורפת בקשת יציאה לחופש של ${s.name || ""} (${dm(s.from)}–${dm(s.to)}${s.days ? ", " + s.days + " ימים" : ""}) לאישור ולחתימה:\n${linkOf(r.token)}`; };
const waOf = r => "https://wa.me/?text=" + encodeURIComponent(msgOf(r));
const tableMissing = err => /sign_requests|relation|schema cache|does not exist|PGRST20/i.test((err && (err.message || err.code)) || "");

/* ---------- שליחה ---------- */
async function shareLink(r){
  const text = msgOf(r);
  if(navigator.share){ try{ await navigator.share({ title: "בקשת יציאה לחופש", text }); return "shared"; }catch(err){ if(err && err.name === "AbortError") return "abort"; } }
  try{ await navigator.clipboard.writeText(text); return "copied"; }catch(_){ return "none"; }
}
$("#sgSend").onclick = async () => {
  if(!cloud.user) return setStatus("#sgStatus", "כדי לשלוח לחתימה צריך להיות מחובר לחשבון.", "err");
  const snap = readForm("hofesh"), d = FORMS.hofesh.data(snap);
  if(d.error) return setStatus("#sgStatus", d.error, "err");
  if(!snap.v.hFrom || !snap.v.hTo) return setStatus("#sgStatus", "חסרים תאריכי החופשה.", "err");
  const btn = $("#sgSend"); btn.disabled = true; setStatus("#sgStatus", "מכין את הבקשה…");
  try{
    await pdfFonts();
    const s = store.get("att_sig"), sig = s ? await loadImg(s).catch(() => null) : null;
    const logo = await loadImg("data:image/png;base64," + HAIFA_LOGO_B64).catch(() => null);
    const { c, x } = pdfCanvas(); drawHofeshPdf(x, d.pdf, sig, logo);
    const sm = document.createElement("canvas"); sm.width = 900; sm.height = Math.round(900 * c.height / c.width);
    sm.getContext("2d").drawImage(c, 0, 0, sm.width, sm.height);
    const v = snap.v, r = { token: newToken(), kind: "hofesh", title: "בקשת יציאה לחופש",
      summary: { name: `${v.hFirst || ""} ${v.hLast || ""}`.trim(), dept: v.hDept || "", from: v.hFrom, to: v.hTo, days: v.hDays || "" },
      form: snap, preview: sm.toDataURL("image/jpeg", 0.75) };
    const { error } = await cloud.sb.from("sign_requests").insert(r);
    if(error) throw error;
    SG.missing = false; await refresh();
    const how = await shareLink(r);
    setStatus("#sgStatus", how === "copied" ? "הבקשה נוצרה, והקישור הועתק. הדבק אותו בהודעה למנהלת." :
      how === "shared" ? "הבקשה נשלחה. כשהמנהלת תחתום, היא תופיע כאן ובלוח הבקרה." :
      "הבקשה נוצרה. שלח למנהלת את הקישור מהרשימה למטה (וואטסאפ או העתקה).", "ok");
  }catch(err){
    setStatus("#sgStatus", tableMissing(err) ? "צריך להריץ פעם אחת את הקובץ sign_requests.sql ב-Supabase (SQL Editor), ואז לנסות שוב." : "יצירת הבקשה נכשלה. נסה שוב.", "err");
  }
  btn.disabled = false;
};

/* ---------- רשימה ומעקב ---------- */
const COLS = "id,token,status,summary,created_at,signed_at,produced_at,expires_at,rname:result->>name,decision:result->>decision,reason:result->>reason";
async function refresh(){
  if(!cloud.user || SG.loading) return; SG.loading = true;
  try{
    const { data, error } = await cloud.sb.from("sign_requests").select(COLS).order("created_at", { ascending: false }).limit(30);
    if(error){ SG.missing = tableMissing(error); }
    else { SG.missing = false; SG.list = data || []; }
  }catch(_){}
  SG.loading = false; render(); try{ renderDash(); }catch(_){}
}
function render(){
  const box = $("#sgList"); if(!box) return;
  if(SG.missing){ box.innerHTML = '<div class="empty">כדי להפעיל את האפשרות הזאת צריך להריץ פעם אחת את הקובץ sign_requests.sql ב-Supabase.</div>'; return; }
  if(!SG.list.length){ box.innerHTML = '<div class="empty">עוד לא נשלחו בקשות.</div>'; return; }
  const now = Date.now();
  box.innerHTML = SG.list.map(r => {
    const s = r.summary || {}, exp = r.status === "pending" && Date.parse(r.expires_at) < now, f = SG.files[r.id];
    const st = r.status === "approved" ? `✅ אושרה ונחתמה${r.rname ? " ע״י " + e(r.rname) : ""} · ${dm(r.signed_at)}` :
               r.status === "rejected" ? `❌ לא אושרה${r.rname ? " (" + e(r.rname) + ")" : ""} · ${dm(r.signed_at)}` :
               exp ? "⌛ פג תוקף הקישור" : "⏳ ממתינה לחתימה";
    let btns = "";
    if(r.status === "pending" && !exp) btns = `<button type="button" data-a="share">📨 שלח את הקישור</button><a class="btnlink" href="${e(waOf(r))}" target="_blank" rel="noopener">וואטסאפ</a><button type="button" data-a="copy">העתק קישור</button><button type="button" class="x" data-a="del">ביטול הבקשה</button>`;
    else if(r.status === "approved") btns = f ? `<button type="button" class="primary" data-a="hr">📤 שלח לאחראית (PDF)</button><button type="button" data-a="pdf">הורד PDF</button><button type="button" data-a="docx">הורד Word</button>${typeof driveOn === "function" && driveOn() ? '<button type="button" class="drivebtn" data-a="drive">שמור בדרייב</button>' : ""}`
                                              : `<button type="button" class="primary" data-a="make">📄 הפק טופס חתום</button>`;
    if(r.status !== "pending" || exp) btns += `<button type="button" class="x" data-a="del">הסר</button>`;
    return `<div class="sg-item ${r.status}" data-id="${e(r.id)}">
      <div class="sg-top"><b>חופש ${dm(s.from)}–${dm(s.to)}${s.days ? ` · ${e(s.days)} ימים` : ""}</b><span class="sg-st ${exp ? "pending" : r.status}">${st}</span></div>
      <div class="sg-meta">נשלחה ב-${dm(r.created_at)}${r.produced_at ? " · הטופס החתום הופק" : ""}${r.status === "rejected" && r.reason ? " · הסיבה: " + e(r.reason) : ""}</div>
      <div class="bar">${btns}</div></div>`;
  }).join("");
}
$("#sgList").addEventListener("click", async ev => {
  const b = ev.target.closest("[data-a]"), it = ev.target.closest(".sg-item"); if(!b || !it) return;
  const r = SG.list.find(x => x.id === it.dataset.id); if(!r) return; const a = b.dataset.a;
  if(a === "share"){ const how = await shareLink(r); if(how === "copied") setStatus("#sgStatus", "הקישור הועתק.", "ok"); }
  if(a === "copy"){ try{ await navigator.clipboard.writeText(linkOf(r.token)); setStatus("#sgStatus", "הקישור הועתק.", "ok"); }catch(_){ prompt("העתק את הקישור:", linkOf(r.token)); } }
  if(a === "del"){ if(!await askConfirm(r.status === "pending" ? "לבטל את הבקשה? הקישור שנשלח למנהלת יפסיק לעבוד." : "להסיר את הבקשה מהרשימה? (הטופס החתום שנשמר בענן לא יימחק)")) return;
    await cloud.sb.from("sign_requests").delete().eq("id", r.id); delete SG.files[r.id]; await refresh(); }
  if(a === "make") await produce(r, b);
  const f = SG.files[r.id];
  if(a === "hr" && f){ try{ const res = await shareFileRobust(f.pdf, "hofesh"); if(!res) openFileFallback(f.pdf, "hofesh"); }catch(_){ openFileFallback(f.pdf, "hofesh"); } }
  if(a === "pdf" && f) downloadBlob(f.pdf, f.pdf.name);
  if(a === "docx" && f) downloadBlob(f.docx, f.docx.name);
  if(a === "drive" && f){   // לפי הבחירה וורד / PDF שליד כפתורי הדרייב האחרים
    const file = driveFmt() === "pdf" ? f.pdf : f.docx; b.disabled = true; setStatus("#sgStatus", "מעלה לדרייב…");
    try{ await driveToken(); let r; try{ r = await driveUpload(file, "hofesh"); }catch(err){ if(err && err.code === "auth"){ await driveToken(); r = await driveUpload(file, "hofesh"); } else throw err; }
      $("#sgStatus").className = "status ok"; $("#sgStatus").innerHTML = `נשמר בדרייב, בתיקייה ${e(DRIVE_ROOT + " / " + driveFolderName("hofesh"))}. ` + (r && r.webViewLink ? `<a href="${e(r.webViewLink)}" target="_blank" rel="noopener">פתח בדרייב</a>` : "");
    }catch(_){ setStatus("#sgStatus", "השמירה בדרייב נכשלה. נסה שוב.", "err"); }
    b.disabled = false;
  }
});

/* ---------- הפקת הטופס החתום ---------- */
function mgrVals(res){
  return { mEnt: !!res.ent, mEntDays: res.ent ? (res.entDays || "") : "", mEntUntil: res.ent ? fmtD(res.entUntil || "") : "",
    mOk: res.decision === "approved", mNo: res.decision === "rejected", mReason: res.decision === "rejected" ? (res.reason || "") : "",
    mNote: res.note || "", mName: res.name || "", mDate: fmtD(res.date || "") };
}
async function produce(r, btn){
  btn.disabled = true; setStatus("#sgStatus", "בונה את הטופס החתום…");
  try{
    const { data, error } = await cloud.sb.from("sign_requests").select("form,result").eq("id", r.id).single();
    if(error || !data) throw new Error("load");
    const snap = data.form, res = data.result || {}, d = FORMS.hofesh.data(snap), mv = mgrVals(res);
    let msig = null, msigImg = null;
    if(res.sig){ msigImg = await loadImg(res.sig).catch(() => null); if(msigImg) msig = { bytes: b64ToBytes(res.sig.split(",")[1]), w: msigImg.naturalWidth, h: msigImg.naturalHeight }; }
    const docx = await fillTemplate(HOFESH_B64, { ...d.vals, ...mv, __msig: msig }, d.sel, await sigData());
    await pdfFonts();
    const s = store.get("att_sig"), sig = s ? await loadImg(s).catch(() => null) : null;
    const logo = await loadImg("data:image/png;base64," + HAIFA_LOGO_B64).catch(() => null);
    const { c, x } = pdfCanvas(); drawHofeshPdf(x, { ...d.pdf, vals: { ...d.pdf.vals, ...mv, __msigImg: msigImg } }, sig, logo);
    const pdf = canvasToPdf(c);
    const base = `בקשת_יציאה_לחופש_${slug(d.who) || "טופס"}_חתומה_${todayISO()}`;
    SG.files[r.id] = { docx: new File([docx], base + ".docx", { type: DOCX_MIME }), pdf: new File([pdf], base + ".pdf", { type: "application/pdf" }) };
    // שמירה בענן, בתיקיית בקשות החופש
    const stamp = new Date().toISOString().slice(0,19).replace(/[:T]/g, "-");
    await cloud.sb.storage.from(BUCKET).upload(P(`forms/hofesh/${stamp}.docx`), docx, { contentType: DOCX_MIME, upsert: true });
    await cloud.sb.storage.from(BUCKET).upload(P(`forms/hofesh/${stamp}.json`), new Blob([JSON.stringify(snap)], { type: "application/json" }), { contentType: "application/json", upsert: true });
    await cloud.sb.from("sign_requests").update({ produced_at: new Date().toISOString() }).eq("id", r.id);
    r.produced_at = new Date().toISOString(); render(); try{ renderFiles(); }catch(_){} try{ renderDash(); }catch(_){}
    setStatus("#sgStatus", "הטופס החתום מוכן ונשמר בענן. \"שלח לאחראית\" פותח את השיתוף (ג׳ימייל, וואטסאפ…).", "ok");
  }catch(_){ setStatus("#sgStatus", "הפקת הטופס החתום נכשלה. נסה שוב.", "err"); }
  btn.disabled = false;
}

/* ---------- לוח הבקרה ---------- */
function dashActs(acts){
  if(!formOn("hofesh")) return;
  const recent = Date.now() - 45 * 864e5;
  SG.list.filter(r => Date.parse(r.created_at) > recent).forEach(r => {
    const s = r.summary || {}, when = `חופש ${dm(s.from)}–${dm(s.to)}`;
    if(r.status === "approved" && !r.produced_at) acts.unshift({ text: `✍️ בקשת החופש אושרה ונחתמה – להפקה ושליחה לאחראית`, time: when, dot: "ok", go: () => setMode("hofesh") });
    else if(r.status === "rejected" && !r.produced_at) acts.unshift({ text: "בקשת החופש לא אושרה", time: when + (r.reason ? " · " + r.reason : ""), dot: "warn", go: () => setMode("hofesh") });
    else if(r.status === "pending" && Date.parse(r.expires_at) > Date.now()) acts.push({ text: "בקשת חופש ממתינה לחתימת המנהלת", time: when, dot: "warn", go: () => setMode("hofesh") });
  });
}

window.SGN = { refresh, dashActs, enter(){ refresh(); }, SG, mgrVals };
setTimeout(refresh, 2500);
setInterval(() => { if(cloud.user && document.visibilityState === "visible") refresh(); }, 60000);
document.addEventListener("visibilitychange", () => { if(document.visibilityState === "visible") refresh(); });
})();
