import { Suspense } from "react";
import { countMarketingSendsLast24h } from "@/lib/emailDeliveries";
import { CAMPAIGN_SEGMENTS, CAMPAIGN_TEMPLATES, parseMarketingDailyCap } from "@/lib/emailCampaignCore";
import { listEmailCampaigns } from "@/lib/emailCampaigns";
import { AdminGate } from "../AdminGate";
import { EmailConsoleClient } from "./EmailConsoleClient";

export default function AdminEmailPage() {
  return (
    <Suspense fallback={<div className="h-96 animate-pulse rounded-2xl bg-white/[0.03]" />}>
      <AdminGate>
        {async () => {
          const [campaigns, sentLast24h] = await Promise.all([
            listEmailCampaigns(25).catch(() => []),
            countMarketingSendsLast24h().catch(() => 0),
          ]);
          return (
            <EmailConsoleClient
              segments={CAMPAIGN_SEGMENTS}
              templates={CAMPAIGN_TEMPLATES}
              initialCampaigns={campaigns}
              dailyCap={parseMarketingDailyCap()}
              initialSentToday={sentLast24h}
            />
          );
        }}
      </AdminGate>
    </Suspense>
  );
}
