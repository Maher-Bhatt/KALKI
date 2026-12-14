import { pageMetadata } from "@/lib/seo";
import { InternationalPage, internationalDetails } from "@/app/InternationalPages";

export const metadata = pageMetadata({ path: "/ja/features", ...internationalDetails("ja", "features") });

export default function Page() {
  return <InternationalPage locale="ja" section="features"/>;
}
