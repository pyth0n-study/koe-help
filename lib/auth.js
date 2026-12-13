// 店舗共通パスコードによる認証の共通処理（Worker とテストの両方から使う）。
// セッションは「発行時刻.署名」の形の Cookie で、署名の鍵は店舗パスコード。
// パスコードを変更すると、発行済みのセッションはすべて無効になる。

export const SESSION_COOKIE = "koehelp_session";
export const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 30;
export const MAX_LOGIN_FAILURES = 5;
export const LOGIN_LOCK_WINDOW_MS = 15 * 60 * 1000;

const encoder = new TextEncoder();

function toBase64Url(bytes) {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function timingSafeEqual(a, b) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let index = 0; index < a.length; index += 1) diff |= a.charCodeAt(index) ^ b.charCodeAt(index);
  return diff === 0;
}

async function digest(value) {
  const hash = await crypto.subtle.digest("SHA-256", encoder.encode(value));
  return toBase64Url(new Uint8Array(hash));
}

async function sign(secret, data) {
  const key = await crypto.subtle.importKey("raw", encoder.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const signature = await crypto.subtle.sign("HMAC", key, encoder.encode(data));
  return toBase64Url(new Uint8Array(signature));
}

/** 入力されたパスコードが正しいかを、長さや内容で時間差が出ないように比べる。 */
export async function verifyPasscode(input, expected) {
  if (typeof input !== "string" || typeof expected !== "string" || !expected) return false;
  const [inputHash, expectedHash] = await Promise.all([digest(input), digest(expected)]);
  return timingSafeEqual(inputHash, expectedHash);
}

export async function createSessionToken(secret, now = Date.now()) {
  const issuedAt = String(now);
  return `${issuedAt}.${await sign(secret, `session:${issuedAt}`)}`;
}

export async function verifySessionToken(token, secret, now = Date.now()) {
  if (typeof token !== "string" || typeof secret !== "string" || !secret) return false;
  const parts = token.split(".");
  if (parts.length !== 2 || !/^\d{1,16}$/.test(parts[0]) || !parts[1]) return false;
  const issuedAt = Number(parts[0]);
  if (issuedAt > now + 60_000 || now - issuedAt > SESSION_MAX_AGE_SECONDS * 1000) return false;
  return timingSafeEqual(parts[1], await sign(secret, `session:${parts[0]}`));
}

export function readCookie(header, name) {
  if (!header) return null;
  for (const part of header.split(";")) {
    const separator = part.indexOf("=");
    if (separator === -1) continue;
    if (part.slice(0, separator).trim() === name) return part.slice(separator + 1).trim();
  }
  return null;
}

export function sessionCookie(token, secure) {
  return `${SESSION_COOKIE}=${token}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${SESSION_MAX_AGE_SECONDS}${secure ? "; Secure" : ""}`;
}

export function clearedSessionCookie(secure) {
  return `${SESSION_COOKIE}=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0${secure ? "; Secure" : ""}`;
}
