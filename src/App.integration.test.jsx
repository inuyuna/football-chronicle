// @vitest-environment jsdom
//
// アプリ全体を画面なしで動かす統合テスト。
//
// なぜこれが要るか:
//   進路選択と引退が一度も発火しない状態のまま本番に出ていたことがある。
//   「ビルドが通る」「型が合う」では検出できない種類の壊れ方なので、
//   実際に時間を進めて、出るべきものが出るかを機械に確認させる。
//
// 速度について:
//   fake timer で1ティック=1ヶ月を進める。React の再レンダーが毎回走るので
//   数百ヶ月が限度。周回を重ねる規模の検証は、エンジンを App.jsx から
//   切り出したあとに scripts/simulate.mjs で行う（docs/AUTOMATION.md 2-1）。

import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from './App.jsx';
import {
  SAVE_KEY,
  advanceMonths,
  closeUnlockModalIfOpen,
  resumeIfPaused,
  advanceUntilRetirement,
  closeTutorialIfOpen,
  passModalGuard,
  readSave,
  startNewCareer
} from './test-helpers/gameHarness.jsx';
import { CLUB_NAME_POOLS } from './data/clubNames.js';

beforeEach(() => {
  localStorage.clear();
  vi.useFakeTimers({ shouldAdvanceTime: false });
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  localStorage.clear();
});

describe('ゲームが起動して時間が進む', () => {
  it('新規キャリアは5歳4月から始まる', async () => {
    await startNewCareer();

    const save = readSave();
    expect(save).not.toBeNull();
    expect(save.age).toBe(5);
    expect(save.month).toBe(4);
    expect(save.generation).toBe(1);
    expect(save.categoryId).toBe(0);
  });

  it('時間が1ティック1ヶ月で進む', async () => {
    await startNewCareer();
    await advanceMonths(10);

    const save = readSave();
    // 5歳4月 + 10ヶ月 = 6歳2月
    expect(save.age * 12 + save.month).toBe(5 * 12 + 4 + 10);
  });

  it('乱数の種が state に入っていて、進むたびに変化する', async () => {
    await startNewCareer();
    const before = readSave().rngState;
    expect(typeof before).toBe('number');

    await advanceMonths(12);
    expect(readSave().rngState).not.toBe(before);
  });
});

describe('1周目のチュートリアル（v1.0）', () => {
  it('吹き出しが出ている間は時間が止まり、Step 2 は練習を1回すると終わる', async () => {
    await act(async () => {
      render(<App />);
    });
    await act(async () => {
      screen.getByRole('button', { name: /キャリアを開始する/ }).click();
    });
    await resumeIfPaused();

    // Step 1：時間は止まったまま
    expect(screen.getByRole('dialog', { name: /チュートリアル 1\/7/ })).toBeTruthy();
    const start = readSave();
    await advanceMonths(3);
    expect(readSave().age * 12 + readSave().month).toBe(start.age * 12 + start.month);

    // Step 2：「次へ」はなく、練習をすると進む
    await act(async () => {
      screen.getByRole('button', { name: '次へ' }).click();
    });
    expect(screen.getByRole('dialog', { name: /チュートリアル 2\/7/ })).toBeTruthy();
    expect(screen.queryByRole('button', { name: '次へ' })).toBeNull();
    await act(async () => {
      document.querySelector('[data-tutorial="drill"]').click();
    });
    expect(screen.getByRole('dialog', { name: /チュートリアル 3\/7/ })).toBeTruthy();
    expect(readSave().tutorialDone).toEqual([1, 2]);

    // Step 3 を閉じると時間が進む
    await act(async () => {
      screen.getByRole('button', { name: '次へ' }).click();
    });
    await advanceMonths(2);
    expect(readSave().age * 12 + readSave().month).toBeGreaterThan(start.age * 12 + start.month);
  });

  it('「チュートリアルを閉じる」で以後出なくなる', async () => {
    await act(async () => {
      render(<App />);
    });
    await act(async () => {
      screen.getByRole('button', { name: /キャリアを開始する/ }).click();
    });
    await act(async () => {
      screen.getByRole('button', { name: /チュートリアルを閉じる/ }).click();
    });
    expect(screen.queryByRole('dialog', { name: /チュートリアル/ })).toBeNull();
    expect(readSave().tutorialSkipped).toBe(true);
  });
});

