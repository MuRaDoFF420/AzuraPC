import { endpoint,body } from "@/features/workspace/server";
import { previewQuote,previewInput } from "@/features/workspace/quotes";
export const POST=(r:Request)=>endpoint(r,"customer",async a=>previewQuote(a,(await body(r,previewInput)).lines));
