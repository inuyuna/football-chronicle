// v0.7 年間大会カレンダーと勝点による昇降格。
//
// 仕様の出典: docs/gemini/2026-12-04_gemini_spec5.md §2（本人承認 2026-12-04）
//
// それまでは「2ヶ月に1試合」「6月と12月がカップ」「試合のたびに総合力で昇降格」だった。
// 本人のテストプレイ（3周目終了時点のセーブ）で次の2つが出た:
//   - 負けても賞金が出るので、勝率9%のままJFLで16年稼ぎ続けられた
//   - 総合力だけで上がるので、3周目でJ1に入って勝てないまま居続けた
// 勝ち負けがシーズンの勝点に積み上がり、それで居場所が決まる形に変える。
//
// ここは React に依存しない純粋な関数とデータだけを置く。試合そのものの計算は App.jsx。

// ---- 1試合あたりの係数（spec5 §2-1-3） ----
// 年6試合（2ヶ月に1回）から、リーグ戦だけで年12〜38試合に増える。
// 1試合あたりの獲得量をこの係数で割り引いてインフレを止める。
//
// お金は v0.7.1 から「年俸が柱、勝利給は年俸の1%」（下の「クラブから入るお金」）。
// ここの係数はお金には使わない。
export const MATCH_GAIN_SCALE = 0.35; // 確信・ファン・ゲノムの出場数・ZONE
// 勝ち・引き分け・負けの勝利給の比率。負けは0（spec5 §2-1-3）
export const DRAW_REWARD_RATIO = 0.3;
export const LOSS_REWARD_RATIO = 0;

export const POINTS = { W: 3, D: 1, L: 0 };

// リーグ戦は2月〜12月の11ヶ月。1月はオフで、シーズンの判定をする月。
export const LEAGUE_MONTHS = [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];
// 11で割り切れない分を足していく月の順番。
// カップ戦の回戦が少ない月から先に足して、月の試合数を5前後に収める。
const EXTRA_ORDER = [4, 5, 6, 2, 7, 3, 8, 9, 10, 11, 12];

// 旧「W杯日本代表・世界頂点」の段。所属カテゴリとしては使わない。
// 既存セーブの互換のためにデータは残し、W杯の相手の強さとして使う。
export const NATIONAL_TEAM_CATEGORY = 14;

// カテゴリごとの年間リーグ戦の数と、勝点ライン。
// promote: 以上ならシーズン後に1つ上へ / relegate: 未満なら1つ下へ。
// null は判定しない（学生年代は進路選択で動く）。
export const LEAGUES = {
  0: { matches: 12, promote: null, relegate: null },
  1: { matches: 14, promote: null, relegate: null },
  2: { matches: 16, promote: null, relegate: null },
  3: { matches: 18, promote: null, relegate: null },
  4: { matches: 18, promote: null, relegate: null },
  5: { matches: 22, promote: null, relegate: null },
  6: { matches: 22, promote: null, relegate: null },
  7: { matches: 18, promote: 38, relegate: 14 },
  8: { matches: 30, promote: 62, relegate: 25 },
  9: { matches: 38, promote: 74, relegate: 32 },
  10: { matches: 38, promote: 76, relegate: 34 },
  11: { matches: 38, promote: 80, relegate: 36 },
  12: { matches: 34, promote: 72, relegate: 30 },
  13: { matches: 38, promote: 82, relegate: 36 },
  // 既存セーブで ここに居る人のためだけの値（CCと同じ）
  14: { matches: 38, promote: 82, relegate: 36 },
  15: { matches: 38, promote: 85, relegate: 38 },
  16: { matches: 38, promote: 88, relegate: 40 },
  17: { matches: 38, promote: 90, relegate: 42 },
  18: { matches: 38, promote: null, relegate: 45 }
};

export const leagueOf = (catId) => LEAGUES[catId] || LEAGUES[0];

