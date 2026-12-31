"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useId, useRef, useState, type FormEvent } from "react";
import { AgentMark } from "@/components/agent-mark";
import { useText } from "@/components/language";
import { Limitation } from "@/components/limitation";
import { Field, Notice, buttonClass, describedBy, inputClass } from "@/components/ui";
import { OBJECTIVES } from "@/lib/domain/agents";
import type { Artwork, Objective } from "@/lib/domain/types";
import { AppError, errorText } from "@/lib/errors";
import { agentNames } from "@/lib/i18n";
import { IMAGE_TYPES, MAX_IMAGE_BYTES } from "@/lib/studio";
import { ArtworkImage, WallLabel } from "./artwork";
import { LoadState } from "./load-state";
import { useAction, useLoad, useStudio } from "./provider";

interface Picked {
  file: File;
  url: string;
  width: number;
  height: number;
}

/** Causes, not texts, so a shown error follows the language. */
type Errors = Partial<Record<"image" | "intention" | "desired_outcome", unknown>>;

const MISSING = "missing";

async function readImage(file: File): Promise<Picked> {
  if (!IMAGE_TYPES.includes(file.type)) throw new AppError((t) => t.fileType);
  if (file.size > MAX_IMAGE_BYTES) throw new AppError((t) => t.fileSize);
  const bitmap = await createImageBitmap(file).catch(() => {
    throw new AppError((t) => t.fileUnreadable);
  });
  const { width, height } = bitmap;
  bitmap.close();
  return { file, url: URL.createObjectURL(file), width, height };
}

export function NewSessionForm() {
  const params = useSearchParams();
  const artworkId = params.get("artwork");
  const { studio } = useStudio();
  const { data, error, retry } = useLoad(`new:${artworkId}`, async () => ({
    artwork: artworkId ? await studio.store.get("artworks", artworkId) : null,
  }));
  if (!data) return <LoadState what="form" error={error} retry={retry} />;
  return <SessionForm key={artworkId} existing={data.artwork} objective={params.get("objective")} />;
}

const OBJECTIVE_IDS = Object.keys(OBJECTIVES) as Objective[];

