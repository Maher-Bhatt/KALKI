import { pageMetadata } from "@/lib/seo";
import { InternationalPage, internationalDetails } from "@/app/InternationalPages";

export const metadata = pageMetadata({ path: "/ja/pricing", ...internationalDetails("ja", "pricing") });

export default function Page() {
  return <InternationalPage locale="ja" section="pricing"/>;
}
