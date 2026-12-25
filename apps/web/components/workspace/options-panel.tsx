"use client";

import type { JobOptions } from "@stemcraft/shared";
import { Switch } from "@/components/ui/switch";
import { Segmented } from "@/components/ui/segmented";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";

function Row({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between sm:gap-6">
      <div>
        <p className="text-sm font-medium">{label}</p>
        {hint ? <p className="text-xs text-text-dim">{hint}</p> : null}
      </div>
      {children}
    </div>
  );
}

function Toggle({
  label,
  hint,
  checked,
  onChange,
  disabled,
  why,
}: {
  label: string;
  hint: string;
  checked: boolean;
  onChange: (v: boolean) => void;
  disabled?: boolean;
  why?: string;
}) {
  const control = (
    <label className="flex items-center gap-3" aria-label={label}>
      <Switch checked={checked} onCheckedChange={onChange} disabled={disabled} aria-label={label} />
    </label>
  );
  return (
    <Row label={label} hint={disabled && why ? why : hint}>
      {disabled && why ? (
        <Tooltip>
          <TooltipTrigger render={<span tabIndex={0} />}>{control}</TooltipTrigger>
          <TooltipContent>{why}</TooltipContent>
        </Tooltip>
      ) : (
        control
      )}
    </Row>
  );
}

export function OptionsPanel({
  value,
  onChange,
  disabled,
}: {
  value: JobOptions;
  onChange: (o: JobOptions) => void;
  disabled?: boolean;
}) {
  const set = <K extends keyof JobOptions>(k: K, v: JobOptions[K]) =>
    onChange({ ...value, [k]: v });
  const multi = value.stems > 2;
  return (
    <fieldset
      disabled={disabled}
      data-testid="options"
      className="space-y-5 rounded-2xl border border-border bg-surface-1 p-5 disabled:opacity-60"
    >
      <legend className="sr-only">Separation options</legend>
      <Row label="Output" hint="What to extract">
        <Segmented
          label="Output"
          value={value.mode}
          onChange={(v) => set("mode", v)}
          options={[
            { value: "vocals", label: "Vocals" },
            { value: "instrumental", label: "Instrumental" },
            { value: "both", label: "Both" },
          ]}
        />
      </Row>
      <Row label="Stems" hint="Split the music into parts too">
        <Segmented
          label="Stems"
          value={value.stems}
          onChange={(v) =>
            onChange({
              ...value,
              stems: v,
              quality: v > 2 ? "standard" : value.quality,
              split_drums: v > 2 ? value.split_drums : false, // no drum stem in 2-stem mode
            })
          }
          options={[
            { value: 2, label: "2" },
            { value: 4, label: "4" },
            { value: 6, label: "6", hint: "beta" },
          ]}
        />
      </Row>
      <Row label="Vocal polish" hint="Clean up the isolated vocal">
        <Segmented
          label="Vocal polish"
          value={value.polish}
          onChange={(v) => set("polish", v)}
          options={[
            { value: "off", label: "Off" },
            { value: "light", label: "Light" },
            { value: "studio", label: "Studio" },
          ]}
        />
      </Row>
      <Toggle
        label="Lead / backing split"
        hint="Separate the lead vocal from harmonies"
        checked={value.split_lead}
        onChange={(v) => set("split_lead", v)}
      />
      <Toggle
        label="Split drums"
        hint="Kick, snare, hi-hat and cymbals as separate stems"
        checked={value.split_drums}
        onChange={(v) => set("split_drums", v)}
        disabled={!multi}
        why="Needs 4 or 6 stems."
      />
      <Toggle
        label="Max quality"
        hint="Two models averaged — slower, cleaner vocals"
        checked={value.quality === "max"}
        onChange={(v) => set("quality", v ? "max" : "standard")}
        disabled={multi}
        why="Max quality is for 2-stem mode."
      />
    </fieldset>
  );
}
