import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { runtimeDatabase } from "../src/lib/runtime-boundary";
import { authenticationConfiguration } from "../src/features/auth/configuration";
import { delivery } from "../src/features/auth/recovery-mail";
import { quotePolicy } from "../src/features/workspace/quote-policy";
import { customerDangerEnabled } from "../src/features/auth/customer-danger-policy";

const local = {
  AZURAPC_ENV: "development", BETTER_AUTH_URL: "http://127.0.0.1:3000",
  DATABASE_URL: "postgresql://azurapc_runtime:fixture@127.0.0.1:55432/azurapc_dev",
};
const production = {
  AZURAPC_ENV: "production", BETTER_AUTH_URL: "https://azurapc.site",
  DATABASE_URL: "postgresql://azurapc_runtime:fixture@db:5432/azurapc",
};
const scratch = {
  AZURAPC_ENV: "test", BETTER_AUTH_URL: "http://127.0.0.1:49182",
  DATABASE_URL: `postgresql://azurapc_runtime:${"a".repeat(64)}@127.0.0.1:55433/azurapc_phase2a_test`,
};
beforeEach(() => { vi.stubEnv("AZURAPC_MVP_SEALED", "1"); });
afterEach(() => vi.unstubAllEnvs());

test("runtime checks never log credentials on success or rejection", () => {
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  try {
    expect(runtimeDatabase(production)).toBe(production.DATABASE_URL);
    vi.stubEnv("AZURAPC_ENV", "test");
    expect(runtimeDatabase(scratch)).toBe(scratch.DATABASE_URL);
    expect(() => runtimeDatabase({...scratch,DATABASE_URL:production.DATABASE_URL})).toThrow();
    vi.stubEnv("AZURAPC_MVP_SEALED", "0");
    expect(customerDangerEnabled(scratch)).toBe(false);
    expect(log).not.toHaveBeenCalled();
  } finally {
    log.mockRestore();
  }
});

test.each([local,production])("approved $AZURAPC_ENV features require isolated executor and exact provider settings",env=>{
  const active={...env,AZURAPC_ACTIVATION_ID:"12345678-1234-1234-1234-123456789abc",
    QUOTE_SUBMISSION_ENABLED:"false",BETTER_AUTH_SECRET:"b".repeat(40),
    GOOGLE_AUTH_ENABLED:"true",GOOGLE_CLIENT_ID:"fixture.apps.googleusercontent.com",GOOGLE_CLIENT_SECRET:"g".repeat(32),
    ACCOUNT_LIFECYCLE_ENABLED:"true",ACCOUNT_LIFECYCLE_DATABASE_URL:env.DATABASE_URL.replace("runtime:fixture","lifecycle_executor:"+"a".repeat(64))};
  expect(runtimeDatabase(active)).toBe(env.DATABASE_URL);
  expect(authenticationConfiguration(active).googleEnabled).toBe(true);
  expect(customerDangerEnabled(active)).toBe(false);
  for(const override of [{CUSTOMER_DELETION_ENABLED:"true"},{ACCOUNT_LIFECYCLE_DATABASE_URL:env.DATABASE_URL},
    {AZURAPC_ACTIVATION_ID:""},{LEGAL_ACCEPTANCE_ENFORCED:"true"},{GOOGLE_CLIENT_SECRET:""},
    {RECOVERY_DELIVERY:"loopback"},{RECOVERY_DELIVERY:"gmail"},{QUOTE_SUBMISSION_ENABLED:"true"}])
    expect(()=>runtimeDatabase({...active,...override})).toThrow();
  const mail={...active,RECOVERY_DELIVERY:"gmail",GMAIL_SMTP_USER:"azurapcofficial@gmail.com",GMAIL_APP_PASSWORD:"w".repeat(16)};
  for(const [k,v] of Object.entries(mail))vi.stubEnv(k,v);
  expect(delivery()?.options).toMatchObject({host:"smtp.gmail.com",port:587,requireTLS:true,tls:{rejectUnauthorized:true,minVersion:"TLSv1.2"}});
});

