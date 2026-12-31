"use client";

import { useId, useState, type FormEvent } from "react";
import { useText } from "@/components/language";
import { Field, Notice, buttonClass, describedBy, inputClass } from "@/components/ui";
import {
  CURRENCIES,
  PRODUCT_TYPES,
  contactHref,
  parseAmount,
  parseTags,
  type ListingEdit,
  type ProductType,
  type Proposal,
} from "@/lib/domain/listing";
import { formatMoney } from "@/lib/format";
import { messagesFor, type Messages } from "@/lib/i18n";

type ErrorKey = keyof Messages["listing"]["errors"];
type Name = keyof ListingEdit;

/** Reads and checks the form. The service checks everything again. */
export function readListing(form: FormData): {
  edit: ListingEdit;
  errors: Partial<Record<Name, ErrorKey>>;
} {
  const read = (key: string) => String(form.get(key) ?? "").trim();
  const errors: Partial<Record<Name, ErrorKey>> = {};
  for (const name of ["title", "artist_name", "description", "license"] as const) {
    if (!read(name)) errors[name] = "empty";
  }
  const tags = parseTags(read("tags"));
  if (tags.length > 20 || tags.some((tag) => tag.length > 40)) errors.tags = "tags";
  const amount = parseAmount(read("price"));
  if (!amount) errors.price = read("price") ? "price" : "priceMissing";
  const contact = read("contact");
  if (!contact) errors.contact = "contactMissing";
  else if (!contactHref(contact)) errors.contact = "contact";
  return {
    edit: {
      title: read("title"),
      artist_name: read("artist_name"),
      description: read("description"),
      license: read("license"),
      tags,
      product_type: read("product_type") as ProductType,
      price: amount ? { amount, currency: read("currency") } : null,
      contact,
    },
    errors,
  };
}

export function ListingForm({
  proposal,
  pending,
  error,
  onSave,
  onCancel,
}: {
  proposal: Proposal;
  pending: boolean;
  error: string | null;
  onSave: (edit: ListingEdit) => void;
  onCancel: () => void;
}) {
  const { t, language } = useText();
  const text = t.listing;
  const uid = useId();
  const { payload, price_range: range } = proposal;
  const [found, setFound] = useState<Partial<Record<Name, ErrorKey>>>({});
  const [typed, setTyped] = useState(payload.price?.amount.replace(".", ",") ?? "");
  const [currency, setCurrency] = useState(payload.price?.currency ?? range?.low.currency ?? "IDR");
  const [product, setProduct] = useState(payload.product_type);
  const amount = parseAmount(typed);
  const say = (name: Name) => found[name] && text.errors[found[name]];

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const { edit, errors } = readListing(new FormData(form));
    setFound(errors);
    // In the order of the page, so the first problem gets the focus.
    const first = [...form.elements].find((el) => (el as HTMLInputElement).name in errors);
    if (first) (first as HTMLElement).focus();
    else onSave(edit);
  }

  /** Attributes shared by every control. */
  const control = (name: Name, hint = false) => ({
    id: `${uid}-${name}`,
    name,
    "aria-invalid": !!found[name],
    "aria-describedby": describedBy(`${uid}-${name}`, { hint, error: !!found[name] }),
    className: inputClass,
  });

  return (
    <form
      onSubmit={submit}
      onInput={(event) => {
        const { name } = event.target as HTMLInputElement;
        setFound((old) => ({ ...old, [name]: undefined }));
      }}
      noValidate
      className="space-y-5"
    >
      <h3 className="text-xl font-medium">{text.editTitle}</h3>
      <div className="grid gap-5 sm:grid-cols-[minmax(0,1fr)_8rem]">
        <Field id={`${uid}-price`} label={text.price} hint={text.priceHint} error={say("price")}>
          <input
            {...control("price", true)}
            inputMode="decimal"
            autoComplete="off"
            value={typed}
            onChange={(event) => setTyped(event.target.value)}
          />
          <p aria-live="polite" className="min-h-5 text-sm tabular-nums">
            {amount && text.priceReads(formatMoney({ amount, currency }, language))}
          </p>
        </Field>
        <Field id={`${uid}-currency`} label={text.currency}>
          <select
            id={`${uid}-currency`}
            name="currency"
            value={currency}
            onChange={(event) => setCurrency(event.target.value)}
            className={`${inputClass} sm:mt-6.5`}
          >
            {[...new Set([currency, ...CURRENCIES])].map((code) => (
              <option key={code}>{code}</option>
            ))}
          </select>
        </Field>
      </div>
      {range && range.product_type === product && (
        <p className="text-sm text-muted">
          {text.range(formatMoney(range.low, language), formatMoney(range.high, language), range.count)}
        </p>
      )}
      <Field id={`${uid}-contact`} label={text.contact} hint={text.contactHint} error={say("contact")}>
        <input
          {...control("contact", true)}
          maxLength={300}
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          defaultValue={payload.contact ?? ""}
        />
        <ContactNotice language={payload.language} />
      </Field>
      <Field id={`${uid}-title`} label={text.title} error={say("title")}>
        <input {...control("title")} maxLength={200} defaultValue={payload.title} />
      </Field>
      <Field id={`${uid}-artist_name`} label={text.artist} error={say("artist_name")}>
        <input {...control("artist_name")} maxLength={120} defaultValue={payload.artist_name} />
      </Field>
      <Field id={`${uid}-description`} label={text.description} error={say("description")}>
        <textarea {...control("description")} rows={6} maxLength={4000} defaultValue={payload.description} />
      </Field>
      <Field id={`${uid}-product_type`} label={text.productType}>
        <select
          {...control("product_type")}
          value={product}
          onChange={(event) => setProduct(event.target.value as ProductType)}
        >
          {PRODUCT_TYPES.map((type) => (
            <option key={type} value={type}>
              {text.productTypes[type]}
            </option>
          ))}
        </select>
      </Field>
      <Field id={`${uid}-license`} label={text.license} hint={text.licenseHint} error={say("license")}>
        <textarea {...control("license", true)} rows={2} maxLength={1000} defaultValue={payload.license} />
      </Field>
      <Field id={`${uid}-tags`} label={text.tags} hint={text.tagsHint} error={say("tags")}>
        <input {...control("tags", true)} defaultValue={payload.tags.join(", ")} />
      </Field>
      {error && <Notice tone="error">{text.notSaved} {error}</Notice>}
      <p className="text-sm text-muted">{text.saveNote}</p>
      <div className="flex flex-wrap gap-2">
        <button type="submit" disabled={pending} className={buttonClass()}>
          {pending ? text.saving : text.save}
        </button>
        <button type="button" disabled={pending} onClick={onCancel} className={buttonClass("secondary")}>
          {text.cancel}
        </button>
      </div>
    </form>
  );
}

/** In the language of the listing, as the contract asks. */
export function ContactNotice({ language }: { language: Proposal["payload"]["language"] }) {
  return (
    <p lang={language} className="text-sm font-medium">
      {messagesFor(language).listing.contactNotice}
    </p>
  );
}
