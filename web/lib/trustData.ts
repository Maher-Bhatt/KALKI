/**
 * Verified public trust metrics & user testimonials.
 *
 * HARD RULE: Never invent ratings, stars, download counts, press logos, or quotes.
 * Leave slots `null` / `[]` until verified real data is ready to fill in.
 */

export interface StoreRatingData {
  score: number;
  count: number;
}

export const TRUST_METRICS: {
  /** TODO: Fill with real Microsoft Store average rating & review count (e.g. { score: 4.8, count: 14 }) once published reviews exist. */
  storeRating: StoreRatingData | null;
  /** TODO: Fill with real GitHub star count for Maher-Bhatt/KALKI (or pass NEXT_PUBLIC_GITHUB_STARS at build time). */
  githubStars: number | null;
  /** TODO: Fill with verified real install / active user count (e.g. "120+ installs") once analytics tracking is live. */
  userCount: string | null;
} = {
  storeRating: null,
  githubStars: process.env.NEXT_PUBLIC_GITHUB_STARS ? Number(process.env.NEXT_PUBLIC_GITHUB_STARS) || null : null,
  userCount: null,
};

export interface TestimonialItem {
  quote: string;
  author: string;
  role: string;
  source?: string;
}

/**
 * TODO: Add up to 3 real, verified user testimonials here when available.
 * Example:
 * { quote: "...", author: "Aarav S.", role: "CS Student, Pune", source: "Discord beta" }
 *
 * Ship empty-safe: while this array is empty, the Testimonials section does not render.
 */
export const TESTIMONIALS: readonly TestimonialItem[] = [];
