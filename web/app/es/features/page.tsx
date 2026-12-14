import { pageMetadata } from "@/lib/seo";
import { InternationalPage, internationalDetails } from "@/app/InternationalPages";

export const metadata = pageMetadata({ path: "/es/features", ...internationalDetails("es", "features") });

export default function Page() {
  return <InternationalPage locale="es" section="features"/>;
}
