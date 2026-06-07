# Onboarding Notes (Bounty Doc Track)

Documentation gaps and friction points discovered while integrating live T3.

## 1. Multiple integration paths without a decision tree

**Gap:** Docs describe Hedera plugin, T3 ADK (`@terminal3/t3n-sdk`), VC SDK, and MCP separately.

**Suggestion:** Add an "Agent Auth quickstart" page that maps use case → recommended stack:
- Agent identity + private field checks → Hedera T3N plugin
- TEE-enforced policy + tenant data → T3 ADK
- VC issuance/verification → VC SDK packages

## 2. Self-serve vs invite-only unclear

**Gap:** Some capabilities reference `enterprise@terminal3.io` while Hedera plugin and claim page are self-serve.

**Suggestion:** Table at top of developer docs: path | self-serve? | prerequisites.

## 3. Identity file shape not documented for app integrators

**Gap:** `create-identity` writes JSON with `did_t3n`, `t3n_registration`, `hedera_registration` but README examples use simplified `registration.registeredAt`.

**Suggestion:** Document the full identity JSON schema with field descriptions.

## 4. PRIVATE_DATA_PROCESSING prerequisites scattered

**Gap:** Requires registered agent, Hedera operator, T3N auth session, and valid user DID — spread across plugin README and T3N docs.

**Suggestion:** Single checklist page: "Before calling PRIVATE_DATA_PROCESSING".

## 5. ADK contract walkthrough assumes Rust toolchain

**Gap:** Walkthrough references `wasm32-wasip2` but doesn't validate toolchain in a preflight command.

**Suggestion:** `t3n-sdk doctor` or similar that checks Node, Rust target, API key, and tenant claim status.

## 6. Delegation VC formats differ

**Gap:** Sample JSON uses `issuanceDate`/`jws` while `@terminal3/vc_core` expects `validFrom`/`proofValue`. ADK SDK has separate binary delegation credential format.

**Suggestion:** Document mapping between W3C JSON VC, T3 Smart VC, and ADK delegation credentials.

## 7. Windows developer experience

**Gap:** File permission notes in plugin (mode 600) warn about Windows; Pinata env split across `.env` and `.env.secret.pinata`.

**Suggestion:** Windows-specific setup section in prerequisites doc.