export const leagueMatchesInMonth = (catId, month) => {
  if (!LEAGUE_MONTHS.includes(month)) return 0;
  const n = leagueOf(catId).matches;
  const base = Math.floor(n / LEAGUE_MONTHS.length);
  const extra = n - base * LEAGUE_MONTHS.length;
  return base + (EXTRA_ORDER.indexOf(month) < extra ? 1 : 0);
};

// その月より前に消化しているはずのリーグ戦の数（第何節かの表示用）
export const leagueMatchesBefore = (catId, month) => {
  let sum = 0;
  for (const m of LEAGUE_MONTHS) {
    if (m >= month) break;
    sum += leagueMatchesInMonth(catId, m);
  }
  return sum;
};

// 昇格・降格で動く先。旧W杯の段（14）は飛ばす。
export const categoryAbove = (catId) => (catId === 13 ? 15 : Math.min(18, catId + 1));
export const categoryBelow = (catId) => (catId === 15 || catId === 14 ? 13 : Math.max(0, catId - 1));

// ---- カップ戦 ----
// months[i] が i回戦の開催月。途中からそのカテゴリに入った場合、
// すでに過ぎた回戦があればその大会には出られない（1回戦から順に勝ち上がる）。
//
// 実在の大会名・スポンサー名は使わない（リーグカップ等は一般名詞にしてある）。
export const CUPS = [
  { id: 'kids_cup', name: '地域キッズ大会', cats: [0], months: [8, 8, 8] },
  { id: 'junior_cup', name: '全国少年サッカー大会', cats: [1], months: [7, 7, 8, 8, 8] },
  { id: 'jhs_cup', name: '中学総体', cats: [2], months: [7, 7, 8, 8, 8] },
  { id: 'clubyouth_cup', name: 'クラブユース選手権', cats: [3], months: [7, 7, 8, 8, 8] },
  { id: 'hs_cup', name: '高校選手権', cats: [4], months: [11, 11, 12, 12, 12, 12] },
  { id: 'youth_cup', name: '全国ユース選手権', cats: [5], months: [11, 11, 12, 12, 12, 12] },
  { id: 'uni_cup', name: '全日本大学選手権', cats: [6], months: [12, 12, 12, 12] },
  {
    id: 'emperors_cup',
    name: '天皇杯',
    cats: [6, 7, 8, 9, 10, 11],
    months: [5, 6, 8, 9, 11, 12],
    // 勝ち上がるほど上のカテゴリと当たる。アマチュアがJ1と当たるのはここだけ
    oppCat: (catId, round) => Math.min(11, catId + Math.floor(round * 0.6))
  },
  { id: 'league_cup', name: 'リーグカップ', cats: [9, 10, 11], months: [3, 4, 7, 8, 10] },
  { id: 'euro_domestic_cup', name: '国内カップ', cats: [12, 13, 14], months: [3, 4, 9, 10, 11] },
  {
    id: 'asia_cc',
    name: 'アジアチャンピオンカップ',
    cats: [11],
    months: [2, 3, 7, 9, 10, 11],
    // 前年に同じリーグで上位（優勝ラインの8割以上）だったクラブだけが出る
    qualify: (ctx) => qualifiedByLastSeason(ctx),
    oppCat: (catId, round) => (round >= 4 ? 12 : 11)
  },
  {
    id: 'euro_cc',
    name: '欧州チャンピオンカップ',
    cats: [12, 13, 14],
    months: [2, 3, 7, 9, 10, 11],
    qualify: (ctx) => qualifiedByLastSeason(ctx),
    oppCat: () => 13
  },
  {
    id: 'club_world',
    name: 'クラブ世界一決定戦',
    cats: [11, 12, 13, 14],
    months: [12, 12],
    // その年に大陸王者になったクラブだけ
    qualify: (ctx) => (ctx.cupTitles || []).some((id) => id === 'asia_cc' || id === 'euro_cc'),
    oppCat: (catId, round) => (round >= 1 ? 14 : 13)
  },
  { id: 'galaxy_cup', name: '銀河カップ', cats: [15], months: [3, 5, 9, 11, 12] },
  { id: 'divine_cup', name: '神域カップ', cats: [16], months: [3, 5, 9, 11, 12] },
  { id: 'council_cup', name: '評議会杯', cats: [17], months: [3, 5, 9, 11, 12] },
  { id: 'cosmic_final', name: '全宇宙統一王者決定戦', cats: [18], months: [3, 5, 9, 11, 12] }
];

