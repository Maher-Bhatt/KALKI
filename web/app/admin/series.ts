/**
 * Admin chart colours, taken from the brand so charts sit in the same light as the site.
 * Plans keep the colours of their badges (Pro gold, Ultra violet); sage means good or done,
 * coral means needs attention, and warm grey is the "rest" bucket, never a series. The hues sit
 * far apart and each clears 3:1 against the dark panels. Kept out of the "use client" chart
 * module so server components receive the real strings.
 */
export const SERIES = { gold: "#f0a24f", violet: "#b9a4ff", sage: "#8fcf9f", coral: "#ff8f6b", rest: "#5a524a" } as const;
