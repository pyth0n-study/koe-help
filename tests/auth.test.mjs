import assert from "node:assert/strict";
import test from "node:test";
import {
  SESSION_DURATION_SECONDS,
  constantTimeEqual,
  readCookie,
  signSession,
  verifyAccessCode,
  verifySession,
} from "../lib/auth.js";

test("正しい合言葉だけを受け付ける", () => {
  assert.equal(verifyAccessCode("みずいろ", "みずいろ"), true);
  assert.equal(verifyAccessCode("みずいろ ", "みずいろ"), false);
  assert.equal(verifyAccessCode("", "みずいろ"), false);
  assert.equal(verifyAccessCode(1234, "1234"), false);
  assert.equal(verifyAccessCode(null, "みずいろ"), false);
  assert.equal(verifyAccessCode("anything", ""), false);
  assert.equal(verifyAccessCode("anything", undefined), false);
});

test("長さが違う文字列は一致しない", () => {
  assert.equal(constantTimeEqual("abc", "abcd"), false);
  assert.equal(constantTimeEqual("abc", "abc"), true);
});

test("発行したセッションを有効期限まで受け付ける", async () => {
  const now = Date.now();
  const token = await signSession(now + SESSION_DURATION_SECONDS * 1000, "secret-a");
  assert.equal(await verifySession(token, "secret-a", now + 1000), true);
  assert.equal(await verifySession(token, "secret-a", now + SESSION_DURATION_SECONDS * 1000), false);
});

test("鍵が変わると以前のセッションは無効になる", async () => {
  const token = await signSession(Date.now() + 60_000, "secret-a");
  assert.equal(await verifySession(token, "secret-b"), false);
  assert.equal(await verifySession(token, ""), false);
  assert.equal(await verifySession(token, undefined), false);
});

test("改ざん・不正な形式のセッションを拒否する", async () => {
  const now = Date.now();
  const expiresAt = now + 60_000;
  const token = await signSession(expiresAt, "secret-a");
  const [, signature] = token.split(".");
  assert.equal(await verifySession(`${expiresAt + 1}.${signature}`, "secret-a", now), false);
  assert.equal(await verifySession(`${token}x`, "secret-a", now), false);
  assert.equal(await verifySession(`${token}.extra`, "secret-a", now), false);
  assert.equal(await verifySession("garbage", "secret-a", now), false);
  assert.equal(await verifySession(null, "secret-a", now), false);
});

test("期限が長すぎるセッションは受け付けない", async () => {
  const now = Date.now();
  const token = await signSession(now + SESSION_DURATION_SECONDS * 1000 * 10, "secret-a");
  assert.equal(await verifySession(token, "secret-a", now), false);
});

test("Cookie ヘッダーから値を取り出す", () => {
  assert.equal(readCookie("a=1; __Host-koehelp_session=abc.def; b=2", "__Host-koehelp_session"), "abc.def");
  assert.equal(readCookie("a=1", "__Host-koehelp_session"), null);
  assert.equal(readCookie(null, "__Host-koehelp_session"), null);
});
