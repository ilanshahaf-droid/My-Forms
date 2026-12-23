const W = "http://schemas.openxmlformats.org/wordprocessingml/2006/main";
const HEB_MONTHS = ["ינואר","פברואר","מרץ","אפריל","מאי","יוני","יולי","אוגוסט","ספטמבר","אוקטובר","נובמבר","דצמבר"];
const $ = s => document.querySelector(s);
try{ localStorage.removeItem("drv_tok"); }catch(_){}   // טוקן Google Drive נשמר רק ל-session (נמחק כשסוגרים את הדפדפן)
const store = {
  get(k){ try{ return localStorage.getItem(k); }catch(e){ return null; } },
  set(k,v,quiet){ try{ v==null ? localStorage.removeItem(k) : localStorage.setItem(k,v); }catch(e){} if(!quiet&&window.cloudOnChange) cloudOnChange(k,v); }
};
function setStatus(id,msg,kind){ const el=$(id); el.textContent=msg||""; el.className="status"+(kind?" "+kind:""); }
const pad2 = n => String(n).padStart(2,"0");

/* ---------- time & date helpers ---------- */
function normTime(v){
  if(v==null) return "";
  if(typeof v==="number"){ if(!isFinite(v)) return "";
    if(v>=1 && v<24){ // written as H.MM, e.g. 8.2 or 9.56
      const h=Math.floor(v); const mi=Math.round((v-h)*100); if(mi>59) return ""; return pad2(h)+":"+pad2(mi); }
    const frac = v - Math.floor(v); let mins = Math.round(frac*1440); if(mins===1440) mins=0;
    return pad2(Math.floor(mins/60))+":"+pad2(mins%60);
  }
  const s=String(v).trim(); if(!s) return "";
  const m=s.match(/(\d{1,2})\s*[:.]\s*(\d{1,2})/); if(!m) return "";
  let h=+m[1], mi=+m[2]; if(m[2].length===1) mi*=10; if(h>23||mi>59) return "";
  return pad2(h)+":"+pad2(mi);
}
function normDate(v,yearHint){ // -> YYYY-MM-DD
  if(v==null||v==="") return "";
  if(typeof v==="number" && window.XLSX){ if(v<1000) return ""; const d=XLSX.SSF.parse_date_code(v); if(d&&d.y) return d.y+"-"+pad2(d.m)+"-"+pad2(d.d); return ""; }
  if(v instanceof Date && !isNaN(v)) return v.getFullYear()+"-"+pad2(v.getMonth()+1)+"-"+pad2(v.getDate());
  const s=String(v).trim();
  let m=s.match(/(\d{4})-(\d{1,2})-(\d{1,2})/); if(m) return m[1]+"-"+pad2(m[2])+"-"+pad2(m[3]);
  m=s.match(/(\d{1,2})\s*[.\/-]\s*(\d{1,2})(?:\s*[.\/-]\s*(\d{1,4}))?/);
  if(!m) return "";
  const d=+m[1], mo=+m[2]; if(d<1||d>31||mo<1||mo>12) return "";
  let y = m[3]&&m[3].length===4 ? +m[3] : m[3]&&m[3].length===2 ? 2000+(+m[3]) : (yearHint||new Date().getFullYear()); // "202" = cut-off year
  return y+"-"+pad2(mo)+"-"+pad2(d);
}
const fmtDate = iso => { const [y,m,d]=iso.split("-"); return d+"/"+m+"/"+y; };
const dayName = iso => ["א׳","ב׳","ג׳","ד׳","ה׳","ו׳","ש׳"][new Date(iso+"T12:00:00").getDay()];

/* ---------- state ---------- */
const S = { clock:[], excel:{}, rows:[], monthAuto:true, tpl:null };

/* ---------- step 1: details & signature ---------- */
$("#name").value = store.get("att_name")||"";
$("#tz").value = store.get("att_tz")||"";
$("#name").addEventListener("input",e=>store.set("att_name",e.target.value));
$("#tz").addEventListener("input",e=>{ store.set("att_tz",e.target.value); renderDash(); });

const pad=$("#sigPad"), pctx=pad.getContext("2d"); let drawing=false, inked=false;
function sizePad(){ const r=pad.getBoundingClientRect(); if(!r.width) return; const dpr=window.devicePixelRatio||1;
  pad.width=Math.round(r.width*dpr); pad.height=Math.round(r.height*dpr); pctx.setTransform(dpr,0,0,dpr,0,0);
  pctx.lineCap="round"; pctx.lineJoin="round"; pctx.lineWidth=2.4; pctx.strokeStyle="#16245c"; inked=false; }
function pt(e){ const r=pad.getBoundingClientRect(); return [e.clientX-r.left,e.clientY-r.top]; }
pad.addEventListener("pointerdown",e=>{ drawing=true; pad.setPointerCapture(e.pointerId); const [x,y]=pt(e); pctx.beginPath(); pctx.moveTo(x,y); pctx.lineTo(x+.01,y+.01); pctx.stroke(); inked=true; });
pad.addEventListener("pointermove",e=>{ if(!drawing) return; const [x,y]=pt(e); pctx.lineTo(x,y); pctx.stroke(); });
["pointerup","pointercancel"].forEach(t=>pad.addEventListener(t,()=>drawing=false));
$("#sigClear").onclick=()=>{ pctx.clearRect(0,0,pad.width,pad.height); inked=false; };

function trimCanvas(src){
  const w=src.width,h=src.height,d=src.getContext("2d").getImageData(0,0,w,h).data;
  let x0=w,y0=h,x1=-1,y1=-1;
  for(let y=0;y<h;y++) for(let x=0;x<w;x++){ if(d[(y*w+x)*4+3]>20){ if(x<x0)x0=x; if(x>x1)x1=x; if(y<y0)y0=y; if(y>y1)y1=y; } }
  if(x1<0) return null;
  const m=6, out=document.createElement("canvas"); out.width=x1-x0+1+2*m; out.height=y1-y0+1+2*m;
  out.getContext("2d").drawImage(src,x0,y0,x1-x0+1,y1-y0+1,m,m,x1-x0+1,y1-y0+1); return out;
}
function showSig(){
  const s=store.get("att_sig");
  $("#sigPreview").style.display = s ? "block" : "none"; if(s) $("#sigPreview").src=s;
  pad.style.display = s ? "none" : "block";
  ["#sigSave","#sigClear"].forEach(q=>$(q).hidden=!!s); $("#sigRedo").hidden=!s;
  if(!s) requestAnimationFrame(sizePad);
  markDone();
}
$("#sigSave").onclick=()=>{ if(!inked){ setStatus("#s1status","קודם חתום במשבצת.","err"); return; }
  const t=trimCanvas(pad); if(!t){ setStatus("#s1status","לא נמצאה חתימה.","err"); return; }
  store.set("att_sig",t.toDataURL("image/png")); setStatus("#s1status","החתימה נשמרה.","ok"); showSig(); };
$("#sigRedo").onclick=()=>{ store.set("att_sig",null); showSig(); setStatus("#s1status",""); };
$("#sigFile").onchange=async e=>{ const f=e.target.files[0]; if(!f) return;
  const img=await loadImg(URL.createObjectURL(f)); const c=document.createElement("canvas");
  const sc=Math.min(1,600/img.width); c.width=Math.round(img.width*sc); c.height=Math.round(img.height*sc);
  const cx=c.getContext("2d"); cx.drawImage(img,0,0,c.width,c.height);
  // make near-white transparent
  const id=cx.getImageData(0,0,c.width,c.height); for(let i=0;i<id.data.length;i+=4){ const v=(id.data[i]+id.data[i+1]+id.data[i+2])/3; if(v>215) id.data[i+3]=0; }
  cx.putImageData(id,0,0); const t=trimCanvas(c)||c;
  store.set("att_sig",t.toDataURL("image/png")); showSig(); setStatus("#s1status","החתימה נשמרה מהתמונה.","ok"); e.target.value=""; };
window.addEventListener("resize",()=>{ if(pad.style.display!=="none") sizePad(); });

function loadImg(src){ return new Promise((res,rej)=>{ const i=new Image(); i.onload=()=>res(i); i.onerror=rej; i.src=src; }); }

/* ---------- spreadsheet reading ---------- */
/* קבצי שעון שבהם השעות שמורות כ"משך" (PT8H28M) – SheetJS לא קורא אותן, אז ממירים לשבר של יום */
function fixDurations(buf){
  try{
    const u8 = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
    if(u8[0] !== 0x50 || u8[1] !== 0x4B) return buf;          // לא קובץ xlsx
    const cfb = XLSX.CFB.read(u8, {type:"array"}); let changed = false;
    cfb.FileIndex.forEach((f, i) => {
      if(!/worksheets\/sheet\d*\.xml$/i.test(cfb.FullPaths[i]) || !f.content) return;
      let xml = new TextDecoder().decode(f.content); if(!/<v>P(?:\d+D)?T/.test(xml)) return;
      const out = xml.replace(/(<c\b[^>]*?)\s+t="d"([^>]*>)<v>P(?:(\d+)D)?T(?:(\d+)H)?(?:(\d+)M)?(?:([\d.]+)S)?<\/v>/g,
        (m, a, b, d, h, mi, s) => `${a}${b}<v>${((+d||0)*1440 + (+h||0)*60 + (+mi||0) + (+s||0)/60) / 1440}</v>`);
      f.content = new TextEncoder().encode(out); f.size = f.content.length; changed = true;
    });
    return changed ? XLSX.CFB.write(cfb, {type:"array", fileType:"zip"}) : buf;
  }catch(e){ return buf; }
}
function readSheets(buf){ const wb=XLSX.read(fixDurations(buf),{type:"array",cellDates:false});
  return wb.SheetNames.map(n=>XLSX.utils.sheet_to_json(wb.Sheets[n],{header:1,raw:true,defval:""})); }
// find a header row; spec = {key:[regex, required]}
function findHeader(rows,spec){
  for(let i=0;i<Math.min(rows.length,40);i++){
    const r=rows[i].map(x=>String(x).trim().toLowerCase()); const idx={}; let ok=true;
    for(const [k,[re,req]] of Object.entries(spec)){ const j=r.findIndex((x,jj)=>re.test(x)&&!Object.values(idx).includes(jj)); idx[k]=j; if(req&&j<0) ok=false; }
    if(ok) return {row:i,idx};
  }
  return null;
}
const COL={
  date:[/^(date|תאריך)\b|^תאריך/,true],
  in:[/check[\s-]?in|^כניסה|^שעת כניסה|^in$/,true],
  out:[/check[\s-]?out|^יציאה|^שעת יציאה|^out$/,true],
};
function yearIn(rows){ for(const r of rows) for(const c of r){ const m=String(c).match(/\b(20\d{2})\b/); if(m) return +m[1]; } return null; }

/* hours report (step 2) */
function parseHours(buf){
  const map={};
  for(const rows of readSheets(buf)){
    const h=findHeader(rows,{...COL, unit:[/work\s*unit\s*notes|הערות\s*יחיד/,false], day:[/day\s*notes|הערות\s*יום/,false]});
    if(!h) continue; const {idx}=h; const yh=yearIn(rows);
    for(const r of rows.slice(h.row+1)){
      const iso=normDate(r[idx.date],yh); if(!iso) continue;
      const tin=normTime(r[idx.in]), tout=normTime(r[idx.out]);
      const notes=[idx.unit>=0?r[idx.unit]:"", idx.day>=0?r[idx.day]:""].map(x=>String(x||"").trim()).filter(Boolean);
      if(!tin&&!tout&&!notes.length) continue;
      const p=map[iso]||(map[iso]={in:"",out:"",notes:[]});
      if(tin&&(!p.in||tin<p.in)) p.in=tin; if(tout&&(!p.out||tout>p.out)) p.out=tout;
      notes.forEach(n=>{ if(!p.notes.includes(n)) p.notes.push(n); });
    }
  }
  for(const p of Object.values(map)){ p.zero = !!p.in && p.in===p.out; if(p.zero){ p.in=""; p.out=""; } }
  return map;
}
const unitOf = iso => ((S.excel[iso]||{}).notes||[]).join("; ");

/* clock report (step 3) */
function parseClock(buf){
  const out=[];
  for(const rows of readSheets(buf)){
    const h=findHeader(rows,{...COL, status:[/סטטוס|פעילות|חריגה|status|סיבה|הער/,false]});
    if(!h) continue; const {idx}=h;
    const yh=yearIn(rows)||+(Object.keys(S.excel).sort()[0]||"").slice(0,4)||null;
    for(const r of rows.slice(h.row+1)){
      const iso=normDate(r[idx.date],yh); if(!iso) continue;
      out.push({date:iso,in:normTime(r[idx.in]),out:normTime(r[idx.out]),status:idx.status>=0?String(r[idx.status]||"").trim():""});
    }
    if(out.length) break;
  }
  return out;
}
// statuses that already account for the day (holiday, paid rest, internal training...) - nothing to report
const COVERED=/מנוחה|חג|חוה"?מ|ח\.\s*פנימית|פנימית|השתלמות|מילואים|שבתון|ערב\s*חג|מוכרז/;
// statuses meaning "you should have worked but there is no punch"
const ABSENT=/העדרות|היעדרות|ללא\s*דיווח|חסר\s*כל|לא\s*דווח/;
function clockMissing(c){
  if(!!c.in!==!!c.out) return !c.in?"in":"out";
  if(c.in&&c.out) return null;
  // no punch at all
  if(ABSENT.test(c.status)||/לא\s*נסגר|חסר|שגיאה/.test(c.status)) return "both";
  if(!c.status.trim()) return "both";      // a listed work day with no punch and no explanation
  if(COVERED.test(c.status)) return null;
  return null;
}
const isOff = m => m==="sick"||m==="vac"||m==="off";
// which kind of day-off an hours entry with no duration is, judging by its note
function offKind(iso){ const x=S.excel[iso]; if(!x||!x.zero) return null; const n=(x.notes||[]).join(" ");
  return /חופש/.test(n)?"vac": /מחל/.test(n)?"sick":"off"; }
const rowDone = r => isOff(r.miss) || (r.in && r.out);

function loadHoursBytes(bytes){
  S.excel=parseHours(bytes); if(window.CKW) CKW.excelLoaded();
  const n=Object.keys(S.excel).length;
  if(!n) setStatus("#s3status","לא נמצאו בקובץ עמודות תאריך, כניסה ויציאה.","err");
  else setStatus("#s3status",`נטענו ${n} ימי דיווח מהקובץ.`,"ok");
  if(!S.clock.length) jumpToMonth(Object.keys(S.excel));
  refreshFromExcel(); autoMonth(); renderCal(); renderRows(); renderCheck(); markDone();
  return Object.keys(S.excel);
}
function loadClockBytes(bytes){
  const rows=parseClock(bytes);
  if(!rows.length){ setStatus("#clockStatus","לא מצאתי בקובץ עמודות תאריך, כניסה ויציאה.","err"); return []; }
  S.clock=rows; buildFromClock(); jumpToMonth(rows.map(r=>r.date));
  const n=S.rows.length;
  setStatus("#clockStatus",`נקראו ${rows.length} ימים מדוח השעון. ${n?`ב-${n} מהם חסרה החתמה, והם סומנו בלוח.`:"לא נמצא אף יום עם החתמה חסרה."}`,"ok");
  S.monthAuto=true; autoMonth(); renderCal(); renderRows(); renderCheck(); markDone();
  if(window.CKW) CKW.afterClockFile();
  return rows.map(r=>r.date);
}
$("#xlsFile").onchange=async e=>{ const f=e.target.files[0]; if(!f) return;
  try{ if(!window.XLSX) throw new Error("nolib"); const bytes=new Uint8Array(await f.arrayBuffer());
    const dates=loadHoursBytes(bytes);
  }catch(err){ setStatus("#s3status","לא הצלחתי לקרוא את הקובץ.","err"); }
  e.target.value=""; };
$("#clockFile").onchange=async e=>{ const f=e.target.files[0]; if(!f) return;
  try{ if(!window.XLSX) throw new Error("nolib"); const bytes=new Uint8Array(await f.arrayBuffer());
    const dates=loadClockBytes(bytes);
  }catch(err){ setStatus("#clockStatus","לא הצלחתי לקרוא את הקובץ.","err"); }
  e.target.value=""; };
$("#copyPrompt").onclick=async()=>{ try{ await navigator.clipboard.writeText($("#clockPrompt").textContent.trim()); $("#copyPrompt").textContent="הועתק ✓"; }catch(e){ $("#copyPrompt").textContent="סמן והעתק ידנית"; } setTimeout(()=>$("#copyPrompt").textContent="העתק את ההנחיה",2000); };

/* ---------- step 3: calendar ---------- */
const MISS={in:"חסרה החתמת כניסה",out:"חסרה החתמת יציאה",both:"חסרה החתמת כניסה ויציאה"};
const OFF_NOTE={sick:"יום מחלה",vac:"יום חופשה",off:""};
const autoNote = r => r.unit || (isOff(r.miss) ? OFF_NOTE[r.miss] : "");
const noteOf = r => r.noteEdited ? r.note : autoNote(r);
let calY, calM; // month 1-12
(function initCal(){ const d=new Date(); d.setDate(1); d.setMonth(d.getMonth()-1); calY=d.getFullYear(); calM=d.getMonth()+1; })();
function newRow(iso,miss,c){ // c = clock row or null
  const x=S.excel[iso]||{}; const cin=c?c.in:"", cout=c?c.out:"";
  if(!cin&&!cout&&!isOff(miss)&&offKind(iso)) miss=offKind(iso);
  if(isOff(miss)) return {date:iso, miss, cin:"", cout:"", in:"", out:"", inX:false, outX:false, unit:unitOf(iso), note:"", noteEdited:false, absent:!!(c&&!c.in&&!c.out)};
  const keepIn = miss==="out" && cin, keepOut = miss==="in" && cout;   // the punch that DID register
  return {date:iso, miss, cin:keepIn?cin:"", cout:keepOut?cout:"",
    in: keepIn?cin:(x.in||""), out: keepOut?cout:(x.out||""),
    inX: !keepIn && !!x.in, outX: !keepOut && !!x.out, unit:unitOf(iso), note:"", noteEdited:false, absent:!!(c&&!c.in&&!c.out)};
}
function buildFromClock(){
  S.rows=S.clock.map(c=>{ const m=clockMissing(c); return m?newRow(c.date,m,c):null; }).filter(Boolean)
    .sort((a,b)=>a.date.localeCompare(b.date));
}
function renderCal(){
  $("#calTitle").textContent=HEB_MONTHS[calM-1]+" "+calY;
  const c=$("#cal"); c.innerHTML="";
  ["א","ב","ג","ד","ה","ו","ש"].forEach(d=>{ const e=document.createElement("div"); e.className="dow"; e.textContent=d; c.appendChild(e); });
  const first=new Date(calY,calM-1,1).getDay(), days=new Date(calY,calM,0).getDate();
  for(let i=0;i<first;i++) c.appendChild(document.createElement("div"));
  for(let d=1;d<=days;d++){
    const iso=calY+"-"+pad2(calM)+"-"+pad2(d); const b=document.createElement("button");
    const on=S.rows.some(r=>r.date===iso);
    b.setAttribute("aria-pressed",on); b.setAttribute("aria-label",d+" "+HEB_MONTHS[calM-1]);
    b.className=(S.excel[iso]&&(S.excel[iso].in||S.excel[iso].out)?"hasx ":"")+(new Date(calY,calM-1,d).getDay()===6?"sat":"");
    b.innerHTML=`<span>${d}</span><span class="dot"></span>`;
    b.onclick=()=>toggleDay(iso); c.appendChild(b);
  }
}
$("#calPrev").onclick=()=>{ if(--calM<1){calM=12;calY--;} renderCal(); };
$("#calNext").onclick=()=>{ if(++calM>12){calM=1;calY++;} renderCal(); };
function toggleDay(iso){
  const i=S.rows.findIndex(r=>r.date===iso);
  if(i>=0) S.rows.splice(i,1);
  else { const c=S.clock.find(x=>x.date===iso)||null; const m=(c&&clockMissing(c))||(c&&c.in&&!c.out?"out":c&&c.out&&!c.in?"in":"in");
    S.rows.push(newRow(iso,m,c)); S.rows.sort((a,b)=>a.date.localeCompare(b.date)); }
  autoMonth(); renderCal(); renderRows(); renderCheck();
}
function jumpToMonth(isos){ if(!isos.length) return;
  const counts={}; isos.forEach(k=>counts[k.slice(0,7)]=(counts[k.slice(0,7)]||0)+1);
  const best=Object.entries(counts).sort((a,b)=>b[1]-a[1])[0][0]; calY=+best.slice(0,4); calM=+best.slice(5,7); }
function refreshFromExcel(){ S.rows.forEach(r=>{ const x=S.excel[r.date]||{};
  if(!r.cin&&!r.cout&&!isOff(r.miss)&&offKind(r.date)){ r.miss=offKind(r.date); r.in=r.out=""; r.inX=r.outX=false; r.unit=unitOf(r.date); return; }
  if(isOff(r.miss)){ r.unit=unitOf(r.date); return; }
  if(!r.cin){ r.in = x.in||(r.inX?"":r.in); r.inX=!!x.in; }
  if(!r.cout){ r.out = x.out||(r.outX?"":r.out); r.outX=!!x.out; }
  r.unit=unitOf(r.date); }); }
// days the hours file reports work, but the clock shows no punch at all and they aren't marked
function renderCheck(){
  const box=$("#check"); box.innerHTML="";
  if(!S.clock.length||!Object.keys(S.excel).length){ box.hidden=true; return; }
  const cl={}; S.clock.forEach(c=>cl[c.date]=c);
  const months=new Set(S.clock.map(c=>c.date.slice(0,7)));
  const odd=Object.keys(S.excel).filter(d=>months.has(d.slice(0,7)) && (S.excel[d].in||S.excel[d].out) && !S.rows.some(r=>r.date===d)
    && (!cl[d] || (!cl[d].in&&!cl[d].out))).sort();
  if(!odd.length){ box.hidden=true; return; }
  box.hidden=false;
  box.innerHTML=`<b>שווה לבדוק:</b> ${window.CKW?CKW.srcText():"באקסל"} יש דיווח שעות בימים האלה, אבל בדוח השעון של העבודה אין להם שום החתמה. אם השעון לא קלט אותם, לחץ כדי להוסיף: `;
  odd.forEach(d=>{ const b=document.createElement("button"); b.textContent=fmtDate(d).slice(0,5); b.onclick=()=>{ const r=newRow(d,"both",null); S.rows.push(r); S.rows.sort((a,b)=>a.date.localeCompare(b.date)); renderCal(); renderRows(); renderCheck(); }; box.appendChild(b); });
}

/* ---------- step 4: rows ---------- */
function autoMonth(){ if(!S.monthAuto) return; const d=(S.rows[0]||{}).date||(calY+"-"+pad2(calM));
  const [y,m]=d.split("-"); $("#month").value=HEB_MONTHS[+m-1]+" "+y; }
$("#month").addEventListener("input",()=>S.monthAuto=false);
function renderRows(){
  const tb=$("#rows"); tb.innerHTML="";
  $("#noRows").hidden=S.rows.length>0;
  S.rows.forEach((r,i)=>{
    r.note=noteOf(r);
    const tr=document.createElement("tr");
    const lacking=!rowDone(r);
    const chip = isOff(r.miss) ? '<span class="chip ok">ללא שעות</span>'
      : lacking ? (r.absent&&!r.in&&!r.out ? '<span class="chip">אין החתמה ואין שעות באקסל: הזן שעות או בחר מחלה/חופשה</span>' : '<span class="chip">חסרה שעה</span>')
      : '<span class="chip ok">מלא</span>';
    const src=(c,x,v)=>c?"שעון":x?(window.CKW?CKW.label():"אקסל"):v?"ידני":"";
    tr.innerHTML=`<td><b>${fmtDate(r.date)}</b> <span class="src">יום ${dayName(r.date)}</span></td>
      <td><select aria-label="מה חסר"><option value="in">כניסה</option><option value="out">יציאה</option><option value="both">שתיהן</option><option value="sick">יום מחלה</option><option value="vac">יום חופשה</option><option value="off">יום ללא שעות</option></select></td>
      <td><input type="time" data-k="in" ${isOff(r.miss)?"disabled":""} value="${r.in}" class="${r.inX?"fromx":""}" aria-label="כניסה"><span class="src">${src(r.cin,r.inX,r.in)}</span></td>
      <td><input type="time" data-k="out" ${isOff(r.miss)?"disabled":""} value="${r.out}" class="${r.outX?"fromx":""}" aria-label="יציאה"><span class="src">${src(r.cout,r.outX,r.out)}</span></td>
      <td><input type="text" class="note" data-k="note" value="${esc(r.note)}" aria-label="הערות">${chip}</td>
      <td><button class="x" aria-label="הסר יום">✕</button></td>`;
    const sel=tr.querySelector("select"); sel.value=r.miss;
    sel.onchange=()=>{ const c=S.clock.find(x=>x.date===r.date)||null; const fresh=newRow(r.date,sel.value,c);
      fresh.note=r.note; fresh.noteEdited=r.noteEdited; S.rows[i]=fresh; renderRows(); };
    tr.querySelectorAll("input").forEach(inp=>inp.addEventListener("change",()=>{ const k=inp.dataset.k; r[k]=inp.value;
      if(k==="in"){ r.inX=false; r.cin=""; } if(k==="out"){ r.outX=false; r.cout=""; } if(k==="note") r.noteEdited=true; renderRows(); }));
    tr.querySelector(".x").onclick=()=>{ S.rows.splice(i,1); renderRows(); renderCal(); renderCheck(); };
    tb.appendChild(tr);
  });
  markDone();
}
function esc(s){ return String(s).replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c])); }

