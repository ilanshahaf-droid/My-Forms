/* ================= הכספת המקומית: הצפנת הנתונים הרגישים במכשיר =================
   נטען ראשון ב-<head>, לפני כל קוד אחר.
   כשהנעילה פעילה, הפרטים האישיים, החתימה, הטיוטות והאישור הרפואי נשמרים ב-localStorage רק מוצפנים
   (AES-GCM 256, מפתח אקראי). המפתח עצמו נשמר עטוף פעמיים: בקוד (PBKDF2, 250,000 סבבים) ובטביעת האצבע
   (WebAuthn PRF כשהמכשיר תומך; אחרת "מפתח מכשיר" שמור ב-IndexedDB – הגנה בסיסית בלבד).
   כשהאפליקציה נפתחת: מסך פתיחה קטן בלבד (שאר הדף לא רץ), ואחרי הפתיחה – טעינה מחדש עם הנתונים בזיכרון.
   המעבר ממסך הפתיחה לאפליקציה קורה באותו חלון, בלי טעינה מחדש: הנתונים מפוענחים לזיכרון, והאפליקציה נכתבת לתוך הדף
   (document.open). כך הנתונים המפוענחים והמפתח לא נכתבים לשום אחסון – לא localStorage ולא sessionStorage.
   נעילה = מחיקת הזיכרון וטעינה מחדש של הדף.
   חשוב: כל האפליקציות ב-ilanshahaf-droid.github.io חולקות את אותו localStorage – לכן מוצפנים רק מפתחות של האפליקציה הזו,
   ולא טוקן ההתחברות של Supabase (שמשותף לאפליקציות האחרות). */
