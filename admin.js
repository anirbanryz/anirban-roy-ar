import { firebaseConfig } from "./firebase-config.js";
const v="https://www.gstatic.com/firebasejs/10.12.2/firebase-";
const { initializeApp } = await import(v+"app.js");
const au = await import(v+"auth.js"), fs = await import(v+"firestore.js");
const app = initializeApp(firebaseConfig), db = fs.getFirestore(app);
const $ = s => document.querySelector(s), form = $("#bform"), out = form.querySelector("output");
let batches=[], students=[], enrolls=[], banners=[], payments=[], lectures=[], notices=[], tests=[], attempts=[], pdfs=[], classes=[];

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
  for(const [n,t] of [[students.length,"Registered accounts"],[batches.filter(b=>b.published).length,"Published batches"],[lectures.length,"Video lectures"],[tests.length,"Mock tests"],["—","PDFs (Phase 7)"]]){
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
      form.elements.mrp.value=b.mrp||0;
      form.elements.published.checked=b.published; $("#ftitle").textContent="Edit: "+b.name; form.scrollIntoView(); });
    button(b.published?"Unpublish":"Publish",c,()=>fs.updateDoc(fs.doc(db,"batches",b.id),{published:!b.published}));
    button("Delete",c,async()=>{ if(!confirm(`Delete "${b.name}" and its enrollments? This cannot be undone.`)) return;
      for(const e of enrolls.filter(e=>e.batchId===b.id)) await fs.deleteDoc(fs.doc(db,"enrollments",e.id));
      await fs.deleteDoc(fs.doc(db,"batches",b.id)); });
  });
  drawStudents(); drawMore();
}
const nf=$("#nform"), sf=$("#sform");
function drawLectures(){
  const sel=lf.elements.batchId, keep=sel.value; sel.replaceChildren(); batches.forEach(b=>{ el("option",b.name,sel).value=b.id; }); if(keep) sel.value=keep;
  const list=$("#llist"); list.replaceChildren();
  [...lectures].sort((a,b)=>a.batchId.localeCompare(b.batchId)||a.subject.localeCompare(b.subject)||a.chapter.localeCompare(b.chapter)||a.order-b.order).forEach(l=>{
    const c=el("div",null,list,"card"); el("strong",l.title,c);
    el("div",`${batches.find(b=>b.id===l.batchId)?.name||"Deleted batch"} · ${l.subject} · ${l.chapter} · #${l.order} · ${l.published?"Published":"Draft"}`,c);
    const a=el("a","Preview video ",c); a.href=l.url; a.target="_blank"; a.rel="noopener";
    button("Edit",c,()=>{ for(const k of ["id","batchId","subject","chapter","title","description","url","order"]) lf.elements.namedItem(k).value=l[k]; lf.elements.published.checked=l.published; lf.elements.namedItem("demo").checked=!!l.demo; lf.scrollIntoView(); });
    button(l.published?"Unpublish":"Publish",c,()=>fs.updateDoc(fs.doc(db,"lectures",l.id),{published:!l.published}));
    button("Delete",c,async()=>{ if(confirm("Delete this lecture?")) await fs.deleteDoc(fs.doc(db,"lectures",l.id)); });
  });
}
const lf=$("#lform");
lf.onreset=()=>lf.elements.namedItem("id").value="";
lf.onsubmit=e=>{ e.preventDefault(); run(async()=>{ const v=k=>lf.elements.namedItem(k).value.trim(), id=v("id");
  const data={batchId:v("batchId"),subject:v("subject"),chapter:v("chapter"),title:v("title"),description:v("description"),url:v("url"),demo:lf.elements.namedItem("demo").checked,order:+v("order"),published:lf.elements.published.checked};
  if(id) await fs.updateDoc(fs.doc(db,"lectures",id),data); else await fs.addDoc(fs.collection(db,"lectures"),data);
  lf.elements.namedItem("title").value=""; lf.elements.namedItem("url").value=""; lf.elements.namedItem("id").value=""; lf.elements.order.value=data.order+1; alert("Lecture saved."); }); };
const af=$("#aform");
af.onsubmit=e=>{ e.preventDefault(); run(async()=>{ const v=k=>af.elements.namedItem(k).value.trim();
  await fs.addDoc(fs.collection(db,"announcements"),{batchId:v("batchId"),title:v("title"),message:v("message"),published:true,createdAt:fs.serverTimestamp()});
  af.reset(); alert("Notification sent."); }); };
