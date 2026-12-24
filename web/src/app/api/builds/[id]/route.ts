import { endpoint,body,uuid } from "@/features/workspace/server";
import { readBuild,saveBuild,removeBuild,editBuild,deleteBuild } from "@/features/workspace/builds";
type Context={params:Promise<{id:string}>};
export const GET=(req:Request,c:Context)=>endpoint(req,"customer",async actor=>readBuild(actor,uuid((await c.params).id)));
export const PUT=(req:Request,c:Context)=>endpoint(req,"customer",async actor=>saveBuild(actor,await body(req,editBuild),uuid((await c.params).id)));
export const DELETE=(req:Request,c:Context)=>endpoint(req,"customer",async actor=>removeBuild(actor,uuid((await c.params).id),(await body(req,deleteBuild)).version));
