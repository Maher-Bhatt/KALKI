/** Lock Electron security fuses and assert Win32 native binaries + bundle hygiene after pack. */
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { flipFuses, FuseVersion, FuseV1Options } from '@electron/fuses'

export default async function afterPack(context) {
  const outDir = context.appOutDir
  if (context.electronPlatformName !== 'win32') {
    const mac = context.electronPlatformName === 'darwin'
    const target = mac ? context.packager.appInfo.productFilename + '.app' : 'kalki'
    await flipFuses(join(outDir, target), {
      version: FuseVersion.V1,
      [FuseV1Options.RunAsNode]: false,
      [FuseV1Options.EnableNodeOptionsEnvironmentVariable]: false,
      [FuseV1Options.EnableNodeCliInspectArguments]: false,
      [FuseV1Options.OnlyLoadAppFromAsar]: true,
    })
    return
  }
  const exePath = join(outDir, `${context.packager.appInfo.productFilename}.exe`)

  // Verify unpacked Win32 native addons and no leaked secret files in resources.
  const unpackedRoot = join(outDir, 'resources', 'app.asar.unpacked', 'node_modules')
  const requiredAddons = [
    join(unpackedRoot, '@koromix', 'koffi-win32-x64', 'win32_x64', 'koffi.node'),
    join(unpackedRoot, 'uiohook-napi', 'prebuilds', 'win32-x64', 'uiohook-napi.node'),
  ]
  for (const addon of requiredAddons) {
    if (!existsSync(addon)) {
      throw new Error(`[afterPack] Required Win32 native addon not found at ${addon}`)
    }
  }
  const leakedEnv = join(outDir, 'resources', '.env')
  if (existsSync(leakedEnv)) {
    throw new Error(`[afterPack] Security block: .env leaked into packaged output at ${leakedEnv}`)
  }

  await flipFuses(exePath, {
    version: FuseVersion.V1,
    [FuseV1Options.RunAsNode]: false,
    [FuseV1Options.EnableCookieEncryption]: true,
    [FuseV1Options.EnableNodeOptionsEnvironmentVariable]: false,
    [FuseV1Options.EnableNodeCliInspectArguments]: false,
    [FuseV1Options.EnableEmbeddedAsarIntegrityValidation]: true,
    [FuseV1Options.OnlyLoadAppFromAsar]: true,
  })
  console.log('[fuses] Locked security fuses on', exePath)
}
