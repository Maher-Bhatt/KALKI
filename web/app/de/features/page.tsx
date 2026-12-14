import { pageMetadata } from "@/lib/seo";
import { InternationalPage, internationalDetails } from "@/app/InternationalPages";

export const metadata = pageMetadata({ path: "/de/features", ...internationalDetails("de", "features") });

export default function Page() {
  return <InternationalPage locale="de" section="features"/>;
}
