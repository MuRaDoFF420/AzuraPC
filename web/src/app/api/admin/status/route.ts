import { authorizeAdmin } from "@/lib/session";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const { status } = await authorizeAdmin(request.headers);
  const body = status === 200
    ? { message: "İdarəetmə panelinə giriş təsdiqləndi." }
    : { error: status === 401 ? "Hesaba daxil olun." : "Bu əməliyyat üçün icazəniz yoxdur." };
  return Response.json(body, { status, headers: { "Cache-Control": "private, no-store", Vary: "Cookie" } });
}
