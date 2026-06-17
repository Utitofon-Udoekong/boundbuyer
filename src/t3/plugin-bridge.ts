import type { AgentIdentity } from "../types.js";
import { isLiveMode } from "./mode.js";
import {
  verifyUserProfileFields,
  type ProfileFieldCheckResult,
} from "./profile-check.js";

export type { ProfileFieldCheckResult };

/**
 * Bridge to Terminal 3 for PRIVATE_DATA_PROCESSING-style profile checks.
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
  ): Promise<ProfileFieldCheckResult> {
    if (!this.isLive) {
      return {
        available: false,
        guidance:
          "T3 live mode unavailable. Set T3_MODE=live, register the agent, and configure Hedera credentials.",
      };
    }

    return verifyUserProfileFields(userDid, fields);
  }
}
