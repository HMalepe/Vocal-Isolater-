"use client";

import { cn } from "@/lib/utils";

export type SegmentOption<T extends string | number> = {
  value: T;
  label: string;
  hint?: string;
  disabled?: boolean;
};

/** Accessible single-select segmented control (radiogroup). */
export function Segmented<T extends string | number>({
  value,
  onChange,
  options,
  label,
  className,
  disabled,
}: {
  value: T;
  onChange: (v: T) => void;
  options: SegmentOption<T>[];
  label: string;
  className?: string;
  disabled?: boolean;
}) {
  return (
    <div
      role="radiogroup"
      aria-label={label}
      className={cn("inline-flex rounded-[10px] border border-border bg-surface-1 p-1", className)}
    >
      {options.map((o) => {
        const active = o.value === value;
        return (
          <button
            key={String(o.value)}
            type="button"
            role="radio"
            aria-checked={active}
            disabled={disabled || o.disabled}
            onClick={() => onChange(o.value)}
            className={cn(
              "relative min-h-9 rounded-[7px] px-3.5 text-sm transition-colors duration-150",
              "disabled:cursor-not-allowed disabled:opacity-40",
              active
                ? "bg-surface-2 text-foreground shadow-[0_0_0_1px_var(--border)]"
                : "text-text-dim hover:text-foreground",
            )}
          >
            {o.label}
            {o.hint ? <span className="ml-1.5 text-[11px] text-text-dim">{o.hint}</span> : null}
          </button>
        );
      })}
    </div>
  );
}
