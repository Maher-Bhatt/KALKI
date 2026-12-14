import { pageMetadata } from "@/lib/seo";
import { InternationalPage, internationalDetails } from "@/app/InternationalPages";

export const metadata = pageMetadata({ path: "/nl/pricing", ...internationalDetails("nl", "pricing") });

export default function Page() {
  return <InternationalPage locale="nl" section="pricing"/>;
}
