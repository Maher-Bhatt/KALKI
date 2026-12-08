import type { Metadata } from "next";
import { LANGUAGE_ALTERNATES, pageMetadata } from "@/lib/seo";
import { LocalizedLanding } from "../LocalizedLanding";

export const metadata: Metadata = pageMetadata({
  path: "/es",
  title: "Asistente de voz IA para Windows 11 y 10 en español",
  description:
    "Asistente de voz IA para Windows 10 y 11 en español. Controla música en Spotify, temporizadores, apps, notch superior, mascotas y seguridad Shield. Gratis.",
  locale: "es_ES",
  languages: LANGUAGE_ALTERNATES,
  keywords: [
    "asistente de voz IA para Windows",
    "asistente virtual Windows 11 español",
    "control por voz PC sin conexión",
    "alternativa a Jarvis Windows",
  ],
});

export default function SpanishLandingPage() {
  return <LocalizedLanding locale="es" />;
}
