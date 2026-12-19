"use client";

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

export const SHORTCUTS: Array<[string, string]> = [
  ["Space", "Play / pause"],
  ["← / →", "Back / forward 5 s (Shift: 1 s)"],
  ["Home / End", "Jump to start / end"],
  ["L", "Loop on / off"],
  ["Esc", "Clear loop region"],
  ["+ / −", "Zoom in / out"],
  ["A", "Toggle A/B mode"],
  ["1 – 9", "A/B: switch source instantly at the same position"],
  ["?", "Show this list"],
];

export function ShortcutsDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Keyboard shortcuts</DialogTitle>
          <DialogDescription>
            Click a waveform to seek. Drag across it to loop that region.
          </DialogDescription>
        </DialogHeader>
        <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 text-sm">
          {SHORTCUTS.map(([k, d]) => (
            <div key={k} className="contents">
              <dt>
                <kbd className="rounded-md border border-border bg-surface-2 px-2 py-0.5 font-mono text-xs">
                  {k}
                </kbd>
              </dt>
              <dd className="text-text-dim">{d}</dd>
            </div>
          ))}
        </dl>
      </DialogContent>
    </Dialog>
  );
}
