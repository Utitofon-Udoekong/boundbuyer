import "dotenv/config";
import { createInterface } from "node:readline/promises";
import { stdin as input, stdout as output } from "node:process";
import { existsSync } from "node:fs";
import { delegationSummary, loadDelegationCredential } from "./auth/delegation.js";
import {
  AVAILABLE_CATEGORIES,
  DEFAULT_POLICY,
  formatPolicyConfig,
  parseCategorySelection,
  writeDelegationCredential,
  type DelegationPolicyConfig,
} from "./auth/delegation-builder.js";
import { ProcurementAgent } from "./agent/procurement-agent.js";
import { describeIdentity } from "./t3/identity.js";
import { modeBanner, isLiveMode } from "./t3/mode.js";
import { formatSetupReport, runSetupChecks } from "./t3/setup-validator.js";
import type { VendorQuote } from "./types.js";

const delegationPath =
  process.env.DELEGATION_CREDENTIAL_PATH ?? "data/live-delegation.json";

function loadExistingPolicy(): DelegationPolicyConfig | null {
  if (!existsSync(delegationPath)) {
    return null;
  }

  try {
    const credential = loadDelegationCredential(delegationPath);
    return {
      maxSpendUsd: credential.credentialSubject.maxSpendUsd,
      allowedCategories: credential.credentialSubject.allowedCategories,
      purpose: credential.credentialSubject.purpose,
      approverEmail: credential.credentialSubject.approverEmail,
    };
  } catch {
    return null;
  }
}

function heading(title: string): void {
  console.log(`\n=== ${title} ===`);
}

function formatMoney(amount: number): string {
  return `$${amount.toFixed(2)}`;
}

function printCategoryOptions(): void {
  AVAILABLE_CATEGORIES.forEach((category, index) => {
    console.log(`  ${index + 1}. ${category}`);
  });
}

async function configurePolicy(
  rl: ReturnType<typeof createInterface>,
  current: DelegationPolicyConfig | null,
): Promise<DelegationPolicyConfig> {
  heading("Configure Delegation Policy");
  console.log(
    "Set the spending limits and categories the finance manager delegates to this agent.",
  );

  const base = current ?? DEFAULT_POLICY;

  const budgetRaw =
    (await rl.question(`Max spend USD [${base.maxSpendUsd}]: `)).trim() ||
    String(base.maxSpendUsd);
  const maxSpendUsd = Number(budgetRaw);
  if (!Number.isFinite(maxSpendUsd) || maxSpendUsd <= 0) {
    throw new Error("Max spend must be a positive number.");
  }

  console.log("\nAllowed categories (pick one or more):");
  printCategoryOptions();
  const categoryInput =
    (await rl.question(
      `Enter numbers or names [${base.allowedCategories.join(", ")}]: `,
    )).trim() || base.allowedCategories.join(" ");

  const allowedCategories = parseCategorySelection(categoryInput);
  if (allowedCategories.length === 0) {
    throw new Error("Select at least one allowed category.");
  }

  const purpose =
    (await rl.question(`Delegation purpose [${base.purpose}]: `)).trim() ||
    base.purpose;

  const approverEmail =
    (await rl.question(
      `Approver email [${base.approverEmail ?? "finance@acme.example"}]: `,
    )).trim() || base.approverEmail;

  const policy: DelegationPolicyConfig = {
    maxSpendUsd,
    allowedCategories,
    purpose,
    approverEmail: approverEmail || undefined,
  };

  const credential = writeDelegationCredential(delegationPath, policy);

  console.log("\nDelegation credential written:");
  console.log(`  Path: ${delegationPath}`);
  console.log(`  Issuer: ${credential.issuer}`);
  console.log(`  Agent: ${credential.credentialSubject.agentDid}`);
  console.log(formatPolicyConfig(policy));
  console.log("\nInitialize the agent [3] to apply this policy.");

  return policy;
}

