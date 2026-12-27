# Marketing kit generators

These scripts rebuild everything in `marketing/` from the real app: screenshots, Store art,
social images and the promo videos. Nothing is mocked in the UI itself. The demo server runs
the real KALKI in a throwaway profile with example data (the name "Aarav", sample tasks,
calendar and weather), so your own data is never touched or shown.

## Requirements
- Python 3.11+ with: `playwright`, `Pillow`, `imageio-ffmpeg`
- Microsoft Edge (Playwright drives it with `channel="msedge"`, so no browser download is needed)

```bash
pip install playwright Pillow imageio-ffmpeg
```

## Steps (from the repo root)
1. Start the demo studio and leave it running. It serves on port 10031 (set `KALKI_DEMO_PORT` to change it).
   ```bash
   python tools/marketing/run_demo.py
   ```
2. In a second terminal, capture the raw screenshots (light and dark, 3840×2160, saved to `marketing/store/screenshots/`):
   ```bash
   python tools/marketing/capture.py
   ```
3. Build the captioned screenshots, Store logos and social images:
   ```bash
   python tools/marketing/make_assets.py
   ```
4. Record the scene lines from `make_video.py` as `intro.wav`, `voice.wav`, `today.wav`, `ask.wav`, `setup.wav`, `security.wav`, and `outro.wav`. Render the videos with those recordings (`h` = 1920×1080, `v` = 1080×1920):
   ```bash
   python tools/marketing/make_video.py --voice-dir path/to/narration h v
   ```
5. Render the 16-second beat-synced Reel (needs only the dark screenshots, including `09_savage_roast`):
   ```bash
   python tools/marketing/make_reel.py
   ```
   It writes `marketing/video/reel/`; that folder's README explains how to add a trending sound.
6. Stop the demo studio (Ctrl+C).

To recapture only some screens, set `KALKI_SCENES`, for example
`KALKI_SCENES=09_savage_roast python tools/marketing/capture.py dark`. Restart the demo studio
first if you captured chats before, so earlier conversations don't show up on other screens.

Video narration uses local audio. The phonk renderer can take an optional local vocal recording
through `KALKI_REEL_VOCAL`.

## Where things go

These are legacy generator output paths. See the [media directory](../../marketing/README.md) for current exports and archived campaigns.

| Output | Folder |
|---|---|
| Store listing text | `marketing/store/LISTING.md` |
| Raw and captioned screenshots | `marketing/store/screenshots/`, `marketing/store/screenshots-captioned/` |
| Tile icon, poster, box art, hero | `marketing/store/logos/` |
| Instagram, story, X, LinkedIn, YouTube images and captions | `marketing/social/` |
| Promo videos, thumbnail and script | `marketing/video/` |

## Windows command proof

Capture the 30-second walkthrough and three 10-second command clips from a clean Windows profile
running the packaged app. Record the English offline command, a Hinglish command, and a music
command with the Notch visible. Include the spoken input and the visible result in each continuous
take. Take five Store screenshots from that profile and check for personal information before use.

Run the media check with FFprobe on the capture files:

```bash
python tools/marketing/check_proof_media.py --hero hero.mp4 --english english.mp4 \
  --hinglish hinglish.mp4 --music-notch music-notch.mp4 store-{1,2,3,4,5}.png
```

Review the recordings manually for the expected behavior, intelligible audio, continuous capture
and the correct Windows build. The media check verifies container, duration, audio track and
screenshot format. Use the approved clips in `web/public/reel/` and retain the five screenshots
for Store submission.
