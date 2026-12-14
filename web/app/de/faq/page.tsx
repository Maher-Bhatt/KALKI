import { pageMetadata } from "@/lib/seo";
import { InternationalPage, internationalDetails } from "@/app/InternationalPages";

export const metadata = pageMetadata({ path: "/de/faq", ...internationalDetails("de", "faq") });

export default function Page() {
  return <InternationalPage locale="de" section="faq"/>;
}