function markDone(){
  $("#s1").classList.toggle("done", !!($("#name").value&&store.get("att_sig")));
  $("#sClock").classList.toggle("done", S.clock.length>0);
  $("#s3").classList.toggle("done", Object.keys(S.excel).length>0);
  $("#s2").classList.toggle("done", S.rows.length>0);
  $("#s4").classList.toggle("done", S.rows.length>0 && S.rows.every(rowDone));
  renderDash();
}
$("#name").addEventListener("input",markDone);

/* ---------- step 5: docx ---------- */
function b64ToBytes(b){ const s=atob(b), a=new Uint8Array(s.length); for(let i=0;i<s.length;i++) a[i]=s.charCodeAt(i); return a; }
function bytesToB64(a){ let s=""; for(let i=0;i<a.length;i+=0x8000) s+=String.fromCharCode.apply(null,a.subarray(i,i+0x8000)); return btoa(s); }
function loadTpl(){ const c=store.get("att_tpl"); $("#tplReset").hidden=!c; return b64ToBytes(c||TEMPLATE_B64); }
$("#tplFile").onchange=async e=>{ const f=e.target.files[0]; if(!f) return;
  const bytes=new Uint8Array(await f.arrayBuffer());
  try{ const z=await JSZip.loadAsync(bytes); if(!z.file("word/document.xml")) throw 0; store.set("att_tpl",bytesToB64(bytes)); loadTpl(); setStatus("#s5status","התבנית הוחלפה.","ok"); }
  catch(err){ setStatus("#s5status","זה לא נראה כמו קובץ וורד תקין.","err"); } e.target.value=""; };
$("#tplReset").onclick=()=>{ store.set("att_tpl",null); loadTpl(); setStatus("#s5status","חזרנו לתבנית המקורית.","ok"); };

const elsW=(n,tag)=>Array.from(n.getElementsByTagNameNS(W,tag));
const textOf=n=>elsW(n,"t").map(t=>t.textContent).join("");
function directChildren(n,tag){ return Array.from(n.childNodes).filter(c=>c.nodeType===1&&c.namespaceURI===W&&c.localName===tag); }
function mk(doc,tag){ return doc.createElementNS(W,"w:"+tag); }
function setT(t,txt){ t.textContent=txt; t.setAttributeNS("http://www.w3.org/XML/1998/namespace","xml:space","preserve"); }
const RPR_AFTER_U=["effect","bdr","shd","fitText","vertAlign","rtl","cs","em","lang","eastAsianLayout","specVanish","oMath"];
function ensureRPr(doc,r){ let rp=directChildren(r,"rPr")[0]; if(!rp){ rp=mk(doc,"rPr"); r.insertBefore(rp,r.firstChild); } return rp; }
function insertOrdered(rp,el,afterNames){ // insert el before the first child whose name is in afterNames
  const ref=Array.from(rp.childNodes).find(c=>c.nodeType===1&&afterNames.includes(c.localName)); rp.insertBefore(el,ref||null); }
function setUnderline(doc,r){ const rp=ensureRPr(doc,r); if(directChildren(rp,"u").length) return; const u=mk(doc,"u"); u.setAttributeNS(W,"w:val","single"); insertOrdered(rp,u,RPR_AFTER_U); }
function setBold(doc,r){ const rp=ensureRPr(doc,r);
  if(!directChildren(rp,"b").length) insertOrdered(rp,mk(doc,"b"),["bCs","i","iCs","caps","smallCaps","strike","dstrike","outline","shadow","emboss","imprint","noProof","snapToGrid","vanish","webHidden","color","spacing","w","kern","position","sz","szCs","highlight","u",...RPR_AFTER_U]);
  if(!directChildren(rp,"bCs").length) insertOrdered(rp,mk(doc,"bCs"),["i","iCs","caps","smallCaps","strike","dstrike","outline","shadow","emboss","imprint","noProof","snapToGrid","vanish","webHidden","color","spacing","w","kern","position","sz","szCs","highlight","u",...RPR_AFTER_U]); }
function centerPara(doc,p){ let pp=directChildren(p,"pPr")[0]; if(!pp){ pp=mk(doc,"pPr"); p.insertBefore(pp,p.firstChild); }
  directChildren(pp,"jc").forEach(j=>pp.removeChild(j)); const jc=mk(doc,"jc"); jc.setAttributeNS(W,"w:val","center");
  insertOrdered(pp,jc,["textDirection","textAlignment","textboxTightWrap","outlineLvl","divId","cnfStyle","rPr","sectPr","pPrChange"]); }
function fillBlank(doc,p,value,opts){
  opts=opts||{};
  const runs=elsW(p,"r"); let r=runs.find(x=>/_{2,}/.test(textOf(x)));
  if(!r){ r=mk(doc,"r"); const t=mk(doc,"t"); setT(t," "+value); r.appendChild(t); p.appendChild(r); if(opts.underline) setUnderline(doc,r); return r; }
  const t=elsW(r,"t").find(t=>/_{2,}/.test(t.textContent));
  if(opts.underline&&value){
    // split: text before the blank stays as is, the value goes in its own underlined run
    const before=t.textContent.replace(/_{2,}.*$/,""); setT(t,before+" ");
    const vr=r.cloneNode(true); elsW(vr,"t").forEach((x,i)=>{ if(i) x.parentNode.removeChild(x); }); setT(elsW(vr,"t")[0],"  "+value+"    ");
    setUnderline(doc,vr); r.parentNode.insertBefore(vr,r.nextSibling);
  } else setT(t,t.textContent.replace(/_{2,}/,value?" "+value:""));
  let after=false; runs.forEach(x=>{ if(x===r){after=true;return;} if(after) elsW(x,"u").forEach(u=>u.parentNode.removeChild(u)); });
  return r;
}
function _unused_fillBlank(doc,p,value){
  const runs=elsW(p,"r"); const r=runs.find(x=>/_{2,}/.test(textOf(x)));
  if(!r){ const nr=mk(doc,"r"); const t=mk(doc,"t"); setT(t," "+value); nr.appendChild(t); p.appendChild(nr); return nr; }
  const t=elsW(r,"t").find(t=>/_{2,}/.test(t.textContent)); setT(t,t.textContent.replace(/_{2,}/,value?" "+value:""));
  let after=false; runs.forEach(x=>{ if(x===r){after=true;return;} if(after) elsW(x,"u").forEach(u=>u.parentNode.removeChild(u)); });
  return r;
}
function setCell(doc,tc,text,rprTpl){
  let p=directChildren(tc,"p")[0]; if(!p){ p=mk(doc,"p"); tc.appendChild(p); }
  directChildren(p,"r").forEach(r=>p.removeChild(r));
  if(!text) return;
  const r=mk(doc,"r");
  if(rprTpl){ const rp=rprTpl.cloneNode(true); elsW(rp,"rtl").forEach(x=>x.parentNode.removeChild(x));
    if(/[\u0590-\u05FF]/.test(text)) rp.appendChild(mk(doc,"rtl")); r.appendChild(rp); }
  else if(/[\u0590-\u05FF]/.test(text)){ const rp=mk(doc,"rPr"); rp.appendChild(mk(doc,"rtl")); r.appendChild(rp); }
  const t=mk(doc,"t"); setT(t,text); r.appendChild(t); p.appendChild(r);
}
function findCol(cells,re){ return cells.findIndex(c=>re.test(textOf(c).trim())); }

