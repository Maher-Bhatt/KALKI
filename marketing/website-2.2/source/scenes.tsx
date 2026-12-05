/**
 * Writes the app's scene art (components/SceneBackdrop.tsx) as standalone SVG files for
 * getkalki.xyz: `<id>.svg` loops with the app's own keyframes, `<id>-still.svg` doesn't (served to
 * visitors who asked for reduced motion). Run through esbuild for node, see README.md.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { renderToStaticMarkup } from 'react-dom/server'
import { SceneArt } from '../../../desktop/src/renderer/src/components/SceneBackdrop'
import { SCENES, type SceneId } from '../../../desktop/src/shared/theme'

const out = process.argv[2]
mkdirSync(out, { recursive: true })
const css = readFileSync('../../../desktop/src/renderer/src/styles.css', 'utf8')
const motion = css.split('\n').filter((l) => /^(@keyframes kl-sc-|\.kl-sc-)/.test(l)).join('\n')
const still = '@media all { * { animation: none !important; } }'
const rm = '@media (prefers-reduced-motion: reduce) { * { animation: none !important; } }'

for (const s of SCENES) {
  if (!s.id) continue
  const svg = renderToStaticMarkup(<SceneArt scene={s.id as SceneId} />)
    .replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" ')
    .replace(' aria-hidden="true"', '')
  const withStyle = (style: string) => svg.replace(/(<svg[^>]*>)/, `$1<style>${style}</style>`)
  writeFileSync(`${out}/${s.id}.svg`, withStyle(`${motion}\n${rm}`))
  writeFileSync(`${out}/${s.id}-still.svg`, withStyle(`${motion}\n${still}`))
  console.log('scene', s.id)
}
