import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense, type ReactNode } from "react";
import { signOut } from "@/app/(auth)/actions";
import { LanguageToggle } from "@/components/language";
import { LoadState } from "@/components/studio/load-state";
import { StudioProvider } from "@/components/studio/provider";
import { ServerStatus } from "@/components/studio/server-status";
import { Logo } from "@/components/logo";
import { ThemeToggle } from "@/components/theme-toggle";
import { getSessionUser } from "@/lib/auth";
import { apiUrl, isDemoAccount } from "@/lib/env";
import { getText } from "@/lib/i18n/server";

export default function StudioLayout({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={<LoadState what="studio" className="p-8" />}>
      <SignedIn>{children}</SignedIn>
    </Suspense>
  );
}

async function SignedIn({ children }: { children: ReactNode }) {
  const user = await getSessionUser();
  if (!user) redirect("/login");
  const text = (await getText()).studio;
  const demoNotes = [isDemoAccount && text.localOnly, !apiUrl && text.scripted].filter(Boolean);

  const navLink = "inline-flex min-h-11 items-center text-sm hover:underline underline-offset-4";
  return (
    <StudioProvider key={user.id} user={user}>
      <header className="no-print border-b border-line">
        <div className="mx-auto flex w-full max-w-7xl flex-wrap items-center gap-x-6 px-5 py-1 sm:px-8">
          <Link href="/" className="inline-flex min-h-11 items-center">
            <Logo />
          </Link>
          <nav aria-label={text.nav} className="flex gap-5">
            <Link href="/studio" className={navLink}>
              {text.artworks}
            </Link>
            <Link href="/studio/new" className={navLink}>
              {text.newSession}
            </Link>
          </nav>
          <div className="ml-auto flex items-center gap-2">
            <span className="hidden max-w-48 truncate text-sm text-muted md:inline">{user.name}</span>
            <LanguageToggle />
            <ThemeToggle />
            <form action={signOut}>
              <button type="submit" className="min-h-11 px-2 text-sm text-muted hover:text-ink">
                {text.signOut}
              </button>
            </form>
          </div>
        </div>
      </header>
      {demoNotes.length > 0 && (
        <p className="no-print bg-sunk py-2 text-sm text-muted">
          <span className="mx-auto block max-w-7xl px-5 sm:px-8">
            <strong className="font-medium text-ink">{text.demoMode}</strong> {demoNotes.join(" ")}
          </span>
        </p>
      )}
      <ServerStatus />
      <main className="page mx-auto w-full max-w-7xl flex-1 px-5 pt-8 pb-20 sm:px-8">{children}</main>
    </StudioProvider>
  );
}
