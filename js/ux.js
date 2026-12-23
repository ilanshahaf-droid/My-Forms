/* ================= לוח הבקרה: כרטיסי ההגדרות נפתחים ונסגרים ================= */
var DASHC = (function(){
  const KEY = "dash_open";
  const get = () => { try{ return JSON.parse(localStorage.getItem(KEY) || "[]"); }catch(_){ return []; } };
  const SUM = { s1: () => { const n = (document.querySelector("#name") || {}).value, sig = store.get("att_sig"); return (n && sig) ? "✓ " + n : "חסרים פרטים או חתימה"; },
    myForms: () => { const k = document.querySelectorAll("#mfList input:checked").length; return k ? k + " טפסים נבחרו" : "עוד לא נבחרו טפסים"; },
    uiSettings: () => "צבעים, גופן, גודל וסדר",
    dash: () => { const L = window.lastReports; if(!L) return "טוען…"; const ts = Object.values(L).map(x => x && x.t).filter(Boolean); if(!ts.length) return "עוד לא הופקו דוחות";
      const d = new Date(Math.max(...ts)); d.setHours(0,0,0,0); const t0 = new Date(); t0.setHours(0,0,0,0); const n = Math.round((t0 - d) / 864e5);
      return `${ts.length} דוחות · האחרון ${n <= 0 ? "היום" : n === 1 ? "אתמול" : "לפני " + n + " ימים"}`; },
    surveysCard: () => "יצירה, תשובות וייצוא",
    acctCard: () => { const e = (document.querySelector("#acctEmail") || {}).textContent || "", st = (document.querySelector("#syncState") || {}).textContent || ""; return [e, st].filter(Boolean).join(" · "); },
    secCard: () => { try{ const c = JSON.parse(localStorage.getItem("sec_lock") || "null"); const bio = c && c.bio && !(window.SECV && SECV.active && !SECV.bioKind); return c ? (bio ? "🔒 נעילה בקוד + 👆 אצבע" : "🔒 נעילה בקוד") : "ללא נעילה"; }catch(_){ return ""; } } };
  function set(sec, open, save){
    sec.classList.toggle("closed", !open); const h = sec.querySelector(":scope>h2"); if(h) h.setAttribute("aria-expanded", open ? "true" : "false");
    if(save){ const a = get().filter(x => x !== sec.id); if(open) a.push(sec.id); localStorage.setItem(KEY, JSON.stringify(a)); }
    sums();
  }
  function sums(){
    const a = document.querySelector("#acct"), off = !a || a.hidden; ["#acctCard", "#catAcct"].forEach(q => { const el = document.querySelector(q); if(el) el.classList.toggle("acct-off", off); });
    document.querySelectorAll(".dash-set").forEach(sec => { const h = sec.querySelector(":scope>h2"); if(!h) return;
    let sp = h.querySelector(".dset-sum"); if(!sp){ sp = document.createElement("span"); sp.className = "dset-sum"; h.appendChild(sp); }
    try{ sp.textContent = SUM[sec.id] ? SUM[sec.id]() : ""; }catch(_){} }); }
  const open0 = get();
  document.querySelectorAll(".dash-set").forEach(sec => {
    const h = sec.querySelector(":scope>h2"); if(!h) return;
    h.setAttribute("role", "button"); h.tabIndex = 0;
    const tog = () => set(sec, sec.classList.contains("closed"), true);
    h.addEventListener("click", tog); h.addEventListener("keydown", e => { if(e.key === "Enter" || e.key === " "){ e.preventDefault(); tog(); } });
    let open = open0.includes(sec.id);
    if(sec.id === "s1" && !(store.get("att_name") && store.get("att_sig"))) open = true;      // חסרים פרטים – פתוח
    if(sec.id === "myForms" && document.body.classList.contains("mf-empty")) open = true;    // עוד לא נבחרו טפסים – פתוח
    set(sec, open, false);
  });
  try{ const mo = new MutationObserver(() => sums()); ["#acct", "#syncState", "#acctEmail"].forEach(q => { const el = document.querySelector(q); if(el) mo.observe(el, { attributes: true, attributeFilter: ["hidden"], childList: true, characterData: true, subtree: true }); }); }catch(_){}
  return { open(id){ const sec = document.getElementById(id); if(sec && sec.classList.contains("dash-set")) set(sec, true, true); }, sums };
})();

