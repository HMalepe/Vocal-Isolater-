# Phase 2 — Design system & UI kit

Implement docs/DESIGN_SYSTEM.md in apps/web:

- Tailwind theme tokens (colours incl. all stem colours, radii, font families, type scale). Load Geist + Geist Mono via next/font.
- Restyle shadcn components (Button, Card, Dialog, Sheet, Toggle, Tabs/Segmented, Slider, Tooltip, DropdownMenu, Toast/Sonner, Progress, Skeleton) to the tokens. Gradient primary button with subtle hover glow.
- Motion primitives: `FadeIn`, `Stagger`, `useReducedMotion` handling, shared easing/durations constants.
- Build a `/dev/ui` page (dev-only) showcasing every component and state (default, hover, focus, disabled, loading, error) so I can review the kit.
- App shell: header (logo wordmark, nav, CreditBadge placeholder, avatar menu), footer with legal links.

**Done when:** /dev/ui looks premium at 375px and 1440px, keyboard focus visible everywhere, no console errors. Take screenshots with Playwright at both widths and show me.
