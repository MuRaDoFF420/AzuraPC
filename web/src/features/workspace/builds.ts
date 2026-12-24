import { sql } from "drizzle-orm";
import { z } from "zod";
import type { HardwareCategory } from "@/features/catalog/specifications";
import { resolveSelection } from "@/features/pc-builder/resolve";
import { selections, type Selection } from "@/features/pc-builder/selection";
import { scoped, absent, conflict, fingerprint, WorkflowError, type Actor } from "./server";

const fields = {name:z.string().trim().min(1).max(100), lines:selections};
export const newBuild=z.strictObject({...fields,requestKey:z.uuid()});
export const editBuild=z.strictObject({...fields,version:z.number().int().positive()});
export const deleteBuild=z.strictObject({version:z.number().int().positive(),confirmed:z.literal(true)});
export type BuildHead={id:string;name:string;version:number;updatedAt:string};
export type StoredLine=Selection & {canonicalId:string;category:HardwareCategory;label:string};
export function listBuilds(actor:Actor,offset:number) {
  return scoped(actor,async tx=>{
    const rows=await tx.execute<BuildHead>(sql`select id,name,version,updated_at as "updatedAt" from workspace.saved_build order by updated_at desc,id limit 21 offset ${offset}`);
    return {items:rows.rows.slice(0,20),more:rows.rows.length>20};
  });
}
export function readBuild(actor:Actor,id:string) {
  return scoped(actor,async tx=>{
    const head=(await tx.execute<BuildHead>(sql`select id,name,version,updated_at as "updatedAt" from workspace.saved_build where id=${id}::uuid for share`)).rows[0];
    if (!head) throw absent();
    const lines=(await tx.execute<StoredLine>(sql`select coalesce(offer_id,canonical_id) as id,canonical_id as "canonicalId",category,label,quantity,
      case when offer_id is null then 'reference' else 'offer' end as "selectionType" from workspace.build_item where build_id=${id}::uuid order by ordinal`)).rows;
    return {...head,lines,review:await resolveSelection(lines,tx)};
  });
}
export function saveBuild(actor:Actor,input:z.infer<typeof newBuild>|z.infer<typeof editBuild>,id?:string) {
  return scoped(actor,async tx=>{
    const hash=fingerprint([input.name,input.lines]);
    let head: {id:string;version:number};
    if ("requestKey" in input) {
      const prior=(await tx.execute<{id:string;version:number;hash:string}>(sql`select id,version,request_hash as hash from workspace.saved_build where request_key=${input.requestKey}::uuid`)).rows[0];
      if (prior) { if (prior.hash!==hash) throw conflict(); return {id:prior.id,version:prior.version}; }
    } else {
      const old=(await tx.execute(sql`select version from workspace.saved_build where id=${id}::uuid for update`)).rows[0];
      if (!old) throw absent();
      if (old.version!==input.version) throw conflict();
    }
    const review=await resolveSelection(input.lines,tx);
    if (review.issues.length) throw new WorkflowError(422,review.issues[0].reason);
    if ("requestKey" in input) {
      head=(await tx.execute<{id:string;version:number}>(sql`insert into workspace.saved_build(owner_id,name,request_key,request_hash)
        values(${actor.user.id},${input.name},${input.requestKey}::uuid,${hash}) returning id,version`)).rows[0];
    } else {
      head=(await tx.execute<{id:string;version:number}>(sql`update workspace.saved_build set name=${input.name},version=version+1,updated_at=now() where id=${id}::uuid returning id,version`)).rows[0];
      await tx.execute(sql`delete from workspace.build_item where build_id=${id}::uuid`);
    }
    const rows=review.items.map(({product:p,quantity},ordinal)=>({ordinal,canonical_id:p.canonicalId,offer_id:p.selectionType==="offer"?p.id:null,category:p.category,label:`${p.manufacturer} ${p.model}`,quantity}));
    await tx.execute(sql`insert into workspace.build_item(build_id,ordinal,canonical_id,offer_id,category,label,quantity)
      select ${head.id}::uuid,x.* from jsonb_to_recordset(${JSON.stringify(rows)}::jsonb)
      x(ordinal smallint,canonical_id uuid,offer_id uuid,category catalog.category,label text,quantity smallint)`);
    return head;
  },true);
}
export function removeBuild(actor:Actor,id:string,version:number) {
  return scoped(actor,async tx=>{
    const old=(await tx.execute(sql`select version from workspace.saved_build where id=${id}::uuid for update`)).rows[0];
    if (!old) throw absent();
    if (old.version!==version) throw conflict();
    await tx.execute(sql`delete from workspace.saved_build where id=${id}::uuid`);
    return {id};
  },true);
}
