import { z } from "zod";

// No implicit contact, privacy, reference or records-retention policy.
const config=z.object({
  QUOTE_CONTACT_MODE:z.enum(["email","phone","both","either"]),
  QUOTE_REFERENCE_MODE:z.enum(["offers-only","allow-reviewed-references"]),
  QUOTE_NOTICE_VERSION:z.string().trim().min(1).max(100),
  QUOTE_NOTICE_AZ:z.string().trim().min(10).max(4000),
  QUOTE_RETENTION_POLICY_ID:z.string().trim().min(1).max(100),
});
export function quotePolicy(env:NodeJS.ProcessEnv=process.env) {
  if (process.env.AZURAPC_MVP_SEALED === "1" || env.AZURAPC_ENV!=="test" || env.QUOTE_REFERENCE_MODE!=="offers-only") return null;
  const result=config.safeParse(env);
  if(env.QUOTE_SUBMISSION_ENABLED!=="true" || !result.success) return null;
  const c=result.data;
  return {channel:c.QUOTE_CONTACT_MODE,references:c.QUOTE_REFERENCE_MODE,version:c.QUOTE_NOTICE_VERSION,notice:c.QUOTE_NOTICE_AZ,retentionPolicyId:c.QUOTE_RETENTION_POLICY_ID};
}
export type QuotePolicy=NonNullable<ReturnType<typeof quotePolicy>>;
