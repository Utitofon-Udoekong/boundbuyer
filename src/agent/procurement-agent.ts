import { loadDelegationCredential } from "../auth/delegation.js";
import { verifyDelegationCredential } from "../auth/vc-verifier.js";
import { AuditLog } from "../audit/audit-log.js";
import {
  compareQuotes,
  searchCatalog,
  toQuote,
} from "../catalog/mock-vendors.js";
import { T3PluginBridge } from "../t3/plugin-bridge.js";
import { resolveAgentIdentity } from "../t3/identity.js";
import { assertLiveSetup } from "../t3/setup-validator.js";
import { PolicyEvaluator } from "../t3/policy-contract.js";
import type {
  AgentIdentity,
  DelegationCredential,
  PurchaseRequest,
  VendorQuote,
} from "../types.js";
import type { VerificationResult } from "../auth/vc-verifier.js";

export interface ProcurementAgentConfig {
  delegationPath: string;
  agentIdentity?: AgentIdentity;
  skipLivePreflight?: boolean;
}

export interface PurchaseOutcome {
  status: "completed" | "denied";
  orderId?: string;
  quote: VendorQuote;
  policyResult: Awaited<ReturnType<PolicyEvaluator["evaluate"]>>;
}

export class ProcurementAgent {
  readonly identity: AgentIdentity;
  readonly delegation: DelegationCredential;
  readonly verification: VerificationResult;
  readonly policy: PolicyEvaluator;
  readonly audit: AuditLog;
  readonly t3: T3PluginBridge;

  private constructor(
    private readonly config: ProcurementAgentConfig,
    identity: AgentIdentity,
    delegation: DelegationCredential,
    verification: VerificationResult,
    policy: PolicyEvaluator,
  ) {
    this.identity = identity;
    this.delegation = delegation;
    this.verification = verification;
    this.policy = policy;
    this.audit = new AuditLog();
    this.t3 = new T3PluginBridge(identity);

    this.audit.record(
      this.identity.did,
      this.delegation.credentialSubject.id,
      "agent.initialized",
      {
        delegationId: this.delegation.id,
        maxSpendUsd: this.delegation.credentialSubject.maxSpendUsd,
        t3Live: this.t3.isLive,
        verificationMode: verification.mode,
        verificationMessage: verification.message,
      },
    );

    this.audit.record(
      this.identity.did,
      this.delegation.credentialSubject.id,
      "delegation.verified",
      {
        verified: verification.verified,
        mode: verification.mode,
        message: verification.message,
        warnings: verification.warnings,
      },
    );
  }

  static async create(
    config: ProcurementAgentConfig,
  ): Promise<ProcurementAgent> {
    if (!config.skipLivePreflight) {
      assertLiveSetup();
    }

    const identity = config.agentIdentity ?? resolveAgentIdentity();
    const delegation = loadDelegationCredential(config.delegationPath);
    const verification = await verifyDelegationCredential(delegation);

    if (!verification.verified) {
      throw new Error(
        `Delegation credential verification failed: ${verification.message}`,
      );
    }

    for (const warning of verification.warnings) {
      console.warn(`[vc] ${warning}`);
    }

    const policy = await PolicyEvaluator.create(delegation);

    return new ProcurementAgent(
      config,
      identity,
      delegation,
      verification,
      policy,
    );
  }

  search(query: string): VendorQuote[] {
    const results = searchCatalog(query).map((item) => toQuote(item));
    this.audit.record(
      this.identity.did,
      this.delegation.credentialSubject.id,
      "catalog.search",
      { query, resultCount: results.length },
    );
    return results;
  }

  compare(quotes: VendorQuote[]): VendorQuote[] {
    const ranked = compareQuotes(quotes);
    this.audit.record(
      this.identity.did,
      this.delegation.credentialSubject.id,
      "catalog.compare",
      {
        inputCount: quotes.length,
        bestVendor: ranked[0]?.vendorName,
        bestTotalUsd: ranked[0]?.totalUsd,
      },
    );
    return ranked;
  }

  async verifyDelegatorProfile(): Promise<void> {
    const userDid = this.delegation.credentialSubject.id;
    const check = await this.t3.verifyUserProfileFields(userDid, [
      "email",
      "employmentIndustry",
    ]);

    this.audit.record(
      this.identity.did,
      userDid,
      "t3.profile_field_check",
      {
        live: check.available,
        error: check.error ?? null,
        fieldExistence: check.fieldExistence ?? null,
        missingFields: check.missingFields ?? null,
        guidance: check.guidance ?? null,
        authReady: check.authReady ?? null,
      },
    );
  }

  async purchase(quote: VendorQuote, notes?: string): Promise<PurchaseOutcome> {
    const request: PurchaseRequest = {
      quote,
      requestedBy: this.identity.did,
      notes,
    };

    const policyResult = await this.policy.evaluate(
      request,
      this.identity.did,
    );

    this.audit.record(
      this.identity.did,
      this.delegation.credentialSubject.id,
      "purchase.evaluate",
      {
        vendor: quote.vendorName,
        item: quote.itemName,
        totalUsd: quote.totalUsd,
        category: quote.category,
        policySource: policyResult.policySource,
      },
      policyResult,
    );

    if (policyResult.decision === "denied") {
      return { status: "denied", quote, policyResult };
    }

    if (policyResult.policySource === "local") {
      await this.policy.commitSpend(quote.totalUsd);
    }

    const orderId = `PO-${Date.now()}`;

    this.audit.record(
      this.identity.did,
      this.delegation.credentialSubject.id,
      "purchase.completed",
      {
        orderId,
        vendor: quote.vendorName,
        totalUsd: quote.totalUsd,
        remainingBudgetUsd: this.policy.remainingBudgetUsd,
        policySource: policyResult.policySource,
      },
      policyResult,
    );

    return {
      status: "completed",
      orderId,
      quote,
      policyResult,
    };
  }
}
