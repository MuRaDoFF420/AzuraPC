import { createHmac, randomBytes, randomUUID } from "node:crypto";
import { sql } from "drizzle-orm";
import { db } from "@/db/connection";
import { auth } from "@/lib/auth";
import { sendRecovery } from "./recovery-mail";
import { lifecycleEnabled } from "./customer-danger-policy";

function digest(...values:string[]) {
  return createHmac("sha256",process.env.BETTER_AUTH_SECRET!).update(JSON.stringify(["azura-recovery-v1",...values])).digest("hex");
}

// Fixed-duration counters live alongside other expiring verification data.
// No reliance on spoofable forwarding headers or an individual Node worker.
export async function allowed(action:"request"|"reset",key:string) {
  return db.transaction(async tx=>{
    const bump=async(bucket:string,limit:number)=>{
      const id=`az-rate:${digest(action,bucket)}`;
      const result=await tx.execute(sql`
        insert into public.verification as v (id,identifier,value,created_at,updated_at,expires_at)
        values (${id},'az-rate','1',now(),now(),now()+interval '10 minutes')
        on conflict (id) do update set updated_at=now(),
          value=case when v.expires_at<=now() then '1' else (v.value::int+1)::text end,
          expires_at=case when v.expires_at<=now() then now()+interval '10 minutes' else v.expires_at end
        where v.expires_at<=now() or v.value::int < ${limit} returning id`);
      return result.rowCount===1;
    };
    if(!await bump("total",action==="request"?100:180)) return false;
    await tx.execute(sql`delete from public.verification where expires_at<=now()
      and (identifier='az-rate' or identifier like 'az-reset:%')`);
    return bump(`item:${key}`,action==="request"?3:8);
  });
}

type Identity={user_id:string; id:string; email:string; name:string; password:string};
const binding=(row:Identity)=>digest("credential",row.user_id,row.id,row.email,row.password);
const credential=sql`select a.id,a.user_id,a.password,u.email,u.name from public.account a
  join public."user" u on u.id=a.user_id where a.provider_id='credential' and a.password is not null and a.password<>''
  ${lifecycleEnabled(process.env) ? sql`and not u.suspended` : sql``}`;

export async function issue(email:string) {
  const token=randomBytes(32).toString("base64url");
  const id=randomUUID();
  const identifier=`az-reset:${digest("link",token)}`;
  const recipient=await db.transaction(async tx=>{
    const row=(await tx.execute<Identity>(sql`${credential} and u.email=${email} for update of a`)).rows[0];
    if(!row) return null;
    const value=`${row.user_id}:${binding(row)}`;
    await tx.execute(sql`insert into public.verification(id,identifier,value,created_at,updated_at,expires_at)
      values (${id},${identifier},${value},now(),now(),now()+interval '15 minutes')`);
    return {email:row.email,name:row.name};
  });
  if(!recipient) return;
  try { await sendRecovery(recipient.email,token,recipient.name); }
  catch {
    await db.execute(sql`delete from public.verification where id=${id} and identifier=${identifier}`);
    throw Error("Bərpa məktubu göndərilmədi.");
  }
}

export async function redeem(token:string,password:string) {
  const identifier=`az-reset:${digest("link",token)}`;
  const ctx=await auth.$context;
  const {minPasswordLength,maxPasswordLength}=ctx.password.config;
  if(password.length<minPasswordLength || password.length>maxPasswordLength) return false;
  const found=await db.execute(sql`select id from public.verification where identifier=${identifier} and expires_at>now()`);
  if(!found.rowCount) return false;
  const hashed=await ctx.password.hash(password);
  return db.transaction(async tx=>{
    const proof=(await tx.execute<{value:string}>(sql`select value from public.verification
      where identifier=${identifier} and expires_at>clock_timestamp()`)).rows[0];
    if(!proof) return false;
    const [userId,stamp]=proof.value.split(":");
    const row=(await tx.execute<Identity>(sql`${credential} and a.user_id=${userId} for update of a,u`)).rows[0];
    if(!row || stamp!==binding(row)) return false;
    const spent=await tx.execute(sql`delete from public.verification where identifier=${identifier}
      and value=${proof.value} and expires_at>clock_timestamp() returning id`);
    if(spent.rowCount!==1) return false;
    const changed=await tx.execute(sql`update public.account set password=${hashed}, updated_at=now()
      where id=${row.id} and provider_id='credential' and user_id=${userId} returning id`);
    if(changed.rowCount!==1) throw Error("Şifrə yenilənmədi.");
    await tx.execute(sql`delete from public.session where user_id=${userId}`);
    await tx.execute(sql`delete from public.verification where identifier like 'az-reset:%' and value=${proof.value}`);
    return true;
  });
}
