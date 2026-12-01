# QA Checklist — pre-launch

## Core flow

- [ ] Signed-out user drops file on landing → sign-in → job runs → player → download, under 90s on GPU.
- [ ] Each mode (Vocals / Instrumental / Both / 4-stem / 6-stem) produces correct stems.
- [ ] Polish Off/Light/Studio audibly differ; Studio output ≈ −14 LUFS.
- [ ] Lead/backing labels correct on 3 test songs.
- [ ] Cancel mid-job refunds credits; failed job refunds credits.
- [ ] Refreshing during processing resumes progress view.

## Player

- [ ] All lanes stay in sync after 3 min of play + seeks (no drift).
- [ ] Shortcuts work; focus visible; screen reader announces play state.
- [ ] Works on iOS Safari (AudioContext unlock on first tap) and Android Chrome.

## Payments

- [ ] Paystack test card purchase adds credits exactly once (replay webhook → no double credit).
- [ ] Pro subscription renews and resets quota; cancel downgrades at period end.

## Security

- [ ] User A cannot fetch user B's job/stems (try via API with A's token).
- [ ] Non-audio file renamed `.mp3` is rejected.
- [ ] Webhook with bad signature → 401.
- [ ] No secrets in client bundle (`grep` build output for service key).

## Performance / polish

- [ ] Lighthouse landing ≥ 95 perf & a11y (mobile).
- [ ] No layout shift on result reveal. No console errors.
- [ ] Every empty/error state designed. 375px layout perfect.
- [ ] Expired jobs deleted by cron; storage usage drops.