const SIG_LINE=22; // underscores under the signature
// write into a cell using the paragraph's own formatting
function setCellP(doc,tc,text){
  const p=directChildren(tc,"p")[0]; if(!p) return;
  directChildren(p,"r").forEach(r=>p.removeChild(r));
  if(!text) return;
  const r=mk(doc,"r"); const pp=directChildren(p,"pPr")[0]; const mark=pp&&directChildren(pp,"rPr")[0];
  const rp=mark?mark.cloneNode(true):mk(doc,"rPr");
  elsW(rp,"rtl").forEach(x=>x.parentNode.removeChild(x)); if(/[\u0590-\u05FF]/.test(text)) rp.appendChild(mk(doc,"rtl"));
  r.appendChild(rp); const t=mk(doc,"t"); setT(t,text); r.appendChild(t); p.appendChild(r);
}
function fillGefen(doc,data){
  const tbls=elsW(doc,"tbl");
  for(const t of tbls) for(const tr of directChildren(t,"tr")){
    const tcs=directChildren(tr,"tc"); if(tcs.length!==2) continue; const lab=textOf(tcs[0]);
    const v=/שם\s*ביה/.test(lab)?data.school:/שם\s*ה?פסיכולוג/.test(lab)?data.name:/ת\.?\s*ז/.test(lab)?data.tz:/חודש/.test(lab)?data.month:null;
    if(v!=null) setCellP(doc,tcs[1],v);
  }
  const tbl=tbls.find(t=>{ const tr=directChildren(t,"tr")[0]; return tr&&/התחלה/.test(textOf(tr)); });
  if(!tbl) throw new Error("לא נמצאה בתבנית טבלת שעות.");
  const trs=directChildren(tbl,"tr"), head=directChildren(trs[0],"tc");
  const col=re=>findCol(head,re);
  const cD=col(/תאריך/), cW=col(/^יום/), cS=col(/התחלה/), cE=col(/סיום/), cT=col(/סה/);
  const totalTr=trs.slice(1).find(tr=>/סה"?כ/.test(textOf(tr)));
  const dataTrs=trs.slice(1,totalTr?trs.indexOf(totalTr):trs.length);
  while(dataTrs.length<data.rows.length){ // more sessions than lines on the form: add lines
    const c=dataTrs[dataTrs.length-1].cloneNode(true);
    elsW(c,"r").forEach(r=>r.parentNode.removeChild(r)); tbl.insertBefore(c,totalTr||null); dataTrs.push(c); }
  let sum=0;
  data.rows.forEach((r,i)=>{ const tcs=directChildren(dataTrs[i],"tc"); const m=gDur(r); sum+=m;
    if(cD>=0) setCellP(doc,tcs[cD],fmtDate(r.date)); if(cW>=0) setCellP(doc,tcs[cW],dayFull(r.date));
    if(cS>=0) setCellP(doc,tcs[cS],r.in); if(cE>=0) setCellP(doc,tcs[cE],r.out); if(cT>=0) setCellP(doc,tcs[cT],fmtHM(m)); });
  if(totalTr){ const tcs=directChildren(totalTr,"tc"); setCellP(doc,tcs[tcs.length-1],fmtHM(sum)); }
  return data.rows.length;
}
async function buildDocx(data,kind){
  let sigPos=null;
  const zip=await JSZip.loadAsync(kind==="gefen"?b64ToBytes(GEFEN_B64):loadTpl());
  const xml=await zip.file("word/document.xml").async("string");
  const doc=new DOMParser().parseFromString(xml,"application/xml");
  const body=elsW(doc,"body")[0];
  const topPs=directChildren(body,"p");
  const warn=[];
  for(const p of topPs){
    const tx=textOf(p);
    if(/כרטיס\s*נוכחות/.test(tx)){ fillBlank(doc,p,data.month); centerPara(doc,p);
      // drop trailing blank runs so centering isn't skewed, bold everything (bCs = bold for Hebrew)
      elsW(p,"r").forEach(r=>{ if(!textOf(r).trim() && !elsW(r,"drawing").length) r.parentNode.removeChild(r); else setBold(doc,r); }); }
    else if(/^\s*שם\s*:/.test(tx)) fillBlank(doc,p,data.name,{underline:true});
    else if(/^\s*ת\.?\s*ז/.test(tx)) fillBlank(doc,p,data.tz,{underline:true});
    else if(/חתימת\s*ה?פסיכולוג|חתימת\s*העובד|חתימת\s*עובד/.test(tx) && data.sig){
      // drop old drawings in this paragraph, put signature after the colon
      elsW(p,"drawing").forEach(d=>{ const r=d.parentNode; r.parentNode.removeChild(r); });
      const runs=elsW(p,"r"); const ur=runs.find(x=>/_{2,}/.test(textOf(x)));
      if(ur){ const t=elsW(ur,"t").find(t=>/_{2,}/.test(t.textContent)); setT(t,t.textContent.replace(/_{2,}/,"_".repeat(SIG_LINE))); }
      else { const nr=mk(doc,"r"); const t=mk(doc,"t"); setT(t,"_".repeat(SIG_LINE)); nr.appendChild(t); p.appendChild(nr); }
      const label=textOf(p).replace(/_+/g,"");
      const sp=elsW(p,"spacing").find(x=>x.parentNode.localName==="pPr");
      const szEl=elsW(p,"sz").find(x=>x.parentNode&&x.parentNode.parentNode&&x.parentNode.parentNode.localName==="r");
      const pt=szEl?(+(szEl.getAttributeNS(W,"val")||szEl.getAttribute("w:val"))/2||11):11;
      sigPos={labelChars:label.length, pt, before:sp?+(sp.getAttributeNS(W,"before")||sp.getAttribute("w:before")||0):0};
      const mr=mk(doc,"r"); const mt=mk(doc,"t"); mt.textContent="@@SIGNATURE@@"; mr.appendChild(mt); p.appendChild(mr);
    }
  }
  // table
  let filled=0;
  if(kind==="gefen") filled=fillGefen(doc,data); else {
  const tbl=elsW(doc,"tbl").find(t=>{ const tr=directChildren(t,"tr")[0]; const x=tr?textOf(tr):""; return /תאריך/.test(x)&&/כניסה/.test(x); });
  if(!tbl) throw new Error("לא נמצאה בתבנית טבלה עם עמודות תאריך וכניסה.");
  const trs=directChildren(tbl,"tr"); const head=directChildren(trs[0],"tc");
  const cD=findCol(head,/תאריך/), cI=findCol(head,/כניסה/), cO=findCol(head,/יציאה/), cN=findCol(head,/הערות/);
  const byDay={}; data.rows.forEach(r=>byDay[+r.date.split("-")[2]]=r);
  for(const tr of trs.slice(1)){
    const tcs=directChildren(tr,"tc"); if(!tcs[cD]) continue;
    const m=textOf(tcs[cD]).match(/\d+/); if(!m) continue; const r=byDay[+m[0]]; if(!r) continue;
    const rpr=elsW(tcs[cD],"rPr").find(x=>x.parentNode.localName==="r")||null;
    if(cI>=0) setCell(doc,tcs[cI],r.in,rpr);
    if(cO>=0) setCell(doc,tcs[cO],r.out,rpr);
    if(cN>=0) setCell(doc,tcs[cN],r.note,rpr);
    filled++;
  }
  }
  let out=new XMLSerializer().serializeToString(doc);
  if(!/^<\?xml/.test(out)) out='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\r\n'+out;
  if(data.sig){
    const rid="rIdAttSig1"; const {bytes,w,h}=data.sig;
    const CM=360000;
    const A="http://schemas.openxmlformats.org/drawingml/2006/main", PIC="http://schemas.openxmlformats.org/drawingml/2006/picture";
    let cx=Math.round(3.6*CM), cy2=Math.round(cx*h/w); if(cy2>1.1*CM){ cy2=Math.round(1.1*CM); cx=Math.round(cy2*w/h); }
    // page text width from the section properties (twips -> EMU)
    const sect=elsW(doc,"pgSz")[0], mar=elsW(doc,"pgMar")[0]; const ga=(el,n)=>el?+(el.getAttributeNS(W,n)||el.getAttribute("w:"+n)||0):0;
    const textW=((ga(sect,"w")||11906)-(ga(mar,"left")||1800)-(ga(mar,"right")||1800))*635;
    const PT=sigPos?sigPos.pt:11; const CHAR=0.01727*PT*CM; // average glyph width at the form's body size
    const labelW=(sigPos?sigPos.labelChars:20)*CHAR, lineW=SIG_LINE*CHAR;
    const lineCenterFromLeft=textW-labelW-lineW/2;              // paragraph is right-aligned (RTL)
    const posH=Math.round(lineCenterFromLeft-cx/2);
    const baseline=((sigPos?sigPos.before:120)*635)+Math.round(0.0382*PT*CM); // top of paragraph -> text baseline
    const posV=Math.round(baseline-cy2+0.05*CM);                 // signature bottom just above the line
    const drawing=`<w:r><w:rPr><w:noProof/></w:rPr><w:drawing><wp:anchor distT="0" distB="0" distL="0" distR="0" simplePos="0" relativeHeight="251660288" behindDoc="0" locked="0" layoutInCell="1" allowOverlap="1"><wp:simplePos x="0" y="0"/><wp:positionH relativeFrom="margin"><wp:posOffset>${posH}</wp:posOffset></wp:positionH><wp:positionV relativeFrom="paragraph"><wp:posOffset>${posV}</wp:posOffset></wp:positionV><wp:extent cx="${cx}" cy="${cy2}"/><wp:effectExtent l="0" t="0" r="0" b="0"/><wp:wrapNone/><wp:docPr id="9101" name="Signature"/><wp:cNvGraphicFramePr><a:graphicFrameLocks xmlns:a="${A}" noChangeAspect="1"/></wp:cNvGraphicFramePr><a:graphic xmlns:a="${A}"><a:graphicData uri="${PIC}"><pic:pic xmlns:pic="${PIC}"><pic:nvPicPr><pic:cNvPr id="0" name="signature.png"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="${rid}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy2}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:anchor></w:drawing></w:r>`;
    const re=/<w:r(?:\s[^>]*)?>\s*<w:t(?:\s[^>]*)?>@@SIGNATURE@@<\/w:t>\s*<\/w:r>/;
    if(re.test(out)){
      out=out.replace(re,drawing);
      const rootEnd=out.indexOf(">",out.indexOf("<w:document"));
      let root=out.slice(0,rootEnd);
      if(!/xmlns:wp=/.test(root)) root+=' xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing"';
      if(!/xmlns:r=/.test(root)) root+=' xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"';
      out=root+out.slice(rootEnd);
      zip.file("word/media/att_signature.png",bytes);
      const relPath="word/_rels/document.xml.rels"; let rels=await zip.file(relPath).async("string");
      rels=rels.replace("</Relationships>",`<Relationship Id="${rid}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/att_signature.png"/></Relationships>`);
      zip.file(relPath,rels);
      let ct=await zip.file("[Content_Types].xml").async("string");
      if(!/Extension="png"/i.test(ct)) ct=ct.replace("<Types ",'<Types ').replace(/(<Types[^>]*>)/,'$1<Default Extension="png" ContentType="image/png"/>');
      zip.file("[Content_Types].xml",ct);
    } else warn.push("sig");
  }
  zip.file("word/document.xml",out);
  const blob=await zip.generateAsync({type:"blob",mimeType:"application/vnd.openxmlformats-officedocument.wordprocessingml.document",compression:"DEFLATE"});
  return {blob,filled,warn};
}
function sigData(){ const s=store.get("att_sig"); if(!s) return Promise.resolve(null);
  return loadImg(s).then(img=>({bytes:b64ToBytes(s.split(",")[1]),w:img.naturalWidth,h:img.naturalHeight})); }

let lastFile=null;
$("#make").onclick=async()=>{
  const btn=$("#make"); btn.disabled=true; setStatus("#s5status","בונה את הקובץ…");
  try{
    if(!window.JSZip) throw new Error("ספריית הוורד לא נטענה. בדוק את החיבור לאינטרנט ונסה שוב.");
    if(!S.rows.length) throw new Error("עדיין לא סומנו ימים בלוח בשלב 3.");
    const data={month:$("#month").value.trim(),name:$("#name").value.trim(),tz:$("#tz").value.trim(),rows:S.rows,sig:await sigData()};
    const {blob,filled,warn}=await buildDocx(data);
    const ym=(S.rows[0].date||"").slice(0,7);
    const fname=`כרטיס_נוכחות_${data.month.replace(/\s+/g,"_")||ym}.docx`;
    const a=$("#dl"); if(a.href) URL.revokeObjectURL(a.href); a.href=URL.createObjectURL(blob); a.download=fname; a.click();
    lastFile=new File([blob],fname,{type:blob.type}); renderDash(); $("#driveBtn").hidden=!driveOn();
    preparePdf("work",{month:data.month,name:data.name,tz:data.tz,rows:S.rows.map(r=>({date:r.date,in:r.in,out:r.out,note:r.note}))},fname);
    const missing=S.rows.filter(r=>!rowDone(r)).length;
    let msg=`הקובץ מוכן: ${filled} ימים מולאו.`;
    if(cloud.user){ const ok=await cloudSaveReport(blob,ym,"work"); msg+= ok?" נשמר גם בענן.":" השמירה בענן נכשלה."; } if(missing) msg+=` שים לב: ב-${missing} ימים עדיין חסרה שעה.`;
    if(!data.sig) msg+=" לא נוספה חתימה כי אין חתימה שמורה."; if(warn.includes("sig")) msg+=" לא מצאתי בתבנית שורת חתימה.";
    setStatus("#s5status",msg,missing?"err":"ok");
  }catch(e){ setStatus("#s5status",e.message||"יצירת הקובץ נכשלה.","err"); }
  finally{ btn.disabled=false; }
};

/* ================= Gefen report ================= */
const G={rows:[],monthAuto:true};
const dayFull = iso => ["ראשון","שני","שלישי","רביעי","חמישי","שישי","שבת"][new Date(iso+"T12:00:00").getDay()];
const toMin = t => { const m=/^(\d{1,2}):(\d{2})$/.exec(t||""); return m?+m[1]*60+ +m[2]:null; };
const fmtHM = m => Math.floor(m/60)+":"+pad2(m%60);
function gDur(r){ const a=toMin(r.in), b=toMin(r.out); if(a==null||b==null) return 0; return Math.max(0,b-a-(r.brk||0)); }
function brkMin(v){ if(v==null||v==="") return 0; if(typeof v==="number") return v<1?Math.round(v*1440):0; const t=normTime(v); return t?toMin(t):0; }
function parseGefen(bytes){
  const out=[];
  for(const rows of readSheets(bytes)){
    const h=findHeader(rows,{...COL, brk:[/^break$|הפסק/,false]}); if(!h) continue; const {idx}=h; const yh=yearIn(rows);
    for(const r of rows.slice(h.row+1)){
      const iso=normDate(r[idx.date],yh); if(!iso) continue;
      const tin=normTime(r[idx.in]), tout=normTime(r[idx.out]);
      if(!tin||!tout||tin===tout) continue;              // no duration = not a work session
      out.push({date:iso,in:tin,out:tout,brk:idx.brk>=0?brkMin(r[idx.brk]):0});
    }
    if(out.length) break;
  }
  return out.sort((a,b)=>(a.date+a.in).localeCompare(b.date+b.in));
}
function gAutoMonth(){ if(!G.monthAuto||!G.rows.length) return; const ym=monthOf(G.rows.map(r=>r.date)); $("#gMonth").value=monthLabel(ym); }
$("#gMonth").addEventListener("input",()=>G.monthAuto=false);
function renderG(){
  const tb=$("#gRows"); tb.innerHTML=""; $("#gNoRows").hidden=G.rows.length>0; let sum=0;
  G.rows.forEach((r,i)=>{ const m=gDur(r); sum+=m; const tr=document.createElement("tr");
    tr.innerHTML=`<td><input type="date" data-k="date" value="${r.date}" aria-label="תאריך"></td><td>${dayFull(r.date)}</td>
      <td><input type="time" data-k="in" value="${r.in}" aria-label="שעת התחלה"></td><td><input type="time" data-k="out" value="${r.out}" aria-label="שעת סיום"></td>
      <td><b>${fmtHM(m)}</b>${r.brk?`<span class="src">כולל הפסקה ${fmtHM(r.brk)}</span>`:""}</td><td><button class="x" aria-label="מחק שורה">✕</button></td>`;
    tr.querySelectorAll("input").forEach(inp=>inp.addEventListener("change",()=>{ r[inp.dataset.k]=inp.value;
      if(inp.dataset.k==="date") G.rows.sort((a,b)=>(a.date+a.in).localeCompare(b.date+b.in)); gAutoMonth(); renderG(); }));
    tr.querySelector(".x").onclick=()=>{ G.rows.splice(i,1); renderG(); };
    tb.appendChild(tr); });
  $("#gTotal").textContent=fmtHM(sum);
  $("#g2").classList.toggle("done",G.rows.length>0);
  $("#g1").classList.toggle("done",!!($("#school").value.trim()&&$("#gMonth").value.trim()));
  renderDash();
}
function loadGefenBytes(bytes){
  G.rows=parseGefen(bytes);
  if(!G.rows.length) setStatus("#gStatus","לא מצאתי בקובץ שורות עם תאריך, כניסה ויציאה.","err");
  else setStatus("#gStatus",`נטענו ${G.rows.length} שורות, סה"כ ${fmtHM(G.rows.reduce((a,r)=>a+gDur(r),0))} שעות.`,"ok");
  G.monthAuto=true; gAutoMonth(); renderG(); return G.rows.map(r=>r.date);
}
$("#gFile").onchange=async e=>{ const f=e.target.files[0]; if(!f) return;
  try{ const bytes=new Uint8Array(await f.arrayBuffer()); const d=loadGefenBytes(bytes); }
  catch(err){ setStatus("#gStatus","לא הצלחתי לקרוא את הקובץ.","err"); } e.target.value=""; };
$("#gAdd").onclick=()=>{ const d=$("#gAddDate").value; if(!d) return; G.rows.push({date:d,in:"",out:"",brk:0});
  G.rows.sort((a,b)=>(a.date+a.in).localeCompare(b.date+b.in)); gAutoMonth(); renderG(); };
$("#school").value=store.get("att_school")||"";
$("#school").addEventListener("input",e=>{ store.set("att_school",e.target.value); renderG(); });
let gLast=null;
$("#gMake").onclick=async()=>{
  const btn=$("#gMake"); btn.disabled=true; setStatus("#gMakeStatus","בונה את הקובץ…");
  try{
    if(!window.JSZip) throw new Error("ספריית הוורד לא נטענה. בדוק את החיבור לאינטרנט ונסה שוב.");
    const rows=G.rows.filter(r=>r.date);
    if(!rows.length) throw new Error("אין שורות בדוח. טען את השעות משעון הנוכחות או הוסף שורה.");
    const bad=rows.filter(r=>toMin(r.in)==null||toMin(r.out)==null).length;
    const data={school:$("#school").value.trim(),name:$("#name").value.trim(),tz:$("#tz").value.trim(),month:$("#gMonth").value.trim(),rows,sig:await sigData()};
    const {blob,filled,warn}=await buildDocx(data,"gefen");
    const ym=monthOf(rows.map(r=>r.date));
    const fname=`דיווח_גפן_${(data.month||ym).replace(/\s+/g,"_")}.docx`;
    const a=$("#dl"); if(a.href) URL.revokeObjectURL(a.href); a.href=URL.createObjectURL(blob); a.download=fname; a.click();
    gLast=new File([blob],fname,{type:blob.type}); renderDash(); $("#gDriveBtn").hidden=!driveOn(); preparePdf("gefen",{school:data.school,name:data.name,tz:data.tz,month:data.month,rows},fname);
    let msg=`הדוח מוכן: ${filled} שורות, סה"כ ${fmtHM(rows.reduce((s,r)=>s+gDur(r),0))} שעות.`;
    if(cloud.user){ const ok=await cloudSaveReport(blob,ym,"gefen"); msg+= ok?" נשמר גם בענן.":" השמירה בענן נכשלה."; }
    if(bad) msg+=` שים לב: ב-${bad} שורות חסרה שעה.`; if(!data.school) msg+=" שם בית הספר ריק."; if(!data.sig) msg+=" לא נוספה חתימה כי אין חתימה שמורה.";
    setStatus("#gMakeStatus",msg,bad||!data.school?"err":"ok");
  }catch(e){ setStatus("#gMakeStatus",e.message||"יצירת הקובץ נכשלה.","err"); }
  finally{ btn.disabled=false; }
};
/* ================= PDF, drawn in the browser =================
   The form is drawn straight onto a canvas (A4) and wrapped in a PDF with jsPDF.
   No Google, no network: it's ready a moment after "הפק". */
const A4W=794, A4H=1123, PDF_SCALE=2.5;
const PDF_FONT='Arimo, Arial, "Noto Sans Hebrew", "Assistant", sans-serif';
let jsPdfP=null;
function loadJsPdf(){
  if(window.jspdf) return Promise.resolve(window.jspdf);
  return jsPdfP||(jsPdfP=new Promise((res,rej)=>{ const sc=document.createElement("script");
    sc.src="lib/jspdf.umd.min.js";
    sc.onload=()=>window.jspdf?res(window.jspdf):rej(new Error("jspdf")); sc.onerror=()=>{ jsPdfP=null; rej(new Error("jspdf")); };
    document.head.appendChild(sc); }));
}
async function pdfFonts(){ try{ await Promise.all(["400 16px Arimo","700 16px Arimo"].map(f=>document.fonts.load(f,"אבג 123"))); }catch(e){} }
function pdfCanvas(){
  const c=document.createElement("canvas"); c.width=A4W*PDF_SCALE; c.height=A4H*PDF_SCALE;
  const x=c.getContext("2d"); x.scale(PDF_SCALE,PDF_SCALE);
  x.fillStyle="#fff"; x.fillRect(0,0,A4W,A4H); x.fillStyle="#000"; x.strokeStyle="#000"; x.lineWidth=1;
  x.direction="rtl"; x.textBaseline="middle"; return {c,x};
}
const pf=(bold,size)=>`${bold?"700 ":""}${size}px ${PDF_FONT}`;
function ptext(x,str,px,py,o){ o=o||{}; x.font=pf(o.bold,o.size||13); x.textAlign=o.align||"right"; x.fillText(String(str==null?"":str),px,py); return x.measureText(String(str==null?"":str)).width; }
// text inside a cell [x0,x1]: shrink if needed, then split into two lines
function pcell(x,str,x0,x1,y0,h,o){
  o=o||{}; str=String(str==null?"":str); if(!str) return;
  const pad=5, w=x1-x0-2*pad, ax=o.align==="center"?(x0+x1)/2:x1-pad, mid=y0+h/2;
  let size=o.size||13;
  for(;size>=9;size-=0.5){ x.font=pf(o.bold,size); if(x.measureText(str).width<=w) return ptext(x,str,ax,mid,{...o,size}); }
  size=Math.max(9,(o.size||13)-2); x.font=pf(o.bold,size);
  const words=str.split(" "); let l1="";
  while(words.length && x.measureText((l1?l1+" ":"")+words[0]).width<=w) l1+=(l1?" ":"")+words.shift();
  ptext(x,l1,ax,mid-size*0.55,{...o,size}); ptext(x,words.join(" "),ax,mid+size*0.55,{...o,size});
}
function pfill(x,x0,y0,w,h,col){ x.save(); x.fillStyle=col; x.fillRect(x0,y0,w,h); x.restore(); }
function pline(x,x0,y0,x1,y1){ x.beginPath(); x.moveTo(x0,y0); x.lineTo(x1,y1); x.stroke(); }
// grid: column edges (left to right) and row tops
function pgrid(x,edges,tops){
  const L=edges[0], R=edges[edges.length-1], T=tops[0], B=tops[tops.length-1];
  tops.forEach(t=>pline(x,L,t,R,t)); edges.forEach(e=>pline(x,e,T,e,B));
}
// "label: value" with the value underlined, right-aligned at xr
function plabelValue(x,label,value,xr,y,size){
  const lw=ptext(x,label,xr,y,{size}); const vx=xr-lw-8;
  const txt="  "+(value||"")+"    "; x.font=pf(false,size); const vw=x.measureText(txt).width;
  ptext(x,txt,vx,y,{size}); pline(x,vx-vw,y+size*0.62,vx,y+size*0.62);
}
// signature line: label, then a line to its left with the signature image sitting on it
function psign(x,label,xr,y,lineLen,sig,size){
  const lw=ptext(x,label,xr,y,{size}); const x1=xr-lw-6, x0=x1-lineLen, ly=y+size*0.55;
  pline(x,x0,ly,x1,ly);
  if(sig){ const bw=Math.min(lineLen-10,150), bh=48; const k=Math.min(bw/sig.width,bh/sig.height);
    const w=sig.width*k, h=sig.height*k; x.drawImage(sig,(x0+x1)/2-w/2,ly-h+4,w,h); }
}
function drawWork(x,d,sig){
  ptext(x,"כרטיס נוכחות חודשי - "+(d.month||""),A4W/2,98,{bold:true,size:16,align:"center"});
  const R=675, L=119, W=R-L;
  plabelValue(x,"שם:",d.name,R,140,15); plabelValue(x,"ת.ז:",d.tz,R,174,15);
  // columns right to left: date, in, out, notes, on-call
  const fr=[0.148,0.128,0.121,0.415,0.188]; const ed=[R]; fr.forEach(f=>ed.push(ed[ed.length-1]-f*W)); ed[ed.length-1]=L;
  const cols=ed.slice(0,-1).map((r,i)=>[ed[i+1],r]);
  const top=205, hh=34, rh=23; const tops=[top,top+hh]; for(let i=0;i<31;i++) tops.push(top+hh+rh*(i+1));
  pgrid(x,ed.slice().reverse(),tops);
  ["תאריך","כניסה","יציאה","הערות","כוננות 18-23"].forEach((t,i)=>pcell(x,t,cols[i][0],cols[i][1],top,hh,{size:14,align:i===0?"right":"center"}));
  const byDay={}; d.rows.forEach(r=>byDay[+r.date.split("-")[2]]=r);
  for(let i=1;i<=31;i++){ const y=top+hh+rh*(i-1), r=byDay[i];
    pcell(x,String(i),cols[0][0],cols[0][1],y,rh,{size:13});
    if(r){ pcell(x,r.in,cols[1][0],cols[1][1],y,rh,{size:13,align:"center"}); pcell(x,r.out,cols[2][0],cols[2][1],y,rh,{size:13,align:"center"}); pcell(x,r.note,cols[3][0],cols[3][1],y,rh,{size:12}); } }
  const by=tops[tops.length-1]+48;
  psign(x,"חתימת הפסיכולוג/ית:",R,by,170,sig,15); psign(x,"חתימת המנהלת:",R,by+40,140,null,15);
}
function drawGefen(x,d,sig){
  ptext(x,'דיווח שעות עבודה בבתי הספר במסגרת הגפ"ן',A4W/2,112,{bold:true,size:21,align:"center"});
  // details table
  const dR=705, dL=390, dSplit=dR-(dR-dL)*0.38, dTop=170, dh=24;
  const dt=[dTop]; for(let i=1;i<=4;i++) dt.push(dTop+dh*i);
  pgrid(x,[dL,dSplit,dR],dt);
  [['שם ביה"ס',d.school],["שם הפסיכולוג.ית",d.name],["ת.ז.",d.tz],["חודש ושנה",d.month]].forEach(([l,v],i)=>{
    pcell(x,l,dSplit,dR,dTop+dh*i,dh,{size:15}); pcell(x,v,dL,dSplit,dTop+dh*i,dh,{size:15}); });
  // hours table, columns right to left: date, weekday, start, end, total
  const R=705, wd=[121,121,121,109,136]; const ed=[R]; wd.forEach(w=>ed.push(ed[ed.length-1]-w)); const L=ed[ed.length-1];
  const cols=ed.slice(0,-1).map((r,i)=>[ed[i+1],r]);
  const top=300, hh=42, n=Math.max(14,d.rows.length), totH=36;
  const rh=Math.min(24,(A4H-top-hh-totH-200)/n);
  pfill(x,L,top,R-L,hh,"#e6e6e6");
  const tops=[top,top+hh]; for(let i=0;i<n;i++) tops.push(top+hh+rh*(i+1));
  const tb=tops[tops.length-1];
  pfill(x,cols[4][0],tb,cols[3][1]-cols[4][0],totH,"#e6e6e6");
  pgrid(x,ed.slice().reverse(),tops);
  pline(x,L,tb+totH,R,tb+totH); [L,cols[4][1],cols[3][1],R].forEach(e=>pline(x,e,tb,e,tb+totH));
  ["תאריך","יום בשבוע","שעת התחלה","שעת סיום",'סה"כ שעות עבודה'].forEach((t,i)=>pcell(x,t,cols[i][0],cols[i][1],top,hh,{size:15,bold:true}));
  let sum=0;
  d.rows.forEach((r,i)=>{ const y=top+hh+rh*i, m=gDur(r); sum+=m; const fs=Math.min(15,rh*0.62);
    pcell(x,fmtDate(r.date),cols[0][0],cols[0][1],y,rh,{size:fs}); pcell(x,dayFull(r.date),cols[1][0],cols[1][1],y,rh,{size:fs});
    pcell(x,r.in,cols[2][0],cols[2][1],y,rh,{size:fs}); pcell(x,r.out,cols[3][0],cols[3][1],y,rh,{size:fs}); pcell(x,fmtHM(m),cols[4][0],cols[4][1],y,rh,{size:fs}); });
  pcell(x,'סה"כ',cols[3][0],cols[3][1],tb,totH,{size:15,bold:true}); pcell(x,fmtHM(sum),cols[4][0],cols[4][1],tb,totH,{size:15,bold:true});
  const sy=tb+totH+60;
  psign(x,"חתימת הפסיכולוג.ית",R,sy,175,sig,15); psign(x,'חתימת מנהל.ת ביה"ס',R,sy+44,150,null,15); psign(x,'חתימת מנהלת שפ"ח חיפה',R,sy+88,150,null,15);
}
function wrapLines(x,str,maxW,size,bold){ x.font=pf(bold,size); const out=[];
  String(str).split(/\n/).forEach(par=>{ let row=""; par.split(/\s+/).filter(Boolean).forEach(w=>{ const t=row?row+" "+w:w; if(row && x.measureText(t).width>maxW){ out.push(row); row=w; } else row=t; }); out.push(row); });
  return out; }
function fitText(x,str,maxW,size,bold){ x.font=pf(bold,size); str=String(str); if(x.measureText(str).width<=maxW) return str;
  while(str.length>1 && x.measureText(str+"…").width>maxW) str=str.slice(0,-1); return str+"…"; }
/* טופס המענק: אותו מצב נתונים כמו בקובץ הוורד, בצורה של סיכום חד-עמודי */
function drawFormPdf(x,d,sig){
  const R=A4W-44, L=44, W=R-L, colW=W/2; let y=50;
  ptext(x,d.title,A4W/2,y,{bold:true,size:22,align:"center"}); y+=26;
  if(d.subtitle){ ptext(x,fitText(x,d.subtitle,W,12),A4W/2,y,{size:12,align:"center"}); y+=18; }
  y+=10;
  const item=(it,px,w)=>{ const lab=it[0]+": "; const lw=ptext(x,lab,px,y,{bold:true,size:12}); ptext(x,fitText(x,it[1]||"—",w-lw-10,12),px-lw,y,{size:12}); };
  d.sections.forEach(sec=>{
    ptext(x,sec.t,R,y,{bold:true,size:14}); y+=8; pline(x,L,y,R,y); y+=17;
    if(sec.items){ const its=sec.items; let i=0;
      while(i<its.length){ const a=its[i], b=its[i+1];
        if(a[2]){ item(a,R,W); i++; } else { item(a,R,colW); if(b&&!b[2]){ item(b,R-colW,colW); i+=2; } else i++; }
        y+=21; } }
    if(sec.text){ wrapLines(x,sec.text,W,12).forEach(l=>{ ptext(x,l,R,y,{size:12}); y+=18; }); }
    y+=8; });
  y+=14;
  const lw=ptext(x,(d.signLabel||"חתימה")+":",R,y+28,{bold:true,size:13}), lineR=R-lw-10, lineL=lineR-210;
  pline(x,lineL,y+34,lineR,y+34);
  if(sig){ try{ const h=48, w=Math.min(190,h*sig.width/sig.height); x.drawImage(sig,lineR-w-6,y-14,w,h); }catch(e){} }
  if(d.signName) ptext(x,d.signName,lineR,y+52,{size:11});
  ptext(x,"תאריך: "+fmtD(todayISO()),L+130,y+28,{size:13});
}

/* בקשת יציאה לחופש: PDF שמשחזר את פריסת קובץ הוורד (עם פינות מעוגלות כמו בטופס המקורי) */
function drawHofeshPdf(x,d,sig,logo){
  const v=d.vals||{}, R=753, L=40, NB="\u00A0", dots=n=>"…".repeat(n);
  const rr=(x0,y0,x1,y1,r)=>{ x.beginPath(); x.moveTo(x0+r,y0); x.arcTo(x1,y0,x1,y1,r); x.arcTo(x1,y1,x0,y1,r); x.arcTo(x0,y1,x0,y0,r); x.arcTo(x0,y0,x1,y0,r); x.closePath(); x.stroke(); };
  const dotted=(x0,x1,y)=>{ x.save(); x.setLineDash([1.6,2.4]); x.lineWidth=1.1; pline(x,x0,y,x1,y); x.restore(); };
  const val=(t,cx,y,size)=>{ if(t) ptext(x,t,cx,y,{bold:true,size:size||15,align:"center"}); };
  const lab=(t,cx,y)=>ptext(x,t,cx,y,{size:14,align:"center"});
  const head=(t,y)=>ptext(x,t,R,y,{bold:true,size:17.5});
  x.lineWidth=1.3; x.strokeStyle="#000"; x.fillStyle="#000";
  // header: recipient, logo, title
  ptext(x,"אל: מנהל המחלקה/היחידה",R,84,{bold:true,size:16.5});
  dotted(287,505,95); val(v.dept,396,84);
  if(logo) x.drawImage(logo,L+6,34,130,58);
  ptext(x,"בקשת יציאה לחופש",A4W/2,128,{bold:true,size:35,align:"center"});
  // ---- part A ----
  head("חלק א׳ - ימולא ע״י העובד(ת)",170); rr(L+1,186,R-1,471,12);
  x.lineWidth=1; for(let i=1;i<=9;i++){ const x1=718-(i-1)*22.7, x0=x1-22.7; x.strokeRect(x0,198,22.7,29); if(v["id"+i]) ptext(x,v["id"+i],(x0+x1)/2,213,{bold:true,size:16,align:"center"}); }
  dotted(279,471,227); dotted(46,238,227); val(v.firstName,375,213,16); val(v.lastName,142,213,16);
  lab("מס׳ זהות",615,237); lab("שם פרטי",375,237); lab("ושם משפחה",142,237);
  // sentences with dotted-underlined values
  const line=(y,parts)=>{ let cx=745; parts.forEach(p=>{ if(typeof p==="string"){ cx-=ptext(x,p,cx,y,{size:15.3}); } else { const t=p.v||NB.repeat(p.n||12); const w=ptext(x,t,cx,y,{size:15.3,bold:true}); dotted(cx-w,cx,y+9); cx-=w; } }); };
  line(262,["הנני מבקש(ת) לצאת לחופשה החל מתאריך ",{v:v.fromDate,n:20}," ועד תאריך ",{v:v.toDate,n:20}," כולל."]);
  line(286,["סה״כ ",{v:v.days,n:14}," ימים."]);
  ptext(x,"במקרה הצורך ניתן להתקשר איתי לפי הכתובת:",745,310,{size:15.3});
  dotted(46,718,345); val(v.settlement,382,334); lab("הישוב",382,355);
  dotted(431,718,388); dotted(238,411,388); dotted(46,218,388);
  val(v.street,575,377); val(v.house,325,377); val(v.phone,132,377);
  lab("רחוב",575,398); lab("מס׳ הבית",325,398); lab("טלפון",132,398);
  dotted(503,723,449); dotted(46,266,449); val(v.sigDate,613,440);
  if(sig){ try{ const h=48, w=Math.min(190,h*sig.width/sig.height); x.drawImage(sig,156-w/2,448-h-2,w,h); }catch(e){} }
  lab("תאריך",613,460); lab("חתימה",156,460);
  // ---- part B (manager) ----
  head("חלק ב׳ - ימולא ע״י מנהל המחלקה/היחידה",497); x.lineWidth=1.3; rr(L+1,513,R-1,703,12); x.lineWidth=1;
  const cbx=(y)=>x.strokeRect(733,y-6,11,11);
  const seq=(y,parts,start)=>{ let cx=start||745; parts.forEach(p=>{ if(typeof p==="string"){ cx-=ptext(x,p,cx,y,{size:14.7}); } else { const w=p*4.07; dotted(cx-w,cx,y+8); cx-=w; } }); };
  cbx(530); seq(530,["הנ״ל זכאי ל ",30," ימי חופשה עד תאריך ",36],726);
  cbx(554); seq(554,["הנני מאשר את הבקשה."],726);
  cbx(578); seq(578,["אינני מאשר את הבקשה מסיבה ",100],726);
  dotted(46,745,611);
  [[503,723],[270,483],[46,250]].forEach(([a,b])=>dotted(a,b,681));
  lab("שם פרטי ושם משפחה",613,692); lab("תאריך",370,692); lab("חתימה",156,692);
  if(v.mName||v.mOk||v.mNo) drawHofeshMgr(x,v);
  // ---- part C (HR) ----
  head("חלק ג׳ - ימולא ע״י האחראי לדיווחי כ״א במחלקה/היחידה",730); x.lineWidth=1.3; rr(L+1,745,R-1,872,12); x.lineWidth=1;
  seq(760,["העובד יצא(ה) לחופשה בפועל מתאריך ",38," ועד תאריך ",38]);
  seq(784,["סה״כ ",30," ימים."]);
  ptext(x,"החופשה דווחה בכרטיס נוכחות בעבודה (אכ״א 105) ונרשמה בכרטיס ״ניצול חופשה/מחלה״ (אכ״א 71).",745,808,{size:14});
  [[503,723],[270,483],[46,250]].forEach(([a,b])=>dotted(a,b,851));
  lab("שם פרטי ושם משפחה",613,861); lab("תאריך",370,861); lab("חתימה",156,861);
  // notes
  ptext(x,"הערות:",R,906,{bold:true,size:12});
  ptext(x,"1. בגמר הטיפול בטופס הוא יתויק בתיק האישי של העובד(ת) ביחידה.",R,921,{size:11});
  ptext(x,"2. מכסות ימי חופש והבראה- ראה בגב הטופס.",R,934,{size:11});
}

function drawHofeshMgr(x,v){   // חלק ב׳ כפי שהמנהלת מילאה (מיקומים זהים לציור הריק)
  const mark=y=>ptext(x,"✓",738.5,y,{bold:true,size:15,align:"center"});
  const w=(t,sz)=>{ x.font=pf(false,sz); return x.measureText(t).width; };
  const fit=(t,cx,y,maxW)=>{ let sz=15; while(sz>9 && w(t,sz)>maxW) sz-=0.5; ptext(x,t,cx,y,{bold:true,size:sz,align:"center"}); };
  if(v.mEnt){ mark(530); let cx=726-w("הנ״ל זכאי ל ",14.7); if(v.mEntDays) fit(v.mEntDays,cx-61,527,118); cx-=122.1+w(" ימי חופשה עד תאריך ",14.7); if(v.mEntUntil) fit(v.mEntUntil,cx-73,527,142); }
  if(v.mOk) mark(554);
  if(v.mNo){ mark(578); const cx=726-w("אינני מאשר את הבקשה מסיבה ",14.7); if(v.mReason) fit(v.mReason,cx-203,575,400); }
  if(v.mNote){ let sz=14; while(sz>9 && w(v.mNote,sz)>690) sz-=0.5; ptext(x,v.mNote,740,600,{size:sz}); }
  if(v.mName) fit(v.mName,613,670,210); if(v.mDate) ptext(x,v.mDate,376,670,{bold:true,size:15,align:"center"});
  const im=v.__msigImg; if(im){ try{ const h=44, ww=Math.min(190,h*im.width/im.height); x.drawImage(im,148-ww/2,680-h-2,ww,h); }catch(e){} }
}

/* PDF בלי ספרייה חיצונית: עמוד A4 מצויר על canvas ונארז כתמונת JPEG בתוך קובץ PDF מינימלי.
   כך זה עובד גם בלי אינטרנט ובכל דפדפן (כולל Safari באייפד). */
function canvasToPdf(cs){   // עמוד אחד או כמה (מערך של קנבסים)
  cs=Array.isArray(cs)?cs:[cs];
  const enc=new TextEncoder(), parts=[], offs=[]; let len=0;
  const put=b=>{ parts.push(b); len+=b.length; }, str=t=>put(enc.encode(t));
  const obj=(n,body)=>{ offs[n]=len; str(n+" 0 obj\n"+body+"\nendobj\n"); };
  str("%PDF-1.4\n");
  const N=cs.length, kids=cs.map((_,i)=>(3+i*3)+" 0 R").join(" ");
  obj(1,"<< /Type /Catalog /Pages 2 0 R >>");
  obj(2,"<< /Type /Pages /Kids ["+kids+"] /Count "+N+" >>");
  cs.forEach((c,i)=>{
    const url=c.toDataURL("image/jpeg",0.92), b64=url.split(",")[1];
    if(!b64) throw new Error("הדפדפן לא הצליח לצייר את העמוד");
    const bin=atob(b64), jpg=new Uint8Array(bin.length); for(let j=0;j<bin.length;j++) jpg[j]=bin.charCodeAt(j);
    const p=3+i*3, im=p+1, ct=p+2;
    obj(p,"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595.28 841.89] /Resources << /XObject << /Im0 "+im+" 0 R >> >> /Contents "+ct+" 0 R >>");
    offs[im]=len; str(im+" 0 obj\n<< /Type /XObject /Subtype /Image /Width "+c.width+" /Height "+c.height+" /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length "+jpg.length+" >>\nstream\n");
    put(jpg); str("\nendstream\nendobj\n");
    const content="q 595.28 0 0 841.89 0 0 cm /Im0 Do Q";
    obj(ct,"<< /Length "+content.length+" >>\nstream\n"+content+"\nendstream");
  });
  const total=3+N*3, xref=len; let t="xref\n0 "+total+"\n0000000000 65535 f \n";
  for(let i=1;i<total;i++) t+=String(offs[i]).padStart(10,"0")+" 00000 n \n";
  str(t+"trailer\n<< /Size "+total+" /Root 1 0 R >>\nstartxref\n"+xref+"\n%%EOF");
  return new Blob(parts,{type:"application/pdf"});
}
async function buildPdf(kind,d){
  await pdfFonts();
  const s=store.get("att_sig"); const sig=s?await loadImg(s).catch(()=>null):null;
  const logo=kind==="hofesh"?await loadImg("data:image/png;base64,"+HAIFA_LOGO_B64).catch(()=>null):null;
  const {c,x}=pdfCanvas(); const extra=[];
  if(kind==="absence"){ const p2=await ABATT.pdfPage().catch(()=>null); if(p2) extra.push(p2); }
  if(kind==="custom"){ await CUSTOM.preload(d); drawCustomPdf(x,d,sig,extra); } else if(kind==="gefen") drawGefen(x,d,sig);
  else if(kind==="hofesh") drawHofeshPdf(x,d,sig,logo); else if(kind==="absence") drawAbsencePdf(x,d,sig); else if(kind==="maanak") drawFormPdf(x,d,sig);
  else drawWork(x,d,sig);
  return canvasToPdf(extra.length?[c,...extra]:c);
}

// buttons: "שתף PDF" (only where the browser can share files) and "הורד PDF" (a plain link, works everywhere)
const PDF_UI={
  work:{share:"#share",dl:"#shareOpen",status:"#s5pdf"},
  gefen:{share:"#gShare",dl:"#gShareOpen",status:"#gPdf"},
  maanak:{share:"#mShare",dl:"#mShareOpen",status:"#mPdf"},
  hofesh:{share:"#hShare",dl:"#hShareOpen",status:"#hPdf"},
  absence:{share:"#abShare",dl:"#abShareOpen",status:"#abPdf"},
  outside:{share:"#owShare",dl:"#owShareOpen",status:"#owPdf"},
  custom:{share:"#cuShare",dl:"#cuShareOpen",status:"#cuPdf"}
};
const pdfFiles={};
/* שיתוף קבצים שעובד גם בדפדפן של סמסונג:
   סמסונג דוחה שיתוף של קובץ ששמו בעברית – אז שם הקובץ בשיתוף הוא באנגלית (בכרום נשאר השם העברי).
   אם השיתוף עדיין נכשל – הקובץ נפתח בצופה של הדפדפן, ומשם אפשר לשתף. */
const IS_SAMSUNG = /SamsungBrowser/i.test(navigator.userAgent);
const SHARE_PREFIX = {docs:"signed-document", rikuz:"supervision-summary", hadracha:"supervision-log", work:"attendance-card", gefen:"gefen-report", maanak:"grant-request", hofesh:"vacation-request", absence:"absence-declaration", outside:"outside-work-request", custom:"form", clock:"attendance-report", stu:"committee-form"};
function asciiFile(file,kind){
  const ext=(file.name.match(/\.[a-z0-9]+$/i)||[".pdf"])[0];
  let n=file.name; HEB_MONTHS.forEach((m,i)=>{ n=n.replace(new RegExp(m+"[_ ]+(\\d{4})"),"$1-"+pad2(i+1)); });
  const nums=(n.match(/\d{4}(-\d{2})?|\d{1,2}/g)||[]).join("-");
  return new File([file],`${SHARE_PREFIX[kind]||"file"}${nums?"_"+nums:""}${ext}`,{type:file.type});
}
async function shareFileRobust(file,kind){
  const f = IS_SAMSUNG ? asciiFile(file,kind) : file;
  try{ await navigator.share({files:[f],title:file.name}); return "ok"; }
  catch(e){
    if(e&&e.name==="AbortError") return "abort";
    if(f!==file) throw e;
    try{ await navigator.share({files:[asciiFile(file,kind)]}); return "ok"; }   // ניסיון שני בשם באנגלית
    catch(e2){ if(e2&&e2.name==="AbortError") return "abort"; throw e2; }
  }
}
function openFileFallback(file,kind){
  const f = IS_SAMSUNG ? asciiFile(file,kind) : file;
  const url=URL.createObjectURL(f), a=document.createElement("a"); a.href=url; a.download=f.name;
  document.body.appendChild(a); a.click(); a.remove(); setTimeout(()=>URL.revokeObjectURL(url),60000);
}
async function preparePdf(kind,data,docName,pre){
  const ui=PDF_UI[kind]; if(!ui) return; $(ui.share).hidden=true; $(ui.dl).hidden=true; setStatus(ui.status,"מכין PDF…");
  try{
    const blob=pre||await buildPdf(kind,data);
    const name=docName.replace(/\.docx$/i,".pdf"); const file=new File([blob],name,{type:"application/pdf"});
    if(pdfFiles[kind]) URL.revokeObjectURL(pdfFiles[kind].url);
    const url=URL.createObjectURL(file); pdfFiles[kind]={file,url};
    const a=$(ui.dl); a.href=url; a.download=name; a.hidden=false;
    let can=false; try{ can=!!(navigator.share&&navigator.canShare&&navigator.canShare({files:[file]})); }catch(e){}
    $(ui.share).hidden=!can;
    setStatus(ui.status,can?'ה-PDF מוכן. "שתף PDF" לשליחה בוואטסאפ או במייל, או "הורד PDF" לשמירה בטלפון.':'ה-PDF מוכן. לחץ "הורד PDF", ואז פתח אותו מההורדות כדי לשתף.',"ok");
  }catch(e){ console.error(e); setStatus(ui.status,"יצירת ה-PDF נכשלה ("+((e&&e.message)||"שגיאה לא ידועה")+"). קובץ הוורד תקין, אפשר להפיק שוב.","err"); }
}
["work","gefen","maanak","hofesh","absence","outside","custom"].forEach(kind=>{
  const ui=PDF_UI[kind]; if(!ui) return;
  const shareEl=$(ui.share); if(shareEl) shareEl.onclick=async()=>{
    const st=pdfFiles[kind]; if(!st) return;
    try{ await shareFileRobust(st.file,kind); }
    catch(e){
      openFileFallback(st.file,kind);
      setStatus(ui.status,'הדפדפן הזה לא מאפשר לשתף PDF ישירות מאתר, אז הקובץ ירד לטלפון. בהודעה שקופצת לוחצים "פתח", ומשם משתפים. (בכרום השיתוף הישיר עובד.)',"err");
    }
  };
  const dlEl=$(ui.dl); if(dlEl) dlEl.addEventListener("click",()=>setTimeout(()=>setStatus(ui.status,"ה-PDF ירד לטלפון, לתיקיית ההורדות. משם אפשר לפתוח ולשתף אותו.","ok"),400));
});



/* ================= טופס בקשה למענק השתלמות =================
   התבניות (MAANAK_B64) מכילות סימני מקום מסוג {{...}} והמילוי דטרמיניסטי:
   {{v:שדה}} ערך · {{c:שדה}} / {{c:קבוצה:ערך}} תיבת סימון · {{o:קבוצה:ערך:טקסט}} אפשרות מסומנת במסגרת
   {{r:שורה:ספרה}} דירוג · {{sig}} תמונת החתימה השמורה. אין עוד ניחושים לפי טקסט התבנית. */
const fmtD = iso => { if(!iso) return ""; const p=String(iso).split("-"); return p.length===3 ? `${p[2]}/${p[1]}/${p[0]}` : String(iso); };
const todayISO = () => { const n=new Date(); return n.getFullYear()+"-"+pad2(n.getMonth()+1)+"-"+pad2(n.getDate()); };
const slug = s => String(s||"").replace(/[\\\/:*?"<>|\u200e\u200f]/g,"").trim().replace(/\s+/g,"_");
function validIsraeliId(v){ v=String(v||"").replace(/\D/g,""); if(v.length<5||v.length>9) return false; v=v.padStart(9,"0");
  let sum=0; for(let i=0;i<9;i++){ let n=+v[i]*(i%2?2:1); if(n>9) n-=9; sum+=n; } return sum%10===0; }
const ACTIVITIES=[["a1","הכשרה מקצועית לתפקיד – הקניית ידע, כלים ומיומנויות"],["a2","הכשרה מקצועית לתפקיד – שימור ושיפור ידע, כלים ומיומנויות"],
  ["a3","הכשרה מקצועית לתפקיד – פעולות הדרכה בנושאים מחייבים"],["a4","הכשרות ניהוליות – מיומנויות ניהול ומתן כלים ניהוליים"],
  ["a5","קידום יעדי הרשות – הכשרות בנושאים חוצי רשות"],["a6","קידום יעדי הרשות – נושאים ייעודיים ליחידה או גוף אורגני"],
  ["a7","השכלה אקדמית – לימודים גבוהים ואקדמיזציה"],["a8","השכלה אקדמית – פעולות העשרה"],["a9","השכלה אקדמית – הכשרות והדרכות לגמול מיוחד"]];

const FORMS={
  maanak:{ key:"maanak_form2", label:"בקשה למענק", base:"בקשה_למענק_השתלמות", folder:"maanak", tpl:()=>MAANAK_B64,
    btn:"#mMake", status:"#mStatus", drive:"#mDriveBtn", clear:"#mClear", sections:["#ma1","#ma2"], last:null,
    text:["mLast","mFirst","mTz","mBirth","mUnit","mRole","mStart","mPercent","mRank","mEmail","mMobile","mSubject","mInstitution","mPlace","mCost",
      "mFrom","mTo","mDay","mFromHour","mToHour","mTotalDays","mStudyYear","mSemester","mGrantFullAmt","mGrantPartAmt","mAbsWeek","mAbsDays","mAbsExam","mAct","mNotes"],
    radios:["mEmp","mEdu","mLoc","mGrant","mRate"], checks:[], volatile:[], session:false,
    keep:{text:["mLast","mFirst","mTz","mBirth","mUnit","mRole","mStart","mPercent","mRank","mEmail","mMobile"],radios:["mEmp","mEdu"],checks:[]},
    core:["mSubject","mInstitution","mFrom"] },
  hofesh:{ key:"hofesh_form", label:"בקשת יציאה לחופש", base:"בקשת_יציאה_לחופש", folder:"hofesh", tpl:()=>HOFESH_B64,
    btn:"#hMake", status:"#hStatus", drive:"#hDriveBtn", clear:"#hClear", sections:["#h1"], last:null,
    text:["hDept","hLast","hFirst","hTz","hFrom","hTo","hDays","hSettlement","hStreet","hHouse","hPhone","hSigDate"],
    radios:[], checks:[], volatile:["hSigDate"], session:false,
    keep:{text:["hDept","hLast","hFirst","hTz","hSettlement","hStreet","hHouse","hPhone"],radios:[],checks:[]},
    core:["hFrom","hTo"] },
  absence:{ key:"absence_form", label:"הצהרה על היעדרות", base:"הצהרה_על_היעדרות", folder:"absence", tpl:()=>ABSENCE_B64,
    btn:"#abMake", status:"#abStatus", drive:"#abDriveBtn", clear:"#abClear", sections:["#ab1"], last:null,
    text:["abName","abTz","abDate","abFrom","abTo","abCName","abCTz","abCBirth","abSigDate"],
    radios:["abRel"], checks:[], volatile:["abSigDate"], session:false,
    keep:{text:["abName","abTz","abCName","abCTz","abCBirth"],radios:["abRel"],checks:[]},
    core:["abDate","abFrom"] },
  outside:{ key:"outside_form", label:"בקשה להיתר עבודת חוץ", base:"בקשה_לעבודת_חוץ", folder:"outside", ext:"pdf", tpl:()=>null,
    btn:"#owMake", status:"#owStatus", drive:"#owDriveBtn", clear:"#owClear", sections:["#ow1"], last:null,
    text:["owLast","owFirst","owTz","owStart","owUnit","owRole","owRank","owGrade","owDays","owHours","owScope","owPhone",
      "owEmployer","owPlace","owContent","owFrom","owTo","owWDays","owWHours","owWeekly","owPay","owPayOther","owReasons","owSigDate"],
    radios:["owType","owStatus","owPayType"], checks:[], volatile:["owSigDate"], session:false,
    keep:{text:["owLast","owFirst","owTz","owStart","owUnit","owRole","owRank","owGrade","owDays","owHours","owScope","owPhone",
      "owEmployer","owPlace","owContent","owWDays","owWHours","owWeekly","owPay","owPayOther","owReasons"],radios:["owStatus","owPayType"],checks:[]},
    core:["owEmployer","owContent","owFrom"] },
  custom:{ key:"custom_form", label:"טופס בכתיבה עצמית", base:"טופס", folder:"custom", tpl:()=>null,
    btn:"#cuMake", status:"#cuStatus", drive:"#cuDriveBtn", clear:"#cuClear", sections:["#cu1"], last:null,
    text:["cuTitle","cuBody","cuDate","cuName","cuTz","cuSigs"], radios:[], checks:["cuAddDate","cuAddName","cuAddTz","cuAddSig"],
    volatile:["cuDate"], session:false,
    keep:{text:["cuName","cuTz"],radios:[],checks:["cuAddDate","cuAddName","cuAddTz","cuAddSig"]},
    core:["cuBody"] }
};
const KINDS=Object.keys(FORMS);
const storeOf = F => F.session ? sessionStorage : localStorage;

/* ---------- read / write / reset the form fields ---------- */
function readForm(k){ const F=FORMS[k], s={v:{},r:{},c:{}};
  F.text.forEach(id=>{ const el=$("#"+id); if(el) s.v[id]=el.value; });
  F.radios.forEach(n=>{ const el=document.querySelector(`input[name="${n}"]:checked`); s.r[n]=el?el.value:""; });
  F.checks.forEach(id=>{ const el=$("#"+id); if(el) s.c[id]=!!el.checked; });
  return s; }
function writeForm(k,s){ const F=FORMS[k]; if(!s) return;
  F.text.forEach(id=>{ const el=$("#"+id); if(el && s.v && s.v[id]!=null) el.value=s.v[id]; });
  F.radios.forEach(n=>{ if(!s.r || s.r[n]==null) return; document.querySelectorAll(`input[name="${n}"]`).forEach(el=>{ el.checked=(el.value===s.r[n]); }); });
  F.checks.forEach(id=>{ const el=$("#"+id); if(el && s.c && s.c[id]!=null) el.checked=!!s.c[id]; });
  syncFormUi(); }
function resetForm(k){ const F=FORMS[k];
  F.text.forEach(id=>{ const el=$("#"+id); if(!el) return; if(el.tagName==="SELECT") Array.from(el.options).forEach(o=>{ o.selected=o.defaultSelected; }); else el.value=el.defaultValue; });
  F.radios.forEach(n=>document.querySelectorAll(`input[name="${n}"]`).forEach(el=>{ el.checked=el.defaultChecked; }));
  F.checks.forEach(id=>{ const el=$("#"+id); if(el) el.checked=el.defaultChecked; }); }

/* ---------- draft: saved automatically as you type ---------- */
function loadDraft(k){ const F=FORMS[k]; try{ return JSON.parse(storeOf(F).getItem(F.key)||"null"); }catch(e){ return null; } }
function saveDraft(k,opt){ const F=FORMS[k]; const s=readForm(k); F.volatile.forEach(id=>delete s.v[id]);
  const old=loadDraft(k)||{}; s.at=Date.now(); s.doneAt=(opt&&("doneAt" in opt))?opt.doneAt:(old.doneAt||0); if(opt&&opt.doneAt) s.at=opt.doneAt;
  try{ storeOf(F).setItem(F.key,JSON.stringify(s)); }catch(e){} updateBadges(); renderDash(); }
function formState(k){ const F=FORMS[k], d=loadDraft(k); if(!d) return "new";
  const started=F.core.some(id=>((d.v||{})[id]||"").trim());
  if(d.doneAt && d.doneAt>=d.at) return "done"; return started?"pending":"new"; }
function clearAllDrafts(){ KINDS.forEach(k=>{ const F=FORMS[k]; try{ localStorage.removeItem(F.key); sessionStorage.removeItem(F.key); }catch(e){} resetForm(k); F.last=null; F.editing=null; }); syncFormUi(); }
let _draftT=null;
document.addEventListener("input",e=>{ syncFormUi(); const k=KINDS.find(k=>FORMS[k].sections.some(sel=>e.target.closest&&e.target.closest(sel))); if(!k) return;
  clearTimeout(_draftT); _draftT=setTimeout(()=>saveDraft(k),400); });
document.addEventListener("change",e=>{ const k=KINDS.find(k=>FORMS[k].sections.some(sel=>e.target.closest&&e.target.closest(sel))); if(!k) return; syncFormUi();
  clearTimeout(_draftT); _draftT=setTimeout(()=>saveDraft(k),400); });

function syncFormUi(){}   // אין כרגע חלקי טופס מותנים
/* defaults when a form is opened */
function prefillForm(k){
  const name=(store.get("att_name")||"").trim(), tz=store.get("att_tz")||"", set=(id,v)=>{ const el=$("#"+id); if(el&&!el.value&&v) el.value=v; };
  if(k==="maanak"){ const p=name.split(/\s+/).filter(Boolean); if(p.length){ set("mFirst",p[0]); set("mLast",p.slice(1).join(" ")); } set("mTz",tz); }
  if(k==="hofesh"){ const p=name.split(/\s+/).filter(Boolean); if(p.length){ set("hFirst",p[0]); set("hLast",p.slice(1).join(" ")); } set("hTz",tz); const sd=$("#hSigDate"); if(sd&&!sd.value) sd.value=todayISO(); }
  if(k==="absence"){ set("abName",name); set("abTz",tz); const sd=$("#abSigDate"); if(sd&&!sd.value) sd.value=todayISO(); if(window.ABATT) ABATT.pull(); }
  if(k==="custom"){ set("cuName",name); set("cuTz",tz); const sd=$("#cuDate"); if(sd&&!sd.value) sd.value=todayISO(); }
  if(k==="outside"){ const p=name.split(/\s+/).filter(Boolean); if(p.length){ set("owFirst",p[0]); set("owLast",p.slice(1).join(" ")); } set("owTz",tz); const sd=$("#owSigDate"); if(sd&&!sd.value) sd.value=todayISO(); }
  syncFormUi();
}
KINDS.forEach(k=>{ const F=FORMS[k]; const d=loadDraft(k); if(d) writeForm(k,d); prefillForm(k);
  const c=$(F.clear); if(c) c.onclick=()=>{ const keep=readForm(k); resetForm(k);
    F.text.filter(id=>F.keep.text.includes(id)).forEach(id=>{ $("#"+id).value=keep.v[id]; });
    F.radios.filter(n=>F.keep.radios.includes(n)).forEach(n=>document.querySelectorAll(`input[name="${n}"]`).forEach(el=>{ el.checked=(el.value===keep.r[n]); }));
    F.checks.filter(id=>(F.keep.checks||[]).includes(id)).forEach(id=>{ const el=$("#"+id); if(el) el.checked=!!keep.c[id]; });
    F.last=null; F.editing=null; $(F.drive).hidden=true; prefillForm(k); saveDraft(k,{doneAt:0});
    setStatus(F.status,"הטופס נוקה והפרטים האישיים נשארו. אפשר להתחיל טופס חדש.","ok"); window.scrollTo({top:0}); };
});

/* ---------- map the fields to template tokens ---------- */
function maanakData(s){
  const v=id=>(s.v[id]||"").trim(), r=n=>s.r[n]||"";
  const map=(o,x)=>o[x]||"";
  const act=v("mAct");
  const out={ error:"", warn:[] };
  if(!v("mLast") && !v("mFirst")) out.error="יש למלא לפחות שם משפחה או שם פרטי.";
  if(v("mTz") && !validIsraeliId(v("mTz"))) out.warn.push("מספר תעודת הזהות לא עובר בדיקת תקינות.");
  if(v("mEmail") && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v("mEmail"))) out.warn.push("כתובת הדוא״ל נראית לא תקינה.");
  if(v("mFrom") && v("mTo") && v("mTo")<v("mFrom")) out.warn.push("תאריך הסיום מוקדם מתאריך ההתחלה.");
  out.vals={ lastName:v("mLast"), firstName:v("mFirst"), idNum:v("mTz"), birthYear:v("mBirth"), unit:v("mUnit"), startDate:fmtD(v("mStart")), jobPct:v("mPercent"), grade:v("mRank"), role:v("mRole"),
    email:v("mEmail"), mobile:v("mMobile"), topic:v("mSubject"), institution:v("mInstitution"), place:v("mPlace"), tuition:v("mCost"), fromDate:fmtD(v("mFrom")), toDate:fmtD(v("mTo")),
    weekday:v("mDay"), fromHour:v("mFromHour"), toHour:v("mToHour"), totalDays:v("mTotalDays"), fundFull:v("mGrantFullAmt"), fundPart:v("mGrantPartAmt"), fundOther:"",
    absWeek:v("mAbsWeek"), absDays:v("mAbsDays"), absExams:v("mAbsExam"), reason:v("mNotes"), commitDate:fmtD(todayISO()) };
  out.sel={ employment:map({"קבוע/ה":"perm","זמני/ת":"temp","חוזה":"contract","ארעי":"casual"},r("mEmp")),
    edu:map({"יסודית":"elem","תיכונית/מקצועי":"high","על תיכונית":"post","אקדמאית":"acad"},r("mEdu")),
    loc:map({"בארץ":"il","בחו״ל":"abroad"},r("mLoc")), year:map({"א":"a","ב":"b","ג":"c"},v("mStudyYear")),
    sem:map({"1":"1","2":"2","קיץ":"s"},v("mSemester")), grant:map({"מלאה":"full","חלקית":"part"},r("mGrant")), activity:act, rating:r("mRate") };
  out.who=(v("mLast")||v("mFirst"));
  const actLabel=(ACTIVITIES.find(a=>a[0]===act)||[,""])[1];
  const grantTxt=r("mGrant")==="מלאה"?("השתתפות מלאה"+(v("mGrantFullAmt")?" בסך "+v("mGrantFullAmt"):"")):r("mGrant")==="חלקית"?("השתתפות חלקית"+(v("mGrantPartAmt")?" בסך "+v("mGrantPartAmt"):"")):"";
  out.pdf={ title:"בקשה למענק השתלמות", subtitle:"הכשרות ארוכות טווח (מעל 100 שעות לימוד) / לימודים אקדמיים / לימודי תעודה", signLabel:"חתימת העובד/ת", signName:(v("mFirst")+" "+v("mLast")).trim(),
    sections:[
      {t:"א. פרטים אישיים",items:[["שם משפחה",v("mLast")],["שם פרטי",v("mFirst")],["ת.ז.",v("mTz")],["שנת לידה",v("mBirth")],["יחידה",v("mUnit")],["תפקיד",v("mRole")],
        ["מעמד",r("mEmp")],["השכלה",r("mEdu")],["תחילת עבודה",fmtD(v("mStart"))],["שיעור משרה",v("mPercent")],["דירוג",v("mRank")],["נייד",v("mMobile")],["דוא\"ל",v("mEmail")]]},
      {t:"ב. פרטי ההשתלמות ("+(r("mLoc")||"בארץ")+")",items:[["הנושא",v("mSubject")],["המוסד",v("mInstitution")],["המקום",v("mPlace")],["שכר לימוד",v("mCost")],["מתאריך",fmtD(v("mFrom"))],["עד תאריך",fmtD(v("mTo"))],
        ["יום בשבוע",v("mDay")],["שעות",[v("mFromHour"),v("mToHour")].filter(Boolean).join(" – ")],["סה\"כ ימי לימוד",v("mTotalDays")],["שנה / סמסטר",[v("mStudyYear"),v("mSemester")&&("סמסטר "+v("mSemester"))].filter(Boolean).join(" · ")]]},
      {t:"ג. המענק המבוקש",items:[["הוצאות כספיות",grantTxt],["היעדרות בשבוע",v("mAbsWeek")],["ימי היעדרות",v("mAbsDays")],["היעדרות לבחינות",v("mAbsExam")]]},
      {t:"ו. סוג הפעילות וחשיבותה",items:[["סוג הפעילות",actLabel],["דירוג חשיבות (1-5)",r("mRate")]]},
      ...(v("mNotes")?[{t:"ד. נימוקי העובד/ת",text:v("mNotes")}]:[]) ] };
  return out;
}
/* ---- בקשת יציאה לחופש ---- */
function workDays(fromIso,toIso){ // ימי עבודה א׳–ה׳ בטווח (כולל), בלי חגים
  const a=new Date(fromIso+"T00:00:00"), b=new Date(toIso+"T00:00:00"); if(isNaN(a)||isNaN(b)||b<a) return "";
  let n=0; for(const d=new Date(a); d<=b; d.setDate(d.getDate()+1)){ const w=d.getDay(); if(w!==5&&w!==6) n++; } return String(n); }
function hofeshData(s){
  const v=id=>(s.v[id]||"").trim(); const out={error:"",warn:[]};
  if(!v("hFirst")&&!v("hLast")) out.error="יש למלא לפחות שם פרטי או שם משפחה.";
  if(v("hTz") && !validIsraeliId(v("hTz"))) out.warn.push("מספר הזהות לא עובר בדיקת תקינות.");
  if(!v("hFrom")||!v("hTo")) out.warn.push("חסרים תאריכי החופשה.");
  else if(v("hTo")<v("hFrom")) out.warn.push("תאריך הסיום מוקדם מתאריך ההתחלה.");
  const digits=v("hTz").replace(/\D/g,"").slice(0,9), pad=digits?digits.padStart(9,"0"):"";
  out.vals={ dept:v("hDept"), firstName:v("hFirst"), lastName:v("hLast"), fromDate:fmtD(v("hFrom")), toDate:fmtD(v("hTo")), days:v("hDays"),
    settlement:v("hSettlement"), street:v("hStreet"), house:v("hHouse"), phone:v("hPhone"), sigDate:fmtD(v("hSigDate")||todayISO()) };
  for(let i=1;i<=9;i++) out.vals["id"+i]=pad?pad[9-i]:"";   // הטבלה מימין לשמאל: משבצת 1 היא הימנית = הספרה האחרונה
  out.sel={}; out.who=(v("hLast")||v("hFirst"));
  out.pdf={ vals:out.vals, title:"בקשת יציאה לחופש", subtitle:"טופס עיריית חיפה – חלק א׳ (העובד/ת)", signLabel:"חתימת העובד/ת", signName:(v("hFirst")+" "+v("hLast")).trim(),
    sections:[{t:"פרטי העובד/ת",items:[["אל",v("hDept"),true],["שם משפחה",v("hLast")],["שם פרטי",v("hFirst")],["מספר זהות",v("hTz")]]},
      {t:"החופשה",items:[["מתאריך",fmtD(v("hFrom"))],["עד תאריך (כולל)",fmtD(v("hTo"))],["סה\"כ ימים",v("hDays")]]},
      {t:"כתובת ליצירת קשר בזמן החופשה",items:[["הישוב",v("hSettlement")],["רחוב",v("hStreet")],["מס' הבית",v("hHouse")],["טלפון",v("hPhone")]]}]};
  return out;
}
FORMS.hofesh.data=hofeshData;
/* ---- טופס בכתיבה עצמית: טקסט חופשי (מוקלד או מודבק) + שדות תאריך / שם / ת.ז. / חתימות לפי בחירה ----
   שדה בתוך הטקסט נכתב כסימון: [תאריך] [שם] [ת.ז.] [חתימה] (החתימה שלי) [חתימה 2], [חתימה 3]… (חתימות נוספות באצבע).
   החתימות שנחתמו באצבע נשמרות עם הטופס (בשדה מוסתר cuSigs, כ-JSON). */
const CU_TOK=/\[(תאריך|חתימה(?: \d+)?|שם|ת\.?ז\.?)\]/g;
const cuKey=t=>t==="תאריך"?"date":t==="שם"?"name":/^חתימה/.test(t)?"sig"+(t.split(" ")[1]||"1"):"tz";
const cuSigsOf=s=>{ try{ const a=JSON.parse(s||"[]"); return Array.isArray(a)?a.filter(x=>x&&x.n&&x.src):[]; }catch(e){ return []; } };
function customData(s){
  const v=id=>(s.v[id]||"").trim(), c=id=>!!s.c[id]; const out={error:"",warn:[]};
  const body=(s.v.cuBody||"").replace(/\r/g,"").replace(/\s+$/,"");
  if(!body.trim()) out.error="יש לכתוב או להדביק את תוכן הטופס.";
  const sigs=cuSigsOf(s.v.cuSigs), mine=sigs.find(x=>x.n===1);
  const opts={date:c("cuAddDate"),name:c("cuAddName"),tz:c("cuAddTz"),sig:c("cuAddSig")};
  const used=new Set([...body.matchAll(CU_TOK)].map(m=>cuKey(m[1])));
  if((opts.sig||used.has("sig1")) && !mine && !store.get("att_sig")) out.warn.push("אין חתימה שמורה – אפשר לחתום באצבע, אחרת במקום החתימה יופיע קו ריק.");
  [...used].filter(k=>/^sig\d+$/.test(k)&&k!=="sig1").forEach(k=>{ if(!sigs.some(x=>"sig"+x.n===k)) out.warn.push(`בטקסט יש [חתימה ${k.slice(3)}], אבל עדיין לא נחתמה – יופיע קו ריק.`); });
  if((opts.tz||used.has("tz")) && v("cuTz") && !validIsraeliId(v("cuTz"))) out.warn.push("מספר הזהות לא עובר בדיקת תקינות.");
  out.vals={ title:v("cuTitle"), body, date:fmtD(v("cuDate")||todayISO()), name:v("cuName"), tz:v("cuTz"), opts, sigs };
  out.sel={}; out.who=v("cuTitle")||body.trim().split("\n")[0].slice(0,30); out.pdf=out.vals;
  return out;
}
FORMS.custom.data=customData;

const CUSTOM=(function(){
  /* ---- תמונות החתימות: נטענות מראש, כדי שהציור ב-PDF יהיה מיידי ---- */
  const imgs={};
  const preload=async v=>{ await Promise.all((v.sigs||[]).map(async x=>{ if(!imgs[x.src]) imgs[x.src]=await loadImg(x.src).catch(()=>null); })); };
  const imgOf=(v,n,saved)=>{ const x=(v.sigs||[]).find(z=>z.n===n); if(x) return imgs[x.src]||null; return n===1?saved:null; };

  /* ---- וורד: בונים תבנית לפי הטקסט, ואז אותו מילוי כמו בכל הטפסים ---- */
  const RPR=(b,sz)=>`<w:rPr><w:rFonts w:ascii="Arial" w:hAnsi="Arial" w:cs="Arial"/>${b?"<w:b/><w:bCs/>":""}<w:sz w:val="${sz||24}"/><w:szCs w:val="${sz||24}"/><w:rtl/></w:rPr>`;
  const t=(s,b,sz)=>`<w:r>${RPR(b,sz)}<w:t xml:space="preserve">${xmlEsc(s)}</w:t></w:r>`;
  const ph=tok=>`<w:r>${RPR()}<w:t>{{${tok}}}</w:t></w:r>`;
  // בפסקה מימין לשמאל ערכי היישור הם לוגיים: בלי jc = צמוד לימין
  const P=(runs,o)=>{ o=o||{}; const jc=o.jc==="start"?"":`<w:jc w:val="${o.jc||"both"}"/>`; return `<w:p><w:pPr><w:bidi/><w:spacing w:before="${o.before||0}" w:after="${o.after==null?120:o.after}" w:line="${o.line||320}" w:lineRule="auto"/>${jc}</w:pPr>${runs}</w:p>`; };
  async function tpl(v){
    const z=new JSZip(), rels=[], CM=360000; let nPic=0;
    const media={};   // חתימות באצבע: קובץ תמונה אחד לכל חתימה
    for(const x of v.sigs||[]){ const im=await loadImg(x.src).catch(()=>null); if(!im) continue;
      const rid="rIdCuSig"+x.n, file=`media/cu_sig_${x.n}.png`; z.file("word/"+file,b64ToBytes(x.src.split(",")[1]));
      rels.push(`<Relationship Id="${rid}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="${file}"/>`);
      let cy=Math.round(1.0*CM), cx=Math.round(cy*im.width/im.height); if(cx>4.6*CM){ cx=Math.round(4.6*CM); cy=Math.round(cx*im.height/im.width); }
      media[x.n]={rid,cx,cy}; }
    const sigRunN=n=>{ const m=media[n]; if(m){ nPic++; return sigRun(m.rid,m.cx,m.cy,50+nPic); } return n===1?ph("sig:1.0|______________"):t("______________"); };
    const fld=k=>/^sig/.test(k)?sigRunN(+k.slice(3)):ph(`v:${k}|______________`);
    const line=s=>{ let out="", last=0; s.replace(CU_TOK,(m,tk,i)=>{ if(i>last) out+=t(s.slice(last,i)); out+=fld(cuKey(tk)); last=i+m.length; return m; }); if(last<s.length) out+=t(s.slice(last)); return out; };
    let body="";
    if(v.title) body+=P(t(v.title,true,30),{jc:"center",after:360});
    v.body.split("\n").forEach(l=>{ body+=l.trim()?P(line(l)):P("",{after:0}); });
    let first=true; const add=(label,runs)=>{ body+=P(t(label)+runs,{jc:"start",before:first?600:160,after:120}); first=false; };
    if(v.opts.date) add("תאריך: ",fld("date")); if(v.opts.name) add("שם: ",fld("name")); if(v.opts.tz) add("ת.ז.: ",fld("tz"));
    if(v.opts.sig) add("חתימה: ",fld("sig1"));
    (v.sigs||[]).filter(x=>x.n>1&&x.bottom).forEach(x=>add((x.label||"חתימה")+": ",fld("sig"+x.n)));
    const NS='xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing"';
    const doc=`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document ${NS}><w:body>${body}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1418" w:right="1418" w:bottom="1418" w:left="1418" w:header="709" w:footer="709" w:gutter="0"/><w:bidi/></w:sectPr></w:body></w:document>`;
    const styles=`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Arial" w:hAnsi="Arial" w:cs="Arial" w:eastAsia="Arial"/><w:sz w:val="24"/><w:szCs w:val="24"/><w:lang w:val="en-US" w:bidi="he-IL"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:bidi/></w:pPr></w:pPrDefault></w:docDefaults><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/></w:style></w:styles>`;
    z.file("[Content_Types].xml",'<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/></Types>');
    z.file("_rels/.rels",'<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>');
    z.file("word/_rels/document.xml.rels",'<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>'+rels.join("")+'</Relationships>');
    z.file("word/styles.xml",styles); z.file("word/document.xml",doc);
    return z.generateAsync({type:"base64"});
  }
  const build=async(d,sig)=>fillTemplate(await tpl(d.vals),d.vals,{},sig);

  /* ---- כפתורי הוספת שדה בתוך הטקסט, והדבקה מהלוח ---- */
  function insert(txt){ const ta=$("#cuBody"); if(!ta) return; const a=ta.selectionStart??ta.value.length, b=ta.selectionEnd??a;
    const pre=ta.value.slice(0,a), sp=(pre&&!/\s$/.test(pre))?" ":""; const ins=sp+txt;
    ta.value=pre+ins+ta.value.slice(b); ta.focus(); const p=a+ins.length; try{ ta.setSelectionRange(p,p); }catch(e){} ta.dispatchEvent(new Event("input",{bubbles:true})); }
  document.querySelectorAll("[data-cu-ins]").forEach(b=>b.onclick=()=>insert(b.dataset.cuIns));
  const pb=$("#cuPaste"); if(pb) pb.onclick=async()=>{
    try{ const tx=await navigator.clipboard.readText(); if(!tx){ setStatus("#cuStatus","הלוח ריק.","err"); return; }
      const ta=$("#cuBody"); const a=ta.selectionStart??ta.value.length, b=ta.selectionEnd??a; ta.value=ta.value.slice(0,a)+tx+ta.value.slice(b); ta.dispatchEvent(new Event("input",{bubbles:true})); setStatus("#cuStatus","הטקסט הודבק.","ok"); }
    catch(e){ setStatus("#cuStatus","הדפדפן לא אפשר לקרוא מהלוח. לחץ לחיצה ארוכה בתיבת הטקסט ובחר \"הדבק\".","err"); } };

  /* ---- חתימות: החתימה שלי (שמורה או באצבע) + חתימות נוספות באצבע ---- */
  const hid=()=>$("#cuSigs");
  const getSigs=()=>cuSigsOf(hid()&&hid().value);
  const setSigs=a=>{ const h=hid(); if(!h) return; h.value=a.length?JSON.stringify(a):""; h.dispatchEvent(new Event("input",{bubbles:true})); drawSigs(); };
  function drawSigs(){
    const box=$("#cuSigList"); if(!box) return; const sigs=getSigs(), mine=sigs.find(x=>x.n===1), saved=store.get("att_sig");
    sigs.forEach(x=>{ if(!imgs[x.src]) loadImg(x.src).then(i=>imgs[x.src]=i).catch(()=>{}); });
    const row=(x,isMine)=>{
      const src=isMine?(mine?mine.src:saved):x.src;
      const title=isMine?"החתימה שלי":(esc(x.label||"חתימה "+x.n)+` <span class="cu-tag">[חתימה ${x.n}]</span>`);
      const sub=isMine?(mine?"נחתמה באצבע לטופס הזה":(saved?"החתימה השמורה":"אין חתימה שמורה")):"";
      return `<div class="cu-sig" data-n="${isMine?1:x.n}"><div class="cu-sig-img">${src?`<img src="${src}" alt="">`:'<span>—</span>'}</div>
        <div class="cu-sig-meta"><b>${title}</b>${sub?`<small>${sub}</small>`:""}
        ${isMine?"":`<label class="cu-bottom"><input type="checkbox" data-bottom ${x.bottom?"checked":""}> גם בסוף הטופס</label>`}
        <div class="cu-sig-btns">
          <button type="button" data-act="draw">${isMine?(mine?"חתום מחדש":"חתום באצבע"):"חתום מחדש"}</button>
          ${isMine&&mine?'<button type="button" data-act="saved">החתימה השמורה</button>':""}
          ${isMine?"":'<button type="button" data-act="ins">+ בתוך הטקסט</button><button type="button" class="del" data-act="del">מחק</button>'}
        </div></div></div>`;
    };
    box.innerHTML=row(null,true)+sigs.filter(x=>x.n>1).sort((a,b)=>a.n-b.n).map(x=>row(x,false)).join("");
  }
  let padN=null, pctx=null, inked=false;
  function openPad(n){
    padN=n; const x=getSigs().find(z=>z.n===n), dlg=$("#cuPadDlg");
    $("#cuPadTitle").textContent=n===1?"החתימה שלי – חתימה באצבע":(x?"חתימה מחדש":"חתימה נוספת באצבע");
    $("#cuPadLabelWrap").hidden=n===1; $("#cuPadLabel").value=x?(x.label||""):"";
    dlg.showModal();
    const cv=$("#cuPad"), r=cv.getBoundingClientRect(), dpr=Math.max(1,devicePixelRatio||1);
    cv.width=r.width*dpr; cv.height=r.height*dpr; pctx=cv.getContext("2d"); pctx.scale(dpr,dpr);
    pctx.lineWidth=2.6; pctx.lineCap=pctx.lineJoin="round"; pctx.strokeStyle="#0b1d4d"; pctx.fillStyle="#0b1d4d"; inked=false; $("#cuPadPh").hidden=false;
  }
  (function(){
    const cv=$("#cuPad"); if(!cv) return; let last=null;
    const pt=ev=>{ const b=cv.getBoundingClientRect(); return [ev.clientX-b.left,ev.clientY-b.top]; };
    cv.addEventListener("pointerdown",ev=>{ cv.setPointerCapture(ev.pointerId); last=pt(ev); pctx.beginPath(); pctx.arc(last[0],last[1],1.2,0,7); pctx.fill(); inked=true; $("#cuPadPh").hidden=true; });
    cv.addEventListener("pointermove",ev=>{ if(!last) return; const p=pt(ev); pctx.beginPath(); pctx.moveTo(last[0],last[1]); pctx.lineTo(p[0],p[1]); pctx.stroke(); last=p; });
    ["pointerup","pointercancel"].forEach(tp=>cv.addEventListener(tp,()=>{ last=null; }));
    $("#cuPadClear").onclick=()=>{ pctx.save(); pctx.setTransform(1,0,0,1,0,0); pctx.clearRect(0,0,cv.width,cv.height); pctx.restore(); inked=false; $("#cuPadPh").hidden=false; };
    $("#cuPadDlg").addEventListener("close",()=>{
      if($("#cuPadDlg").returnValue!=="ok"||!inked) return;
      const tc=trimCanvas(cv); if(!tc) return;
      // מקטינים לרוחב סביר – שהטופס השמור לא יהיה כבד
      const k=Math.min(1,480/tc.width), o=document.createElement("canvas"); o.width=Math.round(tc.width*k); o.height=Math.round(tc.height*k);
      o.getContext("2d").drawImage(tc,0,0,o.width,o.height); const src=o.toDataURL("image/png");
      const a=getSigs().filter(z=>z.n!==padN), old=getSigs().find(z=>z.n===padN);
      const label=padN===1?"":($("#cuPadLabel").value.trim()||(old&&old.label)||"");
      a.push({n:padN,src,label,bottom:old?!!old.bottom:padN>1});
      setSigs(a.sort((p,q)=>p.n-q.n));
      setStatus("#cuStatus",padN===1?"החתימה שלך נוספה לטופס.":`החתימה נוספה. בתוך הטקסט היא מסומנת [חתימה ${padN}].`,"ok");
    });
  })();
  const box=$("#cuSigList");
  if(box){
    box.addEventListener("click",async ev=>{ const b=ev.target.closest("[data-act]"); if(!b) return; const n=+b.closest(".cu-sig").dataset.n, act=b.dataset.act;
      if(act==="draw") openPad(n);
      if(act==="saved") setSigs(getSigs().filter(z=>z.n!==1));
      if(act==="ins") insert(`[חתימה ${n}]`);
      if(act==="del"){ if(!await askConfirm("למחוק את החתימה הזו?")) return; setSigs(getSigs().filter(z=>z.n!==n)); }
    });
    box.addEventListener("change",ev=>{ const c=ev.target.closest("[data-bottom]"); if(!c) return; const n=+c.closest(".cu-sig").dataset.n;
      setSigs(getSigs().map(z=>z.n===n?{...z,bottom:c.checked}:z)); });
  }
  const more=$("#cuSigAdd"); if(more) more.onclick=()=>{ const ns=getSigs().map(z=>z.n); openPad(Math.max(1,...ns)+1); };
  drawSigs();
  return { tpl, build, preload, imgOf, drawSigs };
})();
FORMS.custom.build=CUSTOM.build;
// כשהטופס נטען (טיוטה / ענן / גרסה) או מתנקה – מציירים מחדש את רשימת החתימות
{ const wf=writeForm, rf=resetForm;
  writeForm=function(k,s){ const r=wf.apply(this,arguments); if(k==="custom") CUSTOM.drawSigs(); return r; };
  resetForm=function(k){ const r=rf.apply(this,arguments); if(k==="custom") CUSTOM.drawSigs(); return r; }; }

/* ---- PDF: אותו טקסט, עם מעבר לעמודים נוספים כשצריך ---- */
function drawCustomPdf(x0,v,sig,extra){
  let x=x0, y=86, stop=false; const R=A4W-76, L=76, SZ=15, LH=27, BOT=A4H-70;
  const page=()=>{ if(!extra){ stop=true; return; } const p=pdfCanvas(); extra.push(p.c); x=p.x; y=70; };
  const need=h=>{ if(y+h>BOT) page(); };
  if(v.title){ wrapLines(x,v.title,R-L,21,true).forEach(l=>{ need(30); if(stop) return; ptext(x,l,A4W/2,y,{bold:true,size:21,align:"center"}); y+=30; }); y+=18; }
  const val=k=>k==="date"?v.date:k==="name"?v.name:k==="tz"?v.tz:"";
  // שורה אחת של הטקסט: מילים ושדות, זרימה מימין לשמאל
  function flow(items){
    x.font=pf(false,SZ); const sp=x.measureText(" ").width; let cx=R, rows=[[]];
    items.forEach(it=>{ let w; if(it.sig) w=130; else if(it.f){ const s=val(it.f); x.font=pf(false,SZ); w=s?x.measureText(s).width+6:110; } else { x.font=pf(false,SZ); w=x.measureText(it.s).width; }
      const g=it.gap?sp:0; if(cx-g-w<L && rows[rows.length-1].length){ rows.push([]); cx=R; } else cx-=g;
      rows[rows.length-1].push({...it,w,x1:cx}); cx-=w; });
    rows.forEach(r=>{ const hasSig=r.some(i=>i.sig&&CUSTOM.imgOf(v,i.sig,sig)); const h=hasSig?LH+24:LH; need(h); if(stop) return; if(hasSig) y+=24;
      r.forEach(it=>{
        if(it.sig){ x.save(); x.lineWidth=0.8; pline(x,it.x1-it.w,y+10,it.x1,y+10); x.restore(); const im=CUSTOM.imgOf(v,it.sig,sig);
          if(im){ try{ const hh=42, sw=Math.min(it.w,hh*im.width/im.height); x.drawImage(im,it.x1-it.w/2-sw/2,y+8-hh,sw,hh); }catch(e){} } }
        else if(it.f){ const s=val(it.f); if(s) ptext(x,s,it.x1-3,y,{size:SZ}); else { x.save(); x.lineWidth=0.8; pline(x,it.x1-it.w,y+10,it.x1,y+10); x.restore(); } }
        else ptext(x,it.s,it.x1,y,{size:SZ});
      }); y+=LH; });
  }
  function items(line){ const out=[]; let last=0, gap=false;
    const words=s=>{ const re=/(\s*)(\S+)/g; let m; while((m=re.exec(s))){ out.push({s:m[2],gap:gap||!!m[1]}); gap=false; } gap=/\s$/.test(s); };
    line.replace(CU_TOK,(m,tk,i)=>{ words(line.slice(last,i)); const k=cuKey(tk); out.push(/^sig/.test(k)?{sig:+k.slice(3),gap}:{f:k,gap}); gap=false; last=i+m.length; return m; });
    words(line.slice(last)); return out; }
  v.body.split("\n").forEach(l=>{ if(stop) return; if(!l.trim()){ y+=LH*0.6; return; } flow(items(l)); y+=4; });
  const rows=[]; if(v.opts.date) rows.push(["תאריך:",{f:"date"}]); if(v.opts.name) rows.push(["שם:",{f:"name"}]); if(v.opts.tz) rows.push(["ת.ז.:",{f:"tz"}]);
  if(v.opts.sig) rows.push(["חתימה:",{sig:1}]);
  (v.sigs||[]).filter(z=>z.n>1&&z.bottom).forEach(z=>rows.push([(z.label||"חתימה")+":",{sig:z.n}]));
  if(rows.length && !stop){ y+=26; rows.forEach(([lb,it])=>{ if(stop) return; flow([...items(lb),{...it,gap:true}]); y+=6; }); }
}
/* ---- בקשה לקבלת היתר לעסוק בעבודת חוץ (עיריית חיפה) ----
   ממלאים את קובץ ה-PDF המקורי של העירייה: רק חלק א' בעמוד 1 (עד חתימת העובד). שאר החלקים נשארים ריקים לגורמים המאשרים.
   הערכים מצוירים על שכבה שקופה בגודל העמוד (בנקודות של ה-PDF) ומונחים מעל העמוד הראשון. */
const OUTW_PDF = "outside_work_form.pdf";
function outsideData(s){
  const v=id=>(s.v[id]||"").trim(), r=n=>s.r[n]||""; const out={error:"",warn:[]};
  if(!v("owLast")&&!v("owFirst")) out.error="יש למלא את השם.";
  if(v("owTz") && !validIsraeliId(v("owTz"))) out.warn.push("מספר הזהות לא עובר בדיקת תקינות.");
  if(!r("owType")) out.warn.push("לא סומן סוג הבקשה (אישור חדש / חידוש / עבודה נוספת).");
  if(!v("owEmployer")) out.warn.push("חסר שם המעסיק בעבודת החוץ.");
  if(v("owFrom")&&v("owTo")&&v("owTo")<v("owFrom")) out.warn.push("תאריך הסיום של עבודת החוץ מוקדם מתאריך ההתחלה.");
  if(v("owFrom")&&v("owTo")&&(Date.parse(v("owTo"))-Date.parse(v("owFrom")))>366*864e5) out.warn.push("לפי הטופס לא יינתן היתר לתקופה העולה על שנה.");
  const vals={ type:r("owType"), last:v("owLast"), first:v("owFirst"), tz:v("owTz").replace(/\D/g,""), start:fmtD(v("owStart")),
    unit:v("owUnit"), role:v("owRole"), rank:v("owRank"), grade:v("owGrade"), status:r("owStatus"),
    days:v("owDays"), hours:v("owHours"), scope:v("owScope"), phone:v("owPhone"),
    employer:v("owEmployer"), place:v("owPlace"), content:v("owContent"),
    from:fmtD(v("owFrom")), to:fmtD(v("owTo")), wdays:v("owWDays"), whours:v("owWHours"), weekly:v("owWeekly"),
    payType:r("owPayType"), pay:v("owPay"), payOther:v("owPayOther"), reasons:v("owReasons"), sigDate:fmtD(v("owSigDate")||todayISO()) };
  out.vals=vals; out.sel={}; out.pdf=vals;
  out.who=[vals.first,vals.last].filter(Boolean).join(" ");
  return out;
}
FORMS.outside.data=outsideData;
FORMS.outside.build=d=>OUTW.build(d.vals);

var OUTW=(function(){
  const PW=600.949, PH=847.559;
  const PDFLIB_URL="lib/pdf-lib.min.js";
  const PDFJS_URL="lib/pdf.min.js", PDFJS_W="lib/pdf.worker.min.js";
  const libs={}; const lib=src=>libs[src]=libs[src]||new Promise((res,rej)=>{ const s=document.createElement("script"); s.src=src; s.onload=res; s.onerror=()=>{ delete libs[src]; rej(new Error("טעינת ספריית ה-PDF נכשלה. בדוק את החיבור לאינטרנט.")); }; document.head.appendChild(s); });
  let src=null;
  async function bytes(){
    if(src) return src.slice();
    const r=await fetch(OUTW_PDF).catch(()=>null);
    if(!r||!r.ok) throw new Error("לא הצלחתי לטעון את הטופס המקורי. בדוק את החיבור לאינטרנט.");
    src=new Uint8Array(await r.arrayBuffer()); return src.slice();
  }
  const SZ=9.5;
  // טקסט בתוך תא: מקטינים עד שנכנס, ואם לא – שתי שורות
  function cell(x,str,x0,x1,cy,o){
    o=o||{}; str=String(str||""); if(!str) return; const w=x1-x0-6, ax=o.align==="right"?x1-3:(x0+x1)/2, al=o.align||"center";
    for(let s=o.size||SZ; s>=7; s-=0.25){ x.font=pf(false,s); if(x.measureText(str).width<=w) return ptext(x,str,ax,cy,{size:s,align:al}); }
    const ls=wrapLines(x,str,w,7.5); const two=[ls[0], fitText(x,ls.slice(1).join(" "),w,7.5)];
    two.forEach((l,i)=>ptext(x,l,ax,cy+(i?4.3:-4.3),{size:7.5,align:al}));
  }
  // כמה שורות באזור: מקטינים את הגופן עד שהכול נכנס
  function block(x,str,x0,x1,tops,o){
    str=String(str||""); if(!str) return; const w=x1-x0, n=tops.length;
    let s=o&&o.size||SZ, ls;
    for(; s>=6.5; s-=0.25){ ls=wrapLines(x,str,w,s); if(ls.length<=n) break; }
    if(ls.length>n){ ls=ls.slice(0,n); ls[n-1]=fitText(x,ls[n-1]+" …",w,s); }
    ls.forEach((l,i)=>ptext(x,l,x1,tops[i],{size:s}));
  }
  function mark(x,cx,cy,h){ x.save(); x.lineWidth=1.1; x.lineCap="round"; const m=h/2-1.6;
    pline(x,cx-m,cy-m,cx+m,cy+m); pline(x,cx-m,cy+m,cx+m,cy-m); x.restore(); }
  function overlay(x,v,sig){
    x.fillStyle="#0a1a5c"; x.strokeStyle="#0a1a5c"; x.direction="rtl"; x.textBaseline="middle";
    // סוג הבקשה
    const TYPE={"אישור חדש":[502.3,128.3],"חידוש אישור קודם זהה":[423.8,128.8],"אישור לעבודת חוץ נוספת בתקופה מקבילה":[292.3,129.1]};
    if(TYPE[v.type]) mark(x,...TYPE[v.type],13);
    // 1. פרטי העובד
    cell(x,v.last,426.8,513.8,205.5); cell(x,v.first,331.8,426.8,205.5); cell(x,v.start,88.8,202.3,205.5);
    const E=[202.3,216.3,230.3,245.3,259.3,273.8,287.8,302.8,316.8,331.8];
    if(v.tz){ const t=v.tz.length<9?v.tz.padStart(9,"0"):v.tz.slice(0,9); x.save(); x.direction="ltr";
      t.split("").forEach((ch,i)=>ptext(x,ch,(E[i]+E[i+1])/2,205.5,{size:11,align:"center"})); x.restore(); }
    cell(x,v.unit,426.8,513.8,251.3); cell(x,v.role,331.8,426.8,251.3); cell(x,v.rank,230.8,331.8,251.3); cell(x,v.grade,161.8,230.8,251.3);
    const ST={"קבוע":[131.5,243.3],"ארעי":[97,242.8],"זמני":[131.5,259.1],"חוזה":[97,258.6]};
    if(ST[v.status]) mark(x,...ST[v.status],8);
    cell(x,v.days,426.8,513.8,297); cell(x,v.hours,331.8,426.8,297); cell(x,v.scope,230.8,331.8,297); cell(x,v.phone,88.8,161.8,297);
    // 2. עבודת החוץ
    cell(x,v.employer,301.3,513.8,358.5); cell(x,v.place,88.8,301.3,358.5);
    block(x,v.content,93,509,[396,406,416]);
    // ערך על קו, משמאל לתווית: מקטינים עד שנכנס עד גבול התא
    const ln=(s,xr,y,w)=>{ if(!s) return; let z=8.5; for(; z>6.5; z-=0.25){ x.font=pf(false,z); if(x.measureText(s).width<=w) break; } ptext(x,fitText(x,s,w,z),xr,y,{size:z}); };
    ln(v.from,476,474,47); ln(v.to,466,493,38);
    ln(v.wdays,388,474,64); ln(v.whours,387,493,63);
    cell(x,v.weekly,206.8,320.8,486,{size:11});
    if(v.payType==="חודשי"){ mark(x,182.8,465.8,8); if(v.pay) ptext(x,fitText(x,v.pay,40,9),175,465,{size:9}); }
    if(v.payType==="אחר"){ mark(x,182.8,479.3,8); if(v.payOther) block(x,v.payOther,92,186,[499,508],{size:8}); }
    // 3. נימוקים
    block(x,v.reasons,90,510,[548,571]);
    // תאריך וחתימה
    ptext(x,v.sigDate,487.5,797,{size:10,align:"center"});
    if(sig){ try{ const h=27, w=Math.min(80,h*sig.width/sig.height); x.drawImage(sig,150-w/2,802-h,w,h); }catch(e){} }
  }
  async function sigImg(){ const s=store.get("att_sig"); return s?await loadImg(s).catch(()=>null):null; }
  async function layer(v,S){
    await pdfFonts(); const sig=await sigImg();
    const c=document.createElement("canvas"); c.width=Math.round(PW*S); c.height=Math.round(PH*S);
    const x=c.getContext("2d"); x.scale(S,S); overlay(x,v,sig); return c;
  }
  // הקובץ: ה-PDF המקורי (3 עמודים) עם השכבה על העמוד הראשון
  async function build(v){
    await lib(PDFLIB_URL);
    const doc=await PDFLib.PDFDocument.load(await bytes()), pg=doc.getPage(0), {width,height}=pg.getSize();
    const c=await layer(v,4), blob=await new Promise(r=>c.toBlob(r,"image/png"));
    const png=await doc.embedPng(new Uint8Array(await blob.arrayBuffer()));
    pg.drawImage(png,{x:0,y:0,width,height});
    return new Blob([await doc.save()],{type:"application/pdf"});
  }
  // תצוגה מקדימה: העמוד הראשון של המקור עם הערכים
  async function pageCanvas(v){
    await lib(PDFJS_URL); pdfjsLib.GlobalWorkerOptions.workerSrc=PDFJS_W;
    const pdf=await pdfjsLib.getDocument({data:await bytes()}).promise, pg=await pdf.getPage(1), S=2.2, vp=pg.getViewport({scale:S});
    const c=document.createElement("canvas"); c.width=Math.round(vp.width); c.height=Math.round(vp.height);
    const x=c.getContext("2d"); x.fillStyle="#fff"; x.fillRect(0,0,c.width,c.height);
    await pg.render({canvasContext:x,viewport:vp}).promise;
    x.drawImage(await layer(v,S),0,0); return c;
  }
  return { build, pageCanvas };
})();
/* ---- הצהרה על היעדרות לצורך מתן סיוע אישי לאדם עם מוגבלות (טופס א-1) ---- */
const ABS_REL_FB = "הורה (או אפוטרופוס, או הורה במשפחת אומנה – יש לבחור את ההגדרה הרלוונטית)";
function absenceData(s){
  const v=id=>(s.v[id]||"").trim(), r=n=>s.r[n]||""; const out={error:"",warn:[]};
  if(!v("abName")) out.error="יש למלא את השם.";
  if(v("abTz") && !validIsraeliId(v("abTz"))) out.warn.push("מספר הזהות שלך לא עובר בדיקת תקינות.");
  if(v("abCTz") && !validIsraeliId(v("abCTz"))) out.warn.push("מספר הזהות של האדם עם המוגבלות לא עובר בדיקת תקינות.");
  if(!v("abDate")) out.warn.push("חסר תאריך ההיעדרות.");
  if(!v("abFrom")||!v("abTo")) out.warn.push("חסרות שעות ההיעדרות.");
  else if(v("abTo")<=v("abFrom")) out.warn.push("שעת הסיום לא מאוחרת משעת ההתחלה.");
  out.vals={ name:v("abName"), tz:v("abTz"), rel:r("abRel"), date:fmtD(v("abDate")), from:v("abFrom"), to:v("abTo"),
    cName:v("abCName"), cTz:v("abCTz"), cBirth:fmtD(v("abCBirth")), sigDate:fmtD(v("abSigDate")||todayISO()) };
  out.sel={}; out.who=fmtD(v("abDate")).replace(/\//g,".")||v("abName");
  out.pdf={ vals:out.vals };
  return out;
}
FORMS.absence.data=absenceData;

/* PDF: אותו נוסח כמו בטופס, הערכים מודגשים עם קו תחתון */
function drawAbsencePdf(x,d,sig){
  const v=d.vals||{}, R=A4W-96, L=96; let y=110;
  x.fillStyle="#000"; x.strokeStyle="#000";
  // הכותרות כמו בטופס המקורי (נספח 2)
  wrapLines(x,"נספח 2. הצהרות בדבר היעדרות לצורך מתן סיוע אישי לאדם עם מוגבלות",R-L,22.7,true).forEach(l=>{ ptext(x,l,R,y,{bold:true,size:22.7}); y+=30; });
  y+=14; ptext(x,"א. הצהרות הנדרשות לכל ימי ההיעדרות",R,y,{bold:true,size:20}); y+=40;
  ptext(x,"א-1. הצהרה על היעדרות",R,y,{bold:true,size:18.7}); y+=34;
  ptext(x,"הצהרה זו תמולא על ידי העובד עבור כל היעדרות.",R,y,{bold:true,size:16}); y+=34;
  const SZ=16, LH=32;
  // זרימת טקסט מימין לשמאל. מחרוזת = טקסט רגיל, אובייקט = ערך ממולא (או קו ריק), sig = מקום לחתימה
  const flow=(segs)=>{
    const items=[]; let gap=false;
    segs.forEach(sg=>{
      if(typeof sg==="string"){ const re=/(\s*)(\S+)/g; let m; while((m=re.exec(sg))){ items.push({s:m[2],gap:gap||!!m[1]}); gap=false; } gap=/\s$/.test(sg); }
      else { items.push({...sg,gap,val:true}); gap=false; }
    });
    x.font=pf(false,SZ); const sp=x.measureText(" ").width; let cx=R;
    items.forEach(it=>{
      let w;
      if(it.sig) w=150; else if(it.val){ x.font=pf(true,SZ); w=it.v?x.measureText(it.v).width+8:(it.w||110); }
      else { x.font=pf(false,SZ); w=x.measureText(it.s).width; }
      const g=it.gap?sp:0;
      if(cx-g-w<L && cx<R){ cx=R; y+=LH; } else cx-=g;
      if(it.sig){
        x.save(); x.setLineDash([1.6,2.4]); x.lineWidth=1.1; pline(x,cx-w,y+11,cx,y+11); x.restore();
        if(sig){ try{ const h=48, sw=Math.min(w,h*sig.width/sig.height); x.drawImage(sig,cx-w/2-sw/2,y+9-h,sw,h); }catch(e){} }
      } else if(it.val){
        if(it.v) ptext(x,it.v,cx-4,y,{bold:true,size:SZ});
        x.lineWidth=1; pline(x,cx-w,y+11,cx,y+11);
      } else ptext(x,it.s,cx,y,{size:SZ});
      cx-=w;
    });
    y+=LH;
  };
  const V=(k,w)=>({v:v[k]||"",w});
  flow(['אני הח"מ ',V("name",150),", מס' זהות ",V("tz",120),", ",{v:v.rel||ABS_REL_FB},
    " של אדם עם מוגבלות הנזקק לסיוע אישי בשל מוגבלותו, מודיע בזה כי נעדרתי מעבודתי ביום ",V("date",110)]);
  flow(["משעה: ",V("from",70)," עד שעה: ",V("to",70)," לפי סעיפים 1ב או 1ג לחוק, לשם מתן סיוע אישי, שמחייב היעדרות, לאותו אדם."]);
  flow(["פרטי האדם עם מוגבלות: שם ושם משפחה ",V("cName",170),", מס' זהות ",V("cTz",120),","]);
  flow(["תאריך לידה ",V("cBirth",110),"."]);
  y+=18;
  flow(["תאריך ",V("sigDate",110),", שם העובד ",V("name",170),", חתימה ",{sig:true},"."]);
  const note="(מצורף אישור של רופא בדבר הזדקקות של אדם עם מוגבלות לסיוע אישי [פעם בשנה למוגבלות זמנית או פעם אחת בלבד לקבועה] וכן מצורף אישור הגורם המטפל המעיד על יום ושעה שבו ניתן הטיפול [ככל שהסיוע האישי נדרש לצורך לווי, סיוע או השגחה בקשר לטיפול רפואי או פרה רפואי]).";
  wrapLines(x,note,R-L,16).forEach(l=>{ ptext(x,l,R,y,{size:16}); y+=LH; });
}
/* ---- עמוד שני קבוע להצהרה: אישור על מוגבלות ----
   המסמך נשמר אצל המשתמש בלבד (במכשיר ובענן הפרטי שלו), לא בקוד האפליקציה. */
var ABATT = (function(){
  const cu=()=>{ try{ return cloud.user; }catch(e){ return null; } };   // cloud מוגדר בהמשך הקובץ
  const KEY="ab_attach", CPATH="absence_attach/page2.json";
  const PDFJS="lib/pdf.min.js", PDFJS_W="lib/pdf.worker.min.js";
  let cur=null; try{ cur=JSON.parse(localStorage.getItem(KEY)||"null"); }catch(e){}
  const saveLocal=()=>{ try{ cur?localStorage.setItem(KEY,JSON.stringify(cur)):localStorage.removeItem(KEY); }catch(e){} };
  const lib=()=>window.pdfjsLib?Promise.resolve():new Promise((res,rej)=>{ const s=document.createElement("script"); s.src=PDFJS; s.onload=res; s.onerror=()=>rej(new Error("טעינת קורא ה-PDF נכשלה. בדוק את החיבור לאינטרנט.")); document.head.appendChild(s); });
  // הופכים את הקובץ (PDF – העמוד הראשון, או תמונה) לתמונת JPEG בגודל עמוד
  async function toJpeg(file){
    let src;
    if(/pdf/i.test(file.type)||/\.pdf$/i.test(file.name)){
      await lib(); pdfjsLib.GlobalWorkerOptions.workerSrc=PDFJS_W;
      const pdf=await pdfjsLib.getDocument({data:new Uint8Array(await file.arrayBuffer())}).promise, pg=await pdf.getPage(1);
      const vp0=pg.getViewport({scale:1}), vp=pg.getViewport({scale:1600/Math.max(vp0.width,vp0.height)});
      src=document.createElement("canvas"); src.width=Math.round(vp.width); src.height=Math.round(vp.height);
      const cx=src.getContext("2d"); cx.fillStyle="#fff"; cx.fillRect(0,0,src.width,src.height);
      await pg.render({canvasContext:cx,viewport:vp}).promise;
    } else {
      const url=URL.createObjectURL(file); try{ src=await loadImg(url); } finally{ setTimeout(()=>URL.revokeObjectURL(url),2000); }
    }
    const W=src.width||src.naturalWidth, H=src.height||src.naturalHeight, k=Math.min(1,1600/Math.max(W,H));
    const c=document.createElement("canvas"); c.width=Math.round(W*k); c.height=Math.round(H*k);
    const x=c.getContext("2d"); x.fillStyle="#fff"; x.fillRect(0,0,c.width,c.height); x.drawImage(src,0,0,c.width,c.height);
    return {jpg:c.toDataURL("image/jpeg",0.85), w:c.width, h:c.height};
  }
  async function pull(){
    if(!cu()) return;
    try{ const r=await cloud.sb.storage.from(BUCKET).download(P(CPATH)); if(r.data){ const j=JSON.parse(await r.data.text()); if(!cur||(j.at||0)>(cur.at||0)){ cur=j; saveLocal(); draw(); } } }catch(e){}
  }
  async function push(){
    if(!cu()) return false;
    if(!cur){ await cloud.sb.storage.from(BUCKET).remove([P(CPATH)]); return true; }
    const { error } = await cloud.sb.storage.from(BUCKET).upload(P(CPATH), new Blob([JSON.stringify(cur)],{type:"application/json"}), {upsert:true, contentType:"application/json"});
    return !error;
  }
  function draw(){
    const box=$("#abAttInfo"); if(!box) return;
    const on=!!cur; $("#abAttDel").hidden=!on; $("#abAttView").hidden=!on; $("#abAttPick").textContent=on?"החלף מסמך":"צרף מסמך (PDF או תמונה)";
    box.textContent=on?`מצורף: ${cur.name||"מסמך"} (נוסף ב-${new Date(cur.at).toLocaleDateString("he-IL")}). יתווסף כעמוד שני לכל הצהרה, בוורד וב-PDF.`:"אין מסמך מצורף. ההצהרה תהיה עמוד אחד.";
  }
  async function pick(file){
    setStatus("#abAttStatus","מכין את המסמך…");
    try{
      const j=await toJpeg(file); cur={name:file.name, at:Date.now(), ...j}; saveLocal(); draw();
      const ok=await push();
      setStatus("#abAttStatus", cu()?(ok?"המסמך נשמר, גם בענן.":"המסמך נשמר במכשיר, אבל השמירה בענן נכשלה."):"המסמך נשמר במכשיר.", ok||!cu()?"ok":"err");
    }catch(e){ console.error(e); setStatus("#abAttStatus",e.message||"לא הצלחתי לקרוא את הקובץ.","err"); }
  }
  async function remove(){
    if(!await askConfirm("להסיר את המסמך המצורף? ההצהרות הבאות יהיו בלי עמוד שני.")) return;
    cur=null; saveLocal(); draw(); try{ await push(); }catch(e){} setStatus("#abAttStatus","המסמך הוסר.","ok");
  }
  // עמוד שני בוורד: מעבר עמוד ותמונת המסמך בגודל העמוד
  async function addToDocx(blob){
    if(!cur) return blob;
    const zip=await JSZip.loadAsync(blob), RID="rIdAbAttach", CM=360000;
    let cx=Math.round(15.9*CM), cy=Math.round(cx*cur.h/cur.w); const maxH=Math.round(23.6*CM); if(cy>maxH){ cy=maxH; cx=Math.round(cy*cur.w/cur.h); }
    const A="http://schemas.openxmlformats.org/drawingml/2006/main", PIC="http://schemas.openxmlformats.org/drawingml/2006/picture";
    const pic=`<w:p><w:pPr><w:pageBreakBefore/><w:bidi/><w:spacing w:before="0" w:after="0"/><w:jc w:val="center"/></w:pPr><w:r><w:rPr><w:noProof/></w:rPr><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="${cx}" cy="${cy}"/><wp:docPr id="9901" name="Attachment"/>`+
      `<wp:cNvGraphicFramePr><a:graphicFrameLocks xmlns:a="${A}" noChangeAspect="1"/></wp:cNvGraphicFramePr><a:graphic xmlns:a="${A}"><a:graphicData uri="${PIC}"><pic:pic xmlns:pic="${PIC}">`+
      `<pic:nvPicPr><pic:cNvPr id="0" name="attachment.jpg"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="${RID}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill>`+
      `<pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r></w:p>`;
    let xml=await zip.file("word/document.xml").async("string"); const i=xml.lastIndexOf("<w:sectPr");
    xml=xml.slice(0,i)+pic+xml.slice(i); zip.file("word/document.xml",xml);
    zip.file("word/media/absence_attachment.jpg", b64ToBytes(cur.jpg.split(",")[1]));
    const rp="word/_rels/document.xml.rels"; let rels=await zip.file(rp).async("string");
    rels=rels.replace("</Relationships>",`<Relationship Id="${RID}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/absence_attachment.jpg"/></Relationships>`); zip.file(rp,rels);
    let ct=await zip.file("[Content_Types].xml").async("string");
    if(!/Extension="jpg"/i.test(ct)) ct=ct.replace(/(<Types[^>]*>)/,'$1<Default Extension="jpg" ContentType="image/jpeg"/>'); zip.file("[Content_Types].xml",ct);
    return zip.generateAsync({type:"blob",mimeType:DOCX_MIME,compression:"DEFLATE"});
  }
  // עמוד שני ב-PDF
  async function pdfPage(){
    if(!cur) return null;
    const img=await loadImg(cur.jpg), {c,x}=pdfCanvas(), m=28;
    let w=A4W-2*m, h=w*cur.h/cur.w; if(h>A4H-2*m){ h=A4H-2*m; w=h*cur.w/cur.h; }
    x.drawImage(img,(A4W-w)/2,(A4H-h)/2,w,h); return c;
  }
  function wire(){
    const inp=$("#abAttFile"); if(!inp) return;
    $("#abAttPick").onclick=()=>inp.click();
    inp.onchange=()=>{ const f=inp.files&&inp.files[0]; inp.value=""; if(f) pick(f); };
    $("#abAttDel").onclick=remove;
    $("#abAttView").onclick=()=>{ if(!cur) return; fetch(cur.jpg).then(r=>r.blob()).then(b=>{ const u=URL.createObjectURL(b); window.open(u,"_blank"); setTimeout(()=>URL.revokeObjectURL(u),60000); }); };
    draw();
  }
  wire();
  return { pull, addToDocx, pdfPage, get on(){ return !!cur; } };
})();
/* חישוב אוטומטי של ימי החופשה, עד שהמשתמש מתקן ידנית */
document.addEventListener("input",e=>{ if(e.target&&e.target.id==="hDays") e.target.dataset.auto="0"; });
document.addEventListener("change",e=>{ if(!e.target||(e.target.id!=="hFrom"&&e.target.id!=="hTo")) return;
  const f=$("#hFrom"), t=$("#hTo"), d=$("#hDays"); if(!f.value||!t.value||!d) return;
  if(d.value && d.dataset.auto==="0") return; d.value=workDays(f.value,t.value); d.dataset.auto="1"; });
FORMS.maanak.data=maanakData;

/* ---------- fill the Word template ---------- */
const xmlEsc = s => String(s).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g,"").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;");
function sigRun(rid,cx,cy,n){ cx=Math.round(cx); cy=Math.round(cy); const A="http://schemas.openxmlformats.org/drawingml/2006/main", PIC="http://schemas.openxmlformats.org/drawingml/2006/picture";
  return `<w:r><w:rPr><w:noProof/></w:rPr><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="${cx}" cy="${cy}"/><wp:docPr id="${9100+n}" name="Signature ${n}"/>`+
    `<wp:cNvGraphicFramePr><a:graphicFrameLocks xmlns:a="${A}" noChangeAspect="1"/></wp:cNvGraphicFramePr><a:graphic xmlns:a="${A}"><a:graphicData uri="${PIC}"><pic:pic xmlns:pic="${PIC}">`+
    `<pic:nvPicPr><pic:cNvPr id="0" name="signature.png"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="${rid}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill>`+
    `<pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r>`; }
async function fillTemplate(b64,vals,sel,sig){
  if(!window.JSZip) throw new Error("ספריית הוורד לא נטענה. בדוק את החיבור לאינטרנט ונסה שוב.");
  if(!b64) throw new Error("תבנית הטופס לא נטענה.");
  const zip=await JSZip.loadAsync(b64ToBytes(b64));
  let xml=await zip.file("word/document.xml").async("string");
  const isSel=(g,val)=>{ const x=sel[g]; return Array.isArray(x)?x.includes(val):(x!==""&&x!=null&&x===val); };
  const RID="rIdAttSigForm"; let nSig=0; const CM=360000; const MRID="rIdMgrSig"; let nMsig=0;
  const sigDimsFor=(hCm)=>{ if(!(sig&&sig.bytes)) return null; const maxH=(hCm||0.62)*CM, maxW=Math.max(3.2,(hCm||0.62)*4)*CM; let cy=maxH, cx=Math.round(cy*sig.w/sig.h); if(cx>maxW){ cx=Math.round(maxW); cy=Math.round(cx*sig.h/sig.w); } return {cx,cy}; };
  const textRun=(rpr,txt,box)=>{
    if(box){ rpr=rpr?(/<w:rtl\/>/.test(rpr)?rpr.replace("<w:rtl/>",'<w:bdr w:val="single" w:sz="8" w:space="0" w:color="000000"/><w:rtl/>'):rpr.replace("</w:rPr>",'<w:bdr w:val="single" w:sz="8" w:space="0" w:color="000000"/></w:rPr>')):'<w:rPr><w:bdr w:val="single" w:sz="8" w:space="0" w:color="000000"/></w:rPr>'; }
    const parts=String(txt).split(/\r?\n/).map(p=>`<w:t xml:space="preserve">${xmlEsc(p)}</w:t>`).join("<w:br/>");
    return `<w:r>${rpr||""}${parts}</w:r>`; };
  const mctx=document.createElement("canvas").getContext("2d"); let nOval=0;
  const ovalRun=(rpr,label)=>{ // בחירה מוקפת בעיגול: הטקסט נשאר טקסט רגיל, ואליפסה ריקה מעוגנת מאחוריו (נקודת העוגן בקצה השמאלי של הטקסט)
    const sz=(rpr||"").match(/<w:sz w:val="(\d+)"/), half=sz?+sz[1]:22; mctx.font=`${half/2*96/72}px Arial`;
    const tw=Math.round(mctx.measureText(label).width*9525), cx=Math.round(tw*1.14+0.22*CM), cy=Math.round(0.72*CM), offX=-Math.round((cx-tw)/2), offY=-Math.round(0.11*CM); nOval++;
    const A="http://schemas.openxmlformats.org/drawingml/2006/main";
    return textRun(rpr,label)+`<w:r><w:rPr><w:noProof/></w:rPr><w:drawing><wp:anchor distT="0" distB="0" distL="0" distR="0" simplePos="0" relativeHeight="${251650000+nOval}" behindDoc="1" locked="0" layoutInCell="1" allowOverlap="1"><wp:simplePos x="0" y="0"/>`+
      `<wp:positionH relativeFrom="character"><wp:posOffset>${offX}</wp:posOffset></wp:positionH><wp:positionV relativeFrom="line"><wp:posOffset>${offY}</wp:posOffset></wp:positionV><wp:extent cx="${cx}" cy="${cy}"/><wp:effectExtent l="0" t="0" r="0" b="0"/><wp:wrapNone/>`+
      `<wp:docPr id="${9200+nOval}" name="Choice ${nOval}"/><wp:cNvGraphicFramePr/><a:graphic xmlns:a="${A}"><a:graphicData uri="http://schemas.microsoft.com/office/word/2010/wordprocessingShape"><wps:wsp><wps:cNvSpPr/>`+
      `<wps:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="ellipse"><a:avLst/></a:prstGeom><a:noFill/><a:ln w="12700"><a:solidFill><a:srgbClr val="000000"/></a:solidFill></a:ln></wps:spPr><wps:bodyPr/></wps:wsp></a:graphicData></a:graphic></wp:anchor></w:drawing></w:r>`; };
  const RUN=/<w:r>(<w:rPr>(?:(?!<\/w:rPr>)[\s\S])*<\/w:rPr>)?<w:t(?: [^>]*)?>\{\{([^}]*)\}\}<\/w:t><\/w:r>/g;
  xml=xml.replace(RUN,(m,rpr,tok)=>{
    const bar=tok.indexOf("|"), fb=bar>=0?tok.slice(bar+1):"", body=bar>=0?tok.slice(0,bar):tok, parts=body.split(":"), t=parts[0];
    if(t==="v"){ const x=vals[parts[1]]; return textRun(rpr,(x!=null&&String(x)!=="")?x:fb); }
    if(t==="c"){ const on = parts.length>2 ? isSel(parts[1],parts[2]) : !!vals[parts[1]]; return textRun(rpr,on?"☒":"☐"); }
    if(t==="o"){ const lab=parts.slice(3).join(":"); return isSel(parts[1],parts[2]) ? ovalRun(rpr,lab) : textRun(rpr,lab); }
    if(t==="r"){ const on=(sel.activity===parts[1] && String(sel.rating)===parts[2]); return textRun(rpr,parts[2],on); }
    if(t==="sig"){ const dm=sigDimsFor(parseFloat(parts[1])); if(dm){ nSig++; return sigRun(RID,dm.cx,dm.cy,nSig); } return fb?textRun(rpr,fb):""; }
    if(t==="msig"){ const ms=vals.__msig; if(ms&&ms.bytes){ const hh=Math.round((parseFloat(parts[1])||1)*CM); let cy=hh, cx=Math.round(cy*ms.w/ms.h); if(cx>4.6*CM){ cx=Math.round(4.6*CM); cy=Math.round(cx*ms.h/ms.w); } nMsig++; return sigRun(MRID,cx,cy,50+nMsig); } return ""; }
    return m; });
  if(nOval && !/xmlns:wps=/.test(xml.slice(0,xml.indexOf(">",xml.indexOf("<w:document"))))) xml=xml.replace("<w:document",'<w:document xmlns:wps="http://schemas.microsoft.com/office/word/2010/wordprocessingShape"');
  if(nSig){
    zip.file("word/media/att_signature.png",sig.bytes);
    const rp="word/_rels/document.xml.rels"; let rels=await zip.file(rp).async("string");
    if(!rels.includes(RID)) rels=rels.replace("</Relationships>",`<Relationship Id="${RID}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/att_signature.png"/></Relationships>`);
    zip.file(rp,rels);
    let ct=await zip.file("[Content_Types].xml").async("string");
    if(!/Extension="png"/i.test(ct)) ct=ct.replace(/(<Types[^>]*>)/,'$1<Default Extension="png" ContentType="image/png"/>');
    zip.file("[Content_Types].xml",ct);
  }
  if(nMsig){   // חתימת המנהלת
    zip.file("word/media/mgr_signature.png",vals.__msig.bytes);
    const rp="word/_rels/document.xml.rels"; let rels=await zip.file(rp).async("string");
    if(!rels.includes(MRID)) rels=rels.replace("</Relationships>",`<Relationship Id="${MRID}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/mgr_signature.png"/></Relationships>`);
    zip.file(rp,rels);
    let ct=await zip.file("[Content_Types].xml").async("string");
    if(!/Extension="png"/i.test(ct)) ct=ct.replace(/(<Types[^>]*>)/,'$1<Default Extension="png" ContentType="image/png"/>');
    zip.file("[Content_Types].xml",ct);
  }
  zip.file("word/document.xml",xml);
  return zip.generateAsync({type:"blob",mimeType:DOCX_MIME,compression:"DEFLATE"});
}
function downloadBlob(blob,fname){ const a=document.createElement("a"); a.href=URL.createObjectURL(blob); a.download=fname; document.body.appendChild(a); a.click(); a.remove(); setTimeout(()=>URL.revokeObjectURL(a.href),4000); }

async function cloudSaveForm(k,blob){
  if(!cloud.user) return null; const F=FORMS[k];
  const stamp=(F.editing&&!(window.VER&&VER.asNew(k)))?F.editing:new Date().toISOString().slice(0,19).replace(/[:T]/g,"-");   // "לשמור כטופס חדש" – קובץ נפרד   // ASCII בלבד: אחסון הענן לא מקבל שמות קבצים בעברית
  const base=P(`forms/${F.folder}/${stamp}`);
  const up=await cloud.sb.storage.from(BUCKET).upload(base+"."+(F.ext||"docx"),blob,{contentType:F.ext==="pdf"?"application/pdf":DOCX_MIME,upsert:true});
  if(up.error) return false;
  const snap=readForm(k); F.volatile.forEach(id=>delete snap.v[id]);   // תמונת מצב של השדות, לטעינה חוזרת לעריכה
  await cloud.sb.storage.from(BUCKET).upload(base+".json",new Blob([JSON.stringify(snap)],{type:"application/json"}),{contentType:"application/json",upsert:true});
  F.editing=stamp; if(window.VER){ VER.resetChoice(k); VER.syncOneoff(); } renderFiles(); return true;
}
async function cloudLoadForm(k,stamp){
  const F=FORMS[k]; setStatus("#filesStatus","טוען את הטופס…");
  const {data,error}=await cloud.sb.storage.from(BUCKET).download(P(`forms/${F.folder}/${stamp}.json`));
  let s=null; if(!error&&data){ try{ s=JSON.parse(await data.text()); }catch(e){} }
  if(!s) return setStatus("#filesStatus","הטעינה נכשלה.","err");
  resetForm(k); writeForm(k,s); F.editing=stamp; F.last=null; $(F.drive).hidden=true; setMode(k); saveDraft(k,{doneAt:0});
  setStatus(F.status,`הטופס נטען מהענן. אחרי התיקון לחץ "${$(F.btn).textContent}" והקובץ בענן יתעדכן.`,"ok");
  setStatus("#filesStatus","");
}
async function cloudDeleteForm(f){
  if(!await askConfirm("למחוק את הקובץ מהענן?")) return;
  const base="forms/"+FORMS[f.k].folder+"/"+f.stamp;
  const {error}=await cloud.sb.storage.from(BUCKET).remove([P(base+"."+(FORMS[f.k].ext||"docx")),P(base+".json")]);
  if(!error && FORMS[f.k].editing===f.stamp) FORMS[f.k].editing=null;
  setStatus("#filesStatus",error?"המחיקה נכשלה.":"נמחק.",error?"err":"ok"); renderFiles();
}
async function makeForm(k){
  const F=FORMS[k], btn=$(F.btn); btn.disabled=true; setStatus(F.status,"בונה את הקובץ…");
  try{
    const snap=readForm(k), d=F.data(snap); if(d.error) throw new Error(d.error);
    const sig=await sigData();
    let blob=F.build?await F.build(d,sig):await fillTemplate(F.tpl(),d.vals,d.sel,sig);
    if(k==="absence") blob=await ABATT.addToDocx(blob);
    const fname=`${F.base}_${slug(d.who)||"טופס"}_${todayISO()}.${F.ext||"docx"}`;
    downloadBlob(blob,fname); F.last=new File([blob],fname,{type:blob.type}); $(F.drive).hidden=!driveOn();
    clearTimeout(_draftT); saveDraft(k,{doneAt:Date.now()});
    preparePdf(k,d.pdf,fname,F.ext==="pdf"?blob:null);
    let msg="הקובץ מוכן והורד.", bad=false;
    if(cloud.user){ const ok=await cloudSaveForm(k,blob); msg+= ok?" נשמר גם בענן.":" השמירה בענן נכשלה."; if(!ok) bad=true; }
    if(!sig) msg+=" לא נוספה חתימה כי אין חתימה שמורה (לוח הבקרה).";
    if(d.warn.length){ msg+=" שים לב: "+d.warn.join(" "); bad=true; }
    setStatus(F.status,msg,bad?"err":"ok");
  }catch(e){ console.error(e); setStatus(F.status,e.message||"יצירת הקובץ נכשלה.","err"); }
  finally{ btn.disabled=false; }
}
KINDS.forEach(k=>{ const b=$(FORMS[k].btn); if(b) b.onclick=async()=>{ if(!window.PRE||await PRE.check(k)) makeForm(k); }; });   // קודם "בדיקה לפני הפקה"

/* ================= dashboard + form states ================= */
var cloudIndex=null;
function formStates(){ return {
  work: S.rows.length ? ((S.rows.every(rowDone)&&lastFile)?"done":"pending") : "new",
  gefen: G.rows.length ? (gLast?"done":"pending") : "new",
  maanak: formState("maanak"), hofesh: formState("hofesh"), absence: formState("absence"), outside: formState("outside"), custom: formState("custom") }; }
const BADGE={done:["done","הופק"],pending:["pending","בתהליך"],new:["new","חדש"]};
function updateBadges(){ try{ const st=formStates();
  document.querySelectorAll("[data-badge]").forEach(b=>{ const x=BADGE[st[b.dataset.badge]]||BADGE.new; b.className="badge "+x[0]; b.textContent=x[1]; }); }catch(e){} }
function openFolder(id){
  setMode("files");
  setTimeout(()=>{ const f=document.getElementById(id); if(!f) return; f.classList.add("open");
    const h=f.querySelector(".folder-head"); if(h) h.setAttribute("aria-expanded","true"); f.scrollIntoView({behavior:"smooth",block:"start"}); },80);
}
function renderDash(){
  try{
    const box=$("#dgrid"); if(!box) return;
    const name=$("#name").value.trim(), tz=$("#tz").value.trim(), sig=store.get("att_sig");
    const profileOk=!!(name&&tz&&sig);
    const st=formStates(), vals=Object.values(st), n=S.rows.length, open=S.rows.filter(r=>!rowDone(r)).length;
    const cnt=s=>vals.filter(x=>x===s).length;
    const L=window.lastReports, today0=new Date(); today0.setHours(0,0,0,0);
    const ago=t=>{ const d=new Date(t); d.setHours(0,0,0,0); const n=Math.round((today0-d)/864e5); return n<=0?"היום":n===1?"אתמול":`לפני ${n} ימים`; };
    const dm=t=>{ const d=new Date(t); return d.getDate()+"."+(d.getMonth()+1); };
    const card=(title,icon,x,sub,folder)=>({t:title,icon,v:!L?"…":x&&x.t?dm(x.t):"—",
      s:!L?"טוען…":x&&x.t?[sub(x),ago(x.t)].filter(Boolean).join("\n"):"עוד לא הופק",cls:x&&x.t?"ok":"",go:()=>openFolder(folder)});
    const monthOfName=x=>"דוח "+monthLabel(x.name.slice(0,7));
    const cards=[
      formOn("work")&&card("כרטיס נוכחות","✅",L&&L.work,monthOfName,"folderWork"),
      formOn("gefen")&&card('דוח גפ"ן',"📋",L&&L.gef,monthOfName,"folderGefen"),
      formOn("hadracha")&&card("תיעוד הדרכה","🧑‍🏫",L&&L.hadracha,monthOfName,"folderHadracha"),
      formOn("rikuz")&&card("דף ריכוז הדרכות","🗂️",L&&L.rikuz,x=>x.sub||"","folderRikuz"),
      formOn("docsign")&&card("מסמכים חתומים","🖋️",L&&L.docs,x=>x.name||"","folderDocs"),
      formOn("maanak")&&card("בקשה למענק השתלמות","📄",L&&L.maanak,()=>"","folderForms"),
      formOn("hofesh")&&card("בקשת יציאה לחופש","🏖️",L&&L.hofesh,()=>"","folderHofesh"),
      formOn("absence")&&card("הצהרה על היעדרות","🧾",L&&L.absence,()=>"","folderAbsence"),
      formOn("outside")&&card("בקשה להיתר עבודת חוץ","💼",L&&L.outside,()=>"","folderOutside"),
      formOn("custom")&&card("טופס בכתיבה עצמית","✍️",L&&L.custom,()=>"","folderCustom")].filter(Boolean);
    { const ks=MY_FORMS.map(f=>f.k).filter(k=>k!=="clock"&&formOn(k)); cards.forEach((c,i)=>c.k=ks[i]);   // הסדר שנבחר בעיצוב
      if(window.uiOrderKeys){ const o=uiOrderKeys(); cards.sort((a,b)=>o.indexOf(a.k)-o.indexOf(b.k)); } }
    if(!cards.length) box.innerHTML='<div class="empty" style="grid-column:1/-1">לא נבחרו טפסים. בחרו אותם ב"בחירת טפסים" למטה.</div>';
    else box.innerHTML="";
    cards.forEach(c=>{ const b=document.createElement("button"); b.className="dcard";
      b.innerHTML=`<div class="dt dtop">${c.icon} ${esc(c.t)}</div><div class="dv ${c.cls}">${esc(String(c.v))}</div><div class="ds" style="white-space:pre-line">${esc(c.s)}</div>`; b.onclick=c.go; box.appendChild(b); });

    const rec=$("#recent"); if(!rec) return; rec.innerHTML="";
    const acts=[];
    const LBL={work:"כרטיס נוכחות",gefen:'דיווח גפ"ן',maanak:"בקשה למענק",hofesh:"בקשת יציאה לחופש",absence:"הצהרה על היעדרות",outside:"בקשה להיתר עבודת חוץ",custom:"טופס בכתיבה עצמית"};
    const DET={work:()=>open?`${open} ימים חסרים`:`${n} ימים`, gefen:()=>`${G.rows.length} שורות`, maanak:()=>"במכשיר", hofesh:()=>"במכשיר", absence:()=>"במכשיר", outside:()=>"במכשיר", custom:()=>"במכשיר"};
    ["work","gefen","maanak","hofesh","absence","outside","custom"].forEach(k=>{ const s=st[k]; if(s==="new"||!formOn(k)) return;
      acts.push({text:`${LBL[k]} – ${s==="done"?"הופק":"בתהליך"}`,time:s==="done"?"הופק במכשיר":DET[k](),dot:s==="done"?"ok":"warn",go:()=>setMode(k)}); });
    if(cloudIndex){
      if(formOn("work")) Object.entries(cloudIndex.work||{}).forEach(([ym,m])=>{ if(m.report) acts.push({text:"כרטיס נוכחות · "+monthLabel(ym),time:"בענן",dot:"ok",go:()=>setMode("files")}); });
      if(formOn("gefen")) Object.entries(cloudIndex.gef||{}).forEach(([ym,m])=>{ if(m.report) acts.push({text:'דיווח גפ"ן · '+monthLabel(ym),time:"בענן",dot:"ok",go:()=>setMode("files")}); });
    }
    if(window.CK) CK.dashActs(acts);
    if(window.SGN) SGN.dashActs(acts);
    if(!profileOk) acts.unshift({text:"פרטים וחתימה – חסר",time:"השלימו בלוח הבקרה",dot:"warn",go:()=>{ if(window.DASHC) DASHC.open("s1"); const e=$("#s1"); if(e) e.scrollIntoView({behavior:"smooth"}); }});
    if(!acts.length){ rec.innerHTML='<div class="empty">עדיין אין פעילות. התחילו מטופס בטפסים.</div>'; }
    else acts.slice(0,6).forEach(a=>{
      const div=document.createElement("button"); div.type="button"; div.className="activity-item";
      div.innerHTML=`<span class="activity-dot ${a.dot}"></span><span><span class="activity-text">${esc(a.text)}</span><span class="activity-time">${esc(a.time)}</span></span>`;
      div.onclick=a.go; rec.appendChild(div); });
    updateBadges(); if(window.NAV) NAV.refresh(); if(window.DASHC) DASHC.sums();
  }catch(e){ /* runs before everything is set up; the next update will draw it */ }
}
$("#month").addEventListener("input",renderDash);
$("#gMonth").addEventListener("input",renderDash);

/* mode tabs */
const FORM_MODES=["work","gefen","maanak","hofesh","absence","outside","custom","clock","hadracha","rikuz","docsign","stu"];
function setMode(m){
  const mainTab=FORM_MODES.includes(m)?"forms":m;
  document.body.dataset.mode=m; store.set("att_mode",m,true); window.scrollTo({top:0});
  document.querySelectorAll(".modes button").forEach(b=>{ if(b.dataset.mode===mainTab) b.setAttribute("aria-current","page"); else b.removeAttribute("aria-current"); });
  if(m==="maanak"||m==="hofesh"||m==="absence"||m==="outside"||m==="custom") prefillForm(m);
  if(m==="hofesh"&&window.SGN) SGN.enter();
  if((m==="clock"||m==="dash")&&window.CK) CK.enter();
  if(m==="hadracha"&&window.HDF) HDF.enter();
  if(m==="rikuz"&&window.RKF) RKF.enter();
  if(m==="docsign"&&window.DSF) DSF.enter();
  if(m==="stu"&&window.STU) STU.enter();
  if((m==="work"||m==="gefen")&&window.CKW&&CKW.enter) setTimeout(()=>CKW.enter(m),0);
  renderDash();
}
document.querySelectorAll(".modes button").forEach(b=>b.onclick=()=>setMode(b.dataset.mode));
document.querySelectorAll(".form-card-btn").forEach(btn=>{ btn.onclick=()=>setMode(btn.dataset.open); });
$("#backToForms").onclick=()=>setMode("forms");
document.querySelectorAll(".status").forEach(el=>{ el.setAttribute("aria-live","polite"); if(!el.getAttribute("role")) el.setAttribute("role","status"); });

const validModes=["dash","forms","files","work","gefen","maanak","hofesh","absence","outside","custom","clock","hadracha","rikuz","docsign","stu"];
syncFormUi(); updateBadges();
setMode("dash");   // תמיד נפתח בלוח הבקרה, עם כרטיס השעון למעלה

/* ================= Google Drive ================= */
// scope drive.file: the app sees only files and folders it created itself
const DRIVE_SCOPE="https://www.googleapis.com/auth/drive.file", DRIVE_ROOT="ממלא טפסים - שפ\"ח חיפה";
const drive={token:null,exp:0,client:null,folders:{}};
const driveOn = () => !!(GOOGLE_CLIENT_ID && window.google && google.accounts && google.accounts.oauth2);
function driveToken(){ // must be called straight from a tap: it may open Google's sign-in window
  return new Promise((res,rej)=>{
    if(!drive.token){ try{ const c=JSON.parse(sessionStorage.getItem("drv_tok")||"null"); if(c&&c.t&&Date.now()<c.exp-60000){ drive.token=c.t; drive.exp=c.exp; } }catch(e){} }
    if(drive.token && Date.now()<drive.exp-60000) return res(drive.token);
    if(!drive.client) drive.client=google.accounts.oauth2.initTokenClient({client_id:GOOGLE_CLIENT_ID,scope:DRIVE_SCOPE,callback:()=>{}});
    drive.client.callback=r=>{ if(r.error) return rej(r); drive.token=r.access_token; drive.exp=Date.now()+(+r.expires_in||3600)*1000; try{ sessionStorage.setItem("drv_tok",JSON.stringify({t:drive.token,exp:drive.exp})); }catch(e){} res(drive.token); };
    drive.client.error_callback=e=>rej(e);
    const hint=(cloud.user&&cloud.user.email)||undefined;
    drive.client.requestAccessToken(hint?{login_hint:hint}:{});
  });
}
async function gfetch(url,opts){ const r=await fetch(url,{...opts,headers:{...((opts&&opts.headers)||{}),Authorization:"Bearer "+drive.token}});
  if(r.status===401){ drive.token=null; try{ sessionStorage.removeItem("drv_tok"); }catch(e){} throw {code:"auth"}; } if(!r.ok) throw new Error("drive "+r.status); return r.json(); }
const qs = v => "'"+String(v).replace(/\\/g,"\\\\").replace(/'/g,"\\'")+"'";
async function driveFolder(name,parent){
  const key=parent+"/"+name; if(drive.folders[key]) return drive.folders[key];
  const q=`name=${qs(name)} and mimeType='application/vnd.google-apps.folder' and trashed=false and ${qs(parent)} in parents`;
  const j=await gfetch("https://www.googleapis.com/drive/v3/files?fields=files(id)&q="+encodeURIComponent(q));
  let id=j.files&&j.files[0]&&j.files[0].id;
  if(!id) id=(await gfetch("https://www.googleapis.com/drive/v3/files?fields=id",{method:"POST",headers:{"Content-Type":"application/json"},
    body:JSON.stringify({name,mimeType:"application/vnd.google-apps.folder",parents:[parent]})})).id;
  return drive.folders[key]=id;
}
function driveFolderName(kind){
  if(kind==="gefen") return 'גפ"ן';
  if(kind==="maanak") return "מענק השתלמות";
  if(kind==="hofesh") return "בקשות יציאה לחופש";
  if(kind==="absence") return "הצהרות על היעדרות";
  if(kind==="outside") return "בקשות לעבודת חוץ";
  if(kind==="custom") return "טפסים בכתיבה עצמית";
  if(kind==="hadracha") return "תיעוד הדרכות";
  if(kind==="rikuz") return "ריכוז הדרכות";
  if(kind==="docs") return "מסמכים חתומים";
  if(kind==="clock") return "שעון נוכחות";
  return "שעות עבודה";
}
async function driveUpload(file,kind){
  const root=await driveFolder(DRIVE_ROOT,"root");
  const sub=await driveFolder(driveFolderName(kind),root);
  const q=`name=${qs(file.name)} and ${qs(sub)} in parents and trashed=false`;
  const ex=await gfetch("https://www.googleapis.com/drive/v3/files?fields=files(id,modifiedTime)&q="+encodeURIComponent(q));
  const old=ex.files&&ex.files[0]&&ex.files[0].id;
  if(old&&window.VER&&["work","gefen","hadracha"].includes(kind)&&VER.keep(kind)){
    const d=new Date(ex.files[0].modifiedTime||Date.now()), dot=file.name.lastIndexOf(".");
    const nn=file.name.slice(0,dot)+`_גרסה_${d.getDate()}.${d.getMonth()+1}.${String(d.getFullYear()).slice(2)}`+file.name.slice(dot);
    await gfetch(`https://www.googleapis.com/drive/v3/files/${old}?fields=id`,{method:"PATCH",headers:{"Content-Type":"application/json"},body:JSON.stringify({name:nn})});
  }
  else if(old) // same month again: replace the content of the existing file
    return gfetch(`https://www.googleapis.com/upload/drive/v3/files/${old}?uploadType=media&fields=id,webViewLink`,{method:"PATCH",headers:{"Content-Type":file.type},body:file});
  const fd=new FormData();
  fd.append("metadata",new Blob([JSON.stringify({name:file.name,parents:[sub]})],{type:"application/json"}));
  fd.append("file",file);
  return gfetch("https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,webViewLink",{method:"POST",body:fd});
}
function driveFmt(){ return store.get("att_drive_fmt")==="pdf"?"pdf":"docx"; }
function driveButton(btnSel,statusSel,getFile,kind){
  // בחירה בין וורד ל-PDF, ליד כל כפתור "שמור בדרייב" (הבחירה נזכרת ומשותפת לכל הטפסים)
  const sel=document.createElement("select"); sel.className="drivefmt"; sel.setAttribute("aria-label","פורמט לשמירה בדרייב");
  sel.innerHTML='<option value="docx">כוורד</option><option value="pdf">כ-PDF</option>'; sel.value=driveFmt();
  sel.onchange=()=>{ store.set("att_drive_fmt",sel.value,true); document.querySelectorAll(".drivefmt").forEach(s=>s.value=sel.value); };
  // הבחירה צמודה לכפתור: עוטפים את שניהם יחד, כדי שלא יתפצלו לשורות שונות
  const grp=document.createElement("span"); grp.className="drivegrp"; $(btnSel).before(grp); grp.appendChild($(btnSel)); grp.appendChild(sel);
  $(btnSel).onclick=async()=>{
    const pdf=driveFmt()==="pdf";
    const f=pdf?(pdfFiles[kind]&&pdfFiles[kind].file):getFile(); const btn=$(btnSel);
    if(!f) return setStatus(statusSel,pdf?"ה-PDF עוד בהכנה. נסה שוב בעוד רגע.":"קודם צריך להפיק את הקובץ.","err");
    let tokenP; try{ tokenP=driveToken(); }catch(e){ return setStatus(statusSel,"ההתחברות ל-Google לא נטענה. רענן ונסה שוב.","err"); }
    btn.disabled=true; setStatus(statusSel,"מתחבר ל-Google Drive…");
    try{
      await tokenP; setStatus(statusSel,"מעלה לדרייב…");
      let r; try{ r=await driveUpload(f,kind); }catch(e){ if(e&&e.code==="auth"){ await driveToken(); r=await driveUpload(f,kind); } else throw e; }
      const folder=`${DRIVE_ROOT} / ${driveFolderName(kind)}`;
      $(statusSel).className="status ok"; $(statusSel).innerHTML=`נשמר בדרייב, בתיקייה ${esc(folder)}. `+(r&&r.webViewLink?`<a href="${esc(r.webViewLink)}" target="_blank" rel="noopener">פתח בדרייב</a>`:"");
    }catch(e){
      const t=(e&&(e.type||e.error))||"";
      setStatus(statusSel, /popup_closed|access_denied|popup_failed/.test(t)?"ההתחברות ל-Google בוטלה. לחץ שוב כדי לנסות.":"השמירה בדרייב נכשלה. נסה שוב בעוד רגע.","err");
    }finally{ btn.disabled=false; }
  };
}

driveButton("#driveBtn","#s5status",()=>lastFile,"work");
driveButton("#gDriveBtn","#gMakeStatus",()=>gLast,"gefen");
driveButton("#mDriveBtn","#mStatus",()=>FORMS.maanak.last,"maanak");
driveButton("#hDriveBtn","#hStatus",()=>FORMS.hofesh.last,"hofesh");
driveButton("#abDriveBtn","#abStatus",()=>FORMS.absence.last,"absence");
driveButton("#owDriveBtn","#owStatus",()=>FORMS.outside.last,"outside");
driveButton("#cuDriveBtn","#cuStatus",()=>FORMS.custom.last,"custom");


/* ================= cloud (Supabase) ================= */
const BUCKET="attendance", PROFILE_TABLE="attendance_profiles";
const XLSX_MIME="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", DOCX_MIME="application/vnd.openxmlformats-officedocument.wordprocessingml.document";
const cloud={sb:null,user:null,applying:false,timer:null};
const cloudOn = () => !!(SUPABASE_URL && SUPABASE_ANON_KEY && window.supabase);
const monthOf = isos => { const c={}; isos.forEach(d=>{ const k=d.slice(0,7); c[k]=(c[k]||0)+1; }); return Object.entries(c).sort((a,b)=>b[1]-a[1])[0][0]; };
const monthLabel = ym => HEB_MONTHS[+ym.slice(5,7)-1]+" "+ym.slice(0,4);
const P = rel => cloud.user.id+"/"+rel;
function syncState(t){ $("#syncState").textContent=t||""; }
function authErr(e){ const m=(e&&e.message)||"";
  if(/invalid login/i.test(m)) return "מייל או סיסמה לא נכונים.";
  if(/not confirmed/i.test(m)) return "צריך קודם לאשר את המייל דרך הקישור שנשלח אליך.";
  if(/already registered/i.test(m)) return "המייל הזה כבר רשום. נסה להיכנס.";
  if(/at least 6/i.test(m)) return "הסיסמה צריכה להיות לפחות 6 תווים.";
  if(/rate limit/i.test(m)) return "יותר מדי ניסיונות. נסה שוב בעוד כמה דקות.";
  return "משהו השתבש: "+m; }

async function cloudInit(){
  if(!cloudOn()) return;            // local-only mode
  cloud.sb=supabase.createClient(SUPABASE_URL,SUPABASE_ANON_KEY,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true}});
  cloud.sb.auth.onAuthStateChange((ev,session)=>{
    if(ev==="PASSWORD_RECOVERY"){ showAuth(true); return; }
    const u=session&&session.user;
    if(u && (!cloud.user || cloud.user.id!==u.id)) setTimeout(()=>onLogin(u),0);
    if(!u && cloud.user) onLogout();
  });
  const {data}=await cloud.sb.auth.getSession();
  if(data&&data.session&&data.session.user) onLogin(data.session.user);
  else { const u=storedUser(); if(u&&!navigator.onLine){ cloud.offline=true; onLogin(u); } else showAuth(false); }
}
/* the user saved by Supabase on this device – used only when starting without internet */
function storedUser(){ try{ for(let i=0;i<localStorage.length;i++){ const k=localStorage.key(i);
  if(/^sb-.*-auth-token$/.test(k)){ const j=JSON.parse(localStorage.getItem(k)); const u=j&&(j.user||(j.currentSession&&j.currentSession.user)); if(u&&u.id) return u; } } }catch(e){} return null; }
