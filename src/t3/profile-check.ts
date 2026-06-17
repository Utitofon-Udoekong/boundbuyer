import { getUserT3nClient } from "./agent-session.js";

const PROFILE_FIELD_ALIASES: Record<string, string[]> = {
  email: ["email", "email_address"],
  company: ["employmentIndustry", "employment_industry"],
  employmentIndustry: ["employmentIndustry", "employment_industry"],
  givenName: ["givenName", "first_name"],
  familyName: ["familyName", "last_name"],
};

export interface ProfileFieldCheckResult {
  available: boolean;
  fieldExistence?: Record<string, boolean>;
  missingFields?: string[];
  unsupportedFields?: string[];
  guidance?: string;
  error?: string;
  authReady?: boolean;
}

function parseProfileKeys(rawResult: string): string[] {
  try {
    const parsed = JSON.parse(rawResult) as { response?: unknown };
    const response = parsed.response;

    if (
      Array.isArray(response) &&
      response.length > 0 &&
      typeof response[0] === "number"
    ) {
      const jsonString = new TextDecoder().decode(
        new Uint8Array(response as number[]),
      );
      const decoded = JSON.parse(jsonString) as unknown;
      return Array.isArray(decoded)
        ? decoded.filter((entry): entry is string => typeof entry === "string")
        : [];
    }

    if (Array.isArray(response)) {
      return response.filter(
        (entry): entry is string => typeof entry === "string",
      );
    }
  } catch {
    return [];
  }

  return [];
}

export async function verifyUserProfileFields(
  userDid: string,
  fields: string[],
): Promise<ProfileFieldCheckResult> {
  try {
    const client = await getUserT3nClient();
    const authenticatedDid = client.getDid()?.toString() ?? userDid;

    const rawResult = await client.execute({
      script_name: "tee:user/contracts",
      script_version: process.env.T3_USER_SCRIPT_VERSION ?? "1.0.6",
      function_name: "get-profile-fields-name-only",
      pii_did: authenticatedDid,
    });

    const profileKeys = parseProfileKeys(
      typeof rawResult === "string" ? rawResult : JSON.stringify(rawResult),
    );
    const availableKeys = new Set(profileKeys);

    const fieldExistence: Record<string, boolean> = {};
    const missingFields: string[] = [];
    const unsupportedFields: string[] = [];

    for (const field of fields) {
      const aliases = PROFILE_FIELD_ALIASES[field];
      if (!aliases) {
        unsupportedFields.push(field);
        fieldExistence[field] = false;
        continue;
      }

      const exists = aliases.some((alias) => availableKeys.has(alias));
      fieldExistence[field] = exists;
      if (!exists) {
        missingFields.push(field);
      }
    }

    if (profileKeys.length === 0) {
      return {
        available: false,
        authReady: true,
        error: "PROFILE_NOT_FOUND",
        fieldExistence,
        missingFields: fields,
        unsupportedFields,
        guidance:
          "User profile not found on T3N. Complete onboarding at https://www.terminal3.io/claim-page",
      };
    }

    return {
      available: true,
      authReady: true,
      fieldExistence,
      missingFields,
      unsupportedFields,
      guidance:
        missingFields.length === 0
          ? "All requested profile fields are present on T3N."
          : `Missing on T3N: ${missingFields.join(", ")}`,
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    const profileMissing =
      message.includes("PROFILE_NOT_FOUND") ||
      message.includes("internal_error") ||
      message.includes("403") ||
      message.includes("404");

    return {
      available: false,
      authReady: true,
      error: profileMissing ? "PROFILE_NOT_FOUND" : message,
      guidance: profileMissing
        ? "Delegator profile is not complete on T3N yet. Complete onboarding at https://www.terminal3.io/claim-page, then retry."
        : `T3 profile check failed: ${message}`,
    };
  }
}
