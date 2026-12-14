import { pageMetadata } from "@/lib/seo";
import { InternationalPage, internationalDetails } from "@/app/InternationalPages";

export const metadata = pageMetadata({ path: "/nl/features", ...internationalDetails("nl", "features") });

export default function Page() {
  return <InternationalPage locale="nl" section="features"/>;
}
