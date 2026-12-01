# Design System — Stemcraft

## Feel

High-end audio plugin meets Apple-level polish. Dark, deep, calm, precise. Motion feels like sound: smooth, rhythmic, never bouncy-cartoonish. Think Ableton × Linear × Teenage Engineering.

## Colour (dark default; light mode P1)

| Token                                                                                                                                                                                                                       | Value                          | Use                                        |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------ | ------------------------------------------ |
| `bg`                                                                                                                                                                                                                        | `#07080B`                      | page                                       |
| `surface-1`                                                                                                                                                                                                                 | `#0E1015`                      | cards                                      |
| `surface-2`                                                                                                                                                                                                                 | `#151821`                      | raised / inputs                            |
| `border`                                                                                                                                                                                                                    | `#232734`                      | hairlines (1px)                            |
| `text`                                                                                                                                                                                                                      | `#EDEFF5`                      | primary                                    |
| `text-dim`                                                                                                                                                                                                                  | `#8B93A7`                      | secondary                                  |
| `accent`                                                                                                                                                                                                                    | `#8B5CF6` → `#22D3EE` gradient | primary actions, progress, active waveform |
| `success`                                                                                                                                                                                                                   | `#34D399`                      | done                                       |
| `danger`                                                                                                                                                                                                                    | `#F87171`                      | errors                                     |
| Stem colours (consistent everywhere): vocals `#A78BFA`, lead `#C4B5FD`, backing `#7C3AED`, instrumental `#22D3EE`, drums `#F59E0B`, bass `#F43F5E`, other `#94A3B8`, guitar `#84CC16`, piano `#EC4899`, original `#E5E7EB`. |

## Typography

- Display/headings: **Inter Display** or **Geist** (tight tracking −0.02em).
- Body: Geist / Inter 15–16px, line-height 1.55.
- Numbers/time codes: **Geist Mono** / JetBrains Mono, tabular numerals.
- Scale: 12 / 14 / 16 / 20 / 28 / 40 / 64 (hero).

## Layout

- 8px grid. Radius: 10 (controls), 16 (cards), 24 (hero panels). Max content width 1200px.
- Glass only where it earns it (sticky player bar): `backdrop-blur-xl bg-surface-1/70`.

## Motion (Framer Motion)

- Durations 150 / 250 / 400ms; easing `[0.22, 1, 0.36, 1]`.
- Hero: animated audio-reactive gradient waveform (canvas, 60fps, pauses offscreen, static under reduced-motion).
- Drop zone: border glow pulses on drag-over; file "snaps" into a card.
- Progress: stage stepper with animated gradient fill + live elapsed timer; each completed stage gets a check morph.
- Result reveal: stems stagger in (60ms) with waveform draw-on animation.

## Signature components

1. **DropZone**: full-width, dashed gradient border, accepts drag/paste/click, shows format/size limits, inline validation.
2. **OptionsPanel**: segmented controls (Mode, Polish), toggles (Lead/backing, Max quality) with credit cost chips ("+1").
3. **JobProgress**: vertical stepper + percentage + ETA; cancel button.
4. **StemPlayer** (the star):
   - Stacked waveform lanes (one per stem, colour-coded), shared playhead, click-to-seek, drag to set loop region.
   - Per-lane: solo (S), mute (M), volume slider, download menu.
   - A/B mode: single-lane view with instant source switch preserving position (keys 1–6).
   - Transport: play/pause (Space), ±5s (←/→), loop (L), zoom (+/−), time code in mono.
   - Sync all lanes via Web Audio API (one AudioContext, decoded buffers, gain nodes); no `<audio>` drift.
5. **CreditBadge** in header; **UpsellModal**; **LibraryGrid** (cards with mini waveform, date, options chips).

## Copy voice

Short, confident, studio-language. "Drop a track." "Pulling the vocals…" "Clean. Ready to download." Errors explain + offer next step: "That file isn't audio we can read. Try MP3, WAV or FLAC."

## Pages

`/` landing (hero + drop zone works immediately, demo before/after player with a licensed clip, features, pricing, FAQ), `/app` workspace, `/library`, `/job/[id]`, `/pricing`, `/account`, `/s/[slug]` public share, `/legal/terms`, `/legal/privacy`, `/legal/takedown`.
