import { authenticationConfiguration } from "@/features/auth/configuration";
import { providerIdentityReady } from "@/features/auth/provider-readiness";
export const dynamic = 'force-dynamic';
export async function GET() {
  let google = false;
  if (authenticationConfiguration(process.env).googleEnabled) {
    google = await providerIdentityReady();
  }
  return Response.json({ google }, { headers: { "Cache-Control": "no-store" } });
}
