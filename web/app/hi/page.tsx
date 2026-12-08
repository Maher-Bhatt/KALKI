import type { Metadata } from "next";
import { LANGUAGE_ALTERNATES, pageMetadata } from "@/lib/seo";
import { LocalizedLanding } from "../LocalizedLanding";

export const metadata: Metadata = pageMetadata({
  path: "/hi",
  title: "Windows 10 & 11 के लिए हिन्दी AI वॉइस असिस्टेंट",
  description:
    "Windows 10 और 11 के लिए AI वॉइस असिस्टेंट। हिन्दी, हिंग्लिश और अंग्रेज़ी में बोलकर वॉल्यूम, Spotify, टाइमर, नॉच और सुरक्षा नियंत्रित करें। मुफ़्त।",
  locale: "hi_IN",
  languages: LANGUAGE_ALTERNATES,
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
