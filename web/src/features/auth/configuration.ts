import { localOrigin, productionOrigin } from "../../lib/runtime-boundary";
import { featureEnabled } from "../../lib/activation";

/** Server configuration parser. Never return this object to a browser. */
export function authenticationConfiguration(env: Record<string, string | undefined>) {
  const deployment = env.AZURAPC_ENV ?? "development";
  if (!["development", "test", "production"].includes(deployment)) throw new Error("AZURAPC_ENV düzgün deyil.");
  if (!env.BETTER_AUTH_URL) throw new Error("BETTER_AUTH_URL təyin edilməlidir.");
  let url: URL;
  try { url = new URL(env.BETTER_AUTH_URL); } catch { throw new Error("BETTER_AUTH_URL düzgün deyil."); }
  if (url.username || url.password || url.search || url.hash || url.pathname !== "/") {
    throw new Error("BETTER_AUTH_URL yalnız tətbiqin başlanğıc ünvanı olmalıdır.");
  }
  if (deployment === "production") {
    if (url.origin !== productionOrigin) {
      throw new Error("İstehsal mühiti üçün HTTPS ünvanı tələb olunur.");
    }
  } else if (url.protocol !== "http:" || url.hostname !== "127.0.0.1") {
    throw new Error("Yerli mühit yalnız http://127.0.0.1 ünvanından istifadə etməlidir.");
  }
  const clientId = env.GOOGLE_CLIENT_ID?.trim();
  const clientSecret = env.GOOGLE_CLIENT_SECRET?.trim();
  if (Boolean(clientId) !== Boolean(clientSecret)) throw new Error("Google giriş konfiqurasiyası natamamdır.");
  const googleConfigured = Boolean(clientId && clientSecret);
  const canonical = deployment === "production" || url.origin === localOrigin;
  const preview = /^47\d\d$/.test(url.port) || url.port === "49182";
  const fixture = process.env.NODE_ENV === "test" && process.env.AZURAPC_MVP_SEALED !== "1" && deployment === "test";
  const googleEnabled = canonical && googleConfigured && env.GOOGLE_AUTH_ENABLED === "true" &&
    (fixture || featureEnabled("google", env));
  return {
    baseURL: url.origin, trustedOrigins: [url.origin], secureCookies: url.protocol === "https:",
    googleConfigured,
    googleEnabled,
    googleCallback: canonical ? `${url.origin}/api/auth/callback/google` : undefined,
    cookiePrefix: preview ? `azurapc-${url.port}` : "better-auth",
    clientId: googleEnabled ? clientId : undefined, clientSecret: googleEnabled ? clientSecret : undefined,
  };
}
