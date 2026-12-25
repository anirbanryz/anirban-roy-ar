import { firebaseConfig } from "./firebase-config.js";
const $ = s => document.querySelector(s);

const h = new Date().getHours();
$("#greet").textContent = h>=5&&h<12 ? "Good Morning" : h>=12&&h<17 ? "Good Afternoon" : h>=17&&h<21 ? "Good Evening" : "Good Night";

const pages = { learning:["My Learning","Your enrolled batches will appear here."], tests:["Tests","Published tests will appear here."],
  downloads:["Downloads","Your study materials will appear here."], profile:["Profile","Sign-in and profile editing come next."],
  batch:["Batch","Batch details are not available yet."], notifications:["Notifications","No notifications yet."] };
function route(){
  const key = location.hash.slice(1).split("-")[0], p = pages[key];
  $("#home").hidden = !!p; $("#page").hidden = !p; $("#menu").hidden = true;
  if(p){ $("#page h2").textContent=p[0]; $("#page p").textContent=p[1]; }
  document.querySelectorAll("nav a").forEach(a=>a.toggleAttribute("aria-current", a.hash==="#"+(p?key:"home")));
}
addEventListener("hashchange",route); route();
$("#bell").onclick = () => location.hash="notifications";
$("#me").onclick = () => { $("#menu").hidden=!$("#menu").hidden; $("#me").setAttribute("aria-expanded",!$("#menu").hidden); };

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
  au.onAuthStateChanged(au.getAuth(app), u => { const n=u?.displayName||"Student"; $("#name").textContent=n; $("#me").textContent=n[0].toUpperCase(); });
  fs.onSnapshot(fs.query(fs.collection(fs.getFirestore(app),"banners"), fs.where("published","==",true)), snap => {
    const now=Date.now();
    render(snap.docs.map(d=>d.data())
      .filter(b=>(!millis(b.startAt)||millis(b.startAt)<=now)&&(!millis(b.endAt)||millis(b.endAt)>now))
      .sort((a,b)=>(a.order??0)-(b.order??0)));
  }, e=>console.error("Banners could not load",e));
})().catch(e=>console.error(e));
