import "server-only";
import { listAllBugReportsForAdmin, listBetaAccountsForAdmin, type AdminBugReportItem, type BetaAccountSummary } from "./bugReports";
import { listUserProfilesForAdmin, type UserDirectoryRow } from "./userDirectory";

export interface AdminOverviewData {
  stats: {
    totalUsers: number;
    onboardedUsers: number;
    totalBugs: number;
    openBugs: number;
    fixedBugs: number;
    totalBetaPoints: number;
    foundViaBreakdown: Array<{ label: string; count: number }>;
    workModeBreakdown: Array<{ label: string; count: number }>;
  };
  users: UserDirectoryRow[];
  reports: AdminBugReportItem[];
  leaderboard: BetaAccountSummary[];
}

function tally(values: string[]): Array<{ label: string; count: number }> {
  const counts = new Map<string, number>();
  for (const raw of values) {
    const key = raw.trim() || "Unspecified";
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return Array.from(counts.entries())
    .map(([label, count]) => ({ label, count }))
    .sort((a, b) => b.count - a.count);
}

export async function fetchAdminOverview(): Promise<AdminOverviewData> {
  const [users, reports, leaderboard] = await Promise.all([
    listUserProfilesForAdmin(200),
    listAllBugReportsForAdmin(150),
    listBetaAccountsForAdmin(200),
  ]);

  const openBugs = reports.filter((r) => r.status === "submitted" || r.status === "reviewing").length;
  const fixedBugs = reports.filter((r) => r.status === "fixed").length;
  const totalBetaPoints = leaderboard.reduce((acc, a) => acc + a.totalPoints, 0);

  return {
    stats: {
      totalUsers: users.length,
      onboardedUsers: users.filter((u) => u.onboarded).length,
      totalBugs: reports.length,
      openBugs,
      fixedBugs,
      totalBetaPoints,
      foundViaBreakdown: tally(users.map((u) => u.foundVia)),
      workModeBreakdown: tally(users.map((u) => u.workMode)),
    },
    users,
    reports,
    leaderboard,
  };
}
