// @vitest-environment jsdom
//
// 1つの人生の能力値を、1ヶ月刻みで記録する計測。
//
// 目的:
//   オーナーのセーブを入口にして、次の人生で能力値がいつ・何をきっかけに
//   跳ね上がるかを見る。周回カーブ（progression.measure.jsx）は人生単位の
//   結果しか見ないので、人生の途中の段差はこちらで見る。
//
// 使い方:
//   MEASURE_SAVE=<セーブJSONのパス> npx vitest run --config vitest.measure.config.js src/measure/lifecurve.measure.jsx
//   セーブはいったん引退させてからタイムリープし、次の人生を記録する。
//   結果は MEASURE_OUT（既定 measure-result-lifecurve.json）に書く。

import { readFileSync, writeFileSync } from 'node:fs';
import { act, cleanup, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, it, vi } from 'vitest';
import App from '../App.jsx';
import {
  SAVE_KEY,
  advanceUntilRetirement,
  closeEndingModalIfOpen,
  closeTutorialIfOpen,
  closeUnlockModalIfOpen,
  doTimeLeap,
  readSave,
  resumeIfPaused
} from '../test-helpers/gameHarness.jsx';

const SAVE_PATH = process.env.MEASURE_SAVE;
const OUT = process.env.MEASURE_OUT || 'measure-result-lifecurve.json';
const MAX_MONTHS = Number(process.env.MEASURE_MONTHS || 540);

const avg4 = (o) => (o ? ((o.tec || 0) + (o.phy || 0) + (o.iq || 0) + (o.sht || 0)) / 4 : 0);
const r1 = (v) => Math.round(v * 10) / 10;

beforeEach(() => {
  localStorage.clear();
  vi.useFakeTimers({ shouldAdvanceTime: false });
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  localStorage.clear();
});

describe('1つの人生の能力カーブ', () => {
  it.skipIf(!SAVE_PATH)('セーブの次の人生を1ヶ月刻みで記録する', async () => {
    const save = JSON.parse(readFileSync(SAVE_PATH, 'utf-8'));
    // すぐ引退させる。年齢の絶対上限（maxRetireAge + 12、最低40）に置く
    save.age = Math.max(save.age, Math.max(40, (save.maxRetireAge || 28) + 12));
    save.month = 12;
    save.pendingModal = null;
    localStorage.setItem(SAVE_KEY, JSON.stringify(save));

    await act(async () => {
      render(<App />);
    });
    await closeTutorialIfOpen();
    await closeUnlockModalIfOpen();
    await closeEndingModalIfOpen();
    await resumeIfPaused();

    const retired = await advanceUntilRetirement(60);
    if (retired !== 'retired') throw new Error('引退まで進まなかった');
    await doTimeLeap();

    const rows = [];
    let prevLogTop = null;
    await advanceUntilRetirement(MAX_MONTHS, undefined, undefined, (s) => {
      if (!s || s.pendingModal?.type === 'truck') return;
      const logs = [];
      for (const l of s.log || []) {
        if (l.id === prevLogTop) break;
        logs.push(l.text);
      }
      prevLogTop = s.log?.[0]?.id ?? prevLogTop;
      rows.push({
        age: s.age,
        month: s.month,
        cat: s.categoryId,
        avg: r1(avg4(s.stats)),
        capAvg: r1(avg4(s.statCaps)),
        stats: Object.fromEntries(Object.entries(s.stats || {}).map(([k, v]) => [k, r1(v)])),
        caps: s.statCaps,
        fever: s.zoneFeverMonths || 0,
        power: s.lastPowerBreakdown?.rawMyPower ? Math.round(s.lastPowerBreakdown.rawMyPower) : null,
        income: s.seasonIncome || null,
        wins: s.wins,
        logs: logs.filter((t) => !t.startsWith('📅'))
      });
    });

    // 前の月から大きく動いた月を抜き出す
    const jumps = [];
    for (let i = 1; i < rows.length; i++) {
      const a = rows[i - 1];
      const b = rows[i];
      if (b.avg - a.avg >= 20 || (a.avg > 5 && b.avg / a.avg >= 1.5) || b.capAvg - a.capAvg >= 20) {
        jumps.push({ from: `${a.age}歳${a.month}月`, to: `${b.age}歳${b.month}月`, avg: [a.avg, b.avg], cap: [a.capAvg, b.capAvg], cat: [a.cat, b.cat], stats: b.stats, caps: b.caps, logs: b.logs });
      }
    }

    // シーズン（12月時点）ごとの、年俸と勝利給の内訳
    const seasons = rows
      .filter((r) => r.month === 12 && r.income)
      .map((r) => ({
        age: r.age,
        cat: r.cat,
        salary: r.income.salary,
        bonus: r.income.bonus,
        bonusPerSalary: r.income.salary > 0 ? Math.round((r.income.bonus / r.income.salary) * 100) / 100 : null
      }));

    writeFileSync(OUT, JSON.stringify({ generation: readSave()?.generation, seasons, jumps, rows }, null, 1));
    console.log(`記録 ${rows.length}ヶ月・大きな段差 ${jumps.length}件 → ${OUT}`);
  });
});
