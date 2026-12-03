// 称号（二つ名）。v0.7.1（Gemini 第5回答 §3-3）
//
// オーナーの指摘:
//   「3週目で『規格外の神童』はおかしい。主人公は才能がない。称号と実際のプレーカテゴリが一致しないのも変。
//     むしろ称号は何か特別な要素を解放したら選べるようにするか。」
//
// v0.7.0 までは、年齢に対する総合力の比で「規格外の神童」「世代最強の怪物」などが自動で付いていた
// （getUnrivaledRank。ファンとZONEの倍率はそのまま残し、称号としては表示しない）。
//
// ここでは、何かを成し遂げたときに称号が手に入り、手に入れた中から1つを選んで付ける。
// 最初から持っているのは等身大の3つだけ。
// 条件は既存の state の数字から毎回判定する（手に入れた記録を別に持たない）。
// 効果は付けない（Gemini 案の「装着時に格上戦の戦力+3%」などは、オーナーの判断待ち）。
//
// hidden: 手に入れるまで名前を伏せる（エンディングのネタバレになるもの）

const gens = (s) => s.totalGenerations || s.generation || 1;
const has = (list, id) => Array.isArray(list) && list.includes(id);

/** @type {{id:string, name:string, how:string, hidden?:boolean, check:(s:any)=>boolean}[]} */
export const TITLES = [
  // --- 最初から（主人公は才能がない） ---
  { id: 't_nobody', name: '無名の補欠候補', how: '最初から', check: () => true },
  { id: 't_grinder', name: '泥臭い練習生', how: '2周目に入る', check: (s) => gens(s) >= 2 },
  { id: 't_stubborn', name: '諦めの悪い凡人', how: '3周目に入る', check: (s) => gens(s) >= 3 },

  // --- 初めての出来事 ---
  { id: 't_relegated', name: '降格を知る者', how: '初めて降格する', check: (s) => has(s.achievements, 'first_relegation') },
  { id: 't_national', name: '日の丸を背負う者', how: '初めて日本代表に選ばれる', check: (s) => has(s.achievements, 'first_national') },
  {
    id: 't_giant_killer',
    name: 'ジャイアントキラー',
    how: 'プロの格上のクラブに、出場して初めて勝つ',
    check: (s) => has(s.achievements, 'first_giant_kill')
  },

  // --- 積み重ね ---
  { id: 't_10th', name: '十度目の春', how: '10周目に入る', check: (s) => gens(s) >= 10 },
  { id: 't_20th', name: '二十度目の春', how: '20周目に入る', check: (s) => gens(s) >= 20 },
  { id: 't_1000wins', name: '千勝の記憶', how: '通算1,000勝', check: (s) => (s.careerWins || 0) >= 1000 },
  { id: 't_world', name: '世界を知る者', how: '国際大会で優勝する', check: (s) => (s.intlCupsWon || 0) >= 1 },
  {
    id: 't_mentor',
    name: '名伯楽',
    how: 'どの弟子とも絆Lv5に達する',
    // 弟子は4人（App.jsx の PROTEGE_ARCHETYPES）
    check: (s) => ['ren', 'soma', 'raizo', 'kanade'].every((id) => (s.protegeBonds?.[id] || 0) >= 5)
  },

  // --- 縛り・上位転生 ---
  {
    id: 't_challenger',
    name: '縛りの求道者',
    how: '縛りチャレンジを1つ制覇する',
    check: (s) => (s.completedChallenges || []).length >= 1
  },
  {
    id: 't_ascetic',
    name: '無一文の求道神',
    how: '縛りチャレンジ「無一文の求道神」を制覇する',
    hidden: true,
    check: (s) => has(s.completedChallenges, 'ch_ascetic_god')
  },
  {
    id: 't_ascended',
    name: '輪廻を越えた者',
    how: '上位転生する',
    check: (s) => (s.ascensionCount || 0) >= 1
  },

  // --- エンディング（名前はエンディングのネタバレになるので伏せる） ---
  { id: 't_ed1', name: '郷土の英雄', how: 'エンディング ED1', hidden: true, check: (s) => has(s.unlockedEndings, 'ed_hometown') },
  { id: 't_ed2', name: 'Jの伝説', how: 'エンディング ED2', hidden: true, check: (s) => has(s.unlockedEndings, 'ed_j_legend') },
  { id: 't_ed3', name: '欧州の王者', how: 'エンディング ED3', hidden: true, check: (s) => has(s.unlockedEndings, 'ed_euro_king') },
  { id: 't_ed4', name: 'W杯の覇者', how: 'エンディング ED4', hidden: true, check: (s) => has(s.unlockedEndings, 'ed_world_myth') },
  { id: 't_ed5', name: '不老の鉄人', how: 'エンディング ED5', hidden: true, check: (s) => has(s.unlockedEndings, 'ed_eternal_50') },
  { id: 't_ed6', name: '親子二代', how: 'エンディング ED6', hidden: true, check: (s) => has(s.unlockedEndings, 'ed_parent_child') },
  { id: 't_ed7', name: '銀河の最高神', how: 'エンディング ED7', hidden: true, check: (s) => has(s.unlockedEndings, 'ed_cosmic_god') }
];

export const DEFAULT_TITLE_ID = 't_nobody';

/** 手に入れた称号の id の一覧 */
export function earnedTitleIds(s) {
  return TITLES.filter((t) => {
    try {
      return t.check(s || {});
    } catch {
      return false;
    }
  }).map((t) => t.id);
}

/** 付けている称号。付けたものを失っていたら（ありえないが）最初の称号に戻す */
export function equippedTitle(s) {
  const earned = earnedTitleIds(s);
  const id = earned.includes(s?.equippedTitle) ? s.equippedTitle : DEFAULT_TITLE_ID;
  return TITLES.find((t) => t.id === id);
}
