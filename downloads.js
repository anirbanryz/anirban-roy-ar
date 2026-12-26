import { openPdf } from "./notes.js";
const el=(tag,text,parent,cls)=>{ const e=document.createElement(tag); if(text!=null) e.textContent=text; if(cls) e.className=cls; parent?.append(e); return e; };
export async function openDownloads(box, batches, activeIds, ctx){
  const { F, db, user }=ctx, list=el("div","Loading…",box), reader=el("div",null,box);
  try{
    const groups=[];
    for(const b of batches){
      const base=[F.where("batchId","==",b.id),F.where("published","==",true)], found=new Map();
      const sets=[[F.where("access","==","demo")],[F.where("access","==","selected"),F.where("uids","array-contains",user.uid)]];
      if(activeIds.includes(b.id)) sets.push([F.where("access","==","paid")]);
      for(const w of sets) (await F.getDocs(F.query(F.collection(db,"notes"),...base,...w))).docs.forEach(d=>found.set(d.id,{id:d.id,...d.data()}));
      if(found.size) groups.push([b,[...found.values()]]);
    }
    list.replaceChildren(); if(!groups.length) el("p","No study materials are available for you yet.",list);
    for(const [b,notes] of groups){ el("h3",b.name,list);
      notes.sort((a,c)=>a.chapter.localeCompare(c.chapter)||a.order-c.order).forEach(n=>{ const c=el("div",null,list,"card"); el("strong",n.title,c); el("div",`${n.subject} · ${n.chapter}`,c);
        el("button",n.download?"Open / Download":"Open",c,"btn").onclick=()=>{ openPdf(reader,n,ctx); reader.scrollIntoView(); }; }); }
  }catch(e){ console.error(e); list.textContent="Could not load study materials."; }
}
