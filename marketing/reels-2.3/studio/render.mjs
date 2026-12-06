// Bundles once, then renders what's asked.
//   node render.mjs frames <composition> f1,f2,...   -> out/frames/<comp>-<f>.jpg (review)
//   node render.mjs stills                           -> every poster/screenshot into ../<platform>/
//   node render.mjs videos [id...]                   -> every video into ../<platform>/
import { bundle } from '@remotion/bundler'
import { renderMedia, renderStill, selectComposition } from '@remotion/renderer'
import { mkdirSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const here = path.dirname(fileURLToPath(import.meta.url))
const kit = path.resolve(here, '..')
const [mode = 'videos', ...rest] = process.argv.slice(2)
const serveUrl = await bundle({ entryPoint: path.join(here, 'src/index.ts'), publicDir: path.join(kit, 'captures'), onProgress: () => undefined })
const comp = (id, inputProps = {}) => selectComposition({ serveUrl, id, inputProps })
const out = (p) => { mkdirSync(path.dirname(p), { recursive: true }); return p }

if (mode === 'frames') {
  const [id, list] = rest
  const c = await comp(id)
  for (const f of list.split(',').map(Number)) {
    await renderStill({ serveUrl, composition: c, frame: f, output: out(path.join(here, `out/frames/${id}-${String(f).padStart(4, '0')}.jpg`)), imageFormat: 'jpeg', jpegQuality: 85 })
  }
  console.log('frames done')
}

const STILLS = [
  ...[1, 2, 3, 4, 5].map((i) => [`carousel-${i}`, `instagram/post-carousel-${i}.png`]),
  ['story-still', 'instagram/story.png'],
  ...[1, 2, 3, 4, 5, 6].map((i) => [`store-${i}`, `microsoft-store/screenshot-${i}.png`]),
  ['store-thumbnail', 'microsoft-store/trailer-thumbnail.png'],
  ['store-poster', 'microsoft-store/poster-art-2x3.png'],
  ['store-box', 'microsoft-store/box-art-1x1.png'],
  ['store-hero', 'microsoft-store/super-hero-art-16x9.png'],
  ['linkedin-image', 'linkedin/post-image.png'],
]
if (mode === 'stills') {
  for (const [id, file] of STILLS.filter(([id, f]) => !rest.length || rest.some((r) => id === r || f.includes(r)))) {
    await renderStill({ serveUrl, composition: await comp(id), frame: 50, output: out(path.join(kit, file)) })
    console.log('still', file)
  }
}

// [composition, file, props]
const VIDEOS = [
  ['reel', 'instagram/reel.mp4', { cta: 'web', audio: true }],
  ['reel', 'instagram/reel-silent-for-trending-audio.mp4', { cta: 'web', audio: false }],
  ['story', 'instagram/story.mp4', { cta: 'web', audio: true }],
  ['trailer', 'microsoft-store/trailer.mp4', { cta: 'store', audio: true }],
  ['linkedin', 'linkedin/video.mp4', { cta: 'web', audio: true }],
  ...[['pov', 2], ['vibe', 3], ['day', 4]].flatMap(([n, k]) => [
    [`${n}-reel`, `instagram/reel-${k}-${n}.mp4`, { cta: 'web', audio: true }],
    [`${n}-reel`, `instagram/reel-${k}-${n}-silent-for-trending-audio.mp4`, { cta: 'web', audio: false }],
    [`${n}-store`, `microsoft-store/trailer-${k}-${n}.mp4`, { cta: 'store', audio: true }],
    [`${n}-linkedin`, `linkedin/video-${k}-${n}.mp4`, { cta: 'web', audio: true }],
  ]),
]
if (mode === 'videos') {
  for (const [id, file, props] of VIDEOS) {
    if (rest.length && !rest.includes(file.split('/')[1].replace('.mp4', '')) && !rest.includes(id)) continue
    const c = await comp(id, props)
    await renderMedia({
      serveUrl, composition: c, inputProps: props, codec: 'h264', crf: 16, pixelFormat: 'yuv420p', audioCodec: 'aac', audioBitrate: '320k',
      muted: !props.audio, imageFormat: 'jpeg', jpegQuality: 92, concurrency: 8, x264Preset: 'medium',
      outputLocation: out(path.join(kit, file + '.tmp.mp4')),
    })
    console.log('video', file)
  }
}
