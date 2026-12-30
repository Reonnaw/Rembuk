import Link from "next/link";
import type { CSSProperties } from "react";
import { AgentMark } from "@/components/agent-mark";
import { Character } from "@/components/character";
import { ExampleDecision, ExampleDiscussion } from "@/components/landing";
import { Logo, LogoMark } from "@/components/logo";
import { SailPainting } from "@/components/room-scene";
import { ThemeToggle } from "@/components/theme-toggle";
import { buttonClass } from "@/components/ui";
import { AGENTS, AGENT_IDS } from "@/lib/domain/agents";
import { LIMITATIONS } from "@/lib/domain/limitations";
import { REPORT_SECTIONS } from "@/lib/domain/report";

const nth = (index: number) => ({ "--i": index }) as CSSProperties;

export default function Home() {
  return (
    <>
      <header className="mx-auto flex w-full max-w-7xl items-center justify-between px-5 py-3 sm:px-8">
        <Logo />
        <div className="flex items-center gap-4">
          <ThemeToggle />
          <Link href="/login" className={buttonClass("quiet")}>
            Sign in
          </Link>
        </div>
      </header>

      <main className="flex-1">
        <section>
          <div className="mx-auto grid w-full max-w-7xl gap-x-20 gap-y-6 px-5 pt-8 pb-8 sm:px-8 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] lg:items-end lg:pt-12">
            <h1 className="rise text-5xl leading-[1.02] font-medium tracking-tight text-balance sm:text-7xl">
              Where art meets perspectives.
            </h1>
            <div className="rise" style={nth(1)}>
              <p className="max-w-lg text-lg leading-relaxed text-muted">
                Bring one artwork. Four AI specialists discuss it, disagree about it, and answer to
                you. You leave with a report in which every recommendation is yours to accept or
                refuse.
              </p>
              <Link href="/studio/new" className={`${buttonClass()} mt-5`}>
                Bring an artwork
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
              Who is in the room
            </h2>
            <p className="reveal mt-3 max-w-prose text-lg">
              Four colleagues around one artwork. Each carries the tool they think with. An
              Orchestrator calls only the ones your goal needs, and you can call the others yourself.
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
                        <span className="block text-sm leading-snug">{AGENTS[agent].role}</span>
                      </span>
                    </h3>
                    <p className="mt-3 text-sm leading-relaxed sm:text-base">{AGENTS[agent].about}</p>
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
              A report with nine sections
            </h2>
            <ol className="mt-6">
              {REPORT_SECTIONS.map(({ key, title }, index) => (
                <li key={key} className="reveal flex gap-4 border-b border-line py-2.5">
                  <span className="w-3 text-muted tabular-nums">{index + 1}</span>
                  {title}
                </li>
              ))}
            </ol>
          </div>
          <div className="lg:sticky lg:top-10 lg:self-start">
            <h2 className="reveal text-3xl font-medium tracking-tight sm:text-4xl">
              Four answers you can give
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
              Keep a record of the file
            </h2>
            <p className="mt-4 max-w-md leading-relaxed">
              Register a SHA-256 fingerprint, issue a digital certificate that refers to it, and
              prepare an NFT if you want one. All three are optional, and the discussion works without
              them.
            </p>
            <figure className="mt-10 max-w-md">
              <div className="border border-ink bg-surface p-5">
                <p className="flex items-center gap-2.5 border-b border-ink pb-3 font-medium">
                  <LogoMark />
                  Digital Certificate
                </p>
                <div className="grid grid-cols-[6rem_1fr] gap-5 pt-4">
                  <svg aria-hidden viewBox="0 0 148 143" className="w-full">
                    <SailPainting />
                  </svg>
                  <div className="min-w-0">
                    <p className="text-lg leading-snug font-medium italic">Untitled, with sail</p>
                    <p className="mt-2 font-mono text-xs leading-relaxed break-all text-muted">
                      cecbc27b6219d63ef965aa353fb9a40489b3157b9aa27772c94282245ff8c6bd
                    </p>
                  </div>
                </div>
              </div>
              <figcaption className="mt-2 text-sm">An example, not a real record.</figcaption>
            </figure>
          </div>
          <div>
            <h3 className="font-medium">What REMBUK cannot do, and will not do</h3>
            <ul className="mt-4 text-sm leading-relaxed">
              {Object.entries(LIMITATIONS).map(([id, text]) => (
                <li key={id} className="reveal border-t border-control/50 py-3">
                  {text}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>
    </>
  );
}
