import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { cache } from "react";
import { DemoListingPage, ListingPage } from "@/components/public-listing";
import { isDemoAccount } from "@/lib/env";
import { getText } from "@/lib/i18n/server";
import { readPublicListing } from "@/lib/public-listing";

// The listing is read again for every request, so a withdrawn one disappears at once. The answer is
// streamed: a missing listing has status 200 with a noindex tag, as Next.js documents.
export const instant = false;

// Shared by the title and the page within one request only.
const load = cache((id: string) => readPublicListing(id));

export async function generateMetadata({ params }: PageProps<"/listing/[id]">): Promise<Metadata> {
  const fallback = { title: (await getText()).titles.listing };
  if (isDemoAccount) return { ...fallback, robots: { index: false } };
  // The page itself reports a failed read.
  const listing = await load((await params).id).catch(() => null);
  if (!listing) return fallback;
  const { title, artist_name, description, is_mock } = listing.payload;
  return {
    title: `${title}, ${artist_name}`,
    description: description.slice(0, 160),
    ...(is_mock && { robots: { index: false } }),
  };
}

export default async function Page({ params }: PageProps<"/listing/[id]">) {
  const { id } = await params;
  if (isDemoAccount) return <DemoListingPage id={id} />;
  const listing = await load(id);
  if (!listing) notFound();
  return <ListingPage listing={listing} />;
}
