# getkalki.xyz art (v2.2)

The site's scene and pet pictures are exported from the desktop app's own art, so the website
always shows what the app draws (clean-room: no third-party assets).

| Output | From |
|---|---|
| `web/public/art/scenes/<id>.svg` | `SceneArt` in `desktop/src/renderer/src/components/SceneBackdrop.tsx`, with the app's `kl-sc-*` keyframes embedded (loops) |
| `web/public/art/scenes/<id>-still.svg` | Same art, no animation (served for `prefers-reduced-motion` and as hover-free thumbnails) |
| `web/public/art/pets/<species>-<pose>.png` | `Bolt` in `desktop/src/renderer/src/pet/Bolt.tsx`, paused pose, transparent, 720 px |

## Regenerate (after changing scenes or pets in the app)

```
cd marketing/website-2.2/source
../../../desktop/node_modules/.bin/rolldown -c rolldown.config.mjs
node scenes.cjs ../../../web/public/art/scenes
node capture-pets.mjs ../../../web/public/art/pets   # uses headless Microsoft Edge
```

`npm --prefix web test` (`tests/site.test.ts`) fails if a scene or pet in the app has no art on
the site, or if names, plans, counts or prices drift from the app.
