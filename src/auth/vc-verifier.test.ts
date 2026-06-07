import { describe, expect, it } from "vitest";
import { verifyDelegationCredential } from "./vc-verifier.js";
import type { DelegationCredential } from "../types.js";

const sandboxVc: DelegationCredential = {
  id: "urn:uuid:test",
  type: ["VerifiableCredential", "ProcurementDelegation"],
  issuer: "did:t3n:sandbox:finance-manager-001",
  issuanceDate: "2026-01-01T00:00:00Z",
  expirationDate: "2027-01-01T00:00:00Z",
  credentialSubject: {
    id: "did:t3n:sandbox:finance-manager-001",
    agentDid: "did:t3n:sandbox:procurement-agent-001",
    maxSpendUsd: 500,
    allowedCategories: ["office-supplies"],
    purpose: "test",
  },
  proof: {
    type: "JsonWebSignature2020",
    created: "2026-01-01T00:00:00Z",
    proofPurpose: "assertionMethod",
    verificationMethod: "did:t3n:sandbox:finance-manager-001#key-1",
    jws: "sandbox-proof-placeholder",
  },
};

describe("verifyDelegationCredential", () => {
  it("accepts sandbox VC in sandbox mode", async () => {
    process.env.T3_MODE = "sandbox";
    const result = await verifyDelegationCredential(sandboxVc);
    expect(result.verified).toBe(true);
    expect(result.mode).toBe("sandbox");
  });

  it("rejects sandbox proof in live mode", async () => {
    process.env.T3_MODE = "live";
    const result = await verifyDelegationCredential(sandboxVc);
    expect(result.verified).toBe(false);
    process.env.T3_MODE = "sandbox";
  });

  it("rejects expired credentials", async () => {
    process.env.T3_MODE = "sandbox";
    const expired = {
      ...sandboxVc,
      expirationDate: "2020-01-01T00:00:00Z",
    };
    const result = await verifyDelegationCredential(expired);
    expect(result.verified).toBe(false);
  });
});
