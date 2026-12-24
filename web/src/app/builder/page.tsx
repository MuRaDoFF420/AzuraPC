import { Storefront } from "@/components/layout/storefront";
import { Builder } from "@/features/pc-builder/builder";
import { headers } from "next/headers";
import { getServerSession } from "@/lib/session";
import { customerPage,pageData } from "@/features/workspace/pages";
import { uuid } from "@/features/workspace/server";
import { readBuild } from "@/features/workspace/builds";
import { quotePolicy } from "@/features/workspace/quote-policy";

export const metadata = { title: "PC yığ | AzuraPC" };

export default async function BuilderPage({searchParams}:{searchParams:Promise<{saved?:string;resume?:string}>}) {
  const {saved,resume}=await searchParams;
  const actor=saved?await customerPage(`/builder?saved=${encodeURIComponent(saved)}`):await getServerSession(await headers());
  const initial=saved && actor ? await pageData(()=>readBuild(actor,uuid(saved))) : null;
  if(saved && !initial) return <Storefront><p role="alert">Saxlanmış yığım yüklənmədi.</p></Storefront>;
  return <Storefront><Builder key={`${saved ?? "new"}:${resume ?? ""}`} intake={!!quotePolicy()} role={actor?.user.role} email={actor?.user.email} initial={initial ?? undefined} resume={resume==="1"}/></Storefront>;
}
