import { describe, expect, it } from 'vitest';
import { pwCareerText, pwEuroText, pwMarriageText, pwRetireText, recordParallelWorld } from './parallelWorld.js';

const life = (over = {}) => ({
  gen: 3,
  age: 31,
  catName: 'J2リーグ',
  club: '架空FC',
  partner: null,
  disciple: null,
  rival: '宿敵A',
  rivalBeaten: false,
  goals: 40,
  ...over
});

describe('並行世界の記憶', () => {
  it('1周目（記憶なし）は進路・移籍・引退の文章を出さない', () => {
    const s = { playerName: 'テスト', age: 7 };
    expect(pwCareerText(null, s, 7)).toBeNull();
    expect(pwEuroText(null, s, 'イングランド')).toBeNull();
    expect(pwRetireText(null, s, 'J1リーグ')).toBeNull();
  });

  it('結婚の文章は記憶がなくても出る', () => {
    expect(pwMarriageText(null, { playerName: 'テスト', age: 26 }, '相手')).toContain('相手と結婚した');
  });

  it('人生を積むと世界の数が増え、直前の世界が上書きされる', () => {
    const m1 = recordParallelWorld(null, life());
    const m2 = recordParallelWorld(m1, life({ catName: 'J1リーグ', partner: '相手B' }));
    expect(m2.worlds).toBe(2);
    expect(m2.prevCareer).toBe('J1リーグ');
    expect(m2.lastPartner).toBe('相手B');
  });

  it('宿敵は勝った世界と負けた世界の両方を覚える', () => {
    const m1 = recordParallelWorld(null, life({ rivalBeaten: false }));
    const m2 = recordParallelWorld(m1, life({ rivalBeaten: true }));
    expect(m2.lostRivals).toContain('宿敵A');
    expect(m2.defeatedRivals).toContain('宿敵A');
  });

  it('記憶があれば進路の文章に前の世界の所属が入る', () => {
    const m = recordParallelWorld(null, life());
    const t = pwCareerText(m, { playerName: 'テスト' }, 12);
    expect(t).toContain('J2リーグ');
    expect(t).toContain('宿敵A');
  });
});