/* ================= דיאלוג אישור (במקום confirm של הדפדפן) ================= */
function askConfirm(msg, o){
  o = o || {};
  return new Promise(res => {
    const d = document.createElement("dialog"); d.className = "ck-dlg ask-dlg"; d.setAttribute("aria-labelledby", "askMsg");
    const danger = o.danger !== false && /מחק|להסיר|לבטל|יימחק|יימחקו|להחליף/.test(msg);
    d.innerHTML = `<form method="dialog"><p id="askMsg" class="ask-msg"></p>
      <div class="bar"><button value="ok" class="${danger ? "danger" : "primary"}">${o.ok || (danger ? "כן, למחוק" : "אישור")}</button><button value="cancel">${o.cancel || "ביטול"}</button></div></form>`;
    d.querySelector("#askMsg").textContent = msg;
    if(!danger && !o.ok) d.querySelector('[value="ok"]').textContent = "כן";
    document.body.appendChild(d);
    d.addEventListener("close", () => { res(d.returnValue === "ok"); d.remove(); });
    d.showModal(); d.querySelector('[value="cancel"]').focus();
  });
}

/* ================= פרטיות ואבטחה: נעילה בקוד ומחיקת נתונים מקומיים ================= */
var SEC = (function(){
  const $s = s => document.querySelector(s);
  const KEY = "sec_lock";   // {salt, hash, mins} – רק תקציר של הקוד, לא הקוד עצמו
  const enc = new TextEncoder();
  const hex = b => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, "0")).join("");
  async function hashPin(pin, salt){
    const k = await crypto.subtle.importKey("raw", enc.encode(pin), "PBKDF2", false, ["deriveBits"]);
    return hex(await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: enc.encode(salt), iterations: 150000 }, k, 256));
  }
  const cfg = () => { try{ return JSON.parse(localStorage.getItem(KEY) || "null"); }catch(_){ return null; } };
  let last = Date.now(), hiddenAt = 0, locked = false, fails = 0, waitUntil = 0;

  /* --- מסך הנעילה --- */
  const ov = document.createElement("div"); ov.id = "lockScreen"; ov.hidden = true; ov.setAttribute("role", "dialog"); ov.setAttribute("aria-modal", "true"); ov.setAttribute("aria-labelledby", "lkTitle");
  ov.innerHTML = `<div class="lk-box"><div class="lk-ico" aria-hidden="true">🔒</div><h2 id="lkTitle">האפליקציה נעולה</h2>
    <p class="hint" style="margin:0 0 12px">הקלד את קוד הנעילה כדי להמשיך.</p>
    <input type="password" id="lkPin" inputmode="numeric" autocomplete="off" maxlength="8" aria-label="קוד נעילה" dir="ltr">
    <div class="bar" style="justify-content:center"><button type="button" class="primary" id="lkGo">פתיחה</button></div>
    <button type="button" class="lk-bio" id="lkBio" hidden><span aria-hidden="true">👆</span> פתיחה בטביעת אצבע</button>
    <div class="status" id="lkStatus" role="status" aria-live="assertive"></div>
    <button type="button" class="x" id="lkForgot">שכחתי את הקוד</button></div>`;
  document.body.appendChild(ov);
  function lock(noAuto){
    const c = cfg(); if(!c || locked) return;
    if((window.SECV && SECV.active)){ SECV.lockNow(); return; }   // נתונים מוצפנים: מוחקים מהזיכרון וחוזרים למסך הפתיחה
    locked = true; ov.hidden = false; document.body.classList.add("is-locked"); document.documentElement.classList.remove("pre-lock");
    document.querySelectorAll("dialog[open]").forEach(d => { try{ d.close(); }catch(_){} });
    $s("#lkPin").value = ""; setStatus("#lkStatus", ""); $s("#lkBio").hidden = !c.bio;
    if(c.bio){ if(!noAuto && document.visibilityState === "visible") bioUnlock(); }   // מבקש את האצבע מיד
    else setTimeout(() => $s("#lkPin").focus(), 50);
  }
  async function tryUnlock(){
    const c = cfg(); if(!c){ unlock(); return; }
    if(Date.now() < waitUntil) return setStatus("#lkStatus", `יותר מדי ניסיונות. אפשר לנסות שוב בעוד ${Math.ceil((waitUntil - Date.now()) / 1000)} שניות.`, "err");
    const pin = $s("#lkPin").value.trim(); if(!pin) return;
    if(await hashPin(pin, c.salt) === c.hash){ fails = 0; unlock(); if(window.SECV && !SECV.active){ try{ await SECV.enable(pin); render(); }catch(e){ console.error(e); } } return; }
    fails++; $s("#lkPin").value = "";
    if(fails >= 5){ waitUntil = Date.now() + 30000 * Math.pow(2, Math.min(fails - 5, 4)); setStatus("#lkStatus", "הקוד שגוי. יש להמתין לפני ניסיון נוסף.", "err"); }
    else setStatus("#lkStatus", "הקוד שגוי.", "err");
  }
  function unlock(){ locked = false; ov.hidden = true; document.body.classList.remove("is-locked"); last = Date.now(); }
  /* --- טביעת אצבע / זיהוי פנים (WebAuthn): הטלפון מאמת, והאפליקציה מקבלת רק "אושר" --- */
  const b64u = b => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  const unb64u = s => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((s.length + 3) % 4)), c => c.charCodeAt(0));
  const rnd = n => crypto.getRandomValues(new Uint8Array(n));
  async function bioAvail(){ try{ return !!(window.PublicKeyCredential && await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable()); }catch(_){ return false; } }
  async function bioCreate(){
    const cred = await navigator.credentials.create({ publicKey: {
      challenge: rnd(32), rp: { name: "הטפסים שלי" },
      user: { id: rnd(16), name: "נעילת הטפסים שלי", displayName: "נעילת הטפסים שלי" },
      pubKeyCredParams: [{ type: "public-key", alg: -7 }, { type: "public-key", alg: -257 }],
      authenticatorSelection: { authenticatorAttachment: "platform", userVerification: "required", residentKey: "discouraged" },
      timeout: 60000, attestation: "none" } });
    return b64u(cred.rawId);
  }
  async function bioCheck(id){
    const a = await navigator.credentials.get({ publicKey: { challenge: rnd(32), allowCredentials: [{ type: "public-key", id: unb64u(id), transports: ["internal"] }], userVerification: "required", timeout: 60000 } });
    const ad = new Uint8Array(a.response.authenticatorData);
    return !!(ad[32] & 0x04);   // הדגל UV: הטלפון אימת את המשתמש (אצבע/פנים)
  }
  let bioBusy = false;
  async function bioUnlock(){
    const c = cfg(); if(!c || !c.bio || bioBusy) return; bioBusy = true;
    try{ if(await bioCheck(c.bio)){ fails = 0; unlock(); } else setStatus("#lkStatus", "האימות לא הושלם. אפשר להקליד את הקוד.", "err"); }
    catch(e){ if(e && e.name !== "NotAllowedError" && e.name !== "AbortError") setStatus("#lkStatus", "טביעת האצבע לא זמינה כרגע. אפשר להקליד את הקוד.", "err"); }
    finally{ bioBusy = false; }
  }
  $s("#lkGo").onclick = tryUnlock;
  $s("#lkBio").onclick = bioUnlock;
  $s("#lkPin").addEventListener("keydown", e => { if(e.key === "Enter") tryUnlock(); });
  $s("#lkForgot").onclick = async () => {
    if(await askConfirm("בלי הקוד אי אפשר לפתוח את הנעילה. אפשר למחוק את כל הנתונים מהמכשיר הזה ולהתחבר מחדש – מה שנשמר בענן לא יימחק. למחוק?", { ok: "מחיקה והתחברות מחדש" })) wipe();
  };
  /* --- נעילה אוטומטית: אחרי זמן ללא פעילות, וכשחוזרים לאפליקציה אחרי זמן --- */
  ["pointerdown", "keydown", "touchstart", "wheel"].forEach(t => addEventListener(t, () => { if(!locked) last = Date.now(); }, { passive: true, capture: true }));
  setInterval(() => { const c = cfg(); if(c && !locked && Date.now() - last > c.mins * 60000) lock(); }, 15000);
  document.addEventListener("visibilitychange", () => {
    const c = cfg(); if(!c) return;
    if(document.visibilityState === "hidden") hiddenAt = Date.now();
    else if(hiddenAt && Date.now() - hiddenAt > c.mins * 60000) lock();
  });
  /* בפתיחת האפליקציה – תמיד נעול. אם בקשת טביעת האצבע כבר יצאה בתחילת הטעינה, מחכים לתשובה שלה */
  if(cfg() && !(window.SECV && SECV.active)){
    if(window.__bioEarly){
      locked = true; document.body.classList.add("is-locked");
      window.__bioEarly.then(ok => { window.__bioEarly = null; locked = false;
        if(ok){ document.documentElement.classList.remove("pre-lock"); document.body.classList.remove("is-locked"); last = Date.now(); }
        else lock(true); });   // בוטל/נכשל – מסך הנעילה עם הכפתור והקוד, בלי לקפוץ שוב
    } else lock();
  }

  /* --- מחיקת כל הנתונים המקומיים --- */
  /* מוחק רק את הנתונים של "הטפסים שלי". לא נוגע באפליקציות האחרות באותו דומיין, ולא מנתק את החשבון המשותף להן */
  async function wipe(){
    if(window.SECV) await SECV.wipeLocal();
    else {   // גיבוי אם vault.js לא נטען: מוחקים רק את המפתחות של האפליקציה הזו
      const own = /^(att_|ck_|hd_|rk_|ds_|sec_|stu_|fav_|my_forms$|ui_prefs$|dash_open$|maanak_|hofesh_|absence_|outside_|custom_|ab_attach$|drv_|ckFmt$)/, ks = [];
      for(let i = 0; i < localStorage.length; i++){ const k = localStorage.key(i); if(k && own.test(k)) ks.push(k); }
      ks.forEach(k => localStorage.removeItem(k)); ["sv_h", "drv_tok"].forEach(k => { try{ sessionStorage.removeItem(k); }catch(_){} });
    }
    location.replace(location.pathname);
  }

  /* --- כרטיס ההגדרות --- */
  function render(){
    const c = cfg();
    $s("#secOn").checked = !!c; $s("#secMins").value = String(c ? c.mins : 5);
    $s("#secPinBox").hidden = true; $s("#secChange").hidden = !c; $s("#secLockNow").hidden = !c;
    const bioLost = !!(c && c.bio && window.SECV && SECV.active && !SECV.bioKind);   // הופעל לפני ההצפנה – צריך להפעיל מחדש
    $s("#secBio").checked = !!(c && c.bio) && !bioLost; $s("#secBioRow").hidden = true;
    const enc = (window.SECV && SECV.active), bk = window.SECV ? SECV.bioKind : null;
    $s("#secEnc").hidden = !c;
    const weak = c && !(c.len >= 6);
    $s("#secEnc").innerHTML = enc ? "🔐 <b>הנתונים במכשיר מוצפנים</b> – פרטים, חתימה, טיוטות ואישורים נשמרים רק מוצפנים, ונפתחים רק בקוד" + (c && c.bio ? (bk === "prf" ? " או בטביעת האצבע." : ".<br><small>טביעת האצבע במכשיר הזה פותחת בהגנה בסיסית (המכשיר לא תומך בהצפנה דרך האצבע). להגנה מלאה – כיבוי האצבע ופתיחה בקוד בלבד.</small>") : ".")
      : "⚠️ <b>הנתונים עוד לא מוצפנים.</b> כדי להצפין – \"החלפת קוד\" ושמירה (אפשר להזין את אותו הקוד).";
    if(weak) $s("#secEnc").innerHTML += "<br><small>⚠️ הקוד הנוכחי קצר מ-6 ספרות. מומלץ \"החלפת קוד\" לקוד של 6 ספרות לפחות.</small>";
    if(c) bioAvail().then(ok => { $s("#secBioRow").hidden = !ok; });
  }
  $s("#secOn").addEventListener("change", async e => {
    if(e.target.checked){ $s("#secPinBox").hidden = false; $s("#secPin1").value = $s("#secPin2").value = ""; $s("#secPin1").focus(); e.target.checked = false; return; }
    if(!(await askConfirm("לבטל את הנעילה בקוד?", { ok: "ביטול הנעילה", danger: false }))){ e.target.checked = true; return; }
    try{ if((window.SECV && SECV.active)) await SECV.disable(); }catch(err){ setStatus("#secStatus", "לא הצלחתי לבטל את ההצפנה.", "err"); e.target.checked = true; return; }
    localStorage.removeItem(KEY); setStatus("#secStatus", "הנעילה בוטלה, והנתונים חזרו לשמירה רגילה במכשיר.", "ok"); render();
  });
  $s("#secChange").onclick = () => { $s("#secPinBox").hidden = false; $s("#secPin1").value = $s("#secPin2").value = ""; $s("#secPin1").focus(); };
  $s("#secSave").onclick = async () => {
    const a = $s("#secPin1").value.trim(), b = $s("#secPin2").value.trim();
    if(!/^\d{6,8}$/.test(a)) return setStatus("#secStatus", "הקוד צריך להיות 6 עד 8 ספרות (קוד קצר יותר קל לפיצוח).", "err");
    if(a !== b) return setStatus("#secStatus", "שני הקודים לא זהים.", "err");
    const salt = hex(crypto.getRandomValues(new Uint8Array(16)));
    const old = cfg();
    setStatus("#secStatus", "מצפין את הנתונים…");
    try{ if(window.SECV) await (SECV.active ? SECV.changePin(a) : SECV.enable(a)); }
    catch(err){ return setStatus("#secStatus", "ההצפנה נכשלה, ושום דבר לא נמחק: " + ((err && err.message) || err), "err"); }
    localStorage.setItem(KEY, JSON.stringify({ salt, hash: await hashPin(a, salt), len: a.length, mins: +$s("#secMins").value || 5, ...(old && old.bio && SECV.bioKind ? { bio: old.bio } : {}) }));
    setStatus("#secStatus", "✓ הנעילה הופעלה והנתונים במכשיר הוצפנו. בפתיחה הבאה של האפליקציה, או אחרי זמן ללא שימוש, יתבקש הקוד.", "ok"); render();
  };
  $s("#secMins").addEventListener("change", () => { const c = cfg(); if(c){ c.mins = +$s("#secMins").value || 5; localStorage.setItem(KEY, JSON.stringify(c)); setStatus("#secStatus", "נשמר.", "ok"); } });
  $s("#secLockNow").onclick = lock;
  $s("#secBio").addEventListener("change", async e => {
    const c = cfg(); if(!c){ e.target.checked = false; return; }
    if(e.target.checked){
      try{
        if((window.SECV && SECV.active)){ const r = await SECV.enableBio(); c.bio = r.cred; } else c.bio = await bioCreate();
        localStorage.setItem(KEY, JSON.stringify(c)); render(); $s("#secBio").checked = true;
        setStatus("#secStatus", "✓ טביעת האצבע הופעלה. בפעם הבאה שהאפליקציה תינעל, אפשר לפתוח אותה באצבע.", "ok"); }
      catch(err){ e.target.checked = false; setStatus("#secStatus", err && err.name === "NotAllowedError" ? "ההפעלה בוטלה." : "לא הצלחתי להפעיל טביעת אצבע במכשיר הזה (" + ((err && err.name) || "שגיאה") + ").", "err"); }
    } else { delete c.bio; if(window.SECV) SECV.disableBio(); localStorage.setItem(KEY, JSON.stringify(c)); render(); setStatus("#secStatus", "הפתיחה בטביעת אצבע כובתה. הקוד ממשיך לעבוד.", "ok"); }
  });
  $s("#secWipe").onclick = async () => {
    if(await askConfirm("למחוק מהמכשיר הזה את כל מה ש״הטפסים שלי״ שמרה בו: פרטים אישיים, חתימה, טיוטות והגדרות? מה שנשמר בענן לא יימחק. האפליקציות האחרות שלך לא מושפעות.", { ok: "מחיקה מהמכשיר" })) wipe();
  };
  render();
  /* טביעת אצבע שהופעלה לפני שהנתונים הוצפנו לא יכולה לפתוח את הכספת – מציעים להפעיל אותה מחדש, פעם אחת */
  setTimeout(async () => {
    const c = cfg();
    if(!(c && c.bio && window.SECV && SECV.active && !SECV.bioKind) || sessionStorage.getItem("sec_bio_asked")) return;
    sessionStorage.setItem("sec_bio_asked", "1");
    if(!(await askConfirm("הנתונים במכשיר מוצפנים עכשיו, ולכן צריך להפעיל מחדש את הפתיחה בטביעת אצבע (פעם אחת). להפעיל עכשיו?", { ok: "👆 הפעלה", cancel: "לא עכשיו", danger: false }))) return;
    try{ const r = await SECV.enableBio(); c.bio = r.cred; localStorage.setItem(KEY, JSON.stringify(c)); render(); if(window.DASHC) DASHC.sums();
      setStatus("#secStatus", "✓ טביעת האצבע הופעלה מחדש. בפעם הבאה אפשר לפתוח באצבע.", "ok"); }
    catch(err){ delete c.bio; localStorage.setItem(KEY, JSON.stringify(c)); render(); if(window.DASHC) DASHC.sums(); }
  }, 1200);
  return { lock, wipe };
})();

