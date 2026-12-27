import { LocalizedLanding } from "./LocalizedLanding";
import type { Metadata } from "next";
import { pageMetadata, REGIONAL_ALTERNATES } from "@/lib/seo";
import { SITE } from "@/lib/site";

export const metadata: Metadata = pageMetadata({
  path: "/",
  title: "KALKI AI Voice Assistant for Windows 10 & 11",
  description: SITE.description,
  languages: REGIONAL_ALTERNATES,
});

export default function Home() {
  return <LocalizedLanding locale="en" />;
}