test.each([local, production, scratch])("enforces the $AZURAPC_ENV origin and database pair", env => {
  expect(runtimeDatabase(env)).toBe(env.DATABASE_URL);
  for (const other of [local, production, scratch]) {
    if (other === env) continue;
    expect(() => runtimeDatabase({...env, DATABASE_URL:other.DATABASE_URL})).toThrow();
    expect(() => runtimeDatabase({...env, BETTER_AUTH_URL:other.BETTER_AUTH_URL})).toThrow();
  }
  for (const url of [env.DATABASE_URL+"?host=127.0.0.1",env.DATABASE_URL+"#fragment",
    env.DATABASE_URL.replace("azurapc_runtime","azurapc_app"),scratch.DATABASE_URL.replace("55433","55438")]) {
    expect(() => runtimeDatabase({...env,DATABASE_URL:url})).toThrow();
  }
  for (const key of ["AZURA_ACADEMIC","LAB_READER","RECOVERY_DELIVERY","GOOGLE_AUTH_ENABLED",
    "GOOGLE_CLIENT_SECRET","GMAIL_APP_PASSWORD","ACCOUNT_LIFECYCLE_DATABASE_URL","MIGRATION_DATABASE_URL",
    "TEST_DATABASE_URL","QUOTE_SUBMISSION_ENABLED","QUOTE_REFERENCE_MODE","LEGAL_ACCEPTANCE_ENFORCED"]) {
    expect(() => runtimeDatabase({...env,[key]:"true"})).toThrow();
  }
});

test("callback URIs stay exact and provider credentials cannot enable a sealed server", () => {
  const flags = {GOOGLE_CLIENT_ID:"fixture", GOOGLE_CLIENT_SECRET:"fixture", GOOGLE_AUTH_ENABLED:"true"};
  for (const [env,expected] of [
    [local,"http://127.0.0.1:3000/api/auth/callback/google"],
    [production,"https://azurapc.site/api/auth/callback/google"],
    [scratch,undefined],
  ] as const) {
    const config = authenticationConfiguration({...env,...flags});
    expect(config.googleCallback).toBe(expected);
    expect(config.trustedOrigins).toEqual([env.BETTER_AUTH_URL]);
    expect(config.googleEnabled).toBe(false);
    expect(config.clientSecret).toBeUndefined();
  }
  expect(authenticationConfiguration({...local,...flags,AZURAPC_ENV:"test"}).googleEnabled).toBe(false);
});

test("sealed server denies loopback mail, lifecycle executor and complete test quote policy", () => {
  for (const [key,value] of Object.entries({...scratch,BETTER_AUTH_URL:"http://127.0.0.1:4716",RECOVERY_DELIVERY:"loopback"}))
    vi.stubEnv(key,value);
  expect(delivery()).toBeNull();
  expect(customerDangerEnabled({...scratch,QUOTE_SUBMISSION_ENABLED:"false",
    ACCOUNT_LIFECYCLE_DATABASE_URL:scratch.DATABASE_URL.replace("_runtime","_lifecycle_executor")})).toBe(false);
  expect(quotePolicy({...process.env,QUOTE_SUBMISSION_ENABLED:"true",QUOTE_CONTACT_MODE:"email",
    QUOTE_REFERENCE_MODE:"offers-only",QUOTE_NOTICE_AZ:"Sınaq üçün bildiriş",
    QUOTE_NOTICE_VERSION:"test",QUOTE_RETENTION_POLICY_ID:"test"})).toBeNull();
});

test("the independent academic database remains unavailable even to unsealed tests", () => {
  vi.stubEnv("AZURAPC_MVP_SEALED","0");
  expect(runtimeDatabase(scratch)).toBe(scratch.DATABASE_URL);
  expect(() => runtimeDatabase({...scratch, AZURAPC_TEST_DB_PORT:"55438",
    DATABASE_URL:scratch.DATABASE_URL.replace("55433","55438")})).toThrow();
  expect(() => runtimeDatabase({...scratch,DATABASE_URL:local.DATABASE_URL})).toThrow();
});
