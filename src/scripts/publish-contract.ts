import { readFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import "dotenv/config";
import { getTenantClient } from "../t3/adk-client.js";
import { isLiveMode } from "../t3/mode.js";
import { ensureSpendMap } from "../t3/setup-maps.js";

async function main(): Promise<void> {
  if (!isLiveMode()) {
    throw new Error("Set T3_MODE=live and T3N_API_KEY before publishing the contract.");
  }

  const wasmPath = join(
    "contracts",
    "procurement-policy",
    "target",
    "wasm32-wasip2",
    "release",
    "procurement_policy.wasm",
  );

  if (!existsSync(wasmPath)) {
    throw new Error(
      `WASM artifact not found at ${wasmPath}. Run: npm run contract:build`,
    );
  }

  const wasm = readFileSync(wasmPath);
  const client = await getTenantClient();
  const tail = process.env.T3_POLICY_CONTRACT_NAME ?? "procurement-policy";

  await client.contracts.publish({
    tail,
    version: process.env.T3_POLICY_CONTRACT_VERSION ?? "0.1.0",
    wasm,
  });

  console.log(`Published contract "${tail}" for tenant ${client.config.tenantDid}`);
  console.log(`Set T3_POLICY_CONTRACT_NAME=${tail} in .env`);

  try {
    await ensureSpendMap(0);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.warn(`KV map setup failed (${message}) — policy falls back to local engine.`);
  }
}

main()
  .then(() => process.exit(0))
  .catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  });
