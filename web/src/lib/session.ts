import { auth } from "@/lib/auth";

// Always consult the database: revoked sessions and changed roles take effect immediately.
export function getServerSession(headers: Headers) {
  return auth.api.getSession({ headers, query: { disableCookieCache: true } });
}

export async function authorizeAdmin(headers: Headers) {
  const session = await getServerSession(headers);
  if (!session) return { status: 401 as const, session: null };
  if (session.user.role !== "admin") return { status: 403 as const, session: null };
  return { status: 200 as const, session };
}
