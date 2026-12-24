import { createHash, randomBytes } from 'node:crypto';
import { createRemoteJWKSet, jwtVerify } from 'jose';

const callback = '/api/auth/callback/google';
const ttl = 5 * 60_000;
const token = () => randomBytes(32).toString('base64url');
type Identity = { session: string; user: string; link: string; subject: string };
type Challenge = Identity & { verifier: string; nonce: string; expires: number };
function matches(c: Challenge, identity: Identity) {
  return c.session === identity.session && c.user === identity.user &&
    c.link === identity.link && c.subject === identity.subject && c.expires > Date.now();
}
// Single Node process. A worker change invalidates outstanding challenges.
const state = globalThis as typeof globalThis & { customerChallenges?: Map<string, Challenge>; customerProofs?: Map<string, Challenge> };
const challenges = state.customerChallenges ??= new Map();
const proofs = state.customerProofs ??= new Map();
const keys = createRemoteJWKSet(new URL('https://www.googleapis.com/oauth2/v3/certs'));
function prune(map: Map<string, Challenge>) { for (const [k,v] of map) if (v.expires <= Date.now()) map.delete(k); }
export function beginGoogle(origin: string, identity: Identity) {
  prune(challenges);
  if (challenges.size >= 4096) throw Error();
  const key = `reauth.${token()}`, verifier = token(), nonce = token();
  challenges.set(key, { ...identity, verifier, nonce, expires: Date.now() + ttl });
  const url = new URL('https://accounts.google.com/o/oauth2/v2/auth');
  url.search = new URLSearchParams({ client_id: process.env.GOOGLE_CLIENT_ID!, redirect_uri: origin + callback, response_type: 'code', scope: 'openid', state: key, nonce, max_age: '0', prompt: 'select_account', code_challenge_method: 'S256', code_challenge: createHash('sha256').update(verifier).digest('base64url') }).toString();
  return url.href;
}
export async function finishGoogle(origin: string, identity: Identity, key: string, code: string) {
  const c = challenges.get(key);
  if (!c || !matches(c, identity)) throw Error();
  challenges.delete(key);
  if (!code || code.length > 4096) throw Error();
  const response = await fetch('https://oauth2.googleapis.com/token', { method: 'POST', redirect: 'error', cache: 'no-store', signal: AbortSignal.timeout(8000), body: new URLSearchParams({ grant_type: 'authorization_code', code, client_id: process.env.GOOGLE_CLIENT_ID!, client_secret: process.env.GOOGLE_CLIENT_SECRET!, redirect_uri: origin + callback, code_verifier: c.verifier }) });
  if (!response.ok) throw Error();
  const { id_token } = await response.json();
  const { payload } = await jwtVerify(id_token, keys, { issuer: ['https://accounts.google.com','accounts.google.com'], audience: process.env.GOOGLE_CLIENT_ID!, algorithms: ['RS256'], requiredClaims: ['exp','iat','sub','auth_time'] });
  const fresh = (claim: unknown) => typeof claim === 'number' && Number.isFinite(claim)
    && claim * 1000 >= c.expires - ttl - 1000 && claim * 1000 <= Date.now() + 1000;
  if (payload.sub !== c.subject || payload.nonce !== c.nonce ||
      (Array.isArray(payload.aud) && payload.aud.length > 1 && !payload.azp) ||
      (payload.azp !== undefined && payload.azp !== process.env.GOOGLE_CLIENT_ID) ||
      !fresh(payload.auth_time) || !fresh(payload.iat) || c.expires <= Date.now()) throw Error();
  prune(proofs); if (proofs.size >= 4096) throw Error();
  const proof = token(); proofs.set(proof, c); return proof;
}
export function consumeGoogle(proof: string, identity: Identity) {
  const c = proofs.get(proof); proofs.delete(proof);
  return !!c && matches(c, identity);
}
