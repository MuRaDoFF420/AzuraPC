import type { Metadata } from "next";
import { AuthPage } from "@/features/auth/auth-page";

export const metadata: Metadata = {
  title: "Daxil ol | AzuraPC",
  description: "AzuraPC hesabına giriş səhifəsi.",
};

export default function LoginPage() {
  return <AuthPage mode="login" />;
}
