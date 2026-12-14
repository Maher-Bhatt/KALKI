import { pageMetadata } from "@/lib/seo";
import { InternationalPage, internationalDetails } from "@/app/InternationalPages";

export const metadata = pageMetadata({ path: "/hi/faq", ...internationalDetails("hi", "faq") });

export default function Page() {
  return <InternationalPage locale="hi" section="faq"/>;
}