export const cupById = (id) => CUPS.find((c) => c.id === id) || (id === WORLD_CUP.id ? WORLD_CUP : null);

function qualifiedByLastSeason(ctx) {
  const last = ctx.lastSeason;
  if (!last || last.catId !== ctx.catId) return false;
  const line = leagueOf(ctx.catId).promote;
  return line != null && last.points >= line * 0.8;
}

// ---- W杯（代表） ----
// 18, 22, 26, 30… 歳の年に開催（spec5 §2-1-4）。所属クラブがどこでも日本代表として出る。
// 6月にグループリーグ3試合、7月に決勝トーナメント4試合。
export const WORLD_CUP = {
  id: 'world_cup',
  name: 'W杯',
  groupMonth: 6,
  groupMatches: 3,
  // グループで勝点4以上なら決勝トーナメントへ
  groupAdvancePoints: 4,
  koMonth: 7,
  koOppCats: [12, 13, 13, 14],
  groupOppCat: 12
};
// 代表に呼ばれる条件: プロ（J3以上）に所属していて、J1の要求総合力の1.2倍以上
export const NATIONAL_TEAM_MIN_CAT = 9;
export const NATIONAL_TEAM_RATING = 600;

export const isWorldCupYear = (age) => age >= 18 && (age - 18) % 4 === 0;

// ---- その月の試合の一覧 ----
// ctx: { catId, month, age, rating, lastSeason, cupRun, cupTitles }
// 返り値の各要素:
//   { kind: 'league', matchday, oppCatId }
//   { kind: 'cup', cupId, round, oppCatId }
//   { kind: 'intl', stage: 'group'|'ko', round, oppCatId }
// 実際に出られるか（前の回戦で負けていないか）は、消化しながら呼び出し側が見る。
export function fixturesForMonth(ctx) {
  const { catId, month } = ctx;
  const out = [];

  const n = leagueMatchesInMonth(catId, month);
  const before = leagueMatchesBefore(catId, month);
  for (let i = 0; i < n; i++) {
    out.push({ kind: 'league', matchday: before + i + 1, oppCatId: catId });
  }

  for (const cup of CUPS) {
    if (!cup.cats.includes(catId)) continue;
    if (cup.qualify && !cup.qualify(ctx)) continue;
    cup.months.forEach((m, round) => {
      if (m !== month) return;
      out.push({
        kind: 'cup',
        cupId: cup.id,
        round,
        oppCatId: cup.oppCat ? cup.oppCat(catId, round) : catId
      });
    });
  }

  if (isWorldCupYear(ctx.age)) {
    if (month === WORLD_CUP.groupMonth && isCalledUp(ctx)) {
      for (let i = 0; i < WORLD_CUP.groupMatches; i++) {
        out.push({ kind: 'intl', stage: 'group', round: i, oppCatId: WORLD_CUP.groupOppCat });
      }
    }
    if (month === WORLD_CUP.koMonth) {
      WORLD_CUP.koOppCats.forEach((oppCatId, round) => {
        out.push({ kind: 'intl', stage: 'ko', round, oppCatId });
      });
    }
  }

  return out;
}

export const isCalledUp = (ctx) =>
  ctx.catId >= NATIONAL_TEAM_MIN_CAT && (ctx.rating || 0) >= NATIONAL_TEAM_RATING;

// ---- シーズンの記録 ----
export const emptySeason = (catId) => ({ catId, played: 0, w: 0, d: 0, l: 0, points: 0, gf: 0, ga: 0 });

// res: 'W' | 'D' | 'L'
export function recordLeague(season, catId, res, gf = 0, ga = 0) {
  // シーズン途中でカテゴリが変わったら（進路選択・卒業）、そこから数え直す
  const base = season && season.catId === catId ? season : emptySeason(catId);
  return {
    ...base,
    played: base.played + 1,
    w: base.w + (res === 'W' ? 1 : 0),
    d: base.d + (res === 'D' ? 1 : 0),
    l: base.l + (res === 'L' ? 1 : 0),
    points: base.points + POINTS[res],
    gf: base.gf + gf,
    ga: base.ga + ga
  };
}

