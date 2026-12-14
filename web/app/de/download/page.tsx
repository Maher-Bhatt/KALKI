import { pageMetadata } from "@/lib/seo";
import { Download, internationalDetails } from "@/app/InternationalPages";

export const metadata = pageMetadata({ path: "/de/download", ...internationalDetails("de", "download") });

export default function Page() {
  return <Download locale="de"/>;
}
