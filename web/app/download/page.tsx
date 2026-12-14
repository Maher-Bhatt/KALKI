import { pageMetadata } from "@/lib/seo";
import { Download, internationalDetails } from "@/app/InternationalPages";

export const metadata = pageMetadata({ path: "/download", ...internationalDetails("en", "download") });

export default function Page() {
  return <Download locale="en"/>;
}
