"use client";

import { useState, type ReactNode } from "react";
import { Download, Music2, Play } from "lucide-react";
import { toast } from "sonner";
import { STEM_COLORS, STEM_KINDS } from "@stemcraft/shared";
import { FadeIn, Stagger } from "@/components/motion/primitives";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Toggle } from "@/components/ui/toggle";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section aria-labelledby={title} className="space-y-4">
      <h2 id={title} className="text-xl font-semibold">
        {title}
      </h2>
      <div className="flex flex-wrap items-center gap-4">{children}</div>
    </section>
  );
}

export function UiKit() {
  const [volume, setVolume] = useState<number[]>([70]);
  const [mode, setMode] = useState<string[]>(["both"]);
  return (
    <div className="space-y-12">
      <FadeIn>
        <h1 className="text-4xl font-semibold">UI kit</h1>
        <p className="mt-2 max-w-prose text-text-dim">
          Every component and state of the Stemcraft design system. Dev-only.
        </p>
      </FadeIn>

      <Section title="Buttons">
        <Button>Isolate vocals</Button>
        <Button variant="secondary">Secondary</Button>
        <Button variant="outline">Outline</Button>
        <Button variant="ghost">Ghost</Button>
        <Button variant="destructive">Delete</Button>
        <Button variant="link">Link</Button>
        <Button disabled>Disabled</Button>
        <Button loading>Loading</Button>
        <Button size="sm">Small</Button>
        <Button size="lg">Large</Button>
        <Button size="icon" aria-label="Play">
          <Play />
        </Button>
        <Button variant="outline">
          <Download /> Download
        </Button>
      </Section>

      <Section title="Segmented controls & toggles">
        <ToggleGroup value={mode} onValueChange={setMode} aria-label="Mode" variant="outline">
          <ToggleGroupItem value="vocals">Vocals</ToggleGroupItem>
          <ToggleGroupItem value="instrumental">Instrumental</ToggleGroupItem>
          <ToggleGroupItem value="both">Both</ToggleGroupItem>
        </ToggleGroup>
        <Toggle aria-label="Mute" variant="outline">
          M
        </Toggle>
        <Toggle aria-label="Solo" variant="outline" defaultPressed>
          S
        </Toggle>
        <Toggle aria-label="Disabled" variant="outline" disabled>
          L
        </Toggle>
        <label className="flex items-center gap-2 text-sm">
          <Switch /> Lead / backing split <Badge variant="secondary">+1</Badge>
        </label>
        <label className="flex items-center gap-2 text-sm">
          <Switch disabled /> Disabled
        </label>
      </Section>

      <Section title="Tabs">
        <Tabs defaultValue="stems" className="w-full max-w-md">
          <TabsList>
            <TabsTrigger value="stems">Stems</TabsTrigger>
            <TabsTrigger value="ab">A/B</TabsTrigger>
          </TabsList>
          <TabsContent value="stems" className="text-sm text-text-dim">
            Stacked waveform lanes.
          </TabsContent>
          <TabsContent value="ab" className="text-sm text-text-dim">
            Instant source switching.
          </TabsContent>
        </Tabs>
      </Section>

      <Section title="Inputs & slider">
        <Input placeholder="Search library" className="max-w-xs" aria-label="Search library" />
        <Input placeholder="Invalid" aria-invalid className="max-w-xs" aria-label="Invalid input" />
        <Input placeholder="Disabled" disabled className="max-w-xs" aria-label="Disabled input" />
        <div className="flex w-64 items-center gap-3">
          <Slider
            value={volume}
            onValueChange={(v) => setVolume(v as number[])}
            aria-label="Volume"
          />
          <span data-timecode className="w-8 text-sm text-text-dim">
            {volume[0]}
          </span>
        </div>
      </Section>

      <Section title="Progress & skeleton">
        <div className="w-full max-w-md space-y-4">
          <Progress value={0} aria-label="Queued" />
          <Progress value={42} aria-label="Separating" />
          <Progress value={100} aria-label="Done" />
        </div>
        <div className="w-full max-w-md space-y-2">
          <Skeleton className="h-6 w-1/2" />
          <Skeleton className="h-24 w-full rounded-[16px]" />
        </div>
      </Section>

      <Section title="Stem colours">
        {STEM_KINDS.map((k) => (
          <span key={k} className="flex items-center gap-2 text-sm">
            <span
              className="size-3 rounded-full"
              style={{ background: STEM_COLORS[k] }}
              aria-hidden
            />
            {k}
          </span>
        ))}
      </Section>

      <Section title="Cards (stagger)">
        <Stagger className="grid w-full gap-4 sm:grid-cols-3">
          {["Vocals", "Instrumental", "Drums"].map((t) => (
            <Card key={t}>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Music2 className="size-4" aria-hidden />
                  {t}
                </CardTitle>
                <CardDescription>03:42 · WAV 24-bit</CardDescription>
              </CardHeader>
              <CardContent className="text-sm text-text-dim">Clean. Ready to download.</CardContent>
            </Card>
          ))}
        </Stagger>
      </Section>

      <Section title="Overlays">
        <Dialog>
          <DialogTrigger render={<Button variant="outline" />}>Dialog</DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Out of credits</DialogTitle>
              <DialogDescription>Pick a pack to keep going.</DialogDescription>
            </DialogHeader>
          </DialogContent>
        </Dialog>
        <Sheet>
          <SheetTrigger render={<Button variant="outline" />}>Sheet</SheetTrigger>
          <SheetContent>
            <SheetHeader>
              <SheetTitle>Sign in</SheetTitle>
              <SheetDescription>Google or magic link.</SheetDescription>
            </SheetHeader>
          </SheetContent>
        </Sheet>
        <DropdownMenu>
          <DropdownMenuTrigger render={<Button variant="outline" />}>
            Download menu
          </DropdownMenuTrigger>
          <DropdownMenuContent>
            <DropdownMenuItem>MP3 320</DropdownMenuItem>
            <DropdownMenuItem>WAV 24-bit</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
        <Tooltip>
          <TooltipTrigger render={<Button variant="outline" />}>Tooltip</TooltipTrigger>
          <TooltipContent>Solo this stem (S)</TooltipContent>
        </Tooltip>
        <Button variant="outline" onClick={() => toast.success("Clean. Ready to download.")}>
          Toast: success
        </Button>
        <Button
          variant="outline"
          onClick={() => toast.error("That file isn't audio we can read. Try MP3, WAV or FLAC.")}
        >
          Toast: error
        </Button>
      </Section>
    </div>
  );
}