/* ================= ניווט: חיפוש, מועדפים והמשך טיוטה ================= */
var NAV = (function(){
  const $s = s => document.querySelector(s);
  const cards = () => [...document.querySelectorAll("#formsList .form-card-btn[data-open]")].filter(b => !b.hidden && b.style.display !== "none");
  const info = b => ({ k: b.dataset.open, icon: (b.querySelector(".ficon") || {}).textContent || "", t: (b.querySelector(".ft") || {}).textContent || "", d: (b.querySelector(".fd") || {}).textContent || "" });
  const favs = () => { try{ return JSON.parse(store.get("fav_forms") || "[]"); }catch(_){ return []; } };
  const setFavs = a => store.set("fav_forms", JSON.stringify(a));
  const norm = s => String(s).toLowerCase().replace(/["'״׳]/g, "");
  const open = k => { const b = document.querySelector(`.form-card-btn[data-open="${k}"]`); if(b) b.click(); else setMode(k); };
  /* כוכב מועדפים על כל כרטיס טופס */
  function stars(){
    const f = favs();
    document.querySelectorAll("#formsList .form-card-btn[data-open]").forEach(b => {
      let s = b.querySelector(".fav-star");
      if(!s){ s = document.createElement("span"); s.className = "fav-star"; s.setAttribute("role", "button"); s.tabIndex = 0; b.appendChild(s);
        const tog = ev => { ev.stopPropagation(); ev.preventDefault(); const a = favs(), k = b.dataset.open, i = a.indexOf(k); if(i >= 0) a.splice(i, 1); else a.push(k); setFavs(a); refresh(); };
        s.addEventListener("click", tog); s.addEventListener("keydown", ev => { if(ev.key === "Enter" || ev.key === " ") tog(ev); }); }
      const on = f.includes(b.dataset.open); s.textContent = on ? "★" : "☆"; s.classList.toggle("on", on);
      s.setAttribute("aria-label", (on ? "הסרה מהמועדפים: " : "הוספה למועדפים: ") + info(b).t); s.setAttribute("aria-pressed", on ? "true" : "false");
    });
  }
  /* טיוטות פתוחות */
  function drafts(){
    const out = [];
    try{ const st = formStates(); Object.keys(st).forEach(k => { if(st[k] === "pending") out.push(k); }); }catch(_){}
    try{ const h = JSON.parse(localStorage.getItem("hd_draft") || "null"); if(h && h.rows && h.rows.some(r => r && (r.date || r.name || r.content))) out.push("hadracha"); }catch(_){}
    try{ const r = JSON.parse(localStorage.getItem("rk_draft") || "null"); if(r && r.rows && r.rows.length) out.push("rikuz"); }catch(_){}
    return [...new Set(out)].filter(k => cards().some(b => b.dataset.open === k));
  }
  const chip = (x, cls) => `<button type="button" class="qn-chip ${cls || ""}" data-k="${x.k}"><span aria-hidden="true">${x.icon}</span> ${x.t.replace(/[<>&]/g, "")}</button>`;
  function renderQuick(){
    const all = cards().map(info), by = Object.fromEntries(all.map(x => [x.k, x]));
    const f = favs().filter(k => by[k]), dr = drafts();
    $s("#qnFavs").innerHTML = f.length ? f.map(k => chip(by[k])).join("") : '<span class="hint" style="margin:0">מסמנים ☆ ליד טופס ברשימת הטפסים, והוא יופיע כאן.</span>';
    $s("#qnDraftsRow").hidden = !dr.length;
    $s("#qnDrafts").innerHTML = dr.map(k => chip(by[k], "draft")).join("");
  }
  function search(q, box){
    q = norm(q.trim()); const el = $s(box);
    if(!q){ el.innerHTML = ""; el.hidden = true; return; }
    const hits = cards().map(info).filter(x => norm(x.t + " " + x.d).includes(q));
    el.hidden = false;
    el.innerHTML = hits.length ? hits.map(x => `<button type="button" class="qn-hit" data-k="${x.k}"><span aria-hidden="true">${x.icon}</span><span><b>${x.t}</b><small>${x.d}</small></span></button>`).join("")
      : '<div class="hint" style="margin:6px 0">לא נמצא טופס מתאים.</div>';
  }
  $s("#flSearch").addEventListener("input", e => {
    const q = norm(e.target.value.trim());
    document.querySelectorAll("#formsList .form-card-btn[data-open]").forEach(b => { const x = info(b); b.classList.toggle("fl-hide", !!q && !norm(x.t + " " + x.d).includes(q)); });
    const any = !q || cards().some(b => !b.classList.contains("fl-hide")); $s("#flNone").hidden = any;
  });
  document.addEventListener("click", e => { const b = e.target.closest(".qn-chip,.qn-hit"); if(!b) return; open(b.dataset.k); });
  function refresh(){ try{ stars(); renderQuick(); }catch(e){ console.error(e); } }
  return { refresh };
})();

/* ================= בדיקה לפני הפקה: שדות חסרים + תצוגה מקדימה ================= */
var PRE = (function(){
  const $s = s => document.querySelector(s);
  const vis = el => !!(el.offsetParent || el.getClientRects().length);
  function labelOf(el){
    let t = "";
    if(el.id){ const l = document.querySelector(`label[for="${el.id}"]`); if(l) t = l.textContent; }
    if(!t){ const l = el.closest("label"); if(l) t = l.textContent; }
    if(!t){ let p = el.previousElementSibling; while(p && !t){ if(p.matches("label,.f")) t = p.textContent; p = p.previousElementSibling; } }
    if(!t){ const fs = el.closest("fieldset"); const lg = fs && fs.querySelector("legend"); if(lg) t = lg.textContent; }
    return (t || el.placeholder || el.getAttribute("aria-label") || "שדה ללא כותרת").replace(/\s+/g, " ").replace(/[:*]\s*$/, "").trim();
  }
  function issues(k){
    const F = FORMS[k], out = [];
    let d = null; try{ d = F.data(readForm(k)); }catch(e){ out.push({ msg: (e && e.message) || "שגיאה בקריאת הטופס", hard: true }); }
    if(d && d.error) out.push({ msg: d.error, hard: true });
    if(d && d.warn) d.warn.forEach(w => out.push({ msg: w }));
    if(!store.get("att_sig")) out.push({ msg: "אין חתימה שמורה – הקובץ ייצא בלי חתימה.", go: "#s1" });
    const empty = [];
    (F.sections || []).forEach(sel => { const sec = $s(sel); if(!sec) return;
      sec.querySelectorAll("input,select,textarea").forEach(el => {
        if(["checkbox", "radio", "hidden", "file", "button", "submit"].includes(el.type) || el.disabled || el.readOnly || !vis(el) || el.dataset.optional != null) return;
        if(!String(el.value || "").trim()) empty.push({ msg: labelOf(el), el });
      });
      sec.querySelectorAll("fieldset").forEach(fs => {   // קבוצת בחירה בלי שום סימון
        const r = fs.querySelectorAll('input[type="radio"]'); if(!r.length || !vis(fs)) return;
        if(![...r].some(x => x.checked)) empty.push({ msg: labelOf(r[0]) + " – לא נבחרה אפשרות", el: r[0] });
      });
    });
    return { list: out, empty, d };
  }
  function jump(el){
    dlg.close("fix");
    setTimeout(() => { el.scrollIntoView({ behavior: "smooth", block: "center" }); el.classList.add("pre-flash"); setTimeout(() => el.classList.remove("pre-flash"), 2200); try{ el.focus({ preventScroll: true }); }catch(_){} }, 60);
  }
  const dlg = document.createElement("dialog"); dlg.className = "ck-dlg pre-dlg"; dlg.setAttribute("aria-labelledby", "preTitle");
  dlg.innerHTML = `<form method="dialog"><div class="pre-top"><h3 id="preTitle">בדיקה לפני הפקה</h3><button value="cancel" class="x" aria-label="סגירה">✕</button></div>
    <div id="preBody" role="status" aria-live="polite"></div>
    <details class="pre-prev" id="prePrevBox"><summary>👁 תצוגה מקדימה של הטופס</summary><div id="prePrev"><div class="hint">טוען…</div></div></details>
    <div class="bar"><button value="ok" class="primary" id="preOk">הפקת הקובץ</button><button value="fix">חזרה לטופס</button></div></form>`;
  document.body.appendChild(dlg);
  let current = null;
  dlg.querySelector("#prePrevBox").addEventListener("toggle", async e => {
    if(!e.target.open || !current || current.done) return; current.done = true;
    const box = $s("#prePrev");
    try{
      const blob = await buildPdf(current.k, current.d.pdf);
      await (window.pdfjsLib ? Promise.resolve() : new Promise((r, j) => { const s = document.createElement("script"); s.src = "lib/pdf.min.js"; s.onload = r; s.onerror = j; document.head.appendChild(s); }));
      pdfjsLib.GlobalWorkerOptions.workerSrc = "lib/pdf.worker.min.js";
      const pdf = await pdfjsLib.getDocument({ data: new Uint8Array(await blob.arrayBuffer()) }).promise; box.innerHTML = "";
      for(let n = 1; n <= Math.min(pdf.numPages, 3); n++){
        const pg = await pdf.getPage(n), vp = pg.getViewport({ scale: 1.4 }), c = document.createElement("canvas");
        c.width = vp.width; c.height = vp.height; await pg.render({ canvasContext: c.getContext("2d"), viewport: vp }).promise; box.appendChild(c);
      }
      if(pdf.numPages > 3) box.insertAdjacentHTML("beforeend", `<div class="hint">ועוד ${pdf.numPages - 3} עמודים…</div>`);
    }catch(err){ box.innerHTML = '<div class="hint">אין תצוגה מקדימה לטופס הזה.</div>'; }
  });
  dlg.querySelector("#preBody").addEventListener("click", e => {
    const b = e.target.closest("[data-i]"); if(!b) return; e.preventDefault();
    const it = current.all[+b.dataset.i]; if(it.el) jump(it.el); else if(it.go){ dlg.close("fix"); setMode("dash"); setTimeout(() => { if(window.DASHC) DASHC.open(it.go.slice(1)); const t = $s(it.go); if(t) t.scrollIntoView({ behavior: "smooth" }); }, 80); }
  });
  function check(k){
    return new Promise(res => {
      const r = issues(k), all = [...r.list, ...r.empty]; current = { k, d: r.d, all, done: false };
      const hard = r.list.some(x => x.hard);
      const li = (x, i) => `<li><button type="button" class="pre-it ${x.hard ? "hard" : ""}" data-i="${i}">${String(x.msg).replace(/[<>&]/g, "")}${x.el || x.go ? ' <span aria-hidden="true">‹</span>' : ""}</button></li>`;
      let h = "";
      if(!all.length) h = '<p class="pre-ok">✓ כל השדות מלאים. אפשר להפיק.</p>';
      if(r.list.length) h += `<p class="pre-h">${hard ? "צריך לתקן לפני ההפקה:" : "שים לב:"}</p><ul class="pre-list">${r.list.map((x, i) => li(x, i)).join("")}</ul>`;
      if(r.empty.length) h += `<p class="pre-h">שדות ריקים (${r.empty.length}) – לחיצה קופצת לשדה. ייתכן שחלקם לא חובה:</p><ul class="pre-list">${r.empty.map((x, i) => li(x, r.list.length + i)).join("")}</ul>`;
      $s("#preBody").innerHTML = h;
      const ok = $s("#preOk"); ok.disabled = hard || !r.d; ok.textContent = all.length && !hard ? "הפקה בכל זאת" : "הפקת הקובץ";
      dlg.querySelector("#prePrevBox").open = false; $s("#prePrev").innerHTML = '<div class="hint">טוען…</div>';
      dlg.addEventListener("close", () => res(dlg.returnValue === "ok"), { once: true });
      dlg.showModal();
    });
  }
  return { check };
})();
