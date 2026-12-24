import {endpoint,listOffset} from "@/features/workspace/server";
import {listQuotes} from "@/features/workspace/quotes";
export const GET=(r:Request)=>endpoint(r,"admin",a=>listQuotes(a,listOffset(r)));
