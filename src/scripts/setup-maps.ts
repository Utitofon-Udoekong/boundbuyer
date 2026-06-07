import "dotenv/config";
import { getTenantClient } from "../t3/adk-client.js";
import { ensureSpendMap } from "../t3/setup-maps.js";
import { isLiveMode } from "../t3/mode.js";

async function main(): Promise<void> {
  if (!isLiveMode()) {
    throw new Error("Set T3_MODE=live before creating tenant KV maps.");
  }

  console.log("=== T3N KV map setup ===");
  const client = await getTenantClient();
  const contractTail = process.env.T3_POLICY_CONTRACT_NAME ?? "procurement-policy";
  console.log(`Contract tail: ${contractTail}`);
  console.log(`Canonical: ${client.canonicalName(contractTail)}`);

  await ensureSpendMap(0);
  console.log("\nSpend map ready for TEE policy persistence.");
}

main()
  .then(() => process.exit(0))
  .catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  });
