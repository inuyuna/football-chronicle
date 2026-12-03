import { describe, expect, it } from 'vitest';
import {
  annualSalary,
  appearanceChance,
  clubContract,
  applyCupResult,
  applyWorldCupGroup,
  canPlayCupRound,
  canPlayWorldCupKo,
  categoryAbove,
  categoryBelow,
  emptySeason,
  fixturesForMonth,
  isWorldCupYear,
  judgeSeason,
  LEAGUE_MONTHS,
  LEAGUES,
  leagueMatchesInMonth,
  matchBonus,
  recordLeague,
  SALARY_SCALE
} from './seasonCalendar.js';

const seasonOf = (catId, w, d, l) => {
  let s = emptySeason(catId);
  for (let i = 0; i < w; i++) s = recordLeague(s, catId, 'W');
  for (let i = 0; i < d; i++) s = recordLeague(s, catId, 'D');
  for (let i = 0; i < l; i++) s = recordLeague(s, catId, 'L');
  return s;
};

describe('年間カレンダー（v0.7 spec5 §2）', () => {
  it('どのカテゴリも、月ごとの試合数を足すと年間リーグ戦の数になる', () => {
    for (const [catId, lg] of Object.entries(LEAGUES)) {
      const sum = LEAGUE_MONTHS.reduce((a, m) => a + leagueMatchesInMonth(Number(catId), m), 0);
      expect(sum).toBe(lg.matches);
    }
  });

  it('J1は38試合で、リーグ戦だけで月3〜4試合', () => {
    const perMonth = LEAGUE_MONTHS.map((m) => leagueMatchesInMonth(11, m));
    expect(Math.min(...perMonth)).toBe(3);
    expect(Math.max(...perMonth)).toBe(4);
    expect(leagueMatchesInMonth(11, 1)).toBe(0);
  });

  it('カップ戦を全部勝ち進んでも月6試合まで（W杯の年を除く）', () => {
    for (const catId of [7, 8, 9, 10, 11, 12, 13, 15, 16, 17, 18]) {
      for (let month = 1; month <= 12; month++) {
        const f = fixturesForMonth({ catId, month, age: 25, rating: 0, cupTitles: ['asia_cc', 'euro_cc'], lastSeason: { catId, points: 999 } });
        expect(f.length, `cat${catId} ${month}月`).toBeLessThanOrEqual(6);
      }
    }
  });

  it('昇格・降格で旧W杯の段（14）には入らない', () => {
    expect(categoryAbove(13)).toBe(15);
    expect(categoryBelow(15)).toBe(13);
    expect(categoryBelow(14)).toBe(13);
    expect(categoryAbove(18)).toBe(18);
  });
});

describe('勝点による昇降格', () => {
  it('J2で76点以上なら昇格、34点未満なら降格、その間は残留', () => {
    expect(judgeSeason(seasonOf(10, 25, 1, 12), 10).verdict).toBe('promote'); // 76
    expect(judgeSeason(seasonOf(10, 25, 0, 13), 10).verdict).toBe('stay'); // 75
    expect(judgeSeason(seasonOf(10, 11, 0, 27), 10).verdict).toBe('relegate'); // 33
    expect(judgeSeason(seasonOf(10, 11, 1, 26), 10).verdict).toBe('stay'); // 34
  });

  it('勝率9%ではJFLに残れない（本人の3周目セーブの再現）', () => {
    // 30試合で3勝 = 勝点9前後
    expect(judgeSeason(seasonOf(8, 3, 2, 25), 8).verdict).toBe('relegate');
  });

  it('学生年代は勝点で動かない', () => {
    expect(judgeSeason(seasonOf(4, 18, 0, 0), 4).verdict).toBe('none');
  });

  it('途中加入は消化ペースで換算する。6試合未満なら判定しない', () => {
    expect(judgeSeason(seasonOf(9, 5, 0, 0), 9).verdict).toBe('none');
    // 19試合で勝点39 → 38試合換算で78 → 昇格
    expect(judgeSeason(seasonOf(9, 13, 0, 6), 9).verdict).toBe('promote');
  });

  it('シーズン途中でカテゴリが変わったら数え直す', () => {
    const s = recordLeague(seasonOf(8, 10, 0, 0), 9, 'L');
    expect(s.catId).toBe(9);
    expect(s.played).toBe(1);
    expect(s.points).toBe(0);
  });

  it('負けの勝利給は0', () => {
    const c = clubContract({ catId: 9, age: 25, baseReward: 85000, rating: 200, reqRating: 195 });
    expect(matchBonus(c, { result: 'L', isCup: false })).toBe(0);
  });
});

