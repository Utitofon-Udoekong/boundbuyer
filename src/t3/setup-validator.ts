import { existsSync, readFileSync } from "node:fs";
import { isLiveMode } from "./mode.js";

export interface SetupCheck {
  ok: boolean;
  label: string;
  detail?: string;
}

export interface SetupReport {
  passed: SetupCheck[];
  failed: SetupCheck[];
  warnings: SetupCheck[];
}

function pass(label: string, detail?: string): SetupCheck {
  return { ok: true, label, detail };
}

function fail(label: string, detail?: string): SetupCheck {
  return { ok: false, label, detail };
}

function warn(label: string, detail?: string): SetupCheck {
  return { ok: true, label, detail };
}

function isPlaceholder(value: string | undefined, markers: string[]): boolean {
  const trimmed = value?.trim();
  if (!trimmed) {
    return true;
  }
  return markers.some((marker) => trimmed === marker || trimmed.includes(marker));
}

export function runSetupChecks(): SetupReport {
  const passed: SetupCheck[] = [];
  const failed: SetupCheck[] = [];
  const warnings: SetupCheck[] = [];

  const delegationPath =
    process.env.DELEGATION_CREDENTIAL_PATH ?? "data/sample-delegation.json";

  if (existsSync(delegationPath)) {
    passed.push(pass("Delegation credential file exists", delegationPath));
    try {
      JSON.parse(readFileSync(delegationPath, "utf8"));
      passed.push(pass("Delegation credential is valid JSON"));
    } catch {
      failed.push(fail("Delegation credential is not valid JSON", delegationPath));
    }
  } else {
    failed.push(fail("Delegation credential file missing", delegationPath));
  }

  if (!isLiveMode()) {
    warnings.push(
      warn("Running in sandbox mode", "Set T3_MODE=live after completing setup"),
    );
    return { passed, failed, warnings };
  }

  if (isPlaceholder(process.env.T3N_API_KEY, ["your-"])) {
    failed.push(
      fail("T3N_API_KEY missing", "Claim at https://www.terminal3.io/claim-page"),
    );
  } else {
    passed.push(pass("T3N_API_KEY configured"));
  }

  if (
    isPlaceholder(process.env.HEDERA_ACCOUNT_ID, ["0.0.xxxxx"]) ||
    isPlaceholder(process.env.HEDERA_PRIVATE_KEY, ["0x..."])
  ) {
    failed.push(
      fail(
        "Hedera credentials missing",
        "Set HEDERA_ACCOUNT_ID and HEDERA_PRIVATE_KEY in .env",
      ),
    );
  } else {
    passed.push(pass("Hedera credentials configured"));
  }

  const identityPath = process.env.AGENT_IDENTITY_CONFIG_PATH;
  if (!identityPath || !existsSync(identityPath)) {
    failed.push(
      fail(
        "Agent identity file missing",
        "Run: npm run setup:identity",
      ),
    );
  } else {
    passed.push(pass("Agent identity file exists", identityPath));
    try {
      const identity = JSON.parse(readFileSync(identityPath, "utf8")) as {
        did_t3n?: string;
        t3n_registration?: { tx_hash?: string };
        hedera_registration?: { tx_hash?: string };
      };
      if (identity.t3n_registration?.tx_hash || identity.hedera_registration?.tx_hash) {
        passed.push(pass("Agent registered on T3N / Hedera"));
      } else {
        failed.push(
          fail(
            "Agent not registered",
            "Run: npm run setup:register -- --agent-uri <public-uri>",
          ),
        );
      }
    } catch {
      failed.push(fail("Agent identity file is not valid JSON", identityPath));
    }
  }

  return { passed, failed, warnings };
}

export function formatSetupReport(report: SetupReport): string {
  const lines: string[] = ["=== Live Setup Preflight ==="];

  for (const check of report.passed) {
    lines.push(`[OK] ${check.label}${check.detail ? ` — ${check.detail}` : ""}`);
  }
  for (const check of report.warnings) {
    lines.push(
      `[WARN] ${check.label}${check.detail ? ` — ${check.detail}` : ""}`,
    );
  }
  for (const check of report.failed) {
    lines.push(
      `[FAIL] ${check.label}${check.detail ? ` — ${check.detail}` : ""}`,
    );
  }

  lines.push(
    report.failed.length === 0
      ? "\nAll required checks passed."
      : `\n${report.failed.length} check(s) failed.`,
  );

  return lines.join("\n");
}

export function assertLiveSetup(): void {
  if (!isLiveMode()) {
    return;
  }

  const report = runSetupChecks();
  if (report.failed.length > 0) {
    throw new Error(formatSetupReport(report));
  }
}
