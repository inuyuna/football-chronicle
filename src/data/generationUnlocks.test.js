import { describe, expect, it } from 'vitest';
import {
  BREAKTHROUGH_UNLOCK_GEN,
  DRILL_UNLOCK_GEN,
  GEAR_UNLOCK_GEN,
  GENERATION_UNLOCKS,
  isFeatureUnlocked,
  isItemUnlocked,
  LEGACY_UNLOCK_GEN,
  newlyUnlocked,
  unlockedFeatureIds
} from './generationUnlocks.js';

describe('周回ごとの段階解放（v0.7）', () => {
  it('2周目から15周目まで、1周に1つずつ解放がある', () => {
    const gens = GENERATION_UNLOCKS.map((u) => u.gen);
    expect(gens).toEqual([2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15]);
  });

  it('どの解放にもフレーバー本文がある', () => {
    for (const u of GENERATION_UNLOCKS) {
      expect(u.flavor.length).toBeGreaterThan(40);
      expect(u.features.length).toBeGreaterThan(0);
    }
  });

  // オーナー「新要素は出てくるたびに細かく説明をしてあげて」（2026-12-04）
  it('どの解放にも使い方の説明がある', () => {
    for (const u of GENERATION_UNLOCKS) {
      expect(u.howTo?.length, u.id).toBeGreaterThan(0);
    }
  });

  it('1周目は何も解放されていない', () => {
    expect(unlockedFeatureIds(1).size).toBe(0);
    expect(isFeatureUnlocked('gear', 1)).toBe(false);
    expect(isFeatureUnlocked('conviction', 1)).toBe(false);
    expect(isFeatureUnlocked('policy_drawer', 1)).toBe(false);
  });

  it('features のキーでも引ける（自動化は12周目から）', () => {
    expect(isFeatureUnlocked('policy_drawer', 11)).toBe(false);
    expect(isFeatureUnlocked('policy_drawer', 12)).toBe(true);
    expect(isFeatureUnlocked('fans', 8)).toBe(false);
    expect(isFeatureUnlocked('fans', 9)).toBe(true);
  });

  it('上位転生を経ていれば周回数に関係なく全部開く', () => {
    expect(isFeatureUnlocked('brand', 1, 1)).toBe(true);
    expect(isItemUnlocked(BREAKTHROUGH_UNLOCK_GEN, 'smart_auto_all', 1, 1)).toBe(true);
    expect(newlyUnlocked(1, 2, 1)).toEqual([]);
  });

  it('一度でも持ったものは、周回が足りなくても開いたまま（既存セーブ互換）', () => {
    expect(isItemUnlocked(BREAKTHROUGH_UNLOCK_GEN, 'smart_auto_all', 3, 0, false)).toBe(false);
    expect(isItemUnlocked(BREAKTHROUGH_UNLOCK_GEN, 'smart_auto_all', 3, 0, true)).toBe(true);
  });

  it('全自動・資金が一気に増えるものは後半に置いてある（本人指示 2026-12-04）', () => {
    expect(BREAKTHROUGH_UNLOCK_GEN.smart_auto_all).toBeGreaterThanOrEqual(14);
    expect(BREAKTHROUGH_UNLOCK_GEN.batch_5x_train).toBeGreaterThanOrEqual(11);
    expect(LEGACY_UNLOCK_GEN.auto_drill_switcher).toBeGreaterThanOrEqual(12);
    expect(LEGACY_UNLOCK_GEN.auto_gear_agent).toBeGreaterThanOrEqual(12);
    expect(GEAR_UNLOCK_GEN.ai_schedule).toBeGreaterThanOrEqual(11);
  });

  it('1周目に使える練習は3つ', () => {
    const gen1 = Object.entries(DRILL_UNLOCK_GEN).filter(([, g]) => g <= 1);
    expect(gen1.map(([id]) => id).sort()).toEqual(['phy_drill', 'shoot_drill', 'tech_drill']);
  });

  it('newlyUnlocked は上がった周回の分だけ返す', () => {
    expect(newlyUnlocked(1, 2).map((u) => u.id)).toEqual(['gear']);
    expect(newlyUnlocked(2, 4).map((u) => u.id)).toEqual(['conviction', 'mental']);
  });
});
