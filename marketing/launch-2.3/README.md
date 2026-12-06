# KALKI 2.3 launch media

## Plan

1. Capture the Kalki interface, the desktop notch animation, the planner and the companion outfits.
2. Cut a vertical Instagram Reel and Story video, a widescreen Microsoft Store trailer and a LinkedIn demo. Create companion stills in each platform’s aspect ratio.
3. Review the exports, then replace preview-only scenes with native Windows capture for the final Store submission.

## Cinematic Reel and Store trailer

Both cuts run about 37 seconds. The edit opens on a dancing fox and Bolt's air guitar, then reveals the notch on the first downbeat after the hook. The middle shows hold-to-talk, Chat, Planner, Memory and Routines, followed by fast cuts across Light, Midnight, Northern Lights, Deep Space and Sakura Dusk. The pets return for a dance, wave, nap and guitar solo before the Kalki reveal.

The finished Reel and Store trailer have an original 115 BPM electronic score. Instagram also has a matching silent upload called reel-add-audio.mp4. For a trend-audio version, look for Tame Impala's “Dracula” in Instagram's picker if your account has permission to use it for this post. It was listed on the trending chart on 5 December 2026 and is catalogued at 115 BPM. Line up the first prominent downbeat on the fox's opening frame. The first notch reveal is 2.09 seconds into the edit. The exact timing depends on the excerpt you choose.

[December 5 trend chart](https://instagram-trending.snaplytics.io/) · [Tempo reference](https://tunebat.com/Info/Dracula-Tame-Impala/709ZIqPHyFOpx2QdjmeWAM)

To rebuild the cinematic edits, run capture.mjs with --cinematic after the initial capture pass, run capture.mjs with --tools, then run cinematic.py with NumPy, Pillow and FFmpeg installed. 

## Posting guide

| Channel | Assets | Use |
| --- | --- | --- |
| Instagram | Story PNG and MP4, Reel MP4 and cover, five 4:5 carousel PNGs | Post the carousel in numeric order. Add a link sticker to the Story pointing to getkalki.xyz. |
| Microsoft Store | Four 1920 × 1080 feature images, 1920 × 1080 trailer and matching PNG thumbnail | Use the listing copy below. Review the Store submission against the build you submit. |
| LinkedIn | Launch image and product-demo MP4 | Use the video for the launch post or the image for a static announcement. |

## Capture provenance

The captures come from the v2.3 product renderer running through the repo’s local preview. The additional cinematic captures were recorded from the v2.3.1 checkout. The footage uses real UI components with sample data. The voice copy describes the hold-to-talk feature. The footage does not include microphone input, a generated answer, or Windows-level interactions. The cinematic videos have an original electronic score and on-screen copy. Some companions, outfit and appearance options depend on the plan.

## Instagram caption

Meet Kalki, a desktop companion for Windows. Hold a key to talk, open the top-edge notch for focus and music controls, and give your desktop pet an outfit of its own.

Would you pick Bolt, a fox or a panda? Explore Kalki at getkalki.xyz.

#Kalki #WindowsApps #DesktopCompanion #IndieDev

## Microsoft Store listing

**Trailer title**  
Meet Kalki for Windows

**Short description**  
A Windows desktop companion with hold-to-talk, a customizable top-edge notch, a planner and animated desktop pets.

**Feature captions**

- Home — Hold your talk key to ask Kalki a question.
- Notch — Open focus, music and shortcuts from the top of your screen.
- Companions — Pick a desktop pet and customize its outfit.
- Planner — Capture notes and tasks as they come up.

[Microsoft Store media requirements](https://learn.microsoft.com/en-us/windows/apps/publish/publish-your-app/screenshots-and-images)

## LinkedIn caption

I built Kalki to make everyday Windows tools easier to reach. In v2.3, you can hold a key to talk, use a top-edge notch for music and focus controls, and keep quick notes and tasks in a planner.

The part I had the most fun building was the desktop companion. You can now give your pet its own hoodie, goggles, watch and sneakers.

Here’s a quick look at the interface. I’d love to know which feature you’d use first.

https://www.getkalki.xyz

## Rebuild

Start the local petlab server on port 4177 and a fresh headless Edge session with local CDP on port 9334. From the repo root, run the capture script with Node, then the render script with Python, Pillow and FFmpeg. Both scripts are in the source folder.


