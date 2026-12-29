import type { Metadata } from "next";
import { AuthForm } from "@/components/auth-form";

export const metadata: Metadata = { title: "Create an account" };

export default function RegisterPage() {
  return (
    <>
      <h1 className="mb-8 text-3xl font-medium tracking-tight">Open a studio</h1>
      <AuthForm mode="register" />
    </>
  );
}
