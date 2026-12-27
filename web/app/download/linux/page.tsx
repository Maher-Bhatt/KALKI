import { pageMetadata } from "@/lib/seo";
import { BetaDownload } from "../BetaDownload";

export const metadata = pageMetadata({
  path: "/download/linux",
  title: "Download KALKI for Linux | Ubuntu DEB & AppImage Beta",
  description: "Try the KALKI desktop assistant beta for Linux x64. Download a DEB for Ubuntu or Debian, or use the portable AppImage. Includes checksums and install steps.",
});

export default function Page() {
  return <BetaDownload platform="linux" />;
}
