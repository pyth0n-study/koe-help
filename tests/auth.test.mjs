import assert from "node:assert/strict";
import test from "node:test";
import {
  SESSION_MAX_AGE_SECONDS,
  createSessionToken,
  readCookie,
  verifyPasscode,
  verifySessionToken,
} from "../lib/auth.js";

test("正しいパスコードだけを受け付ける", async () => {
  assert.equal(await verifyPasscode("482913", "482913"), true);
  assert.equal(await verifyPasscode("482914", "482913"), false);
  assert.equal(await verifyPasscode("", "482913"), false);
  assert.equal(await verifyPasscode(482913, "482913"), false);
  assert.equal(await verifyPasscode("anything", ""), false);
});

test("発行したセッションを検証できる", async () => {
  const now = Date.now();
  const token = await createSessionToken("secret-a", now);
  assert.equal(await verifySessionToken(token, "secret-a", now + 1000), true);
});

test("パスコードが変わると以前のセッションは無効になる", async () => {
  const token = await createSessionToken("secret-a");
  assert.equal(await verifySessionToken(token, "secret-b"), false);
});

test("期限切れ・改ざん・不正な形式のセッションを拒否する", async () => {
  const now = Date.now();
  const token = await createSessionToken("secret-a", now);
  assert.equal(await verifySessionToken(token, "secret-a", now + SESSION_MAX_AGE_SECONDS * 1000 + 1), false);
  const [issuedAt, signature] = token.split(".");
  assert.equal(await verifySessionToken(`${Number(issuedAt) + 1}.${signature}`, "secret-a", now), false);
  assert.equal(await verifySessionToken(`${issuedAt}.${signature}x`, "secret-a", now), false);
  assert.equal(await verifySessionToken("garbage", "secret-a", now), false);
  assert.equal(await verifySessionToken(null, "secret-a", now), false);
});

test("Cookie ヘッダーから値を取り出す", () => {
  assert.equal(readCookie("a=1; koehelp_session=abc.def; b=2", "koehelp_session"), "abc.def");
  assert.equal(readCookie("a=1", "koehelp_session"), null);
  assert.equal(readCookie(null, "koehelp_session"), null);
});
