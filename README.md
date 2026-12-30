<a href="https://www.getkalki.xyz/"><img src="marketing/assets/kalki-horizon.png" alt="KALKI — Talk to your PC. It actually listens. Bolt watches the sunset over a mountain lake." width="100%"></a>

<p align="center">
  <a href="https://www.getkalki.xyz/download"><strong>Download KALKI</strong></a> &nbsp; · &nbsp;
  <a href="https://github.com/Maher-Bhatt/kalki-releases/raw/refs/heads/main/KALKI-Product-Book.pdf">Product Book (PDF)</a> &nbsp; · &nbsp;
  <a href="https://www.getkalki.xyz/docs">First steps</a> &nbsp; · &nbsp;
  <a href="https://www.getkalki.xyz/live-copilot">Live Copilot</a> &nbsp; · &nbsp;
  <a href="https://www.getkalki.xyz/changelog">Release notes</a> &nbsp; · &nbsp;
  <a href="https://www.getkalki.xyz/support">Support</a>
</p>

# KALKI · Your desktop voice assistant

Hold your talk key and say **“Open File Explorer.”** Ask for a 25-minute timer, start a playlist, then glance at the notch to see what’s playing and how much time is left. Bolt can keep you company on the desktop or dock at the top of the screen.

| Platform | Get KALKI | Updates |
| --- | --- | --- |
| Windows 10 and 11 · x64 | [Microsoft Store](https://apps.microsoft.com/detail/9P6HJPQZBGFQ) | Signed and managed by the Store |
| Windows · stable 2.5.1 | [EXE or MSI](https://www.getkalki.xyz/download#windows) · [Checksums](https://github.com/Maher-Bhatt/kalki-releases/releases/tag/v2.5.1) | Unsigned direct installers. Use EXE for a personal PC |
| macOS · public beta | [Apple Silicon or Intel DMG](https://www.getkalki.xyz/download/macos) | Manual updates · ad hoc signed, no notarization |
| Linux · public beta | [DEB or AppImage](https://www.getkalki.xyz/download/linux) | Manual updates · x86-64 |

[Install and verify](INSTALLATION_GUIDE.md) · [Public downloads repository](https://github.com/Maher-Bhatt/kalki-releases) · [What changed in 2.5.1](CHANGES.md)

## Try it on Windows

Sign in through your browser, follow Bolt’s setup and choose a microphone. Hold your talk key while speaking, then release it. You can change the shortcut in **Settings → Voice**.

| Try saying | What happens |
| --- | --- |
| “Set a timer for 10 minutes” | Follow the countdown in the [desktop notch](https://www.getkalki.xyz/windows-notch). |
| “Play lo-fi on Spotify” | KALKI routes the request to the named player. Study Mode also has six offline tracks. |
| “Awaaz 40 kar do” | Set the volume in Hinglish. Try “a little more” for a follow-up. |
| “What’s on my screen?” | Get a one-time explanation with Screen Vision on Pro or Ultra. |

Choose English, Hindi, Spanish, French, German, Japanese or Dutch, plus Hinglish. Many PC actions run locally. Speech recognition, online voices and command coverage depend on your settings and language. Sign-in and hosted AI require a connection. [Compare plans](https://www.getkalki.xyz/pricing).

## Live Copilot

<a href="https://www.getkalki.xyz/live-copilot"><img src="web/public/live-copilot-preview.png" width="100%" alt="KALKI Live Copilot on Windows"></a>

Open **Live Copilot** from Home on Pro or Ultra. Close private windows before sharing, then ask for help with the next step. Move the mouse to take over during guided actions. **Stop sharing** hides the screen. **Stop Live** ends the session.

## Make the desktop yours

- **Focus and music** · Plan the day, save reminders, start a routine or listen to the [17-track offline library](app/assets/music/MUSIC-LICENSES.md).
- **Notch and companions** · Control media, collect files and check timers at the top edge. Choose a [desktop pet](https://www.getkalki.xyz/desktop-pets), switch palettes or explore [live themes](https://www.getkalki.xyz/marketplace).
- **Shield** · Check links, review quarantine and see which Windows checks completed. Unavailable monitors are identified separately.
- **Privacy** · Review memories and activity, control sync and manage screen sharing. [Read the privacy notice](PRIVACY.md).

## Work on KALKI

This repository contains the proprietary application. The [distribution repository](https://github.com/Maher-Bhatt/kalki-releases) hosts public installers, update metadata and support instructions independently.

| Start here | What you’ll find |
| --- | --- |
| [Development setup](INSTALLATION_GUIDE.md#development-on-windows) · [Architecture](docs/dev/ARCHITECTURE.md) | Python 3.13, Node 24, the local service and desktop process boundaries |
| [Desktop](desktop/README.md) · [Website](web/README.md) | Run, check and build each project |
| [Release checklist](docs/SUPPORT_AND_OPERATIONS.md) · [Store submission](microsoft_store/docs/README.md) · [Native betas](docs/NATIVE_PREVIEWS.md) | Packaging, validation, downloads and recovery |
| [Documentation index](docs/README.md) · [Roadmap](docs/MASTER_ROADMAP.md) | Current guides, next work and historical reports |

[Contributing](CONTRIBUTING.md) · [Security](SECURITY.md) · [Terms](TERMS.md) · [Proprietary license](LICENSE)
