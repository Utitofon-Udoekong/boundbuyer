# T3 Policy-Bound Procurement Agent

A **delegated procurement agent** built for the [Terminal 3 Agent Dev Kit Bounty](https://www.terminal3.io/claim-page). The agent researches vendors, compares quotes, and places orders **only within spending limits, categories, and time windows** that a human explicitly authorizes via a delegation credential.

## Problem

SMB finance teams want AI agents to handle routine purchasing, but cannot safely grant blanket access to company accounts. Manual approval is slow; full agent autonomy is risky and unauditable.

This agent acts as a **delegated buyer**: autonomous within policy, with every action tied to verifiable agent and user identities.

## Why verifiable identity (Terminal 3)

- **Agent identity** (`did:t3n`) — every action is attributable to a specific agent
- **Delegation credentials** — machine-checkable authorization, not just API keys
- **Policy enforcement** — purchases evaluated before execution (local or TEE)
- **Audit trail** — dispute resolution without exposing raw payment data
- **T3 plugin bridge** — `PRIVATE_DATA_PROCESSING` for profile field checks without revealing values
- **ADK integration** — optional TEE contract for hardware-enforced policy

## Architecture

```
User (Holder) ──issues──▶ Delegation VC
                              │
                              ▼
                    verifyDelegationCredential()
                              │
                              ▼
              ProcurementAgent ──▶ PolicyEvaluator
                     │              (local | TEE)
                     ├──▶ T3PluginBridge (PRIVATE_DATA_PROCESSING)
                     └──▶ AuditLog → output/audit-*.json
```

## Quick start (sandbox demo)

```bash
npm install
npm run demo
```

Or the **golden path** quickstart (same flow, labeled for reviewers):

```bash
npm install
npm run golden-path
```

See [docs/GOLDEN-PATH.md](docs/GOLDEN-PATH.md) for the full delegated-agent quickstart (sandbox + live + demo script for T3).

Runs without Hedera credentials:

1. Loads sample delegation VC ($500, office-supplies + software)
2. Searches and compares vendor quotes
3. Places an in-policy purchase
4. Blocks an out-of-policy travel purchase
5. Persists audit trail to `output/`

## Live integration

Full setup guide: [docs/SETUP.md](docs/SETUP.md)

```bash
cp .env.example .env
# Fill T3N_API_KEY, Hedera credentials, claim-page DIDs

npm run setup:identity
npm run setup:pinata
npm run setup:register -- --agent-uri <public-uri>

npm run setup:check      # preflight (T3_MODE=live)
npm run demo:live        # live demo
```

Optional TEE policy contract:

```bash
npm run contract:build
npm run contract:publish
```

## Environment variables

| Variable | Required (live) | Purpose |
|----------|-----------------|---------|
| `T3_MODE` | No | `sandbox` (default) or `live` |
| `T3N_API_KEY` | Yes | ADK auth from claim page |
| `HEDERA_ACCOUNT_ID` | Yes | Agent registration signing |
| `HEDERA_PRIVATE_KEY` | Yes | Agent registration signing |
| `AGENT_IDENTITY_CONFIG_PATH` | Yes | Identity JSON from `setup:identity` |
| `DELEGATION_CREDENTIAL_PATH` | No | Path to delegation VC |
| `T3_POLICY_CONTRACT_NAME` | No | TEE contract tail (optional) |

## Project structure

```
src/
  agent/procurement-agent.ts   # Orchestration + async factory
  auth/delegation.ts           # VC loading
  auth/vc-verifier.ts          # Cryptographic VC verification
  auth/policy-engine.ts        # Local policy engine
  audit/audit-log.ts           # Audit + persistence
  t3/identity.ts               # Agent DID loader
  t3/plugin-bridge.ts          # Hedera T3N plugin bridge
  t3/adk-client.ts             # T3 ADK tenant client
  t3/policy-contract.ts        # TEE/local policy evaluator
  t3/setup-validator.ts        # Live preflight checks
  cli.ts                       # Demo CLI
contracts/procurement-policy/  # Rust TEE policy contract
docs/SETUP.md                  # Live onboarding guide
data/
  sample-delegation.json       # Sandbox delegation VC
  live-delegation.template.json
```

## Scripts

| Command | Description |
|---------|-------------|
| `npm run demo` | Sandbox demo |
| `npm run demo:live` | Live demo (`T3_MODE=live`) |
| `npm run golden-path` | Golden path quickstart (sandbox) |
| `npm run golden-path:live` | Golden path quickstart (live + preflight) |
| `npm run setup:check` | Preflight validation |
| `npm run setup:identity` | Create agent identity |
| `npm run setup:pinata` | Upload agent card |
| `npm run setup:register` | Register on T3N + ERC-8004 |
| `npm run contract:build` | Build TEE WASM contract |
| `npm run contract:publish` | Publish contract to T3N |
| `npm test` | Run unit tests |
| `npm run typecheck` | TypeScript check |

## Bounty alignment

| Criterion | How this project addresses it |
|-----------|-------------------------------|
| Problem size | Real SMB procurement + security tradeoff |
| Agent stability | VC verification, policy engine, audit on every step, preflight checks |
| Creative solution | Delegation VC + TEE policy + PRIVATE_DATA_PROCESSING |
| Doc feedback | [docs/ONBOARDING-NOTES.md](docs/ONBOARDING-NOTES.md) |

## License

MIT
