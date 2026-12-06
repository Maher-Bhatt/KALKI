import { writeFileSync, mkdirSync } from 'node:fs'
const delay = ms => new Promise(resolve => setTimeout(resolve, ms))
const targets = await (await fetch('http://127.0.0.1:'+(process.env.KALKI_CDP_PORT || 9334)+'/json')).json()
const ws = new WebSocket(targets.find(t => t.type === 'page').webSocketDebuggerUrl)
await new Promise(resolve => { ws.onopen = resolve })
const pending = new Map()
let id = 0
ws.onmessage = event => {
  const message = JSON.parse(event.data)
  if (message.id) { pending.get(message.id)?.(message); pending.delete(message.id) }
}
async function send(method, params = {}) {
  const reply = await new Promise(resolve => {
    pending.set(++id, resolve)
    ws.send(JSON.stringify({id, method, params}))
  })
  if (reply.error) throw Error(JSON.stringify(reply.error))
  return reply.result
}
async function js(expression) {
  const reply = await send('Runtime.evaluate', {expression, awaitPromise: true, returnByValue: true})
  if (reply.exceptionDetails) throw Error(JSON.stringify(reply.exceptionDetails))
  return reply.result.value
}
async function page(path, width = 1200, height = 700) {
  await send('Emulation.setDeviceMetricsOverride', {width,height,deviceScaleFactor:1,mobile:false})
  await send('Page.navigate',{url:'http://127.0.0.1:'+(process.env.KALKI_PREVIEW_PORT || 4177)+'/'+path})
  for (let i = 0; i < 80; i++) {
    await delay(300)
    if (await js('Boolean(document.querySelector("#root")?.childElementCount)')) return
  }
  throw Error('Kalki UI did not load: '+path)
}
const base = new URL('../captures/',import.meta.url)
mkdirSync(base,{recursive:true})
async function shot(name) {
  const {data} = await send('Page.captureScreenshot',{format:'png'})
  writeFileSync(new URL(name+'.png',base),Buffer.from(data,'base64'))
}
async function record(name, seconds, action) {
  const dir = new URL(name+'/',base)
  mkdirSync(dir,{recursive:true})
  const framePath = i => new URL(String(i).padStart(4,'0')+'.jpg',dir)
  const start = performance.now()
  let last = 0
  let previous
  const shots = []
  const listener = event => {
    const message = JSON.parse(event.data)
    if (message.method !== 'Page.screencastFrame') return
    void send('Page.screencastFrameAck',{sessionId:message.params.sessionId})
    shots.push([Math.round((performance.now()-start)*0.03),message.params.data])
  }
  ws.addEventListener('message',listener)
  await send('Page.startScreencast',{format:'jpeg',quality:95,everyNthFrame:1})
  await delay(400)
  await action()
  await delay(seconds*1000-400)
  await send('Page.stopScreencast')
  ws.removeEventListener('message',listener)
  if (!shots.length) throw Error('No footage: '+name)
  previous=Buffer.from(shots[0][1],'base64')
  for (const [index,data] of shots) {
    if(index >= seconds*30) break
    while(last<index) writeFileSync(framePath(last++),previous)
    previous=Buffer.from(data,'base64')
  }
  while(last<seconds*30) writeFileSync(framePath(last++),previous)
  console.log(name, shots.length, 'live frames')
}
try {
  if (process.argv.includes('--tools')) {
    for (const name of ['Memory', 'Routines']) {
      await page('app.html?win=main')
      const clicked = await js('(()=>{const button=[...document.querySelectorAll("button,a")].find(e=>e.innerText.trim()==='+JSON.stringify(name)+'); if(!button) return false; button.click(); return true})()')
      if (!clicked) throw Error('Could not find '+name)
      await delay(650)
      if (name === 'Memory') await js('[...document.querySelectorAll("button")].find(e=>e.innerText.trim()==="Dismiss")?.click()')
      const headings = await js('[...document.querySelectorAll("h1,h2")].map(e=>e.innerText)')
      if (!headings.some(heading=>heading.includes(name))) throw Error('Could not open '+name+': '+headings.join(', '))
      await record(name.toLowerCase(),3,async()=>{})
    }
  } else if (process.argv.includes('--cinematic')) {
    for (const [name, params] of Object.entries({ light:'theme=light', midnight:'palette=midnight', aurora:'scene=aurora', space:'scene=space', sakura:'scene=sakura' })) {
      await page('app.html?win=main&'+params)
      await delay(450)
      await shot(name)
      await record(name, 2, async()=>{})
    }
    await page('notch.html',1000,560)
    await js('document.querySelector("#controls").style.visibility="hidden"; document.body.style.background="#160f0c"')
    await record('listening',3,async()=>{await js('lab.Listening()')})
    for (const [name, params] of Object.entries({ fox:'dance&species=fox', bunny:'wave&species=bunny', bolt:'air-guitar', cat:'sleep&species=cat' })) {
      await page('index.html?pose='+params,480,480)
      await js('document.body.style.background="#221426"')
      await record(name, 3, async()=>{})
    }
  } else {
  await page('app.html?win=main&scene=sakura')
  console.log(await js('document.body.innerText.slice(0,1200)'))
  await shot('home')
  const click = label => js('[...document.querySelectorAll("button,a")].find(e=>e.innerText.trim()==='+JSON.stringify(label)+')?.click()')
  await record('voice',5,async()=>{})
  await click('Planner'); await delay(700); await js('[...document.querySelectorAll("button")].find(e=>e.innerText.startsWith("Tasks"))?.click()'); await delay(350); await shot('planner'); await record('workspace',5,async()=>{})
  
  await page('notch.html',1000,560)
  await js('document.querySelector("#controls").style.visibility="hidden"; document.body.style.background="#160f0c"')
  await record('notch',5,async()=>{await js('lab.Open()')})
  await shot('notch')
  await page('index.html?outfits',560,440)
  await js('[...document.querySelectorAll(".cell")].forEach((e,i)=>{if(i%7!==2)e.remove()}); document.querySelectorAll(".cell span").forEach(e=>e.remove()); Object.assign(document.querySelector(".grid").style,{gridTemplateColumns:"repeat(3, 1fr)",padding:"22px",gap:"10px"}); document.body.style.background="#201612"')
  await delay(500)
  await shot('pets')
  await record('pets',5,async()=>{})
  }
} finally { ws.close() }





