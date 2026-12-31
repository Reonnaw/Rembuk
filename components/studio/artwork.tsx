"use client";

import { useText } from "@/components/language";
import { Easel } from "@/components/room-scene";
import type { Artwork } from "@/lib/domain/types";
import { artworkTitle, recordNumber } from "@/lib/format";
import { useLoad, useStudio } from "./provider";

function useArtworkUrl(artwork: Artwork) {
  const { studio } = useStudio();
  return useLoad(artwork.image_path, () => studio.store.imageUrl(artwork.image_path), { live: false });
}

export function ArtworkImage({ artwork, className = "" }: { artwork: Artwork; className?: string }) {
  const { t } = useText();
  const { data: url, error } = useArtworkUrl(artwork);
  if (error) {
    return <p className="p-3 text-sm text-danger">{t.artwork.imageFailed}</p>;
  }
  // The box keeps the artwork's proportions, so nothing moves when the file arrives.
  return (
    // eslint-disable-next-line @next/next/no-img-element -- private signed or local URL, not optimizable
    <img
      src={url}
      alt={artwork.description ?? t.artwork.alt(artworkTitle(artwork, t))}
      width={artwork.width}
      height={artwork.height}
      className={`object-contain ${url ? "" : "invisible"} ${className}`}
    />
  );
}

/** The artwork as it stands in the discussion room. */
export function ArtworkOnEasel({ artwork }: { artwork: Artwork }) {
  const { width, height } = artwork;
  const { data: url } = useArtworkUrl(artwork);
  return (
    <Easel width={width} height={height}>
      {url && <image href={url} width={width} height={height} />}
    </Easel>
  );
}

/** Set like a museum wall label: maker, title in italics, dimensions, catalogue number. */
export function WallLabel({ artwork, as: Title = "p" }: { artwork: Artwork; as?: "h1" | "h2" | "p" }) {
  const { user } = useStudio();
  const { t } = useText();
  return (
    <div className="min-w-0 text-sm leading-snug">
      <p className="truncate text-muted">{user.name}</p>
      <Title className={`break-words font-medium italic ${Title === "h1" ? "text-2xl" : "text-lg"}`}>
        {artworkTitle(artwork, t)}
      </Title>
      <p className="mt-1 text-muted tabular-nums">
        {artwork.width} × {artwork.height} px, {artwork.mime_type.replace("image/", "").toUpperCase()}
      </p>
      <p className="font-mono text-xs leading-5 text-muted">{t.artwork.number(recordNumber(artwork.id))}</p>
    </div>
  );
}
