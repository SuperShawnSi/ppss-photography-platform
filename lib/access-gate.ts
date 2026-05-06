const textEncoder = new TextEncoder();

export const ACCESS_GATE_COOKIE = "site_access_gate";
export const ACCESS_GATE_INVITE_COOKIE = "site_access_gate_invite";
export const ACCESS_GATE_TTL_SECONDS = 8 * 60 * 60;

function normalizeInput(value: string): string {
  return value.trim();
}

function secureCompare(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let mismatch = 0;
  for (let i = 0; i < a.length; i += 1) {
    mismatch |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return mismatch === 0;
}

async function sha256Hex(value: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", textEncoder.encode(value));
  const bytes = new Uint8Array(digest);
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

function getGateSecret(): string | null {
  const explicitSecret = process.env.SITE_ACCESS_COOKIE_SECRET?.trim();
  if (explicitSecret) return explicitSecret;
  const key = process.env.SITE_ACCESS_KEY?.trim();
  if (key) return key;
  const keyHash = process.env.SITE_ACCESS_KEY_HASH?.trim().toLowerCase();
  if (keyHash) return keyHash;
  return null;
}

export async function verifySubmittedAccessKey(submitted: string): Promise<boolean> {
  const normalized = normalizeInput(submitted);
  if (!normalized) return false;

  const plainKey = process.env.SITE_ACCESS_KEY?.trim();
  if (plainKey) {
    return secureCompare(normalized, plainKey);
  }

  const keyHash = process.env.SITE_ACCESS_KEY_HASH?.trim().toLowerCase();
  if (!keyHash) return false;

  const submittedHash = await sha256Hex(normalized);
  return secureCompare(submittedHash, keyHash);
}

export async function createAccessGateCookieValue(now = Date.now()): Promise<string | null> {
  const secret = getGateSecret();
  if (!secret) return null;

  const expiresAtMs = now + ACCESS_GATE_TTL_SECONDS * 1000;
  const payload = String(expiresAtMs);
  const signature = await sha256Hex(`${payload}.${secret}`);
  return `${payload}.${signature}`;
}

export async function isAccessGateCookieValid(cookieValue: string | undefined, now = Date.now()): Promise<boolean> {
  if (!cookieValue) return false;
  const secret = getGateSecret();
  if (!secret) return false;

  const parts = cookieValue.split(".");
  if (parts.length !== 2) return false;
  const [payload, signature] = parts;
  if (!payload || !signature) return false;

  const expiresAtMs = Number(payload);
  if (!Number.isFinite(expiresAtMs) || expiresAtMs <= now) return false;

  const expectedSignature = await sha256Hex(`${payload}.${secret}`);
  return secureCompare(signature, expectedSignature);
}

export function normalizeNextPath(value: string | null | undefined): string {
  if (!value) return "/";
  if (!value.startsWith("/") || value.startsWith("//")) return "/";
  return value;
}
