"use client";

import type { ReactNode } from "react";
import { useText } from "@/components/language";
import { contactHref, type ListingPayload } from "@/lib/domain/listing";
import { formatMoney } from "@/lib/format";

/** The complete listing. The review and the public page share it, so they cannot differ. */
export function ListingDetails({
  payload,
  image,
  as: Title = "h3",
}: {
  payload: ListingPayload;
  image: ReactNode;
  as?: "h1" | "h3";
}) {
  const { t, language } = useText();
  const text = t.listing;
  const { price, contact } = payload;
  const missing = <span className="font-medium text-danger">{text.missing}</span>;
  return (
    <div className="grid gap-6 sm:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] sm:gap-8">
      <div className="flex items-start justify-center self-start bg-sunk p-4">{image}</div>
      <div className="min-w-0">
        {payload.is_mock && (
          <p className="mb-4 border border-ink bg-sunk px-3 py-2 text-sm font-medium">{text.mock}</p>
        )}
        <Title
          lang={payload.language}
          className={`leading-tight font-medium break-words italic ${Title === "h1" ? "text-3xl sm:text-4xl" : "text-2xl"}`}
        >
          {payload.title}
        </Title>
        <p className="mt-1 break-words text-muted">{payload.artist_name}</p>
        <p className="mt-4 text-xl font-medium tabular-nums">
          {price ? formatMoney(price, language) : <>{text.price}: {missing}</>}
        </p>
        <p
          lang={payload.language}
          className="mt-4 max-w-prose leading-relaxed break-words whitespace-pre-line"
        >
          {payload.description}
        </p>
        <dl className="mt-6 border-t border-line text-sm">
          <Row label={text.productType}>{text.productTypes[payload.product_type]}</Row>
          <Row label={text.license}>
            <span lang={payload.language} className="whitespace-pre-line">
              {payload.license}
            </span>
          </Row>
          {payload.tags.length > 0 && (
            <Row label={text.tags}>
              <span lang={payload.language}>{payload.tags.join(", ")}</span>
            </Row>
          )}
          <Row label={text.contact}>{contact ? <Contact value={contact} /> : missing}</Row>
        </dl>
      </div>
    </div>
  );
}

function Contact({ value }: { value: string }) {
  const href = contactHref(value);
  if (!href) return value;
  return (
    <a
      href={href}
      rel="nofollow noopener noreferrer"
      target={href.startsWith("https:") ? "_blank" : undefined}
      className="break-all underline underline-offset-4"
    >
      {value}
    </a>
  );
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid grid-cols-[7rem_minmax(0,1fr)] gap-4 border-b border-line py-2.5">
      <dt className="text-muted">{label}</dt>
      <dd className="break-words">{children}</dd>
    </div>
  );
}
