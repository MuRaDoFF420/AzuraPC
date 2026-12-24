"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { categories } from "./categories";

export function catalogHref(query:string, category:string) {
  const params = new URLSearchParams();
  if (query) params.set("q",query);
  if (category) params.set("category",category);
  return params.size ? `/components?${params}` : "/components";
}

export function CatalogFilters({query,category}:{query:string;category:string}) {
  const dialog=useRef<HTMLDialogElement>(null);
  const opener=useRef<HTMLButtonElement>(null);
  const [search,setSearch]=useState(query);
  const [draft,setDraft]=useState(category);
  const router=useRouter();
  const name=categories.find(c=>c.id===category)?.name;
  return <>
    <button className="control control-outline filter-open" type="button" ref={opener}
      aria-haspopup="dialog" onClick={()=>{
        setSearch(query);
        setDraft(category);
        dialog.current?.showModal();
      }}>Filtrlər və axtarış · {Number(!!query)+Number(!!name)}</button>
    <dialog ref={dialog} className="filter-sheet" aria-labelledby="filter-title" onClose={()=>opener.current?.focus({preventScroll:true})}>
      <form onSubmit={e=>{
        e.preventDefault();
        dialog.current?.close();
        router.push(catalogHref(search.trim(),draft),{scroll:false});
      }}>
        <h2 id="filter-title">Filtrlər və axtarış</h2>
        <label>Komponent axtar
          <input type="search" maxLength={100} value={search} onChange={e=>setSearch(e.target.value)} />
        </label>
        <label>Kateqoriya
          <select value={draft} onChange={e=>setDraft(e.target.value)}>
            <option value="">Bütün komponentlər</option>
            {categories.map(c=><option value={c.id} key={c.id}>{c.name}</option>)}
          </select>
        </label>
        <Button type="button" variant="outline" onClick={()=>{setSearch("");setDraft("")}}>Filtrləri sıfırla</Button>
        <Button type="submit">Tətbiq et</Button>
        <Button type="button" variant="ghost" onClick={()=>dialog.current?.close()}>Ləğv et</Button>
      </form>
    </dialog>
    {(name||query)&&<nav className="applied-filters" aria-label="Tətbiq olunan filtrlər">
      {name&&<Link scroll={false} href={catalogHref(query,"")} aria-label={`${name} filtrini sil`}>{name} ×</Link>}
      {query&&<Link scroll={false} href={catalogHref("",category)} aria-label={`${query} axtarışını sil`}>{query} ×</Link>}
    </nav>}
  </>;
}
