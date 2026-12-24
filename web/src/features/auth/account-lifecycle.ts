import { Pool } from "pg";
import { customerDangerEnabled, lifecycleEnabled } from "./customer-danger-policy";

let executor: Pool | undefined;

type Operation =
  | { action: "self_delete"; binding: string }
  | { action: "suspend" | "restore" | "revoke"; reason: string };

// The auth adapter has neither user DELETE nor EXECUTE privilege. The executor
// has no table access. SQL re-checks the session, target and binding under lock.
export async function manageAccount(session: string, target: string, operation: Operation) {
  if (!lifecycleEnabled(process.env) || (operation.action==="self_delete" && !customerDangerEnabled(process.env))) return "denied";
  executor ??= new Pool({
    connectionString: process.env.ACCOUNT_LIFECYCLE_DATABASE_URL,
    max: 3, connectionTimeoutMillis: 3000, statement_timeout: 10000, allowExitOnIdle: true,
  });
  const { action } = operation;
  try {
    if (action === "self_delete") {
      await executor.query("select public.automated_customer_delete($1,$2,$3)", [session, target, operation.binding]);
    } else {
      await executor.query("select public.protected_account($1,$2,$3,$4,$5)", [
        session, target, action, operation.reason, null,
      ]);
    }
    return "ok";
  } catch (error) {
    const code = (error as { code?: string }).code;
    if (code === "AZ001" || code === "23503") return "retained";
    if (code === "42501") return "denied";
    return "failed";
  }
}
