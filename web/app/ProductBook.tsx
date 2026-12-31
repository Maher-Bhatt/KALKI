import Image from "next/image";
import Link from "next/link";
import type { ChromeLocale } from "@/lib/i18n-landing";

const file = "/KALKI-Product-Book.pdf";
const labels: Record<ChromeLocale, string> = {
  en: "Download the Product Book",
  hi: "प्रोडक्ट गाइड डाउनलोड करें",
  de: "Produkthandbuch herunterladen",
  es: "Descargar la guía del producto",
  fr: "Télécharger le guide produit",
  ja: "製品ガイドをダウンロード",
  nl: "Productgids downloaden",
};

export function BookDownload({ locale = "en", primary = false }: { locale?: ChromeLocale; primary?: boolean }) {
  return (
    <a className={primary ? "dk-primary" : "dk-try"} href={file} download="KALKI-Product-Book.pdf" type="application/pdf" hrefLang="en">
      {labels[locale]} {locale === "en" ? "(PDF)" : "(PDF · EN)"} ↓
    </a>
  );
}

export function BookSpotlight() {
  return (
    <section aria-labelledby="book-title" className="dk-width my-12 grid items-center gap-8 rounded-3xl border border-white/15 bg-[#111c32] p-7 sm:grid-cols-[minmax(0,1fr)_200px] sm:p-12">
      <div>
        <p className="dk-tag">KALKI Product Book · 80 pages · English · 9.5 MB</p>
        <h2 id="book-title" className="kl-display mt-3 text-balance text-[36px] sm:text-[52px]">Inside KALKI 2.5.1</h2>
        <p className="mt-4 max-w-xl text-[17px] leading-relaxed text-neutral-200">
          Follow a voice command from your microphone to the desktop. Explore the notch, meet the companions and see what Live Copilot can do on your screen.
        </p>
        <div className="dk-actions">
          <BookDownload primary />
          <a className="dk-try" href={file + "#page=32"}>Read about Live Copilot →</a>
          <Link className="dk-try" href="/docs#tour">Try the exercises →</Link>
        </div>
      </div>
      <a href={file} aria-label="Read the Product Book in your browser" className="mx-auto block max-w-[164px] rotate-3 rounded-lg shadow-2xl outline-offset-8 sm:max-w-full">
        <Image unoptimized loading="lazy" src="/product-book.jpg" alt="KALKI 2.5.1 public edition with a mountain sunset and desktop companions" width={594} height={840} className="h-auto w-full rounded-lg" />
      </a>
    </section>
  );
}

const exercises = [
  {
    title: "Test the microphone", page: 7,
    steps: [
      "Type “Open File Explorer” on Home. Close the window that opens.",
      "Hold your talk key, say the same words and release it. Check the transcript before repeating the command.",
      "If only typing works, select your input in Settings → Voice. Check the headset mute switch and Windows microphone permissions for desktop apps.",
    ],
  },
  {
    title: "Plan a focus session", page: 18,
    steps: [
      "In Planner, create a practice task called “Print labels for paid orders”. Say “Start focus for 25 minutes.”",
      "Find the countdown in the notch. Use five minutes for setup, fifteen for reviewing the orders and five for a final check. These are suggested times within one timer.",
      "Try “Stop focus” to finish early. Mark the practice task complete or remove it.",
    ],
  },
  {
    title: "Filter orders with Live Copilot", page: 32,
    steps: [
      "On Pro or Ultra, enter the sample rows below in a blank spreadsheet on your primary display. Hide private windows and notifications first.",
      "On Home, start Live Copilot. It can share microphone audio and images of your display with the cloud. Check for Seeing screen and ask “Where is the filter? Explain only.”",
      "Filter Status to Paid yourself. Look for A01 and A03. Their quantities add up to ten labels. Stop sharing hides the picture. Stop Live ends the microphone session too.",
    ],
  },
  {
    title: "Check what works offline", page: 30,
    steps: [
      "After signing in, try typing “Set a timer for five minutes” when offline. Check the visible countdown and cancel it.",
      "Repeat by voice. If the typed command worked but speech did not, check whether recognition requires internet access.",
      "Play a bundled track and check your audio output. Cloud chat, Screen Vision and Live Copilot need a connection.",
    ],
  },
];

export function GuidedTour() {
  return (
    <section id="tour" className="dk-width my-12 scroll-mt-32" aria-labelledby="tour-title">
      <p className="dk-tag">Product tour · Windows</p>
      <h2 id="tour-title" className="kl-display my-4 text-[36px] sm:text-[48px]">Try one task at a time</h2>
      <p className="mb-7 max-w-2xl text-neutral-300">Keep KALKI open beside this guide. Choose an exercise or jump to its chapter in the book.</p>
      <a href="/KALKI-Setup-Worksheet.pdf" className="dk-try mb-5" download>Print the setup worksheet (A4 PDF) ↓</a>
      {exercises.map(({ title, steps, page }, index) => (
        <details key={page} open={index === 0} className="border-t border-white/15 py-4">
          <summary className="cursor-pointer py-2 text-xl font-semibold text-white">{title}</summary>
          <ol className="my-4 max-w-3xl list-decimal space-y-3 pl-6 leading-relaxed text-neutral-200 marker:text-sun">
            {steps.map(step => <li key={step} className="pl-2">{step}</li>)}
          </ol>
          {page === 32 && (
            <table className="my-6 w-full max-w-md text-left text-base text-neutral-100">
              <caption className="mb-2 text-left text-neutral-300">Fictional orders for the exercise</caption>
              <thead><tr><th scope="col">Order</th><th scope="col">Status</th><th scope="col">Labels</th></tr></thead>
              <tbody>{[["A01","Paid",6],["A02","Open",3],["A03","Paid",4],["A04","Open",2]].map(([id,status,count]) =>
                <tr key={id} className="border-t border-white/15"><th scope="row" className="py-2">{id}</th><td>{status}</td><td>{count}</td></tr>
              )}</tbody>
            </table>
          )}
          <a className="dk-try" href={file + "#page=" + page}>Read page {page} in the PDF →</a>
        </details>
      ))}
    </section>
  );
}
