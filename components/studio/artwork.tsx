"use client";

import type { Artwork } from "@/lib/domain/types";
import { artworkTitle, recordNumber } from "@/lib/format";
import { useLoad, useStudio } from "./provider";

export function ArtworkImage({ artwork, className = "" }: { artwork: Artwork; className?: string }) {
  const { studio } = useStudio();
  const { data: url, error } = useLoad(
    artwork.image_path,
    () => studio.store.imageUrl(artwork.image_path),
    { live: false },
  );
  if (error) {
    return <p className="p-3 text-sm text-danger">The image could not be loaded.</p>;
  }
  // The box keeps the artwork's proportions, so nothing moves when the file arrives.
  return (
    // eslint-disable-next-line @next/next/no-img-element -- private signed or local URL, not optimizable
    <img
      src={url}
      alt={artwork.description ?? `Artwork: ${artworkTitle(artwork)}`}
      width={artwork.width}
      height={artwork.height}
      className={`object-contain ${url ? "" : "invisible"} ${className}`}
    />
  );
}

/** Set like a museum wall label: maker, title in italics, dimensions, catalogue number. */
export function WallLabel({ artwork, as: Title = "p" }: { artwork: Artwork; as?: "h1" | "h2" | "p" }) {
  const { user } = useStudio();
  return (
    <div className="min-w-0 text-sm leading-snug">
      <p className="truncate text-muted">{user.name}</p>
      <Title className={`break-words font-medium italic ${Title === "h1" ? "text-2xl" : "text-lg"}`}>
        {artworkTitle(artwork)}
      </Title>
      <p className="mt-1 text-muted tabular-nums">
        {artwork.width} × {artwork.height} px, {artwork.mime_type.replace("image/", "").toUpperCase()}
      </p>
      <p className="font-mono text-xs leading-5 text-muted">No. {recordNumber(artwork.id)}</p>
    </div>
  );
}
