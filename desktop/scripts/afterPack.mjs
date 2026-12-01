/** Lock Electron security fuses on the packaged Windows executable before installer wrapping. */
import { join } from 'node:path'
import { flipFuses, FuseVersion, FuseV1Options } from '@electron/fuses'

export default async function afterPack(context) {
  if (context.electronPlatformName !== 'win32') return
  const exePath = join(context.appOutDir, `${context.packager.appInfo.productFilename}.exe`)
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
