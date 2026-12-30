# KALKI website and desktop services

[Production](https://www.getkalki.xyz) · [User guide](https://www.getkalki.xyz/docs) · [Release operations](../docs/SUPPORT_AND_OPERATIONS.md) · [Feedback and install channels](../docs/upgrade/VOICE-NOTCH-AND-FEEDBACK.md)

This Next.js 16 project serves seven website languages, the account portal, downloads, Marketplace, billing, support and admin tools. The desktop client also uses its authenticated APIs for sign-in, metered AI and sync.

## Local development

Use Node.js 24 and run these commands from `web/`. Use separate test credentials and a development database.

```powershell
npm ci
if (!(Test-Path .env.local)) { Copy-Item .env.example .env.local }
```

Fill in [the example settings](.env.example) before starting. Configure Clerk for sign-in, Neon for storage, and separate desktop and data secrets. Set provider, payment and email credentials only for the integrations you exercise. Keep server secrets out of `NEXT_PUBLIC_*`. Leave live billing off in development.

```powershell
npm run dev
```

Open [localhost](http://localhost:3000). Use a test account for authenticated pages. Never post sign-in callback URLs, tokens or database connection strings in reports.

## Verify a change

```powershell
npm run typecheck
npm run lint
npm test
npm audit --include=dev --audit-level=moderate
npm run build
npm run check:seo
```

Run the SEO check after the build. It reads generated HTML and the sitemap. Some tests read the sibling desktop source, so run them inside the full checkout.

## Where to edit

| Area | Files |
| --- | --- |
| Homepage and translations | [Landing page](app/LocalizedLanding.tsx), [homepage text](lib/i18n/horizon.ts), [locales](lib/i18n/) |
| Help and release history | [Docs](app/docs/page.tsx), [changelog](app/changelog/page.tsx), [machine-readable overview](public/llms.txt) |
| Downloads | [Windows fallback](lib/site.ts), [release verification](lib/releases.ts), [beta filenames and hashes](lib/beta.ts) |
| Account, plans and delivery | [Billing](lib/billing/core.ts), [desktop endpoints](app/api/desktop/), [admin](app/admin/) |

Keep public links on the website or [kalki-releases](https://github.com/Maher-Bhatt/kalki-releases). Windows uses the stable release metadata. Mac and Linux are pinned independently. Verify both channels after deployment.
