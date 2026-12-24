import {readFileSync} from "node:fs";
import assert from "node:assert/strict";
import {createRequire} from "node:module";
const env=process.env;
assert.equal(env.BETTER_AUTH_URL,"https://azurapc.site");
assert.equal(env.AZURAPC_ENV,"production");
assert.equal(env.QUOTE_SUBMISSION_ENABLED,"false");
for(const key of ["ACCOUNT_LIFECYCLE_DATABASE_URL","GOOGLE_CLIENT_ID","GOOGLE_CLIENT_SECRET","GMAIL_SMTP_USER","GMAIL_APP_PASSWORD","MIGRATION_DATABASE_URL","TEST_DATABASE_URL","TEST_RUNTIME_DATABASE_URL","AZURAPC_TEST_DB_PORT","DATABASE_URL","BETTER_AUTH_SECRET","LAB_READER",
  "AZURA_ACADEMIC","AZURA_DISPOSABLE_BUILD","QUOTE_CONTACT_MODE","QUOTE_REFERENCE_MODE","QUOTE_NOTICE_VERSION","QUOTE_NOTICE_AZ","QUOTE_RETENTION_POLICY_ID"])
  assert(!env[key]);
assert.equal(readFileSync(".mvp-release","utf8"),"abc");
assert.equal(JSON.parse(readFileSync(".next/required-server-files.json","utf8")).config.env.AZURAPC_MVP_SEALED,"1");
const secret=name=>readFileSync(`/run/secrets/${name}`,"utf8").trim();
env.BETTER_AUTH_SECRET=secret("auth_secret");
const password=secret("runtime_password");
assert(env.BETTER_AUTH_SECRET.length>=32 && password.length>=32 && password!==env.BETTER_AUTH_SECRET);
env.DATABASE_URL=`postgresql://azurapc_runtime:${encodeURIComponent(password)}@db:5432/azurapc`;
if(env.GOOGLE_AUTH_ENABLED==="true"){
  env.GOOGLE_CLIENT_ID=secret("google_client_id");
  env.GOOGLE_CLIENT_SECRET=secret("google_client_secret");
}
if(env.RECOVERY_DELIVERY==="gmail"){
  env.GMAIL_SMTP_USER=secret("gmail_user");
  env.GMAIL_APP_PASSWORD=secret("gmail_password");
}
if(env.ACCOUNT_LIFECYCLE_ENABLED==="true")
  env.ACCOUNT_LIFECYCLE_DATABASE_URL=`postgresql://azurapc_lifecycle_executor:${secret("executor_password")}@db:5432/azurapc`;
const require=createRequire(import.meta.url);
process.argv=[process.execPath,require.resolve("next/dist/bin/next"),"start","-H","0.0.0.0","-p","3000"];
require("next/dist/bin/next");
