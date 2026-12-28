import FeedbackForm from "./FeedbackForm";

export const metadata = { title: "Share your feedback", robots: { index: false, follow: false }, referrer: "no-referrer" as const };

export default function FeedbackPage() {
  return <main className="mx-auto w-full max-w-2xl px-5 py-12 sm:py-20">
    <p className="text-sm font-medium text-amber-200">KALKI · Feedback</p>
    <h1 className="mt-3 text-3xl font-semibold tracking-tight text-white sm:text-4xl">What made you stop using KALKI?</h1>
    <p className="mt-4 leading-7 text-neutral-300">Thanks for giving KALKI a try. We’re sorry if it didn’t work out. Your answer helps us decide what to fix next.</p>
    <FeedbackForm />
  </main>;
}
