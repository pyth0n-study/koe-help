// 店舗の合言葉による認証の共通処理（Worker とテストの両方から使う）。
// セッションは「有効期限.署名」の形の Cookie で、署名の鍵は SESSION_SECRET。
// SESSION_SECRET を変更すると、発行済みのセッションはすべて無効になる。

export const SESSION_COOKIE = "__Host-koehelp_session";
export const SESSION_DURATION_SECONDS = 12 * 60 * 60;
export const MAX_LOGIN_FAILURES = 5;
export const LOGIN_LOCK_WINDOW_MS = 15 * 60 * 1000;

const encoder = new TextEncoder();

/** 内容や長さによって処理時間に差が出ないように文字列を比べる。 */
export function constantTimeEqual(left, right) {
  const leftBytes = encoder.encode(left);
  const rightBytes = encoder.encode(right);
  let mismatch = leftBytes.length ^ rightBytes.length;
  const length = Math.max(leftBytes.length, rightBytes.length);
  for (let index = 0; index < length; index += 1) {
    mismatch |= (leftBytes[index] ?? 0) ^ (rightBytes[index] ?? 0);
  }
  return mismatch === 0;
}

export function verifyAccessCode(input, expected) {
  if (typeof input !== "string" || !input || typeof expected !== "string" || !expected) return false;
  return constantTimeEqual(input, expected);
}

function toBase64Url(bytes) {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

export async function signSession(expiresAt, secret) {
  const key = await crypto.subtle.importKey("raw", encoder.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const signature = await crypto.subtle.sign("HMAC", key, encoder.encode(String(expiresAt)));
  return `${expiresAt}.${toBase64Url(new Uint8Array(signature))}`;
}

export async function verifySession(token, secret, now = Date.now()) {
  if (typeof token !== "string" || typeof secret !== "string" || !secret) return false;
  const [expiresText, suppliedSignature, ...rest] = token.split(".");
  if (rest.length || !expiresText || !suppliedSignature || !/^\d{1,16}$/.test(expiresText)) return false;
  const expiresAt = Number(expiresText);
  if (now >= expiresAt || expiresAt - now > SESSION_DURATION_SECONDS * 1000 + 60_000) return false;
  const expectedSignature = (await signSession(expiresAt, secret)).split(".")[1];
  return constantTimeEqual(suppliedSignature, expectedSignature);
}

export function readCookie(header, name) {
  for (const part of (header ?? "").split(";")) {
    const [key, ...value] = part.trim().split("=");
    if (key === name) return value.join("=");
  }
  return null;
}

export function sessionCookie(token) {
  return `${SESSION_COOKIE}=${token}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=${SESSION_DURATION_SECONDS}`;
}

export function clearedSessionCookie() {
  return `${SESSION_COOKIE}=; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=0`;
}
