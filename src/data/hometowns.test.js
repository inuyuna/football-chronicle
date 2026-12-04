import { describe, expect, it } from 'vitest';
import { pickClubName } from './clubNames.js';
import {
  HOMETOWNS,
  getHometown,
  homeClubNameOf,
  hometownLabel,
  localizeName
} from './hometowns.js';

describe('hometowns', () => {
  it('47都道府県がそろっていて、id と都道府県名が重複しない', () => {
    expect(HOMETOWNS).toHaveLength(47);
    expect(new Set(HOMETOWNS.map((h) => h.id)).size).toBe(47);
    expect(new Set(HOMETOWNS.map((h) => h.pref)).size).toBe(47);
    expect(new Set(HOMETOWNS.map((h) => h.town)).size).toBe(47);
  });

  it('地元を決めていなければ名前はそのまま（v0.7.1 までのセーブ）', () => {
    expect(localizeName('県立蒼空高校', null)).toBe('県立蒼空高校');
    expect(localizeName('蒼空市立第一中学校サッカー部', 'unknown')).toBe('蒼空市立第一中学校サッカー部');
    expect(hometownLabel(null)).toBe('蒼空市');
  });

  it('蒼空を町の名前に、県立を都道府県の種類に置き換える', () => {
    expect(localizeName('県立蒼空高校', 'tokyo')).toBe('都立青嵐高校');
    expect(localizeName('蒼空市立第一中学校サッカー部', 'tokyo')).toBe('青嵐区立第一中学校サッカー部');
    expect(localizeName('県立蒼空高校', 'hokkaido')).toBe('道立雪原台高校');
    expect(localizeName('県立蒼空高校', 'osaka')).toBe('府立浪花台高校');
    expect(localizeName('ブルースカイ蒼空', 'aomori')).toBe('ブルースカイ林檎坂');
    expect(localizeName('FCシュタインハーフェン', 'aomori')).toBe('FCシュタインハーフェン');
  });

  it('プレイヤーが付けた名前は置き換えない', () => {
    expect(pickClubName('cat9', 3, { cat9: '蒼空ドリームズ' }, '蒼空FC', 'aomori')).toBe('蒼空ドリームズ');
    expect(pickClubName('no_pool', 3, {}, '蒼空FC', 'aomori')).toBe('林檎坂FC');
  });

  it('地元クラブの名前は、変えていなければ町の名前から作る', () => {
    expect(homeClubNameOf({ hometown: 'okinawa' })).toBe('珊瑚浜FC');
    expect(homeClubNameOf({ hometown: 'okinawa', homeClubName: '蒼空FC' })).toBe('珊瑚浜FC');
    expect(homeClubNameOf({ hometown: 'okinawa', homeClubName: 'マイクラブ' })).toBe('マイクラブ');
    expect(homeClubNameOf({})).toBe('蒼空FC');
    expect(getHometown('kyoto')?.prefKind).toBe('府');
  });
});