// シーズン終了時の判定。
// 途中加入でリーグ戦の数が足りない場合は、消化した試合のペースで全試合ぶんに換算する。
// 6試合未満しか戦っていなければ判定しない（数字が荒すぎる）。
export function judgeSeason(season, catId) {
  const lg = leagueOf(catId);
  if (!season || season.catId !== catId) return { verdict: 'none', projected: 0 };
  if (lg.promote == null && lg.relegate == null) return { verdict: 'none', projected: season.points };
  if (season.played < Math.min(6, lg.matches)) return { verdict: 'none', projected: season.points };
  const projected = season.played >= lg.matches
    ? season.points
    : Math.round((season.points * lg.matches) / season.played);
  if (lg.promote != null && projected >= lg.promote) return { verdict: 'promote', projected };
  if (lg.relegate != null && projected < lg.relegate) return { verdict: 'relegate', projected };
  return { verdict: 'stay', projected };
}

// ---- カップの勝ち上がり ----
// run: { round, out, won } / 引き分けはPK（pkWin）で決める
export function applyCupResult(run, cupRoundCount, round, res, pkWin = false) {
  const cur = run || { round: 0, out: false, won: false };
  const advanced = res === 'W' || (res === 'D' && pkWin);
  if (!advanced) return { ...cur, out: true };
  const next = round + 1;
  return { ...cur, round: next, won: next >= cupRoundCount };
}

// その回戦に出られるか。途中加入で前の回戦を飛ばしている場合も出られない
export const canPlayCupRound = (run, round) => {
  const cur = run || { round: 0, out: false, won: false };
  return !cur.out && !cur.won && cur.round === round;
};

// ---- W杯 ----
// run: { called, groupPts, groupPlayed, round, out, won }
export function applyWorldCupGroup(run, res) {
  const cur = run || { called: true, groupPts: 0, groupPlayed: 0, round: 0, out: false, won: false };
  const groupPts = cur.groupPts + POINTS[res];
  const groupPlayed = cur.groupPlayed + 1;
  const done = groupPlayed >= WORLD_CUP.groupMatches;
  return {
    ...cur,
    called: true,
    groupPts,
    groupPlayed,
    out: done && groupPts < WORLD_CUP.groupAdvancePoints
  };
}

export const canPlayWorldCupKo = (run, round) =>
  Boolean(run?.called) &&
  run.groupPlayed >= WORLD_CUP.groupMatches &&
  !run.out &&
  !run.won &&
  run.round === round;

// ---- ベンチ ----
// チームの平均（＝カテゴリの要求総合力）を下回るとベンチに回り、出番が減る（spec5 §2）。
// 出なかった試合もチームは戦うので、勝点は積まれる（結果はそのカテゴリの並み）。
export function appearanceChance(rating, reqRating) {
  const ratio = rating / Math.max(3, reqRating || 0);
  if (ratio >= 0.95) return 1;
  if (ratio >= 0.72) return 0.5;
  return 0.15;
}

// 自分が出ていない試合のチームの結果。そのカテゴリの並みのクラブとして扱う
export function benchResult(rand) {
  if (rand < 0.4) return { res: 'W', gf: 1, ga: 0 };
  if (rand < 0.67) return { res: 'D', gf: 1, ga: 1 };
  return { res: 'L', gf: 0, ga: 1 };
}

