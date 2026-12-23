/* חלונות אישור והודעה של האפליקציה (במקום confirm/alert של הדפדפן) – לדפים המשניים */
(function(){
  if(window.askConfirm && window.showAlert) return;
  var css = "dialog.app-dlg{border:0;border-radius:18px;padding:20px;max-width:min(420px,calc(100% - 28px));box-shadow:0 10px 40px rgba(0,0,0,.25);font:inherit;color:inherit;background:var(--card,#fff)}" +
    "dialog.app-dlg::backdrop{background:rgba(15,23,42,.45)}dialog.app-dlg p{font-size:16px;line-height:1.55;margin:0 0 16px;white-space:pre-line}" +
    "dialog.app-dlg .r{display:flex;gap:8px;flex-wrap:wrap}dialog.app-dlg button{font:inherit;font-weight:700;font-size:15px;min-height:44px;padding:10px 18px;border-radius:12px;border:1.5px solid #cbd5e1;background:#fff;color:#1e293b;cursor:pointer}" +
    "dialog.app-dlg button.ok{background:#1e40af;border-color:#1e40af;color:#fff}dialog.app-dlg button.danger{background:#b91c1c;border-color:#b91c1c;color:#fff}";
  var st = document.createElement("style"); st.textContent = css; document.head.appendChild(st);
  function dlg(msg, btns){
    return new Promise(function(res){
      var d = document.createElement("dialog"); d.className = "app-dlg"; d.dir = "rtl"; d.setAttribute("role", "alertdialog");
      var p = document.createElement("p"); p.id = "appDlgMsg" + Date.now(); p.textContent = msg; d.setAttribute("aria-describedby", p.id); d.appendChild(p);
      var r = document.createElement("div"); r.className = "r"; d.appendChild(r);
      btns.forEach(function(b){ var e = document.createElement("button"); e.type = "button"; e.textContent = b.t; if(b.c) e.className = b.c;
        e.onclick = function(){ d.close(b.v); }; r.appendChild(e); });
      d.addEventListener("close", function(){ res(d.returnValue); d.remove(); });
      document.body.appendChild(d); d.showModal(); (r.lastChild || r.firstChild).focus();
    });
  }
  window.askConfirm = function(msg, o){ o = o || {}; var danger = o.danger !== false && /מחק|לצמיתות|בלי לשמור/.test(msg);
    return dlg(msg, [{ t: o.ok || (danger ? "כן, להמשיך" : "אישור"), v: "ok", c: danger ? "danger" : "ok" }, { t: o.cancel || "ביטול", v: "no" }]).then(function(v){ return v === "ok"; }); };
  window.showAlert = function(msg){ return dlg(msg, [{ t: "הבנתי", v: "ok", c: "ok" }]); };
})();
