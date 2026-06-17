import "dotenv/config";
import {
  DEFAULT_POLICY,
  formatPolicyConfig,
  writeDelegationCredential,
} from "../auth/delegation-builder.js";

const DEFAULT_OUTPUT = "data/live-delegation.json";

function parseArg(flag: string): string | undefined {
  const index = process.argv.indexOf(flag);
  if (index === -1 || index + 1 >= process.argv.length) {
    return undefined;
  }
  return process.argv[index + 1];
}

function main(): void {
  const outputPath = parseArg("--output") ?? DEFAULT_OUTPUT;
  const maxSpendRaw = parseArg("--max-spend");
  const maxSpendUsd = maxSpendRaw ? Number(maxSpendRaw) : DEFAULT_POLICY.maxSpendUsd;

  if (!Number.isFinite(maxSpendUsd) || maxSpendUsd <= 0) {
    throw new Error("--max-spend must be a positive number.");
  }

  const credential = writeDelegationCredential(outputPath, {
    ...DEFAULT_POLICY,
    maxSpendUsd,
  });

  console.log("=== Delegation credential created ===");
  console.log(`Output: ${outputPath}`);
  console.log(`User (issuer): ${credential.issuer}`);
  console.log(`Agent: ${credential.credentialSubject.agentDid}`);
  console.log(formatPolicyConfig({
    maxSpendUsd: credential.credentialSubject.maxSpendUsd,
    allowedCategories: credential.credentialSubject.allowedCategories,
    purpose: credential.credentialSubject.purpose,
    approverEmail: credential.credentialSubject.approverEmail,
  }));
  console.log("");
  console.log("Proof uses a demo marker (not a cryptographic signature).");
  console.log("Live mode accepts this via structural verification fallback.");
  console.log("Set VC_VERIFY_STRICT=true only when using a real signed VC.");
  console.log("");
  console.log("Add to .env if not already set:");
  console.log(`USER_DID=${credential.issuer}`);
  console.log(`AGENT_DID=${credential.credentialSubject.agentDid}`);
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