function drawNotices(){
  const sel=af.elements.batchId, keep=sel.value; sel.replaceChildren(); el("option","All students",sel).value=""; batches.forEach(b=>{ el("option",b.name,sel).value=b.id; }); sel.value=keep;
  const list=$("#alist"); list.replaceChildren();
  [...notices].sort((a,b)=>(b.createdAt?.seconds||0)-(a.createdAt?.seconds||0)).forEach(n=>{ const c=el("div",null,list,"card"); el("strong",n.title,c); el("div",n.message,c);
    el("small",n.batchId?batches.find(b=>b.id===n.batchId)?.name||"Deleted batch":"All students",c); el("br",null,c);
    button("Delete",c,async()=>{ if(confirm("Delete this notification?")) await fs.deleteDoc(fs.doc(db,"announcements",n.id)); }); });
}
const tf=$("#tform"), field=k=>tf.elements.namedItem(k);
function parse(text){
  return text.replace(/\r/g,"").trim().split(/\n\s*\n/).map((block,n)=>{
    const q={text:[],options:[],answer:-1,exp:""};
    for(const line of block.split("\n").map(x=>x.trim()).filter(Boolean)){ let m;
      if(m=line.match(/^([A-D])[).]\s*(.+)/i)) q.options.push(m[2]);
      else if(m=line.match(/^Ans\s*:\s*([A-D])/i)) q.answer="ABCD".indexOf(m[1].toUpperCase());
      else if(m=line.match(/^Exp\s*:\s*(.*)/i)) q.exp=m[1];
      else q.text.push(line); }
    if(!q.text.length||q.options.length!==4||q.answer<0) throw Error(`Question ${n+1} needs the question, options A to D and an "Ans:" line.`);
    return {...q,text:q.text.join("\n")};
  });
}
tf.onreset=()=>field("id").value="";
tf.onsubmit=e=>{ e.preventDefault(); run(async()=>{ const v=k=>field(k).value.trim(), qs=parse(v("text"));
  const id=v("id"), ref=id?fs.doc(db,"tests",id):fs.doc(fs.collection(db,"tests")), w=fs.writeBatch(db);
  if(attempts.some(a=>a.testId===id) && !confirm("Students have already attempted this test. Changing questions changes their results. Continue?")) return;
  w.set(ref,{batchId:v("batchId"),title:v("title"),instructions:v("instructions"),minutes:+v("minutes"),marks:+v("marks"),negative:+v("negative"),count:qs.length,published:field("published").checked});
  w.set(fs.doc(db,"testQuestions",ref.id),{list:qs.map(q=>({text:q.text,options:q.options}))});
  w.set(fs.doc(db,"testKeys",ref.id),{answers:qs.map(q=>q.answer),explanations:qs.map(q=>q.exp)});
  await w.commit(); tf.reset(); alert(`Test saved with ${qs.length} questions.`); }); };
