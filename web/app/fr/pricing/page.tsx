import { pageMetadata } from "@/lib/seo";
import { InternationalPage, internationalDetails } from "@/app/InternationalPages";

export const metadata = pageMetadata({ path: "/fr/pricing", ...internationalDetails("fr", "pricing") });

export default function Page() {
  return <InternationalPage locale="fr" section="pricing"/>;
}
