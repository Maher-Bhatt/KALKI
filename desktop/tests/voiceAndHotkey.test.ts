import assert from 'node:assert/strict'
import test from 'node:test'
import { MOUSE_TO_VK, fireCopilotToggle, getHookDiagnostics, setCopilotToggleHandler, talkKeyToVk, toElectronAccelerator } from '../src/main/hotkey.ts'
import { peakChunkRms, recordingRms, resampleToTarget, wavBytesFromSamples } from '../src/renderer/src/audio/pcmUtils.ts'

test('talkKeyToVk maps Mouse 5, Mouse 4, Middle mouse and F-keys accurately', () => {
  assert.equal(MOUSE_TO_VK[5], 0x06) // VK_XBUTTON2
  assert.equal(talkKeyToVk({ kind: 'mouse', code: 5, label: 'Mouse 5' }), 0x06)
  assert.equal(talkKeyToVk({ kind: 'mouse', code: 4, label: 'Mouse 4' }), 0x05)
  assert.equal(talkKeyToVk({ kind: 'mouse', code: 3, label: 'Middle mouse' }), 0x04)
  assert.equal(talkKeyToVk({ kind: 'key', code: 66, label: 'F8' }), 0x77)
  assert.equal(talkKeyToVk({ kind: 'key', code: 41, label: 'Backquote' }), 0xc0)
  assert.equal(talkKeyToVk({ kind: 'key', code: 37, label: 'K' }), 'K'.charCodeAt(0))
  assert.equal(talkKeyToVk(null), null)
})

test('toElectronAccelerator converts supported keyboard hotkeys and ignores mouse buttons', () => {
  assert.equal(toElectronAccelerator({ kind: 'key', code: 66, label: 'F8' }), 'F8')
  assert.equal(toElectronAccelerator({ kind: 'key', code: 67, label: 'F9' }), 'F9')
  assert.equal(toElectronAccelerator({ kind: 'key', code: 3653, label: 'Pause' }), 'Pause')
  assert.equal(toElectronAccelerator({ kind: 'mouse', code: 5, label: 'Mouse 5' }), null)
  assert.equal(toElectronAccelerator(null), null)
})

test('fireCopilotToggle debounces duplicate rapid triggers inside cooldown window', () => {
  let hits = 0
  setCopilotToggleHandler(() => { hits++ })
  fireCopilotToggle()
  fireCopilotToggle()
  fireCopilotToggle()
  setCopilotToggleHandler(() => {})
  assert.equal(hits, 1)
})

test('getHookDiagnostics reports structured status on current OS without starting capture', () => {
  const diag = getHookDiagnostics()
  assert.equal(typeof diag.uiohookStarted, 'boolean')
  assert.equal(typeof diag.win32FallbackActive, 'boolean')
  assert.equal(typeof diag.uipiBlocked, 'boolean')
  assert.equal(typeof diag.isDown, 'boolean')
})

test('resampleToTarget downsamples 48kHz PCM cleanly to 16kHz and emits valid WAV RIFF header', () => {
  // 0.25s of 48kHz sine wave at 440Hz
  const srcRate = 48_000
  const nSrc = 12_000
  const chunkA = new Float32Array(nSrc / 2)
  const chunkB = new Float32Array(nSrc / 2)
  for (let i = 0; i < nSrc; i++) {
    const val = Math.sin((2 * Math.PI * 440 * i) / srcRate) * 0.45
    if (i < nSrc / 2) chunkA[i] = val
    else chunkB[i - nSrc / 2] = val
  }
  const resampled = resampleToTarget([chunkA, chunkB], srcRate, 16_000)
  assert.equal(resampled.length, 4_000)

  const wav = wavBytesFromSamples([chunkA, chunkB], srcRate, 16_000)
  const view = new DataView(wav.buffer)
  assert.equal(String.fromCharCode(...wav.slice(0, 4)), 'RIFF')
  assert.equal(String.fromCharCode(...wav.slice(8, 12)), 'WAVE')
  assert.equal(view.getUint32(24, true), 16_000)
  assert.equal(view.getUint16(34, true), 16)
  assert.equal(view.getUint32(40, true), 4_000 * 2)
})

test('recordingRms distinguishes speech amplitude from mic floor noise', () => {
  assert.ok(recordingRms([new Float32Array([0, 0.0001, -0.0002])]) < 0.004)
  assert.ok(recordingRms([new Float32Array([0.1, -0.1, 0.15, -0.15])]) > 0.05)
})

test('peakChunkRms detects brief spoken speech inside mostly silent long holds', () => {
  const silence = new Float32Array(24_000).fill(0.0001)
  const quietWord = new Float32Array(1_000).map((_, i) => Math.sin(i * 0.2) * 0.015)
  assert.ok(recordingRms([silence, quietWord, silence]) < 0.003)
  assert.ok(peakChunkRms([silence, quietWord, silence]) > 0.008)
  assert.ok(peakChunkRms([silence]) < 0.001)
})
