export const LOCAL_ADMIN_COOKIE = "local_admin_session";
export const PANEL_USER_COOKIE = "panel_user_session";

function getAdminCredentials(): { email: string; password: string } | null {
  const email = process.env.ADMIN_EMAIL?.trim();
  const password = process.env.ADMIN_PASSWORD;
  if (!email || !password) return null;
  return { email, password };
}

function getPanelSessionSecret(): string {
  return (
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.ADMIN_PASSWORD ||
    "winnv6-fallback-panel-secret"
  );
}

function toBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromBase64Url(str: string): string | null {
  try {
    const padded = str.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((str.length + 3) % 4);
    const binary = atob(padded);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return new TextDecoder().decode(bytes);
  } catch {
    return null;
  }
}

function constantTimeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

async function signValue(payload: string, secret: string): Promise<string> {
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const sig = await crypto.subtle.sign("HMAC", key, encoder.encode(payload));
  return toBase64Url(new Uint8Array(sig));
}

async function sha256Hex(input: string): Promise<string> {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(input)
  );
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export async function hashPanelPassword(password: string): Promise<string> {
  const saltBytes = new Uint8Array(16);
  crypto.getRandomValues(saltBytes);
  const salt = toBase64Url(saltBytes);
  const hash = await sha256Hex(`${salt}:${password}`);
  return `${salt}:${hash}`;
}

export async function verifyPanelPassword(
  password: string,
  storedHash: string
): Promise<boolean> {
  const parts = storedHash.split(":");
  if (parts.length !== 2) return false;
  const [salt, expectedHash] = parts;
  const actualHash = await sha256Hex(`${salt}:${password}`);
  return constantTimeEqual(actualHash, expectedHash);
}

export async function createLocalAdminToken(): Promise<string | null> {
  const creds = getAdminCredentials();
  if (!creds) return null;
  const secret = `${creds.email}:${creds.password}:winnv6-admin`;
  const sig = await signValue(creds.email, secret);
  const encodedEmail = toBase64Url(new TextEncoder().encode(creds.email));
  return `${encodedEmail}.${sig}`;
}

export async function verifyLocalAdminToken(
  token: string | undefined | null
): Promise<{ email: string } | null> {
  if (!token) return null;
  const creds = getAdminCredentials();
  if (!creds) return null;

  const expected = await createLocalAdminToken();
  if (!expected) return null;

  return constantTimeEqual(token, expected) ? { email: creds.email } : null;
}

export async function createPanelUserToken(userId: string): Promise<string> {
  const encodedId = toBase64Url(new TextEncoder().encode(userId));
  const sig = await signValue(`panel:${userId}`, getPanelSessionSecret());
  return `${encodedId}.${sig}`;
}

export async function verifyPanelUserToken(
  token: string | undefined | null
): Promise<{ userId: string } | null> {
  if (!token) return null;
  const dotIdx = token.indexOf(".");
  if (dotIdx <= 0) return null;

  const encodedId = token.slice(0, dotIdx);
  const sig = token.slice(dotIdx + 1);
  const userId = fromBase64Url(encodedId);
  if (!userId) return null;

  const expectedSig = await signValue(`panel:${userId}`, getPanelSessionSecret());
  return constantTimeEqual(sig, expectedSig) ? { userId } : null;
}
