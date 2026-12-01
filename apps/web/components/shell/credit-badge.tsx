import { Coins } from "lucide-react";

/** Placeholder until credits are wired to Supabase (Phase 6/9). */
export function CreditBadge({ credits = 3 }: { credits?: number }) {
  return (
    <span
      className="inline-flex h-8 items-center gap-1.5 rounded-full border border-border bg-surface-1 px-3 text-sm"
      aria-label={`${credits} credits remaining`}
    >
      <Coins className="size-3.5 text-stem-vocals" aria-hidden />
      <span data-timecode>{credits}</span>
      <span className="text-text-dim">credits</span>
    </span>
  );
}
