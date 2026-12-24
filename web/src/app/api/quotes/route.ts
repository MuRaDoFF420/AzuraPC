import { endpoint,body,listOffset } from "@/features/workspace/server";
import { submitQuote,listQuotes,quoteInput } from "@/features/workspace/quotes";
export const GET=(r:Request)=>endpoint(r,"customer",a=>listQuotes(a,listOffset(r)));
export const POST=(r:Request)=>endpoint(r,"customer",async a=>submitQuote(a,await body(r,quoteInput)),201);
