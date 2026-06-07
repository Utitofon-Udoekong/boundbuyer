import { readFileSync, writeFileSync } from "node:fs";
import {
  Contract,
  Interface,
  JsonRpcProvider,
  Wallet,
  formatEther,
  getAddress,
  isAddress,
} from "ethers";
import "dotenv/config";
import {
  T3nClient,
  createEthAuthInput,
  eth_get_address,
  loadWasmComponent,
  metamask_sign,
} from "@terminal3/t3n-sdk";

const DEFAULT_T3N_API_URL = "https://cn-api.sg.testnet.t3n.terminal3.io";
const DEFAULT_IDENTITY_PATH = "output/identities/agent_identity.json";
const AGENT_REGISTRY_SCRIPT = "tee:agent-registry/contracts";
const AGENT_REGISTRY_REGISTER = "agent-registry-register";

const HEDERA_TESTNET = {
  jsonRpcUrl: "https://testnet.hashio.io/api",
  identityRegistryAddress: "0x4c74ebd72921d537159ed2053f46c12a7d8e5923",
  chainId: 296,
  explorerUrl: "https://hashscan.io/testnet",
};

const IDENTITY_REGISTRY_ABI = [
  "event Registered(uint256 indexed agentId, string tokenURI, address indexed owner)",
  "function register(string tokenUri) external returns (uint256 agentId)",
  "function ownerOf(uint256 tokenId) external view returns (address)",
  "function tokenURI(uint256 tokenId) external view returns (string)",
];

interface IdentityFile {
  did_t3n: string;
  private_key: string;
  network_tier?: string;
  agent_card_gateway_url?: string;
  agent_card_cid?: string;
  t3n_registration?: { tx_hash?: string };
  hedera_registration?: { tx_hash?: string; agent_id?: string };
  [key: string]: unknown;
}

function parseAgentUri(argv: string[]): string | undefined {
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--agent-uri" && argv[i + 1]) {
      return argv[i + 1];
    }
    if (arg?.startsWith("--agent-uri=")) {
      return arg.slice("--agent-uri=".length);
    }
  }
  return undefined;
}

function resolveAgentUri(
  argv: string[],
  identity: IdentityFile,
): string {
  const fromArg = parseAgentUri(argv)?.trim();
  if (fromArg) {
    return normalizeAgentUri(fromArg);
  }

  const gateway = identity.agent_card_gateway_url?.trim();
  if (gateway) {
    return normalizeAgentUri(gateway);
  }

  const cid = identity.agent_card_cid?.trim();
  if (cid) {
    return normalizeAgentUri(`https://gateway.pinata.cloud/ipfs/${cid}`);
  }

  throw new Error(
    "Agent URI is required. Pass --agent-uri <uri> or run setup:pinata first.",
  );
}

function normalizeAgentUri(agentUri: string): string {
  const normalized = agentUri.trim();
  const parsed = new URL(normalized);
  if (parsed.protocol !== "https:") {
    throw new Error(`Agent URI must use HTTPS: ${normalized}`);
  }
  return normalized;
}

async function validatePublicAgentCard(agentUri: string): Promise<void> {
  const response = await fetch(agentUri, {
    headers: { Accept: "application/json" },
  });
  if (!response.ok) {
    throw new Error(
      `Failed to fetch agent card at ${agentUri}: HTTP ${response.status}`,
    );
  }
  const payload = (await response.json()) as Record<string, unknown>;
  for (const field of ["type", "name", "description"] as const) {
    if (typeof payload[field] !== "string" || !payload[field]) {
      throw new Error(`Agent card at ${agentUri} is missing '${field}'.`);
    }
  }
  if (!Array.isArray(payload.endpoints) || payload.endpoints.length === 0) {
    throw new Error(`Agent card at ${agentUri} must include endpoints.`);
  }
}

async function fetchAgentRegistryVersion(baseUrl: string): Promise<string> {
  const url = `${baseUrl.replace(/\/+$/, "")}/api/contracts/current?name=${encodeURIComponent(AGENT_REGISTRY_SCRIPT)}`;
  const response = await fetch(url);
  if (!response.ok) {
    const body = await response.text();
    throw new Error(
      `Failed to resolve agent-registry version: HTTP ${response.status} ${body}`,
    );
  }
  const data = (await response.json()) as { current_version?: string };
  if (!data.current_version) {
    throw new Error("Agent registry version missing from T3N response.");
  }
  return data.current_version;
}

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
  if (!client.isAuthenticated()) {
    throw new Error("T3N authentication failed for agent identity.");
  }
  return client;
}

function extractTxHash(payload: unknown): string | undefined {
  if (!payload || typeof payload !== "object") {
    return undefined;
  }
  const record = payload as Record<string, unknown>;
  if (typeof record.tx_hash === "string") {
    return record.tx_hash;
  }
  if (typeof record.txHash === "string") {
    return record.txHash;
  }
  if (record.response && typeof record.response === "object") {
    return extractTxHash(record.response);
  }
  return undefined;
}

async function registerOnT3n(
  privateKey: string,
  didT3n: string,
  agentUri: string,
  baseUrl: string,
): Promise<string> {
  const client = await createAuthenticatedClient(privateKey, baseUrl);
  const scriptVersion = await fetchAgentRegistryVersion(baseUrl);
  const raw = await client.execute({
    script_name: AGENT_REGISTRY_SCRIPT,
    script_version: scriptVersion,
    function_name: AGENT_REGISTRY_REGISTER,
    input: { agentURI: agentUri },
  });

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new Error(`Failed to parse T3N registration response: ${raw}`);
  }

  const txHash = extractTxHash(parsed);
  if (!txHash) {
    throw new Error(
      `T3N registration did not return a transaction hash: ${raw}`,
    );
  }

  console.log(`T3N registration submitted for ${didT3n}`);
  console.log(`T3N tx hash: ${txHash}`);
  return txHash;
}

