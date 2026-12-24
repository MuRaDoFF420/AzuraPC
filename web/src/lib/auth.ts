import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { db } from "@/db/connection";
import * as schema from "@/db/schema";
import { APIError, createAuthMiddleware, getSessionFromCtx } from "better-auth/api";
import { authenticationConfiguration } from "@/features/auth/configuration";
import { providerIdentityReady } from "@/features/auth/provider-readiness";
import { sql } from "drizzle-orm";
import { lifecycleEnabled } from "@/features/auth/customer-danger-policy";
import { legalAcceptanceEnabled, recordLegalAcceptance, receiptVersions } from "@/features/legal/acceptance";

const configuration = authenticationConfiguration(process.env);
const baseURL = configuration.baseURL;
const secret = process.env.BETTER_AUTH_SECRET;
if (!secret || secret.length < 32) throw new Error("BETTER_AUTH_SECRET ən azı 32 simvol olmalıdır.");

export const auth = betterAuth({
  baseURL,
  secret,
  trustedOrigins: configuration.trustedOrigins,
  // The stock reset handler can create a credential on a social-only account.
  // Only the credential-bound, update-only recovery endpoint may spend our links.
  disabledPaths: ["/request-password-reset", "/reset-password"],
  socialProviders: configuration.googleEnabled ? { google: {
    clientId: configuration.clientId!, clientSecret: configuration.clientSecret!,
    redirectURI: configuration.googleCallback,
    scope: ["openid", "email", "profile"], prompt: "select_account",
    accessType: "online", includeGrantedScopes: false,
  } } : {},
  account: { encryptOAuthTokens: true, accountLinking: {
    enabled: true, disableImplicitLinking: true, trustedProviders: [],
    allowDifferentEmails: false, allowUnlinkingAll: false, updateUserInfoOnLink: false,
  } },
  hooks: { before: createAuthMiddleware(async (ctx) => {
    if (ctx.request && ctx.request.method !== "GET") {
      const origin=ctx.request.headers.get("origin");
      if ((origin && origin!==baseURL) || ctx.request.headers.get("sec-fetch-site")==="cross-site") {
        throw new APIError("FORBIDDEN",{message:"Sorğunun mənbəyinə icazə verilmir."});
      }
    }
    if (ctx.path === "/sign-up/email") {
      const name = typeof ctx.body?.name === "string" ? ctx.body.name.trim() : "";
      if (name.length < 2 || name.length > 120) {
        throw new APIError("BAD_REQUEST", { message: "Ad və soyad 2–120 simvoldan ibarət olmalıdır." });
      }
      ctx.body.name = name;
    }
    if (["/sign-in/social", "/link-social", "/unlink-account"].includes(ctx.path)) {
      const origin = ctx.headers?.get("origin");
      if (origin && !configuration.trustedOrigins.includes(origin)) {
        throw new APIError("FORBIDDEN", { message: "Sorğunun mənbəyinə icazə verilmir." });
      }
    }
    if (["/sign-in/social", "/link-social"].includes(ctx.path)) {
      for (const field of ["callbackURL", "errorCallbackURL", "newUserCallbackURL"]) {
        const value = ctx.body?.[field];
        if (value === undefined) continue;
        if (typeof value !== "string" || /[\\\u0000-\u0020]/.test(value) || new URL(value, baseURL).origin !== baseURL) {
          throw new APIError("FORBIDDEN", { message: "Geri dönüş ünvanı düzgün deyil." });
        }
      }
      if (!configuration.googleEnabled) throw new APIError("SERVICE_UNAVAILABLE", { message: "Google girişi hazırda aktiv deyil." });
      if (ctx.body?.provider !== "google" || ctx.body?.idToken || ctx.body?.scopes || ctx.body?.additionalParams) {
        throw new APIError("BAD_REQUEST", { message: "Google giriş sorğusu düzgün deyil." });
      }
      if (!await providerIdentityReady()) throw new APIError("SERVICE_UNAVAILABLE", { message: "Google girişi aktivləşdirilməyib." });
    }
    if (ctx.path === "/sign-up/email" && legalAcceptanceEnabled()) {
      const documents = receiptVersions();
      if (ctx.body?.terms !== documents.terms.version || ctx.body?.privacy !== documents.privacy.version) {
        throw new APIError("BAD_REQUEST", { message: "İstifadə şərtlərini və Məxfilik siyasətini qəbul edin." });
      }
    }
    if (["/link-social", "/unlink-account"].includes(ctx.path)) {
      const current = await getSessionFromCtx(ctx, { disableCookieCache: true });
      if (!current) throw new APIError("UNAUTHORIZED", { message: "Hesaba daxil olun." });
      if (Date.now() - new Date(current.session.createdAt).getTime() > 900_000) {
        throw new APIError("FORBIDDEN", { message: "Təhlükəsizlik üçün yenidən daxil olun." });
      }
      if (ctx.path === "/unlink-account") {
        const methods = await ctx.context.internalAdapter.findAccounts(current.user.id);
        if (!methods.some((method) => method.id === ctx.body?.accountId && method.providerId === "google") ||
            !methods.some((method) => method.providerId === "credential" && Boolean(method.password))) {
          throw new APIError("BAD_REQUEST", { message: "Google yalnız işlək şifrə girişi saxlanıldıqda ayrıla bilər." });
        }
      }
    }
  }) },
  database: drizzleAdapter(db, { provider: "pg", schema }),
  databaseHooks: lifecycleEnabled(process.env) || legalAcceptanceEnabled() ? {
    session: { create: {
      after: async (created,context)=>{
        if (context?.path === "/sign-up/email" && legalAcceptanceEnabled())
          await recordLegalAcceptance(created.userId,["terms","privacy"]);
      },
      before: async session => {
      if (!lifecycleEnabled(process.env)) return;
      // Friendly refusal on normal sign-in. The DB trigger also covers races
      // with suspension and requests from other workers.
      const result = await db.execute(sql`select suspended from public."user" where id=${session.userId}`);
      if (result.rows[0]?.suspended) throw new APIError("FORBIDDEN", { message: "Hesaba giriş dayandırılıb." });
    } } },
  } : undefined,
  emailAndPassword: { enabled: true, minPasswordLength: 8, maxPasswordLength: 128, autoSignIn: true, revokeSessionsOnPasswordReset: true },
  user: {
    additionalFields: { role: { type: "string", input: false, defaultValue: "customer" } },
    validateUserInfo: async ({ user, source }, ctx) => {
      if (source.action !== "link-account") return;
      const current = await getSessionFromCtx(ctx, { disableCookieCache: true });
      if (!current || current.user.id !== user.id || Date.now() - new Date(current.session.createdAt).getTime() > 900_000) {
        return { error: "recent_authentication_required", errorDescription: "Yenidən daxil olun və hesabı əlaqələndirin." };
      }
    },
  },
  session: { freshAge: 900, cookieCache: { enabled: false } },
  advanced: { useSecureCookies: configuration.secureCookies, cookiePrefix: configuration.cookiePrefix,
    defaultCookieAttributes: { httpOnly: true, sameSite: "lax", path: "/" } },
  rateLimit: { enabled: true, window: 60, max: 10 },
});
