// ==========================================
// 🌍 P2P 経路のイベント型 (地震・EEW・津波)
// ==========================================
// 📌 ハブの types.ts から分離。封筒 (A2sEventBase) は
// aegis-lib-core が正で、本ファイルは P2P 経路が出す4種別
// (quake / eew / tsunami / userquake) の形と津波の語彙を持つ。
// 📌 地震の形は aegis-lib-foreign が正を持ち、EEW の形は
// aegis-lib-wolfx と一字一句そろえる (経路パッケージ間で形が
// 食い違うとストア統合が崩れるため)。津波の形は本パッケージ
// (552 の経路) が最初に分離するため、ここが正になる
import type { A2sEventBase } from "aegis-lib-core";

// ------------------------------------------
// 🌊 津波の語彙（閉じた値集合）
// ------------------------------------------
// 📝 地震の tsunamiKind と津波情報の grade は、Aegis 系共通仕様
// （判断記録 24）で閉じた語彙として固定する。変換器・統合・保存
// 読み込みの各段でこの語彙へ正規化し、語彙外の値は未知を表す値
// （"Unknown"）へ倒す。生の文字列を表示側へ素通ししないための
// 土台であり、表示側のラベル表はこの値集合ちょうどを引く。
// 📌 tsunamiKind の語彙は P2P の domesticTsunami の分類値が正。
// DMDSS 経路は本文判定でこの部分集合 {None, Checking, Forecast,
// Advisory, Warning, Unknown} を出し、国外経路（USGS / EMSC /
// BMKG / CWA）は {None, Warning, Unknown} を出す。"Watch" と
// "MajorWarning" は津波情報の grade 専用であり、tsunamiKind には
// 現れない（混同して寄せてはいけない: tsunamiKind の "Warning" は
// 津波警報級の見通し、grade の "Watch" は津波注意報に当たる）
export const TSUNAMI_KINDS: readonly string[] = [
  "None",
  "Checking",
  "NonEffective",
  "Forecast",
  "Advisory",
  "Warning",
  "Unknown",
];

// 🌊 tsunamiKind の正規化。語彙外（未知の分類・空・非文字列）は
// "Unknown" へ倒す
export function normalizeTsunamiKind(value: unknown): string {
  return typeof value === "string" && TSUNAMI_KINDS.includes(value) ? value : "Unknown";
}


// で導出するため、イベント級に "Forecast" は現れない（全区域が
// 津波予報の発表ではイベント級は "Unknown" になり、級は区域側が
// 持つ。2026-11-30 の実電文で確認、判断記録 17）
export const TSUNAMI_GRADES: readonly string[] = [
  "MajorWarning",
  "Warning",
  "Watch",
  "Forecast",
  "Unknown",
];

// 🌊 grade の正規化。語彙外は "Unknown" へ倒す
export function normalizeTsunamiGrade(value: unknown): string {
  return typeof value === "string" && TSUNAMI_GRADES.includes(value) ? value : "Unknown";
}

