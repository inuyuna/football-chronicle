// @vitest-environment jsdom
//
// v0.7 の実測表。テストではなく計測なので npm run measure で明示的に動かす。
//
// 目的（Gemini との設計往復・docs/gemini/2026-12-03_reply2_to_gemini.md §6）:
//   ① 周回ごとの、月あたりの練習実行回数（AUTO枠×回転数を、体力・精神の頭打ちまで含めて）
//   ② 周回ごとの、6〜15歳の累計収入と累計の確信
//   ③ 周回ごとの、10歳・15歳時点の器
//   集中力モデル（v0.8）の総枠テーブルと、ゴールデンエイジ（v0.7）の価格をここから決める。
//
// 条件は progression.measure.jsx と同じ（結晶・聖杯を使い切り、条件を満たせば上位転生）。
// 自動購入・交流の自動消化は使わない＝お金と確信は貯まる一方になる。

import { writeFileSync } from 'node:fs';
import { cleanup } from '@testing-library/react';
import { afterEach, beforeEach, describe, it, vi } from 'vitest';
import {
  advanceUntilRetirement,
  buyAscensionUpgrades,
  buyLegacyUpgrades,
  doTimeLeap,
  readAscensionState,
  readSave,
  startNewCareer,
  tryAscension
} from '../test-helpers/gameHarness.jsx';

const LEGACY_PRIORITY = ['自動化の極意', 'AI練習メニュー自動切替', '才能限界突破', 'タイムリープの記憶', '明晰な戦術脳', '鉄人の肉体遺伝子'];
const ASCENSION_PRIORITY = ['神域・才能器倍率', '天賦の学習速度', '輪廻結晶の錬成炉', '神速タイムフロー'];
const GENERATIONS = Number(process.env.MEASURE_GENERATIONS || 20);

beforeEach(() => {
  localStorage.clear();
  vi.useFakeTimers({ shouldAdvanceTime: false });
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  localStorage.clear();
});

// 年齢帯ごとに平均を取る
const BANDS = [
  { key: '6-15', lo: 6, hi: 15 },
  { key: '16-22', lo: 16, hi: 22 },
  { key: '23-', lo: 23, hi: 999 }
];

const autoLoopsOf = (s) =>
  1 +
  (s.upgrades?.ai_schedule || 0) +
  (s.legacyUpgrades?.tactical_memory || 0) +
  (s.breakthroughs?.smart_auto_all ? 1 : 0) +
  (s.ascensionUpgrades?.divine_auto_overdrive || 0);

const round = (x, d = 1) => (Number.isFinite(x) ? Math.round(x * 10 ** d) / 10 ** d : '-');

function summarize(gen, ascensionCount, months) {
  const out = { 周回: gen, 段階: ascensionCount, 月数: months.length };

  // ① 月あたりの実行回数（実効）と、枠×回転数（理論上限）と、体力・精神で止まった回数
  for (const b of BANDS) {
    const ms = months.filter((m) => m.age >= b.lo && m.age <= b.hi);
    const n = ms.length || 1;
    out[`実行/月 ${b.key}`] = ms.length ? round(ms.reduce((a, m) => a + m.runs, 0) / n) : '-';
    out[`上限/月 ${b.key}`] = ms.length ? round(ms.reduce((a, m) => a + m.potential, 0) / n) : '-';
    out[`頭打ち/月 ${b.key}`] = ms.length ? round(ms.reduce((a, m) => a + m.blocked, 0) / n) : '-';
  }

  // ② 6〜15歳の累計収入と確信（増えた分だけを足す）
  const youth = months.filter((m) => m.age >= 6 && m.age <= 15);
  out['収入 6-15歳'] = Math.round(youth.reduce((a, m) => a + Math.max(0, m.dMoney), 0));
  out['確信 6-15歳'] = Math.round(youth.reduce((a, m) => a + Math.max(0, m.dTactics), 0));
  const at16 = months.find((m) => m.age === 16);
  out['16歳時の所持金'] = at16 ? Math.round(at16.money) : '-';

  // ③ 10歳・15歳の器（4月時点。実際の器＝年齢係数込み）
  for (const age of [10, 15]) {
    const m = months.find((x) => x.age === age && x.month === 4) || months.find((x) => x.age === age);
    out[`器${age}歳 技/身/戦/決`] = m
      ? ['tec', 'phy', 'iq', 'sht'].map((k) => round(m.caps[k] || 0, 0)).join('/')
      : '-';
  }
  return out;
}

describe('v0.7 実測表（練習回数・収入・器）', () => {
  it(`${GENERATIONS}周ぶん記録する`, async () => {
    await startNewCareer();

    const rows = [];
    const raw = [];

    for (let gen = 1; gen <= GENERATIONS; gen++) {
      const months = [];
      let prev = readSave();

      const onMonth = (s) => {
        if (!s || !prev) {
          prev = s;
          return;
        }
        // タイムリープや上位転生で周回が変わった月は差分を取らない
        const sameLife = (s.generation || 0) === (prev.generation || 0) && s.age * 12 + s.month > prev.age * 12 + prev.month;
        if (sameLife) {
          const runs = Math.max(0, (s.drillRunCount || 0) - (prev.drillRunCount || 0));
          const blocked = Math.max(0, (s.drillBlockedCount || 0) - (prev.drillBlockedCount || 0));
          months.push({
            age: s.age,
            month: s.month,
            runs,
            blocked,
            potential: (s.autoActions?.length || 0) * autoLoopsOf(s),
            dMoney: (s.money || 0) - (prev.money || 0),
            dTactics: (s.tactics || 0) - (prev.tactics || 0),
            money: s.money || 0,
            caps: { ...(s.statCaps || {}) }
          });
        }
        prev = s;
      };

      let ascendedMidRun = false;
      const outcome = await advanceUntilRetirement(
        700,
        undefined,
        async () => {
          const cur = readSave();
          if (!cur) return false;
          const lv = Object.values(cur.legacyUpgrades || {}).reduce((a, b) => a + b, 0);
          const ac = cur.ascensionCount || 0;
          if (lv < 28 + ac * 12) return false;
          if (cur.categoryId < Math.min(18, 11 + ac)) return false;
          const res = await tryAscension();
          if (res.ok) {
            await buyAscensionUpgrades(ASCENSION_PRIORITY);
            ascendedMidRun = true;
          }
          return res.ok;
        },
        onMonth
      );

      const asc = readAscensionState();
      rows.push(summarize(gen, asc.ascensionCount, months));
      raw.push({ gen, months });

      if (gen >= GENERATIONS) break;
      if (ascendedMidRun) {
        await buyLegacyUpgrades(LEGACY_PRIORITY);
        continue;
      }
      if (outcome !== 'retired') break;
      await doTimeLeap();
      await buyLegacyUpgrades(LEGACY_PRIORITY);
    }

    writeFileSync('measure-result-economy.json', JSON.stringify({ generations: GENERATIONS, rows, raw }, null, 2), 'utf8');

    /* eslint-disable no-console */
    console.log('\n===== v0.7 実測表 =====');
    console.table(rows);
    /* eslint-enable no-console */
  }, 3600000);
});
