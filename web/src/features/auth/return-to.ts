/**
 * Safe return-to URL resolver for AzuraPC auth flows.
 *
 * Enforces strict open-redirect prevention:
 * - Only relative paths on origin (rejecting protocol-relative '//', backslashes, control characters)
 * - Or authorized loopback review workbench origins: http://127.0.0.1:3200/ and http://127.0.0.1:3211/
 * - Consistent loopback hostname (127.0.0.1 only, no localhost or external hostnames)
 * - All other destinations safely fallback to '/account'.
 */
export function getSafeReturnTo(requested: string | null | undefined): { url: string; isExternal: boolean } {
  if (!requested || typeof requested !== "string") {
    return { url: "/account", isExternal: false };
  }

  // Reject strings containing whitespace, backslashes, quotes, or control characters
  if (/[\s\\<>"\0-\x1f\x7f]/.test(requested)) {
    return { url: "/account", isExternal: false };
  }

  // Handle internal relative paths
  if (requested.startsWith("/") && !requested.startsWith("//")) {
    try {
      // Validate against a synthetic base origin
      const parsed = new URL(requested, "http://127.0.0.1:3000");
      if (parsed.origin !== "http://127.0.0.1:3000") {
        return { url: "/account", isExternal: false };
      }
      // Disallow redirect loops to login or register
      if (parsed.pathname === "/login" || parsed.pathname === "/register") {
        return { url: "/account", isExternal: false };
      }
      const canonical = parsed.pathname + parsed.search + parsed.hash;
      return { url: canonical, isExternal: false };
    } catch {
      return { url: "/account", isExternal: false };
    }
  }

  // Handle external loopback redirects strictly to the Owner Review workbench
  try {
    const parsed = new URL(requested);
    if (
      parsed.protocol === "http:" &&
      parsed.hostname === "127.0.0.1" &&
      !parsed.username &&
      !parsed.password &&
      (parsed.port === "3200" || parsed.port === "3211") &&
      (parsed.pathname === "/" || parsed.pathname === "") &&
      !parsed.search &&
      !parsed.hash
    ) {
      return { url: `http://127.0.0.1:${parsed.port}/`, isExternal: true };
    }
  } catch {
    // Malformed absolute URL
  }

  return { url: "/account", isExternal: false };
}
