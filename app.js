import { firebaseConfig } from "./firebase-config.js";
import { initAuth } from "./auth.js";
import { openCourse, stopPlayer } from "./player.js";
import { openTests, stopTests } from "./tests.js";
import { openDownloads } from "./downloads.js";
const $ = s => document.querySelector(s);

const h = new Date().getHours();
$("#greet").textContent = h>=5&&h<12 ? "Good Morning" : h>=12&&h<17 ? "Good Afternoon" : h>=17&&h<21 ? "Good Evening" : "Good Night";

const pages = { learning:["My Courses",""], tests:["Tests",""],
  downloads:["Downloads",""], profile:["Profile",""],
  batch:["Batch",""], courses:["Courses",""], live:["Live classes",""], notifications:["Notifications",""] };
function route(){
  const key = location.hash.slice(1).split("-")[0], p = pages[key];
  $("#profileBox").hidden = key!=="profile";
  $("#home").hidden = !!p; $("#page").hidden = !p; $("#menu").hidden = true;
  if(p){ $("#page h2").textContent=p[0]; $("#page p").textContent=p[1]; }
  show(key);
  document.querySelectorAll("nav a").forEach(a=>a.toggleAttribute("aria-current", a.hash==="#"+(p?key:"home")));
}
addEventListener("hashchange",route);
$("#bell").onclick = () => location.hash="notifications";
$("#me").onclick = () => { $("#menu").hidden=!$("#menu").hidden; $("#me").setAttribute("aria-expanded",!$("#menu").hidden); };

