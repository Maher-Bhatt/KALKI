// Captures real KALKI UI from the petlab preview (npm --prefix desktop run petlab, port 10060)
// through headless Edge (--remote-debugging-port=9344). Virtual time steps every frame exactly.
// node capture.mjs [scenes|pages|notch|pets]...   (no argument = all)
import { mkdirSync, writeFileSync, existsSync } from 'node:fs'
import { connect } from './cdp.mjs'
const LAB = 'http://localhost:10060/'
const OUT = new URL('../captures/', import.meta.url)
const want = process.argv.slice(2)
const on = (k) => (!want.length && !['pets2', 'shield'].includes(k)) || want.includes(k)
let c
const tab = async (w, h, scale, transparent) => { if (c) await c.close(); c = await connect(); await c.viewport(w, h, scale, transparent) }
const dir = (name) => { const u = new URL(name + '/', OUT); mkdirSync(u, { recursive: true }); return u }
const save = (u, f, buf) => writeFileSync(new URL(f, u), buf)
const pad = (i) => String(i).padStart(3, '0')
const click = (label) => c.js(`(()=>{const b=[...document.querySelectorAll("button,a")].find(e=>e.innerText.trim().split(String.fromCharCode(10))[0]===${JSON.stringify(label)});if(!b)return false;b.click();return true})()`)
const SCENES = ['campfire', 'pookie', 'synthwave', 'rain', 'golden', 'aurora', 'space', 'sakura', 'ocean', 'matrix', 'volcano', 'blizzard']

if (on('scenes')) {
  for (const s of [...SCENES, 'light']) {
    const u = dir('scene-' + s)
    await tab(1600, 1000, 1.5)
    await c.go(LAB + 'app.html?win=main&' + (s === 'light' ? 'theme=light' : 'scene=' + s))
    await c.wait(1500)
    await c.freeze()
    await c.film(30, async (i) => save(u, pad(i) + '.jpg', await c.shot('jpeg', 90)))
    console.log('scene', s)
  }
}
if (on('pages')) {
  const PAGES = [['Planner', 'golden'], ['Memory', 'space'], ['Routines', 'aurora'], ['Music', 'synthwave'], ['Designs', 'sakura'], ['System & Security', 'matrix'], ['Settings', 'blizzard'], ['KALKI Ultra', 'pookie'], ['Chat', 'rain']]
  for (const [p, s] of PAGES) {
    const u = dir('page-' + p.toLowerCase().replace(/[^a-z]+/g, '-'))
    await tab(1600, 1000, 1.5)
    await c.go(LAB + 'app.html?win=main&scene=' + s)
    await c.wait(1200)
    await c.freeze()
    if (!(await click(p))) throw Error('no nav item ' + p)
    if (p === 'Planner') { await c.advance(300); await c.js('[...document.querySelectorAll("button")].find(e=>e.innerText.startsWith("Tasks"))?.click()') }
    await c.film(36, async (i) => save(u, pad(i) + '.jpg', await c.shot('jpeg', 90)))
    console.log('page', p, await c.js('[...document.querySelectorAll("h1,h2")].map(e=>e.innerText).slice(0,2).join(" / ")'))
  }
}
if (on('notch')) {
  for (const [name, frames, act] of [['notch-open', 45, 'Open'], ['notch-listen', 45, 'Listening'], ['notch-speak', 45, 'Speaking'], ['notch-music', 45, 'Music']]) {
    const u = dir(name)
    await tab(1000, 560, 2, true)
    await c.go(LAB + 'notch.html?music&timer')
    await c.js('document.querySelector("#controls").style.display="none";document.documentElement.style.background="transparent";document.body.style.background="transparent"')
    await c.wait(900)
    await c.freeze()
    await c.film(frames, async (i) => { if (i === 4) await c.js(`lab[${JSON.stringify(act)}]()`); save(u, pad(i) + '.png', await c.shot('png')) })
    console.log('notch', name)
  }
}
if (on('pets')) {
  const PETS = [['fox', 'dance'], ['bolt', 'dance'], ['cat', 'dance'], ['dog', 'dance'], ['bunny', 'dance'], ['panda', 'dance'], ['bolt', 'air-guitar'], ['bunny', 'wave'], ['cat', 'sleep'], ['dog', 'celebrate'], ['panda', 'head-bob'], ['fox', 'laugh']]
  for (const [sp, pose] of PETS) {
    const u = dir(`pet-${sp}-${pose}`)
    await tab(480, 480, 2, true)
    await c.go(LAB + `index.html?pose=${pose}&species=${sp}`)
    await c.js('document.documentElement.style.background="transparent";document.body.style.background="transparent"')
    await c.wait(600)
    await c.freeze()
    await c.film(60, async (i) => save(u, pad(i) + '.png', await c.shot('png')))
    console.log('pet', sp, pose)
  }
}
if (on('pets2')) {
  for (const [sp, pose] of [['bolt', 'walk'], ['fox', 'walk'], ['bunny', 'walk'], ['bolt', 'listen'], ['bolt', 'surprised'], ['fox', 'point'], ['panda', 'laugh'], ['cat', 'happy']]) {
    const u = dir(`pet-${sp}-${pose}`)
    await tab(480, 480, 2, true)
    await c.go(LAB + `index.html?pose=${pose}&species=${sp}`)
    await c.js('document.documentElement.style.background="transparent";document.body.style.background="transparent"')
    await c.wait(600)
    await c.freeze()
    await c.film(60, async (i) => save(u, pad(i) + '.png', await c.shot('png')))
    console.log('pet', sp, pose)
  }
}
if (on('shield')) {
  for (const [tabName, name] of [['Security & Links', 'page-shield-links']]) {
    const u = dir(name)
    await tab(1600, 1000, 1.5)
    await c.go(LAB + 'app.html?win=main&scene=matrix')
    await c.wait(1200)
    await click('System & Security')
    await c.wait(900)
    if (!(await click(tabName))) throw Error('no tab ' + tabName)
    await c.wait(900)
    await c.freeze()
    await c.film(36, async (i) => save(u, pad(i) + '.jpg', await c.shot('jpeg', 90)))
    console.log('page', name, await c.js('document.querySelector("main")?.innerText.slice(0,500)'))
  }
}
await c?.close()
