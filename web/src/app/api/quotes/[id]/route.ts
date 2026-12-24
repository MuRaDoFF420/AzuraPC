import { endpoint,uuid } from "@/features/workspace/server";
import { readQuote } from "@/features/workspace/quotes";
export const GET=(r:Request,c:{params:Promise<{id:string}>})=>endpoint(r,"customer",async a=>readQuote(a,uuid((await c.params).id)));
