import { pageMetadata } from "@/lib/seo";
import { Download, internationalDetails } from "@/app/InternationalPages";

export const metadata = pageMetadata({ path: "/es/download", ...internationalDetails("es", "download") });

export default function Page() {
  return <Download locale="es"/>;
}
