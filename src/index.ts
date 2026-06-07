export { ProcurementAgent } from "./agent/procurement-agent.js";
export { PolicyEngine } from "./auth/policy-engine.js";
export {
  delegationSummary,
  isDelegationActive,
  loadDelegationCredential,
} from "./auth/delegation.js";
export { verifyDelegationCredential } from "./auth/vc-verifier.js";
export { AuditLog } from "./audit/audit-log.js";
export { compareQuotes, searchCatalog, toQuote } from "./catalog/mock-vendors.js";
export {
  describeIdentity,
  loadAgentIdentityFromEnv,
  loadAgentIdentityOrThrow,
  resolveAgentIdentity,
} from "./t3/identity.js";
export { T3PluginBridge } from "./t3/plugin-bridge.js";
export { getT3Mode, isLiveMode, isSandboxMode, modeBanner } from "./t3/mode.js";
export {
  assertLiveSetup,
  formatSetupReport,
  runSetupChecks,
} from "./t3/setup-validator.js";
export { PolicyEvaluator } from "./t3/policy-contract.js";
export { getTenantClient, ensureTenantClaimed } from "./t3/adk-client.js";
export type * from "./types.js";
export type { VerificationResult } from "./auth/vc-verifier.js";
export type { PolicyEvaluation, PolicySource } from "./t3/policy-contract.js";
