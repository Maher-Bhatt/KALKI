import { pageMetadata } from "@/lib/seo";
import { BetaDownload } from "../BetaDownload";

export const metadata = pageMetadata({
  path: "/download/macos",
  title: "Download KALKI for Mac | macOS Beta for Apple Silicon & Intel",
  description: "Get the KALKI desktop assistant beta for macOS. Choose an Apple Silicon or Intel DMG, check its SHA-256 checksum and review Mac installation limits.",
});

export default function Page() {
  return <BetaDownload platform="macos" />;
}
