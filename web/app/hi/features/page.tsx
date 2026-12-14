import { pageMetadata } from "@/lib/seo";
import { InternationalPage, internationalDetails } from "@/app/InternationalPages";

export const metadata = pageMetadata({ path: "/hi/features", ...internationalDetails("hi", "features") });

export default function Page() {
  return <InternationalPage locale="hi" section="features"/>;
}