window.addEventListener("online",async()=>{ if(!cloud.sb||!cloud.offline) return; cloud.offline=false;
  const {data}=await cloud.sb.auth.getSession(); if(data&&data.session&&data.session.user){ cloud.user=data.session.user; await cloudPullProfile(); renderFiles(); if(window.CK) CK.refresh(); } });
function showAuth(recovery){
  document.body.classList.add("locked"); $("#auth").hidden=false; $("#acct").hidden=true; $("#files").hidden=true;
  $("#authForm").hidden=!!recovery; $("#newPassForm").hidden=!recovery;
  $("#authTitle").textContent=recovery?"בחירת סיסמה חדשה":"כניסה לחשבון";
}
async function onLogin(u){
  cloud.user=u; document.body.classList.remove("locked"); $("#auth").hidden=true;
  $("#acct").hidden=false; $("#acctEmail").textContent=u.email; $("#files").hidden=false; $("#filesOff").hidden=true; renderDash();
  pullMyForms(); if(window.UI) UI.pull();
  if(window.CK) CK.refresh();   // השעון קודם – בלי לחכות להורדת התבנית והפרופיל
  await cloudPullProfile(); await cloudPullTemplate(); await cloudPullSettings(); renderFiles();
}
function onLogout(){
  cloud.user=null; cloudIndex=null; $("#files").hidden=true; $("#filesOff").hidden=false; ["att_name","att_tz","att_sig","att_tpl","att_school"].forEach(k=>store.set(k,null,true)); clearAllDrafts(); if(window.CK) CK.refresh();
  $("#name").value=""; $("#tz").value=""; $("#school").value=""; G.rows=[]; renderG(); showSig(); loadTpl(); showAuth(false);
}
$("#login").onclick=async()=>{ setStatus("#authStatus","מתחבר…");
  const {error}=await cloud.sb.auth.signInWithPassword({email:$("#email").value.trim(),password:$("#pass").value});
  setStatus("#authStatus",error?authErr(error):"",error?"err":""); };
