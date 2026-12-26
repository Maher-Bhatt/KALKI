import { NextResponse } from "next/server";
import { releaseAssetUrl, resolveLatestInstaller } from "@/lib/releases";
import { SITE } from "@/lib/site";

/**
 * Direct Windows installer endpoint for getkalki.xyz (`/download/windows`).
 * Supports `?format=msi` and `?file=checksums` while defaulting to the latest `.exe`.
 */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const fileParam = url.searchParams.get("file");
  if (fileParam === "checksums") {
    return NextResponse.redirect(releaseAssetUrl("SHA256SUMS.txt"), {
      status: 307,
      headers: { "Cache-Control": "public, max-age=60, s-maxage=300" },
    });
  }

  const format = url.searchParams.get("format") === "msi" ? "msi" : "exe";
  const resolved = await resolveLatestInstaller(format, SITE.version);
  return NextResponse.redirect(resolved.url, {
    status: 307,
    headers: { "Cache-Control": "public, max-age=0, s-maxage=60, must-revalidate" },
  });
}