// ------------------------------------------
// 🌍 地震情報 (P2P 551)
// ------------------------------------------
// 📌 同一視キーは groupKey: "551:<発生時刻>|@<緯度1桁>,<経度1桁>"
// (座標が無い場合のみ震源名を使う)。複数報 (震度速報→詳細情報) は
// 取り込み側で1イベントに統合済み
export interface QuakeEvent extends A2sEventBase {
  kind: "quake";
  // 📌 最初に取り込んだ電文の ID (詳細表示や外部リンク用)。bosai の
  // 地震詳細 URL のように外部リンクのキーになるため、イベントが
  // 最初に得た値を粘着保持し、続報の電文 ID へは付け替えない
  // (store.ts の mergeQuakeDraft、判断記録 16)。値は経路ごとの語彙
  // (P2P の電文 ID / DMDSS の気象庁イベント ID / 国外機関の ID) の
  // いずれかで、最初に届いた経路のものが残る
  telegramId: string;
  // 🕐 代表時刻 (P2P 表記)。互換のために残す従来フィールドで、意味は
  // 経路で揺れる (判断記録 25): 国内と国外機関経由では発生時刻だが、
  // 気象庁電文経由の国外地震 (P2P Foreign / DMDSS) では発表側の時刻
  // (P2P は eq.time の原値で、電文に発生時刻が無い場合は発表時刻へ
  // フォールバックする。DMDSS は最新報の発表時刻) が入る。発生・発表
  // の区別が要る消費側はこのフィールドではなく originTime /
  // announcedTime の明示ペアを使うこと
  time: string;
  // 🕐 主電文の発表時刻 (P2P 表記)。全経路・国内外を問わず常に持つ
  announcedTime: string;
  // 🕐 発生時刻 (P2P 表記)。全経路・国内外を問わず常に持つ (判断記録
  // 25 で必須化。それ以前は国外電文だけが持ち国内は null だった)。
  // キー ("551:<発生時刻>|…") に埋め込まれる時刻と一致する
  originTime: string;
  hypocenter: string;
  magnitude: number | null;
  // 📌 深さ (km)。null は不明、0 は「ごく浅い」
  depthKm: number | null;
  // 📳 最大震度コード (10=1, 45=5-, 55=6-, 70=7)。-1 は不明 (国外地震)
  maxScale: number;
  // 🌊 津波の見通し。値は TSUNAMI_KINDS の閉じた語彙のいずれか
  // （取り込み時に normalizeTsunamiKind で正規化済み）
  tsunamiKind: string;
  // 🌊 電文コメントの原文 (comments.freeFormComment を優先し、無ければ
  // comments.text)。国外地震の津波コメント表示に使う。空・欠落は null
  tsunamiText: string | null;
  // 🌍 国外地震情報 (issue.type === "Foreign") かどうか
  foreign: boolean;
  // 🚨 issue の種別 (DetailScale / ScalePrompt / Foreign 等) と訂正区分
  issueType: string;
  issueCorrect: string;
  lat: number | null;
  lon: number | null;
  // 📳 最大震度を観測した地点名 (あれば)。地域震度 (isArea) の場合は topPointIsArea=true
  topPoint: string | null;
  topPointIsArea: boolean;
  // 📳 都道府県別の最大震度 (降順)
  prefScales: { pref: string; scale: number }[];
  // 📳 観測点・地域の全点 (統合済み)。isArea=true は地域代表値
  // 🌍 lat / lon は観測点 (isArea=false) の座標。CWA の観測点だけが
  // 上流 (EqStation) から座標を持ち、地図表示のためにそのまま運ぶ。
  // 地域代表点は単一の座標を持たないため付けない (判断記録 14)
  points: { pref: string; name: string; scale: number; isArea: boolean; lat?: number; lon?: number }[];
  // 📳 長周期地震動の観測情報 (VXSE62 由来)。DMDSS 経路だけが持ち、
  // 他経路の下書きでは欠落 (undefined = 未知。ストアの load では
  // null へ治癒する) する。ストア統合では粘着保持する (一度得た
  // 観測情報を、長周期情報を持たない続報で消さない)
  lg?: QuakeLgInfo | null;
}

// 📳 長周期地震動の観測情報 (VXSE62 長周期地震動に関する観測情報)
// 📌 階級は震度階級とは別の長周期地震動階級 (1〜4 の素の整数)
export interface QuakeLgInfo {
  // 📳 イベント全体の最大長周期地震動階級 (MaxLgInt)
  maxLgInt: number;
  // 📌 長周期地震動のカテゴリ (LgCategory)。読めなければ null
  category: number | null;
  // 📳 都道府県・区域ごとの最大長周期地震動階級
  areas: { pref: string; name: string; maxLgInt: number }[];
  // 📳 観測点ごとの長周期地震動階級。VXSE62 の観測点は震度観測点の
  // 部分集合であり、points へは混ぜない (変換器のコメント参照)
  stations: { name: string; lgInt: number }[];
}

// 📥 取り込み側が生成する地震の下書き (封筒フィールドはストアが付ける)
export type QuakeDraft = Omit<QuakeEvent, "id" | "source" | "sources" | "receivedAt" | "updatedAt">;

