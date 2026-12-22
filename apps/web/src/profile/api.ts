import type { ProfileData } from "./merge.ts";

export interface StoredProfile {
  readonly revision: number;
  readonly data: ProfileData;
}

export type ProfileError = "unknownCode" | "tooMany" | "tooLarge" | "unavailable";

/** A refusal of the gateway, or no answer ("unavailable": offline, or a gateway that keeps no profiles). */
export class ProfileFailure extends Error {
  readonly reason: ProfileError;

  constructor(reason: ProfileError) {
    super(reason);
    this.reason = reason;
  }
}

/** The gateway's /profile (ProfileRoutes.java, phase 065). Tests pass their own. */
export interface ProfileApi {
  /** Returns the new profile's code. */
  create(data: ProfileData): Promise<string>;
  load(secret: string): Promise<StoredProfile>;
  /** Null when saved; otherwise what another browser saved in between. */
  save(secret: string, profile: StoredProfile): Promise<StoredProfile | null>;
}

const REASONS: Readonly<Record<string, ProfileError>> = {
  unknown_code: "unknownCode",
  too_many_profiles: "tooMany",
  too_large: "tooLarge",
};

/** Always on the page's own origin, where the gateway (or the Vite proxy) answers. */
export const gatewayProfiles: ProfileApi = {
  async create(data) {
    const { status, body } = await request("POST", null, { data });
    if (status === 201 && typeof body["code"] === "string") return body["code"];
    throw failure(body);
  },
  async load(secret) {
    const { status, body } = await request("GET", secret);
    const profile = readProfile(body);
    if (status === 200 && profile !== null) return profile;
    throw failure(body);
  },
  async save(secret, profile) {
    const { status, body } = await request("PUT", secret, profile);
    if (status === 200) return null;
    const newer = readProfile(body);
    if (status === 409 && newer !== null) return newer;
    throw failure(body);
  },
};

async function request(
  method: string,
  secret: string | null,
  content?: unknown,
): Promise<{ status: number; body: Record<string, unknown> }> {
  try {
    const response = await fetch("/profile", {
      method,
      cache: "no-store",
      headers: secret === null ? {} : { Authorization: `Bearer ${secret}` },
      ...(content === undefined ? {} : { body: JSON.stringify(content) }),
    });
    const body: unknown = await response.json();
    return { status: response.status, body: typeof body === "object" && body !== null ? { ...body } : {} };
  } catch {
    throw new ProfileFailure("unavailable"); // no connection, or an answer that is not the gateway's
  }
}

function failure(body: Record<string, unknown>): ProfileFailure {
  const error = body["error"];
  return new ProfileFailure((typeof error === "string" ? REASONS[error] : undefined) ?? "unavailable");
}

function readProfile(body: Record<string, unknown>): StoredProfile | null {
  const { revision, data } = body;
  if (typeof revision !== "number" || typeof data !== "object" || data === null) return null;
  const entries = Object.entries(data).filter((e): e is [string, string] => typeof e[1] === "string");
  return { revision, data: Object.fromEntries(entries) };
}
