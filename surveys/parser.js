/* ממיר טקסט של שאלון (מקובץ Word או מהדבקה) למבנה שאלון מקוון.
   כללים: "חלק ..." = כותרת חלק · "1. ..." = שאלה · שורות קו (____) = תשובה פתוחה
   "1 -- ... | 5 -- ..." או "1 2 3 4 5" = סולם · שורות שמתחילות ב- ☐ / □ / ○ / • / - = אפשרויות בחירה
   כל שורה אחרת אחרי שאלה = הסבר לשאלה. */
(function (root) {
  const DASH = "[-–—]+";
  const isRule = (s) => /^[_\.\-–—\s]{5,}$/.test(s);
  const reSection = /^(חלק|פרק|שלב)\s+\S+/;
  const reQuestion = /^(\d{1,3})\s*[.)]\s*(.+)$/;
  const reScaleLabels = new RegExp("^(\\d{1,2})\\s*" + DASH + "\\s*(.+?)\\s*[|｜]\\s*(\\d{1,2})\\s*" + DASH + "\\s*(.+?)\\.?$");
  const reScaleNums = /^(\d{1,2})(\s+\d{1,2}){2,}$/;
  const reOption = /^[☐□○◯●•▪◻◽\-\*]\s*(.+)$/;
  const cleanSection = (s) => s.replace(/\s+/g, " ").trim();

  function parseSurveyText(raw) {
    const lines = String(raw || "").replace(/\r/g, "").split("\n").map((l) => l.replace(/\u00a0/g, " ").trim());
    const def = { title: "", subtitle: "", introTitle: "", intro: "", sections: [] };
    let sec = null, q = null, n = 0, stage = "head";
    const introLines = [];
    const ensureSec = () => { if (!sec) { sec = { title: "", questions: [] }; def.sections.push(sec); } return sec; };

    for (const l of lines) {
      if (!l) continue;
      if (isRule(l)) { if (q && q.type === "text") q.lines = (q.lines || 0) + 1; continue; }
      if (reSection.test(l)) { stage = "body"; q = null; sec = { title: cleanSection(l), questions: [] }; def.sections.push(sec); continue; }
      const mq = l.match(reQuestion);
      if (mq && !reScaleNums.test(l) && !reScaleLabels.test(l)) {
        stage = "body"; n++;
        q = { id: "q" + n, num: mq[1], type: "text", text: mq[2].trim(), hint: "", required: false };
        if (/(שלושה|שלוש|3)\s+(דברים|רעיונות|נושאים|דוגמאות)/.test(q.text)) { q.type = "list"; q.count = 3; }
        ensureSec().questions.push(q); continue;
      }
      if (stage === "head") {
        if (!def.title) { def.title = l; continue; }
        if (!def.subtitle && !introLines.length && !def.introTitle && l.length < 70 && !/[.!?]$/.test(l) && !/^כמה מילים/.test(l)) { def.subtitle = l; continue; }
        if (!def.introTitle && !introLines.length && l.length < 45 && !/[.!?]$/.test(l)) { def.introTitle = l; continue; }
        introLines.push(l); continue;
      }
      if (!q) { if (sec && !sec.questions.length) sec.desc = (sec.desc ? sec.desc + " " : "") + l; continue; }
      const ms = l.match(reScaleLabels);
      if (ms) { q.type = "scale"; q.min = +ms[1]; q.max = +ms[3]; q.minLabel = ms[2].trim(); q.maxLabel = ms[4].trim(); continue; }
      if (reScaleNums.test(l)) { const nums = l.split(/\s+/).map(Number); q.type = "scale"; q.min = Math.min(...nums); q.max = Math.max(...nums); continue; }
      const mo = l.match(reOption);
      if (mo) { if (q.type !== "choice") { q.type = "choice"; q.options = []; } q.options.push(mo[1].trim()); continue; }
      q.hint = q.hint ? q.hint + " " + l : l;
    }
    def.intro = introLines.join("\n");
    def.sections.forEach((s) => s.questions.forEach((x) => { delete x.lines; }));
    if (!def.title) def.title = "שאלון חדש";
    return def;
  }
  // HTML של mammoth → טקסט שורות (שומר ירידות שורה רכות <br> בתוך פסקה)
  function docHtmlToText(html) {
    return String(html || "")
      .replace(/<br\s*\/?>/gi, "\n")
      .replace(/<\/(p|h[1-6]|li|tr|div)>/gi, "\n")
      .replace(/<li[^>]*>/gi, "• ")
      .replace(/<[^>]+>/g, "")
      .replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'");
  }
  root.parseSurveyText = parseSurveyText;
  root.docHtmlToText = docHtmlToText;
  if (typeof module !== "undefined") module.exports = { parseSurveyText, docHtmlToText };
})(typeof window !== "undefined" ? window : globalThis);