// ------------------------------------------
// 📌 すべての EEW 電文は「予報」であり、そのうち警報基準を満たしたものが
// 「警報」でもある二層モデル (isWarn)。P2P 556 由来は常に警報 (isWarn=true)、
// Wolfx 由来は isWarn フラグに従う。
// 同一視キー: JMA のイベント ID が取れる場合は baseKey = "eew-id:<eventId>"
// とし、無い場合のみ "eew-<発生時刻>@<緯度1桁>,<経度1桁>" (座標が無ければ
// 震源名) へフォールバックする。key は取消時に "-cancel" を付けた形を
// 保持し、ストア上の同一性は baseKey で見る
export interface EewEvent extends A2sEventBase {
  kind: "eew";
  // 🌍 イベント同一性キー (取消でも変わらない)
  baseKey: string;
  // 🕐 発表時刻 (P2P 表記)。announcedTime と同値の従来フィールドで、
  // 互換のために残す (判断記録 25)。区別が要る消費側は明示ペア
  // (originTime / announcedTime) を使うこと
  time: string;
  // 🕐 発表時刻 (P2P 表記)。地震と同じ明示ペアにそろえたもので、
  // time と常に同値 (判断記録 25)
  announcedTime: string;
  // 🕐 発生時刻 (P2P 表記)
  originTime: string;
  cancel: boolean;
  // ⚠️ 警報かどうか
  isWarn: boolean;
  // 📌 最終報かどうか (Wolfx の isFinal)。P2P 556 には概念が無いため常に
  // false。ストアでは終端の事実として粘着保持する
  isFinal: boolean;
  // 📌 報番号 (Wolfx Serial / P2P 556 issue.serial)。取れない場合は null
  serial: number | null;
  // 📌 イベント ID (Wolfx EventID / P2P 556 issue.eventId)。取れない場合は null
  eventId: string | null;
  // 🌍 仮定震源要素かどうか
  isAssumption: boolean;
  hypocenter: string;
  // 📳 推定最大震度コード。-1 は不明
  estScale: number;
  estMagnitude: number | null;
  // 🔁 対象の都道府県 (重複なし、最大6件)
  prefs: string[];
  lat: number | null;
  lon: number | null;
  depthKm: number | null;
  // 🕐 都道府県ごとの主要動到達予想時刻 (発表値、あれば)
  areaArrivals: { pref: string; arrivalTime: string }[];
  // 📳 細分区域ごとの予想震度 (scale は下限値。P2P 556 の scaleFrom)。
  // scaleTo は上限値で、99 は「〜程度以上」(下限のみ判明)。P2P 556 由来
  // のみが持ち、上限の概念が無い経路では null。ストアの統合では prefs /
  // areaArrivals とともに「空でない側を優先」して補完する。
  // lgFrom / lgTo は区域ごとの予想長周期地震動階級 (ForecastLgInt の
  // From / To、1〜4 の素の整数) で、DMDSS (VXSE43 / VXSE45) 由来の
  // 区域だけが持つ。概念が無い経路・区域では欠落または null
  areaScales: {
    pref: string;
    name: string;
    scale: number;
    scaleTo: number | null;
    lgFrom?: number | null;
    lgTo?: number | null;
  }[];
  // 📳 予想長周期地震動階級のイベント最大 (Intensity/Forecast 直下の
  // ForecastLgInt の From / To、1〜4 の素の整数。震度階級表ではなく
  // 素の整数として読む)。DMDSS 経路だけが持ち、他経路では欠落
  // (undefined = 未知) する。ストア統合では粘着保持する
  lgForecast?: { from: number; to: number | null } | null;
}

export type EewDraft = Omit<EewEvent, "id" | "source" | "sources" | "receivedAt" | "updatedAt">;


// 🌊 津波の観測値1件 (VTSE51 沿岸 / VTSE52 沖合の観測情報由来)
export interface TsunamiObservation {
  // 📍 観測地点名 (沿岸の験潮所・港、沖合の GPS 波浪計 等)
  station: string;
  // 🕐 観測時刻 (P2P 表記。第1波の到達・観測時刻)
  observedAt: string;
  // 📏 観測された津波の高さ (m)。数値が読めなければ null
  height: number | null;
  // 📏 高さの原文ラベル (例 "0.5m"、数値化できない場合は "微弱" 等)
  heightLabel: string;
  // 🌊 沖合観測 (VTSE52) かどうか。沿岸観測 (VTSE51) は false
  offshore: boolean;
}

