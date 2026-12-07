// ==========================================
// 🧪 テスト: P2P の取り込み (リトライつき取得と経路の振り分け)
// ==========================================
// 📌 グローバル fetch を差し替えて検証する。作法の固定:
// - 4xx は即失敗、5xx とネットワークエラーはリトライ
//   (fetchJsonWithRetry。本パッケージが正の置き場)
// - fetchP2pHistory はコード (551 / 552 / 556) ごとに変換器を
//   振り分け、offset は指定時のみ URL へ付く
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { afterEach, describe, test } from "node:test";
import { HttpError, fetchJsonWithRetry, fetchP2pHistory } from "../src/source.js";

const realFetch = globalThis.fetch;

let seen: string[] = [];

function stubFetch(
  handler: (url: string, call: number) => { status: number; body?: unknown } | "network-error",
) {
  seen = [];
  globalThis.fetch = (async (input: unknown) => {
    const url = String(input);
    seen.push(url);
    const r = handler(url, seen.length);
    if (r === "network-error") throw new TypeError("fetch failed");
    return {
      ok: r.status >= 200 && r.status < 300,
      status: r.status,
      json: async () => r.body,
    } as Response;
  }) as typeof fetch;
}

afterEach(() => {
  globalThis.fetch = realFetch;
});

function fixture(name: string): unknown {
  return JSON.parse(readFileSync(new URL(`../../tests/fixtures/${name}`, import.meta.url), "utf-8"));
}

// ⏳ テストでは待たない (リトライ間隔を 1ms に潰す)
const FAST = { delaysMs: [1, 1] };

describe("fetchJsonWithRetry", () => {
  test("4xx fails immediately without retrying", async () => {
    stubFetch(() => ({ status: 404 }));
    await assert.rejects(
      () => fetchJsonWithRetry("https://example.invalid/x", FAST),
      (err: unknown) => err instanceof HttpError && err.status === 404,
    );
    assert.equal(seen.length, 1);
  });

  test("5xx is retried and a later success is returned", async () => {
    stubFetch((_url, call) => (call === 1 ? { status: 503 } : { status: 200, body: { ok: true } }));
    const data = await fetchJsonWithRetry("https://example.invalid/x", FAST);
    assert.deepEqual(data, { ok: true });
    assert.equal(seen.length, 2);
  });

  test("network errors are retried", async () => {
    stubFetch((_url, call) => (call < 3 ? "network-error" : { status: 200, body: [1, 2] }));
    const data = await fetchJsonWithRetry("https://example.invalid/x", FAST);
    assert.deepEqual(data, [1, 2]);
    assert.equal(seen.length, 3);
  });

  test("exhausted retries throw the last error", async () => {
    stubFetch(() => ({ status: 500 }));
    await assert.rejects(
      () => fetchJsonWithRetry("https://example.invalid/x", FAST),
      (err: unknown) => err instanceof HttpError && err.status === 500,
    );
    assert.equal(seen.length, 3); // 初回 + リトライ2回
  });
});

describe("fetchP2pHistory", () => {
  test("551 returns quake drafts and builds the history URL without offset", async () => {
    stubFetch(() => ({ status: 200, body: fixture("p2p-551.json") }));
    const drafts = await fetchP2pHistory(551, 20);
    assert.ok(drafts.length >= 1);
    assert.equal(drafts[0].kind, "quake");
    assert.equal(seen[0], "https://api.p2pquake.net/v2/history?codes=551&limit=20");
  });

  test("552 returns tsunami drafts and appends offset when given", async () => {
    stubFetch(() => ({ status: 200, body: fixture("p2p-552.json") }));
    const drafts = await fetchP2pHistory(552, 5, 5);
    assert.equal(drafts.length, 1);
    assert.equal(drafts[0].kind, "tsunami");
    assert.equal(seen[0], "https://api.p2pquake.net/v2/history?codes=552&limit=5&offset=5");
  });

  test("556 returns EEW drafts", async () => {
    stubFetch(() => ({ status: 200, body: fixture("p2p-556.json") }));
    const drafts = await fetchP2pHistory(556, 20);
    assert.equal(drafts.length, 2);
    assert.ok(drafts.every((d) => d.kind === "eew"));
  });

  test("9611 returns userquake drafts", async () => {
    stubFetch(() => ({ status: 200, body: fixture("p2p-9611.json") }));
    const drafts = await fetchP2pHistory(9611, 20);
    assert.equal(drafts.length, 3);
    assert.ok(drafts.every((d) => d.kind === "userquake"));
    assert.equal(seen[0], "https://api.p2pquake.net/v2/history?codes=9611&limit=20");
  });

  test("a malformed history payload throws (判断記録 37)", async () => {
    stubFetch(() => ({ status: 200, body: { error: "oops" } }));
    await assert.rejects(() => fetchP2pHistory(551, 20));
  });
});
