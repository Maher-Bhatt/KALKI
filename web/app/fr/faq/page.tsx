import { pageMetadata } from "@/lib/seo";
import { InternationalPage, internationalDetails } from "@/app/InternationalPages";

export const metadata = pageMetadata({ path: "/fr/faq", ...internationalDetails("fr", "faq") });

export default function Page() {
  return <InternationalPage locale="fr" section="faq"/>;
}
