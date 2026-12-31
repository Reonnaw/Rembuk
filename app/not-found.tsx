import Link from "next/link";
import { Character } from "@/components/character";
import { LanguageToggle } from "@/components/language";
import { Logo } from "@/components/logo";
import { buttonClass } from "@/components/ui";
import { getText } from "@/lib/i18n/server";

export default async function NotFound() {
  const text = (await getText()).notFound;
  return (
    <>
      <header className="mx-auto flex w-full max-w-7xl items-center justify-between px-5 pt-3 sm:px-8">
        <Link href="/" className="inline-flex min-h-11 items-center">
          <Logo />
        </Link>
        <LanguageToggle />
      </header>
      <main className="page mx-auto w-full max-w-7xl flex-1 px-5 pb-16 sm:px-8">
        <div className="mt-[4vh] grid items-end gap-x-16 gap-y-8 border-b-[1.5px] border-ink bg-stage sm:grid-cols-[minmax(0,1fr)_minmax(0,20rem)]">
          <div className="px-4 pt-8 sm:px-0 sm:pb-16 sm:pl-6">
            <h1 className="text-4xl font-medium tracking-tight text-balance sm:text-6xl">
              {text.title}
            </h1>
            <p className="mt-4 text-lg">
              {text.body}
            </p>
            <Link href="/studio" className={`${buttonClass()} mt-8`}>
              {text.link}
            </Link>
          </div>
          <Character agent="lumi" pose="standing" className="mx-auto w-full max-w-64 sm:max-w-none" />
        </div>
      </main>
    </>
  );
}
