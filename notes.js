const el=(tag,text,parent,cls)=>{ const e=document.createElement(tag); if(text!=null) e.textContent=text; if(cls) e.className=cls; parent?.append(e); return e; };
const CDN="https://cdnjs.cloudflare.com/ajax/libs/pdf.js/4.10.38/";
export const identity=user=>{ const [n,d]=(user.email||"").split("@");
  return `${user.displayName||"Student"} · ${user.phone?user.phone.slice(0,2)+"XXXXXX"+user.phone.slice(-2)+" · ":""}${n.slice(0,3)}***@${d} · ID ${user.uid.slice(0,8)}`; };

export function watermark(stage,text){
  const w=el("div","ANIRBAN ROY AR\n"+text,stage,"wm");
  const move=()=>{ w.style.left=Math.random()*40+"%"; w.style.top=5+Math.random()*65+"%"; }; move();
  const t=setInterval(move,7000); return ()=>{ clearInterval(t); w.remove(); };
}

async function bytes(n,{F,db}){
  const parts=[]; for(let i=0;i<n.chunks;i++) parts.push((await F.getDoc(F.doc(db,"notes",n.id,"chunks",String(i)))).data().data.toUint8Array());
  return new Uint8Array(await new Blob(parts).arrayBuffer());
}

export async function openPdf(box,n,ctx){
  box.replaceChildren(); el("p","Opening "+n.title+"…",box);
  try{
    const lib=await import(CDN+"pdf.min.mjs"); lib.GlobalWorkerOptions.workerSrc=CDN+"pdf.worker.min.mjs";
    const data=await bytes(n,ctx), pdf=await lib.getDocument({data:data.slice(),isEvalSupported:false}).promise;
    box.replaceChildren(); el("h4",n.title,box);
    const wrap=el("div",null,box,"reader"), bar=el("div",null,wrap,"tools"), view=el("div",null,wrap,"pages");
    const key="pdf:"+ctx.user.uid+":"+n.id, mem=JSON.parse(localStorage.getItem(key)||"{}"), keep=()=>localStorage.setItem(key,JSON.stringify(mem));
    const who=identity(ctx.user); let zoom=1, page=1, holders=[], seen;
    const btn=(t,label,fn)=>{ const b=el("button",t,bar); b.ariaLabel=label; b.onclick=fn; return b; };
    const go=p=>{ page=Math.min(pdf.numPages,Math.max(1,p||1)); view.scrollTop=holders[page-1].offsetTop; mark(); };
    btn("◀","Previous page",()=>go(page-1)); const num=el("input",null,bar); num.type="number"; num.ariaLabel="Page number"; num.onchange=()=>go(+num.value);
    el("span","/ "+pdf.numPages,bar); btn("▶","Next page",()=>go(page+1));
    btn("−","Zoom out",()=>{ zoom=Math.max(.5,zoom-.25); layout(); }); btn("+","Zoom in",()=>{ zoom=Math.min(3,zoom+.25); layout(); });
    btn("Fit","Fit width",()=>{ zoom=1; layout(); }); btn("⛶","Fullscreen",()=>document.fullscreenElement?document.exitFullscreen():wrap.requestFullscreen?.());
    const star=btn("☆","Bookmark this page",()=>{ mem.mark=mem.mark===page?0:page; keep(); mark(); });
    btn("★ Go","Go to bookmark",()=>mem.mark&&go(mem.mark));
    const find=el("input",null,bar); find.placeholder="Search text";
    btn("Find","Find next",async()=>{ const q=find.value.trim().toLowerCase(); if(!q) return;
      for(let k=1;k<=pdf.numPages;k++){ const p=(page-1+k)%pdf.numPages+1, tc=await (await pdf.getPage(p)).getTextContent();
        if(tc.items.map(i=>i.str).join(" ").toLowerCase().includes(q)) return go(p); }
      alert("Text not found."); });
    if(n.download) btn("⬇","Download",async()=>{
      let out=data;
      if(n.watermark){ const P=await import("https://cdn.jsdelivr.net/npm/pdf-lib@1.17.1/+esm"), d=await P.PDFDocument.load(data);
        d.getPages().forEach(p=>p.drawText(who.replace(/[^\x20-\x7e]/g," "),{x:40,y:p.getHeight()/4,size:14,rotate:P.degrees(35),opacity:.3})); out=await d.save(); }
      const a=el("a"); a.href=URL.createObjectURL(new Blob([out],{type:"application/pdf"})); a.download=n.title.replace(/\.pdf$/i,"")+".pdf"; a.click(); });
    function mark(){ num.value=page; star.textContent=mem.mark===page?"★":"☆"; mem.page=page; keep(); }
    async function paint(h,p){ const pg=await pdf.getPage(p), base=pg.getViewport({scale:1}), css=h.clientWidth, vp=pg.getViewport({scale:css/base.width*Math.min(devicePixelRatio,2)});
      const c=document.createElement("canvas"); c.width=vp.width; c.height=vp.height; const g=c.getContext("2d");
      await pg.render({canvasContext:g,viewport:vp}).promise;
      if(n.watermark){ g.save(); g.globalAlpha=.18; g.fillStyle="#0b1f44"; g.font=`bold ${c.width/38}px sans-serif`; g.textAlign="center"; g.translate(c.width/2,c.height/2); g.rotate(-Math.PI/6);
        for(const y of [-.3,0,.3]) g.fillText(who,0,y*c.height); g.restore(); }
      h.replaceChildren(c); }
    async function layout(){ const at=page, first=(await pdf.getPage(1)).getViewport({scale:1}); seen?.disconnect(); view.replaceChildren();
      holders=Array.from({length:pdf.numPages},(_,i)=>{ const h=el("div",null,view,"sheet"); h.style.width=zoom*100+"%"; h.style.aspectRatio=first.width+"/"+first.height; h.dataset.p=i+1; return h; });
      seen=new IntersectionObserver(es=>es.forEach(e=>{ if(e.isIntersecting){ if(!e.target.firstChild) paint(e.target,+e.target.dataset.p); } else e.target.replaceChildren(); }),{root:view,rootMargin:"600px"});
      holders.forEach(h=>seen.observe(h)); go(at); }
    view.onscroll=()=>{ const i=holders.findIndex(h=>h.offsetTop+h.offsetHeight>view.scrollTop+40); if(i>=0 && i+1!==page){ page=i+1; mark(); } };
    page=mem.page||1; await layout();
  }catch(e){ console.error(e); box.replaceChildren(); el("p","Could not open this PDF. Please try again.",box); }
}