$("#signup").onclick=async()=>{ setStatus("#authStatus","יוצר חשבון…");
  const {data,error}=await cloud.sb.auth.signUp({email:$("#email").value.trim(),password:$("#pass").value,options:{emailRedirectTo:location.href.split("#")[0]}});
  if(error) return setStatus("#authStatus",authErr(error),"err");
  setStatus("#authStatus",data.session?"החשבון נוצר.":"החשבון נוצר. שלחנו אליך מייל אישור, לחץ על הקישור שבו ואז היכנס.","ok"); };
$("#forgot").onclick=async()=>{ const email=$("#email").value.trim(); if(!email) return setStatus("#authStatus","כתוב קודם את המייל.","err");
  const {error}=await cloud.sb.auth.resetPasswordForEmail(email,{redirectTo:location.href.split("#")[0]});
  setStatus("#authStatus",error?authErr(error):"שלחנו מייל עם קישור לבחירת סיסמה חדשה.",error?"err":"ok"); };
$("#setPass").onclick=async()=>{ const {error}=await cloud.sb.auth.updateUser({password:$("#newPass").value});
  if(error) return setStatus("#authStatus",authErr(error),"err");
  setStatus("#authStatus","הסיסמה עודכנה.","ok"); const {data}=await cloud.sb.auth.getUser(); if(data&&data.user) onLogin(data.user); };
