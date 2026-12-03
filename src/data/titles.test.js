import { describe, expect, it } from 'vitest';
import { DEFAULT_TITLE_ID, earnedTitleIds, equippedTitle, TITLES } from './titles.js';

describe('称号（v0.7.1・Gemini 第5回答 §3-3）', () => {
  // オーナー「3週目で『規格外の神童』はおかしい。主人公は才能がない」
  it('1周目に持っているのは「無名の補欠候補」だけ', () => {
    expect(earnedTitleIds({ generation: 1, totalGenerations: 1 })).toEqual([DEFAULT_TITLE_ID]);
  });

  it('3周目でも、何も成し遂げていなければ等身大の称号だけ', () => {
    expect(earnedTitleIds({ totalGenerations: 3 })).toEqual(['t_nobody', 't_grinder', 't_stubborn']);
  });

  it('付けていない・持っていない称号を付けようとしても最初の称号になる', () => {
    expect(equippedTitle({ totalGenerations: 1 }).id).toBe(DEFAULT_TITLE_ID);
    expect(equippedTitle({ totalGenerations: 1, equippedTitle: 't_ed7' }).id).toBe(DEFAULT_TITLE_ID);
    expect(equippedTitle({ totalGenerations: 3, equippedTitle: 't_stubborn' }).id).toBe('t_stubborn');
  });

  it('エンディングを達成すると、その称号が手に入る', () => {
    expect(earnedTitleIds({ totalGenerations: 12, unlockedEndings: ['ed_j_legend'] })).toContain('t_ed2');
  });

  it('id が重複していない', () => {
    expect(new Set(TITLES.map((t) => t.id)).size).toBe(TITLES.length);
  });
});
