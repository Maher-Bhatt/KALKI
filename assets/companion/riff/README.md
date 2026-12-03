# Riff

Original KALKI companion with charcoal fur, a black hoodie, smoked goggles, a watch and sneakers. The desktop uses matte toon shading to retain a clear cartoon silhouette at small sizes.

## Files

- `riff.blend` is the editable Blender scene with articulated object animation tracks.
- `riff.glb` is the production model with 44 named animation clips, approximately 1 MB.
- `desktop-preview.png` shows actual browser renders of eight states.
- `riff-preview.png` is a Blender beauty render. Its studio lighting differs from the matte desktop rendering.

Rebuild with Blender 5.3 from the repository root using `blender --background --python tools/build_riff_blender.py`. The generator supplies original geometry and materials with no external textures. The rig uses parented object articulation rather than a skinned armature. Keep the source script and model together.

## Runtime

`Riff3D.tsx` loads the GLB through Three.js, crossfades clips, applies facial blinks and audio mouth motion, and shows headphones, laptop and chair props by state. Desktop, Notch and Settings share the asset. The Settings selector exposes every clip. Reduced motion, hidden documents and paused pet states suppress animation advancement. WebGL failure falls back to the existing SVG companion.

Existing pet events drive voice, poke/anger, movement and docking. The habit controller adds watch checks, grooming, yawning, paw taps, ear twitches, tail chasing and shrugs with cooldowns. A five-second metadata check selects recurring dance/head-bob/air-guitar reactions for audio, and watching for confidently classified video. Cinema Quiet retains a still watching pose. Metadata classification is dependent on the playing application and backend. This does not analyze movie content or synchronize dance to a measured beat.

## Verification

The GLB contract test checks that all renderer poses have exported animation channels, required accessories exist, the file is self-contained and size remains bounded. Desktop typecheck and production build pass. Ten desktop tests and the existing three brand/companion tests passed. Eight poses were rendered in headless Edge without page errors and inspected visually. Physical desktop interaction and long-duration resource measurements remain open.

## Research

- [Blender glTF workflow](https://docs.blender.org/manual/en/latest/addons/import_export/scene_gltf2.html) supports named animation exports.
- [Three.js AnimationAction](https://threejs.org/docs/#api/en/animation/AnimationAction) provides crossfading and one-shot/loop playback.
- [Windows media sessions](https://learn.microsoft.com/en-us/uwp/api/windows.media.control.globalsystemmediatransportcontrolssession) supply playback information from participating apps.
- [W3C reduced-motion technique](https://www.w3.org/WAI/WCAG22/Techniques/css/C39.html) informs the reduced-motion behavior.