// ---- クラブから入るお金（本人指示 2026-12-04） ----
// 「年俸の欄も欲しい」「少年、中高生のうちは試合結果とかに関わらず『月のお小遣い』の扱いで」
//
// 学生年代（キッズ〜大学）: 毎月決まった額。試合の勝ち負けでは1円も変わらない。大学だけ「仕送り」と呼ぶ。
// 社会人リーグ以上: 年俸。毎年1月（またはカテゴリが変わったとき）に決め直し、月割りで入る。
//   年俸 = カテゴリの基準額 × (1 + 4 × 昨季の勝点率) × 序列
//   勝点率 = 勝点 ÷ (3 × 試合数)。初年度・カテゴリが変わった年は 0.5 とみなす。
//   序列: スタメン（要求の95%以上）1.0 / ベンチ 0.6 / 補欠 0.3
//
// v0.7.1（本人指示 2026-12-04「お金のリアルさはある程度追及。年俸が数百万で勝利給が入りすぎるというのはあり得ない」）:
//   v0.7.0 は勝利給が1シーズンで年俸の4〜6倍入っていた（14周目のセーブで実測。src/measure/lifecurve.measure.jsx）。
//   勝利給にだけスポンサー等のお金の倍率・連勝・MOM・カップ2.1倍が掛かっていたのが原因。
//   - 年俸 ×SALARY_SCALE ×お金の倍率（スポンサー・ゲノム・お守りなど）。倍率は年俸の側に掛ける
//   - 勝利給 = 年俸 × 1%（カップ戦・国際試合は2%、引き分けはその3割）。連勝・MOMの上乗せは無し
//   1シーズン（勝ち20〜25）の勝利給は年俸の2〜3割。Jリーグの選手の契約に近い比率。
//   年俸＋勝利給の合計は、1周目（倍率1）で旧方式とほぼ同じ、倍率の高い周回で1割ほど増える。
export const SALARY_SCALE = 2;
export const WIN_BONUS_RATIO = 0.01;
export const CUP_BONUS_MULT = 2;
export const STUDENT_MAX_CAT = 6;
// 1ヶ月あたり、カテゴリ基準額の25%（年3.0倍）。旧方式の学生の試合賞金は、勝率0%で年1.2倍・勝率50%で年3.85倍。
// 4割（年4.8倍）だと1周目の負けている子どもの収入が4倍になるので、平均より少し下に置いた
export const ALLOWANCE_RATIO = 0.25;
export const isStudentCategory = (catId) => catId <= STUDENT_MAX_CAT;
export const monthlyAllowance = (baseReward) => Math.round((baseReward || 0) * ALLOWANCE_RATIO);

export function salaryRole(rating, reqRating) {
  const ratio = rating / Math.max(3, reqRating || 0);
  if (ratio >= 0.95) return 1;
  if (ratio >= 0.72) return 0.6;
  return 0.3;
}

export function annualSalary({ catId, baseReward, rating, reqRating, lastSeason, moneyMult = 1 }) {
  let perf = 0.5;
  if (lastSeason && lastSeason.catId === catId && lastSeason.played >= 6) {
    perf = Math.max(0, Math.min(1, lastSeason.points / (3 * lastSeason.played)));
  }
  return Math.round((baseReward || 0) * (1 + 4 * perf) * salaryRole(rating, reqRating) * SALARY_SCALE * moneyMult);
}

// 1試合の勝利給。学生（お小遣い・仕送り）は0
export function matchBonus(contract, { result, isCup }) {
  if (!contract || contract.kind !== '年俸') return 0;
  const byResult = result === 'W' ? 1 : result === 'D' ? DRAW_REWARD_RATIO : 0;
  return Math.round(contract.annual * WIN_BONUS_RATIO * byResult * (isCup ? CUP_BONUS_MULT : 1));
}

// その月にクラブから入るお金の契約。age（＝シーズン）とカテゴリが変わったら決め直す
export function clubContract({ catId, age, baseReward, rating, reqRating, lastSeason, moneyMult = 1 }) {
  if (isStudentCategory(catId)) {
    const monthly = monthlyAllowance(baseReward);
    return { catId, age, kind: catId === STUDENT_MAX_CAT ? '仕送り' : 'お小遣い', monthly, annual: monthly * 12 };
  }
  const annual = annualSalary({ catId, baseReward, rating, reqRating, lastSeason, moneyMult });
  return { catId, age, kind: '年俸', monthly: Math.round(annual / 12), annual, moneyMult };
}
