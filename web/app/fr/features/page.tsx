import { pageMetadata } from "@/lib/seo";
import { InternationalPage, internationalDetails } from "@/app/InternationalPages";

export const metadata = pageMetadata({ path: "/fr/features", ...internationalDetails("fr", "features") });

export default function Page() {
  return <InternationalPage locale="fr" section="features"/>;
}
