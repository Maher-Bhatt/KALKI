import { pageMetadata } from "@/lib/seo";
import { Download, internationalDetails } from "@/app/InternationalPages";

export const metadata = pageMetadata({ path: "/fr/download", ...internationalDetails("fr", "download") });

export default function Page() {
  return <Download locale="fr"/>;
}