$("#logout").onclick=()=>cloud.sb.auth.signOut({ scope: 'local' });
$("#gLogin").onclick=async()=>{ setStatus("#authStatus","פותח את Google…");
  const {error}=await cloud.sb.auth.signInWithOAuth({provider:"google",options:{redirectTo:location.origin+location.pathname,queryParams:{prompt:"select_account"}}});
  if(error) setStatus("#authStatus",/provider is not enabled|Unsupported provider/i.test(error.message||"")?"הכניסה עם Google עוד לא הופעלה ב-Supabase.":authErr(error),"err"); };

/* profile: name, ID, signature */
async function cloudPullProfile(){
  syncState("מסנכרן…");
  const {data,error}=await cloud.sb.from(PROFILE_TABLE).select("full_name,id_number,signature").eq("user_id",cloud.user.id).maybeSingle();
  if(error){ syncState("הסנכרון נכשל"); return; }
  if(data){ store.set("att_name",data.full_name||"",true); store.set("att_tz",data.id_number||"",true); store.set("att_sig",data.signature||null,true); }
  else await cloudPushProfile();   // first login: upload what's on this device
  $("#name").value=store.get("att_name")||""; $("#tz").value=store.get("att_tz")||""; showSig(); syncState("מסונכרן");
}
async function cloudPushProfile(){
  if(!cloud.user) return; syncState("שומר…");
  const {error}=await cloud.sb.from(PROFILE_TABLE).upsert({user_id:cloud.user.id,full_name:store.get("att_name")||"",id_number:store.get("att_tz")||"",signature:store.get("att_sig")||null,updated_at:new Date().toISOString()});
  syncState(error?"השמירה בענן נכשלה":"מסונכרן");
}
window.cloudOnChange=(k,v)=>{
  if(!cloud.user) return;
  if(["att_name","att_tz","att_sig"].includes(k)){ clearTimeout(cloud.timer); cloud.timer=setTimeout(cloudPushProfile,800); }
  if(k==="att_tpl") cloudPushTemplate(v);
  if(k==="att_school"){ clearTimeout(cloud.stimer); cloud.stimer=setTimeout(cloudPushSettings,800); }
};