// ------------------------------------------
// 🌊 津波予報 (P2P 552)
// ------------------------------------------
// 📌 同一視キーは "552:<P2P 電文 ID>"
export interface TsunamiEvent extends A2sEventBase {
  kind: "tsunami";
  // 🕐 発表時刻 (P2P 表記)
  time: string;
  cancelled: boolean;
  // 🆔 気象庁イベント ID (DMDSS 経路のみが持つ)。観測情報
  // (VTSE51 / VTSE52) は発表時刻も区域も予報電文 (VTSE41) と
  // 一致しないため、同一イベントへの統合はこの ID の一致で行う
  // (store.ts の津波吸収)。他経路では欠落 (undefined) する
  eventId?: string | null;
  // 🌊 津波の観測値 (VTSE51 / VTSE52 由来)。予報だけのイベントでは
  // 欠落または空配列。ストア統合では粘着保持し、地点+観測時刻で
  // 重複排除する
  observations?: TsunamiObservation[];
  // 📌 最も高いグレード。値（区域の grade も同じ）は TSUNAMI_GRADES
  // の閉じた語彙のいずれか（normalizeTsunamiGrade で正規化済み）
  grade: string;
  areas: {
    name: string;
    grade: string;
    // 🌊 予想される津波の高さの説明 (例 "1m")。無ければ null
    maxHeightLabel: string | null;
    // 🌊 予想される津波の高さの数値 (m、P2P の maxHeight.value)。
    // ラベルが無い・数値化できない場合は null
    maxHeightValue: number | null;
    // 🕐 第1波到達予想時刻の "HH:MM" 表記。無ければ null
    arrivalLabel: string | null;
    // 📌 第1波の condition (例「第1波の到達を確認」)。無ければ null
    firstHeightCondition: string | null;
  }[];
}

// ------------------------------------------
// ⚠️ 気象警報・注意報 (気象庁防災情報XML VPWW53)
// ------------------------------------------
// 📌 同一視キーは "warning:<officeCode>:<areaCode>" で、イベントは
// 一次細分区域ごとに1件。警報はイベントログではなく「現在有効な

export type TsunamiDraft = Omit<TsunamiEvent, "id" | "source" | "sources" | "receivedAt" | "updatedAt">;

// ------------------------------------------
// 📳 地震感知情報の解析結果 (P2P 9611)
// ------------------------------------------
// 📌 同一視キーは "9611:<started_at>"。9611 の電文 id は更新のたびに
// 変わるため同一性には使わない。エピソード (同一 started_at の更新群)
// を1イベントとし、count / confidence / areas が変わったときだけ
// ストアが updatedAt を上げる (ハブ判断記録 58)
// 📌 計器観測ではなくユーザ報告の集計である。表示側は「観測」と
// 誤認させないラベル (地震感知情報（ユーザ報告）) を使うこと
export interface UserquakeArea {
  // 🗾 P2P 地域コード (EPSP エリアコード。areas.ts が正)
  areaCode: number;
  // 🗾 地域名。コード表で引けない場合は null (コードは保持する)
  areaName: string | null;
  // 👥 その地域の報告数
  count: number;
  // 📈 その地域の信頼度 0..1。P2P の -1 (判定不能センチネル) は null
  confidence: number | null;
  // 🏷️ P2P の表示ランク (A〜F) の生値。表示文言は表示側のラベル表で引く
  display: string;
}

export interface UserquakeEvent extends A2sEventBase {
  kind: "userquake";
  // 🕐 エピソード開始時刻 (P2P 表記、ミリ秒つき原文を保持)
  startedAt: string;
  // 🕐 P2P 側の最終更新時刻 (updated_at、P2P 表記)
  episodeUpdatedAt: string;
  // 📈 エピソード全体の信頼度 0..1
  confidence: number;
  // 👥 報告総数
  count: number;
  // 🗾 地域別の内訳 (count 降順、同数なら地域コード昇順)
  areas: UserquakeArea[];
  // 🔍 試験評価専用: エピソード開始 ±10分以内の最寄り quake イベントの
  // 同一視キー。ハブが取り込み時にストアを引いて付ける (変換器は常に
  // null)。表示には使わない (ハブ判断記録 58)
  matchedQuakeKey: string | null;
}

// 📥 取り込み側が生成する感知情報の下書き (封筒フィールドはストアが付ける)
export type UserquakeDraft = Omit<UserquakeEvent, "id" | "source" | "sources" | "receivedAt" | "updatedAt">;

// 📥 P2P 経路が生成する下書きの判別共用体 (ハブの EventDraft の
// うち P2P が出しうる4種別)
export type P2pDraft = QuakeDraft | EewDraft | TsunamiDraft | UserquakeDraft;
