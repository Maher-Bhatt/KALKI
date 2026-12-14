import { pageMetadata } from "@/lib/seo";
import { InternationalPage, internationalDetails } from "@/app/InternationalPages";

export const metadata = pageMetadata({ path: "/de/pricing", ...internationalDetails("de", "pricing") });

export default function Page() {
  return <InternationalPage locale="de" section="pricing"/>;
}
