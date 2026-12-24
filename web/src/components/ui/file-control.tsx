"use client";

import { useId, useRef, useEffect, useState } from "react";

export function FileControl({label,accept,disabled,name,onFile,hint}:{
  label:string;accept:string;disabled:boolean;name?:string;onFile?:(file?:File)=>void;hint?:string;
}){
  const id=useId(), ref=useRef<HTMLInputElement>(null);
  const [filename,setFilename]=useState("");
  useEffect(()=>{
    const form=ref.current?.form;
    const reset=()=>setFilename("");
    form?.addEventListener("reset",reset);
    return ()=>form?.removeEventListener("reset",reset);
  },[]);
  return <div className="file-control">
    <label htmlFor={id}>{label}</label>
    <span className="file-trigger">Fayl seç
      <input id={id} type="file" ref={ref} accept={accept} name={name} required={!!name} disabled={disabled}
        aria-describedby={`${id}-detail`} onChange={e=>{
          const file=e.currentTarget.files?.[0];setFilename(file?.name??"");onFile?.(file);
        }}/>
    </span>
    <span id={`${id}-detail`} role="status">{filename||"Fayl seçilməyib"}{hint && ` · ${hint}`}</span>
  </div>
}
