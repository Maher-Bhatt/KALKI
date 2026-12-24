/**
 * The business details every policy page shows. Razorpay checks these on the live site before it
 * approves payments, so fill them in before deploying.
 *
 * Fill in: SUPPORT_EMAIL, PHONE and ADDRESS. Each one can also come from a Vercel env var
 * (KALKI_LEGAL_EMAIL / KALKI_LEGAL_PHONE / KALKI_LEGAL_ADDRESS), so personal details don't
 * have to sit in the repo.
 */
export const LEGAL = {
  /** The product name customers see. */
  brand: "KALKI",
  /** Who sells it: the legal name on the Razorpay account (sole proprietor). */
  operator: process.env.KALKI_LEGAL_OPERATOR || "Maher Hardik Bhatt",
  site: "https://www.getkalki.xyz",
  email: process.env.KALKI_LEGAL_EMAIL || "maherbhatt01@gmail.com",
  phone: process.env.KALKI_LEGAL_PHONE || "",
  /** Full postal address for the Contact page (Razorpay needs one). */
  address: process.env.KALKI_LEGAL_ADDRESS || "Gujarat, India",
  /** Courts for disputes in the Terms. */
  jurisdiction: "Gujarat, India",
  /** Date the policies last changed (shown on every page). */
  updated: "24 December 2026",
  /** Hours after the first payment for a plan in which a full refund can be asked for. No other refunds. */
  refundHours: 24,
} as const;

export const LEGAL_PAGES = [
  { href: "/privacy", title: "Privacy Policy" },
  { href: "/terms", title: "Terms & Conditions" },
  { href: "/refunds", title: "Cancellation & Refunds" },
  { href: "/subscription-terms", title: "Subscription Terms" },
  { href: "/acceptable-use", title: "Acceptable Use" },
  { href: "/cookies", title: "Cookie Policy" },
  { href: "/delivery", title: "Delivery Policy" },
  { href: "/contact", title: "Contact" },
] as const;
