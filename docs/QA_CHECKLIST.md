# QA Checklist — pre-launch

## Core flow

- [ ] Drop file → job runs → player → download, under 90s on GPU.
- [ ] Each mode (Vocals / Instrumental / Both / 4-stem / 6-stem) produces correct stems.
- [ ] Polish Off/Light/Studio audibly differ; Studio output ≈ −14 LUFS.
- [ ] Lead/backing labels correct on 3 test songs.
- [ ] Cancel mid-job stops the GPU call; failed job shows a clear error.
- [ ] Refreshing during processing resumes progress view.

## Player

- [ ] All lanes stay in sync after 3 min of play + seeks (no drift).
- [ ] Shortcuts work; focus visible; screen reader announces play state.
- [ ] Works on iOS Safari (AudioContext unlock on first tap) and Android Chrome.

## Security

- [ ] Worker rejects requests without a valid signature.
- [ ] Non-audio file renamed `.mp3` is rejected.
- [ ] `WORKER_SECRET` absent from client bundle (`grep` build output).

## Performance / polish

- [ ] Lighthouse workspace page ≥ 95 a11y (mobile).
- [ ] No layout shift on result reveal. No console errors.
- [ ] Every empty/error state designed. 375px layout perfect.
- [ ] Jobs older than 30 days are deleted; volume usage drops.
