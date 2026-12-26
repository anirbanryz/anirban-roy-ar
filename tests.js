const el=(tag,text,parent,cls)=>{ const e=document.createElement(tag); if(text!=null) e.textContent=text; if(cls) e.className=cls; parent?.append(e); return e; };
let timer, run=0;
export function stopTests(){ clearInterval(timer); timer=null; run++; }
const btn=(t,p,fn,cls="btn")=>{ const b=el("button",t,p,cls); b.onclick=fn; return b; };

export async function openTests(box, batchIds, ctx, kind){
  stopTests(); const { F, db, user }=ctx, mine=run, att=id=>F.doc(db,"attempts",user.uid+"_"+id);
  el("p","Loading tests…",box);
  try{
    let tests=[];
    for(const bid of kind==="free"?[""]:kind==="paid"?batchIds:["",...batchIds]){ const s=await F.getDocs(F.query(F.collection(db,"tests"),F.where("published","==",true),F.where("batchId","==",bid))); tests.push(...s.docs.map(d=>({id:d.id,...d.data()}))); }
    const tries=await Promise.all(tests.map(async t=>(await F.getDoc(att(t.id))).data()));
    if(mine!==run) return; box.replaceChildren(); el("h3","Mock tests",box);
    if(!tests.length) el("p","No tests are available for you yet.",box);
    tests.forEach((t,i)=>{ const c=el("div",null,box,"card"), a=tries[i]; el("strong",t.title,c);
      el("div",`${t.count} questions · ${t.count*t.marks} marks · ${t.minutes} min · −${t.negative} for a wrong answer`,c);
      if(a?.status==="submitted") btn("View result",c,()=>result(t,a));
      else btn(a?"Resume test":"Start test",c,()=>intro(t,a)); });
  }catch(e){ console.error(e); box.replaceChildren(); el("p","Could not load tests.",box); }

  function intro(t,a){ if(a) return start(t); box.replaceChildren(); el("h3",t.title,box); el("p",t.instructions||"Read each question carefully.",box);
    el("p",`You have ${t.minutes} minutes and one attempt. The timer keeps running if you leave.`,box); const b=btn("Begin now",box,()=>{ b.disabled=true; start(t); }); }

  async function start(t){
    try{
      let a=(await F.getDoc(att(t.id))).data();
      if(!a){ await F.setDoc(att(t.id),{uid:user.uid,testId:t.id,name:user.displayName||"Student",status:"started",answers:{},startedAt:F.serverTimestamp()}); a=(await F.getDoc(att(t.id))).data(); }
      const qs=(await F.getDoc(F.doc(db,"testQuestions",t.id))).data().list; if(mine!==run) return;
      const answers={...a.answers}, review=new Set(), end=(a.startedAt?.toMillis?.()??Date.now())+t.minutes*60000; let i=0, sending=false;
      box.replaceChildren(); const clock=el("h3","",box,"clock"), view=el("div",null,box), pal=el("div",null,box,"palette");
      const state=el("p","",box);
      const store=()=>F.updateDoc(att(t.id),{answers}).then(()=>state.textContent="Answer saved.").catch(()=>state.textContent="Not saved. Check your internet.");
      const submit=async()=>{ if(sending) return; sending=true; clearInterval(timer);
        const done={status:"submitted",submittedAt:F.serverTimestamp()};
        try{ try{ await F.updateDoc(att(t.id),{answers,...done}); } catch(e){ if(Date.now()<end) throw e; await F.updateDoc(att(t.id),done); }
          result(t,(await F.getDoc(att(t.id))).data()); }
        catch(e){ console.error(e); sending=false; state.textContent="Could not submit. Check your internet and tap Submit again."; } };
      function draw(){ view.replaceChildren(); el("p",`${i+1}. ${qs[i].text}`,view,"q");
        qs[i].options.forEach((o,k)=>btn(o,view,()=>{ answers[i]=k; store(); draw(); },"card opt"+(answers[i]===k?" on":"")));
        const bar=el("div",null,view,"bar"); btn("Previous",bar,()=>{ i=Math.max(0,i-1); draw(); },"");
        btn(review.has(i)?"Unmark":"Mark for review",bar,()=>{ review.has(i)?review.delete(i):review.add(i); draw(); },"");
        btn("Clear",bar,()=>{ delete answers[i]; store(); draw(); },""); btn("Next",bar,()=>{ i=Math.min(qs.length-1,i+1); draw(); },"");
        pal.replaceChildren(); qs.forEach((q,k)=>btn(k+1,pal,()=>{ i=k; draw(); },(answers[k]!=null?"done ":"")+(review.has(k)?"review ":"")+(k===i?"now":""))); }
      btn("Submit test",box,()=>{ if(confirm(`Submit now? ${qs.length-Object.keys(answers).length} unanswered.`)) submit(); });
      const tick=()=>{ const s=Math.max(0,Math.ceil((end-Date.now())/1000)); clock.textContent=`Time left ${Math.floor(s/60)}:${String(s%60).padStart(2,"0")}`; if(!s) submit(); };
      draw(); timer=setInterval(tick,1000); tick();
    }catch(e){ console.error(e); el("p","Could not open the test. Please try again.",box); }
  }

  async function result(t,a){
    const qs=(await F.getDoc(F.doc(db,"testQuestions",t.id))).data().list, key=(await F.getDoc(F.doc(db,"testKeys",t.id))).data();
    if(mine!==run) return; let right=0, wrong=0;
    qs.forEach((q,i)=>{ if(a.answers[i]!=null) a.answers[i]===key.answers[i]?right++:wrong++; });
    box.replaceChildren(); el("h3",`Score: ${+(right*t.marks-wrong*t.negative).toFixed(2)} / ${t.count*t.marks}`,box);
    el("p",`Correct ${right} · Wrong ${wrong} · Skipped ${qs.length-right-wrong}`,box);
    qs.forEach((q,i)=>{ const c=el("div",null,box,"card"), y=a.answers[i]; el("p",`${i+1}. ${q.text}`,c,"q");
      el("div",`Your answer: ${y==null?"Skipped":q.options[y]} ${y==null?"":y===key.answers[i]?"✅":"❌"}`,c); el("div",`Correct answer: ${q.options[key.answers[i]]}`,c);
      if(key.explanations?.[i]) el("small",key.explanations[i],c); });
  }
}
