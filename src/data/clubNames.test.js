import { describe, expect, it } from 'vitest';
import { CLUB_NAME_POOLS, pickClubName } from './clubNames.js';

describe('所属チーム・学校の名前（オーナー指示 2026-12-04）', () => {
  it('どの枠も架空の候補を複数持つ', () => {
    for (const [slot, pool] of Object.entries(CLUB_NAME_POOLS)) {
      expect(pool.length, slot).toBeGreaterThanOrEqual(3);
      expect(new Set(pool).size, slot).toBe(pool.length);
    }
  });

  it('同じ周回・同じ枠なら同じ名前。周回が変われば候補の中で変わりうる', () => {
    expect(pickClubName('cat2', 5)).toBe(pickClubName('cat2', 5));
    const seen = new Set(Array.from({ length: 30 }, (_, g) => pickClubName('cat2', g + 1)));
    expect(seen.size).toBeGreaterThan(1);
    for (const n of seen) expect(CLUB_NAME_POOLS.cat2).toContain(n);
  });

  it('プレイヤーが付けた名前が最優先。候補の無い枠は fallback', () => {
    expect(pickClubName('cat2', 5, { cat2: '母校' })).toBe('母校');
    expect(pickClubName('cat15', 5, {}, 'ギャラクシーXI')).toBe('ギャラクシーXI');
  });
});
