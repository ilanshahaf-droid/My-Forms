/* ================= טופסי ועדה לתלמידים – אפס שמירה =================
   פרטי התלמיד קיימים רק בשדות שעל המסך ובזיכרון. לא נשמרים: לא localStorage, לא טיוטה, לא ענן, לא גרסאות.
   נשמרים רק הפרטים הקבועים של הפסיכולוג (שם, סטטוס, מדריך) – במפתח stu_fixed.
   ה-PDF: הטופס המקורי (קובץ ריק בתיקייה) עם שכבה שקופה של הערכים, כמו בטופס עבודת החוץ. */
var STU=(function(){
  const $s=s=>document.querySelector(s);
  const TPL={ n8:{ file:"stu_n8.pdf", base:"נספח_8_המלצת_פסיכולוג" }, n612:{ file:"stu_n612.pdf", base:"נספח_6.12_שינוי_אפיון" } };
  const PDFLIB_URL="lib/pdf-lib.min.js";
  const PDFJS_URL="lib/pdf.min.js", PDFJS_W="lib/pdf.worker.min.js";
  const libs={}; const lib=src=>libs[src]=libs[src]||new Promise((res,rej)=>{ if(src===PDFLIB_URL&&window.PDFLib) return res(); if(src===PDFJS_URL&&window.pdfjsLib) return res();
    const s=document.createElement("script"); s.src=src; s.onload=res; s.onerror=()=>{ delete libs[src]; rej(new Error("טעינת ספריית ה-PDF נכשלה. בדוק את החיבור לאינטרנט.")); }; document.head.appendChild(s); });
  const srcB={};
  async function bytes(k){ if(!srcB[k]){ const r=await fetch(TPL[k].file).catch(()=>null); if(!r||!r.ok) throw new Error("לא הצלחתי לטעון את הטופס המקורי. בדוק את החיבור לאינטרנט."); srcB[k]=new Uint8Array(await r.arrayBuffer()); } return srcB[k].slice(); }
  let cur="n8", file=null, url="";
  const NPPL=6;

  /* ---------- טופס: מסך ---------- */
  $s("#stPpl").innerHTML=Array.from({length:NPPL},(_,i)=>`<div class="st-prow"><input type="text" class="stPn" placeholder="שם" autocomplete="off" spellcheck="false"><input type="text" class="stPr" placeholder="תפקיד" autocomplete="off" spellcheck="false"></div>`).join("");
  function pick(k){ cur=k; document.querySelectorAll("#stPick button").forEach(b=>b.setAttribute("aria-pressed",b.dataset.st===k?"true":"false"));
    document.body.classList.toggle("st-is-612",k==="n612"); outReset(); fitNote(); }
  $s("#stPick").addEventListener("click",ev=>{ const b=ev.target.closest("[data-st]"); if(b) pick(b.dataset.st); });

  /* ---------- פרטים קבועים (של הפסיכולוג בלבד) ---------- */
  const FX=["stPsy","stStatus","stSup"];
  function loadFixed(){ let f={}; try{ f=JSON.parse(localStorage.getItem("stu_fixed")||"{}"); }catch(_){}
    if(!f.stPsy) f.stPsy=(store.get("att_name")||"").trim();
    FX.forEach(id=>{ const el=$s("#"+id); if(el && !el.value) el.value=f[id]||""; }); }
  function saveFixed(){ const f={}; FX.forEach(id=>f[id]=$s("#"+id).value.trim()); try{ localStorage.setItem("stu_fixed",JSON.stringify(f)); }catch(_){} }
  FX.forEach(id=>$s("#"+id).addEventListener("input",()=>{ saveFixed(); outReset(); }));
  function showSig(){ const s=store.get("att_sig"); $s("#stSig").innerHTML=s?`<span class="hint" style="margin:0">החתימה שלך:</span><img src="${s}" alt="">`:'<span class="hint" style="margin:0;color:var(--err)">אין חתימה שמורה. אפשר להוסיף אותה ב"הפרטים שלי" בלוח הבקרה.</span>'; }

  /* ---------- קריאת הערכים (רק מהמסך) ---------- */
  const val=id=>($s("#"+id).value||"").trim();
  function data(){
    const d={ name:val("stName"), tz:val("stTz").replace(/[^\d]/g,""), school:val("stSchool"), grade:val("stGrade"), date:fmtD(val("stDate")),
      docDate:fmtD(val("stDocDate")||todayISO()), psy:val("stPsy"), status:val("stStatus"), sup:val("stSup"), reasons:$s("#stReasons").value.trim(),
      ppl:[...document.querySelectorAll(".st-prow")].map(r=>[r.querySelector(".stPn").value.trim(),r.querySelector(".stPr").value.trim()]).filter(p=>p[0]||p[1]),
      n8:[...document.querySelectorAll(".stN8c")].map(c=>c.checked), src:[...document.querySelectorAll(".st612c")].map(c=>c.checked) };
    const warn=[]; if(!d.name) warn.push("חסר שם התלמיד.");
    if(d.tz && !validIsraeliId(d.tz)) warn.push("מספר הזהות לא עובר בדיקת תקינות.");
    if(!d.date) warn.push("חסר תאריך הוועדה.");
    if(cur==="n8" && !d.n8.some(Boolean)) warn.push("לא סומן אפיון.");
    if(cur==="n612" && !d.src.every(Boolean)) warn.push("לפי הטופס, שינוי האפיון אפשרי רק אם כל מקורות המידע התקבלו – לא כולם סומנו.");
    if(cur==="n612" && !d.reasons) warn.push("חסרים הנימוקים להחלטה.");
    return { d, warn };
  }

  /* ---------- ציור הערכים על הטופס (נקודות PDF, ראשית בפינה השמאלית העליונה) ---------- */
  const INK="#0a1a5c";
  function fitLine(x,s,xr,y,w,o){ o=o||{}; if(!s) return; let z=o.size||11; for(; z>6.5; z-=0.25){ x.font=pf(o.bold,z); if(x.measureText(s).width<=w) break; }
    ptext(x,fitText(x,s,w,z,o.bold),o.align==="center"?xr-w/2:xr,y,{size:z,bold:o.bold,align:o.align}); }
  function ltr(x,s,xr,y,w){ if(!s) return; x.save(); x.direction="ltr"; fitLine(x,s,xr,y,w); x.restore(); }
  function check(x,cx,cy,h){ x.save(); x.lineWidth=1.4; x.lineCap="round"; x.lineJoin="round"; x.beginPath();
    x.moveTo(cx-h*0.32,cy); x.lineTo(cx-h*0.08,cy+h*0.27); x.lineTo(cx+h*0.38,cy-h*0.34); x.stroke(); x.restore(); }
  function lines(x,str,x0,x1,top,bottom,max){ str=String(str||""); if(!str) return true; const w=x1-x0; let s=max||11, ls=[];
    for(; s>=6.5; s-=0.25){ ls=[]; str.split(/\n/).forEach(p=>{ ls.push(...(p.trim()?wrapLines(x,p,w,s):[""])); }); if(ls.length*s*1.3<=bottom-top) break; }
    const lh=s*1.3, n=Math.max(1,Math.floor((bottom-top)/lh)), fit=ls.length<=n; if(!fit){ ls=ls.slice(0,n); ls[n-1]=fitText(x,ls[n-1]+" …",w,s); }
    ls.forEach((l,i)=>ptext(x,l,x1,top+lh*(i+0.5),{size:s})); return fit; }
  function sigAt(x,sig,cx,bottom,w,h){ if(!sig) return; try{ const sw=Math.min(w,h*sig.width/sig.height), sh=sw*sig.height/sig.width; x.drawImage(sig,cx-sw/2,bottom-sh,sw,sh); }catch(_){} }

  function drawN8(x,d,sig){
    fitLine(x,d.name,474,212,172); ltr(x,d.tz,271,212,132);
    fitLine(x,d.school,515,241,126); fitLine(x,d.grade,335,241,60,{align:"center"}); ltr(x,d.date,198,241,98);
    const R=[314,336.5,359,381.5,404,426.5]; d.ppl.slice(0,6).forEach((p,i)=>{ const cy=(R[i]+(R[i+1]||R[i]+22.5))/2;
      fitLine(x,p[0],541,cy,140,{size:10.5}); fitLine(x,p[1],392,cy,152,{size:10.5}); });
    if(d.name){   // המשפט נכתב מחדש עם שם התלמיד: "...מסתמן שהתלמיד <שם> זקוק למענים..."
      if(x._wipe){ x.save(); x.fillStyle="#fff"; x.fillRect(88,461,462,39); x.restore(); }   // בקובץ עצמו מכסים בווקטור (בלי שוליים אפורים)
      x.save(); x.fillStyle="#000";
      const t=`בעקבות הדיון בוועדה הרב מקצועית ובעקבות דיווחי צוות בית הספר/גן וההורים, מסתמן שהתלמיד ${d.name} זקוק למענים המותאמים לילד עם:`;
      let s=11.6, ls; for(; s>=9; s-=0.2){ ls=wrapLines(x,t,452,s); if(ls.length<=2) break; }
      ls.slice(0,2).forEach((l,i)=>ptext(x,l,546,471+i*20.8,{size:s})); x.restore();
    }
    const C=[519.3,540.7,562.2]; d.n8.forEach((on,i)=>{ if(on) check(x,524.4,C[i],10); });
    fitLine(x,d.psy,474,597,98); fitLine(x,d.status,508,624,95); fitLine(x,d.sup,264,597,100);
    sigAt(x,sig,463,668,86,32);   // ממורכזת לגובה המילה "חתימה"
  }
  function drawN612(x,d,sig){
    fitLine(x,d.docDate,176,177,74);
    fitLine(x,d.name,443,283,112); ltr(x,d.tz,278,283,96);
    fitLine(x,d.school,433,305,120); fitLine(x,d.grade,248,305,66);
    ltr(x,d.date,408,326.5,110);
    fitLine(x,d.name,371,362,82,{align:"center"});
    const T=[420.3,434.3,448.3,462.3]; d.src.forEach((on,i)=>{ if(on) check(x,493,T[i]+6.8,8.5); });
    const fit=lines(x,d.reasons,95,500,526,569,11);
    fitLine(x,d.psy,376,594,88); fitLine(x,d.status,186,594,94);
    sigAt(x,sig,415,630,92,30);
    fitLine(x,d.sup,362,642.5,80);
    return fit;
  }
  async function sigImg(){ const s=store.get("att_sig"); return s?await loadImg(s).catch(()=>null):null; }
  async function layer(k,d,S,W,H,wipeOnCanvas){
    await pdfFonts(); const sig=await sigImg();
    const c=document.createElement("canvas"); c.width=Math.round(W*S); c.height=Math.round(H*S);
    const x=c.getContext("2d"); x._wipe=!!wipeOnCanvas; x.scale(S,S); x.fillStyle=INK; x.strokeStyle=INK; x.direction="rtl"; x.textBaseline="middle";
    const r=k==="n8"?drawN8(x,d,sig):drawN612(x,d,sig); c._fit=r!==false; return c;
  }
  /* הקובץ נבנה כמו בשאר הטפסים: כל עמוד של הטופס המקורי מצויר לתמונה יחד עם הערכים, ומזה PDF חדש.
     (שיתוף של PDF שנבנה מעל קובץ המשרד נחסם בכרום באנדרואיד – NotAllowedError) */
  async function build(k,d){
    await lib(PDFJS_URL); pdfjsLib.GlobalWorkerOptions.workerSrc=PDFJS_W;
    const pdf=await pdfjsLib.getDocument({data:await bytes(k)}).promise, out=[];
    for(let n=1;n<=pdf.numPages;n++){
      const pg=await pdf.getPage(n), vp0=pg.getViewport({scale:1}), S=2.6, vp=pg.getViewport({scale:S});
      const c=document.createElement("canvas"); c.width=Math.round(vp.width); c.height=Math.round(vp.height);
      const x=c.getContext("2d"); x.fillStyle="#fff"; x.fillRect(0,0,c.width,c.height);
      await pg.render({canvasContext:x,viewport:vp}).promise;
      if(n===1){ const l=await layer(k,d,S,vp0.width,vp0.height,true); x.drawImage(l,0,0); l.width=l.height=0; }
      out.push(c);
    }
    pdf.destroy(); const blob=canvasToPdf(out); out.forEach(c=>c.width=c.height=0);   // לא משאירים את התמונות בזיכרון
    return blob;
  }
  async function preview(k,d){
    await lib(PDFJS_URL); pdfjsLib.GlobalWorkerOptions.workerSrc=PDFJS_W;
    const pdf=await pdfjsLib.getDocument({data:await bytes(k)}).promise, pg=await pdf.getPage(1), vp0=pg.getViewport({scale:1}), S=2, vp=pg.getViewport({scale:S});
    const c=document.createElement("canvas"); c.width=Math.round(vp.width); c.height=Math.round(vp.height);
    const x=c.getContext("2d"); x.fillStyle="#fff"; x.fillRect(0,0,c.width,c.height);
    await pg.render({canvasContext:x,viewport:vp}).promise;
    const l=await layer(k,d,S,vp0.width,vp0.height,true); x.drawImage(l,0,0); c._fit=l._fit; pdf.destroy(); return c;
  }

  /* ---------- פעולות ---------- */
  const st=(m,t)=>setStatus("#stStatus2",m,t);
  function outReset(){ if(url){ URL.revokeObjectURL(url); url=""; } file=null; $s("#stShare").hidden=$s("#stDl").hidden=true; const pb=$s("#stPrevBox"); pb.hidden=true; pb.innerHTML=""; }
  function fitNote(){ $s("#stReasonsFit").textContent=""; }
  document.querySelector("#st2").addEventListener("input",outReset);
  document.querySelector("#st2").addEventListener("change",outReset);
  $s("#stPrev").onclick=async()=>{
    const {d}=data(); st("מכין תצוגה מקדימה…");
    try{ const c=await preview(cur,d); const pb=$s("#stPrevBox"); pb.innerHTML=""; c.style.width="100%"; pb.appendChild(c); pb.hidden=false; st(c._fit?"":"הנימוקים ארוכים מדי לתיבה בטופס – חלק מהטקסט לא נכנס. כדאי לקצר.",c._fit?"":"err"); pb.scrollIntoView({behavior:"smooth",block:"start"}); }
    catch(e){ st((e&&e.message)||"התצוגה המקדימה נכשלה.","err"); }
  };
  $s("#stMake").onclick=async()=>{
    const {d,warn}=data(); if(!d.name) return st("יש למלא את שם התלמיד.","err");
    const btn=$s("#stMake"); btn.disabled=true; st("בונה את ה-PDF…");
    try{
      const blob=await build(cur,d); outReset();
      const name=`${TPL[cur].base}${d.date?"_"+d.date.replace(/\//g,"."):""}.pdf`;   // בלי שם התלמיד בשם הקובץ
      file=new File([blob],name,{type:"application/pdf"});
      let can=false; try{ can=!!(navigator.canShare&&navigator.canShare({files:[file]})); }catch(_){}
      $s("#stShare").hidden=!can; $s("#stDl").hidden=can;
      st("ה-PDF מוכן ולא נשמר בשום מקום."+(can?' לוחצים "📤 שלח".':' במכשיר הזה אין שיתוף ישיר – "הורד" שומר עותק במכשיר, ויש למחוק אותו אחרי השליחה.')+(warn.length?" שים לב: "+warn.join(" "):""),warn.length?"err":"ok");
    }catch(e){ st((e&&e.message)||"יצירת ה-PDF נכשלה.","err"); }
    btn.disabled=false;
  };
  /* שיתוף: בדיוק כמו בשאר הטפסים (shareFileRobust – עם כותרת, ובדפדפן סמסונג בשם קובץ באנגלית) */
  $s("#stShare").onclick=async()=>{ if(!file) return;
    try{ const r=await shareFileRobust(file,"stu"); if(r==="ok") st("נשלח. בסיום – \"🧹 סיום ומחיקה\".","ok"); }
    catch(err){ $s("#stDl").hidden=false;
      st(`השיתוף הישיר לא עבד בדפדפן הזה (${(err&&err.name)||"לא נתמך"}). אפשר "הורד" ולשלוח מההורדות – ואז למחוק את הקובץ מהטלפון.`,"err"); }
  };
  $s("#stDl").onclick=()=>{ if(file) downloadBlob(file,file.name); };
  function wipe(msg){
    document.querySelectorAll("#st2 input[type=text],#st2 input[type=date],#st2 textarea").forEach(el=>el.value="");
    document.querySelectorAll("#st2 input[type=checkbox]").forEach(el=>el.checked=false);
    $s("#stDocDate").value=todayISO(); outReset(); st(msg||"🧹 פרטי התלמיד נמחקו. לא נשמר מהם דבר.","ok"); window.scrollTo({top:0});
  }
  $s("#stWipe").onclick=()=>wipe();
  let hiddenAt=0;
  document.addEventListener("visibilitychange",()=>{
    if(document.visibilityState==="hidden") hiddenAt=Date.now();
    else if(hiddenAt && Date.now()-hiddenAt>10*60*1000){ hiddenAt=0; if(val("stName")||file) wipe("🧹 פרטי התלמיד נמחקו אוטומטית אחרי 10 דקות מחוץ לאפליקציה."); }
  });
  window.addEventListener("pagehide",()=>{ document.querySelectorAll("#st2 input,#st2 textarea").forEach(el=>{ if(el.type==="checkbox") el.checked=false; else el.value=""; }); });   // שהדפדפן לא ישחזר את השדות בחזרה לדף
  function enter(){ loadFixed(); showSig(); const dd=$s("#stDocDate"); if(!dd.value) dd.value=todayISO(); pick(cur); }
  return { enter, wipe, data, build, preview };
})();