const load=async id=>[(await fs.getDoc(fs.doc(db,"testQuestions",id))).data().list,(await fs.getDoc(fs.doc(db,"testKeys",id))).data()];
function drawTests(){
  const sel=field("batchId"), keep=sel.value; sel.replaceChildren(); el("option","Everyone (free)",sel).value=""; batches.forEach(b=>{ el("option",b.name,sel).value=b.id; }); sel.value=keep;
  const list=$("#tlist"); list.replaceChildren();
  tests.forEach(t=>{ const c=el("div",null,list,"card"), tries=attempts.filter(a=>a.testId===t.id&&a.status==="submitted"); el("strong",t.title,c);
    el("div",`${t.count} questions · ${t.minutes} min · ${t.published?"Published":"Draft"} · ${tries.length} submitted`,c);
    button("Edit",c,async()=>{ const [qs,k]=await load(t.id); for(const n of ["id","batchId","title","instructions","minutes","marks","negative"]) field(n).value=t[n]; field("published").checked=t.published;
      field("text").value=qs.map((q,i)=>[q.text,...q.options.map((o,x)=>"ABCD"[x]+") "+o),"Ans: "+"ABCD"[k.answers[i]],k.explanations[i]?"Exp: "+k.explanations[i]:""].filter(Boolean).join("\n")).join("\n\n"); tf.scrollIntoView(); });
    button(t.published?"Unpublish":"Publish",c,()=>fs.updateDoc(fs.doc(db,"tests",t.id),{published:!t.published}));
    button("Results",c,async()=>{ const [,k]=await load(t.id); tries.forEach(a=>{ let s=0; k.answers.forEach((x,i)=>{ if(a.answers[i]!=null) s+=a.answers[i]===x?t.marks:-t.negative; }); el("div",`${a.name}: ${+s.toFixed(2)} / ${t.count*t.marks}`,c); }); });
    button("Delete",c,async()=>{ if(!confirm("Delete this test and its attempts?")) return; for(const a of attempts.filter(a=>a.testId===t.id)) await fs.deleteDoc(fs.doc(db,"attempts",a.id));
      for(const n of ["testKeys","testQuestions","tests"]) await fs.deleteDoc(fs.doc(db,n,t.id)); });
  });
}
const pf=$("#pform"), P=k=>pf.elements.namedItem(k);
pf.onreset=()=>P("id").value="";
const dropChunks=async(id,from,to)=>{ for(let i=from;i<to;i++) await fs.deleteDoc(fs.doc(db,"notes",id,"chunks",String(i))); };
pf.onsubmit=e=>{ e.preventDefault(); run(async()=>{ const id=P("id").value, old=pdfs.find(x=>x.id===id), file=P("file").files[0], l=lectures.find(x=>x.id===P("lectureId").value), msg=pf.querySelector("output");
  if(!l) throw Error("Choose a lecture."); if(!old&&!file) throw Error("Choose a PDF file."); if(file&&(file.size>5e6||file.type!=="application/pdf")) throw Error("Choose a PDF of 5 MB or less.");
  const emails=P("emails").value.toLowerCase().split(",").map(x=>x.trim()).filter(Boolean), found=students.filter(s=>emails.includes((s.email||"").toLowerCase()));
  if(found.length!==emails.length) throw Error("Some emails do not match a registered student.");
  const ref=id?fs.doc(db,"notes",id):fs.doc(fs.collection(db,"notes")), size=700000;
  const data={batchId:l.batchId,subject:l.subject,chapter:l.chapter,lectureId:P("whole").checked?"":l.id,title:P("title").value.trim(),access:P("access").value,uids:found.map(s=>s.id),order:+P("order").value,
    watermark:P("watermark").checked,download:P("download").checked,published:P("published").checked,chunks:file?Math.ceil(file.size/size):old.chunks};
  msg.textContent="Uploading…";
  await fs.setDoc(ref,{...data,published:false});
  if(file){ const all=new Uint8Array(await file.arrayBuffer());
    for(let i=0;i<data.chunks;i++){ await fs.setDoc(fs.doc(db,"notes",ref.id,"chunks",String(i)),{data:fs.Bytes.fromUint8Array(all.slice(i*size,(i+1)*size))}); msg.textContent=`Uploading ${Math.round((i+1)/data.chunks*100)}%`; }
    if(old) await dropChunks(ref.id,data.chunks,old.chunks); }
  await fs.setDoc(ref,data); pf.reset(); msg.textContent="Saved."; }); };