describe('カップ戦', () => {
  it('勝てば次の回戦へ、最後まで勝てば優勝', () => {
    let run;
    for (let r = 0; r < 3; r++) {
      expect(canPlayCupRound(run, r)).toBe(true);
      run = applyCupResult(run, 3, r, 'W');
    }
    expect(run.won).toBe(true);
    expect(canPlayCupRound(run, 3)).toBe(false);
  });

  it('負けたらそこで終わり。引き分けはPK次第', () => {
    expect(applyCupResult(undefined, 5, 0, 'L').out).toBe(true);
    expect(applyCupResult(undefined, 5, 0, 'D', false).out).toBe(true);
    expect(applyCupResult(undefined, 5, 0, 'D', true).round).toBe(1);
  });

  it('途中加入で前の回戦を飛ばしていたら出られない', () => {
    expect(canPlayCupRound(undefined, 2)).toBe(false);
  });

  it('天皇杯は勝ち上がるほど上のカテゴリと当たる', () => {
    const june = fixturesForMonth({ catId: 7, month: 6, age: 24, rating: 0 }).filter((f) => f.cupId === 'emperors_cup');
    const dec = fixturesForMonth({ catId: 7, month: 12, age: 24, rating: 0 }).filter((f) => f.cupId === 'emperors_cup');
    expect(dec[0].oppCatId).toBeGreaterThan(june[0].oppCatId);
  });

  it('アジア王者杯は前年の成績が無いと出られない', () => {
    const no = fixturesForMonth({ catId: 11, month: 3, age: 25, rating: 0 });
    const yes = fixturesForMonth({ catId: 11, month: 3, age: 25, rating: 0, lastSeason: { catId: 11, points: 70 } });
    expect(no.some((f) => f.cupId === 'asia_cc')).toBe(false);
    expect(yes.some((f) => f.cupId === 'asia_cc')).toBe(true);
  });
});

describe('W杯', () => {
  it('18, 22, 26… 歳の年に開催', () => {
    expect([18, 22, 26, 30, 34, 38].every(isWorldCupYear)).toBe(true);
    expect([17, 19, 20, 21, 24].some(isWorldCupYear)).toBe(false);
  });

  it('プロで代表級の総合力が無いと呼ばれない', () => {
    const weak = fixturesForMonth({ catId: 11, month: 6, age: 22, rating: 300 });
    const amateur = fixturesForMonth({ catId: 8, month: 6, age: 22, rating: 5000 });
    const ok = fixturesForMonth({ catId: 9, month: 6, age: 22, rating: 700 });
    expect(weak.some((f) => f.kind === 'intl')).toBe(false);
    expect(amateur.some((f) => f.kind === 'intl')).toBe(false);
    expect(ok.filter((f) => f.kind === 'intl')).toHaveLength(3);
  });

  it('グループで勝点4に届かなければ決勝トーナメントに出られない', () => {
    let run = applyWorldCupGroup(undefined, 'W');
    run = applyWorldCupGroup(run, 'L');
    run = applyWorldCupGroup(run, 'L');
    expect(run.out).toBe(true);
    expect(canPlayWorldCupKo(run, 0)).toBe(false);

    let ok = applyWorldCupGroup(undefined, 'W');
    ok = applyWorldCupGroup(ok, 'D');
    ok = applyWorldCupGroup(ok, 'L');
    expect(canPlayWorldCupKo(ok, 0)).toBe(true);
  });
});

