import { afterEach, expect, test, vi } from 'vitest';
const verify = vi.hoisted(() => vi.fn());
vi.mock('jose', () => ({ createRemoteJWKSet: () => ({}), jwtVerify: verify }));
import { beginGoogle, consumeGoogle, finishGoogle } from '../src/features/auth/customer-google-reauth';
const origin = 'http://127.0.0.1:3105';
const identity = { session: 'synthetic-session', user: 'fixture', link: 'link-id', subject: 'synthetic-google' };
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); vi.unstubAllEnvs(); vi.clearAllMocks(); });
function setup(overrides: Record<string, unknown> = {}) {
  vi.stubEnv('GOOGLE_CLIENT_ID','synthetic-client'); vi.stubEnv('GOOGLE_CLIENT_SECRET','unused');
  vi.stubGlobal('fetch', vi.fn(async () => Response.json({ id_token:'mock' })));
  const q = new URL(beginGoogle(origin,identity)).searchParams;
  verify.mockResolvedValue({payload:{sub:identity.subject, nonce:q.get('nonce'), auth_time:Date.now()/1000, iat:Date.now()/1000, ...overrides}});
  return q.get('state')!;
}
test('only one proof and one deletion confirmation per challenge', async () => {
  const key = setup(); await expect(finishGoogle(origin,{...identity,session:'different'},key,'mock')).rejects.toThrow();
  expect(fetch).not.toHaveBeenCalled();
  const proof = await finishGoogle(origin,identity,key,'mock');
  await expect(finishGoogle(origin,identity,key,'mock')).rejects.toThrow();
  expect(consumeGoogle(proof,identity)).toBe(true);
  expect(consumeGoogle(proof,identity)).toBe(false);
});
test.each([{sub:'other'}, {nonce:'wrong'}, {auth_time:undefined}, {auth_time:1},
  {auth_time:Date.now()/1000+600}, {iat:0}, {azp:'wrong'}, {aud:['synthetic-client','other']}])('rejects untrusted claims %j', async claims => {
  await expect(finishGoogle(origin,identity,setup(claims),'mock')).rejects.toThrow();
});
test.each(['session','subject','user','link'])('proof cannot be transferred across %s', async field => {
  const proof = await finishGoogle(origin,identity,setup(),'mock');
  expect(consumeGoogle(proof,{...identity, [field]:'other'})).toBe(false);
  expect(consumeGoogle(proof,identity)).toBe(false);
});
test('both outstanding challenges and completed proofs expire', async () => {
  vi.useFakeTimers();
  const proof = await finishGoogle(origin,identity,setup(),'mock');
  const key = setup();
  vi.advanceTimersByTime(300_000);
  expect(consumeGoogle(proof,identity)).toBe(false);
  await expect(finishGoogle(origin,identity,key,'mock')).rejects.toThrow();
  expect(fetch).not.toHaveBeenCalled();
});