var SECV = (window.SECV && window.SECV.active) ? window.SECV : (function(){   // אחרי פתיחה – הקובץ נטען שוב בדף החדש; משאירים את הכספת הפתוחה
  "use strict";
  var SENS = /^(att_name|att_tz|att_sig|att_school|maanak_form2|hofesh_form|absence_form|outside_form|custom_form|hd_draft|hd_mentees|hd_sched|rk_draft|rk_insts|ab_attach|stu_fixed|ck_entries|ck_outbox|ck_today|ck_wps|ck_wp|ck_open)$/;
  var DRAFT = /^(maanak_form2|hofesh_form|absence_form|outside_form|custom_form|hd_draft|rk_draft)$/;
  var EXPIRE_DAYS = 60;                       // טיוטה שלא נגעו בה 60 יום נמחקת
  var VKEY = "sec_vault", TKEY = "sec_draft_times", HKEY = "sv_h";
  var LS = window.localStorage, SS = window.sessionStorage, SP = Storage.prototype;
  var oGet = SP.getItem, oSet = SP.setItem, oRem = SP.removeItem;
  var raw = { get: function(k){ return oGet.call(LS, k); }, set: function(k, v){ oSet.call(LS, k, v); }, rem: function(k){ oRem.call(LS, k); } };
  var enc = new TextEncoder(), dec = new TextDecoder();
  function b64(u8){ u8 = new Uint8Array(u8); var s = ""; for(var i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return btoa(s); }
  function unb64(s){ var b = atob(s), u = new Uint8Array(b.length); for(var i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u; }
  function b64u(u8){ return b64(u8).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""); }
  function unb64u(s){ s = s.replace(/-/g, "+").replace(/_/g, "/"); return unb64(s + "===".slice((s.length + 3) % 4)); }
  function rnd(n){ return crypto.getRandomValues(new Uint8Array(n)); }
  var C = crypto.subtle;
  function aesKey(bytes, usages){ return C.importKey("raw", bytes, { name: "AES-GCM" }, false, usages || ["encrypt", "decrypt"]); }
  async function seal(key, u8){ var iv = rnd(12); return { iv: b64(iv), ct: b64(await C.encrypt({ name: "AES-GCM", iv: iv }, key, u8)) }; }
  async function open(key, box){ return new Uint8Array(await C.decrypt({ name: "AES-GCM", iv: unb64(box.iv) }, key, unb64(box.ct))); }
  async function pinKek(pin, salt){
    var base = await C.importKey("raw", enc.encode(pin), "PBKDF2", false, ["deriveKey"]);
    return C.deriveKey({ name: "PBKDF2", hash: "SHA-256", salt: unb64(salt), iterations: 250000 }, base, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
  }
  /* ---------- מפתח מכשיר (לטביעת אצבע בלי PRF) ---------- */
  function idb(){ return new Promise(function(res, rej){ var r = indexedDB.open("sv_dev", 1); r.onupgradeneeded = function(){ r.result.createObjectStore("k"); }; r.onsuccess = function(){ res(r.result); }; r.onerror = function(){ rej(r.error); }; }); }
  async function devKey(create){
    var db = await idb();
    var k = await new Promise(function(res){ var q = db.transaction("k").objectStore("k").get("dev"); q.onsuccess = function(){ res(q.result || null); }; q.onerror = function(){ res(null); }; });
    if(!k && create){ k = await C.generateKey({ name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
      await new Promise(function(res, rej){ var tx = db.transaction("k", "readwrite"); tx.objectStore("k").put(k, "dev"); tx.oncomplete = res; tx.onerror = function(){ rej(tx.error); }; }); }
    db.close(); return k;
  }

  var V = null; try{ V = JSON.parse(raw.get(VKEY) || "null"); }catch(_){ V = null; }
  var M = null, K = null, Kraw = null;       // המפה המפוענחת, המפתח, והמפתח הגולמי (לזיכרון בלבד)
  var mode = V ? "cold" : "plain", wiped = false;

  /* ---------- תפוגת טיוטות + רישום זמן שינוי ---------- */
  var times = {}; try{ times = JSON.parse(raw.get(TKEY) || "{}"); }catch(_){ times = {}; }
  function touch(k){ if(DRAFT.test(k)){ times[k] = Date.now(); try{ raw.set(TKEY, JSON.stringify(times)); }catch(_){} } }
  function expired(k){ return DRAFT.test(k) && times[k] && Date.now() - times[k] > EXPIRE_DAYS * 864e5; }

  /* ---------- כתיבה מוצפנת (מאחדת כתיבות רצופות) ---------- */
  var busy = false, dirty = false;
  async function persist(){
    if(!K || !V) return; if(busy){ dirty = true; return; }
    busy = true;
    try{ do{ dirty = false; var box = await seal(K, enc.encode(JSON.stringify(M))); V.iv = box.iv; V.ct = box.ct; raw.set(VKEY, JSON.stringify(V)); } while(dirty); }
    catch(e){ console.error("vault persist", e); }
    busy = false;
  }

  /* ---------- עקיפת localStorage למפתחות הרגישים ---------- */
  SP.getItem = function(k){
    if(this === LS && mode === "open" && SENS.test(k)) return Object.prototype.hasOwnProperty.call(M, k) ? M[k] : null;
    return oGet.call(this, k);
  };
  SP.setItem = function(k, v){
    if(this === LS){ if(wiped && OWN.test(k)) return; touch(k); if(mode === "open" && SENS.test(k)){ M[k] = String(v); persist(); return; } if(mode === "cold" && SENS.test(k)) return; }
    return oSet.call(this, k, v);
  };
  SP.removeItem = function(k){
    if(this === LS){ if(mode === "open" && SENS.test(k)){ delete M[k]; persist(); return; } if(mode === "cold" && SENS.test(k)) return; }
    return oRem.call(this, k);
  };

  /* ---------- מצב רגיל (בלי נעילה): רק תפוגת טיוטות ---------- */
  if(mode === "plain"){ var ch = false; Object.keys(times).forEach(function(k){ if(expired(k)){ raw.rem(k); delete times[k]; ch = true; } }); if(ch) try{ raw.set(TKEY, JSON.stringify(times)); }catch(_){} }

  /* ---------- אחרי פתיחה: הנתונים עוברים מהדף הקודם בזיכרון, ונמחקים מיד מ-sessionStorage ---------- */
  try{ oRem.call(SS, HKEY); }catch(_){}   // שארית מגרסה קודמת, אם יש

  /* ---------- מסך הפתיחה (כשהכספת נעולה): שאר הדף לא נטען בכלל ---------- */
  async function unwrapWith(kek, box){ return open(kek, box); }
  /* שלב 1: פענוח (נכשל = קוד/אצבע שגויים) */
  async function decryptAll(keyBytes){
    var k = await aesKey(keyBytes);
    return { k: k, m: JSON.parse(dec.decode(await open(k, V))) };
  }
  /* שלב 2: טעינת האפליקציה לתוך אותו חלון (נכשל = בעיית רשת/מטמון, לא הקוד) */
  async function finish(keyBytes, got){
    var res = await fetch(location.pathname + location.search, { credentials: "same-origin" }).catch(function(){ return null; });
    if(!res || !res.ok) res = await caches.match("./index.html", { ignoreSearch: true });
    if(!res) throw new Error("LOAD");
    var html = await res.text();
    var m = got.m;
    Object.keys(m).forEach(function(x){ if(expired(x)) delete m[x]; });
    /* מיגרציה: מפתח רגיש שעדיין שמור גלוי (מגרסה קודמת, או שנוסף לרשימה) – נספג לכספת והעותק הגלוי נמחק */
    var stray = [];
    for(var i = 0; i < LS.length; i++){ var key = LS.key(i); if(key && SENS.test(key)) stray.push(key); }
    stray.forEach(function(key){ if(!Object.prototype.hasOwnProperty.call(m, key)){ var v = oGet.call(LS, key); if(v != null) m[key] = v; } });
    M = m; K = got.k; Kraw = keyBytes; mode = "open";       // הכספת פתוחה – רק בזיכרון של החלון הזה
    if(stray.length){ await persist(); stray.forEach(function(key){ raw.rem(key); }); }
    try{ oRem.call(LS, "sec_fails"); }catch(_){}
    document.open(); document.write(html); document.close();   // האפליקציה נטענת לתוך אותו חלון
  }
  var LOAD_MSG = "הקוד נכון, אבל טעינת האפליקציה נכשלה. בדוק את החיבור לאינטרנט ונסה שוב.";
  async function bioGet(){
    var cred = V.bio && V.bio.cred; if(!cred) throw new Error("no bio");
    var pk = { challenge: rnd(32), allowCredentials: [{ type: "public-key", id: unb64u(cred), transports: ["internal", "hybrid"] }], userVerification: "required", timeout: 60000 };
    if(V.bio.kind === "prf") pk.extensions = { prf: { eval: { first: unb64(V.bio.salt) } } };
    var a = await navigator.credentials.get({ publicKey: pk });
    if(!(new Uint8Array(a.response.authenticatorData)[32] & 4)) throw new Error("not verified");
    if(V.bio.kind === "prf"){ var r = a.getClientExtensionResults(); var out = r && r.prf && r.prf.results && r.prf.results.first; if(!out) throw new Error("prf missing"); return aesKey(new Uint8Array(out), ["decrypt"]); }
    return devKey(false);
  }
  function lockPage(){
    if(!document.querySelector('meta[name="viewport"]')) document.write('<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">');   // בלי זה המסך מוצג זעיר בטלפון
    document.write('<plaintext style="display:none">');   // מכאן והלאה הדף נקרא כטקסט – שום קוד של האפליקציה לא רץ
    document.addEventListener("DOMContentLoaded", function(){
      document.title = "הטפסים שלי – נעול";
      var dark = matchMedia("(prefers-color-scheme: dark)").matches;
      var bg = dark ? "#0f172a" : "#f4f6fa", card = dark ? "#1e293b" : "#fff", fg = dark ? "#e2e8f0" : "#1e293b", soft = dark ? "#94a3b8" : "#64748b", line = dark ? "#334155" : "#dbe2ea";
      var w = document.createElement("div"); w.id = "svLock"; w.setAttribute("role", "dialog"); w.setAttribute("aria-modal", "true"); w.setAttribute("aria-labelledby", "svT"); w.dir = "rtl";
      w.style.cssText = "position:fixed;inset:0;display:flex;align-items:center;justify-content:center;padding:24px;background:" + bg + ";font-family:system-ui,-apple-system,'Segoe UI',Arial,sans-serif;color:" + fg;
      var bs = "font:inherit;font-size:16px;font-weight:700;border-radius:14px;padding:12px 18px;min-height:44px;cursor:pointer;";
      w.innerHTML = '<div style="width:min(340px,100%);text-align:center;background:' + card + ';border:1px solid ' + line + ';border-radius:20px;padding:26px 20px">' +
        '<div style="font-size:40px" aria-hidden="true">🔒</div><h1 id="svT" style="font-size:22px;margin:6px 0">הטפסים שלי נעולה</h1>' +
        '<p style="margin:0 0 14px;color:' + soft + ';font-size:15px">הנתונים במכשיר מוצפנים. יש לפתוח כדי להמשיך.</p>' +
        '<button type="button" id="svBio" style="' + bs + 'display:none;margin:0 auto 12px;background:#1e40af;color:#fff;border:0">👆 פתיחה בטביעת אצבע</button>' +
        '<label for="svPin" style="display:block;font-size:14px;color:' + soft + ';margin-bottom:4px">קוד נעילה</label>' +
        '<input id="svPin" type="password" inputmode="numeric" maxlength="8" autocomplete="off" dir="ltr" style="width:100%;box-sizing:border-box;text-align:center;font-size:24px;letter-spacing:.35em;padding:10px;border-radius:12px;border:1.5px solid ' + line + ';background:' + bg + ';color:' + fg + '">' +
        '<button type="button" id="svGo" style="' + bs + 'margin-top:12px;width:100%;background:' + (dark ? "#334155" : "#e2e8f0") + ';color:' + fg + ';border:0">פתיחה</button>' +
        '<div id="svMsg" role="status" aria-live="assertive" style="min-height:22px;margin-top:10px;font-size:14px;color:#dc2626"></div>' +
        '<button type="button" id="svForgot" style="font:inherit;font-size:14px;background:none;border:0;color:' + soft + ';text-decoration:underline;margin-top:6px;min-height:40px;cursor:pointer">שכחתי את הקוד</button></div>';
      document.body.appendChild(w);
      var msg = function(t){ document.getElementById("svMsg").textContent = t || ""; };
      var fl = {}; try{ fl = JSON.parse(raw.get("sec_fails") || "{}"); }catch(_){ fl = {}; }
      var fails = fl.n || 0, waitUntil = fl.u || 0, busyU = false;   // מגבלת הניסיונות נשמרת גם אחרי טעינה מחדש
      var saveFails = function(){ try{ raw.set("sec_fails", JSON.stringify({ n: fails, u: waitUntil })); }catch(_){} };
      async function byPin(){
        if(busyU) return; var pin = document.getElementById("svPin").value.trim(); if(!pin) return;
        if(Date.now() < waitUntil){ msg("יותר מדי ניסיונות. נסה שוב בעוד " + Math.ceil((waitUntil - Date.now()) / 1000) + " שניות."); return; }
        busyU = true; msg("פותח…");
        var kb, got;
        try{ var kek = await pinKek(pin, V.pin.salt); kb = await unwrapWith(kek, V.pin); got = await decryptAll(kb); }
        catch(e){ kb = null; }
        if(kb){ try{ await finish(kb, got); }catch(e){ msg(LOAD_MSG); busyU = false; } return; }
        { fails++; document.getElementById("svPin").value = ""; if(fails >= 5) waitUntil = Date.now() + 30000 * Math.pow(2, Math.min(fails - 5, 6)); saveFails(); msg("הקוד שגוי."); busyU = false; }
      }
      async function byBio(auto){
        if(busyU) return; busyU = true; msg("");
        var kb = null, got;
        try{ var kek = await bioGet(); kb = await unwrapWith(kek, V.bio); got = await decryptAll(kb); }
        catch(e){ kb = null; var err = e; }
        if(kb){ try{ await finish(kb, got); }catch(e2){ msg(LOAD_MSG); busyU = false; } return; }
        { var e = err; busyU = false; if(!auto || (e && e.name !== "NotAllowedError" && e.name !== "AbortError")) msg(e && e.name === "NotAllowedError" ? "" : "טביעת האצבע לא זמינה כרגע. אפשר להקליד את הקוד."); setTimeout(function(){ document.getElementById("svPin").focus(); }, 50); }
      }
      document.getElementById("svGo").onclick = byPin;
      document.getElementById("svPin").addEventListener("keydown", function(e){ if(e.key === "Enter") byPin(); });
      var armed = false;
      document.getElementById("svForgot").onclick = function(){
        if(!armed){ armed = true; this.textContent = "לחיצה נוספת: מחיקת הנתונים מהמכשיר"; this.style.color = "#dc2626";
          msg("בלי הקוד אי אפשר לפענח את הנתונים שבמכשיר. אפשר למחוק אותם ולהתחיל מחדש – מה שנשמר בענן לא יימחק."); return; }
        wipeLocal().then(function(){ location.reload(); });
      };
      if(V.bio && V.bio.cred && window.PublicKeyCredential){ var bb = document.getElementById("svBio"); bb.style.display = "flex"; bb.onclick = function(){ byBio(false); }; byBio(true); }
      else document.getElementById("svPin").focus();
    });
  }

  /* ---------- מחיקת הנתונים של האפליקציה הזו בלבד (בלי לגעת באפליקציות האחרות באותו דומיין) ---------- */
  var OWN = /^(att_|ck_|hd_|rk_|ds_|sec_|stu_|fav_|my_forms$|ui_prefs$|dash_open$|maanak_|hofesh_|absence_|outside_|custom_|ab_attach$|drv_|ckFmt$)/;
  async function wipeLocal(){
    var ks = []; for(var i = 0; i < LS.length; i++){ var k = LS.key(i); if(k && OWN.test(k)) ks.push(k); }
    ks.forEach(function(k){ raw.rem(k); });
    ["sv_h", "drv_tok"].forEach(function(k){ try{ oRem.call(SS, k); }catch(_){} });   // רק המפתחות של האפליקציה הזו
    ["ds_draft", "sv_dev"].forEach(function(n){ try{ indexedDB.deleteDatabase(n); }catch(_){} });
    try{ var cks = await caches.keys(); for(var j = 0; j < cks.length; j++) if(/^mmale-tfasim/.test(cks[j])) await caches.delete(cks[j]); }catch(_){}
    M = null; K = null; mode = "plain"; wiped = true;   // עד הטעינה מחדש – לא כותבים שוב (למשל שמירה אוטומטית ביציאה מהדף)
  }

  if(mode === "cold") lockPage();

  /* ---------- ממשק לשאר האפליקציה ---------- */
  return {
    get active(){ return mode === "open"; },
    get bioKind(){ return V && V.bio ? V.bio.kind : null; },
    SENS: SENS, OWN: OWN,
    /* הפעלה: מצפין את מה שכבר שמור ומוחק את הגרסה הגלויה */
    enable: async function(pin){
      if(mode === "open"){ return this.changePin(pin); }
      var kb = rnd(32), key = await aesKey(kb), m = {};
      for(var i = 0; i < LS.length; i++){ var k = LS.key(i); if(k && SENS.test(k)){ var v = oGet.call(LS, k); if(v != null) m[k] = v; } }
      var salt = b64(rnd(16)), pinBox = await seal(await pinKek(pin, salt), kb);
      var body = await seal(key, enc.encode(JSON.stringify(m)));
      var nv = { v: 1, iv: body.iv, ct: body.ct, pin: { salt: salt, iv: pinBox.iv, ct: pinBox.ct } };
      if(JSON.stringify(JSON.parse(dec.decode(await open(key, nv)))) !== JSON.stringify(m)) throw new Error("בדיקת ההצפנה נכשלה – לא נמחק דבר.");
      raw.set(VKEY, JSON.stringify(nv));
      Object.keys(m).forEach(function(k){ raw.rem(k); });
      V = nv; M = m; K = key; Kraw = kb; mode = "open";
      return true;
    },
    changePin: async function(pin){
      if(mode !== "open") throw new Error("locked");
      var salt = b64(rnd(16)), box = await seal(await pinKek(pin, salt), Kraw);
      V.pin = { salt: salt, iv: box.iv, ct: box.ct }; raw.set(VKEY, JSON.stringify(V)); return true;
    },
    /* ביטול: מחזיר את הנתונים לשמירה רגילה */
    disable: async function(){
      if(mode !== "open") throw new Error("locked");
      Object.keys(M).forEach(function(k){ raw.set(k, M[k]); });
      raw.rem(VKEY); V = null; K = null; Kraw = null; M = null; mode = "plain";
      try{ indexedDB.deleteDatabase("sv_dev"); }catch(_){}
    },
    /* טביעת אצבע: מנסה PRF (הצפנה מלאה); אם אין – מפתח מכשיר (הגנה בסיסית) */
    enableBio: async function(){
      if(mode !== "open") throw new Error("locked");
      var cred = await navigator.credentials.create({ publicKey: {
        challenge: rnd(32), rp: { name: "הטפסים שלי" }, user: { id: rnd(16), name: "נעילת הטפסים שלי", displayName: "נעילת הטפסים שלי" },
        pubKeyCredParams: [{ type: "public-key", alg: -7 }, { type: "public-key", alg: -257 }],
        authenticatorSelection: { authenticatorAttachment: "platform", userVerification: "required", residentKey: "preferred" },
        timeout: 60000, attestation: "none", extensions: { prf: {} } } });
      var id = b64u(cred.rawId), ext = cred.getClientExtensionResults ? cred.getClientExtensionResults() : {}, kek = null, kind = "dev", salt = b64(rnd(32));
      if(ext && ext.prf && ext.prf.enabled){
        try{
          var a = await navigator.credentials.get({ publicKey: { challenge: rnd(32), allowCredentials: [{ type: "public-key", id: cred.rawId }], userVerification: "required", timeout: 60000, extensions: { prf: { eval: { first: unb64(salt) } } } } });
          var r = a.getClientExtensionResults(); var out = r && r.prf && r.prf.results && r.prf.results.first;
          if(out){ kek = await aesKey(new Uint8Array(out), ["encrypt", "decrypt"]); kind = "prf"; }
        }catch(_){ kek = null; }
      }
      if(!kek) kek = await devKey(true);
      var box = await seal(kek, Kraw);
      V.bio = { cred: id, kind: kind, salt: salt, iv: box.iv, ct: box.ct }; raw.set(VKEY, JSON.stringify(V));
      return { cred: id, kind: kind };
    },
    disableBio: function(){ if(V){ delete V.bio; raw.set(VKEY, JSON.stringify(V)); } try{ indexedDB.deleteDatabase("sv_dev"); }catch(_){} },
    /* נעילה: מוחקים את הזיכרון וטוענים מחדש למסך הפתיחה */
    lockNow: function(){ M = null; K = null; Kraw = null; mode = "cold"; try{ oRem.call(SS, HKEY); }catch(_){} location.reload(); },
    wipeLocal: wipeLocal,
    /* הצפנה של אובייקטים לאחסון אחר (טיוטת חתימה על מסמך ב-IndexedDB) */
    sealObj: async function(obj){ if(!K) return null; var s = JSON.stringify(obj, function(k, v){ if(v instanceof ArrayBuffer || ArrayBuffer.isView(v)) return { __ab: b64(new Uint8Array(v.buffer ? v.buffer.slice(v.byteOffset, v.byteOffset + v.byteLength) : v)) }; return v; });
      var b = await seal(K, enc.encode(s)); return { sv: 1, iv: b.iv, ct: b.ct }; },
    openObj: async function(box){ if(!box || !box.sv) return box; if(!K) return null;
      return JSON.parse(dec.decode(await open(K, box)), function(k, v){ return v && v.__ab ? unb64(v.__ab).buffer : v; }); }
  };
})();
