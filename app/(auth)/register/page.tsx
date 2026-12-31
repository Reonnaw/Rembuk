import { AuthForm } from "@/components/auth-form";
import { getText, pageTitle } from "@/lib/i18n/server";

export const generateMetadata = pageTitle("register");

export default async function RegisterPage() {
  const { auth } = await getText();
  return (
    <>
      <h1 className="mb-8 text-3xl font-medium tracking-tight">{auth.registerTitle}</h1>
      <AuthForm mode="register" />
    </>
  );
}
