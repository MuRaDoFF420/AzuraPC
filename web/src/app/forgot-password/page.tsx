import { Recovery } from "@/features/auth/recovery-form";
import { delivery } from "@/features/auth/recovery-mail";

export const dynamic="force-dynamic";
export const metadata={title:"Şifrəni bərpa et | AzuraPC",robots:{index:false,follow:false}};
export default function ForgotPassword() {
  return <Recovery enabled={Boolean(delivery())} />;
}
