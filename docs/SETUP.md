# Live T3 Setup Guide

Step-by-step onboarding for live Terminal 3 + Hedera integration.

## Prerequisites

1. **T3N developer key** — [terminal3.io/claim-page](https://www.terminal3.io/claim-page)
2. **Hedera testnet account** — [portal.hedera.com](https://portal.hedera.com) + faucet HBAR
3. **Pinata account** — [pinata.cloud](https://pinata.cloud) for agent card hosting
4. **Rust + WASM** (for TEE contract) — `rustup target add wasm32-wasip2`

## Environment

```bash
cp .env.example .env
cp .env.secret.pinata.example .env.secret.pinata
```

Fill in:

| Variable | Source |
|----------|--------|
| `T3N_API_KEY` | Claim page (shown once) |
| `HEDERA_ACCOUNT_ID` | Hedera portal |
| `HEDERA_PRIVATE_KEY` | Hedera portal (`0x...` ECDSA) |
| Pinata vars | Pinata dashboard |

## Step 1 — Agent identity

```bash
npm run setup:identity
```

Creates `output/identities/agent_identity.json` with your `did:t3n`.

Update `.env`:

- `AGENT_DID` → `did_t3n` from identity file
- `AGENT_IDENTITY_CONFIG_PATH` → path to identity file

## Step 2 — Host agent card

```bash
npm run setup:pinata
```

Copy the printed gateway URL — this is your public `agentURI`.

## Step 3 — Register agent

```bash
npm run setup:register -- --agent-uri <public-agent-uri>
```

Registration metadata is written back to the identity file.

## Step 4 — Delegation credential

Copy `data/live-delegation.template.json` → `data/live-delegation.json` and replace:

- `REPLACE_WITH_USER_DID` → your claim-page `did:t3n`
- `REPLACE_WITH_AGENT_DID_FROM_IDENTITY_FILE` → agent `did_t3n`
- `REPLACE_WITH_SIGNED_PROOF` → cryptographically signed VC proof

Set `DELEGATION_CREDENTIAL_PATH=data/live-delegation.json`.

## Step 5 — Preflight

```bash
npm run setup:check
```

With `T3_MODE=live`, all checks must pass.

## Step 6 — Run live demo

```bash
npm run demo:live
```

Expected:

- `Registered on T3N: yes`
- Delegation verified (live or structural fallback)
- In-policy purchase approved
- Travel purchase denied
- Audit written to `output/audit-*.json`

## Optional — TEE policy contract

```bash
npm run contract:build
npm run contract:publish
```

Set `T3_POLICY_CONTRACT_NAME=procurement-policy` in `.env`.

Policy evaluation then runs inside T3N TEE with KV-backed spend tracking.

## Troubleshooting

| Error | Fix |
|-------|-----|
| `AGENT_IDENTITY_CONFIG_PATH is required` | Run `setup:identity` |
| `Agent not registered` | Run `setup:register` with valid public URI |
| `Hedera credentials missing` | Fund testnet account, set `.env` |
| `sandbox-proof-placeholder` in live mode | Use signed VC in `data/live-delegation.json` |
| `PRIVATE_DATA_PROCESSING` auth error | Ensure agent registered + valid user DID |
| WASM not found | Install Rust, run `contract:build` |

See [ONBOARDING-NOTES.md](./ONBOARDING-NOTES.md) for documentation gaps found during setup.