function SessionForm({
  existing,
  objective,
}: {
  existing: Artwork | null;
  /** Taken from the URL, so it can be anything. */
  objective: string | null;
}) {
  const preset = OBJECTIVE_IDS.find((id) => id === objective) ?? OBJECTIVE_IDS[0];
  const router = useRouter();
  const { studio } = useStudio();
  const { t, language } = useText();
  const text = t.session;
  const { pending, error, run } = useAction();
  const uid = useId();
  const [picked, setPicked] = useState<Picked | null>(null);
  const [causes, setCauses] = useState<Errors>({});
  const show = (cause: unknown, missing: string) =>
    cause === undefined ? undefined : cause === MISSING ? missing : errorText(cause, t);
  const errors = {
    image: show(causes.image, text.imageMissing),
    intention: show(causes.intention, text.intentionMissing),
    desired_outcome: show(causes.desired_outcome, text.outcomeMissing),
  };
  // Kept so a retry after a failed second step does not add the artwork twice.
  const saved = useRef<Artwork | null>(null);

  function showImage(next: Picked | null, cause?: unknown) {
    if (picked) URL.revokeObjectURL(picked.url);
    saved.current = null;
    setPicked(next);
    setCauses((old) => ({ ...old, image: cause }));
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const values = new FormData(form);
    const read = (key: string) => String(values.get(key) ?? "").trim();

    const found: Errors = {
      image: existing || picked ? undefined : (causes.image ?? MISSING),
      intention: read("intention") ? undefined : MISSING,
      desired_outcome: read("desired_outcome") ? undefined : MISSING,
    };
    setCauses(found);
    const first = Object.entries(found).find(([, cause]) => cause)?.[0];
    if (first) {
      (form.elements.namedItem(first) as HTMLElement | null)?.focus();
      return;
    }

    await run(async () => {
      saved.current ??=
        existing ??
        (await studio.addArtwork({
          ...picked!,
          title: read("title"),
          description: read("description"),
        }));
      const discussion = await studio.startSession(saved.current.id, {
        objective: read("objective") as Objective,
        intention: read("intention"),
        desired_outcome: read("desired_outcome"),
        language,
      });
      // The router keeps this page alive in the background, so clear it for the next session.
      form.reset();
      showImage(null);
      router.push(`/studio/discussions/${discussion.id}`);
    });
  }

  return (
    <form
      onSubmit={submit}
      onInput={(event) => {
        const { name } = event.target as HTMLInputElement;
        if (name !== "image") setCauses((old) => ({ ...old, [name]: undefined }));
      }}
      noValidate
    >
      <h1 className="text-3xl font-medium tracking-tight">
        {existing ? text.again : text.title}
      </h1>

      <div className="mt-8 grid gap-10 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] lg:gap-16">
        <div className="space-y-6">
          {existing ? (
            <>
              <div className="flex max-h-[28rem] justify-center bg-sunk p-6">
                <ArtworkImage artwork={existing} className="max-h-[25rem] max-w-full" />
              </div>
              <WallLabel artwork={existing} />
            </>
          ) : (
            <>
              <div>
                <label htmlFor={`${uid}-image`} className="block text-sm font-medium">
                  {text.image}
                </label>
                <div className="relative mt-1.5 flex min-h-72 items-center justify-center border border-control bg-sunk p-6 focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-accent">
                  {picked ? (
                    // eslint-disable-next-line @next/next/no-img-element -- local preview
                    <img
                      src={picked.url}
                      alt={text.preview}
                      className="pop max-h-96 max-w-full object-contain"
                    />
                  ) : (
                    <p className="text-center text-sm">
                      <span className="font-medium underline underline-offset-4">{text.choose}</span>{" "}
                      {text.drop}
                    </p>
                  )}
                  {/* The input covers the frame, so the browser handles click, keyboard and drop. */}
                  <input
                    id={`${uid}-image`}
                    name="image"
                    type="file"
                    accept={IMAGE_TYPES.join(",")}
                    aria-invalid={!!errors.image}
                    aria-describedby={describedBy(`${uid}-image`, { hint: true, error: !!errors.image })}
                    onChange={(event) => {
                      const file = event.target.files?.[0];
                      if (!file) return;
                      readImage(file).then(showImage, (cause: unknown) => showImage(null, cause));
                    }}
                    className="absolute inset-0 cursor-pointer opacity-0"
                  />
                </div>
                <p id={`${uid}-image-hint`} className="mt-1.5 text-sm text-muted tabular-nums">
                  {picked
                    ? `${picked.file.name}, ${picked.width} × ${picked.height} px. ${text.replace}`
                    : text.formats}
                </p>
                {errors.image && (
                  <p id={`${uid}-image-error`} role="alert" className="mt-1.5 text-sm text-danger">
                    {errors.image}
                  </p>
                )}
              </div>
              <Field id={`${uid}-title`} label={text.name} optional>
                <input id={`${uid}-title`} name="title" maxLength={200} className={inputClass} />
              </Field>
              <Field
                id={`${uid}-description`}
                label={text.description}
                hint={text.descriptionHint}
                optional
              >
                <textarea
                  id={`${uid}-description`}
                  name="description"
                  rows={3}
                  maxLength={4000}
                  aria-describedby={describedBy(`${uid}-description`, { hint: true })}
                  className={inputClass}
                />
              </Field>
            </>
          )}
        </div>

        <div className="space-y-8">
          {/* The key applies a new choice from the dashboard without clearing what was typed below. */}
          <fieldset key={preset}>
            <legend className="text-sm font-medium">{text.objective}</legend>
            <div className="mt-2 border-t border-ink">
              {OBJECTIVE_IDS.map((id) => {
                const { label, summary } = t.objectives[id];
                const { agents } = OBJECTIVES[id];
                return (
                  <label
                    key={id}
                    className="group grid grid-cols-[auto_1fr_auto] gap-x-4 border-b border-line px-1 py-4 transition-colors hover:bg-surface has-checked:bg-surface"
                  >
                    <input
                      type="radio"
                      name="objective"
                      value={id}
                      defaultChecked={id === preset}
                      className="mt-1 size-4 accent-accent"
                    />
                    <span>
                      <span className="block font-medium">{label}</span>
                      <span className="block text-sm text-muted">{summary}</span>
                      <span className="mt-1 block text-sm text-muted">
                        {text.calls(agentNames(agents, language))}
                      </span>
                    </span>
                    <span className="flex max-w-19 flex-wrap content-start justify-end gap-1 opacity-60 transition-opacity group-has-checked:opacity-100 group-hover:opacity-100 sm:max-w-none">
                      {agents.map((agent) => (
                        <AgentMark key={agent} agent={agent} />
                      ))}
                    </span>
                  </label>
                );
              })}
            </div>
          </fieldset>

          <Field
            id={`${uid}-intention`}
            label={text.intention}
            hint={text.intentionHint}
            error={errors.intention}
          >
            <textarea
              id={`${uid}-intention`}
              name="intention"
              rows={3}
              maxLength={2000}
              aria-invalid={!!errors.intention}
              aria-describedby={describedBy(`${uid}-intention`, { hint: true, error: !!errors.intention })}
              className={inputClass}
            />
          </Field>
          <Field
            id={`${uid}-desired_outcome`}
            label={text.outcome}
            hint={text.outcomeHint}
            error={errors.desired_outcome}
          >
            <textarea
              id={`${uid}-desired_outcome`}
              name="desired_outcome"
              rows={2}
              maxLength={2000}
              aria-invalid={!!errors.desired_outcome}
              aria-describedby={describedBy(`${uid}-desired_outcome`, {
                hint: true,
                error: !!errors.desired_outcome,
              })}
              className={inputClass}
            />
          </Field>

          <p className="text-sm text-muted">{text.language}</p>
          <Limitation ids={["approval"]} />
          {error && <Notice tone="error">{text.failed} {error}</Notice>}
          <button type="submit" disabled={pending} className={buttonClass()}>
            {pending ? text.saving : text.submit}
          </button>
        </div>
      </div>
    </form>
  );
}
