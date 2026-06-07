export type PurchaseCategory =
  | "office-supplies"
  | "software"
  | "hardware"
  | "services"
  | "travel";

export interface DelegationCredential {
  id: string;
  type: ["VerifiableCredential", "ProcurementDelegation"];
  issuer: string;
  issuanceDate: string;
  expirationDate: string;
  credentialSubject: {
    id: string;
    agentDid: string;
    maxSpendUsd: number;
    allowedCategories: PurchaseCategory[];
    approverEmail?: string;
    purpose: string;
  };
  proof?: {
    type: string;
    created: string;
    proofPurpose: string;
    verificationMethod: string;
    jws?: string;
  };
}

export interface VendorQuote {
  vendorId: string;
  vendorName: string;
  itemName: string;
  category: PurchaseCategory;
  unitPriceUsd: number;
  quantity: number;
  totalUsd: number;
  deliveryDays: number;
  inStock: boolean;
}

export interface PurchaseRequest {
  quote: VendorQuote;
  requestedBy: string;
  notes?: string;
}

export type PolicyDecision = "approved" | "denied";

export interface PolicyResult {
  decision: PolicyDecision;
  reasons: string[];
  remainingBudgetUsd?: number;
}

export interface AuditEntry {
  id: string;
  timestamp: string;
  agentDid: string;
  userDid: string;
  action: string;
  details: Record<string, unknown>;
  policyResult?: PolicyResult;
}

export interface AgentIdentity {
  did: string;
  name: string;
  registered: boolean;
  agentUri?: string;
}
