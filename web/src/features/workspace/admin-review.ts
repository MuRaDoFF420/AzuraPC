import {sql} from "drizzle-orm";
import {z} from "zod";
import {databaseCode} from "@/features/catalog/draft-service";
import { scoped,absent,WorkflowError,type Actor } from "./server";
import type { Status } from "./quote-contract";
export const transitionInput=z.strictObject({expected:z.number().int().min(0).max(2147483646),target:z.enum(["under_review","responded","closed","cancelled"]),
  note:z.string().trim().min(1).max(2000),reply:z.string().trim().max(2000),reviewed:z.boolean()});
export type Note={seq:number;actor:string;previous:Status;note:string;reviewed:boolean};
export function reviewNotes(actor:Actor,id:string){return scoped(actor,async tx=>(await tx.execute<Note>(sql`
  select seq,actor_id as actor,previous_status as previous,note,technical_reviewed as reviewed from workspace.quote_review_note where quote_id=${id}::uuid order by seq`)).rows);}
export function advance(actor:Actor,id:string,input:z.infer<typeof transitionInput>){
  return scoped(actor,async tx=>{
    if(process.env.QUOTE_ADMIN_CANCELLATION_ENABLED==="true")await tx.execute(sql`select set_config('azurapc.admin_cancel','on',true)`);
    try{return (await tx.execute<{seq:number}>(sql`select workspace.advance_quote(${id}::uuid,${input.expected}::int,${input.target},${input.note},${input.reply},${input.reviewed}) as seq`)).rows[0];}
    catch(error){
      const code=databaseCode(error);
      if(code==="P0002")throw absent();
      if(code==="23514")throw new WorkflowError(422,"Status keçidi, texniki baxış və ya cavab düzgün deyil.");
      throw error;
    }
  });
}
