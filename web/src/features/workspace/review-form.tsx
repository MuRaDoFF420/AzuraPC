"use client";
import {useState} from "react";
import {useRouter} from "next/navigation";
import {Button} from "@/components/ui/button";
import {statuses,transitions,type Status} from "./quote-contract";
import {jsonRequest,readable} from "./client";
export function ReviewForm({id,status,expected,needsReview,allowCancel}:{id:string;status:Status;expected:number;needsReview:boolean;allowCancel:boolean}){
  const options=transitions[status].filter(s=>s!=="cancelled"||allowCancel);
  const [target,setTarget]=useState(options[0]),[pending,setPending]=useState(false),[message,setMessage]=useState("");
  const router=useRouter();
  if(!options.length)return <p>Bu sorğu üzrə başqa status keçidi yoxdur.</p>;
  return <form className="catalog-admin-controls workspace-form" onSubmit={async e=>{
    e.preventDefault();if(pending)return;setPending(true);setMessage("");
    const d=new FormData(e.currentTarget);
    try{await jsonRequest(`/api/admin/quotes/${id}`,"POST",{expected,target,note:d.get("note"),reply:d.get("reply"),reviewed:d.has("reviewed")});router.refresh();setMessage("Baxış qeydə alındı.");}
    catch(e){setMessage(readable(e));}finally{setPending(false);}
  }}><h2>Sorğuya baxış</h2><label>Növbəti status<select value={target} onChange={e=>setTarget(e.target.value as Status)}>{options.map(s=><option key={s} value={s}>{statuses[s]}</option>)}</select></label>
    <label>Daxili baxış qeydi<textarea name="note" required maxLength={2000}/></label><label>Müştəriyə görünən cavab<textarea name="reply" required={target==="responded"} maxLength={2000}/></label>
    {needsReview&&target==="responded"&&<label><input name="reviewed" type="checkbox" required/> Texniki yoxlamanı apardım.</label>}
    <Button type="submit" disabled={pending}>{pending?"Saxlanılır…":"Baxışı qeydə al"}</Button>{message&&<p role="status">{message}</p>}</form>;
}
