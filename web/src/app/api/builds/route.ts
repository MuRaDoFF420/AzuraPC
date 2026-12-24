import { endpoint,body,listOffset } from "@/features/workspace/server";
import { listBuilds,saveBuild,newBuild } from "@/features/workspace/builds";
export const GET=(req:Request)=>endpoint(req,"customer",actor=>listBuilds(actor,listOffset(req)));
export const POST=(req:Request)=>endpoint(req,"customer",async actor=>saveBuild(actor,await body(req,newBuild)),201);
