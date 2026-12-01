# PRD — Stemcraft

## 1. Problem

Singers, producers, DJs, content creators and karaoke fans need clean vocals or clean instrumentals from finished songs. Existing tools are either ugly/ad-ridden, slow, low quality (old Spleeter-era models), or hide pro features behind clunky UX. No tool feels _premium_.

## 2. Positioning

"Studio-grade stems in seconds." Best-in-class open models (Roformer family), chained intelligently, wrapped in an interface that feels like a high-end audio plugin.

## 3. Target users

| Persona              | Need                                   | Key feature                                  |
| -------------------- | -------------------------------------- | -------------------------------------------- |
| Content creator      | Acapella for remixes/TikToks           | Fast vocals + share link                     |
| Producer / beatmaker | Clean acapellas to flip; instrumentals | Polish presets, WAV/FLAC, lead/backing split |
| Singer / vocal coach | Study vocal parts; karaoke backing     | Lead vs backing split, pitch/tempo preview   |
| DJ                   | Acapellas & instrumentals for edits    | Batch, BPM/key detection                     |

## 4. Core features (MVP = P0)

**P0**

- Upload: drag-drop / file picker / paste link to own file (no YouTube ripping — legal). MP3, WAV, FLAC, M4A, OGG; max 15 min / 100 MB.
- Modes: **Vocals only**, **Instrumental only**, **Both** (default).
- **Polish presets**: Off / Light (de-reverb) / Studio (de-reverb + denoise) — see AUDIO_PIPELINE.md.
- **Lead / backing vocal split** toggle.
- Live job progress with stage names ("Separating… Removing reverb… Splitting harmonies…") via Supabase Realtime.
- **Pro A/B player**: multi-track waveform, instant switch preserving playhead, solo/mute per stem, loop region, keyboard shortcuts (Space, 1–6, L).
- Downloads: MP3 320 / WAV 24-bit; "Download all" ZIP.
- Accounts: Google + magic link. Library of past jobs (retained 30 days free, 1 year Pro).
- Credits system + Paystack checkout.
- Legal: ToS checkbox on first upload ("I own or have rights to this audio"), DMCA/takedown page, privacy policy.

**P1**

- **4-stem mode** (vocals, drums, bass, other) and 6-stem (adds guitar, piano).
- BPM + key detection shown on result.
- Pitch shift / tempo change preview & export (karaoke key change).
- Shareable public link for a result (expires, opt-in).
- Batch upload (Pro).
- Ensemble "Max quality" mode (2 models averaged).

**P2**

- Mobile PWA install; share-sheet target.
- API for developers (API keys, usage billing).
- Lyrics transcription (Whisper) synced to vocal waveform.
- Vocal-to-MIDI melody extraction.

## 5. Pricing (ZAR, adjust after testing)

| Tier         | Price                     | Includes                                                                       |
| ------------ | ------------------------- | ------------------------------------------------------------------------------ |
| Free         | R0                        | 3 songs/month, MP3 only, Light polish, 30-day storage, max 6 min               |
| Credit packs | R49 / 10 songs, R129 / 30 | All features, WAV, never expire                                                |
| Pro          | R149/month                | 100 songs, Studio polish, 4/6 stems, batch, priority GPU queue, 1-year storage |

1 credit = 1 song ≤ 10 min. Lead/backing split and Max-quality cost +1 credit each.

## 6. Key user flows

1. **First visit → result in <60s:** Landing hero with drop zone → drop file → (if signed out) sign-in sheet with Google one-tap → ToS check → job starts → progress → player.
2. **Return user:** Dashboard library → open past job → player → download.
3. **Out of credits:** Inline upsell modal with packs + Pro, Paystack checkout, return & auto-resume the pending job.

## 7. Success metrics

- Time-to-first-stem (median) < 45s on GPU.
- Upload → download conversion > 70%.
- Free → paid > 4%.
- Job failure rate < 1%.

## 8. Out of scope

- Downloading from YouTube/Spotify/streaming URLs.
- Real-time (live mic) separation.
- Training custom models.
