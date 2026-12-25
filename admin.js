import { firebaseConfig } from "./firebase-config.js";
const v="https://www.gstatic.com/firebasejs/10.12.2/firebase-";
const { initializeApp } = await import(v+"app.js");
const au = await import(v+"auth.js"), fs = await import(v+"firestore.js");
const app = initializeApp(firebaseConfig), db = fs.getFirestore(app);
const $ = s => document.querySelector(s), form = $("#bform"), out = form.querySelector("output");
let batches=[], students=[], enrolls=[];

const el = (tag, text, parent, cls) => { const e=document.createElement(tag); if(text!=null) e.textContent=text; if(cls) e.className=cls; parent?.append(e); return e; };
const run = async fn => { try { await fn(); } catch(x){ console.error(x); alert("Could not save: "+x.message); } };
const button = (text, parent, fn) => { const b=el("button",text,parent); b.type="button"; b.onclick=()=>run(fn); };

function route(){
  const key=location.hash.slice(1)||"overview";
  document.querySelectorAll("main section").forEach(s=>s.hidden=s.id!==key);
  document.querySelectorAll("aside a").forEach(a=>a.toggleAttribute("aria-current",a.hash==="#"+key));
}
addEventListener("hashchange",route); route();

function draw(){
  const stats=$("#stats"); stats.replaceChildren();
  for(const [n,t] of [[students.length,"Registered accounts"],[batches.filter(b=>b.published).length,"Published batches"],["—","Videos (Phase 5)"],["—","Mock tests (Phase 6)"],["—","PDFs (Phase 7)"]]){
    const c=el("div",null,stats,"card"); el("strong",n,c); el("span",t,c); }
  const recent=$("#recent"); recent.replaceChildren();
  [...students].sort((a,b)=>(b.termsAcceptedAt?.seconds||0)-(a.termsAcceptedAt?.seconds||0)).slice(0,5).forEach(s=>el("div",s.name+" · "+s.email,recent,"card"));

  const bl=$("#blist"); bl.replaceChildren();
  if(!batches.length) el("p","No batches yet. Create your first one above.",bl);
  batches.forEach(b=>{
    const c=el("div",null,bl,"card"); if(b.thumbnail){ const i=el("img",null,c); i.src=b.thumbnail; i.alt=b.name; }
    el("strong",b.name,c);
    el("div",`${b.category} · ${b.access==="paid"?"₹"+b.price:"Free"} · ${b.validityDays} days · ${b.published?"Published":"Draft"} · ${enrolls.filter(e=>e.batchId===b.id&&e.status==="active").length} enrolled`,c);
    button("Edit",c,()=>{ for(const k of ["id","name","description","category","access","price","validityDays"]) form.elements[k].value=b[k];
      form.elements.published.checked=b.published; $("#ftitle").textContent="Edit: "+b.name; form.scrollIntoView(); });
    button(b.published?"Unpublish":"Publish",c,()=>fs.updateDoc(fs.doc(db,"batches",b.id),{published:!b.published}));
    button("Delete",c,async()=>{ if(!confirm(`Delete "${b.name}" and its enrollments? This cannot be undone.`)) return;
      for(const e of enrolls.filter(e=>e.batchId===b.id)) await fs.deleteDoc(fs.doc(db,"enrollments",e.id));
      await fs.deleteDoc(fs.doc(db,"batches",b.id)); });
  });
  drawStudents();
}
function drawStudents(){
  const list=$("#slist"), q=$("#q").value.toLowerCase(); list.replaceChildren();
  students.filter(s=>`${s.name} ${s.email} ${s.mobile}`.toLowerCase().includes(q)).forEach(s=>{
    const c=el("details",null,list,"card"); c.dataset.id=s.id; el("summary",`${s.name} · ${s.mobile} · ${s.email}`,c);
    if(!batches.length) el("p","Create a batch first.",c);
    batches.forEach(b=>{
      const id=s.id+"_"+b.id, e=enrolls.find(x=>x.id===id), on=e?.status==="active";
      const row=el("div",`${b.name}: ${on?"enrolled":e?"paused":"not enrolled"} `,c);
      button(on?"Pause access":"Give access",row,()=>fs.setDoc(fs.doc(db,"enrollments",id),{uid:s.id,batchId:b.id,status:on?"paused":"active",
        expiresAt: e?.expiresAt && e.expiresAt.toMillis()>Date.now() ? e.expiresAt : fs.Timestamp.fromMillis(Date.now()+b.validityDays*864e5)}));
    });
  });
}
$("#q").oninput=drawStudents;

async function shrink(file){
  const src=URL.createObjectURL(file), img=new Image(); img.src=src;
  try { await img.decode(); }
  catch { throw Error(`This image cannot be read (${file.name}, ${file.type||"unknown type"}, ${Math.round(file.size/1024)} KB). Try a screenshot of it, or save without an image.`); }
  finally { setTimeout(()=>URL.revokeObjectURL(src),1000); }
  const k=Math.min(1,640/img.width), c=document.createElement("canvas");
  c.width=img.width*k; c.height=img.height*k; c.getContext("2d").drawImage(img,0,0,c.width,c.height);
  const url=c.toDataURL("image/jpeg",.7); if(url.length>400000) throw Error("Choose a smaller image."); return url;
}
const clear=()=>{ form.reset(); form.elements.id.value=""; $("#ftitle").textContent="New batch"; };
$("#cancel").onclick=()=>{ clear(); out.textContent=""; };
form.onsubmit=e=>{ e.preventDefault(); run(async()=>{
  const f=form.elements, paid=f.access.value==="paid";
  if(paid && !(+f.price.value>0)) throw Error("Enter a price for a paid batch.");
  const data={ name:f.namedItem("name").value.trim(), description:f.description.value.trim(), category:f.category.value, access:f.access.value,
    price:paid?+f.price.value:0, validityDays:+f.validityDays.value, published:f.published.checked, updatedAt:fs.serverTimestamp() };
  if(f.file.files[0]) data.thumbnail=await shrink(f.file.files[0]);
  out.textContent="Saving…";
  if(f.id.value) await fs.updateDoc(fs.doc(db,"batches",f.id.value),data);
  else await fs.addDoc(fs.collection(db,"batches"),{...data,createdAt:fs.serverTimestamp()});
  clear(); out.textContent="Saved.";
}); };

let stops=[];
au.onAuthStateChanged(au.getAuth(app), async u=>{
  stops.forEach(s=>s()); stops=[]; $("#app").hidden=true; const gate=$("#gate"); gate.hidden=false;
  const deny=text=>{ gate.textContent=text+" "; const a=el("a","Go to the student page",gate); a.href="index.html"; };
  if(!u) return deny("Please log in with your admin account first.");
  try{ if(!(await fs.getDoc(fs.doc(db,"admins",u.uid))).exists()) return deny("This account is not an administrator."); }
  catch(x){ console.error(x); return deny("Could not check access."); }
  gate.hidden=true; $("#app").hidden=false;
  const watch=(name,set)=>stops.push(fs.onSnapshot(fs.collection(db,name),s=>{ set(s.docs.map(d=>({id:d.id,...d.data()}))); draw(); },
    x=>{ console.error(x); alert("Could not load "+name+". Publish the new firestore.rules."); }));
  watch("batches",d=>batches=d); watch("users",d=>students=d); watch("enrollments",d=>enrolls=d);
});
