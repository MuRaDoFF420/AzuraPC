import { describe, expect, test } from "vitest";
import { authenticationConfiguration } from "../src/features/auth/configuration";

const local = { BETTER_AUTH_URL: "http://127.0.0.1:3000" };
describe("autentifikasiya mühit sərhədləri", () => {
  test("yerli başlanğıc və etibarlı ünvan eynidir", () => {
    expect(authenticationConfiguration(local)).toMatchObject({
      baseURL: local.BETTER_AUTH_URL, trustedOrigins: [local.BETTER_AUTH_URL],
      secureCookies: false, googleConfigured: false, googleEnabled: false,
    });
  });
  test("mövcud məlumat aktivləşdirmə icazəsi deyil", () => {
    const configured = { ...local, GOOGLE_CLIENT_ID: "fixture", GOOGLE_CLIENT_SECRET: "fixture-secret" };
    expect(authenticationConfiguration(configured).googleEnabled).toBe(false);
    expect(authenticationConfiguration({ ...configured, GOOGLE_AUTH_ENABLED: "true" }).googleEnabled).toBe(false);
    expect(authenticationConfiguration({ ...configured, AZURAPC_ENV: "test", GOOGLE_AUTH_ENABLED: "true" }).googleEnabled).toBe(true);
  });
  test("natamam konfiqurasiya məxfi dəyəri açıqlamır", () => {
    expect(() => authenticationConfiguration({ ...local, GOOGLE_CLIENT_SECRET: "do-not-print" }))
      .toThrow("Google giriş konfiqurasiyası natamamdır.");
  });
  test("istehsal HTTPS tələb edir", () => {
    expect(authenticationConfiguration({ AZURAPC_ENV: "production", BETTER_AUTH_URL: "https://azurapc.site" }))
      .toMatchObject({ secureCookies: true });
    for (const address of ["https://example.invalid", "http://example.invalid", "https://localhost", "https://127.0.0.1", "https://[::1]"]) {
      expect(() => authenticationConfiguration({ AZURAPC_ENV: "production", BETTER_AUTH_URL: address })).toThrow();
    }
  });
  test("etibarsız və qeyri-yerli ünvanları rədd edir", () => {
    for (const address of ["http://localhost:3000", "http://example.invalid", "http://user:password@127.0.0.1", "http://127.0.0.1/path", "http://127.0.0.1?x=1", "http://127.0.0.1#fragment", "invalid"]) {
      expect(() => authenticationConfiguration({ BETTER_AUTH_URL: address })).toThrow();
    }
    expect(() => authenticationConfiguration({})).toThrow();
    expect(() => authenticationConfiguration({ ...local, AZURAPC_ENV: "invalid" })).toThrow();
  });
});

test("fixed OAuth origins, isolated preview cookies and no preview provider",()=>{
  for(const baseURL of ["http://127.0.0.1:3000","https://azurapc.site","http://127.0.0.1:4720"]){
    const preview=baseURL.endsWith(":4720"), secure=baseURL.startsWith("https:");
    expect(authenticationConfiguration({BETTER_AUTH_URL:baseURL,AZURAPC_ENV:secure?"production":"test",
      GOOGLE_AUTH_ENABLED:"true",GOOGLE_CLIENT_ID:"fixture",GOOGLE_CLIENT_SECRET:"fixture"})).toMatchObject({
      baseURL,trustedOrigins:[baseURL],secureCookies:secure,googleEnabled:!preview&&!secure,
      googleCallback:preview?undefined:`${baseURL}/api/auth/callback/google`,cookiePrefix:preview?"azurapc-4720":"better-auth"
    });
  }
});
