import { readFileSync, existsSync } from "node:fs";
import {
  T3nClient,
  createEthAuthInput,
  eth_get_address,
  loadWasmComponent,
  metamask_sign,
} from "@terminal3/t3n-sdk";

interface IdentityFile {
  did_t3n: string;
  private_key: string;
}

let cachedAgentClient: T3nClient | null = null;
let cachedUserClient: T3nClient | null = null;

async function createAuthenticatedClient(
  privateKey: string,
  baseUrl: string,
): Promise<T3nClient> {
  const address = eth_get_address(privateKey);
  const wasmComponent = await loadWasmComponent();
  const client = new T3nClient({
    baseUrl,
    wasmComponent,
    handlers: {
      EthSign: metamask_sign(address, undefined, privateKey),
    },
  });

  await client.handshake();
  await client.authenticate(createEthAuthInput(address));
  return client;
}

function baseUrl(): string {
  return (
    process.env.T3N_API_URL?.trim() ||
    "https://cn-api.sg.testnet.t3n.terminal3.io"
  );
}

function loadAgentIdentity(): IdentityFile {
  const path = process.env.AGENT_IDENTITY_CONFIG_PATH?.trim();
  if (!path || !existsSync(path)) {
    throw new Error("AGENT_IDENTITY_CONFIG_PATH is missing or invalid.");
  }

  const raw = JSON.parse(readFileSync(path, "utf8")) as IdentityFile;
  if (!raw.private_key) {
    throw new Error("Agent identity file is missing private_key.");
  }

  return raw;
}

function userPrivateKey(): string {
  const apiKey = process.env.T3N_API_KEY?.trim();
  if (!apiKey) {
    throw new Error("T3N_API_KEY is required for delegator profile checks.");
  }
  return apiKey;
}

export async function getAgentT3nClient(): Promise<T3nClient> {
  if (cachedAgentClient?.isAuthenticated()) {
    return cachedAgentClient;
  }

  const identity = loadAgentIdentity();
  cachedAgentClient = await createAuthenticatedClient(
    identity.private_key,
    baseUrl(),
  );
  return cachedAgentClient;
}

export async function getUserT3nClient(): Promise<T3nClient> {
  if (cachedUserClient?.isAuthenticated()) {
    return cachedUserClient;
  }

  cachedUserClient = await createAuthenticatedClient(userPrivateKey(), baseUrl());
  return cachedUserClient;
}

export function resetAgentT3nClient(): void {
  cachedAgentClient = null;
  cachedUserClient = null;
}
