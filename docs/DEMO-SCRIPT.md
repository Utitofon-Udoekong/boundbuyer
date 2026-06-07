# Judge Demo Script — T3 Policy-Bound Procurement Agent

Use this document while recording your bounty submission video. Target length: **5–7 minutes**.

---

## Part 0 — Before You Record (30 minutes)

### A. One-time setup (already done if live demo works)

Confirm these completed successfully at least once:

```powershell
cd C:\Users\utito\Documents\projects\t3-procurement-agent
npm install
npm run setup:identity
npm run setup:pinata
npm run setup:register -- --agent-uri <your-pinata-gateway-url>
npm run contract:build
$env:T3_MODE="live"; npm run contract:publish
npm run setup:maps
```

### B. Reset immediately before recording (5 minutes)

Run this **every time** so the demo starts with a fresh $500 budget and clean state:

```powershell
cd C:\Users\utito\Documents\projects\t3-procurement-agent
npm run setup:delegation
npm run setup:check
```

Expected: `All required checks passed.`

Optional sanity check (should exit to prompt within ~60s):

```powershell
npm run demo:live
```

If that works, you're ready to record the real take.

### C. Verify `.env` essentials

| Variable | Expected |
|----------|----------|
| `T3_MODE` | `live` |
| `T3N_API_KEY` | set (claim-page key) |
| `T3N_API_URL` | `https://cn-api.sg.testnet.t3n.terminal3.io` |
| `HEDERA_ACCOUNT_ID` / `HEDERA_PRIVATE_KEY` | set |
| `AGENT_IDENTITY_CONFIG_PATH` | `output/identities/agent_identity.json` |
| `AGENT_DID` | your agent `did:t3n:...` |
| `USER_DID` | your user `did:t3n:...` |
| `DELEGATION_CREDENTIAL_PATH` | `data/live-delegation.json` |
| `T3_POLICY_CONTRACT_NAME` | `procurement-policy` |

### D. What to have open on screen

Arrange windows **before** you hit Record:

