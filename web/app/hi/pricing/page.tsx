import { pageMetadata } from "@/lib/seo";
import { InternationalPage, internationalDetails } from "@/app/InternationalPages";

export const metadata = pageMetadata({ path: "/hi/pricing", ...internationalDetails("hi", "pricing") });

export default function Page() {
  return <InternationalPage locale="hi" section="pricing"/>;
}
