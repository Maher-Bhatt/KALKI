// Bundles the art generators with the desktop app's own React and components.
import { resolve } from 'node:path'
const nm = resolve(import.meta.dirname, '../../../desktop/node_modules')
/** pet.css is linked from pets.html, so the bundle skips CSS imports. */
const noCss = {
  name: 'no-css',
  resolveId: (id) => (id.endsWith('.css') ? '\0skip-css' : null),
  load: (id) => (id === '\0skip-css' ? 'export {}' : null),
}
const shared = {
  plugins: [noCss],
  resolve: { modules: [nm, 'node_modules'] },
  transform: { define: { 'process.env.NODE_ENV': '"production"' }, jsx: { runtime: 'automatic' } },
}
export default [
  { ...shared, input: 'scenes.tsx', platform: 'node', output: { file: 'scenes.cjs', format: 'cjs' } },
  { ...shared, input: 'pets.tsx', platform: 'browser', output: { file: 'pets.js', format: 'iife' } },
]