async function showStatus(
  agent: ProcurementAgent | null,
  policyConfig: DelegationPolicyConfig | null,
): Promise<void> {
  heading("Setup Status");
  console.log(modeBanner());

  const report = runSetupChecks();
  console.log(formatSetupReport(report));

  heading("Configured Policy");
  if (policyConfig) {
    console.log(formatPolicyConfig(policyConfig));
    console.log(`Delegation file: ${delegationPath}`);
  } else {
    console.log("No policy configured yet. Use [2] Configure delegation policy.");
  }

  if (!agent) {
    console.log("\nAgent session: not initialized");
    console.log("Configure policy [2], then initialize the agent [3].");
    return;
  }

  heading("Active Session");
  console.log(describeIdentity(agent.identity));
  console.log("");
  console.log(delegationSummary(agent.delegation));
  console.log(`Remaining budget: ${formatMoney(agent.policy.remainingBudgetUsd)}`);
  console.log(
    `Delegation verification: ${agent.verification.verified} (${agent.verification.mode})`,
  );
}

async function initializeAgent(
  policyConfig: DelegationPolicyConfig | null,
): Promise<ProcurementAgent> {
  if (!policyConfig) {
    throw new Error("Configure delegation policy first [2].");
  }

  heading("Initializing Agent");
  const agent = await ProcurementAgent.create({ delegationPath });
  console.log("Agent ready.");
  console.log(describeIdentity(agent.identity));
  console.log(delegationSummary(agent.delegation));
  console.log(
    `Delegation verified: ${agent.verification.verified} (${agent.verification.mode})`,
  );
  for (const warning of agent.verification.warnings) {
    console.log(`  note: ${warning}`);
  }
  return agent;
}

function printQuotes(quotes: VendorQuote[]): void {
  quotes.forEach((quote, index) => {
    console.log(
      `${index + 1}. ${quote.vendorName}: ${quote.itemName} | ${formatMoney(quote.totalUsd)} | ${quote.category} | ${quote.deliveryDays}d`,
    );
  });
}

async function chooseQuote(
  rl: ReturnType<typeof createInterface>,
  quotes: VendorQuote[],
): Promise<VendorQuote | null> {
  if (quotes.length === 0) {
    console.log("No quotes available. Search the catalog first.");
    return null;
  }

  printQuotes(quotes);
  const answer = await rl.question("\nSelect quote number (or press Enter to cancel): ");
  const index = Number(answer.trim()) - 1;
  if (!Number.isInteger(index) || index < 0 || index >= quotes.length) {
    return null;
  }
  return quotes[index]!;
}