describe('進路選択（過去にまったく発火しなかった箇所の回帰テスト）', () => {
  it('7歳4月に進路選択モーダルが開く', async () => {
    await startNewCareer();

    // 5歳4月 -> 7歳4月 は24ヶ月
    await advanceMonths(24);

    expect(screen.getByText(/7歳・小学校入学/)).toBeTruthy();
    expect(readSave().pendingModal).toBeTruthy();
    expect(readSave().pendingModal.type).toBe('career');
  });

  it('モーダルが開いている間は時間が止まる', async () => {
    await startNewCareer();
    await advanceMonths(24);

    const atModal = readSave();
    await advanceMonths(10);
    const after = readSave();

    expect(after.age).toBe(atModal.age);
    expect(after.month).toBe(atModal.month);
  });

  it('pendingModal がセーブに残るので、閉じてしまっても復元できる', async () => {
    await startNewCareer();
    await advanceMonths(24);

    // タブを閉じて開き直した状況を再現する
    cleanup();
    await act(async () => {
      render(<App />);
    });
    await closeTutorialIfOpen();
    await closeUnlockModalIfOpen();
    await resumeIfPaused();

    expect(screen.getByText(/7歳・小学校入学/)).toBeTruthy();
  });

  it('進路を選ぶと state に反映され、時間が再び進む', async () => {
    await startNewCareer();
    await advanceMonths(24);

    await passModalGuard();
    const option = screen.getByRole('button', { name: /地元ジュニア少年団へ入団/ });
    await act(async () => {
      option.click();
    });

    const save = readSave();
    expect(save.careerPath).toBe('jr_local');
    expect(save.categoryId).toBe(1);
    // v0.7.1: チーム名は周回ごとに架空の候補から選ぶ（src/data/clubNames.js）
    expect(CLUB_NAME_POOLS.path_jr_local).toContain(save.clubName);
    expect(save.clubSlot).toBe('path_jr_local');
    expect(save.pendingModal).toBeNull();

    const before = save.age * 12 + save.month;
    await advanceMonths(5);
    expect(readSave().age * 12 + readSave().month).toBe(before + 5);
  });

  it('12歳でも進路選択が開く（7歳だけの偶然ではない）', async () => {
    await startNewCareer();
    await advanceMonths(24);

    await passModalGuard();
    await act(async () => {
      screen.getByRole('button', { name: /地元ジュニア少年団へ入団/ }).click();
    });

    // 7歳4月 -> 12歳4月 は60ヶ月
    await advanceMonths(60);

    expect(readSave().pendingModal?.type).toBe('career');
    expect(readSave().triggeredEvents).toContain('age12');
  });
});

describe('ゲームが進行する', () => {
  it('試合が行われて記録が増える', async () => {
    await startNewCareer();
    await advanceMonths(20);

    const save = readSave();
    expect(save.matchesPlayed).toBeGreaterThan(0);
  });

  it('セーブが毎ティック書き込まれる', async () => {
    await startNewCareer();
    await advanceMonths(3);

    const first = readSave();
    await advanceMonths(3);
    const second = readSave();

    expect(second.age * 12 + second.month).toBeGreaterThan(first.age * 12 + first.month);
  });
});

