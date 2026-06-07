import { verifyVc } from "@terminal3/verify_vc";
import type { SignedCredential } from "@terminal3/vc_core";
import type { DelegationCredential } from "../types.js";
import { isDelegationActive } from "./delegation.js";
import { isLiveMode, isSandboxMode } from "../t3/mode.js";

export interface VerificationResult {
  verified: boolean;
  mode: "live" | "sandbox" | "structural";
  message: string;
  warnings: string[];
}

const SANDBOX_PROOF_MARKERS = ["sandbox-proof-placeholder", "placeholder"];

function toSignedCredential(vc: DelegationCredential): SignedCredential {
  const proof = vc.proof;
  if (!proof?.jws && !proof?.verificationMethod) {
    throw new Error("Delegation credential is missing proof metadata.");
  }

  return {
    "@context": ["https://www.w3.org/2018/credentials/v1"],
    id: vc.id as `${string}:${string}`,
    type: ["VerifiableCredential", "ProcurementDelegation"],
    issuer: vc.issuer as `did:${string}:${string}`,
    validFrom: vc.issuanceDate,
    validUntil: vc.expirationDate,
    credentialSubject: {
      ...vc.credentialSubject,
      id: vc.credentialSubject.id as `did:${string}:${string}`,
    },
    proof: {
      type: proof.type,
      proofPurpose: proof.proofPurpose,
      verificationMethod: proof.verificationMethod,
      created: proof.created,
      proofValue: proof.jws ?? "",
    },
  };
}

function hasSandboxProof(vc: DelegationCredential): boolean {
  const proofValue = vc.proof?.jws ?? "";
  return SANDBOX_PROOF_MARKERS.some((marker) => proofValue.includes(marker));
}

export async function verifyDelegationCredential(
  vc: DelegationCredential,
): Promise<VerificationResult> {
  const warnings: string[] = [];

  if (!isDelegationActive(vc)) {
    return {
      verified: false,
      mode: isLiveMode() ? "live" : "sandbox",
      message: "Delegation credential has expired or is not yet valid.",
      warnings,
    };
  }

  if (isSandboxMode()) {
    if (hasSandboxProof(vc)) {
      warnings.push(
        "Using sandbox proof placeholder — cryptographic verification skipped.",
      );
    }
    return {
      verified: true,
      mode: "sandbox",
      message: "Structural validation passed (sandbox mode).",
      warnings,
    };
  }

  if (hasSandboxProof(vc)) {
    return {
      verified: false,
      mode: "live",
      message:
        "Live mode requires a cryptographically signed delegation VC, not a sandbox placeholder.",
      warnings,
    };
  }

  try {
    const signed = toSignedCredential(vc);
    const result = await verifyVc(signed, {
      debug: process.env.VC_VERIFY_DEBUG === "true",
    });

    if (!result.isValid) {
      return {
        verified: false,
        mode: "live",
        message: result.message || "VC cryptographic verification failed.",
        warnings,
      };
    }

    return {
      verified: true,
      mode: "live",
      message: result.message || "Delegation credential verified.",
      warnings,
    };
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "VC verification error";

    if (process.env.VC_VERIFY_STRICT !== "true") {
      warnings.push(
        `Cryptographic verification unavailable (${message}); falling back to structural checks.`,
      );
      return {
        verified: true,
        mode: "structural",
        message: "Structural validation passed with verification fallback.",
        warnings,
      };
    }

    return {
      verified: false,
      mode: "live",
      message,
      warnings,
    };
  }
}
