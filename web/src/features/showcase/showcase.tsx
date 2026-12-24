"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { keys, parts, type Part } from "./parts";
import "./showcase.css";

type Mode = "poster" | "live" | "still";
type Renderer = ReturnType<typeof import("./renderer").createRenderer>;

export function Showcase() {
  const story=useRef<HTMLElement>(null);
  const viewport=useRef<HTMLCanvasElement>(null);
  const select=useRef<(key:Part|null,lock?:boolean)=>void>(()=>{});
  const [mode,setMode]=useState<Mode>("poster");
  const [section,setSection]=useState<"start"|"inside"|"end">("start");
  const [stillOpen,setStillOpen]=useState(false);
  const [active,setActive]=useState<Part|null>(null);
  const live=mode==="live";
  const inside=live ? section==="inside" : stillOpen;
  const end=live && section==="end";

  useEffect(()=>{
    const root=story.current!, canvas=viewport.current!;
    const reduced=matchMedia("(prefers-reduced-motion: reduce), (max-width: 740px), (max-height: 589px)");
    const marker=root.querySelector<HTMLElement>(".locator")!;
    const pins=root.querySelectorAll<HTMLElement>(".part-pin");
    const stage=canvas.parentElement!;
    let engine:Renderer|undefined, destroyed=false, failed=false, visible=false;
    let frame=0, timer=0, last=0, dirty=true;
    let x=0,y=0,tx=0,ty=0, progress=0, target=0;
    let current:Part|null=null, manual:Part|null=null, pinned:Part|null=null;
    let pointer:[number,number]|null=null;
    function schedule(){
      clearTimeout(timer);
      if(engine && visible && !frame && !document.hidden) frame=requestAnimationFrame(render);
    }
    function measure(){
      if(!engine) return;
      if(!stage.clientWidth || !stage.clientHeight) return;
      const {clientWidth:w,clientHeight:h}=stage;
      engine.resize(w,h,Math.min(1.5,devicePixelRatio,Math.sqrt(1_500_000/(w*h))));
      dirty=true;
      schedule();
    }
    function scroll(){
      dirty=true;
      schedule();
    }
    function lost(){
      failed=true;
      stop();
      setMode("still");
    }
    function stop(){
      cancelAnimationFrame(frame);
      frame=0;
      last=0;
      clearTimeout(timer);
      engine?.dispose();
      engine=undefined;
      root.style.removeProperty("--progress");
      marker.hidden=true;
      stage.dataset.marked="false";
      current=manual=pinned=null;
      setActive(null);
      setStillOpen(false);
    }
    function render(now:number){
      frame=0;
      if(!engine || document.hidden || !visible) return;
      // Leave the browser's scroll cadence alone. On high refresh displays,
      // sample the most recent pose at most once per 13.5 ms (~72 Hz at 144 Hz).
      if(now-last<13.5){ schedule(); return; }
      const elapsed=Math.min(40,now-last);
      const step=1-Math.exp(-elapsed/120);
      const firstFrame=last===0;
      last=now;
      if(dirty) {
        const {top,height}=root.getBoundingClientRect();
        target=Math.max(0,Math.min(1,-top/Math.max(1,height-root.firstElementChild!.clientHeight)));
        dirty=false;
      }
      // Smooth wheel steps without replaying the scene on restored scroll positions.
      if(firstFrame || Math.abs(target-progress)<.0008) progress=target;
      else progress+=(target-progress)*(1-Math.exp(-elapsed/95));
      root.style.setProperty("--progress",`${progress*100}%`);
      setSection(progress<.304 ? "start" : progress<.811 ? "inside" : "end");
      x+=(tx-x)*step;
      y+=(ty-y)*step;
      const idle=progress<.03;
      const inspecting=progress>=.304 && progress<.811;
      if(!inspecting) manual=pinned=null;
      const next=inspecting ? manual ?? (pointer ? engine.pick(...pointer) : null) ?? pinned ?? "gpu" : null;
      if(next!==current) {
        current=next;
        setActive(next);
        engine.highlight(next);
      }
      try {
        engine.draw(progress,x,y,idle ? Math.sin(now*.00075)*(1-progress/.03) : 0);
      } catch { lost(); return; }
      const mark=progress>=.49 && progress<=.69;
      if(mark!==(stage.dataset.marked==="true")) stage.dataset.marked=String(mark);
      if(mark) keys.forEach((key,i)=>{
        const [u,v]=engine!.point(key);
        pins[i].style.left=`${u*100}%`;
        pins[i].style.top=`${v*100}%`;
      });
      if(current){
        const [u,v]=engine.point(current);
        marker.style.left=`${u*100}%`;
        marker.style.top=`${v*100}%`;
        marker.dataset.side=u<.4?"left":"right";
      }
      marker.hidden=!current;
      if(progress!==target || Math.abs(tx-x)+Math.abs(ty-y)>.003) schedule();
      else if(idle) timer=window.setTimeout(schedule,90);
    }
    function move(e:PointerEvent) {
      if(!engine || e.pointerType==="touch") return;
      const rect=canvas.getBoundingClientRect();
      const u=(e.clientX-rect.left)/rect.width, v=(e.clientY-rect.top)/rect.height;
      tx=(e.clientX/innerWidth)*2-1;
      ty=v*2-1;
      pointer=e.target===canvas ? [u,v] : null;
      schedule();
    }
    function leave(){ tx=ty=0; pointer=null; schedule(); }
    select.current=(key,lock?:boolean)=>{ if(lock)pinned=key;manual=key; pointer=null; schedule(); };
    async function start(){
      if(reduced.matches || failed || (navigator as Navigator & {connection?:{saveData?:boolean}}).connection?.saveData){
        stop(); setMode("still"); return;
      }
      if(engine || !visible) return;
      try {
        if(!canvas.getContext("webgl2",{alpha:true,antialias:true,powerPreference:"low-power"})) {lost(); return;}
        const {createRenderer}=await import("./renderer");
        if(destroyed || reduced.matches || engine || failed || !visible) return;
        engine=createRenderer(canvas);
        applyTheme();
        measure();
        engine.draw(0);
        setMode("live");
      } catch { if(!destroyed) lost(); }
    }
    function applyTheme(){
      engine?.setLightTheme(document.documentElement.dataset.theme==="light");
      schedule();
    }
    const themeObserver=new MutationObserver(applyTheme);
    themeObserver.observe(document.documentElement,{attributeFilter:["data-theme"]});
    const observer=new IntersectionObserver(([entry])=>{
      visible=entry.isIntersecting;
      if(visible){void start();scroll();}
      else {cancelAnimationFrame(frame);frame=0;last=0;clearTimeout(timer);}
    });
    observer.observe(root);
    const resize=new ResizeObserver(measure);
    resize.observe(stage);
    reduced.addEventListener("change",start);
    canvas.addEventListener("webglcontextlost",lost);
    window.addEventListener("scroll",scroll,{passive:true});
    document.addEventListener("visibilitychange",scroll);
    root.addEventListener("pointermove",move);
    root.addEventListener("pointerleave",leave);
    return ()=>{
      destroyed=true;
      resize.disconnect(); observer.disconnect();
      themeObserver.disconnect();
      window.removeEventListener("scroll",scroll);
      reduced.removeEventListener("change",start);
      document.removeEventListener("visibilitychange",scroll);
      root.removeEventListener("pointermove",move);
      root.removeEventListener("pointerleave",leave);
      canvas.removeEventListener("webglcontextlost",lost);
      stop();
    };
  },[]);

  function switchView(){
    const root=story.current!;
    if(!live){setStillOpen(!stillOpen);return;}
    select.current(null);
    const scrollable=root.offsetHeight-root.firstElementChild!.clientHeight;
    window.scrollTo({top:window.scrollY+root.getBoundingClientRect().top+scrollable*(inside?1:.59),behavior:"smooth"});
  }

  return (
    <section className="story" ref={story} data-mode={mode} data-view={inside?"inside":end?"end":"start"} aria-label="Kompüterin quruluşu">
      <div className="studio">
        <div className="stage">
          <div className="stage-shadow" />
          <Image className="studio-poster" src="/studio/tower.webp" alt={stillOpen?"":"Şüşə yan panelli, mavi işıqlı AzuraPC konsept kompüteri"} width={1600} height={1600} unoptimized preload />
          {mode==="still" && <Image className="open-poster" src="/studio/open.webp" alt={stillOpen?"Korpusdan ayrılmış kompüter hissələri":""} width={2100} height={1300} unoptimized />}
          <canvas aria-hidden="true" ref={viewport} />
          {keys.map((key,i)=><span key={key} className="part-pin" aria-hidden="true" data-active={active===key}>0{i+1}</span>)}
          <div className="locator" hidden aria-hidden="true" data-index={active?`0${keys.indexOf(active)+1}`:""}><span>{active && parts[active]}</span></div>
        </div>
        <div className="studio-text">
          <div className="intro-sheet" inert={inside}>
            <h1>{end ? <>İndi sıra<br/><em>səndədir.</em></> : <>Öz PC-ni<br/><em>özün qur.</em></>}</h1>
            <p className="studio-lead">{end ? "Hissələri seç və yığımını saxla." : "Hissələri seç, uyğunluğu yoxla."}</p>
            <div className="studio-actions">
              <Link href="/builder" className="action-link">PC yığmağa başla <span aria-hidden="true">↗</span></Link>
              <Link href="/components" className="line-link">Komponentlərə bax</Link>
            </div>
          </div>
          <div className="component-key" inert={!inside}>
            <h1 className="index-line">Sistemin daxilində</h1>
            {keys.map((key,i)=>live ? (
              <button key={key} type="button" data-selected={active===key} aria-pressed={active===key} onPointerEnter={()=>select.current(key)}
                onPointerLeave={()=>select.current(null)} onFocus={()=>select.current(key)} onBlur={()=>select.current(null)}
                onClick={()=>select.current(key,true)}><small>0{i+1}</small>{parts[key]}</button>
            ) : <Link key={key} href={`/components?category=${key}`}>{parts[key]}</Link>)}
          </div>
        </div>
        <div className="studio-controls">
          <a href="#kataloq" className="skip-story"><span aria-hidden="true">↓</span>{live && !end ? "Sürüşdür və kəşf et" : "Kataloqa keç"}</a>
          <div className="scrub" aria-hidden="true"><i/></div>
          <button type="button" onClick={switchView} aria-pressed={inside} disabled={mode==="poster"}>
            <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.5">
              <path d="M2 7 12 2 22 7 12 12Z M2 12 12 17 22 12 M2 17 12 22 22 17"/>
            </svg>
            {live ? inside ? "Yenidən birləşdir" : "Hissələrə ayır" : stillOpen ? "Bütöv görünüş" : "Hissələrə bax"}
          </button>
        </div>
      </div>
    </section>
  );
}
