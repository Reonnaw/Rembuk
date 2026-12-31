import { getText } from "@/lib/i18n/server";

export default async function ListingNotFound() {
  const text = (await getText()).listing;
  return (
    <div className="max-w-prose py-10">
      <h1 className="text-4xl font-medium tracking-tight text-balance">{text.goneTitle}</h1>
      <p className="mt-4 text-lg">{text.goneBody}</p>
    </div>
  );
}
