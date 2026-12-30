# Microsoft Store submission checklist

Use a fresh copy for each submission. Record the source commit, package hash, product identity and validation log alongside the submission ID.

## Package

- [ ] Run the [current build](README.md). Confirm the input is the intended version’s unpacked Electron app.
- [ ] Match the manifest name, publisher, x64 architecture and increasing four-part version to Partner Center.
- [ ] Verify the desktop executable, local service, listener, music credits, Store marker, icons, startup task and `kalki://` protocol.
- [ ] Review capabilities and the full-trust justification. Check that no personal settings, credentials or development certificates are in the package.
- [ ] Verify the local validation summary. Keep the unsigned upload file separate from sideload tests.

## Installed behavior

- [ ] Exercise [Windows acceptance](../../tests/WINDOWS_ACCEPTANCE.md) with test accounts. Verify account switching, first-run setup and upgrades.
- [ ] Confirm microphone denial and recovery, screen sharing controls, notch interaction and pet docking.
- [ ] Confirm Store updates, app exit, process cleanup and uninstall.

## Listing and release

- [ ] Review localized text, screenshots, support and privacy links, account requirements, subscription disclosures and age ratings.
- [ ] Check the uploaded package and certification report. Record submission and publication independently.
- [ ] Verify the live listing from a clean account before claiming a specific Store version.
