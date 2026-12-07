import { ImageResponse } from "next/og";
import { SITE } from "@/lib/site";

export const alt = "KALKI — AI desktop assistant for Windows 10 and 11";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

/** Default OpenGraph / Twitter preview image rendered without external network fonts. */
export default function OpenGraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: "56px 64px",
          background: "radial-gradient(circle at 80% 25%, rgba(240,162,79,0.22), transparent 55%), linear-gradient(135deg, #0b0908 0%, #15110e 100%)",
          color: "#f8efe2",
          fontFamily: "sans-serif",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "18px" }}>
            <div
              style={{
                width: "52px",
                height: "52px",
                borderRadius: "14px",
                background: "#16120f",
                border: "1px solid rgba(240,162,79,0.45)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                fontSize: "28px",
                fontWeight: 800,
                color: "#f0a24f",
              }}
            >
              K
            </div>
            <span style={{ fontSize: "24px", fontWeight: 700, letterSpacing: "0.22em", color: "#ffffff" }}>KALKI</span>
          </div>
          <div
            style={{
              display: "flex",
              padding: "8px 18px",
              borderRadius: "999px",
              border: "1px solid rgba(240,162,79,0.4)",
              background: "rgba(240,162,79,0.12)",
              color: "#f8c78a",
              fontSize: "18px",
              fontWeight: 600,
            }}
          >
            {`v${SITE.version} · Windows 10 & 11`}
          </div>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: "20px", maxWidth: "960px" }}>
          <div style={{ display: "flex", flexWrap: "wrap", gap: "16px", fontSize: "66px", fontWeight: 800, lineHeight: 1.04, letterSpacing: "-0.03em", color: "#ffffff" }}>
            <span>Your Windows desktop,</span>
            <span style={{ color: "#f0a24f" }}>alive.</span>
          </div>
          <div style={{ display: "flex", fontSize: "26px", lineHeight: 1.4, color: "#b8aea2" }}>
            {"Hold-to-talk AI voice assistant in English, Hinglish & Hindi · Interactive top-screen notch · Desktop pets & live scenes · Shield security checks"}
          </div>
        </div>

        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", borderTop: "1px solid rgba(255,255,255,0.1)", paddingTop: "24px", fontSize: "20px", color: "#a39a8f" }}>
          <span>getkalki.xyz · Free to download · No API keys needed</span>
          <span style={{ color: "#f0a24f", fontWeight: 600 }}>Microsoft Store &amp; Installer</span>
        </div>
      </div>
    ),
    { ...size }
  );
}
