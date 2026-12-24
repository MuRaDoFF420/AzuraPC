import { describe, it, expect } from "vitest";
import { getSafeReturnTo } from "../src/features/auth/return-to";

describe("getSafeReturnTo security boundaries", () => {
  it("defaults to /account for null, undefined, empty, or whitespace-only inputs", () => {
    expect(getSafeReturnTo(null)).toEqual({ url: "/account", isExternal: false });
    expect(getSafeReturnTo(undefined)).toEqual({ url: "/account", isExternal: false });
    expect(getSafeReturnTo("")).toEqual({ url: "/account", isExternal: false });
    expect(getSafeReturnTo("   ")).toEqual({ url: "/account", isExternal: false });
    expect(getSafeReturnTo("\t\n")).toEqual({ url: "/account", isExternal: false });
  });

  it("permits safe relative internal application paths", () => {
    expect(getSafeReturnTo("/")).toEqual({ url: "/", isExternal: false });
    expect(getSafeReturnTo("/account")).toEqual({ url: "/account", isExternal: false });
    expect(getSafeReturnTo("/builder")).toEqual({ url: "/builder", isExternal: false });
    expect(getSafeReturnTo("/builder?category=cpu")).toEqual({ url: "/builder?category=cpu", isExternal: false });
    expect(getSafeReturnTo("/admin/components/candidates")).toEqual({ url: "/admin/components/candidates", isExternal: false });
  });

  it("prevents redirect loops by redirecting /login and /register back to /account", () => {
    expect(getSafeReturnTo("/login")).toEqual({ url: "/account", isExternal: false });
    expect(getSafeReturnTo("/register")).toEqual({ url: "/account", isExternal: false });
    expect(getSafeReturnTo("/login?returnTo=%2F")).toEqual({ url: "/account", isExternal: false });
  });

  it("blocks protocol-relative open redirect attempts", () => {
    expect(getSafeReturnTo("//evil.com")).toEqual({ url: "/account", isExternal: false });
    expect(getSafeReturnTo("//evil.com/")).toEqual({ url: "/account", isExternal: false });
    expect(getSafeReturnTo("//127.0.0.1:3200/")).toEqual({ url: "/account", isExternal: false });
    expect(getSafeReturnTo("///evil.com")).toEqual({ url: "/account", isExternal: false });
  });

  it("blocks backslash open redirect bypass attempts", () => {
    expect(getSafeReturnTo("/\\evil.com")).toEqual({ url: "/account", isExternal: false });
    expect(getSafeReturnTo("\\evil.com")).toEqual({ url: "/account", isExternal: false });
    expect(getSafeReturnTo("\\\\evil.com")).toEqual({ url: "/account", isExternal: false });
    expect(getSafeReturnTo("/account\\evil")).toEqual({ url: "/account", isExternal: false });
    expect(getSafeReturnTo("/\\127.0.0.1:3200/")).toEqual({ url: "/account", isExternal: false });
    expect(getSafeReturnTo("/\\")).toEqual({ url: "/account", isExternal: false });
  });

  it("blocks javascript, data, and scheme-relative URLs", () => {
    expect(getSafeReturnTo("javascript:alert(1)")).toEqual({ url: "/account", isExternal: false });
    expect(getSafeReturnTo("javascript:void(0)")).toEqual({ url: "/account", isExternal: false });
    expect(getSafeReturnTo("data:text/html,<html>")).toEqual({ url: "/account", isExternal: false });
    expect(getSafeReturnTo("vbscript:msgbox(1)")).toEqual({ url: "/account", isExternal: false });
  });

  it("strictly authorizes loopback review ports on 127.0.0.1 only", () => {
    expect(getSafeReturnTo("http://127.0.0.1:3200/")).toEqual({ url: "http://127.0.0.1:3200/", isExternal: true });
    expect(getSafeReturnTo("http://127.0.0.1:3200")).toEqual({ url: "http://127.0.0.1:3200/", isExternal: true });
    expect(getSafeReturnTo("http://127.0.0.1:3211/")).toEqual({ url: "http://127.0.0.1:3211/", isExternal: true });
    expect(getSafeReturnTo("http://127.0.0.1:3211")).toEqual({ url: "http://127.0.0.1:3211/", isExternal: true });
  });

  it("rejects unauthorized external hostnames, localhost alias, wrong ports, and credential injections", () => {
    // localhost alias is rejected in favor of consistent 127.0.0.1 loopback hostname
    expect(getSafeReturnTo("http://localhost:3200/")).toEqual({ url: "/account", isExternal: false });
    expect(getSafeReturnTo("http://localhost:3211/")).toEqual({ url: "/account", isExternal: false });

    // Unauthorized hostnames
    expect(getSafeReturnTo("https://evil.com/")).toEqual({ url: "/account", isExternal: false });
    expect(getSafeReturnTo("http://evil.com/")).toEqual({ url: "/account", isExternal: false });

    // Unauthorized ports on 127.0.0.1
    expect(getSafeReturnTo("http://127.0.0.1:3000/")).toEqual({ url: "/account", isExternal: false });
    expect(getSafeReturnTo("http://127.0.0.1:8080/")).toEqual({ url: "/account", isExternal: false });
    expect(getSafeReturnTo("http://127.0.0.1:55432/")).toEqual({ url: "/account", isExternal: false });

    // Credential and userinfo spoofing
    expect(getSafeReturnTo("http://127.0.0.1:3200@evil.com/")).toEqual({ url: "/account", isExternal: false });
    expect(getSafeReturnTo("http://admin:secret@127.0.0.1:3200/")).toEqual({ url: "/account", isExternal: false });

    // Unauthorized path or query on review workbench
    expect(getSafeReturnTo("http://127.0.0.1:3200/admin")).toEqual({ url: "/account", isExternal: false });
    expect(getSafeReturnTo("http://127.0.0.1:3200/?token=leak")).toEqual({ url: "/account", isExternal: false });
    expect(getSafeReturnTo("http://127.0.0.1:3200/#frag")).toEqual({ url: "/account", isExternal: false });
  });

  it("rejects control characters, newlines, and carriage returns", () => {
    expect(getSafeReturnTo("/account\r\nSet-Cookie:evil=1")).toEqual({ url: "/account", isExternal: false });
    expect(getSafeReturnTo("/account\0evil")).toEqual({ url: "/account", isExternal: false });
    expect(getSafeReturnTo("/account\x08evil")).toEqual({ url: "/account", isExternal: false });
  });
});
