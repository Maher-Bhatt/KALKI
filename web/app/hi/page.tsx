import type { Metadata } from "next";
import { pageMetadata, REGIONAL_ALTERNATES } from "@/lib/seo";
import { LocalizedLanding } from "../LocalizedLanding";

export const metadata: Metadata = pageMetadata({
  path: "/hi",
  title: "Windows 10 & 11 के लिए हिन्दी AI वॉइस असिस्टेंट",
  description:
    "Windows 10 और 11 पर KALKI से हिन्दी या हिंग्लिश में ऐप खोलें, आवाज़ बदलें और टाइमर लगाएँ। आम पीसी कमांड ऑफ़लाइन चलती हैं। क्लाउड AI वैकल्पिक है।",
  locale: "hi_IN",
  languages: REGIONAL_ALTERNATES,
  keywords: [
    "Windows के लिए हिन्दी AI असिस्टेंट",
    "Hindi voice assistant Windows 11",
    "Hinglish PC voice control",
    "ऑफ़लाइन Windows वॉइस कमांड",
  ],
});

export default function HindiLandingPage() {
  return <LocalizedLanding locale="hi" />;
}
