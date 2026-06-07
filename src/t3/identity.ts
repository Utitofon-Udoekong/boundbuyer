import { existsSync, readFileSync } from "node:fs";
import type { AgentIdentity } from "../types.js";
import { isLiveMode } from "./mode.js";

interface IdentityFile {
  did?: string;
  agentDid?: string;
  did_t3n?: string;
  agent_card_gateway_url?: string;
  t3n_registration?: {
    agent_uri?: string;
    runtime_agent_uri?: string;
    tx_hash?: string;
  };
  hedera_registration?: {
    tx_hash?: string;
    agent_id?: string;
    token_uri?: string;
  };
  registration?: {
    registeredAt?: string;
    agentUri?: string;
  };
}

function parseIdentityFile(raw: IdentityFile): AgentIdentity {
  const did =
    raw.did_t3n ?? raw.did ?? raw.agentDid ?? process.env.AGENT_DID ?? "";
  const registered = Boolean(
    raw.t3n_registration?.tx_hash ??
      raw.hedera_registration?.tx_hash ??
      raw.registration?.registeredAt,
  );
  const agentUri =
    raw.t3n_registration?.runtime_agent_uri ??
    raw.t3n_registration?.agent_uri ??
    raw.registration?.agentUri ??
    raw.agent_card_gateway_url;

  return {
    did,
    name: registered ? "T3 Procurement Agent" : "T3 Procurement Agent (sandbox)",
    registered,
    agentUri,
  };
}

export function loadAgentIdentityFromEnv(): AgentIdentity {
  const sandboxDid =
    process.env.AGENT_DID ?? "did:t3n:sandbox:procurement-agent-001";
  const configPath = process.env.AGENT_IDENTITY_CONFIG_PATH;

  if (!configPath || !existsSync(configPath)) {
    return {
      did: sandboxDid,
      name: "T3 Procurement Agent (sandbox)",
      registered: false,
    };
  }

  const identity = JSON.parse(
    readFileSync(configPath, "utf8"),
  ) as IdentityFile;
  const parsed = parseIdentityFile(identity);

  if (!parsed.did) {
    return {
      did: sandboxDid,
      name: "T3 Procurement Agent (sandbox)",
      registered: false,
    };
  }

  return parsed;
}

export function loadAgentIdentityOrThrow(): AgentIdentity {
  const configPath = process.env.AGENT_IDENTITY_CONFIG_PATH;

  if (!configPath) {
    throw new Error(
      "AGENT_IDENTITY_CONFIG_PATH is required in live mode. Run npm run setup:identity first.",
    );
  }

  if (!existsSync(configPath)) {
    throw new Error(
      `Agent identity file not found at ${configPath}. Run: npm run setup:identity`,
    );
  }

  const identity = loadAgentIdentityFromEnv();

  if (!identity.did.startsWith("did:t3n:")) {
    throw new Error(`Invalid agent DID in identity file: ${identity.did}`);
  }

  if (!identity.registered) {
    throw new Error(
      "Agent is not registered on T3N. Run: npm run setup:register",
    );
  }

  return identity;
}

export function resolveAgentIdentity(): AgentIdentity {
  return isLiveMode()
    ? loadAgentIdentityOrThrow()
    : loadAgentIdentityFromEnv();
}

export function describeIdentity(identity: AgentIdentity): string {
  const lines = [
    `DID: ${identity.did}`,
    `Name: ${identity.name}`,
    `Registered on T3N: ${identity.registered ? "yes" : "no (sandbox mode)"}`,
  ];

  if (identity.agentUri) {
    lines.push(`Agent URI: ${identity.agentUri}`);
  }

  return lines.join("\n");
}
