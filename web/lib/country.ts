/** Validate an ISO-3166-1 alpha-2 country code from an edge header (rejects unknown/Tor codes XX, T1). */
export function resolveCountryCode(country: string | null | undefined): string | null {
  const code = String(country ?? "").trim().toUpperCase();
  if (!/^[A-Z]{2}$/.test(code) || code === "XX" || code === "T1") return null;
  return code;
}