let F, db, user, pay, batches=[], mine=[], payments=[], banners=[], notes={}, live={};
const el=(tag,text,parent,cls)=>{ const e=document.createElement(tag); if(text!=null) e.textContent=text; if(cls) e.className=cls; parent?.append(e); return e; };
const pic=(src,parent)=>{ if(src){ const i=el("img",null,parent); i.src=src; i.alt=""; } };
const active=id=>mine.some(e=>e.batchId===id&&e.status==="active"&&e.expiresAt.toMillis()>Date.now());
function show(key){
  const box=$("#content"), id=decodeURIComponent(location.hash.slice(7));
  if(key==="batch" && box.dataset.id===id && box.contains(document.activeElement) && document.activeElement.tagName==="INPUT") return;
  if(key==="batch" && box.dataset.playing===id && (active(id)||box.dataset.demo)) return;
  const ids=mine.filter(e=>active(e.batchId)).map(e=>e.batchId), kind=location.hash.split("-")[1]||"", mark="t"+kind+ids.join();
  if(key==="tests" && box.dataset.tests && (box.dataset.tests===mark || box.querySelector(".clock"))) return;
  const dmark="d"+ids.join()+"|"+batches.length;
  if(key==="downloads" && box.dataset.downloads && (box.dataset.downloads===dmark || box.querySelector(".reader"))) return;
  stopTests(); box.dataset.tests=""; box.dataset.downloads=""; stopPlayer(); box.dataset.playing=""; box.dataset.demo="";
  const typed=box.dataset.id===id ? box.querySelector("input[maxlength='12']")?.value : "";
  box.replaceChildren(); box.dataset.id=key==="batch"?id:"";
  const news=Object.values(notes).flat().sort((a,b)=>(b.createdAt?.seconds||0)-(a.createdAt?.seconds||0));
  const newest=news[0]?.createdAt?.seconds||0;
  if(key==="notifications") localStorage.setItem("seen",newest);
  $("#bell").classList.toggle("new",newest>+(localStorage.getItem("seen")||0));
  if(key==="notifications"){
    if(!news.length) el("p","No notifications yet.",box);
    news.forEach(n=>{ const c=el("div",null,box,"card"); el("strong",n.title,c); el("p",n.message,c); el("small",n.createdAt?.toDate?.().toLocaleString("en-IN")||"",c); });
  }
  if(key==="tests" && user){ box.dataset.tests=mark; openTests(box,ids,{F,db,user},kind); }
  if(key==="downloads" && user){ box.dataset.downloads=dmark; openDownloads(box,batches,ids,{F,db,user}); }
  featured();
  if(key==="courses"){
    const list=batches.filter(b=>kind==="paid"?b.access==="paid":kind==="free"?b.access!=="paid":true);
    if(kind==="demo") el("p","Open a batch and tap “Watch free demo”.",box);
    if(!list.length) el("p","No batches here yet.",box); list.forEach(b=>batchCard(b,box));
  }
  if(key==="learning"||key==="live"){
    const now=Date.now(), when=c=>c.start.toMillis(), over=c=>now>when(c)+c.minutes*60000;
    const all=Object.values(live).flat(), next=all.filter(c=>!over(c)).sort((a,b)=>when(a)-when(b)), past=all.filter(c=>over(c)&&c.recording).sort((a,b)=>when(b)-when(a));
    const safe=u=>/^https:\/\//.test(u||"");
    if(next.length||past.length) el("h3","Live classes",box); else if(key==="live") el("p","No live class is scheduled.",box);
    [...next,...past].forEach(c=>{ const d=el("div",null,box,"card"), m=Math.ceil((when(c)-now)/60000); el("strong",c.title,d);
      el("div",new Date(when(c)).toLocaleString("en-IN",{dateStyle:"medium",timeStyle:"short"}),d);
      el("div",over(c)?"Recording":m<=0?"🔴 Class time now":`Starts in ${m>1440?Math.floor(m/1440)+" days":m>60?Math.floor(m/60)+" h "+m%60+" min":m+" min"}`,d);
      const url=over(c)?c.recording:m<=10?c.link:""; if(safe(url)){ const a=el("a",over(c)?"Watch recording":"Join class",d,"btn"); a.href=url; a.target="_blank"; a.rel="noopener"; }
      else if(!over(c)) el("small","The join button appears 10 minutes before class.",d); });
  }
  if(key==="learning"){
    el("h3","My batches",box);
    const list=batches.filter(b=>mine.some(e=>e.batchId===b.id));
    if(!list.length) el("p","You have not joined a batch yet. Open a batch from Home.",box);
    list.forEach(b=>{ const a=el("a",null,box,"card"); a.href="#batch-"+b.id; pic(b.thumbnail,a); el("h3",b.name,a); el("span",active(b.id)?"Enrolled":"Access paused or expired",a); });
    payments.filter(p=>p.status!=="approved").forEach(p=>{ const a=el("a",`${p.batchName}: payment ${p.status}`,box,"card"); a.href="#batch-"+p.batchId; });
  }
  if(key!=="batch") return;
  const b=batches.find(x=>x.id===id); if(!b){ el("p","This batch is not available.",box); return; }
  const c=el("div",null,box,"card"); pic(b.thumbnail,c); el("h3",b.name,c); el("p",b.description,c);
  el("p",`${b.category} · ${b.access==="paid"?"₹"+b.price:"Free"} · ${b.validityDays} days`,c);
  if(active(id)){ box.replaceChildren(); box.dataset.playing=id; openCourse(box,b,{F,db,user}); return; }
  if(mine.some(e=>e.batchId===id)){ el("p","Your access is paused or expired. Please contact the institute.",c); return; }
  el("button","Watch free demo",c,"btn").onclick=()=>{ box.replaceChildren(); box.dataset.playing=id; box.dataset.demo="1"; openCourse(box,b,{F,db,user},true); };
  const eid=user.uid+"_"+id;
  if(b.access!=="paid"){ const btn=el("button","Join free batch",c,"btn");
    btn.onclick=()=>F.setDoc(F.doc(db,"enrollments",eid),{uid:user.uid,batchId:id,status:"active",expiresAt:F.Timestamp.fromMillis(Date.now()+b.validityDays*864e5)}).catch(x=>alert("Could not join: "+x.message));
    return; }
  const p=payments.find(x=>x.batchId===id);
  if(p?.status==="pending"){ el("p",`⏳ Reference ${p.utr} submitted. Waiting for approval.`,c); return; }
  if(p?.status==="approved"){ el("p","Payment approved. Access is being set up.",c); return; }
  if(p) el("p","Your last payment was not approved. Check the reference number and submit again.",c);
  if(!pay?.upiId){ el("p","Payment is not set up yet. Please try later.",c); return; }
  const link=`upi://pay?pa=${encodeURIComponent(pay.upiId)}&pn=${encodeURIComponent(pay.payee)}&am=${b.price}&cu=INR&tn=${encodeURIComponent(b.name.slice(0,40))}`;
  if(window.QRCode) new QRCode(el("div",null,c,"qr"),{text:link,width:200,height:200});
  el("p",`Pay ₹${b.price} to ${pay.upiId} (${pay.payee})`,c);
  const a=el("a","Open UPI app",c,"btn"); a.href=link;
  const input=el("input",null,el("label","After paying, enter the 12-digit UPI reference number (UTR)",c)); input.inputMode="numeric"; input.maxLength=12; input.value=typed||"";
  const btn=el("button","Submit for approval",c,"btn");
  btn.onclick=async()=>{
    if(!/^\d{12}$/.test(input.value)) return alert("Enter the 12-digit reference number.");
    btn.disabled=true;
    try{ await F.setDoc(F.doc(db,"payments",eid),{uid:user.uid,batchId:id,batchName:b.name,name:user.displayName||"Student",email:user.email,amount:b.price,utr:input.value,status:"pending",createdAt:F.serverTimestamp()}); input.blur(); route(); }
    catch(x){ btn.disabled=false; alert("Could not submit: "+x.message); }
  };
}
function batchCard(b,parent){
  const a=el("a",null,parent,"card"); a.href="#batch-"+b.id; pic(b.thumbnail,a); el("h3",b.name,a);
  const row=el("div",null,a,"price");
  el("b",b.access==="paid"?"₹"+b.price:"Free",row);
  if(b.access==="paid" && b.mrp>b.price){ el("s","₹"+b.mrp,row); el("span",Math.round((1-b.price/b.mrp)*100)+"% off",row,"off"); }
  el("small","Validity: "+b.validityDays+" days",a); el("span",active(b.id)?"Continue learning":"View batch",a,"btn");
}
function featured(){ const f=$("#featured"); f.replaceChildren(); batches.forEach(b=>batchCard(b,f)); }
const slides=()=>render(banners.length?banners:batches.map(b=>({title:b.name,subtitle:b.access==="paid"?"₹"+b.price:"Free",imageUrl:b.thumbnail,batchId:b.id})));
route();
setInterval(()=>{ if(["#learning","#live"].includes(location.hash)) route(); },30000);

