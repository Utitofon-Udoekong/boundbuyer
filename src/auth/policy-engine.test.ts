import { describe, expect, it } from "vitest";
import { PolicyEngine } from "./policy-engine.js";
import type { DelegationCredential, PurchaseRequest, VendorQuote } from "../types.js";

const baseDelegation: DelegationCredential = {
  id: "urn:uuid:test-delegation",
  type: ["VerifiableCredential", "ProcurementDelegation"],
  issuer: "did:t3n:sandbox:finance-manager-001",
  issuanceDate: "2026-01-01T00:00:00Z",
  expirationDate: "2027-01-01T00:00:00Z",
  credentialSubject: {
    id: "did:t3n:sandbox:finance-manager-001",
    agentDid: "did:t3n:sandbox:procurement-agent-001",
    maxSpendUsd: 500,
    allowedCategories: ["office-supplies", "software"],
    purpose: "test",
  },
};

const sampleQuote: VendorQuote = {
  vendorId: "v-test",
  vendorName: "Test Vendor",
  itemName: "Chairs",
  category: "office-supplies",
  unitPriceUsd: 100,
  quantity: 1,
  totalUsd: 100,
  deliveryDays: 3,
  inStock: true,
};

function requestFor(quote: VendorQuote): PurchaseRequest {
  return {
    quote,
    requestedBy: "did:t3n:sandbox:procurement-agent-001",
  };
}

describe("PolicyEngine", () => {
  it("approves in-policy purchases", () => {
    const engine = new PolicyEngine(baseDelegation);
    const result = engine.evaluate(
      requestFor(sampleQuote),
      "did:t3n:sandbox:procurement-agent-001",
    );
    expect(result.decision).toBe("approved");
  });

  it("denies wrong category", () => {
    const engine = new PolicyEngine(baseDelegation);
    const result = engine.evaluate(
      requestFor({ ...sampleQuote, category: "travel", totalUsd: 100 }),
      "did:t3n:sandbox:procurement-agent-001",
    );
    expect(result.decision).toBe("denied");
    expect(result.reasons.join(" ")).toMatch(/category/i);
  });

  it("denies over-budget purchases", () => {
    const engine = new PolicyEngine(baseDelegation);
    const result = engine.evaluate(
      requestFor({ ...sampleQuote, totalUsd: 600 }),
      "did:t3n:sandbox:procurement-agent-001",
    );
    expect(result.decision).toBe("denied");
    expect(result.reasons.join(" ")).toMatch(/budget/i);
  });

  it("denies unauthorized agent DID", () => {
    const engine = new PolicyEngine(baseDelegation);
    const result = engine.evaluate(
      requestFor(sampleQuote),
      "did:t3n:sandbox:other-agent",
    );
    expect(result.decision).toBe("denied");
    expect(result.reasons.join(" ")).toMatch(/not authorized/i);
  });

  it("tracks committed spend", () => {
    const engine = new PolicyEngine(baseDelegation);
    engine.commitSpend(200);
    const result = engine.evaluate(
      requestFor({ ...sampleQuote, totalUsd: 350 }),
      "did:t3n:sandbox:procurement-agent-001",
    );
    expect(result.decision).toBe("denied");
  });
});
