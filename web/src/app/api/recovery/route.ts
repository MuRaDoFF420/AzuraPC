import { after } from "next/server";
import { z } from "zod";
import { body, WorkflowError } from "@/features/workspace/server";
import { allowed, issue, redeem } from "@/features/auth/recovery";
import { delivery } from "@/features/auth/recovery-mail";
import { authenticationConfiguration } from "@/features/auth/configuration";

const schema=z.discriminatedUnion("action",[
  z.strictObject({action:z.literal("request"),email:z.string().trim().toLowerCase().max(254).pipe(z.email())}),
  z.strictObject({action:z.literal("reset"),token:z.string().regex(/^[A-Za-z0-9_-]{43}$/),
    password:z.string().min(8).max(128),confirmation:z.string().min(8).max(128)}),
]);
function reply(status:number) {
  return new Response(null,{status,headers:{"Cache-Control":"private, no-store","Referrer-Policy":"no-referrer"}});
}

export async function POST(request:Request) {
  const origin=authenticationConfiguration(process.env).baseURL;
  if(request.headers.get("origin")!==origin || request.headers.get("sec-fetch-site")==="cross-site" ||
    new URL(request.url).search) return reply(403);
  try {
    const input=await body(request,schema);
    if(!delivery()) return reply(503);
    if(input.action==="request") {
      if(!await allowed("request",input.email)) return reply(429);
      // Respond before any account lookup or SMTP activity, including for social-only users.
      after(async ()=>{
        try { await issue(input.email); }
        catch { console.error("Şifrə bərpası üçün məktub hazırlamaq mümkün olmadı."); }
      });
      return reply(202);
    }
    if(input.password!==input.confirmation) return reply(422);
    if(!await allowed("reset",input.token)) return reply(429);
    return reply(await redeem(input.token,input.password)?204:400);
  } catch(error) {
    return reply(error instanceof WorkflowError?error.status:503);
  }
}
