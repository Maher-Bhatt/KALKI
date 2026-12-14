import { pageMetadata } from "@/lib/seo";
import { InternationalPage, internationalDetails } from "@/app/InternationalPages";

export const metadata = pageMetadata({ path: "/nl/faq", ...internationalDetails("nl", "faq") });

export default function Page() {
  return <InternationalPage locale="nl" section="faq"/>;
}