/* settings kept as a small file in the gefen folder (no database change needed) */
async function cloudPullSettings(){
  const {data}=await cloud.sb.storage.from(BUCKET).download(P("gefen/settings.json"));
  if(data){ try{ const j=JSON.parse(await data.text()); if(j.school!=null){ store.set("att_school",j.school,true); } }catch(e){} }
  else if(store.get("att_school")) await cloudPushSettings();
  $("#school").value=store.get("att_school")||""; renderG();
}
async function cloudPushSettings(){
  if(!cloud.user) return;
  await cloud.sb.storage.from(BUCKET).upload(P("gefen/settings.json"),new Blob([JSON.stringify({school:store.get("att_school")||""})],{type:"application/json"}),{upsert:true,contentType:"application/json"});
}
/* template */
async function cloudPullTemplate(){
  const {data}=await cloud.sb.storage.from(BUCKET).download(P("template.docx"));
  if(data){ store.set("att_tpl",bytesToB64(new Uint8Array(await data.arrayBuffer())),true); }
  else if(store.get("att_tpl")) await cloudPushTemplate(store.get("att_tpl"));
  loadTpl();
}
async function cloudPushTemplate(b64){
  if(!b64){ await cloud.sb.storage.from(BUCKET).remove([P("template.docx")]); return; }
  await cloud.sb.storage.from(BUCKET).upload(P("template.docx"),new Blob([b64ToBytes(b64)],{type:DOCX_MIME}),{upsert:true,contentType:DOCX_MIME});
}

