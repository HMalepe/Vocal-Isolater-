# Phase 7 — Workspace: DropZone, Options, Progress

Build `/app` per DESIGN_SYSTEM.md:

- DropZone (drag/paste/click, client-side validation of type/size/duration via `<audio>` metadata, beautiful drag-over state).
- After file selected: file card (name, duration, size, mini waveform from a quick client decode) + OptionsPanel (Mode segmented, Polish segmented, Lead/backing toggle, Max quality toggle, 4/6 stems when Pro) with live credit cost total and disabled states with tooltips explaining why.
- First-upload ToS checkbox modal (store acceptance timestamp on profile).
- JobProgress: animated stage stepper matching actual pipeline stages for chosen options, %, elapsed timer, ETA estimate, cancel. Friendly error state with retry. Survives refresh (job id in URL `/job/[id]`).
- Signed-out drop on landing → sign-in sheet → resumes the same file automatically.

**Done when:** full flow feels smooth on mobile and desktop; Playwright e2e covers drop → options → progress → result route (worker mocked).
