export class RequestError extends Error {
  constructor(readonly status:number,message:string) { super(message); }
}
export async function jsonRequest<T>(url:string,method:string,input:unknown):Promise<T> {
  const response=await fetch(url,{method,cache:"no-store",headers:{"Content-Type":"application/json"},body:JSON.stringify(input)});
  if (!response.ok) {
    const data: {error?:string}=await response.json().catch(()=>({}));
    throw new RequestError(response.status,data.error ?? "Sorğu tamamlanmadı.");
  }
  return response.json();
}
export const readable=(error:unknown)=>error instanceof RequestError ? error.message : "Xidmətlə əlaqə qurulmadı. Yenidən cəhd edin.";