async function registerOnHedera(agentUri: string): Promise<{
  txHash: string;
  agentId: string;
  owner: string;
}> {
  const accountId = process.env.HEDERA_ACCOUNT_ID?.trim();
  const privateKey = process.env.HEDERA_PRIVATE_KEY?.trim();
  if (!accountId) {
    throw new Error("HEDERA_ACCOUNT_ID is required in .env");
  }
  if (!privateKey) {
    throw new Error("HEDERA_PRIVATE_KEY is required in .env");
  }

  const registryAddress =
    process.env.HEDERA_IDENTITY_REGISTRY_ADDRESS?.trim() ||
    HEDERA_TESTNET.identityRegistryAddress;
  if (!isAddress(registryAddress)) {
    throw new Error(`Invalid Hedera registry address: ${registryAddress}`);
  }

  const provider = new JsonRpcProvider(
    HEDERA_TESTNET.jsonRpcUrl,
    { chainId: HEDERA_TESTNET.chainId, name: "hedera-testnet" },
    { staticNetwork: true },
  );
  const wallet = new Wallet(privateKey, provider);
  const contract = new Contract(
    getAddress(registryAddress),
    IDENTITY_REGISTRY_ABI,
    wallet,
  );

  const balance = await provider.getBalance(wallet.address);
  if (balance <= 0n) {
    throw new Error(
      `Insufficient HBAR on operator wallet ${wallet.address}. Fund via Hedera faucet and retry.`,
    );
  }

  console.log(
    `Hedera operator ${accountId} (${wallet.address}) balance: ${formatEther(balance)} HBAR`,
  );

  const tx = await contract.register(agentUri);
  const receipt = await tx.wait();
  if (!receipt) {
    throw new Error("Hedera registration transaction produced no receipt.");
  }

  const iface = new Interface(IDENTITY_REGISTRY_ABI);
  let agentId: bigint | undefined;
  for (const log of receipt.logs) {
    try {
      const parsed = iface.parseLog(log);
      if (parsed?.name === "Registered" && typeof parsed.args.agentId === "bigint") {
        agentId = parsed.args.agentId;
        break;
      }
    } catch {
      continue;
    }
  }

  if (agentId === undefined) {
    throw new Error("Registered event not found in Hedera transaction receipt.");
  }

  const owner = String(await contract.ownerOf(agentId)).toLowerCase();
  const tokenUri = String(await contract.tokenURI(agentId));
  if (owner !== wallet.address.toLowerCase()) {
    throw new Error("Hedera registration owner mismatch after verification.");
  }
  if (tokenUri !== agentUri) {
    throw new Error(
      `Hedera registration URI mismatch (expected ${agentUri}, got ${tokenUri}).`,
    );
  }

  console.log(`Hedera ERC-8004 registration complete (agent ID ${agentId}).`);
  console.log(`Hedera tx hash: ${receipt.hash}`);
  console.log(
    `Explorer: ${HEDERA_TESTNET.explorerUrl}/transaction/${receipt.hash}`,
  );

  return {
    txHash: receipt.hash,
    agentId: agentId.toString(),
    owner,
  };
}

async function main(): Promise<void> {
  const argv = process.argv.slice(2);
  const baseUrl = process.env.T3N_API_URL?.trim() || DEFAULT_T3N_API_URL;
  const identityPath =
    process.env.AGENT_IDENTITY_CONFIG_PATH?.trim() || DEFAULT_IDENTITY_PATH;

  const identity = JSON.parse(
    readFileSync(identityPath, "utf8"),
  ) as IdentityFile;

  if (!identity.did_t3n || !identity.private_key) {
    throw new Error(
      `Identity file at ${identityPath} is missing did_t3n or private_key. Run setup:identity first.`,
    );
  }

  const agentUri = resolveAgentUri(argv, identity);
  await validatePublicAgentCard(agentUri);

  console.log(`Registering agent ${identity.did_t3n}`);
  console.log(`Agent URI: ${agentUri}`);
  console.log(`T3N API URL: ${baseUrl}`);
  console.log("");

  const t3nTxHash = await registerOnT3n(
    identity.private_key,
    identity.did_t3n,
    agentUri,
    baseUrl,
  );

  const hedera = await registerOnHedera(agentUri);

  const updatedIdentity = {
    ...identity,
    t3n_registration: {
      tx_hash: t3nTxHash,
      agent_uri: agentUri,
      runtime_agent_uri: agentUri,
    },
    hedera_registration: {
      tx_hash: hedera.txHash,
      agent_id: hedera.agentId,
      owner: hedera.owner,
      token_uri: agentUri,
      chain_id: HEDERA_TESTNET.chainId,
      identity_registry_address: getAddress(
        process.env.HEDERA_IDENTITY_REGISTRY_ADDRESS?.trim() ||
          HEDERA_TESTNET.identityRegistryAddress,
      ),
      network: "testnet",
    },
    erc8004_last_verified_at: new Date().toISOString(),
  };

  writeFileSync(identityPath, JSON.stringify(updatedIdentity, null, 2), "utf8");

  console.log("");
  console.log("Dual registration completed.");
  console.log(`Identity file updated: ${identityPath}`);
  console.log("");
  console.log("Next:");
  console.log("  Set T3_MODE=live in .env");
  console.log("  npm run setup:check");
  console.log("  npm run demo:live");
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