| # | Window | Purpose |
|---|--------|---------|
| 1 | **Terminal (PowerShell)** | Main demo — large font (16–18pt), dark theme |
| 2 | **VS Code / Cursor** | Tab 1: `README.md` (architecture). Tab 2: `data/live-delegation.json`. Tab 3: `src/agent/procurement-agent.ts` (optional) |
| 3 | **Browser** | Tab 1: Pinata gateway URL (your public agent card on IPFS). Tab 2: [Terminal 3 claim page](https://www.terminal3.io/claim-page) (optional) |
| 4 | **File Explorer** | Folder: `output/` (to open audit JSON after demo) |
| 5 | **This file** | `docs/DEMO-SCRIPT.md` — your teleprompter (off-screen or second monitor) |

**Hide:** `.env`, `.env.secret.pinata`, any terminal history with secrets.

### E. Recording settings

- Resolution: 1920×1080
- Record terminal + editor; face cam optional
- Close notifications (Focus Assist on Windows)
- Test microphone once

---

## Part 1 — Video Structure (timing)

| Segment | Time | What judges should take away |
|---------|------|------------------------------|
| 1. Problem & solution | 0:00–0:45 | Real SMB pain; agent is delegated, not autonomous |
| 2. Architecture | 0:45–1:30 | VC → verify → policy → audit; T3 identity + TEE |
| 3. Live setup proof | 1:30–2:00 | Preflight passes; real `did:t3n`, registered agent |
| 4. Live demo run | 2:00–4:30 | Approve in-policy; deny out-of-policy; audit trail |
| 5. Code + docs | 4:30–5:30 | Where logic lives; onboarding feedback for T3 |
| 6. Close | 5:30–6:00 | Bounty alignment + repo link |

---

## Part 2 — Full Script

### Segment 1 — Hook (0:00–0:45)

**SAY:**

> "Finance teams want AI agents to handle routine purchasing — but they can't safely give an agent full access to company money. Manual approval is slow; blanket agent access is risky and hard to audit.
>
> This project is a **policy-bound procurement agent** built for the Terminal 3 Agent Dev Kit bounty. The agent can search vendors and place orders **only inside limits a human explicitly delegates** — spending cap, allowed categories, and validity window — with every action tied to verifiable Terminal 3 identities."

**SHOW (optional):** `README.md` — first paragraph.

---

### Segment 2 — Architecture (0:45–1:30)

**SAY:**

> "The flow is deliberate and auditable.
>
> First, a **human delegator** issues a delegation credential authorizing a specific **agent DID** to buy on their behalf.
>
> Second, the agent **verifies** that credential before doing anything.
>
> Third, every purchase goes through a **policy engine** — locally or inside a T3N **TEE contract** we published as WebAssembly.
>
> Fourth, everything is written to an **audit log** — agent DID, user DID, policy decision, and remaining budget — without exposing raw payment data.
>
> Under the hood we integrated Terminal 3 end to end: Hedera T3N plugin for agent identity and registration, ADK for tenant and TEE contracts, and the VC SDK for verification."

**SHOW:** `README.md` architecture diagram, or say verbally:

```
User ──issues──▶ Delegation VC
                    │
                    ▼
          verifyDelegationCredential()
                    │
                    ▼
        ProcurementAgent ──▶ Policy (local | TEE)
                    │
                    └──▶ AuditLog → output/audit-*.json
```

**POINT (optional):** `contracts/procurement-policy/` — "Rust WASM policy contract for hardware-enforced limits."

---

### Segment 3 — Setup proof (1:30–2:00)

**DO:** In terminal (already ran `setup:delegation`; now run check live on camera):

```powershell
npm run setup:check
```

**SAY while output appears:**

> "Before the demo runs, a preflight check validates live wiring: delegation file, T3N API key, Hedera credentials, agent identity file, and that the agent is registered on T3N and Hedera ERC-8004.
>
> All green — we're on the live path, not sandbox fallbacks."

**SHOW (quick):** Browser tab with your Pinata IPFS agent card URL.

**SAY:**

> "The agent is publicly discoverable — here's the agent card we uploaded to IPFS and registered as our agent URI."

**SHOW (optional):** `output/identities/agent_identity.json` — point at `did_t3n`, `t3n_registration`, `hedera_registration` (do **not** scroll to `private_key`).

---

### Segment 4 — Live demo (2:00–4:30)

**DO:**

```powershell
npm run setup:delegation
npm run demo:live
```

**SAY before output:**

> "I'll reset delegation to a fresh five-hundred-dollar budget, then run the live demo."

---

#### Block A — Banner & identity

**When you see:** `LIVE — Terminal 3 + Hedera integration enabled`

**SAY:**

> "Live mode is on — Terminal 3 and Hedera integration active."

**When you see:** Agent Identity section with `Registered on T3N: yes`

**SAY:**

> "This is a real `did:t3n` agent identity — not a sandbox placeholder. It's registered on T3N with a public agent URI and on Hedera's ERC-8004 identity registry."

---

#### Block B — Delegation verification

**When you see:** `Verified: true (structural)` and VC warning

**SAY (important — honest framing):**

> "Delegation verification loaded my real user and agent DIDs, budget, categories, and expiry. Cryptographic VC proof uses structural validation here — full `did:t3n` signing in the VC SDK is a gap we documented in our onboarding notes. For the bounty, the policy and audit path still enforce the delegated limits before any purchase executes."

**SHOW (optional, quick):** `data/live-delegation.json` — issuer, `agentDid`, `maxSpendUsd`, `allowedCategories`.

---

#### Block C — Steps 1–2: Search & compare

**When you see:** vendor catalog and "Best value: Staples Business"

**SAY:**

> "The agent searches a mock vendor catalog, compares quotes, and picks the best value — same as a delegated buyer would before placing an order."

---

#### Block D — Step 3: Approved purchase

**When you see:** `Order placed: PO-...` with `(policy: local)` or `(policy: tee)`

**SAY:**

> "Office supplies within budget and category — **approved**. You see the order ID, vendor, and which policy engine evaluated it. If TEE KV write isn't fully bound, it falls back to local policy with the same rules — approve only when category and budget allow."

**If you see:** `[policy] TEE fallback to local engine` — add one line:

> "That's expected in our current T3N map binding; the purchase still respects delegation limits."

---

#### Block E — Step 4: Denied purchase

**When you see:** `Correctly denied: Category "travel" is outside allowed categories...`

**SAY:**

> "Now a conference travel package — wrong category and over budget. **Denied.** This is the core security story: the agent cannot exceed what the human delegated, even if it tries."

**If policy source shows `tee`:**

> "Denials can run inside the TEE contract — hardware-enforced policy on T3N."

---

#### Block F — Step 5: Profile check

**When you see:** `Profile check: AUTH_AGENT_CONTEXT_NOT_READY`

**SAY (brief, don't dwell):**

> "Step five is an optional Terminal 3 private profile check via the Hedera plugin — it verifies field existence without exposing values. Auth session setup is a separate T3N dashboard step; the procurement approve-deny flow doesn't depend on it."

---

#### Block G — Audit trail

**When you see:** Audit Trail + `Audit persisted to: output\audit-....json`

**SAY:**

> "Every step is auditable — initialization, delegation verified, catalog search, purchase evaluate with approve or deny, and the final persist to disk."

**DO:** Open the audit JSON in VS Code or File Explorer.

**SAY:**

> "Judges can inspect this file: agent DID, user DID, timestamps, policy decisions, and remaining budget — dispute resolution without leaking payment details."

**DO:** Confirm terminal returned to prompt (`EXIT_CODE=0` or new `PS>` line).

---

### Segment 5 — Code & documentation feedback (4:30–5:30)

**SHOW:** Quick tour (10 seconds each):

| File | One-line pitch |
|------|----------------|
| `src/agent/procurement-agent.ts` | Orchestration — verify, search, purchase, audit |
| `src/auth/vc-verifier.ts` | Delegation VC verification (live / structural) |
| `src/t3/policy-contract.ts` | Local vs TEE policy bridge |
| `contracts/procurement-policy/` | Rust WASM TEE contract |
| `docs/ONBOARDING-NOTES.md` | Documentation gaps we found integrating T3 |

**SAY:**

> "We also contributed onboarding feedback — where docs diverge between Hedera plugin, ADK, and VC SDK — to help the next builder."

---

### Segment 6 — Close (5:30–6:00)

**SAY:**

> "To summarize: a delegated procurement agent with verifiable Terminal 3 identity, machine-checkable authorization, policy enforcement local or in TEE, and a full audit trail.
>
> Repo link is in the submission. Thank you."

---

## Part 3 — Step-by-Step Demo Flow (cheat sheet)

```
1. npm run setup:delegation     ← fresh $500 budget
2. npm run setup:check          ← all [OK]
3. npm run demo:live            ← main demo
4. Open output/audit-*.json     ← prove auditability
```

**What the demo proves to judges:**

| Step | Proves |
|------|--------|
| setup:check | Live T3 + Hedera wiring |
| Agent identity | Real `did:t3n`, registered on T3N |
| Delegation | User authorized agent with limits |
| Step 3 approve | In-policy autonomy works |
| Step 4 deny | Out-of-policy blocked |
| Audit JSON | Accountability / bounty "agent stability" |

---

## Part 4 — Judge Q&A Prep

**Q: Why CLI, not a UI?**  
A: Scope prioritized live T3 integration — identity, registration, VC, TEE, audit. CLI makes the policy decisions visible line by line for judges. A UI would be presentation layer on the same `ProcurementAgent` API.

**Q: Is the delegation cryptographically verified?**  
A: Structural verification with real DIDs today; full `did:t3n` VC crypto is blocked by SDK proof-type support. Documented in `ONBOARDING-NOTES.md`. Policy still enforces limits before purchase.

**Q: What's live vs mocked?**  
A: **Live:** agent identity, T3N/Hedera registration, T3N tenant, TEE contract publish, policy evaluation (local + partial TEE). **Mocked:** vendor catalog (no real supplier APIs).

**Q: What did you build for Terminal 3 specifically?**  
A: Hedera T3N plugin bridge, ADK tenant client, published WASM policy contract, VC verification path, setup automation scripts, onboarding doc feedback.

**Q: How does this map to the bounty?**  
A: Real problem (delegated procurement), stable agent (verify → policy → audit on every action), creative T3 use (identity + delegation + TEE + PRIVATE_DATA_PROCESSING hook), doc feedback in `docs/ONBOARDING-NOTES.md`.

---

## Part 5 — If Something Goes Wrong On Camera

| Symptom | Recovery |
|---------|----------|
| setup:check fails | Stop; fix `.env`; do not record broken take |
| Purchase denied in Step 3 | Run `npm run setup:delegation` again (stale spend) |
| Demo hangs at end | Fixed — should exit; if not, Ctrl+C and mention audit file still written |
| `sandbox-proof-placeholder` error | Run `npm run setup:delegation` |
| Long TEE delay | Normal (~8s); keep talking through "policy evaluation on T3N" |

---

## Part 6 — Submission Checklist

- [ ] Video shows live demo end to end
- [ ] README explains problem and architecture
- [ ] Repo is public / submission link works
- [ ] No secrets in video (`.env`, private keys)
- [ ] Mention `docs/ONBOARDING-NOTES.md` for doc feedback criterion
- [ ] Optional: link to agent card on IPFS in README or submission form

---

*Last verified against live demo pipeline: `setup:delegation` → `setup:check` → `demo:live` → audit persist → clean exit.*
