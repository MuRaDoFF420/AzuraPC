import {readFileSync} from "node:fs";
import {Client} from "pg";
const db=new Client({host:"db",database:"azurapc",user:"azurapc_runtime",connectionTimeoutMillis:2500,
  password:readFileSync("/run/secrets/runtime_password","utf8").trim()});
try {
  await db.connect();
  await db.query('select id from public."user" limit 0');
  await db.query("select id from catalog.eligible_products limit 0");
  const page=await fetch("http://127.0.0.1:3000/login",{signal:AbortSignal.timeout(3000),redirect:"error"});
  if(!page.ok) process.exitCode=1;
} catch {process.exitCode=1;} finally {await db.end();}
