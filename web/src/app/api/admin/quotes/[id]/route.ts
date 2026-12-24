import {endpoint,uuid,body} from "@/features/workspace/server";
import {readQuote} from "@/features/workspace/quotes";
import {reviewNotes,advance,transitionInput} from "@/features/workspace/admin-review";
type C={params:Promise<{id:string}>};
export const GET=(r:Request,c:C)=>endpoint(r,"admin",async a=>{
  const id=uuid((await c.params).id),[quote,notes]=await Promise.all([readQuote(a,id),reviewNotes(a,id)]);return {quote,notes};
});
export const POST=(r:Request,c:C)=>endpoint(r,"admin",async a=>advance(a,uuid((await c.params).id),await body(r,transitionInput)));
