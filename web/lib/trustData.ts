/**
 * Verified public trust metrics & user testimonials.
 *
 * HARD RULE: Never invent ratings, stars, download counts, press logos, or quotes.
 * Leave slots `null` / `[]` until verified real data is ready to fill in.
 */

/** TODO: Fill from Microsoft Partner Center once Store ratings exist (e.g. 4.8). Keep null until real data exists. */
export const STORE_RATING: number | null = null;

/** TODO: Fill from Microsoft Partner Center once Store ratings exist (e.g. 24). Keep null until real data exists. */
export const STORE_RATING_COUNT: number | null = null;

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
