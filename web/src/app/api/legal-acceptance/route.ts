import { z } from "zod";
import { authenticationConfiguration } from "@/features/auth/configuration";
import { legalAcceptanceEnabled, recordLegalAcceptance } from "@/features/legal/acceptance";
import { getServerSession } from "@/lib/session";

import { receiptVersions } from "@/features/legal/acceptance";
export async function POST(request: Request) {
  const { baseURL } = authenticationConfiguration(process.env);
  if (!legalAcceptanceEnabled() || request.headers.get("origin") !== baseURL || request.headers.get("sec-fetch-site") === "cross-site") return new Response(null, { status: 403 });
  const session = await getServerSession(request.headers);
  if (!session) return new Response(null, { status: 401 });
  if (session.user.role === "admin") return new Response(null, { status: 204 });
  const documents = receiptVersions();
  const input = z.strictObject({terms:z.literal(documents.terms.version).optional(),
    privacy:z.literal(documents.privacy.version).optional()}).refine(data=>Boolean(data.terms||data.privacy));
  const parsed=input.safeParse(await request.json().catch(()=>null));
  if(!parsed.success) return new Response(null,{status:422});
  try {
    await recordLegalAcceptance(session.user.id,Object.keys(parsed.data) as ("terms"|"privacy")[]);
    return new Response(null,{status:204});
  } catch { return new Response(null,{status:503}); }
}
