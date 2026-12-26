const el=(tag,text,parent,cls)=>{ const e=document.createElement(tag); if(text!=null) e.textContent=text; if(cls) e.className=cls; parent?.append(e); return e; };
import { openPdf, watermark, identity } from "./notes.js";
let stops=[], api;
const ytId=u=>(u.match(/(?:youtu\.be\/|youtube\.com\/(?:watch\?(?:.*&)?v=|live\/|shorts\/|embed\/))([\w-]{11})/)||[])[1];
const loadApi=()=>api||(api=new Promise((ok,no)=>{ if(window.YT?.Player) return ok(); window.onYouTubeIframeAPIReady=ok;
  const t=document.createElement("script"); t.src="https://www.youtube.com/iframe_api"; t.onerror=()=>{ api=null; no(); }; document.head.append(t); }));
export function stopPlayer(){ const s=stops; stops=[]; s.forEach(f=>f()); }

export function openCourse(box, batch, { F, db, user }, demo=false){
  stopPlayer();
  el("h3",batch.name,box);
  const head=el("h4","",box), stage=el("div",null,box), notesBox=el("div",null,box), reader=el("div",null,box), navRow=el("div",null,box,"bar"), info=el("p","Loading lectures…",box), list=el("div",null,box);
  let notes={}, shown="";
  const screen=el("div",null,stage,"stage"), video=el("video",null,screen,"player"); video.playsInline=true; video.preload="metadata"; video.setAttribute("controlslist","nodownload nofullscreen"); video.disablePictureInPicture=true; stage.hidden=true;
  const tube=el("div",null,stage), bar=el("div",null,stage,"bar"), back=el("button","⏪ 10",bar), toggle=el("button","▶",bar), fwd=el("button","10 ⏩",bar), speed=el("select",null,bar), full=el("button","⛶",bar), seek=el("input",null,stage), clock=el("small","",stage), finished=el("div",null,stage), prev=el("button","◀ Previous",navRow), next=el("button","Next ▶",navRow);
  full.onclick=()=>document.fullscreenElement?document.exitFullscreen():stage.requestFullscreen?.();
  stage.className="playerbox"; seek.type="range"; seek.min=0; seek.value=0; seek.ariaLabel="Seek"; back.ariaLabel="Back 10 seconds"; fwd.ariaLabel="Forward 10 seconds"; toggle.ariaLabel="Play or pause"; full.ariaLabel="Fullscreen";
  let unmark=null;
  speed.ariaLabel="Playback speed"; let rate=1;
  const rates=list=>{ speed.replaceChildren(); list.forEach(v=>{ el("option",v+"x",speed).value=v; }); speed.value=Math.min(rate,Math.max(...list)); };
  const ALL=[0.5,0.75,1,1.25,1.5,1.75,2,2.5,3,3.5,4]; rates(ALL);
  let yt=null, ytReady=false, token=0;
  speed.onchange=()=>{ rate=+speed.value; video.playbackRate=rate; if(ytReady) yt.setPlaybackRate(rate); };
  let lectures=[], progress={}, at=-1, saved=0, ready=false;
  const current=()=>lectures[at];
  const time=()=>ytReady?yt.getCurrentTime():video.currentTime, length=()=>ytReady?yt.getDuration():video.duration;
  const save=(done)=>{ const l=current(); if(!l || !(time()>0)) return;
    const p={uid:user.uid,batchId:batch.id,lectureId:l.id,position:Math.floor(time()),done:!!(done||progress[l.id]?.done||time()>length()*.9)};
    progress[l.id]=p; saved=Date.now(); draw();
    F.setDoc(F.doc(db,"progress",user.uid+"_"+l.id),p).catch(e=>console.error(e)); };
  const isPlaying=()=>ytReady?yt.getPlayerState()===1:!video.paused;
  const jump=t=>{ t=Math.max(0,Math.min(t,length()||0)); if(ytReady) yt.seekTo(t,true); else video.currentTime=t; };
  const fmt=x=>`${Math.floor(x/60)}:${String(Math.floor(x%60)).padStart(2,"0")}`;
  toggle.onclick=()=>{ if(ytReady) isPlaying()?yt.pauseVideo():yt.playVideo(); else if(video.getAttribute("src")) video.paused?video.play():video.pause(); };
  back.onclick=()=>jump(time()-10); fwd.onclick=()=>jump(time()+10); seek.oninput=()=>jump(+seek.value); video.onclick=()=>toggle.onclick();
  const refresh=setInterval(()=>{ const d=length()||0, t=time()||0; seek.max=d; if(document.activeElement!==seek) seek.value=t; clock.textContent=`${fmt(t)} / ${fmt(d)}`; toggle.textContent=isPlaying()?"⏸":"▶"; },500);
  const dropTube=()=>{ token++; ytReady=false; try{ yt?.destroy(); }catch{} yt=null; tube.replaceChildren(); };
  function play(i, start=true){
    if(i<0||i>=lectures.length) return; if(at>=0) save();
    at=i; const l=current(), id=ytId(l.url), pos=progress[l.id]?.position||0; stage.hidden=false;
    video.pause(); video.removeAttribute("src"); dropTube(); screen.hidden=!!id; full.hidden=!!id; unmark?.(); unmark=id?null:watermark(screen,identity(user));
    reader.replaceChildren(); finished.replaceChildren(); rates(ALL);
    if(id){ const mine=token; loadApi().then(()=>{ if(mine!==token) return;
        yt=new YT.Player(el("div",null,el("div",null,tube,"player")),{ videoId:id, width:"100%", height:"100%", host:"https://www.youtube-nocookie.com",
          playerVars:{controls:0,disablekb:1,fs:0,iv_load_policy:3,rel:0,playsinline:1,start:progress[l.id]?.done?0:pos,autoplay:start?1:0},
          events:{ onReady:()=>{ ytReady=true; rates(yt.getAvailablePlaybackRates()); yt.setPlaybackRate(+speed.value); },
            onStateChange:e=>{ if(e.data===0){ save(true); if(at<lectures.length-1) play(at+1); else { dropTube(); el("p","Lecture finished.",finished); el("button","Replay",finished).onclick=()=>{ progress[l.id].position=0; play(at); }; } } else if(e.data===2) save(); },
            onError:()=>info.textContent="This video could not be played." } });
      }).catch(()=>info.textContent="Could not load the player. Check your internet."); }
    else { const mine=token;
      const link=async()=>{ if(!l.url.startsWith("b2:")) return l.url;
        const r=await fetch("/api/video",{method:"POST",headers:{Authorization:"Bearer "+await user.getIdToken(),"Content-Type":"application/json"},body:JSON.stringify({id:l.id})});
        const d=await r.json(); if(!r.ok) throw Error(d.error); return d.url; };
      const load=()=>link().then(u=>{ if(mine===token) video.src=u; }).catch(e=>{ info.textContent=e.message; });
      let retried=false;
      video.onerror=()=>{ if(mine!==token || !video.getAttribute("src")) return;
        if(l.url.startsWith("b2:") && !retried){ retried=true; save(); load(); }
        else info.textContent="This video could not be played. Check your internet and tap the lecture again."; };
      load();
      video.onloadedmetadata=()=>{ if(pos && pos<video.duration-5) video.currentTime=pos; video.playbackRate=rate; if(start) video.play().catch(()=>{}); }; }
    draw();
  }
  const timer=setInterval(()=>{ if(ytReady && yt.getPlayerState()===1 && Date.now()-saved>15000) save(); },2000);
  function drawNotes(){
    const l=current(), mine=l?Object.values(notes).flat().filter(n=>n.lectureId?n.lectureId===l.id:n.subject===l.subject&&n.chapter===l.chapter).sort((a,b)=>a.order-b.order):[];
    const sig=(l?.id||"")+mine.map(n=>n.id).join(); if(sig===shown) return; shown=sig;
    head.textContent=l?`${l.subject} → ${l.chapter} → ${l.title}`:""; notesBox.replaceChildren(); if(!l) return;
    el("h3","Annotation / Class Notes",notesBox); if(!mine.length) el("p","No notes for this lecture.",notesBox);
    mine.forEach(n=>{ const row=el("div",null,notesBox,"card"); el("span",n.title+" ",row); el("button","Open",row).onclick=()=>openPdf(reader,n,{F,db,user}); });
  }
  function draw(){
    drawNotes();
    list.replaceChildren(); const done=lectures.filter(l=>progress[l.id]?.done).length;
    info.textContent=lectures.length?`${done} of ${lectures.length} lectures completed`:"No lectures have been published yet.";
    let group="";
    lectures.forEach((l,i)=>{ const g=l.subject+" · "+l.chapter; if(g!==group){ group=g; el("h4",g,list); }
      const b=el("button",`${progress[l.id]?.done?"✅":i===at?"▶":"○"} ${l.title}`,list,"card lecture"); b.onclick=()=>play(i);
      if(i===at && l.description) el("p",l.description,list); });
    prev.disabled=at<=0; next.disabled=at>=lectures.length-1;
  }
  prev.onclick=()=>play(at-1); next.onclick=()=>play(at+1);
  video.ontimeupdate=()=>{ if(Date.now()-saved>15000) save(); };
  video.onpause=()=>{ if(!video.ended) save(); };
  video.onended=()=>{ save(true); play(at+1); };
  video.onerror=()=>{ if(video.getAttribute("src")) info.textContent="This video could not be played. Check your internet and tap the lecture again."; };
  stops.push(()=>{ unmark?.(); save(); clearInterval(timer); clearInterval(refresh); video.pause(); dropTube(); });

  const q=(n,...w)=>F.query(F.collection(db,n),...w);
  F.getDoc(F.doc(db,"users",user.uid)).then(d=>{ user.phone=d.data()?.mobile; }).catch(()=>{});
  const base=[F.where("batchId","==",batch.id),F.where("published","==",true)];
  for(const [k,...w] of [["demo",F.where("access","==","demo")],...(demo?[]:[["paid",F.where("access","==","paid")]]),["selected",F.where("access","==","selected"),F.where("uids","array-contains",user.uid)]])
    stops.push(F.onSnapshot(q("notes",...base,...w),s=>{ notes[k]=s.docs.map(d=>({id:d.id,...d.data()})); drawNotes(); },e=>console.error(e)));
  F.getDocs(q("progress",F.where("uid","==",user.uid))).then(s=>{ s.docs.forEach(d=>progress[d.data().lectureId]=d.data()); }).catch(e=>console.error(e)).finally(()=>{
    stops.push(F.onSnapshot(q("lectures",F.where("batchId","==",batch.id),F.where("published","==",true),...(demo?[F.where("demo","==",true)]:[])), s=>{
      const playing=current()?.id;
      lectures=s.docs.map(d=>({id:d.id,...d.data()})).sort((a,b)=>a.subject.localeCompare(b.subject)||a.chapter.localeCompare(b.chapter)||a.order-b.order);
      at=lectures.findIndex(l=>l.id===playing); draw();
      if(!ready && lectures.length){ ready=true; const i=lectures.findIndex(l=>!progress[l.id]?.done); play(Math.max(i,0),false); }
    }, e=>{ console.error(e); info.textContent="Could not load lectures."; }));
  });
}
