# Razorpay live activation guide (KALKI v2.1)

For the owner. Every step here happens in your Razorpay dashboard, and only you (the account Owner) can do it. Nothing in the code turns on live payments by itself: getkalki.xyz refuses `rzp_live_` keys until `KALKI_BILLING_LIVE=1` is set on Vercel.

Menu names were checked against Razorpay's documentation on 5 December 2026. Razorpay renames menus from time to time, so if a label differs, look for the closest match. Dashboard: <https://dashboard.razorpay.com>

## Where things stand (5 Dec 2026)

| Item | Status |
|---|---|
| Account activation (KYC) | Done. The Activation page says "Account Access Complete". |
| Test mode end to end | Done and verified. An Ultra yearly test subscription went Active, and its webhooks returned 200. |
| 4 live rupee plans (Pro/Ultra × monthly/yearly) | Created. Their IDs are in the Vercel `RAZORPAY_PLAN_*` variables. |
| Live API keys on Vercel | You said they're added. Not verified by me, because I never see secret values. |
| Live webhook | The form was filled in. **You need to confirm** that it was saved and that its secret matches Vercel `RAZORPAY_WEBHOOK_SECRET`. |
| Subscriptions product in live mode | **Your action:** see step 1. |
| International cards (USD plans) | **Your action:** see step 2. |
| `KALKI_BILLING_LIVE=1` | **Not set, on purpose.** It's the last step (step 6). |

## 1. Subscriptions in live mode (your action)

Razorpay's Activation page says products such as Subscriptions may need to be requested separately once the account is active.

1. Switch the dashboard to **Live mode** (toggle at the top).
2. Open **Subscriptions** in the left menu. If it shows a "Request access" / "Activate" button, click it and answer the questions:
   - **Business model:** software subscription. KALKI is a Windows desktop assistant with Free, Pro and Ultra plans billed monthly or yearly.
   - **Website:** https://getkalki.xyz
   - **Policy pages:** https://getkalki.xyz/terms, /privacy, /refunds, /delivery, /contact
3. If you see no button and the Plans page opens in Live mode (your 4 live plans were created there), Subscriptions is already on.
4. If you're unsure, raise a ticket: **Account & Settings → Support tickets** (or the "?" help button). Ask: "Please enable Subscriptions (recurring card/UPI mandates) in live mode for my account."

## 2. International payments (your action)

Needed only for buyers outside India (the USD plans: Pro $6.99, Ultra $24.99).

1. Go to **Account & Settings → Payment methods → International payments → Activate**. Older dashboards label this **Settings → Payment Methods → International Payments → Request**.
2. Razorpay checks that your site has Terms, Privacy, Refund/Cancellation and Shipping/Delivery pages. getkalki.xyz has all of them.
3. Razorpay may ask for:
   - proof of foreign customers;
   - an explanation of what you sell. Say "digital software subscription, no physical goods". An Import/Export Code is normally needed only for physical goods.
4. Approval is done by Razorpay's banking partners and usually takes a few business days. You can see the status (pending, active or rejected) on the same page.
5. **Purpose code:** for card payments Razorpay handles this itself. If you're asked to pick one for foreign inward remittances, use the code for computer software / software services that your bank or Razorpay suggests. I won't pick it for you: it's a regulatory declaration, so confirm it with Razorpay or your CA.
6. Once approved, create the 4 **USD plans** in Live mode (same names, amounts 699 / 6990 / 2499 / 24990 cents, depending on how you priced yearly). Add their IDs to Vercel as `RAZORPAY_PLAN_PRO_MONTHLY_USD`, `RAZORPAY_PLAN_PRO_YEARLY_USD`, `RAZORPAY_PLAN_ULTRA_MONTHLY_USD`, `RAZORPAY_PLAN_ULTRA_YEARLY_USD`. The site opens dollar checkout automatically once all four exist.

## 3. Bank account and settlements: "Razorpay never asked me to connect a bank account"

During activation (KYC), Razorpay's activation form asks for the **settlement bank account** along with your PAN and other details. Individuals usually give it there, not on a separate "connect bank" screen. So it was most likely collected during activation. Check it like this:

1. **Account & Settings → Bank account details** (in the *Bank accounts and settlements* section). You should see the account number (masked), IFSC and a verified status.
   - If it's empty or "pending", payments may still be captured, but **no money will reach you** until it's verified.
   - To change it: **Change bank account**. This needs an OTP on your registered phone plus an account statement, and is verified in about 1 business day.
2. **Account & Settings → Settlement details.** This shows your settlement cycle (usually T+2 working days for domestic payments) and the next settlement date.
3. **Settlements** (left menu). After your first real payment, check that a settlement appears here with a UTR number, and that the money reaches your bank.

