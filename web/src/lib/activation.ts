// Server-only runtime settings. A request cannot select these settings. Next's
// startup hook checks the matching maintenance-owned approval before serving.
type Environment = Record<string, string | undefined>;
export const localOrigin = "http://127.0.0.1:3000";
export const productionOrigin = "https://azurapc.site";
export const rehearsalOrigin = "http://127.0.0.1:49182";
export const gmailSender = "azurapcofficial@gmail.com";
const flag = {
  google: "GOOGLE_AUTH_ENABLED", recovery: "RECOVERY_DELIVERY",
  legal: "LEGAL_ACCEPTANCE_ENFORCED", lifecycle: "ACCOUNT_LIFECYCLE_ENABLED", deletion: "CUSTOMER_DELETION_ENABLED",
} as const;
export type Feature = keyof typeof flag;
const fail = (): never => { throw new Error("Aktivləşdirmə konfiqurasiyası təsdiqlənməyib."); };

export function activation(env: Environment) {
  const test = env.AZURAPC_ENV === "test";
  const live = env.AZURAPC_ENV === "production";
  const origin = live ? productionOrigin : test ? (env.BETTER_AUTH_URL || rehearsalOrigin) : localOrigin;
  const features = {
    google: env.GOOGLE_AUTH_ENABLED === "true",
    legal: env.LEGAL_ACCEPTANCE_ENFORCED === "true",
    lifecycle: env.ACCOUNT_LIFECYCLE_ENABLED === "true",
    deletion: env.CUSTOMER_DELETION_ENABLED === "true",
    recovery: Boolean(env.RECOVERY_DELIVERY),
  };
  const active = Object.values(features).some(Boolean);
  if (features.deletion && (!features.lifecycle || !features.legal)) fail();
  if (features.legal !== Boolean(env.AZURAPC_LEGAL_REGISTRY)) fail();
  for (const key of [flag.google,flag.legal,flag.lifecycle,flag.deletion]) {
    if (env[key] !== undefined && !["true","false"].includes(env[key]!)) fail();
  }
  if (active) {
    if (process.env.AZURAPC_MVP_SEALED !== "1" ||
        !["production","development","test"].includes(env.AZURAPC_ENV ?? "") ||
        env.BETTER_AUTH_URL !== origin || env.QUOTE_SUBMISSION_ENABLED !== "false" ||
        !/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(env.AZURAPC_ACTIVATION_ID ?? "") ||
        !env.BETTER_AUTH_SECRET || env.BETTER_AUTH_SECRET.length < 32 ||
        !env.DATABASE_URL?.startsWith("postgresql://azurapc_runtime:")) fail();
  } else if (env.AZURAPC_ACTIVATION_ID) fail();
  if (features.google) {
    if (test || !/^[a-zA-Z0-9_-]+\.apps\.googleusercontent\.com$/.test(env.GOOGLE_CLIENT_ID ?? "") ||
        !/^\S{16,}$/.test(env.GOOGLE_CLIENT_SECRET ?? "") ||
        env.GOOGLE_CLIENT_SECRET === env.BETTER_AUTH_SECRET) fail();
  } else if (env.GOOGLE_CLIENT_ID || env.GOOGLE_CLIENT_SECRET) fail();
  if (features.recovery && !test) {
    if (env.RECOVERY_DELIVERY !== "gmail" || env.GMAIL_SMTP_USER !== gmailSender ||
        !/^[A-Za-z0-9]{16}$/.test(env.GMAIL_APP_PASSWORD ?? "")) fail();
  } else if (env.GMAIL_SMTP_USER || env.GMAIL_APP_PASSWORD ||
             (features.recovery && env.RECOVERY_DELIVERY !== "loopback")) fail();
  if (features.lifecycle) {
    const executor = env.ACCOUNT_LIFECYCLE_DATABASE_URL ?? "";
    if (!/^postgresql:\/\/azurapc_lifecycle_executor:[a-f0-9]{64}@/.test(executor) ||
        executor.split("@")[1] !== env.DATABASE_URL?.split("@")[1] ||
        executor.split("@").length !== 2 ||
        new URL(executor).password === decodeURIComponent(new URL(env.DATABASE_URL!).password)) fail();
  } else if (env.ACCOUNT_LIFECYCLE_DATABASE_URL) fail();
  return { ...features, active, origin, test };
}

export function featureEnabled(name: Feature, env: Environment = process.env) {
  if (process.env.AZURAPC_MVP_SEALED !== "1" || !env.AZURAPC_ACTIVATION_ID) return false;
  return activation(env)[name];
}
