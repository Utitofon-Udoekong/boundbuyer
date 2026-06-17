import "dotenv/config";
import { runDemo } from "../cli.js";
import { isLiveMode, modeBanner } from "../t3/mode.js";
import { formatSetupReport, runSetupChecks } from "../t3/setup-validator.js";

function banner(): void {
  console.log("");
  console.log("╔══════════════════════════════════════════════════════════╗");
  console.log("║  T3 Golden Path — Delegated Agent with Policy            ║");
  console.log("║  BoundBuyer reference quickstart                         ║");
  console.log("╚══════════════════════════════════════════════════════════╝");
  console.log("");
  console.log(modeBanner());
  console.log("");
  console.log("Path: verify delegation → search → approve in-policy → deny travel → audit");
  console.log("Docs: docs/GOLDEN-PATH.md");
  console.log("");
}

async function main(): Promise<void> {
  banner();

  if (isLiveMode()) {
    console.log("=== Preflight (live) ===");
    const report = runSetupChecks();
    console.log(formatSetupReport(report));
    if (report.failed.length > 0) {
      console.error(
        "\nGolden path blocked. Complete setup in docs/GOLDEN-PATH.md (Live section).",
      );
      process.exit(1);
    }
    console.log("");
  } else {
    console.log("Sandbox mode — no credentials required.");
    console.log("For live: set T3_MODE=live and run npm run golden-path:live\n");
  }

  await runDemo();

  console.log("");
  console.log("=== Golden path complete ===");
  console.log("Next: open output/audit-*.json or run pnpm dev for interactive demo.");
}

main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : String(error);
  console.error(`Golden path failed: ${message}`);
  process.exit(1);
});