function drawPdfs(){
  const sel=P("lectureId"), keep=sel.value; sel.replaceChildren(); lectures.forEach(l=>{ el("option",`${batches.find(b=>b.id===l.batchId)?.name||"?"} → ${l.subject} → ${l.chapter} → ${l.title}`,sel).value=l.id; }); if(keep) sel.value=keep;
  const list=$("#plist2"); list.replaceChildren();
  [...pdfs].sort((a,b)=>a.chapter.localeCompare(b.chapter)||a.order-b.order).forEach(n=>{ const c=el("div",null,list,"card"); el("strong",n.title,c); el("div",`${n.subject} · ${n.chapter} · ${n.access} · ${n.published?"Published":"Draft"}`,c);
    button("Edit / replace",c,()=>{ P("id").value=n.id; for(const k of ["title","access","order"]) P(k).value=n[k]; for(const k of ["watermark","download","published"]) P(k).checked=n[k];
      P("whole").checked=!n.lectureId; sel.value=n.lectureId||lectures.find(l=>l.batchId===n.batchId&&l.chapter===n.chapter)?.id||""; P("emails").value=students.filter(s=>n.uids.includes(s.id)).map(s=>s.email).join(", "); pf.scrollIntoView(); });
    button(n.published?"Unpublish":"Publish",c,()=>fs.updateDoc(fs.doc(db,"notes",n.id),{published:!n.published}));
    button("Delete",c,async()=>{ if(!confirm("Delete this PDF?")) return; await dropChunks(n.id,0,n.chunks); await fs.deleteDoc(fs.doc(db,"notes",n.id)); }); });
}
const cf=$("#cform"), C=k=>cf.elements.namedItem(k);
cf.onreset=()=>C("id").value="";
cf.onsubmit=e=>{ e.preventDefault(); run(async()=>{ const v=k=>C(k).value.trim(), id=v("id");
  const data={batchId:v("batchId"),title:v("title"),start:fs.Timestamp.fromMillis(new Date(v("start")).getTime()),minutes:+v("minutes"),link:v("link"),recording:v("recording"),published:C("published").checked};
  if(id) await fs.updateDoc(fs.doc(db,"liveClasses",id),data); else await fs.addDoc(fs.collection(db,"liveClasses"),data);
  cf.reset(); alert("Class saved."); }); };
const local=ms=>new Date(ms-new Date(ms).getTimezoneOffset()*60000).toISOString().slice(0,16);
function drawClasses(){
  const sel=C("batchId"), keep=sel.value; sel.replaceChildren(); el("option","All students",sel).value=""; batches.forEach(b=>{ el("option",b.name,sel).value=b.id; }); sel.value=keep;
  const list=$("#clist"); list.replaceChildren();
  [...classes].sort((a,b)=>b.start.toMillis()-a.start.toMillis()).forEach(c=>{ const d=el("div",null,list,"card"); el("strong",c.title,d); el("div",`${new Date(c.start.toMillis()).toLocaleString("en-IN")} · ${c.published?"Published":"Draft"}`,d);
    button("Edit",d,()=>{ for(const k of ["batchId","title","minutes","link","recording"]) C(k).value=c[k]; C("id").value=c.id; C("start").value=local(c.start.toMillis()); C("published").checked=c.published; cf.scrollIntoView(); });
    button("Delete",d,async()=>{ if(confirm("Delete this class?")) await fs.deleteDoc(fs.doc(db,"liveClasses",c.id)); }); });
}
function drawMore(){
  drawClasses();
  drawPdfs();
  drawTests();
  drawNotices();
  drawLectures();
  const sel=nf.elements.batchId, keep=sel.value; sel.replaceChildren(); batches.forEach(b=>{ el("option",b.name,sel).value=b.id; }); if(keep) sel.value=keep;
  const nl=$("#nlist"); nl.replaceChildren();
  [...banners].sort((a,b)=>a.order-b.order).forEach(n=>{ const c=el("div",null,nl,"card"); if(n.imageUrl){ const i=el("img",null,c); i.src=n.imageUrl; i.alt=""; }
    el("strong",n.title,c); el("div",`${n.subtitle} · order ${n.order} · ${n.published?"Published":"Draft"}`,c);
    button("Edit",c,()=>{ for(const k of ["id","batchId","title","subtitle","order"]) nf.elements[k].value=n[k]; for(const k of ["startAt","endAt"]) nf.elements[k].value=(n[k]||"").slice(0,10); nf.elements.published.checked=n.published; nf.scrollIntoView(); });
    button(n.published?"Unpublish":"Publish",c,()=>fs.updateDoc(fs.doc(db,"banners",n.id),{published:!n.published}));
    button("Delete",c,async()=>{ if(confirm("Delete this banner?")) await fs.deleteDoc(fs.doc(db,"banners",n.id)); }); });
  const pl=$("#plist"); pl.replaceChildren(); if(!payments.length) el("p","No payment requests yet.",pl);
  [...payments].sort((a,b)=>(a.status!=="pending")-(b.status!=="pending")).forEach(p=>{ const c=el("div",null,pl,"card");
    el("strong",`₹${p.amount} · UTR ${p.utr}`,c); el("div",`${p.name} · ${p.email} · ${batches.find(b=>b.id===p.batchId)?.name||"Deleted batch"} · ${p.status}`,c);
    if(payments.some(x=>x.id!==p.id&&x.utr===p.utr)) el("div","⚠️ This reference number was also used in another request.",c);
    if(p.status!=="pending") return;
    button("Approve",c,async()=>{ const b=batches.find(x=>x.id===p.batchId); if(!b) throw Error("Batch not found.");
      const w=fs.writeBatch(db); w.update(fs.doc(db,"payments",p.id),{status:"approved"});
      w.set(fs.doc(db,"enrollments",p.id),{uid:p.uid,batchId:p.batchId,status:"active",expiresAt:fs.Timestamp.fromMillis(Date.now()+b.validityDays*864e5)}); await w.commit(); });
    button("Reject",c,()=>fs.updateDoc(fs.doc(db,"payments",p.id),{status:"rejected"})); });
}
nf.onsubmit=e=>{ e.preventDefault(); run(async()=>{ const f=nf.elements, id=f.namedItem("id").value;
  const data={batchId:f.batchId.value,title:f.namedItem("title").value,subtitle:f.subtitle.value,order:+f.order.value,published:f.published.checked,
    startAt:f.startAt.value?f.startAt.value+"T00:00:00+05:30":"",endAt:f.endAt.value?f.endAt.value+"T23:59:59+05:30":""};
  if(f.file.files[0]) data.imageUrl=await shrink(f.file.files[0],1280); else if(f.link.value) data.imageUrl=f.link.value;
  if(id) await fs.updateDoc(fs.doc(db,"banners",id),data); else await fs.addDoc(fs.collection(db,"banners"),data);
  nf.reset(); f.namedItem("id").value=""; alert("Banner saved."); }); };
