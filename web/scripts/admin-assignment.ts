import { Client } from "pg";
import { assertLocalDatabase } from "./local-database";

export async function assignAdministrator(options: {
  connectionString: string | undefined;
  email: string | undefined;
  confirmation: string | undefined;
  reason: string | undefined;
}) {
  assertLocalDatabase(options.connectionString);
  const email = options.email?.trim().toLowerCase();
  const reason = options.reason?.trim();
  if (!email || options.confirmation !== `PROMOTE ${email}` || !reason || reason.length > 300) {
    throw new Error("Hesab, PROMOTE təsdiqi və 1–300 simvolluq sahib təsdiqi qeydi tələb olunur.");
  }
  const client = new Client({ connectionString: options.connectionString });
  try {
    await client.connect();
    await client.query("BEGIN");
    const result = await client.query<{ id: string; role: string }>(
      'SELECT id, role FROM public."user" WHERE email = $1 FOR UPDATE', [email],
    );
    const user = result.rows[0];
    if (!user) throw new Error("Əvvəlcə normal qeydiyyatla hesab yaradılmalıdır.");
    if (user.role === "admin") throw new Error("Hesab artıq administratordur; dəyişiklik edilmədi.");
    await client.query('UPDATE public."user" SET role = $1, updated_at = now() WHERE id = $2', ["admin", user.id]);
    await client.query("DELETE FROM public.session WHERE user_id = $1", [user.id]);
    await client.query(
      "INSERT INTO maintenance.admin_assignment (user_id, previous_role, new_role, database_actor, reason) VALUES ($1, $2, 'admin', current_user, $3)",
      [user.id, user.role, reason],
    );
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK").catch(() => undefined);
    throw error;
  } finally {
    await client.end();
  }
}
