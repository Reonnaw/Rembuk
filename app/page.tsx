import Link from "next/link";
import type { CSSProperties } from "react";
import { AgentMark } from "@/components/agent-mark";
import { Character } from "@/components/character";
import { ExampleDecision, ExampleDiscussion } from "@/components/landing";
import { LanguageToggle } from "@/components/language";
import { Logo, LogoMark } from "@/components/logo";
import { SailPainting } from "@/components/room-scene";
import { ThemeToggle } from "@/components/theme-toggle";
import { buttonClass } from "@/components/ui";
import { AGENTS, AGENT_IDS } from "@/lib/domain/agents";
import { REPORT_SECTIONS } from "@/lib/domain/report";
import { getText } from "@/lib/i18n/server";

const nth = (index: number) => ({ "--i": index }) as CSSProperties;

export default async function Home() {
  const t = await getText();
  const text = t.landing;
  return (
    <>
      <header className="mx-auto flex w-full max-w-7xl items-center justify-between px-5 py-3 sm:px-8">
        <Logo />
        <div className="flex items-center gap-1 sm:gap-4">
          <LanguageToggle />
          <ThemeToggle />
          <Link href="/login" className={buttonClass("quiet")}>
            {text.signIn}
          </Link>
        </div>
      </header>

      <main className="flex-1">
        <section>
          <div className="mx-auto grid w-full max-w-7xl gap-x-20 gap-y-6 px-5 pt-8 pb-8 sm:px-8 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] lg:items-end lg:pt-12">
            <h1 className="rise text-5xl leading-[1.02] font-medium tracking-tight text-balance sm:text-7xl">
              {text.headline}
            </h1>
            <div className="rise" style={nth(1)}>
              <p className="max-w-lg text-lg leading-relaxed text-muted">
                {text.intro}
              </p>
              <Link href="/studio/new" className={`${buttonClass()} mt-5`}>
                {text.start}
              </Link>
            </div>
          </div>
          <div className="rise" style={nth(2)}>
            <ExampleDiscussion />
          </div>
        </section>

        <section aria-labelledby="agents" className="bg-stage pt-20 pb-14 lg:pt-24">
          <div className="mx-auto w-full max-w-7xl px-5 sm:px-8">
            <h2 id="agents" className="reveal text-4xl font-medium tracking-tight sm:text-5xl">
              {text.roomTitle}
            </h2>
            <p className="reveal mt-3 max-w-prose text-lg">
              {text.roomIntro}
            </p>
            <ul className="mt-10 grid grid-cols-2 gap-y-12 lg:grid-cols-4">
              {AGENT_IDS.map((agent, index) => (
                <li key={agent}>
                  <div className="border-b-[1.5px] border-ink">
                    <div className="reveal" style={nth(index)}>
                      <Character agent={agent} pose="standing" className="mx-auto w-full max-w-72" />
                    </div>
                  </div>
                  <div className="reveal pt-4 pr-5 lg:pr-8" style={nth(index)}>
                    <h3 className="flex items-center gap-3">
                      <AgentMark agent={agent} />
                      <span className="min-w-0">
                        <span className="block text-xl leading-tight font-medium">
                          {AGENTS[agent].name}
                        </span>
                        <span className="block text-sm leading-snug">{t.agents[agent].role}</span>
                      </span>
                    </h3>
                    <p className="mt-3 text-sm leading-relaxed sm:text-base">{t.agents[agent].about}</p>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section
          aria-labelledby="report"
          className="mx-auto grid w-full max-w-7xl gap-x-20 gap-y-12 px-5 pt-16 pb-24 sm:px-8 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]"
        >
          <div>
            <h2 id="report" className="reveal text-3xl font-medium tracking-tight sm:text-4xl">
              {text.reportTitle}
            </h2>
            <ol className="mt-6">
              {REPORT_SECTIONS.map(({ key }, index) => (
                <li key={key} className="reveal flex gap-4 border-b border-line py-2.5">
                  <span className="w-3 text-muted tabular-nums">{index + 1}</span>
                  {t.sections[key]}
                </li>
              ))}
            </ol>
          </div>
          <div className="lg:sticky lg:top-10 lg:self-start">
            <h2 className="reveal text-3xl font-medium tracking-tight sm:text-4xl">
              {text.answersTitle}
            </h2>
            <div className="reveal mt-6">
              <ExampleDecision />
            </div>
          </div>
        </section>
      </main>

      <section aria-labelledby="record" className="bg-sunk">
        <div className="mx-auto grid w-full max-w-7xl gap-12 px-5 py-20 sm:px-8 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-20">
          <div className="reveal">
            <h2 id="record" className="text-3xl font-medium tracking-tight text-provenance">
              {text.recordTitle}
            </h2>
            <p className="mt-4 max-w-md leading-relaxed">
              {text.recordIntro}
            </p>
            <figure className="mt-10 max-w-md">
              <div className="border border-ink bg-surface p-5">
                <p className="flex items-center gap-2.5 border-b border-ink pb-3 font-medium">
                  <LogoMark />
                  {t.certificate.title}
                </p>
                <div className="grid grid-cols-[6rem_1fr] gap-5 pt-4">
                  <svg aria-hidden viewBox="0 0 148 143" className="w-full">
                    <SailPainting />
                  </svg>
                  <div className="min-w-0">
                    <p className="text-lg leading-snug font-medium italic">{text.exampleTitle}</p>
                    <p className="mt-2 font-mono text-xs leading-relaxed break-all text-muted">
                      cecbc27b6219d63ef965aa353fb9a40489b3157b9aa27772c94282245ff8c6bd
                    </p>
                  </div>
                </div>
              </div>
              <figcaption className="mt-2 text-sm">{text.exampleRecord}</figcaption>
            </figure>
          </div>
          <div>
            <h3 className="font-medium">{text.limits}</h3>
            <ul className="mt-4 text-sm leading-relaxed">
              {Object.entries(t.limitations).map(([id, limit]) => (
                <li key={id} className="reveal border-t border-control/50 py-3">
                  {limit}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>
    </>
  );
}
