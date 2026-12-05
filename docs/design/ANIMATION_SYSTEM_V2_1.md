# KALKI animation system (v2.1)

Motion in KALKI should say what changed and settle quickly. It should never make the user wait.
Every animation uses the tokens below, in CSS (`desktop/src/renderer/src/styles.css`) or in
JavaScript (`desktop/src/renderer/src/lib/motion.ts`). Don't use raw milliseconds or curves.

## Tokens

| Token | Value | Use it for |
|---|---|---|
| `--dur-instant` | 110 ms | Press feedback (`:active` scale) |
| `--dur-fast` | 140 ms | Hover, colour and border changes, page content fading in, popovers |
| `--dur-base` | 200 ms | Things appearing: modals, toasts, cards, the sidebar width |
| `--dur-slow` | 320 ms | Larger layout moves: the notch opening, panels sliding |
| `--dur-scene` | 600 ms | Ambient changes: switching a scene, backdrop cross-fades |
| `--ease-out` | `cubic-bezier(0.23, 1, 0.32, 1)` | Default. Entering and settling. |
| `--ease-in-out` | `cubic-bezier(0.65, 0, 0.35, 1)` | Something travelling from A to B while visible. |
| `--ease-spring` | `cubic-bezier(0.34, 1.56, 0.64, 1)` | Small playful pops: toasts, the nav indicator, badges. Never layout. |

In JS: `DUR.base`, `EASE.out`, and `duration('base')`, which returns 0 when the user asked for
reduced motion.

## Building blocks (CSS classes)

| Class | What it does |
|---|---|
| `kl-content-in` | Page or tab content fades up 4 px (fast) |
| `kl-popover-in` | Menus and popovers scale in from 96 % (fast) |
| `kl-modal-rise` | Dialogs rise 8 px and scale from 97 % (base) |
| `kl-toast-in` | Toasts pop in with the spring (base) |
| `kl-word-in` | Streaming words un-blur (base) |
| `kl-btn-press` | Any button: colour on hover, 97 % on press |
| `glass-card-press` | Clickable cards lift 2 px on hover |
| `kl-skeleton` | Loading shimmer |
| `kl-nav-indicator` | The active-tab bar grows in with the spring |

## Characters and scenes

- **Pets** (`pet/Bolt.tsx`) run on their own frame rig: poses, springs for the antenna and ears,
  and a beat clock for dancing. Tails wag with CSS (`.pet-tail`). All six animals share the rig,
  so a new pose works for every pet.
- **Scenes** (`components/SceneBackdrop.tsx`, Pro and Ultra) loop slowly: stars twinkle (3.6 s),
  the fire flickers in steps, the aurora drifts (16 and 23 s), petals fall (10 to 18 s). Only
  `transform` and `opacity` are animated, on a few dozen elements, so it stays cheap. Chromium
  pauses them when the window is hidden.

## Rules

1. **Respect reduced motion.** With Windows animation effects off, every token becomes 1 ms,
   nothing loops (scenes, pets, skeletons), and presses don't scale. A new looping animation
   must be listed under a `prefers-reduced-motion` rule.
2. **Animate only `transform` and `opacity`** (and `filter` for blur-ins). Don't animate
   width, height or top/left, except the sidebar width, which is a single element.
3. **Entrances use `--ease-out`; nothing exits slower than it entered.** Exits are usually
   instant or `--dur-fast`.
4. **One thing moves at a time** in a region. Stagger lists by 30 to 40 ms at most and cap the
   stagger at 8 items.
5. **Never block input.** Clicks work during an animation, and the notch and pet hit areas
   don't wait for transitions.
6. **Readability first on scenes.** Text sits on tinted glass with a soft shadow. If a new
   surface shows text over a scene, give it `glass-card` or the `surface-main` sheet.
