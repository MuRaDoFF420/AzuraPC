"use client";
import { useState } from "react";
import { PLACEHOLDER_VISUAL_NOTICE } from "@/features/media/placeholder-notice";
import type { CommercialProvenance } from "./commercial-provenance";
import { CategoryDiagram } from "./category-diagram";

type VisualProps = {id:string;manufacturer?:string;model?:string;visualState?:"placeholder"|"product_image"|"unavailable"|null;
  category?:string;commercialProvenance?:CommercialProvenance|null;
  width:number;height:number;adminVersion?:string;draft?:boolean;compact?:boolean};

export function ProductVisual(props:VisualProps){
  return <Media key={`${props.id}:${props.visualState}:${props.adminVersion}`} {...props}/>;
}

function Media({id,manufacturer,model,visualState,width,height,adminVersion,draft,compact,category,commercialProvenance}:VisualProps){
  const [state,setState]=useState<"loading"|"loaded"|"failed">("loading");
  const photo=visualState==="product_image";
  const demo=visualState==="placeholder";
  const src=adminVersion?`/api/admin/products/${id}/image?v=${adminVersion}`:`/api/products/${id}/image`;
  const alt=adminVersion?(draft?"Qaralama məhsulun şəkli":"Məhsulun şəkli"):`${manufacturer} ${model}`;
  const note=demo?PLACEHOLDER_VISUAL_NOTICE:!photo?"Şəkil əlavə edilməyib.":state==="failed"?"Şəkil açılmadı":state==="loading"?"Yüklənir…":"";
  return <figure className={`media-frame${compact?" compact":""}`} data-media={photo?state:demo?"demo":"missing"}>
    <div className="media-slot">
      {(!photo||state!=="loaded") && <svg aria-hidden="true" viewBox="0 0 96 80" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round">
        <CategoryDiagram category={demo && !adminVersion && commercialProvenance === "demonstration" ? category : undefined} />
      </svg>}
      {photo&&state!=="failed"&&
        // Private media must bypass the shared optimizer.
        // eslint-disable-next-line @next/next/no-img-element
        <img width={width} height={height} src={src} alt={alt} style={{opacity:state==="loaded"?1:0}}
          ref={node=>{if(node?.complete && state==="loading")setState(node.naturalWidth?"loaded":"failed")}}
          onLoad={()=>setState("loaded")} onError={()=>setState("failed")}/>}
    </div>
    {note&&<figcaption>{compact&&demo?"Nümayiş vizualı":note}</figcaption>}
  </figure>;
}
