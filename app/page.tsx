import Link from "next/link";
import { AgentMark } from "@/components/agent-mark";
import { ThemeToggle } from "@/components/theme-toggle";
import { buttonClass } from "@/components/ui";
import { AGENTS, AGENT_IDS } from "@/lib/domain/agents";
import { LIMITATIONS } from "@/lib/domain/limitations";
import { REPORT_SECTIONS } from "@/lib/domain/report";
import type { AgentId } from "@/lib/domain/types";

// Translated from the example discussion in the product blueprint.
const EXCHANGE: [AgentId, string][] = [
  ["lumi", "The main subject holds attention, but the space around it is quite wide."],
  ["rana", "I think that empty space supports the minimal feeling. The colors sit well together too."],
  ["nara", "Work like this could appeal to people who like minimal decoration. That is a guess so far."],
  ["kavi", "Then I would position it as wall art, not only as a digital illustration."],
];

const DECISIONS = [
  ["Accept", "The wording is marked as approved."],
  ["Edit", "Your version counts. The agent's wording stays on file next to it."],
  ["Reject", "It is struck from the report and nothing follows from it."],
  ["Discuss again", "It goes back to the agent who said it, with your question."],
];

export default function Home() {
  return (
    <>
      <header className="mx-auto flex w-full max-w-7xl items-center justify-between px-5 py-3 sm:px-8">
        <span className="font-semibold tracking-tight">REMBUK</span>
        <div className="flex items-center gap-4">
          <ThemeToggle />
          <Link href="/login" className={buttonClass("quiet")}>
            Sign in
          </Link>
        </div>
      </header>

      <main className="mx-auto w-full max-w-7xl flex-1 px-5 sm:px-8">
        <section className="grid gap-12 pt-[8vh] pb-24 lg:grid-cols-[minmax(0,6fr)_minmax(0,5fr)] lg:gap-20">
          <div>
            <h1 className="text-5xl leading-[1.02] font-medium tracking-tight text-balance sm:text-7xl">
              Where art meets perspectives.
            </h1>
            <p className="mt-6 max-w-lg text-lg leading-relaxed text-muted">
              Bring one artwork. Four AI specialists discuss it, disagree about it, and answer to you.
              You leave with a report in which every recommendation is yours to accept or refuse.
            </p>
            <Link href="/studio/new" className={`${buttonClass()} mt-8`}>
              Bring an artwork
            </Link>
          </div>

          <figure className="self-end">
            <ol className="space-y-5">
              {EXCHANGE.map(([agent, line]) => (
                <li key={agent} className="grid grid-cols-[auto_1fr] gap-4">
                  <AgentMark agent={agent} />
                  <p className="leading-relaxed">
                    <span className="block text-sm font-medium">{AGENTS[agent].name}</span>
                    {line}
                  </p>
                </li>
              ))}
              <li className="border border-ink bg-surface p-5 sm:ml-13">
                <p className="text-sm font-medium">The artist</p>
                <p className="mt-1 text-xl leading-snug font-medium italic">
                  I actually wanted this painting to show loneliness, not calm.
                </p>
              </li>
            </ol>
            <figcaption className="mt-4 text-sm text-muted">
              An example exchange. After a note like this, the agents reread the work.
            </figcaption>
          </figure>
        </section>

        <section aria-labelledby="agents" className="border-t border-ink pt-8 pb-24">
          <h2 id="agents" className="text-3xl font-medium tracking-tight">
            Who is in the room
          </h2>
          <p className="mt-2 max-w-prose text-muted">
            An Orchestrator calls only the agents your goal needs. You can call the others yourself.
          </p>
          <dl className="mt-8">
            {AGENT_IDS.map((agent) => (
              <div
                key={agent}
                className="grid gap-x-8 gap-y-1 border-t border-line py-5 md:grid-cols-[18rem_1fr]"
              >
                <dt className="flex items-center gap-3">
                  <AgentMark agent={agent} />
                  <span>
                    <span className="block font-medium">{AGENTS[agent].name}</span>
                    <span className="block text-sm text-muted">{AGENTS[agent].role}</span>
                  </span>
                </dt>
                <dd className="text-xl leading-snug">{AGENTS[agent].asks}</dd>
              </div>
            ))}
          </dl>
        </section>

        <section
          aria-labelledby="report"
          className="grid gap-12 border-t border-ink pt-8 pb-24 lg:grid-cols-2 lg:gap-20"
        >
          <div>
            <h2 id="report" className="text-3xl font-medium tracking-tight">
              A report with nine sections
            </h2>
            <ol className="mt-6 columns-1 gap-8 sm:columns-2">
              {REPORT_SECTIONS.map(({ key, title }, index) => (
                <li key={key} className="flex gap-4 border-b border-line py-2.5">
                  <span className="w-3 text-muted tabular-nums">{index + 1}</span>
                  {title}
                </li>
              ))}
            </ol>
          </div>
          <div>
            <h2 className="text-3xl font-medium tracking-tight">Four answers you can give</h2>
            <dl className="mt-6">
              {DECISIONS.map(([name, effect]) => (
                <div key={name} className="grid gap-x-6 border-b border-line py-2.5 sm:grid-cols-[8rem_1fr]">
                  <dt className="font-medium">{name}</dt>
                  <dd className="text-muted">{effect}</dd>
                </div>
              ))}
            </dl>
          </div>
        </section>
      </main>

      <section aria-labelledby="record" className="bg-sunk">
        <div className="mx-auto grid w-full max-w-7xl gap-12 px-5 py-20 sm:px-8 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-20">
          <div>
            <h2 id="record" className="text-3xl font-medium tracking-tight text-provenance">
              Keep a record of the file
            </h2>
            <p className="mt-4 max-w-md leading-relaxed">
              Register a SHA-256 fingerprint, issue a digital certificate that refers to it, and
              prepare an NFT if you want one. All three are optional, and the discussion works without
              them.
            </p>
          </div>
          <div>
            <h3 className="font-medium">What REMBUK cannot do, and will not do</h3>
            <ul className="mt-4 text-sm leading-relaxed">
              {Object.entries(LIMITATIONS).map(([id, text]) => (
                <li key={id} className="border-t border-control/50 py-3">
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
