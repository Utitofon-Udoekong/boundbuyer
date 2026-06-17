# Golden Path Quickstart — Delegated Agent with Policy

This document is a **reference example** of what Terminal 3's golden-path quickstart could look like for builders who want:

> *An agent that acts on a human's behalf, within explicit spending/category limits, with verifiable identity and auditable decisions.*

BoundBuyer implements this path end-to-end. Use it as a template for T3 docs or as a 2-minute demo for reviewers.

---

## Choose your path

| Goal | Path | Time | Credentials |
|------|------|------|-------------|
| See the flow locally | **Sandbox** | ~2 min | None |
| Present live integration | **Live** | ~30 min one-time setup | Claim page + Hedera + Pinata |
| Interactive demo (team/judges) | **Interactive CLI** | ~5 min | Same as live |

```bash
# Sandbox — no API keys
npm install
npm run golden-path

# Live — after one-time setup (see below)
npm run golden-path:live

# Interactive — configure policy, then step through actions
pnpm dev
```

---

## Decision tree — which T3 stack?

```
Do you need an agent to act on a user's behalf with enforceable limits?
│
├─ YES → Delegated agent (this guide)
│   │
│   ├─ Agent identity + registration?
│   │   → Hedera T3N plugin + claim page
│   │   → npm run setup:identity / setup:register
│   │
│   ├─ Human authorization (who may act, how much)?
│   │   → VC SDK + delegation credential
│   │   → data/live-delegation.json (or interactive [2])
│   │
│   ├─ Enforce rules before action?
│   │   → ADK TenantClient + TEE WASM contract
│   │   → npm run contract:build && contract:publish
│   │
│   └─ Privacy-preserving user checks?
│       → T3N user profile field existence (no values)
│       → verifyDelegatorProfile() in agent
│
└─ NO → See other T3 paths (identity-only, profile-only, MCP tools)
```

---

## Sandbox golden path (~2 minutes)

**Story:** Human delegates $500 for office-supplies + software. Agent approves chairs, denies travel.

```bash
npm install
npm run golden-path
```

What runs:

1. Load sample delegation VC (`data/sample-delegation.json`)
2. Verify delegation (structural)
3. Search mock vendor catalog
4. Approve in-policy purchase (~$175 chairs)
5. Deny out-of-policy travel ($3,200)
6. Write audit trail to `output/audit-*.json`

**No** Hedera, **no** claim page, **no** Rust required.

---

## Live golden path (one-time setup)

### Prerequisites

| Item | Where |
|------|--------|
| `T3N_API_KEY` | [terminal3.io/claim-page](https://www.terminal3.io/claim-page) |
| Hedera testnet + HBAR | [portal.hedera.com](https://portal.hedera.com) |
| Pinata JWT | [pinata.cloud](https://pinata.cloud) |

### Step 0 — Environment

```bash
cp .env.example .env
cp .env.secret.pinata.example .env.secret.pinata
# Fill T3N_API_KEY, HEDERA_*, Pinata vars
# Set T3_MODE=live
```

### Step 1 — Identity (`did:t3n`)

```bash
npm run setup:identity
```

→ `output/identities/agent_identity.json`  
→ Update `.env`: `AGENT_DID`, `AGENT_IDENTITY_CONFIG_PATH`

### Step 2 — Public agent card

```bash
npm run setup:pinata
```

→ Copy Pinata gateway URL

### Step 3 — Register on T3N + Hedera

```bash
npm run setup:register -- --agent-uri <pinata-gateway-url>
```

### Step 4 — Delegation credential

```bash
npm run setup:delegation
# Or configure interactively: pnpm dev → [2] Configure delegation policy
```

→ `data/live-delegation.json` with user DID, agent DID, budget, categories

### Step 5 — TEE policy (optional but recommended for demo)

```bash
rustup target add wasm32-wasip2
npm run contract:build
npm run contract:publish
# Set T3_POLICY_CONTRACT_NAME=procurement-policy in .env
```

### Step 6 — Preflight + demo

```bash
npm run setup:check
npm run golden-path:live
```

Expected:

- `Registered on T3N: yes`
- In-policy purchase → `policy: tee` (or `local` if contract skipped)
- Travel purchase → **denied**
- Audit → `output/audit-*.json`

Full details: [SETUP.md](./SETUP.md)

---

## Demo script for reviewers (3 minutes)

Use this when T3 asks to **show the golden path**:

| Beat | Command / action | Say |
|------|------------------|-----|
| 1 | `npm run setup:check` | "Preflight confirms identity, Hedera, delegation, registration." |
| 2 | `pnpm dev` → **[2]** configure policy | "Finance manager delegates budget and categories — not a blanket API key." |
| 3 | **[3]** initialize agent | "Agent loads identity and verifies delegation before any purchase." |
| 4 | **[4–6]** search → compare → buy chairs | "In-policy — approved, policy engine shows `tee` or `local`." |
| 5 | Search travel → purchase | "Out of category and over budget — denied." |
| 6 | **[9]** persist audit / open JSON | "Every step auditable: agent DID, user DID, decision, remaining budget." |

**One-liner:**

> *"Golden path = claim identity → register agent → issue delegation → enforce policy → audit — sandbox in 2 minutes, live on testnet in six steps."*

---

## Stack map (what each piece does)

| T3 component | BoundBuyer file | Responsibility |
|--------------|-----------------|----------------|
| Claim page / `T3N_API_KEY` | `.env` | User + tenant auth |
| Hedera T3N plugin | `setup:identity`, `setup:register` | Agent `did:t3n`, ERC-8004 registration |
| VC SDK | `src/auth/vc-verifier.ts` | Verify delegation credential |
| ADK `@terminal3/t3n-sdk` | `src/t3/adk-client.ts` | Tenant client, contract execute |
| TEE WASM contract | `contracts/procurement-policy/` | `evaluate-purchase` in enclave |
| Audit | `src/audit/audit-log.ts` | Dispute resolution without PII |

---

## What we'd ask T3 to publish (doc feedback)

This repo is the **worked example**; official docs could add:

1. **One page** with the decision tree above (plugin vs ADK vs VC SDK)
2. **`t3n-sdk doctor`** — API key, WASM, Rust target, tenant claim, identity file
3. **Single delegation format guide** — W3C JSON VC ↔ ADK credential
4. **`npm create t3-agent`** or template repo cloning this golden path

See also: [ONBOARDING-NOTES.md](./ONBOARDING-NOTES.md)

---

## Troubleshooting (golden path blockers)

| Symptom | Fix |
|---------|-----|
| `session.core.wasm` missing | `Remove-Item node_modules; npm cache clean --force; npm install` |
| `hedera-agent-kit` import error | Pin `hedera-agent-kit@3.4.0`, clean reinstall |
| TEE falls back to local | OK for demo; ensure `T3_POLICY_CONTRACT_NAME` + `contract:publish` |
| Profile check `PROFILE_NOT_FOUND` | User hasn't completed T3N profile — optional step |
| Agent DID mismatch | Re-run `setup:delegation` after `setup:identity` |
