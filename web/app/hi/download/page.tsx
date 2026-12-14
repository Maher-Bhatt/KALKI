import { pageMetadata } from "@/lib/seo";
import { Download, internationalDetails } from "@/app/InternationalPages";

export const metadata = pageMetadata({ path: "/hi/download", ...internationalDetails("hi", "download") });

export default function Page() {
  return <Download locale="hi"/>;
}