describe('ベンチ', () => {
  it('チームの平均を下回ると出番が減る', () => {
    expect(appearanceChance(100, 100)).toBe(1);
    expect(appearanceChance(80, 100)).toBe(0.5);
    expect(appearanceChance(50, 100)).toBe(0.15);
  });
});

describe('クラブから入るお金（本人指示 2026-12-04）', () => {
  it('学生は試合結果に関係なく月のお小遣い。大学は仕送り', () => {
    const kids = clubContract({ catId: 0, age: 6, baseReward: 800, rating: 1, reqRating: 0 });
    expect(kids.kind).toBe('お小遣い');
    expect(kids.monthly).toBe(200);
    expect(clubContract({ catId: 6, age: 20, baseReward: 14500, rating: 1, reqRating: 58 }).kind).toBe('仕送り');
  });

  it('年俸は昨季の勝点率で決まる。負け続けた選手は基準額どまり', () => {
    const base = { catId: 9, baseReward: 85000, rating: 200, reqRating: 195 };
    const loser = annualSalary({ ...base, lastSeason: { catId: 9, played: 38, points: 3 } });
    const winner = annualSalary({ ...base, lastSeason: { catId: 9, played: 38, points: 100 } });
    const fresh = annualSalary({ ...base, lastSeason: { catId: 8, played: 30, points: 80 } });
    expect(loser).toBeLessThan(85000 * 1.2 * SALARY_SCALE);
    expect(winner).toBeGreaterThan(85000 * 4.4 * SALARY_SCALE);
    // 上がったばかりの年は勝点率0.5扱い
    expect(fresh).toBe(85000 * 3 * SALARY_SCALE);
  });

  it('ベンチ・補欠は年俸が下がる', () => {
    const base = { catId: 9, baseReward: 85000, lastSeason: null };
    expect(annualSalary({ ...base, rating: 150, reqRating: 195 })).toBe(Math.round(85000 * 3 * 0.6 * SALARY_SCALE));
    expect(annualSalary({ ...base, rating: 100, reqRating: 195 })).toBe(Math.round(85000 * 3 * 0.3 * SALARY_SCALE));
  });

  it('スポンサーなどのお金の倍率は年俸に掛かる', () => {
    const base = { catId: 9, baseReward: 85000, rating: 200, reqRating: 195, lastSeason: null };
    expect(annualSalary({ ...base, moneyMult: 1.5 })).toBe(Math.round(annualSalary(base) * 1.5));
  });

  // 本人指示 2026-12-04「年俸が数百万で勝利給が入りすぎるというのはあり得ない」
  it('勝利給は年俸の1%。カップ戦は2%、引き分けはその3割。学生は0', () => {
    const c = clubContract({ catId: 9, age: 25, baseReward: 85000, rating: 200, reqRating: 195 });
    expect(matchBonus(c, { result: 'W', isCup: false })).toBe(Math.round(c.annual * 0.01));
    expect(matchBonus(c, { result: 'W', isCup: true })).toBe(Math.round(c.annual * 0.02));
    expect(matchBonus(c, { result: 'D', isCup: false })).toBe(Math.round(c.annual * 0.003));
    // 1シーズン38試合で25勝しても、勝利給は年俸の3割に届かない
    expect(matchBonus(c, { result: 'W', isCup: false }) * 25).toBeLessThan(c.annual * 0.3);
    const kid = clubContract({ catId: 4, age: 16, baseReward: 6500, rating: 40, reqRating: 31 });
    expect(matchBonus(kid, { result: 'W', isCup: true })).toBe(0);
  });
});
