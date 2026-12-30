import type { Metadata } from "next";
import { LEGAL } from "@/lib/legal";
import { pageMetadata } from "@/lib/seo";
import { LegalPage, List, Mail, Section } from "../LegalPage";

export const metadata: Metadata = pageMetadata({
  path: "/privacy",
  title: "Privacy Policy",
  description: "What KALKI keeps on your PC, what goes to the cloud, and the choices you have.",
});

export default function PrivacyPage() {
  return (
    <LegalPage
      title="Privacy Policy"
      intro={`${LEGAL.brand} is a desktop assistant for Windows, run by ${LEGAL.operator}. Most of what it does happens on your PC and stays there. This page explains what leaves your PC, why, and what you can do about it.`}
    >
      <Section title="What stays on your PC">
        <List items={[
          "Screen time (which app was in front and for how long, never window titles), clipboard history, the file shelf, timers, notes and settings.",
          "Voice commands KALKI understands offline. They are handled on your PC.",
          "Everything else in the app (routines, alerts, music history) unless it is listed below.",
        ]} />
      </Section>

      <Section title="What goes to KALKI's servers">
        <List items={[
          <><strong className="text-neutral-100">Your account:</strong> name, email address and profile picture from the sign-in you choose (Google, Microsoft, GitHub or email), handled by our sign-in provider Clerk.</>,
          <><strong className="text-neutral-100">Your KALKI profile:</strong> the preferences you set during setup (name to call you, personality, language, voice), so a new PC picks them up.</>,
          <><strong className="text-neutral-100">Desktop version and installation:</strong> when you sign in, we record the last reported desktop platform, distribution channel, app version and check-in time to understand adoption and troubleshoot releases.</>,
          <><strong className="text-neutral-100">Optional feedback:</strong> when you respond to a KALKI feedback invitation, we store your selected reason, any comments and the response time linked to your invitation. Administrators use the replies to improve KALKI.</>,
          <><strong className="text-neutral-100">Cloud usage counters.</strong> Daily account totals for messages, voice turns, tokens and estimated cost help us apply plan limits and understand service use. These counters exclude conversation content.</>,
          <><strong className="text-neutral-100">Optional desktop counts.</strong> If you enable Share anonymous usage counts, the desktop app sends setup, activity, first success, error and crash events. We total these by day. The event fields exclude account IDs, conversations, audio and file paths. You can turn this off in desktop privacy settings.</>,
          <><strong className="text-neutral-100">Synced chats and memories</strong>, so they follow you to another PC. Sync is on while you&apos;re signed in, and you can turn it off. They are encrypted with a key unique to your account (AES-256-GCM) before they are stored.</>,
          <><strong className="text-neutral-100">Your plan:</strong> which plan you have and until when.</>,
          <><strong className="text-neutral-100">Receipts &amp; email preferences:</strong> numbered payment receipt records, transactional delivery status, bounce/complaint suppression flags, and whether you opted in to optional product updates or review invitations.</>,
        ]} />
      </Section>

      <Section title="Training examples">
        <p>Sharing usage counts or syncing chats does not enroll you in model training. Reviewing an example lets you edit a single question and answer and save them to a readable file on your PC. Saving it does not send it to KALKI. Delete the file to discard your copy.</p>
      </Section>

      <Section title="AI requests">
        <p>Screen Vision uses one screenshot for a question. Starting Live Copilot can stream your microphone audio and images of your primary screen to Google Gemini Live. This can include other windows and notifications. Stop sharing turns off the screen feed while the conversation continues. Stop Live ends the session. Hide private content before starting.</p>
        <p>
          When you ask KALKI something it can&apos;t answer on your PC, the message (and, if you asked about your
          screen, that screenshot) is sent through KALKI&apos;s servers to an AI provider to get the answer: Groq,
          Google (Gemini), Cerebras or OpenRouter. We don&apos;t use these requests to train models.
          If you turn on chat sync, copies of conversations are stored separately as described above.
          Providers handle requests under their own terms.
        </p>
        <p>
          Online speech recognition sends audio to a transcription provider. Online voices send text to a
          speech provider, even for replies to offline commands. Neural HD uses Microsoft Edge voices.
          Other voice options can use Groq, OpenAI or ElevenLabs. For speech output on your PC, select
          a local voice such as Windows SAPI or an installed Piper voice.
        </p>
      </Section>

      <Section title="Payments">
        <p>
          Payments are handled by Razorpay. Your card, UPI or bank details go to Razorpay, not to us. We receive
          only what we need to run your plan: the subscription, its status and the paid-through date.
        </p>
      </Section>

      <Section title="Crash reports and diagnostics">
        <p>
          KALKI keeps up to ten recent desktop crash logs on your PC. If you enable crash reporting and
          Sentry is configured, the desktop app can send a redacted crash report to Sentry.
        </p>
        <p>
          Engine diagnostics is a separate setting. If enabled and configured, Sentry can receive error
          and performance reports and PostHog can receive usage events. Reports can include a stable
          device identifier. Restart KALKI after changing this setting. These options are separate from
          sharing daily counts and do not enable model training.
        </p>
      </Section>

      <Section title="Who we share data with">
        <p>
          Only the services that run KALKI: Clerk (sign-in), Vercel (hosting), Neon (database), Razorpay
          (payments), Resend (transactional &amp; opted-in emails) and the AI, voice and diagnostic providers above. We don&apos;t sell your data or share it for advertising.
          Some of these services store data outside India.
        </p>
      </Section>

      <Section title="Your choices">
        <List items={[
          <>Turn sync off in Settings at any time. To also delete what was already synced, write to <Mail />.</>,
          <>Manage or unsubscribe from optional product &amp; review emails with one click from any email footer or in Account Email Preferences.</>,
          "Use offline PC commands without enabling cloud AI.",
          <>Ask for a copy of your data, a correction, or deletion of your account by writing to <Mail />. We reply within 30 days.</>,
        ]} />
      </Section>

      <Section title="Children">
        <p>KALKI isn&apos;t meant for children under 13, and we don&apos;t knowingly collect their data.</p>
      </Section>

      <Section title="Changes">
        <p>If this policy changes in a way that matters, we&apos;ll say so in the app before it takes effect.</p>
      </Section>

      <Section title="Contact">
        <p>Questions about privacy: <Mail />.</p>
      </Section>
    </LegalPage>
  );
}
