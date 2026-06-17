import "dotenv/config";
import { delegationSummary } from "./auth/delegation.js";
import { ProcurementAgent } from "./agent/procurement-agent.js";
import { describeIdentity } from "./t3/identity.js";
import { modeBanner, isLiveMode } from "./t3/mode.js";

const delegationPath =
  process.env.DELEGATION_CREDENTIAL_PATH ?? "data/sample-delegation.json";

function section(title: string): void {
  console.log(`\n=== ${title} ===`);
}

export async function runDemo(): Promise<void> {
  section("T3 Policy-Bound Procurement Agent");
  console.log(modeBanner());
  console.log(
    "Delegated buyer that researches vendors and places orders only within cryptographically defined limits.",
  );

  const agent = await ProcurementAgent.create({ delegationPath });

  section("Agent Identity (Terminal 3)");
  console.log(describeIdentity(agent.identity));

  section("Delegation Verification");
  console.log(
    `Verified: ${agent.verification.verified} (${agent.verification.mode})`,
  );
  console.log(agent.verification.message);
  for (const warning of agent.verification.warnings) {
    console.log(`  warning: ${warning}`);
  }

  section("Active Delegation Credential");
  console.log(delegationSummary(agent.delegation));

  section("Step 1 — Search vendor catalog");
  const chairQuotes = agent.search("ergonomic chairs");
  for (const quote of chairQuotes) {
    console.log(
      `- ${quote.vendorName}: ${quote.itemName} | $${quote.totalUsd} | ${quote.deliveryDays}d`,
    );
  }

  section("Step 2 — Compare quotes");
  const ranked = agent.compare(chairQuotes);
  const best = ranked[0];
  if (!best) {
    console.log("No quotes found.");
    return;
  }
  console.log(
    `Best value: ${best.vendorName} at $${best.totalUsd} (${best.deliveryDays} day delivery)`,
  );

  section("Step 3 — Attempt approved purchase");
  const approved = await agent.purchase(best, "Q2 seating refresh");
  console.log(
    approved.status === "completed"
      ? `Order placed: ${approved.orderId} with ${approved.quote.vendorName} (policy: ${approved.policyResult.policySource})`
      : `Denied: ${approved.policyResult.reasons.join("; ")}`,
  );

  section("Step 4 — Attempt out-of-policy purchase (travel)");
  const travelQuotes = agent.search("conference travel");
  const travel = travelQuotes[0];
  if (travel) {
    const denied = await agent.purchase(travel, "Should be blocked by category policy");
    console.log(
      denied.status === "denied"
        ? `Correctly denied: ${denied.policyResult.reasons.join("; ")}`
        : `Unexpected approval for ${travel.itemName}`,
    );
  }

  section("Step 5 — T3 private profile check");
  await agent.verifyDelegatorProfile();
  const profileAudit = agent.audit
    .getAll()
    .find((entry) => entry.action === "t3.profile_field_check");
  if (profileAudit?.details.error) {
    console.log(`Profile check: ${profileAudit.details.error}`);
  } else {
    console.log(profileAudit?.details.guidance ?? "Profile check recorded.");
  }

  section("Audit Trail");
  console.log(agent.audit.toReport());

  const auditPath = agent.audit.persist();
  console.log(`\nAudit persisted to: ${auditPath}`);

  if (isLiveMode() && !agent.t3.isLive) {
    console.warn(
      "\nLive mode is enabled but T3 plugin bridge is not active. Complete agent registration to enable PRIVATE_DATA_PROCESSING.",
    );
  }
}

runDemo()
  .then(() => {
    process.exit(0);
  })
  .catch((error: unknown) => {
    const message = error instanceof Error ? error.message : String(error);
    console.error(`Demo failed: ${message}`);
    process.exit(1);
  });
