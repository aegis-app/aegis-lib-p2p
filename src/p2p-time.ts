// ==========================================
// 🕐 P2P 時刻表記の解釈・整形
// ==========================================
// 📌 P2P 地震情報の時刻表記 ("2026/11/19 06:41:00"、JST) の
// 解釈と整形。ハブの util.ts から分離したもので、Wolfx 経路は
// jma_eew の AnnouncedTime / OriginTime がこの表記のため使う。
// 📌 置き場の判断: 本ヘルパーは P2P 経路固有のため共有基盤
// (aegis-lib-core) には入れない (SPLIT-PLAN §6.3)。本パッケージ
// が正の置き場で、先に分離した aegis-lib-wolfx / aegis-lib-foreign
// は同じ挙動の複製を内部に同梱している (挙動を変えるときは
// 各パッケージの複製もそろえること)。特に formatP2pTime は
// WarnArea の到達時刻の復元に使い、経路間で結果が食い違うと
// 同一イベントの内容が分裂する

// 🕐 P2P の時刻表記 ("2026/11/19 06:41:00"、JST) を Date に変換する
export function parseP2pTime(s: string): Date | null {
  const m = /^(\d{4})\/(\d{2})\/(\d{2}) (\d{2}):(\d{2})(?::(\d{2}))?/.exec(s ?? "");
  if (!m) return null;
  // 🕐 P2P の時刻は JST。ローカル時刻として解釈せず、UTC+9 として構築する
  const iso = `${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}:${m[6] ?? "00"}+09:00`;
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? null : d;
}

// 🕐 Date を P2P 表記 (JST) へ整形する
export function formatP2pTime(d: Date): string {
  const parts = new Intl.DateTimeFormat("ja-JP", {
    timeZone: "Asia/Tokyo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  }).formatToParts(d);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  return `${get("year")}/${get("month")}/${get("day")} ${get("hour")}:${get("minute")}:${get("second")}`;
}
