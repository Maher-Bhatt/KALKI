// Test builds only. The Windows signing profile remains separate.
const { readFileSync } = require('node:fs')
const { load } = require('js-yaml')
const { join } = require('node:path')
if (!['linux', 'darwin'].includes(process.platform)) throw Error('Use pack:win on Windows.')
const base = load(readFileSync(join(__dirname, 'electron-builder.yml'), 'utf8'))
module.exports = {
  appId: base.appId, productName: base.productName, copyright: base.copyright,
  asar: true, npmRebuild: false, asarUnpack: base.asarUnpack, protocols: base.protocols,
  directories: { output: 'dist/preview' },
  files: ['out/**/*', 'package.json', '!**/*.map'],
  extraResources: [
    { from: '../assets/kalki_logo.png', to: 'kalki_logo.png' },
    { from: 'build/sidecar', to: 'sidecar' },
  ],
  extraMetadata: { homepage: 'https://www.getkalki.xyz' },
  afterPack: './scripts/afterPack.mjs',
  publish: null,
  linux: {
    category: 'Utility', executableName: 'kalki', icon: '../assets/kalki_logo.png',
    maintainer: 'KALKI', synopsis: 'KALKI desktop assistant preview',
    target: ['AppImage', 'deb'],
    artifactName: 'KALKI-${version}-preview-linux-${arch}.${ext}',
    mimeTypes: ['x-scheme-handler/kalki'],
  },
  mac: {
    identity: null, notarize: false, icon: '../assets/kalki_logo.png',
    category: 'public.app-category.productivity',
    extendInfo: {
      NSMicrophoneUsageDescription: 'KALKI uses your microphone for voice commands when enabled.',
      NSAudioCaptureUsageDescription: 'KALKI uses audio for meetings you choose to transcribe.',
      NSScreenCaptureUsageDescription: 'KALKI uses screen sharing for Live Copilot when enabled.',
    },
  },
}
