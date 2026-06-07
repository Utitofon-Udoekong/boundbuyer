import type {
  DelegationCredential,
  PolicyResult,
  PurchaseRequest,
} from "../types.js";
import { isDelegationActive } from "./delegation.js";

export class PolicyEngine {
  private spentUsd = 0;

  constructor(private readonly delegation: DelegationCredential) {}

  get remainingBudgetUsd(): number {
    return Math.max(
      0,
      this.delegation.credentialSubject.maxSpendUsd - this.spentUsd,
    );
  }

  evaluate(request: PurchaseRequest, agentDid: string): PolicyResult {
    const reasons: string[] = [];
    const subject = this.delegation.credentialSubject;

    if (!isDelegationActive(this.delegation)) {
      reasons.push("Delegation credential has expired or is not yet valid.");
    }

    if (subject.agentDid !== agentDid) {
      reasons.push(
        `Agent ${agentDid} is not authorized by this delegation (expected ${subject.agentDid}).`,
      );
    }

    if (!subject.allowedCategories.includes(request.quote.category)) {
      reasons.push(
        `Category "${request.quote.category}" is outside allowed categories.`,
      );
    }

    if (request.quote.totalUsd > this.remainingBudgetUsd) {
      reasons.push(
        `Purchase total $${request.quote.totalUsd.toFixed(2)} exceeds remaining budget $${this.remainingBudgetUsd.toFixed(2)}.`,
      );
    }

    if (!request.quote.inStock) {
      reasons.push("Selected item is out of stock.");
    }

    const decision = reasons.length === 0 ? "approved" : "denied";
    return {
      decision,
      reasons,
      remainingBudgetUsd: this.remainingBudgetUsd,
    };
  }

  commitSpend(amountUsd: number): void {
    this.spentUsd += amountUsd;
  }
}
