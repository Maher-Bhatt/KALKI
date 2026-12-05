# KALKI 2.1 social images

| File | Size | For |
|---|---|---|
| `kalki-2.1-instagram-story.png` | 1080 × 1920 | Instagram / WhatsApp story |
| `kalki-2.1-x-post.png` | 1600 × 900 | X (Twitter) post |
| `kalki-2.1-linkedin-post.png` | 1200 × 627 | LinkedIn post |

They're drawn from the app's own art (the pets in `desktop/src/renderer/src/pet/Bolt.tsx` and the
scenes in `components/SceneBackdrop.tsx`), so they always match the product.

## Captions

**Instagram story**: Meet the whole crew 🐱🐶🦊🐰🐼 KALKI 2.1 brings animal pets and animated scenes to your Windows desktop. Link: getkalki.xyz

**X**: KALKI 2.1 is out. Six desktop pets (Bolt, cat, dog, fox, bunny, panda), animated scenes like Neon Drive and Northern Lights, searchable Settings and a calmer Planner. Free for Windows: getkalki.xyz

**LinkedIn**: KALKI 2.1 is live. KALKI is an AI assistant that lives on your Windows desktop: hold-to-talk voice, a notch for music and timers, a planner and Shield security checks. This release adds six desktop pets and animated scenes for Pro and Ultra, plus searchable Settings and a simpler Planner. Free to download at getkalki.xyz.

## Regenerate

With a KALKI dev window running on CDP port 9333 (see `tools/dev`), bundle and capture:

```
cd marketing/version-2.1/source
NODE_PATH=../../../desktop/node_modules npx esbuild posters.tsx --bundle --jsx=automatic --define:process.env.NODE_ENV='"production"' --outfile=posters.js
node capture.mjs ..
```
