import { AccountId, Client, PrivateKey } from "@hashgraph/sdk";
import { hederaT3nPlugin } from "@terminal3/hedera-t3n-plugin";
import { AgentMode, HederaLangchainToolkit } from "hedera-agent-kit";
import type { AgentIdentity } from "../types.js";
import { isLiveMode } from "./mode.js";

export interface PrivateFieldCheckResult {
  available: boolean;
  fieldExistence?: Record<string, boolean>;
  missingFields?: string[];
  unsupportedFields?: string[];
  guidance?: string;
  error?: string;
  authReady?: boolean;
}

interface PrivateDataProcessingRaw {
  success?: boolean;
  error?: string;
  userDid?: string;
  fieldExistence?: Record<string, boolean>;
  missingFields?: string[];
  unsupportedFields?: Array<{ field: string; reason: string }>;
  guidance?: {
    profileUrl?: string | null;
    onboardingUrl?: string | null;
    steps?: string[];
  };
  authReady?: boolean;
  authError?: string;
}

function buildHederaClient(): Client {
  const network = process.env.HEDERA_NETWORK ?? "testnet";
  const accountId = process.env.HEDERA_ACCOUNT_ID;
  const privateKeyHex = process.env.HEDERA_PRIVATE_KEY;

  if (!accountId || !privateKeyHex) {
    throw new Error("HEDERA_ACCOUNT_ID and HEDERA_PRIVATE_KEY are required");
  }

  const client =
    network === "mainnet"
      ? Client.forMainnet()
      : network === "local"
        ? Client.forNetwork({ "127.0.0.1:50211": "0.0.3" })
        : Client.forTestnet();

  const operatorId = AccountId.fromString(accountId);
  const operatorKey = PrivateKey.fromStringECDSA(privateKeyHex);
  client.setOperator(operatorId, operatorKey);
  return client;
}

function formatGuidance(raw: PrivateDataProcessingRaw): string | undefined {
  const steps = raw.guidance?.steps ?? [];
  const urls = [
    raw.guidance?.profileUrl,
    raw.guidance?.onboardingUrl,
  ].filter(Boolean);

  const parts = [...steps, ...urls.map((url) => String(url))];
  return parts.length > 0 ? parts.join(" | ") : undefined;
}

/**
 * Bridge to Terminal 3's Hedera plugin for PRIVATE_DATA_PROCESSING.
 * Falls back gracefully in sandbox mode.
 */
export class T3PluginBridge {
  constructor(private readonly identity: AgentIdentity) {}

  get isLive(): boolean {
    return (
      isLiveMode() &&
      this.identity.registered &&
      Boolean(process.env.AGENT_IDENTITY_CONFIG_PATH) &&
      Boolean(process.env.HEDERA_ACCOUNT_ID) &&
      !process.env.HEDERA_ACCOUNT_ID?.includes("xxxxx")
    );
  }

  async verifyUserProfileFields(
    userDid: string,
    fields: string[],
  ): Promise<PrivateFieldCheckResult> {
    if (!this.isLive) {
      return {
        available: false,
        guidance:
          "T3 live mode unavailable. Set T3_MODE=live, register the agent, and configure Hedera credentials.",
      };
    }

    try {
      const client = buildHederaClient();
      const toolkit = new HederaLangchainToolkit({
        client: client as never,
        configuration: {
          plugins: [hederaT3nPlugin],
          context: {
            accountId: process.env.HEDERA_ACCOUNT_ID,
            mode: AgentMode.AUTONOMOUS,
          },
        },
      });

      const api = toolkit.getHederaAgentKitAPI();
      const output = await api.run("private_data_processing", {
        userDid,
        fields,
      });

      const parsed = JSON.parse(output) as {
        raw?: PrivateDataProcessingRaw;
        humanMessage?: string;
      };
      const raw = parsed.raw ?? (parsed as PrivateDataProcessingRaw);

      if (!raw.success) {
        return {
          available: false,
          error: raw.error ?? raw.authError ?? "PRIVATE_DATA_PROCESSING_FAILED",
          fieldExistence: raw.fieldExistence,
          missingFields: raw.missingFields,
          unsupportedFields: raw.unsupportedFields?.map((entry) => entry.field),
          guidance: formatGuidance(raw) ?? parsed.humanMessage,
          authReady: raw.authReady,
        };
      }

      return {
        available: true,
        fieldExistence: raw.fieldExistence,
        missingFields: raw.missingFields,
        unsupportedFields: raw.unsupportedFields?.map((entry) => entry.field),
        guidance: formatGuidance(raw) ?? parsed.humanMessage,
        authReady: raw.authReady,
      };
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Unknown T3 plugin error";
      return {
        available: false,
        error: message,
        guidance: `T3 plugin call failed: ${message}`,
      };
    }
  }
}
