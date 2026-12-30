# Support and release operations

[Current release record](upgrade/2.5.1-STABILITY.md) · [Public packages](https://github.com/Maher-Bhatt/kalki-releases/releases) · [Hardware checks](../tests/WINDOWS_ACCEPTANCE.md)

## Prepare a release

1. Compare the proposed version with the latest stable tag in **Maher-Bhatt/kalki-releases**. Check the source revision and preserve the previous release for rollback.
2. Follow the [Windows build guide](../INSTALLATION_GUIDE.md#build-windows-packages). Run `tests/version_check.py` for desktop, service and Store version alignment. Check web metadata separately after publication.
3. Review [CI](../.github/workflows/ci.yml). Both npm audits include development packages and fail on moderate or higher severity. Review Python dependency findings and any explicit exceptions. Verify the updater URL, signed-out behavior, local authentication and renderer isolation.
4. Use disposable Windows environments for clean install and upgrade. [The install script](../tools/test_windows_install.ps1) uses 2.4.6 for upgrade coverage. Also exercise the most recent production build with saved data. Check the microphone, Live Copilot, overlay interaction and restarts.
5. Test [native betas](NATIVE_PREVIEWS.md) on their own platforms. Keep their tag separate from the stable Windows updater.

## Package and distribute

The [Windows workflow](../.github/workflows/release.yml) requires signing credentials and publisher verification. It can prepare a draft on a matching tag. Its signing checks do not describe the unsigned standalone 2.5.1 release. A local build without a certificate produces unsigned installers. Keep the signing status explicit in release notes and on the download page.

- Stage the EXE, MSI, EXE blockmap, `latest.yml`, Python and desktop CycloneDX inventories and `SHA256SUMS.txt`. Recompute checksums after any change to the files. Verify metadata with [the updater checker](../tools/verify_updater_metadata.py) and review the [bundle checker](../tools/verify_release_bundle.py) against the chosen distribution channel.
- Submit the unsigned MSIX separately through [Partner Center](../microsoft_store/docs/Submission.md). A successful local validation establishes package readiness only. Confirm Store availability independently.
- Use a draft in the public distribution repository. Keep the app source, local profiles, signing material and private logs out of it. Download the uploaded artifacts and compare hashes before promotion. A beta must stay a prerelease.
- For a staged rollout, verify the actual staging percentage in the published manifest. The signed workflow defaults to 20%. Review crashes and failed updates before expanding the rollout.

## Synchronize the website and both READMEs

After publication, check the stable and preview tags independently. Update [site metadata](../web/lib/site.ts), [beta inventory](../web/lib/beta.ts), [release notes](../web/app/changelog/page.tsx), [public overview](../web/public/llms.txt), localized copy and version assertions. Update [the source README](../README.md) and [the public README](https://github.com/Maher-Bhatt/kalki-releases). The public page needs its own media and installation instructions.

Run [web checks](../web/README.md). Verify production anonymously. Check both Windows redirects, the checksum file, [latest.yml](https://www.getkalki.xyz/updates/latest.yml), the four beta files, the Store listing and [setup help](https://www.getkalki.xyz/docs). Confirm file names, sizes and digests against the published assets.

## Handle a problem

- **Bad release** — Pause promotion, preserve the failing version and reproduction steps, and restore a known-good download target. Check the actual updater feed as well as the page. Existing installs may need a higher-version fix.
- **Windows warning** — Record exact version, SHA-256 and warning. Offer the Store route. For a suspected false positive, use [Microsoft file submission](https://www.microsoft.com/en-us/wdsi/filesubmission).
- **Provider incident** — Review availability, quotas, spending caps and fallback behavior. Verify local actions separately from hosted transcription or speech.
- **Billing or feedback** — Verify payment state against provider records and the [refund policy](https://www.getkalki.xyz/refunds). Follow [campaign consent and suppression rules](upgrade/VOICE-NOTCH-AND-FEEDBACK.md). Keep account identifiers and invitation links private.
- **Privacy or security** — Use [private reporting](../SECURITY.md). Handle export or deletion through the verified account process in the [privacy notice](../PRIVACY.md).
