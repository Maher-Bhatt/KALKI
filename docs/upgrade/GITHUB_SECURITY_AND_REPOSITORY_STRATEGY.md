# GitHub security and repository strategy (v2.1)

Nothing in this document has been changed on GitHub. Visibility changes are the owner's decision.

## Current state (checked 5 Dec 2026)

- `Maher-Bhatt/KALKI` is **public**. It holds the desktop app, the Python sidecar, the web app (account, billing, admin), build tooling and internal docs.
- **GitHub Actions:** none (`.github/` doesn't exist). Vercel deploys through its GitHub integration.
- **Secrets in the tree:** none found. `.env.local`, `app/config.py` and the `.neon` files are ignored.
- **Secrets in history:** `app/build_tools/KALKI_Dev_Cert.pfx` (a self-signed **development** MSIX signing certificate) was committed in releases 1.2.7 and 2.1.0-beta, then removed from the tree. It's still in public history.
  - **Risk:** anyone can sign a package as that dev publisher. It isn't trusted by Windows unless someone installed it as a trusted root.
  - **Action:**
    - Never reuse it.
    - On any PC where it was installed for sideloading, remove it from Trusted People and Trusted Root (`certmgr.msc`).
    - Real releases need a proper certificate (KSEC-03).
- The repo description is outdated: it mentions a "sci-fi HUD", Firebase and a "cybersecurity toolkit". Update it to match the product.

## Should it be private?

| Benefit of private | Cost / risk |
|---|---|
| Billing, admin and anti-abuse logic aren't readable by attackers | Doesn't fix any vulnerability. Deployed apps must still be secure (security by obscurity is not a control). |
| Internal docs and roadmap stop being public | History already published stays in forks and clones |
| Competitors can't copy the app wholesale | The GitHub Releases download link (`/releases/latest`) stops working for the public |

**The download link is the blocker.** The site and the in-app updater use GitHub Releases on this repo. Making it private breaks downloads and auto-update for every user.

## Recommended structure

| Component | Repo | Visibility |
|---|---|---|
| Desktop app, sidecar, web app, billing, admin, internal docs | `KALKI` (this repo) | **Private** |
| Release installers and update feed | new `KALKI-releases` (binaries + `latest.yml` only) | Public |
| Public docs / marketing content | the website | Public |

## Steps (owner approval needed for each)

1. Create a public `Maher-Bhatt/KALKI-releases` repo.
2. Point `desktop/electron-builder.yml` `publish` to it, publish a release there, and update `SITE.downloadUrl`.
3. Confirm that an installed v2.0 app follows the update feed. electron-updater reads the owner and repo baked into the old build, so v2.0 users must first get one more release from the **current** repo that points to the new feed.
4. Check Vercel → Settings → Git: the Vercel GitHub app keeps access to private repos, but confirm after the switch.
5. Then change `KALKI` to private: GitHub → Settings → General → Danger Zone → Change visibility.
6. Rotate anything that ever touched the repo or chat, and only if exposed: Razorpay key secret, webhook secret, Clerk secret key, `KALKI_DESKTOP_SECRET`, `KALKI_DATA_KEY`, DATABASE_URL password. Nothing was found exposed in the tree.
