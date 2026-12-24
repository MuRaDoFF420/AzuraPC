import { Recovery } from "@/features/auth/recovery-form";
import { delivery } from "@/features/auth/recovery-mail";

export const dynamic="force-dynamic";
export const metadata={title:"Yeni şifrə | AzuraPC",robots:{index:false,follow:false},referrer:"no-referrer" as const};
export default function ResetPassword() {
  return <Recovery reset enabled={Boolean(delivery())} />;
}