describe('引退とタイムリープ（周回が到達不能だった箇所の回帰テスト）', () => {
  it('22歳4月の強制タイムリープが発火し、第2周目を開始できる', async () => {
    await startNewCareer();

    // advanceUntilRetirement は 'retired' / 'ascended' / false を返す
    const reached = await advanceUntilRetirement(230);
    expect(reached, '引退イベントが発火しなかった').toBe('retired');

    const atRetire = readSave();
    expect(atRetire.pendingModal.type).toBe('truck');
    expect(atRetire.age).toBe(22);
    expect(atRetire.month).toBe(4);

    // タイムリープ演出 -> 選手クリエイト
    await passModalGuard();
    await act(async () => {
      screen.getByRole('button', { name: /5歳の春へタイムリープする/ }).click();
    });

    await act(async () => {
      screen.getByRole('button', { name: /キャリアを開始する/ }).click();
    });
    await closeTutorialIfOpen();
    await closeUnlockModalIfOpen();
    await resumeIfPaused();

    const next = readSave();
    expect(next.generation).toBe(2);
    expect(next.age).toBe(5);
    expect(next.month).toBe(4);
    expect(next.legacyPoints).toBeGreaterThan(0);
    expect(next.hallOfFame.length).toBe(1);
    expect(next.triggeredEvents).toEqual([]);
    // 新しい周回の state には pendingModal キー自体がない（undefined）
    expect(next.pendingModal).toBeFalsy();

    // v0.7 段階解放: 2周目で開くのは練習AUTOと道具まで。
    // 戦術研究（3周目）・精神（4周目）・自動化ドロワー（12周目）はまだ出ない
    expect(next.unlocks.autoFeature).toBe(true);
    expect(next.unlocks.upgradesTab).toBe(true);
    expect(next.unlocks.tactics_video).toBe(false);
    expect(next.unlocks.mental_image).toBe(false);
    expect(screen.queryByTitle('自動化と、あらかじめ決めておく方針')).toBeNull();
    expect(screen.queryByTitle('確信')).toBeNull();
  });

  it('1周目は資金だけが見えていて、練習AUTOも自動化も無い（v0.7 段階解放）', async () => {
    await startNewCareer();
    const s = readSave();
    expect(s.unlocks.autoFeature).toBeFalsy();
    expect(s.unlocks.tactics_video).toBe(false);
    expect(screen.queryByTitle('確信')).toBeNull();
    expect(screen.queryByTitle(/^ファン/)).toBeNull();
    expect(screen.queryByTitle(/^継承結晶/)).toBeNull();
    expect(screen.queryByTitle('自動化と、あらかじめ決めておく方針')).toBeNull();
  });

  it('第2周目でも7歳の進路選択が出る（周回をまたいでも壊れない）', async () => {
    await startNewCareer();
    await advanceUntilRetirement(230);

    await passModalGuard();
    await act(async () => {
      screen.getByRole('button', { name: /5歳の春へタイムリープする/ }).click();
    });
    await act(async () => {
      screen.getByRole('button', { name: /キャリアを開始する/ }).click();
    });
    await closeTutorialIfOpen();
    await closeUnlockModalIfOpen();
    await resumeIfPaused();

    await advanceMonths(24);
    expect(readSave().pendingModal?.type).toBe('career');
  });
});

