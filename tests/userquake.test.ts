// ==========================================
// 🧪 テスト: P2P の変換 (9611 地震感知情報 解析結果)
// ==========================================
// 📌 フィクスチャは 2026-12-07 20:36 開始の実エピソード応答
// (tests/fixtures/p2p-9611.json: count 3 報・最終報 count 36・
// confidence 0 の単発ノイズ報の3件)。変換は純粋関数のため
// 時計固定は不要 (判断記録 58)
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, test } from "node:test";
import { P2P_AREA_NAMES, p2pAreaName } from "../src/areas.js";
import { parseUserquakeEvaluations } from "../src/convert.js";
import type { UserquakeDraft } from "../src/types.js";

function fixture(name: string): unknown {
  return JSON.parse(readFileSync(new URL(`../../tests/fixtures/${name}`, import.meta.url), "utf-8"));
}

function parseFixture(): UserquakeDraft[] {
  return parseUserquakeEvaluations(fixture("p2p-9611.json"));
}

describe("9611 userquake conversion", () => {
  test("converts the real episode keeping started_at as the key", () => {
    const drafts = parseFixture();
    // 📌 フィクスチャは同一エピソードの2報 + 別エピソード1報。
    // 変換器は統合しない (統合はハブ側) ため3件の下書きになる
    assert.equal(drafts.length, 3);
    const episode = drafts.filter((d) => d.startedAt === "2026/12/07 20:36:32.307");
    assert.equal(episode.length, 2);
    for (const d of episode) {
      assert.equal(d.kind, "userquake");
      assert.equal(d.key, "9611:2026/12/07 20:36:32.307");
      // 🔍 突合キーは変換器では常に null (ハブが付ける)
      assert.equal(d.matchedQuakeKey, null);
    }
    // 📌 並びは startedAt 降順 (新しいエピソードが先)
    assert.equal(drafts[0].startedAt, "2026/12/07 21:38:30.985");
  });

  test("the final report carries the grown count and saturated confidence", () => {
    const final = parseFixture().find((d) => d.count === 36);
    assert.ok(final);
    assert.equal(final.confidence, 0.98052);
    assert.equal(final.episodeUpdatedAt, "2026/12/07 20:38:41.774");
    // 📌 地域は count 降順で、最大は 125 (宮城南部) の 9 件
    assert.equal(final.areas[0].areaCode, 125);
    assert.equal(final.areas[0].count, 9);
    assert.equal(final.areas[0].areaName, "宮城南部");
    assert.equal(final.areas[0].display, "D");
  });

  test("area confidence of -1 (sentinel) normalizes to null", () => {
    const final = parseFixture().find((d) => d.count === 36);
    assert.ok(final);
    // 📌 実応答で 490 (和歌山北部) と 641 (熊本熊本) が -1 を持つ
    const wakayama = final.areas.find((a) => a.areaCode === 490);
    assert.ok(wakayama);
    assert.equal(wakayama.confidence, null);
    assert.equal(wakayama.areaName, "和歌山北部");
    assert.equal(wakayama.display, "F");
    const kumamoto = final.areas.find((a) => a.areaCode === 641);
    assert.ok(kumamoto);
    assert.equal(kumamoto.confidence, null);
    // 📌 センチネルでない地域は実値を保持する
    const miyagi = final.areas.find((a) => a.areaCode === 125);
    assert.ok(miyagi);
    assert.ok(typeof miyagi.confidence === "number" && miyagi.confidence > 0);
  });

  test("an episode with empty area_confidences converts with no areas", () => {
    const noise = parseFixture().find((d) => d.startedAt === "2026/12/07 21:38:30.985");
    assert.ok(noise);
    assert.equal(noise.confidence, 0);
    assert.equal(noise.count, 1);
    assert.deepEqual(noise.areas, []);
  });

  test("unknown area codes keep the code with a null name", () => {
    const [d] = parseUserquakeEvaluations([
      {
        code: 9611,
        started_at: "2026/12/07 12:00:00.000",
        updated_at: "2026/12/07 12:00:05.000",
        confidence: 0.5,
        count: 2,
        area_confidences: { "9999": { confidence: 0.5, count: 2, display: "E" } },
      },
    ]);
    assert.equal(d.areas.length, 1);
    assert.equal(d.areas[0].areaCode, 9999);
    assert.equal(d.areas[0].areaName, null);
  });

  test("invalid input throws instead of yielding an empty array (判断記録 37)", () => {
    assert.throws(() => parseUserquakeEvaluations(null));
    assert.throws(() => parseUserquakeEvaluations({}));
    assert.throws(() => parseUserquakeEvaluations([{ code: 9611 }, { foo: 1 }]));
    assert.deepEqual(parseUserquakeEvaluations([]), []);
  });
});

describe("EPSP area master", () => {
  test("carries the official 369 area codes", () => {
    assert.equal(Object.keys(P2P_AREA_NAMES).length, 369);
    assert.equal(p2pAreaName(125), "宮城南部");
    assert.equal(p2pAreaName(250), "東京");
    assert.equal(p2pAreaName(900), "地域未設定");
    assert.equal(p2pAreaName(905), "日本以外");
  });

  test("unknown codes return null", () => {
    assert.equal(p2pAreaName(9999), null);
    assert.equal(p2pAreaName(11), null);
  });
});
