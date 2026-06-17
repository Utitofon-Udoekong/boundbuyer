import type { DelegationCredential, PolicyResult, PurchaseRequest } from "../types.js";
import { PolicyEngine } from "../auth/policy-engine.js";
import { isLiveMode } from "./mode.js";
import { getPersistedSpendUsd, persistSpendUsd, getTenantClient } from "./adk-client.js";

export type PolicySource = "tee" | "local";

export interface PolicyEvaluation extends PolicyResult {
  policySource: PolicySource;
}

interface TeePolicyInput {
  delegation_id: string;
  max_spend_usd: number;
  spent_usd: number;
  allowed_categories: string[];
  purchase_category: string;
  purchase_total_usd: number;
  agent_did: string;
  authorized_agent_did: string;
  in_stock: boolean;
}

interface TeePolicyOutputWire {
  decision: "approved" | "denied";
  reasons: string[];
  remaining_budget_usd: number;
  spent_usd: number;
}

function isTeePolicyConfigured(): boolean {
  return Boolean(
    process.env.T3_POLICY_CONTRACT_NAME &&
      process.env.T3N_API_KEY &&
      isLiveMode(),
  );
}

async function evaluateInTee(input: TeePolicyInput): Promise<{
  decision: "approved" | "denied";
  reasons: string[];
  remainingBudgetUsd: number;
  spentUsd: number;
}> {
  const client = await getTenantClient();
  const contractTail = process.env.T3_POLICY_CONTRACT_NAME!;

  const wire = (await client.contracts.execute(contractTail, {
    version: process.env.T3_POLICY_CONTRACT_VERSION ?? "0.1.0",
    functionName: "evaluate-purchase",
    input,
  })) as TeePolicyOutputWire;

  return {
    decision: wire.decision,
    reasons: wire.reasons,
    remainingBudgetUsd: wire.remaining_budget_usd,
    spentUsd: wire.spent_usd,
  };
}

export class PolicyEvaluator {
  private readonly localEngine: PolicyEngine;
  private spentUsd = 0;

  constructor(
    private readonly delegation: DelegationCredential,
    initialSpentUsd = 0,
  ) {
    this.localEngine = new PolicyEngine(delegation);
    this.spentUsd = initialSpentUsd;
    if (initialSpentUsd > 0) {
      this.localEngine.commitSpend(initialSpentUsd);
    }
  }

  static async create(
    delegation: DelegationCredential,
  ): Promise<PolicyEvaluator> {
    const spent = isLiveMode()
      ? await getPersistedSpendUsd(delegation.id)
      : 0;
    return new PolicyEvaluator(delegation, spent);
  }

  get remainingBudgetUsd(): number {
    return this.localEngine.remainingBudgetUsd;
  }

  async evaluate(
    request: PurchaseRequest,
    agentDid: string,
  ): Promise<PolicyEvaluation> {
    if (isTeePolicyConfigured()) {
      try {
        const teeResult = await evaluateInTee({
          delegation_id: this.delegation.id,
          max_spend_usd: this.delegation.credentialSubject.maxSpendUsd,
          spent_usd: this.spentUsd,
          allowed_categories: this.delegation.credentialSubject.allowedCategories,
          purchase_category: request.quote.category,
          purchase_total_usd: request.quote.totalUsd,
          agent_did: agentDid,
          authorized_agent_did: this.delegation.credentialSubject.agentDid,
          in_stock: request.quote.inStock,
        });

        this.spentUsd = teeResult.spentUsd;
        await persistSpendUsd(this.delegation.id, this.spentUsd);

        return {
          decision: teeResult.decision,
          reasons: teeResult.reasons,
          remainingBudgetUsd: teeResult.remainingBudgetUsd,
          policySource: "tee",
        };
      } catch (error) {
        const message =
          error instanceof Error ? error.message : "TEE policy evaluation failed";
        console.warn(`[policy] TEE fallback to local engine: ${message}`);
      }
    }

    const local = this.localEngine.evaluate(request, agentDid);
    return { ...local, policySource: "local" };
  }

  async commitSpend(amountUsd: number): Promise<void> {
    this.spentUsd += amountUsd;
    this.localEngine.commitSpend(amountUsd);
    await persistSpendUsd(this.delegation.id, this.spentUsd);
  }
}
