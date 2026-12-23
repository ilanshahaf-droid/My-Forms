/* ================= תצוגה מקדימה לכל הטפסים ================= */
(function(){
  const dlg=document.createElement("dialog"); dlg.className="ck-dlg pv-dlg"; dlg.id="pvDlg";
  dlg.innerHTML='<div class="pv-head"><b id="pvTitle">תצוגה מקדימה</b><button type="button" id="pvClose" aria-label="סגירה">✕</button></div><div class="pv-zoom"><button type="button" id="pvOut" aria-label="הקטנה">−</button><span id="pvPct">100%</span><button type="button" id="pvIn" aria-label="הגדלה">+</button><button type="button" id="pvFit">התאם לרוחב</button></div><div class="pv-body" id="pvBody"></div><p class="hint" style="margin:8px 14px 14px">כך ייראה הטופס. זו תצוגה בלבד – הקובץ לא הופק ולא נשמר.</p>';
  document.querySelector("main").appendChild(dlg);
  $("#pvClose").onclick=()=>dlg.close();
  // הגדלה והקטנה: 100% = כל רוחב העמוד על המסך
  let zoom=1, fitDoc=1;
  const STEPS=[0.6,0.8,1,1.25,1.5,2,2.5,3];
  function applyZoom(){
    const body=$("#pvBody"), img=body.querySelector("img"), doc=body.querySelector(".pv-doc");
    if(img) img.style.width=(zoom*100)+"%";
    if(doc) doc.style.zoom=fitDoc*zoom;
    $("#pvPct").textContent=Math.round(zoom*100)+"%";
    $("#pvOut").disabled=zoom<=STEPS[0]; $("#pvIn").disabled=zoom>=STEPS[STEPS.length-1];
  }
  function stepZoom(dir){
    const body=$("#pvBody"), cx=(body.scrollLeft+body.clientWidth/2)/body.scrollWidth, cy=(body.scrollTop+body.clientHeight/2)/body.scrollHeight;
    const i=STEPS.findIndex(z=>z>=zoom-0.001); zoom=STEPS[Math.max(0,Math.min(STEPS.length-1,(STEPS[i]===zoom?i:i-(dir>0?1:0))+dir))]; applyZoom();
    body.scrollLeft=cx*body.scrollWidth-body.clientWidth/2; body.scrollTop=cy*body.scrollHeight-body.clientHeight/2;   // נשארים באותו מקום
  }
  $("#pvIn").onclick=()=>stepZoom(1); $("#pvOut").onclick=()=>stepZoom(-1);
  $("#pvFit").onclick=()=>{ zoom=1; applyZoom(); $("#pvBody").scrollTo(0,0); };
  dlg.addEventListener("click",e=>{ if(e.target===dlg) dlg.close(); });
  async function canvasOf(kind,d){   // אותו ציור של ה-PDF, בלי לייצר קובץ
    if(kind==="outside") return OUTW.pageCanvas(d);
    await pdfFonts();
    const s=store.get("att_sig"); const sig=s?await loadImg(s).catch(()=>null):null;
    const logo=kind==="hofesh"?await loadImg("data:image/png;base64,"+HAIFA_LOGO_B64).catch(()=>null):null;
    const {c,x}=pdfCanvas();
    if(kind==="custom"){ await CUSTOM.preload(d); drawCustomPdf(x,d,sig,null); } else if(kind==="gefen") drawGefen(x,d,sig); else if(kind==="hofesh") drawHofeshPdf(x,d,sig,logo); else if(kind==="absence") drawAbsencePdf(x,d,sig); else if(kind==="maanak") drawFormPdf(x,d,sig); else drawWork(x,d,sig);
    return c;
  }
  const DATA={
    work:()=>{ if(!S.rows.length) throw new Error("עדיין לא סומנו ימים בלוח.");
      return {month:$("#month").value.trim(),name:$("#name").value.trim(),tz:$("#tz").value.trim(),rows:S.rows.map(r=>({date:r.date,in:r.in,out:r.out,note:r.note}))}; },
    gefen:()=>{ const rows=G.rows.filter(r=>r.date); if(!rows.length) throw new Error("אין שורות בדוח.");
      return {school:$("#school").value.trim(),name:$("#name").value.trim(),tz:$("#tz").value.trim(),month:$("#gMonth").value.trim(),rows}; },
    maanak:()=>{ const d=FORMS.maanak.data(readForm("maanak")); if(d.error) throw new Error(d.error); return d.pdf; },
    hofesh:()=>{ const d=FORMS.hofesh.data(readForm("hofesh")); if(d.error) throw new Error(d.error); return d.pdf; },
    absence:()=>{ const d=FORMS.absence.data(readForm("absence")); if(d.error) throw new Error(d.error); return d.pdf; },
    outside:()=>{ const d=FORMS.outside.data(readForm("outside")); if(d.error) throw new Error(d.error); return d.pdf; },
    custom:()=>{ const d=FORMS.custom.data(readForm("custom")); if(d.error) throw new Error(d.error); return d.pdf; }
  };
  const TITLE={work:"כרטיס נוכחות",gefen:'דוח גפ"ן',maanak:"בקשה למענק השתלמות",hofesh:"בקשת יציאה לחופש",absence:"הצהרה על היעדרות",outside:"בקשה להיתר עבודת חוץ",custom:"טופס בכתיבה עצמית",hadracha:"תיעוד הדרכה",rikuz:"דף ריכוז הדרכות"};
  async function show(kind,statusSel){
    const body=$("#pvBody"); $("#pvTitle").textContent="תצוגה מקדימה · "+TITLE[kind];
    try{
      if(kind==="hadracha"||kind==="rikuz"){ body.innerHTML='<div class="pv-doc">'+(kind==="rikuz"?RKF.pdfHtml(RKF.collect()):HDF.pdfHtml(HDF.collect()))+'</div>';
        dlg.showModal(); fitDoc=Math.min(1,(body.clientWidth-20)/760); zoom=1; applyZoom(); body.scrollTop=0; return; }
      else { const c=await canvasOf(kind,DATA[kind]()); body.innerHTML=""; const img=new Image(); img.src=c.toDataURL("image/jpeg",0.9); img.alt="תצוגה מקדימה של הטופס"; body.appendChild(img); }
      dlg.showModal(); zoom=1; applyZoom(); body.scrollTop=0;
    }catch(e){ setStatus(statusSel,(e&&e.message)||"אי אפשר להציג תצוגה מקדימה.","err"); }
  }
  [["work","#make","#s5status"],["gefen","#gMake","#gMakeStatus"],["maanak","#mMake","#mStatus"],["hofesh","#hMake","#hStatus"],["absence","#abMake","#abStatus"],["outside","#owMake","#owStatus"],["custom","#cuMake","#cuStatus"],["hadracha","#hdMake","#hdStatus"],["rikuz","#rkMake","#rkStatus"]].forEach(([k,btn,st])=>{
    const b=$(btn); if(!b) return;
    const p=document.createElement("button"); p.type="button"; p.className="pvbtn"; p.textContent="👁 תצוגה מקדימה"; p.onclick=()=>show(k,st);
    b.after(p);
  });
})();
