import { toNextJsHandler } from "better-auth/next-js";
import { auth } from "@/lib/auth";
import { NextRequest } from "next/server";

const handler=toNextJsHandler(auth);
function allowed(req:Request) {
  const base=new URL(process.env.BETTER_AUTH_URL!);
  const host=req.headers.get("host"),forwarded=req.headers.get("x-forwarded-host");
  const protocol=req.headers.get("x-forwarded-proto");
  return host===base.host && (!forwarded || forwarded===base.host) &&
    (!protocol || `${protocol}:`===base.protocol) &&
    (req.method==="GET" || req.headers.get("origin")===base.origin);
}
export async function GET(req:Request) {
  if (!allowed(req)) return new Response(null,{status:403});
  const url = new URL(req.url);
  if (url.pathname === "/api/auth/callback/google" && url.searchParams.get("state")?.startsWith("reauth.")) {
    if (url.searchParams.getAll("state").length !== 1) return new Response(null,{status:400});
    const danger = await import("@/app/api/account/danger/[method]/route");
    return danger.GET(new NextRequest(req),{params:Promise.resolve({method:"google"})});
  }
  return handler.GET(req);
}
export const POST=(req:Request)=>allowed(req)?handler.POST(req):new Response(null,{status:403});
