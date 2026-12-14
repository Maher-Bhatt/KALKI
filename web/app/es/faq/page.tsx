import { pageMetadata } from "@/lib/seo";
import { InternationalPage, internationalDetails } from "@/app/InternationalPages";

export const metadata = pageMetadata({ path: "/es/faq", ...internationalDetails("es", "faq") });

export default function Page() {
  return <InternationalPage locale="es" section="faq"/>;
}
