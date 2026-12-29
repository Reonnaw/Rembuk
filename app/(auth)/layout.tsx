import Link from "next/link";
import { Suspense } from "react";
import { ThemeToggle } from "@/components/theme-toggle";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <header className="flex items-center justify-between px-5 py-3 sm:px-8">
        <Link href="/" className="inline-flex min-h-11 items-center font-semibold tracking-tight">
          REMBUK
        </Link>
        <ThemeToggle />
      </header>
      <main className="mx-auto w-full max-w-sm flex-1 px-5 pt-[8vh] pb-16">
        <Suspense fallback={<p className="text-sm text-muted">Loading the form</p>}>{children}</Suspense>
      </main>
    </>
  );
}
