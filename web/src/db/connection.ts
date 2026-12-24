import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import * as schema from "./schema";
import { runtimeDatabase } from "../lib/runtime-boundary";

const databaseUrl = runtimeDatabase(process.env);

const pool = new Pool({ connectionString: databaseUrl, max: 10 });
export const db = drizzle({ client: pool, schema });
