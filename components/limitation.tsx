import { LIMITATIONS, type LimitationId } from "@/lib/domain/limitations";

/** States a product limit next to the feature it applies to. */
export function Limitation({ ids }: { ids: LimitationId[] }) {
  return (
    <div role="note" className="max-w-prose space-y-1 text-sm leading-relaxed text-muted">
      {ids.map((id) => (
        <p key={id}>{LIMITATIONS[id]}</p>
      ))}
    </div>
  );
}
