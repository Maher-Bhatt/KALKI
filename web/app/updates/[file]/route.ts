import { NextResponse } from "next/server";
import { isAllowedReleaseAsset, isMetadataReleaseAsset, parseLatestYmlFilename, releaseAssetUrl } from "@/lib/releases";

/**
 * Electron generic auto-updater endpoint (`https://www.getkalki.xyz/updates`).
 * Serves `latest.yml` (`beta.yml`, `SHA256SUMS.txt`) directly and redirects
 * versioned `.exe` / `.exe.blockmap` assets to the binary CDN host.
 */
export async function GET(
  _request: Request,
  context: { params: Promise<{ file: string }> },
) {
  const { file } = await context.params;
  if (!isAllowedReleaseAsset(file)) {
    return new NextResponse("Not found", { status: 404 });
  }

  const targetUrl = releaseAssetUrl(file);
  if (!isMetadataReleaseAsset(file)) {
    return NextResponse.redirect(targetUrl, {
      status: 307,
      headers: { "Cache-Control": "public, max-age=300, s-maxage=600" },
    });
  }

  try {
    const res = await fetch(targetUrl, {
      headers: { "User-Agent": "getkalki-updater" },
      signal: AbortSignal.timeout(5000),
      next: { revalidate: 60 },
    });
    if (!res.ok) {
      return new NextResponse("Update metadata unavailable", { status: 502 });
    }
    const body = await res.text();
    if (file.endsWith(".yml") && !parseLatestYmlFilename(body)) {
      return new NextResponse("Invalid update metadata", { status: 502 });
    }
    const contentType = file.endsWith(".yml")
      ? "text/yaml; charset=utf-8"
      : "text/plain; charset=utf-8";
    return new NextResponse(body, {
      status: 200,
      headers: {
        "Content-Type": contentType,
        "Cache-Control": "public, max-age=60, s-maxage=300",
      },
    });
  } catch {
    return new NextResponse("Update metadata unreachable", { status: 502 });
  }
}