> A payment marked "captured" does not mean you've been paid. You've been paid only when a settlement with a UTR shows up and the money is in your bank.

## 4. Live API keys

**Account & Settings → API Keys** in Live mode. You've done this. Keep the secret only in Vercel (`RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`), never in the repo or in chat. If the secret was ever pasted somewhere else, regenerate it.

## 5. Live webhook (please confirm)

**Account & Settings → Webhooks** (Live mode):

- URL: `https://getkalki.xyz/api/billing/razorpay/webhook`
- Secret: the same value as Vercel `RAZORPAY_WEBHOOK_SECRET`. If you don't know the value, generate a new one, paste it into both places, then redeploy.
- Events:
  - `subscription.authenticated`, `subscription.activated`, `subscription.charged`
  - `subscription.pending`, `subscription.halted`, `subscription.cancelled`
  - `subscription.completed`, `subscription.paused`, `subscription.resumed`
- Alert email: yours.

## 6. Go live (your decision)

Only after steps 1, 3 and 5 are done:

1. On Vercel (project `kalki-account`) → Settings → Environment Variables, add `KALKI_BILLING_LIVE` = `1` (Production).
2. Redeploy.
3. Open https://getkalki.xyz/api/billing/status. You should see `"test": false` and `"open": ["INR"]` (plus `"USD"` once step 2 is done).
4. Make one real ₹299 Pro monthly purchase with your own card or UPI.
   - Check that the account shows Pro on the website **and** in the desktop app (the app updates when its window comes back to the front).
   - Check that Razorpay → Webhooks shows 200 responses.
   - Then cancel it from the account page to test cancellation. It stays active until the end of the paid period.
5. Within T+2 working days, confirm the settlement in **Settlements**.

## 7. Policy-page contact details (Vercel variables)

You approved showing these. Add them under Settings → Environment Variables (Production), then redeploy:

| Variable | Value |
|---|---|
| `KALKI_LEGAL_EMAIL` | your support email |
| `KALKI_LEGAL_PHONE` | your phone, in the form +91 XXXXX XXXXX |
| `KALKI_LEGAL_ADDRESS` | the business address exactly as it appears on your Razorpay activation form (**Account & Settings → Business details**, or the submitted activation form) |
| `KALKI_LEGAL_OPERATOR` | your legal name as registered with Razorpay |

## Sources

- International payments: <https://razorpay.com/docs/payments/dashboard/account-settings/payment-methods/>, <https://razorpay.com/docs/payments/international-payments/>
- Bank account details: <https://razorpay.com/docs/payments/dashboard/account-settings/bank-account-details/>
- Settlement details: <https://razorpay.com/docs/payments/dashboard/account-settings/settlement-details/>
- API keys: <https://razorpay.com/docs/payments/dashboard/account-settings/api-keys/>
- Test vs live modes: <https://razorpay.com/docs/payments/dashboard/test-live-modes/>
- Subscription webhooks: <https://razorpay.com/docs/webhooks/subscriptions/>


## Payment receipts for the unregistered seller

Set the verified seller name and full address in the deployment configuration. The customer receipt uses `KALKI_RECEIPT_ADDRESS`, falling back to the configured `KALKI_LEGAL_ADDRESS`. The receipt gate checks for a plausible address with a six-digit Indian PIN and requires the buyer name from Razorpay or the Clerk profile. Keep the full address out of this public Git repository. Receipt generation and attachment sending defer when the address or sequence database is unavailable. Payment history and existing billing flows remain accessible.

New documents use the `KAL-FYYYY-NNNNN` series, with YYYY the start of the Indian financial year. Existing Neon rows keep their earlier series and recorded issue date. Before production verification, reconcile any PDFs that were previously issued using the outage fallback because those numbers are absent from the Neon ledger. Check a verified paid invoice in the account, admin and email paths. Confirm that retries preserve the number and issue date and that names outside the PDF font can be printed from the account.

The receipt reflects payments for which KALKI has stated that it is unregistered and collects no GST. Confirm GST registration eligibility and the rules applicable to direct online sales with an Indian adviser before treating this as a compliance sign-off. Rule 5 sets out the receipt particulars, including seller address and financial-year serial numbering. See [Consumer Protection (General) Rules, 2020](https://consumeraffairs.nic.in/sites/default/files/Consumer%20Commission%20Rules%20%26%20General%20Rules.pdf) and [CGST Act, section 32](https://www.indiacode.nic.in/bitstream/123456789/11229/1/the_central_goods_and_services_tax_act%2C_2017.pdf).
