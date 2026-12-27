import { providerConfigurationIssues } from "../lib/cloudAi.ts";

const issues = providerConfigurationIssues();
if (issues.length) {
  for (const issue of issues) console.error(issue);
  process.exitCode = 1;
} else {
  console.log("Provider credential names and settings passed. Live provider access and spend controls remain unverified.");
}