/* files: reports/<YYYY-MM>.docx, sources/<YYYY-MM>_hours.xlsx, sources/<YYYY-MM>_clock.xlsx */
const DIR = kind => kind==="gefen" ? "gefen" : "work";   // separate cloud folders
async function cloudSaveSource(bytes,kind,isos,name){
  if(!cloud.user) return; const ym=monthOf(isos); const ext=(name.split(".").pop()||"xlsx").toLowerCase();
  const {error}=await cloud.sb.storage.from(BUCKET).upload(P(`${DIR(kind)}/sources/${ym}_${kind}.${ext}`),new Blob([bytes],{type:XLSX_MIME}),{upsert:true,contentType:XLSX_MIME});
  if(!error) renderFiles();
}
async function cloudSaveReport(blob,ym,kind){
  if(window.VER && VER.keep(kind)){ try{ await VER.keepPrev(`${DIR(kind)}/reports`, ym); }catch(e){} }   // שומרים את הגרסה הקודמת של החודש
  const {error}=await cloud.sb.storage.from(BUCKET).upload(P(`${DIR(kind)}/reports/${ym}.docx`),blob,{upsert:true,contentType:DOCX_MIME});
  // תמונת מצב של הטופס, כדי שאפשר יהיה לטעון אותו לעריכה מהענן
  try{
    const snap = kind==="gefen"
      ? {v:1,kind,month:$("#gMonth").value.trim(),school:$("#school").value.trim(),rows:G.rows}
      : {v:1,kind,month:$("#month").value.trim(),rows:S.rows,clock:S.clock,excel:S.excel,calY,calM,src:S.hrsSrc||""};
    await cloud.sb.storage.from(BUCKET).upload(P(`${DIR(kind)}/reports/${ym}.json`),new Blob([JSON.stringify(snap)],{type:"application/json"}),{upsert:true,contentType:"application/json"});
  }catch(e){}
  renderFiles(); return !error;
}
async function cloudLoadSnap(kind,m,ym){
  setStatus("#filesStatus","טוען את "+monthLabel(ym)+"…");
  const {data}=await cloud.sb.storage.from(BUCKET).download(P(m.snap));
  if(!data) return setStatus("#filesStatus","הטעינה נכשלה.","err");
  let j; try{ j=JSON.parse(await data.text()); }catch(e){ return setStatus("#filesStatus","הקובץ השמור פגום.","err"); }
  if(kind==="gefen"){
    setMode("gefen"); G.rows=j.rows||[]; G.monthAuto=false; $("#gMonth").value=j.month||monthLabel(ym);
    if(j.school){ $("#school").value=j.school; }
    renderG(); setStatus("#gStatus",`${monthLabel(ym)} נטען מהענן: ${G.rows.length} שורות. אפשר לתקן ולהפיק מחדש.`,"ok");
    $("#g2").scrollIntoView({behavior:"smooth"});
  } else {
    setMode("work"); S.clock=j.clock||[]; S.excel=j.excel||{}; S.rows=j.rows||[]; S.monthAuto=false;
    $("#month").value=j.month||monthLabel(ym);
    if(j.calY&&j.calM){ calY=j.calY; calM=j.calM; } else { calY=+ym.slice(0,4); calM=+ym.slice(5,7); }
    renderCal(); renderRows(); renderCheck(); markDone();
    setStatus("#s3status",`${monthLabel(ym)} נטען מהענן: ${S.rows.length} ימים להשלמה. אפשר לתקן ולהפיק מחדש.`,"ok");
    $("#s4").scrollIntoView({behavior:"smooth"});
  }
  setStatus("#filesStatus","","");
}
async function listDir(dir){ const {data,error}=await cloud.sb.storage.from(BUCKET).list(P(dir),{limit:1000,sortBy:{column:"name",order:"desc"}}); return error?[]:(data||[]).filter(f=>f.id); }
async function renderFiles(){
  if(!cloud.user) return;
  const [wr,ws,lr,ls,gr,gs,fm,fh,fa,fo,fc]=await Promise.all(["work/reports","work/sources","reports","sources","gefen/reports","gefen/sources","forms/maanak","forms/hofesh","forms/absence","forms/outside","forms/custom"].map(listDir));
  const work={}, gef={};
  const put=(map,ym,k,v)=>{ (map[ym]=map[ym]||{})[k]=v; };
  [[lr,"reports"],[wr,"work/reports"]].forEach(([fs,d])=>fs.forEach(f=>{ const m=f.name.match(/^(\d{4}-\d{2})\.(docx|json)$/); if(m) put(work,m[1],m[2]==="json"?"snap":"report",d+"/"+f.name); }));
  window.legacySources=[...ls.map(f=>"sources/"+f.name),...ws.map(f=>"work/sources/"+f.name),...gs.map(f=>"gefen/sources/"+f.name)];
  gr.forEach(f=>{ const m=f.name.match(/^(\d{4}-\d{2})\.(docx|json)$/); if(m) put(gef,m[1],m[2]==="json"?"snap":"report","gefen/reports/"+f.name); });
  const draw=(box,map,kind)=>{
    if(!box) return;
    const keys=Object.keys(map).sort().reverse();
    box.innerHTML = keys.length ? "" : '<div class="folder-empty">עדיין אין קבצים בתיקייה הזאת.</div>';
    keys.forEach(ym=>{ const m=map[ym]; const div=document.createElement("div"); div.className="month"; div.dataset.ym=ym;
      div.innerHTML=`<h3>${monthLabel(ym)}</h3><div class="bar"></div>`; const bar=div.querySelector(".bar");
      const add=(label,fn,cls)=>{ const b=document.createElement("button"); b.textContent=label; if(cls) b.className=cls; b.onclick=fn; bar.appendChild(b); };
      const ml=monthLabel(ym).replace(" ","_");
      if(kind==="work"){
        if(m.report) add("כרטיס נוכחות ⬇",()=>cloudDownload(m.report,`כרטיס_נוכחות_${ml}.docx`));
        if(m.snap) add("טען לעריכה",()=>cloudLoadSnap("work",m,ym),"primary");
      } else {
        if(m.report) add("דוח גפ\"ן ⬇",()=>cloudDownload(m.report,`דיווח_גפן_${ml}.docx`));
        if(m.snap) add("טען לעריכה",()=>cloudLoadSnap("gefen",m,ym),"primary");
        else if(m.gefen) add("טען לעריכה",()=>cloudLoadGefen(m,ym),"primary");
      }
      add("מחק",()=>cloudDeleteMonth(m,ym),"del");
      if(m.report&&!m.snap&&!m.gefen){ const n=document.createElement("p"); n.className="hint"; n.style.margin="6px 0 0";
        n.textContent="הדוח הזה נשמר לפני שנוספה העריכה מהענן. אחרי הפקה מחדש של החודש יופיע כאן גם \"טען לעריכה\"."; div.appendChild(n); }
      box.appendChild(div); });
  };
  draw($("#fileListWork"),work,"work"); draw($("#fileListGefen"),gef,"gefen");
  // form folders: ASCII keys named by upload time; <stamp>.docx + <stamp>.json (snapshot for "load to edit")
  const when=n=>{ const m=n.match(/^(\d{4})-(\d{2})-(\d{2})-(\d{2})-(\d{2})-(\d{2})$/); if(!m) return null;
    const d=new Date(Date.UTC(+m[1],+m[2]-1,+m[3],+m[4],+m[5],+m[6])); return {d,label:d.toLocaleString("he-IL",{dateStyle:"short",timeStyle:"short"})}; };
  const setCount=(id,n,empty)=>{ const el=document.getElementById(id); if(el) el.textContent=n?(n===1?"קובץ אחד":`${n} קבצים`):(empty||"ריק"); };
  const cntFiles=m=>Object.values(m).reduce((a,x)=>a+Object.keys(x).filter(k=>k!=="snap").length,0);
  [["maanak",fm,"#fileListForms","folderFormsCount"],["hofesh",fh,"#fileListHofesh","folderHofeshCount"],["absence",fa,"#fileListAbsence","folderAbsenceCount"],["outside",fo,"#fileListOutside","folderOutsideCount"],["custom",fc,"#fileListCustom","folderCustomCount"]].forEach(([k,files,boxSel,countId])=>{
    const box=$(boxSel); files=files||[]; const names=new Set(files.map(f=>f.name)); const ext=FORMS[k].ext||"docx", EXT=new RegExp("\\."+ext+"$","i");
    const items=files.filter(f=>EXT.test(f.name)).map(f=>{ const stamp=f.name.replace(EXT,""), w=when(stamp);
      return {k,stamp,path:"forms/"+FORMS[k].folder+"/"+f.name,hasJson:names.has(stamp+".json"),label:FORMS[k].label,when:w?w.label:f.name,t:w?+w.d:0,
        dl:FORMS[k].base+"_"+(w?w.d.toISOString().slice(0,10):stamp)+"."+ext}; }).sort((a,b)=>b.t-a.t);
    setCount(countId,items.length,"ריק – עדיין אין קבצים");
    if(!box) return;
    box.innerHTML = items.length ? "" : '<div class="folder-empty">קבצים יופיעו כאן אחרי הפקה ושמירה בענן.</div>';
    items.forEach(f=>{
      const div=document.createElement("div"); div.className="month";
      div.innerHTML=`<h3>${esc(f.label)} · ${esc(f.when)}</h3><div class="bar"></div>`; const bar=div.querySelector(".bar");
      const add=(label,fn,cls)=>{ const b=document.createElement("button"); b.type="button"; b.textContent=label; if(cls) b.className=cls; b.onclick=fn; bar.appendChild(b); };
      add("הורדה ⬇",()=>cloudDownload(f.path,f.dl));
      if(f.hasJson) add("טען לעריכה",()=>cloudLoadForm(f.k,f.stamp),"primary");
      add("מחק",()=>cloudDeleteForm(f),"del");
      box.appendChild(div); });
  });
  const lastOf=(files,re)=>(files||[]).filter(f=>re.test(f.name)).map(f=>({name:f.name,t:Date.parse(f.updated_at||f.created_at||"")||0})).sort((a,b)=>b.t-a.t)[0]||null;
  const RE=/^\d{4}-\d{2}\.docx$/i, DOCX=/\.docx$/i;
  window.lastReports={hadracha:(window.lastReports||{}).hadracha||null,rikuz:(window.lastReports||{}).rikuz||null,docs:(window.lastReports||{}).docs||null,work:lastOf([...wr,...lr],RE),gef:lastOf(gr,RE),maanak:lastOf(fm,DOCX),hofesh:lastOf(fh,DOCX),absence:lastOf(fa,DOCX),outside:lastOf(fo,/\.pdf$/i),custom:lastOf(fc,DOCX)};
  const wc=cntFiles(work), gc=cntFiles(gef);
  setCount("folderWorkCount",wc,"ריק – עדיין אין קבצים");
  setCount("folderGefenCount",gc,"ריק – עדיין אין קבצים");
  const cb=$("#cleanBar"), cbtn=$("#cleanSources"); if(cb&&cbtn){ const n=(window.legacySources||[]).length; cb.hidden=!n; cbtn.textContent="מחק קבצי מקור ישנים ("+n+")";
    cbtn.onclick=async()=>{ const list=(window.legacySources||[]).slice(); if(!list.length||!await askConfirm("למחוק מהענן "+list.length+" קבצי מקור ישנים (אקסל שהועלו בעבר)? הדוחות שהופקו לא יימחקו.")) return;
      const {error}=await cloud.sb.storage.from(BUCKET).remove(list.map(P)); setStatus("#filesStatus",error?"המחיקה נכשלה.":"קבצי המקור נמחקו. נשארו רק הדוחות.",error?"err":"ok"); renderFiles(); }; }
  cloudIndex={work,gef}; renderDash();
}
// folder open/close
document.querySelectorAll(".folder-head").forEach(btn=>{
  btn.onclick=()=>{
    const folder=btn.closest(".folder");
    const open=folder.classList.toggle("open");
    btn.setAttribute("aria-expanded", open?"true":"false");
  };
});

async function cloudLoadGefen(m,ym){
  setStatus("#filesStatus","טוען את "+monthLabel(ym)+"…");
  const {data}=await cloud.sb.storage.from(BUCKET).download(P(m.gefen));
  if(!data) return setStatus("#filesStatus","הטעינה נכשלה.","err");
  setMode("gefen"); loadGefenBytes(new Uint8Array(await data.arrayBuffer()));
  setStatus("#filesStatus",monthLabel(ym)+" נטען לדיווח הגפ\"ן. אפשר לתקן ולהפיק מחדש.","ok");
  $("#g2").scrollIntoView({behavior:"smooth"});
}
async function cloudDownload(rel,fname){
  setStatus("#filesStatus","מוריד…");
  const {data,error}=await cloud.sb.storage.from(BUCKET).download(P(rel));
  if(error||!data) return setStatus("#filesStatus","ההורדה נכשלה.","err");
  const a=document.createElement("a"); a.href=URL.createObjectURL(data); a.download=fname; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(()=>URL.revokeObjectURL(a.href),4000); setStatus("#filesStatus","");
}
async function cloudLoadMonth(m,ym){
  setStatus("#filesStatus","טוען את "+monthLabel(ym)+"…"); setMode("work");
  S.clock=[]; S.rows=[]; S.excel={};
  for(const kind of ["hours","clock"]){ if(!m[kind]) continue;
    const {data}=await cloud.sb.storage.from(BUCKET).download(P(m[kind])); if(!data) continue;
    const bytes=new Uint8Array(await data.arrayBuffer()); kind==="hours"?loadHoursBytes(bytes):loadClockBytes(bytes); }
  S.monthAuto=true; autoMonth(); renderCal(); renderRows(); renderCheck();
  setStatus("#filesStatus",monthLabel(ym)+" נטען. אפשר לתקן ולהפיק מחדש.","ok");
  $("#s2").scrollIntoView({behavior:"smooth"});
}
async function cloudDeleteMonth(m,ym){
  if(!await askConfirm(`למחוק את כל הקבצים של ${monthLabel(ym)} מהענן?`)) return;
  const paths=[m.report,m.hours,m.clock,m.gefen,m.snap].filter(Boolean).map(P);
  const {error}=await cloud.sb.storage.from(BUCKET).remove(paths);
  setStatus("#filesStatus",error?"המחיקה נכשלה.":"נמחק.",error?"err":"ok"); renderFiles();
}

/* ================= בחירת טפסים – כל משתמש בוחר באילו טפסים הוא משתמש ================= */
const MY_FORMS=[
  {k:"clock", label:"⏱ שעון נוכחות", card:"clock", folder:null},
  {k:"work", label:"✅ כרטיס נוכחות", card:"work", folder:"folderWork"},
  {k:"gefen", label:'📋 דוח גפ"ן', card:"gefen", folder:"folderGefen"},
  {k:"hadracha", label:"🧑‍🏫 תיעוד הדרכה (נספח ב')", card:"hadracha", folder:"folderHadracha"},
  {k:"rikuz", label:"🗂️ דף ריכוז הדרכות (שנתי)", card:"rikuz", folder:"folderRikuz"},
  {k:"docsign", label:"🖋️ חתימה על מסמך", card:"docsign", folder:"folderDocs"},
  {k:"stu", label:"🔒 טופסי ועדה – תלמידים (נספח 8, 6.12)", card:"stu", folder:null},
  {k:"maanak", label:"📄 בקשה למענק השתלמות", card:"maanak", folder:"folderForms"},
  {k:"hofesh", label:"🏖️ בקשת יציאה לחופש", card:"hofesh", folder:"folderHofesh"},
  {k:"absence", label:"🧾 הצהרה על היעדרות (טופס א-1)", card:"absence", folder:"folderAbsence"},
  {k:"outside", label:"💼 בקשה להיתר עבודת חוץ", card:"outside", folder:"folderOutside"},
  {k:"custom", label:"✍️ טופס בכתיבה עצמית", card:"custom", folder:"folderCustom"}];
function myForms(){ try{ const v=JSON.parse(localStorage.getItem("my_forms")||"null"); if(Array.isArray(v)) return v; }catch(e){} return []; }   // משתמש חדש: עוד לא נבחר אף טופס
function formOn(k){ return myForms().includes(k); }
function applyMyForms(){
  const on=myForms();
  $("#mfList").innerHTML=MY_FORMS.map(f=>`<label><input type="checkbox" value="${f.k}" ${on.includes(f.k)?"checked":""}> ${esc(f.label)}</label>`).join("");
  MY_FORMS.forEach(f=>{
    document.querySelectorAll(`.form-card-btn[data-open="${f.k}"]`).forEach(b=>b.hidden=!on.includes(f.k));
    if(f.folder){ const el=document.getElementById(f.folder); if(el) el.hidden=!on.includes(f.k); }
  });
  const q=$("#ckQuick"); if(q) q.hidden=!on.includes("clock");
  document.body.classList.toggle("mf-empty",!on.length);
  $("#mfEmpty").hidden=!!on.length; $("#mfNoForms").hidden=!!on.length;
  if(FORM_MODES.includes(document.body.dataset.mode) && !on.includes(document.body.dataset.mode)) setMode("dash");
  renderDash();
}
async function pushMyForms(){
  if(!cloud.user) return true;
  const {error}=await cloud.sb.storage.from(BUCKET).upload(P("settings/forms.json"),new Blob([JSON.stringify({forms:myForms()})],{type:"application/json"}),{upsert:true,contentType:"application/json"});
  return !error;
}
async function pullMyForms(){
  if(!cloud.user) return;
  try{ const {data}=await cloud.sb.storage.from(BUCKET).download(P("settings/forms.json"));
    if(data){ const j=JSON.parse(await data.text()); if(Array.isArray(j.forms)) localStorage.setItem("my_forms",JSON.stringify(j.forms)); }
    else if(localStorage.getItem("my_forms")) await pushMyForms();
  }catch(e){}
  applyMyForms();
}
$("#mfList").addEventListener("change",async()=>{
  const v=[...document.querySelectorAll("#mfList input:checked")].map(i=>i.value);
  try{ localStorage.setItem("my_forms",JSON.stringify(v)); }catch(e){}
  applyMyForms();
  const ok=await pushMyForms(); setStatus("#mfStatus",ok?"נשמר.":"נשמר במכשיר, אבל השמירה בענן נכשלה.",ok?"ok":"err");
  setTimeout(()=>setStatus("#mfStatus",""),2500);
});

loadTpl(); showSig(); renderCal(); renderRows(); renderG(); renderDash(); applyMyForms();
cloudInit();
if("serviceWorker" in navigator && location.protocol.startsWith("http")) navigator.serviceWorker.register("sw.js").catch(()=>{});
