import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { randomBytes } from "node:crypto";
import * as secp256k1 from "@noble/secp256k1";
import { Wallet, SigningKey, getBytes, hexlify } from "ethers";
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

function generateKeypair(): { privateKey: string; publicKey: string } {
  const privateKeyBytes = randomBytes(32);
  const publicKeyBytes = secp256k1.getPublicKey(privateKeyBytes, true);
  return {
    privateKey: `0x${Buffer.from(privateKeyBytes).toString("hex")}`,
    publicKey: `0x${Buffer.from(publicKeyBytes).toString("hex")}`,
  };
}

function jwkFromSecp256k1PublicKey(publicKey: string) {
  const hex = publicKey.startsWith("0x") ? publicKey : `0x${publicKey}`;
  const compressed = getBytes(hex);
  const uncompressedHex = SigningKey.computePublicKey(hexlify(compressed), false);
  const uncompressed = getBytes(uncompressedHex);

  return {
    kty: "EC",
    crv: "secp256k1",
    x: Buffer.from(uncompressed.slice(1, 33)).toString("base64url"),
    y: Buffer.from(uncompressed.slice(33, 65)).toString("base64url"),
    alg: "ES256K",
    use: "sig",
  };
}

function buildAgentCard(identity: {
  did_t3n: string;
  hedera_wallet: string;
  public_key: string;
}) {
  const didFragment = identity.did_t3n.split(":").pop() ?? "agent";
  const verificationMethod = {
    id: `${identity.did_t3n}#keys-1`,
    type: "JsonWebKey2020",
    controller: identity.did_t3n,
    publicKeyJwk: jwkFromSecp256k1PublicKey(identity.public_key),
  };

  return {
    type: "https://eips.ethereum.org/EIPS/eip-8004#registration-v1",
    name: `T3N Agent ${didFragment}`,
    description: `Public ERC-8004 agent card for ${identity.did_t3n}.`,
    endpoints: [
      { name: "DID T3N", endpoint: identity.did_t3n, version: "v1" },
      { name: "Hedera Wallet", endpoint: identity.hedera_wallet, version: "v1" },
    ],
    x402Support: false,
    active: true,
    supportedTrust: ["tee-attestation"],
    verificationMethod: [verificationMethod],
    authentication: [verificationMethod.id],
  };
}

async function authenticateAgentDid(
  privateKey: string,
  baseUrl: string,
): Promise<string> {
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
  const did = await client.authenticate(createEthAuthInput(address));
  return typeof did === "object" && did && "value" in did
    ? String(did.value)
    : String(did);
}

async function main(): Promise<void> {
  const baseUrl = process.env.T3N_API_URL?.trim() || DEFAULT_T3N_API_URL;
  const identityPath =
    process.env.AGENT_IDENTITY_CONFIG_PATH?.trim() || DEFAULT_IDENTITY_PATH;

  const keypair = generateKeypair();
  const hederaWallet = new Wallet(keypair.privateKey).address;
  const didT3n = await authenticateAgentDid(keypair.privateKey, baseUrl);

  const identity = {
    version: 1,
    created_at: new Date().toISOString(),
    did_t3n: didT3n,
    hedera_wallet: hederaWallet,
    network_tier: "testnet",
    private_key: keypair.privateKey,
    public_key: keypair.publicKey,
  };

  mkdirSync(dirname(identityPath), { recursive: true });
  writeFileSync(identityPath, JSON.stringify(identity, null, 2), "utf8");

  const safeDidName = didT3n.replace(/[^a-zA-Z0-9_-]/g, "_");
  const agentCardPath = join(dirname(identityPath), `${safeDidName}.json`);
  writeFileSync(
    agentCardPath,
    JSON.stringify(buildAgentCard(identity), null, 2),
    "utf8",
  );

  console.log("Agent identity created successfully!");
  console.log(`T3N API URL: ${baseUrl}`);
  console.log(`Agent DID: ${didT3n}`);
  console.log(`Hedera wallet: ${hederaWallet}`);
  console.log(`Identity file: ${identityPath}`);
  console.log(`Agent card: ${agentCardPath}`);
  console.log("");
  console.log("Update .env:");
  console.log(`AGENT_DID=${didT3n}`);
  console.log(`AGENT_IDENTITY_CONFIG_PATH=${identityPath}`);
  console.log("");
  console.log("Next:");
  console.log("  npm run setup:pinata");
  console.log("  npm run setup:register -- --agent-uri <gateway-url>");
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
