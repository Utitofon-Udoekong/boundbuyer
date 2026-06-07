import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { randomUUID } from "node:crypto";
import type { AuditEntry, PolicyResult } from "../types.js";

export class AuditLog {
  private readonly entries: AuditEntry[] = [];
  private readonly outputDir: string;

  constructor(outputDir = process.env.AUDIT_OUTPUT_DIR ?? "output") {
    this.outputDir = outputDir;
  }

  record(
    agentDid: string,
    userDid: string,
    action: string,
    details: Record<string, unknown>,
    policyResult?: PolicyResult,
  ): AuditEntry {
    const entry: AuditEntry = {
      id: randomUUID(),
      timestamp: new Date().toISOString(),
      agentDid,
      userDid,
      action,
      details,
      policyResult,
    };
    this.entries.push(entry);
    return entry;
  }

  getAll(): readonly AuditEntry[] {
    return [...this.entries];
  }

  toReport(): string {
    if (this.entries.length === 0) {
      return "No audit entries recorded.";
    }

    return this.entries
      .map((entry, index) => {
        const policy = entry.policyResult
          ? ` | policy=${entry.policyResult.decision}`
          : "";
        return [
          `${index + 1}. [${entry.timestamp}] ${entry.action}${policy}`,
          `   agent=${entry.agentDid}`,
          `   user=${entry.userDid}`,
          `   details=${JSON.stringify(entry.details)}`,
        ].join("\n");
      })
      .join("\n\n");
  }

  persist(runId = Date.now()): string {
    mkdirSync(this.outputDir, { recursive: true });
    const path = join(this.outputDir, `audit-${runId}.json`);
    writeFileSync(
      path,
      JSON.stringify(
        {
          runId,
          persistedAt: new Date().toISOString(),
          entries: this.entries,
        },
        null,
        2,
      ),
      "utf8",
    );
    return path;
  }
}
