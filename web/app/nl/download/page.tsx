import { pageMetadata } from "@/lib/seo";
import { Download, internationalDetails } from "@/app/InternationalPages";

export const metadata = pageMetadata({ path: "/nl/download", ...internationalDetails("nl", "download") });

export default function Page() {
  return <Download locale="nl"/>;
}