nf.onreset=()=>nf.elements.namedItem("id").value="";
sf.onsubmit=e=>{ e.preventDefault(); run(async()=>{ await fs.setDoc(fs.doc(db,"settings","payment"),{upiId:sf.elements.upiId.value.trim(),payee:sf.elements.payee.value.trim()}); alert("UPI details saved."); }); };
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

async function shrink(file,width){
  const fail=()=>Error(`This image cannot be read (${file.name}, ${file.type||"unknown type"}, ${Math.round(file.size/1024)} KB). Paste an image link instead, or save without an image.`);
  const src=await new Promise((ok,no)=>{ const r=new FileReader(); r.onload=()=>ok(r.result); r.onerror=()=>no(fail()); r.readAsDataURL(file); });
  const img=await new Promise((ok,no)=>{ const i=new Image(); i.onload=()=>ok(i); i.onerror=()=>no(fail()); i.src=src; });
  const k=Math.min(1,width/img.width), c=document.createElement("canvas"); c.width=img.width*k; c.height=img.height*k; c.getContext("2d").drawImage(img,0,0,c.width,c.height);
  for(const quality of [.75,.55,.35]){ const url=c.toDataURL("image/jpeg",quality); if(url.length<400000) return url; }
  throw Error("Choose a smaller image.");
}
const clear=()=>{ form.reset(); form.elements.id.value=""; $("#ftitle").textContent="New batch"; };
$("#cancel").onclick=()=>{ clear(); out.textContent=""; };
form.onsubmit=e=>{ e.preventDefault(); run(async()=>{
  const f=form.elements, paid=f.access.value==="paid";
  if(paid && !(+f.price.value>0)) throw Error("Enter a price for a paid batch.");
  const data={ name:f.namedItem("name").value.trim(), description:f.description.value.trim(), category:f.category.value, access:f.access.value,
    price:paid?+f.price.value:0, mrp:paid?+f.mrp.value:0, validityDays:+f.validityDays.value, published:f.published.checked, updatedAt:fs.serverTimestamp() };
  if(f.file.files[0]) data.thumbnail=await shrink(f.file.files[0],640);
  else if(f.link.value) data.thumbnail=f.link.value;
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
  watch("banners",d=>banners=d); watch("liveClasses",d=>classes=d); watch("notes",d=>pdfs=d); watch("tests",d=>tests=d); watch("attempts",d=>attempts=d); watch("announcements",d=>notices=d); watch("lectures",d=>lectures=d); watch("payments",d=>payments=d);
  fs.getDoc(fs.doc(db,"settings","payment")).then(d=>{ const p=d.data?.(); if(p){ sf.elements.upiId.value=p.upiId; sf.elements.payee.value=p.payee; } });
});
