"use client";

import { useText } from "@/components/language";
import type { MarketNote } from "@/lib/domain/types";
import { formatTime } from "@/lib/format";

/** Keeps sourced findings and guesses in separate, labelled lists. */
export function MarketNotes({ notes }: { notes: MarketNote[] }) {
  const { t, language } = useText();
  const text = t.market;
  const retrieved = notes.filter((note) => note.kind === "retrieved");
  const hypotheses = notes.filter((note) => note.kind === "hypothesis");
  return (
    <div className="mt-4 grid gap-px border border-line bg-line text-sm md:grid-cols-2">
      <section className="bg-surface p-4">
        <h4 className="font-medium">{text.retrieved}</h4>
        {retrieved.length ? (
          <ul className="mt-2 space-y-3">
            {retrieved.map((note, index) => (
              <li key={index}>
                <p>{note.text}</p>
                <p className="mt-1 text-muted tabular-nums">
                  <a
                    href={note.source_url}
                    target="_blank"
                    rel="noreferrer"
                    className="break-words underline underline-offset-4 hover:text-ink"
                  >
                    {note.source_title}
                  </a>
                  , {text.retrievedAt(formatTime(note.retrieved_at, language))}
                </p>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-2 text-muted">{text.nothing}</p>
        )}
      </section>
      <section className="bg-sunk p-4">
        <h4 className="font-medium">{text.hypotheses}</h4>
        {hypotheses.length ? (
          <ul className="mt-2 space-y-3">
            {hypotheses.map((note, index) => (
              <li key={index}>{note.text}</li>
            ))}
          </ul>
        ) : (
          <p className="mt-2 text-muted">{text.none}</p>
        )}
      </section>
    </div>
  );
}
