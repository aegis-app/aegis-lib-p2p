# aegis-lib-p2p

P2P地震情報 経路の取り込みライブラリ。
Aegis ハブ (aegis-alert-system) の `src/sources/p2p.ts` /
`src/convert/p2p.ts` から分離した経路ライブラリ (地震・EEW・
津波・地震感知情報の P2P 分)。履歴 API のポーリングのみで、P2P 経路に
WebSocket は無い (ハブでも P2P は HTTP 取り込みのみ)。

- 変換 (`convert`): P2P 履歴 JSON を下書きへ変換する
  - 551 地震情報 (`parseQuakes`): 複数報 (震度速報→詳細情報)
    をグルーピングして1イベントに統合する。国外地震
    (issue.type="Foreign") は発生時刻で同一視する
  - 552 津波予報 (`parseTsunamis`): grade は閉じた語彙
    (TSUNAMI_GRADES) へ正規化し、最上位グレードをイベント級
    とする
  - 556 緊急地震速報（警報） (`parseEews`): 由来の EEW は
    常に警報 (isWarn=true)。同一視キー (baseKey) は Wolfx /
    DMDSS と一致させ、同じ EEW が経路によらず同一視される
    ようにしている
  - 9611 地震感知情報 解析結果 (`parseUserquakeEvaluations`):
    561 単発報告を P2P 側で集計したエピソード単位の結果。
    同一視キーは `9611:<started_at>`、地域別 confidence の
    -1 (判定不能センチネル) は null へ正規化する。計器観測
    ではなくユーザ報告の集計 (判断記録 58)。561 自体は
    ノイズが多いため取り込まない
  - 形式の壊れた応答 (配列でない・1件も解釈できない) は
    「成功・0件」に化けさせず例外にする (判断記録 37)
- 地域コード (`areas`): EPSP エリアコード (369件) の正。
  典拠は P2PQuake 公式の epsp-specifications (epsp-area.csv)。
  気象庁の細分区域一覧とは別体系のため混用しない
- HTTP 取得 (`source`): `fetchP2pHistory(code, limit, offset?)`
  が履歴 API を取得してコードごとに変換する。リトライつき
  取得 (`fetchJsonWithRetry` / `HttpError`) は本パッケージが
  正の置き場 (ハブでは国外経路・Wolfx 経路がここから import
  して共用していた)。先に分離した aegis-lib-foreign /
  aegis-lib-wolfx は同じ作法の複製を同梱しており、作法を
  変えるときは各パッケージの複製もそろえること
- 時刻 (`p2p-time`): `parseP2pTime` / `formatP2pTime` の正の
  置き場 (SPLIT-PLAN §6.3)。aegis-lib-wolfx / aegis-lib-foreign
  の複製とは挙動を一字一句そろえる
- 型 (`types`): `QuakeEvent` / `EewEvent` / `TsunamiEvent` /
  `UserquakeEvent` と各 Draft、津波の語彙 (TSUNAMI_KINDS /
  TSUNAMI_GRADES)。
  地震の形は aegis-lib-foreign と、EEW の形は aegis-lib-wolfx
  と同一に保つ (封筒 `A2sEventBase` は aegis-lib-core が正)

依存: `aegis-lib-core` (数値解釈・同一視キー規則・User-Agent)

Python 版: 兄弟リポジトリ `aegis-lib-p2p-py` (同じフィクスチャを
契約として、出力の一致を契約テストで固定している。二言語方針は
`https://github.com/aegis-app/aegis-lib-core/blob/main/SPLIT-PLAN.md` 参照)

## 使い方

```ts
import { fetchP2pHistory } from "aegis-lib-p2p";

const drafts = await fetchP2pHistory(551, 20);
for (const d of drafts) {
  if (d.kind === "quake") console.log(d.hypocenter, d.maxScale);
}
```

```python
# Python 版 (aegis-lib-p2p-py)。変換だけを使う場合
import json
from aegis_lib_p2p import parse_quakes

drafts = parse_quakes(json.load(open("history-551.json")))
for d in drafts:
    print(d.hypocenter, d.max_scale)
```

## テスト

```sh
npm test   # tsc ビルド + node --test (28件、実フィクスチャ使用)
```
