import { getTenantClient } from "./adk-client.js";

const SPEND_MAP_TAIL = "spend";

export async function ensureSpendMap(contractId = 0): Promise<void> {
  const client = await getTenantClient();
  try {
    await client.maps.create({
      tail: SPEND_MAP_TAIL,
      visibility: "private",
      writers: { only: [contractId] },
      readers: { only: [contractId] },
    });
    console.log(`Created KV map "${SPEND_MAP_TAIL}" for contract id ${contractId}.`);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (message.includes("MapAlreadyExists") || message.includes("already exists")) {
      console.log(`KV map "${SPEND_MAP_TAIL}" already exists.`);
      return;
    }
    throw error;
  }
}
