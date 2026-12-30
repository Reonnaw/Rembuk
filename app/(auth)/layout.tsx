import Link from "next/link";
import { Suspense } from "react";
import { Greeting } from "@/components/greeting";
import { Logo } from "@/components/logo";
import { ThemeToggle } from "@/components/theme-toggle";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <header className="flex items-center justify-between px-5 py-3 sm:px-8">
        <Link href="/" className="inline-flex min-h-11 items-center">
          <Logo />
        </Link>
        <ThemeToggle />
      </header>
      <main className="page mx-auto grid w-full max-w-6xl flex-1 content-start items-end gap-x-20 gap-y-10 px-5 pt-4 pb-16 lg:grid-cols-[minmax(0,1fr)_24rem] lg:pt-[10vh]">
        <Greeting className="mx-auto w-full max-w-sm lg:max-w-none" />
        <div className="mx-auto w-full max-w-sm">
          <Suspense fallback={<p className="text-sm text-muted">Loading the form</p>}>
            {children}
          </Suspense>
        </div>
      </main>
    </>
  );
}
