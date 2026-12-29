import type { Metadata } from "next";
import { AuthForm } from "@/components/auth-form";

export const metadata: Metadata = { title: "Sign in" };

export default function LoginPage() {
  return (
    <>
      <h1 className="mb-8 text-3xl font-medium tracking-tight">Enter your studio</h1>
      <AuthForm mode="login" />
    </>
  );
}
