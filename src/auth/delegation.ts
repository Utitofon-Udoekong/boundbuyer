import { readFileSync } from "node:fs";
import { z } from "zod";
import type { DelegationCredential } from "../types.js";

const purchaseCategorySchema = z.enum([
  "office-supplies",
  "software",
  "hardware",
  "services",
  "travel",
]);

const delegationSchema = z.object({
  id: z.string(),
  type: z.array(z.string()),
  issuer: z.string(),
  issuanceDate: z.string(),
  expirationDate: z.string(),
  credentialSubject: z.object({
    id: z.string(),
    agentDid: z.string(),
    maxSpendUsd: z.number().positive(),
    allowedCategories: z.array(purchaseCategorySchema).min(1),
    approverEmail: z.string().email().optional(),
    purpose: z.string(),
  }),
  proof: z
    .object({
      type: z.string(),
      created: z.string(),
      proofPurpose: z.string(),
      verificationMethod: z.string(),
      jws: z.string().optional(),
    })
    .optional(),
});

export function loadDelegationCredential(path: string): DelegationCredential {
  const raw = JSON.parse(readFileSync(path, "utf8")) as unknown;
  const parsed = delegationSchema.parse(raw);
  return {
    ...parsed,
    type: ["VerifiableCredential", "ProcurementDelegation"],
  };
}

export function isDelegationActive(
  credential: DelegationCredential,
  now = new Date(),
): boolean {
  const issued = new Date(credential.issuanceDate);
  const expires = new Date(credential.expirationDate);
  return now >= issued && now <= expires;
}

export function delegationSummary(credential: DelegationCredential): string {
  const { credentialSubject: subject } = credential;
  return [
    `Issuer: ${credential.issuer}`,
    `Agent: ${subject.agentDid}`,
    `Budget: $${subject.maxSpendUsd.toFixed(2)}`,
    `Categories: ${subject.allowedCategories.join(", ")}`,
    `Valid until: ${credential.expirationDate}`,
    `Purpose: ${subject.purpose}`,
  ].join("\n");
}
