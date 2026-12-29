import { Notice, buttonClass } from "@/components/ui";

export function LoadState({
  what,
  error,
  retry,
}: {
  what: string;
  error?: string;
  retry?: () => void;
}) {
  if (!error) {
    return (
      <p role="status" className="py-10 text-sm text-muted">
        Loading {what}
      </p>
    );
  }
  return (
    <div className="space-y-4 py-10">
      <Notice tone="error">
        Could not load {what}. {error}
      </Notice>
      <button type="button" onClick={retry} className={buttonClass("secondary")}>
        Try again
      </button>
    </div>
  );
}
