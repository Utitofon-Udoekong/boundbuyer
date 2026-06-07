import { mkdirSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import {
  T3nClient,
  TenantClient,
  createEthAuthInput,
  eth_get_address,
  getNodeUrl,
  loadWasmComponent,
  metamask_sign,
  setEnvironment,
} from "@terminal3/t3n-sdk";
import type { Did } from "@terminal3/t3n-sdk";
import { isLiveMode } from "./mode.js";

let tenantClientPromise: Promise<TenantClient> | null = null;
let cachedTenantDid: string | null = null;

const SPEND_DIR = join(process.env.AUDIT_OUTPUT_DIR ?? "output", "spend");

function requireApiKey(): string {
  const apiKey = process.env.T3N_API_KEY?.trim();
  if (!apiKey) {
    throw new Error(
      "T3N_API_KEY is required for ADK integration. Claim at https://www.terminal3.io/claim-page",
    );
  }
  return apiKey;
}

function spendFilePath(delegationId: string): string {
  const safe = delegationId.replace(/[^a-zA-Z0-9._-]/g, "_");
  return join(SPEND_DIR, `${safe}.json`);
}

export async function getTenantDid(): Promise<string> {
  if (cachedTenantDid) {
    return cachedTenantDid;
  }

  const client = await getTenantClient();
  cachedTenantDid = client.config.tenantDid ?? null;
  if (!cachedTenantDid) {
    throw new Error("Tenant DID missing from authenticated session.");
  }
  return cachedTenantDid;
}

export async function getTenantClient(): Promise<TenantClient> {
  if (!isLiveMode()) {
    throw new Error("ADK tenant client is only available in live mode.");
  }

  if (!tenantClientPromise) {
    tenantClientPromise = createTenantClient();
  }

  return tenantClientPromise;
}

async function createTenantClient(): Promise<TenantClient> {
  const apiKey = requireApiKey();
  const environment =
    process.env.T3N_ENVIRONMENT === "production" ? "production" : "testnet";
  setEnvironment(environment);

  const wasmComponent = await loadWasmComponent();
  const address = eth_get_address(apiKey);

  const t3n = new T3nClient({
    wasmComponent,
    handlers: {
      EthSign: metamask_sign(address, undefined, apiKey),
    },
  });

  await t3n.handshake();
  const did = (await t3n.authenticate(createEthAuthInput(address))) as Did;
  const tenantDid = did.value;

  return new TenantClient({
    t3n,
    baseUrl: getNodeUrl(),
    tenantDid,
    environment,
  });
}

export async function ensureTenantClaimed(): Promise<string> {
  const client = await getTenantClient();
  try {
    await client.tenant.claim();
  } catch {
    // Already claimed — safe to continue.
  }
  return client.config.tenantDid ?? "";
}

export async function getPersistedSpendUsd(
  delegationId: string,
): Promise<number> {
  if (!isLiveMode()) {
    return 0;
  }

  const path = spendFilePath(delegationId);
  if (!existsSync(path)) {
    return 0;
  }

  try {
    const data = JSON.parse(readFileSync(path, "utf8")) as { spentUsd?: number };
    return typeof data.spentUsd === "number" ? data.spentUsd : 0;
  } catch {
    return 0;
  }
}

export async function persistSpendUsd(
  delegationId: string,
  spentUsd: number,
): Promise<void> {
  if (!isLiveMode()) {
    return;
  }

  mkdirSync(SPEND_DIR, { recursive: true });
  writeFileSync(
    spendFilePath(delegationId),
    JSON.stringify({ delegationId, spentUsd, updatedAt: new Date().toISOString() }, null, 2),
    "utf8",
  );
}

export function resetAdkClientCache(): void {
  tenantClientPromise = null;
  cachedTenantDid = null;
}
