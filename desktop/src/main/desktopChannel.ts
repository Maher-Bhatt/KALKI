// Coarse release channel only. Never send paths, device IDs or a computer name.
export function desktopChannel(os: string, store: boolean, packaged: boolean): string {
  if (!packaged) return ''
  if (os === 'win32') return store ? 'store' : 'windows'
  return os === 'darwin' ? 'macos' : os === 'linux' ? 'linux' : ''
}