describe('オフライン進行（放置ゲームの基本機能）', () => {
  it('タブを閉じていた間も時間が進む', async () => {
    await startNewCareer();
    await advanceMonths(3);
    const before = readSave();
    const beforeMonths = before.age * 12 + before.month;

    // 2時間前にプレイしていたことにして開き直す
    cleanup();
    const twoHoursAgo = Date.now() - 2 * 60 * 60 * 1000;
    localStorage.setItem(SAVE_KEY, JSON.stringify({ ...before, lastPlayedAt: twoHoursAgo }));

    await act(async () => {
      render(<App />);
    });
    await closeTutorialIfOpen();
    await closeUnlockModalIfOpen();
    await resumeIfPaused();

    const after = readSave();
    expect(after.age * 12 + after.month).toBeGreaterThan(beforeMonths);
  });

  it('離れていた時間が短ければ進まない（リロード対策）', async () => {
    await startNewCareer();
    await advanceMonths(3);
    const before = readSave();
    const beforeMonths = before.age * 12 + before.month;

    cleanup();
    // 10秒前 = 1分未満なので無視される
    localStorage.setItem(SAVE_KEY, JSON.stringify({ ...before, lastPlayedAt: Date.now() - 10000 }));

    await act(async () => {
      render(<App />);
    });
    await closeTutorialIfOpen();
    await closeUnlockModalIfOpen();
    await resumeIfPaused();

    expect(readSave().age * 12 + readSave().month).toBe(beforeMonths);
  });

  it('進路選択に当たったらそこで止まる（勝手に選ばない）', async () => {
    await startNewCareer();
    const before = readSave();

    // 7歳の進路（24ヶ月先）を大きく越える時間を空ける
    cleanup();
    localStorage.setItem(
      SAVE_KEY,
      JSON.stringify({ ...before, lastPlayedAt: Date.now() - 10 * 60 * 60 * 1000 })
    );

    await act(async () => {
      render(<App />);
    });
    await closeTutorialIfOpen();
    await closeUnlockModalIfOpen();
    await resumeIfPaused();

    const after = readSave();
    expect(after.pendingModal?.type).toBe('career');
    // 7歳4月で止まっているはず
    expect(after.age).toBe(7);
    expect(after.month).toBe(4);
  });
});

describe('年間カレンダーと勝点による昇降格（v0.7）', () => {
  const loadWith = async (patch) => {
    await startNewCareer();
    const base = readSave();
    cleanup();
    localStorage.setItem(SAVE_KEY, JSON.stringify({ ...base, ...patch, lastPlayedAt: Date.now() }));
    await act(async () => {
      render(<App />);
    });
    await closeTutorialIfOpen();
    await closeUnlockModalIfOpen();
    await resumeIfPaused();
  };
  const strong = { tec: 40, phy: 40, iq: 40, sht: 40 };

  it('リーグ戦は月に複数試合あり、勝点がシーズンに積まれる', async () => {
    await loadWith({ age: 25, month: 2, categoryId: 9, clubName: 'J3', stats: strong });
    await advanceMonths(2);
    const s = readSave();
    expect(s.season.catId).toBe(9);
    // 3月（3試合）と4月（4試合）。2月から始めて2ヶ月進めると3月・4月を消化する
    expect(s.season.played).toBe(7);
    expect(s.season.points).toBe(s.season.w * 3 + s.season.d);
  });

  it('JFLで勝点が降格ライン（25）未満なら、年が明けると社会人リーグへ落ちる', async () => {
    await loadWith({
      age: 25,
      month: 12,
      categoryId: 8,
      clubName: 'JFL',
      stats: strong,
      season: { catId: 8, played: 30, w: 3, d: 2, l: 25, points: 11, gf: 10, ga: 50 }
    });
    await advanceMonths(1);
    const s = readSave();
    expect(s.categoryId).toBe(7);
    expect(s.lastSeason.points).toBe(11);
    expect(s.season.played).toBe(0);
  });

  it('社会人リーグで勝点が昇格ライン（38）以上なら、JFLへ上がる', async () => {
    await loadWith({
      age: 25,
      month: 12,
      categoryId: 7,
      clubName: '社会人',
      stats: strong,
      season: { catId: 7, played: 18, w: 13, d: 1, l: 4, points: 40, gf: 30, ga: 10 }
    });
    await advanceMonths(1);
    expect(readSave().categoryId).toBe(8);
  });

  it('勝点が足りていても、上位転生前は総合力だけでは大人のリーグを駆け上がらない', async () => {
    // 総合力は J1 の要求（500）を大きく超えているが、社会人リーグからは1段ずつ
    await loadWith({ age: 25, month: 3, categoryId: 7, clubName: '社会人', stats: { tec: 200, phy: 200, iq: 200, sht: 200 } });
    await advanceMonths(3);
    expect(readSave().categoryId).toBe(7);
  });
});
