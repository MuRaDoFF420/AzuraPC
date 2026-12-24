import { NextRequest, NextResponse } from 'next/server';
import { sql } from 'drizzle-orm';
import { z } from 'zod';
import { manageAccount } from '@/features/auth/account-lifecycle';
import { providerIdentityReady } from '@/features/auth/provider-readiness';
import { customerDangerEnabled, sameOriginMutation, takeAttempt } from '@/features/auth/customer-danger-policy';
import { beginGoogle, consumeGoogle, finishGoogle } from '@/features/auth/customer-google-reauth';
import { featureEnabled } from '@/lib/activation';

export const dynamic = 'force-dynamic';

const state = globalThis as typeof globalThis & { customerAttempts?: Map<string, number[]> };
const attempts = state.customerAttempts ??= new Map();
const cookie = 'customer_delete_proof';
const options = { httpOnly: true, sameSite: 'strict' as const, path: '/api/account/danger' };
const empty = (status: number) => new Response(null, { status, headers: { 'Cache-Control': 'no-store' } });
const confirm = z.strictObject({ confirmation: z.literal('SİL') });
const password = confirm.extend({ password: z.string().min(1).max(128) });
type Context = { params: Promise<{ method: string }> };

function continuation(origin: string, proof?: string) {
  // The URL only signals which dialog to show. No code, identity or proof in it.
  const result = proof ? 'google' : 'failed';
  const res = NextResponse.redirect(`${origin}/account?verification=${result}#danger`, 303);
  res.headers.set('Cache-Control', 'no-store');
  res.headers.set('Referrer-Policy', 'no-referrer');
  res.cookies.set(cookie, proof ?? '', { ...options, secure: origin.startsWith('https:'), maxAge: proof ? 300 : 0 });
  return res;
}

async function handle(req: NextRequest, ctx: Context) {
  if (!customerDangerEnabled(process.env)) return empty(404);
  const origin = new URL(process.env.BETTER_AUTH_URL!).origin;
  const { method } = await ctx.params;
  if (!['credential','google','confirm-google'].includes(method)) return empty(404);
  if (req.method !== 'POST' && !(req.method === 'GET' && method === 'google')) return empty(405);
  if (req.method === 'POST' && !sameOriginMutation(req, origin)) return empty(403);
  const google = method !== 'credential';
  if (google && !featureEnabled('google') && !(process.env.NODE_ENV === 'test' && process.env.AZURAPC_MVP_SEALED !== '1' && process.env.GOOGLE_AUTH_ENABLED === 'true' && process.env.GOOGLE_CLIENT_ID?.trim() && process.env.GOOGLE_CLIENT_SECRET?.trim())) return empty(404);
  const { auth } = await import('@/lib/auth');
  const headers = req.headers;
  const actor = await auth.api.getSession({ headers, query: { disableCookieCache: true } });
  if (!actor) return empty(401);
  if (actor.user.role !== 'customer') return empty(403);
  if (req.method === 'POST' && !takeAttempt(attempts, actor.user.id)) return empty(429);
  const session = actor.session.id;
  const user = actor.user.id;
  if (!await providerIdentityReady()) return empty(503);
  const { db } = await import('@/db/connection');
  // Snapshot the account version *before* password verification. Linked accounts
  // require the password too; Google proof is only for Google-only customers.
  const accounts = (await db.execute<{ id: string; provider: string; subject: string; version: string }>(sql`
    select id, provider_id as provider, account_id as subject, extract(epoch from updated_at)::text as version
    from public.account where user_id=${user}`)).rows;
  const credential = accounts.find(a => a.provider === 'credential');
  let body: unknown;
  if (req.method === 'POST') {
    const { body: readBoundedJson } = await import('@/features/workspace/server');
    try { body = await readBoundedJson(req, z.unknown()); } catch { return empty(400); }
  }
  let binding: string;
  if (google) {
    const link = accounts[0];
    if (accounts.length !== 1 || link.provider !== 'google' || !link.subject) return empty(403);
    const identity = { session, user, link: link.id, subject: link.subject };
    if (req.method === 'GET') {
      const query = req.nextUrl.searchParams;
      try {
        const code = !query.has('error') && query.getAll('code').length === 1 ? query.get('code') : '';
        const proof = await finishGoogle(origin, identity, query.get('state') ?? '', code ?? '');
        return continuation(origin, proof);
      } catch { return continuation(origin); }
    }
    if (method === 'google') {
      if (!z.strictObject({}).safeParse(body).success) return empty(400);
      return NextResponse.json({ url: beginGoogle(origin, identity) }, { headers: { 'Cache-Control': 'no-store' } });
    }
    if (!confirm.safeParse(body).success) return empty(400);
    if (!consumeGoogle(req.cookies.get(cookie)?.value ?? '', identity)) return empty(403);
    binding = `google:${link.id}:${link.subject}`;
  } else {
    if (!credential) return empty(403);
    const input = password.safeParse(body);
    if (!input.success) return empty(400);
    const verified = await auth.api.verifyPassword({ headers, body: { password: input.data.password } }).catch(() => null);
    if (!verified?.status) return empty(403);
    binding = `credential:${credential.id}:${credential.version}`;
  }
  const { authCookies } = await auth.$context;
  const result = await manageAccount(session, user, { action: 'self_delete', binding });
  if (result !== 'ok') return empty(result === 'retained' ? 409 : result === 'denied' ? 403 : 503);
  const res = new NextResponse(null, { status: 204, headers: { 'Cache-Control': 'no-store' } });
  res.cookies.set(cookie, '', { ...options, maxAge: 0 });
  for (const { name, attributes } of Object.values(authCookies)) {
    res.cookies.set(name, '', { path: attributes.path ?? '/', httpOnly: true, secure: attributes.secure, maxAge: 0 });
  }
  return res;
}
export async function POST(req: NextRequest, ctx: Context) { try { return await handle(req, ctx); } catch { return empty(503); } }
export const GET = POST;