async function runMenu(
  rl: ReturnType<typeof createInterface>,
  agent: ProcurementAgent | null,
  policyConfig: DelegationPolicyConfig | null,
  lastSearch: VendorQuote[],
): Promise<{
  agent: ProcurementAgent | null;
  policyConfig: DelegationPolicyConfig | null;
  lastSearch: VendorQuote[];
  exit: boolean;
}> {
  console.log("\n----------------------------------------");
  console.log("BoundBuyer Procurement CLI");
  console.log("----------------------------------------");
  console.log("[1] Show status");
  console.log("[2] Configure delegation policy");
  console.log("[3] Initialize agent");
  console.log("[4] Search catalog");
  console.log("[5] Compare quotes");
  console.log("[6] Purchase selected quote");
  console.log("[7] Verify delegator profile (T3)");
  console.log("[8] Show audit trail");
  console.log("[9] Persist audit to disk");
  console.log("[10] Run scripted demo");
  console.log("[0] Exit");

  const choice = (await rl.question("\nSelect option: ")).trim();

  try {
    switch (choice) {
      case "1":
        await showStatus(agent, policyConfig);
        return { agent, policyConfig, lastSearch, exit: false };

      case "2": {
        const configured = await configurePolicy(rl, policyConfig);
        return { agent: null, policyConfig: configured, lastSearch, exit: false };
      }

      case "3":
        return {
          agent: await initializeAgent(policyConfig),
          policyConfig,
          lastSearch,
          exit: false,
        };

      case "4": {
        if (!agent) {
          console.log("Initialize the agent first [3].");
          return { agent, policyConfig, lastSearch, exit: false };
        }
        const query =
          (await rl.question("Search query: ")).trim() || "ergonomic chairs";
        const results = agent.search(query);
        console.log(`Found ${results.length} quote(s).`);
        printQuotes(results);
        return { agent, policyConfig, lastSearch: results, exit: false };
      }

      case "5": {
        if (!agent) {
          console.log("Initialize the agent first [3].");
          return { agent, policyConfig, lastSearch, exit: false };
        }
        if (lastSearch.length === 0) {
          console.log("Search the catalog first [4].");
          return { agent, policyConfig, lastSearch, exit: false };
        }
        const ranked = agent.compare(lastSearch);
        console.log("Ranked quotes:");
        printQuotes(ranked);
        return { agent, policyConfig, lastSearch: ranked, exit: false };
      }

      case "6": {
        if (!agent) {
          console.log("Initialize the agent first [3].");
          return { agent, policyConfig, lastSearch, exit: false };
        }
        const quote = await chooseQuote(rl, lastSearch);
        if (!quote) {
          return { agent, policyConfig, lastSearch, exit: false };
        }
        const notes =
          (await rl.question("Purchase notes (optional): ")).trim() ||
          "Interactive procurement request";
        const outcome = await agent.purchase(quote, notes);
        if (outcome.status === "completed") {
          console.log(
            `Approved: ${outcome.orderId} with ${outcome.quote.vendorName} (policy: ${outcome.policyResult.policySource})`,
          );
          console.log(
            `Remaining budget: ${formatMoney(outcome.policyResult.remainingBudgetUsd ?? 0)}`,
          );
        } else {
          console.log(`Denied: ${outcome.policyResult.reasons.join("; ")}`);
          console.log(`Policy source: ${outcome.policyResult.policySource}`);
        }
        return { agent, policyConfig, lastSearch, exit: false };
      }

      case "7": {
        if (!agent) {
          console.log("Initialize the agent first [3].");
          return { agent, policyConfig, lastSearch, exit: false };
        }
        await agent.verifyDelegatorProfile();
        const entry = agent.audit
          .getAll()
          .find((row) => row.action === "t3.profile_field_check");
        if (!entry) {
          console.log("Profile check did not produce an audit entry.");
          return { agent, policyConfig, lastSearch, exit: false };
        }
        if (entry.details.error) {
          console.log(`Profile check: ${entry.details.error}`);
        } else {
          console.log("Profile check succeeded.");
        }
        console.log(entry.details.guidance ?? "No guidance returned.");
        if (entry.details.fieldExistence) {
          console.log("Field existence:", entry.details.fieldExistence);
        }
        return { agent, policyConfig, lastSearch, exit: false };
      }

      case "8":
        if (!agent) {
          console.log("Initialize the agent first [3].");
          return { agent, policyConfig, lastSearch, exit: false };
        }
        heading("Audit Trail");
        console.log(agent.audit.toReport());
        return { agent, policyConfig, lastSearch, exit: false };

      case "9":
        if (!agent) {
          console.log("Initialize the agent first [3].");
          return { agent, policyConfig, lastSearch, exit: false };
        }
        console.log(`Audit persisted to: ${agent.audit.persist()}`);
        return { agent, policyConfig, lastSearch, exit: false };

      case "10": {
        const { runDemo } = await import("./cli.js");
        await runDemo();
        return { agent, policyConfig, lastSearch, exit: false };
      }

      case "0":
        return { agent, policyConfig, lastSearch, exit: true };

      default:
        console.log("Unknown option.");
        return { agent, policyConfig, lastSearch, exit: false };
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error(message);
    return { agent, policyConfig, lastSearch, exit: false };
  }
}

export async function runInteractiveCli(): Promise<void> {
  heading("BoundBuyer Interactive CLI");
  console.log(
    "Configure delegation policy first, then initialize the agent and work step by step.",
  );

  if (isLiveMode()) {
    const report = runSetupChecks();
    if (report.failed.length > 0) {
      console.log(formatSetupReport(report));
      console.log(
        "\nLive preflight failed. Fix setup before initializing the agent.",
      );
    }
  }

  const rl = createInterface({ input, output });
  let agent: ProcurementAgent | null = null;
  let policyConfig: DelegationPolicyConfig | null = loadExistingPolicy();
  if (policyConfig) {
    console.log("\nLoaded existing delegation policy from disk.");
    console.log(formatPolicyConfig(policyConfig));
    console.log("Use [2] to change it, or [3] to initialize the agent.");
  }
  let lastSearch: VendorQuote[] = [];

  try {
    while (true) {
      const state = await runMenu(rl, agent, policyConfig, lastSearch);
      agent = state.agent;
      policyConfig = state.policyConfig;
      lastSearch = state.lastSearch;
      if (state.exit) {
        break;
      }
    }
  } finally {
    rl.close();
  }
}

runInteractiveCli().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : String(error);
  console.error(`Interactive CLI failed: ${message}`);
  process.exit(1);
});
