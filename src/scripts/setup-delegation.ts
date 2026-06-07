import { writeFileSync, existsSync, unlinkSync } from "node:fs";
import { join } from "node:path";
import "dotenv/config";
import { eth_get_address } from "@terminal3/t3n-sdk";
import { loadAgentIdentityFromEnv } from "../t3/identity.js";
import type { DelegationCredential } from "../types.js";

const DEFAULT_OUTPUT = "data/live-delegation.json";
const DEMO_PROOF_MARKER = "live-demo-unsigned";
const SPEND_DIR = join(process.env.AUDIT_OUTPUT_DIR ?? "output", "spend");

function parseArg(flag: string): string | undefined {
  const index = process.argv.indexOf(flag);
  if (index === -1 || index + 1 >= process.argv.length) {
    return undefined;
  }
  return process.argv[index + 1];
}

function isSandboxDid(did: string | undefined): boolean {
  return !did || did.includes("sandbox") || did.includes("REPLACE_WITH");
}

function resolveUserDid(): string {
  const fromEnv = process.env.USER_DID?.trim();
  if (fromEnv && !isSandboxDid(fromEnv)) {
    return fromEnv;
  }

  const apiKey = process.env.T3N_API_KEY?.trim();
  if (!apiKey || apiKey.startsWith("your-")) {
    throw new Error(
      "Set USER_DID or T3N_API_KEY in .env (claim key from https://www.terminal3.io/claim-page).",
    );
  }

  const address = eth_get_address(apiKey);
  return `did:t3n:${address.slice(2).toLowerCase()}`;
}

function resolveAgentDid(): string {
  const fromEnv = process.env.AGENT_DID?.trim();
  if (fromEnv && !isSandboxDid(fromEnv)) {
    return fromEnv;
  }

  const identity = loadAgentIdentityFromEnv();
  if (isSandboxDid(identity.did)) {
    throw new Error(
      "Agent DID missing. Run npm run setup:identity first or set AGENT_DID in .env.",
    );
  }

  return identity.did;
}

function resetLocalSpendTracking(delegationId: string): void {
  const safe = delegationId.replace(/[^a-zA-Z0-9._-]/g, "_");
  const path = join(SPEND_DIR, `${safe}.json`);
  if (existsSync(path)) {
    unlinkSync(path);
  }
}

function buildDelegationCredential(
  userDid: string,
  agentDid: string,
  maxSpendUsd: number,
): DelegationCredential {
  const now = new Date();
  const created = now.toISOString();
  const expiration = new Date(now);
  expiration.setUTCMonth(expiration.getUTCMonth() + 6);

  return {
    id: "urn:uuid:procurement-delegation-live",
    type: ["VerifiableCredential", "ProcurementDelegation"],
    issuer: userDid,
    issuanceDate: created,
    expirationDate: expiration.toISOString(),
    credentialSubject: {
      id: userDid,
      agentDid,
      maxSpendUsd,
      allowedCategories: ["office-supplies", "software"],
      approverEmail: "finance@acme.example",
      purpose: "Q2 office refresh and team tooling within delegated limits",
    },
    proof: {
      type: "JsonWebSignature2020",
      created,
      proofPurpose: "assertionMethod",
      verificationMethod: `${userDid}#key-1`,
      jws: DEMO_PROOF_MARKER,
    },
  };
}

function main(): void {
  const outputPath = parseArg("--output") ?? DEFAULT_OUTPUT;
  const maxSpendRaw = parseArg("--max-spend");
  const maxSpendUsd = maxSpendRaw ? Number(maxSpendRaw) : 500;

  if (!Number.isFinite(maxSpendUsd) || maxSpendUsd <= 0) {
    throw new Error("--max-spend must be a positive number.");
  }

  const userDid = resolveUserDid();
  const agentDid = resolveAgentDid();
  const credential = buildDelegationCredential(userDid, agentDid, maxSpendUsd);

  writeFileSync(outputPath, `${JSON.stringify(credential, null, 2)}\n`, "utf8");
  resetLocalSpendTracking(credential.id);

  console.log("=== Delegation credential created ===");
  console.log(`Output: ${outputPath}`);
  console.log(`User (issuer): ${userDid}`);
  console.log(`Agent: ${agentDid}`);
  console.log(`Budget: $${maxSpendUsd.toFixed(2)}`);
  console.log("");
  console.log("Proof uses a demo marker (not a cryptographic signature).");
  console.log("Live mode accepts this via structural verification fallback.");
  console.log("Set VC_VERIFY_STRICT=true only when using a real signed VC.");
  console.log("");
  console.log("Add to .env if not already set:");
  console.log(`USER_DID=${userDid}`);
  console.log(`AGENT_DID=${agentDid}`);
  console.log(`DELEGATION_CREDENTIAL_PATH=${outputPath.replace(/\\/g, "/")}`);
  console.log("");
  console.log("Next: npm run setup:check && npm run demo:live");
}

try {
  main();
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
}
