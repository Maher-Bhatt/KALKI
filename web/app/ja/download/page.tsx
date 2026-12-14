import { pageMetadata } from "@/lib/seo";
import { Download, internationalDetails } from "@/app/InternationalPages";

export const metadata = pageMetadata({ path: "/ja/download", ...internationalDetails("ja", "download") });

export default function Page() {
  return <Download locale="ja"/>;
}
