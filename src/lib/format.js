// 日本円・一般数値のフォーマット。
//
// 方針（本人指示 2026-11-20）:
//   - 小数点は使わない。「1.23億」ではなく「1億2345万」
//   - 桁が増えたら単位を伸ばす。兆 → 京 → 垓 → 𥝱
//     （放置ゲームなので天文学的な数字まで行く）

/** 大きい順。日本語の万進法 */
const UNITS = [
  { v: 1e24, label: '𥝱' },
  { v: 1e20, label: '垓' },
  { v: 1e16, label: '京' },
  { v: 1e12, label: '兆' },
  { v: 1e8, label: '億' },
  { v: 1e4, label: '万' }
];

/**
 * 上位2単位までの複合表記にする。小数点は使わない。
 *   1234        → "1,234"
 *   15000       → "1万5000"
 *   123456789   → "1億2345万"
 *   1.5e16      → "1京5000兆"
 */
function compose(num) {
  const sign = num < 0 ? '-' : '';
  let abs = Math.floor(Math.abs(num));

  if (abs < 1e4) return sign + abs.toLocaleString('ja-JP');

  // 最上位の単位と、そのすぐ下の単位までを出す。
  // v0.7.1 までは「0でない単位を上から2つ」だったので、1兆0000億1111万 が「1兆1111万」と
  // 飛び石になり、1兆1111億と見間違えた（Gemini 第7回答 §0-1・オーナー「桁がめちゃくちゃ上がったら
  // 下の単位は表記しなくていい」）。
  const parts = [];
  const top = UNITS.findIndex((u) => abs >= u.v);
  const topUnit = UNITS[top];
  const q = Math.floor(abs / topUnit.v);
  parts.push(`${q}${topUnit.label}`);
  abs -= q * topUnit.v;
  const next = UNITS[top + 1];
  if (next) {
    const r = Math.floor(abs / next.v);
    if (r > 0) parts.push(`${r}${next.label}`);
  } else if (abs > 0) {
    // 万の下（1万5000 など）。万のときだけ端数をそのまま付ける
    parts.push(String(abs));
  }
  return sign + parts.join('');
}

export const formatYen = (val) => {
  const num = Number(val || 0);
  if (!Number.isFinite(num)) return '0円';
  return `${compose(num)}円`;
};

export const formatNum = (val, decimals = 0) => {
  const num = Number(val || 0);
  if (!Number.isFinite(num)) return '0';

  // 小数を見せたい場面（総合力など）だけは decimals を尊重する。
  // ただし1万以上は単位表記に切り替える。
  if (decimals > 0 && Math.abs(num) < 1e4) {
    return num.toLocaleString('ja-JP', {
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals
    });
  }
  return compose(num);
};
