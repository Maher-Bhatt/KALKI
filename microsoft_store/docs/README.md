# KALKI for the Microsoft Store

[Store listing](https://apps.microsoft.com/detail/9P6HJPQZBGFQ) · [Checklist](StoreChecklist.md) · [Submission guide](Submission.md)

The Store package wraps the Windows x64 Electron app and its bundled Python service. The Store controls signing and updates for this channel. Standalone EXE and MSI downloads use a separate release process.

## Build from the checkout root

Follow [Windows development setup](../../INSTALLATION_GUIDE.md#development-on-windows) first. Install the Windows SDK with MakeAppx, then follow the [packaging steps](../../INSTALLATION_GUIDE.md#build-windows-packages). If you already have a fresh `desktop/dist/<version>/win-unpacked` from the same revision, run only the packaging and validation step.

```powershell
powershell -File microsoft_store/build_msix.ps1 -SkipBuild
```

The [pipeline](../build_msix.ps1) calls [package.ps1](../scripts/package.ps1) and [validate.ps1](../scripts/validate.ps1). Check the actual source directory in the packaging log. Output is `microsoft_store/output/KALKI.msix` with logs in `microsoft_store/output/logs/`.

## Verify the channel

Compare [AppxManifest.xml](../AppxManifest.xml) to Partner Center. The 2.5.1 package uses identity `MaherBhatt.Kalki` and version `2.5.1.0`. Preserve the registered publisher and protocol. Inspect the Store marker and confirm the installed build uses Store updates.

Keep the unsigned submission package separate from any development-signed test copy. Customers install the signed copy through the Store.
