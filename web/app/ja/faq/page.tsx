import { pageMetadata } from "@/lib/seo";
import { InternationalPage, internationalDetails } from "@/app/InternationalPages";

export const metadata = pageMetadata({ path: "/ja/faq", ...internationalDetails("ja", "faq") });

export default function Page() {
  return <InternationalPage locale="ja" section="faq"/>;
}
