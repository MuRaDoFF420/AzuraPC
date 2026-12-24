"use client";

import { useFormStatus } from "react-dom";
import { useActionState } from "react";
import { Button } from "@/components/ui/button";

export function AccessForm({manage,children}:{
  manage:(previous:string,data:FormData)=>Promise<string>;children:React.ReactNode
}) {
  const [message,submit]=useActionState(manage,'');
  return <form className="workspace-detail-panel lifecycle-form" action={submit}>
    {children}
    {message && <p className="workspace-review-flag" role="status">{message}</p>}
  </form>;
}

export function ActionButton({ action, children }: { action: string; children: string }) {
  const { pending, data } = useFormStatus();
  return <Button type="submit" variant={action === "delete" ? "outline" : "default"}
    name="action" value={action} disabled={pending}>
    {pending && data?.get("action") === action ? "Gözləyin…" : children}
  </Button>;
}
