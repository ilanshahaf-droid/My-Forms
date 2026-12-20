/* ציור שאלון למילוי + איסוף תשובות. משותף לדף המילוי ולתצוגה המקדימה בדף הניהול. */
(function (root) {
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const nl = (s) => esc(s).replace(/\n/g, "<br>");

  function allQuestions(def) { return (def.sections || []).flatMap((s) => s.questions || []); }

  function qHtml(q) {
    const req = q.required ? '<span class="req" title="חובה">*</span>' : "";
    let body = "";
    if (q.type === "scale") {
      const min = +q.min || 1, max = +q.max || 5; let b = "";
      for (let v = min; v <= max; v++) b += `<label class="sc"><input type="radio" name="${q.id}" value="${v}"><span>${v}</span></label>`;
      body = `<div class="scale" role="radiogroup">${b}</div>` +
        (q.minLabel || q.maxLabel ? `<div class="scale-lbl"><span>${esc(q.minLabel || "")}</span><span>${esc(q.maxLabel || "")}</span></div>` : "");
    } else if (q.type === "choice" || q.type === "multi") {
      const t = q.type === "choice" ? "radio" : "checkbox";
      body = `<div class="opts">${(q.options || []).map((o) => `<label class="opt"><input type="${t}" name="${q.id}" value="${esc(o)}"><span>${esc(o)}</span></label>`).join("")}</div>`;
    } else if (q.type === "list") {
      const n = Math.max(1, Math.min(10, +q.count || 3)); let b = "";
      const ph = Array.isArray(q.placeholders) ? q.placeholders : [];
      for (let i = 1; i <= n; i++) b += `<div class="li"><span class="li-n">${i}</span><textarea rows="1" data-q="${q.id}" data-i="${i - 1}" placeholder="${esc(ph[i - 1] || "")}"></textarea></div>`;
      body = `<div class="list">${b}</div>`;
    } else if (q.type === "short") {
      body = `<input type="text" class="short" data-q="${q.id}" placeholder="${esc(q.placeholder ?? "התשובה שלך")}">`;
    } else {
      body = `<textarea rows="4" data-q="${q.id}" placeholder="${esc(q.placeholder ?? "התשובה שלך")}"></textarea>`;
    }
    return `<div class="q${q.sub ? " sub" : ""}" data-qid="${q.id}" data-type="${q.type}">
      <div class="q-t">${q.num && !q.sub ? `<span class="q-n">${esc(q.num)}</span>` : ""}<span>${esc(q.text)}${req}</span></div>
      ${q.hint ? `<div class="q-h">${nl(q.hint)}</div>` : ""}
      ${body}
      <div class="q-err" hidden>זו שאלת חובה</div>
    </div>`;
  }

  function renderSurvey(el, def) {
    const nameMode = def.nameMode || "optional";
    let h = `<header class="s-head"><h1>${esc(def.title)}</h1>${def.subtitle ? `<div class="s-sub">${esc(def.subtitle)}</div>` : ""}</header>`;
    if (def.intro || def.introTitle) h += `<section class="card intro">${def.introTitle ? `<h2>${esc(def.introTitle)}</h2>` : ""}<p>${nl(def.intro)}</p></section>`;
    if (nameMode !== "none") h += `<section class="card"><div class="q" data-qid="__name"><div class="q-t"><span>שם${nameMode === "required" ? '<span class="req">*</span>' : ' <small class="muted">(לא חובה)</small>'}</span></div>
      <input type="text" class="short" id="respName" maxlength="120" autocomplete="name" placeholder="אפשר להשאיר ריק"><div class="q-err" hidden>נא למלא שם</div></div></section>`;
    (def.sections || []).forEach((s) => {
      h += `<section class="card sec">${s.title ? `<h2>${esc(s.title)}</h2>` : ""}${s.desc ? `<p class="muted">${nl(s.desc)}</p>` : ""}${(s.questions || []).map(qHtml).join("")}</section>`;
    });
    if (def.outro) h += `<section class="card outro"><p>${nl(def.outro)}</p></section>`;
    el.innerHTML = h;
    el.querySelectorAll("textarea").forEach((t) => { const fit = () => { t.style.height = "auto"; t.style.height = t.scrollHeight + 2 + "px"; }; t.addEventListener("input", fit); });
  }

  function collect(el, def) {
    const out = {};
    allQuestions(def).forEach((q) => {
      const box = el.querySelector(`.q[data-qid="${q.id}"]`); if (!box) return;
      if (q.type === "scale" || q.type === "choice") { const c = box.querySelector("input:checked"); out[q.id] = c ? (q.type === "scale" ? +c.value : c.value) : null; }
      else if (q.type === "multi") out[q.id] = [...box.querySelectorAll("input:checked")].map((c) => c.value);
      else if (q.type === "list") out[q.id] = [...box.querySelectorAll("textarea")].map((t) => t.value.trim());
      else { const f = box.querySelector("textarea,input"); out[q.id] = f ? f.value.trim() : ""; }
    });
    return out;
  }

  function fill(el, def, ans) {
    if (!ans) return;
    allQuestions(def).forEach((q) => {
      const box = el.querySelector(`.q[data-qid="${q.id}"]`); const v = ans[q.id]; if (!box || v == null) return;
      if (q.type === "scale" || q.type === "choice" || q.type === "multi") { const arr = Array.isArray(v) ? v.map(String) : [String(v)]; box.querySelectorAll("input").forEach((c) => { c.checked = arr.includes(c.value); }); }
      else if (q.type === "list") box.querySelectorAll("textarea").forEach((t, i) => { t.value = (v || [])[i] || ""; });
      else { const f = box.querySelector("textarea,input"); if (f) f.value = v; }
    });
    el.querySelectorAll("textarea").forEach((t) => t.dispatchEvent(new Event("input")));
  }

  const isEmpty = (v) => v == null || v === "" || (Array.isArray(v) && !v.some((x) => x !== "" && x != null));

  function validate(el, def, ans) {
    let first = null;
    allQuestions(def).forEach((q) => {
      const box = el.querySelector(`.q[data-qid="${q.id}"]`); if (!box) return;
      const bad = q.required && isEmpty(ans[q.id]); box.classList.toggle("bad", bad); box.querySelector(".q-err").hidden = !bad; if (bad && !first) first = box;
    });
    return first;
  }

  function progress(def, ans) {
    const qs = allQuestions(def); if (!qs.length) return 0;
    return qs.filter((q) => !isEmpty(ans[q.id])).length / qs.length;
  }

  const qLabel = (q) => q.sub ? `${q.num} (המשך)` : String(q.num || "");
  root.SurveyRender = { qLabel, renderSurvey, collect, fill, validate, progress, allQuestions, isEmpty, esc };
})(window);
