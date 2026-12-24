import { test, expect } from 'vitest';
import { customerDangerEnabled, sameOriginMutation, takeAttempt } from '../src/features/auth/customer-danger-policy';
const url = `postgresql://azurapc_runtime:${'a'.repeat(64)}@127.0.0.1:55433/azurapc_phase2a_test`;
const fixture = { AZURAPC_ENV: 'test', QUOTE_SUBMISSION_ENABLED: 'false', DATABASE_URL: url,
  ACCOUNT_LIFECYCLE_DATABASE_URL: url.replace('azurapc_runtime','azurapc_lifecycle_executor') };
test('only the disposable target in test is accepted', () => {
  expect(customerDangerEnabled(fixture)).toBe(true);
  const alternate = { ...fixture, AZURAPC_TEST_DB_PORT:'55434', DATABASE_URL: url.replace('55433','55434') };
  expect(customerDangerEnabled(alternate)).toBe(false);
  expect(customerDangerEnabled({ ...alternate, ACCOUNT_LIFECYCLE_DATABASE_URL: fixture.ACCOUNT_LIFECYCLE_DATABASE_URL.replace('55433','55434') })).toBe(true);
  for (const field of ['DATABASE_URL', 'ACCOUNT_LIFECYCLE_DATABASE_URL'] as const) {
    const value = fixture[field];
    for (const other of ['', value + '?host=other', value + '2', value.replace('55433','55432'),
      value.replace('127.0.0.1','localhost'), value.replace('azurapc_phase2a_test','azurapc_dev')]) {
      expect(customerDangerEnabled({ ...fixture, [field]: other })).toBe(false);
    }
  }
  expect(customerDangerEnabled({ ...fixture, AZURAPC_ENV:'production' })).toBe(false);
  expect(customerDangerEnabled({ ...fixture, QUOTE_SUBMISSION_ENABLED:'true' })).toBe(false);
  expect(customerDangerEnabled({ ...fixture, ACCOUNT_LIFECYCLE_DATABASE_URL:url })).toBe(false);
});
test('request requires explicit matching origin, JSON and intent', () => {
  const origin = 'http://127.0.0.1:3105';
  const h = new Headers({ origin, 'content-type':'application/json', 'x-account-intent':'self_delete' });
  expect(sameOriginMutation(new Request(origin,{headers:h}), origin)).toBe(true);
  for (const field of ['origin','content-type','x-account-intent']) { const copy = new Headers(h); copy.delete(field); expect(sameOriginMutation(new Request(origin,{headers:copy}),origin)).toBe(false); }
});
test('attempt window expires without affecting another customer', () => {
  const map = new Map<string, number[]>();
  for (let i=0;i<5;i++) expect(takeAttempt(map,'a',0)).toBe(true);
  expect(takeAttempt(map,'a',299999)).toBe(false); expect(takeAttempt(map,'b',299999)).toBe(true); expect(takeAttempt(map,'a',300000)).toBe(true);
});
