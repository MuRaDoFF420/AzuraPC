"use client";
import { useState } from "react";
import { FileControl } from "@/components/ui/file-control";
import { parseDiscovery, discoveryInput } from "./discovery";
import { categoryNames } from "./verified-model-picker";
type Item = ReturnType<typeof discoveryInput.parse>;
export function CandidateBatch({ disabled }: { disabled: boolean }) {
  const [items,setItems]=useState<Item[]>([]);
  const [confirmed,setConfirmed]=useState<number[]>([]);
  const [results,setResults]=useState<Record<number,string>>({});
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  async function load(file:File|undefined) {
    setItems([]);setConfirmed([]);setResults({});setError('');
    try {
      if(!file||file.size>250000) throw new Error('Fayl yoxdur və ya 250 KB həddini keçir.');
      const raw:unknown=JSON.parse(await file.text());
      if(!Array.isArray(raw)||!raw.length||raw.length>50) throw new Error('1–50 namizəddən ibarət JSON siyahısı tələb olunur.');
      const parsed=raw.map(value=>{parseDiscovery(value);return discoveryInput.parse(value);});
      setItems(parsed);
    } catch {setError('Fayl qəbul edilmədi. Namizəd formatını, tarixləri və sahə üzrə sübutları yoxlayın.');}
  }
  async function submit() {
    setBusy(true);setError('');
    try {
      for(const index of confirmed) {
        if(results[index]) continue;
        const response=await fetch('/api/admin/candidates',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(items[index])});
        const result=await response.json();
        if(!response.ok) {setError(`${items[index].model}: ${result.error ?? 'Qəbul edilmədi'}. Göndərmə dayandırıldı; siyahını yoxlayın.`);break;}
        setResults(current=>({...current,[index]:String(result.id)}));
      }
    } catch {setError('Bağlantı kəsildi. Təkrar göndərməzdən əvvəl namizəd siyahısını yoxlayın.');}
    finally {setBusy(false);}
  }
  return <section className="candidate-batch" aria-label="Toplu namizəd qəbulu"><div className="candidate-intake-heading"><h2>Toplu namizəd qəbulu</h2><span>1–50 JSON qeyd</span></div>
    <p>JSON faylını açın, hər modelin mənbəsini və istifadə hüququnu yoxlayın. Seçilən qeydlər yalnız yoxlama gözləyən namizəd kimi saxlanılır.</p>
    <FileControl label="Namizəd JSON faylı" accept="application/json,.json" disabled={disabled||busy} onFile={load} hint="Yalnız JSON · maksimum 250 KB"/>
    {items.map((item,index)=><article className="canonical-card candidate-batch-card" key={index}>
      <div className="candidate-card-topline"><p>{categoryNames[item.category]}</p><p>SKU: {item.partNumber??'Məlum deyil'}</p></div><h3>{item.manufacturer} {item.model}</h3>
      <a className="candidate-source-link" href={item.sourceUrl} target="_blank" rel="noopener noreferrer">Rəsmi mənbəni aç<span aria-hidden="true">↗</span></a>
      <details className="candidate-evidence"><summary>Sübutlar və istifadə qeydləri</summary><div><p>{item.notes}</p><pre>{JSON.stringify({specifications:item.specifications,evidence:item.evidence},null,2)}</pre></div></details>
      {results[index]?<p className="candidate-receipt" role="status">Saxlanıldı: {results[index]} — yoxlama gözlənilir</p>:<label className="candidate-confirmation"><input type="checkbox" disabled={disabled||busy} checked={confirmed.includes(index)} onChange={e=>setConfirmed(current=>e.target.checked?[...current,index]:current.filter(i=>i!==index))}/><span>Bu modelin kimliyini, mənbəsini və istifadə hüququnu yoxladım.</span></label>}
    </article>)}
    <div className="candidate-batch-actions"><button type="button" disabled={disabled||busy||!confirmed.some(i=>!results[i])} onClick={()=>void submit()}>{busy?'Saxlanır…':'Seçilənləri yoxlamaya göndər'}</button><p>{confirmed.length} model yoxlamaya seçilib</p></div>
    <p className="candidate-intake-alert" role="alert">{error}</p>
  </section>;
}
