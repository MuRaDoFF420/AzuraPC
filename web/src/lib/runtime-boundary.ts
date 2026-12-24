// Only server code may select the runtime database. The release marker is
// inlined by Next; changing an environment file cannot unseal a built server.
import { activation, localOrigin, productionOrigin } from "./activation";
export { localOrigin, productionOrigin };

type Environment = Record<string, string | undefined>;
const denied = () => { throw new Error("Tətbiq mühiti və verilənlər bazası uyğun deyil."); };

export function runtimeDatabase(env: Environment): string {
  const value = env.DATABASE_URL;
  if (!value || env.AZURA_ACADEMIC || env.LAB_READER || env.RECOVERY_DELIVERY === "academic") return denied();
  const sealed = process.env.AZURAPC_MVP_SEALED === "1";
  const test = env.AZURAPC_ENV === "test";
  const production = env.AZURAPC_ENV === "production";
  // Unsealed test modules have their own disposable runner, including migration
  // and lifecycle tests. Never let them use the academic cluster.
  if (!sealed && (test || process.env.NODE_ENV === "test")) {
    if (!/^postgresql:\/\/azurapc_runtime:[^@/?#\s]+@127\.0\.0\.1:5543[34679]\/azurapc_phase2a_test$/.test(value) ||
        new URL(value).port !== (env.AZURAPC_TEST_DB_PORT ?? "55433")) return denied();
    return value;
  }
  if (env.QUOTE_SUBMISSION_ENABLED && env.QUOTE_SUBMISSION_ENABLED !== "false") return denied();
  const { active } = activation(env);
  if (["MIGRATION_DATABASE_URL", "AZURA_DISPOSABLE_BUILD",
    "TEST_DATABASE_URL", "TEST_RUNTIME_DATABASE_URL", "QUOTE_CONTACT_MODE", "QUOTE_REFERENCE_MODE",
    "QUOTE_NOTICE_VERSION", "QUOTE_NOTICE_AZ", "QUOTE_RETENTION_POLICY_ID"].some(key => env[key])) {
    return denied();
  }
  if (test) {
    // Private sealed browser rehearsal uses 49182/55433-34.
    // Disposable account lifecycle runner uses 51001/55433-34.
    const isSealedRehearsal = env.BETTER_AUTH_URL === "http://127.0.0.1:49182";
    const isDisposableRunner = env.BETTER_AUTH_URL === "http://127.0.0.1:51001";
    const dbMatch = /^postgresql:\/\/azurapc_runtime:[a-f0-9]{64}@127\.0\.0\.1:5543[34]\/azurapc_phase2a_test$/.test(value);
    const portMatch = new URL(value).port === (env.AZURAPC_TEST_DB_PORT ?? "55433");
    if ((isSealedRehearsal || isDisposableRunner) && dbMatch && portMatch) return value;
    return denied();
  }
  if (env.AZURAPC_TEST_DB_PORT || (env.AZURAPC_ENV && !production && env.AZURAPC_ENV !== "development") ||
      env.BETTER_AUTH_URL !== (production ? productionOrigin : localOrigin)) return denied();
  // Both builders use this unreachable address, without any credentials.
  if (!active && value === "postgresql://build@127.0.0.1:1/unreachable") return value;
  const target = production ? "db:5432/azurapc" : "127.0.0.1:55432/azurapc_dev";
  if (!/^postgresql:\/\/azurapc_runtime:(?:[a-zA-Z0-9._~!$&'()*+,;=-]|%[a-fA-F0-9]{2})+@/.test(value) ||
      value.slice(value.indexOf("@") + 1) !== target) return denied();
  return value;
}
