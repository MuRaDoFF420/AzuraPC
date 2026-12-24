import { sql } from "drizzle-orm";
import { z } from "zod";
import { selections, type Selection } from "@/features/pc-builder/selection";
import { resolveSelection, type ReviewedBuild } from "@/features/pc-builder/resolve";
import { scoped, absent, conflict, fingerprint, WorkflowError, type Actor, type Tx } from "./server";
import { quotePolicy } from "./quote-policy";
import type { Status } from "./quote-contract";

export const previewInput=z.strictObject({lines:selections});
export const quoteInput=z.strictObject({
  lines:selections,requestKey:z.uuid(),reviewKey:z.string().regex(/^[0-9a-f]{64}$/),consent:z.literal(true),
  unknownAck:z.boolean(),email:z.email().max(254).optional(),phone:z.string().regex(/^\+?[0-9][0-9 ()-]{5,20}[0-9]$/).optional(),
  message:z.string().trim().max(2000).default(""),
});
function activePolicy(){const p=quotePolicy();if(!p)throw new WorkflowError(503,"Təklif sorğularının qəbulu hazırda açıq deyil.");return p;}
async function prepare(lines:Selection[],tx:Tx){
  const policy=activePolicy(),review=await resolveSelection(lines,tx);
  const reasons=review.issues.map(i=>i.reason);
  const offers=(await tx.execute<{id:string;version:string;evidence_id:string;price_qepik:number;stock_quantity:number}>(sql`
    select * from workspace.quote_eligible where id in
    (select value::uuid from jsonb_array_elements_text(${JSON.stringify(lines.map(l=>l.id))}::jsonb))`)).rows;
  for(const {product:p,quantity} of review.items){
    const offer=offers.find(o=>o.id===p.id);
    if(!offer || p.selectionType!=="offer" || p.commercialProvenance!=="commercial" ||
      offer.price_qepik!==p.price_qepik || offer.stock_quantity!==p.stock_quantity || quantity>offer.stock_quantity)
      reasons.push("Yalnız təsdiqlənmiş satış qiyməti və stoku olan məhsullar üçün sorğu göndərmək olar.");
    else Object.assign(p,{listingVersion:offer.version,evidenceId:offer.evidence_id});
  }
  for(const f of review.findings) if(f.state==="incompatible") reasons.push(f.reasonAz);
  if(review.missing && policy.references==="offers-only") reasons.push("Sorğu üçün bütün hissələrə dərc edilmiş mağaza təklifi lazımdır.");
  return {policy,review,reasons,reviewKey:fingerprint([policy,review]),needsReview:review.findings.some(f=>f.state==="unknown")};
}
export const previewQuote=(actor:Actor,lines:Selection[])=>scoped(actor,tx=>prepare(lines,tx));
export type QuotePreview=Awaited<ReturnType<typeof previewQuote>>;
export function submitQuote(actor:Actor,input:z.infer<typeof quoteInput>){
  return scoped(actor,async tx=>{
    activePolicy();
    const {requestKey,...content}=input,hash=fingerprint(content);
    const prior=(await tx.execute<{id:string;hash:string}>(sql`select id,request_hash as hash from workspace.quote_request where owner_id=${actor.user.id} and request_key=${requestKey}::uuid`)).rows[0];
    if(prior){if(prior.hash!==hash)throw conflict();return {id:prior.id};}
    const {review,policy,reasons,reviewKey,needsReview}=await prepare(input.lines,tx);
    if(reasons.length)throw new WorkflowError(422,reasons[0]);
    if(reviewKey!==input.reviewKey)throw new WorkflowError(409,"Qiymət, qiymətin mənbəyi, uyğunluq və ya şərtlər dəyişib. Yığımı yenidən nəzərdən keçirin.");
    if(needsReview && !input.unknownAck)throw new WorkflowError(422,"Yoxlanmalı uyğunluq nəticələrini təsdiqləyin.");
    const email=Boolean(input.email),phone=Boolean(input.phone);
    if(!(policy.channel==="either"?(email||phone):policy.channel==="both"?(email&&phone):policy.channel==="email"?(email&&!phone):(phone&&!email)))
      throw new WorkflowError(422,"Göstərilən əlaqə üsuluna uyğun məlumat daxil edin.");
    const rate=(await tx.execute(sql`select count(*)::int as n from workspace.quote_request where owner_id=${actor.user.id} and created_at>now()-interval '10 minutes'`)).rows[0].n;
    if(Number(rate)>=5)throw new WorkflowError(429,"Qısa müddətdə çox sorğu göndərilib. Bir qədər sonra yenidən cəhd edin.");
    const snapshot={items:review.items,subtotal:review.subtotal,total:review.total,missing:review.missing,findings:review.findings};
    return (await tx.execute<{id:string}>(sql`insert into workspace.quote_request(owner_id,request_key,request_hash,contact,message,consent_version,consent_notice,snapshot,needs_review,unknown_ack,retention_policy_id)
      values(${actor.user.id},${requestKey}::uuid,${hash},${JSON.stringify({email:input.email,phone:input.phone})}::jsonb,${input.message},${policy.version},${policy.notice},${JSON.stringify(snapshot)}::jsonb,${needsReview},${input.unknownAck},${policy.retentionPolicyId}) returning id`)).rows[0];
  },true);
}
export type QuoteSummary={id:string;createdAt:string;needsReview:boolean;status:Status};
export type QuoteEvent={seq:number;status:Status;reply:string;createdAt:string};
export type QuoteRecord=QuoteSummary & {ownerId:string;contact:{email?:string;phone?:string};message:string;consentVersion:string;consentAt:string;unknownAck:boolean;snapshot:Omit<ReviewedBuild,"issues">};
export const listQuotes=(actor:Actor,offset:number)=>scoped(actor,async tx=>{
  const rows=(await tx.execute<QuoteSummary>(sql`select q.id,q.created_at as "createdAt",q.needs_review as "needsReview",coalesce(e.status,'new') status from workspace.quote_request q
    left join lateral(select status from workspace.quote_event where quote_id=q.id order by seq desc limit 1)e on true
    order by q.created_at desc,q.id limit 21 offset ${offset}`)).rows;
  return {items:rows.slice(0,20),more:rows.length>20};
});
export const readQuote=(actor:Actor,id:string)=>scoped(actor,async tx=>{
  const record=(await tx.execute<Omit<QuoteRecord,"status">>(sql`select id,owner_id as "ownerId",contact,message,created_at as "createdAt", consent_version as "consentVersion",consent_at as "consentAt",unknown_ack as "unknownAck",needs_review as "needsReview",snapshot from workspace.quote_request where id=${id}::uuid`)).rows[0];
  if(!record)throw absent();
  const events=(await tx.execute<QuoteEvent>(sql`select seq,status,reply,created_at as "createdAt" from workspace.quote_event where quote_id=${id}::uuid order by seq`)).rows;
  return {...record,status:events.at(-1)?.status ?? "new" as Status,events};
});
