import { writeFileSync, existsSync, unlinkSync } from "node:fs";
import { join } from "node:path";
import { eth_get_address } from "@terminal3/t3n-sdk";
import { loadAgentIdentityFromEnv } from "../t3/identity.js";
import type { DelegationCredential, PurchaseCategory } from "../types.js";

const DEMO_PROOF_MARKER = "live-demo-unsigned";
const SPEND_DIR = join(process.env.AUDIT_OUTPUT_DIR ?? "output", "spend");

export const AVAILABLE_CATEGORIES: PurchaseCategory[] = [
  "office-supplies",
  "software",
  "hardware",
  "services",
  "travel",
];

export interface DelegationPolicyConfig {
  maxSpendUsd: number;
  allowedCategories: PurchaseCategory[];
  purpose: string;
  approverEmail?: string;
}

export const DEFAULT_POLICY: DelegationPolicyConfig = {
  maxSpendUsd: 500,
  allowedCategories: ["office-supplies", "software"],
  purpose: "Delegated procurement within approved limits",
  approverEmail: "finance@acme.example",
};

function isSandboxDid(did: string | undefined): boolean {
  return !did || did.includes("sandbox") || did.includes("REPLACE_WITH");
}

export function resolveUserDid(): string {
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

export function resolveAgentDid(): string {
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

export function buildDelegationCredential(
  userDid: string,
  agentDid: string,
  policy: DelegationPolicyConfig,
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
      maxSpendUsd: policy.maxSpendUsd,
      allowedCategories: policy.allowedCategories,
      approverEmail: policy.approverEmail,
      purpose: policy.purpose,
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

export function writeDelegationCredential(
  outputPath: string,
  policy: DelegationPolicyConfig,
): DelegationCredential {
  const userDid = resolveUserDid();
  const agentDid = resolveAgentDid();
  const credential = buildDelegationCredential(userDid, agentDid, policy);

  writeFileSync(outputPath, `${JSON.stringify(credential, null, 2)}\n`, "utf8");
  resetLocalSpendTracking(credential.id);

  return credential;
}

export function formatPolicyConfig(policy: DelegationPolicyConfig): string {
  return [
    `Budget: $${policy.maxSpendUsd.toFixed(2)}`,
    `Categories: ${policy.allowedCategories.join(", ")}`,
    `Purpose: ${policy.purpose}`,
    policy.approverEmail ? `Approver: ${policy.approverEmail}` : null,
  ]
    .filter(Boolean)
    .join("\n");
}

export function parseCategorySelection(input: string): PurchaseCategory[] {
  const tokens = input
    .split(/[,\s]+/)
    .map((token) => token.trim())
    .filter(Boolean);

  const selected = new Set<PurchaseCategory>();

  for (const token of tokens) {
    const index = Number(token) - 1;
    if (Number.isInteger(index) && index >= 0 && index < AVAILABLE_CATEGORIES.length) {
      selected.add(AVAILABLE_CATEGORIES[index]!);
      continue;
    }

    if (AVAILABLE_CATEGORIES.includes(token as PurchaseCategory)) {
      selected.add(token as PurchaseCategory);
    }
  }

  return Array.from(selected);
}
