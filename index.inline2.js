/* נעילה: מסתירים את התוכן ומבקשים טביעת אצבע כבר בתחילת הטעינה, לפני שכל האפליקציה נטענת */
(function(){ try{
  var c = JSON.parse(localStorage.getItem("sec_lock") || "null"); if(!c || localStorage.getItem("sec_vault")) return;   // נתונים מוצפנים – js/vault.js מטפל בפתיחה
  document.documentElement.classList.add("pre-lock");
  if(c.bio && window.PublicKeyCredential && navigator.credentials){
    var s = c.bio.replace(/-/g, "+").replace(/_/g, "/"); s += "===".slice((s.length + 3) % 4);
    var id = Uint8Array.from(atob(s), function(ch){ return ch.charCodeAt(0); });
    window.__bioEarly = navigator.credentials.get({ publicKey: { challenge: crypto.getRandomValues(new Uint8Array(32)),
      allowCredentials: [{ type: "public-key", id: id, transports: ["internal"] }], userVerification: "required", timeout: 60000 } })
      .then(function(a){ return !!(new Uint8Array(a.response.authenticatorData)[32] & 4); }).catch(function(){ return false; });
  }
}catch(e){} })();