const track=$("#track"), dots=$("#dots"); let index=0, pausedUntil=0;
function render(banners){
  track.replaceChildren(); dots.replaceChildren(); index=0;
  const list = banners.length ? banners : [{title:"ANIRBAN ROY AR",subtitle:"New batches will be announced here."}];
  list.forEach((b,i)=>{
    const a=document.createElement("a"); a.className="slide"+(b.imageUrl?"":" fallback");
    if(b.batchId) a.href="#batch-"+encodeURIComponent(b.batchId);
    if(b.imageUrl){ const img=new Image(); img.src=b.imageUrl; img.alt=b.title||"Batch banner"; img.loading=i?"lazy":"eager"; a.append(img); }
    for(const [tag,t] of [["strong",b.title],["span",b.subtitle]]){ const e=document.createElement(tag); e.textContent=t||""; a.append(e); }
    track.append(a);
    if(list.length>1){ const d=document.createElement("button"); d.ariaLabel="Banner "+(i+1); d.onclick=()=>{pausedUntil=Date.now()+8000;go(i)}; dots.append(d); }
  });
  mark();
}
const go = i => track.scrollTo({left:i*track.clientWidth,behavior:"smooth"});
const mark = () => [...dots.children].forEach((d,i)=>d.classList.toggle("on",i===index));
track.onscroll = () => { index=Math.round(track.scrollLeft/track.clientWidth); mark(); };
for(const ev of ["pointerdown","touchstart","touchmove","wheel","focusin","mouseover"]) track.addEventListener(ev,()=>pausedUntil=Date.now()+8000,{passive:true});
const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
setInterval(()=>{ const n=track.children.length; if(!still && n>1 && Date.now()>pausedUntil && !document.hidden) go((index+1)%n); },4000);
render([]);

const millis = v => v?.toMillis ? v.toMillis() : v ? Date.parse(v) : null;
if(firebaseConfig.projectId) (async()=>{
  const v="https://www.gstatic.com/firebasejs/10.12.2/firebase-";
  const { initializeApp } = await import(v+"app.js");
  const fs = await import(v+"firestore.js"), au = await import(v+"auth.js");
  const app = initializeApp(firebaseConfig);
  initAuth(app, au, fs);
  F=fs; db=fs.getFirestore(app);
  const docs=sn=>sn.docs.map(d=>({id:d.id,...d.data()})), err=e=>console.error(e);
  let stops=[];
  au.onAuthStateChanged(au.getAuth(app), u=>{
    stops.forEach(f=>f()); stops=[]; stopPlayer(); stopTests(); $("#content").dataset.playing=""; $("#content").dataset.tests=""; user=u; if(!u) return;
    const on=(q,fn)=>stops.push(fs.onSnapshot(q,sn=>{ fn(sn); route(); },err));
    const q=(n,field,val)=>fs.query(fs.collection(db,n),fs.where(field,"==",val));
    on(q("batches","published",true),sn=>{ batches=docs(sn); slides(); });
    notes={}; live={}; $("#content").dataset.downloads=""; const heard=new Set();
    const listen=bid=>{ if(heard.has(bid)) return; heard.add(bid);
      stops.push(fs.onSnapshot(fs.query(fs.collection(db,"announcements"),fs.where("published","==",true),fs.where("batchId","==",bid)),sn=>{ notes[bid]=docs(sn); route(); },err));
      stops.push(fs.onSnapshot(fs.query(fs.collection(db,"liveClasses"),fs.where("published","==",true),fs.where("batchId","==",bid)),sn=>{ live[bid]=docs(sn); route(); },err)); };
    listen("");
    on(q("enrollments","uid",u.uid),sn=>{ mine=docs(sn); mine.filter(e=>active(e.batchId)).forEach(e=>listen(e.batchId)); });
    on(q("payments","uid",u.uid),sn=>payments=docs(sn));
    on(fs.doc(db,"settings","payment"),sn=>pay=sn.data());
    on(q("banners","published",true),sn=>{ const now=Date.now();
      banners=docs(sn).filter(b=>(!millis(b.startAt)||millis(b.startAt)<=now)&&(!millis(b.endAt)||millis(b.endAt)>now)).sort((a,b)=>(a.order??0)-(b.order??0)); slides(); });
  });
})().catch(e=>{ console.error(e); initAuth(null); });
else initAuth(null);
