# Windows Acceptance Tests (`v2.0.0-beta.11`)

| Feature | How to check | Expected | Windows 10 | Windows 11 |
|---|---|---|---|---|
| First run & Account | Launch app, sign in via `getkalki.xyz` or continue locally | Workstation opens, config saved under `%APPDATA%\KALKI\` | PENDING | PENDING |
| Mouse 5 PTT & Mic | Hold Mouse 5 / F9 in Settings → Voice → Live Mic Diagnostics | Hook active, `16 kHz` audio captured across active windows | PENDING | PENDING |
| Voice reply & Barge-in | Speak a question in voice mode | Reply spoken cleanly; talking or pressing hotkey interrupts immediately | PENDING | PENDING |
| WinRT Media Notch | Play music/video in Apple Music, Spotify, YouTube, Netflix | Dynamic Island Notch adapts source styling, controls work, Cinema Quiet triggers cleanly | PENDING | PENDING |
| Desktop Cat Companion | Open K+ Cat overlay, dock in Notch, trigger states | Cat & Riff 3D render cleanly without trails, dock/undock smoothly | PENDING | PENDING |
| Rage Lock safety | Opt in, tap pet deliberately 5–10 times, hit `Escape` | Countdown aborts cleanly on `Escape`; confirmed lock invokes `LockWorkStation()` | PENDING | PENDING |
| Hardware & Radios | Open System page, adjust DDC/CI brightness & Bluetooth toggle | Real hardware display brightness and Bluetooth radio state toggle accurately | PENDING | PENDING |
| Routines & Schedules | Save valid/invalid schedule (`99:99` rejected), test manual/voice/app trigger | Validation blocks invalid formats; enabled triggers run once per occurrence | PENDING | PENDING |
| Chat & Memory Sync | Create chats/memories, restart or test second profile | Encrypted sync works via Neon without losing unreadable rows | PENDING | PENDING |
| Auto-Updater & Uninstall | Check update from `v2.0.0-beta.9`, then uninstall cleanly | Clean upgrade via `electron-updater` and clean sidecar teardown on exit | PENDING | PENDING |
