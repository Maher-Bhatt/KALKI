import assert from 'node:assert/strict'
import test from 'node:test'
import { SCENE_REPLAY_MS, sceneFor, shouldPlay } from '../src/main/appScene.ts'
import { isFullscreenState } from '../src/main/fullscreen.ts'

test('desktop apps pick their scene from the process name', () => {
  assert.equal(sceneFor('C:/Users/x/AppData/Local/Programs/Microsoft VS Code/Code.exe', 'index.ts - kalki')?.kind, 'code')
  assert.equal(sceneFor('C:/Program Files/Antigravity/Antigravity.exe', '')?.name, 'Antigravity')
  assert.equal(sceneFor('C:/Windows/System32/WindowsPowerShell/v1.0/powershell.exe', '')?.kind, 'terminal')
  assert.equal(sceneFor('C:/x/Discord.exe', '')?.kind, 'chat')
  assert.equal(sceneFor('C:/x/notepad.exe', 'notes'), null)
})

test('store apps are named by their window title', () => {
  const n = sceneFor('C:/Windows/System32/ApplicationFrameHost.exe', 'Netflix')
  assert.equal(n?.kind, 'cinema')
  assert.equal(n?.name, 'Netflix')
  assert.equal(sceneFor('C:/Windows/System32/ApplicationFrameHost.exe', 'Apple Music')?.kind, 'music')
  assert.equal(sceneFor('C:/Windows/System32/ApplicationFrameHost.exe', 'Calculator'), null)
})

test('streaming sites in a browser get the cinema scene; other tabs get none', () => {
  assert.equal(sceneFor('C:/x/msedge.exe', 'Stranger Things | Netflix - Microsoft Edge')?.kind, 'cinema')
  assert.equal(sceneFor('C:/x/chrome.exe', 'JioHotstar - Watch TV Shows - Google Chrome')?.kind, 'cinema')
  assert.equal(sceneFor('C:/x/chrome.exe', 'Inbox - Gmail - Google Chrome'), null)
})

test('KALKI itself never triggers a scene', () => {
  assert.equal(sceneFor('C:/x/KALKI.exe', 'KALKI'), null)
  assert.equal(sceneFor('C:/x/electron.exe', 'KALKI'), null)
})

test('switching back to the same app soon does not replay its intro', () => {
  const last = new Map<string, number>()
  const s = sceneFor('C:/x/Code.exe', '')!
  assert.equal(shouldPlay(s, last, 1000), true)
  assert.equal(shouldPlay(s, last, 5000), false)
  assert.equal(shouldPlay(s, last, 1000 + SCENE_REPLAY_MS + 1), true)
})

test('fullscreen states that should hide the overlays', () => {
  assert.deepEqual([1, 2, 3, 4, 5].map(isFullscreenState), [false, true, true, true, false])
})

test('an overlay or the desktop saying "busy" does not hide the notch', async () => {
  const { isRealFullscreen } = await import('../src/main/fullscreen.ts')
  const monitor = { left: 0, top: 0, right: 1920, bottom: 1080 }
  const full = { window: { left: 0, top: 0, right: 1920, bottom: 1080 }, monitor }
  const windowed = { window: { left: 100, top: 50, right: 1500, bottom: 900 }, monitor }
  assert.equal(isRealFullscreen({ busy: true, exe: 'C:\\Program Files\\Netflix\\Netflix.exe', geometry: full }), true)
  assert.equal(isRealFullscreen({ busy: true, exe: 'C:\\Program Files\\Netflix\\Netflix.exe', geometry: windowed }), false)
  assert.equal(isRealFullscreen({ busy: true, exe: 'C:\\Program Files\\NVIDIA Corporation\\NVIDIA app\\CEF\\NVIDIA Overlay.exe', geometry: full }), false)
  assert.equal(isRealFullscreen({ busy: true, exe: 'C:\\Windows\\explorer.exe', geometry: full }), false)
  assert.equal(isRealFullscreen({ busy: false, exe: 'C:\\Games\\game.exe', geometry: full }), false)
  assert.equal(isRealFullscreen({ busy: true, exe: 'C:\\Games\\game.exe', geometry: null }), true)
})
