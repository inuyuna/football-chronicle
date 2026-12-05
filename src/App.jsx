import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  Zap,
  HelpCircle,
  Dna,
  Flame,
  Swords,
  Users,
  Globe,
  Crown,
  Sparkles,
  Award,
  Shield,
  Target,
  Download,
  Upload,
  RotateCcw,
  Trophy,
  Compass,
  MessageSquareQuote,
  Bot,
  GraduationCap,
  Lock,
  TrendingUp,
  Heart,
  CheckSquare
} from 'lucide-react';
import { formatYen, formatNum } from './lib/format.js';
import { calcBulkPurchase, calcBulkSingleResource } from './lib/purchase.js';
import { createSeed, nextRandom } from './lib/rng.js';
import { overCapDiminishing, overCapRatio } from './lib/growth.js';
import { GROWTH_SOFTCAP, POWER_SOFTCAP, softcap } from './lib/softcap.js';
import {
  AFFECTION_MARRY,
  AFFECTION_MAX,
  AFFECTION_PER_DATE,
  ROMANCE_FLAVOR,
  reachedMilestone
} from './data/romanceEvents.js';
import { ENDING_FLAVOR, ascensionFlavor, timeLeapFlavor } from './data/flavorText.js';
import {
  pwCareerText,
  pwEuroText,
  pwMarriageText,
  pwRetireText,
  recordParallelWorld
} from './data/parallelWorld.js';
import { CLUB_NAME_MAX_LEN, pickClubName } from './data/clubNames.js';
import {
  DEFAULT_HOME_CLUB_NAME,
  HOMETOWN_REGIONS,
  HOMETOWNS,
  getHometown,
  homeClubNameOf,
  hometownLabel
} from './data/hometowns.js';
import { earnedTitleIds, equippedTitle, TITLES } from './data/titles.js';
import {
  BREAKTHROUGH_UNLOCK_GEN,
  GEAR_UNLOCK_GEN,
  GENERATION_UNLOCKS,
  isFeatureUnlocked,
  isItemUnlocked,
  LEGACY_UNLOCK_GEN,
  newlyUnlocked,
  progressGen
} from './data/generationUnlocks.js';
import {
  appearanceChance,
  applyCupResult,
  applyWorldCupGroup,
  benchResult,
  canPlayCupRound,
  canPlayWorldCupKo,
  categoryAbove,
  categoryBelow,
  clubContract,
  cupById,
  emptySeason,
  fixturesForMonth,
  isStudentCategory,
  judgeSeason,
  leagueOf,
  MATCH_GAIN_SCALE,
  matchBonus,
  NATIONAL_TEAM_CATEGORY,
  recordLeague,
  WORLD_CUP
} from './data/seasonCalendar.js';

const SAVE_KEY = 'football_chronicle_v0_12_save';
// セーブの形式の版（v1.0〜）。キーは互換のため据え置き、形式の変更はこの番号で見分ける。
// 0（＝この値がない）は v1.0 より前のセーブ。形式を変えたら上げて、読み込み時の移行を足す
const SAVE_FORMAT_VERSION = 1;
// スマホの実況ティッカーで、普通のログに上書きさせない種類と、その最低表示時間
const TICKER_IMPORTANT_TYPES = ['levelup', 'story'];
const TICKER_LOCK_MS = 4000;

// --- 1周目のチュートリアル（v1.0・Gemini 第9回答 §3、第10回答 §1-3） ---
// 1周目（上位転生前・通算1周目）だけ出す。1〜3は始めた直後に順番に、4〜7はその場面が来たときに1回ずつ出す。
// 吹き出しが出ている間は時間を止める。target は画面の要素に付けた data-tutorial の値
const FIRST_LIFE_TUTORIAL = [
  {
    id: 1,
    target: 'stats',
    title: 'これが君の能力',
    text: '君はサッカーが大好きだが、才能はゼロの少年だ。まずは練習で体を動かそう。'
  },
  {
    id: 2,
    target: 'drill',
    title: '練習する',
    text: 'ここをタップして練習しよう。体力を消費して、少しずつ能力が伸びる。',
    waitForAction: true
  },
  {
    id: 3,
    target: 'speed',
    title: '時間を進める',
    text: '時間が進むと月日が流れ、試合は大会日程どおり自動で行われる。ここで時間を止めたり、速さを変えたりできる。'
  },
  {
    id: 4,
    target: 'log',
    title: '初めての試合',
    text: '初めての試合だ。最初は全く歯が立たないが、試合に出ることで経験が積み上がる。結果はここに流れる。'
  },
  {
    id: 5,
    target: 'capbar',
    title: '才能の器',
    text: 'この白い線が、いまの君の「才能の器」だ。これを超えると、成長が極端に鈍くなる。'
  },
  {
    id: 6,
    target: 'career',
    title: '進路を選ぶ',
    text: '年齢を重ねると、進学やクラブを選ぶ時が来る。自分の道を選ぼう。'
  },
  {
    id: 7,
    target: 'leap',
    title: '最初の人生の終わり',
    text: '才能のない最初の人生はここで終わる。だが君には「記憶を持ったまま5歳へ戻る力」がある。2周目からが本当の始まりだ。'
  }
];
const isTutorialLife = (s) => (s?.totalGenerations || s?.generation || 1) === 1 && (s?.ascensionCount || 0) === 0;

// 吹き出し。指す要素の位置を測り、その上か下に出す。要素が見えないときは画面の上に出す
function TutorialPopup({ step, total, onNext, onSkip }) {
  const [rect, setRect] = useState(null);
  useEffect(() => {
    const measure = () => {
      const els = [...document.querySelectorAll(`[data-tutorial="${step.target}"]`)];
      const el = els.find((e) => {
        const r = e.getBoundingClientRect();
        return r.width > 0 && r.height > 0;
      });
      if (!el) {
        setRect(null);
        return;
      }
      const r = el.getBoundingClientRect();
      setRect((prev) =>
        prev && prev.top === r.top && prev.left === r.left && prev.width === r.width && prev.height === r.height
          ? prev
          : { top: r.top, left: r.left, width: r.width, height: r.height }
      );
    };
    // 指す先が画面の外（スマホで下の方にある練習ボタンなど）なら、見える位置までスクロールする
    const first = [...document.querySelectorAll(`[data-tutorial="${step.target}"]`)].find(
      (e) => e.getBoundingClientRect().width > 0
    );
    if (first) {
      const r0 = first.getBoundingClientRect();
      if (r0.top < 0 || r0.bottom > window.innerHeight) first.scrollIntoView({ block: 'center' });
    }
    measure();
    const timer = setInterval(measure, 250);
    window.addEventListener('resize', measure);
    return () => {
      clearInterval(timer);
      window.removeEventListener('resize', measure);
    };
  }, [step.target]);

  const vw = typeof window !== 'undefined' ? window.innerWidth : 800;
  const vh = typeof window !== 'undefined' ? window.innerHeight : 600;
  const popW = Math.min(320, vw - 16);
  const popH = 150;
  let popTop = 8;
  let arrow = null;
  if (rect) {
    const below = rect.top + rect.height + 10;
    const above = rect.top - 10 - popH;
    if (below + popH <= vh - 8) {
      popTop = below;
      arrow = 'up';
    } else if (above >= 8) {
      popTop = above;
      arrow = 'down';
    } else {
      popTop = Math.max(8, Math.min(vh - popH - 8, below));
    }
  }
  const centerX = rect ? rect.left + rect.width / 2 : vw / 2;
  const popLeft = Math.max(8, Math.min(vw - popW - 8, centerX - popW / 2));
  const arrowLeft = Math.max(12, Math.min(popW - 24, centerX - popLeft - 8));

  return (
    <>
      {rect && (
        <div
          className="fixed z-[60] pointer-events-none border-2 border-amber-400 shadow-[0_0_0_4px_rgba(251,191,36,0.25)]"
          style={{ top: rect.top - 3, left: rect.left - 3, width: rect.width + 6, height: rect.height + 6 }}
        />
      )}
      <div
        role="dialog"
        aria-label={`チュートリアル ${step.id}/${total}：${step.title}`}
        className="fixed z-[61] bg-slate-900 border-2 border-amber-400 p-2 text-[11px] text-slate-100 shadow-xl"
        style={{ top: popTop, left: popLeft, width: popW }}
      >
        {arrow && (
          <div
            className={`absolute w-0 h-0 border-x-8 border-x-transparent ${
              arrow === 'up' ? 'bottom-full border-b-8 border-b-amber-400' : 'top-full border-t-8 border-t-amber-400'
            }`}
            style={{ left: arrowLeft }}
          />
        )}
        <div className="flex items-center justify-between gap-2 mb-1">
          <span className="font-bold text-amber-300">
            {arrow === 'down' ? '👇' : '👆'} {step.title}
          </span>
          <span className="font-mono text-[9px] text-slate-500">
            {step.id}/{total}
          </span>
        </div>
        <p className="leading-relaxed">{step.text}</p>
        <div className="mt-1.5 flex items-center justify-between gap-2">
          <button
            onClick={onSkip}
            className="text-[9px] text-slate-500 hover:text-slate-300 underline cursor-pointer"
          >
            チュートリアルを閉じる
          </button>
          {step.waitForAction ? (
            <span className="text-[9px] text-amber-200">枠の中をタップ</span>
          ) : (
            <button
              onClick={onNext}
              className="px-3 py-1 bg-amber-600 hover:bg-amber-500 text-slate-950 font-bold cursor-pointer"
            >
              {step.id === FIRST_LIFE_TUTORIAL.length ? 'わかった' : '次へ'}
            </button>
          )}
        </div>
      </div>
    </>
  );
}
const LEGACY_SAVE_KEYS = [
  'football_chronicle_v19_save',
  'football_chronicle_v18_save',
  'football_chronicle_v17_save',
  'football_chronicle_v16_save',
  'football_chronicle_v14_save',
  'football_chronicle_v13_save'
];
const CURRENT_TUTORIAL_VERSION = 15;

// 周回ごとに能力上限の土台が何倍になるか。
//
// もとは 7.0 + (generation-1) * 1.1 の足し算だったが、カテゴリの必要総合力は
// 58→82→125→195→310→500→850 と掛け算で伸びるので、足し算では永久に
// 追いつけなかった（12周してもカテゴリが1段も上がらない）。
// 実測の根拠は docs/BALANCE_LOG.md。
//
// v0.4 でS字にした。本人が言葉にしたこのゲームの芯（2026-11-28）:
//
//   「主人公はサッカーが好きでしょうがないが、全く才能がない。
//     人生を何周かしたくらいでは、全く活躍できないし、技術も本当にひどい。
//     （中略）本当に、ゲームの序盤は勝てない。ただ少しずつ勝てるようになっていく。
//     ほんの少しずつ強くなっていく。タイムリープを行うごとに
//     ほんの少しずつできることが増えていく」
//
// 才能ゼロの人間が同じ人生を繰り返したとき、最初の数周で届く場所は
// たかが知れている。8周目までは 1.17倍ずつしか伸びない。
// そこを越えてから、積み上げた知識が効き始めて 1.6倍ずつになる。
//
//   周回  上限の土台   総合力の目安(CF)   届くカテゴリ
//     2      7.0            29            地域ジュニア
//     5     11.2            46            名門ユース・強豪校
//     8     17.9            74            大学
//    10     28.7 * 1.6      190           JFL
//    12      117            486           J2
//    15      481          2,000           欧州CC
//    18    2,000          8,300           銀河系
const EARLY_GEN_CAP_GROWTH = 1.17;
const EARLY_GEN_LIMIT = 8;
const GENERATION_CAP_GROWTH = 1.6;

// オフライン進行で一度に進める最大ヶ月数。
// 1ヶ月=1ティックなので、1倍速なら約12分ぶん。長く離れても
// 1キャリア（約30年=360ヶ月）を大きく超えて飛ばさないための上限。
const MAX_OFFLINE_MONTHS = 480;
// 裏に回っていた時間がこれより短ければ、戻ったときにまとめて進めない（ループが止まっていた分だけ遅れる）
const VISIBILITY_CATCHUP_MIN_MS = 10000;

// いまのカテゴリに残れる最低ライン。要求総合力のこの割合を下回ると降格する。
// 年齢ごとに、これより下のカテゴリへは落ちない。
//
// 本人の報告（2026-12-02）:「2週目40歳で最終所属中学サッカー部になった」
// 学校のカテゴリ（中学・高校・大学）には年齢の上限がある。
// 落ちきれない場合は、そこで契約が切れて引退になる。
// 学校のカテゴリには在籍できる年齢の上限がある。
//
// 本人の指摘（2026-12-03）:
//   「23歳以降も大学サッカーやってるのおかしい。
//     社会人かプロに行くか、引退＝強制タイムリープ」
//
// 上限を超えたら社会人リーグ（cat7）へ移す。そこで通用しなければ契約が切れる。
const CATEGORY_MAX_AGE = { 0: 12, 1: 15, 2: 15, 3: 18, 4: 18, 5: 18, 6: 22 };

const minCategoryForAge = (age) => {
  if (age >= 23) return 7; // 社会人リーグより下はない
  if (age >= 19) return 6; // 大学
  if (age >= 16) return 4; // 高校
  if (age >= 13) return 2; // 中学
  return 0;
};

const CONTRACT_KEEP_RATIO = 0.72;
// 33歳からは契約の下限を85%に上げる（v0.7.2 / Gemini 第7回答「60歳現役問題」）。
// 衰え緩和を積むと50〜60代まで現役が続き、引退が遠すぎた
const CONTRACT_KEEP_RATIO_VETERAN = 0.85;
const CONTRACT_VETERAN_AGE = 33;
const contractKeepRatio = (age) => (age >= CONTRACT_VETERAN_AGE ? CONTRACT_KEEP_RATIO_VETERAN : CONTRACT_KEEP_RATIO);

// 所属先の名前を枠（cat<id> / path_<id>）から決めて入れる。src/data/clubNames.js
// clubSlot はプレイヤーが名前を変えるときに、どの枠の名前かを知るために持つ
const setClubBySlot = (s, slot, fallback) => {
  s.clubSlot = slot;
  s.clubName = pickClubName(slot, s.totalGenerations || s.generation, s.customClubNames, fallback, s.hometown);
};
// --- 精神年齢とタイムリープ総計（v0.8 / Gemini 第7回答 §3-2）---
// オーナー「統計データに『精神年齢』欲しいね。何年間タイムリープしてるか。タイムリープ総計回数も欲しいね。」
// 1回の人生で生きた月数 = (今の年齢・月) − (その人生を始めた年齢・4月)。
// v0.7.2 までのセーブには記録が無いので、(周回数−1)×30年 で推定する（mentalAgeEstimated）
const livedMonthsOf = (s) =>
  Math.max(0, ((s?.age || 5) - (s?.lifeStartAge || 5)) * 12 + ((s?.month || 4) - 4));
const pastLifeMonthsOf = (s) =>
  s?.totalMentalAgeMonths == null
    ? Math.max(0, (s?.totalGenerations || s?.generation || 1) - 1) * 30 * 12
    : s.totalMentalAgeMonths;
// タイムリープ・上位転生・縛りの開始/終了で、いまの人生を記録に足して次へ持っていく
const mentalAgeCarry = (s) => ({
  totalMentalAgeMonths: pastLifeMonthsOf(s) + livedMonthsOf(s),
  totalTimeLeaps: (s?.totalTimeLeaps ?? Math.max(0, (s?.totalGenerations || s?.generation || 1) - 1)) + 1,
  mentalAgeEstimated: s?.totalMentalAgeMonths == null || Boolean(s?.mentalAgeEstimated)
});
/** 精神年齢（年）。過去の人生の合計 ＋ いまの年齢 */
const mentalAgeYearsOf = (s) => Math.floor(pastLifeMonthsOf(s) / 12) + (s?.age || 5);
const timeLeapsOf = (s) => s?.totalTimeLeaps ?? Math.max(0, (s?.totalGenerations || s?.generation || 1) - 1);
// 欧州の国へ初めて移ったときに出す文章（pendingEnding の形）。見たことがある国なら null
const euroIntroEnding = (cId, playerName, seen, s = null) => {
  const c = EURO_COUNTRIES[cId];
  if (!c || (seen || []).includes(cId)) return null;
  // 本人の要望（2026-11-26）:「そこにしかないゲノムやフレーバーテキストを入れていきたい」
  const base = c.intro
    ? `【${c.name}へ移籍】\n${c.intro.replace(/\$\{s\.playerName\}/g, playerName)}`
    : `✈️【欧州移籍】${c.name}（${c.leagueName}）へ移籍。`;
  // 並行世界の記憶（v0.8）。前の世界を覚えているときだけ足す
  const pw = s ? pwEuroText(s.parallelWorldMemory, s, c.name) : null;
  const text = pw ? `${base}\n\n${pw}` : base;
  return {
    id: `league_${cId}`,
    code: '✈️ 移籍',
    name: c.name,
    sub: `${c.leagueName} / ${c.perkDesc}`,
    reward: '',
    text
  };
};
// 並行世界の記憶に積む、人生1回ぶんの要約（v0.8・src/data/parallelWorld.js）
const pwSnapshotOf = (s) => ({
  gen: s.totalGenerations || s.generation || 1,
  age: s.age || 0,
  catName: CATEGORIES[s.peakCategoryId ?? s.categoryId]?.name || CATEGORIES[s.categoryId || 0]?.name || '',
  club: s.clubName || '',
  partner: s.life?.married ? PARTNER_TYPES[s.life.partnerType]?.name || null : null,
  disciple: s.protege?.archetypeId ? PROTEGE_ARCHETYPES[s.protege.archetypeId]?.name || null : null,
  rival: RIVAL_TIERS[s.rival?.tierIdx || 0]?.name || null,
  rivalBeaten: (s.rival?.winsAgainst || 0) >= 5,
  goals: s.goals || 0
});
// 結婚した瞬間に開く文章（v0.8）
const marriageEnding = (s, partnerName) => ({
  id: `marry_${s.totalGenerations || s.generation}`,
  code: '💍 結婚',
  name: partnerName,
  sub: '',
  reward: '',
  text: pwMarriageText(s.parallelWorldMemory, s, partnerName)
});
// 欧州（cat12以上）に入ったときの処理。s を直接書き換える。
//   1. 方針で決めておいた国があれば、その国へ移る
//   2. その国の文章を、人生をまたいで最初の1回だけ見せる（自動で進路が決まったときも同じ）
// クラブ名は setClubBySlot／進路が付けた名前（プレイヤーが変えた名前を含む）のまま。
// 以前は「<国名>・トップクラブ」で上書きしていて、付けた名前が消えていた
const enterEuroCountry = (s) => {
  if ((s.categoryId || 0) < 12) return;
  const wanted = s.qolToggles?.preferredEuroCountry;
  if (wanted && EURO_COUNTRIES[wanted] && s.euroCountry !== wanted) s.euroCountry = wanted;
  const intro = euroIntroEnding(s.euroCountry, s.playerName, s.seenEuroIntros, s);
  if (!intro) return;
  s.seenEuroIntros = [...(s.seenEuroIntros || []), s.euroCountry];
  if (!s.pendingEnding) s.pendingEnding = intro;
};
// 最下層（キッズスクール）でも契約がもらえなくなる総合力。ここで現役引退。
const CONTRACT_FLOOR_RATING = 4.5;

// 一生に一度の出来事。周回をまたいで覚えておく（achievements は周回をまたいで残る）。
// 初めてのときだけ true を返す。
const markFirst = (s, id) => {
  if ((s.achievements || []).includes(id)) return false;
  s.achievements = [...(s.achievements || []), id];
  return true;
};

// そのカテゴリに年齢的に入れるか。上位転生の段階で下限が下がる。
// もとは試合ごとの昇格ループの中にあった（v0.7 で勝点の昇格と共用にした）。
const isAgeEligibleForCategory = (i, age, ascCount, rating) => {
  const nextCat = CATEGORIES[i];
  if (!nextCat) return false;
  if (i <= 8) {
    const defaultMin = [5, 7, 12, 12, 15, 15, 18, 18, 18][i];
    const effMin = ascCount >= 2 ? 5 : ascCount >= 1 && i >= 7 ? 12 : defaultMin;
    return age >= effMin;
  }
  if (i === 9 || i === 10 || i === 11) {
    // プロ契約。飛び級でも16歳、通常は18歳（高卒）から。
    // 本人の指摘（2026-11-26）:
    //   「3週目で13歳でJ1デビュー、18歳で欧州メガクラブ、23歳でW杯優勝みたいな
    //     無双になってしまった。これは進行速度、成長速度が速すぎる」
    const effMin = ascCount >= 2 ? 5 : ascCount >= 1 ? 15 : rating >= nextCat.reqRating * 1.5 ? 16 : 18;
    return age >= effMin;
  }
  if (i === 12 || i === 13 || i === 14) {
    // 海外。労働許可の都合もあって18歳が現実的な下限
    const effMin = ascCount >= 3 ? 5 : ascCount >= 2 ? 12 : ascCount >= 1 ? 16 : 18;
    return age >= effMin;
  }
  if (i === 15 || i === 16) {
    const effMin = ascCount >= 3 ? 5 : 12;
    return ascCount >= 1 && age >= effMin;
  }
  const effMin = ascCount >= 4 ? 12 : 16;
  return ascCount >= 4 && age >= effMin;
};
// メディア・代表アピールが出るようになるカテゴリ。
// 本人の指摘（2026-11-26）:「一周目からメディア代表アピールあるの変だな。消すか」
// 取材が来るのはプロ契約（J3以上）を結んでから。
const MEDIA_MIN_CAT = 9;

// 自分の意思でこの人生を終えられるようになる周回数。
// それまでは、契約が切れるか肉体が限界を迎えるまで終われない。
//
// 本人の設定（2026-11-30）: 死＝タイムリープ。
// 何度も繰り返すうちに、終わり方まで自分で選べるようになった、という扱い。
// 画面上は「好きなときにタイムリープできる力」として扱う。
const FREE_LEAP_MIN_GEN = 8;

// 前の人生の記憶で稼ぐ手段。
//
// どれも「知っていること」を金に換えるだけなので、確信はほとんど要らない。
// 以前は未来予知記憶が basePt 120 / growth 1.82 で、Lv10 で1回 45,000Pt を
// 要求していた。資金がいくらあっても買えない状態になっていた（本人報告）。
// 自分の手で買った最高Lvを覚えておく。
//
// 自動購入はここまでしか追いつかない（その先は自分で買う）。
// 周回をまたいで残るので、2周目以降は前の人生で到達した段階まで自動で戻り、
// 「そこから先を自分で伸ばす」形になる。
const markManualBuy = (prevMarks, id, lv) => ({
  ...(prevMarks || {}),
  [id]: Math.max(prevMarks?.[id] || 0, lv)
});

// 自動購入がそのLvまで進んでよいか
const autoBuyAllowed = (s, id, nextLv) => (s.manualBuyMax?.[id] || 0) >= nextLv;

// 確信の値段は v0.7.1 で 1/4 にした（18/24/32 → 5/6/8）。前の人生の記憶を思い出すだけなので、
// 確信より資金で払うもの（オーナー「確信ポイントが足りなくて仮想通貨の知識とかが買えなさそう」・Gemini 第5回答 §3-5）
const FORESIGHT_DEF = [
  {
    id: 'prophecyLv',
    name: '未来予知・競馬記憶',
    icon: '🐎',
    short: '大穴的中イベントの配当 +6,500円/Lv',
    baseG: 22000,
    basePt: 5,
    growth: 1.72,
    maxLv: 20
  },
  {
    id: 'stockLv',
    name: '相場の記憶（株式）',
    icon: '📈',
    short: '毎月の配当収入 +9,000円/Lv',
    baseG: 45000,
    basePt: 6,
    growth: 1.78,
    maxLv: 20
  },
  {
    id: 'cryptoLv',
    name: '暗号資産の記憶',
    icon: '🪙',
    short: '年俸 +7%/Lv（上がり幅が大きい）',
    baseG: 90000,
    basePt: 8,
    growth: 1.95,
    maxLv: 20
  }
];

// 進行速度と一時停止は localStorage に残す。
//
// 本人の指摘（2026-11-28）:
//   「リロードであるとか、タイムリープの何かの操作をしたときに、
//     転生後に停止して8倍速も解除されるような部分があるが、
//     これは設定を残すなりして、一度設定したらその設定から変わらないようにしてもらいたい」
//
// 速度は UI の state（useState）だったので、リロードでも転生でも 1x に戻っていた。
const SPEED_KEY = 'football_chronicle_speed';
const PAUSE_KEY = 'football_chronicle_paused';

// テストプレイ用の 100倍速。
// `?dev=inuyuna` を一度踏むと localStorage に残り、以降ずっと 100x ボタンが出る。
// 公開ビルドにも入っているが、URL を知らない人には出ない。
const DEV_KEY = 'football_chronicle_dev';
const DEV_QUERY_VALUE = 'inuyuna';
const TURBO_SPEED = 100;
// スマホ幅。トーストを1枚に絞る・閃きのトーストを出さない判定に使う（v0.7.2）
const MOBILE_MAX_WIDTH = 768;
const isMobileViewport = () => typeof window !== 'undefined' && window.innerWidth < MOBILE_MAX_WIDTH;
// 100倍速は 1ティックで 10ヶ月進める。
// 10ms 間隔で回すと React の再レンダーが追いつかないため、
// 間隔は 100ms のままにして、中で複数月まとめて進める。
const TURBO_STEPS = 10;
const TURBO_TICK_MS = 100;

const readDevUnlocked = () => {
  try {
    if (typeof window === 'undefined') return false;
    const q = new URLSearchParams(window.location.search).get('dev');
    if (q === DEV_QUERY_VALUE) localStorage.setItem(DEV_KEY, '1');
    return localStorage.getItem(DEV_KEY) === '1';
  } catch {
    return false;
  }
};

const readSavedSpeed = () => {
  try {
    const v = Number(localStorage.getItem(SPEED_KEY));
    // v0.7.1 で倍速を 2x/4x/8x → 1.5x/2x/3x に変えた（オーナー指示 2026-12-04）。
    // 旧4x・旧8xの保存値は新しい段に読み替える（旧2xの「2」は新しい2xとして読み、持っていなければ1xに戻る）
    if (v === 4) return 2;
    if (v === 8) return 3;
    return [1, 1.5, 2, 3, TURBO_SPEED].includes(v) ? v : 1;
  } catch {
    return 1;
  }
};

const readSavedPaused = () => {
  try {
    return localStorage.getItem(PAUSE_KEY) === '1';
  } catch {
    return false;
  }
};

// 無制限投資。上限がなく、買うほど高くなる。
// JSX の中に直書きされていたものを定数にした（自動購入からも使うため）。
const ENDLESS_INVEST_DEF = [
  {
    id: 'endless_lab',
    name: '青空スポーツ科学研究所',
    desc: '全能力上限 +0.35/Lv',
    baseG: 40000,
    basePt: 140
  },
  {
    id: 'endless_ai',
    name: 'AI戦術解析スーパーコンピュータ',
    desc: '全能力成長 +2.5% & 閃き+0.3%/Lv',
    baseG: 50000,
    basePt: 180
  },
  {
    id: 'endless_fund',
    name: '青空グローバル育成基金',
    desc: '全試合戦力 +2%/Lv',
    baseG: 65000,
    basePt: 220
  }
];
const ENDLESS_INVEST_GROWTH = 1.38;

// 全国スクール巡業 1回ぶんのコスト。
//
// 固定（ファン400 / 15,000円）だと序盤は一度も開けず、
// 終盤は安すぎて連打するだけになっていた。所属カテゴリに連動させる。
//   キッズ    : 121ファン / 4,400円
//   JクラブJY :  127ファン / 6,100円
//   J3        :  760ファン / 46,500円
//   J1        : 5,320ファン / 184,000円
const schoolTourCost = (categoryId) => {
  const cat = CATEGORIES[categoryId] || CATEGORIES[0];
  return {
    fans: Math.floor(120 + cat.fanGain * 0.8),
    money: Math.floor(4000 + cat.baseReward * 0.5)
  };
};
// シグネチャーブランド（ファンで買い、資金も要る）
const SIG_BRAND = { maxLv: 30, baseFans: 1500, baseMoney: 35000, growth: 1.65 };
const ALL_DRILL_IDS = ['tech_drill', 'phy_drill', 'tactics_video', 'shoot_drill', 'mental_image'];

// --- ポジション定義（全7種・転生時に選択） ---
const POSITIONS = {
  CF: {
    id: 'CF',
    // チームが決めた得点のうち、自分の得点・アシストになる割合
    statShare: { goal: 0.58, assist: 0.14 },
    name: 'CF（センターFW）',
    role: '絶対的ストライカー',
    capRatio: { tec: 0.95, phy: 1.05, iq: 0.85, sht: 1.3 },
    matchWeight: { shoot: 0.62, mid: 0.25, def: 0.13 },
    desc: '決定力上限が全POS最高。ゴール量産で得点王と賞金を狙う。'
  },
  WG: {
    id: 'WG',
    statShare: { goal: 0.4, assist: 0.34 },
    name: 'WG（ウイング）',
    role: '切り裂くドリブラー',
    capRatio: { tec: 1.25, phy: 1.05, iq: 0.85, sht: 1.05 },
    matchWeight: { shoot: 0.48, mid: 0.37, def: 0.15 },
    desc: '技術上限が突出し、突破からの得点とアシストを両立。'
  },
  OMF: {
    id: 'OMF',
    statShare: { goal: 0.27, assist: 0.5 },
    name: 'OMF（トップ下）',
    role: '創造のファンタジスタ',
    capRatio: { tec: 1.25, phy: 0.8, iq: 1.2, sht: 0.95 },
    matchWeight: { shoot: 0.38, mid: 0.48, def: 0.14 },
    desc: '技術と戦術眼の双璧。アシスト量産でMOM獲得率が高い。'
  },
  CMF: {
    id: 'CMF',
    statShare: { goal: 0.1, assist: 0.42 },
    name: 'CMF（ボランチ）',
    role: '中盤のダイナモ',
    capRatio: { tec: 1.05, phy: 1.05, iq: 1.2, sht: 0.85 },
    matchWeight: { shoot: 0.24, mid: 0.52, def: 0.24 },
    desc: '攻守の要として試合支配率を高め、勝率を安定させる万能型。'
  },
  SB: {
    id: 'SB',
    statShare: { goal: 0.04, assist: 0.3 },
    name: 'SB（サイドバック）',
    role: '上下動する鉄人',
    capRatio: { tec: 1.0, phy: 1.2, iq: 1.05, sht: 0.85 },
    matchWeight: { shoot: 0.2, mid: 0.42, def: 0.38 },
    desc: '豊富な運動量で攻守に貢献し、守備的出場遺伝子も育つ。'
  },
  CB: {
    id: 'CB',
    statShare: { goal: 0.06, assist: 0.04 },
    name: 'CB（センターバック）',
    role: '最終ラインの要塞',
    capRatio: { tec: 0.85, phy: 1.3, iq: 1.15, sht: 0.75 },
    matchWeight: { shoot: 0.12, mid: 0.28, def: 0.6 },
    desc: '身体上限が全POS最高。失点を激減させ鉄壁の勝率を誇る。'
  },
  GK: {
    id: 'GK',
    // GKは点を取らない。宇宙規模に達したときだけ例外（simulateAutoMatch 参照）
    statShare: { goal: 0.0, assist: 0.02 },
    name: 'GK（ゴールキーパー）',
    role: '最後の守護神',
    capRatio: { tec: 0.9, phy: 1.25, iq: 1.25, sht: 0.65 },
    matchWeight: { shoot: 0.08, mid: 0.24, def: 0.68 },
    desc: '圧倒的セーブ率で格上相手にも引き分け・勝利をもぎ取る。'
  }
};

// --- 体格タイプ定義（4段階・それぞれ固有の体格ゲノム対応） ---
// 体格の固定（v0.8 / Gemini 第7回答 §3-4）。
// オーナー「身長の選択も、最初の人生ではできるけど、2回目以降はアイテム実績解除するまで固定にしようか。
//   その解放まで遺伝子とかの身長実績は隠して。身長成長コントロール技術をタイムリープで会得したってことで。15周目くらいを想定かな。」
// 結晶強化 height_control（15周目から）を持つまで、2周目以降は1周目に選んだ体格のまま。
const BODY_GENOME_OF = {
  agile: 'agile_body_dna',
  balanced: 'balanced_body_dna',
  tall: 'tall_body_dna',
  giant: 'giant_body_dna'
};
const bodyChoiceFree = (s) => (s?.legacyUpgrades?.height_control || 0) >= 1;
// 体格ゲノムを見せるか。自由に選べるようになるまでは、いまの体格と、すでに育っているものだけ
const bodyGenomeVisible = (s, genomeId) =>
  bodyChoiceFree(s) || BODY_GENOME_OF[s?.bodyType] === genomeId || (s?.genomes?.[genomeId] || 0) > 0;

const BODY_TYPES = {
  agile: {
    id: 'agile',
    name: '小柄・俊敏型',
    height: 162,
    capMult: { tec: 1.14, phy: 0.88, iq: 1.06, sht: 0.96 },
    stamCostMult: 0.9,
    desc: '162cm。低重心と俊敏性で技術上限UP＆消費体力-10%。'
  },
  balanced: {
    id: 'balanced',
    name: '標準・万能型',
    height: 176,
    capMult: { tec: 1.02, phy: 1.02, iq: 1.02, sht: 1.02 },
    stamCostMult: 1.0,
    desc: '176cm。全能力がバランス良く伸びる王道アスリート体型。'
  },
  tall: {
    id: 'tall',
    name: '長身・パワー型',
    height: 190,
    capMult: { tec: 0.94, phy: 1.14, iq: 0.98, sht: 1.08 },
    stamCostMult: 1.05,
    desc: '190cm。空中戦とフィジカル・決定力上限に優れる大型体型。'
  },
  giant: {
    id: 'giant',
    name: '超大型・規格外',
    height: 202,
    capMult: { tec: 0.86, phy: 1.25, iq: 0.94, sht: 1.16 },
    stamCostMult: 1.12,
    desc: '202cm。圧倒的リーチと規格外の身体・決定力上限を誇る巨人。'
  }
};

// --- マイ戦術スタイル（4種・戦術熟練Lvが輪廻後も永続継承！） ---
const TACTICAL_STYLES = {
  balanced: {
    id: 'balanced',
    name: 'バランス・トータル',
    short: '全戦力+5% & 熟練で全成長UP',
    zoneGainMult: 1.0,
    ptGainMult: 1.0,
    shootMult: 1.05,
    midMult: 1.05,
    defMult: 1.05,
    stamCostMult: 1.0
  },
  gegenpress: {
    id: 'gegenpress',
    name: 'ゲーゲン・ハイプレス',
    short: '攻撃+18% & ZONE+40%（体力消費+12%）',
    zoneGainMult: 1.4,
    ptGainMult: 1.0,
    shootMult: 1.18,
    midMult: 1.1,
    defMult: 0.92,
    stamCostMult: 1.12
  },
  tikitaka: {
    id: 'tikitaka',
    name: 'ポゼッション支配',
    short: '中盤+22% & 確信+25%（技術戦術重視）',
    zoneGainMult: 1.1,
    ptGainMult: 1.25,
    shootMult: 1.04,
    midMult: 1.22,
    defMult: 1.02,
    stamCostMult: 0.95
  },
  catenaccio: {
    id: 'catenaccio',
    name: 'カテナチオ・堅守速攻',
    short: '守備+26% & 格上戦力+12%（体力消費-10%）',
    zoneGainMult: 0.95,
    ptGainMult: 1.1,
    shootMult: 1.08,
    midMult: 0.96,
    defMult: 1.26,
    stamCostMult: 0.9
  }
};

// --- 欧州4ヶ国リーグ＆宿敵スター選手（欧州リーグ熟練Lvが輪廻後も永続継承！） ---
// 移籍先のリーグ。
//
// effects は試合と成長に掛かる倍率。1.0 が素。
// 以前は france / italy / england だけが計算側に if で書かれていて、
// 国を足しても効果が付かなかったので、データ側に持たせた。
//
// genomeId はその国に居続けると解放される専用ゲノム（BASE_GENOME_DEF）。
// masteryStep 試合ぶん戦うごとに Lv が上がる。
const EURO_COUNTRIES = {
  england: {
    id: 'england',
    name: 'イングランド1部',
    leagueName: 'プレミア・トップリーグ',
    tier: 'major',
    rivalName: 'オスカー・ブラッドリー',
    rivalRating: 1150,
    rivalQuote: '「フィジカルとゴール数で俺に勝てる奴はいない！」',
    defeatQuote: '「バケモノめ…！この俺がパワーでも決定力でも完敗するとは…！」',
    perkDesc: '年俸+12% / 身体・決定成長+6%',
    intro: '雨。土曜の午後3時。' +
      'スタンドは試合開始の2時間前から埋まっていて、誰も傘をささない。\n' +
      'ここでは、うまいより先に「逃げないこと」が評価される。',
    effects: { money: 1.12, growthPhy: 1.06, growthSht: 1.06 },
    genomeId: 'league_england_dna'
  },
  spain: {
    id: 'spain',
    name: 'スペイン1部',
    leagueName: 'ラ・プリメーラ・リーグ',
    tier: 'major',
    rivalName: 'ハビエル・デルソル',
    rivalRating: 1220,
    rivalQuote: '「ボールを奪えるものなら奪ってみなよ。」',
    defeatQuote: '「信じられない…！俺のドリブルと戦術眼を完全に読み切るなんて…！」',
    perkDesc: '技術・戦術成長+8% / 確信+15%',
    intro: '練習の初日、誰も${s.playerName}にボールをくれなかった。' +
      '動き直して、要求して、角度を作って、ようやく一本。\n' +
      'ここでは、止まっている選手は存在していないのと同じだ。',
    effects: { growthTec: 1.08, growthIq: 1.08, tactics: 1.15 },
    genomeId: 'league_spain_dna'
  },
  italy: {
    id: 'italy',
    name: 'イタリア1部',
    leagueName: 'セリエ・カルチョ1部',
    tier: 'major',
    rivalName: 'マッテオ・リヴァーニ',
    rivalRating: 1180,
    rivalQuote: '「勝利への執念も筋肉の仕上がりも、俺が世界一だ！」',
    defeatQuote: '「クソッ…！最後まで走り抜く執念で俺を上回るとは認めるしかないな…！」',
    perkDesc: '守備戦力+12% / 寿命・回復強化',
    intro: 'ミーティングが2時間を超えた。相手の右SBが疲れてくる時間帯の話だけで40分。\n' +
      'ここでは、走る前に考えることのほうが多い。',
    effects: { def: 1.12, growthIq: 1.04 },
    genomeId: 'league_italy_dna'
  },
  france: {
    id: 'france',
    name: 'フランス1部',
    leagueName: 'リーグ・アン・エリート',
    tier: 'major',
    rivalName: 'リュカ・ドゥフォール',
    rivalRating: 1120,
    rivalQuote: '「俺のスピードに追いつけるDFは地球上に存在しない！」',
    defeatQuote: '「なっ…！？ 俺のトップスピードに余裕で追いついて抜き去っただと…！？」',
    perkDesc: 'ファン獲得+20% / 全試合戦力+6%',
    intro: '18歳の選手が、当たり前の顔をしてスタメンに名前を書かれている。\n' +
      'ここでは、実績より先に、速さと若さが信用される。',
    effects: { fans: 1.2, power: 1.06 },
    genomeId: 'league_france_dna'
  },

  // ===== ここから下は「4大」ではないリーグ =====
  // 稼ぎは落ちるが、ここでしか手に入らないものがある。
  netherlands: {
    id: 'netherlands',
    name: 'オランダ1部',
    leagueName: 'エールディヴィジ',
    tier: 'deep',
    rivalName: 'ティム・ファン・オースト',
    rivalRating: 980,
    rivalQuote: '「ポジションを間違えている。10メートル右だ。」',
    defeatQuote: '「……いまのは、こちらの配置が悪かった。認める。」',
    perkDesc: '戦術眼成長+12% / 全上限+8（若手育成の国）',
    intro: '監督が試合中、選手ではなくスペースを指さして怒鳴っている。\n' +
      '「そこに立て」ではなく「そこを空けろ」。\n' +
      'ここでは、ボールを持っていない時間のほうが評価される。',
    effects: { growthIq: 1.12, growthTec: 1.05, money: 0.82 },
    genomeId: 'league_dutch_dna'
  },
  portugal: {
    id: 'portugal',
    name: 'ポルトガル1部',
    leagueName: 'プリメイラ・リーガ',
    tier: 'deep',
    rivalName: 'ルイ・カルネイロ',
    rivalRating: 1010,
    rivalQuote: '「1対1で抜けない選手に、この国で居場所はない。」',
    defeatQuote: '「……抜かれた。それも、同じ形で三回だ。」',
    perkDesc: '技術成長+14% / 決定戦力+8%',
    intro: '石畳の広場で、子どもが素足でボールを扱っている。\n' +
      '練習場でも同じことが起きている。ただ足にスパイクが付いているだけだ。\n' +
      'ここでは、うまいことが前提で、その先が問われる。',
    effects: { growthTec: 1.14, shoot: 1.08, money: 0.86 },
    genomeId: 'league_portugal_dna'
  },
  belgium: {
    id: 'belgium',
    name: 'ベルギー1部',
    leagueName: 'ジュピラー・プロ・リーグ',
    tier: 'deep',
    rivalName: 'マルク・デクレルク',
    rivalRating: 930,
    rivalQuote: '「ここは通過点だ。お前も、俺もな。」',
    defeatQuote: '「……先に行ったか。まあいい、すぐ追いつく。」',
    perkDesc: '移籍評価+20%（賞金とファンが同時に伸びる）',
    intro: 'ロッカーで四か国語が飛び交っている。' +
      '誰もここに骨を埋めるつもりがない。\n' +
      'それを隠しもしないのに、試合では全員が走る。\n' +
      'ここは踏み台で、踏み台であることに誰も傷ついていない。',
    effects: { money: 1.08, fans: 1.12, power: 1.02 },
    genomeId: 'league_belgium_dna'
  },
  turkey: {
    id: 'turkey',
    name: 'トルコ1部',
    leagueName: 'スュペル・リグ',
    tier: 'deep',
    rivalName: 'エムレ・ヤルチュン',
    rivalRating: 1050,
    rivalQuote: '「この音の中で、お前は自分の声が聞こえるか？」',
    defeatQuote: '「……静かにやりやがって。あの音の中で。」',
    perkDesc: '精神上限+40 / ホームで全試合戦力+14%',
    intro: 'キックオフ3時間前からスタジアムが揺れている。' +
      '比喩ではなく、コンクリートが実際に揺れる。\n' +
      '味方の声は聞こえない。相手の声も聞こえない。\n' +
      'ここでは、耳ではなく背中で状況を読む。',
    effects: { power: 1.14, growthPhy: 1.04, money: 0.9 },
    genomeId: 'league_turkey_dna'
  },
  brazil: {
    id: 'brazil',
    name: 'ブラジル1部',
    leagueName: 'カンピオナート・セリエA',
    tier: 'deep',
    rivalName: 'ジョアン・ペレイラ',
    rivalRating: 1090,
    rivalQuote: '「サッカーは仕事じゃない。遊びだ。本気の遊びだ。」',
    defeatQuote: '「ハハッ。楽しかったよ。……次は負けないけどな。」',
    perkDesc: '技術成長+10% / 閃き+1.5%（ジンガの国）',
    intro: 'ピッチの状態が良くない。それを誰も問題にしていない。\n' +
      '悪い芝で止まるボールを前提に、全員が体の向きを作っている。\n' +
      'ここでは、環境に合わせて技術のほうを変える。',
    effects: { growthTec: 1.1, crit: 0.015, money: 0.8 },
    genomeId: 'league_brazil_dna'
  },
  argentina: {
    id: 'argentina',
    name: 'アルゼンチン1部',
    leagueName: 'リーガ・プロフェシオナル',
    tier: 'deep',
    rivalName: 'ディエゴ・モリーナ',
    rivalRating: 1070,
    rivalQuote: '「負けたら家に帰れない。お前にその覚悟があるか？」',
    defeatQuote: '「……今日はお前のほうが、失うものが大きかったらしいな。」',
    perkDesc: '劣勢時の戦力+25% / 身体成長+8%',
    intro: '試合前、相手のサポーターがバスを取り囲んでいた。\n' +
      '味方のサポーターも、負ければ同じことをする。\n' +
      'ここでは、勝ち負けが生活の一部で、誰もそれを異常だと思っていない。',
    effects: { underdog: 0.25, growthPhy: 1.08, money: 0.84 },
    genomeId: 'league_argentina_dna'
  }
};

// --- 次世代・愛弟子候補（全4人・いつでも切替可能＆絆Lv.5コンプ図鑑！） ---
const PROTEGE_ARCHETYPES = {
  ren: {
    id: 'ren',
    name: '天宮 蓮',
    pos: 'CF',
    title: '不屈の点取り屋',
    greetQuote: '「師匠！俺、必ず師匠を超える日本一のストライカーになります！」',
    trainQuote: '「師匠のシュートフォーム、完全に体に染み込んできました！」',
    perkText: '決定戦力 +3%/絆Lv & 全上限 +1.5/絆Lv'
  },
  soma: {
    id: 'soma',
    name: '神代 蒼真',
    pos: 'OMF',
    title: '天才司令塔',
    greetQuote: '「あなたのパスコースの描き方、すべて盗ませてもらいますよ。」',
    trainQuote: '「なるほど…2手先のスペースがはっきり見えるようになりました！」',
    perkText: '確信 +6%/絆Lv & 技術戦術成長 +3%/絆Lv'
  },
  raizo: {
    id: 'raizo',
    name: '黒鉄 雷蔵',
    pos: 'CB',
    title: '鋼鉄の守護壁',
    greetQuote: '「師匠の背中を追って、誰にも抜かれない最強のDFになります！」',
    trainQuote: '「1対1のデュエルなら、もう世界のFWにも負けません！」',
    perkText: '守備戦力 +4%/絆Lv & 体力上限 +6/絆Lv'
  },
  kanade: {
    id: 'kanade',
    name: '白鳥 奏',
    pos: 'WG',
    title: '音速のファンタジスタ',
    greetQuote: '「師匠と一緒に世界のピッチを駆け抜けるのが夢なんです！」',
    trainQuote: '「今の切り返し、完璧でしたよね！もっと練習しましょう！」',
    perkText: '全試合戦力 +2.5%/絆Lv & ファン獲得 +6%/絆Lv'
  }
};

// --- キャリアマルチエンディング（ED1〜ED7） ---
// hintGen: この周回に達するまでは、未達成のエンディングの名前・条件・報酬を伏せる（v0.7.1・Gemini 第5回答 §3-4）。
// オーナー「いきなり隠し要素（ED1〜ED7の達成条件や報酬）がヒントだけでも見れちゃうのはよくない。
// どうせ序盤は達成不可能。何十周もしてるけど達成できてないって時に公開されるといい」。
// ED7 は上位転生で開く（Infinity。progressGen は上位転生後に Infinity を返す）
const endingHintOpen = (ed, s) =>
  Boolean(s.unlockedEndings?.includes(ed.id)) ||
  progressGen(s.totalGenerations || s.generation, s.ascensionCount || 0) >= ed.hintGen;
const ENDINGS_DEF = [
  {
    id: 'ed_hometown',
    hintGen: 10,
    code: 'ED1',
    name: '郷土の英雄・故郷の魂',
    desc: '地元クラブの仲間と絆を深め、地域愛に満ちたキャリアを築く',
    rewardText: '永続報酬：地元クラブの同僚・施設効果 ×1.25倍',
    // teamChem は懇親会の自動消化で勝手に伸びるので条件から外した。
    // 地元クラブを Lv4 まで育てるには欧州CC到達が要る（LOCAL_CLUB_REQ_CAT）
    check: (s) => (s.localClubLv || 1) >= 4 && (s.relations?.teamChem || 1) >= 6
  },
  {
    id: 'ed_j_legend',
    hintGen: 10,
    code: 'ED2',
    name: 'Jリーグの伝説・国民的英雄',
    desc: 'J1リーグ昇格を果たし、日本のフットボール史に名を刻む',
    rewardText: '永続報酬：全能力成長 ×1.12倍 ＆ 初期資金 +15,000円',
    check: (s) => (s.categoryId || 0) >= 11
  },
  {
    id: 'ed_euro_king',
    hintGen: 20,
    code: 'ED3',
    name: '欧州チャンピオンズ王者',
    desc: '欧州4大リーグ＆欧州チャンピオンカップ（CC）の舞台で頂点を極める',
    rewardText: '永続報酬：全能力上限 +14 ＆ 年俸 ×1.20倍',
    check: (s) => (s.categoryId || 0) >= 13
  },
  {
    id: 'ed_world_myth',
    hintGen: 20,
    code: 'ED4',
    name: '世界を制したW杯の覇者',
    desc: '日本代表としてW杯制覇カテゴリに到達し、世界の頂点に立つ',
    rewardText: '永続報酬：獲得継承結晶 ×1.25倍 ＆ ZONE溜まりやすさ +20%',
    check: (s) => (s.categoryId || 0) >= 14
  },
  {
    id: 'ed_eternal_50',
    hintGen: 30,
    code: 'ED5',
    name: '不老の鉄人・50歳の現役伝説',
    desc: '衰えに抗い続け、50歳以上の現役選手としてピッチに立ち続ける',
    rewardText: '永続報酬：32歳以降の衰え減衰 -30% ＆ 体力回復 +18%',
    check: (s) => (s.age || 0) >= 50
  },
  {
    id: 'ed_parent_child',
    hintGen: 30,
    code: 'ED6',
    name: '親子二代・世界制覇の絆',
    desc: '愛するパートナーと家庭を築き、プロデビューした愛児と共に戦う',
    rewardText: '永続報酬：全能力上限 +20 ＆ 全試合戦力 ×1.15倍',
    check: (s) => Boolean(s.life?.childActive)
  },
  {
    id: 'ed_cosmic_god',
    hintGen: Infinity,
    code: 'ED7',
    name: '宇宙評議会・銀河の最高神',
    desc: '第5段階転生を経て宇宙フットボール評議会の頂点に君臨する',
    rewardText: '永続報酬：全能力成長 ×1.40倍 ＆ 全試合戦力 ×1.30倍',
    check: (s) => (s.categoryId || 0) >= 17
  }
];

// --- 縛り輪廻チャレンジ（CH1〜CH16・意味のある制約＋達成で永続報酬＋挑戦前資産保護） ---
// v0.8 で16種に増やし、各縛りに Lv.1〜10 の段階をつけた（Gemini 第7回答 §2-3）
const CHALLENGES_DEF = [
  {
    id: 'ch_no_gear',
    bans: ['gear'],
    // 道具なし。買えない分、成長そのものも鈍る
    penalties: { growth: 0.62, cap: 0.85, power: 0.8 },
    code: 'CH1',
    name: 'ハングリー精神の証明',
    ruleText: '制約：道具・自己投資の購入禁止（終了後に元の資産へ完全復元）',
    goalText: '目標：J1リーグカテゴリへ到達',
    rewardText: '永続報酬：全能力成長 ×1.35倍',
    checkGoal: (s) => (s.categoryId || 0) >= 11
  },
  {
    id: 'ch_pure_body',
    penalties: { growth: 0.55, cap: 0.78, power: 0.75 },
    code: 'CH2',
    name: '肉体純化・戦術封印の獣',
    ruleText: '制約：戦術練習＆戦術スタイル変更禁止（フィジカルと技術のみで突破）',
    goalText: '目標：欧州4大リーグ中堅クラブへ到達',
    rewardText: '永続報酬：全試合戦力 ×1.30倍 ＆ 身体・技術成長+20%',
    checkGoal: (s) => (s.categoryId || 0) >= 12
  },
  {
    id: 'ch_lone_wolf',
    bans: ['social'],
    penalties: { growth: 0.5, cap: 0.72, power: 0.7 },
    code: 'CH3',
    name: '孤高のフットボール求道者',
    ruleText: '制約：恋愛デート・同僚飯会・趣味強化禁止',
    goalText: '目標：W杯日本代表・世界頂点へ到達',
    rewardText: '永続報酬：獲得継承結晶 ×1.40倍',
    checkGoal: (s) => (s.categoryId || 0) >= 14
  },
  {
    id: 'ch_half_cap',
    // 上限半減は penalties.cap 側で扱う（計算を1か所にまとめるため）
    penalties: { growth: 0.45, cap: 0.5, power: 0.65 },
    code: 'CH4',
    name: '凡人の限界突破',
    ruleText: '制約：全能力の上限値が半分（50%）に制限',
    goalText: '目標：欧州4大リーグ中堅クラブへ到達',
    rewardText: '永続報酬：全能力上限 +40 ＆ 限界後成長効率2.5倍',
    checkGoal: (s) => (s.categoryId || 0) >= 12
  },
  {
    id: 'ch_twilight_32',
    penalties: { growth: 0.4, cap: 0.6, power: 0.6 },
    code: 'CH5',
    name: '黄昏のラストダンス',
    ruleText: '制約：32歳・衰え期からキャリアをスタート',
    goalText: '目標：現役引退までにJ1リーグへ昇格',
    rewardText: '永続報酬：32歳以降の衰え減衰 -45% ＆ 寿命+3歳',
    checkGoal: (s) => (s.categoryId || 0) >= 11
  },
  {
    id: 'ch_solo_carry',
    bans: ['club'],
    penalties: { growth: 0.36, cap: 0.55, power: 0.52 },
    code: 'CH6',
    name: '孤高のワンマンチーム',
    ruleText: '制約：地元クラブの同僚・施設の援護ボーナス無効',
    goalText: '目標：欧州4大リーグ中堅クラブへ到達',
    rewardText: '永続報酬：地元クラブの同僚・施設効果 ×1.65倍',
    checkGoal: (s) => (s.categoryId || 0) >= 12
  },
  {
    id: 'ch_no_memory',
    bans: ['bt'],
    penalties: { growth: 0.3, cap: 0.48, power: 0.45 },
    code: 'CH7',
    name: '記憶封印の純粋挑戦',
    ruleText: '制約：習慣熟練引き継ぎ＆全ブレイクスルー無効（終了後復元）',
    goalText: '目標：W杯日本代表・世界頂点へ到達',
    rewardText: '永続報酬：全習慣熟練効率 ×1.60倍 ＆ 初期能力+25',
    checkGoal: (s) => (s.categoryId || 0) >= 14
  },
  {
    id: 'ch_ascetic_god',
    bans: ['gear', 'bt', 'club', 'social'],
    // 最後の縛り。何を積んでも、ここでは1/3しか出ない
    penalties: { growth: 0.24, cap: 0.33, power: 0.33 },
    code: 'CH8',
    name: '無一文の求道神',
    ruleText: '制約：道具・ブレイクスルー・地元クラブ・交流すべて禁止（終了後復元）',
    goalText: '目標：J1リーグカテゴリへ到達',
    rewardText: '永続報酬：全能力上限 +120 ＆ 全試合戦力 ×1.50倍 ＆ 結晶×1.3倍',
  },
  // --- v0.8 追加（Gemini 第7回答 §2-3）。報酬は rewards に数値で持たせ、chRewardMult でまとめて効かせる ---
  {
    id: 'ch_glass_knee',
    penalties: { growth: 0.7, cap: 0.85, power: 0.85 },
    code: 'CH9',
    name: 'ガラスの膝',
    ruleText: '制約：25歳0ヶ月で膝が壊れ、強制引退',
    goalText: '目標：25歳になる前にJ2リーグへ到達',
    rewardText: '永続報酬：全能力成長 ×1.15倍',
    rewards: { growth: 1.15 },
    checkGoal: (s) => (s.categoryId || 0) >= 10 && (s.age || 0) < 25
  },
  {
    id: 'ch_half_lung',
    penalties: { growth: 0.8, cap: 0.9, power: 0.85 },
    statGrowth: { tec: 0.01, iq: 0.01 },
    code: 'CH10',
    name: '片肺の天才',
    ruleText: '制約：技術と戦術の成長が1/100（フィジカルと決定力だけで押し切る）',
    goalText: '目標：J3リーグ（プロ契約）へ到達',
    rewardText: '永続報酬：全能力上限 +25',
    rewards: { cap: 25 },
    checkGoal: (s) => (s.categoryId || 0) >= 9
  },
  {
    id: 'ch_slow_conductor',
    penalties: { growth: 0.8, cap: 0.9, power: 0.85 },
    statGrowth: { phy: 0.01, sht: 0.01 },
    code: 'CH11',
    name: '鈍足の司令塔',
    ruleText: '制約：身体と決定力の成長が1/100（技術と戦術だけで試合を動かす）',
    goalText: '目標：J3リーグ（プロ契約）へ到達',
    rewardText: '永続報酬：全能力上限 +25',
    rewards: { cap: 25 },
    checkGoal: (s) => (s.categoryId || 0) >= 9
  },
  {
    id: 'ch_true_loner',
    bans: ['social', 'protege', 'charm'],
    penalties: { growth: 0.5, cap: 0.72, power: 0.7 },
    code: 'CH12',
    name: '孤独な一匹狼',
    ruleText: '制約：交流・恋愛・弟子・お守りがすべて使えない（終了後復元）',
    goalText: '目標：欧州4大リーグ中堅クラブへ到達',
    rewardText: '永続報酬：全試合戦力 ×1.20倍',
    rewards: { power: 1.2 },
    checkGoal: (s) => (s.categoryId || 0) >= 12
  },
  {
    id: 'ch_bare_hands',
    bans: ['gear', 'invest'],
    penalties: { growth: 0.45, cap: 0.7, power: 0.65 },
    code: 'CH13',
    name: '裸一貫',
    ruleText: '制約：道具・自己投資・資産運用・コンサル・ブランド事業の購入禁止（終了後復元）',
    goalText: '目標：欧州4大リーグ中堅クラブへ到達',
    rewardText: '永続報酬：獲得継承結晶 ×1.25倍',
    rewards: { crystal: 1.25 },
    checkGoal: (s) => (s.categoryId || 0) >= 12
  },
  {
    id: 'ch_eternal_bench',
    penalties: { growth: 0.55, cap: 0.8, power: 0.8 },
    benchRate: 0.6,
    code: 'CH14',
    name: '永遠の補欠スタート',
    ruleText: '制約：6割の試合はベンチスタート（途中出場ぶんしか戦力にならない）',
    goalText: '目標：J1リーグカテゴリへ到達',
    rewardText: '永続報酬：全試合戦力 ×1.20倍',
    rewards: { power: 1.2 },
    checkGoal: (s) => (s.categoryId || 0) >= 11
  },
  {
    id: 'ch_headwind',
    penalties: { growth: 0.55, cap: 0.8, power: 0.8 },
    oppMult: 1.35,
    worstRoll: true,
    code: 'CH15',
    name: '逆風のジンクス',
    ruleText: '制約：相手が常に1.35倍強く、自分の得点は2回振って悪いほうになる',
    goalText: '目標：J1リーグカテゴリへ到達',
    rewardText: '永続報酬：全能力成長 ×1.20倍 ＆ 全試合戦力 ×1.10倍',
    rewards: { growth: 1.2, power: 1.1 },
    checkGoal: (s) => (s.categoryId || 0) >= 11
  },
  {
    id: 'ch_genesis_trial',
    bans: ['gear', 'bt', 'club', 'social', 'protege', 'charm', 'invest'],
    // エンドコンテンツ。上位転生で16種すべてを求められるので、最後に残る想定
    penalties: { growth: 0.15, cap: 0.25, power: 0.25 },
    code: 'CH16',
    name: '創世の試練',
    ruleText: '制約：すべての禁止＋成長・上限・戦力に極限の減衰（終了後復元）',
    goalText: '目標：W杯日本代表・世界頂点へ到達',
    rewardText: '永続報酬：全能力上限 +150 ＆ 成長 ×1.40倍 ＆ 戦力 ×1.40倍 ＆ 結晶 ×1.30倍',
    rewards: { cap: 150, growth: 1.4, power: 1.4, crystal: 1.3 },
    checkGoal: (s) => (s.categoryId || 0) >= 14
  }
];

// 縛りで禁止されるもの。gear=道具・自己投資 / bt=ブレイクスルー / club=地元クラブの援護 / social=交流
// v0.8 で縛りが16種になったので、id の並びを各所に書く代わりに定義側（bans）を見る
const chBans = (s, kind) => {
  const id = s?.activeChallenge;
  if (!id) return false;
  return Boolean(CHALLENGES_DEF.find((c) => c.id === id)?.bans?.includes(kind));
};
// 縛りの段階（v0.8）。Lv が上がるほど減衰が指数で厳しくなる: 倍率 ^ (1 + 0.55 × (Lv-1))
// Lv1 は従来どおり、Lv10 で指数 5.95（0.6 の縛りなら 0.048 倍）
const CHALLENGE_MAX_LV = 10;
const CHALLENGE_LV_EXP_STEP = 0.55;
const challengeLvExp = (lv) => 1 + CHALLENGE_LV_EXP_STEP * (Math.max(1, Math.min(CHALLENGE_MAX_LV, lv || 1)) - 1);
// 縛りの数値ペナルティ（growth / cap / power）。1未満の倍率
const chPenalty = (s, key) => {
  const id = s?.activeChallenge;
  if (!id) return 1.0;
  const base = CHALLENGES_DEF.find((c) => c.id === id)?.penalties?.[key] ?? 1.0;
  return Math.pow(base, challengeLvExp(s?.activeChallengeLv));
};
const activeChDefOf = (s) => (s?.activeChallenge ? CHALLENGES_DEF.find((c) => c.id === s.activeChallenge) : null);
// その縛りを何Lvまで制覇したか。v0.7 以前の制覇は Lv1 として数える
const clearedChLvOf = (s, id) =>
  Math.max(s?.challengeLevels?.[id] || 0, s?.completedChallenges?.includes(id) ? 1 : 0);
// 制覇した段階の合計から Lv1 ぶんを引いたもの（＝2段目以降の積み上げ）
const challengeExtraLvSum = (s) =>
  CHALLENGES_DEF.reduce((sum, c) => sum + Math.max(0, clearedChLvOf(s, c.id) - 1), 0);
// v0.8 で足した縛り（rewards を持つもの）の報酬。growth / power / crystal は乗算、cap は加算。
// growth と power には、2段目以降を制覇した数だけ上乗せがつく（1段ごとに +2% / +1.5%）
const CHALLENGE_LV_GROWTH_BONUS = 0.02;
const CHALLENGE_LV_POWER_BONUS = 0.015;
const chRewardMult = (s, key) => {
  let m = 1.0;
  for (const c of CHALLENGES_DEF) {
    const r = c.rewards?.[key];
    if (r && s?.completedChallenges?.includes(c.id)) m *= r;
  }
  if (key === 'growth') m *= 1 + challengeExtraLvSum(s) * CHALLENGE_LV_GROWTH_BONUS;
  if (key === 'power') m *= 1 + challengeExtraLvSum(s) * CHALLENGE_LV_POWER_BONUS;
  return m;
};
const chCapReward = (completedChallenges = []) =>
  CHALLENGES_DEF.reduce((sum, c) => sum + (c.rewards?.cap && completedChallenges.includes(c.id) ? c.rewards.cap : 0), 0);

// --- 所属カテゴリ（全19段階：100周目神域バランス・円単位報酬） ---
// v0.8: J1 以降の reqRating / oppPower を ×2.5（J1）〜×8（銀河系XI以上）に引き上げた。
// オーナー「J1はもっと大変、欧州列強は人生30周してもまだ厳しいイメージ」（Gemini 第7回答 §2-1）。
// 旧値: J1 500/550・欧州中堅 850/930・欧州CC 1500/1650・W杯 2800/3100・銀河系XI 6500/7200
//       創世神 18000/20000・銀河評議会 55000/61000・宇宙最高神 180000/200000
const CATEGORIES = [
  { id: 0, name: 'キッズサッカースクール', clubDefault: '蒼空キッズSC', reqRating: 0, oppPower: 4.5, baseReward: 800, fanGain: 1 },
  { id: 1, name: '小学生年代・地域リーグ', clubDefault: '蒼空FCジュニア', reqRating: 6.5, oppPower: 7.5, baseReward: 1500, fanGain: 2 },
  { id: 2, name: '中学年代・地区リーグ', clubDefault: '蒼空市立第一中学', reqRating: 13, oppPower: 14.5, baseReward: 2600, fanGain: 4 },
  { id: 3, name: '中学年代・クラブユース上位', clubDefault: '蒼空FC JY', reqRating: 21, oppPower: 23, baseReward: 4200, fanGain: 9 },
  { id: 4, name: '高校年代・県リーグ', clubDefault: '県立蒼空高校', reqRating: 31, oppPower: 34, baseReward: 6500, fanGain: 18 },
  { id: 5, name: '高校年代・全国トップリーグ', clubDefault: '蒼空FCユース', reqRating: 45, oppPower: 49, baseReward: 10000, fanGain: 38 },
  { id: 6, name: '大学リーグ', clubDefault: '東都体育大学蹴球部', reqRating: 58, oppPower: 64, baseReward: 14500, fanGain: 65 },
  { id: 7, name: '都道府県社会人リーグ', clubDefault: '蒼空FC社会人', reqRating: 82, oppPower: 90, baseReward: 24000, fanGain: 130 },
  { id: 8, name: 'JFL（日本フットボールL）', clubDefault: '蒼空FC（JFL）', reqRating: 125, oppPower: 138, baseReward: 42000, fanGain: 300 },
  { id: 9, name: 'J3リーグ（プロ契約）', clubDefault: '蒼空FC（J3トップ）', reqRating: 195, oppPower: 215, baseReward: 85000, fanGain: 800 },
  { id: 10, name: 'J2リーグ', clubDefault: '蒼空FC（J2トップ）', reqRating: 310, oppPower: 340, baseReward: 170000, fanGain: 2200 },
  { id: 11, name: 'J1リーグ', clubDefault: '蒼空FC（J1トップ）', reqRating: 1250, oppPower: 1375, baseReward: 360000, fanGain: 6500 },
  { id: 12, name: '欧州4大リーグ中堅クラブ', clubDefault: '欧州1部クラブ', reqRating: 2975, oppPower: 3255, baseReward: 820000, fanGain: 20000 },
  { id: 13, name: '欧州チャンピオンカップ強豪', clubDefault: '欧州CC常連メガクラブ', reqRating: 7500, oppPower: 8250, baseReward: 1900000, fanGain: 65000 },
  { id: 14, name: 'W杯日本代表・世界頂点', clubDefault: '日本代表・世界選抜', reqRating: 18200, oppPower: 20150, baseReward: 4800000, fanGain: 220000 },
  { id: 15, name: '銀河系ドリームイレブン', clubDefault: 'ギャラクシーXI', reqRating: 52000, oppPower: 57600, baseReward: 14000000, fanGain: 750000 },
  { id: 16, name: 'フットボールの創世神', clubDefault: 'ジェネシス・パンテオン', reqRating: 144000, oppPower: 160000, baseReward: 45000000, fanGain: 2800000 },
  { id: 17, name: '銀河評議会代表イレブン', clubDefault: 'アストラル評議会代表', reqRating: 440000, oppPower: 488000, baseReward: 160000000, fanGain: 12000000 },
  { id: 18, name: '宇宙フットボール評議会・最高神', clubDefault: 'コスモ・スープリームFC', reqRating: 1440000, oppPower: 1600000, baseReward: 650000000, fanGain: 55000000 }
];

// （v0.7.1）学生カテゴリの name は「学校・クラブの名前」ではなく「年代とリーグの格」にした。
// 進路「地域強豪クラブ」（ジュニアユース）で、カテゴリ名「地元中学校サッカー部」と
// クラブ名「蒼空ユナイテッドJY」が並んでいたため（Gemini 第5回答 §1-3）。
// 学校名・クラブ名は clubName（src/data/clubNames.js）が持つ。

// --- 俺TUEEEE無双ランク（1周目は「無名の補欠候補」からスタート） ---
const getUnrivaledRank = (age, rating, totalGenerations = 1) => {
  const expectedByAge = age <= 11 ? 8 : age <= 14 ? 20 : age <= 17 ? 42 : age <= 21 ? 85 : 160;
  const ratio = rating / expectedByAge;

  if (ratio >= 30 || rating >= 6500) {
    return {
      lv: 5,
      title: '次元超越のフットボール神',
      badge: 'bg-rose-950 border-rose-400 text-rose-200',
      fanMult: 1.4,
      zoneMult: 1.2,
      flavor:
        '「もはや同じ人間とは思えない…！」世界中の名将が戦術を放棄して頭を抱える、サッカー史の常識を塗り替えた神域の存在！'
    };
  }
  if (ratio >= 11.0 || rating >= 1500) {
    return {
      lv: 4,
      title: '生ける伝説・世界の王',
      badge: 'bg-amber-950 border-amber-400 text-amber-200',
      fanMult: 1.28,
      zoneMult: 1.15,
      flavor:
        '「信じられん、一人で試合の空気を支配しているぞ！」相手のダブルチームもトリプルチームも赤子のように翻弄する絶対的支配者！'
    };
  }
  if (ratio >= 4.2 || rating >= 380) {
    return {
      lv: 3,
      title: '世代最強の怪物',
      badge: 'bg-purple-950 border-purple-400 text-purple-200',
      fanMult: 1.18,
      zoneMult: 1.1,
      flavor:
        '「なんだあのバケモノは…！プロスカウトがネット裏で腰を抜かしているぞ！」格上相手を次々と薙ぎ倒す異次元の天才！'
    };
  }
  if (ratio >= 1.8 || (totalGenerations >= 2 && rating >= 14)) {
    return {
      lv: 2,
      title: '規格外の神童',
      badge: 'bg-sky-950 border-sky-400 text-sky-200',
      fanMult: 1.08,
      zoneMult: 1.05,
      flavor:
        '「おい見たか今のトラップ！？ 同年代のレベルじゃねえぞ…！」前世の経験と記憶が身体に馴染み、周囲の視線が驚きに変わっていく！'
    };
  }
  return {
    lv: 1,
    title: '無名の補欠候補',
    badge: 'bg-slate-900 border-slate-700 text-slate-400',
    fanMult: 1.0,
    zoneMult: 1.0,
    flavor:
      '「足も遅いしトラップも下手だな…」まだ誰にも期待されていない弱小チームの補欠候補。今はただ泥臭く基礎を積み上げるしかない。'
  };
};

// --- ファン熱狂ランク計算 ---
const getFanRankInfo = (fans = 0) => {
  if (fans >= 5000000) {
    return { lv: 6, title: '世界熱狂神話', powerMult: 1.28, crystalMult: 1.22, zoneMult: 1.18, nextReq: null };
  }
  if (fans >= 500000) {
    return { lv: 5, title: '国民的メガスター', powerMult: 1.2, crystalMult: 1.16, zoneMult: 1.14, nextReq: 5000000 };
  }
  if (fans >= 50000) {
    return { lv: 4, title: '全国区カリスマ', powerMult: 1.14, crystalMult: 1.1, zoneMult: 1.1, nextReq: 500000 };
  }
  if (fans >= 5000) {
    return { lv: 3, title: '満員サポーター', powerMult: 1.09, crystalMult: 1.06, zoneMult: 1.06, nextReq: 50000 };
  }
  if (fans >= 400) {
    return { lv: 2, title: '地元の人気者', powerMult: 1.04, crystalMult: 1.03, zoneMult: 1.03, nextReq: 5000 };
  }
  return { lv: 1, title: '無名の新星', powerMult: 1.0, crystalMult: 1.0, zoneMult: 1.0, nextReq: 400 };
};

// --- 4段階ティア制ライバル定義 ---
const RIVAL_TIERS = [
  {
    tier: 0,
    minCat: 0,
    name: '皇 怜央',
    alias: 'ユース年代の天才司令塔',
    baseRating: 18,
    quote: '「お前の泥臭いサッカーじゃ、俺のパスワークには一生追いつけない。」',
    coopQuote: '「お前と組めば日本のパスサッカーは完成する！共に世界へ行こう！」',
    perkId: 'rival_perk_0',
    perkLabel: '怜央の戦術眼継承（戦術上限+4 / 確信+10%）'
  },
  {
    tier: 1,
    minCat: 8,
    name: '氷室 凱',
    alias: '鋼鉄フィジカルの怪物FW',
    baseRating: 180,
    quote: '「フィジカルが全てだ。当たりの強さで俺に勝てる日本人はいない。」',
    coopQuote: '「俺のフィジカルとお前の技術が噛み合えば、どのDFも止められん！」',
    perkId: 'rival_perk_1',
    perkLabel: '氷室の鋼鉄肉体秘伝（身体上限+7 / 決定戦力+6%）'
  },
  {
    tier: 2,
    minCat: 12,
    name: 'マルコ・ロッシ',
    alias: '欧州CCの戦術鬼才',
    baseRating: 1100,
    quote: '「欧州のインテンシティは別次元だ。極東の選手に何ができる？」',
    coopQuote: '「認めるよ…君こそが欧州最高峰のフットボーラーだ！」',
    perkId: 'rival_perk_2',
    perkLabel: 'ロッシの欧州王座秘伝（全上限+10 / 全試合戦力+7%）'
  },
  {
    tier: 3,
    minCat: 14,
    name: 'レオナルド・神崎',
    alias: 'バロンドール3連覇王者',
    baseRating: 3600,
    quote: '「世界の頂点は孤独だ。俺の領域まで上がってこられるか？」',
    coopQuote: '「ついに俺と肩を並べる男が現れたか…最高のライバルだ！」',
    perkId: 'rival_perk_3',
    perkLabel: '王者の究極神髄（全上限+18 / 全能力成長+10%）'
  }
];

// --- 恋愛パートナー候補（4タイプ・自分の属性/実績で解放・結婚後は恋愛欄非表示！） ---
const PARTNER_TYPES = {
  childhood: {
    id: 'childhood',
    name: '幼馴染のマネージャー',
    reqText: '15歳以上（条件なし）',
    checkUnlock: (s) => s.age >= 15,
    perk: '全能力成長 +5% / 自然回復 +8%'
  },
  athlete: {
    id: 'athlete',
    name: '陸上部のアスリート恋人',
    reqText: '16歳以上 & 総合力25以上',
    checkUnlock: (s, r) => s.age >= 16 && r >= 25,
    perk: '試合全戦力 +7% / 身体成長 +7%'
  },
  announcer: {
    id: 'announcer',
    name: 'スポーツアナウンサー',
    reqText: '18歳以上 & J3プロ以上 & ファン1,000人',
    checkUnlock: (s) => s.age >= 18 && (s.categoryId || 0) >= 9 && (s.fans || 0) >= 1000,
    perk: '年俸 +15% / ファン +20%'
  },
  actress: {
    id: 'actress',
    name: '国民的トップ女優',
    reqText: '20歳以上 & J1/欧州以上 & ファン30,000人',
    checkUnlock: (s) => s.age >= 20 && (s.categoryId || 0) >= 11 && (s.fans || 0) >= 30000,
    perk: '全能力上限 +25 / 年俸 +22%'
  },
  // ===== ここから下は上位転生を経てから出会う相手 =====
  //
  // 本人の要望（2026-11-30）:
  //   「4人コンプ→2次転生後、さらに4人選択肢が増えるようにするか。
  //     いろんな属性の女性をそろえる」
  //
  // 何十回も同じ年を繰り返した人間が、ようやく目を向けられるようになった相手たち。
  doctor: {
    id: 'doctor',
    name: 'スポーツドクター',
    reqText: '上位転生後・22歳以上',
    checkUnlock: (s) => (s.ascensionCount || 0) >= 1 && s.age >= 22,
    perk: '衰え -12% / 体力上限 +30'
  },
  chef: {
    id: 'chef',
    name: '専属シェフ',
    reqText: '上位転生後・20歳以上',
    checkUnlock: (s) => (s.ascensionCount || 0) >= 1 && s.age >= 20,
    perk: '身体成長 +10% / 自然回復 +15%'
  },
  musician: {
    id: 'musician',
    name: '無名のミュージシャン',
    reqText: '上位転生後・18歳以上',
    checkUnlock: (s) => (s.ascensionCount || 0) >= 1 && s.age >= 18,
    perk: '精神上限 +40 / 閃き +1.2%'
  },
  analyst: {
    id: 'analyst',
    name: 'データアナリスト',
    reqText: '上位転生後・24歳以上 & 欧州以上',
    checkUnlock: (s) => (s.ascensionCount || 0) >= 1 && s.age >= 24 && (s.categoryId || 0) >= 12,
    perk: '戦術眼成長 +14% / 確信 +25%'
  }
};

// --- 趣味定義（4種・頭の中の知識・技能なのでタイムリープ後も永続保持！・円単位コスト） ---
// 確信の値段は v0.7.1 で 1/4 にした（FORESIGHT_DEF と同じ理由）
const HOBBIES_DEF = [
  {
    id: 'chess',
    name: 'チェス（盤面俯瞰力）',
    minAge: 10,
    baseG: 14000,
    basePt: 22,
    growth: 2.0,
    maxLv: 5,
    short: '戦術成長+5% & 確信+7%/Lv（記憶永続）'
  },
  {
    id: 'cooking',
    name: '栄養料理（セルフケア）',
    minAge: 12,
    baseG: 12000,
    basePt: 14,
    growth: 1.95,
    maxLv: 5,
    short: '最大体力+8 & 自然回復+7%/Lv（記憶永続）'
  },
  {
    id: 'golf',
    name: 'ゴルフ（集中＆メンタル）',
    minAge: 15,
    baseG: 18000,
    basePt: 19,
    growth: 2.0,
    maxLv: 5,
    short: '最大精神+6 & 決定戦力+4%/Lv（記憶永続）'
  },
  {
    id: 'supercar',
    name: '名車コレクション知識',
    minAge: 18,
    baseG: 50000,
    basePt: 38,
    growth: 2.2,
    maxLv: 5,
    short: '年俸+8% & ファン+12%/Lv（記憶永続）'
  }
];

// --- 絆のお守り（全6種） ---
const CHARMS_DEF = [
  {
    id: 'charm_rival',
    name: '宿敵の交換ユニフォーム',
    source: '宿敵ライバルに5勝',
    effect: '格上・宿敵戦力 +12% / 全成長 +6%'
  },
  {
    id: 'charm_lover',
    name: '手編みの絆ミサンガ',
    source: '恋愛親密度20到達',
    effect: '体力・精神自然回復 +22% / 練習消費 -8%'
  },
  {
    id: 'charm_coach',
    name: '恩師の戦術手帳',
    source: 'コーチ指導信頼Lv.4到達',
    effect: '確信獲得 +28% / 戦術成長 +10%'
  },
  {
    id: 'charm_cup',
    name: '黄金キャプテンマーク',
    source: 'カップ戦通算3勝',
    effect: '全試合戦力 +10% / 年俸 +18%'
  },
  {
    id: 'charm_club',
    name: '地元クラブ名誉エンブレム',
    source: '地元クラブ育成Lv.4到達',
    effect: 'チーム援護戦力 +18% / 毎月資金 +2,500円'
  },
  {
    id: 'charm_champion',
    name: '世界制覇の記念メダル',
    source: '欧州CC強豪以上到達',
    effect: '獲得継承結晶 +15% / 全能力成長 +10%'
  }
];

// --- ハイブリッド特性定義（全7種：各POS 50試合で永久習得し、他POSでも自由に装備可能！） ---
const POSITION_TRAITS_DEF = [
  {
    id: 'trait_cf',
    pos: 'CF',
    name: '【CF特性】ボックス内の嗅覚',
    reqMatches: 50,
    effect: '決定戦力 +14% / ゴール期待値大幅UP'
  },
  {
    id: 'trait_wg',
    pos: 'WG',
    name: '【WG特性】サイドの稲妻突破',
    reqMatches: 50,
    effect: '攻撃・中盤戦力 +9% / 技術成長 +10%'
  },
  {
    id: 'trait_omf',
    pos: 'OMF',
    name: '【OMF特性】キラーパス供給',
    reqMatches: 50,
    effect: '中盤戦力 +14% / 確信獲得 +18%'
  },
  {
    id: 'trait_cmf',
    pos: 'CMF',
    name: '【CMF特性】無尽蔵の心臓',
    reqMatches: 50,
    effect: '全試合戦力 +8% / 消費体力 -10%'
  },
  {
    id: 'trait_sb',
    pos: 'SB',
    name: '【SB特性】オーバーラップ援護',
    reqMatches: 50,
    effect: '中盤・守備戦力 +10% / 自然回復 +12%'
  },
  {
    id: 'trait_cb',
    pos: 'CB',
    name: '【CB特性】空中戦の絶対王者',
    reqMatches: 50,
    effect: '守備戦力 +16% / 格上戦力 +8%'
  },
  {
    id: 'trait_gk',
    pos: 'GK',
    name: '【GK特性】神懸かりの守護壁',
    reqMatches: 50,
    effect: '守備戦力 +18% / 失点期待値大幅軽減'
  }
];

// --- ポジション別固有マイルストーンイベント（全7POS × 3段階 = 21イベント） ---
const POS_MILESTONE_EVENTS = [
  { id: 'CF_15', pos: 'CF', req: 15, title: '【CF物語1】裏抜けの極意', rewardText: '決定上限 +2', capKey: 'sht', capAdd: 2 },
  { id: 'CF_45', pos: 'CF', req: 45, title: '【CF物語2】エリア内の絶対捕食者', rewardText: '決定上限 +4', capKey: 'sht', capAdd: 4 },
  { id: 'CF_90', pos: 'CF', req: 90, title: '【CF物語3】伝説の9番継承', rewardText: '決定上限 +8', capKey: 'sht', capAdd: 8 },
  { id: 'WG_15', pos: 'WG', req: 15, title: '【WG物語1】縦突破の緩急', rewardText: '技術上限 +2', capKey: 'tec', capAdd: 2 },
  { id: 'WG_45', pos: 'WG', req: 45, title: '【WG物語2】カットインの芸術', rewardText: '技術上限 +4', capKey: 'tec', capAdd: 4 },
  { id: 'WG_90', pos: 'WG', req: 90, title: '【WG物語3】サイドを支配する稲妻', rewardText: '技術上限 +8', capKey: 'tec', capAdd: 8 },
  { id: 'OMF_15', pos: 'OMF', req: 15, title: '【OMF物語1】背後のスペース認知', rewardText: '戦術上限 +2', capKey: 'iq', capAdd: 2 },
  { id: 'OMF_45', pos: 'OMF', req: 45, title: '【OMF物語2】針の穴を通すスルーパス', rewardText: '技術上限 +4', capKey: 'tec', capAdd: 4 },
  { id: 'OMF_90', pos: 'OMF', req: 90, title: '【OMF物語3】黄金の10番の系譜', rewardText: '戦術上限 +8', capKey: 'iq', capAdd: 8 },
  { id: 'CMF_15', pos: 'CMF', req: 15, title: '【CMF物語1】360度の首振り習慣', rewardText: '戦術上限 +2', capKey: 'iq', capAdd: 2 },
  { id: 'CMF_45', pos: 'CMF', req: 45, title: '【CMF物語2】90分落ちない心臓', rewardText: '身体上限 +4', capKey: 'phy', capAdd: 4 },
  { id: 'CMF_90', pos: 'CMF', req: 90, title: '【CMF物語3】ピッチ上の指揮官', rewardText: '戦術上限 +8', capKey: 'iq', capAdd: 8 },
  { id: 'SB_15', pos: 'SB', req: 15, title: '【SB物語1】タイミング抜群のオーバーラップ', rewardText: '身体上限 +2', capKey: 'phy', capAdd: 2 },
  { id: 'SB_45', pos: 'SB', req: 45, title: '【SB物語2】ピンポイント高速クロス', rewardText: '技術上限 +4', capKey: 'tec', capAdd: 4 },
  { id: 'SB_90', pos: 'SB', req: 90, title: '【SB物語3】サイドを制圧する鉄人', rewardText: '身体上限 +8', capKey: 'phy', capAdd: 8 },
  { id: 'CB_15', pos: 'CB', req: 15, title: '【CB物語1】1対1の予測と間合い', rewardText: '身体上限 +2', capKey: 'phy', capAdd: 2 },
  { id: 'CB_45', pos: 'CB', req: 45, title: '【CB物語2】空中戦の絶対的支配', rewardText: '身体上限 +4', capKey: 'phy', capAdd: 4 },
  { id: 'CB_90', pos: 'CB', req: 90, title: '【CB物語3】難攻不落のディフェンスリーダー', rewardText: '身体上限 +8', capKey: 'phy', capAdd: 8 },
  { id: 'GK_15', pos: 'GK', req: 15, title: '【GK物語1】至近距離の反射セーブ', rewardText: '戦術上限 +2', capKey: 'iq', capAdd: 2 },
  { id: 'GK_45', pos: 'GK', req: 45, title: '【GK物語2】DFライン統率のコーチング', rewardText: '身体上限 +4', capKey: 'phy', capAdd: 4 },
  { id: 'GK_90', pos: 'GK', req: 90, title: '【GK物語3】絶望を与える神の守護壁', rewardText: '戦術上限 +8', capKey: 'iq', capAdd: 8 }
];

// --- 蒼空FC・5人の同僚選手育成定義（円単位コスト） ---
// 地元クラブを昇格させるのに必要な、自分の到達カテゴリ。
//
// 本人指摘（2026-11-23）:
//   「地元クラブがいとも簡単に世界的クラブになってしまうのも違和感」
//
// 金と確信だけで Lv7（世界王者クラブ）まで買えてしまうのがおかしい。
// 地元のクラブが世界に出ていくには、連れていく選手が世界に居る必要がある。
const LOCAL_CLUB_REQ_CAT = { 2: 12, 3: 13, 4: 13, 5: 14, 6: 15, 7: 16 };
// クラブLvを上げるのに必要な所属カテゴリの名前。
// cat14（旧W杯日本代表）は所属カテゴリとして使わないので、Lv5 は実際には銀河系（cat15）到達で開く。
// v0.7.0 まではボタンに「W杯日本代表・世界頂点到達で昇格可」と出ていて、到達できない条件に見えていた。
// クラブ昇格の費用（資金・確信）。Lv が上がるごとに growth 倍。
// 前の人生で蒼空FCを何Lvまで育てたか（localClubMemoryLv）で安くなる（v0.7.2 / Gemini 第7回答）。
// クラブそのものは毎周ゼロから。持ち越すのは「運営の記憶」だけ。
//   記憶Lv1 → 割引なし ／ 記憶Lv7 → 52%（Lv1ごとに8%引き）
const LOCAL_CLUB_TIER_COST = { g: 35000, pt: 140, growth: 2.25 };
const LOCAL_CLUB_MEMORY_DISCOUNT_PER_LV = 0.08;
const localClubMemoryMult = (s) =>
  1 - LOCAL_CLUB_MEMORY_DISCOUNT_PER_LV * (Math.min(7, Math.max(1, s?.localClubMemoryLv || 1)) - 1);
// 資金の費用は年俸に連動させる（v0.8 / Gemini 第7回答 §3-7 案C）。
// オーナー「億とか兆単位のカネの使い道欲しい」。v0.7 までは数万〜数百万円のままで、
// 年俸が億を超えるとただ同然だった。年俸 500万円を基準に、それを超えたぶん比例して高くなる。
const LOCAL_CLUB_SCALE_REF_SALARY = 5000000;
const localClubMoneyScale = (s) => Math.max(1, (s?.contract?.annual || 0) / LOCAL_CLUB_SCALE_REF_SALARY);
// --- 実践戦術コンサルティング（v0.8 / Gemini 第7回答 §3-7 案B）---
// オーナー「億とか兆単位のカネの使い道欲しい。金だけあっても確信不足で買えないみたいなシチュエーションが多すぎる。」
// 資金だけを払って確信を買う。1回の値段は年俸の25%（最低100万円）で、この人生で買うたびに1.25倍に上がる。
// 得られる確信は「1回の基準額 ÷ 2万円」で一定（値段だけが上がる）。人生ごとに回数はリセット
const CONSULT_MIN_PRICE = 1000000;
const CONSULT_SALARY_RATIO = 0.25;
const CONSULT_PRICE_GROWTH = 1.25;
const CONSULT_YEN_PER_CONVICTION = 20000;
const consultBaseOf = (s) => Math.max(CONSULT_MIN_PRICE, Math.floor((s?.contract?.annual || 0) * CONSULT_SALARY_RATIO));
const consultPriceOf = (s) => Math.floor(consultBaseOf(s) * Math.pow(CONSULT_PRICE_GROWTH, s?.consultCount || 0));
const consultGainOf = (s) => Math.floor(consultBaseOf(s) / CONSULT_YEN_PER_CONVICTION);

// --- 宇宙との交信技術（v0.8 / Gemini 第7回答 §3-3）---
// 第2段階以降でトロフィーを75%以上集めると解放される、三次転生への道。
// 5歳0ヶ月〜10歳11ヶ月のあいだだけ私財を投じられる。1回の人生で入れられるのは、
// いま建てている段階の費用の半分まで。だから1段階に最低2回の人生がかかる。
// ⚠️ 費用は仮置き（2026-12-04）。上位転生後の子ども時代の資金の実測で調整する
const COSMIC_STAGES = [
  {
    id: 'receiver',
    name: '基礎受信機',
    cost: 1e8,
    text: '裏山に中古のパラボラを据えた。夜中、ノイズの底に、規則正しく並んだ短い信号が混じっている。三拍子。どこかで、誰かがボールを蹴っている間隔に聞こえた。'
  },
  {
    id: 'amplifier',
    name: '量子増幅器',
    cost: 4e8,
    text: '信号を増幅すると、拍の並びが試合の流れと同じ形をしていることが分かった。押し込み、跳ね返され、また押し込む。向こうでも、90分は90分らしい。'
  },
  {
    id: 'satellite',
    name: '軌道衛星網',
    cost: 1.6e9,
    text: '打ち上げた衛星が、信号の出どころを空の一点に絞り込んだ。地球からは見えない星の裏側。そこから、こちらの試合を見ている者がいる。'
  },
  {
    id: 'beacon',
    name: '亜空間ビーコン',
    cost: 6.4e9,
    text: 'はじめてこちらから送り返した。何度も繰り返してきた5歳から10歳までの数年で、いちばん長い数分だった。返事は、ボールが一つ転がる音に似ていた。'
  },
  {
    id: 'gate',
    name: '銀河ゲート',
    cost: 2.56e10,
    text: 'ゲートが開いた。向こう側に、11人が並んでいる。こちらの人数に合わせてくれたのだと、あとで知った。'
  }
];
const COSMIC_LIFE_CAP_RATIO = 0.5;
const COSMIC_TROPHY_RATIO = 0.75;
const COSMIC_MAX_AGE = 10;
const cosmicStageOf = (s) => Math.max(0, Math.min(COSMIC_STAGES.length, s?.cosmicStage || 0));
const cosmicLifeCapOf = (s) => {
  const st = COSMIC_STAGES[cosmicStageOf(s)];
  return st ? Math.floor(st.cost * COSMIC_LIFE_CAP_RATIO) : 0;
};
// ゼノ・イレブン。銀河系ドリームイレブン（cat15）の要求総合力を基準にする
const XENO_ELEVEN_CAT = 15;
// ラプラスの戦術眼（第3段階以降・交信を果たした人だけ）。全試合戦力 ×1.25、期待得点の上限 5.2 → 6.5
const laplaceActive = (s) => (s?.ascensionCount || 0) >= 2 && Boolean(s?.cosmicContactWon);

/** 同僚・施設・クラブ昇格の費用の倍率。資金は年俸連動×記憶割引、確信は記憶割引だけ */
const localClubCostMult = (s) => {
  const mem = localClubMemoryMult(s);
  return { g: localClubMoneyScale(s) * mem, pt: mem };
};
const localClubTierCost = (s) => {
  const m = localClubMemoryMult(s);
  return {
    g: Math.floor(LOCAL_CLUB_TIER_COST.g * m * localClubMoneyScale(s)),
    pt: Math.floor(LOCAL_CLUB_TIER_COST.pt * m),
    growth: LOCAL_CLUB_TIER_COST.growth
  };
};
const localClubReqCatName = (lv) => {
  let id = LOCAL_CLUB_REQ_CAT[lv];
  if (id === NATIONAL_TEAM_CATEGORY) id += 1;
  return CATEGORIES[id]?.name || '';
};

const LOCAL_CLUB_MATES = [
  {
    id: 'mate_gk',
    name: '日向 健太',
    pos: 'GK',
    baseG: 6500,
    basePt: 25,
    growth: 1.72,
    maxLv: 20,
    short: '守備の戦力 +2.8%/Lv'
  },
  {
    id: 'mate_cb',
    name: '鉄壁 剛',
    pos: 'CB',
    baseG: 7000,
    basePt: 28,
    growth: 1.72,
    maxLv: 20,
    short: '守備の戦力 +2.5%/Lv'
  },
  {
    id: 'mate_cmf',
    name: '水瀬 遥',
    pos: 'CMF',
    baseG: 7500,
    basePt: 32,
    growth: 1.74,
    maxLv: 20,
    short: '中盤の戦力 +2.5%/Lv'
  },
  {
    id: 'mate_wg',
    name: '風間 疾風',
    pos: 'WG',
    baseG: 8000,
    basePt: 35,
    growth: 1.74,
    maxLv: 20,
    short: '中盤の戦力 +2%/Lv'
  },
  {
    id: 'mate_fw',
    name: '神谷 蓮',
    pos: 'CF',
    baseG: 8500,
    basePt: 38,
    growth: 1.76,
    maxLv: 20,
    short: '決定力の戦力 +2.5%/Lv'
  }
];

// --- 蒼空FC・4つのクラブ施設運営定義（円単位コスト） ---
const LOCAL_CLUB_FACILITIES = [
  {
    id: 'fac_turf',
    name: 'ハイブリッド天然芝ピッチ',
    baseG: 14000,
    basePt: 50,
    growth: 1.85,
    maxLv: 15,
    short: '練習の伸び +3.5%/Lv'
  },
  {
    id: 'fac_cafeteria',
    name: '専用栄養食堂＆リカバリー棟',
    baseG: 15000,
    basePt: 55,
    growth: 1.85,
    maxLv: 15,
    short: '体力・精神の回復 +6%/Lv'
  },
  {
    id: 'fac_scout',
    name: '全国スカウト網＆ユース寮',
    baseG: 18000,
    basePt: 70,
    growth: 1.9,
    maxLv: 15,
    short: 'ファン獲得 +8%/Lv・年俸 +5%/Lv'
  },
  {
    id: 'fac_stadium',
    name: 'ホーム専用スタジアム拡張',
    baseG: 26000,
    basePt: 100,
    growth: 1.95,
    maxLv: 15,
    short: '毎月 +4,500円/Lv・ファン +15人/Lv'
  }
];

// --- ベースゲノム定義（100周目バランスへ倍率調整＆7歳ジュニア進路3種＋子ども才能別ゲノム追加） ---
// ゲノムの Lv と、その Lv に必要な値。step（一定間隔）か thresholds（Lvごとの累計値。v0.8 の神話ゲノム）
const genomeLvFromVal = (def, val) =>
  def.thresholds ? def.thresholds.filter((t) => val >= t).length : Math.floor(val / def.step);
const genomeTargetAt = (def, lv) => {
  if (lv <= 0) return 0;
  if (def.thresholds) return def.thresholds[Math.min(lv, def.thresholds.length) - 1];
  return lv * def.step;
};

const BASE_GENOME_DEF = [
  // ===== リーグ専用ゲノム =====
  //
  // その国で戦い続けた人だけが身につける。
  // 本人の要望（2026-11-26）:
  //   「4大リーグ以外のディープなリーグも実装して、
  //     そこにしかないゲノムやフレーバーテキストを入れていきたい」
  //
  // euroMastery[国] は、その国で1試合するごとに +1（勝てば +2）。
  {
    id: 'league_england_dna',
    name: '雨中の泥仕合',
    maxLv: 5,
    condition: 'イングランドでの戦績',
    effectDesc: (lv) => `身体成長 +${lv * 3}% / 劣勢時の戦力 +${lv * 3}%`,
    getStatVal: (s) => (s.euroMastery || {}).england || 0,
    step: 60
  },
  {
    id: 'league_spain_dna',
    name: '止まらない足',
    maxLv: 5,
    condition: 'スペインでの戦績',
    effectDesc: (lv) => `技術成長 +${lv * 3}% / 確信 +${lv * 4}%`,
    getStatVal: (s) => (s.euroMastery || {}).spain || 0,
    step: 60
  },
  {
    id: 'league_italy_dna',
    name: '二時間のミーティング',
    maxLv: 5,
    condition: 'イタリアでの戦績',
    effectDesc: (lv) => `守備戦力 +${lv * 3.5}% / 戦術眼成長 +${lv * 3}%`,
    getStatVal: (s) => (s.euroMastery || {}).italy || 0,
    step: 60
  },
  {
    id: 'league_france_dna',
    name: '十八歳のスタメン',
    maxLv: 5,
    condition: 'フランスでの戦績',
    effectDesc: (lv) => `20歳以下の成長 +${lv * 6}% / ファン +${lv * 5}%`,
    getStatVal: (s) => (s.euroMastery || {}).france || 0,
    step: 60
  },
  {
    id: 'league_dutch_dna',
    name: 'スペースを数える目',
    maxLv: 5,
    condition: 'オランダでの戦績',
    effectDesc: (lv) => `戦術眼成長 +${lv * 5}% / 全上限 +${lv * 2}`,
    getStatVal: (s) => (s.euroMastery || {}).netherlands || 0,
    step: 50
  },
  {
    id: 'league_portugal_dna',
    name: '石畳のボールタッチ',
    maxLv: 5,
    condition: 'ポルトガルでの戦績',
    effectDesc: (lv) => `技術成長 +${lv * 5}% / 決定戦力 +${lv * 3}%`,
    getStatVal: (s) => (s.euroMastery || {}).portugal || 0,
    step: 50
  },
  {
    id: 'league_belgium_dna',
    name: '四か国語のロッカー',
    maxLv: 5,
    condition: 'ベルギーでの戦績',
    effectDesc: (lv) => `年俸 +${lv * 4}% / ファン +${lv * 4}%`,
    getStatVal: (s) => (s.euroMastery || {}).belgium || 0,
    step: 50
  },
  {
    id: 'league_turkey_dna',
    name: '背中で読む',
    maxLv: 5,
    condition: 'トルコでの戦績',
    effectDesc: (lv) => `精神上限 +${lv * 10} / 全試合戦力 +${lv * 3}%`,
    getStatVal: (s) => (s.euroMastery || {}).turkey || 0,
    step: 50
  },
  {
    id: 'league_brazil_dna',
    name: '悪い芝のジンガ',
    maxLv: 5,
    condition: 'ブラジルでの戦績',
    effectDesc: (lv) => `技術成長 +${lv * 4}% / 閃き +${lv * 0.5}%`,
    getStatVal: (s) => (s.euroMastery || {}).brazil || 0,
    step: 50
  },
  {
    id: 'league_argentina_dna',
    name: '負けたら帰れない',
    maxLv: 5,
    condition: 'アルゼンチンでの戦績',
    effectDesc: (lv) => `劣勢時の戦力 +${lv * 6}% / 身体成長 +${lv * 3}%`,
    getStatVal: (s) => (s.euroMastery || {}).argentina || 0,
    step: 50
  },
  // ===== 桁違いの到達点（周回を重ねた人だけが届く） =====
  //
  // 前線に固定する圧力を作らないよう、得点・アシスト・守備・出場・
  // 練習量・現役年数に同じ重さで置いてある。
  // step が巨大なので、Lv1 を取るだけでも何十周ぶんの積み上げが要る。
  // v0.8: 最大Lv5・Lvごとに1桁ずつ上がる階段に作り直した（Gemini 第7回答 §3-6）。
  // オーナー「エンドコンテンツゲノムが途方もなさすぎる。5レベルで、1レベルあがるごとにガツンと桁が上がっていくみたいなのは？」
  // 効果は v0.7 の Lv10 の強さを Lv5 で出す（1Lvあたり2倍）。thresholds は各Lvに必要な累計値
  {
    id: 'myth_scorer_dna',
    name: '【神話】得点の伝説',
    maxLv: 5,
    condition: '通算ゴール数（1,000 → 1万 → 10万 → 100万 → 1,000万）',
    effectDesc: (lv) => `決定戦力 +${lv * 12}% / 全上限 +${lv * 24}`,
    getStatVal: (s) => s.totalCareerGoals || 0,
    thresholds: [1000, 10000, 100000, 1000000, 10000000]
  },
  {
    id: 'myth_creator_dna',
    name: '【神話】司令塔の設計図',
    maxLv: 5,
    condition: '通算アシスト数（1,000 → 1万 → 10万 → 100万 → 1,000万）',
    effectDesc: (lv) => `戦術眼成長 +${lv * 12}% / 全上限 +${lv * 24}`,
    getStatVal: (s) => s.totalCareerAssists || 0,
    thresholds: [1000, 10000, 100000, 1000000, 10000000]
  },
  {
    id: 'myth_winner_dna',
    name: '【神話】常勝の王',
    maxLv: 5,
    condition: '通算勝利数（500 → 5,000 → 5万 → 50万 → 500万）',
    effectDesc: (lv) => `全試合戦力 +${lv * 10}% / 全上限 +${lv * 30}`,
    getStatVal: (s) => s.careerWins || 0,
    thresholds: [500, 5000, 50000, 500000, 5000000]
  },
  {
    id: 'myth_ironwall_dna',
    name: '【神話】守護の壁',
    maxLv: 5,
    condition: 'CB・GK・SBでの通算出場（500 → 5,000 → 5万 → 50万 → 500万）',
    effectDesc: (lv) => `守備戦力 +${lv * 14}%`,
    getStatVal: (s) => s.careerDefMatches || 0,
    thresholds: [500, 5000, 50000, 500000, 5000000]
  },
  {
    id: 'myth_ever_dna',
    name: '【神話】鉄人の記録',
    maxLv: 5,
    condition: '通算出場試合数（1,000 → 1万 → 10万 → 100万 → 1,000万）',
    effectDesc: (lv) => `全能力成長 +${lv * 8}% / 全上限 +${lv * 40}`,
    getStatVal: (s) => s.careerTotalMatches || 0,
    thresholds: [1000, 10000, 100000, 1000000, 10000000]
  },
  {
    id: 'myth_grind_dna',
    name: '【神話】反復の求道者',
    maxLv: 5,
    condition: '全練習の累計回数（1万 → 10万 → 100万 → 1,000万 → 1億）',
    effectDesc: (lv) => `全能力成長 +${lv * 10}% / 閃き +${(lv * 0.8).toFixed(1)}%`,
    getStatVal: (s) =>
      Object.values(s.careerDrillCounts || {}).reduce((a, b) => a + (b || 0), 0),
    thresholds: [10000, 100000, 1000000, 10000000, 100000000]
  },
  {
    id: 'myth_eternal_dna',
    name: '【神話】不老の現役',
    maxLv: 5,
    condition: '35歳以降の現役月数（120 → 600 → 3,000 → 1.5万 → 6万ヶ月）',
    effectDesc: (lv) => `衰え -${lv * 8}% / 引退寿命 +${lv * 6}歳`,
    getStatVal: (s) => s.careerVeteranMonths || 0,
    thresholds: [120, 600, 3000, 15000, 60000]
  },
  {
    id: 'myth_mentor_dna',
    name: '【神話】師の系譜',
    maxLv: 5,
    condition: '師弟特訓の累計（100 → 1,000 → 5,000 → 2万 → 10万）',
    effectDesc: (lv) => `全上限 +${lv * 20} / 確信 +${lv * 10}%`,
    getStatVal: (s) => s.careerProtegeExp || 0,
    thresholds: [100, 1000, 5000, 20000, 100000]
  },
  // ===== ひとつの能力を突き詰めた証 =====
  //
  // 本人の要望:「もっと1つの能力を突き詰めるインセンティブを作りたい」
  // 最大の能力が他3つの合計を超えたときだけ伸びる。満遍なく上げると一生 Lv0。
  {
    id: 'mono_master_dna',
    name: '【極】一点突破の証',
    maxLv: 10,
    condition: '最大能力が他3つの合計を超えた分',
    effectDesc: (lv) => `全試合戦力 +${lv * 4}%（尖っているほど効く）`,
    getStatVal: (s) => {
      const v = [s.stats?.tec || 0, s.stats?.phy || 0, s.stats?.iq || 0, s.stats?.sht || 0];
      const top = Math.max(...v);
      const rest = v.reduce((a, b) => a + b, 0) - top;
      return Math.max(0, top - rest);
    },
    step: 60
  },
  {
    id: 'striker_dna',
    name: '点取り屋の遺伝子',
    maxLv: 5,
    condition: '公式戦通算ゴール数',
    effectDesc: (lv) => `決定戦力 +${lv * 2.5}% / 決定成長 +${lv * 2.5}%`,
    getStatVal: (s) => s.totalCareerGoals || 0,
    step: 45
  },
  {
    id: 'dribbler_dna',
    name: '閃光ドリブル遺伝子',
    maxLv: 5,
    condition: '技術練習の累計回数',
    effectDesc: (lv) => `技術成長 +${lv * 2.5}% / 練習閃き率 +${(lv * 0.6).toFixed(1)}%`,
    getStatVal: (s) => s.careerDrillCounts?.tech_drill || 0,
    step: 220
  },
  {
    id: 'engine_dna',
    name: '無尽蔵の肺遺伝子',
    maxLv: 5,
    condition: '身体練習の累計回数',
    effectDesc: (lv) => `体力自然回復 +${lv * 4}%`,
    getStatVal: (s) => s.careerDrillCounts?.phy_drill || 0,
    step: 220
  },
  {
    id: 'maestro_dna',
    name: '司令塔の遺伝子',
    maxLv: 5,
    condition: '公式戦通算アシスト数',
    effectDesc: (lv) => `技術・戦術成長 +${lv * 2.5}%`,
    getStatVal: (s) => s.totalCareerAssists || 0,
    step: 35
  },
  {
    id: 'guardian_dna',
    name: '守護神の遺伝子',
    maxLv: 5,
    condition: '精神練習の累計回数',
    effectDesc: (lv) => `精神自然回復 +${lv * 4}%`,
    getStatVal: (s) => s.careerDrillCounts?.mental_image || 0,
    step: 200
  },
  {
    id: 'fortress_dna',
    name: '鉄壁DFの遺伝子',
    maxLv: 5,
    condition: '守備的POS(CB/GK/SB)出場',
    effectDesc: (lv) => `守備走力 +${lv * 3}%`,
    getStatVal: (s) => s.careerDefMatches || 0,
    step: 60
  },
  {
    id: 'protege_bond_dna',
    name: '【師弟】未来へ繋ぐ絆遺伝子',
    maxLv: 10,
    condition: '愛弟子との累計絆・特訓実績',
    effectDesc: (lv) => `全上限 +${(lv * 1.5).toFixed(1)} / 師弟連携効果 +${lv * 5}%`,
    getStatVal: (s) => s.careerProtegeExp || 0,
    step: 16
  },
  {
    id: 'child_son_prodigy_dna',
    name: '【親子鷹・息子】剛腕ストライカー二世遺伝子',
    maxLv: 8,
    condition: '息子サッカー選手との累計勝利',
    effectDesc: (lv) => `決定・身体上限 +${(lv * 2.5).toFixed(1)} / 攻撃戦力 +${lv * 4}%`,
    getStatVal: (s) => s.careerSonWins || 0,
    step: 10
  },
  {
    id: 'child_daughter_genius_dna',
    name: '【親子鷹・娘】天賦のファンタジスタ二世遺伝子',
    maxLv: 8,
    condition: '娘サッカー選手との累計勝利',
    effectDesc: (lv) => `技術・戦術上限 +${(lv * 2.5).toFixed(1)} / 全成長 +${lv * 3}%`,
    getStatVal: (s) => s.careerDaughterWins || 0,
    step: 10
  },
  {
    id: 'king_eternal_dna',
    name: '【現役魂】キング・レジェンド遺伝子',
    maxLv: 5,
    condition: '35歳以上の衰え期での現役月数',
    effectDesc: (lv) => `衰え減衰 -${lv * 10}% / 引退寿命 +${(lv * 0.6).toFixed(1)}歳`,
    getStatVal: (s) => s.careerVeteranMonths || 0,
    step: 72
  },
  {
    id: 'iron_will_dna',
    name: '不屈の勝者遺伝子',
    maxLv: 5,
    condition: '公式戦通算勝利数',
    effectDesc: (lv) => `全試合戦力 +${lv * 2}%`,
    getStatVal: (s) => s.careerWins || 0,
    step: 90
  },
  {
    id: 'allrounder_dna',
    name: '万能戦士の遺伝子',
    maxLv: 5,
    condition: '公式戦通算出場試合数',
    effectDesc: (lv) => `全試合戦力 +${lv * 2}% / 全成長 +${(lv * 1.5).toFixed(1)}%`,
    getStatVal: (s) => s.careerTotalMatches || 0,
    step: 150
  },
  {
    id: 'total_player_dna',
    name: '【全POS制覇】トータルプレイヤー遺伝子',
    maxLv: 14,
    condition: '全7ポジション各100試合熟練進捗',
    effectDesc: (lv) => `全上限 +${(lv * 1.2).toFixed(1)} / 全戦力 +${(lv * 1.5).toFixed(1)}%`,
    getStatVal: (s) => {
      const pm = s.careerPosMatches || {};
      return Object.keys(POSITIONS).reduce((acc, p) => acc + Math.min(100, pm[p] || 0), 0);
    },
    step: 50
  },
  {
    id: 'agile_body_dna',
    name: '【体格】小柄・敏捷遺伝子',
    maxLv: 5,
    isBodyGenome: true,
    condition: '小柄・俊敏型(162cm)での勝利数',
    effectDesc: (lv) => `技術成長 +${lv * 3}% / 消費体力 -${lv * 1.5}%`,
    getStatVal: (s) => s.careerBodyWins?.agile || 0,
    step: 55
  },
  {
    id: 'balanced_body_dna',
    name: '【体格】標準・万能遺伝子',
    maxLv: 5,
    isBodyGenome: true,
    condition: '標準・万能型(176cm)での勝利数',
    effectDesc: (lv) => `全能力成長 +${lv * 2}%`,
    getStatVal: (s) => s.careerBodyWins?.balanced || 0,
    step: 55
  },
  {
    id: 'tall_body_dna',
    name: '【体格】長身・パワー遺伝子',
    maxLv: 5,
    isBodyGenome: true,
    condition: '長身・パワー型(190cm)での勝利数',
    effectDesc: (lv) => `身体・決定成長 +${lv * 3}%`,
    getStatVal: (s) => s.careerBodyWins?.tall || 0,
    step: 55
  },
  {
    id: 'giant_body_dna',
    name: '【体格】超大型・規格外遺伝子',
    maxLv: 5,
    isBodyGenome: true,
    condition: '超大型・規格外(202cm)での勝利数',
    effectDesc: (lv) => `身体上限 +${lv * 1.5} / 決定戦力 +${lv * 3}%`,
    getStatVal: (s) => s.careerBodyWins?.giant || 0,
    step: 55
  },
  {
    id: 'romance_bond_dna',
    name: '【恋愛】真実の愛の遺伝子',
    maxLv: 5,
    condition: '恋愛親密度の累計値',
    effectDesc: (lv) => `全能力成長 +${lv * 2}% / 精神回復 +${lv * 4}%`,
    getStatVal: (s) => s.careerTotalAffection || 0,
    step: 35
  },
  {
    id: 'family_guardian_dna',
    name: '【家族】守護すべき家庭の遺伝子',
    maxLv: 5,
    condition: '結婚・第一子誕生イベント達成数',
    effectDesc: (lv) => `全上限 +${(lv * 1.6).toFixed(1)} / 全戦力 +${lv * 2.5}%`,
    getStatVal: (s) => s.careerFamilyEvents || 0,
    step: 1
  },
  {
    id: 'hobby_master_dna',
    name: '【趣味】多才なる求道者遺伝子',
    maxLv: 5,
    condition: '趣味レベルの累計達成数',
    effectDesc: (lv) => `年俸 +${lv * 4}% / 全成長 +${(lv * 1.5).toFixed(1)}%`,
    getStatVal: (s) => s.careerHobbyTotalLv || 0,
    step: 4
  },
  {
    id: 'coach_mentor_dna',
    name: '【人間関係】名将の教え遺伝子',
    maxLv: 5,
    condition: '恩師コーチの特別指導回数',
    effectDesc: (lv) => `練習熟練度増加 +1 / 戦術成長 +${lv * 3}%`,
    getStatVal: (s) => s.careerCoachLessons || 0,
    step: 5
  },
  {
    id: 'team_synergy_dna',
    name: '【人間関係】阿吽の呼吸遺伝子',
    maxLv: 5,
    condition: '同僚飯会＆連携イベント回数',
    effectDesc: (lv) => `中盤・守備戦力 +${lv * 3}%`,
    getStatVal: (s) => s.careerTeamDinners || 0,
    step: 5
  },
  {
    id: 'rival_crusher_dna',
    name: '【宿敵】好敵手凌駕の遺伝子',
    maxLv: 5,
    condition: '宿敵ライバル通算撃破数',
    effectDesc: (lv) => `格上・宿敵戦力 +${lv * 3.5}%`,
    getStatVal: (s) => s.careerRivalWins || 0,
    step: 8
  },
  {
    id: 'media_star_dna',
    name: '【注目】国民的スーパースター遺伝子',
    maxLv: 5,
    condition: 'メディア代表アピール通算回数',
    effectDesc: (lv) => `全上限 +${(lv * 1.2).toFixed(1)} / ファン獲得 +${lv * 8}%`,
    getStatVal: (s) => s.careerMediaCount || 0,
    step: 6
  },
  {
    id: 'local_club_dna',
    name: '【地元愛】地元クラブ育成の遺伝子',
    maxLv: 5,
    condition: '地元クラブの同僚＆施設合計Lv',
    effectDesc: (lv) => `地元クラブ戦力支援 +${lv * 4}% / 年俸 +${lv * 5}%`,
    getStatVal: (s) => {
      const mSum = Object.values(s.clubMates || {}).reduce((a, b) => a + b, 0);
      const fSum = Object.values(s.clubFacilities || {}).reduce((a, b) => a + b, 0);
      return mSum + fSum;
    },
    step: 8
  },
  {
    id: 'euro_cc_dna',
    name: '【欧州CC】チャンピオンの遺伝子',
    maxLv: 5,
    condition: '欧州CC強豪以上での勝利数',
    effectDesc: (lv) => `全上限 +${(lv * 2.5).toFixed(1)} / 全戦力 +${lv * 3}%`,
    getStatVal: (s) => s.careerEuroCcWins || 0,
    step: 20
  },
  {
    id: 'world_champ_dna',
    name: '【世界制覇】ワールドチャンピオン遺伝子',
    maxLv: 5,
    condition: 'W杯・世界頂点以上での勝利数',
    effectDesc: (lv) => `獲得継承結晶 +${lv * 5}% / 全成長 +${lv * 3}%`,
    getStatVal: (s) => s.careerWorldWins || 0,
    step: 15
  },
  // --- 7歳ジュニア期進路ゲノム（3種） ---
  {
    id: 'jr_local_dna',
    name: '【7歳進路】街のサッカー小僧遺伝子',
    maxLv: 999,
    archiveAtLv: 5,
    isPathGenome: true,
    condition: '地元ジュニア少年団ルートでの勝利',
    effectDesc: (lv) => `体力回復 +${Math.min(5, lv) * 4}% / 全上限 +${(Math.max(0, lv - 5) * 0.25).toFixed(2)}`,
    getStatVal: (s) => s.careerPathWins?.jr_local || 0,
    step: 6
  },
  {
    id: 'jr_elite_dna',
    name: '【7歳進路】早期英才教育遺伝子',
    maxLv: 999,
    archiveAtLv: 5,
    isPathGenome: true,
    condition: 'エリートジュニアコースルートでの勝利',
    effectDesc: (lv) => `技術成長 +${Math.min(5, lv) * 4}% / 全上限 +${(Math.max(0, lv - 5) * 0.3).toFixed(2)}`,
    getStatVal: (s) => s.careerPathWins?.jr_elite || 0,
    step: 6
  },
  {
    id: 'jr_abroad_dna',
    name: '【7歳留学】幼少期海外カンテラ遺伝子',
    maxLv: 999,
    archiveAtLv: 5,
    isPathGenome: true,
    condition: '幼少期海外留学（イベリア/南米）ルートでの勝利',
    effectDesc: (lv) => `全成長 +${Math.min(5, lv) * 3.5}% / 全上限 +${(Math.max(0, lv - 5) * 0.35).toFixed(2)}`,
    getStatVal: (s) => s.careerPathWins?.jr_abroad || 0,
    step: 6
  },
  // --- 12歳中学期進路ゲノム（4種） ---
  {
    id: 'grassroots_dna',
    name: '【12歳進路】雑草魂の遺伝子',
    maxLv: 999,
    archiveAtLv: 5,
    isPathGenome: true,
    condition: '地元弱小中学部ルートでの勝利',
    effectDesc: (lv) => `格上戦力 +${Math.min(5, lv) * 4}% / 全上限 +${(Math.max(0, lv - 5) * 0.3).toFixed(2)}`,
    getStatVal: (s) => s.careerPathWins?.local_jhs || 0,
    step: 4
  },
  {
    id: 'regional_jhs_dna',
    name: '【12歳進路】地域強豪クラブ遺伝子',
    maxLv: 999,
    archiveAtLv: 5,
    isPathGenome: true,
    condition: '地域強豪クラブユースルートでの勝利',
    effectDesc: (lv) => `身体・決定成長 +${Math.min(5, lv) * 3.5}% / 全上限 +${(Math.max(0, lv - 5) * 0.3).toFixed(2)}`,
    getStatVal: (s) => s.careerPathWins?.regional_jhs || 0,
    step: 4
  },
  {
    id: 'j_elite_dna',
    name: '【12歳進路】J下部JYエリート遺伝子',
    maxLv: 999,
    archiveAtLv: 5,
    isPathGenome: true,
    condition: 'J下部JYルートでの勝利',
    effectDesc: (lv) => `技・戦成長 +${Math.min(5, lv) * 3.5}% / 全上限 +${(Math.max(0, lv - 5) * 0.3).toFixed(2)}`,
    getStatVal: (s) => s.careerPathWins?.j_jy || 0,
    step: 4
  },
  {
    id: 'brazil_ginga_dna',
    name: '【12歳留学】海外ジュニア留学ジンガ遺伝子',
    maxLv: 999,
    archiveAtLv: 5,
    isPathGenome: true,
    condition: '海外ジュニアサッカー留学ルートでの勝利',
    effectDesc: (lv) => `技術成長 +${Math.min(5, lv) * 4}% / 全上限 +${(Math.max(0, lv - 5) * 0.35).toFixed(2)}`,
    getStatVal: (s) => s.careerPathWins?.brazil_ryugaku || 0,
    step: 4
  },
  {
    id: 'world_acad_12_dna',
    name: '【上位進路】世界神童アカデミー遺伝子',
    maxLv: 999,
    archiveAtLv: 5,
    isPathGenome: true,
    condition: '世界エリートアカデミー(12歳)での勝利',
    effectDesc: (lv) => `全成長 +${Math.min(5, lv) * 3}% / 全上限 +${(lv * 0.5).toFixed(1)}`,
    getStatVal: (s) => s.careerPathWins?.world_acad_12 || 0,
    step: 4
  },
  // --- 15歳高校期進路ゲノム ---
  {
    id: 'underdog_hero_dna',
    name: '【15歳進路】公立弱小校の三冠遺伝子',
    maxLv: 999,
    archiveAtLv: 5,
    isPathGenome: true,
    condition: '地元公立弱小高校ルートでカップ優勝',
    effectDesc: (lv) => `全上限 +${(Math.min(5, lv) * 1.5 + Math.max(0, lv - 5) * 0.35).toFixed(2)} / 全戦力+${Math.min(5, lv) * 2}%`,
    getStatVal: (s) => s.careerUnderdogCups || 0,
    step: 2
  },
  {
    id: 'famous_youth_dna',
    name: '【15歳進路】名門王者の遺伝子',
    maxLv: 999,
    archiveAtLv: 5,
    isPathGenome: true,
    condition: '名門Jユース・強豪校ルートでの勝利',
    effectDesc: (lv) => `全戦力 +${Math.min(5, lv) * 3}% / 全上限 +${(Math.max(0, lv - 5) * 0.3).toFixed(2)}`,
    getStatVal: (s) => s.careerPathWins?.elite_youth || 0,
    step: 5
  },
  {
    id: 'overseas_wild_dna',
    name: '【15歳留学】越境者の野性遺伝子',
    maxLv: 999,
    archiveAtLv: 5,
    isPathGenome: true,
    condition: '欧州・南米アカデミー留学で出場',
    effectDesc: (lv) => `決・身成長 +${Math.min(5, lv) * 3.5}% / 全上限 +${(Math.max(0, lv - 5) * 0.35).toFixed(2)}`,
    getStatVal: (s) => s.careerPathMatches?.overseas_acad || 0,
    step: 6
  },
  {
    id: 'spain_cantera_dna',
    name: '【15歳留学】ティキ・タカの遺伝子',
    maxLv: 999,
    archiveAtLv: 5,
    isPathGenome: true,
    condition: 'スペイン名門カンテラ留学で勝利',
    effectDesc: (lv) => `戦・技成長 +${Math.min(5, lv) * 4}% / 全上限 +${(Math.max(0, lv - 5) * 0.35).toFixed(2)}`,
    getStatVal: (s) => s.careerPathWins?.spain_cantera || 0,
    step: 5
  },
  {
    id: 'galaxy_cantera_15_dna',
    name: '【上位進路】銀河系カンテラ遺伝子',
    maxLv: 999,
    archiveAtLv: 5,
    isPathGenome: true,
    condition: '銀河系ユースカンテラ(15歳)での勝利',
    effectDesc: (lv) => `全戦力 +${Math.min(5, lv) * 3}% / 全上限 +${(lv * 0.6).toFixed(1)}`,
    getStatVal: (s) => s.careerPathWins?.galaxy_cantera_15 || 0,
    step: 5
  },
  // --- 18歳卒業後進路ゲノム ---
  {
    id: 'university_iq_dna',
    name: '【18歳進路】大卒知性派の遺伝子',
    maxLv: 999,
    archiveAtLv: 5,
    isPathGenome: true,
    condition: '大学サッカー部ルートでの戦術・勝利（高能力でも選択可）',
    effectDesc: (lv) => `戦術成長 +${Math.min(5, lv) * 3.5}% / 全上限 +${(Math.max(0, lv - 5) * 0.35).toFixed(2)}`,
    getStatVal: (s) => s.careerUniPoints || 0,
    step: 22
  },
  {
    id: 'jfl_hungry_dna',
    name: '【18歳進路】ハングリー精神の遺伝子',
    maxLv: 999,
    archiveAtLv: 5,
    isPathGenome: true,
    condition: 'JFL・社会人挑戦ルートでの勝利',
    effectDesc: (lv) => `身・決成長 +${Math.min(5, lv) * 3.5}% / 全上限 +${(Math.max(0, lv - 5) * 0.35).toFixed(2)}`,
    getStatVal: (s) => s.careerPathWins?.jfl_path || 0,
    step: 14
  },
  {
    id: 'young_pro_dna',
    name: '【18歳進路】若きプロフェッショナル遺伝子',
    maxLv: 999,
    archiveAtLv: 5,
    isPathGenome: true,
    condition: 'Jプロ契約ルートでの勝利',
    effectDesc: (lv) => `若手成長 +${Math.min(5, lv) * 5}% / 全上限 +${(Math.max(0, lv - 5) * 0.4).toFixed(2)}`,
    getStatVal: (s) => s.careerPathWins?.pro_direct || 0,
    step: 14
  },
  {
    id: 'euro_survival_dna',
    name: '【18歳留学】欧州サバイバル遺伝子',
    maxLv: 999,
    archiveAtLv: 5,
    isPathGenome: true,
    condition: '欧州2部単身挑戦ルートでの勝利',
    effectDesc: (lv) => `全上限 +${(Math.min(5, lv) * 2.0 + Math.max(0, lv - 5) * 0.45).toFixed(2)} / 全戦力+${Math.min(5, lv) * 3}%`,
    getStatVal: (s) => s.careerPathWins?.euro_trial || 0,
    step: 14
  },
  {
    id: 'euro_top_18_dna',
    name: '【上位進路】欧州メガクラブ即戦力遺伝子',
    maxLv: 999,
    archiveAtLv: 5,
    isPathGenome: true,
    condition: '欧州メガクラブ即戦力契約(18歳)での勝利',
    effectDesc: (lv) => `全上限 +${(Math.min(5, lv) * 2.5 + Math.max(0, lv - 5) * 0.5).toFixed(2)} / 年俸+${Math.min(5, lv) * 5}%`,
    getStatVal: (s) => s.careerPathWins?.euro_top_18 || 0,
    step: 16
  }
];

// --- 融合ゲノム定義（100周目バランス調整） ---
const FUSED_GENOME_DEF = [
  {
    id: 'fused_fantasista',
    name: '【融合】至高のファンタジスタ遺伝子',
    parents: ['dribbler_dna', 'maestro_dna'],
    effectDesc: '全上限 +3 / 技術・戦術成長 +16% / 全試合戦力 +5%'
  },
  {
    id: 'fused_total_football',
    name: '【融合】トータルフットボール遺伝子',
    parents: ['engine_dna', 'allrounder_dna'],
    effectDesc: '全上限 +3 / 全試合戦力 +9% / 体力自然回復 +16%'
  },
  {
    id: 'fused_emperor',
    name: '【融合】絶対王者のストライカー遺伝子',
    parents: ['striker_dna', 'iron_will_dna'],
    effectDesc: '全上限 +4 / 決定戦力 +18% / 決定成長 +16%'
  },
  {
    id: 'fused_aegis',
    name: '【融合】難攻不落の守護神遺伝子',
    parents: ['guardian_dna', 'fortress_dna'],
    effectDesc: '全上限 +3 / 守備走力 +18% / 精神自然回復 +16%'
  },
  {
    id: 'fused_soulmate_hobby',
    name: '【融合】公私充実の黄金バランス遺伝子',
    parents: ['romance_bond_dna', 'hobby_master_dna'],
    effectDesc: '全上限 +5 / 全能力成長 +14% / 年俸 +18%'
  },
  {
    id: 'fused_eternal_king',
    name: '【融合】不滅のフットボール皇帝遺伝子',
    parents: ['king_eternal_dna', 'iron_will_dna'],
    effectDesc: '全上限 +7 / 引退寿命 +2歳 / 衰え減衰65%カット'
  },
  {
    id: 'fused_eternal_rival',
    name: '【融合】時代を創る双璧のカリスマ遺伝子',
    parents: ['rival_crusher_dna', 'media_star_dna'],
    effectDesc: '全上限 +6 / 格上・宿敵戦力 +18% / 獲得結晶 +12%'
  },
  {
    id: 'fused_titan',
    name: '【融合】巨神兵フィジカル遺伝子',
    parents: ['tall_body_dna', 'giant_body_dna'],
    effectDesc: '全上限 +4 / 身体・決定成長 +16% / 決定戦力 +10%'
  },
  {
    id: 'fused_complete_body',
    name: '【融合】究極肉体適応遺伝子',
    parents: ['agile_body_dna', 'balanced_body_dna'],
    effectDesc: '全上限 +5 / 全能力成長 +15% / 消費体力 -12%'
  },
  {
    id: 'fused_phoenix',
    name: '【融合】絆のチームリーダー遺伝子',
    parents: ['coach_mentor_dna', 'team_synergy_dna'],
    effectDesc: '全上限 +4 / 全試合戦力 +10% / 熟練度増加強化'
  },
  {
    id: 'fused_revolution',
    name: '【融合】地方創生・世界制覇遺伝子',
    parents: ['local_club_dna', 'world_champ_dna'],
    effectDesc: '全上限 +8 / 獲得継承結晶 +16% / 地元クラブ支援強化'
  },
  {
    id: 'fused_world_brain',
    name: '【融合】欧州制覇の戦術脳遺伝子',
    parents: ['euro_cc_dna', 'maestro_dna'],
    effectDesc: '全上限 +5 / 戦術・技術成長 +16% / 確信 +20%'
  }
];

// --- 隠しゲノム定義（全4種） ---
const SECRET_GENOME_DEF = [
  {
    id: 'secret_small_giant',
    name: '【隠し】小さな巨人（162cm以下の守護壁）',
    hint: '小柄・俊敏型(162cm)でGKまたはCBとして公式戦15勝達成',
    effectDesc: '全上限 +3 / 守備走力 +24% / 技術成長 +12%'
  },
  {
    id: 'secret_sky_tower',
    name: '【隠し】天空のファンタジスタ（202cmの司令塔）',
    hint: '超大型(202cm)でOMFまたはWGとして通算25得点関与達成',
    effectDesc: '全上限 +3 / 攻撃・中盤戦力 +18% / 技術成長 +12%'
  },
  {
    id: 'secret_veteran_iron',
    name: '【隠し】不老のレジェンド魂（ベテランの輝き）',
    hint: '35歳以上の衰え期を迎えた後に公式戦15勝達成',
    effectDesc: '全上限 +3 / 寿命 +2歳 / 衰え期の減衰を半減'
  },
  {
    id: 'secret_time_master',
    name: '【隠し】時空を超えし求道者',
    hint: '総転生（タイムリープ）回数 8回以上に到達',
    effectDesc: '全上限 +4 / 獲得継承結晶 +20% / 全能力成長 +12%'
  }
];

// --- 戦術・遺伝子共鳴コンボ定義（全8種） ---
const SYNERGY_COMBOS_DEF = [
  {
    id: 'syn_giant_aerial',
    name: '【共鳴】空中戦の絶対支配',
    condText: '190cm以上 × CFまたはCB × 点取り屋/鉄壁DF Lv2以上',
    effectText: '決定・守備戦力 +16% ＆ ゴール期待値UP',
    check: (s) =>
      ['tall', 'giant'].includes(s.bodyType) &&
      ['CF', 'CB'].includes(s.position) &&
      ((s.genomes?.striker_dna || 0) >= 2 || (s.genomes?.fortress_dna || 0) >= 2)
  },
  {
    id: 'syn_agile_trickster',
    name: '【共鳴】神速のファンタジスタ',
    condText: '162cm小柄型 × WGまたはOMF × 閃光ドリブル Lv2以上',
    effectText: '技術成長 +22% ＆ ZONE溜まりやすさ +25%',
    check: (s) =>
      s.bodyType === 'agile' && ['WG', 'OMF'].includes(s.position) && (s.genomes?.dribbler_dna || 0) >= 2
  },
  {
    id: 'syn_total_orchestra',
    name: '【共鳴】中盤の完全支配オーケストラ',
    condText: 'CMFまたはOMF × 司令塔 Lv2以上 × 絆のお守り2個以上装備',
    effectText: '全試合戦力 +15% ＆ 確信獲得 +30%',
    check: (s) =>
      ['CMF', 'OMF'].includes(s.position) &&
      (s.genomes?.maestro_dna || 0) >= 2 &&
      (s.equippedCharms?.length || 0) >= 2
  },
  {
    id: 'syn_hometown_hero',
    name: '【共鳴】地方創生・魂のキャプテン',
    condText: '地元クラブLv3以上 × 同僚連携Lv4以上 × 地元クラブ遺伝子 Lv2以上',
    effectText: '年俸 +35% ＆ 獲得継承結晶 +20%',
    check: (s) =>
      (s.localClubLv || 1) >= 3 && (s.relations?.teamChem || 1) >= 4 && (s.genomes?.local_club_dna || 0) >= 2
  },
  {
    id: 'syn_iron_dynamo',
    name: '【共鳴】90分止まらぬ永久機関',
    condText: 'SBまたはGK × 無尽蔵の肺 Lv2以上 × 栄養弁当Lv5以上',
    effectText: '自然回復 +30% ＆ 練習消費体力 -18%',
    check: (s) =>
      ['SB', 'GK'].includes(s.position) &&
      (s.genomes?.engine_dna || 0) >= 2 &&
      (s.upgrades?.bento_protein || 0) >= 5
  },
  {
    id: 'syn_rival_eternal',
    name: '【共鳴】宿敵との黄金共闘',
    condText: '宿敵共闘タッグ解放済み × 好敵手凌駕 Lv2以上',
    effectText: '全試合戦力 +16% ＆ 格上戦力 +22%',
    check: (s) => Boolean(s.rivalCoopUnlocked) && (s.genomes?.rival_crusher_dna || 0) >= 2
  },
  {
    id: 'syn_gegen_beast',
    name: '【共鳴】狂気のハイプレス軍団',
    condText: '戦術「ゲーゲン・ハイプレス」 × 無尽蔵の肺 Lv2以上',
    effectText: 'ZONE溜まりやすさ +35% ＆ 攻撃戦力 +18%',
    check: (s) => s.tacticalStyle === 'gegenpress' && (s.genomes?.engine_dna || 0) >= 2
  },
  {
    id: 'syn_catenaccio_wall',
    name: '【共鳴】難攻不落のイタリアン要塞',
    condText: '戦術「カテナチオ」 × CBまたはGK × 鉄壁DF Lv2以上',
    effectText: '守備戦力 +28% ＆ 格上戦力 +18%',
    check: (s) =>
      s.tacticalStyle === 'catenaccio' && ['CB', 'GK'].includes(s.position) && (s.genomes?.fortress_dna || 0) >= 2
  }
];

// --- 5種トレーニング定義 ---
const DRILLS_DEF = [
  {
    id: 'tech_drill',
    cat: '技術',
    badgeClass: 'bg-sky-950 border-sky-600 text-sky-300',
    primaryStat: 'tec',
    baseStamCost: 3,
    baseMentCost: 0,
    expGain: 5,
    getAgeFlavor: (age, mLv) => {
      if (age < 12) {
        return mLv >= 6
          ? { title: '両足リフティング1000回', short: '技術特化' }
          : mLv >= 3
            ? { title: '対面パス＆トラップ基礎', short: '技術特化' }
            : { title: 'コーン・ドリブル鬼ごっこ', short: '技術特化' };
      }
      if (age < 18) {
        return mLv >= 8
          ? { title: '狭小グリッド3vs3崩し', short: '技術特化' }
          : mLv >= 4
            ? { title: '高速フェイント＆切り返し', short: '技術特化' }
            : { title: 'インサイド・アウトサイド反復', short: '技術特化' };
      }
      return mLv >= 10
        ? { title: '極限ゼロトラップ＆ターン', short: '技術特化' }
        : mLv >= 5
          ? { title: 'プレスの逆を取る重心移動', short: '技術特化' }
          : { title: 'ハイスピード技術サーキット', short: '技術特化' };
    }
  },
  {
    id: 'phy_drill',
    cat: '身体',
    badgeClass: 'bg-emerald-950 border-emerald-600 text-emerald-300',
    primaryStat: 'phy',
    baseStamCost: 4,
    baseMentCost: 0,
    expGain: 6,
    getAgeFlavor: (age, mLv) => {
      if (age < 12) {
        return mLv >= 6
          ? { title: 'ミニハードル俊敏ジャンプ', short: '身体・上限' }
          : mLv >= 3
            ? { title: 'ラダーステップ＆鬼ごっこ', short: '身体・上限' }
            : { title: '公園ダッシュ＆体幹バランス', short: '身体・上限' };
      }
      if (age < 18) {
        return mLv >= 8
          ? { title: 'シャトルラン＆スプリント反復', short: '身体・上限' }
          : mLv >= 4
            ? { title: '対人フィジカルコンタクト', short: '身体・上限' }
            : { title: '坂道ダッシュ＆体幹強化', short: '身体・上限' };
      }
      return mLv >= 10
        ? { title: '90分落ちない超回復走法', short: '身体・上限' }
        : mLv >= 5
          ? { title: '爆発的初速スプリント理論', short: '身体・上限' }
          : { title: 'プロ仕様インターバル走', short: '身体・上限' };
    }
  },
  {
    id: 'tactics_video',
    cat: '戦術',
    badgeClass: 'bg-indigo-950 border-indigo-600 text-indigo-300',
    primaryStat: 'iq',
    baseStamCost: 0,
    baseMentCost: 3,
    expGain: 5,
    getAgeFlavor: (age, mLv) => {
      if (age < 12) {
        return mLv >= 6
          ? { title: 'プロ試合TV録画の作戦研究', short: '戦術・Pt' }
          : mLv >= 3
            ? { title: '仲間の位置を見る首振り練習', short: '戦術・Pt' }
            : { title: 'サッカー絵本＆ルール勉強', short: '戦術・Pt' };
      }
      if (age < 18) {
        return mLv >= 8
          ? { title: '相手弱点分析＆ポジショニング', short: '戦術・Pt' }
          : mLv >= 4
            ? { title: 'ライン統率＆プレス連動', short: '戦術・Pt' }
            : { title: '戦術ボード基礎フォーメーション', short: '戦術・Pt' };
      }
      return mLv >= 10
        ? { title: 'ピッチ上の監督眼（3手先予測）', short: '戦術・Pt' }
        : mLv >= 5
          ? { title: '欧州トップ戦術アナライズ', short: '戦術・Pt' }
          : { title: 'プロ映像データスカウティング', short: '戦術・Pt' };
    }
  },
  {
    id: 'shoot_drill',
    cat: '決定',
    badgeClass: 'bg-rose-950 border-rose-600 text-rose-300',
    primaryStat: 'sht',
    baseStamCost: 5,
    baseMentCost: 1,
    expGain: 7,
    getAgeFlavor: (age, mLv) => {
      if (age < 12) {
        return mLv >= 6
          ? { title: '左右両足インステップ狙い撃ち', short: '決定力特化' }
          : mLv >= 3
            ? { title: 'ゴールの四隅を狙う的当て', short: '決定力特化' }
            : { title: '壁当てキック＆シュート遊び', short: '決定力特化' };
      }
      if (age < 18) {
        return mLv >= 8
          ? { title: 'クロスからのダイレクトボレー', short: '決定力特化' }
          : mLv >= 4
            ? { title: 'GKとの1対1冷静フィニッシュ', short: '決定力特化' }
            : { title: 'ペナルティエリア外ミドル砲', short: '決定力特化' };
      }
      return mLv >= 10
        ? { title: 'ワンタッチ決定機仕留め極意', short: '決定力特化' }
        : mLv >= 5
          ? { title: '無回転FK＆弾丸ボレー反復', short: '決定力特化' }
          : { title: '100本連続フィニッシュ特訓', short: '決定力特化' };
    }
  },
  {
    id: 'mental_image',
    cat: '精神',
    badgeClass: 'bg-amber-950 border-amber-600 text-amber-300',
    primaryStat: 'iq',
    secondaryStat: 'sht',
    baseStamCost: 0,
    baseMentCost: 4,
    expGain: 6,
    getAgeFlavor: (age, mLv) => {
      if (age < 12) {
        return mLv >= 6
          ? { title: '憧れのW杯優勝イメージ瞑想', short: '戦・決・精' }
          : mLv >= 3
            ? { title: '試合前の深呼吸ルーティン', short: '戦・決・精' }
            : { title: 'プロ選手の名言ノート書写', short: '戦・決・精' };
      }
      if (age < 18) {
        return mLv >= 8
          ? { title: 'PK戦の極限プレッシャー克服', short: '戦・決・精' }
          : mLv >= 4
            ? { title: '勝負強さを養うメンタル集中', short: '戦・決・精' }
            : { title: '雑念を消す瞑想トレーニング', short: '戦・決・精' };
      }
      return mLv >= 10
        ? { title: 'ゾーン意図的突入フロー法', short: '戦・決・精' }
        : mLv >= 5
          ? { title: '大舞台の集中呼吸メソッド', short: '戦・決・精' }
          : { title: 'プロメンタルトレーナー講義', short: '戦・決・精' };
    }
  }
];

// --- ブレイクスルー定義（ハイブリッド特性枠拡張追加・円単位コスト） ---
const BREAKTHROUGHS_DEF = [
  {
    id: 'batch_5x_train',
    name: '5倍集中トレ理論',
    tag: '永続効率',
    short: '1回で5回分まとめて練習＆成長！',
    desc: '一次転生しても消えない永続ブレイクスルー！手動・AUTOともに1回で5回分の練習を一気に消化し、爆発的に成長する。',
    costMoney: 24000,
    costTactics: 90
  },
  {
    id: 'smart_auto_all',
    name: '全自動AI&上限スキップ',
    tag: '永続自動',
    short: '買えば即全AUTO発動！回転+1回＆上限スキップ',
    desc: '解放した瞬間に全練習がAUTO ONになり、回転数+1回＆上限到達メニューを自動スキップ！',
    costMoney: 55000,
    costTactics: 190
  },
  {
    id: 'limit_break_manual',
    name: '限界突破の極意書',
    tag: '永続突破',
    short: '能力上限を超えた後の成長効率が2.5倍に上昇',
    desc: '才能上限に達した後の微成長効率を引き上げ、上限の壁を力技で押し広げられるようになる。',
    costMoney: 110000,
    costTactics: 360
  },
  {
    id: 'overcharge_body',
    name: '超回復150%突破',
    tag: '永続肉体',
    short: '体力・精神の上限を1.5倍までオーバーチャージ',
    desc: '最大体力・最大精神力の1.5倍まで蓄積できるようになり、長時間の連続トレーニングが止まらなくなる。',
    costMoney: 180000,
    costTactics: 580
  },
  {
    id: 'dense_schedule',
    name: '過密日程カレンダー',
    tag: '永続試合',
    short: '1試合ごとの確信・ファン・ゲノム蓄積が2倍',
    desc: '連戦の中でも1試合ごとに得るものが増える。公式戦の確信・ファン・ゲノムの出場数の蓄積が2倍になる（試合数そのものは大会日程どおり。勝利給は年俸で決まるので変わらない）。',
    costMoney: 320000,
    costTactics: 880
  },
  {
    id: 'reincarnate_compass',
    name: '輪廻の羅針盤',
    tag: '永続転生',
    short: '獲得継承結晶 +25% ＆ 道具Lv半分引き継ぎ',
    desc: 'タイムリープ時に得られる継承結晶が25%増加し、さらに購入した道具レベルの半分を次の人生へ引き継ぐ！',
    costMoney: 520000,
    costTactics: 1350
  },
  {
    id: 'trait_slot_expander',
    name: '多面戦術神経回路（特性枠+1）',
    tag: '永続枠拡張',
    short: 'ハイブリッド特性の装備枠を永続で +1枠拡張！',
    desc: '複数ポジションのプレースタイル特性を同時に組み合わせて発動できる神業の神経回路を習得する。',
    costMoney: 950000,
    costTactics: 2400
  }
];

// --- 道具・自己投資アップグレード定義（円単位コスト・1個限定系は高額設定） ---
const UPGRADES_DEF = [
  {
    id: 'my_ball',
    name: 'マイボール＆練習板',
    baseG: 1800,
    basePt: 0,
    growth: 1.52,
    maxLv: 25,
    short: '技術成長 +8%/Lv',
    desc: '自宅での自主練の質を高め、技術トレーニングの成長量を伸ばす。'
  },
  {
    id: 'agility_gear',
    name: 'ラダー＆ミニハードル',
    baseG: 2400,
    basePt: 6,
    growth: 1.55,
    maxLv: 25,
    short: '身体成長 +8% & 体力上限+4/Lv',
    desc: '俊敏性と基礎体力を鍛え、身体成長量と最大体力を底上げする。'
  },
  {
    id: 'tactics_note',
    name: '戦術ノート＆映像集',
    baseG: 3000,
    basePt: 10,
    growth: 1.56,
    maxLv: 25,
    short: '戦術+8% & 確信+10% & 閃き+0.4%/Lv',
    desc: '試合映像を分析する習慣をつけ、戦術眼の伸びと確信獲得量・練習クリティカル率を高める。'
  },
  {
    id: 'bento_protein',
    name: '栄養弁当＆プロテイン',
    baseG: 3600,
    // v0.7: 2周目に道具が開く時点では確信がまだ無い（確信は3周目から）。
    // 2周目の道具はマイボールとこれの2つで、どちらも資金だけで買える。
    basePt: 0,
    growth: 1.56,
    maxLv: 25,
    short: '体力・精神自然回復 +12%/Lv',
    desc: '栄養バランスを整え、毎月の体力・精神力の回復速度を高める。'
  },
  {
    id: 'custom_spikes',
    name: '特注スパイク',
    // 足型を取って作る特注品。強豪校やユースに入って初めて縁ができる
    minCat: 4,
    baseG: 5000,
    basePt: 18,
    growth: 1.6,
    maxLv: 25,
    short: '決定成長 +8% & 全戦力+1.5%/Lv',
    desc: '足に完璧に馴染む特注スパイクでシュート精度と試合パフォーマンスを高める。'
  },
  {
    id: 'ai_schedule',
    name: 'AUTO高速ルーティン表',
    baseG: 12000,
    basePt: 35,
    growth: 2.35,
    maxLv: 5,
    short: 'AUTO枠+1＆自動ON・回転数+1回/Lv',
    desc: '買うたびにAUTO枠が増え即座に自動ON！さらにLvごとに毎月のAUTO連続実行回数が+1回ずつ重複加速する！'
  },
  {
    id: 'part_time',
    name: 'サッカーバイト・副業',
    minAge: 15,
    baseG: 4500,
    basePt: 14,
    growth: 1.6,
    maxLv: 20,
    short: '毎月定期収入 +1,200円/Lv',
    desc: 'スクール補助や用具整備のアルバイトで毎月の安定収入を得る（15歳以上解放）。'
  },
  {
    id: 'sponsor_deal',
    name: '個人スポンサー契約',
    // 本人の指摘（2026-11-26）:
    //   「2週目とかのまだ弱いときに個人スポンサーとかつかないと思う」
    // プロ契約（J3以上）＋ある程度の知名度がないと声は掛からない
    minCat: 9,
    minFans: 500,
    baseG: 18000,
    basePt: 50,
    growth: 1.72,
    maxLv: 20,
    short: '年俸 +12%/Lv',
    desc: 'メーカーや企業との個人契約により、公式戦勝利時の報酬が大きく増える（JFL以上解放）。'
  },
  {
    id: 'school_clinic',
    name: 'ジュニアクリニック主催',
    // 人を集めて教える以上、プロの肩書きが要る
    minAge: 18,
    minCat: 9,
    minFans: 2000,
    baseG: 30000,
    basePt: 80,
    growth: 1.8,
    maxLv: 15,
    short: '毎月確信+6 & ファン+10%/Lv',
    desc: '後進への指導を通じて自身の理解も深まり、毎月の確信とファンが増える（18歳以上解放）。'
  }
];

// --- 第1段階転生：継承結晶アップグレード定義（2x購入後にのみ4x解放・1個限定系は高額設定・特性枠拡張追加） ---
const LEGACY_UPGRADES_DEF = [
  {
    id: 'speed_2x',
    name: '【時間操作】倍速思考（1.5x速度解放）',
    tag: '時間操作',
    baseCost: 14,
    growth: 1.0,
    maxLv: 1,
    short: 'ゲーム進行速度「1.5x」を永久解放',
    desc: '前世の記憶により思考と行動の無駄が少しだけ減り、時間を1.5倍の速さで進められるようになる。'
  },
  {
    id: 'speed_4x',
    name: '【時間操作】超加速思考（2x速度解放）',
    tag: '時間操作',
    requiresId: 'speed_2x',
    baseCost: 42,
    growth: 1.0,
    maxLv: 1,
    short: '【1.5x解放後】ゲーム進行速度「2x」を永久解放',
    desc: '集中した状態を長く保てるようになり、時間を2倍の速さで進められる（要: 倍速思考1.5x）。'
  },
  {
    id: 'cap_breaker',
    name: '才能限界突破',
    baseCost: 20,
    growth: 1.12,
    maxLv: 120,
    short: '全能力の才能上限 +2/Lv（高Lvほど加速）',
    desc: '生まれ持った才能の器を押し広げ、全能力の成長上限を永続的に引き上げる。'
  },
  {
    id: 'growth_memory',
    name: 'タイムリープの記憶＆習慣継承',
    baseCost: 12,
    growth: 1.42,
    maxLv: 60,
    short: '全能力成長 +11% & 習慣熟練引き継ぎ+3%/Lv',
    desc: '前世で培った身体操作と練習習慣を記憶し、すべての練習効率と熟練引き継ぎ率を高める。'
  },
  {
    id: 'auto_drill_switcher',
    name: '【便利自動化】AI練習メニュー自動切替',
    tag: '操作削減',
    baseCost: 26,
    growth: 1.0,
    maxLv: 1,
    short: '買えば即発動！新練習解放＆上限到達時にAUTO枠を自動最適化',
    desc: '購入と同時に常時自動発動！未到達能力の練習を常に自動で選び続ける。'
  },
  {
    id: 'auto_gear_agent',
    name: '【便利自動化】専属マネージャー（道具自動購入）',
    tag: '操作削減',
    baseCost: 34,
    growth: 1.0,
    maxLv: 1,
    short: '買えば即発動！資金・確信で未MAX道具を毎月自動購入',
    desc: '購入と同時に自動購入がON！周回ごとの道具連打購入の手間をゼロにする。'
  },
  {
    id: 'auto_social_secretary',
    name: '【便利自動化】敏腕秘書（交流・師弟・装備自動消化）',
    tag: '操作削減',
    baseCost: 45,
    growth: 2.2,
    maxLv: 2,
    short: '買えば即発動！Lv1:宿敵・コーチ・師弟・装備 / Lv2:恋愛・メディア自動',
    desc: '購入と同時に自動消化がON！オフの交流アクションとお守り・特性の空き枠装備を毎月自動で消化。'
  },
  {
    id: 'trait_vessel_crystal',
    name: '【枠拡張】多才の記憶器（特性装備枠+1/Lv）',
    tag: '枠拡張',
    baseCost: 65,
    growth: 2.4,
    maxLv: 4,
    short: 'ハイブリッド特性の同時装備枠を +1枠/Lv 拡張！',
    desc: '複数のポジション特性を同時に宿す記憶の器を魂に刻む。'
  },
  {
    id: 'iron_body',
    name: '鉄人の肉体遺伝子',
    baseCost: 12,
    growth: 1.5,
    maxLv: 15,
    short: '引退寿命 +2歳 & 初期体力 +8/Lv',
    desc: '怪我に強い強靭な肉体を手に入れ、現役寿命と初期最大体力を底上げする。'
  },
  {
    id: 'sharp_mind',
    name: '明晰な戦術脳',
    baseCost: 16,
    growth: 1.52,
    maxLv: 15,
    short: '初期精神 +8 & 確信獲得 +14%/Lv',
    desc: '5歳の頃からプロ顔負けの戦術眼を備え、精神上限と確信獲得量を高める。'
  },
  {
    id: 'club_connection',
    name: '支援者のコネクション',
    baseCost: 15,
    growth: 1.5,
    maxLv: 20,
    short: '初期資金 +6,000円 & 確信 +20/Lv',
    desc: '支援者やスカウトとの縁を引き継ぎ、キャリア開始直後から潤沢な資金でスタートできる。'
  },
  {
    id: 'tactical_memory',
    name: '自動化の極意＆高速化',
    baseCost: 28,
    growth: 2.2,
    maxLv: 4,
    short: '初期AUTO枠+1 & AUTO実行回転+1回/Lv',
    desc: '周回開始直後からAUTOが自動ONになり、さらにLvごとに毎月のAUTO連続実行回数が+1回ずつ重複加速する！'
  },
  {
    id: 'free_leap',
    name: '【時間操作】任意タイムリープ',
    tag: '時間操作',
    baseCost: 120,
    growth: 1.0,
    maxLv: 1,
    short: '【8周目以降】引退を待たずに、好きなときに5歳の春へ戻れる',
    desc: '何度も時間を遡るうちに、戻るきっかけを自分で起こせるようになった。いつ戻るかを自分で決められる。'
  },
  {
    // 体格を選び直せるようにする（v0.8 / Gemini 第7回答 §3-4）。15周目から
    id: 'height_control',
    name: '【肉体再設計】身長成長コントロール',
    tag: '時間操作',
    baseCost: 200,
    growth: 1.0,
    maxLv: 1,
    short: 'タイムリープのたびに、体格（身長）を選び直せる',
    desc: '15回の人生で無数のトレーニングと栄養摂取を試した結果、成長期のホルモン分泌と骨端線の伸びを自在に制御する術を体得した。'
  },
  {
    // 地元を選び直せるようにする（v0.7.2。オーナー指示「固定＋後で解放」）。
    // 解放周回（LEGACY_UNLOCK_GEN.hometown_move）は仮置き。Gemini と詰める
    id: 'hometown_move',
    name: '【時間操作】故郷の書き換え',
    tag: '時間操作',
    baseCost: 150,
    growth: 1.0,
    maxLv: 1,
    short: 'タイムリープのたびに、生まれる町（地元）を選び直せる',
    desc: '戻る先の「5歳の春」を、少しだけずらせるようになった。同じ人生を、別の町からやり直す。'
  },
  {
    id: 'market_memory',
    name: '相場と勝ち馬の記憶',
    baseCost: 26,
    growth: 1.5,
    maxLv: 12,
    short: '初期資金 ×1.8/Lv（倍率で効く）＆ 初期確信 +15/Lv',
    desc: 'どの馬が勝ち、どの銘柄が跳ねたか。何度も同じ年を繰り返した人間にとって、それは予想ではなく記憶である。'
  },
  {
    id: 'patron_memory',
    name: '恩人の顔を覚えている',
    baseCost: 34,
    growth: 1.62,
    maxLv: 10,
    short: '15歳の春に支援金が一括で入る（Lvで大きくなる）',
    desc: '前の人生で世話になった人間を、まだ誰も知らないうちから訪ねられる。向こうは覚えていないが、こちらは覚えている。'
  },
  {
    id: 'charm_vessel',
    name: '絆の器（お守り枠拡張）',
    baseCost: 50,
    growth: 2.8,
    maxLv: 3,
    short: '絆のお守り装備枠 +1枠/Lv',
    desc: '人生のイベントで得た「絆のお守り」を同時に装備できる枠を増やす。'
  }
];

// 結晶強化をすべて最大まで買ったときの Lv 合計。
// 上位転生の解放条件がこれを超えると、何をしても次に進めなくなる。
// 本人報告（2026-11-23）:
//   「第一転生の強化アイテムの総数が足りず、すべてマックスに上げても
//     第二転生ができない状態になっている」
const MAX_LEGACY_LV_SUM = LEGACY_UPGRADES_DEF.reduce((a, u) => a + (u.maxLv || 0), 0);

// --- 上位転生（第2〜第5段階）聖杯アップグレード定義（8倍速追加！） ---
const ASCENSION_UPGRADES_DEF = [
  {
    id: 'divine_legacy_agent',
    name: '【神域自動化】輪廻の代理人（結晶強化を自動購入）',
    baseCost: 40,
    growth: 1.0,
    maxLv: 1,
    short: '買えば即発動！継承結晶が貯まるたび、買える強化を自動で買う',
    desc: '何十回も同じ買い物を繰り返した記憶が、意思を持ったように先回りして動く。結晶が貯まるそばから強化へ変わっていく。'
  },
  {
    id: 'divine_business_agent',
    name: '【神域自動化】事業の代理人（投資・クラブ・ブランドを自動運営）',
    baseCost: 70,
    growth: 1.0,
    maxLv: 1,
    short: '買えば即発動！無制限投資・地元クラブ・ブランド・スクール巡業を毎月まとめて処理',
    desc: '金の使い道を考える時間すら惜しい。何に投じれば伸びるかは、何十回もの人生で検算済みだ。'
  },
  {
    id: 'divine_breakthrough_agent',
    name: '【神域自動化】覚醒の代理人（ブレイクスルーを自動購入）',
    baseCost: 55,
    growth: 1.0,
    maxLv: 1,
    short: '買えば即発動！資金と確信が足りる永続ブレイクスルーを自動習得',
    desc: '何を覚えるべきかはもう考えるまでもない。条件が揃った瞬間に、体の方が先に覚えている。'
  },
  {
    id: 'speed_8x',
    name: '【超神速】極限時間加速（3x速度解放）',
    baseCost: 45,
    growth: 1.0,
    maxLv: 1,
    short: 'ゲーム進行速度「3x」を永久解放',
    desc: '神域の集中力により、時間を3倍の速さで進められるようになる。'
  },
  {
    // v0.8（Gemini 第7回答 §2-2）。上位転生で手放す1次転生の資産を、何割持っていけるか
    id: 'past_life_salvage',
    name: '前世記憶のサルベージ',
    baseCost: 20,
    growth: 2.6,
    maxLv: 5,
    short: '上位転生で持ち越す割合 0% → 10% → 25% → 50% → 75% → 100%（結晶強化・ブレイクスルー・習慣熟練・相場の記憶）',
    desc: '高次元へ跳ぶたびに削ぎ落としてきた前世の手触りを、少しずつ拾い上げて持っていけるようになる。'
  },
  {
    id: 'divine_cap_multiplier',
    name: '神域・才能器倍率',
    baseCost: 3,
    growth: 1.35,
    maxLv: 25,
    short: '全能力上限の乗算倍率 +16%/Lv',
    desc: 'すべての能力上限値に乗算ボーナスをかけ、桁違いの領域へ到達させる。'
  },
  {
    id: 'divine_growth_overdrive',
    name: '天賦の学習速度',
    baseCost: 3,
    growth: 1.8,
    maxLv: 30,
    short: '全能力成長スピード +25%/Lv',
    desc: '練習1回あたりの成長量を乗算で増幅させ、成長期とともに一気に駆け上がる。'
  },
  {
    id: 'divine_crystal_harvest',
    name: '輪廻結晶の錬成炉',
    baseCost: 4,
    growth: 1.95,
    maxLv: 20,
    short: 'タイムリープ獲得結晶 +28%/Lv',
    desc: '一次転生時に得られる継承結晶の量を大幅に増幅する。'
  },
  {
    id: 'divine_auto_overdrive',
    name: '神速タイムフロー',
    baseCost: 6,
    growth: 2.35,
    maxLv: 8,
    short: 'AUTO連続回転 +1回 & 全試合戦力 +10%/Lv',
    desc: '毎月のAUTO練習回転数と試合全戦力を同時に引き上げる神域スキル。'
  },
  {
    id: 'divine_charm_slot',
    name: '超越者の聖櫃',
    baseCost: 12,
    growth: 3.0,
    maxLv: 2,
    short: '絆のお守り装備枠 +1枠/Lv & 特性装備枠 +1枠/Lv',
    desc: '魂に刻める絆のお守り枠とプレースタイル特性枠をそれぞれ1枠拡張する。'
  },
  {
    id: 'cosmic_protege_sync',
    name: '【宇宙評議会】師弟超共鳴リンク',
    minAsc: 4,
    baseCost: 15,
    growth: 2.2,
    maxLv: 10,
    short: '師弟連携効果 +35% & 全成長 +22%/Lv',
    desc: '第5段階転生で解放される宇宙評議会の秘術。愛弟子との魂の同調率を極限まで高める。'
  },
  {
    id: 'cosmic_genesis_engine',
    name: '【宇宙評議会】無限銀河エンジン',
    minAsc: 4,
    baseCost: 18,
    growth: 2.4,
    maxLv: 10,
    short: '初期能力 +25/Lv & 全試合戦力 +22%/Lv',
    desc: '成人後に宇宙レベルの基礎能力を発揮し、銀河評議会の頂点へ駆け上がる。'
  }
];

// --- 上位転生後のエンドコンテンツ試練（全6種：未達成はシークレット表示！） ---
const ENDGAME_TRIALS_DEF = [
  {
    id: 'trial_teen_j1',
    name: '【神域試練I】15歳未満のJ1制覇',
    desc: '15歳未満の年齢でJ1リーグカテゴリへ到達する',
    rewardText: '永続報酬：全能力成長 +20%',
    check: (s) => (s.ascensionCount || 0) >= 1 && s.age < 15 && s.categoryId >= 11
  },
  {
    id: 'trial_euro_beast',
    name: '【神域試練II】欧州4大リーグ全制覇',
    desc: '欧州4ヶ国すべてで熟練Lv.2以上を達成する',
    rewardText: '永続報酬：獲得継承結晶 +15%',
    check: (s) => {
      if ((s.ascensionCount || 0) < 1) return false;
      const em = s.euroMastery || {};
      return ['england', 'spain', 'italy', 'france'].every((c) => Math.floor((em[c] || 0) / 10) >= 2);
    }
  },
  {
    id: 'trial_cc_triple',
    name: '【神域試練III】18歳未満で欧州CC覇者',
    desc: '18歳未満で欧州チャンピオンカップ強豪カテゴリに到達する',
    rewardText: '永続報酬：全能力上限 +16',
    check: (s) => (s.ascensionCount || 0) >= 1 && s.age < 18 && s.categoryId >= 13
  },
  {
    id: 'trial_local_god',
    name: '【神域試練IV】地元クラブ世界王者',
    desc: '地元クラブの育成Lvを最大(Lv.7)まで引き上げる',
    rewardText: '永続報酬：地元クラブ援護戦力 ×1.5倍',
    check: (s) => (s.ascensionCount || 0) >= 1 && (s.localClubLv || 1) >= 7
  },
  {
    id: 'trial_genesis_god',
    name: '【神域試練V】フットボールの創世神',
    desc: '最高カテゴリ「フットボールの創世神」に到達する',
    rewardText: '永続報酬：全試合戦力 +25% ＆ 全能力上限 +40',
    check: (s) => (s.ascensionCount || 0) >= 1 && s.categoryId >= 16
  },
  {
    id: 'trial_cosmic_council',
    name: '【宇宙試練VI】宇宙フットボール評議会・最高神',
    desc: '第5段階転生後に最終カテゴリ「宇宙フットボール評議会・最高神」へ到達する',
    rewardText: '永続報酬：全能力成長 +60% ＆ 全能力上限 +140',
    check: (s) => (s.ascensionCount || 0) >= 4 && s.categoryId >= 18
  }
];


// --- ライフステージ・衰え期判定 ---
const getCareerStageInfo = (age, maxRetireAge) => {
  if (age <= 11) return { label: 'キッズ期', isDecay: false, growthMult: 1.04 };
  if (age <= 17) return { label: 'ユース期', isDecay: false, growthMult: 1.16 };
  if (age <= 23) return { label: '若手飛躍期', isDecay: false, growthMult: 1.25 };
  if (age <= 29) return { label: '全盛期', isDecay: false, growthMult: 1.15 };
  // 30歳以降は急激に鈍る。粘っても伸びないので、
  // 早めに引退して次の周回へ行く方が得になる（早期引退のインセンティブ）。
  // 現役を続けたいなら継承結晶で寿命を買う、という役割分担にする。
  // docs/GAME_DESIGN.md §15-1
  const decayYears = age - 29;
  return {
    label: `伸び悩み期(${decayYears}年目 / 限界${maxRetireAge}歳)`,
    isDecay: true,
    growthMult: Math.max(0.12, 1 - decayYears * 0.2)
  };
};

// --- 年齢連動のリアルタイム身長 ---
const getDynamicHeight = (age, targetHeight) => {
  if (age >= 18) return targetHeight;
  const startH = 108;
  const progress = Math.max(0, Math.min(1, (age - 5) / 13));
  return Math.round(startH + (targetHeight - startH) * Math.pow(progress, 0.85));
};

// --- チーム内序列 ---
const getSquadRoleInfo = (rating, categoryId) => {
  const baseReq = Math.max(3, CATEGORIES[categoryId]?.reqRating || 3);
  const ratio = rating / baseReq;
  if (ratio >= 1.55) return { title: '絶対的エース', badge: 'bg-amber-950 border-amber-500 text-amber-300' };
  if (ratio >= 1.2) return { title: '主力レギュラー', badge: 'bg-emerald-950 border-emerald-500 text-emerald-300' };
  if (ratio >= 0.95) return { title: 'スタメン定着', badge: 'bg-sky-950 border-sky-500 text-sky-300' };
  if (ratio >= 0.72) return { title: 'ベンチ入り', badge: 'bg-slate-800 border-slate-600 text-slate-300' };
  return { title: '練習生・補欠', badge: 'bg-slate-900 border-slate-700 text-slate-400' };
};

// --- 習慣熟練度マイルストーン倍率 ---
const getHabitMilestoneMult = (mLv, completedChallenges = []) => {
  const ch7Mult = completedChallenges.includes('ch_no_memory') ? 1.6 : 1.0;
  let base = 1 + mLv * 0.025;
  if (mLv >= 50) base *= 2.6;
  else if (mLv >= 35) base *= 2.0;
  else if (mLv >= 20) base *= 1.6;
  else if (mLv >= 10) base *= 1.3;
  else if (mLv >= 5) base *= 1.12;
  return base * ch7Mult;
};

// --- 総合力計算 ---
const getTotalRating = (s) => {
  const { tec, phy, iq, sht } = s.stats;
  return Number((tec + phy + iq + sht).toFixed(1));
};

// --- 実効最大体力・精神（オーバーチャージ対応） ---
const getEffectiveMaxResources = (s) => {
  const ocMult = s.breakthroughs?.overcharge_body ? 1.5 : 1.0;
  return {
    effMaxStam: Math.round(s.maxStamina * ocMult),
    effMaxMent: Math.round(s.maxMental * ocMult)
  };
};

// --- 発動中の共鳴コンボ取得 ---
const getActiveSynergies = (s) => {
  return SYNERGY_COMBOS_DEF.filter((syn) => {
    try {
      return syn.check(s);
    } catch (e) {
      return false;
    }
  });
};

// --- お金の倍率（スポンサー・仮想通貨・スーパーカー・ゲノム・配偶者・お守り・EDなど） ---
// ZONE（フィーバー）の1.6倍は含めない。呼ぶ側で掛ける。
// v0.7.0 までは simulateAutoMatch の中にあり、勝利給にしか掛かっていなかった。
const computeMoneyMult = (s) => {
  const isGearBanned = chBans(s, 'gear');
  const u = isGearBanned ? {} : s.upgrades || {};
  const hb = s.hobbies || {};
  const g = s.genomes || {};
  const fused = s.fusedGenomes || [];
  const syns = getActiveSynergies(s);
  const pObj = s.life?.married ? PARTNER_TYPES[s.life.partnerType] : null;
  const euroEff = (s.categoryId >= 12 ? EURO_COUNTRIES[s.euroCountry]?.effects : null) || {};
  return (
    (1 + (u.sponsor_deal || 0) * 0.12) *
    (1 + (s.cryptoLv || 0) * 0.07) *
    (1 + (hb.supercar || 0) * 0.08) *
    (1 + (g.hobby_master_dna || 0) * 0.04) *
    (1 + (g.local_club_dna || 0) * 0.05) *
    (1 + Math.min(5, g.euro_top_18_dna || 0) * 0.05) *
    (1 + (s.clubFacilities?.fac_scout || 0) * 0.05) *
    (euroEff.money || 1.0) *
    (1 + (g.league_belgium_dna || 0) * 0.04) *
    (pObj?.id === 'announcer' ? 1.15 : pObj?.id === 'actress' ? 1.22 : 1.0) *
    (fused.includes('fused_soulmate_hobby') ? 1.18 : 1.0) *
    (s.equippedCharms?.includes('charm_cup') ? 1.18 : 1.0) *
    (s.unlockedEndings?.includes('ed_euro_king') ? 1.2 : 1.0) *
    (syns.some((x) => x.id === 'syn_hometown_hero') ? 1.35 : 1.0)
  );
};

// 既視感ボーナス。いまの進路での通算勝利数（周回をまたいで数える careerPathWins）が多いほど、
// 試合で得る確信が増える。400勝で2倍が上限（オーナー「確信ポイントが足りなくて仮想通貨の知識とかが
// 買えなさそう」・Gemini 第5回答 §3-5）。Gemini 案は「カテゴリの経験試合数」だったが、
// 周回をまたいで数えている進路の勝利数で代用した
const DEJA_VU_FULL_WINS = 400;
const dejaVuMult = (s) => 1 + Math.min(1, ((s.careerPathWins || {})[s.careerPath] || 0) / DEJA_VU_FULL_WINS);

// 今シーズンの勝利給の合計（資金の説明に出す）。シーズンの切り替えは月の年俸のところでする
const addSeasonBonus = (s, amount) => {
  if (!amount) return;
  const cur = s.seasonIncome?.age === s.age ? s.seasonIncome : { age: s.age, salary: 0, bonus: 0 };
  s.seasonIncome = { ...cur, bonus: cur.bonus + amount };
};

// --- お守り＆特性最大装備枠計算（超過分は自動解除するヘルパーも併設） ---
// お守りは全7種。拡張を積みきると全部つけられる。
//   1（初期） + 3（結晶の器MAX） + 2（聖杯の聖櫃MAX） + 1（恋愛ゲノムLv5） = 7
const CHARM_SLOT_MAX = 7;
const computeMaxCharmSlots = (legacyUpgrades = {}, ascensionUpgrades = {}, genomes = {}) => {
  const base = 1;
  const vesselBonus = legacyUpgrades.charm_vessel || 0;
  const divineBonus = ascensionUpgrades.divine_charm_slot || 0;
  const loveBonus = (genomes.romance_bond_dna || 0) >= 5 ? 1 : 0;
  return Math.min(CHARM_SLOT_MAX, base + vesselBonus + divineBonus + loveBonus);
};

// 特性は全9種。
//   1（初期） + 1（上位転生） + 2（聖杯の聖櫃MAX） + 4（多才の記憶器MAX） + 1（ブレイクスルー） = 9
const TRAIT_SLOT_MAX = 9;
const computeMaxTraitSlots = (
  ascensionCount = 0,
  ascensionUpgrades = {},
  legacyUpgrades = {},
  breakthroughs = {}
) => {
  return Math.min(
    TRAIT_SLOT_MAX,
    1 +
      (ascensionCount >= 1 ? 1 : 0) +
      (ascensionUpgrades.divine_charm_slot || 0) +
      (legacyUpgrades.trait_vessel_crystal || 0) +
      (breakthroughs.trait_slot_expander ? 1 : 0)
  );
};

const clampEquippedLists = (s) => {
  const maxC = computeMaxCharmSlots(s.legacyUpgrades, s.ascensionUpgrades, s.genomes);
  const maxT = computeMaxTraitSlots(s.ascensionCount || 0, s.ascensionUpgrades, s.legacyUpgrades, s.breakthroughs);
  s.maxCharmSlots = maxC;
  s.maxTraitSlots = maxT;
  if (Array.isArray(s.equippedCharms) && s.equippedCharms.length > maxC) {
    s.equippedCharms = s.equippedCharms.slice(0, maxC);
  }
  if (Array.isArray(s.equippedTraits) && s.equippedTraits.length > maxT) {
    s.equippedTraits = s.equippedTraits.slice(0, maxT);
  }
};

// --- 個別能力上限計算（「頭脳は大人・体は子供」年齢発育リミッター搭載＆100周目バランス） ---
// 年齢による上限の倍率の節目 [年齢, 倍率]。節目の間は直線でつなぐ
const BODY_CAP_CURVE = [
  [5, 0.14],
  [8, 0.2],
  [12, 0.36],
  [15, 0.65],
  [18, 1.0]
];
const BRAIN_CAP_CURVE = [
  [6, 0.72],
  [12, 0.85],
  [15, 1.0]
];
const interpAge = (age, curve) => {
  if (age <= curve[0][0]) return curve[0][1];
  for (let i = 1; i < curve.length; i++) {
    const [a1, v1] = curve[i];
    if (age < a1) {
      const [a0, v0] = curve[i - 1];
      return v0 + ((v1 - v0) * (age - a0)) / (a1 - a0);
    }
  }
  return curve[curve.length - 1][1];
};
// 上限の計算に使う、月を含んだ年齢。1月が誕生月なので、1月で ちょうど age 歳
const capAgeOf = (s) => (s?.age || 5) + Math.max(0, Math.min(11, (s?.month || 1) - 1)) / 12;

// 周回係数（v0.8）。上位転生前の試合の出力に掛ける。
// 1周目 0.18 → 10周目 0.40 → 20周目 0.68 → 30周目 1.00 の折れ線（Gemini 第7回答 §2-1）。
// 旧: 1〜8周目だけ [0.22, 0.4, 0.46, 0.52, 0.6, 0.7, 0.8, 0.92]、9周目で 1.0。
// 相手は「こちらの係数前の出力 ×0.74」を下限に追ってくるので、係数が 0.74 を割っている間は
// どれだけ強くても格上扱いになれない。上位転生前に大人のリーグを駆け上がる速さはここで決まる
const EARLY_GEN_POWER_POINTS = [
  [1, 0.18],
  [10, 0.4],
  [20, 0.68],
  [30, 1.0]
];
const earlyGenPowerOf = (gen) => {
  const pts = EARLY_GEN_POWER_POINTS;
  if (gen <= pts[0][0]) return pts[0][1];
  for (let i = 1; i < pts.length; i++) {
    const [g1, v1] = pts[i];
    const [g0, v0] = pts[i - 1];
    if (gen <= g1) return v0 + ((v1 - v0) * (gen - g0)) / (g1 - g0);
  }
  return 1.0;
};

// 上位転生前の「勝てる上限」（戦力比の上限）。旧 v0.7 の値をそのまま残す。
// 1周目 0.30（ほぼ勝てない）→ 7周目 1.08（勝ち越しが見える）→ 9周目以降 1.35。
//
// v0.8 で周回係数を30周目まで緩やかにしたとき、相手の追随（係数前の出力 ×0.74）を
// そのままにしていたので、係数が 0.74 を超える22周目まで戦力比が1を超えられなかった。
// 実測（22周）で全周回が社会人リーグ止まり・勝率1〜31%・上位転生ゼロになった。
// 追随の割合を「係数 ÷ 勝てる上限」にして、勝率の伸び方は v0.7 と同じに戻す。
// 周回係数はカテゴリ固有の相手（壁）に対してだけ効く＝上のリーグへ上がる速さだけが遅くなる
const EARLY_GEN_WIN_CAP = [0.3, 0.54, 0.62, 0.7, 0.81, 0.95, 1.08, 1.24];
const PRE_ASC_WIN_CAP = 1.35;
const preAscOppChaseOf = (gen) => {
  const cap = EARLY_GEN_WIN_CAP[(gen || 1) - 1] ?? PRE_ASC_WIN_CAP;
  return Math.min(0.74, earlyGenPowerOf(gen) / cap);
};

// 上位転生の段階倍率（第2段階 ×2.5 / 第3 ×7 / 第4 ×20 / 第5 ×60）。
// v0.8 から能力上限だけでなく練習の伸びにも同じ倍率を掛ける。
// 上限にだけ掛けていたので、第5段階で上限が能力の約470倍になり、
// 能力バーが左端に張り付いて「上限まで育てる」遊びが消えていた（Gemini 第7回答 §3-1）。
const ascensionStageMult = (ascensionCount = 0) =>
  ascensionCount >= 4 ? 60 : ascensionCount >= 3 ? 20 : ascensionCount >= 2 ? 7.0 : ascensionCount >= 1 ? 2.5 : 1.0;

// 前世記憶のサルベージ（v0.8）。Lv ごとの持ち越し割合
const SALVAGE_RATES = [0, 0.1, 0.25, 0.5, 0.75, 1.0];
const salvageRateOf = (ascUpgrades = {}) =>
  SALVAGE_RATES[Math.max(0, Math.min(SALVAGE_RATES.length - 1, ascUpgrades?.past_life_salvage || 0))];
// Lv を持つもの（結晶強化・習慣熟練）を割合で残す。端数は切り捨て
const salvageLevels = (obj = {}, rate = 0) => {
  const out = {};
  if (rate <= 0) return out;
  for (const [k, v] of Object.entries(obj || {})) {
    const kept = Math.floor((Number(v) || 0) * rate);
    if (kept > 0) out[k] = kept;
  }
  return out;
};
// 有無だけのもの（ブレイクスルー）は、覚えた順に割合ぶんだけ残す
const salvageFlags = (obj = {}, rate = 0) => {
  const keys = Object.keys(obj || {}).filter((k) => obj[k]);
  const keepN = Math.floor(keys.length * rate);
  const out = {};
  for (const k of keys.slice(0, keepN)) out[k] = obj[k];
  return out;
};

const computeIndividualStatCaps = (
  generation,
  legacyUpgrades = {},
  achievements = [],
  position = 'CF',
  bodyType = 'balanced',
  genomes = {},
  fusedGenomes = [],
  secretGenomes = [],
  ascensionUpgrades = {},
  endlessInvest = {},
  posEventCaps = { tec: 0, phy: 0, iq: 0, sht: 0 },
  rivalPerkCaps = { tec: 0, phy: 0, iq: 0, sht: 0 },
  completedTrials = [],
  ascensionCount = 0,
  unlockedEndings = [],
  completedChallenges = [],
  activeChallenge = null,
  protegeBonds = {},
  age = 18,
  activeChallengeLv = 1
) => {
  const isFirstGen = generation === 1 && ascensionCount === 0;
  // 序盤はほとんど伸びず、8周を越えたところから加速する（S字）
  const earlySteps = Math.max(0, Math.min(generation, EARLY_GEN_LIMIT) - 2);
  const lateSteps = Math.max(0, generation - EARLY_GEN_LIMIT);
  const baseCap = isFirstGen
    ? 6.2
    : 7.0 * Math.pow(EARLY_GEN_CAP_GROWTH, earlySteps) * Math.pow(GENERATION_CAP_GROWTH, lateSteps);
  // 才能限界突破は Lv が上がるほど1Lvの効き方が大きくなる（累進）。
  // 線形 +2.0/Lv だと、コストが指数で伸びるのに効果が線形なので
  // 必ずどこかで死ぬ。実測でも買う価値がなかった（docs/BALANCE_LOG.md ⑦⑧）。
  const capBreakerLv = legacyUpgrades.cap_breaker || 0;
  const breakerBonus = capBreakerLv * 2.0 + Math.pow(capBreakerLv, 1.7) * 0.5;
  const underdogBonus = Math.min(5, genomes.underdog_hero_dna || 0) * 1.5;
  const euroSurvivalBonus = Math.min(5, genomes.euro_survival_dna || 0) * 2.0;
  const worldAcad12Bonus = Math.min(5, genomes.world_acad_12_dna || 0) * 1.5;
  const galaxyCantera15Bonus = Math.min(5, genomes.galaxy_cantera_15_dna || 0) * 1.8;
  const euroTop18Bonus = Math.min(5, genomes.euro_top_18_dna || 0) * 2.5;
  const protegeBonus = (genomes.protege_bond_dna || 0) * 1.5;
  const childBonus =
    (genomes.child_son_prodigy_dna || 0) * 1.5 + (genomes.child_daughter_genius_dna || 0) * 1.5;

  const isProtegeComp = Object.keys(PROTEGE_ARCHETYPES).every((id) => (protegeBonds?.[id] || 0) >= 5);
  const protegeCompCap = isProtegeComp ? 18 : 0;

  const pathOvercapBonus =
    Math.max(0, (genomes.jr_local_dna || 0) - 5) * 0.25 +
    Math.max(0, (genomes.jr_elite_dna || 0) - 5) * 0.3 +
    Math.max(0, (genomes.jr_abroad_dna || 0) - 5) * 0.35 +
    Math.max(0, (genomes.grassroots_dna || 0) - 5) * 0.3 +
    Math.max(0, (genomes.regional_jhs_dna || 0) - 5) * 0.3 +
    Math.max(0, (genomes.j_elite_dna || 0) - 5) * 0.3 +
    Math.max(0, (genomes.brazil_ginga_dna || 0) - 5) * 0.35 +
    Math.max(0, (genomes.world_acad_12_dna || 0) - 5) * 0.5 +
    Math.max(0, (genomes.underdog_hero_dna || 0) - 5) * 0.35 +
    Math.max(0, (genomes.famous_youth_dna || 0) - 5) * 0.3 +
    Math.max(0, (genomes.overseas_wild_dna || 0) - 5) * 0.35 +
    Math.max(0, (genomes.spain_cantera_dna || 0) - 5) * 0.35 +
    Math.max(0, (genomes.galaxy_cantera_15_dna || 0) - 5) * 0.6 +
    Math.max(0, (genomes.university_iq_dna || 0) - 5) * 0.35 +
    Math.max(0, (genomes.jfl_hungry_dna || 0) - 5) * 0.35 +
    Math.max(0, (genomes.young_pro_dna || 0) - 5) * 0.4 +
    Math.max(0, (genomes.euro_survival_dna || 0) - 5) * 0.45 +
    Math.max(0, (genomes.euro_top_18_dna || 0) - 5) * 0.5;

  const totalPlayerBonus = (genomes.total_player_dna || 0) * 1.2;
  const mediaStarBonus = (genomes.media_star_dna || 0) * 1.2;
  const familyGuardBonus = (genomes.family_guardian_dna || 0) * 1.6;
  const euroCcBonus = (genomes.euro_cc_dna || 0) * 2.5;
  const endlessLabCap = (endlessInvest?.endless_lab || 0) * 0.35;
  const endingCapBonus =
    (unlockedEndings.includes('ed_euro_king') ? 14 : 0) + (unlockedEndings.includes('ed_parent_child') ? 20 : 0);
  const ch4CapBonus = completedChallenges.includes('ch_half_cap') ? 40 : 0;
  const ch8CapBonus = (completedChallenges.includes('ch_ascetic_god') ? 120 : 0) + chCapReward(completedChallenges);

  let fusedBonus = 0;
  if (fusedGenomes.includes('fused_fantasista')) fusedBonus += 3;
  if (fusedGenomes.includes('fused_total_football')) fusedBonus += 3;
  if (fusedGenomes.includes('fused_emperor')) fusedBonus += 4;
  if (fusedGenomes.includes('fused_aegis')) fusedBonus += 3;
  if (fusedGenomes.includes('fused_soulmate_hobby')) fusedBonus += 5;
  if (fusedGenomes.includes('fused_eternal_king')) fusedBonus += 7;
  if (fusedGenomes.includes('fused_eternal_rival')) fusedBonus += 6;
  if (fusedGenomes.includes('fused_titan')) fusedBonus += 4;
  if (fusedGenomes.includes('fused_complete_body')) fusedBonus += 5;
  if (fusedGenomes.includes('fused_phoenix')) fusedBonus += 4;
  if (fusedGenomes.includes('fused_revolution')) fusedBonus += 8;
  if (fusedGenomes.includes('fused_world_brain')) fusedBonus += 5;

  let secretBonus = 0;
  if (secretGenomes.includes('secret_small_giant')) secretBonus += 3;
  if (secretGenomes.includes('secret_sky_tower')) secretBonus += 3;
  if (secretGenomes.includes('secret_veteran_iron')) secretBonus += 3;
  if (secretGenomes.includes('secret_time_master')) secretBonus += 4;

  // 桁違いのゲノムによる上限ボーナス
  const mythCapBonus =
    (genomes.myth_scorer_dna || 0) * 24 +
    (genomes.myth_creator_dna || 0) * 24 +
    (genomes.myth_winner_dna || 0) * 30 +
    (genomes.myth_ever_dna || 0) * 40 +
    (genomes.myth_mentor_dna || 0) * 20;

  const achBonus =
    (achievements.includes('youth_elite') ? 2 : 0) +
    (achievements.includes('j_leaguer') ? 3 : 0) +
    (achievements.includes('overseas') ? 5 : 0);

  const trialCapBonus =
    (completedTrials.includes('trial_cc_triple') ? 16 : 0) +
    (completedTrials.includes('trial_genesis_god') ? 40 : 0) +
    (completedTrials.includes('trial_cosmic_council') ? 140 : 0);

  const rawPool =
    baseCap +
    breakerBonus +
    underdogBonus +
    euroSurvivalBonus +
    worldAcad12Bonus +
    galaxyCantera15Bonus +
    euroTop18Bonus +
    protegeBonus +
    childBonus +
    protegeCompCap +
    pathOvercapBonus +
    totalPlayerBonus +
    mediaStarBonus +
    familyGuardBonus +
    euroCcBonus +
    endlessLabCap +
    endingCapBonus +
    ch4CapBonus +
    ch8CapBonus +
    fusedBonus +
    secretBonus +
    achBonus +
    mythCapBonus +
    trialCapBonus;

  // 段階ごとの能力上限の倍率。
  // 本人の意図は「第三転生で完全無双」なので、1段階ごとに約2.8倍ずつ。
  // 旧値（1.15 / 1.4 / 1.9 / 2.8）では第2転生のリターンが +15% しかなく、
  // 9周かけて転生前の1.4倍にしかならなかった。
  const stageMult = ascensionStageMult(ascensionCount);
  const divineMult = 1 + (ascensionUpgrades.divine_cap_multiplier || 0) * 0.16;
  // 縛りの数値ペナルティ。定義側（CHALLENGES_DEF[].penalties）に持たせてある
  const ch4Penalty = chPenalty({ activeChallenge, activeChallengeLv }, 'cap');

  // 30歳以降は「才能の器」そのものが縮む。
  //
  // 以前は能力値だけを毎月わずかに削っていたので、AUTO練習がその削りを
  // 即座に取り返してしまい、58歳・63歳・80歳まで現役が続いていた（実測）。
  // 本人指摘（2026-11-23）:
  //   「2週目時点で、もろもろの自動強化が加齢の能力低下を上回り、
  //     80歳までプレーできてしまった。身体能力は加齢するほど加速度的に低下するようにしろ」
  //
  // 上限そのものを落とせば、練習しても上限超過の逓減（overCapDiminishing）が
  // 効いて伸びなくなる。衰えを「取り返せないもの」にするのが狙い。
  //   35歳 ×0.41 / 40歳 ×0.15 / 45歳 ×0.05
  // 衰え緩和（隠しゲノム・king_eternal・融合・ED5・CH5）を全部積むと
  // 指数の肩が 0.12 まで緩み、50歳でも ×0.60 を保てる。
  const decaySoften = Math.max(
    0.12,
    (secretGenomes.includes('secret_veteran_iron') ? 0.6 : 1.0) *
      Math.max(0.3, 1 - (genomes.king_eternal_dna || 0) * 0.1) *
      Math.max(0.3, 1 - (genomes.myth_eternal_dna || 0) * 0.08) *
      (fusedGenomes.includes('fused_eternal_king') ? 0.45 : 1.0) *
      (unlockedEndings.includes('ed_eternal_50') ? 0.75 : 1.0) *
      (completedChallenges.includes('ch_twilight_32') ? 0.6 : 1.0)
  );
  const ageCapMult =
    age <= 29 ? 1.0 : Math.max(0.006, Math.pow(0.91, Math.pow(age - 29, 1.25) * decaySoften));

  const pool = rawPool * stageMult * divineMult * ch4Penalty * ageCapMult;

  // 年齢による上限リミッター。体と頭で扱いを分ける。
  //
  // 本人の線引き（2026-12-02）:
  //   「肉体はある程度リアル、脳の中身（記憶、技術）は加速度的にアンリアルになっていく」
  //   「何度記憶を持ち越して人生をやり直しても、5歳が20歳に腕相撲で勝つことはない」
  //
  // 体: 何周しても5歳の体は5歳。鍛え方を知っているぶんだけ上限が上がる（最大+25%）
  // 頭: 記憶は持ち越せる。第2段階で年齢の制約が完全に外れる
  const bodyEase = Math.min(0.25, (ascensionCount || 0) * 0.09);
  const brainEase = Math.min(1, (ascensionCount || 0) / 2);
  //
  // v0.7.1: 誕生日に段で上がるのをやめ、月齢でなめらかに上げる（Gemini 第5回答 §3-2。オーナーの
  // 「1歳年取ったらいきなり器が増えるの変だね。1ヶ月ごとにちょっとずつ増やす？」）。
  // 各段の始まりの年齢では v0.7.0 と同じ値で、その間を直線でつなぐ。age は月を含んだ年齢（capAgeOf）。
  const bodyBase = interpAge(age, BODY_CAP_CURVE);
  const brainBase = interpAge(age, BRAIN_CAP_CURVE);
  const bodyGrowthLimiter = bodyBase + (1 - bodyBase) * bodyEase;
  const brainLimiter = brainBase + (1 - brainBase) * brainEase;

  const pos = POSITIONS[position] || POSITIONS.CF;
  const body = BODY_TYPES[bodyType] || BODY_TYPES.balanced;
  const giantPhyExtra = (genomes.giant_body_dna || 0) * 1.5 * ch4Penalty;

  // 30歳を超えたら最低保証を外す。
  //
  // 保証が 3/3/4/3 あると、どれだけ衰えても総合力が 13 残る。
  // 地域ジュニアの要求（6.5）を永久に超え続けるので契約が切れず、
  // 実測で 58歳・63歳まで現役が続いていた（docs/BALANCE_LOG.md ⑮）。
  const floorBody = age >= 30 ? 1 : 3;
  const floorIq = age >= 30 ? 1 : 4;

  // ポジションイベント・宿敵パークの永続加算にも加齢を効かせる。
  // ここだけ pool の外にあると、周回を重ねた人ほど歳を取っても落ちなくなり、
  // 「60歳の銀河系リーガー」が復活する。
  const permCap = (v) => (v || 0) * ageCapMult;

  return {
    tec: Math.max(
      floorBody,
      Math.round(
        (pool * pos.capRatio.tec * body.capMult.tec + permCap(posEventCaps.tec) + permCap(rivalPerkCaps.tec)) *
          bodyGrowthLimiter
      )
    ),
    phy: Math.max(
      floorBody,
      Math.round(
        (pool * pos.capRatio.phy * body.capMult.phy +
          giantPhyExtra * ageCapMult +
          permCap(posEventCaps.phy) +
          permCap(rivalPerkCaps.phy)) *
          bodyGrowthLimiter
      )
    ),
    iq: Math.max(
      floorIq,
      Math.round(
        (pool * pos.capRatio.iq * body.capMult.iq + permCap(posEventCaps.iq) + permCap(rivalPerkCaps.iq)) *
          brainLimiter
      )
    ),
    sht: Math.max(
      floorBody,
      Math.round(
        (pool * pos.capRatio.sht * body.capMult.sht + permCap(posEventCaps.sht) + permCap(rivalPerkCaps.sht)) *
          bodyGrowthLimiter
      )
    )
  };
};

// --- 限界超過時の段階的逓減成長計算 ---
const applyStatGrowth = (s, key, rawDelta) => {
  // CH10 / CH11（v0.8）: 特定の能力だけ伸びが1/100になる
  const chStat = activeChDefOf(s)?.statGrowth?.[key];
  if (chStat != null && rawDelta > 0) rawDelta *= chStat;
  const cur = s.stats[key] || 0;
  const cap = s.statCaps[key] || 10;
  const hasBreak = Boolean(s.breakthroughs?.limit_break_manual);
  const ch4OverMult = s.completedChallenges?.includes('ch_half_cap') ? 2.5 : 1.0;
  const baseOverRatio = overCapRatio(hasBreak, ch4OverMult);

  if (cur + rawDelta <= cap) {
    s.stats[key] = Number((cur + rawDelta).toFixed(4));
    return rawDelta;
  }

  let gain = 0;
  let rem = rawDelta;
  let val = cur;

  if (val < cap) {
    const under = cap - val;
    gain += under;
    val = cap;
    rem -= under;
  }

  const diminishing = overCapDiminishing(val, cap);
  const overGain = rem * baseOverRatio * diminishing;
  gain += overGain;
  s.stats[key] = Number((val + overGain).toFixed(4));
  return gain;
};

// --- 練習1回あたりのリアルタイム実効消費＆予想成長量を算出 ---
const getDrillEffectiveStats = (s, drill) => {
  const body = BODY_TYPES[s.bodyType] || BODY_TYPES.balanced;
  const tStyle = TACTICAL_STYLES[s.tacticalStyle] || TACTICAL_STYLES.balanced;
  const g = s.genomes || {};
  const fused = s.fusedGenomes || [];
  const syns = getActiveSynergies(s);
  const traits = s.equippedTraits || [];

  const stamDiscount = Math.max(
    0.45,
    body.stamCostMult *
      tStyle.stamCostMult *
      (1 - (g.agile_body_dna || 0) * 0.015) *
      (fused.includes('fused_complete_body') ? 0.88 : 1.0) *
      (s.equippedCharms?.includes('charm_lover') ? 0.92 : 1.0) *
      (traits.includes('trait_cmf') ? 0.9 : 1.0) *
      (syns.some((x) => x.id === 'syn_iron_dynamo') ? 0.82 : 1.0)
  );
  const effStam = drill.baseStamCost > 0 ? Math.max(1, Math.round(drill.baseStamCost * stamDiscount)) : 0;
  const effMent = drill.baseMentCost > 0 ? Math.max(1, Math.round(drill.baseMentCost * stamDiscount)) : 0;

  const isBtBanned = chBans(s, 'bt');
  const isGearBanned = chBans(s, 'gear');
  const isSoloCarry = chBans(s, 'club');

  const reps = !isBtBanned && s.breakthroughs?.batch_5x_train ? 5 : 1;
  const stage = getCareerStageInfo(s.age, s.maxRetireAge);
  const memLv = s.legacyUpgrades?.growth_memory || 0;
  const u = isGearBanned ? {} : s.upgrades || {};
  const hb = s.hobbies || {};
  const secret = s.secretGenomes || [];
  const pObj = s.life?.married ? PARTNER_TYPES[s.life.partnerType] : null;
  const turfLv = isSoloCarry ? 0 : s.clubFacilities?.fac_turf || 0;
  const protegeObj = s.protege?.archetypeId ? PROTEGE_ARCHETYPES[s.protege.archetypeId] : null;
  const protegeBondLv = s.protege?.bondLv || 0;
  const cosmicProtegeMult = 1 + (s.ascensionUpgrades?.cosmic_protege_sync || 0) * 0.22;

  const rawGlobalMult =
    (1 + memLv * 0.11) *
    (1 + (s.ascensionUpgrades?.divine_growth_overdrive || 0) * 0.25) *
    cosmicProtegeMult *
    (1 + (g.myth_ever_dna || 0) * 0.08) *
    (1 + (g.myth_grind_dna || 0) * 0.1) *
    (1 + (g.balanced_body_dna || 0) * 0.02) *
    (1 + (g.allrounder_dna || 0) * 0.015) *
    (1 + (g.romance_bond_dna || 0) * 0.02) *
    (1 + (g.hobby_master_dna || 0) * 0.015) *
    (1 + (g.world_champ_dna || 0) * 0.03) *
    (1 + (g.jr_abroad_dna || 0) * 0.035) *
    (1 + (g.world_acad_12_dna || 0) * 0.03) *
    (1 + (g.child_daughter_genius_dna || 0) * 0.03) *
    (1 + turfLv * 0.035) *
    (1 + (s.endlessInvest?.endless_ai || 0) * 0.025) *
    (pObj?.id === 'childhood' ? 1.05 : 1.0) *
    (s.age <= 20 ? 1 + Math.min(5, g.young_pro_dna || 0) * 0.05 : 1.0) *
    (fused.includes('fused_soulmate_hobby') ? 1.14 : 1.0) *
    (fused.includes('fused_complete_body') ? 1.15 : 1.0) *
    (secret.includes('secret_time_master') ? 1.12 : 1.0) *
    (s.equippedCharms?.includes('charm_rival') ? 1.06 : 1.0) *
    (s.equippedCharms?.includes('charm_champion') ? 1.1 : 1.0) *
    (s.rivalCoopUnlocked ? 1.08 : 1.0) *
    (s.completedTrials?.includes('trial_teen_j1') ? 1.2 : 1.0) *
    (s.completedTrials?.includes('trial_cosmic_council') ? 1.6 : 1.0) *
    (s.unlockedEndings?.includes('ed_j_legend') ? 1.12 : 1.0) *
    (s.unlockedEndings?.includes('ed_cosmic_god') ? 1.4 : 1.0) *
    (s.completedChallenges?.includes('ch_no_gear') ? 1.35 : 1.0) *
    chRewardMult(s, 'growth') *
    ((s.zoneFeverMonths || 0) > 0 ? 2.2 : 1.0) *
    stage.growthMult;

  // 要素を全部揃えたときの指数爆発を抑える（src/lib/softcap.js）。
  // 実挙動側（executeDrillInternal）と必ず同じ式にすること。
  const chGrowthPenaltyUi =
    chPenalty(s, 'growth');
  const globalMult =
    softcap(rawGlobalMult, GROWTH_SOFTCAP.threshold, GROWTH_SOFTCAP.strength) *
    legacyHoardMult(s.legacyPoints) *
    chGrowthPenaltyUi *
    // ソフトキャップの外で掛ける。中に入れると段階が上がるほど潰される（v0.8）
    ascensionStageMult(s.ascensionCount || 0);

  const ch2BodyTecMult = s.completedChallenges?.includes('ch_pure_body') ? 1.2 : 1.0;

  let specMult = 1.0;
  if (drill.primaryStat === 'tec') {
    specMult =
      (1 + (u.my_ball || 0) * 0.08) *
      (1 + (g.league_spain_dna || 0) * 0.03) *
      (1 + (g.league_portugal_dna || 0) * 0.05) *
      (1 + (g.league_brazil_dna || 0) * 0.04) *
      (1 + (g.dribbler_dna || 0) * 0.025) *
      (1 + (g.maestro_dna || 0) * 0.025) *
      (1 + (g.jr_elite_dna || 0) * 0.04) *
      (1 + (g.j_elite_dna || 0) * 0.035) *
      (1 + (g.brazil_ginga_dna || 0) * 0.04) *
      (1 + (g.spain_cantera_dna || 0) * 0.04) *
      (1 + (g.agile_body_dna || 0) * 0.03) *
      (protegeObj?.id === 'soma' ? 1 + protegeBondLv * 0.03 : 1.0) *
      (fused.includes('fused_fantasista') ? 1.16 : 1.0) *
      (fused.includes('fused_world_brain') ? 1.16 : 1.0) *
      (secret.includes('secret_small_giant') || secret.includes('secret_sky_tower') ? 1.12 : 1.0) *
      (traits.includes('trait_wg') ? 1.1 : 1.0) *
      (syns.some((x) => x.id === 'syn_agile_trickster') ? 1.22 : 1.0) *
      ch2BodyTecMult;
  } else if (drill.primaryStat === 'phy') {
    specMult =
      (1 + (u.agility_gear || 0) * 0.08) *
      (1 + (g.regional_jhs_dna || 0) * 0.035) *
      (1 + (g.overseas_wild_dna || 0) * 0.035) *
      (1 + (g.jfl_hungry_dna || 0) * 0.035) *
      (1 + (g.tall_body_dna || 0) * 0.03) *
      (1 + (g.league_england_dna || 0) * 0.03) *
      (1 + (g.league_argentina_dna || 0) * 0.03) *
      (pObj?.id === 'athlete' ? 1.07 : 1.0) *
      (fused.includes('fused_titan') ? 1.16 : 1.0) *
      ch2BodyTecMult;
  } else if (drill.primaryStat === 'iq') {
    specMult =
      (1 + (u.tactics_note || 0) * 0.08) *
      (1 + (hb.chess || 0) * 0.05) *
      (1 + (g.maestro_dna || 0) * 0.025) *
      (1 + (g.myth_creator_dna || 0) * 0.12) *
      (1 + (g.league_italy_dna || 0) * 0.03) *
      (1 + (g.league_dutch_dna || 0) * 0.05) *
      (1 + (g.university_iq_dna || 0) * 0.035) *
      (1 + (g.coach_mentor_dna || 0) * 0.03) *
      (1 + (g.j_elite_dna || 0) * 0.035) *
      (1 + (g.spain_cantera_dna || 0) * 0.04) *
      (protegeObj?.id === 'soma' ? 1 + protegeBondLv * 0.03 : 1.0) *
      (s.equippedCharms?.includes('charm_coach') ? 1.1 : 1.0) *
      (fused.includes('fused_fantasista') ? 1.16 : 1.0) *
      (fused.includes('fused_world_brain') ? 1.16 : 1.0);
  } else if (drill.primaryStat === 'sht') {
    specMult =
      (1 + (u.custom_spikes || 0) * 0.08) *
      (1 + (g.striker_dna || 0) * 0.025) *
      (1 + (g.regional_jhs_dna || 0) * 0.035) *
      (1 + (g.overseas_wild_dna || 0) * 0.035) *
      (1 + (g.jfl_hungry_dna || 0) * 0.035) *
      (1 + (g.tall_body_dna || 0) * 0.03) *
      (fused.includes('fused_emperor') ? 1.16 : 1.0) *
      (fused.includes('fused_titan') ? 1.16 : 1.0);
  }

  const mLv = Math.floor((s.mastery?.[drill.id] || 0) / 30);
  const masteryBonus = getHabitMilestoneMult(mLv, s.completedChallenges || []);
  const additivePool = Math.min(2.5, (memLv * 0.06 + (s.totalGenerations || s.generation) * 0.025) * 0.5);
  const firstGenScale = s.generation === 1 && (s.ascensionCount || 0) === 0 ? 0.65 : 1.0;
  const baseUnit = (0.095 + additivePool * 0.12) * firstGenScale * globalMult * specMult * masteryBonus * reps;

  const curVal = s.stats[drill.primaryStat] || 0;
  const capVal = s.statCaps[drill.primaryStat] || 10;
  const isCapped = curVal >= capVal;
  const hasBreak = !isBtBanned && Boolean(s.breakthroughs?.limit_break_manual);
  const ch4OverMult = s.completedChallenges?.includes('ch_half_cap') ? 2.5 : 1.0;
  const diminishing = overCapDiminishing(curVal, capVal);
  const overRatio = overCapRatio(hasBreak, ch4OverMult) * diminishing;
  const estDelta = isCapped ? baseUnit * overRatio : baseUnit;

  // 殿堂・統計タブの「倍率の内訳」用（v0.6）。値を並べるだけで、計算には使わない
  const breakdown = {
    raw: rawGlobalMult,
    stageMult: stage.growthMult,
    softcapped: softcap(rawGlobalMult, GROWTH_SOFTCAP.threshold, GROWTH_SOFTCAP.strength),
    hoard: legacyHoardMult(s.legacyPoints),
    chPenalty: chGrowthPenaltyUi,
    specMult,
    masteryBonus,
    firstGenScale,
    reps,
    overRatio: isCapped ? overRatio : 1
  };

  return { effStam, effMent, estDelta, mLv, reps, breakdown };
};

// --- AI練習メニュー自動切替用：最適リスト算出 ---
const computeOptimalAutoList = (s) => {
  const isPureBody = s.activeChallenge === 'ch_pure_body';
  const available = DRILLS_DEF.filter(
    (d) => s.unlocks?.[d.id] && (!isPureBody || (d.id !== 'tactics_video' && d.id !== 'mental_image'))
  );
  const uncapped = available.filter((d) => {
    if (d.secondaryStat) {
      return (
        (s.stats[d.primaryStat] || 0) < (s.statCaps[d.primaryStat] || 10) ||
        (s.stats[d.secondaryStat] || 0) < (s.statCaps[d.secondaryStat] || 10)
      );
    }
    return (s.stats[d.primaryStat] || 0) < (s.statCaps[d.primaryStat] || 10);
  });
  const pool = uncapped.length > 0 ? uncapped : available;
  return pool.slice(0, s.maxAutoSlots || 5).map((d) => d.id);
};

// --- サブコンポーネント ---
// 宿敵に5勝したときの報酬。
//
// 本人の指摘（2026-11-26）:
//   「宿敵の好感ユニフォームの入手に手動クリックでのライバル勝利が5回必要のようだが、
//     こういうのは自動クリックでも達成されるようにしろ」
//
// 以前は手動の challengeRival にしか書いていなかったので、
// 敏腕秘書に任せていると永遠に取れなかった。
// s を直接書き換える。呼び出し側は手動・自動のどちらでもよい。
const applyRivalMilestone = (s, tierObj, wins, onToast) => {
  if (!tierObj || wins < 5) return;
  // 宿敵との共闘は13周目から（v0.7 / src/data/generationUnlocks.js）
  if (!isFeatureUnlocked('rival_coop', s.totalGenerations || s.generation, s.ascensionCount)) return;

  if (!s.rivalPerksUnlocked?.includes(tierObj.perkId)) {
    s.rivalPerksUnlocked = [...(s.rivalPerksUnlocked || []), tierObj.perkId];
    const caps = { ...(s.rivalPerkCaps || { tec: 0, phy: 0, iq: 0, sht: 0 }) };
    if (tierObj.tier === 0) caps.iq += 4;
    else if (tierObj.tier === 1) caps.phy += 7;
    else if (tierObj.tier === 2) {
      caps.tec += 10;
      caps.phy += 10;
      caps.iq += 10;
      caps.sht += 10;
    } else {
      caps.tec += 18;
      caps.phy += 18;
      caps.iq += 18;
      caps.sht += 18;
    }
    s.rivalPerkCaps = caps;
    s.rivalCoopUnlocked = true;
    s.storyFlavor = `🤝【宿敵との和解＆共闘タッグ結成】${tierObj.name}：${tierObj.coopQuote}`;
    if (onToast) onToast(`🤝 ${tierObj.name}と共闘タッグ結成！`, tierObj.perkLabel, 'amber');
  }

  if (!s.unlockedCharms?.includes('charm_rival')) {
    s.unlockedCharms = [...(s.unlockedCharms || []), 'charm_rival'];
    if (onToast) onToast('🎽 絆のお守り獲得', '「宿敵の交換ユニフォーム」を獲得した！', 'amber');
  }
};

// 継承結晶を「使わずに持っている」ことの価値。
//
// 本人の要望（2026-11-26）:
//   「結晶の使い道がなくなった後も、結晶保持数に価値が出るように、
//     持ってる数でわずかながら能力がアップするようにするか。1.0001倍みたいな感じ？」
//
// 対数なので、1桁増えても +1.2% ずつしか伸びない。
//   100 → +2.4% / 1万 → +4.8% / 1億 → +9.6%
const legacyHoardMult = (legacyPoints) => 1 + Math.log10(1 + Math.max(0, legacyPoints || 0)) * 0.012;

// ひとつの能力を突き詰めたときのボーナス。
//
// 本人の要望（2026-11-26）:
//   「もっと1つの能力を突き詰めるインセンティブを作りたいよなあ。
//     結局全部の数字をガンガン上げていくだけになっている」
//
// 最大値が他3つの平均の何倍かで決まる。1.6倍を超えたところから効き始め、
// 4倍まで尖らせると +45%。満遍なく上げた選手には一切つかない。
const specializationMult = (stats) => {
  const vals = [stats.tec || 0, stats.phy || 0, stats.iq || 0, stats.sht || 0];
  const top = Math.max(...vals);
  const rest = vals.reduce((a, b) => a + b, 0) - top;
  if (rest <= 0) return 1;
  const ratio = top / (rest / 3);
  return 1 + Math.min(0.45, Math.max(0, ratio - 1.6) * 0.19);
};

const MiniBar = ({ label, current, max, colorClass, rateText }) => {
  const pct = Math.min(100, Math.max(0, (current / Math.max(1, max)) * 100));
  return (
    <div className="w-full">
      <div className="flex items-center justify-between text-[9px] leading-none mb-0.5 tabular-nums">
        <span className="text-slate-400">{label}</span>
        <span className="font-mono text-slate-200">
          {formatNum(current)}/{formatNum(max)}
          {rateText && <span className="text-emerald-400 ml-0.5">{rateText}</span>}
        </span>
      </div>
      <div className="w-full h-1 bg-slate-900 border border-slate-800 overflow-hidden">
        <div className={`h-full transition-all duration-150 ${colorClass}`} style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
};

// 1ティック進めるための state の複製。
// advanceOneMonth は渡された state を直接書き換えるので、
// 書き換わるネストをここで浅くコピーしておく必要がある。
// （根本的には docs/REFACTOR_PLAN.md Phase 4 でミューテーションを潰す）
const cloneStateForTick = (prev) => ({
          ...prev,
          stats: { ...prev.stats },
          statCaps: { ...prev.statCaps },
          relations: { ...prev.relations },
          life: { ...prev.life },
          rival: { ...prev.rival },
          mastery: { ...prev.mastery },
          upgrades: { ...prev.upgrades },
          unlocks: { ...prev.unlocks },
          genomes: { ...prev.genomes },
          breakthroughs: { ...prev.breakthroughs },
          hobbies: { ...prev.hobbies },
          brandProjects: { ...prev.brandProjects },
          endlessInvest: { ...prev.endlessInvest },
          clubMates: { ...prev.clubMates },
          clubFacilities: { ...prev.clubFacilities },
          protege: { ...prev.protege },
          protegeBonds: { ...prev.protegeBonds },
          partnerRecords: { ...prev.partnerRecords },
          tacticalMastery: { ...prev.tacticalMastery },
          euroMastery: { ...prev.euroMastery },
          careerDrillCounts: { ...prev.careerDrillCounts },
          careerPosMatches: { ...prev.careerPosMatches },
          careerBodyWins: { ...prev.careerBodyWins },
          careerPathWins: { ...prev.careerPathWins },
          careerPathMatches: { ...prev.careerPathMatches }
});

export default function App() {
  // --- 初期ステート生成 ---
  const createInitialState = useCallback(
    (
      generation = 1,
      legacyPoints = 0,
      legacyUpgrades = {},
      hallOfFame = [],
      achievements = [],
      profile = { playerName: '蒼井 翼', bodyType: 'balanced', position: 'CF' },
      genomes = {},
      fusedGenomes = [],
      archivedGenomes = [],
      secretGenomes = [],
      careerCounters = {
        totalCareerGoals: 0,
        totalCareerAssists: 0,
        careerWins: 0,
        careerTotalMatches: 0,
        careerDefMatches: 0,
        careerVeteranMonths: 0,
        careerDrillCounts: {},
        careerPosMatches: {},
        careerBodyWins: {},
        careerPathWins: {},
        careerPathMatches: {},
        careerUnderdogCups: 0,
        careerUniPoints: 0,
        careerTotalAffection: 0,
        careerFamilyEvents: 0,
        careerHobbyTotalLv: 0,
        careerCoachLessons: 0,
        careerTeamDinners: 0,
        careerRivalWins: 0,
        careerMediaCount: 0,
        careerEuroCcWins: 0,
        careerWorldWins: 0,
        careerProtegeExp: 0,
        careerCleanSheets: 0,
        careerSchoolTours: 0,
        careerSonWins: 0,
        careerDaughterWins: 0
      },
      carriedUpgrades = null,
      ascensionData = {
        ascensionCount: 0,
        ascensionPoints: 0,
        ascensionUpgrades: {},
        totalGenerations: 1,
        completedTrials: []
      },
      unlockedCharms = [],
      equippedCharms = [],
      persistentPerks = {
        posEventsDone: [],
        posEventCaps: { tec: 0, phy: 0, iq: 0, sht: 0 },
        rivalPerksUnlocked: [],
        rivalPerkCaps: { tec: 0, phy: 0, iq: 0, sht: 0 },
        localClubLv: 1,
        clubMates: { mate_gk: 1, mate_cb: 1, mate_cmf: 1, mate_wg: 1, mate_fw: 1 },
        clubFacilities: { fac_turf: 0, fac_cafeteria: 0, fac_scout: 0, fac_stadium: 0 },
        rivalCoopUnlocked: false,
        unlockedTraits: [],
        equippedTraits: [],
        intlCupsWon: 0,
        protegeData: { archetypeId: null, bondLv: 1 },
        protegeBonds: {},
        partnerRecords: {},
        tacticalMastery: { balanced: 0, gegenpress: 0, tikitaka: 0, catenaccio: 0 },
        euroMastery: { england: 0, spain: 0, italy: 0, france: 0 },
        retainedHobbies: {},
        prophecyLv: 0,
        stockLv: 0,
        cryptoLv: 0,
        manualBuyMax: {},
        customClubNames: {},
        // 欧州の国ごとの「移籍した日の文章」を見た国。人生をまたいで残す（v0.7.2）
        seenEuroIntros: [],
        equippedTitle: null,
        homeClubName: '蒼空FC'
      },
      inheritedBreakthroughs = {},
      inheritedHabitMastery = {},
      unlockedEndings = [],
      completedChallenges = [],
      activeChallenge = null,
      tacticalStyle = 'balanced',
      qolToggles = {
        autoGearBuy: true,
        autoSocialRun: false,
        autoCareerPath: false,
        autoPathMode: 'best',
        preferredPartner: null,
        preferredEuroCountry: null,
        autoReincarnate: false,
        autoLeapOnChallengeClear: true,
        hideCompleted: false,
        pauseOnRebirth: false
      },
      preChallengeSnapshot = null
    ) => {
      const bodyLv = legacyUpgrades.iron_body || 0;
      const mindLv = legacyUpgrades.sharp_mind || 0;
      const connLv = legacyUpgrades.club_connection || 0;
      // 初期資金は加算（コネ）と乗算（相場の記憶）の二段構え。
      // 本人の要望（2026-11-23）:
      //   「競馬の記憶以外にももっと初期資金が豊富になる手段用意したい」
      const marketLv = legacyUpgrades.market_memory || 0;
      const startMoneyMult = Math.pow(1.8, marketLv);
      const memLv = legacyUpgrades.tactical_memory || 0;
      const growthMemLv = legacyUpgrades.growth_memory || 0;

      const bType = BODY_TYPES[profile.bodyType] ? profile.bodyType : 'balanced';
      const targetH = BODY_TYPES[bType].height;

      const ascCount = ascensionData.ascensionCount || 0;
      const ascPts = ascensionData.ascensionPoints || 0;
      const ascUpgrades = ascensionData.ascensionUpgrades || {};
      const totalGens = ascensionData.totalGenerations || generation;
      const completedTrials = ascensionData.completedTrials || [];

      const posEventCaps = persistentPerks.posEventCaps || { tec: 0, phy: 0, iq: 0, sht: 0 };
      const rivalPerkCaps = persistentPerks.rivalPerkCaps || { tec: 0, phy: 0, iq: 0, sht: 0 };
      // 蒼空FCへの投資（クラブのレベル・同僚・施設）はタイムリープでリセットする。
      // 時間が5歳の春まで巻き戻るので、建てた施設も育てた同僚も存在しない。
      // docs/GAME_DESIGN.md §14-2。以前は persistentPerks から引き継いでいた。
      const localClubLv = 1;
      // 前の人生までに育てた最高Lv。昇格費用の割引にだけ使う（v0.7.2）
      const localClubMemoryLv = Math.min(
        7,
        Math.max(persistentPerks.localClubMemoryLv || 1, persistentPerks.localClubLv || 1)
      );
      const clubMates = { mate_gk: 1, mate_cb: 1, mate_cmf: 1, mate_wg: 1, mate_fw: 1 };
      const clubFacilities = {
        fac_turf: 0,
        fac_cafeteria: 0,
        fac_scout: 0,
        fac_stadium: 0
      };
      const rivalCoopUnlocked = Boolean(persistentPerks.rivalCoopUnlocked);
      const unlockedTraits = [...(persistentPerks.unlockedTraits || [])];
      const equippedTraits = [...(persistentPerks.equippedTraits || [])];
      const intlCupsWon = persistentPerks.intlCupsWon || 0;
      const protegeBonds = { ...(persistentPerks.protegeBonds || {}) };
      const partnerRecords = { ...(persistentPerks.partnerRecords || {}) };
      const tacticalMastery = {
        balanced: 0,
        gegenpress: 0,
        tikitaka: 0,
        catenaccio: 0,
        ...(persistentPerks.tacticalMastery || {})
      };
      const euroMastery = {
        england: 0,
        spain: 0,
        italy: 0,
        france: 0,
        ...(persistentPerks.euroMastery || {})
      };

      const isGearBanned = chBans({ activeChallenge }, 'gear');
      const isBtBanned = chBans({ activeChallenge }, 'bt');
      const initUpgrades = isGearBanned ? {} : carriedUpgrades ? { ...carriedUpgrades } : {};

      const retainedHobbies = { ...(persistentPerks.retainedHobbies || {}) };
      const manualBuyMax = { ...(persistentPerks.manualBuyMax || {}) };
      const prophecyLv = persistentPerks.prophecyLv || 0;
      const stockLv = persistentPerks.stockLv || 0;
      const cryptoLv = persistentPerks.cryptoLv || 0;

      // タイムリープすると弟子との関係もゼロに戻る。
      // 向こうはこちらを覚えていないし、まだ出会ってもいない（docs/GAME_DESIGN.md §2）。
      // protegeBonds は図鑑（各アーキタイプの最高到達Lv）の記録専用。
      // この人生で誰を育てるかは、この人生であらためて選ぶ。
      const protege = { archetypeId: null, bondLv: 1 };

      const isTwilightChallenge = activeChallenge === 'ch_twilight_32';
      // 縛りの段階（v0.8）。挑戦を始めるときだけ persistentPerks で渡ってくる
      const activeChallengeLv = activeChallenge
        ? Math.max(1, Math.min(CHALLENGE_MAX_LV, persistentPerks.activeChallengeLv || 1))
        : 1;
      const startAge = isTwilightChallenge ? 32 : 5;
      const startCat = isTwilightChallenge ? 7 : 0;

      const initStamina = 18 + bodyLv * 8 + (initUpgrades.agility_gear || 0) * 4 + (retainedHobbies.cooking || 0) * 8;
      const initMental = 15 + mindLv * 8 + (retainedHobbies.golf || 0) * 6;
      const isNextGen = totalGens > 1 || generation > 1 || ascCount > 0;
      // この周回で新しく解放された機能。開始時にモーダルで説明を出す
      const freshUnlocks = newlyUnlocked(totalGens - 1, totalGens, ascCount);
      const persistBt = isBtBanned ? {} : { ...(inheritedBreakthroughs || {}) };
      const caps = computeIndividualStatCaps(
        generation,
        legacyUpgrades,
        achievements,
        profile.position,
        bType,
        genomes,
        fusedGenomes,
        secretGenomes,
        ascUpgrades,
        {},
        posEventCaps,
        rivalPerkCaps,
        completedTrials,
        ascCount,
        unlockedEndings,
        completedChallenges,
        activeChallenge,
        protegeBonds,
        startAge,
        activeChallengeLv
      );

      const cosmicEngineStart = (ascUpgrades.cosmic_genesis_engine || 0) * 25;
      const ch7StartBonus = completedChallenges.includes('ch_no_memory') ? 25 : 0;
      const bodyStartBase = isTwilightChallenge
        ? 16.0
        : generation === 1 && ascCount === 0
          ? 0.35
          : Math.min(2.2, 0.55 + (generation - 1) * 0.08 + ascCount * 0.25);
      const iqStartBase =
        bodyStartBase +
        (ascCount >= 4 ? 14.0 : ascCount >= 3 ? 6.0 : ascCount >= 2 ? 3.0 : ascCount >= 1 ? 1.2 : 0) +
        cosmicEngineStart +
        ch7StartBonus;

      const achMoney = achievements.includes('jy_pass') ? 3500 : 0;
      const posObj = POSITIONS[profile.position] || POSITIONS.CF;

      const schedLv = initUpgrades.ai_schedule || 0;
      const initialMaxAuto = persistBt.smart_auto_all ? 5 : Math.min(5, 1 + memLv + Math.min(4, schedLv));
      const initialAutoActions = isNextGen || persistBt.smart_auto_all ? ALL_DRILL_IDS.slice(0, initialMaxAuto) : [];

      // 鉄人の肉体遺伝子は継承結晶で買う「現役寿命」そのもの。
      // 以前はここに入っておらず、購入時に maxRetireAge へ加算するだけだったため、
      // 転生して createInitialState が走ると効果が消えていた。
      const ironBodyLv = legacyUpgrades.iron_body || 0;
      const extraLifeBonus =
        ironBodyLv * 2.0 +
        (secretGenomes.includes('secret_veteran_iron') ? 2 : 0) +
        (genomes.king_eternal_dna || 0) * 0.6 +
        (genomes.myth_eternal_dna || 0) * 6 +
        (fusedGenomes.includes('fused_eternal_king') ? 2 : 0) +
        (completedChallenges.includes('ch_twilight_32') ? 3 : 0);

      const habitRetainRatio =
        activeChallenge === 'ch_no_memory' ? 0 : isNextGen ? Math.min(0.6, 0.12 + growthMemLv * 0.03) : 0;
      const retainedMastery = {
        tech_drill: Math.floor((inheritedHabitMastery?.tech_drill || 0) * habitRetainRatio),
        phy_drill: Math.floor((inheritedHabitMastery?.phy_drill || 0) * habitRetainRatio),
        tactics_video: Math.floor((inheritedHabitMastery?.tactics_video || 0) * habitRetainRatio),
        shoot_drill: Math.floor((inheritedHabitMastery?.shoot_drill || 0) * habitRetainRatio),
        mental_image: Math.floor((inheritedHabitMastery?.mental_image || 0) * habitRetainRatio)
      };

      const maxC = computeMaxCharmSlots(legacyUpgrades, ascUpgrades, genomes);
      const maxT = computeMaxTraitSlots(ascCount, ascUpgrades, legacyUpgrades, persistBt);
      const safeEquippedCharms = [...unlockedCharms].filter((id) => equippedCharms.includes(id)).slice(0, maxC);
      const safeEquippedTraits = [...unlockedTraits].filter((id) => equippedTraits.includes(id)).slice(0, maxT);

      const chObj = activeChallenge ? CHALLENGES_DEF.find((c) => c.id === activeChallenge) : null;
      const introMsg = chObj
        ? `【縛りチャレンジ開始・${startAge}歳4月】${chObj.code}「${chObj.name}」Lv.${activeChallengeLv} に挑戦！（終了後は元の資産に完全復元）`
        : generation === 1 && ascCount === 0
          ? `【第1周目・5歳4月】無名の補欠候補「${profile.playerName}」の人生が始まった！まずは上の『コーン・ドリブル』で基礎を鍛えよう！`
          : `【タイムリープ発動・5歳4月】頭脳と知識は大人だが、肉体はただの5歳児！成長期に合わせて再び世界の高みへ駆け上がろう！`;

      return {
        pendingUnlocks: freshUnlocks.length > 0 ? freshUnlocks.map((u) => u.id) : null,
        homeClubName: persistentPerks.homeClubName || '蒼空FC',
        generation,
        totalGenerations: totalGens,
        ascensionCount: ascCount,
        ascensionPoints: ascPts,
        ascensionUpgrades: { ...ascUpgrades },
        completedTrials: [...completedTrials],
        unlockedEndings: [...unlockedEndings],
        completedChallenges: [...completedChallenges],
        // 縛りごとの制覇Lv（v0.8）。人生をまたいで残す
        challengeLevels: { ...(persistentPerks.challengeLevels || {}) },
        // 並行世界の記憶（v0.8・src/data/parallelWorld.js）。人生をまたいで残す
        parallelWorldMemory: persistentPerks.parallelWorldMemory || null,
        activeChallenge: activeChallenge || null,
        activeChallengeLv,
        preChallengeSnapshot: preChallengeSnapshot || null,
        tacticalStyle: TACTICAL_STYLES[tacticalStyle] ? tacticalStyle : 'balanced',
        tacticalMastery,
        euroMastery,

        // 周回ごとに新しい乱数の種を引く。
        // シミュレーションで固定したいときは生成後に上書きする。
        rngState: createSeed(),

        legacyPoints,
        legacyUpgrades: { ...legacyUpgrades },
        qolToggles: {
          autoGearBuy: qolToggles.autoGearBuy !== undefined ? Boolean(qolToggles.autoGearBuy) : true,
          autoSocialRun: qolToggles.autoSocialRun === true,
          // 新しく作る state は移行済み扱い（ロード時の一度きりの OFF 化を再発させない）
          socialRunMigratedV05: true,
          autoCareerPath: Boolean(qolToggles.autoCareerPath),
          autoPathMode: qolToggles.autoPathMode || 'best',
          preferredPartner: qolToggles.preferredPartner || null,
          preferredEuroCountry: qolToggles.preferredEuroCountry || null,
          autoReincarnate: Boolean(qolToggles.autoReincarnate),
          autoLeapOnChallengeClear: qolToggles.autoLeapOnChallengeClear !== false,
          // 転生した直後に時間を止めるか。止めれば落ち着いて方針を決められる
          // 既定は「止めない」。
          // 本人の指摘（2026-11-28）:「転生後に停止して8倍速も解除されるような部分があるが、
          // これは設定を残すなりして、一度設定したらその設定から変わらないようにしてもらいたい」
          pauseOnRebirth: Boolean(qolToggles.pauseOnRebirth),
          hideCompleted: Boolean(qolToggles.hideCompleted)
        },
        hallOfFame,
        achievements,
        genomes: { ...genomes },
        fusedGenomes: [...fusedGenomes],
        archivedGenomes: [...archivedGenomes],
        secretGenomes: [...secretGenomes],
        breakthroughs: persistBt,
        hobbies: retainedHobbies,
        prophecyLv,
        stockLv,
        cryptoLv,
        manualBuyMax,
        brandProjects: { school_tour: 0, sig_brand: 0 },
        endlessInvest: { endless_lab: 0, endless_ai: 0, endless_fund: 0 },

        zoneCharge: 0,
        zoneFeverMonths: 0,

        ...careerCounters,

        posEventsDone: [...(persistentPerks.posEventsDone || [])],
        posEventCaps,
        rivalPerksUnlocked: [...(persistentPerks.rivalPerksUnlocked || [])],
        rivalPerkCaps,
        localClubLv,
        localClubMemoryLv,
        clubMates,
        clubFacilities,
        rivalCoopUnlocked,
        unlockedTraits,
        equippedTraits: safeEquippedTraits,
        maxTraitSlots: maxT,
        intlCupsWon,
        protege,
        protegeBonds,
        partnerRecords,

        unlockedCharms: [...unlockedCharms],
        equippedCharms: safeEquippedCharms,
        maxCharmSlots: maxC,

        playerName: profile.playerName || '蒼井 翼',
        bodyType: bType,
        targetHeight: targetH,
        position: posObj.id,
        careerPath: isTwilightChallenge ? 'jfl_path' : 'school_kids',
        careerPathLabel: isTwilightChallenge ? 'ベテラン再挑戦' : 'キッズスクール生',
        clubName: pickClubName(
          isTwilightChallenge ? 'cat7' : 'cat0',
          totalGens,
          persistentPerks.customClubNames,
          isTwilightChallenge ? '蒼空FC社会人' : '蒼空キッズSC',
          profile.hometown
        ),
        // 地元（都道府県）。src/data/hometowns.js。名前と文章だけに効く（v0.7.2）
        hometown: getHometown(profile.hometown) ? profile.hometown : null,
        clubSlot: isTwilightChallenge ? 'cat7' : 'cat0',
        customClubNames: { ...(persistentPerks.customClubNames || {}) },
        seenEuroIntros: [...(persistentPerks.seenEuroIntros || [])],
        totalMentalAgeMonths: persistentPerks.totalMentalAgeMonths ?? 0,
        totalTimeLeaps: persistentPerks.totalTimeLeaps ?? 0,
        mentalAgeEstimated: Boolean(persistentPerks.mentalAgeEstimated),
        lifeStartAge: startAge,
        consultCount: 0,
        // 宇宙との交信技術（v0.8）。投資額は人生ごと、段階と交信の成否は人生をまたぐ
        cosmicLifeInvested: 0,
        cosmicStage: persistentPerks.cosmicStage || 0,
        cosmicInvested: persistentPerks.cosmicInvested || 0,
        cosmicContactWon: Boolean(persistentPerks.cosmicContactWon),
        equippedTitle: persistentPerks.equippedTitle || null,
        euroCountry: 'england',

        age: startAge,
        month: 4,
        matchCounter: 0,
        // 基礎は短く置く。現役年数は継承結晶で伸ばすもの、という設計。
        maxRetireAge: Math.round(28 + bodyLv * 0.5 + extraLifeBonus),
        peakRatingReached: 0,
        isRetired: false,
        categoryId: startCat,
        // この人生で到達した最高カテゴリ。上位転生の条件判定に使う
        peakCategoryId: startCat,
        triggeredEvents: [],

        level: 1,
        exp: 0,
        maxExp: 26,
        stamina: initStamina,
        maxStamina: initStamina,
        mental: initMental,
        maxMental: initMental,
        money: Math.floor((2000 + connLv * 6000) * startMoneyMult) + achMoney,
        tactics: 5 + connLv * 20 + marketLv * 15,
        fans: 0,

        stats: {
          tec: Number((bodyStartBase * posObj.capRatio.tec).toFixed(2)),
          phy: Number((bodyStartBase * posObj.capRatio.phy).toFixed(2)),
          iq: Number((iqStartBase * posObj.capRatio.iq).toFixed(2)),
          sht: Number((bodyStartBase * posObj.capRatio.sht).toFixed(2))
        },
        statCaps: caps,

        relations: {
          familyLabel: '両親の温かい応援',
          coachTrust: 1,
          teamChem: 1
        },
        life: {
          status: '独身・サッカー一筋',
          partnerType: null,
          affection: 0,
          married: false,
          hasChild: false,
          childGender: null,
          childTalent: null,
          childActive: false,
          childRating: 0
        },
        rival: {
          tierIdx: 0,
          rating: 18,
          winsAgainst: 0
        },

        storyFlavor: introMsg,

        matchesPlayed: 0,
        wins: 0,
        winStreak: 0,
        goals: 0,
        assists: 0,
        momCount: 0,
        cupsWon: 0,
        lastMatchReport: null,
        lastHighlightLines: null,

        mastery: retainedMastery,
        upgrades: initUpgrades,

        unlocks: {
          // 基礎の技術練習は最初から使える。
          // ここに tech_drill が無かったため、JSX のフィルタ
          // （DRILLS_DEF.filter(d => gameState.unlocks[d.id])）で
          // 永久に表示されず、AUTO の候補からも外れていた。
          // チュートリアルは「上の『コーン・ドリブル』で基礎を鍛えよう」と
          // 案内しているのに、そのカードが存在しない状態だった。
          //
          // v0.7: 周回ごとに1つずつ増やす（src/data/generationUnlocks.js）。
          //   1周目: 技術・身体・決定の3つ（身体・決定は1周目の中で順に開く）
          //   2周目: 練習AUTO（1枠）と道具
          //   3周目: 戦術研究 / 4周目: 精神トレーニング
          // 2周目以降は、その周回までに開いた練習を最初から全部使える。
          tech_drill: true,
          phy_drill: isNextGen || isTwilightChallenge,
          tactics_video: isTwilightChallenge || isFeatureUnlocked('tactics_drill', totalGens, ascCount),
          shoot_drill: isNextGen || isTwilightChallenge,
          mental_image: isTwilightChallenge || isFeatureUnlocked('mental_drill', totalGens, ascCount),
          upgradesTab: isNextGen || isTwilightChallenge,
          autoFeature: isNextGen || isTwilightChallenge || persistBt.smart_auto_all,
          reincarnateTab: isNextGen || isTwilightChallenge
        },
        autoActions: initialAutoActions,
        maxAutoSlots: initialMaxAuto,

        log: [
          {
            id: Date.now(),
            stamp: `${startAge}歳4月`,
            text: introMsg,
            type: 'story'
          }
        ]
      };
    },
    []
  );

  // --- セーブデータ復元＆アップデート時チュートリアル判定 ---
  const [initialBootInfo] = useState(() => {
    try {
      const v012Raw = localStorage.getItem(SAVE_KEY);
      if (v012Raw) {
        const parsed = JSON.parse(v012Raw);
        if (parsed && parsed.stats && typeof parsed.stats.tec === 'number') {
          const seenVer = parsed.tutorialSeenVersion || 0;
          return {
            loaded: parsed,
            isNewUser: false,
            showUpdateTutorial: seenVer !== CURRENT_TUTORIAL_VERSION
          };
        }
      }
      for (const k of LEGACY_SAVE_KEYS) {
        const legacyRaw = localStorage.getItem(k);
        if (legacyRaw) {
          const parsed = JSON.parse(legacyRaw);
          if (parsed && parsed.stats && typeof parsed.stats.tec === 'number') {
            return {
              loaded: parsed,
              isNewUser: false,
              showUpdateTutorial: true
            };
          }
        }
      }
    } catch (e) {
      // ignore
    }
    return { loaded: null, isNewUser: true, showUpdateTutorial: false };
  });

  const [gameState, setGameState] = useState(() => {
    const parsed = initialBootInfo.loaded;
    if (parsed) {
      // v0.8: 体格の固定を入れる前から15周目以上、または2種類以上の体格ゲノムを育てているセーブは、
      // 体格を選び直せる状態から始める（Gemini 第7回答 §3-4「既存セーブ互換」）
      const bodyDnaCount = Object.values(BODY_GENOME_OF).filter((id) => (parsed.genomes?.[id] || 0) > 0).length;
      if (
        !(parsed.legacyUpgrades?.height_control >= 1) &&
        ((parsed.totalGenerations || parsed.generation || 1) >= 15 || bodyDnaCount >= 2)
      ) {
        parsed.legacyUpgrades = { ...(parsed.legacyUpgrades || {}), height_control: 1 };
      }
      // v0.8: 神話ゲノムの最大Lvを10→5にした（1Lvあたりの効果は2倍）。それ以上のLvは5に揃える
      if (parsed.genomes) {
        const g2 = { ...parsed.genomes };
        for (const id of Object.keys(g2)) {
          if (id.startsWith('myth_') && g2[id] > 5) g2[id] = 5;
        }
        parsed.genomes = g2;
      }
      const base = createInitialState(
        parsed.generation || 1,
        parsed.legacyPoints || 0,
        parsed.legacyUpgrades || {},
        parsed.hallOfFame || [],
        parsed.achievements || [],
        {
          playerName: parsed.playerName || '蒼井 翼',
          bodyType: parsed.bodyType || 'balanced',
          position: parsed.position || 'CF',
          hometown: parsed.hometown || null
        },
        parsed.genomes || {},
        parsed.fusedGenomes || [],
        parsed.archivedGenomes || [],
        parsed.secretGenomes || [],
        {
          totalCareerGoals: parsed.totalCareerGoals || 0,
          totalCareerAssists: parsed.totalCareerAssists || 0,
          careerWins: parsed.careerWins || 0,
          careerTotalMatches: parsed.careerTotalMatches || 0,
          careerDefMatches: parsed.careerDefMatches || 0,
          careerVeteranMonths: parsed.careerVeteranMonths || 0,
          careerDrillCounts: parsed.careerDrillCounts || {},
          careerPosMatches: parsed.careerPosMatches || {},
          careerBodyWins: parsed.careerBodyWins || {},
          careerPathWins: parsed.careerPathWins || {},
          careerPathMatches: parsed.careerPathMatches || {},
          careerUnderdogCups: parsed.careerUnderdogCups || 0,
          careerUniPoints: parsed.careerUniPoints || 0,
          careerTotalAffection: parsed.careerTotalAffection || 0,
          careerFamilyEvents: parsed.careerFamilyEvents || 0,
          careerHobbyTotalLv: parsed.careerHobbyTotalLv || 0,
          careerCoachLessons: parsed.careerCoachLessons || 0,
          careerTeamDinners: parsed.careerTeamDinners || 0,
          careerRivalWins: parsed.careerRivalWins || 0,
          careerMediaCount: parsed.careerMediaCount || 0,
          careerEuroCcWins: parsed.careerEuroCcWins || 0,
          careerWorldWins: parsed.careerWorldWins || 0,
          careerProtegeExp: parsed.careerProtegeExp || 0,
          careerCleanSheets: parsed.careerCleanSheets || 0,
          careerSchoolTours: parsed.careerSchoolTours || 0,
          careerSonWins: parsed.careerSonWins || 0,
          careerDaughterWins: parsed.careerDaughterWins || 0
        },
        parsed.upgrades || null,
        {
          ascensionCount: parsed.ascensionCount || 0,
          ascensionPoints: parsed.ascensionPoints || 0,
          ascensionUpgrades: parsed.ascensionUpgrades || {},
          totalGenerations: parsed.totalGenerations || parsed.generation || 1,
          completedTrials: parsed.completedTrials || []
        },
        parsed.unlockedCharms || [],
        parsed.equippedCharms || [],
        {
          posEventsDone: parsed.posEventsDone || [],
          posEventCaps: parsed.posEventCaps || { tec: 0, phy: 0, iq: 0, sht: 0 },
          rivalPerksUnlocked: parsed.rivalPerksUnlocked || [],
          rivalPerkCaps: parsed.rivalPerkCaps || { tec: 0, phy: 0, iq: 0, sht: 0 },
          localClubLv: parsed.localClubLv || 1,
          localClubMemoryLv: parsed.localClubMemoryLv || 1,
          clubMates: parsed.clubMates || { mate_gk: 1, mate_cb: 1, mate_cmf: 1, mate_wg: 1, mate_fw: 1 },
          clubFacilities: parsed.clubFacilities || { fac_turf: 0, fac_cafeteria: 0, fac_scout: 0, fac_stadium: 0 },
          rivalCoopUnlocked: Boolean(parsed.rivalCoopUnlocked),
          unlockedTraits: parsed.unlockedTraits || [],
          equippedTraits: parsed.equippedTraits || [],
          intlCupsWon: parsed.intlCupsWon || 0,
          protegeData: parsed.protege || { archetypeId: null, bondLv: 1 },
          protegeBonds: parsed.protegeBonds || {},
          partnerRecords: parsed.partnerRecords || {},
          tacticalMastery: parsed.tacticalMastery || { balanced: 0, gegenpress: 0, tikitaka: 0, catenaccio: 0 },
          euroMastery: parsed.euroMastery || { england: 0, spain: 0, italy: 0, france: 0 },
          retainedHobbies: parsed.hobbies || {},
          prophecyLv: parsed.prophecyLv || 0,
          stockLv: parsed.stockLv || 0,
          cryptoLv: parsed.cryptoLv || 0,
          manualBuyMax: parsed.manualBuyMax || {}
        },
        parsed.breakthroughs || {},
        parsed.mastery || {},
        parsed.unlockedEndings || [],
        parsed.completedChallenges || [],
        parsed.activeChallenge || null,
        parsed.tacticalStyle || 'balanced',
        parsed.qolToggles || { autoGearBuy: true, autoSocialRun: false, autoCareerPath: false, hideCompleted: false },
        parsed.preChallengeSnapshot || null
      );

      const autoArchived = [...new Set([...(parsed.archivedGenomes || [])])];
      for (const def of BASE_GENOME_DEF) {
        if (def.isPathGenome && (parsed.genomes?.[def.id] || 0) >= 5 && !autoArchived.includes(def.id)) {
          autoArchived.push(def.id);
        }
      }

      const merged = {
        ...base,
        ...parsed,
        archivedGenomes: autoArchived,
        tutorialSeenVersion: parsed.tutorialSeenVersion || 0,
        clubName: parsed.clubName || CATEGORIES[parsed.categoryId || 0]?.clubDefault || '蒼空FC',
        // v0.7.1 より前のセーブには枠が無い。いまのカテゴリの枠として扱う（名前の書き換え用）
        clubSlot: parsed.clubSlot || `cat${parsed.categoryId || 0}`,
        customClubNames: parsed.customClubNames || {},
        seenEuroIntros: Array.isArray(parsed.seenEuroIntros) ? parsed.seenEuroIntros : [],
        // 記録の無い古いセーブは null のまま（表示と次のタイムリープで推定値を使う）
        totalMentalAgeMonths: parsed.totalMentalAgeMonths ?? null,
        totalTimeLeaps: parsed.totalTimeLeaps ?? null,
        mentalAgeEstimated: Boolean(parsed.mentalAgeEstimated),
        lifeStartAge: parsed.lifeStartAge || 5,
        equippedTitle: parsed.equippedTitle || null,
        qolToggles: {
          autoGearBuy: parsed.qolToggles?.autoGearBuy !== undefined ? Boolean(parsed.qolToggles.autoGearBuy) : true,
          // 旧既定は ON だった。秘書を買っていないのに ON のまま保存されているセーブは、
          // 本人が選んだ設定ではないので一度だけ OFF に戻す（v0.5）。
          autoSocialRun: parsed.qolToggles?.socialRunMigratedV05
            ? parsed.qolToggles?.autoSocialRun === true
            : parsed.qolToggles?.autoSocialRun === true &&
              (parsed.legacyUpgrades?.auto_social_secretary || 0) >= 1,
          socialRunMigratedV05: true,
          autoCareerPath: Boolean(parsed.qolToggles?.autoCareerPath),
          autoPathMode: parsed.qolToggles?.autoPathMode || 'best',
          preferredPartner: parsed.qolToggles?.preferredPartner || null,
          preferredEuroCountry: parsed.qolToggles?.preferredEuroCountry || null,
          autoReincarnate: Boolean(parsed.qolToggles?.autoReincarnate),
          autoLeapOnChallengeClear: parsed.qolToggles?.autoLeapOnChallengeClear !== false,
          hideCompleted: Boolean(parsed.qolToggles?.hideCompleted)
        },
        life: {
          ...base.life,
          ...(parsed.life || {})
        },
        stats: { ...base.stats, ...parsed.stats },
        statCaps: computeIndividualStatCaps(
          parsed.generation || 1,
          parsed.legacyUpgrades || {},
          parsed.achievements || [],
          parsed.position || 'CF',
          parsed.bodyType || 'balanced',
          parsed.genomes || {},
          parsed.fusedGenomes || [],
          parsed.secretGenomes || [],
          parsed.ascensionUpgrades || {},
          parsed.endlessInvest || {},
          parsed.posEventCaps || { tec: 0, phy: 0, iq: 0, sht: 0 },
          parsed.rivalPerkCaps || { tec: 0, phy: 0, iq: 0, sht: 0 },
          parsed.completedTrials || [],
          parsed.ascensionCount || 0,
          parsed.unlockedEndings || [],
          parsed.completedChallenges || [],
          parsed.activeChallenge || null,
          parsed.protegeBonds || {},
          capAgeOf(parsed),
          parsed.activeChallengeLv || 1
        )
      };
      clampEquippedLists(merged);
      return merged;
    }
    return {
      ...createInitialState(),
      tutorialSeenVersion: 0
    };
  });

  // UI状態
  const [gameSpeed, setGameSpeed] = useState(readSavedSpeed);
  // useCallback の中（練習処理）から今の速度を読むため
  const gameSpeedRef = useRef(gameSpeed);
  gameSpeedRef.current = gameSpeed;
  const [isPaused, setIsPaused] = useState(readSavedPaused);
  const [devUnlocked] = useState(readDevUnlocked);
  const [bottomTab, setBottomTab] = useState('matches');
  const [investSubTab, setInvestSubTab] = useState('gear');
  const [genomeSubTab, setGenomeSubTab] = useState('active');
  const [leapSubTab, setLeapSubTab] = useState('crystal');
  // スマホ（幅768px未満）の画面（v1.0）。'practice' は選手シート＋練習、'panel' は bottomTab の中身を出す
  const [mobileView, setMobileView] = useState('practice');
  const [mobileLogOpen, setMobileLogOpen] = useState(false);
  const [tickerEntry, setTickerEntry] = useState(null);
  const tickerRef = useRef({ lockedUntil: 0, lastSeenId: null });
  // チュートリアルの吹き出しが出ている間は時間を止める（ゲームループから読む）
  const tutorialBlockRef = useRef(false);
  const [buyAmount, setBuyAmount] = useState(1);
  // [⚙ 方針・自動化] ドロワー。年代記は左カラムに常設したので、開閉はこちらに使う（v0.6）
  const [showPolicyDrawer, setShowPolicyDrawer] = useState(false);
  const [showHelp, setShowHelp] = useState(false);
  const [tutorialModalOpen, setTutorialModalOpen] = useState(() => initialBootInfo.showUpdateTutorial);
  const [saveTransferText, setSaveTransferText] = useState('');
  const [confirmHardReset, setConfirmHardReset] = useState(false);
  const [inspectorText, setInspectorText] = useState(
    '第1周目は無名の補欠候補からのスタート！まずは上の『コーン・ドリブル（技術）』で基礎を積み上げよう。'
  );
  const [toasts, setToasts] = useState([]);
  const [careerChoiceModal, setCareerChoiceModal] = useState(null);
  // 進路モーダルを「いったん閉じて状況を見る」状態（v0.7.2）。
  // 閉じても careerChoiceModal は残す → 時間は止まったまま。下の「進路を決める」ボタンで開き直す。
  const [careerModalHidden, setCareerModalHidden] = useState(false);
  const [truckEventModal, setTruckEventModal] = useState(null);
  const [showSeasonTable, setShowSeasonTable] = useState(false);
  const [confirmEndLife, setConfirmEndLife] = useState(false);
  // 名前の書き換え中の欄（'club' = いまの所属 / 'home' = 地元クラブ）と下書き
  const [renameTarget, setRenameTarget] = useState(null);
  const [renameDraft, setRenameDraft] = useState('');
  const [confirmAscend, setConfirmAscend] = useState(false);
  const [creatorModal, setCreatorModal] = useState(() => ({
    open: initialBootInfo.isNewUser,
    mode: 'new',
    ascensionAwarded: 0,
    playerName: '蒼井 翼',
    bodyType: 'balanced',
    position: 'CF',
    hometown: '',
    selectedChallenge: null
  }));

  const modalOpenedAtRef = useRef(0);

  // 未解放の速度が選択されていたら1xに戻す
  useEffect(() => {
    if (gameSpeed === 1.5 && (gameState.legacyUpgrades?.speed_2x || 0) < 1) setGameSpeed(1);
    if (gameSpeed === 2 && (gameState.legacyUpgrades?.speed_4x || 0) < 1) setGameSpeed(1);
    if (gameSpeed === 3 && (gameState.ascensionUpgrades?.speed_8x || 0) < 1) setGameSpeed(1);
    if (gameSpeed === TURBO_SPEED && !devUnlocked) setGameSpeed(1);
  }, [gameSpeed, devUnlocked, gameState.legacyUpgrades, gameState.ascensionUpgrades]);

  // 速度と一時停止を残す。リロードしても転生しても、選んだ設定のまま
  useEffect(() => {
    try {
      localStorage.setItem(SPEED_KEY, String(gameSpeed));
    } catch {
      // プライベートモードなどで書けなくても動作には影響しない
    }
  }, [gameSpeed]);

  useEffect(() => {
    try {
      localStorage.setItem(PAUSE_KEY, isPaused ? '1' : '0');
    } catch {
      // 同上
    }
  }, [isPaused]);

  // ゲームループが積んだモーダル要求を取り出して開く
  useEffect(() => {
    const pending = gameState.pendingModal;
    if (!pending) return;
    modalOpenedAtRef.current = Date.now();
    if (pending.type === 'career') {
      setCareerModalHidden(false);
      setCareerChoiceModal(pending.modal);
    } else if (pending.type === 'truck') {
      setTruckEventModal(pending.modal);
    }
  }, [gameState.pendingModal]);

  // オートセーブ
  // pendingModal も保存する。進路選択モーダルが開いたままタブを閉じても、
  // 次回ロード時に上の useEffect が拾って開き直す。保存しないと
  // triggeredEvents だけが立って進路選択が永久に失われる。
  useEffect(() => {
    try {
      // 最終プレイ時刻を一緒に残す。次に開いたときの経過分を進めるのに使う
      localStorage.setItem(
        SAVE_KEY,
        JSON.stringify({ ...gameState, saveVersion: SAVE_FORMAT_VERSION, lastPlayedAt: Date.now() })
      );
    } catch (e) {
      // ignore
    }
  }, [gameState]);

  // --- オフライン進行（タブを閉じていた間も時間を進める） ---
  //
  // 放置ゲームなので、開いていない間も選手は育っているべき。
  // 最終プレイ時刻からの経過を1ティック=1ヶ月に換算してまとめて進める。
  // 進路選択や引退に当たったらそこで止める（勝手に選ばせない）。
  // 経過時間ぶんの月をまとめて進める。起動時と、裏から戻ったとき（visibilitychange）の両方で使う
  const catchUpElapsed = useCallback(
    (elapsedMs) => {
      const tickMs = Math.max(125, Math.floor(1000 / gameSpeed));
      const ticks = Math.min(MAX_OFFLINE_MONTHS, Math.floor(elapsedMs / tickMs));
      if (ticks <= 0) return;

      setGameState((prev) => {
        if (prev.isRetired || prev.pendingModal || prev.pendingUnlocks || prev.pendingEnding) return prev;
        const cur = cloneStateForTick(prev);
        let advanced = 0;
        for (let i = 0; i < ticks; i++) {
          if (cur.isRetired) break;
          const requested = advanceOneMonth(cur, { suppressToast: true, compactLog: true });
          advanced += 1;
          if (requested) {
            cur.pendingModal = requested;
            break;
          }
        }
        cur.offlineReport = { months: advanced, elapsedMs, capped: ticks >= MAX_OFFLINE_MONTHS };
        return cur;
      });
    },
    // advanceOneMonth は useCallback で安定している。gameSpeed が変わったときだけ作り直す
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [gameSpeed]
  );

  const offlineDoneRef = useRef(false);
  useEffect(() => {
    if (offlineDoneRef.current) return;
    offlineDoneRef.current = true;

    const last = gameState.lastPlayedAt;
    if (!last || typeof last !== 'number') return;

    const elapsedMs = Date.now() - last;
    if (elapsedMs < 60000) return; // 1分未満は無視（リロードなど）
    catchUpElapsed(elapsedMs);
    // マウント時に一度だけ走らせる
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // --- 裏に回っている間（v1.0） ---
  //
  // スマホでは、ブラウザを裏に回すとタイマーが止まる（または極端に間引かれる）。
  // 以前はタブを閉じて開き直したときしか経過分を進めなかったので、
  // アプリを切り替えて戻ってくると、その間の時間が丸ごと消えていた。
  // 裏にいる間はゲームループを止め、戻ったときに経過時間ぶんをまとめて進める。
  // ループを止めておかないと、間引かれながら進んだ分と二重に数えることになる。
  const [isPageHidden, setIsPageHidden] = useState(() => typeof document !== 'undefined' && document.hidden);
  const hiddenAtRef = useRef(null);
  // 戻った瞬間の判定に、最新の一時停止・モーダルの状態を使う
  const catchUpBlockedRef = useRef(false);
  useEffect(() => {
    const onVisibility = () => {
      if (document.hidden) {
        hiddenAtRef.current = Date.now();
        setIsPageHidden(true);
        return;
      }
      setIsPageHidden(false);
      const since = hiddenAtRef.current;
      hiddenAtRef.current = null;
      if (!since || catchUpBlockedRef.current) return;
      const elapsedMs = Date.now() - since;
      if (elapsedMs < VISIBILITY_CATCHUP_MIN_MS) return;
      catchUpElapsed(elapsedMs);
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, [catchUpElapsed]);

  // オフライン進行の結果を知らせる
  useEffect(() => {
    const rep = gameState.offlineReport;
    if (!rep || rep.months <= 0) return;
    const hours = Math.floor(rep.elapsedMs / 3600000);
    const mins = Math.floor((rep.elapsedMs % 3600000) / 60000);
    const away = hours > 0 ? `${hours}時間${mins}分` : `${mins}分`;
    pushToast(
      '⏳ 離れている間も時間は進んだ',
      `${away}ぶん（ゲーム内 ${rep.months}ヶ月）進行${rep.capped ? '（上限まで）' : ''}`,
      'sky'
    );
    setGameState((prev) => ({ ...prev, offlineReport: null }));
    // pushToast はこの位置より後で定義されるため依存配列に置けない（TDZ になる）。
    // useCallback で安定しているので、コールバック内から参照するだけで足りる。
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gameState.offlineReport]);

  const closeTutorialModal = () => {
    setTutorialModalOpen(false);
    setGameState((prev) => ({
      ...prev,
      tutorialSeenVersion: CURRENT_TUTORIAL_VERSION
    }));
  };

  // スマホでは画面が狭く、トーストが重なると下の練習ボタンが押せなくなる → 1枚だけ（v0.7.2）
  const pushToast = useCallback((title, desc, tone = 'sky') => {
    const id = Date.now() + Math.random();
    const maxToasts = isMobileViewport() ? 1 : 3;
    setToasts((prev) => [{ id, title, desc, tone }, ...prev].slice(0, maxToasts));
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3600);
  }, []);

  const addLogMsg = (s, text, type = 'info') => {
    s.log = [
      {
        id: Date.now() + Math.random(),
        stamp: `${s.age}歳${s.month}月`,
        text,
        type
      },
      ...(s.log || [])
    ].slice(0, 60);
  };

  // --- スマホの実況ティッカー（v1.0・Gemini 第9回答 §4-2） ---
  // 最新の1行だけを出す。昇格・降格・優勝・初体験・ストーリー（ログの種類 levelup / story）は
  // 最低 TICKER_LOCK_MS のあいだ出し続け、そのあいだに来た普通のログでは上書きしない。
  useEffect(() => {
    const log = gameState.log || [];
    if (log.length === 0) return;
    const st = tickerRef.current;
    if (st.lastSeenId == null) {
      st.lastSeenId = log[0].id;
      setTickerEntry(log[0]);
      return;
    }
    const seenIdx = log.findIndex((e) => e.id === st.lastSeenId);
    const fresh = log.slice(0, seenIdx === -1 ? log.length : seenIdx);
    st.lastSeenId = log[0].id;
    if (fresh.length === 0) return;
    const now = Date.now();
    const important = fresh.find((e) => TICKER_IMPORTANT_TYPES.includes(e.type));
    if (important) {
      st.lockedUntil = now + TICKER_LOCK_MS;
      setTickerEntry(important);
      return;
    }
    if (now < st.lockedUntil) return;
    setTickerEntry(fresh[0]);
  }, [gameState.log]);

  // --- ZONEゲージ加算＆自動発動処理 ---
  const addZoneCharge = useCallback(
    (s, baseGain, suppressToast = false) => {
      if ((s.zoneFeverMonths || 0) > 0) return;
      const tStyle = TACTICAL_STYLES[s.tacticalStyle] || TACTICAL_STYLES.balanced;
      const syns = getActiveSynergies(s);
      const fanRank = getFanRankInfo(s.fans || 0);
      const urRank = getUnrivaledRank(s.age, getTotalRating(s), s.totalGenerations || s.generation);
      const edWorldMult = s.unlockedEndings?.includes('ed_world_myth') ? 1.2 : 1.0;
      const synMult =
        (syns.some((x) => x.id === 'syn_agile_trickster') ? 1.25 : 1.0) *
        (syns.some((x) => x.id === 'syn_gegen_beast') ? 1.35 : 1.0);
      const gain = baseGain * tStyle.zoneGainMult * synMult * fanRank.zoneMult * urRank.zoneMult * edWorldMult;
      s.zoneCharge = Math.min(100, Number(((s.zoneCharge || 0) + gain).toFixed(1)));

      if (s.zoneCharge >= 100) {
        s.zoneCharge = 0;
        s.zoneFeverMonths = 6;
        const msg = '🔥【ZONE FEVER 自動突入】極限集中状態に突入！6ヶ月間、全成長×2.2倍・戦力×1.3倍・年俸×1.6倍！';
        s.storyFlavor = msg;
        addLogMsg(s, msg, 'levelup');
        if (!suppressToast) {
          pushToast('🔥 ZONE FEVER 自動突入！', '6ヶ月間、成長速度2.2倍＆試合戦力1.3倍！', 'amber');
        }
      }
    },
    [pushToast]
  );

  // --- 獲得継承結晶の算出（100周目バランスへ調整） ---
  const calculateLegacyGain = useCallback((s) => {
    // 継承結晶は「その人生でどこまで到達したか」の対価にする。
    //
    // 以前は勝利数・ゴール数・年齢に比例していたため、
    //   ・長く現役を続けるほど得（48〜63歳まで引っ張るのが最適解になっていた）
    //   ・一方で中身の薄い周回を高速で回すのも得
    // という、両極だけが得で中間が損な形になっていた（docs/BALANCE_LOG.md ⑩）。
    //
    // 到達度だけで決めれば、30歳以降は伸びないので粘る意味がなくなり、
    // 「伸びなくなったら畳んで次へ」という早期引退のインセンティブが働く。
    const peak = Math.max(s.peakRatingReached || 0, getTotalRating(s));
    const catFactor = Math.pow(s.categoryId + 1, 1.6);
    const peakFactor = Math.pow(peak, 0.55);
    // 試合内容はごく小さい係数で残す（まったく無視すると無得点でも同額になる）
    const matchFactor = Math.pow((s.goals || 0) + (s.assists || 0) * 0.6, 0.45) * 1.2;

    const g = s.genomes || {};
    const syns = getActiveSynergies(s);
    const fanRank = getFanRankInfo(s.fans || 0);
    const worldChampMult = 1 + (g.world_champ_dna || 0) * 0.05;
    const compassMult = s.breakthroughs?.reincarnate_compass ? 1.25 : 1.0;
    const charmMult = s.equippedCharms?.includes('charm_champion') ? 1.15 : 1.0;
    const secretMult = s.secretGenomes?.includes('secret_time_master') ? 1.2 : 1.0;
    const fusedRevMult = s.fusedGenomes?.includes('fused_revolution') ? 1.16 : 1.0;
    const fusedRivalMult = s.fusedGenomes?.includes('fused_eternal_rival') ? 1.12 : 1.0;
    const divineFurnaceMult = 1 + (s.ascensionUpgrades?.divine_crystal_harvest || 0) * 0.28;
    const trialMult = s.completedTrials?.includes('trial_euro_beast') ? 1.15 : 1.0;
    const synHomeMult = syns.some((x) => x.id === 'syn_hometown_hero') ? 1.2 : 1.0;
    const edWorldMult = s.unlockedEndings?.includes('ed_world_myth') ? 1.25 : 1.0;
    const ch3Mult = s.completedChallenges?.includes('ch_lone_wolf') ? 1.4 : 1.0;
    const ch8Mult = (s.completedChallenges?.includes('ch_ascetic_god') ? 1.3 : 1.0) * chRewardMult(s, 'crystal');
    const intlCupMult = 1 + (s.intlCupsWon || 0) * 0.08;

    const totalMult =
      worldChampMult *
      compassMult *
      charmMult *
      secretMult *
      fusedRevMult *
      fusedRivalMult *
      divineFurnaceMult *
      trialMult *
      synHomeMult *
      edWorldMult *
      ch3Mult *
      ch8Mult *
      intlCupMult *
      fanRank.crystalMult;

    return Math.max(5, Math.floor((catFactor * 2.2 + peakFactor + matchFactor) * totalMult));
  }, []);

  // --- 上位転生時に獲得できる聖杯数の算出 ---
  const calculateAscensionGain = useCallback((s) => {
    const legLvSum = Object.values(s.legacyUpgrades || {}).reduce((a, b) => a + b, 0);
    // 旧式は (legLvSum - 40) / 14 で、解放条件を Lv28 へ下げた後は
    // 主要項が負になり、聖杯が5個しか出ていなかった（docs/BALANCE_LOG.md）。
    const catBonus = Math.max(0, (s.categoryId || 0) - 8) * 4;
    const genBonus = Math.floor((s.totalGenerations || s.generation || 1) / 2);

    // ここまでは「条件を満たした時点」で決まる値なので、
    // 条件を満たした瞬間に転生するのが常に最適になっていた。
    // 本人指摘（2026-11-23）:
    //   「2次転生は鍛えてからしてももらえる聖杯の数は変わらない？
    //     それだと放置してから転生したときのメリットが薄くなるな。
    //     転生条件は今のまま、その転生周回内で鍛えているポイントによって、
    //     少なくてもいいので聖杯もらえる数が増えるといい」
    //
    // その周回で実際に積んだもの（到達ピーク・試合数・得点関与）を足す。
    // 指数を小さくしてあるので、粘れば増えるが、粘りすぎても支配的にはならない。
    const peak = Math.max(s.peakRatingReached || 0, getTotalRating(s));
    const runPeak = Math.pow(Math.max(1, peak), 0.42);
    // v0.7 で年間の試合数が約6倍になったので、1試合あたりの係数を掛けてから数える
    const runMatches = Math.pow(Math.max(0, (s.matchesPlayed || 0) * MATCH_GAIN_SCALE), 0.4);
    const runGoals = Math.pow(Math.max(0, (s.goals || 0) + (s.assists || 0) * 0.6), 0.38);
    const runBonus = Math.floor(runPeak + runMatches + runGoals);

    return Math.max(3, Math.floor(legLvSum / 2) + catBonus + genBonus + runBonus);
  }, []);

  // --- ゲノム覚醒・進化・イベント・エンディング・試練チェック ---
  const checkGenomeAwakening = useCallback(
    (s, suppressToast = false) => {
      if (!s.genomes) s.genomes = {};
      if (!s.fusedGenomes) s.fusedGenomes = [];
      if (!s.archivedGenomes) s.archivedGenomes = [];
      if (!s.secretGenomes) s.secretGenomes = [];
      if (!s.posEventsDone) s.posEventsDone = [];
      if (!s.posEventCaps) s.posEventCaps = { tec: 0, phy: 0, iq: 0, sht: 0 };
      if (!s.completedTrials) s.completedTrials = [];
      if (!s.unlockedTraits) s.unlockedTraits = [];
      if (!s.unlockedEndings) s.unlockedEndings = [];

      // 1. ベースゲノム Lv計算
      // 進路ゲノムの上限は、上位転生を経ると大きく広がる。
      //
      // 本人の要望（2026-11-26）:
      //   「それぞれの進路のゲノム上限を第二転生したら10倍にする
      //     ＝育成ループのインセンティブ向上とか？」
      //
      // 第2段階で5倍、第3段階以降で10倍。
      // コンプしきった進路をもう一度育てる理由になる。
      const ascForGenome = s.ascensionCount || 0;
      const pathLvMult = ascForGenome >= 2 ? 10 : ascForGenome >= 1 ? 5 : 1;

      for (const def of BASE_GENOME_DEF) {
        const val = def.getStatVal(s);
        const effMaxLv = def.isPathGenome ? def.maxLv * pathLvMult : def.maxLv;
        const targetLv = Math.min(effMaxLv, genomeLvFromVal(def, val));
        const curLv = s.genomes[def.id] || 0;
        if (targetLv > curLv) {
          s.genomes[def.id] = targetLv;
          addZoneCharge(s, 14, suppressToast);
          if (def.isPathGenome && targetLv >= 5 && !s.archivedGenomes.includes(def.id)) {
            s.archivedGenomes.push(def.id);
          }
          addLogMsg(s, `🧬【遺伝子覚醒】「${def.name}」Lv.${targetLv} に進化！（${def.effectDesc(targetLv)}）`, 'levelup');
          if (!suppressToast) {
            pushToast(`🧬 ${def.name} Lv.${targetLv}`, def.effectDesc(targetLv), 'amber');
          }
        }
      }

      // 2. 融合ゲノム（ベース2種がLv.5以上で自動合体＆親遺伝子はアーカイブ）
      for (const fDef of FUSED_GENOME_DEF) {
        if (s.fusedGenomes.includes(fDef.id)) continue;
        const ready = fDef.parents.every((pid) => (s.genomes[pid] || 0) >= 5);
        if (ready) {
          s.fusedGenomes.push(fDef.id);
          for (const pid of fDef.parents) {
            if (!s.archivedGenomes.includes(pid)) {
              s.archivedGenomes.push(pid);
            }
          }
          addZoneCharge(s, 30, suppressToast);
          addLogMsg(
            s,
            `🌌【ゲノム融合進化】「${fDef.name}」誕生！（${fDef.effectDesc} / 素材遺伝子はアーカイブへ収納）`,
            'levelup'
          );
          if (!suppressToast) {
            pushToast(`🌌 融合進化！${fDef.name}`, fDef.effectDesc, 'purple');
          }
        }
      }

      // 3. 隠しゲノム判定
      const unlockSecret = (secId) => {
        if (s.secretGenomes.includes(secId)) return;
        const def = SECRET_GENOME_DEF.find((d) => d.id === secId);
        if (!def) return;
        s.secretGenomes.push(secId);
        addZoneCharge(s, 25, suppressToast);
        addLogMsg(s, `🔮【隠し遺伝子発現】「${def.name}」が覚醒！（${def.effectDesc}）`, 'levelup');
        if (!suppressToast) {
          pushToast(`🔮 隠し遺伝子発現！${def.name}`, def.effectDesc, 'rose');
        }
      };

      if ((s.secretSmallDefWins || 0) >= 15) unlockSecret('secret_small_giant');
      if ((s.secretGiantAtkContrib || 0) >= 25) unlockSecret('secret_sky_tower');
      if ((s.secretVeteranWins || 0) >= 15) unlockSecret('secret_veteran_iron');
      if ((s.totalGenerations || s.generation || 1) >= 8) unlockSecret('secret_time_master');

      // 4. ポジション別固有マイルストーンイベント
      const pm = s.careerPosMatches || {};
      for (const ev of POS_MILESTONE_EVENTS) {
        if (s.posEventsDone.includes(ev.id)) continue;
        if ((pm[ev.pos] || 0) >= ev.req) {
          s.posEventsDone.push(ev.id);
          s.posEventCaps[ev.capKey] = (s.posEventCaps[ev.capKey] || 0) + ev.capAdd;
          addLogMsg(s, `✨【POS極意】「${ev.title}」達成！（${ev.rewardText}）`, 'levelup');
          if (!suppressToast) {
            pushToast(`✨ ${ev.title}`, ev.rewardText, 'sky');
          }
        }
      }

      // 5. ハイブリッド特性習得（各POS 50試合到達）
      for (const tr of POSITION_TRAITS_DEF) {
        if (s.unlockedTraits.includes(tr.id)) continue;
        if ((pm[tr.pos] || 0) >= tr.reqMatches) {
          s.unlockedTraits.push(tr.id);
          addLogMsg(s, `🎭【ハイブリッド特性習得】「${tr.name}」を永続習得！（${tr.effect}）`, 'levelup');
          if (!suppressToast) {
            pushToast(`🎭 特性習得！${tr.name}`, tr.effect, 'emerald');
          }
        }
      }

      // 6. マルチエンディング達成チェック
      for (const ed of ENDINGS_DEF) {
        if (s.unlockedEndings.includes(ed.id)) continue;
        if (ed.check(s)) {
          s.unlockedEndings.push(ed.id);
          addLogMsg(s, `📖【人生エンディング達成】${ed.code}「${ed.name}」解放！（${ed.rewardText}）`, 'levelup');
          // エンディングは本文を読ませる。300字ある文章を
          // ステータス欄の2行に押し込んでも誰も読まない。
          const writer = ENDING_FLAVOR[ed.id];
          if (writer && !s.pendingEnding) {
            try {
              s.pendingEnding = {
                id: ed.id,
                code: `📖 ${ed.code}`,
                name: `「${ed.name}」`,
                sub: '人生のエンディングを一つ見届けた',
                reward: ed.rewardText,
                text: writer(s)
              };
            } catch {
              s.pendingEnding = null;
            }
          }
          if (!suppressToast) {
            pushToast(`📖 ${ed.code}: ${ed.name}`, ed.rewardText, 'amber');
          }
        }
      }

      // 7. 神域エンドコンテンツ試練チェック
      for (const tr of ENDGAME_TRIALS_DEF) {
        if (s.completedTrials.includes(tr.id)) continue;
        if (tr.check(s)) {
          s.completedTrials.push(tr.id);
          addLogMsg(s, `🏆【神域試練達成】「${tr.name}」を制覇！（${tr.rewardText}）`, 'levelup');
          if (!suppressToast) {
            pushToast(`🏆 ${tr.name}`, tr.rewardText, 'amber');
          }
        }
      }

      clampEquippedLists(s);

      s.statCaps = computeIndividualStatCaps(
        s.generation,
        s.legacyUpgrades,
        s.achievements,
        s.position,
        s.bodyType,
        s.genomes,
        s.fusedGenomes,
        s.secretGenomes,
        s.ascensionUpgrades,
        s.endlessInvest,
        s.posEventCaps,
        s.rivalPerkCaps,
        s.completedTrials,
        s.ascensionCount || 0,
        s.unlockedEndings,
        s.completedChallenges,
        s.activeChallenge,
        s.protegeBonds,
        capAgeOf(s),
        s.activeChallengeLv || 1
      );
    },
    [pushToast, addZoneCharge]
  );

  // --- 内部練習1回処理（神懸かりの閃きクリティカル搭載） ---
  const executeDrillInternal = useCallback(
    (s, drillId, suppressToast = false) => {
      const drill = DRILLS_DEF.find((d) => d.id === drillId);
      if (!drill) return false;
      if (s.activeChallenge === 'ch_pure_body' && (drillId === 'tactics_video' || drillId === 'mental_image')) {
        return false;
      }

      const { effStam, effMent, reps } = getDrillEffectiveStats(s, drill);
      // 計測用の通算カウンタ（v0.7）。集中力モデルの総枠を、v0.5 の実行回数から引くために数える。
      // 計算には使わない。src/measure/economy.measure.jsx が読む。
      if (s.stamina < effStam || s.mental < effMent) {
        s.drillBlockedCount = (s.drillBlockedCount || 0) + 1;
        return false;
      }
      s.drillRunCount = (s.drillRunCount || 0) + 1;

      s.stamina = Number((s.stamina - effStam).toFixed(2));
      s.mental = Number((s.mental - effMent).toFixed(2));

      const isGearBanned = chBans(s, 'gear');
      const u = isGearBanned ? {} : s.upgrades || {};
      const g = s.genomes || {};
      const critChance = Math.min(
        0.3,
        0.025 +
          (u.tactics_note || 0) * 0.004 +
          (g.dribbler_dna || 0) * 0.006 +
          (g.myth_grind_dna || 0) * 0.008 +
          (g.league_brazil_dna || 0) * 0.005 +
          (s.endlessInvest?.endless_ai || 0) * 0.003
      );
      const isCrit = nextRandom(s) < critChance;
      const critMult = isCrit ? 7.0 : 1.0;

      const memLv = s.legacyUpgrades?.growth_memory || 0;
      const stage = getCareerStageInfo(s.age, s.maxRetireAge);
      const hb = s.hobbies || {};
      const fused = s.fusedGenomes || [];
      const secret = s.secretGenomes || [];
      const syns = getActiveSynergies(s);
      const traits = s.equippedTraits || [];
      const pObj = s.life?.married ? PARTNER_TYPES[s.life.partnerType] : null;
      const isSoloCarry = chBans(s, 'club');
      const turfLv = isSoloCarry ? 0 : s.clubFacilities?.fac_turf || 0;
      const protegeObj = s.protege?.archetypeId ? PROTEGE_ARCHETYPES[s.protege.archetypeId] : null;
      const protegeBondLv = s.protege?.bondLv || 0;
      const cosmicProtegeMult = 1 + (s.ascensionUpgrades?.cosmic_protege_sync || 0) * 0.22;

      const rawMult =
        (1 + memLv * 0.11) *
        (1 + (s.ascensionUpgrades?.divine_growth_overdrive || 0) * 0.25) *
        cosmicProtegeMult *
        (1 + (g.myth_ever_dna || 0) * 0.08) *
        (1 + (g.myth_grind_dna || 0) * 0.1) *
        (1 + (g.balanced_body_dna || 0) * 0.02) *
        (1 + (g.allrounder_dna || 0) * 0.015) *
        (1 + (g.romance_bond_dna || 0) * 0.02) *
        (1 + (g.hobby_master_dna || 0) * 0.015) *
        (1 + (g.world_champ_dna || 0) * 0.03) *
        (1 + (g.jr_abroad_dna || 0) * 0.035) *
        (1 + (g.world_acad_12_dna || 0) * 0.03) *
        (1 + (g.child_daughter_genius_dna || 0) * 0.03) *
        (1 + turfLv * 0.035) *
        (1 + (s.endlessInvest?.endless_ai || 0) * 0.025) *
        (pObj?.id === 'childhood' ? 1.05 : 1.0) *
        (s.age <= 20 ? 1 + Math.min(5, g.young_pro_dna || 0) * 0.05 : 1.0) *
        (fused.includes('fused_soulmate_hobby') ? 1.14 : 1.0) *
        (fused.includes('fused_complete_body') ? 1.15 : 1.0) *
        (secret.includes('secret_time_master') ? 1.12 : 1.0) *
        (s.equippedCharms?.includes('charm_rival') ? 1.06 : 1.0) *
        (s.equippedCharms?.includes('charm_champion') ? 1.1 : 1.0) *
        (s.rivalCoopUnlocked ? 1.08 : 1.0) *
        (s.completedTrials?.includes('trial_teen_j1') ? 1.2 : 1.0) *
        (s.completedTrials?.includes('trial_cosmic_council') ? 1.6 : 1.0) *
        (s.unlockedEndings?.includes('ed_j_legend') ? 1.12 : 1.0) *
        (s.unlockedEndings?.includes('ed_cosmic_god') ? 1.4 : 1.0) *
        (s.completedChallenges?.includes('ch_no_gear') ? 1.35 : 1.0) *
        chRewardMult(s, 'growth') *
        ((s.zoneFeverMonths || 0) > 0 ? 2.2 : 1.0) *
        stage.growthMult;

      // 要素を全部揃えたときの指数爆発を抑える（src/lib/softcap.js）。
      // UI予測側（getDrillEffectiveStats）と必ず同じ式にすること。
      const chGrowthPenalty =
        chPenalty(s, 'growth');
      const mult =
        softcap(rawMult, GROWTH_SOFTCAP.threshold, GROWTH_SOFTCAP.strength) *
        legacyHoardMult(s.legacyPoints) *
        chGrowthPenalty *
        // ソフトキャップの外で掛ける。UI予測側と同じ（v0.8）
        ascensionStageMult(s.ascensionCount || 0);

      const ch2BodyTecMult = s.completedChallenges?.includes('ch_pure_body') ? 1.2 : 1.0;

      const tecMult =
        (1 + (u.my_ball || 0) * 0.08) *
        (1 + (g.league_spain_dna || 0) * 0.03) *
        (1 + (g.league_portugal_dna || 0) * 0.05) *
        (1 + (g.league_brazil_dna || 0) * 0.04) *
        (1 + (g.dribbler_dna || 0) * 0.025) *
        (1 + (g.maestro_dna || 0) * 0.025) *
        (1 + (g.jr_elite_dna || 0) * 0.04) *
        (1 + (g.j_elite_dna || 0) * 0.035) *
        (1 + (g.brazil_ginga_dna || 0) * 0.04) *
        (1 + (g.spain_cantera_dna || 0) * 0.04) *
        (1 + (g.agile_body_dna || 0) * 0.03) *
        (protegeObj?.id === 'soma' ? 1 + protegeBondLv * 0.03 : 1.0) *
        (fused.includes('fused_fantasista') ? 1.16 : 1.0) *
        (fused.includes('fused_world_brain') ? 1.16 : 1.0) *
        (secret.includes('secret_small_giant') || secret.includes('secret_sky_tower') ? 1.12 : 1.0) *
        (traits.includes('trait_wg') ? 1.1 : 1.0) *
        (syns.some((x) => x.id === 'syn_agile_trickster') ? 1.22 : 1.0) *
        ch2BodyTecMult;

      const phyMult =
        (1 + (u.agility_gear || 0) * 0.08) *
        (1 + (g.regional_jhs_dna || 0) * 0.035) *
        (1 + (g.overseas_wild_dna || 0) * 0.035) *
        (1 + (g.jfl_hungry_dna || 0) * 0.035) *
        (1 + (g.tall_body_dna || 0) * 0.03) *
        (1 + (g.league_england_dna || 0) * 0.03) *
        (1 + (g.league_argentina_dna || 0) * 0.03) *
        (pObj?.id === 'athlete' ? 1.07 : 1.0) *
        (fused.includes('fused_titan') ? 1.16 : 1.0) *
        ch2BodyTecMult;

      const iqMult =
        (1 + (u.tactics_note || 0) * 0.08) *
        (1 + (hb.chess || 0) * 0.05) *
        (1 + (g.maestro_dna || 0) * 0.025) *
        (1 + (g.myth_creator_dna || 0) * 0.12) *
        (1 + (g.league_italy_dna || 0) * 0.03) *
        (1 + (g.league_dutch_dna || 0) * 0.05) *
        (1 + (g.university_iq_dna || 0) * 0.035) *
        (1 + (g.coach_mentor_dna || 0) * 0.03) *
        (1 + (g.j_elite_dna || 0) * 0.035) *
        (1 + (g.spain_cantera_dna || 0) * 0.04) *
        (protegeObj?.id === 'soma' ? 1 + protegeBondLv * 0.03 : 1.0) *
        (s.equippedCharms?.includes('charm_coach') ? 1.1 : 1.0) *
        (fused.includes('fused_fantasista') ? 1.16 : 1.0) *
        (fused.includes('fused_world_brain') ? 1.16 : 1.0);

      const shtMult =
        (1 + (u.custom_spikes || 0) * 0.08) *
        (1 + (g.striker_dna || 0) * 0.025) *
        (1 + (g.regional_jhs_dna || 0) * 0.035) *
        (1 + (g.overseas_wild_dna || 0) * 0.035) *
        (1 + (g.jfl_hungry_dna || 0) * 0.035) *
        (1 + (g.tall_body_dna || 0) * 0.03) *
        (fused.includes('fused_emperor') ? 1.16 : 1.0) *
        (fused.includes('fused_titan') ? 1.16 : 1.0);

      const additivePool = Math.min(2.5, (memLv * 0.06 + (s.totalGenerations || s.generation) * 0.025) * 0.5);
      const firstGenGrowthScale = s.generation === 1 && (s.ascensionCount || 0) === 0 ? 0.65 : 1.0;

      const prevMastery = s.mastery?.[drillId] || 0;
      const prevMLv = Math.floor(prevMastery / 30);
      const masteryBonus = getHabitMilestoneMult(prevMLv, s.completedChallenges || []);
      const baseUnit = (0.095 + additivePool * 0.12) * firstGenGrowthScale * mult * masteryBonus * reps * critMult;

      s.careerDrillCounts[drillId] = (s.careerDrillCounts[drillId] || 0) + reps;

      // 確信はどの練習でも積まれる。
      //
      // 本人の指摘（2026-12-03）:
      //   「戦術ポイントが5つの練習のうち1つで取得できるというのは
      //     ゲームデザイン上問題があるように思う」
      //
      // 確信は「同じ局面を何度も見てきたから分かっている」量なので、
      // 何を繰り返していようと積まれる。戦術映像が一番効くのは変えない
      // （そちらは下で別途 +2.0/rep される）。
      const DRILL_CONVICTION = {
        tech_drill: 0.55,
        phy_drill: 0.4,
        tactics_video: 0,
        shoot_drill: 0.5,
        mental_image: 0.7
      };
      const convictionGain = (DRILL_CONVICTION[drillId] ?? 0.4) * reps * (isCrit ? 2 : 1);
      if (convictionGain > 0) {
        s.tactics = Number((s.tactics + convictionGain).toFixed(1));
      }

      const statsBeforeCrit = isCrit ? { ...s.stats } : null;
      if (drillId === 'tech_drill') {
        applyStatGrowth(s, 'tec', baseUnit * tecMult);
      } else if (drillId === 'phy_drill') {
        applyStatGrowth(s, 'phy', baseUnit * phyMult);
        s.maxStamina = Number((s.maxStamina + 0.06 * reps * (isCrit ? 2 : 1)).toFixed(2));
      } else if (drillId === 'tactics_video') {
        applyStatGrowth(s, 'iq', baseUnit * iqMult);
        const tStyle = TACTICAL_STYLES[s.tacticalStyle] || TACTICAL_STYLES.balanced;
        const ptMult =
          (1 + (s.legacyUpgrades?.sharp_mind || 0) * 0.14) *
          (1 + (g.myth_mentor_dna || 0) * 0.1) *
          (1 + (g.league_spain_dna || 0) * 0.04) *
          (1 + (u.tactics_note || 0) * 0.1) *
          (1 + (hb.chess || 0) * 0.07) *
          (protegeObj?.id === 'soma' ? 1 + protegeBondLv * 0.06 : 1.0) *
          (s.equippedCharms?.includes('charm_coach') ? 1.28 : 1.0) *
          (fused.includes('fused_world_brain') ? 1.2 : 1.0) *
          (syns.some((x) => x.id === 'syn_total_orchestra') ? 1.3 : 1.0) *
          tStyle.ptGainMult;
        s.tactics = Number((s.tactics + 2.0 * reps * ptMult).toFixed(1));
        if (s.careerPath === 'uni_club') {
          s.careerUniPoints = (s.careerUniPoints || 0) + reps;
        }
      } else if (drillId === 'shoot_drill') {
        applyStatGrowth(s, 'sht', baseUnit * shtMult);
      } else if (drillId === 'mental_image') {
        // 2つの能力に分散するので、ひとつあたりは単一練習より小さい。
        // 旧 0.52 ずつ（計1.04）は単一練習（1.0）より効率がよく、
        // さらに精神上限も伸びるので一人勝ちしていた（本人指摘 2026-12-03）。
        applyStatGrowth(s, 'iq', baseUnit * 0.38 * iqMult);
        applyStatGrowth(s, 'sht', baseUnit * 0.38 * shtMult);
        s.maxMental = Number((s.maxMental + 0.06 * reps * (isCrit ? 2 : 1)).toFixed(2));
      }

      const coachStepBonus = (g.coach_mentor_dna || 0) >= 2 ? 1 : 0;
      const phoenixBonus = fused.includes('fused_phoenix') ? 1 : 0;
      const newMastery = prevMastery + (1 + coachStepBonus + phoenixBonus) * reps * (isCrit ? 3 : 1);
      s.mastery[drillId] = newMastery;

      const newMLv = Math.floor(newMastery / 30);
      if (newMLv > prevMLv && [5, 10, 20, 35, 50].includes(newMLv)) {
        const mLabel = newMLv >= 50 ? '×2.6' : newMLv >= 35 ? '×2.0' : newMLv >= 20 ? '×1.6' : newMLv >= 10 ? '×1.3' : '×1.12';
        addLogMsg(s, `📈【習慣マイルストーン】「${drill.cat}練習」熟練Lv.${newMLv}到達！成長倍率 ${mLabel} に跳躍！`, 'levelup');
        if (!suppressToast) {
          pushToast(`📈 習慣熟練Lv.${newMLv}到達！`, `${drill.cat}練習の効率が ${mLabel} に跳躍！`, 'sky');
        }
      }

      if (isCrit) {
        // 1回で能力が数十〜数百跳ねるのに、トーストしか出ていなかった。
        // 倍速ではトーストも抑止されるので、何が起きたか分からないまま
        // 能力だけが跳んで見えていた（本人指摘 2026-12-04「一気にジャンプアップしたタイミングがありそうだった」）
        const STAT_LABEL = { tec: '技術', phy: '身体', iq: '戦術', sht: '決定力' };
        const grown = Object.keys(STAT_LABEL)
          .map((k) => [k, (s.stats[k] || 0) - (statsBeforeCrit?.[k] || 0)])
          .filter(([, d]) => d >= 0.05)
          .map(([k, d]) => `${STAT_LABEL[k]} +${formatNum(d, 1)}`)
          .join('・');
        addLogMsg(s, `⚡【神懸かりの閃き】${drill.cat}練習で成長7倍${grown ? `（${grown}）` : ''}`, 'levelup');
        // 閃きは頻繁に起きる。スマホとターボ速度ではログだけにする（v0.7.2）
        if (!suppressToast && !isMobileViewport() && gameSpeedRef.current < TURBO_SPEED) {
          const flavor = drill.getAgeFlavor(s.age, newMLv);
          pushToast(`⚡ 神懸かりの閃き！（成長7倍）`, `「${flavor.title}」で極意を掴み爆発成長！`, 'amber');
        }
      }

      if (s.tacticalStyle && TACTICAL_STYLES[s.tacticalStyle]) {
        s.tacticalMastery = {
          ...(s.tacticalMastery || {}),
          [s.tacticalStyle]: ((s.tacticalMastery || {})[s.tacticalStyle] || 0) + reps
        };
      }

      s.exp += drill.expGain * reps;
      if (s.exp >= s.maxExp) {
        s.exp -= s.maxExp;
        s.level += 1;
        s.maxExp = Math.floor(s.maxExp * 1.15 + 12);
        s.maxStamina += 1;
        s.maxMental += 1;
        const { effMaxStam, effMaxMent } = getEffectiveMaxResources(s);
        s.stamina = effMaxStam;
        s.mental = effMaxMent;
      }

      if (!s.unlocks.phy_drill && s.stats.tec >= 1.2) {
        s.unlocks.phy_drill = true;
        if (s.unlocks.autoFeature && !s.autoActions.includes('phy_drill') && s.autoActions.length < s.maxAutoSlots) {
          s.autoActions = [...s.autoActions, 'phy_drill'];
        }
        const msg = '【新練習解放】基礎ドリブルが身につき「身体トレーニング（走り込み・体幹）」が解放された！';
        s.storyFlavor = msg;
        addLogMsg(s, msg, 'levelup');
        if (!suppressToast) pushToast('🔓 新練習解放！', '「身体トレーニング」が解放されました！', 'emerald');
      }
      // v0.7: 1周目は技術 → 身体 → 決定 の3つだけ。
      // 戦術研究（3周目）・精神（4周目）・練習AUTO（2周目）・道具（2周目）は
      // 周回の解放で開く（createInitialState）。1周目の中では開かない。
      if (!s.unlocks.shoot_drill && s.stats.phy >= 1.5) {
        s.unlocks.shoot_drill = true;
        if (s.unlocks.autoFeature && !s.autoActions.includes('shoot_drill') && s.autoActions.length < s.maxAutoSlots) {
          s.autoActions = [...s.autoActions, 'shoot_drill'];
        }
        const msg = '【新練習解放】ゴールへの道筋が見え始め「決定トレーニング（シュート練習）」が解放された！';
        s.storyFlavor = msg;
        addLogMsg(s, msg, 'levelup');
        if (!suppressToast) pushToast('🔓 新練習解放！', '「決定トレーニング」が解放されました！', 'rose');
      }
      if ((s.legacyUpgrades?.auto_drill_switcher || 0) >= 1 && s.unlocks.autoFeature) {
        s.autoActions = computeOptimalAutoList(s);
      }

      const curRating = getTotalRating(s);
      if (curRating > (s.peakRatingReached || 0)) {
        s.peakRatingReached = curRating;
      }

      return true;
    },
    [pushToast]
  );

  // --- 公式戦シミュレーション（100周目バランス・スコア現実化・W杯・愛児共闘対応） ---
  // 1試合を計算して state に反映し、結果を返す。
  // v0.7 から、どの試合をいつやるか・勝点・カップの勝ち上がり・昇降格は
  // playMonthFixtures とシーズン末の判定（advanceOneMonth）が受け持つ。
  // fixture: { kind: 'league'|'cup'|'intl', oppCatId, label }
  const simulateAutoMatch = useCallback(
    (s, fixture = { kind: 'league' }, suppressToast = false) => {
      const cat = CATEGORIES[s.categoryId] || CATEGORIES[0];
      // 相手の基準。天皇杯で上のカテゴリと当たる、W杯で世界と当たる、など
      const oppCat = CATEGORIES[fixture.oppCatId ?? s.categoryId] || cat;
      const isCupMatch = fixture.kind === 'cup' || fixture.kind === 'intl';
      const isIntl = fixture.kind === 'intl';
      const matchLabel = fixture.label || '公式戦';
      // 1試合あたりの係数（src/data/seasonCalendar.js）。
      // 過密日程は v0.6 まで「試合が毎月になる」効果だった。試合数は日程で決まるようになったので、
      // 1試合から得るものを2倍にする形で同じ意味を残す。
      const isBtBannedHere = chBans(s, 'bt');
      const denseMult = !isBtBannedHere && s.breakthroughs?.dense_schedule ? 2 : 1;
      // 勝利給は年俸の1%（src/data/seasonCalendar.js matchBonus）。学生年代は0（月のお小遣いだけ。本人指示 2026-12-04）。
      // 過密日程の2倍・ZONEの1.6倍は勝利給に掛けない（v0.7.1）。掛けると勝利給が年俸と同じ額まで膨らんだ。
      // ZONEのお金1.6倍は月の年俸の側に掛ける。
      const gainScale = MATCH_GAIN_SCALE * denseMult;
      // 出場数・勝利数などの通算（ゲノムの条件）は、期待値が gainScale になるよう
      // この試合を「数えるか」を1回だけ抽選する。表示は整数のまま保てる。
      const counted = nextRandom(s) < gainScale;
      const posObj = POSITIONS[s.position] || POSITIONS.CF;
      const g = s.genomes || {};
      const fused = s.fusedGenomes || [];
      const secret = s.secretGenomes || [];
      const syns = getActiveSynergies(s);
      const traits = s.equippedTraits || [];
      const tStyle = TACTICAL_STYLES[s.tacticalStyle] || TACTICAL_STYLES.balanced;
      const isGearBanned = chBans(s, 'gear');
      const u = isGearBanned ? {} : s.upgrades || {};
      const hb = s.hobbies || {};
      const pObj = s.life?.married ? PARTNER_TYPES[s.life.partnerType] : null;
      const fanRank = getFanRankInfo(s.fans || 0);

      const streakOppScale = 1 + Math.min(0.65, (s.winStreak || 0) * 0.04);
      const rating = getTotalRating(s);

      const isSoloCarry = chBans(s, 'club');
      const mates = isSoloCarry ? {} : s.clubMates || {};
      const mateGk = mates.mate_gk || 1;
      const mateCb = mates.mate_cb || 1;
      const mateCmf = mates.mate_cmf || 1;
      const mateWg = mates.mate_wg || 1;
      const mateFw = mates.mate_fw || 1;
      const mateSum = mateGk + mateCb + mateCmf + mateWg + mateFw;
      const revMult = fused.includes('fused_revolution') ? 1.25 : 1.0;
      const trialClubMult = s.completedTrials?.includes('trial_local_god') ? 1.5 : 1.0;
      const ch6ClubMult = s.completedChallenges?.includes('ch_solo_carry') ? 1.65 : 1.0;
      const clubSupportBase = isSoloCarry
        ? 1.0
        : (1 + ((s.localClubLv || 1) - 1) * 0.04 + (mateSum - 5) * 0.008 + (g.local_club_dna || 0) * 0.04) *
          revMult *
          trialClubMult *
          ch6ClubMult *
          (s.equippedCharms?.includes('charm_club') ? 1.18 : 1.0);

      const mateDuoCombo =
        !isSoloCarry && mateGk >= 3 && mateCb >= 3 && mateCmf >= 3 && mateWg >= 3 && mateFw >= 3
          ? 1.15
          : !isSoloCarry && ((mateFw >= 3 && mateWg >= 3) || (mateGk >= 3 && mateCb >= 3))
            ? 1.07
            : 1.0;

      const tacLv = Math.floor(((s.tacticalMastery || {})[s.tacticalStyle] || 0) / 25);
      const tacMasteryBonus = 1 + tacLv * 0.015;
      const euroLv = s.categoryId >= 12 ? Math.floor(((s.euroMastery || {})[s.euroCountry] || 0) / 10) : 0;
      const euroCountryObj = s.categoryId >= 12 ? EURO_COUNTRIES[s.euroCountry] : null;
      // リーグごとの効果はデータ側（EURO_COUNTRIES[].effects）に持たせてある
      const euroEff = euroCountryObj?.effects || {};
      const euroBonus = (euroEff.power || 1.0) * (1 + euroLv * 0.02);

      const protegeObj = s.protege?.archetypeId ? PROTEGE_ARCHETYPES[s.protege.archetypeId] : null;
      const protegeBondLv = s.protege?.bondLv || 0;
      const cosmicProtegeMult = 1 + (s.ascensionUpgrades?.cosmic_protege_sync || 0) * 0.35;
      const protegeGlobalMult =
        protegeObj?.id === 'kanade' ? 1 + protegeBondLv * 0.025 * cosmicProtegeMult : 1.0;

      const childGlobalMult = s.life?.childActive ? 1.12 : 1.0;

      const rawGlobalPowerMult =
        (1 + (g.iron_will_dna || 0) * 0.02) *
        (1 + (g.allrounder_dna || 0) * 0.02) *
        (1 + (g.myth_winner_dna || 0) * 0.1) *
        (1 + (g.mono_master_dna || 0) * 0.04) *
        (1 + (g.league_turkey_dna || 0) * 0.03) *
        (1 + (g.total_player_dna || 0) * 0.015) *
        (1 + (g.family_guardian_dna || 0) * 0.025) *
        (1 + (g.euro_cc_dna || 0) * 0.03) *
        (1 + Math.min(5, g.underdog_hero_dna || 0) * 0.02) *
        (1 + Math.min(5, g.famous_youth_dna || 0) * 0.03) *
        (1 + Math.min(5, g.galaxy_cantera_15_dna || 0) * 0.03) *
        (1 + Math.min(5, g.euro_survival_dna || 0) * 0.03) *
        (1 + ((s.relations?.teamChem || 1) - 1) * 0.015) *
        (1 + (u.custom_spikes || 0) * 0.015) *
        (1 + (s.ascensionUpgrades?.divine_auto_overdrive || 0) * 0.1) *
        (1 + (s.ascensionUpgrades?.cosmic_genesis_engine || 0) * 0.22) *
        (1 + (s.endlessInvest?.endless_fund || 0) * 0.02) *
        (1 + (s.intlCupsWon || 0) * 0.05) *
        clubSupportBase *
        mateDuoCombo *
        tacMasteryBonus *
        euroBonus *
        protegeGlobalMult *
        childGlobalMult *
        fanRank.powerMult *
        (pObj?.id === 'athlete' ? 1.07 : 1.0) *
        (fused.includes('fused_fantasista') ? 1.05 : 1.0) *
        (fused.includes('fused_total_football') ? 1.09 : 1.0) *
        (fused.includes('fused_phoenix') ? 1.1 : 1.0) *
        (s.equippedCharms?.includes('charm_cup') ? 1.1 : 1.0) *
        (s.completedTrials?.includes('trial_genesis_god') ? 1.25 : 1.0) *
        (s.unlockedEndings?.includes('ed_parent_child') ? 1.15 : 1.0) *
        (s.unlockedEndings?.includes('ed_cosmic_god') ? 1.3 : 1.0) *
        (s.completedChallenges?.includes('ch_pure_body') ? 1.3 : 1.0) *
        (s.completedChallenges?.includes('ch_ascetic_god') ? 1.5 : 1.0) *
        chRewardMult(s, 'power') *
        (laplaceActive(s) ? 1.25 : 1.0) *
        (traits.includes('trait_cmf') ? 1.08 : 1.0) *
        (syns.some((x) => x.id === 'syn_total_orchestra') ? 1.15 : 1.0) *
        (syns.some((x) => x.id === 'syn_rival_eternal') ? 1.16 : 1.0) *
        ((s.zoneFeverMonths || 0) > 0 ? 1.3 : 1.0);

      // 30個以上の倍率を素直に掛けると指数で爆発する（src/lib/softcap.js）
      const chPowerPenalty =
        chPenalty(s, 'power');
      const globalPowerMult =
        softcap(rawGlobalPowerMult, POWER_SOFTCAP.threshold, POWER_SOFTCAP.strength) *
        legacyHoardMult(s.legacyPoints) *
        specializationMult(s.stats) *
        chPowerPenalty;

      // 格上が相手のときのボーナス。
      // 相手の強さ（oppPower）はこの下で決めるので、ここではカテゴリの基準値で見る。
      const isUnderdogMatch = oppCat.oppPower > rating;
      const underdogBoost =
        isUnderdogMatch
          ? 1 +
            (g.rival_crusher_dna || 0) * 0.035 +
            (g.league_england_dna || 0) * 0.03 +
            (g.league_argentina_dna || 0) * 0.06 +
            (euroEff.underdog || 0) +
            Math.min(5, g.grassroots_dna || 0) * 0.04 +
            (fused.includes('fused_eternal_rival') ? 0.18 : 0) +
            (s.equippedCharms?.includes('charm_rival') ? 0.12 : 0) +
            (traits.includes('trait_cb') ? 0.08 : 0) +
            (syns.some((x) => x.id === 'syn_rival_eternal') ? 0.22 : 0) +
            (syns.some((x) => x.id === 'syn_catenaccio_wall') ? 0.18 : 0)
          : 1.0;

      const shootPower =
        (s.stats.sht * 0.65 + s.stats.tec * 0.35) *
        tStyle.shootMult *
        (1 + (g.striker_dna || 0) * 0.025) *
        (1 + (g.myth_scorer_dna || 0) * 0.12) *
        (1 + (g.league_portugal_dna || 0) * 0.03) *
        (euroEff.shoot || 1.0) *
        (1 + (g.giant_body_dna || 0) * 0.03) *
        (1 + (g.child_son_prodigy_dna || 0) * 0.04) *
        (1 + (hb.golf || 0) * 0.04) *
        (1 + (mateFw - 1) * 0.025) *
        (protegeObj?.id === 'ren' ? 1 + protegeBondLv * 0.03 * cosmicProtegeMult : 1.0) *
        (fused.includes('fused_emperor') ? 1.18 : 1.0) *
        (fused.includes('fused_titan') ? 1.1 : 1.0) *
        (secret.includes('secret_sky_tower') ? 1.18 : 1.0) *
        (traits.includes('trait_cf') ? 1.14 : 1.0) *
        (traits.includes('trait_wg') ? 1.09 : 1.0) *
        (syns.some((x) => x.id === 'syn_giant_aerial') ? 1.16 : 1.0) *
        (syns.some((x) => x.id === 'syn_gegen_beast') ? 1.18 : 1.0) *
        globalPowerMult *
        underdogBoost;

      // 子どもの試合では、体の差より「知っていること」の差が出る。
      // 5歳で20歳に腕相撲で勝つことはないが、どこに立てばいいかは分かっている。
      // 上位転生を経ているほど、その差が大きくなる。
      const youthBrainEdge =
        s.age < 15 ? 1 + Math.min(2.5, (s.ascensionCount || 0) * 0.6) : 1.0;

      const midPower =
        (s.stats.tec * 0.5 + s.stats.iq * 0.5) *
        youthBrainEdge *
        tStyle.midMult *
        (1 + (g.team_synergy_dna || 0) * 0.03) *
        (1 + (mateCmf - 1) * 0.025 + (mateWg - 1) * 0.02) *
        (secret.includes('secret_sky_tower') ? 1.18 : 1.0) *
        (traits.includes('trait_wg') ? 1.09 : 1.0) *
        (traits.includes('trait_omf') ? 1.14 : 1.0) *
        (traits.includes('trait_sb') ? 1.1 : 1.0) *
        globalPowerMult *
        underdogBoost;

      const defPower =
        (s.stats.phy * 0.65 + s.stats.iq * 0.35) *
        tStyle.defMult *
        (1 + (g.fortress_dna || 0) * 0.03) *
        (1 + (g.myth_ironwall_dna || 0) * 0.14) *
        (1 + (g.league_italy_dna || 0) * 0.035) *
        (1 + (g.team_synergy_dna || 0) * 0.03) *
        (1 + (mateGk - 1) * 0.028 + (mateCb - 1) * 0.025) *
        (protegeObj?.id === 'raizo' ? 1 + protegeBondLv * 0.04 * cosmicProtegeMult : 1.0) *
        (euroEff.def || 1.0) *
        (fused.includes('fused_aegis') ? 1.18 : 1.0) *
        (secret.includes('secret_small_giant') ? 1.24 : 1.0) *
        (traits.includes('trait_sb') ? 1.1 : 1.0) *
        (traits.includes('trait_cb') ? 1.16 : 1.0) *
        (traits.includes('trait_gk') ? 1.18 : 1.0) *
        (syns.some((x) => x.id === 'syn_giant_aerial') ? 1.16 : 1.0) *
        (syns.some((x) => x.id === 'syn_catenaccio_wall') ? 1.28 : 1.0) *
        globalPowerMult *
        underdogBoost;

      // 序盤の周回は「才能がない」状態。何周かしないと戦えるようにならない。
      //
      // 本人の指摘（2026-11-26）:
      //   「1週目から勝ったりゴールしたり活躍しすぎ。もっと激よわなんもできない選手だった
      //     悔しさを2週目以降で晴らす構成。2週とか3週程度では全く才能が無いので
      //     まだまだダメ選手って感じにしたい。2週目で勝ち越すような戦績ではダメ」
      //
      // 何周かしたくらいでは、まだ戦えない。
      // 1周目 0.22 から始めて、9周目でようやく素に戻る。
      // 上位転生を経ていれば、この縛りは外れる（もう別次元の存在なので）。
      const earlyGenScale = (s.ascensionCount || 0) >= 1 ? 1.0 : earlyGenPowerOf(s.generation || 1);
      // 周回係数を掛ける前の出力。相手の追随はこちらを基準にする。
      // 係数込みの値を基準にすると、相手も同じだけ弱くなって戦力比が変わらず、
      // 序盤の「勝てない」が消える（実測で5周目の勝率が59%になっていた）。
      const rawMyPower =
        (shootPower * posObj.matchWeight.shoot +
          midPower * posObj.matchWeight.mid +
          defPower * posObj.matchWeight.def) *
        4.0;
      const myTeamPower = rawMyPower * earlyGenScale;

      // 相手の強さ。
      //
      // カテゴリ固有の値を下限に、こちらの出力の一定割合までは必ずついてくる。
      // 0.74 なら戦力比は最大 1.35 までしか開かない＝勝ち越せるが圧勝はしない。
      // 上位転生を経ていれば 0.45 まで緩み、桁違いの無双ができるようになる。
      //
      // 旧式は rating（能力値の合計）の 0.62倍だった。
      // 倍率が相手に反映されないので、実測で 250試合248勝になっていた。
      // 上位転生前の追随の割合は周回で変わる（preAscOppChaseOf）。30周目以降は 0.74
      const OPP_CHASE = (s.ascensionCount || 0) >= 1 ? 0.45 : preAscOppChaseOf(s.generation || 1);
      // 総合力の下限にも周回係数を掛ける。掛けないと係数が小さい周回でこちらが勝てる上限を割り込む
      const ratingOpp = rating * 0.5 * earlyGenScale;
      const dynamicFloor = Math.max(oppCat.oppPower, rawMyPower * OPP_CHASE, ratingOpp);
      // CH14 ベンチスタート / CH15 逆風（v0.8）。
      // ベンチの試合は途中出場ぶんしか効かないので、相手を相対的に重くして表す
      const chMatchDef = activeChDefOf(s);
      const benched = Boolean(chMatchDef?.benchRate) && nextRandom(s) < chMatchDef.benchRate;
      const oppPower =
        dynamicFloor *
        streakOppScale *
        (isCupMatch ? 1.15 : 1.0) *
        (chMatchDef?.oppMult || 1.0) *
        (benched ? 1.8 : 1.0);

      const ratio = myTeamPower / Math.max(1, oppPower);

      let myXg =
        ratio <= 1.0
          ? 1.1 * Math.pow(Math.max(0.1, ratio), 1.25)
          : 1.1 + 2.2 * Math.tanh((ratio - 1.0) * 0.7) + 0.4 * Math.log1p(ratio - 1.0);
      if (traits.includes('trait_cf')) myXg *= 1.12;
      if (syns.some((x) => x.id === 'syn_giant_aerial')) myXg *= 1.1;
      myXg = Math.min(laplaceActive(s) ? 6.5 : 5.2, Math.max(0.15, myXg));

      let oppXg = 1.2 / Math.pow(Math.max(0.35, ratio), 1.12);
      if (traits.includes('trait_gk')) oppXg *= 0.85;
      oppXg = Math.min(4.6, Math.max(0.08, oppXg));

      // 殿堂・統計タブの「倍率の内訳」用（v0.6）。値を並べるだけで、計算には使わない
      s.lastPowerBreakdown = {
        raw: rawGlobalPowerMult,
        softcapped: softcap(rawGlobalPowerMult, POWER_SOFTCAP.threshold, POWER_SOFTCAP.strength),
        hoard: legacyHoardMult(s.legacyPoints),
        spec: specializationMult(s.stats),
        chPenalty: chPowerPenalty,
        global: globalPowerMult,
        youthBrainEdge,
        underdogBoost,
        rawMyPower,
        earlyGenScale,
        myTeamPower,
        oppChase: Math.round(OPP_CHASE * 1000) / 1000,
        catOpp: oppCat.oppPower,
        chaseOpp: rawMyPower * OPP_CHASE,
        ratingOpp,
        streakOppScale,
        isCupMatch,
        oppPower,
        ratio,
        myXg,
        oppXg,
        stamp: `${s.age}歳${s.month}月`
      };

      const sampleGoals = (lam) => {
        const L = Math.exp(-lam);
        let k = 0;
        let p = 1.0;
        while (k < 7) {
          k += 1;
          p *= nextRandom(s);
          if (p <= L) break;
        }
        return Math.min(6, k - 1);
      };

      const myGoals = chMatchDef?.worstRoll ? Math.min(sampleGoals(myXg), sampleGoals(myXg)) : sampleGoals(myXg);
      const oppGoals = sampleGoals(oppXg);
      const isWin = myGoals > oppGoals;
      const isDraw = myGoals === oppGoals;

      s.matchesPlayed += 1;
      if (counted) s.careerTotalMatches = (s.careerTotalMatches || 0) + 1;

      // 試合に出ること自体が戦術眼の経験になる。
      // 確信の供給が練習とスクール巡業に偏っていて、
      // 巡業を回さないと道具も施設も買えない状態になっていたため。
      // 既視感ボーナス（v0.7.1・Gemini 第5回答 §3-5）: 同じ進路を何度も歩いた分だけ、どうすればいいかが分かる
      const matchTacticsGain =
        (1.8 + s.categoryId * 1.4) * (isWin ? 1.6 : isDraw ? 1.2 : 1.0) * gainScale * dejaVuMult(s);
      s.tactics = Number((s.tactics + matchTacticsGain).toFixed(1));
      if (counted) s.careerPosMatches[s.position] = (s.careerPosMatches[s.position] || 0) + 1;

      if (counted && ['CB', 'GK', 'SB'].includes(s.position)) {
        s.careerDefMatches = (s.careerDefMatches || 0) + 1;
      }
      if (counted && s.careerPath === 'overseas_acad') {
        s.careerPathMatches.overseas_acad = (s.careerPathMatches.overseas_acad || 0) + 1;
      }
      if (counted && s.categoryId >= 12 && s.euroCountry) {
        s.euroMastery = {
          ...(s.euroMastery || {}),
          [s.euroCountry]: ((s.euroMastery || {})[s.euroCountry] || 0) + (isWin ? 2 : 1)
        };
      }

      // ポジションごとに取れる数字が違う。
      // 本人の指摘（2026-11-26）:
      //   「GKでもゴール数が増えていくのはおかしい。それぞれのポジションでスタッツは異なる。
      //     GKなのに点が取れる＝無双、とするのはいいが、
      //     宇宙規模の強さになった時でないとおかしい」
      //
      // 銀河系リーグ（cat15）以上、または上位転生を経た存在だけが、
      // ポジションを無視して点を取れる。
      const baseShare = posObj.statShare || { goal: 0.2, assist: 0.2 };
      // ポジションを無視して点を取れるのは、その試合で相手を圧倒しているときだけ。
      //   戦力比3倍以上  : 誰が前に出ても誰も困らない
      //   銀河系リーグ以上で1.8倍: 競技の形がもう違う
      // 数字の裏づけなしに「上位転生したからGKでも点が取れる」にはしない。
      const overwhelm = ratio >= 3.0 || (s.categoryId >= 15 && ratio >= 1.8);
      const cosmicShare = Math.min(1, (ratio - 1.5) * 0.25);
      const goalShare = overwhelm
        ? Math.max(baseShare.goal, 0.4 * cosmicShare)
        : baseShare.goal;
      const assistShare = overwhelm
        ? Math.max(baseShare.assist, 0.3 * cosmicShare)
        : baseShare.assist;
      let myG = 0;
      let myA = 0;
      for (let i = 0; i < myGoals; i++) {
        if (nextRandom(s) < goalShare) myG += 1;
        else if (nextRandom(s) < assistShare) myA += 1;
      }
      myG = Math.min(3, myG);
      myA = Math.min(2, myA);

      if (counted && s.bodyType === 'giant' && ['OMF', 'WG'].includes(s.position)) {
        s.secretGiantAtkContrib = (s.secretGiantAtkContrib || 0) + myG + myA;
      }

      if (counted && s.life?.childActive) {
        s.life.childRating = Number(((s.life.childRating || 18) + (isWin ? 1.4 : 0.5)).toFixed(1));
        if (isWin) {
          if (s.life.childGender === 'daughter') {
            s.careerDaughterWins = (s.careerDaughterWins || 0) + 1;
          } else {
            s.careerSonWins = (s.careerSonWins || 0) + 1;
          }
        }
      }

      s.goals += myG;
      s.assists += myA;
      s.totalCareerGoals = (s.totalCareerGoals || 0) + myG;
      s.totalCareerAssists = (s.totalCareerAssists || 0) + myA;

      // 無失点試合。守備の選手の年間成績として意味を持つ
      if (oppGoals === 0) {
        s.cleanSheets = (s.cleanSheets || 0) + 1;
        if (counted) s.careerCleanSheets = (s.careerCleanSheets || 0) + 1;
      }

      const isMom = isWin && (myG + myA >= 2 || (['CB', 'GK'].includes(s.position) && oppGoals === 0));
      if (isMom) s.momCount += 1;

      const feverMoneyMult = (s.zoneFeverMonths || 0) > 0 ? 1.6 : 1.0;

      const fanMult =
        (1 + (u.school_clinic || 0) * 0.1) *
        (1 + (hb.supercar || 0) * 0.12) *
        (1 + (g.media_star_dna || 0) * 0.08) *
        (1 + (s.clubFacilities?.fac_scout || 0) * 0.08) *
        (protegeObj?.id === 'kanade' ? 1 + protegeBondLv * 0.06 : 1.0) *
        (euroEff.fans || 1.0) *
        (1 + (g.league_belgium_dna || 0) * 0.04) *
        (1 + (g.league_france_dna || 0) * 0.05) *
        (pObj?.id === 'announcer' ? 1.2 : 1.0) *
        getUnrivaledRank(s.age, rating, s.totalGenerations || s.generation).fanMult;

      if (isWin) {
        s.wins += 1;
        s.winStreak += 1;
        if (counted) {
          s.careerWins = (s.careerWins || 0) + 1;
          s.careerBodyWins[s.bodyType] = (s.careerBodyWins[s.bodyType] || 0) + 1;
          if (s.careerPath) {
            s.careerPathWins[s.careerPath] = (s.careerPathWins[s.careerPath] || 0) + 1;
          }
          if (s.careerPath === 'uni_club') {
            s.careerUniPoints = (s.careerUniPoints || 0) + 2;
          }
          if (s.categoryId >= 13) {
            s.careerEuroCcWins = (s.careerEuroCcWins || 0) + 1;
          }
          // 世界の舞台での勝利。旧W杯の段（cat14）が無くなったので、W杯の試合も数える
          if (s.categoryId >= 14 || isIntl) {
            s.careerWorldWins = (s.careerWorldWins || 0) + 1;
          }
          if (s.age >= 35) {
            s.secretVeteranWins = (s.secretVeteranWins || 0) + 1;
          }
          if (s.bodyType === 'agile' && ['GK', 'CB'].includes(s.position)) {
            s.secretSmallDefWins = (s.secretSmallDefWins || 0) + 1;
          }
        }

        addZoneCharge(s, (isIntl ? 45 : isCupMatch ? 24 : 11) * gainScale, suppressToast);

        // 大会の優勝（cupsWon・intlCupsWon）は、勝ち上がりを見ている playMonthFixtures が数える

        const momMult = isMom ? 1.45 : 1.0;
        const cupMult = isCupMatch ? 2.1 : 1.0;
        const rewardG = Math.round(matchBonus(s.contract, { result: 'W', isCup: isCupMatch }));
        const gainFans = Math.round(cat.fanGain * fanMult * momMult * cupMult * gainScale);

        s.money += rewardG;
        addSeasonBonus(s, rewardG);
        s.fans += gainFans;
        s.tactics = Number(
          (s.tactics + (isIntl ? 15 : isCupMatch ? 5 : 2) * feverMoneyMult * tStyle.ptGainMult * gainScale).toFixed(1)
        );

        s.lastMatchReport = {
          result: 'WIN',
          score: `${myGoals}-${oppGoals}`,
          isCup: isCupMatch,
          isMom,
          myG,
          myA,
          rewardG,
          note: `${matchLabel} 勝利（${s.winStreak}連勝）${rewardG > 0 ? ` 勝利給 +${formatYen(rewardG)}` : ''}`
        };

        // ハイライトは MOM の試合だけ書き換える。ログには出さない（月のまとめに入る）
        if (isMom) {
          const highlights = [
            `前半28分：${
              s.life?.childActive
                ? `愛児(${s.life.childGender === 'daughter' ? '娘' : '息子'})との親子ワンツーから`
                : protegeObj
                  ? `愛弟子・${protegeObj.name}との完璧なワンツーから`
                  : `${tStyle.name}の連動から`
            }中盤を突破し決定機を演出。`,
            // 本人が実際にしたことを書く。v0.6 から得点の文言が固定で、
            // 無失点でMOMになったGKにも「ゴール隅へ流し込む」と出ていた（14周目のセーブで発覚）
            myG >= 2
              ? `後半74分：${s.playerName}がこの試合${myG}点目。ペナルティエリア内で相手DFをかわし、ゴール隅へ流し込む。`
              : myG === 1
                ? `後半74分：${s.playerName}がペナルティエリア内で相手DFをかわし、ゴール隅へ流し込む。`
                : myA > 0
                  ? `後半74分：${s.playerName}のラストパスから追加点。この試合${myA}アシスト。`
                  : s.position === 'GK'
                    ? `後半74分：${s.playerName}が至近距離のシュートを止め、最後までゴールを割らせない。`
                    : `後半74分：${s.playerName}が最終ラインで相手の決定機を潰し、無失点で逃げ切る。`,
            `試合終了：${matchLabel}、${myGoals}-${oppGoals}で勝利。`
          ];
          s.lastHighlightLines = highlights;
          s.storyFlavor = highlights[1];
        }
      } else if (isDraw) {
        s.winStreak = 0;
        const rewardG = Math.round(matchBonus(s.contract, { result: 'D', isCup: isCupMatch }));
        s.money += rewardG;
        addSeasonBonus(s, rewardG);
        s.fans += Math.round(cat.fanGain * 0.3 * fanMult * gainScale);
        s.lastMatchReport = {
          result: 'DRAW',
          score: `${myGoals}-${oppGoals}`,
          isCup: isCupMatch,
          isMom: false,
          myG,
          myA,
          rewardG,
          note: `${matchLabel} 引き分け${rewardG > 0 ? ` +${formatYen(rewardG)}` : ''}`
        };
      } else {
        s.winStreak = 0;
        // 負けは賞金なし（spec5 §2-1-3）。負けても稼げたので、勝てないカテゴリに居座れていた
        const rewardG = 0;
        s.lastMatchReport = {
          result: 'LOSS',
          score: `${myGoals}-${oppGoals}`,
          isCup: isCupMatch,
          isMom: false,
          myG,
          myA,
          rewardG,
          note: `${matchLabel} 敗戦`
        };
      }

      return {
        res: isWin ? 'W' : isDraw ? 'D' : 'L',
        myGoals,
        oppGoals,
        myG,
        myA,
        rewardG: s.lastMatchReport?.rewardG || 0
      };
    },
    [addZoneCharge]
  );

  // 上のカテゴリへ移る。勝点での昇格（via='points'）とスカウト（via='scout'）で共用。
  const promoteTo = useCallback(
    (s, i, { via = 'points', points = null, suppressToast = false } = {}) => {
      const nextCat = CATEGORIES[i];
      if (!nextCat) return;
      const firstPro = i >= 9 && !(s.achievements || []).includes('j_leaguer');
      s.categoryId = i;
      // 到達した最高カテゴリ。衰えて降格してもここは下がらない。
      // 上位転生の条件判定に使う（寿命で引退したあとでも転生できるように）
      s.peakCategoryId = Math.max(s.peakCategoryId || 0, i);
      setClubBySlot(s, `cat${i}`, nextCat.clubDefault);
      // 契約金。学生年代の移籍では出ない（お金は月のお小遣いだけ）
      const bonus = isStudentCategory(i) ? 0 : Math.round(nextCat.baseReward * 1.6);
      s.money += bonus;
      if (i >= 9 && !s.achievements.includes('j_leaguer')) {
        s.achievements = [...s.achievements, 'j_leaguer'];
      }
      // 欧州に上がったら、決めておいた国のクラブへ移る。
      // 本人の指摘（2026-11-26）:
      //   「海外一部クラブをクリックしないと二部のまま移籍しないのはおかしい」
      if (i >= 12) {
        enterEuroCountry(s);
      }
      if (i >= 12 && !s.achievements.includes('overseas')) {
        s.achievements = [...s.achievements, 'overseas'];
      }
      // 「世界制覇の記念メダル」は欧州CC強豪（cat13）到達で手に入る
      if (i >= 13 && !s.unlockedCharms.includes('charm_champion')) {
        s.unlockedCharms = [...s.unlockedCharms, 'charm_champion'];
        addLogMsg(s, '🏅【お守り獲得】「世界制覇の記念メダル」を手に入れた。', 'levelup');
        if (!suppressToast) {
          pushToast('🏅 お守り獲得', '「世界制覇の記念メダル」を手に入れた', 'amber');
        }
      }

      // 文面は淡々と（docs/gemini/2026-12-04_gemini_spec5.md §4 の文例）
      const genNum = s.totalGenerations || s.generation || 1;
      const head = via === 'scout'
        ? `🔭【スカウト】${s.age}歳。${s.clubName}（${nextCat.name}）から声がかかった。`
        : `📈【昇格】勝点${points}。${nextCat.name}の${s.clubName}へ移る。`;
      let body = '';
      if (firstPro) {
        body = `プロ契約の書類にサインをした。昨日までと同じボールを蹴っているはずなのに、芝の匂いも、スタンドの視線もまるで違う。${s.playerName}はようやく、スタートラインに立った。`;
      } else if (via === 'points' && genNum >= 2 && !s.promotedThisLife) {
        body = '以前にも見た景色だ。だが、あの頃より少しだけ周囲の動きがゆっくり見える。積み重ねた記憶が、確かに足元を支えている。';
      }
      if (via === 'points') s.promotedThisLife = true;
      const bonusText = bonus > 0 ? `（契約金 +${formatYen(bonus)}）` : '';
      const msg = `${head}${body}${bonusText}`;
      s.storyFlavor = msg;
      addLogMsg(s, msg, 'levelup');
      if (!suppressToast) {
        pushToast(
          firstPro ? `📝 初のプロ契約 ${nextCat.name}` : `📈 昇格 ${nextCat.name}`,
          bonus > 0 ? `契約金 +${formatYen(bonus)}` : nextCat.clubDefault,
          'amber'
        );
      }
    },
    [pushToast]
  );

  const relegateTo = useCallback(
    (s, i, { reason = 'points', points = null, suppressToast = false } = {}) => {
      const fromCat = CATEGORIES[s.categoryId];
      const toCat = CATEGORIES[i];
      if (!toCat) return;
      s.categoryId = i;
      setClubBySlot(s, `cat${i}`, toCat.clubDefault);
      const first = markFirst(s, 'first_relegation');
      const head = reason === 'contract'
        ? `📉【契約打ち切り】${fromCat.name}での契約を更新されず、${toCat.name}へ。「もう以前の動きではない」とコーチは言った。`
        : `📉【降格】勝点${points}。${fromCat.name}に残れず、${toCat.name}へ。`;
      const body = first && reason !== 'contract'
        ? '最終節の笛が鳴った瞬間、降格が決まった。どれだけ長くこのピッチに立っていようと、勝点を積み上げられなければ居場所は失われる。勝負の世界は、情熱だけでは許してくれない。'
        : '';
      const msg = head + body;
      s.storyFlavor = msg;
      addLogMsg(s, msg, 'story');
      if (!suppressToast) {
        pushToast('📉 降格', `${toCat.name}へ`, 'rose');
      }
    },
    [pushToast]
  );

  // 総合力で上のカテゴリから声がかかる（スカウト）。
  // 上位転生前は学生年代からの入口（J3まで）だけ。大人のリーグに入ったら勝点で上がる。
  // 本人の指摘（2026-12-04）:「3週目でJ1加入…J1に入れるのは早すぎるし、勝てなさすぎる」
  // 上位転生を経ていれば、従来どおりどこからでも声がかかる。
  const tryScoutPromotion = useCallback(
    (s, suppressToast = false) => {
      const ascCount = s.ascensionCount || 0;
      if (ascCount === 0 && s.categoryId >= 7) return;
      const cap = ascCount >= 1 ? 18 : 9;
      const rating = getTotalRating(s);
      for (let i = s.categoryId + 1; i <= cap; i++) {
        if (i === NATIONAL_TEAM_CATEGORY) continue;
        if (isAgeEligibleForCategory(i, s.age, ascCount, rating) && rating >= CATEGORIES[i].reqRating) {
          promoteTo(s, i, { via: 'scout', suppressToast });
        }
      }
    },
    [promoteTo]
  );

  // その月の試合をすべて消化する（v0.7 年間カレンダー）。
  // リーグ戦・カップ戦・W杯を src/data/seasonCalendar.js の日程どおりに回し、
  // 勝点とカップの勝ち上がりを state に積む。
  const playMonthFixtures = useCallback(
    (s, { suppressToast = false, compactLog = false } = {}) => {
      const ratingNow = getTotalRating(s);
      const fixtures = fixturesForMonth({
        catId: s.categoryId,
        month: s.month,
        age: s.age,
        rating: ratingNow,
        lastSeason: s.lastSeason,
        cupTitles: s.cupTitlesThisSeason || []
      });
      if (fixtures.length === 0) return;

      const catName = CATEGORIES[s.categoryId]?.name || '';
      const sum = { w: 0, d: 0, l: 0, g: 0, a: 0, played: 0, benched: 0, days: [], notes: [] };
      const roundName = (round, total) =>
        round === total - 1 ? '決勝' : round === total - 2 ? '準決勝' : `${round + 1}回戦`;
      const KO_NAMES = ['ラウンド16', '準々決勝', '準決勝', '決勝'];

      for (const fx of fixtures) {
        if (s.isRetired) break;
        const cupDef = fx.kind === 'cup' ? cupById(fx.cupId) : null;
        if (fx.kind === 'cup' && !canPlayCupRound(s.cupRun?.[fx.cupId], fx.round)) continue;
        if (fx.kind === 'intl' && fx.stage === 'ko' && !canPlayWorldCupKo(s.cupRun?.world_cup, fx.round)) continue;

        const label =
          fx.kind === 'league'
            ? `${catName} 第${fx.matchday}節`
            : fx.kind === 'cup'
              ? `${cupDef.name} ${roundName(fx.round, cupDef.months.length)}`
              : fx.stage === 'group'
                ? `W杯 グループ第${fx.round + 1}戦`
                : `W杯 ${KO_NAMES[fx.round]}`;

        if (fx.kind === 'intl' && fx.stage === 'group' && fx.round === 0) {
          s.nationalCaps = (s.nationalCaps || 0) + 1;
          if (markFirst(s, 'first_national')) {
            const msg = `🇯🇵【初のA代表選出】招集リストの末尾に、自分の名前があった。特別な才能があったわけではない。ただ、誰よりも多くの失敗とやり直しを知っているだけだ。`;
            s.storyFlavor = msg;
            addLogMsg(s, msg, 'levelup');
            if (!suppressToast) pushToast('🇯🇵 初のA代表選出', `${s.age}歳`, 'amber');
          }
        }

        // 代表は呼ばれた時点で出る。クラブの試合はチーム内の序列で出番が決まる
        const appear =
          fx.kind === 'intl' || nextRandom(s) < appearanceChance(ratingNow, CATEGORIES[s.categoryId]?.reqRating);
        let r;
        if (appear) {
          const out = simulateAutoMatch(s, { ...fx, label }, suppressToast);
          r = { res: out.res, gf: out.myGoals, ga: out.oppGoals, myG: out.myG, myA: out.myA };
          sum.played += 1;
          sum.g += out.myG;
          sum.a += out.myA;
        } else {
          const b = benchResult(nextRandom(s));
          r = { ...b, myG: 0, myA: 0 };
          sum.benched += 1;
          s.lastMatchReport = {
            result: b.res === 'W' ? 'WIN' : b.res === 'D' ? 'DRAW' : 'LOSS',
            score: `${b.gf}-${b.ga}`,
            isCup: fx.kind !== 'league',
            isMom: false,
            myG: 0,
            myA: 0,
            rewardG: 0,
            note: `${label} ベンチ（出番なし）`
          };
        }
        if (r.res === 'W') sum.w += 1;
        else if (r.res === 'D') sum.d += 1;
        else sum.l += 1;

        if (fx.kind === 'league') {
          s.season = recordLeague(s.season, s.categoryId, r.res, r.gf, r.ga);
          sum.days.push(fx.matchday);
        } else if (fx.kind === 'cup') {
          const pk = r.res === 'D' ? nextRandom(s) < 0.5 : false;
          const run = applyCupResult(s.cupRun?.[fx.cupId], cupDef.months.length, fx.round, r.res, pk);
          s.cupRun = { ...(s.cupRun || {}), [fx.cupId]: run };
          // 格上のプロを倒したとき（天皇杯でアマチュアがJクラブに勝つ等）
          if (appear && r.res === 'W' && fx.oppCatId >= 9 && fx.oppCatId > s.categoryId && markFirst(s, 'first_giant_kill')) {
            const msg = `⚔️【ジャイアントキリング】${cupDef.name}。カテゴリーの差は、数字の上では埋めようがないはずだった。それでも90分間、走り続け、噛み合った一瞬を逃さなかった。格上の選手たちが呆然と立ち尽くすピッチの中央で、${s.playerName}は静かに息を整えていた。`;
            s.storyFlavor = msg;
            addLogMsg(s, msg, 'levelup');
            if (!suppressToast) pushToast('⚔️ 初のジャイアントキリング', cupDef.name, 'amber');
          }
          if (run.won) {
            s.cupsWon = (s.cupsWon || 0) + 1;
            s.cupTitlesThisSeason = [...(s.cupTitlesThisSeason || []), fx.cupId];
            if (s.careerPath === 'underdog_hs') {
              s.careerUnderdogCups = (s.careerUnderdogCups || 0) + 1;
            }
            const msg = `🏆【${cupDef.name} 優勝】決勝 ${r.gf}-${r.ga}${r.res === 'D' ? '（PK）' : ''}。${appear ? '' : 'ベンチから見届けた。'}`;
            s.storyFlavor = msg;
            addLogMsg(s, msg, 'levelup');
            if (!suppressToast) pushToast(`🏆 ${cupDef.name} 優勝`, `通算${s.cupsWon}冠`, 'amber');
            if (s.cupsWon >= 3 && !s.unlockedCharms.includes('charm_cup')) {
              s.unlockedCharms = [...s.unlockedCharms, 'charm_cup'];
              if (!suppressToast) pushToast('🏅 絆のお守り獲得', '「黄金キャプテンマーク」を獲得した', 'amber');
            }
            sum.notes.push(`${cupDef.name}優勝`);
          } else if (run.out) {
            sum.notes.push(`${cupDef.name} ${roundName(fx.round, cupDef.months.length)}敗退`);
          } else {
            sum.notes.push(`${cupDef.name} ${roundName(fx.round, cupDef.months.length)}突破`);
          }
        } else if (fx.stage === 'group') {
          const run = applyWorldCupGroup(s.cupRun?.world_cup, r.res);
          s.cupRun = { ...(s.cupRun || {}), world_cup: run };
          if (run.groupPlayed >= WORLD_CUP.groupMatches) {
            sum.notes.push(run.out ? `W杯 グループ敗退（勝点${run.groupPts}）` : `W杯 グループ突破（勝点${run.groupPts}）`);
          }
        } else {
          const pk = r.res === 'D' ? nextRandom(s) < 0.5 : false;
          const prevRun = s.cupRun?.world_cup;
          const run = { ...prevRun, ...applyCupResult(prevRun, WORLD_CUP.koOppCats.length, fx.round, r.res, pk) };
          s.cupRun = { ...(s.cupRun || {}), world_cup: run };
          if (run.won) {
            // 旧「インターナショナル・カップ」の永久トロフィー（戦力+5% / 結晶+8%）をW杯優勝に引き継ぐ
            s.intlCupsWon = (s.intlCupsWon || 0) + 1;
            const msg = `🌍🏆【W杯優勝】決勝 ${r.gf}-${r.ga}${r.res === 'D' ? '（PK）' : ''}。日本代表が世界の頂点に立った。`;
            s.storyFlavor = msg;
            addLogMsg(s, msg, 'levelup');
            if (!suppressToast) {
              pushToast(`🌍🏆 W杯優勝（通算${s.intlCupsWon}度目）`, '永久トロフィー：全戦力+5% / 獲得結晶+8%', 'amber');
            }
            sum.notes.push('W杯優勝');
          } else if (run.out) {
            sum.notes.push(`W杯 ${KO_NAMES[fx.round]}敗退`);
          }
        }

        if (!compactLog) {
          const mark = r.res === 'W' ? '○' : r.res === 'D' ? '△' : '●';
          addLogMsg(
            s,
            `⚽ ${label} ${mark}${r.gf}-${r.ga}${appear ? `（${r.myG}G${r.myA}A）` : '（ベンチ）'}`,
            'match'
          );
        }
      }

      // 高速進行中は月のまとめ1行にする（spec5 §2-1-2）
      if (compactLog && sum.w + sum.d + sum.l > 0) {
        const days = sum.days.length
          ? `${catName} 第${sum.days[0]}${sum.days.length > 1 ? `〜${sum.days[sum.days.length - 1]}` : ''}節 `
          : '';
        const bench = sum.benched > 0 ? ` ベンチ${sum.benched}` : '';
        const notes = sum.notes.length ? ` ＆ ${sum.notes.join('・')}` : '';
        addLogMsg(s, `📅 ${days}${sum.w}勝${sum.d}分${sum.l}敗 / ${sum.g}G ${sum.a}A${bench}${notes}`, 'match');
      }
    },
    [simulateAutoMatch, pushToast]
  );

  // シーズン終了（1月）。勝点で昇格・残留・降格を決める（spec5 §2-1-1）。
  const closeSeason = useCallback(
    (s, suppressToast = false) => {
      const catId = s.categoryId;
      const { verdict, projected } = judgeSeason(s.season, catId);
      const finished = s.season && s.season.catId === catId ? s.season : emptySeason(catId);
      s.lastSeason = { ...finished, projected };

      const rating = getTotalRating(s);
      const ascCount = s.ascensionCount || 0;
      // 大人のリーグでは、要求総合力を大きく下回ったら勝点に関係なく契約が切れる（従来の降格条件）
      const contractCut = catId >= 7 && rating < CATEGORIES[catId].reqRating * contractKeepRatio(s.age);

      if (verdict === 'promote' && !contractCut) {
        const target = categoryAbove(catId);
        if (target !== catId && isAgeEligibleForCategory(target, s.age, ascCount, rating)) {
          promoteTo(s, target, { via: 'points', points: projected, suppressToast });
          // 飛び級。次の段の要求の1.5倍を超えていれば、もう1段上からも声がかかる
          for (;;) {
            const nx = categoryAbove(s.categoryId);
            if (nx === s.categoryId) break;
            if (!isAgeEligibleForCategory(nx, s.age, ascCount, rating)) break;
            if (rating < CATEGORIES[nx].reqRating * 1.5) break;
            promoteTo(s, nx, { via: 'scout', suppressToast });
          }
        }
        s.contractCrisis = 0;
      } else if (verdict === 'relegate' || contractCut) {
        // 大人のリーグ（社会人以上）からは学生のカテゴリには落ちない
        const target = Math.max(7, categoryBelow(catId), minCategoryForAge(s.age));
        if (catId >= 7 && target < catId) {
          relegateTo(s, target, { reason: contractCut ? 'contract' : 'points', points: projected, suppressToast });
          s.contractCrisis = 0;
        } else if (catId >= 7) {
          // 最下層（社会人リーグ）で勝点が足りない。2年続いたら、もう契約は来ない
          s.contractCrisis = (s.contractCrisis || 0) + 1;
          const msg = `📉【契約危機】勝点${projected}。${CATEGORIES[catId].name}でも居場所が細くなってきた。`;
          addLogMsg(s, msg, 'story');
          if (s.contractCrisis >= 2 && s.age >= 24) s.contractExpired = true;
        }
      } else {
        s.contractCrisis = 0;
      }

      s.season = emptySeason(s.categoryId);
      s.cupRun = {};
      s.cupTitlesThisSeason = [];
    },
    [promoteTo, relegateTo]
  );

  // --- ランダム人生遭遇イベント（未来予知競馬的中イベント含む） ---
  const triggerRandomLifeEvent = useCallback(
    (s) => {
      if (nextRandom(s) > 0.09) return;
      const rating = getTotalRating(s);
      const isOverpowered = rating >= 25 || (s.totalGenerations || s.generation) >= 2;
      const roll = nextRandom(s);
      if (roll < 0.25) {
        const gain = Number((0.22 + s.level * 0.03).toFixed(2));
        applyStatGrowth(s, 'tec', gain);
        applyStatGrowth(s, 'iq', gain);
        const txt = isOverpowered
          ? `✨【スカウト戦慄】練習試合を視察に来た名門スカウトが「なんだあの動きは…！？」とメモ帳を落として絶句！（技術・戦術 +${gain}）`
          : `✨【偶然の出会い】公園で往年の名選手と出会い、極意を教わった！（技術・戦術 +${gain}）`;
        s.storyFlavor = txt;
        addLogMsg(s, txt, 'story');
      } else if (roll < 0.5) {
        addZoneCharge(s, 20);
        const txt = '🔥【覚醒の予感】練習中のワンタッチから理想のフォームを掴んだ！（ZONE +20%）';
        s.storyFlavor = txt;
        addLogMsg(s, txt, 'story');
      } else if (roll < 0.75) {
        const prophecyBonus = (s.prophecyLv || 0) * 6500;
        const bonusG = Math.round(1500 + CATEGORIES[s.categoryId].baseReward * 0.65 + prophecyBonus);
        s.money += bonusG;
        s.stamina = Math.min(s.maxStamina, s.stamina + 8);
        const txt =
          (s.prophecyLv || 0) > 0
            ? `🐎【未来予知・大穴的中】「この年のG1レースの勝ち馬は記憶通りだ！」タイムリープ記憶の予知投資で資金+${formatYen(bonusG)}獲得！`
            : `🍙【地元商店街の激励】「${s.playerName}は町の誇りだ！」差し入れとカンパを受け取った！（+${formatYen(bonusG)}）`;
        s.storyFlavor = txt;
        addLogMsg(s, txt, 'story');
      } else {
        const bonusFans = Math.round(6 + CATEGORIES[s.categoryId].fanGain * 1.1);
        s.fans += bonusFans;
        const txt = isOverpowered
          ? `📰【SNS話題沸騰】「${s.age}歳でこのキレは次元が違う…」スーパープレー動画が拡散されファン急増！（+${formatNum(bonusFans)}人）`
          : `📰【地元紙掲載】活躍が地域のスポーツ欄で紹介されファンが増えた！（+${formatNum(bonusFans)}人）`;
        s.storyFlavor = txt;
        addLogMsg(s, txt, 'story');
      }
    },
    [addZoneCharge]
  );

  // --- 1ヶ月（1ティック）進行処理 ---
  const advanceOneMonth = useCallback(
    (newState, { suppressModals = false, suppressToast = false, compactLog = false } = {}) => {
      if (newState.isRetired) return null;

      newState.month += 1;
      newState.matchCounter += 1;
      let birthdayTriggered = false;
      if (newState.month > 12) {
        newState.month = 1;
        newState.age += 1;
        birthdayTriggered = true;
      }

      if ((newState.zoneFeverMonths || 0) > 0) {
        newState.zoneFeverMonths = Math.max(0, newState.zoneFeverMonths - 1);
      }

      const isSoloCarry = chBans(newState, 'club');
      const stadiumLv = isSoloCarry ? 0 : newState.clubFacilities?.fac_stadium || 0;
      const sigBrandLv = newState.brandProjects?.sig_brand || 0;
      const prophecyLv = newState.prophecyLv || 0;

      const stockLvNow = newState.stockLv || 0;
      const partTimeG =
        (newState.upgrades?.part_time || 0) * 1200 +
        stadiumLv * 4500 +
        sigBrandLv * 8500 +
        prophecyLv * 5500 +
        stockLvNow * 9000;
      const clinicPt = (newState.upgrades?.school_clinic || 0) * 6 + prophecyLv * 8;
      const passiveFans = sigBrandLv * 40 + stadiumLv * 15;
      if (partTimeG > 0) newState.money += partTimeG;
      if (clinicPt > 0) newState.tactics = Number((newState.tactics + clinicPt).toFixed(1));
      if (passiveFans > 0) newState.fans += passiveFans;

      // 子どもが16歳になったらサッカーの道へ。
      //
      // 以前は「親が24歳以上」だったので、20歳で子どもができた直後に
      // 4歳児がプロデビューしていた（本人指摘 2026-11-20）。
      // childBornAge のないセーブは、従来どおり親20歳で生まれた扱いにする。
      const childBorn = newState.life?.childBornAge || 20;
      if (newState.life?.hasChild && !newState.life?.childActive && newState.age >= childBorn + 16) {
        const isDaughter = nextRandom(newState) < 0.5;
        const talents = isDaughter
          ? ['天賦の司令塔タイプ', '音速ウインガータイプ', '天才ファンタジスタタイプ']
          : ['剛腕ストライカータイプ', '鉄壁センターバックタイプ', '無尽蔵エンジンタイプ'];
        const chosenTalent = talents[Math.floor(nextRandom(newState) * talents.length)];
        newState.life = {
          ...newState.life,
          status: `親子二代現役選手（${isDaughter ? '娘' : '息子'}デビュー済）`,
          childActive: true,
          childGender: isDaughter ? 'daughter' : 'son',
          childTalent: chosenTalent,
          childRating: Math.max(16, Math.round(getTotalRating(newState) * 0.42))
        };
        const childMsg = `⚽【親子二代・自動プロデビュー】成長した愛児（${isDaughter ? '娘' : '息子'}・${chosenTalent}）が自らサッカーの道を選びプロデビュー！親子共闘がスタート！`;
        newState.storyFlavor = childMsg;
        addLogMsg(newState, childMsg, 'levelup');
        if (!suppressToast) {
          pushToast(
            `⚽ 愛児（${isDaughter ? '娘' : '息子'}）サッカーデビュー！`,
            `${chosenTalent}として共に戦い、固有二世ゲノムが成長！`,
            'amber'
          );
        }
      }

      // 「恩人の顔を覚えている」の支援金。15歳の春に一度だけ。
      //
      // 子どものうちは小遣い程度しか動かせない（docs/GAME_DESIGN.md §3）ので、
      // 初期資金の強化だけだと、使える頃にはもう試合の賞金のほうが大きい。
      // 15歳という「道具が効き始める時期」に、まとまった額が入る形にする。
      if (newState.age === 15 && !newState.patronPaid) {
        const patronLv = newState.legacyUpgrades?.patron_memory || 0;
        if (patronLv > 0) {
          const gain = Math.floor(60000 * Math.pow(2.3, patronLv - 1));
          newState.money += gain;
          newState.patronPaid = true;
          const pMsg = `🤝【恩人の訪問】前の人生で世話になった人物を訪ねた。向こうは初対面のつもりでいる。支援金 ${formatYen(gain)} を受け取った。`;
          newState.storyFlavor = pMsg;
          addLogMsg(newState, pMsg, 'story');
          if (!suppressToast) {
            pushToast('🤝 支援金', formatYen(gain), 'emerald');
          }
        }
      }

      // その年の成績を1行積む。
      // 累計から前年の値を引いて差分を出す（毎月持ち回るより壊れにくい）。
      if (birthdayTriggered) {
        const prevMark = newState.seasonMark || {
          matches: 0,
          wins: 0,
          goals: 0,
          assists: 0,
          cleanSheets: 0
        };
        const row = {
          age: newState.age - 1,
          cat: newState.categoryId,
          club: newState.clubName,
          league: CATEGORIES[newState.categoryId]?.name || '',
          pos: newState.position,
          matches: (newState.matchesPlayed || 0) - prevMark.matches,
          wins: (newState.wins || 0) - prevMark.wins,
          goals: (newState.goals || 0) - prevMark.goals,
          assists: (newState.assists || 0) - prevMark.assists,
          cleanSheets: (newState.cleanSheets || 0) - prevMark.cleanSheets,
          rating: Number(getTotalRating(newState).toFixed(1)),
          // v0.7: その年のクラブからの収入（年俸／お小遣い）
          salaryKind: newState.contract?.kind || null,
          salary: newState.contract?.annual ?? null,
          // v0.7: チームのリーグ戦成績（ベンチの試合も含む）
          points: newState.season?.catId === newState.categoryId ? newState.season.points : null,
          record:
            newState.season?.catId === newState.categoryId
              ? `${newState.season.w}勝${newState.season.d}分${newState.season.l}敗`
              : null
        };
        if (row.matches > 0 || row.age >= 15) {
          newState.seasonLog = [...(newState.seasonLog || []), row];
        }
        newState.seasonMark = {
          matches: newState.matchesPlayed || 0,
          wins: newState.wins || 0,
          goals: newState.goals || 0,
          assists: newState.assists || 0,
          cleanSheets: newState.cleanSheets || 0
        };

        // シーズン終了。勝点で昇格・残留・降格（src/data/seasonCalendar.js）
        closeSeason(newState, suppressToast);
      }

      // 学校の年齢上限を超えていたら、社会人の舞台へ押し出す。
      // 大学に23歳で居続けることはない（本人指摘 2026-12-03）。
      if (birthdayTriggered) {
        const schoolLimit = CATEGORY_MAX_AGE[newState.categoryId];
        if (schoolLimit !== undefined && newState.age > schoolLimit) {
          newState.categoryId = 7;
          setClubBySlot(newState, 'cat7', CATEGORIES[7].clubDefault);
          const outMsg = `🎓【卒業】${newState.age}歳。学生の舞台を離れ、${CATEGORIES[7].name}へ。`;
          newState.storyFlavor = outMsg;
          addLogMsg(newState, outMsg, 'story');
        }
      }


      // 年齢による上限は毎月計算し直す（v0.7.1。それまでは誕生月だけで、1月に段で上がっていた）
      {
        newState.statCaps = computeIndividualStatCaps(
          newState.generation,
          newState.legacyUpgrades,
          newState.achievements,
          newState.position,
          newState.bodyType,
          newState.genomes,
          newState.fusedGenomes,
          newState.secretGenomes,
          newState.ascensionUpgrades,
          newState.endlessInvest,
          newState.posEventCaps,
          newState.rivalPerkCaps,
          newState.completedTrials,
          newState.ascensionCount || 0,
          newState.unlockedEndings,
          newState.completedChallenges,
          newState.activeChallenge,
          newState.protegeBonds,
          capAgeOf(newState),
          newState.activeChallengeLv || 1
        );
      }

      // 縛りチャレンジ達成即判定
      if (newState.activeChallenge) {
        const chDef = CHALLENGES_DEF.find((c) => c.id === newState.activeChallenge);
        const runLv = newState.activeChallengeLv || 1;
        if (chDef && clearedChLvOf(newState, chDef.id) < runLv && chDef.checkGoal(newState)) {
          if (!newState.completedChallenges.includes(chDef.id)) {
            newState.completedChallenges = [...newState.completedChallenges, chDef.id];
          }
          newState.challengeLevels = { ...(newState.challengeLevels || {}), [chDef.id]: runLv };
          const chMsg = `⚔️【縛りチャレンジ制覇】${chDef.code}「${chDef.name}」Lv.${runLv} の目標を達成！（${chDef.rewardText}）`;
          newState.storyFlavor = chMsg;
          addLogMsg(newState, chMsg, 'levelup');
          // 達成した瞬間に手を止めて知らせる。
          // ログとトーストだけだと、放置している間に流れて気づけない。
          if (!newState.pendingEnding) {
            newState.pendingEnding = {
              id: `ch_${chDef.id}`,
              code: `⚔️ ${chDef.code} 制覇`,
              name: `「${chDef.name}」`,
              sub: chDef.goalText || '',
              reward: chDef.rewardText,
              text:
                `${chDef.ruleText || ''}\n\n` +
                `縛ったまま、目標に届いた。\n` +
                `ここから先は制限を抱えたまま続けてもいいし、\n` +
                `ここでタイムリープして次の人生へ進んでもいい。`,
              offerLeap: true
            };
            // 設定がONなら、そのままタイムリープする。
            // 本文モーダルは出たままなので、読んでから次へ進む形になる。
            if (newState.qolToggles?.autoLeapOnChallengeClear !== false) {
              newState.endLifeRequested = true;
            }
          }
          if (!suppressToast) {
            pushToast(`⚔️ ${chDef.code} 制覇！`, chDef.rewardText, 'amber');
          }
        }
      }

      // 自然回復
      const isGearBanned = chBans(newState, 'gear');
      const u = isGearBanned ? {} : newState.upgrades || {};
      const g = newState.genomes || {};
      const fused = newState.fusedGenomes || [];
      const syns = getActiveSynergies(newState);
      const traits = newState.equippedTraits || [];
      const hb = newState.hobbies || {};
      const pObj = newState.life?.married ? PARTNER_TYPES[newState.life.partnerType] : null;
      const cafeLv = isSoloCarry ? 0 : newState.clubFacilities?.fac_cafeteria || 0;

      const commonRecMult =
        (1 + (u.bento_protein || 0) * 0.12) *
        (1 + (hb.cooking || 0) * 0.07) *
        (1 + (g.jr_local_dna || 0) * 0.04) *
        (1 + cafeLv * 0.06) *
        (pObj?.id === 'childhood' ? 1.08 : 1.0) *
        (newState.equippedCharms?.includes('charm_lover') ? 1.22 : 1.0) *
        (newState.unlockedEndings?.includes('ed_eternal_50') ? 1.18 : 1.0) *
        (traits.includes('trait_sb') ? 1.12 : 1.0) *
        (syns.some((x) => x.id === 'syn_iron_dynamo') ? 1.3 : 1.0);

      const stamRec =
        (4.0 + newState.maxStamina * 0.075) *
        commonRecMult *
        (1 + (g.engine_dna || 0) * 0.04) *
        (fused.includes('fused_total_football') ? 1.16 : 1.0);

      const mentRec =
        (4.0 + newState.maxMental * 0.075) *
        commonRecMult *
        (1 + (g.guardian_dna || 0) * 0.04) *
        (1 + (g.romance_bond_dna || 0) * 0.04) *
        (fused.includes('fused_aegis') ? 1.16 : 1.0);

      const { effMaxStam, effMaxMent } = getEffectiveMaxResources(newState);
      newState.stamina = Number(Math.min(effMaxStam, newState.stamina + stamRec).toFixed(2));
      newState.mental = Number(Math.min(effMaxMent, newState.mental + mentRec).toFixed(2));

      // QoL自動化⓪：輪廻の代理人（継承結晶の強化を自動購入）
      //
      // 本人の要望（2026-11-23）:
      //   「二次転生に永続ブレイクスルーや1次転生結晶商品を自動購入するアイテムも追加するか。
      //     強くするほど便利になり、さらに新しい要素が解放される」
      //
      // 安いものから順に、買えるものを毎月1つだけ。
      // 一気に全部買わないのは、何を買ったかがログで追えなくなるため。
      if ((newState.ascensionUpgrades?.divine_legacy_agent || 0) >= 1) {
        const buyable = LEGACY_UPGRADES_DEF.filter((upg) => {
          if (upg.requiresId && (newState.legacyUpgrades?.[upg.requiresId] || 0) < 1) return false;
          const curLv = newState.legacyUpgrades?.[upg.id] || 0;
          if (curLv >= upg.maxLv) return false;
          const cost = Math.floor(upg.baseCost * Math.pow(upg.growth, curLv));
          return (newState.legacyPoints || 0) >= cost;
        });
        // 安いものから順に、買えなくなるまで買う
        let legacyGuard = 0;
        let boughtLegacy = 0;
        while (legacyGuard < 500) {
          const affordable = LEGACY_UPGRADES_DEF.filter((upg) => {
            if (upg.requiresId && (newState.legacyUpgrades?.[upg.requiresId] || 0) < 1) return false;
            const lv = newState.legacyUpgrades?.[upg.id] || 0;
            if (lv >= upg.maxLv) return false;
            if (!autoBuyAllowed(newState, upg.id, lv + 1)) return false;
            return (newState.legacyPoints || 0) >= Math.floor(upg.baseCost * Math.pow(upg.growth, lv));
          });
          if (affordable.length === 0) break;
          const cheapest = affordable.reduce((best, upg) => {
            const c = Math.floor(upg.baseCost * Math.pow(upg.growth, newState.legacyUpgrades?.[upg.id] || 0));
            const bc = Math.floor(best.baseCost * Math.pow(best.growth, newState.legacyUpgrades?.[best.id] || 0));
            return c < bc ? upg : best;
          }, affordable[0]);
          const curLv = newState.legacyUpgrades?.[cheapest.id] || 0;
          const cost = Math.floor(cheapest.baseCost * Math.pow(cheapest.growth, curLv));
          newState.legacyPoints = (newState.legacyPoints || 0) - cost;
          newState.legacyUpgrades = { ...(newState.legacyUpgrades || {}), [cheapest.id]: curLv + 1 };
          boughtLegacy += 1;
          legacyGuard += 1;
        }
        if (boughtLegacy > 0) {
          addLogMsg(newState, `♻️【輪廻の代理人】継承結晶の強化を ${boughtLegacy}Lv ぶん自動購入`, 'info');
        }
      }

      // QoL自動化⓪b：覚醒の代理人（永続ブレイクスルーを自動購入）
      if (
        (newState.ascensionUpgrades?.divine_breakthrough_agent || 0) >= 1 &&
        !chBans(newState, 'bt')
      ) {
        for (const bt of BREAKTHROUGHS_DEF) {
          if (newState.breakthroughs?.[bt.id]) continue;
          // 一度も自分で買ったことのないブレイクスルーは自動で取らない
          if (!autoBuyAllowed(newState, bt.id, 1)) continue;
          if (newState.money < bt.costMoney || newState.tactics < bt.costTactics) continue;
          newState.money -= bt.costMoney;
          newState.tactics = Number((newState.tactics - bt.costTactics).toFixed(1));
          newState.breakthroughs = { ...(newState.breakthroughs || {}), [bt.id]: true };
          // 購入ハンドラ側と同じ副作用を入れる。ここだけ抜けると
          // 「買ったのにAUTOが増えない」という食い違いが出る
          if (bt.id === 'smart_auto_all') {
            newState.unlocks = { ...newState.unlocks, autoFeature: true };
            newState.maxAutoSlots = 5;
            newState.autoActions = ALL_DRILL_IDS.filter((id) => newState.unlocks[id]);
          }
          addLogMsg(newState, `✨【覚醒の代理人】永続ブレイクスルー「${bt.name}」を自動習得`, 'levelup');
          // break しない。買えるものは全部その場で習得する
        }
      }

      // QoL自動化⓪c：事業の代理人（投資・クラブ・ブランド・巡業を自動運営）
      //
      // 本人の要望（2026-11-26）:
      //   「無制限投資、クラブ運営、スクールなどの購入自動化もアイテムが欲しい」
      //
      // 道具と同じく「買えるものは全部その場で」。
      // 資金を使い切らないよう、どれも 1.5倍の余裕を見てから買う。
      if ((newState.ascensionUpgrades?.divine_business_agent || 0) >= 1) {
        const soloBan =
          chBans(newState, 'club');
        let bizGuard = 0;
        let bizBought = true;
        while (bizBought && bizGuard < 400) {
          bizBought = false;

          // 無制限投資
          for (const item of ENDLESS_INVEST_DEF) {
            const lv = newState.endlessInvest?.[item.id] || 0;
            if (!autoBuyAllowed(newState, item.id, lv + 1)) continue;
            const g = Math.floor(item.baseG * Math.pow(ENDLESS_INVEST_GROWTH, lv));
            const pt = Math.floor(item.basePt * Math.pow(ENDLESS_INVEST_GROWTH, lv));
            if (newState.money >= g * 1.5 && newState.tactics >= pt * 1.3) {
              newState.money -= g;
              newState.tactics = Number((newState.tactics - pt).toFixed(1));
              newState.endlessInvest = { ...(newState.endlessInvest || {}), [item.id]: lv + 1 };
              bizBought = true;
              bizGuard += 1;
            }
          }

          if (!soloBan) {
            // 蒼空FC の同僚と施設
            for (const mate of LOCAL_CLUB_MATES) {
              const lv = newState.clubMates?.[mate.id] || 1;
              if (lv >= mate.maxLv) continue;
              if (!autoBuyAllowed(newState, mate.id, lv + 1)) continue;
              const cm = localClubCostMult(newState);
              const g = Math.floor(mate.baseG * cm.g * Math.pow(mate.growth, lv));
              const pt = Math.floor(mate.basePt * cm.pt * Math.pow(mate.growth, lv));
              if (newState.money >= g * 1.5 && newState.tactics >= pt * 1.3) {
                newState.money -= g;
                newState.tactics = Number((newState.tactics - pt).toFixed(1));
                newState.clubMates = { ...(newState.clubMates || {}), [mate.id]: lv + 1 };
                bizBought = true;
                bizGuard += 1;
              }
            }
            for (const fac of LOCAL_CLUB_FACILITIES) {
              const lv = newState.clubFacilities?.[fac.id] || 0;
              if (lv >= fac.maxLv) continue;
              if (!autoBuyAllowed(newState, fac.id, lv + 1)) continue;
              const cm = localClubCostMult(newState);
              const g = Math.floor(fac.baseG * cm.g * Math.pow(fac.growth, lv));
              const pt = Math.floor(fac.basePt * cm.pt * Math.pow(fac.growth, lv));
              if (newState.money >= g * 1.5 && newState.tactics >= pt * 1.3) {
                newState.money -= g;
                newState.tactics = Number((newState.tactics - pt).toFixed(1));
                newState.clubFacilities = { ...(newState.clubFacilities || {}), [fac.id]: lv + 1 };
                bizBought = true;
                bizGuard += 1;
              }
            }
            // クラブ昇格。到達カテゴリで上限が決まる
            const clubLv = newState.localClubLv || 1;
            const nextClubLv = clubLv + 1;
            if (nextClubLv <= 7 && newState.categoryId >= (LOCAL_CLUB_REQ_CAT[nextClubLv] ?? 99)) {
              const tier = localClubTierCost(newState);
              const g = Math.floor(tier.g * Math.pow(tier.growth, clubLv));
              const pt = Math.floor(tier.pt * Math.pow(tier.growth, clubLv));
              if (newState.money >= g * 1.5 && newState.tactics >= pt * 1.3) {
                newState.money -= g;
                newState.tactics = Number((newState.tactics - pt).toFixed(1));
                newState.localClubLv = nextClubLv;
                if (nextClubLv >= 4 && !newState.unlockedCharms?.includes('charm_club')) {
                  newState.unlockedCharms = [...(newState.unlockedCharms || []), 'charm_club'];
                }
                bizBought = true;
                bizGuard += 1;
              }
            }
          }

          // シグネチャーブランド（ファンで買う）
          const brandLv = newState.brandProjects?.sig_brand || 0;
          if (brandLv < SIG_BRAND.maxLv) {
            const f = Math.floor(SIG_BRAND.baseFans * Math.pow(SIG_BRAND.growth, brandLv));
            const g = Math.floor(SIG_BRAND.baseMoney * Math.pow(SIG_BRAND.growth, brandLv));
            if ((newState.fans || 0) >= f * 1.5 && newState.money >= g * 1.5) {
              newState.fans -= f;
              newState.money -= g;
              newState.brandProjects = { ...(newState.brandProjects || {}), sig_brand: brandLv + 1 };
              bizBought = true;
              bizGuard += 1;
            }
          }

          // スクール巡業（ファンを熟練度に換える）
          const bizTourCost = schoolTourCost(newState.categoryId);
          if (
            (newState.fans || 0) >= bizTourCost.fans * 2 &&
            newState.money >= bizTourCost.money * 2
          ) {
            newState.fans -= bizTourCost.fans;
            newState.money -= bizTourCost.money;
            newState.tactics = Number((newState.tactics + 45).toFixed(1));
            for (const id of ALL_DRILL_IDS) {
              newState.mastery[id] = (newState.mastery[id] || 0) + 15;
            }
            newState.brandProjects = {
              ...(newState.brandProjects || {}),
              school_tour: (newState.brandProjects?.school_tour || 0) + 1
            };
            newState.careerSchoolTours = (newState.careerSchoolTours || 0) + 1;
            bizBought = true;
            bizGuard += 1;
          }
        }
      }

      // QoL自動化①：専属マネージャー（道具自動購入）
      if (
        !isGearBanned &&
        (newState.legacyUpgrades?.auto_gear_agent || 0) >= 1 &&
        newState.qolToggles?.autoGearBuy !== false
      ) {
        // 買えるものは全部その場で買う。
        //
        // 本人の指摘（2026-11-26）:
        //   「自動化オンにしたとき、アイテムを1つ1つ購入している？
        //     買えるものは転生直後に即全部購入、金が溜まったら全部即時自動購入って
        //     挙動にしてくれないと、買ってる間に年を取ってる」
        //
        // 以前は1ヶ月に1Lvしか買えず、道具を揃えるのに何年もかかっていた。
        // Lv が上がるたびコストが指数で伸びるので、資金が尽きたら自然に止まる。
        let autoBuyGuard = 0;
        let boughtSomething = true;
        while (boughtSomething && autoBuyGuard < 400) {
          boughtSomething = false;
          for (const upg of UPGRADES_DEF) {
            if (upg.minAge && newState.age < upg.minAge) continue;
            if (upg.minCat && newState.categoryId < upg.minCat) continue;
            if (upg.minFans && (newState.fans || 0) < upg.minFans) continue;
            const curLv = newState.upgrades?.[upg.id] || 0;
            if (curLv >= upg.maxLv) continue;
            // 自分で買ったことのある段階までしか自動で進まない
            if (!autoBuyAllowed(newState, upg.id, curLv + 1)) continue;
            const costG = Math.floor(upg.baseG * Math.pow(upg.growth, curLv));
            const costPt = Math.floor(upg.basePt * Math.pow(upg.growth, curLv));
            // 1.4 / 1.2 の余裕は、他に使う資金を残すため
            if (newState.money >= costG * 1.4 && newState.tactics >= costPt * 1.2) {
              newState.money -= costG;
              newState.tactics = Number((newState.tactics - costPt).toFixed(1));
              newState.upgrades[upg.id] = curLv + 1;
              boughtSomething = true;
              autoBuyGuard += 1;
              if (upg.id === 'agility_gear') newState.maxStamina += 4;
              if (upg.id === 'ai_schedule') {
                const memLv = newState.legacyUpgrades?.tactical_memory || 0;
                const nextMax = newState.breakthroughs?.smart_auto_all
                  ? 5
                  : Math.min(5, 1 + memLv + Math.min(4, curLv + 1));
                newState.maxAutoSlots = nextMax;
                if (newState.unlocks.autoFeature) {
                  const candidate = ALL_DRILL_IDS.find(
                    (id) => newState.unlocks[id] && !newState.autoActions.includes(id)
                  );
                  if (candidate && newState.autoActions.length < nextMax) {
                    newState.autoActions = [...newState.autoActions, candidate];
                  }
                }
              }
            }
          }
        }
      }

      // QoL自動化②：交流・師弟・お守り＆特性自動装備
      //
      // 敏腕秘書（結晶で買う）に加えて、「過去に一度やりきったもの」も自動になる。
      //
      // 本人の要望（2026-11-29）:
      //   「弟子の育成と結婚を半自動化（育ってきたら自動化されるように）して」
      //
      // タイムリープの文脈とも合う。同じ相手と同じ出会い方をするのが何度目にもなれば、
      // どう接すればどうなるかは体が覚えている。
      const secLv = newState.legacyUpgrades?.auto_social_secretary || 0;
      const isSocialBanned = chBans(newState, 'social');
      // 交流の自動消化。既定はオフ。
      //
      // 本人の報告（2026-12-03）:
      //   「22歳以降くらい、勝手に金と確信が消費されてる。
      //     まだ自動購入のアイテム買ってない。弟子の育成とか勝手にやられてるっぽい」
      //
      // 弟子の特訓もコーチ指導も懇親会も巡業も、資金と確信を黙って使う。
      // 買ってもいない自動化で資源が減るのは事故でしかないので、
      // 自分で有効にしたときだけ動かす（敏腕秘書を買うと自動で有効になる）。
      const socialOn = newState.qolToggles?.autoSocialRun === true;

      // 過去に絆Lv5まで育てた弟子がいる
      const hasMasteredProtege = Object.values(newState.protegeBonds || {}).some((lv) => (lv || 0) >= 5);
      // 過去に結婚までいった相手がいる
      const hasMarriedBefore = Object.values(newState.partnerRecords || {}).some((r) => r && r.married);
      const autoProtegeOn = socialOn && !isSocialBanned && (secLv >= 1 || hasMasteredProtege);
      const autoRomanceOn = socialOn && !isSocialBanned && (secLv >= 2 || hasMarriedBefore);
      // スクール巡業は最初から自動。
      // 弟子や恋人と違って人間関係ではなく、余ったファンを熟練度と確信に
      // 換えるだけの作業なので、条件を課す意味がない。
      // 消費はコストの2倍以上あるときだけなので、ブランド用のファンは残る。
      const autoTourOn = socialOn;

      // ---- 弟子：まだ誰も取っていなければ自動で指名する ----
      // 図鑑がまだ埋まっていない相手を優先する（埋める方向に進むように）
      if (autoProtegeOn && !newState.protege?.archetypeId && newState.age >= 15) {
        const ids = Object.keys(PROTEGE_ARCHETYPES);
        const next =
          ids.find((id) => (newState.protegeBonds?.[id] || 0) < 5) || ids[0];
        if (next) {
          newState.protege = { archetypeId: next, bondLv: 1 };
          newState.protegeBonds = {
            ...(newState.protegeBonds || {}),
            [next]: Math.max(1, newState.protegeBonds?.[next] || 0)
          };
          const arch = PROTEGE_ARCHETYPES[next];
          addLogMsg(
            newState,
            `\🎓【師弟結成】「${arch.name}[${arch.pos}]」を愛弟子に指名（手が覚えている）`,
            'story'
          );
        }
      }

      // ---- 弟子の特訓（月1回）----
      if (autoProtegeOn) {
        const pMonth = newState.age * 12 + newState.month;
        if (
          newState.protege?.archetypeId &&
          newState.lastProtegeMonth !== pMonth &&
          newState.tactics >= 50 &&
          newState.stamina >= newState.maxStamina * 0.8
        ) {
          const pId = newState.protege.archetypeId;
          newState.lastProtegeMonth = pMonth;
          newState.tactics = Number((newState.tactics - 20).toFixed(1));
          newState.stamina = Number((newState.stamina - 10).toFixed(2));
          const nextBond = (newState.protege.bondLv || 1) + 1;
          newState.protege = { ...newState.protege, bondLv: nextBond };
          newState.protegeBonds = {
            ...(newState.protegeBonds || {}),
            [pId]: Math.max(nextBond, newState.protegeBonds?.[pId] || 0)
          };
          newState.careerProtegeExp = (newState.careerProtegeExp || 0) + 2;
        }
      }

      // ---- スクール巡業（ファンを熟練度と確信に換える）----
      const autoTourCost = schoolTourCost(newState.categoryId);
      if (
        autoTourOn &&
        (newState.fans || 0) >= autoTourCost.fans * 2 &&
        newState.money >= autoTourCost.money * 2
      ) {
        newState.fans -= autoTourCost.fans;
        newState.money -= autoTourCost.money;
        newState.tactics = Number((newState.tactics + 45).toFixed(1));
        for (const id of ALL_DRILL_IDS) {
          newState.mastery[id] = (newState.mastery[id] || 0) + 15;
        }
        newState.brandProjects = {
          ...(newState.brandProjects || {}),
          school_tour: (newState.brandProjects?.school_tour || 0) + 1
        };
        newState.careerSchoolTours = (newState.careerSchoolTours || 0) + 1;
      }

      // ---- コーチ指導と懇親会 ----
      //
      // 本人の指摘（2026-11-30）:「コーチ指導アイテムが手動クリック必須で入手になってる」
      // 弟子と同じく、秘書を買っていなくても自動で回る。
      // どちらも余裕があるときだけ消費するので、他の買い物を邪魔しない。
      if (socialOn && !isSocialBanned) {
        if (newState.tactics >= 60 && newState.mental >= newState.maxMental * 0.8) {
          newState.tactics = Number((newState.tactics - 25).toFixed(1));
          newState.mental = Number((newState.mental - 8).toFixed(2));
          applyStatGrowth(newState, 'iq', 0.25);
          newState.relations.coachTrust = (newState.relations.coachTrust || 1) + 1;
          newState.careerCoachLessons = (newState.careerCoachLessons || 0) + 1;
        }
        if (newState.money >= 16000 && newState.stamina >= newState.maxStamina * 0.8) {
          newState.money -= 4000;
          newState.stamina = Number((newState.stamina - 8).toFixed(2));
          newState.relations.teamChem = (newState.relations.teamChem || 1) + 1;
          newState.careerTeamDinners = (newState.careerTeamDinners || 0) + 1;
        }
      }

      // ---- 恋愛（月1回）----
      // 一度添い遂げた相手がいれば、敏腕秘書を買っていなくても自動で進む。
      // 以前は秘書 Lv2 のブロックの内側にあり、半自動の条件が効いていなかった。
      if (autoRomanceOn) {
        // 自動消化も手動と同じルール（月1回・+6・上限100・結婚は100）で進める。
        // ここだけ旧ルール（+10・40で結婚）だと、秘書を買った人が
        // 一瞬で結婚してしまい、段階イベントを一つも見ないまま終わる。
        const romanceMonth = newState.age * 12 + newState.month;

        // 相手を決めてあるなら、その人以外とは進めない。
        //
        // 本人の報告（2026-12-02）:
        //   「強い恋人を選んでおくといつのまにか幼馴染と結婚している」
        //
        // 条件（年齢・カテゴリ・ファン数）を満たすまで待つ。
        // 待っているあいだに別の相手と結婚すると、狙いが永久に潰れる。
        // 相手を決めていないなら、自動では誰とも付き合わない。
        //
        // 本人の報告（2026-12-03）:
        //   「彼女は任意で結婚する設定のままなのに
        //     1番最初に結婚した幼馴染と勝手に結婚してる」
        //
        // 「決めない」は「誰でもいい」ではなく「自分で選ぶ」の意味。
        // 決めてある場合は、その人の条件が揃うまで誰とも会わない。
        const wishId = newState.qolToggles?.preferredPartner;
        const wishReady =
          wishId &&
          PARTNER_TYPES[wishId] &&
          PARTNER_TYPES[wishId].checkUnlock(newState, getTotalRating(newState));
        const waitingForWish = !wishId || !wishReady;

        if (
          !waitingForWish &&
          !isSocialBanned &&
          !newState.life.married &&
          newState.lastRomanceMonth !== romanceMonth &&
          newState.age >= 15 &&
          newState.money >= 5000 &&
          ((newState.life.affection || 0) < AFFECTION_MAX ||
            ((newState.life.affection || 0) >= AFFECTION_MARRY && newState.age >= 18))
        ) {
          // 相手を決めてあれば、条件を満たした時点でその人に切り替える。
          // 本人の要望（2026-11-26）:「結婚相手もだが、あらかじめ決めておけば」
          const pType = wishReady ? wishId : newState.life.partnerType || 'childhood';
          const pObj = PARTNER_TYPES[pType];
          // 相手が変わったら好感度はゼロから
          const baseAff = newState.life.partnerType === pType ? newState.life.affection || 0 : 0;
          const newAff = Math.min(AFFECTION_MAX, baseAff + AFFECTION_PER_DATE);
          const milestone = reachedMilestone(baseAff, newAff);
          const married = newAff >= AFFECTION_MARRY && newState.age >= 18;
          const hasChild = newState.life.hasChild;

          newState.lastRomanceMonth = romanceMonth;
          newState.money -= 5000;
          newState.careerTotalAffection = (newState.careerTotalAffection || 0) + AFFECTION_PER_DATE;
          newState.careerFamilyEvents = (newState.careerFamilyEvents || 0) + (married ? 1 : 0);
          const prevRec = newState.partnerRecords?.[pType] || { maxAff: 0, married: false };
          newState.partnerRecords = {
            ...(newState.partnerRecords || {}),
            [pType]: {
              maxAff: Math.max(prevRec.maxAff, newAff),
              married: prevRec.married || married
            }
          };
          newState.life = {
            ...newState.life,
            status: married
              ? `${pObj.name}と結婚（浮気なし・一途）`
              : `${pObj.name}と交際中 (親密度${newAff}/${AFFECTION_MAX})`,
            partnerType: pType,
            affection: newAff,
            married,
            hasChild
          };
          if (milestone?.effect === 'marry' && !newState.pendingEnding) {
            newState.pendingEnding = marriageEnding(newState, pObj.name);
          }
          if (milestone) {
            const writer = ROMANCE_FLAVOR[pType]?.[milestone.key];
            if (writer) {
              const text = `【${milestone.label}】\n` + writer(newState, pObj.name);
              newState.storyFlavor = text;
              addLogMsg(newState, text, 'story');
            }
            if (milestone.effect === 'charm' && !newState.unlockedCharms.includes('charm_lover')) {
              newState.unlockedCharms = [...newState.unlockedCharms, 'charm_lover'];
            }
            if (milestone.effect === 'mental') {
              newState.maxMental = Number((newState.maxMental + 10).toFixed(2));
            }
            if (milestone.effect === 'growth') {
              newState.maxStamina = Number((newState.maxStamina + 10).toFixed(2));
              newState.tactics = Number((newState.tactics + 60).toFixed(1));
            }
            if (milestone.effect === 'stamina') {
              newState.maxStamina = Number((newState.maxStamina + 15).toFixed(2));
            }
          }
        }
        if (newState.life.married && !newState.life.hasChild && newState.age >= 20 && nextRandom(newState) < 0.18) {
          newState.life = {
            ...newState.life,
            hasChild: true,
            childBornAge: newState.age,
            status: '愛する妻と第一子誕生（成長待ち）'
          };
          newState.careerFamilyEvents = (newState.careerFamilyEvents || 0) + 1;
          const babyMsg = '👶【第一子誕生】愛するパートナーとの間に元気な赤ちゃんが誕生！成長すれば自動でサッカーの道へ進むかも！？';
          newState.storyFlavor = babyMsg;
          addLogMsg(newState, babyMsg, 'levelup');
          if (!suppressToast) {
            pushToast('👶 第一子誕生！', 'この子が16歳になったら、自分からサッカーの道を選ぶ', 'pink');
          }
        }
        if (
          newState.age >= 16 &&
          newState.categoryId >= MEDIA_MIN_CAT &&
          newState.mental >= newState.maxMental * 0.75
        ) {
          newState.mental = Number((newState.mental - 12).toFixed(2));
          newState.fans += Math.round(15 + CATEGORIES[newState.categoryId].fanGain * 1.5);
          newState.money += Math.round(4500 + CATEGORIES[newState.categoryId].baseReward * 0.75);
          newState.careerMediaCount = (newState.careerMediaCount || 0) + 1;
        }
      }

      if (secLv >= 1 && socialOn) {
        const maxC = computeMaxCharmSlots(newState.legacyUpgrades, newState.ascensionUpgrades, newState.genomes);
        if ((newState.equippedCharms?.length || 0) < maxC) {
          const unequipped = (newState.unlockedCharms || []).find((id) => !(newState.equippedCharms || []).includes(id));
          if (unequipped) {
            newState.equippedCharms = [...(newState.equippedCharms || []), unequipped];
          }
        }
        const maxT = computeMaxTraitSlots(
          newState.ascensionCount || 0,
          newState.ascensionUpgrades,
          newState.legacyUpgrades,
          newState.breakthroughs
        );
        if ((newState.equippedTraits?.length || 0) < maxT) {
          const unequippedT = (newState.unlockedTraits || []).find((id) => !(newState.equippedTraits || []).includes(id));
          if (unequippedT) {
            newState.equippedTraits = [...(newState.equippedTraits || []), unequippedT];
          }
        }
        if (newState.stamina >= newState.maxStamina * 0.85 && newState.mental >= newState.maxMental * 0.85) {
          newState.stamina = Number((newState.stamina - 12).toFixed(2));
          newState.mental = Number((newState.mental - 10).toFixed(2));
          const myPow = getTotalRating(newState);
          const rivPow =
            newState.categoryId >= 12
              ? EURO_COUNTRIES[newState.euroCountry]?.rivalRating || 1150
              : newState.rival?.rating || 18;
          if (myPow >= rivPow * 0.94) {
            newState.rival = {
              ...(newState.rival || {}),
              winsAgainst: (newState.rival?.winsAgainst || 0) + 1,
              rating: Math.round(rivPow * 1.12 + 8)
            };
            newState.careerRivalWins = (newState.careerRivalWins || 0) + 1;
            if (newState.categoryId < 12) {
              const autoTier = RIVAL_TIERS[newState.rival?.tierIdx || 0];
              applyRivalMilestone(
                newState,
                autoTier,
                newState.rival.winsAgainst || 0,
                suppressToast ? null : pushToast
              );
            }
          }
        }
      }

      // 結婚済みの場合、時間経過で自然に第一子誕生判定
      if (newState.life.married && !newState.life.hasChild && newState.age >= 20 && nextRandom(newState) < 0.16) {
        newState.life = {
          ...newState.life,
          hasChild: true,
          childBornAge: newState.age,
          status: '愛する妻と第一子誕生（成長待ち）'
        };
        newState.careerFamilyEvents = (newState.careerFamilyEvents || 0) + 1;
        const babyMsg = '👶【第一子誕生】愛するパートナーとの間に元気な赤ちゃんが誕生！成長すれば自動でサッカーの道へ進むかも！？';
        newState.storyFlavor = babyMsg;
        addLogMsg(newState, babyMsg, 'levelup');
        if (!suppressToast) {
          pushToast('👶 第一子誕生！', 'この子が16歳になったら、自分からサッカーの道を選ぶ', 'pink');
        }
      }

      // 4月進級・進路選択（7歳ジュニア3択・12歳中学4択・15歳高校・18歳卒業後・22歳卒業）
      if (newState.month === 4) {
        const rating = getTotalRating(newState);
        const isFirstRun = newState.generation === 1 && (newState.ascensionCount || 0) === 0;
        const isJ1Challenge =
          newState.activeChallenge === 'ch_no_gear' ||
          newState.activeChallenge === 'ch_twilight_32' ||
          newState.activeChallenge === 'ch_ascetic_god';

        const resolveCareerOptions = (ageKey, heading, sub, rawOpts) => {
          // 進路ごとのチーム・学校名は周回ごとに架空の候補から選ぶ（src/data/clubNames.js）
          const opts = rawOpts.map((o) => ({
            ...o,
            clubTitle: pickClubName(
              `path_${o.id}`,
              newState.totalGenerations || newState.generation,
              newState.customClubNames,
              o.clubTitle,
              newState.hometown
            )
          }));
          // 進路を自分で決めずに済ませる設定。
          //
          // 本人の要望（2026-11-26）:
          //   「結婚相手もだが、あらかじめ決めておけばその進路に行く、みたいな要素は入れたい」
          //
          // 以前は「その選択肢のゲノムを全部 Lv5 まで育てたあと」しか効かなかったので、
          // 実質ほとんど動いていなかった。設定が ON なら常に自動で選ぶ。
          //
          //   best   : 選べる中でいちばん上のカテゴリへ（既定）
          //   genome : まだ Lv5 に達していないゲノムのルートを優先（図鑑を埋めたい人向け）
          if (newState.qolToggles?.autoCareerPath) {
            const openOpts = opts.filter((o) => o.unlocked);
            const pickFrom = openOpts.length > 0 ? openOpts : opts;
            const mode = newState.qolToggles?.autoPathMode || 'best';
            let bestOpt = [...pickFrom].reverse()[0];
            if (mode === 'genome') {
              const notMastered = [...pickFrom]
                .reverse()
                .find((o) => (newState.genomes?.[o.genomeId] || 0) < 5);
              if (notMastered) bestOpt = notMastered;
            }
            newState.careerPath = bestOpt.id;
            newState.careerPathLabel = bestOpt.shortTitle;
            newState.clubName = bestOpt.clubTitle || bestOpt.shortTitle;
            newState.clubSlot = `path_${bestOpt.id}`;
            newState.categoryId = Math.max(newState.categoryId, bestOpt.setCategoryId ?? newState.categoryId);
            enterEuroCountry(newState);
            newState.money += bestOpt.bonusMoney || 0;
            if (bestOpt.achievementId && !newState.achievements.includes(bestOpt.achievementId)) {
              newState.achievements = [...newState.achievements, bestOpt.achievementId];
            }
            const autoMsg = `🤖【自動進路決定】全進路ゲノム極意完了済みのため、最上位進路「${bestOpt.title}」へ自動進学！`;
            newState.storyFlavor = autoMsg;
            addLogMsg(newState, autoMsg, 'story');
            return null;
          }
          if (!suppressModals) {
            return {
              type: 'career',
              modal: {
                age: ageKey,
                heading,
                sub,
                options: opts,
                // 並行世界の記憶（v0.8）。前の世界を覚えていなければ null
                memory: pwCareerText(newState.parallelWorldMemory, newState, ageKey)
              }
            };
          }
          return null;
        };

        if (newState.age === 7 && !newState.triggeredEvents.includes('age7')) {
          newState.triggeredEvents = [...newState.triggeredEvents, 'age7'];
          const opts7 = [
            {
              id: 'jr_local',
              shortTitle: '地元ジュニア少年団',
              clubTitle: '蒼空FCジュニア',
              title: '地元ジュニア少年団へ入団（普通の弱小チーム）',
              unlocked: true,
              reqText: '条件なし（誰でも入団可能）',
              perkSummary: '体力回復+4%/Lv・仲間と楽しくボールを蹴る原点',
              genomeId: 'jr_local_dna',
              genomeName: '街のサッカー小僧遺伝子',
              setCategoryId: 1
            },
            {
              id: 'jr_elite',
              shortTitle: 'エリートジュニア',
              clubTitle: '蒼空エリートジュニアスクール',
              title: '地域選抜エリートジュニアコース',
              unlocked: !isFirstRun && rating >= 9,
              reqText: isFirstRun ? '第1周目は選抜落選（2周目以降・総合力9以上）' : '必要条件: 総合力 9 以上',
              perkSummary: '技術成長+4%/Lv・早期から質の高い基礎技術を習得',
              genomeId: 'jr_elite_dna',
              genomeName: '早期英才教育遺伝子',
              setCategoryId: 1
            },
            {
              id: 'jr_abroad',
              shortTitle: '幼少期海外留学',
              clubTitle: 'イベリア・キッズカンテラ',
              title: '幼少期の海外キッズ留学',
              unlocked: !isFirstRun && rating >= 16 && newState.money >= 25000,
              reqText: isFirstRun ? '第1周目は不可（2周目以降・総合16 & 2.5万円）' : '必要条件: 総合力 16 & 資金 2.5万円',
              perkSummary: '全成長+3.5%/Lv・小学生から世界のカンテラで揉まれる',
              genomeId: 'jr_abroad_dna',
              genomeName: '幼少期海外カンテラ遺伝子',
              setCategoryId: 2
            }
          ];
          const res7 = resolveCareerOptions(
            7,
            '7歳・小学校入学＆ジュニアチーム選択',
            `現在の総合力: ${formatNum(rating, 1)}（未コンプ進路がある場合は手動選択）`,
            opts7
          );
          if (res7) return res7;
        } else if (newState.age === 12 && !newState.triggeredEvents.includes('age12')) {
          newState.triggeredEvents = [...newState.triggeredEvents, 'age12'];
          const opts12 = [
            {
              id: 'local_jhs',
              shortTitle: '地元弱小中学部',
              clubTitle: '蒼空市立第一中学サッカー部',
              title: '地元公立中学校サッカー部（普通の弱小部活）',
              unlocked: true,
              reqText: '条件なし（1周目はここからスタート）',
              perkSummary: '格上戦力+4%/Lv・出場機会が豊富で雑草魂が育つ',
              genomeId: 'grassroots_dna',
              genomeName: '雑草魂の遺伝子',
              setCategoryId: 2
            },
            {
              id: 'regional_jhs',
              shortTitle: '地域強豪クラブ',
              clubTitle: '蒼空ユナイテッドJY（強豪）',
              title: '地域強豪ジュニアユースクラブ',
              unlocked: !isFirstRun && rating >= 15,
              reqText: isFirstRun ? '第1周目は入団テスト落選（総合力15以上）' : '必要条件: 総合力 15 以上',
              perkSummary: '身体・決定成長+3.5%/Lv・激しいレギュラー争いで鍛える',
              genomeId: 'regional_jhs_dna',
              genomeName: '地域強豪クラブ遺伝子',
              setCategoryId: 2
            },
            {
              id: 'j_jy',
              shortTitle: 'J下部JY',
              clubTitle: '蒼空FCジュニアユース',
              title: 'Jクラブ下部ジュニアユース合格',
              unlocked: !isFirstRun && rating >= 22,
              reqText: isFirstRun ? '第1周目は選考落選（総合力22以上）' : '必要条件: 総合力 22 以上',
              perkSummary: '技術・戦術成長+3.5%/Lv・プロ予備軍のエリート指導',
              genomeId: 'j_elite_dna',
              genomeName: 'J下部JYエリート遺伝子',
              achievementId: 'jy_pass',
              setCategoryId: 3
            },
            {
              id: 'brazil_ryugaku',
              shortTitle: '海外ジュニア留学',
              clubTitle: 'サンパウロ育成FC',
              title: '海外ジュニアサッカー留学（南米・欧州）',
              unlocked: !isFirstRun && rating >= 30 && newState.money >= 50000,
              reqText: isFirstRun ? '第1周目は不可（総合30 & 資金5万円）' : '必要条件: 総合力 30 & 資金 5万円',
              perkSummary: '技術成長+4%/Lv・ストリートサッカーの閃きを体得',
              genomeId: 'brazil_ginga_dna',
              genomeName: '海外ジュニア留学ジンガ遺伝子',
              setCategoryId: 3
            }
          ];
          if ((newState.ascensionCount || 0) >= 1) {
            opts12.push({
              id: 'world_acad_12',
              shortTitle: '世界アカデミー',
              clubTitle: 'ワールド・ワンダーキッズ学院',
              title: '【第2転生解禁】世界エリート神童アカデミー',
              unlocked: true,
              reqText: '上位転生特典（能力ハードルなし・即入団可）',
              perkSummary: '全成長+3%/Lv & 上限上昇・世界最高峰の早熟英才教育',
              genomeId: 'world_acad_12_dna',
              genomeName: '世界神童アカデミー遺伝子',
              setCategoryId: 5
            });
          }
          const res12 = resolveCareerOptions(
            12,
            '12歳・中学年代の進路選択（Lv.5でアーカイブ移行後も微成長継続）',
            `現在の総合力: ${formatNum(rating, 1)}`,
            opts12
          );
          if (res12) return res12;
        } else if (newState.age === 15 && !newState.triggeredEvents.includes('age15')) {
          newState.triggeredEvents = [...newState.triggeredEvents, 'age15'];
          const opts15 = [
            {
              id: 'underdog_hs',
              shortTitle: '地元公立弱小高校',
              clubTitle: '県立蒼空高校サッカー部',
              title: '地元公立弱小高校サッカー部（初戦敗退常連校）',
              unlocked: true,
              reqText: '条件なし（1周目は公立校の補欠〜レギュラーへ）',
              perkSummary: 'カップ優勝で全能力上限が伸びる三冠遺伝子が覚醒',
              genomeId: 'underdog_hero_dna',
              genomeName: '公立弱小校の三冠遺伝子',
              setCategoryId: 4
            },
            {
              id: 'elite_youth',
              shortTitle: '名門Jユース',
              clubTitle: '蒼空FCユース（U-18）',
              title: '名門Jクラブユース・全国強豪校',
              unlocked: !isFirstRun && rating >= 40,
              reqText: isFirstRun ? '第1周目はセレクション落選（総合力40以上）' : '必要条件: 総合力 40 以上',
              perkSummary: '全戦力+3%/Lv・最高峰の育成環境でプロ入りを目指す',
              genomeId: 'famous_youth_dna',
              genomeName: '名門王者の遺伝子',
              achievementId: 'youth_elite',
              setCategoryId: 5
            },
            {
              id: 'overseas_acad',
              shortTitle: '海外アカデミー',
              clubTitle: '欧州・南米留学アカデミー',
              title: '欧州・南米アカデミー単身留学',
              unlocked: !isFirstRun && rating >= 60 && newState.money >= 120000,
              reqText: isFirstRun ? '第1周目は不可（総合60 & 資金12万円）' : '必要条件: 総合力 60 & 資金 12万円',
              perkSummary: '決・身成長+3.5%/Lv・若くして世界の強度を体感',
              genomeId: 'overseas_wild_dna',
              genomeName: '越境者の野性遺伝子',
              setCategoryId: 5
            }
          ];
          if ((newState.totalGenerations || newState.generation) >= 3 || (newState.ascensionCount || 0) >= 1) {
            opts15.push({
              id: 'spain_cantera',
              shortTitle: 'スペイン留学',
              clubTitle: 'イベリア・ラ・カンテラ',
              title: '【3周目解禁】スペイン名門カンテラ留学',
              unlocked: rating >= 95 && newState.money >= 250000,
              reqText: '必要条件: 総合力 95 & 資金 25万円',
              perkSummary: '戦・技成長+4%/Lv・世界最高峰のポジショナルプレーを習得',
              genomeId: 'spain_cantera_dna',
              genomeName: 'ティキ・タカの遺伝子',
              setCategoryId: 5
            });
          }
          if ((newState.ascensionCount || 0) >= 1) {
            opts15.push({
              id: 'galaxy_cantera_15',
              shortTitle: '銀河系カンテラ',
              clubTitle: 'ギャラクシーU-18特別カンテラ',
              title: '【第2転生解禁】銀河系ユースカンテラ特別生',
              unlocked: true,
              reqText: '上位転生特典（能力ハードルなし・即入団可）',
              perkSummary: '全戦力+3%/Lv & 上限上昇・異次元のユース黄金世代',
              genomeId: 'galaxy_cantera_15_dna',
              genomeName: '銀河系カンテラ遺伝子',
              setCategoryId: 8
            });
          }
          const res15 = resolveCareerOptions(
            15,
            '15歳・高校年代の進路選択（Lv.5でアーカイブ移行後も微成長継続）',
            `現在の総合力: ${formatNum(rating, 1)} / 資金: ${formatYen(newState.money)}`,
            opts15
          );
          if (res15) return res15;
        } else if (newState.age === 18 && !newState.triggeredEvents.includes('age18')) {
          newState.triggeredEvents = [...newState.triggeredEvents, 'age18'];
          const bonusG = Math.round(12000 + rating * 350);
          const alreadyPro = newState.categoryId >= 9;

          const opts18 = [
            {
              id: 'uni_club',
              shortTitle: '大学サッカー部',
              clubTitle: '東都体育大学蹴球部',
              title: '大学サッカー部へ進学（知性派ゲノム育成・高能力でも選択可）',
              unlocked: true,
              reqText: '条件なし（戦術眼と知性派遺伝子を極める進路）',
              perkSummary: '戦術成長+3.5%/Lv・勝敗と戦術練習で「大卒知性派遺伝子」が確実に育つ',
              genomeId: 'university_iq_dna',
              genomeName: '大卒知性派の遺伝子',
              bonusMoney: bonusG,
              setCategoryId: alreadyPro ? newState.categoryId : 6
            },
            {
              id: 'jfl_path',
              shortTitle: 'JFL・社会人挑戦',
              clubTitle: '蒼空FC（JFL/社会人トップ）',
              title: '社会人・JFLクラブ入団（ハングリー挑戦）',
              unlocked: !isFirstRun && rating >= 65,
              reqText: isFirstRun ? '第1周目は入団テスト落選（総合力65以上）' : '必要条件: 総合力 65 以上',
              perkSummary: '身・決成長+3.5%/Lv・実戦の泥臭い勝負で這い上がる',
              genomeId: 'jfl_hungry_dna',
              genomeName: 'ハングリー精神の遺伝子',
              bonusMoney: bonusG,
              setCategoryId: alreadyPro ? newState.categoryId : 7
            },
            {
              id: 'pro_direct',
              shortTitle: 'Jリーグプロ契約',
              clubTitle: '蒼空FC（Jリーグプロ）',
              title: alreadyPro ? 'Jリーグ・プロキャリア本格飛躍！' : 'J3〜J2クラブと念願のプロ契約締結！',
              unlocked: !isFirstRun && (alreadyPro || rating >= 165),
              reqText: isFirstRun ? '第1周目はプロ全滅（総合力165以上）' : '必要条件: 総合力 165 以上',
              perkSummary: '20歳まで若手成長+5%/Lv＆プロ賞金獲得',
              genomeId: 'young_pro_dna',
              genomeName: '若きプロフェッショナル遺伝子',
              achievementId: 'j_leaguer',
              bonusMoney: Math.round(bonusG * 1.5),
              setCategoryId: alreadyPro ? newState.categoryId : 9
            }
          ];

          if (!isJ1Challenge) {
            if ((newState.totalGenerations || newState.generation) >= 4 || (newState.ascensionCount || 0) >= 1) {
              opts18.push({
                id: 'euro_trial',
                shortTitle: '欧州2部単身挑戦',
                clubTitle: '欧州2部チャレンジャーFC',
                title: '【4周目解禁】欧州2部クラブ単身トライアウト挑戦',
                unlocked: rating >= 220 && newState.money >= 450000,
                reqText: '必要条件: 総合力 220 & 資金 45万円',
                perkSummary: '全戦力+3%/Lv・18歳から欧州の過酷な競争へ飛び込む',
                genomeId: 'euro_survival_dna',
                genomeName: '欧州サバイバル遺伝子',
                bonusMoney: bonusG * 2,
                setCategoryId: 10
              });
            }
            if ((newState.ascensionCount || 0) >= 1) {
              opts18.push({
                id: 'euro_top_18',
                shortTitle: '欧州メガ即戦力',
                clubTitle: '欧州1部メガクラブ',
                title: '【第2転生解禁】欧州メガクラブ即戦力プロ契約',
                unlocked: true,
                reqText: '上位転生特典（能力ハードルなし・即契約可）',
                perkSummary: '年俸+5%/Lv & 上限上昇・18歳から欧州トップリーグ主力へ',
                genomeId: 'euro_top_18_dna',
                genomeName: '欧州メガクラブ即戦力遺伝子',
                bonusMoney: bonusG * 4,
                setCategoryId: 12
              });
            }
          }

          const res18 = resolveCareerOptions(
            18,
            '18歳・高校卒業後のキャリア選択',
            `現在の総合力: ${formatNum(rating, 1)}（祝儀 +${formatYen(bonusG)}）`,
            opts18
          );
          if (res18) return res18;
        } else if (
          newState.age === 22 &&
          newState.careerPath === 'uni_club' &&
          !newState.triggeredEvents.includes('grad22')
        ) {
          newState.triggeredEvents = [...newState.triggeredEvents, 'grad22'];
          if (newState.generation === 1 && (newState.ascensionCount || 0) === 0) {
            newState.isRetired = true;
            newState.unlocks.reincarnateTab = true;
            checkGenomeAwakening(newState);
            addLogMsg(
              newState,
              '【22歳4月・運命の夜】大学卒業後のプロテストにすべて落ち、雨の夜道で暴走トラックに跳ねられた――意識が5歳の春へ巻き戻る！',
              'story'
            );
            return {
              type: 'truck',
              modal: {
                heading: '💥 22歳4月・プロ全滅からの強制タイムリープ（第1周目完結）',
                paragraphs: [
                  `弱小校から大学サッカー部まで這い上がった「${newState.playerName}」だったが、Jクラブの入団テストはすべて不合格に終わった。`,
                  '雨の夜道、信号無視のトラックのヘッドライトが視界を白く染め――次の瞬間、懐かしい小学校のチャイムが耳に響く。',
                  '「…えっ、5歳に戻ってる！？ 記憶も知識も残ったままだ…！ 今度こそ絶対にプロの頂点へ行く！」'
                ]
              }
            };
          } else {
            newState.careerPath = 'jfl_path';
            newState.careerPathLabel = '大卒・社会人/プロ挑戦';
            if (newState.categoryId < 7) {
              newState.categoryId = 7;
              setClubBySlot(newState, 'cat7', CATEGORIES[7].clubDefault);
            }
            addLogMsg(
              newState,
              '🎓【22歳4月・大学卒業】大学サッカー部を卒業し、社会人・Jリーグの舞台へ羽ばたいた！',
              'story'
            );
          }
        }
      }

      // 30歳以降の衰え。
      //
      // 以前は「絶対値」で削っていたため（40歳で年2.9ポイント）、
      // 能力が1000あっても年0.3%しか落ちず、60歳で銀河系リーグに
      // 居座れてしまった。本人指摘「60歳とかで欧州銀河系とかはさすがにあり得ない」。
      //
      // 割合で削る形に変え、年齢の2乗で加速させる。
      //   30歳 年3% / 35歳 年25% / 40歳 年60% / 45歳 年86% / 50歳 年97%
      // 長く現役を続けたいなら、衰え緩和（ED5・CH5・ゲノム・隠しゲノム）を
      // 積む必要がある、という設計にする。
      if (newState.age >= 30) {
        if (newState.age >= 35) {
          newState.careerVeteranMonths = (newState.careerVeteranMonths || 0) + 1;
        }
        const decayYears = newState.age - 29;
        const secretCut = newState.secretGenomes?.includes('secret_veteran_iron') ? 0.5 : 1.0;
        const kingCut = Math.max(0.25, 1 - (g.king_eternal_dna || 0) * 0.1);
        const fusedKingCut = fused.includes('fused_eternal_king') ? 0.35 : 1.0;
        const ed5Cut = newState.unlockedEndings?.includes('ed_eternal_50') ? 0.7 : 1.0;
        const ch5Cut = newState.completedChallenges?.includes('ch_twilight_32') ? 0.55 : 1.0;
        const totalDecayMult = secretCut * kingCut * fusedKingCut * ed5Cut * ch5Cut;

        // 月あたりの減少率。年齢の2乗で効くので、歳を取るほど一気に落ちる
        const monthlyRate = Math.min(0.5, (0.002 + decayYears * decayYears * 0.0006) * totalDecayMult);
        // 落ちる先は「その年齢の上限」まで。
        // 上限（computeIndividualStatCaps の ageCapMult）が歳とともに落ちるので、
        // ここは上限へ収束させる役。上限より下では削らない
        // ＝「衰えたぶんは練習で維持できるが、器を超えては戻せない」形にする。
        const shrink = (v, mult, capV) =>
          Number(
            Math.max(Math.min(v, capV), Math.max(1.0, v * (1 - monthlyRate * mult))).toFixed(3)
          );
        const capOf = (key) => newState.statCaps?.[key] || 1;
        newState.stats.phy = shrink(newState.stats.phy, 1.0, capOf('phy'));
        newState.stats.tec = shrink(newState.stats.tec, 0.42, capOf('tec'));
        newState.stats.sht = shrink(newState.stats.sht, 0.42, capOf('sht'));
        // 戦術眼は経験なので落ちにくいが、まったく落ちないわけでもない
        newState.stats.iq = shrink(newState.stats.iq, 0.18, capOf('iq'));
        newState.maxStamina = Number(Math.max(15, newState.maxStamina - 0.18 * totalDecayMult).toFixed(2));
        if (newState.stamina > newState.maxStamina) {
          newState.stamina = newState.maxStamina;
        }
      }

      // 宿敵ティア更新
      let targetTier = 0;
      for (const rt of RIVAL_TIERS) {
        if (newState.categoryId >= rt.minCat) targetTier = rt.tier;
      }
      if ((newState.rival?.tierIdx || 0) < targetTier) {
        const nextRt = RIVAL_TIERS[targetTier];
        newState.rival = {
          tierIdx: targetTier,
          rating: nextRt.baseRating,
          winsAgainst: 0
        };
        const rMsg = `⚔️【新たな宿敵出現】${nextRt.alias}「${nextRt.name}」が立ちはだかる！${nextRt.quote}`;
        newState.storyFlavor = rMsg;
        addLogMsg(newState, rMsg, 'story');
        if (!suppressToast) {
          pushToast(`⚔️ 新宿敵：${nextRt.name}`, nextRt.alias, 'rose');
        }
      }

      // ランダム人生イベント
      triggerRandomLifeEvent(newState);

      // AUTO練習実行
      if (newState.unlocks.autoFeature && newState.autoActions.length > 0) {
        const isBtBanned = chBans(newState, 'bt');
        if (!isBtBanned && (newState.legacyUpgrades?.auto_drill_switcher || 0) >= 1) {
          newState.autoActions = computeOptimalAutoList(newState);
        }
        const schedLv = isGearBanned ? 0 : newState.upgrades?.ai_schedule || 0;
        const memLv = newState.legacyUpgrades?.tactical_memory || 0;
        const smartBonus = !isBtBanned && newState.breakthroughs?.smart_auto_all ? 1 : 0;
        const divineOverdrive = newState.ascensionUpgrades?.divine_auto_overdrive || 0;
        const autoLoops = 1 + schedLv + memLv + smartBonus + divineOverdrive;

        for (let loop = 0; loop < autoLoops; loop++) {
          for (const actId of newState.autoActions) {
            if (!isBtBanned && newState.breakthroughs?.smart_auto_all) {
              const dObj = DRILLS_DEF.find((d) => d.id === actId);
              if (dObj) {
                const isPrimaryMax = (newState.stats[dObj.primaryStat] || 0) >= (newState.statCaps[dObj.primaryStat] || 10);
                const isSecondaryMax = dObj.secondaryStat
                  ? (newState.stats[dObj.secondaryStat] || 0) >= (newState.statCaps[dObj.secondaryStat] || 10)
                  : true;
                const anyUncapped = DRILLS_DEF.some(
                  (d) =>
                    newState.unlocks[d.id] &&
                    ((newState.stats[d.primaryStat] || 0) < (newState.statCaps[d.primaryStat] || 10) ||
                      (d.secondaryStat &&
                        (newState.stats[d.secondaryStat] || 0) < (newState.statCaps[d.secondaryStat] || 10)))
                );
                if (isPrimaryMax && isSecondaryMax && anyUncapped) continue;
              }
            }
            executeDrillInternal(newState, actId, suppressToast);
          }
        }
      }

      // クラブから入るお金。学生はお小遣い（仕送り）、社会人リーグ以上は年俸の月割り。
      // シーズン（年齢）かカテゴリが変わったら契約を決め直す（src/data/seasonCalendar.js）
      // スポンサー契約などでお金の倍率が変わったときも、その月から年俸に反映する（v0.7.1）
      const moneyMult = Math.round(computeMoneyMult(newState) * 1000) / 1000;
      if (
        !newState.contract ||
        newState.contract.catId !== newState.categoryId ||
        newState.contract.age !== newState.age ||
        (newState.contract.kind === '年俸' && newState.contract.moneyMult !== moneyMult)
      ) {
        const cc = CATEGORIES[newState.categoryId];
        newState.contract = clubContract({
          catId: newState.categoryId,
          age: newState.age,
          baseReward: cc?.baseReward,
          rating: getTotalRating(newState),
          reqRating: cc?.reqRating,
          lastSeason: newState.lastSeason,
          moneyMult
        });
      }
      // ZONE中は年俸の月割りが1.6倍（v0.7.1 まで勝利給の側に掛かっていた）。お小遣い・仕送りには掛けない
      const paid = Math.round(
        newState.contract.monthly * (newState.contract.kind === '年俸' && (newState.zoneFeverMonths || 0) > 0 ? 1.6 : 1)
      );
      newState.money += paid;
      // 今シーズンにクラブから入ったお金の内訳（資金の説明に出す。計測にも使う）
      if (newState.seasonIncome?.age !== newState.age) newState.seasonIncome = { age: newState.age, salary: 0, bonus: 0 };
      newState.seasonIncome = { ...newState.seasonIncome, salary: newState.seasonIncome.salary + paid };

      // 公式戦。v0.7 から年間カレンダーどおり月に数試合（src/data/seasonCalendar.js）。
      // v0.6 までは2ヶ月に1試合で、6月と12月がカップ戦だった。
      playMonthFixtures(newState, { suppressToast, compactLog });
      // 学生年代の総合力によるスカウト（上位転生後はどこからでも）
      tryScoutPromotion(newState, suppressToast);

      // 限界年齢到達 または 衰えによる戦力限界による現役引退
      const postDecayRating = getTotalRating(newState);
      // 引退は「年齢」ではなく「どこも契約してくれなくなったとき」。
      // 衰えて降格を続け、最下層でも通用しなくなったら現役生活が終わる。
      // docs/GAME_DESIGN.md §18
      //
      // ただし「最下層まで落ちるのを待つ」だけだと、実測で引退しなかった。
      // 衰えても戦術眼（iq）は落ちにくいので総合力が 6 前後で下げ止まり、
      // 地域ジュニアの要求（6.5×0.72=4.68）を割らずに 71歳まで現役が続いた。
      //
      // 現実のほうが近い: 最下層に落ちるより前に、
      // 「ピーク時の何割まで落ちたか」でオファーが来なくなる。
      // 33歳以降、ピークの4割を切ったらどこも契約しない。
      // 衰え緩和を積めば低下そのものが遅くなるので、その人は長く現役でいられる。
      const careerPeak = Math.max(newState.peakRatingReached || 0, postDecayRating);
      const declineRatio = careerPeak > 0 ? postDecayRating / careerPeak : 1;
      // 任意タイムリープを選んだ場合。年齢も成績も問わない
      const selfEnded = Boolean(newState.endLifeRequested);
      // その年齢で所属できる最低カテゴリにも残れなくなったら引退。
      // 以前は「カテゴリ0まで落ちたら」だったので、40歳が中学の部活に
      // 所属したまま現役を続けられてしまっていた。
      const ageFloorCat = minCategoryForAge(newState.age);
      const floorReq = CATEGORIES[ageFloorCat]?.reqRating ?? 0;
      const noContract =
        newState.age >= 24 &&
        ((newState.categoryId <= ageFloorCat &&
          postDecayRating < Math.max(CONTRACT_FLOOR_RATING, floorReq * contractKeepRatio(newState.age))) ||
          (newState.age >= 33 && declineRatio < 0.4) ||
          // 社会人リーグで2シーズン続けて勝点が降格ライン未満（closeSeason）
          Boolean(newState.contractExpired));
      // 肉体の限界。
      //
      // 「ピークの4割」だけだと、弱いキャリアほど引退しない。
      // ピークが 7 なら 2.8 を割るまで契約が続いてしまい、実測で64歳まで
      // 地域ジュニアに居座った。低いピークは低下率も小さいので当然である。
      //
      // maxRetireAge（＝鉄人の肉体遺伝子などで伸びる現役寿命）に 12年の
      // 猶予を足したところを限界にする。素なら 28+12=40歳、
      // 鉄人をMAXまで積めば 58+12=70歳。寿命強化に意味が出る形にする。
      const hardAgeLimit = newState.age >= Math.max(40, (newState.maxRetireAge || 28) + 12);
      // CH9 ガラスの膝（v0.8）
      const glassKnee = newState.activeChallenge === 'ch_glass_knee' && newState.age >= 25;

      if ((noContract || hardAgeLimit || selfEnded || glassKnee) && !newState.isRetired) {
        newState.isRetired = true;
        newState.unlocks.reincarnateTab = true;
        checkGenomeAwakening(newState);
        const genNum = newState.totalGenerations || newState.generation;
        const finalCatName = CATEGORIES[newState.categoryId].name;
        const retireReason = selfEnded
          ? '任意タイムリープを選び'
          : noContract && newState.contractExpired
          ? '社会人リーグでも2シーズン続けて勝点が届かず、契約の話が来なくなり'
          : noContract
          ? `どのクラブからも契約の話が来なくなり（ピーク総合${formatNum(newState.peakRatingReached, 1)}→${formatNum(postDecayRating, 1)}）`
          : glassKnee
          ? '25歳の春、膝が限界を迎え'
          : `肉体の限界（${newState.age}歳）を迎え`;
        addLogMsg(
          newState,
          `【現役引退・輪廻の刻】${newState.age}歳で${retireReason}現役を引退。再び5歳の春へ意識が引き戻されていく――！`,
          'story'
        );

        // 周回数に応じて語りが変わる（src/data/flavorText.js）。
        // 同じ文章を何十回も読ませないためでもあるが、
        // 「何度もやり直している人間がどう変質していくか」そのものが物語になる。
        let storyParas;
        try {
          storyParas = timeLeapFlavor(newState, calculateLegacyGain(newState)).split('\n');
          const pwRetire = pwRetireText(newState.parallelWorldMemory, newState, finalCatName);
          if (pwRetire) storyParas = [...storyParas, '', ...pwRetire.split('\n')];
        } catch {
          storyParas = [
            `第${genNum}周目のキャリアを全うした「${newState.playerName}」（最終所属: ${finalCatName} / ピーク総合力 ${formatNum(newState.peakRatingReached, 1)}）。`,
            `${newState.age}歳で${retireReason}スパイクを置き、数多のプレースタイルと知識・記憶を次の輪廻へ託す。`
          ];
        }

        return {
          type: 'truck',
          modal: {
            heading: `⏳ ${newState.age}歳・現役引退とタイムリープの刻（第${genNum}周目完結）`,
            paragraphs: storyParas,
            // その生涯の成績。年ごとの表はモーダル側で折りたためるようにする
            career: {
              gen: genNum,
              age: newState.age,
              club: finalCatName,
              pos: newState.position,
              matches: newState.matchesPlayed || 0,
              wins: newState.wins || 0,
              goals: newState.goals || 0,
              assists: newState.assists || 0,
              cleanSheets: newState.cleanSheets || 0,
              moms: newState.momCount || 0,
              peak: Number((newState.peakRatingReached || 0).toFixed(1)),
              fans: newState.fans || 0
            },
            seasons: [...(newState.seasonLog || [])],
            // 自分でタイムリープを選んだ人生。自動タイムリープでも閉じずに成績を見せる
            manual: selfEnded
          }
        };
      }

      checkGenomeAwakening(newState);
      return null;
    },
    [
      executeDrillInternal,
      playMonthFixtures,
      tryScoutPromotion,
      closeSeason,
      checkGenomeAwakening,
      triggerRandomLifeEvent,
      pushToast
    ]
  );

  // 裏から戻ったときにまとめて進めてよいか（一時停止中・モーダルを開いている間は進めない）
  catchUpBlockedRef.current = Boolean(
    isPaused || careerChoiceModal || truckEventModal || creatorModal.open || tutorialModalOpen
  );

  // --- メインゲームループ（2x / 4x / 8x対応） ---
  useEffect(() => {
    if (
      isPaused ||
      isPageHidden ||
      gameState.isRetired ||
      careerChoiceModal ||
      truckEventModal ||
      creatorModal.open ||
      tutorialModalOpen
    ) {
      return;
    }

    // 100倍速だけは「1ティックで複数月」。間隔を詰めると再レンダーが追いつかない
    const isTurbo = gameSpeed >= TURBO_SPEED;
    const tickMs = isTurbo ? TURBO_TICK_MS : Math.max(125, Math.floor(1000 / gameSpeed));
    const steps = isTurbo ? TURBO_STEPS : 1;

    const timer = setInterval(() => {
      setGameState((prev) => {
        if (prev.isRetired) return prev;
        // 1周目のチュートリアルの吹き出しを読んでいる間も止める
        if (tutorialBlockRef.current) return prev;
        // 新機能の解放モーダルを読んでいる間も止める
        if (prev.pendingUnlocks) return prev;
        // エンディングの本文を読んでいる間も止める
        if (prev.pendingEnding) return prev;
        // モーダル待ちの間は時間を進めない。
        // 依存配列（careerChoiceModal 等）だけに頼ると、モーダルを開く
        // useEffect が走るまでの1ティック分で次の月が進み、せっかく積んだ
        // pendingModal が上書きで消えることがある。
        if (prev.pendingModal) return prev;
        const next = cloneStateForTick(prev);
        // advanceOneMonth の戻り値（進路選択・タイムリープ）は state に載せて運ぶ。
        // setGameState の updater は非同期に実行されるため、外側のローカル変数へ
        // 書いて直後に読む形では常に null になり、モーダルが永久に捨てられる。
        // 返ってきたときだけ積む。null で上書きしない。
        for (let i = 0; i < steps; i++) {
          if (next.isRetired || next.pendingUnlocks || next.pendingEnding) break;
          // 100倍速で1ティックに10回ぶんのトーストが飛ぶと画面が埋まる
          const requested = advanceOneMonth(next, {
            suppressToast: isTurbo && i > 0,
            // 2倍速以上は試合ごとのログを月のまとめ1行にする（spec5 §2-1-2。倍速の段を変えたので閾値も合わせた）
            compactLog: isTurbo || gameSpeed >= 2
          });
          if (requested) {
            next.pendingModal = requested;
            break;
          }
        }
        return next;
      });
    }, tickMs);

    return () => clearInterval(timer);
  }, [
    isPaused,
    isPageHidden,
    gameSpeed,
    gameState.isRetired,
    careerChoiceModal,
    truckEventModal,
    creatorModal.open,
    tutorialModalOpen,
    advanceOneMonth
  ]);

  // --- 手動練習クリック ---
  const handleDrillClick = (drillId) => {
    setGameState((prev) => {
      if (prev.isRetired) return prev;
      const next = {
        ...prev,
        stats: { ...prev.stats },
        mastery: { ...prev.mastery },
        unlocks: { ...prev.unlocks },
        tacticalMastery: { ...prev.tacticalMastery },
        careerDrillCounts: { ...prev.careerDrillCounts }
      };
      const ok = executeDrillInternal(next, drillId, false);
      if (!ok) return prev;
      checkGenomeAwakening(next);
      // 1周目のチュートリアル Step 2（練習ボタン）は、実際に1回練習したら終わる
      const tDone = next.tutorialDone || [];
      if (isTutorialLife(next) && tDone.includes(1) && !tDone.includes(2)) next.tutorialDone = [...tDone, 2];
      return next;
    });
  };

  // --- AUTOトグル ---
  const toggleAutoDrill = (drillId) => {
    setGameState((prev) => {
      if (prev.activeChallenge === 'ch_pure_body' && (drillId === 'tactics_video' || drillId === 'mental_image')) {
        return prev;
      }
      const exists = prev.autoActions.includes(drillId);
      if (exists) {
        return { ...prev, autoActions: prev.autoActions.filter((id) => id !== drillId) };
      }
      if (prev.autoActions.length >= prev.maxAutoSlots) {
        return { ...prev, autoActions: [...prev.autoActions.slice(1), drillId] };
      }
      return { ...prev, autoActions: [...prev.autoActions, drillId] };
    });
  };

  // --- 道具・自己投資アップグレード購入（1x / 10x / MAX統一） ---
  const buyUpgrade = (upg) => {
    setGameState((prev) => {
      if (chBans(prev, 'gear')) return prev;
      const curLv = prev.upgrades?.[upg.id] || 0;
      const maxLv = upg.maxLv || 99;
      if (curLv >= maxLv) return prev;

      const calc = calcBulkPurchase(
        curLv,
        maxLv,
        buyAmount,
        prev.money,
        prev.tactics,
        upg.baseG,
        upg.basePt,
        upg.growth
      );
      if (calc.count === 0) return prev;

      const nextUpgrades = { ...prev.upgrades, [upg.id]: calc.nextLv };
      const nextManualMarks = markManualBuy(prev.manualBuyMax, upg.id, calc.nextLv);
      const memLv = prev.legacyUpgrades?.tactical_memory || 0;
      const schedLv = nextUpgrades.ai_schedule || 0;
      const nextMaxAuto = prev.breakthroughs?.smart_auto_all
        ? 5
        : Math.min(5, 1 + memLv + Math.min(4, schedLv));

      let nextAutoActions = [...prev.autoActions];
      if (upg.id === 'ai_schedule' && prev.unlocks.autoFeature) {
        for (const id of ALL_DRILL_IDS) {
          if (prev.unlocks[id] && !nextAutoActions.includes(id) && nextAutoActions.length < nextMaxAuto) {
            nextAutoActions.push(id);
          }
        }
      }

      const next = {
        ...prev,
        money: prev.money - calc.totalG,
        tactics: Number((prev.tactics - calc.totalPt).toFixed(1)),
        upgrades: nextUpgrades,
        manualBuyMax: nextManualMarks,
        maxAutoSlots: nextMaxAuto,
        autoActions: nextAutoActions,
        maxStamina: upg.id === 'agility_gear' ? prev.maxStamina + 4 * calc.count : prev.maxStamina
      };
      addLogMsg(next, `🛒【道具強化】「${upg.name}」Lv.${calc.nextLv}（+${calc.count}Lv）`, 'info');
      return next;
    });
  };

  // --- 永続ブレイクスルー購入 ---
  const buyBreakthrough = (bt) => {
    setGameState((prev) => {
      if (chBans(prev, 'bt')) return prev;
      if (prev.breakthroughs?.[bt.id]) return prev;
      if (prev.money < bt.costMoney || prev.tactics < bt.costTactics) return prev;

      const nextBt = { ...(prev.breakthroughs || {}), [bt.id]: true };
      const nextUnlocks = { ...prev.unlocks };
      let nextAuto = [...prev.autoActions];
      let nextMaxAuto = prev.maxAutoSlots;

      if (bt.id === 'smart_auto_all') {
        nextUnlocks.autoFeature = true;
        nextMaxAuto = 5;
        nextAuto = ALL_DRILL_IDS.filter((id) => nextUnlocks[id]);
      }

      const next = {
        ...prev,
        money: prev.money - bt.costMoney,
        tactics: Number((prev.tactics - bt.costTactics).toFixed(1)),
        breakthroughs: nextBt,
        manualBuyMax: markManualBuy(prev.manualBuyMax, bt.id, 1),
        unlocks: nextUnlocks,
        autoActions: nextAuto,
        maxAutoSlots: nextMaxAuto,
        maxTraitSlots: computeMaxTraitSlots(
          prev.ascensionCount || 0,
          prev.ascensionUpgrades,
          prev.legacyUpgrades,
          nextBt
        )
      };
      addLogMsg(next, `⚡【永続ブレイクスルー解放】「${bt.name}」を習得！（一次転生後も永続保持）`, 'levelup');
      pushToast(`⚡ ブレイクスルー解放！`, `${bt.name}：${bt.short}`, 'amber');
      return next;
    });
  };

  // --- 趣味アップグレード購入（1x / 10x / MAX統一・記憶永続） ---
  const buyHobby = (hb) => {
    setGameState((prev) => {
      if (chBans(prev, 'social')) return prev;
      const curLv = prev.hobbies?.[hb.id] || 0;
      const maxLv = hb.maxLv || 5;
      if (curLv >= maxLv) return prev;

      const calc = calcBulkPurchase(
        curLv,
        maxLv,
        buyAmount,
        prev.money,
        prev.tactics,
        hb.baseG,
        hb.basePt,
        hb.growth
      );
      if (calc.count === 0) return prev;

      const next = {
        ...prev,
        money: prev.money - calc.totalG,
        tactics: Number((prev.tactics - calc.totalPt).toFixed(1)),
        hobbies: { ...(prev.hobbies || {}), [hb.id]: calc.nextLv },
        careerHobbyTotalLv: (prev.careerHobbyTotalLv || 0) + calc.count,
        maxStamina: hb.id === 'cooking' ? prev.maxStamina + 8 * calc.count : prev.maxStamina,
        maxMental: hb.id === 'golf' ? prev.maxMental + 6 * calc.count : prev.maxMental
      };
      addLogMsg(next, `🎨【趣味知識習得】「${hb.name}」Lv.${calc.nextLv}（タイムリープ後も永続継承）`, 'story');
      checkGenomeAwakening(next);
      return next;
    });
  };

  // --- 前の人生の記憶で稼ぐ（1x / 10x / MAX統一・記憶永続） ---
  const upgradeForesight = (defId) => {
    const def = FORESIGHT_DEF.find((d) => d.id === defId);
    if (!def) return;
    setGameState((prev) => {
      if (chBans(prev, 'invest')) return prev;
      const curLv = prev[def.id] || 0;
      if (curLv >= def.maxLv) return prev;
      const calc = calcBulkPurchase(
        curLv,
        def.maxLv,
        buyAmount,
        prev.money,
        prev.tactics,
        def.baseG,
        def.basePt,
        def.growth
      );
      if (calc.count === 0) return prev;

      const next = {
        ...prev,
        money: prev.money - calc.totalG,
        tactics: Number((prev.tactics - calc.totalPt).toFixed(1)),
        [def.id]: calc.nextLv,
        manualBuyMax: { ...(prev.manualBuyMax || {}), [def.id]: calc.nextLv }
      };
      addLogMsg(next, `${def.icon}【${def.name}】Lv.${calc.nextLv}（${def.short}）`, 'levelup');
      pushToast(`${def.icon} ${def.name} Lv.${calc.nextLv}`, def.short, 'amber');
      return next;
    });
  };

  // --- ファン還元アクション（スクール巡業も1x / 10x / MAX一括対応！） ---
  const executeFanSchoolTour = () => {
    setGameState((prev) => {
      const tourCost = schoolTourCost(prev.categoryId);
      const costFans = tourCost.fans;
      const costG = tourCost.money;
      const maxAffordable = Math.min(Math.floor((prev.fans || 0) / costFans), Math.floor(prev.money / costG));
      const count = buyAmount === 'max' ? maxAffordable : Math.min(buyAmount, maxAffordable);
      if (count <= 0) return prev;

      const nextMastery = { ...prev.mastery };
      for (const id of ALL_DRILL_IDS) {
        nextMastery[id] = (nextMastery[id] || 0) + 15 * count;
      }
      const next = {
        ...prev,
        fans: (prev.fans || 0) - costFans * count,
        money: prev.money - costG * count,
        tactics: Number((prev.tactics + 45 * count).toFixed(1)),
        mastery: nextMastery,
        storyFlavor: `🎪【全国スクール巡業 ×${count}回】子供たちに技術を教えることで、自身の基礎と習慣熟練度も研ぎ澄まされた！`,
        careerSchoolTours: (prev.careerSchoolTours || 0) + count,
        brandProjects: {
          ...prev.brandProjects,
          school_tour: (prev.brandProjects?.school_tour || 0) + count
        }
      };
      addLogMsg(next, `🎪【全国サッカースクール巡業】${count}回開催し全練習の習慣熟練度が+${15 * count}上昇！`, 'story');
      pushToast(`🎪 スクール巡業 ×${count}回！`, `全5練習の習慣熟練度 +${15 * count} ＆ 確信 +${45 * count}！`, 'emerald');
      return next;
    });
  };

  const buySignatureBrand = () => {
    setGameState((prev) => {
      if (chBans(prev, 'invest')) return prev;
      const curLv = prev.brandProjects?.sig_brand || 0;
      const maxLv = SIG_BRAND.maxLv;
      if (curLv >= maxLv) return prev;
      const calc = calcBulkPurchase(
        curLv,
        maxLv,
        buyAmount,
        prev.fans || 0,
        prev.money,
        SIG_BRAND.baseFans,
        SIG_BRAND.baseMoney,
        SIG_BRAND.growth
      );
      if (calc.count === 0) return prev;

      const next = {
        ...prev,
        fans: (prev.fans || 0) - calc.totalG,
        money: prev.money - calc.totalPt,
        storyFlavor: `👟【シグネチャーブランド Lv.${calc.nextLv}】${prev.playerName}モデルのスパイク＆ウェアが世界中で売れ、毎月ロイヤリティが入ってくる！`,
        brandProjects: {
          ...prev.brandProjects,
          sig_brand: calc.nextLv
        }
      };
      addLogMsg(next, `👟【シグネチャーブランド】Lv.${calc.nextLv}へ拡大！（+${calc.count}Lv）`, 'levelup');
      pushToast(`👟 ブランド Lv.${calc.nextLv}`, `毎月不労収入 +${formatYen(calc.nextLv * 8500)} ＆ ファン自然増！`, 'amber');
      return next;
    });
  };

  // --- 青空FC同僚・施設・クラブ昇格運営（1x / 10x / MAX統一） ---
  const investClubMate = (mate) => {
    setGameState((prev) => {
      if (chBans(prev, 'club')) return prev;
      const curLv = prev.clubMates?.[mate.id] || 1;
      if (curLv >= mate.maxLv) return prev;

      const calc = calcBulkPurchase(
        curLv,
        mate.maxLv,
        buyAmount,
        prev.money,
        prev.tactics,
        Math.floor(mate.baseG * localClubCostMult(prev).g),
        Math.floor(mate.basePt * localClubCostMult(prev).pt),
        mate.growth
      );
      if (calc.count === 0) return prev;

      const next = {
        ...prev,
        money: prev.money - calc.totalG,
        tactics: Number((prev.tactics - calc.totalPt).toFixed(1)),
        clubMates: { ...(prev.clubMates || {}), [mate.id]: calc.nextLv },
        manualBuyMax: markManualBuy(prev.manualBuyMax, mate.id, calc.nextLv)
      };
      addLogMsg(next, `🏟️【${homeClubNameOf(next)}・同僚強化】${mate.name}[${mate.pos}] Lv.${calc.nextLv}へ成長！（+${calc.count}Lv）`, 'info');
      checkGenomeAwakening(next);
      return next;
    });
  };

  const investClubFacility = (fac) => {
    setGameState((prev) => {
      if (chBans(prev, 'club')) return prev;
      const curLv = prev.clubFacilities?.[fac.id] || 0;
      if (curLv >= fac.maxLv) return prev;

      const calc = calcBulkPurchase(
        curLv,
        fac.maxLv,
        buyAmount,
        prev.money,
        prev.tactics,
        Math.floor(fac.baseG * localClubCostMult(prev).g),
        Math.floor(fac.basePt * localClubCostMult(prev).pt),
        fac.growth
      );
      if (calc.count === 0) return prev;

      const next = {
        ...prev,
        money: prev.money - calc.totalG,
        tactics: Number((prev.tactics - calc.totalPt).toFixed(1)),
        clubFacilities: { ...(prev.clubFacilities || {}), [fac.id]: calc.nextLv },
        manualBuyMax: markManualBuy(prev.manualBuyMax, fac.id, calc.nextLv)
      };
      addLogMsg(next, `🏗️【${homeClubNameOf(next)}・施設拡充】${fac.name} Lv.${calc.nextLv}へ拡張！（+${calc.count}Lv）`, 'info');
      checkGenomeAwakening(next);
      return next;
    });
  };

  const upgradeLocalClubTier = () => {
    setGameState((prev) => {
      if (chBans(prev, 'club')) return prev;
      const curLv = prev.localClubLv || 1;
      // 自分が到達したカテゴリで、上げられる上限が決まる
      let maxLv = 1;
      for (let lv = 2; lv <= 7; lv++) {
        if ((prev.categoryId || 0) >= LOCAL_CLUB_REQ_CAT[lv]) maxLv = lv;
      }
      if (curLv >= maxLv) return prev;
      const tier = localClubTierCost(prev);
      const calc = calcBulkPurchase(curLv, maxLv, buyAmount, prev.money, prev.tactics, tier.g, tier.pt, tier.growth);
      if (calc.count === 0) return prev;

      const next = {
        ...prev,
        money: prev.money - calc.totalG,
        tactics: Number((prev.tactics - calc.totalPt).toFixed(1)),
        localClubLv: calc.nextLv
      };
      if (calc.nextLv >= 4 && !next.unlockedCharms.includes('charm_club')) {
        next.unlockedCharms = [...next.unlockedCharms, 'charm_club'];
        pushToast('🛡️ 絆のお守り獲得', '「地元クラブ名誉エンブレム」を獲得した！', 'amber');
      }
      addLogMsg(next, `🏆【${homeClubNameOf(next)}・クラブ昇格】クラブ格付け Lv.${calc.nextLv}へ昇格！`, 'levelup');
      checkGenomeAwakening(next);
      return next;
    });
  };

  // --- 青空FC・無制限財団投資（1x / 10x / MAX統一） ---
  // 宇宙との交信技術への投資（v0.8）。open は画面側で判定した解放条件（トロフィー75%）
  const investCosmic = (open) => {
    setGameState((prev) => {
      if (!open || (prev.ascensionCount || 0) < 1) return prev;
      if (chBans(prev, 'invest')) return prev;
      if ((prev.age || 0) > COSMIC_MAX_AGE) return prev;
      const stageIdx = cosmicStageOf(prev);
      const stage = COSMIC_STAGES[stageIdx];
      if (!stage) return prev;
      const lifeRoom = Math.max(0, cosmicLifeCapOf(prev) - (prev.cosmicLifeInvested || 0));
      const stageRoom = Math.max(0, stage.cost - (prev.cosmicInvested || 0));
      const amount = Math.floor(Math.min(prev.money, lifeRoom, stageRoom));
      if (amount <= 0) return prev;
      const next = {
        ...prev,
        money: prev.money - amount,
        cosmicLifeInvested: (prev.cosmicLifeInvested || 0) + amount,
        cosmicInvested: (prev.cosmicInvested || 0) + amount
      };
      if (next.cosmicInvested >= stage.cost) {
        next.cosmicStage = stageIdx + 1;
        next.cosmicInvested = 0;
        const msg = `📡【宇宙との交信技術】「${stage.name}」が完成した（${stageIdx + 1}/${COSMIC_STAGES.length}）`;
        next.storyFlavor = msg;
        addLogMsg(next, msg, 'levelup');
        if (!next.pendingEnding) {
          next.pendingEnding = {
            id: `cosmic_${stage.id}`,
            code: `📡 交信 ${stageIdx + 1}/${COSMIC_STAGES.length}`,
            name: stage.name,
            sub: '',
            reward: '',
            text: stage.text
          };
        }
      } else {
        addLogMsg(next, `📡【宇宙との交信技術】「${stage.name}」に ${formatYen(amount)} を投じた`, 'info');
      }
      return next;
    });
  };

  // ゼノ・イレブンとの試合（v0.8）。勝てば三次転生（第3段階）への道が開く。月1回まで
  const challengeXenoEleven = () => {
    setGameState((prev) => {
      if (cosmicStageOf(prev) < COSMIC_STAGES.length || prev.cosmicContactWon) return prev;
      const nowMonth = (prev.age || 0) * 12 + (prev.month || 0);
      if (prev.xenoLastTryMonth === nowMonth) return prev;
      const next = { ...prev, xenoLastTryMonth: nowMonth };
      const req = CATEGORIES[XENO_ELEVEN_CAT].reqRating;
      const ratio = getTotalRating(prev) / Math.max(1, req);
      // 要求総合力ちょうどで5割。半分なら1割強、倍なら9割
      const winChance = Math.max(0.03, Math.min(0.95, 0.5 * Math.pow(ratio, 2)));
      const won = nextRandom(next) < winChance;
      if (won) {
        next.cosmicContactWon = true;
        const msg = '👽【ファーストコンタクト】ゼノ・イレブンに勝った。三次転生（第3段階・星辰輪廻）への道が開いた';
        next.storyFlavor = msg;
        addLogMsg(next, msg, 'levelup');
        next.pendingEnding = {
          id: 'xeno_eleven',
          code: '👽 ファーストコンタクト',
          name: 'ゼノ・イレブン',
          sub: '三次転生（星辰輪廻）が解放された',
          reward: '第3段階以降：ラプラスの戦術眼（全試合戦力 ×1.25・期待得点の上限 5.2→6.5）',
          text:
            '試合が終わると、向こうの11人は一人ずつこちらの前に来て、短い音を一つずつ鳴らした。\n' +
            '意味は分からない。分からないが、何度も人生をやり直してきた人間にだけ分かる種類の礼だった。\n' +
            'ゲートの向こうに、まだ先がある。'
        };
      } else {
        addLogMsg(
          next,
          `👽【ゼノ・イレブン戦】届かなかった（勝率の目安 ${Math.round(winChance * 100)}%）。来月また挑める`,
          'info'
        );
      }
      return next;
    });
  };

  // 実践戦術コンサルティング。1x/10x/MAX の buyAmount に合わせて続けて買う
  const buyConsulting = () => {
    setGameState((prev) => {
      if (chBans(prev, 'invest')) return prev;
      const want = buyAmount === 'max' ? 999 : Number(buyAmount) || 1;
      let money = prev.money;
      let count = prev.consultCount || 0;
      let gained = 0;
      let bought = 0;
      while (bought < want) {
        const price = consultPriceOf({ ...prev, consultCount: count });
        if (money < price) break;
        money -= price;
        gained += consultGainOf(prev);
        count += 1;
        bought += 1;
      }
      if (bought === 0) return prev;
      const next = {
        ...prev,
        money,
        tactics: Number(((prev.tactics || 0) + gained).toFixed(1)),
        consultCount: count
      };
      addLogMsg(
        next,
        `📈【戦術コンサル】世界中のアナリストを私費で雇った（${bought}回）。確信 +${formatNum(gained)}`,
        'info'
      );
      return next;
    });
  };

  const buyEndlessInvest = (id, label, baseG, basePt) => {
    setGameState((prev) => {
      if (chBans(prev, 'invest')) return prev;
      const curLv = prev.endlessInvest?.[id] || 0;
      const calc = calcBulkPurchase(
        curLv,
        999,
        buyAmount,
        prev.money,
        prev.tactics,
        baseG,
        basePt,
        ENDLESS_INVEST_GROWTH
      );
      if (calc.count === 0) return prev;

      const next = {
        ...prev,
        money: prev.money - calc.totalG,
        tactics: Number((prev.tactics - calc.totalPt).toFixed(1)),
        endlessInvest: { ...(prev.endlessInvest || {}), [id]: calc.nextLv },
        manualBuyMax: markManualBuy(prev.manualBuyMax, id, calc.nextLv)
      };
      next.statCaps = computeIndividualStatCaps(
        next.generation,
        next.legacyUpgrades,
        next.achievements,
        next.position,
        next.bodyType,
        next.genomes,
        next.fusedGenomes,
        next.secretGenomes,
        next.ascensionUpgrades,
        next.endlessInvest,
        next.posEventCaps,
        next.rivalPerkCaps,
        next.completedTrials,
        next.ascensionCount || 0,
        next.unlockedEndings,
        next.completedChallenges,
        next.activeChallenge,
        next.protegeBonds,
        capAgeOf(next),
        next.activeChallengeLv || 1
      );
      addLogMsg(next, `🏛️【青空FC財団】「${label}」Lv.${calc.nextLv}（+${calc.count}Lv）`, 'info');
      return next;
    });
  };

  // --- 特別アクション：愛弟子指名＆特訓 ---
  //
  // 一度指名したら、その人生のあいだは変更できない。
  // 本人指摘（2026-11-23）:
  //   「弟子システム、すぐ弟子を替えて何回か鍛えるだけで図鑑コンプになってしまう。
  //     1つの人生で1人しか弟子を作れない（途中で変えられない）用にするか」
  //
  // 絆Lv も人生ごとに 1 から。相手はこちらを覚えていない（docs/GAME_DESIGN.md §2）。
  // protegeBonds は図鑑（最高到達Lv）の記録専用にする。
  // 結果として、4人の図鑑を埋めるには最低4周かかる。
  const selectProtege = (archId) => {
    setGameState((prev) => {
      const arch = PROTEGE_ARCHETYPES[archId];
      if (!arch) return prev;
      // 今世すでに弟子がいるなら変更不可
      if (prev.protege?.archetypeId) return prev;
      if (chBans(prev, 'protege')) return prev;
      const next = {
        ...prev,
        protege: { archetypeId: archId, bondLv: 1 },
        protegeBonds: {
          ...(prev.protegeBonds || {}),
          [archId]: Math.max(1, prev.protegeBonds?.[archId] || 0)
        },
        storyFlavor: `🎓【愛弟子指名】${arch.name}（${arch.pos}）と師弟の縁を結んだ。${arch.greetQuote}`
      };
      addLogMsg(next, `🎓【師弟結成】「${arch.name}[${arch.pos}]」を愛弟子に指名（この人生では変更できない）`, 'story');
      pushToast(`🎓 愛弟子：${arch.name}`, `${arch.title}。この人生の弟子はこの子だけ`, 'sky');
      return next;
    });
  };

  const trainProtege = () => {
    setGameState((prev) => {
      const pId = prev.protege?.archetypeId;
      if (!pId) return prev;
      const arch = PROTEGE_ARCHETYPES[pId];
      if (!arch || prev.tactics < 20 || prev.stamina < 10) return prev;
      // 月1回まで。連打で絆Lvを積み上げられると、人生の重みが消える
      const nowMonth = prev.age * 12 + prev.month;
      if (prev.lastProtegeMonth === nowMonth) return prev;

      const nextBond = (prev.protege?.bondLv || 1) + 1;
      const next = {
        ...prev,
        lastProtegeMonth: nowMonth,
        tactics: Number((prev.tactics - 20).toFixed(1)),
        stamina: Number((prev.stamina - 10).toFixed(2)),
        protege: { archetypeId: pId, bondLv: nextBond },
        protegeBonds: {
          ...(prev.protegeBonds || {}),
          [pId]: Math.max(nextBond, prev.protegeBonds?.[pId] || 0)
        },
        careerProtegeExp: (prev.careerProtegeExp || 0) + 2,
        storyFlavor: `🔥【師弟合同特訓】${arch.name}（絆Lv.${nextBond}）：${arch.trainQuote}`
      };
      applyStatGrowth(next, 'tec', 0.25);
      applyStatGrowth(next, 'iq', 0.25);
      addLogMsg(next, `🎓【師弟特訓】${arch.name}との絆が Lv.${nextBond} に上昇！（全能力上限＆連携UP）`, 'levelup');
      checkGenomeAwakening(next);
      return next;
    });
  };

  // --- 特別アクション：宿敵ライバルに直接挑む ---
  const challengeRival = () => {
    setGameState((prev) => {
      if (prev.stamina < 12 || prev.mental < 10) return prev;
      const isEuro = prev.categoryId >= 12;
      const euroObj = EURO_COUNTRIES[prev.euroCountry] || EURO_COUNTRIES.england;
      const tierObj = RIVAL_TIERS[prev.rival?.tierIdx || 0] || RIVAL_TIERS[0];

      const rivalName = isEuro ? euroObj.rivalName : tierObj.name;
      const rivalPow = isEuro ? euroObj.rivalRating : prev.rival?.rating || 18;
      const myPow = getTotalRating(prev);

      const next = {
        ...prev,
        stamina: Number((prev.stamina - 12).toFixed(2)),
        mental: Number((prev.mental - 10).toFixed(2))
      };

      // 勝敗は運ではなく力量で決まる。
      //
      // 本人の指示（2026-11-26）:
      //   「転生するというストーリー上、勝てる相手には絶対勝てるし
      //     そうでない相手には絶対勝てない、というようなより無双系のアレンジがいい」
      //
      // 同じ相手に何度挑んでも、能力が足りないうちは一度も勝てない。
      // 足りた瞬間から確実に勝てるようになる。
      const isWin = myPow >= rivalPow * 0.94;

      if (isWin) {
        const nextWins = (prev.rival?.winsAgainst || 0) + 1;
        const rewardG = Math.round(2500 + CATEGORIES[prev.categoryId].baseReward * 1.1);
        next.money += rewardG;
        next.tactics = Number((next.tactics + 12).toFixed(1));
        next.careerRivalWins = (prev.careerRivalWins || 0) + 1;
        next.rival = {
          ...(prev.rival || {}),
          winsAgainst: nextWins,
          rating: Math.round(rivalPow * 1.14 + 10)
        };
        addZoneCharge(next, 24);

        const winQuote = isEuro
          ? `🔥【欧州スター撃破】${euroObj.rivalName}：${euroObj.defeatQuote}`
          : `🔥【宿敵撃破・通算${nextWins}勝目】${tierObj.name}が膝をついて悔しがる！「クソッ…次は絶対に負けないぞ！」`;
        next.storyFlavor = winQuote;

        if (!isEuro) applyRivalMilestone(next, tierObj, nextWins, pushToast);
        addLogMsg(next, `⚔️【宿敵撃破】「${rivalName}」との1vs1対決に勝利！（賞金+${formatYen(rewardG)}）`, 'match');
      } else {
        applyStatGrowth(next, 'tec', 0.2);
        applyStatGrowth(next, 'phy', 0.2);
        const loseQuote = isEuro
          ? `💢【欧州スターの壁】${euroObj.rivalName}：${euroObj.rivalQuote}（技術・身体 +0.2）`
          : `💢【ライバルの壁】${tierObj.name}：${tierObj.quote}（悔しさをバネに技術・身体 +0.2）`;
        next.storyFlavor = loseQuote;
        addLogMsg(next, `⚔️【宿敵対決】「${rivalName}」に惜敗。悔しさをバネに技術・身体+0.2！`, 'info');
      }

      checkGenomeAwakening(next);
      return next;
    });
  };

  // --- 特別アクション：恩師コーチ個別指導 ---
  const doCoachLesson = () => {
    setGameState((prev) => {
      if (chBans(prev, 'social')) return prev;
      if (prev.tactics < 25 || prev.mental < 8) return prev;
      const nextTrust = (prev.relations?.coachTrust || 1) + 1;
      const next = {
        ...prev,
        tactics: Number((prev.tactics - 25).toFixed(1)),
        mental: Number((prev.mental - 8).toFixed(2)),
        careerCoachLessons: (prev.careerCoachLessons || 0) + 1,
        storyFlavor: `📋【恩師の特別指導】「お前の才能ならまだまだ上へ行ける！」コーチの熱血指導で戦術眼と技術が研ぎ澄まされた！`,
        relations: {
          ...prev.relations,
          coachTrust: nextTrust
        }
      };
      applyStatGrowth(next, 'iq', 0.35);
      applyStatGrowth(next, 'tec', 0.2);
      if (nextTrust >= 4 && !next.unlockedCharms.includes('charm_coach')) {
        next.unlockedCharms = [...next.unlockedCharms, 'charm_coach'];
        pushToast('📒 絆のお守り獲得', '「恩師の戦術手帳」を授かった！', 'sky');
      }
      addLogMsg(next, `📋【恩師コーチ指導】戦術+0.35 / 技術+0.20（信頼Lv.${nextTrust}）`, 'story');
      checkGenomeAwakening(next);
      return next;
    });
  };

  // --- 特別アクション：同僚と紅白戦＆飯会 ---
  const doTeamDinner = () => {
    setGameState((prev) => {
      if (chBans(prev, 'social')) return prev;
      if (prev.money < 4000 || prev.stamina < 8) return prev;
      const nextChem = (prev.relations?.teamChem || 1) + 1;
      const next = {
        ...prev,
        money: prev.money - 4000,
        stamina: Number((prev.stamina - 8).toFixed(2)),
        mental: Math.min(prev.maxMental, prev.mental + 10),
        careerTeamDinners: (prev.careerTeamDinners || 0) + 1,
        storyFlavor: `🤝【チームの結束】「お前のパスがあれば俺たちはどこまでも勝てる！」仲間との紅白戦と飯会で絆が深まった！`,
        relations: {
          ...prev.relations,
          teamChem: nextChem
        }
      };
      addLogMsg(next, `🤝【同僚と飯会＆連携】チーム連携Lv.${nextChem}に上昇！（試合戦力底上げ）`, 'story');
      checkGenomeAwakening(next);
      return next;
    });
  };

  // --- 特別アクション：恋愛（段階制） ---
  //
  // 本人指摘（2026-11-23）:
  //   「恋人システムも同じようなもので、それぞれ数回ずつクリックするだけで
  //     終わる詰まらない要素という感じになってしまっている。もったいない」
  //
  // 旧: 1回 +10、40 で結婚。4回押せば終わり。
  // 新: 1回 +6、上限100、月1回まで。20/40/60/80/100 の節目で
  //     相手ごとに違う出来事が起きる（src/data/romanceEvents.js）。
  //
  // 好感度は人生ごとにゼロから。相手はこちらを覚えていない。
  // partnerRecords は図鑑（到達した最高好感度）の記録専用。
  const doRomanceEvent = (typeId = null) => {
    setGameState((prev) => {
      if (prev.age < 15 || prev.life.married) return prev;
      if (chBans(prev, 'social')) {
        return prev;
      }
      // 月1回まで。連打で終わらせられる要素にしない
      const nowMonth = prev.age * 12 + prev.month;
      if (prev.lastRomanceMonth === nowMonth) return prev;

      const pType = typeId || prev.life.partnerType || 'childhood';
      const pObj = PARTNER_TYPES[pType] || PARTNER_TYPES.childhood;
      if (!pObj.checkUnlock(prev, getTotalRating(prev))) return prev;

      const costG = 5000;
      const costM = 8;
      if (prev.money < costG || prev.mental < costM) return prev;

      const baseAff = prev.life.partnerType === pType ? prev.life.affection || 0 : 0;
      // 好感度が上限でも、まだ結婚していなければ通す。
      // ここで弾くと、18歳になる前に上限へ達した相手と永久に結婚できなくなる。
      if (baseAff >= AFFECTION_MAX && prev.life.married) return prev;
      // 上限に達していて、まだ結婚できる年齢でもない場合だけ止める
      if (baseAff >= AFFECTION_MAX && prev.age < 18) return prev;

      const newAff = Math.min(AFFECTION_MAX, baseAff + AFFECTION_PER_DATE);
      const milestone = reachedMilestone(baseAff, newAff);

      // 結婚は好感度100かつ18歳以上
      const canMarry = newAff >= AFFECTION_MARRY && prev.age >= 18;
      const married = canMarry;
      const statusLabel = married
        ? `${pObj.name}と結婚（一途・浮気なし）`
        : `${pObj.name}と交際中 (親密度${newAff}/${AFFECTION_MAX})`;

      let romanceFlavor = `💕【${pObj.name}との時間】街で過ごした。特別なことは何も起きていない。親密度 ${newAff}/${AFFECTION_MAX}。`;
      if (milestone) {
        const writer = ROMANCE_FLAVOR[pType]?.[milestone.key];
        if (writer) {
          romanceFlavor = `【${milestone.label}】\n` + writer(prev, pObj.name);
        }
      }

      const prevRec = prev.partnerRecords?.[pType] || { maxAff: 0, married: false };
      const nextRecords = {
        ...(prev.partnerRecords || {}),
        [pType]: {
          maxAff: Math.max(prevRec.maxAff, newAff),
          married: prevRec.married || married
        }
      };

      const next = {
        ...prev,
        lastRomanceMonth: nowMonth,
        money: prev.money - costG,
        mental: Math.min(prev.maxMental, prev.mental + 8),
        stamina: Math.min(prev.maxStamina, prev.stamina + 8),
        careerTotalAffection: (prev.careerTotalAffection || 0) + AFFECTION_PER_DATE,
        careerFamilyEvents: (prev.careerFamilyEvents || 0) + (married ? 1 : 0),
        storyFlavor: romanceFlavor,
        partnerRecords: nextRecords,
        life: {
          ...prev.life,
          status: statusLabel,
          partnerType: pType,
          affection: newAff,
          married
        }
      };

      // 節目の効果。派手なものは置かない。長く続けた人が少しずつ得をする形にする
      if (milestone) {
        if (milestone.effect === 'charm' && !next.unlockedCharms.includes('charm_lover')) {
          next.unlockedCharms = [...next.unlockedCharms, 'charm_lover'];
          pushToast('🧶 絆のお守り獲得', '「手編みの絆ミサンガ」を受け取った！', 'pink');
        }
        if (milestone.effect === 'mental') {
          next.maxMental = Number((next.maxMental + 10).toFixed(2));
          next.mental = next.maxMental;
        }
        if (milestone.effect === 'growth') {
          next.maxStamina = Number((next.maxStamina + 10).toFixed(2));
          next.tactics = Number((next.tactics + 60).toFixed(1));
        }
        if (milestone.effect === 'stamina') {
          next.maxStamina = Number((next.maxStamina + 15).toFixed(2));
          next.stamina = next.maxStamina;
        }
        if (milestone.effect === 'marry') {
          pushToast('💍 結婚', `${pObj.name}と結婚した（${pObj.perk}）`, 'pink');
          if (!next.pendingEnding) next.pendingEnding = marriageEnding(next, pObj.name);
        }
        if (milestone.effect !== 'marry') {
          pushToast(`💕 ${milestone.label}`, `${pObj.name}との親密度 ${newAff}/${AFFECTION_MAX}`, 'pink');
        }
      }

      addLogMsg(
        next,
        `💕【オフの交流】${pObj.name}と過ごした（親密度${newAff}/${AFFECTION_MAX} / ${statusLabel}）`,
        'story'
      );
      checkGenomeAwakening(next);
      return next;
    });
  };

  // --- 特別アクション：メディア・代表アピール ---
  const doMediaAppeal = () => {
    setGameState((prev) => {
      if (prev.age < 16 || prev.mental < 12) return prev;
      if ((prev.categoryId || 0) < MEDIA_MIN_CAT) return prev;
      if (chBans(prev, 'social')) {
        return prev;
      }
      const gainFans = Math.round(15 + CATEGORIES[prev.categoryId].fanGain * 1.6);
      const gainG = Math.round(4500 + CATEGORIES[prev.categoryId].baseReward * 0.8);
      const next = {
        ...prev,
        mental: Number((prev.mental - 12).toFixed(2)),
        fans: prev.fans + gainFans,
        money: prev.money + gainG,
        careerMediaCount: (prev.careerMediaCount || 0) + 1,
        storyFlavor: `📺【メディア席巻】テレビ特番のインタビューが全国で話題沸騰！ファンが一気に+${formatNum(gainFans)}人増加した！`
      };
      addLogMsg(next, `📺【メディア出演】ファン +${formatNum(gainFans)}人 / 出演料 +${formatYen(gainG)}！`, 'story');
      checkGenomeAwakening(next);
      return next;
    });
  };

  // --- お守り装備トグル ---
  const toggleEquipCharm = (charmId) => {
    setGameState((prev) => {
      if (chBans(prev, 'charm')) return prev;
      if (!prev.unlockedCharms.includes(charmId)) return prev;
      const exists = prev.equippedCharms.includes(charmId);
      if (exists) {
        return { ...prev, equippedCharms: prev.equippedCharms.filter((id) => id !== charmId) };
      }
      if (prev.equippedCharms.length >= prev.maxCharmSlots) {
        return { ...prev, equippedCharms: [...prev.equippedCharms.slice(1), charmId] };
      }
      return { ...prev, equippedCharms: [...prev.equippedCharms, charmId] };
    });
  };

  // --- ハイブリッド特性装備トグル ---
  const toggleEquipTrait = (traitId) => {
    setGameState((prev) => {
      if (!prev.unlockedTraits?.includes(traitId)) return prev;
      const exists = prev.equippedTraits?.includes(traitId);
      if (exists) {
        return { ...prev, equippedTraits: prev.equippedTraits.filter((id) => id !== traitId) };
      }
      const maxT = prev.maxTraitSlots || 2;
      if ((prev.equippedTraits?.length || 0) >= maxT) {
        return { ...prev, equippedTraits: [...prev.equippedTraits.slice(1), traitId] };
      }
      return { ...prev, equippedTraits: [...(prev.equippedTraits || []), traitId] };
    });
  };

  // --- マイ戦術スタイル切替 ---
  // --- 出場ポジションの変更（キャリア中いつでも） ---
  // 以前は転生時にしか選べなかったが、タイムリープでは名前もポジションも
  // 変わらない方が自然なので、転生時の選択をやめて常時変更できるようにした。
  const changePosition = (posId) => {
    setGameState((prev) => {
      if (!POSITIONS[posId] || prev.position === posId) return prev;
      const next = {
        ...prev,
        position: posId,
        statCaps: computeIndividualStatCaps(
          prev.generation,
          prev.legacyUpgrades,
          prev.achievements,
          posId,
          prev.bodyType,
          prev.genomes,
          prev.fusedGenomes,
          prev.secretGenomes,
          prev.ascensionUpgrades,
          prev.endlessInvest,
          prev.posEventCaps,
          prev.rivalPerkCaps,
          prev.completedTrials,
          prev.ascensionCount || 0,
          prev.unlockedEndings,
          prev.completedChallenges,
          prev.activeChallenge,
          prev.protegeBonds,
          capAgeOf(prev),
          prev.activeChallengeLv || 1
        )
      };
      const msg = `🔄【コンバート】${POSITIONS[posId].name}として出場することにした。`;
      next.storyFlavor = msg;
      addLogMsg(next, msg, 'story');
      return next;
    });
  };

  const switchTacticalStyle = (styleId) => {
    if (!TACTICAL_STYLES[styleId]) return;
    setGameState((prev) => {
      if (prev.activeChallenge === 'ch_pure_body') return prev;
      if (prev.tacticalStyle === styleId) return prev;
      const next = {
        ...prev,
        tacticalStyle: styleId,
        storyFlavor: `📋【戦術変更】システムを「${TACTICAL_STYLES[styleId].name}」へ切り替えた！`
      };
      addLogMsg(next, `📋【戦術変更】マイ戦術を「${TACTICAL_STYLES[styleId].name}」に変更`, 'info');
      return next;
    });
  };

  // --- 欧州リーグ移籍切替 ---
  const switchEuroCountry = (cId) => {
    if (!EURO_COUNTRIES[cId]) return;
    setGameState((prev) => {
      if (prev.categoryId < 12 || prev.euroCountry === cId) return prev;
      const c = EURO_COUNTRIES[cId];
      // その国の空気を見せるのは、人生をまたいで最初の1回だけ（v0.7.2）。
      // オーナーの指摘「国際移籍するたびにモーダル出るのはウザい。基本1回にしつつ」
      // クラブ名は今の名前のまま（「<国名>・トップクラブ」で上書きすると付けた名前が消える）
      const intro = euroIntroEnding(cId, prev.playerName, prev.seenEuroIntros, prev);
      const next = {
        ...prev,
        euroCountry: cId,
        storyFlavor: `✈️【移籍】${c.name}（${c.leagueName}）へ。宿敵は ${c.rivalName}。`,
        seenEuroIntros: intro ? [...(prev.seenEuroIntros || []), cId] : prev.seenEuroIntros || [],
        pendingEnding: prev.pendingEnding || intro || null
      };
      addLogMsg(next, `✈️【欧州移籍】${EURO_COUNTRIES[cId].name}のクラブへ移籍！`, 'story');
      return next;
    });
  };

  // --- 縛り輪廻チャレンジ開始（挑戦前の全資産スナップショットを保存！） ---
  const startChallengeRun = (chDef, lv = 1) => {
    const runLv = Math.max(1, Math.min(CHALLENGE_MAX_LV, lv));
    setGameState((prev) => {
      const snapshot = {
        legacyPoints: prev.legacyPoints,
        legacyUpgrades: { ...(prev.legacyUpgrades || {}) },
        ascensionCount: prev.ascensionCount || 0,
        ascensionPoints: prev.ascensionPoints || 0,
        ascensionUpgrades: { ...(prev.ascensionUpgrades || {}) },
        breakthroughs: { ...(prev.breakthroughs || {}) },
        upgrades: { ...(prev.upgrades || {}) },
        mastery: { ...(prev.mastery || {}) },
        localClubLv: prev.localClubLv || 1,
        localClubMemoryLv: Math.max(prev.localClubMemoryLv || 1, prev.localClubLv || 1),
        clubMates: { ...(prev.clubMates || {}) },
        clubFacilities: { ...(prev.clubFacilities || {}) },
        unlockedCharms: [...(prev.unlockedCharms || [])],
        equippedCharms: [...(prev.equippedCharms || [])],
        unlockedTraits: [...(prev.unlockedTraits || [])],
        equippedTraits: [...(prev.equippedTraits || [])],
        hobbies: { ...(prev.hobbies || {}) },
        prophecyLv: prev.prophecyLv || 0,
        stockLv: prev.stockLv || 0,
        cryptoLv: prev.cryptoLv || 0,
        manualBuyMax: { ...(prev.manualBuyMax || {}) },
        customClubNames: { ...(prev.customClubNames || {}) },
        seenEuroIntros: [...(prev.seenEuroIntros || [])],
        ...mentalAgeCarry(prev),
        equippedTitle: prev.equippedTitle || null,
        homeClubName: prev.homeClubName
      };

      const nextGenNum = (prev.totalGenerations || prev.generation) + 1;
      const nextSt = createInitialState(
        prev.generation + 1,
        prev.legacyPoints,
        prev.legacyUpgrades,
        prev.hallOfFame,
        prev.achievements,
        { playerName: prev.playerName, bodyType: prev.bodyType, position: prev.position, hometown: prev.hometown },
        prev.genomes,
        prev.fusedGenomes,
        prev.archivedGenomes,
        prev.secretGenomes,
        {
          totalCareerGoals: prev.totalCareerGoals || 0,
          totalCareerAssists: prev.totalCareerAssists || 0,
          careerWins: prev.careerWins || 0,
          careerTotalMatches: prev.careerTotalMatches || 0,
          careerDefMatches: prev.careerDefMatches || 0,
          careerVeteranMonths: prev.careerVeteranMonths || 0,
          careerDrillCounts: { ...prev.careerDrillCounts },
          careerPosMatches: { ...prev.careerPosMatches },
          careerBodyWins: { ...prev.careerBodyWins },
          careerPathWins: { ...prev.careerPathWins },
          careerPathMatches: { ...prev.careerPathMatches },
          careerUnderdogCups: prev.careerUnderdogCups || 0,
          careerUniPoints: prev.careerUniPoints || 0,
          careerTotalAffection: prev.careerTotalAffection || 0,
          careerFamilyEvents: prev.careerFamilyEvents || 0,
          careerHobbyTotalLv: prev.careerHobbyTotalLv || 0,
          careerCoachLessons: prev.careerCoachLessons || 0,
          careerTeamDinners: prev.careerTeamDinners || 0,
          careerRivalWins: prev.careerRivalWins || 0,
          careerMediaCount: prev.careerMediaCount || 0,
          careerEuroCcWins: prev.careerEuroCcWins || 0,
          careerWorldWins: prev.careerWorldWins || 0,
          careerProtegeExp: prev.careerProtegeExp || 0,
          careerSonWins: prev.careerSonWins || 0,
          careerDaughterWins: prev.careerDaughterWins || 0
        },
        null,
        {
          ascensionCount: prev.ascensionCount || 0,
          ascensionPoints: prev.ascensionPoints || 0,
          ascensionUpgrades: { ...(prev.ascensionUpgrades || {}) },
          totalGenerations: nextGenNum,
          completedTrials: [...(prev.completedTrials || [])]
        },
        prev.unlockedCharms,
        (chDef.bans || []).includes('charm') ? [] : prev.equippedCharms,
        {
          activeChallengeLv: runLv,
          posEventsDone: [...(prev.posEventsDone || [])],
          posEventCaps: { ...(prev.posEventCaps || {}) },
          rivalPerksUnlocked: [...(prev.rivalPerksUnlocked || [])],
          rivalPerkCaps: { ...(prev.rivalPerkCaps || {}) },
          localClubLv: prev.localClubLv || 1,
          localClubMemoryLv: Math.max(prev.localClubMemoryLv || 1, prev.localClubLv || 1),
          clubMates: { ...(prev.clubMates || {}) },
          clubFacilities: { ...(prev.clubFacilities || {}) },
          rivalCoopUnlocked: Boolean(prev.rivalCoopUnlocked),
          unlockedTraits: [...(prev.unlockedTraits || [])],
          equippedTraits: [...(prev.equippedTraits || [])],
          intlCupsWon: prev.intlCupsWon || 0,
          protegeData: prev.protege || { archetypeId: null, bondLv: 1 },
          protegeBonds: { ...(prev.protegeBonds || {}) },
          partnerRecords: { ...(prev.partnerRecords || {}) },
          tacticalMastery: { ...(prev.tacticalMastery || {}) },
          euroMastery: { ...(prev.euroMastery || {}) },
          retainedHobbies: { ...(prev.hobbies || {}) },
          prophecyLv: prev.prophecyLv || 0,
          stockLv: prev.stockLv || 0,
          cryptoLv: prev.cryptoLv || 0,
          manualBuyMax: { ...(prev.manualBuyMax || {}) },
        customClubNames: { ...(prev.customClubNames || {}) },
        challengeLevels: { ...(prev.challengeLevels || {}) },
        parallelWorldMemory: prev.parallelWorldMemory || null,
        cosmicStage: prev.cosmicStage || 0,
        cosmicInvested: prev.cosmicInvested || 0,
        cosmicContactWon: Boolean(prev.cosmicContactWon),
        seenEuroIntros: [...(prev.seenEuroIntros || [])],
        ...mentalAgeCarry(prev),
        equippedTitle: prev.equippedTitle || null,
        homeClubName: prev.homeClubName
        },
        prev.breakthroughs,
        prev.mastery,
        [...(prev.unlockedEndings || [])],
        [...(prev.completedChallenges || [])],
        chDef.id,
        'balanced',
        prev.qolToggles || { autoGearBuy: true, autoSocialRun: false, autoCareerPath: false, hideCompleted: false },
        snapshot
      );
      return {
        ...nextSt,
        tutorialSeenVersion: prev.tutorialSeenVersion || CURRENT_TUTORIAL_VERSION
      };
    });
    setBottomTab('matches');
    pushToast(`⚔️ チャレンジ開始: ${chDef.code} Lv.${runLv}`, `${chDef.ruleText}（終了後に元資産へ完全復元）`, 'rose');
  };

  // --- 縛りチャレンジの途中棄権＆元資産完全復元 ---
  const abandonChallengeRun = () => {
    setGameState((prev) => {
      if (!prev.activeChallenge) return prev;
      const snap = prev.preChallengeSnapshot;
      const nextGenNum = (prev.totalGenerations || prev.generation) + 1;
      const restored = createInitialState(
        prev.generation + 1,
        snap ? snap.legacyPoints : prev.legacyPoints,
        snap ? snap.legacyUpgrades : prev.legacyUpgrades,
        prev.hallOfFame,
        prev.achievements,
        { playerName: prev.playerName, bodyType: prev.bodyType, position: prev.position, hometown: prev.hometown },
        prev.genomes,
        prev.fusedGenomes,
        prev.archivedGenomes,
        prev.secretGenomes,
        {
          totalCareerGoals: prev.totalCareerGoals || 0,
          totalCareerAssists: prev.totalCareerAssists || 0,
          careerWins: prev.careerWins || 0,
          careerTotalMatches: prev.careerTotalMatches || 0,
          careerDefMatches: prev.careerDefMatches || 0,
          careerVeteranMonths: prev.careerVeteranMonths || 0,
          careerDrillCounts: { ...prev.careerDrillCounts },
          careerPosMatches: { ...prev.careerPosMatches },
          careerBodyWins: { ...prev.careerBodyWins },
          careerPathWins: { ...prev.careerPathWins },
          careerPathMatches: { ...prev.careerPathMatches },
          careerUnderdogCups: prev.careerUnderdogCups || 0,
          careerUniPoints: prev.careerUniPoints || 0,
          careerTotalAffection: prev.careerTotalAffection || 0,
          careerFamilyEvents: prev.careerFamilyEvents || 0,
          careerHobbyTotalLv: prev.careerHobbyTotalLv || 0,
          careerCoachLessons: prev.careerCoachLessons || 0,
          careerTeamDinners: prev.careerTeamDinners || 0,
          careerRivalWins: prev.careerRivalWins || 0,
          careerMediaCount: prev.careerMediaCount || 0,
          careerEuroCcWins: prev.careerEuroCcWins || 0,
          careerWorldWins: prev.careerWorldWins || 0,
          careerProtegeExp: prev.careerProtegeExp || 0,
          careerSonWins: prev.careerSonWins || 0,
          careerDaughterWins: prev.careerDaughterWins || 0
        },
        snap ? snap.upgrades : null,
        {
          ascensionCount: snap ? snap.ascensionCount : prev.ascensionCount || 0,
          ascensionPoints: snap ? snap.ascensionPoints : prev.ascensionPoints || 0,
          ascensionUpgrades: snap ? snap.ascensionUpgrades : { ...(prev.ascensionUpgrades || {}) },
          totalGenerations: nextGenNum,
          completedTrials: [...(prev.completedTrials || [])]
        },
        snap ? snap.unlockedCharms : prev.unlockedCharms,
        snap ? snap.equippedCharms : prev.equippedCharms,
        {
          posEventsDone: [...(prev.posEventsDone || [])],
          posEventCaps: { ...(prev.posEventCaps || {}) },
          rivalPerksUnlocked: [...(prev.rivalPerksUnlocked || [])],
          rivalPerkCaps: { ...(prev.rivalPerkCaps || {}) },
          localClubLv: snap ? snap.localClubLv : prev.localClubLv || 1,
          localClubMemoryLv: Math.max(prev.localClubMemoryLv || 1, prev.localClubLv || 1),
          clubMates: snap ? snap.clubMates : { ...(prev.clubMates || {}) },
          clubFacilities: snap ? snap.clubFacilities : { ...(prev.clubFacilities || {}) },
          rivalCoopUnlocked: Boolean(prev.rivalCoopUnlocked),
          unlockedTraits: snap ? snap.unlockedTraits : [...(prev.unlockedTraits || [])],
          equippedTraits: snap ? snap.equippedTraits : [...(prev.equippedTraits || [])],
          intlCupsWon: prev.intlCupsWon || 0,
          protegeData: prev.protege || { archetypeId: null, bondLv: 1 },
          protegeBonds: { ...(prev.protegeBonds || {}) },
          partnerRecords: { ...(prev.partnerRecords || {}) },
          tacticalMastery: { ...(prev.tacticalMastery || {}) },
          euroMastery: { ...(prev.euroMastery || {}) },
          retainedHobbies: snap ? snap.hobbies : { ...(prev.hobbies || {}) },
          prophecyLv: snap ? snap.prophecyLv : prev.prophecyLv || 0,
          stockLv: snap ? snap.stockLv || 0 : prev.stockLv || 0,
          cryptoLv: snap ? snap.cryptoLv || 0 : prev.cryptoLv || 0,
          manualBuyMax: { ...(prev.manualBuyMax || {}) },
        customClubNames: { ...(prev.customClubNames || {}) },
        challengeLevels: { ...(prev.challengeLevels || {}) },
        parallelWorldMemory: prev.parallelWorldMemory || null,
        cosmicStage: prev.cosmicStage || 0,
        cosmicInvested: prev.cosmicInvested || 0,
        cosmicContactWon: Boolean(prev.cosmicContactWon),
        seenEuroIntros: [...(prev.seenEuroIntros || [])],
        ...mentalAgeCarry(prev),
        equippedTitle: prev.equippedTitle || null,
        homeClubName: prev.homeClubName
        },
        snap ? snap.breakthroughs : prev.breakthroughs,
        snap ? snap.mastery : prev.mastery,
        [...(prev.unlockedEndings || [])],
        [...(prev.completedChallenges || [])],
        null,
        prev.tacticalStyle || 'balanced',
        prev.qolToggles || { autoGearBuy: true, autoSocialRun: false, autoCareerPath: false, hideCompleted: false },
        null
      );
      return {
        ...restored,
        tutorialSeenVersion: prev.tutorialSeenVersion || CURRENT_TUTORIAL_VERSION
      };
    });
    pushToast('🔄 チャレンジ終了', '挑戦前の全資産・ブレイクスルー・習慣熟練を完全に復元しました！', 'sky');
  };

  // --- 第1段階転生：継承結晶アップグレード購入（前提条件チェック＆超過装備補正） ---
  const buyLegacyUpgrade = (upg) => {
    setGameState((prev) => {
      if (upg.requiresId && (prev.legacyUpgrades?.[upg.requiresId] || 0) < 1) return prev;
      const curLv = prev.legacyUpgrades?.[upg.id] || 0;
      const maxLv = upg.maxLv || 99;
      if (curLv >= maxLv) return prev;

      const calc = calcBulkSingleResource(curLv, maxLv, buyAmount, prev.legacyPoints, upg.baseCost, upg.growth);
      if (calc.count === 0) return prev;

      const nextLegacyUpgrades = { ...prev.legacyUpgrades, [upg.id]: calc.nextLv };
      const nextLegacyMarks = markManualBuy(prev.manualBuyMax, upg.id, calc.nextLv);
      const memLv = nextLegacyUpgrades.tactical_memory || 0;
      const schedLv = prev.upgrades?.ai_schedule || 0;
      const newCaps = computeIndividualStatCaps(
        prev.generation,
        nextLegacyUpgrades,
        prev.achievements,
        prev.position,
        prev.bodyType,
        prev.genomes,
        prev.fusedGenomes,
        prev.secretGenomes,
        prev.ascensionUpgrades,
        prev.endlessInvest,
        prev.posEventCaps,
        prev.rivalPerkCaps,
        prev.completedTrials,
        prev.ascensionCount || 0,
        prev.unlockedEndings,
        prev.completedChallenges,
        prev.activeChallenge,
        prev.protegeBonds,
        capAgeOf(prev),
        prev.activeChallengeLv || 1
      );

      const nextQol = {
        ...prev.qolToggles,
        autoGearBuy: upg.id === 'auto_gear_agent' ? true : prev.qolToggles?.autoGearBuy !== false,
        autoSocialRun: upg.id === 'auto_social_secretary' ? true : prev.qolToggles?.autoSocialRun === true
      };
      const nextAutoActions =
        upg.id === 'auto_drill_switcher' && prev.unlocks.autoFeature
          ? computeOptimalAutoList(prev)
          : prev.autoActions;

      const next = {
        ...prev,
        legacyPoints: prev.legacyPoints - calc.totalCost,
        legacyUpgrades: nextLegacyUpgrades,
        manualBuyMax: nextLegacyMarks,
        qolToggles: nextQol,
        autoActions: nextAutoActions,
        statCaps: newCaps,
        maxCharmSlots: computeMaxCharmSlots(nextLegacyUpgrades, prev.ascensionUpgrades, prev.genomes),
        maxTraitSlots: computeMaxTraitSlots(
          prev.ascensionCount || 0,
          prev.ascensionUpgrades,
          nextLegacyUpgrades,
          prev.breakthroughs
        ),
        maxRetireAge: upg.id === 'iron_body' ? Math.round(prev.maxRetireAge + calc.count * 2.0) : prev.maxRetireAge,
        maxAutoSlots: prev.breakthroughs?.smart_auto_all ? 5 : Math.min(5, 1 + memLv + Math.min(4, schedLv))
      };
      addLogMsg(next, `💎【継承強化】「${upg.name}」Lv.${calc.nextLv}を刻んだ！（+${calc.count}Lv）`, 'levelup');
      if (upg.id === 'speed_2x') pushToast('⏩ 1.5x解放', 'ヘッダーの速度ボタンで1.5xを選べる', 'sky');
      if (upg.id === 'speed_4x') pushToast('⏩ 2x解放', 'ヘッダーの速度ボタンで2xを選べる', 'amber');
      return next;
    });
  };

  // --- 上位転生（第2〜第5段階）アップグレード購入（8x速度解放対応） ---
  const buyAscensionUpgrade = (upg) => {
    setGameState((prev) => {
      const curLv = prev.ascensionUpgrades?.[upg.id] || 0;
      const maxLv = upg.maxLv || 99;
      if (curLv >= maxLv) return prev;

      const calc = calcBulkSingleResource(curLv, maxLv, buyAmount, prev.ascensionPoints || 0, upg.baseCost, upg.growth);
      if (calc.count === 0) return prev;

      const nextAscUpgrades = { ...(prev.ascensionUpgrades || {}), [upg.id]: calc.nextLv };
      const newCaps = computeIndividualStatCaps(
        prev.generation,
        prev.legacyUpgrades,
        prev.achievements,
        prev.position,
        prev.bodyType,
        prev.genomes,
        prev.fusedGenomes,
        prev.secretGenomes,
        nextAscUpgrades,
        prev.endlessInvest,
        prev.posEventCaps,
        prev.rivalPerkCaps,
        prev.completedTrials,
        prev.ascensionCount || 0,
        prev.unlockedEndings,
        prev.completedChallenges,
        prev.activeChallenge,
        prev.protegeBonds,
        capAgeOf(prev),
        prev.activeChallengeLv || 1
      );

      const next = {
        ...prev,
        ascensionPoints: (prev.ascensionPoints || 0) - calc.totalCost,
        ascensionUpgrades: nextAscUpgrades,
        maxCharmSlots: computeMaxCharmSlots(prev.legacyUpgrades, nextAscUpgrades, prev.genomes),
        maxTraitSlots: computeMaxTraitSlots(
          prev.ascensionCount || 0,
          nextAscUpgrades,
          prev.legacyUpgrades,
          prev.breakthroughs
        ),
        statCaps: newCaps
      };
      addLogMsg(next, `👑【神域超越強化】「${upg.name}」Lv.${calc.nextLv}を刻んだ！（+${calc.count}Lv）`, 'levelup');
      if (upg.id === 'speed_8x') pushToast('⚡ 3x解放', 'ヘッダーの速度ボタンで3xを選べる', 'amber');
      return next;
    });
  };

  // --- 進路選択の確定 ---
  const handleSelectCareerPath = (opt) => {
    if (!opt.unlocked) return;
    if (Date.now() - modalOpenedAtRef.current < 850) return;

    setGameState((prev) => {
      const next = {
        ...prev,
        careerPath: opt.id,
        careerPathLabel: opt.shortTitle,
        clubName: opt.clubTitle || opt.shortTitle,
        clubSlot: `path_${opt.id}`,
        categoryId: Math.max(prev.categoryId, opt.setCategoryId ?? prev.categoryId),
        money: prev.money + (opt.bonusMoney || 0),
        storyFlavor: `🧭【進路決定】「${opt.title}」へ進学！新たな仲間とライバルが待つ舞台へ踏み出した！`,
        achievements:
          opt.achievementId && !prev.achievements.includes(opt.achievementId)
            ? [...prev.achievements, opt.achievementId]
            : prev.achievements
      };
      addLogMsg(next, `🧭【進路決定】「${opt.title}」へ進んだ！`, 'story');
      // 18歳で欧州へ直行する進路（cat12）でも、国の文章を初回だけ出す
      enterEuroCountry(next);
      next.pendingModal = null;
      return next;
    });
    setCareerChoiceModal(null);
    setCareerModalHidden(false);
  };

  // --- 強制タイムリープモーダル確認 ---
  const handleProceedFromTruckModal = (mode = 'reincarnate') => {
    if (Date.now() - modalOpenedAtRef.current < 850) return;
    setTruckEventModal(null);
    setGameState((prev) => ({ ...prev, pendingModal: null }));
    openCreatorModal(mode);
  };

  // --- 選手クリエイトモーダル起動 ---
  const openCreatorModal = (mode) => {
    setConfirmAscend(false);
    const gainHoly = mode === 'ascend' ? calculateAscensionGain(gameState) : 0;
    setCreatorModal({
      open: true,
      mode,
      ascensionAwarded: gainHoly,
      playerName: gameState.playerName,
      bodyType: gameState.bodyType,
      position: gameState.position,
      hometown: gameState.hometown || '',
      selectedChallenge: null
    });
  };

  const canChooseBody = (mode) => mode === 'new' || bodyChoiceFree(gameState);

  // 地元を選べるか。1周目（新規）と、まだ決めていない人（v0.7.1 までのセーブ）は選べる。
  // 決めたあとは固定（生まれる場所は変えられない）。結晶強化「故郷の書き換え」を持っていれば選び直せる
  const canChooseHometown = (mode) =>
    mode === 'new' || !gameState.hometown || (gameState.legacyUpgrades?.hometown_move || 0) >= 1;

  // --- 転生・新規開始確定（第二転生以降のタイムリープ趣旨リセット＆フレーバーテキスト強化！） ---
  const handleConfirmCreator = () => {
    // 転生直後に時間を止めるか（設定で切り替えられる）
    if (creatorModal.mode !== 'new' && gameState.qolToggles?.pauseOnRebirth === true) {
      setIsPaused(true);
    }

    const profile = {
      playerName: creatorModal.playerName.trim() || '蒼井 翼',
      position: creatorModal.position,
      bodyType: canChooseBody(creatorModal.mode) ? creatorModal.bodyType : gameState.bodyType,
      hometown: canChooseHometown(creatorModal.mode) ? creatorModal.hometown || null : gameState.hometown || null
    };

    if (creatorModal.mode === 'new') {
      setGameState({
        ...createInitialState(1, 0, {}, [], [], profile),
        tutorialSeenVersion: CURRENT_TUTORIAL_VERSION
      });
      setCreatorModal((prev) => ({ ...prev, open: false }));
      setBottomTab('matches');
      return;
    }

    if (creatorModal.mode === 'ascend') {
      setGameState((prev) => {
        const workingPrev = { ...prev };
        checkGenomeAwakening(workingPrev, true);

        const gainHolyPts = calculateAscensionGain(workingPrev);
        const hofEntry = {
          gen: workingPrev.totalGenerations || workingPrev.generation,
          name: workingPrev.playerName,
          pos: workingPrev.position,
          height: workingPrev.targetHeight,
          cat: CATEGORIES[workingPrev.categoryId].name,
          rating: Math.max(workingPrev.peakRatingReached || 0, getTotalRating(workingPrev)),
          goals: workingPrev.goals,
          assists: workingPrev.assists,
          crystals: 0
        };

        const nextGenNum = (workingPrev.totalGenerations || workingPrev.generation) + 1;
        const nextAscCount = (workingPrev.ascensionCount || 0) + 1;
        // 第二転生・第三転生時は「タイムリープの原点回帰」として習慣熟練も深くリセットしつつ聖杯で超成長
        const isSecondPlusAsc = nextAscCount >= 2;

        // 上位転生は「差し出して、代わりに上の段階へ行く」ための転生。
        // 本人指摘（2026-11-23）:
        //   「2次転生してすぐ1次転生ができるゲームバランスはつまらない。
        //     なんとかして2次転生後はポンコツ状態にして、
        //     もう一度弱くなったけどさらに強くなるため頑張る！ってノリにしたい」
        //
        // 継承結晶はもともと失う設計だったが、ゲノムをそのまま持ち越していたため
        // 転生直後から戦力が残っていた。ゲノムと融合ゲノムも手放す。
        // どちらも能力値から自動で再解放される仕組みなので、
        // 鍛え直せば戻る＝「もう一度積み上げる」対象になる。
        //
        // 残すもの: 隠しゲノム・進路アーカイブ・ED・試練・チャレンジ達成・
        //           弟子と恋人の図鑑記録・特性の解放記録
        const wipedGenomes = {};
        const wipedFused = [];

        // v0.8: 結晶強化・ブレイクスルーは、聖杯の「前世記憶のサルベージ」の割合だけ持ち越す（既定0%）。
        // 第2段階以降は、習慣熟練と相場の記憶（競馬・株・暗号資産）も同じ割合まで削る。
        // オーナー「2次転生するともっと弱くなる要素を入れたい。1次転生の要素が引き継がれ過ぎている」
        const salvageRate = salvageRateOf(workingPrev.ascensionUpgrades);
        const keepForesight = (lv) => (isSecondPlusAsc ? Math.floor((lv || 0) * salvageRate) : lv || 0);

        const nextSt = createInitialState(
          nextGenNum,
          0,
          salvageLevels(workingPrev.legacyUpgrades, salvageRate),
          [hofEntry, ...(workingPrev.hallOfFame || [])].slice(0, 20),
          workingPrev.achievements,
          profile,
          wipedGenomes,
          wipedFused,
          workingPrev.archivedGenomes,
          workingPrev.secretGenomes,
          {
            totalCareerGoals: workingPrev.totalCareerGoals || 0,
            totalCareerAssists: workingPrev.totalCareerAssists || 0,
            careerWins: workingPrev.careerWins || 0,
            careerTotalMatches: workingPrev.careerTotalMatches || 0,
            careerDefMatches: workingPrev.careerDefMatches || 0,
            careerVeteranMonths: workingPrev.careerVeteranMonths || 0,
            careerDrillCounts: { ...workingPrev.careerDrillCounts },
            careerPosMatches: { ...workingPrev.careerPosMatches },
            careerBodyWins: { ...workingPrev.careerBodyWins },
            careerPathWins: { ...workingPrev.careerPathWins },
            careerPathMatches: { ...workingPrev.careerPathMatches },
            careerUnderdogCups: workingPrev.careerUnderdogCups || 0,
            careerUniPoints: workingPrev.careerUniPoints || 0,
            careerTotalAffection: workingPrev.careerTotalAffection || 0,
            careerFamilyEvents: workingPrev.careerFamilyEvents || 0,
            careerHobbyTotalLv: workingPrev.careerHobbyTotalLv || 0,
            careerCoachLessons: workingPrev.careerCoachLessons || 0,
            careerTeamDinners: workingPrev.careerTeamDinners || 0,
            careerRivalWins: workingPrev.careerRivalWins || 0,
            careerMediaCount: workingPrev.careerMediaCount || 0,
            careerEuroCcWins: workingPrev.careerEuroCcWins || 0,
            careerWorldWins: workingPrev.careerWorldWins || 0,
            careerProtegeExp: workingPrev.careerProtegeExp || 0,
            careerCleanSheets: workingPrev.careerCleanSheets || 0,
            careerSchoolTours: workingPrev.careerSchoolTours || 0,
            careerSonWins: workingPrev.careerSonWins || 0,
            careerDaughterWins: workingPrev.careerDaughterWins || 0
          },
          null,
          {
            ascensionCount: nextAscCount,
            ascensionPoints: (workingPrev.ascensionPoints || 0) + gainHolyPts,
            ascensionUpgrades: { ...(workingPrev.ascensionUpgrades || {}) },
            totalGenerations: nextGenNum,
            completedTrials: [...(workingPrev.completedTrials || [])]
          },
          workingPrev.unlockedCharms,
          workingPrev.equippedCharms,
          {
            // イベントを見た記録は残すが、そこで得た上限ボーナスは手放す。
            // クラブも、国際タイトルの蓄積も一から。
            posEventsDone: [...(workingPrev.posEventsDone || [])],
            posEventCaps: {},
            rivalPerksUnlocked: [...(workingPrev.rivalPerksUnlocked || [])],
            rivalPerkCaps: {},
            localClubLv: 1,
            localClubMemoryLv: Math.max(workingPrev.localClubMemoryLv || 1, workingPrev.localClubLv || 1),
            clubMates: {},
            clubFacilities: {},
            rivalCoopUnlocked: Boolean(workingPrev.rivalCoopUnlocked),
            unlockedTraits: [...(workingPrev.unlockedTraits || [])],
            equippedTraits: [],
            intlCupsWon: 0,
            protegeData: workingPrev.protege || { archetypeId: null, bondLv: 1 },
            protegeBonds: { ...(workingPrev.protegeBonds || {}) },
            partnerRecords: { ...(workingPrev.partnerRecords || {}) },
            tacticalMastery: { ...(workingPrev.tacticalMastery || {}) },
            euroMastery: { ...(workingPrev.euroMastery || {}) },
            retainedHobbies: { ...(workingPrev.hobbies || {}) },
            prophecyLv: keepForesight(workingPrev.prophecyLv),
            stockLv: keepForesight(workingPrev.stockLv),
            cryptoLv: keepForesight(workingPrev.cryptoLv),
            manualBuyMax: { ...(workingPrev.manualBuyMax || {}) },
        customClubNames: { ...(workingPrev.customClubNames || {}) },
        challengeLevels: { ...(workingPrev.challengeLevels || {}) },
        parallelWorldMemory: recordParallelWorld(workingPrev.parallelWorldMemory, pwSnapshotOf(workingPrev)),
        cosmicStage: workingPrev.cosmicStage || 0,
        cosmicInvested: workingPrev.cosmicInvested || 0,
        cosmicContactWon: Boolean(workingPrev.cosmicContactWon),
        seenEuroIntros: [...(workingPrev.seenEuroIntros || [])],
        ...mentalAgeCarry(workingPrev),
        equippedTitle: workingPrev.equippedTitle || null,
        homeClubName: workingPrev.homeClubName
          },
          salvageFlags(workingPrev.breakthroughs, salvageRate),
          isSecondPlusAsc ? salvageLevels(workingPrev.mastery, salvageRate) : { ...(workingPrev.mastery || {}) },
          [...(workingPrev.unlockedEndings || [])],
          [...(workingPrev.completedChallenges || [])],
          null,
          workingPrev.tacticalStyle || 'balanced',
          workingPrev.qolToggles || { autoGearBuy: true, autoSocialRun: false, autoCareerPath: false, hideCompleted: false },
          null
        );

        let ascFlavor;
        try {
          ascFlavor = ascensionFlavor(workingPrev, nextAscCount, gainHolyPts);
        } catch {
          ascFlavor = `【第${nextAscCount + 1}段階転生】超越の聖杯 ${gainHolyPts} を得て、再び5歳の春へ。`;
        }

        return {
          ...nextSt,
          storyFlavor: `【第${nextAscCount + 1}段階転生】超越の聖杯 🏆+${gainHolyPts} を得て、再び5歳の春へ。`,
          // 本文はモーダルで読ませる。ステータス欄は2行しか出ない
          pendingEnding: {
            id: `asc_${nextAscCount}`,
            code: `👑 第${nextAscCount + 1}段階転生`,
            name: '',
            sub: `超越の聖杯 🏆+${gainHolyPts}`,
            reward: '',
            text: ascFlavor
          },
          tutorialSeenVersion: workingPrev.tutorialSeenVersion || CURRENT_TUTORIAL_VERSION
        };
      });
      // タブは切り替えない（オーナー「タイムリープ後、画面タブが切り替わるのウザい。基本元のタブが
      // 表示されてるようにして」）。次の人生で見えないタブだったときは、下の tabDefs の確認で試合タブへ戻す
    } else {
      setGameState((prev) => {
        const workingPrev = { ...prev };
        checkGenomeAwakening(workingPrev, true);

        const gainPts = calculateLegacyGain(workingPrev);
        const hofEntry = {
          gen: workingPrev.totalGenerations || workingPrev.generation,
          name: workingPrev.playerName,
          pos: workingPrev.position,
          height: workingPrev.targetHeight,
          cat: CATEGORIES[workingPrev.categoryId].name,
          rating: Math.max(workingPrev.peakRatingReached || 0, getTotalRating(workingPrev)),
          goals: workingPrev.goals,
          assists: workingPrev.assists,
          crystals: gainPts
        };

        const carriedUpgrades = {};
        if (workingPrev.breakthroughs?.reincarnate_compass) {
          for (const [k, v] of Object.entries(workingPrev.upgrades || {})) {
            carriedUpgrades[k] = Math.floor(v * 0.5);
          }
        }

        const nextGenNum = (workingPrev.totalGenerations || workingPrev.generation) + 1;
        const nextSt = createInitialState(
          workingPrev.generation + 1,
          workingPrev.legacyPoints + gainPts,
          workingPrev.legacyUpgrades,
          [hofEntry, ...(workingPrev.hallOfFame || [])].slice(0, 20),
          workingPrev.achievements,
          profile,
          workingPrev.genomes,
          workingPrev.fusedGenomes,
          workingPrev.archivedGenomes,
          workingPrev.secretGenomes,
          {
            totalCareerGoals: workingPrev.totalCareerGoals || 0,
            totalCareerAssists: workingPrev.totalCareerAssists || 0,
            careerWins: workingPrev.careerWins || 0,
            careerTotalMatches: workingPrev.careerTotalMatches || 0,
            careerDefMatches: workingPrev.careerDefMatches || 0,
            careerVeteranMonths: workingPrev.careerVeteranMonths || 0,
            careerDrillCounts: { ...workingPrev.careerDrillCounts },
            careerPosMatches: { ...workingPrev.careerPosMatches },
            careerBodyWins: { ...workingPrev.careerBodyWins },
            careerPathWins: { ...workingPrev.careerPathWins },
            careerPathMatches: { ...workingPrev.careerPathMatches },
            careerUnderdogCups: workingPrev.careerUnderdogCups || 0,
            careerUniPoints: workingPrev.careerUniPoints || 0,
            careerTotalAffection: workingPrev.careerTotalAffection || 0,
            careerFamilyEvents: workingPrev.careerFamilyEvents || 0,
            careerHobbyTotalLv: workingPrev.careerHobbyTotalLv || 0,
            careerCoachLessons: workingPrev.careerCoachLessons || 0,
            careerTeamDinners: workingPrev.careerTeamDinners || 0,
            careerRivalWins: workingPrev.careerRivalWins || 0,
            careerMediaCount: workingPrev.careerMediaCount || 0,
            careerEuroCcWins: workingPrev.careerEuroCcWins || 0,
            careerWorldWins: workingPrev.careerWorldWins || 0,
            careerProtegeExp: workingPrev.careerProtegeExp || 0,
            careerCleanSheets: workingPrev.careerCleanSheets || 0,
            careerSchoolTours: workingPrev.careerSchoolTours || 0,
            careerSonWins: workingPrev.careerSonWins || 0,
            careerDaughterWins: workingPrev.careerDaughterWins || 0
          },
          carriedUpgrades,
          {
            ascensionCount: workingPrev.ascensionCount || 0,
            ascensionPoints: workingPrev.ascensionPoints || 0,
            ascensionUpgrades: { ...(workingPrev.ascensionUpgrades || {}) },
            totalGenerations: nextGenNum,
            completedTrials: [...(workingPrev.completedTrials || [])]
          },
          workingPrev.unlockedCharms,
          workingPrev.equippedCharms,
          {
            posEventsDone: [...(workingPrev.posEventsDone || [])],
            posEventCaps: { ...(workingPrev.posEventCaps || {}) },
            rivalPerksUnlocked: [...(workingPrev.rivalPerksUnlocked || [])],
            rivalPerkCaps: { ...(workingPrev.rivalPerkCaps || {}) },
            localClubLv: workingPrev.localClubLv || 1,
            localClubMemoryLv: Math.max(workingPrev.localClubMemoryLv || 1, workingPrev.localClubLv || 1),
            clubMates: { ...(workingPrev.clubMates || {}) },
            clubFacilities: { ...(workingPrev.clubFacilities || {}) },
            rivalCoopUnlocked: Boolean(workingPrev.rivalCoopUnlocked),
            unlockedTraits: [...(workingPrev.unlockedTraits || [])],
            equippedTraits: [...(workingPrev.equippedTraits || [])],
            intlCupsWon: workingPrev.intlCupsWon || 0,
            protegeData: workingPrev.protege || { archetypeId: null, bondLv: 1 },
            protegeBonds: { ...(workingPrev.protegeBonds || {}) },
            partnerRecords: { ...(workingPrev.partnerRecords || {}) },
            tacticalMastery: { ...(workingPrev.tacticalMastery || {}) },
            euroMastery: { ...(workingPrev.euroMastery || {}) },
            retainedHobbies: { ...(workingPrev.hobbies || {}) },
            prophecyLv: workingPrev.prophecyLv || 0,
            stockLv: workingPrev.stockLv || 0,
            cryptoLv: workingPrev.cryptoLv || 0,
            manualBuyMax: { ...(workingPrev.manualBuyMax || {}) },
        customClubNames: { ...(workingPrev.customClubNames || {}) },
        challengeLevels: { ...(workingPrev.challengeLevels || {}) },
        parallelWorldMemory: recordParallelWorld(workingPrev.parallelWorldMemory, pwSnapshotOf(workingPrev)),
        cosmicStage: workingPrev.cosmicStage || 0,
        cosmicInvested: workingPrev.cosmicInvested || 0,
        cosmicContactWon: Boolean(workingPrev.cosmicContactWon),
        seenEuroIntros: [...(workingPrev.seenEuroIntros || [])],
        ...mentalAgeCarry(workingPrev),
        equippedTitle: workingPrev.equippedTitle || null,
        homeClubName: workingPrev.homeClubName
          },
          workingPrev.breakthroughs,
          workingPrev.mastery,
          [...(workingPrev.unlockedEndings || [])],
          [...(workingPrev.completedChallenges || [])],
          null,
          workingPrev.tacticalStyle || 'balanced',
          workingPrev.qolToggles || { autoGearBuy: true, autoSocialRun: false, autoCareerPath: false, hideCompleted: false },
          null
        );
        return {
          ...nextSt,
          tutorialSeenVersion: workingPrev.tutorialSeenVersion || CURRENT_TUTORIAL_VERSION
        };
      });
      // タブは切り替えない（同上。v0.7.1 までは「⏳ 転生・試練」の結晶強化へ移っていた）
    }

    setCreatorModal((prev) => ({ ...prev, open: false }));
  };

  // --- 任意タイムリープ（8周目から・結晶強化が必要） ---
  //
  // 次のティックで引退処理に入るので、成績モーダルも演出もそのまま出る。
  // 任意のタイムリープには、周回数と「任意タイムリープ」の両方が要る。
  // 本人の指示（2026-12-03）:
  //   「自由にタイムリープできるようになるのは8週目くらいからにしたい。
  //     アイテム購入必須にするか」
  const canEndLifeNow =
    (gameState.totalGenerations || gameState.generation || 1) >= FREE_LEAP_MIN_GEN &&
    (gameState.legacyUpgrades?.free_leap || 0) >= 1 &&
    !gameState.isRetired &&
    gameState.age >= 15;

  // --- 所属チーム・学校・地元クラブの名前を変える（Gemini 第5回答 §3-1）---
  // 変えた名前は枠ごとに覚え、次の人生で同じ枠に入ったときもその名前になる。
  // 空欄で確定すると、周回ごとの候補（src/data/clubNames.js）に戻る。
  const startRename = (target) => {
    setRenameTarget(target);
    setRenameDraft(
      target === 'home' ? homeClubNameOf(gameState) : gameState.clubName || currentCat.clubDefault
    );
  };
  const commitRename = () => {
    const name = renameDraft.trim().slice(0, CLUB_NAME_MAX_LEN);
    setGameState((prev) => {
      if (renameTarget === 'home') {
        return { ...prev, homeClubName: name || DEFAULT_HOME_CLUB_NAME };
      }
      const slot = prev.clubSlot || `cat${prev.categoryId}`;
      const custom = { ...(prev.customClubNames || {}) };
      if (name) custom[slot] = name;
      else delete custom[slot];
      const next = { ...prev, customClubNames: custom, clubSlot: slot };
      next.clubName =
        name ||
        pickClubName(
          slot,
          prev.totalGenerations || prev.generation,
          custom,
          CATEGORIES[prev.categoryId]?.clubDefault,
          prev.hometown
        );
      return next;
    });
    setRenameTarget(null);
  };
  const renameEditor = (
    <span className="inline-flex items-center gap-1">
      <input
        value={renameDraft}
        maxLength={CLUB_NAME_MAX_LEN}
        onChange={(e) => setRenameDraft(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') commitRename();
          if (e.key === 'Escape') setRenameTarget(null);
        }}
        aria-label="新しい名前"
        className="bg-slate-900 border border-slate-600 px-1 py-0.5 text-[10px] text-white w-40"
        autoFocus
      />
      <button onClick={commitRename} className="px-1.5 py-0.5 bg-sky-800 text-white text-[9px] cursor-pointer">
        決定
      </button>
      <button
        onClick={() => setRenameTarget(null)}
        className="px-1.5 py-0.5 bg-slate-800 text-slate-300 text-[9px] cursor-pointer"
      >
        やめる
      </button>
    </span>
  );

  const requestEndLife = () => {
    setGameState((prev) => {
      if (prev.isRetired) return prev;
      const next = { ...prev, endLifeRequested: true };
      addLogMsg(next, '⏳【任意タイムリープ】今季でこの人生を切り上げ、5歳の春へ戻ることにした。', 'story');
      return next;
    });
    setConfirmEndLife(false);
  };

  // --- セーブ書き出し・復元・初期化 ---
  const exportableSave = () => ({ ...gameState, saveVersion: SAVE_FORMAT_VERSION, exportedAt: Date.now() });

  const handleExportSave = () => {
    try {
      const json = JSON.stringify(exportableSave());
      setSaveTransferText(json);
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(json).catch(() => {});
      }
      pushToast('💾 セーブデータ書き出し完了', 'テキスト欄へ出力＆クリップボードへコピーしました！', 'sky');
    } catch (e) {
      pushToast('⚠️ 書き出し失敗', 'データのシリアライズに失敗しました。', 'rose');
    }
  };

  // ファイルに保存（v1.0）。スマホではクリップボードの長文コピーが失敗しやすいので、ファイルでも残せるようにする
  const handleDownloadSave = () => {
    try {
      const json = JSON.stringify(exportableSave());
      const d = new Date();
      const pad = (n) => String(n).padStart(2, '0');
      const stamp = `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}`;
      const gen = gameState.totalGenerations || gameState.generation || 1;
      const blob = new Blob([json], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `football-chronicle_周回${gen}_${stamp}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      pushToast('💾 セーブをファイルに保存', a.download, 'sky');
    } catch {
      pushToast('⚠️ 保存失敗', 'ファイルを作れませんでした。テキストの書き出しを使ってください。', 'rose');
    }
  };

  // 読み込んだセーブは localStorage に書いてから再読み込みする。
  // 起動時の移行処理（古い版のセーブの補正）を必ず通すため。setGameState で直接入れると素通りする。
  const applyImportedSave = (text) => {
    let parsed;
    try {
      parsed = JSON.parse(String(text || '').trim());
    } catch {
      pushToast('⚠️ 復元エラー', 'JSON形式が正しくありません。', 'rose');
      return;
    }
    if (!parsed || !parsed.stats || typeof parsed.stats.tec !== 'number') {
      pushToast('⚠️ 無効なセーブデータ', '正しいセーブJSONを指定してください。', 'rose');
      return;
    }
    if ((parsed.saveVersion || 0) > SAVE_FORMAT_VERSION) {
      pushToast('⚠️ 新しい版のセーブ', 'このセーブは、いまより新しい版のゲームで作られています。ページを再読み込みしてから試してください。', 'rose');
      return;
    }
    try {
      // 書き出した時刻からの経過分を進めないよう、最終プレイ時刻はいまにする
      const { exportedAt: _exportedAt, ...rest } = parsed;
      localStorage.setItem(SAVE_KEY, JSON.stringify({ ...rest, lastPlayedAt: Date.now() }));
    } catch {
      pushToast('⚠️ 復元エラー', 'ブラウザにセーブを書き込めませんでした。', 'rose');
      return;
    }
    window.location.reload();
  };

  const handleImportSave = () => applyImportedSave(saveTransferText);

  const saveFileInputRef = useRef(null);
  const handleImportSaveFile = (e) => {
    const file = e.target.files && e.target.files[0];
    e.target.value = '';
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => applyImportedSave(reader.result);
    reader.onerror = () => pushToast('⚠️ 読み込み失敗', 'ファイルを読めませんでした。', 'rose');
    reader.readAsText(file);
  };

  const handleHardReset = () => {
    localStorage.removeItem(SAVE_KEY);
    setGameState({
      ...createInitialState(),
      tutorialSeenVersion: CURRENT_TUTORIAL_VERSION
    });
    setConfirmHardReset(false);
    setShowHelp(false);
    setCreatorModal({
      open: true,
      mode: 'new',
      ascensionAwarded: 0,
      playerName: '蒼井 翼',
      bodyType: 'balanced',
      position: 'CF',
      selectedChallenge: null
    });
  };

  // --- 画面描画用メモ化計算 ---
  const rating = getTotalRating(gameState);
  const currentCat = CATEGORIES[gameState.categoryId] || CATEGORIES[0];
  // 次の段。旧W杯の段（14）は飛ばす（v0.7）
  const nextCatId = categoryAbove(gameState.categoryId);
  const nextCat = nextCatId !== gameState.categoryId ? CATEGORIES[nextCatId] : null;
  // 大人のリーグ（社会人以上）はシーズンの勝点で上がる
  const promoteLine = gameState.categoryId >= 7 ? leagueOf(gameState.categoryId).promote : null;
  const seasonPtsNow = gameState.season?.catId === gameState.categoryId ? gameState.season.points : 0;
  const legacyGain = calculateLegacyGain(gameState);
  const stage = getCareerStageInfo(gameState.age, gameState.maxRetireAge);
  const currentHeight = getDynamicHeight(gameState.age, gameState.targetHeight);
  const squadRole = getSquadRoleInfo(rating, gameState.categoryId);
  const fanRank = getFanRankInfo(gameState.fans || 0);
  const { effMaxStam, effMaxMent } = getEffectiveMaxResources(gameState);
  const activeSynergies = getActiveSynergies(gameState);
  const isFeverActive = (gameState.zoneFeverMonths || 0) > 0;
  const activeChObj = gameState.activeChallenge
    ? CHALLENGES_DEF.find((c) => c.id === gameState.activeChallenge)
    : null;

  // 挑戦中の縛りチャレンジが、いま達成条件を満たしているか。
  // ヘッダーに常時出す（以前はコードしか出ておらず、何が目標か分からなかった）
  // --- トロフィー集計 ---
  // 実績がタブごとに散っていて「どこまでコンプしたか」が分からなかったので、
  // 殿堂タブに1枚の一覧として集約する。
  const trophySections = [
    {
      key: 'ending',
      label: 'エンディング',
      icon: '📖',
      done: gameState.unlockedEndings?.length || 0,
      total: ENDINGS_DEF.length,
      items: ENDINGS_DEF.map((d) => ({
        name: endingHintOpen(d, gameState) ? d.name : `${d.code}: ？？？`,
        got: gameState.unlockedEndings?.includes(d.id)
      }))
    },
    {
      key: 'challenge',
      label: '縛りチャレンジ',
      icon: '⚔️',
      done: gameState.completedChallenges?.length || 0,
      total: CHALLENGES_DEF.length,
      items: CHALLENGES_DEF.map((d) => ({ name: d.name, got: gameState.completedChallenges?.includes(d.id) }))
    },
    {
      key: 'trial',
      label: '神域試練',
      icon: '🔥',
      done: gameState.completedTrials?.length || 0,
      total: ENDGAME_TRIALS_DEF.length,
      items: ENDGAME_TRIALS_DEF.map((d) => ({ name: d.name, got: gameState.completedTrials?.includes(d.id) }))
    },
    {
      key: 'fused',
      label: '融合ゲノム',
      icon: '🧬',
      done: gameState.fusedGenomes?.length || 0,
      total: FUSED_GENOME_DEF.length,
      items: FUSED_GENOME_DEF.map((d) => ({ name: d.name, got: gameState.fusedGenomes?.includes(d.id) }))
    },
    {
      key: 'secret',
      label: '隠しゲノム',
      icon: '🌑',
      done: gameState.secretGenomes?.length || 0,
      total: SECRET_GENOME_DEF.length,
      items: SECRET_GENOME_DEF.map((d) => ({ name: d.name, got: gameState.secretGenomes?.includes(d.id) }))
    },
    {
      key: 'charm',
      label: '絆のお守り',
      icon: '🏅',
      done: gameState.unlockedCharms?.length || 0,
      total: CHARMS_DEF.length,
      items: CHARMS_DEF.map((d) => ({ name: d.name, got: gameState.unlockedCharms?.includes(d.id) }))
    },
    {
      key: 'trait',
      label: 'ハイブリッド特性',
      icon: '⚡',
      done: gameState.unlockedTraits?.length || 0,
      total: POSITION_TRAITS_DEF.length,
      items: POSITION_TRAITS_DEF.map((d) => ({ name: d.name, got: gameState.unlockedTraits?.includes(d.id) }))
    },
    {
      key: 'path',
      label: '進路ゲノム',
      icon: '🧭',
      done: BASE_GENOME_DEF.filter((d) => d.isPathGenome && (gameState.genomes?.[d.id] || 0) >= 5).length,
      total: BASE_GENOME_DEF.filter((d) => d.isPathGenome).length,
      items: BASE_GENOME_DEF.filter((d) => d.isPathGenome).map((d) => ({
        name: d.name.replace(/^【.*?】/, ''),
        got: (gameState.genomes?.[d.id] || 0) >= 5
      }))
    }
  ];
  const trophyDone = trophySections.reduce((a, b) => a + b.done, 0);
  const trophyTotal = trophySections.reduce((a, b) => a + b.total, 0);
  const trophyPct = trophyTotal > 0 ? Math.round((trophyDone / trophyTotal) * 100) : 0;

  const activeChRunLv = gameState.activeChallengeLv || 1;
  const activeChCleared = Boolean(activeChObj && clearedChLvOf(gameState, activeChObj.id) >= activeChRunLv);
  const activeChDone = Boolean(activeChObj && !activeChCleared && activeChObj.checkGoal(gameState));

  const isEuroStage = gameState.categoryId >= 12;
  const activeEuroObj = EURO_COUNTRIES[gameState.euroCountry] || EURO_COUNTRIES.england;
  const activeTierObj = RIVAL_TIERS[gameState.rival?.tierIdx || 0] || RIVAL_TIERS[0];
  const activeRivalName = isEuroStage ? activeEuroObj.rivalName : activeTierObj.name;
  const activeRivalRating = isEuroStage ? activeEuroObj.rivalRating : gameState.rival?.rating || 18;
  const activeRivalStory = isEuroStage
    ? activeEuroObj.rivalQuote
    : gameState.rivalCoopUnlocked
      ? activeTierObj.coopQuote
      : activeTierObj.quote;

  const activeProtegeObj = gameState.protege?.archetypeId
    ? PROTEGE_ARCHETYPES[gameState.protege.archetypeId]
    : null;
  const protegeRating = activeProtegeObj
    ? Number((rating * (0.52 + (gameState.protege?.bondLv || 1) * 0.045)).toFixed(1))
    : 0;

  const conditionRatio = gameState.stamina / Math.max(1, gameState.maxStamina);
  const condition =
    conditionRatio >= 1.05
      ? { label: '限界突破150%', badge: 'bg-amber-950 border-amber-400 text-amber-200' }
      : conditionRatio >= 0.72
        ? { label: '絶好調', badge: 'bg-emerald-950 border-emerald-600 text-emerald-300' }
        : conditionRatio >= 0.35
          ? { label: '良好', badge: 'bg-sky-950 border-sky-700 text-sky-300' }
          : { label: '疲労蓄積', badge: 'bg-rose-950 border-rose-700 text-rose-300' };

  const u = gameState.upgrades || {};
  const g = gameState.genomes || {};
  const hb = gameState.hobbies || {};
  const fused = gameState.fusedGenomes || [];
  const pObj = gameState.life?.married ? PARTNER_TYPES[gameState.life.partnerType] : null;
  const cafeLv = gameState.clubFacilities?.fac_cafeteria || 0;
  const commonRecMult =
    (1 + (u.bento_protein || 0) * 0.12) *
    (1 + (hb.cooking || 0) * 0.07) *
    (1 + (g.jr_local_dna || 0) * 0.04) *
    (1 + cafeLv * 0.06) *
    (pObj?.id === 'childhood' ? 1.08 : 1.0) *
    (gameState.equippedCharms?.includes('charm_lover') ? 1.22 : 1.0) *
    (gameState.unlockedEndings?.includes('ed_eternal_50') ? 1.18 : 1.0) *
    (gameState.equippedTraits?.includes('trait_sb') ? 1.12 : 1.0) *
    (activeSynergies.some((x) => x.id === 'syn_iron_dynamo') ? 1.3 : 1.0);
  const stamRecPreview = (
    (4.0 + gameState.maxStamina * 0.075) *
    commonRecMult *
    (1 + (g.engine_dna || 0) * 0.04) *
    (fused.includes('fused_total_football') ? 1.16 : 1.0)
  ).toFixed(1);
  const mentRecPreview = (
    (4.0 + gameState.maxMental * 0.075) *
    commonRecMult *
    (1 + (g.guardian_dna || 0) * 0.04) *
    (1 + (g.romance_bond_dna || 0) * 0.04) *
    (fused.includes('fused_aegis') ? 1.16 : 1.0)
  ).toFixed(1);

  const legLvSum = Object.values(gameState.legacyUpgrades || {}).reduce((a, b) => a + b, 0);
  const ascCount = gameState.ascensionCount || 0;
  // 第2転生以降の解放条件。
  //
  // 設計意図（本人）:
  //   「第二転生を J1 から海外にいくタイミングで行うようなバランスに」
  //   「第三転生は、海外トップリーグで活躍できるかできないかレベルから、
  //     完全無双できるようになる段階」
  //
  // 実測（docs/BALANCE_LOG.md）では 10周目に J1 / 結晶強化計Lv28、
  // 13周目に欧州中堅 / Lv33 なので、旧条件（Lv60・cat12）だと
  // Lv60 到達が27周目あたりになり、意図より15周ぶん遅かった。
  const canUnlockAscension = ascCount >= 1 || legLvSum >= 24 || (gameState.totalGenerations || gameState.generation) >= 5;
  // 段階が上がるごとに要求も上がるが、買える上限（MAX_LEGACY_LV_SUM）の
  // 55% で頭打ちにする。超えると到達不能になって詰む。
  const ascReqCrystalLv = Math.min(Math.floor(MAX_LEGACY_LV_SUM * 0.55), 28 + ascCount * 12);
  const ascReqCatId = Math.min(18, 11 + ascCount);
  // 条件は「いまの所属」ではなく「この人生で到達した最高カテゴリ」で見る。
  //
  // 本人の指摘（2026-11-26）:
  //   「寿命になると強制的に第一転生されるのは困る。第二転生の最後のアイテムが
  //     なかなか買えないので、聖杯の数を集めようと思って何度か第二転生を
  //     周回するつもりだった」
  //
  // 衰えて降格してから引退するので、いまの所属で判定すると
  // 条件を満たしていた人生でも上位転生できずに第一転生へ流されていた。
  const reachedCatId = Math.max(gameState.categoryId || 0, gameState.peakCategoryId || 0);
  // 縛りをいくつ制覇したか。
  // 本人の設計（2026-11-30）:
  //   「4までクリアしたら2次転生、そこからちょっとずつ強くなって
  //     8までクリアと2次転生を繰り返す」
  const ascReqChallenges = Math.min(CHALLENGES_DEF.length, 4 + ascCount * 4);
  const clearedChallenges = (gameState.completedChallenges || []).length;
  // 第2段階 → 第3段階（星辰輪廻）は、宇宙との交信でゼノ・イレブンに勝っていることも条件（v0.8）
  const ascNeedsCosmic = ascCount === 1 && !gameState.cosmicContactWon;
  const canAscendNow =
    legLvSum >= ascReqCrystalLv &&
    reachedCatId >= ascReqCatId &&
    clearedChallenges >= ascReqChallenges &&
    !ascNeedsCosmic;
  // 宇宙との交信技術の解放（第2段階以降・トロフィー75%以上）。一度始めたら条件は問わない
  const cosmicOpen =
    ascCount >= 1 && (cosmicStageOf(gameState) > 0 || trophyDone >= Math.ceil(trophyTotal * COSMIC_TROPHY_RATIO));

  // 「一度やりきったものは、次の人生では手がかからない」の判定。
  // advanceOneMonth の中と同じ条件を見ている（表示と実挙動を合わせるため）。
  const autoSecLv = gameState.legacyUpgrades?.auto_social_secretary || 0;
  const autoSocialEnabled = gameState.qolToggles?.autoSocialRun === true;
  const protegeIsAuto =
    autoSocialEnabled &&
    (autoSecLv >= 1 ||
      Object.values(gameState.protegeBonds || {}).some((lv) => (lv || 0) >= 5));
  const romanceIsAuto =
    autoSocialEnabled &&
    (autoSecLv >= 2 ||
      Object.values(gameState.partnerRecords || {}).some((r) => r && r.married));
  const tourIsAuto = autoSocialEnabled;

  // --- 開いたままの進路モーダルを自動で選ぶ ---
  //
  // 進路の自動選択は advanceOneMonth の中（進路が発生した瞬間）で判定している。
  // そのため「モーダルが出ている状態で設定を ON にする」と、
  // そのモーダルの前で止まったままになっていた。
  // ここで拾って、誤爆防止のガード（850ms）を越えてから選ぶ。
  useEffect(() => {
    if (!gameState.qolToggles?.autoCareerPath) return undefined;
    if (!careerChoiceModal) return undefined;

    const opts = careerChoiceModal.options || [];
    if (opts.length === 0) return undefined;

    const open = opts.filter((o) => o.unlocked);
    const pickFrom = open.length > 0 ? open : opts;
    const mode = gameState.qolToggles?.autoPathMode || 'best';
    let picked = [...pickFrom].reverse()[0];
    if (mode === 'genome') {
      const notMastered = [...pickFrom]
        .reverse()
        .find((o) => (gameState.genomes?.[o.genomeId] || 0) < 5);
      if (notMastered) picked = notMastered;
    }
    if (!picked) return undefined;

    const t = setTimeout(() => handleSelectCareerPath(picked), 900);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [careerChoiceModal, gameState.qolToggles?.autoCareerPath, gameState.qolToggles?.autoPathMode]);

  // --- 自動タイムリープ ---
  //
  // 本人の指摘（2026-11-26）:
  //   「自動転生じゃないとフレーバーテキストに差が出る？
  //     装備とかの新要素のポップアップも出ない？ この辺調整しろ」
  //
  // 引退モーダルとクリエイトモーダルを自動で進めるだけなので、
  // 引退の演出文・解放モーダル・エンディング本文はそのまま出る。
  // 本文モーダルは pendingEnding / pendingUnlocks でゲームループを止めるので、
  // 自動で進めても読み飛ばされない。
  //
  // 上位転生の条件を満たしているときは、自動では進めない。
  // 何を差し出すかの判断まで機械にやらせると事故る。
  useEffect(() => {
    if (!gameState.qolToggles?.autoReincarnate) return undefined;
    if (canAscendNow) return undefined;

    if (truckEventModal) {
      // 自分で戻ることを選んだ人生は、成績を見てもらうために止める
      if (truckEventModal.manual) return undefined;
      const t = setTimeout(() => handleProceedFromTruckModal(), 1000);
      return () => clearTimeout(t);
    }
    if (creatorModal.open && creatorModal.mode === 'reincarnate') {
      const t = setTimeout(() => handleConfirmCreator(), 600);
      return () => clearTimeout(t);
    }
    return undefined;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    gameState.qolToggles?.autoReincarnate,
    canAscendNow,
    truckEventModal,
    creatorModal.open,
    creatorModal.mode
  ]);
  const ascensionGainPreview = calculateAscensionGain(gameState);

  const stageBadges = [
    null,
    { label: '第2段階・超越者', cls: 'bg-amber-950 border-amber-500 text-amber-300' },
    { label: '第3段階・星辰輪廻', cls: 'bg-fuchsia-950 border-fuchsia-500 text-fuchsia-300' },
    { label: '第4段階・創世神転生', cls: 'bg-rose-950 border-rose-400 text-rose-200' },
    { label: '第5段階・宇宙評議会', cls: 'bg-cyan-950 border-cyan-400 text-cyan-200' }
  ];
  const currentStageBadge = stageBadges[Math.min(4, ascCount)] || null;

  // 周回ごとに1つずつ解放する（docs/GAME_DESIGN.md §21）。
  // 以前は2周目で全部まとめて開いていたため、何が増えたのか分からないまま
  // 画面だけ複雑になっていた。
  const totalGens = gameState.totalGenerations || gameState.generation || 1;
  const canUse = (id) => isFeatureUnlocked(id, totalGens, ascCount);
  // この周回で新しく解放された機能（解放モーダル用）
  const unlockModalItems = (gameState.pendingUnlocks || [])
    .map((id) => GENERATION_UNLOCKS.find((u) => u.id === id))
    .filter(Boolean);

  // 個々の道具・ブレイクスルー・結晶強化（v0.7）。一度でも持ったものは開いたまま
  const gearOpen = (id) =>
    isItemUnlocked(GEAR_UNLOCK_GEN, id, totalGens, ascCount, (gameState.manualBuyMax?.[id] || 0) > 0);
  const btOpen = (id) =>
    isItemUnlocked(BREAKTHROUGH_UNLOCK_GEN, id, totalGens, ascCount, Boolean(gameState.breakthroughs?.[id]));
  const legacyOpen = (id) =>
    isItemUnlocked(LEGACY_UNLOCK_GEN, id, totalGens, ascCount, (gameState.legacyUpgrades?.[id] || 0) > 0);
  const anyBtOpen = BREAKTHROUGHS_DEF.some((b) => btOpen(b.id));
  const canConviction = canUse('conviction');
  const canFans = canUse('fans');
  const canPosChange = canUse('pos_change');
  const canTacticalStyle = canUse('tactical_style');
  const canPolicyDrawer = canUse('policy_drawer');
  const canLocalClub = canUse('local_club');
  const canInvestment = canUse('investment');
  const canGear = canUse('gear');
  const canProtege = canUse('protege');
  const canCharm = canUse('charm');
  const canTrait = canUse('trait');
  const canHobby = canUse('hobby');
  const canRivalCoop = canUse('rival_coop');
  const canBrand = canUse('brand');
  // 旧名。段階的に個別フラグへ置き換えていく
  const isNextGenUnlocked = canGear;
  const isGearDisabledByCh = chBans(gameState, 'gear');
  const isBtDisabledByCh = chBans(gameState, 'bt');
  const isSocialDisabledByCh =
    chBans(gameState, 'social');
  const isSoloDisabledByCh =
    chBans(gameState, 'club');

  const activeBaseGenomes = BASE_GENOME_DEF.filter(
    (d) =>
      !(gameState.archivedGenomes || []).includes(d.id) && (!d.isBodyGenome || bodyGenomeVisible(gameState, d.id))
  );

  // ゲノムを種類ごとに束ねる。v0.36 で64種になり、ひと続きでは探せなくなった。
  const genomeGroupOf = (def) => {
    if (def.id.startsWith('myth_') || def.id === 'mono_master_dna') return 'myth';
    if (def.id.startsWith('league_')) return 'league';
    if (def.isBodyGenome) return 'body';
    if (def.isPathGenome) return 'path';
    return 'base';
  };
  const GENOME_GROUPS = [
    { id: 'base', label: '基礎', hint: '練習と試合の積み重ねで伸びる' },
    { id: 'body', label: '体格', hint: '選んだ体格に応じて伸びる' },
    { id: 'path', label: '進路', hint: 'その進路で過ごした年数で伸びる' },
    { id: 'league', label: 'リーグ', hint: 'その国で戦い続けると身につく' },
    { id: 'myth', label: '神話', hint: '周回を重ねた人だけが届く到達点' }
  ];
  const groupedActiveGenomes = GENOME_GROUPS.map((g) => ({
    ...g,
    items: activeBaseGenomes.filter((d) => genomeGroupOf(d) === g.id)
  })).filter((g) => g.items.length > 0);
  const archivedBaseGenomes = BASE_GENOME_DEF.filter((d) => (gameState.archivedGenomes || []).includes(d.id));
  const totalGenomeCount =
    Object.values(g).reduce((a, b) => a + b, 0) +
    (gameState.fusedGenomes?.length || 0) * 3 +
    (gameState.secretGenomes?.length || 0) * 2;

  const protegeCompCount = Object.keys(PROTEGE_ARCHETYPES).filter(
    (id) => (gameState.protegeBonds?.[id] || 0) >= 5
  ).length;
  const partnerCompCount = Object.keys(PARTNER_TYPES).filter(
    (id) => gameState.partnerRecords?.[id]?.married
  ).length;

  const top3ClosestGenomes = activeBaseGenomes
    .map((def) => {
      const curLv = gameState.genomes?.[def.id] || 0;
      const val = def.getStatVal(gameState);
      const isMax = !def.isPathGenome && curLv >= def.maxLv;
      const nextTarget = genomeTargetAt(def, curLv + 1);
      const prevBase = genomeTargetAt(def, curLv);
      const pct = isMax
        ? 100
        : Math.min(99.9, Math.max(0, ((val - prevBase) / Math.max(1, nextTarget - prevBase)) * 100));
      return { def, curLv, val, nextTarget, pct, isMax };
    })
    .filter((item) => !item.isMax)
    .sort((a, b) => b.pct - a.pct)
    .slice(0, 3);

  const visibleAscensionUpgrades = ASCENSION_UPGRADES_DEF.filter((u) => !u.minAsc || ascCount >= u.minAsc);

  const isSpeed2Unlocked = (gameState.legacyUpgrades?.speed_2x || 0) >= 1;
  const isSpeed4Unlocked = (gameState.legacyUpgrades?.speed_4x || 0) >= 1;
  const isSpeed8Unlocked = (gameState.ascensionUpgrades?.speed_8x || 0) >= 1;
  const hideCompleted = Boolean(gameState.qolToggles?.hideCompleted);

  const bodyGenomesList = BASE_GENOME_DEF.filter((d) => d.isBodyGenome);
  const bodyGenomesMasteredCount = bodyGenomesList.filter((d) => (gameState.genomes?.[d.id] || 0) >= 5).length;

  // --- 進路選択カード内に「この進路で育つ遺伝子」の現在地を表示する ---
  const renderGenomeTag = (genomeId, genomeName) => {
    if (!genomeId) return null;
    const lv = gameState.genomes?.[genomeId] || 0;
    const isArchived = (gameState.archivedGenomes || []).includes(genomeId);
    const label = isArchived ? `極意到達・超越Lv.${lv}` : lv > 0 ? `Lv.${lv} / 5` : '未覚醒';
    return (
      <div className="flex items-center justify-between gap-1 mt-1 pt-1 border-t border-slate-800">
        <span className="text-[9px] text-sky-300 truncate">🧬 {genomeName}</span>
        <span
          className={`font-mono text-[8.5px] shrink-0 ${isArchived ? 'text-amber-300' : lv > 0 ? 'text-emerald-400' : 'text-slate-500'}`}
        >
          {label}
        </span>
      </div>
    );
  };


  // 中央のタブ。見えないタブを開いたままにしない（タイムリープで次の人生に移ったときなど）
  const tabDefs = [
    // 目的別の6タブ（v0.6）。id は保存データ互換のため据え置き
    { id: 'matches', label: '⚽ 試合・戦術' },
    { id: 'upgrades', label: '🏋 育成・装備', show: gameState.unlocks.upgradesTab },
    {
      id: 'social',
      // v0.7: 人脈・経営タブは5周目（師弟継承）から
      show: canUse('social_tab'),
      // 未解放の機能名はタブに出さない（docs/GAME_DESIGN.md §21）
      label: `🤝 人脈${canHobby && gameState.unlocks.upgradesTab ? '・経営' : ''}`
    },
    { id: 'genomes', label: `🧬 遺伝子(${totalGenomeCount})`, show: totalGenomeCount > 0 },
    {
      id: 'reincarnate',
      label: `⏳ 転生・試練(+${formatNum(legacyGain)})`,
      show: gameState.unlocks.reincarnateTab
    },
    { id: 'hall', label: '🏆 殿堂・統計' }
  ].filter((tab) => tab.show !== false);
  const bottomTabVisible = tabDefs.some((tab) => tab.id === bottomTab);
  useEffect(() => {
    if (!bottomTabVisible) setBottomTab('matches');
  }, [bottomTabVisible]);

  // スマホのボトムナビ（v1.0・Gemini 第9回答 §4-1）。中身は上の tabDefs と同じで、遺伝子と転生を1つにまとめる。
  // 未解放のタブは出さない（docs/GAME_DESIGN.md §21）
  const hasTab = (id) => tabDefs.some((tab) => tab.id === id);
  const mobileNavDefs = [
    { id: 'practice', icon: '🏃', label: '練習', show: true },
    { id: 'matches', icon: '⚽', label: '試合', show: true },
    { id: 'upgrades', icon: '🎒', label: '育成', show: hasTab('upgrades') },
    { id: 'social', icon: '🤝', label: '人脈', show: hasTab('social') },
    { id: 'leap', icon: '🧬', label: '転生・遺伝子', show: hasTab('reincarnate') || hasTab('genomes') },
    { id: 'hall', icon: '🏆', label: '殿堂', show: true }
  ].filter((t) => t.show);
  const activeMobileNav =
    mobileView === 'practice'
      ? 'practice'
      : bottomTab === 'genomes' || bottomTab === 'reincarnate'
        ? 'leap'
        : bottomTab;
  const selectMobileNav = (id) => {
    if (id === 'practice') {
      setMobileView('practice');
      return;
    }
    setMobileView('panel');
    if (id === 'leap') {
      if (bottomTab !== 'genomes' && bottomTab !== 'reincarnate') {
        setBottomTab(hasTab('reincarnate') ? 'reincarnate' : 'genomes');
      }
      return;
    }
    setBottomTab(id);
  };

  // 実況・年代記の本文。PC では左カラム、スマホではティッカーを押すと開く
  const chronicleLogList = gameState.log.map((entry) => (
    <div
      key={entry.id}
      className={`border-l-2 pl-1.5 py-0.5 leading-snug ${
        entry.type === 'levelup'
          ? 'border-amber-400 text-amber-200 bg-amber-950/20'
          : entry.type === 'match'
            ? 'border-emerald-500 text-emerald-200'
            : entry.type === 'story'
              ? 'border-purple-400 text-purple-200 bg-purple-950/20'
              : 'border-slate-700 text-slate-400'
      }`}
    >
      <span className="font-mono text-[8px] text-slate-500">[{entry.stamp}] </span>
      {entry.text}
    </div>
  ));

  // --- 左カラムの能力バー（v0.6）---
  // 器（上限）の位置に縦線を引き、超えた部分は色を変える。
  // 超過中の伸び率は applyStatGrowth と同じ式（src/lib/growth.js）で出す。
  const statCapRows = [
    { key: 'tec', label: '技術', color: 'text-sky-300', barColor: 'bg-sky-500' },
    { key: 'phy', label: '身体', color: 'text-emerald-300', barColor: 'bg-emerald-500' },
    { key: 'iq', label: '戦術', color: 'text-indigo-300', barColor: 'bg-indigo-500' },
    { key: 'sht', label: '決定', color: 'text-rose-300', barColor: 'bg-rose-500' }
  ].map((st) => {
    const val = gameState.stats[st.key] || 0;
    const cap = gameState.statCaps[st.key] || 10;
    const over = val > cap;
    // バーの全長は器の1.25倍。超過が大きければそこまで伸ばす
    const scale = Math.max(cap * 1.25, val * 1.04, 1);
    const capPct = (cap / scale) * 100;
    const underPct = (Math.min(val, cap) / scale) * 100;
    const overPct = over ? ((val - cap) / scale) * 100 : 0;
    let effText = '';
    if (over) {
      const hasBreak = !isBtDisabledByCh && Boolean(gameState.breakthroughs?.limit_break_manual);
      const ch4OverMult = gameState.completedChallenges?.includes('ch_half_cap') ? 2.5 : 1.0;
      const eff = overCapRatio(hasBreak, ch4OverMult) * overCapDiminishing(val, cap);
      effText = eff > 0 ? `1/${formatNum(Math.round(1 / eff))}` : '0';
    }
    return { ...st, val, cap, over, capPct, underPct, overPct, effText };
  });

  // 特化ボーナスの発動状況。式は specializationMult と同じ
  const specNow = (() => {
    const labels = { tec: '技術', phy: '身体', iq: '戦術', sht: '決定' };
    const keys = ['tec', 'phy', 'iq', 'sht'];
    const vals = keys.map((k) => gameState.stats[k] || 0);
    const top = Math.max(...vals);
    const rest = vals.reduce((a, b) => a + b, 0) - top;
    const ratio = rest > 0 ? top / (rest / 3) : 1;
    return {
      bonus: specializationMult(gameState.stats) - 1,
      ratio,
      label: labels[keys[vals.indexOf(top)]]
    };
  })();

  // --- 1周目のチュートリアル：いま出す吹き出し ---
  // 器に一番近い能力のバーを Step 5 で指す
  const tutorialCapKey = statCapRows.reduce(
    (best, st) => (st.val / Math.max(st.cap, 0.0001) > best.ratio ? { key: st.key, ratio: st.val / Math.max(st.cap, 0.0001) } : best),
    { key: statCapRows[0]?.key, ratio: -1 }
  ).key;
  const tutorialStep = (() => {
    if (!isTutorialLife(gameState) || gameState.tutorialSkipped) return null;
    if (creatorModal.open || tutorialModalOpen || gameState.pendingUnlocks || gameState.pendingEnding) return null;
    const done = gameState.tutorialDone || [];
    const otherModal = Boolean(careerChoiceModal || truckEventModal);
    const anyAtCap = statCapRows.some((st) => st.val >= st.cap * 0.98);
    for (const st of FIRST_LIFE_TUTORIAL) {
      if (done.includes(st.id)) continue;
      if (st.id <= 3) {
        if (otherModal || gameState.isRetired) continue;
        return st;
      }
      if (st.id === 4 && gameState.lastMatchReport && !otherModal && !gameState.isRetired) return st;
      if (st.id === 5 && anyAtCap && !otherModal && !gameState.isRetired) return st;
      if (st.id === 6 && careerChoiceModal && !careerModalHidden) return st;
      if (st.id === 7 && gameState.isRetired && !otherModal) return st;
    }
    return null;
  })();
  tutorialBlockRef.current = Boolean(tutorialStep);
  // スマホで選手シート・練習・器を指すときは、練習タブを開いておく（ほかのタブにいると指す先が見えない）
  const tutorialTarget = tutorialStep ? tutorialStep.target : null;
  useEffect(() => {
    if (tutorialTarget === 'stats' || tutorialTarget === 'drill' || tutorialTarget === 'capbar') {
      setMobileView('practice');
    }
  }, [tutorialTarget]);
  const completeTutorialStep = (id) =>
    setGameState((prev) => ({ ...prev, tutorialDone: [...new Set([...(prev.tutorialDone || []), id])] }));
  const skipTutorial = () => setGameState((prev) => ({ ...prev, tutorialSkipped: true }));
  const restartTutorial = () => setGameState((prev) => ({ ...prev, tutorialDone: [], tutorialSkipped: false }));

  return (
    <div className="h-dvh md:h-screen bg-slate-950 text-slate-200 flex flex-col font-sans select-none overflow-hidden">
      {/* ================= ヘッダーバー（1.5x / 2x / 3x対応） ================= */}
      <header className="shrink-0 bg-slate-900 border-b border-slate-800 px-2 py-1 flex flex-wrap items-center justify-between gap-1.5 max-w-full">
        <div className="flex items-center gap-1.5 min-w-0">
          <span className="font-mono text-[10px] font-bold px-1.5 py-0.5 bg-indigo-950 border border-indigo-700 text-indigo-300 shrink-0">
            周回.{gameState.totalGenerations || gameState.generation}
          </span>
          {currentStageBadge && (
            <span className={`font-mono text-[9px] font-bold px-1.5 py-0.5 border shrink-0 ${currentStageBadge.cls}`}>
              {currentStageBadge.label}
            </span>
          )}
          {activeChObj && (
            <span
              title={`${activeChObj.name}
${activeChObj.ruleText}
${activeChObj.goalText}
${activeChObj.rewardText}`}
              className={`font-mono text-[9px] font-bold px-1.5 py-0.5 border shrink-0 max-w-[280px] truncate ${
                activeChCleared
                  ? 'bg-emerald-950 border-emerald-500 text-emerald-200'
                  : activeChDone
                    ? 'bg-amber-950 border-amber-400 text-amber-200'
                    : 'bg-rose-950 border-rose-500 text-rose-200'
              }`}
            >
              縛り:{activeChObj.code} Lv.{activeChRunLv}{' '}
              {activeChCleared
                ? '✅ 制覇済'
                : activeChDone
                  ? '🎉 条件達成！'
                  : (activeChObj.goalText || '').replace(/^目標：/, '')}
            </span>
          )}
          <span className="font-bold text-xs text-slate-100 truncate">{gameState.playerName}</span>
          {/* 称号は自分で選ぶ（v0.7.1・Gemini 第5回答 §3-3）。押すと殿堂タブの称号一覧へ */}
          <button
            onClick={() => {
              setBottomTab('hall');
              setMobileView('panel');
            }}
            title="称号。殿堂・統計タブで、手に入れた称号から選んで付けられる"
            className="font-mono text-[8.5px] font-bold px-1.5 py-0.2 border shrink-0 border-slate-500 text-slate-200 bg-slate-900 hover:bg-slate-800 cursor-pointer"
          >
            🏷 {equippedTitle(gameState)?.name}
          </button>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            onClick={() => setIsPaused((v) => !v)}
            data-tutorial="speed"
            title={isPaused ? '時間を進める' : '時間を止める'}
            className={`px-1.5 py-0.5 text-[10px] font-mono border cursor-pointer ${
              isPaused
                ? 'bg-amber-900 border-amber-400 text-white font-bold'
                : 'bg-slate-950 border-slate-700 text-slate-400 hover:text-slate-200'
            }`}
          >
            {isPaused ? '▶' : '⏸'}
          </button>
          {[
            { spd: 1, unlocked: true, tip: '1倍速' },
            // v0.7: まだ買えない速度はボタン自体を出さない（1.5x=2周目 / 2x=4周目 / 3x=上位転生）
            // v0.7.1: 2x/4x/8x → 1.5x/2x/3x（オーナー指示 2026-12-04）。id は保存互換のため据え置き
            ...(isSpeed2Unlocked || legacyOpen('speed_2x')
              ? [{ spd: 1.5, unlocked: isSpeed2Unlocked, tip: 'タイムリープ結晶で「倍速思考(1.5x)」を購入して解放' }]
              : []),
            ...(isSpeed4Unlocked || legacyOpen('speed_4x')
              ? [{ spd: 2, unlocked: isSpeed4Unlocked, tip: '1.5x解放後、タイムリープ結晶で「超加速思考(2x)」を購入して解放' }]
              : []),
            ...(isSpeed8Unlocked || ascCount >= 1
              ? [{ spd: 3, unlocked: isSpeed8Unlocked, tip: '上位転生の聖杯で「極限時間加速(3x)」を購入して解放' }]
              : []),
            // テスト用。?dev=inuyuna を一度踏んだブラウザにだけ出る
            ...(devUnlocked
              ? [{ spd: TURBO_SPEED, unlocked: true, tip: 'テスト用の100倍速（1ティックで10ヶ月）' }]
              : [])
          ].map(({ spd, unlocked, tip }) => (
            <button
              key={spd}
              disabled={!unlocked}
              onClick={() => unlocked && setGameSpeed(spd)}
              title={unlocked ? `${spd}倍速で進行` : tip}
              className={`px-1.5 py-0.5 text-[10px] font-mono border flex items-center gap-0.5 ${
                !unlocked
                  ? 'bg-slate-950/60 border-slate-800 text-slate-600 cursor-not-allowed'
                  : gameSpeed === spd
                    ? 'bg-sky-900 border-sky-400 text-white font-bold cursor-pointer'
                    : 'bg-slate-950 border-slate-700 text-slate-400 hover:text-slate-200 cursor-pointer'
              }`}
            >
              {!unlocked && <Lock size={8} />}
              {spd}x
            </button>
          ))}
          {/* v0.7: 自動化は12周目から（最初から見えていると萎える。本人 2026-12-03） */}
          {canPolicyDrawer && (
            <button
              onClick={() => setShowPolicyDrawer(true)}
              className="px-1.5 py-0.5 text-[10px] border cursor-pointer flex items-center gap-0.5 bg-slate-950 border-sky-700 text-sky-200 hover:text-white"
              title="自動化と、あらかじめ決めておく方針"
            >
              ⚙<span className="hidden sm:inline">方針・自動化</span>
            </button>
          )}
          <button
            onClick={() => setTutorialModalOpen(true)}
            className="px-1.5 py-0.5 text-[9.5px] font-mono bg-indigo-950 border border-indigo-600 text-indigo-200 hover:text-white cursor-pointer"
            title="v0.8 ガイドを表示"
          >
            v0.8
          </button>
          <button
            onClick={() => {
              setConfirmHardReset(false);
              setShowHelp(true);
            }}
            className="p-1 bg-slate-950 border border-slate-700 text-slate-300 hover:text-white cursor-pointer"
            title="システム詳細・セーブ管理"
          >
            <HelpCircle size={12} />
          </button>
        </div>
      </header>

      {/* =================
          トップバー2段目：いまの人生の数字は、すべてここにだけ出す（v0.6）。
          v0.35 で足した「現在地の帯」と、左カラムの資金・確信・ファン・年齢・所属・結晶が
          同じ数字を二重に出していた。左カラムは体と能力とログに絞った。
          ================= */}
      {/* v0.7.1: 横スクロールを出さない。スマホ幅では折り返す（Gemini 第5回答 §2-1）。
          数字は絵文字だけにせず、必ず日本語のラベルを付ける（§2-2）。
          引退の目安・最高総合は左カラムへ、お小遣い・仕送りは資金の説明へ移した。年俸はオーナー指示で残す */}
      <div className="shrink-0 bg-slate-950 border-b border-slate-800 px-2 py-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[10px] font-mono tabular-nums max-w-full">
        <span className="whitespace-nowrap">
          <span className="text-amber-300 font-bold">
            {gameState.age}歳{gameState.month}月
          </span>{' '}
          <span className={`px-1 border text-[8.5px] font-bold ${condition.badge}`}>{condition.label}</span>{' '}
          <span className="text-indigo-300">Lv.{gameState.level}</span>
        </span>
        <span className="min-w-0 max-w-full">
          <span className="text-sky-300 font-bold">{currentCat.name}</span>{' '}
          <span className="text-slate-300">{gameState.clubName || currentCat.clubDefault}</span>
          {nextCat && (
            <span className="text-slate-500 whitespace-nowrap">
              {' '}
              {gameState.categoryId === 6
                ? `卒業後の目安: 社会人〜プロ（総合${formatNum(CATEGORIES[7].reqRating)}〜）`
                : gameState.categoryId < 6
                  ? `次の進路の目安: ${nextCat.name}（総合${formatNum(nextCat.reqRating)}〜）`
                  : `次: ${nextCat.name} ${promoteLine != null ? `勝点${promoteLine}` : `総合${formatNum(nextCat.reqRating)}`}`}
            </span>
          )}
        </span>
        <span className="whitespace-nowrap">
          <span className="text-emerald-300 font-bold">{gameState.position}</span>{' '}
          <span className="text-slate-200">
            総合 <span className="text-white font-bold">{formatNum(rating, 1)}</span>
          </span>
        </span>
        <span
          className="whitespace-nowrap text-slate-300"
          title="この人生で本人が出場した試合だけを数える。ベンチで出番がなかった試合は入らない。チームの成績は「試合・戦術」タブの「今季のリーグ戦」"
        >
          出場{formatNum(gameState.matchesPlayed)}試合
          <span className="text-amber-200"> {formatNum(gameState.wins)}勝</span>
          <span className="text-rose-200"> {formatNum(gameState.goals)}G</span>
          <span className="text-indigo-200"> {formatNum(gameState.assists)}A</span>
        </span>
        <span className="flex flex-wrap gap-x-2 gap-y-0.5">
          <span
            className="whitespace-nowrap text-amber-300"
            title={
              gameState.contract && gameState.contract.kind !== '年俸'
                ? `所持資金。${gameState.contract.kind}は毎月${formatYen(gameState.contract.monthly)}（試合の結果に関係なく入る）`
                : '所持資金'
            }
          >
            資金: {formatYen(gameState.money)}
          </span>
          {gameState.contract?.kind === '年俸' && (
            <span
              className="whitespace-nowrap text-amber-200/80"
              title={`年俸。毎年1月に、昨季の勝点・チーム内の序列・スポンサーなどの収入倍率で決め直し、毎月12分の1ずつ入る（ZONE中は1.6倍）。勝利給は1勝で年俸の1%（カップ戦・国際試合は2%、引き分けは0.3%）。${
                gameState.seasonIncome?.age === gameState.age
                  ? `今季ここまで 年俸${formatYen(gameState.seasonIncome.salary)}・勝利給${formatYen(gameState.seasonIncome.bonus)}`
                  : ''
              }`}
            >
              年俸: {formatYen(gameState.contract.annual)}
            </span>
          )}
          {/* v0.7: 数字も周回ごとに増える。1周目は資金だけ（確信=3周目 / ファン=9周目 / 結晶=2周目） */}
          {canConviction && (
            <span
              className="whitespace-nowrap text-sky-300"
              title={`確信。練習と試合で貯まり、道具やブレイクスルーの購入に使う。既視感ボーナス ×${dejaVuMult(gameState).toFixed(2)}（いまの進路で通算${formatNum((gameState.careerPathWins || {})[gameState.careerPath] || 0)}勝。${DEJA_VU_FULL_WINS}勝で試合の確信が2倍）`}
            >
              確信: {formatNum(gameState.tactics)}
            </span>
          )}
          {canFans && (
            <span className="whitespace-nowrap text-emerald-300" title={`ファン（${fanRank.title}）`}>
              ファン: {formatNum(gameState.fans)}人
            </span>
          )}
          {canUse('crystals') && (
            <span
              className="whitespace-nowrap text-purple-300"
              title="継承結晶。カッコ内は、いまの成績で引退したときに得られる量"
            >
              結晶: {formatNum(gameState.legacyPoints)}
              <span className="text-emerald-400"> (+{formatNum(legacyGain)})</span>
            </span>
          )}
        </span>
      </div>

      {/* ================= スマホ：実況ティッカー（v1.0） =================
          最新の1行だけ。通知（トースト）はここに重ねて1枚だけ出し、操作ボタンを隠さない。押すと年代記が開く */}
      <button
        type="button"
        onClick={() => setMobileLogOpen((v) => !v)}
        aria-expanded={mobileLogOpen}
        aria-label="実況・年代記を開く"
        data-tutorial="log"
        className={`md:hidden shrink-0 h-7 px-2 flex items-center gap-1.5 border-b text-[10px] text-left cursor-pointer ${
          toasts[0] ? 'bg-amber-950/80 border-amber-600' : 'bg-slate-950 border-indigo-900/70'
        }`}
      >
        {toasts[0] ? (
          <span className="flex-1 min-w-0 truncate text-amber-100">
            <strong className="text-amber-300">{toasts[0].title}</strong> {toasts[0].desc}
          </span>
        ) : (
          <span
            className={`flex-1 min-w-0 truncate ${
              tickerEntry && TICKER_IMPORTANT_TYPES.includes(tickerEntry.type) ? 'text-amber-200 font-bold' : 'text-slate-300'
            }`}
          >
            {tickerEntry ? tickerEntry.text : ''}
          </span>
        )}
        <span className="shrink-0 text-slate-500 text-[9px]">{mobileLogOpen ? '▲' : '▼'}</span>
      </button>
      {mobileLogOpen && (
        <div className="md:hidden shrink-0 max-h-[45dvh] overflow-y-auto bg-slate-950 border-b border-indigo-800/70 p-1 space-y-1 text-[9px] text-left">
          {chronicleLogList}
        </div>
      )}

      {/* ================= メインコンテンツ（1画面完全完結設計） ================= */}
      <div className="flex-1 min-h-0 flex flex-col md:flex-row gap-1 p-1 overflow-y-auto md:overflow-hidden">
        {/* ---------- 左カラム：体と能力と、実況・年代記（v0.6） ---------- */}
        <aside
          className={`md:w-72 lg:w-80 shrink-0 bg-slate-900/90 border border-slate-800 p-1.5 flex flex-col gap-1 md:overflow-hidden ${
            mobileView === 'practice' ? '' : 'max-md:hidden'
          }`}
        >
          <div className="shrink-0 space-y-1">
            {/* v0.7.1: トップバーから移した（Gemini 第5回答 §2-1） */}
            <div className="bg-slate-950 border border-slate-800 px-2 py-0.5 text-[9px] text-slate-400 font-mono tabular-nums flex flex-wrap gap-x-3">
              <span>
                引退の目安 {gameState.maxRetireAge}歳{stage.isDecay ? '（衰え中）' : ''}
              </span>
              <span>この人生の最高総合 {formatNum(gameState.peakRatingReached || 0, 1)}</span>
            </div>
            {/* 🔥 自動ZONEゲージ */}
            <div
              className={`border px-2 py-0.5 text-[9px] tabular-nums ${
                isFeverActive ? 'bg-amber-950/70 border-amber-400' : 'bg-slate-950 border-slate-800'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="font-bold flex items-center gap-0.5 text-amber-300">
                  <Flame size={9} />
                  {isFeverActive ? `ZONE FEVER 自動発動中 (残${gameState.zoneFeverMonths}ヶ月)` : '自動ZONEゲージ'}
                </span>
                <span className="font-mono text-slate-200">
                  {isFeverActive ? '成長×2.2倍!' : `${Math.floor(gameState.zoneCharge || 0)}%`}
                </span>
              </div>
              <div className="w-full h-1 bg-slate-900 mt-0.5 overflow-hidden">
                <div
                  className={`h-full transition-all duration-150 ${isFeverActive ? 'bg-amber-400' : 'bg-rose-500'}`}
                  style={{
                    width: `${isFeverActive ? (gameState.zoneFeverMonths / 6) * 100 : gameState.zoneCharge || 0}%`
                  }}
                />
              </div>
            </div>

            {/* 体と立場 */}
            <div className="bg-slate-950 border border-slate-800 p-1.5 text-[9.5px] space-y-1">
              <div className="flex items-center justify-between gap-1 text-[8.5px] text-slate-400 font-mono tabular-nums">
                <span>
                  身長 <strong className="text-slate-200">{currentHeight}cm</strong>
                  {gameState.age < 18 ? '(発育中)' : ''}
                </span>
                <span className={`px-1 border text-[8px] font-bold shrink-0 ${squadRole.badge}`}>
                  {squadRole.title}
                </span>
              </div>
              <div className="flex items-center justify-between gap-1 text-[8.5px] text-slate-400">
                <span className="shrink-0">📣 {fanRank.title}</span>
                <span className="text-slate-300 truncate">{gameState.careerPathLabel}</span>
              </div>
              <div className="grid grid-cols-2 gap-1.5 pt-0.5 border-t border-slate-800/80">
                <MiniBar
                  label={gameState.breakthroughs?.overcharge_body ? '体力150%' : '体力'}
                  current={gameState.stamina}
                  max={effMaxStam}
                  colorClass="bg-emerald-500"
                  rateText={`+${stamRecPreview}`}
                />
                <MiniBar
                  label={gameState.breakthroughs?.overcharge_body ? '精神150%' : '精神'}
                  current={gameState.mental}
                  max={effMaxMent}
                  colorClass="bg-sky-500"
                  rateText={`+${mentRecPreview}`}
                />
              </div>
            </div>

            {/* 能力：才能の器（上限）の位置に縦線を引く。器を超えた部分は色を変え、伸び率を出す */}
            <div data-tutorial="stats" className="bg-slate-950 border border-slate-800 p-1.5 space-y-1 tabular-nums">
              <div className="flex items-center justify-between text-[8.5px]">
                <span className="font-bold text-slate-300">能力</span>
                <span className="text-slate-500">
                  <span className="text-white font-bold">│</span>＝才能の器
                </span>
              </div>
              {statCapRows.map((st) => (
                <div key={st.key} className="space-y-0.5">
                  <div className="flex items-center justify-between gap-1 text-[9px]">
                    <span className="text-slate-400 shrink-0">{st.label}</span>
                    <span className="font-mono truncate">
                      <span className={`font-bold ${st.color}`}>{formatNum(st.val, st.val >= 1000 ? 0 : 1)}</span>
                      <span className="text-slate-500"> / 器{formatNum(st.cap)}</span>
                      {st.over && (
                        <span className="text-amber-300 text-[8px]"> 超過中・伸び{st.effText}</span>
                      )}
                    </span>
                  </div>
                  <div
                    data-tutorial={st.key === tutorialCapKey ? 'capbar' : undefined}
                    className="relative w-full h-1.5 bg-slate-900 overflow-hidden"
                  >
                    <div
                      className={`absolute inset-y-0 left-0 ${st.barColor}`}
                      style={{ width: `${st.underPct}%` }}
                    />
                    {st.over && (
                      <div
                        className="absolute inset-y-0 bg-amber-500/70"
                        style={{ left: `${st.capPct}%`, width: `${st.overPct}%` }}
                      />
                    )}
                    <div className="absolute inset-y-0 w-px bg-white" style={{ left: `${st.capPct}%` }} />
                  </div>
                </div>
              ))}
              <div
                className="text-[8.5px] border-t border-slate-800/80 pt-0.5"
                title="最大の能力が他3つの平均の何倍か。1.6倍を超えると効き始め、4倍で試合の戦力+45%"
              >
                {specNow.bonus > 0 ? (
                  <span className="text-amber-300 font-bold">
                    特化ボーナス 戦力+{formatNum(specNow.bonus * 100, 1)}% [{specNow.label}特化・他平均の
                    {specNow.ratio.toFixed(2)}倍]
                  </span>
                ) : (
                  <span className="text-slate-500">
                    特化ボーナスなし（{specNow.label}が他平均の{specNow.ratio.toFixed(2)}倍。1.6倍超で発動）
                  </span>
                )}
              </div>
            </div>

            {/* 人間関係＆愛弟子＆子ども＆宿敵ライバル */}
            <div className="bg-slate-950 border border-slate-800 p-1.5 text-[8.5px] space-y-1 tabular-nums">
              <div className="flex items-center justify-between text-slate-300">
                <span>
                  <Users size={9} className="inline mr-0.5 text-amber-300" />
                  コーチLv.{gameState.relations?.coachTrust || 1} / 同僚Lv.{gameState.relations?.teamChem || 1}
                </span>
                {gameState.age >= 15 && (
                  <span className="text-pink-300 truncate max-w-[130px]">💕 {gameState.life.status}</span>
                )}
              </div>

              {activeProtegeObj && (
                <div className="flex items-center justify-between text-sky-300 border-t border-slate-800/80 pt-0.5">
                  <span className="flex items-center gap-0.5 font-bold truncate">
                    <GraduationCap size={10} /> 愛弟子 {activeProtegeObj.name}[{activeProtegeObj.pos}] 絆Lv.{gameState.protege.bondLv}
                  </span>
                  <span className="font-mono text-emerald-300 shrink-0">総合{formatNum(protegeRating, 1)}</span>
                </div>
              )}

              {gameState.life?.childActive && (
                <div className="flex items-center justify-between text-amber-300 border-t border-slate-800/80 pt-0.5">
                  <span className="font-bold truncate">
                    ⚽ 愛児({gameState.life.childGender === 'daughter' ? '娘' : '息子'}・{gameState.life.childTalent})
                  </span>
                  <span className="font-mono text-emerald-300 shrink-0">
                    総合{formatNum(gameState.life.childRating || 18, 1)}
                  </span>
                </div>
              )}

              <div className="border-t border-rose-900/60 bg-rose-950/20 px-1.5 py-1 space-y-0.5">
                <div className="flex items-center justify-between gap-1">
                  <span className="text-rose-300 font-bold text-[9px] flex items-center gap-0.5 truncate">
                    <Swords size={9} className="shrink-0" /> 宿敵 {activeRivalName}
                  </span>
                  <div className="flex items-center gap-1 shrink-0">
                    <span className="font-mono text-[10px] font-extrabold text-rose-300">
                      総合{formatNum(activeRivalRating, 1)}
                    </span>
                    <span
                      className={`text-[7.5px] font-mono px-1 border ${
                        gameState.rivalCoopUnlocked
                          ? 'bg-amber-950 border-amber-400 text-amber-200 font-bold'
                          : rating >= activeRivalRating * 0.94
                            ? 'bg-emerald-950 border-emerald-500 text-emerald-300 font-bold'
                            : 'bg-rose-950 border-rose-600 text-rose-300'
                      }`}
                    >
                      {gameState.rivalCoopUnlocked
                        ? '共闘済'
                        : rating >= activeRivalRating * 0.94
                          ? '撃破圏内'
                          : '格上'}
                    </span>
                  </div>
                </div>
                <div className="h-[26px] overflow-hidden">
                  <p className="text-[8px] text-rose-100/90 leading-[13px] line-clamp-2">{activeRivalStory}</p>
                </div>
              </div>
            </div>
          </div>

          {/* 📖 実況・年代記。周囲の反応はいちばん上に固定し、その下に出来事を新しい順で流す */}
          <div className="flex-1 min-h-0 max-md:hidden bg-slate-950 border border-indigo-800/70 flex flex-col">
            <div
              data-tutorial="log"
              className="shrink-0 px-1.5 py-0.5 border-b border-slate-800 flex items-center gap-1 text-[8.5px] font-bold text-amber-300"
            >
              <MessageSquareQuote size={10} /> 実況・年代記
            </div>
            {/* 年代記の先頭と同じ文のときは二重に出さない */}
            {gameState.storyFlavor && gameState.storyFlavor !== gameState.log?.[0]?.text && (
              <p className="shrink-0 px-1.5 py-1 text-[9px] text-slate-200 leading-[14px] border-b border-slate-800 bg-indigo-950/35">
                {gameState.storyFlavor}
              </p>
            )}
            <div className="flex-1 min-h-0 overflow-y-auto p-1 space-y-1 text-[8.5px] text-left">
              {chronicleLogList}
            </div>
          </div>
        </aside>

        {/* ---------- 中央ペイン ---------- */}
        <main className="flex-1 min-w-0 flex flex-col gap-1 md:overflow-hidden">
          {gameState.isRetired && (
            <div className="shrink-0 bg-purple-950 border border-purple-400 px-2.5 py-1.5 flex items-center justify-between gap-2 text-xs">
              <span className="font-bold text-purple-100">
                ⏳ 現役キャリア完結！タイムリープして知識とゲノムを次の人生へ継承しよう。
              </span>
              <button
                onClick={() => openCreatorModal('reincarnate')}
                data-tutorial="leap"
                className="px-2.5 py-1 bg-purple-600 hover:bg-purple-500 text-white font-bold text-[10px] cursor-pointer shrink-0"
              >
                タイムリープ実行 (+💎{formatNum(legacyGain)})
              </button>
            </div>
          )}

          {/* 中央上段：5種トレーニング（常時表示） */}
          <section
            className={`shrink-0 bg-slate-900 border border-slate-800 p-1.5 flex flex-col gap-1 ${
              mobileView === 'practice' ? '' : 'max-md:hidden'
            }`}
          >
            <div className="bg-slate-950 border border-slate-800 px-2 py-0.5 text-[9.5px] text-slate-300 truncate">
              {inspectorText}
            </div>

            <div className="flex items-center justify-between text-[9px] text-slate-400 px-0.5">
              <span className="font-bold text-slate-300">
                トレーニング（{stage.label} / 自動休憩常時内蔵）
                {!isBtDisabledByCh && gameState.breakthroughs?.batch_5x_train && (
                  <span className="ml-1 text-amber-300">[⚡5倍集中発動中]</span>
                )}
              </span>
              {gameState.unlocks.autoFeature && (
                <div className="flex items-center gap-1.5 font-mono">
                  {(gameState.legacyUpgrades?.auto_drill_switcher || 0) >= 1 && (
                    <span className="text-[8px] px-1 bg-sky-950 border border-sky-600 text-sky-300">
                      🤖AI自動最適化
                    </span>
                  )}
                  <span className="text-sky-300">
                    AUTO:{gameState.autoActions.length}/{gameState.maxAutoSlots}
                  </span>
                </div>
              )}
            </div>

            {/* スマホ（sm未満）は1列・高さ42pxの横並びにして、練習5つを1画面に収める（Gemini 第7回答 §UI） */}
            <div className="grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-5 gap-1">
              {DRILLS_DEF.filter((d) => gameState.unlocks[d.id]).map((drill, drillIdx) => {
                const isAuto = gameState.autoActions.includes(drill.id);
                const mRaw = gameState.mastery?.[drill.id] || 0;
                const mLv = Math.floor(mRaw / 30);
                const mPct = Math.round(((mRaw % 30) / 30) * 100);
                const flavor = drill.getAgeFlavor(gameState.age, mLv);
                const { effStam, effMent, estDelta } = getDrillEffectiveStats(gameState, drill);
                const isBannedByCh =
                  gameState.activeChallenge === 'ch_pure_body' &&
                  (drill.id === 'tactics_video' || drill.id === 'mental_image');
                const canAfford = !isBannedByCh && gameState.stamina >= effStam && gameState.mental >= effMent;

                return (
                  <div
                    key={drill.id}
                    onMouseEnter={() =>
                      setInspectorText(
                        `【${drill.cat}・習慣Lv.${mLv}】${flavor.title}（予想成長 +${
                          estDelta >= 1 ? formatNum(estDelta, 1) : estDelta.toFixed(3)
                        }）`
                      )
                    }
                    className={`border flex flex-col justify-between p-1.5 min-h-[78px] max-sm:flex-row max-sm:items-center max-sm:gap-1.5 max-sm:min-h-[42px] max-sm:py-1 transition-colors ${
                      isBannedByCh
                        ? 'bg-slate-950/30 border-rose-900/50 opacity-45'
                        : isAuto
                          ? 'bg-sky-950/35 border-sky-500/80'
                          : 'bg-slate-950 border-slate-800 hover:border-slate-600'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1 max-sm:shrink-0">
                      <span className={`text-[8px] font-bold px-1 border shrink-0 ${drill.badgeClass}`}>{drill.cat}</span>
                      {/* 周回が進むと「習Lv.17914」のように桁が膨らむ → 等幅数字＋はみ出しは省略（Gemini 第7回答 §UI） */}
                      <span className="text-[8px] font-mono tabular-nums truncate min-w-0 text-slate-400 max-sm:hidden">習Lv.{formatNum(mLv)}</span>
                    </div>

                    <button
                      onClick={() => handleDrillClick(drill.id)}
                      data-tutorial={drillIdx === 0 ? 'drill' : undefined}
                      disabled={!canAfford || gameState.isRetired}
                      className="text-left my-0.5 disabled:opacity-45 cursor-pointer flex-1 flex flex-col justify-center min-w-0 max-sm:my-0"
                    >
                      <div className="text-[9.5px] font-bold text-slate-100 leading-tight line-clamp-2 max-sm:line-clamp-1">
                        {isBannedByCh ? '🔒 チャレンジ封印中' : flavor.title}
                      </div>
                      <div className="text-[8px] font-mono tabular-nums truncate text-emerald-300 mt-0.5">
                        +{estDelta >= 1 ? formatNum(estDelta, 1) : estDelta.toFixed(3)} ({flavor.short})
                      </div>
                    </button>

                    <div className="space-y-0.5 pt-0.5 border-t border-slate-800/80 max-sm:shrink-0 max-sm:border-t-0 max-sm:pt-0">
                      <div className="w-full h-0.5 bg-slate-900 overflow-hidden max-sm:hidden">
                        <div className="h-full bg-amber-400" style={{ width: `${mPct}%` }} />
                      </div>
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-[8px] font-mono text-slate-400 max-sm:hidden">
                          {effStam > 0 ? `体-${effStam}` : ''}
                          {effMent > 0 ? ` 精-${effMent}` : ''}
                        </span>
                        {gameState.unlocks.autoFeature && !isBannedByCh && (
                          <button
                            onClick={() => toggleAutoDrill(drill.id)}
                            className={`px-1 text-[8px] font-mono border cursor-pointer ${
                              isAuto
                                ? 'bg-sky-700 border-sky-400 text-white font-bold'
                                : 'bg-slate-900 border-slate-700 text-slate-500 hover:text-slate-300'
                            }`}
                          >
                            {isAuto ? 'ON' : 'AUTO'}
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* 中央下段：タブ切替パネル */}
          <section
            className={`flex-1 min-h-0 bg-slate-900 border border-slate-800 flex flex-col ${
              mobileView === 'practice' ? 'max-md:hidden' : ''
            }`}
          >
            <div className="shrink-0 flex flex-wrap border-b border-slate-800 bg-slate-950 text-[10px] font-bold max-md:hidden">
              {tabDefs.map((tab) => (
                  <button
                    key={tab.id}
                    onClick={() => setBottomTab(tab.id)}
                    className={`px-2 py-1.5 border-r border-slate-800 whitespace-nowrap cursor-pointer ${
                      bottomTab === tab.id
                        ? 'bg-slate-900 text-amber-300 border-b-2 border-b-amber-400'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
            </div>

            {/* スマホ：遺伝子と転生は1つのタブにまとめ、ここで切り替える */}
            {(bottomTab === 'genomes' || bottomTab === 'reincarnate') && hasTab('genomes') && hasTab('reincarnate') && (
              <div className="md:hidden shrink-0 flex gap-1 p-1 border-b border-slate-800 bg-slate-950 text-[10px] font-bold">
                {[
                  { id: 'reincarnate', label: '⏳ 転生・試練' },
                  { id: 'genomes', label: `🧬 遺伝子図鑑(${totalGenomeCount})` }
                ].map((pill) => (
                  <button
                    key={pill.id}
                    onClick={() => setBottomTab(pill.id)}
                    className={`flex-1 py-1 border cursor-pointer ${
                      bottomTab === pill.id
                        ? 'bg-slate-800 border-amber-400 text-amber-300'
                        : 'bg-slate-900 border-slate-700 text-slate-400'
                    }`}
                  >
                    {pill.label}
                  </button>
                ))}
              </div>
            )}
            <div className="flex-1 min-h-0 overflow-y-auto p-1.5 text-[10px]">
              {/* ===== TAB 1: 試合・戦術・欧州移籍・W杯 ===== */}
              {bottomTab === 'matches' && (
                <div className="space-y-1.5">
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-1.5">
                    <div className="bg-slate-950 border border-slate-800 p-1.5 space-y-1">
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-slate-300">所属リーグ ＆ 次の昇格ライン</span>
                        <span className="text-[8.5px] font-mono text-amber-300">
                          🌍 W杯優勝: {gameState.intlCupsWon || 0}回 (戦力+{(gameState.intlCupsWon || 0) * 5}%)
                        </span>
                      </div>
                      <div className="flex items-center justify-between text-[9.5px] font-mono tabular-nums">
                        <span className="text-amber-300 font-bold truncate">
                          {currentCat.name}（
                          {renameTarget === 'club' ? renameEditor : gameState.clubName || currentCat.clubDefault}）
                          {renameTarget !== 'club' && (
                            <button
                              onClick={() => startRename('club')}
                              title="所属チーム・学校の名前を変える。次の人生で同じところに入ったときもこの名前になる"
                              className="ml-1 px-1 border border-slate-700 text-slate-400 hover:text-slate-100 text-[8.5px] font-normal cursor-pointer"
                            >
                              ✎ 名前を変える
                            </button>
                          )}
                        </span>
                        {nextCat ? (
                          <span className="text-slate-300 shrink-0">
                            次: <strong className="text-sky-300">{nextCat.name}</strong>{' '}
                            {promoteLine != null ? `(今季の勝点${promoteLine}以上)` : `(総合${formatNum(nextCat.reqRating)})`}
                          </span>
                        ) : (
                          <span className="text-emerald-400 shrink-0">最高峰到達</span>
                        )}
                      </div>
                      {nextCat && (
                        <div className="w-full h-1 bg-slate-900 overflow-hidden">
                          <div
                            className="h-full bg-amber-400"
                            style={{
                              width: `${Math.min(
                                100,
                                promoteLine != null ? (seasonPtsNow / promoteLine) * 100 : (rating / nextCat.reqRating) * 100
                              )}%`
                            }}
                          />
                        </div>
                      )}
                    </div>

                    <div className="bg-slate-950 border border-slate-800 p-1.5 flex items-center justify-around text-center font-mono tabular-nums">
                      <div>
                        <div className="text-[8px] text-slate-400">MOM</div>
                        <div className="font-bold text-amber-300">{formatNum(gameState.momCount)}回</div>
                      </div>
                      <div>
                        <div className="text-[8px] text-slate-400">カップ優勝</div>
                        <div className="font-bold text-amber-300">{formatNum(gameState.cupsWon)}回</div>
                      </div>
                    </div>
                  </div>

                  {/* 出場ポジション（4周目から変更できる。v0.7） */}
                  {canPosChange && (
                  <div className="bg-slate-950 border border-slate-800 p-1.5 space-y-1">
                    <div className="flex items-center justify-between gap-1 text-[9px]">
                      <span className="font-bold text-sky-300">🔄 出場ポジション</span>
                      <span className="text-slate-500 text-[8.5px]">50試合でそのPOSの特性を永続習得</span>
                    </div>
                    <div className="grid grid-cols-4 sm:grid-cols-7 gap-1">
                      {Object.values(POSITIONS).map((p) => {
                        const active = gameState.position === p.id;
                        const played = gameState.careerPosMatches?.[p.id] || 0;
                        return (
                          <button
                            key={p.id}
                            onClick={() => changePosition(p.id)}
                            title={p.name}
                            className={`p-1 border text-center ${
                              active
                                ? 'bg-sky-900 border-sky-400 text-white font-bold'
                                : 'bg-slate-900 border-slate-700 text-slate-400 hover:text-slate-200 cursor-pointer'
                            }`}
                          >
                            <div className="text-[10px] font-bold">{p.id}</div>
                            <div className="text-[8px] font-mono opacity-80">{played}試合</div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                  )}

                  {/* マイ戦術スタイル（6周目から。戦術熟練Lvは輪廻後も永続継承） */}
                  {canTacticalStyle && (
                  <div className="bg-slate-950 border border-indigo-900/70 p-1.5 space-y-1">
                    <div className="flex items-center justify-between text-[9px]">
                      <span className="font-bold text-indigo-300 flex items-center gap-1">
                        <Compass size={10} /> マイ戦術スタイル
                      </span>
                      <span className="text-[8px] font-mono text-slate-400">
                        現在: {TACTICAL_STYLES[gameState.tacticalStyle]?.name}
                      </span>
                    </div>
                    <div className="grid grid-cols-2 lg:grid-cols-4 gap-1">
                      {Object.values(TACTICAL_STYLES).map((ts) => {
                        const active = gameState.tacticalStyle === ts.id;
                        const banned = gameState.activeChallenge === 'ch_pure_body';
                        const mLv = Math.floor(((gameState.tacticalMastery || {})[ts.id] || 0) / 25);
                        return (
                          <button
                            key={ts.id}
                            disabled={banned}
                            onClick={() => switchTacticalStyle(ts.id)}
                            className={`p-1 border text-left ${
                              banned
                                ? 'bg-slate-900/40 border-slate-800 opacity-45 cursor-not-allowed'
                                : active
                                  ? 'bg-indigo-950/70 border-indigo-400 text-indigo-100 cursor-pointer'
                                  : 'bg-slate-900 border-slate-800 text-slate-300 hover:border-slate-600 cursor-pointer'
                            }`}
                          >
                            <div className="flex items-center justify-between font-bold text-[8.5px]">
                              <span className="truncate">{ts.name}</span>
                              <span className="font-mono text-[7.5px] text-amber-300 shrink-0">熟Lv.{mLv}</span>
                            </div>
                            <div className="text-[7.5px] text-slate-400 truncate">{ts.short}</div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                  )}

                  {isEuroStage && (
                    <div className="bg-indigo-950/40 border border-indigo-700 p-1.5 space-y-1">
                      <div className="flex items-center justify-between text-[9px]">
                        <span className="font-bold text-indigo-200 flex items-center gap-1">
                          <Globe size={10} /> 欧州4ヶ国リーグ（制覇熟練Lvは転生後も永続継承！）
                        </span>
                        <span className="font-mono text-amber-300">宿敵: {activeEuroObj.rivalName}</span>
                      </div>
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-1">
                        {Object.values(EURO_COUNTRIES).map((ec) => {
                          const isCur = gameState.euroCountry === ec.id;
                          const eLv = Math.floor(((gameState.euroMastery || {})[ec.id] || 0) / 10);
                          return (
                            <button
                              key={ec.id}
                              onClick={() => switchEuroCountry(ec.id)}
                              className={`p-1 border text-left cursor-pointer ${
                                isCur
                                  ? 'bg-indigo-900 border-indigo-400 text-white'
                                  : 'bg-slate-950 border-slate-800 text-slate-300 hover:border-slate-600'
                              }`}
                            >
                              <div className="flex items-center justify-between font-bold text-[8.5px]">
                                <span>{ec.name}</span>
                                <span className="font-mono text-[7.5px] text-amber-300">制覇Lv.{eLv}</span>
                              </div>
                              <div className="text-[7.5px] text-slate-300 truncate">{ec.perkDesc}</div>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {gameState.lastMatchReport ? (
                    <div
                      className={`border p-1.5 flex items-center justify-between text-[9.5px] tabular-nums ${
                        gameState.lastMatchReport.result === 'WIN'
                          ? 'bg-emerald-950/30 border-emerald-700/80'
                          : gameState.lastMatchReport.result === 'DRAW'
                            ? 'bg-amber-950/30 border-amber-700/80'
                            : 'bg-rose-950/30 border-rose-700/80'
                      }`}
                    >
                      <div className="font-bold">
                        最新公式戦: <span className="font-mono text-xs">{gameState.lastMatchReport.score}</span>{' '}
                        {gameState.lastMatchReport.result}
                        {gameState.lastMatchReport.isMom && (
                          <span className="ml-1 px-1 bg-amber-950 border border-amber-500 text-amber-300 text-[8px]">
                            ★MOM
                          </span>
                        )}
                      </div>
                      <div className="font-mono text-slate-300">
                        個人 {gameState.lastMatchReport.myG}G {gameState.lastMatchReport.myA}A /{' '}
                        {gameState.lastMatchReport.note}
                      </div>
                    </div>
                  ) : (
                    <div className="bg-slate-950 border border-slate-800 p-1.5 text-[9px] text-slate-400">
                      公式戦は大会日程どおりに自動で行われる。リーグ戦は2月〜12月、シーズンの勝点で翌年の居場所が決まる。
                    </div>
                  )}

                  {(() => {
                    const lg = leagueOf(gameState.categoryId);
                    const ss =
                      gameState.season?.catId === gameState.categoryId ? gameState.season : null;
                    return (
                      <div className="bg-slate-950 border border-slate-800 p-1.5 text-[9px] text-slate-300 tabular-nums">
                        <span className="font-bold text-slate-100">今季のリーグ戦</span>{' '}
                        {ss ? `${ss.played}/${lg.matches}試合 ${ss.w}勝${ss.d}分${ss.l}敗 勝点${ss.points}` : `全${lg.matches}試合（2月開幕）`}
                        {(lg.promote != null || lg.relegate != null) && (
                          <span className="text-slate-400">
                            {' '}
                            ／ {lg.promote != null ? `昇格${lg.promote}` : ''}
                            {lg.promote != null && lg.relegate != null ? '・' : ''}
                            {lg.relegate != null ? `降格${lg.relegate}未満` : ''}
                          </span>
                        )}
                        {gameState.lastSeason && (
                          <span className="text-slate-500">
                            {' '}
                            ／ 昨季 勝点{gameState.lastSeason.points}
                          </span>
                        )}
                      </div>
                    );
                  })()}

                  {gameState.lastHighlightLines && (
                    <div className="bg-slate-950 border border-amber-800/70 p-1.5 space-y-0.5 text-[8.5px]">
                      <div className="font-bold text-amber-300">🎙️ 直近の大一番ハイライト実況</div>
                      {gameState.lastHighlightLines.map((line, i) => (
                        <div key={i} className="text-slate-300">
                          ・{line}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* ===== TAB 2: 交流・師弟・恋愛（既婚後は恋愛欄非表示！）・子ども情報・お守り ===== */}
              {bottomTab === 'social' && (
                <div className="space-y-1.5">
                  {canProtege && (
                    <div className="bg-sky-950/30 border border-sky-700/80 p-1.5 space-y-1">
                      <div className="flex flex-wrap items-center justify-between gap-1">
                        <span className="text-[9px] font-bold text-sky-300 flex items-center gap-1">
                          <GraduationCap size={11} /> 次世代「師弟継承」（この人生で育てられるのは1人だけ・全4人絆Lv.5図鑑コンプで全上限+18）
                          {protegeIsAuto && (
                            <span className="px-1 border border-emerald-600 text-emerald-300 text-[7.5px] font-mono">
                              自動
                            </span>
                          )}
                        </span>
                        <div className="flex items-center gap-1.5">
                          <span className="font-mono text-[8.5px] text-amber-300">
                            図鑑コンプ: {protegeCompCount}/4人
                          </span>
                          {activeProtegeObj && (
                            <button
                              onClick={trainProtege}
                              disabled={
                                isSocialDisabledByCh ||
                                gameState.tactics < 20 ||
                                gameState.stamina < 10 ||
                                gameState.lastProtegeMonth === gameState.age * 12 + gameState.month
                              }
                              className="px-2 py-0.5 bg-sky-700 hover:bg-sky-600 disabled:opacity-45 text-white font-bold text-[8.5px] cursor-pointer"
                            >
                              {gameState.lastProtegeMonth === gameState.age * 12 + gameState.month
                                ? '今月は特訓済み'
                                : '🔥 合同特訓 (20Pt/体-10)'}
                            </button>
                          )}
                        </div>
                      </div>
                      <div className="grid grid-cols-2 lg:grid-cols-4 gap-1">
                        {Object.values(PROTEGE_ARCHETYPES).map((arch) => {
                          const isSelected = gameState.protege?.archetypeId === arch.id;
                          // この人生ですでに誰かを指名していたら、他の子は選べない
                          const locked = Boolean(gameState.protege?.archetypeId) && !isSelected;
                          const bestLv = gameState.protegeBonds?.[arch.id] || 0;
                          const isComp = bestLv >= 5;
                          const nowLv = isSelected ? gameState.protege?.bondLv || 1 : 0;
                          return (
                            <button
                              key={arch.id}
                              onClick={() => selectProtege(arch.id)}
                              disabled={locked}
                              className={`p-1 border text-left ${
                                locked
                                  ? 'bg-slate-950/60 border-slate-800 text-slate-500 opacity-50 cursor-not-allowed'
                                  : isSelected
                                    ? 'bg-sky-900 border-sky-300 text-white cursor-default'
                                    : isComp
                                      ? 'bg-amber-950/35 border-amber-500/80 text-amber-100 cursor-pointer'
                                      : 'bg-slate-950 hover:bg-slate-800 border-sky-800/70 text-sky-200 cursor-pointer'
                              }`}
                            >
                              <div className="flex items-center justify-between font-bold text-[8.5px]">
                                <span>
                                  {arch.name} [{arch.pos}]
                                </span>
                                <span className="font-mono text-[7.5px] text-amber-300">
                                  {isSelected ? `絆Lv.${nowLv}` : isComp ? `★最高${bestLv}` : bestLv > 0 ? `最高${bestLv}` : '未育成'}
                                </span>
                              </div>
                              <div className="text-[7.5px] text-slate-300 truncate">{arch.perkText}</div>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* 特別アクション */}
                  <div className="space-y-1">
                    <div className="text-[9px] font-bold text-slate-300">
                      特別アクション（今世の人間関係・実績はタイムリープ時にリセット）
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-1">
                      <button
                        onClick={challengeRival}
                        disabled={gameState.stamina < 12 || gameState.mental < 10}
                        className="bg-slate-950 hover:bg-rose-950/30 disabled:opacity-45 border border-rose-800/80 p-1.5 text-left cursor-pointer"
                      >
                        <div className="flex items-center justify-between text-[9.5px] font-bold text-rose-300">
                          <span>⚔️ 宿敵 {activeRivalName} に挑む</span>
                          <span className="font-mono text-[8px]">体-12 精-10</span>
                        </div>
                        <div className="text-[8.5px] text-slate-400 mt-0.5">
                          5勝で共闘タッグ解放・ユニフォーム獲得（今世{gameState.rival?.winsAgainst || 0}勝）
                        </div>
                      </button>

                      <button
                        onClick={doCoachLesson}
                        disabled={isSocialDisabledByCh || gameState.tactics < 25 || gameState.mental < 8}
                        className="bg-slate-950 hover:bg-sky-950/30 disabled:opacity-45 border border-sky-800/80 p-1.5 text-left cursor-pointer"
                      >
                        <div className="flex items-center justify-between text-[9.5px] font-bold text-sky-300">
                          <span>📋 恩師コーチ個別指導</span>
                          <span className="font-mono text-[8px]">25Pt 精-8</span>
                        </div>
                        <div className="text-[8.5px] text-slate-400 mt-0.5">
                          戦術・技術即上昇＆信頼Lv.{gameState.relations?.coachTrust || 1}（Lv.4で手帳獲得）
                        </div>
                      </button>

                      <button
                        onClick={doTeamDinner}
                        disabled={isSocialDisabledByCh || gameState.money < 4000 || gameState.stamina < 8}
                        className="bg-slate-950 hover:bg-emerald-950/30 disabled:opacity-45 border border-emerald-800/80 p-1.5 text-left cursor-pointer"
                      >
                        <div className="flex items-center justify-between text-[9.5px] font-bold text-emerald-300">
                          <span>🤝 同僚と紅白戦＆飯会</span>
                          <span className="font-mono text-[8px]">4,000円 体-8</span>
                        </div>
                        <div className="text-[8.5px] text-slate-400 mt-0.5">
                          連携Lv.{gameState.relations?.teamChem || 1}上昇でチーム全体の試合戦力底上げ
                        </div>
                      </button>

                      {gameState.age >= 15 && !gameState.life.married && (
                        <button
                          onClick={() => doRomanceEvent(null)}
                          disabled={
                            isSocialDisabledByCh ||
                            gameState.money < 5000 ||
                            gameState.mental < 8 ||
                            gameState.lastRomanceMonth === gameState.age * 12 + gameState.month ||
                            (gameState.life.affection || 0) >= AFFECTION_MAX
                          }
                          className="bg-slate-950 hover:bg-pink-950/30 disabled:opacity-45 border border-pink-800/80 p-1.5 text-left cursor-pointer"
                        >
                          <div className="flex items-center justify-between text-[9.5px] font-bold text-pink-300">
                            <span>
                              💕 現在の相手と過ごす（親密度 {gameState.life.affection || 0}/{AFFECTION_MAX}）
                            </span>
                            <span className="font-mono text-[8px]">5,000円 精-8</span>
                          </div>
                          <div className="text-[8.5px] text-slate-400 mt-0.5">
                            {romanceIsAuto
                              ? '一度添い遂げた相手がいる。この先は放っておいても進む（手動でも押せる）'
                              : gameState.lastRomanceMonth === gameState.age * 12 + gameState.month
                                ? '今月はもう会った（月に1回まで）'
                                : `月1回まで。20/40/60/80/${AFFECTION_MAX} で出来事が起きる。${AFFECTION_MARRY}＆18歳以上で結婚`}
                          </div>
                        </button>
                      )}

                      {gameState.age >= 16 && gameState.categoryId >= MEDIA_MIN_CAT && (
                        <button
                          onClick={doMediaAppeal}
                          disabled={isSocialDisabledByCh || gameState.mental < 12}
                          className="bg-slate-950 hover:bg-amber-950/30 disabled:opacity-45 border border-amber-800/80 p-1.5 text-left cursor-pointer"
                        >
                          <div className="flex items-center justify-between text-[9.5px] font-bold text-amber-300">
                            <span>📺 メディア・代表アピール</span>
                            <span className="font-mono text-[8px]">精-12</span>
                          </div>
                          <div className="text-[8.5px] text-slate-400 mt-0.5">
                            ファン＆出演料を一気に獲得（出演歴は転生リセット）
                          </div>
                        </button>
                      )}
                    </div>

                    {gameState.age >= 15 &&
                      (gameState.life.married ? (
                        <div className="bg-pink-950/25 border border-pink-700/70 p-1.5 text-[9px] flex flex-wrap items-center justify-between gap-1">
                          <span className="font-bold text-pink-200">
                            💍 既婚：{PARTNER_TYPES[gameState.life.partnerType]?.name || '愛する妻'}と一途な家庭生活（図鑑コンプ {partnerCompCount}/4人）
                          </span>
                          <span className="text-amber-200 font-mono text-[8.5px]">
                            {gameState.life.childActive
                              ? `⚽ ${gameState.life.childGender === 'daughter' ? '娘' : '息子'}(${gameState.life.childTalent})と共にプロ出場中！`
                              : gameState.life.hasChild
                                ? '👶 第一子成長中（24歳で自動サッカーデビュー！）'
                                : '20歳以降に時間経過で第一子誕生'}
                          </span>
                        </div>
                      ) : (
                        <div className="bg-slate-950 border border-pink-900/60 p-1.5 space-y-1 text-[9px]">
                          <div className="flex items-center justify-between">
                            <span className="text-pink-300 font-bold flex items-center gap-1">
                              <Heart size={10} /> 恋愛パートナー選択（自分の属性・実績で解放 / 全4人結婚コンプ）
                            </span>
                            <span className="font-mono text-amber-300">結婚コンプ: {partnerCompCount}/4人</span>
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-1">
                            {Object.values(PARTNER_TYPES).map((pt) => {
                              const unlocked = pt.checkUnlock(gameState, rating);
                              const isCurrent = gameState.life.partnerType === pt.id;
                              const rec = gameState.partnerRecords?.[pt.id] || { maxAff: 0, married: false };
                              return (
                                <button
                                  key={pt.id}
                                  onClick={() => doRomanceEvent(pt.id)}
                                  disabled={!unlocked || isSocialDisabledByCh || gameState.money < 5000 || gameState.mental < 8}
                                  className={`p-1 border text-left ${
                                    !unlocked
                                      ? 'bg-slate-900/40 border-slate-800 opacity-50 cursor-not-allowed'
                                      : isCurrent
                                        ? 'bg-pink-950/70 border-pink-400 text-pink-100 cursor-pointer'
                                        : rec.married
                                          ? 'bg-amber-950/30 border-amber-500/70 text-amber-100 cursor-pointer'
                                          : 'bg-slate-900 hover:bg-pink-950/40 border-pink-800/70 text-pink-200 cursor-pointer'
                                  }`}
                                >
                                  <div className="flex items-center justify-between font-bold text-[8.5px]">
                                    <span className="truncate">{unlocked ? pt.name : '🔒 未解放ヒロイン'}</span>
                                    <span className="font-mono text-[7.5px] text-amber-300 shrink-0">
                                      {rec.married ? '💍既婚歴' : unlocked ? `愛${rec.maxAff}` : ''}
                                    </span>
                                  </div>
                                  <div className="text-[7.5px] text-slate-300 truncate">
                                    {unlocked ? pt.perk : pt.reqText}
                                  </div>
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      ))}
                  </div>

                  {/* ハイブリッド特性スロット */}
                  {canTrait && (
                  <div className="space-y-1 pt-1 border-t border-slate-800">
                    <div className="flex items-center justify-between text-[9px]">
                      <span className="font-bold text-emerald-300">
                        🎭 ハイブリッド特性（装備:{gameState.equippedTraits?.length || 0}/{gameState.maxTraitSlots || 2}枠）
                      </span>
                      <span className="font-mono text-slate-400">
                        習得済:{gameState.unlockedTraits?.length || 0}/7
                      </span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-1">
                      {POSITION_TRAITS_DEF.map((tr) => {
                        const unlocked = gameState.unlockedTraits?.includes(tr.id);
                        const equipped = gameState.equippedTraits?.includes(tr.id);
                        const curM = gameState.careerPosMatches?.[tr.pos] || 0;
                        return (
                          <button
                            key={tr.id}
                            onClick={() => toggleEquipTrait(tr.id)}
                            disabled={!unlocked}
                            className={`p-1 border text-left ${
                              equipped
                                ? 'bg-emerald-950/60 border-emerald-400 text-emerald-100 cursor-pointer'
                                : unlocked
                                  ? 'bg-slate-950 border-slate-700 text-slate-200 hover:border-emerald-500 cursor-pointer'
                                  : 'bg-slate-950/40 border-slate-800/60 text-slate-500 cursor-not-allowed'
                            }`}
                          >
                            <div className="flex items-center justify-between font-bold text-[8.5px]">
                              <span className="truncate">{tr.name}</span>
                              <span className="font-mono text-[7.5px] shrink-0">
                                {equipped ? '★装備' : unlocked ? '習得' : `${Math.min(50, curM)}/50戦`}
                              </span>
                            </div>
                            <div className="text-[7.5px] text-slate-300 truncate">{tr.effect}</div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                  )}

                  {/* 絆のお守り */}
                  {canCharm && (
                  <div className="space-y-1 pt-1 border-t border-slate-800">
                    <div className="flex items-center justify-between text-[9px]">
                      <span className="font-bold text-amber-300">
                        <Award size={10} className="inline mr-0.5" /> 絆のお守り（装備中: {gameState.equippedCharms.length}/
                        {gameState.maxCharmSlots}枠）
                      </span>
                      <span className="font-mono text-slate-400">獲得済: {gameState.unlockedCharms.length}/6</span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-1">
                      {CHARMS_DEF.map((ch) => {
                        const unlocked = gameState.unlockedCharms.includes(ch.id);
                        const equipped = gameState.equippedCharms.includes(ch.id);
                        return (
                          <button
                            key={ch.id}
                            onClick={() => toggleEquipCharm(ch.id)}
                            disabled={!unlocked}
                            className={`p-1.5 border text-left ${
                              equipped
                                ? 'bg-amber-950/50 border-amber-400 text-amber-100 cursor-pointer'
                                : unlocked
                                  ? 'bg-slate-950 border-slate-700 text-slate-200 hover:border-amber-600 cursor-pointer'
                                  : 'bg-slate-950/40 border-slate-800/60 text-slate-500 cursor-not-allowed'
                            }`}
                          >
                            <div className="flex items-center justify-between font-bold text-[9px]">
                              <span className="truncate">{unlocked ? ch.name : `🔒 ${ch.source}`}</span>
                              <span className="font-mono text-[8px] shrink-0">
                                {equipped ? '★装備中' : unlocked ? '装備可' : '未獲得'}
                              </span>
                            </div>
                            <div className="text-[8px] text-slate-300 truncate mt-0.5">
                              {unlocked ? ch.effect : `獲得条件: ${ch.source}`}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                  )}
                </div>
              )}

              {/* ===== TAB 3: 投資・蒼空FC・永続知識（「未コンプのみ表示」フィルタ＆MAX一括対応！） ===== */}
              {(bottomTab === 'upgrades' || (bottomTab === 'social' && canHobby && gameState.unlocks.upgradesTab)) && (
                <div className="space-y-1.5">
                  <div className="bg-slate-950 border border-slate-800 px-1.5 py-1 flex flex-wrap items-center justify-between gap-1 text-[9px]">
                    <div className="flex items-center gap-1">
                      {bottomTab === 'upgrades' ? (
                        <>
                          <button
                            onClick={() => setInvestSubTab('gear')}
                            className={`px-2 py-0.5 border font-bold cursor-pointer ${
                              investSubTab !== 'breakthrough'
                                ? 'bg-sky-900 border-sky-400 text-white'
                                : 'bg-slate-900 border-slate-700 text-slate-400 hover:text-slate-200'
                            }`}
                          >
                            🛒 道具・財団(今世)
                          </button>
                          {anyBtOpen && (
                          <button
                            onClick={() => setInvestSubTab('breakthrough')}
                            className={`px-2 py-0.5 border font-bold cursor-pointer ${
                              investSubTab === 'breakthrough'
                                ? 'bg-amber-900 border-amber-400 text-white'
                                : 'bg-slate-900 border-slate-700 text-slate-400 hover:text-slate-200'
                            }`}
                          >
                            ⚡ 永続ブレイクスルー
                          </button>
                          )}
                        </>
                      ) : (
                        <span className="px-1 font-bold text-emerald-300">🏟️ {homeClubNameOf(gameState)}・永続知識・予知</span>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5 font-mono">
                      <label className="flex items-center gap-0.5 text-[8.5px] text-amber-300 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={hideCompleted}
                          onChange={(e) =>
                            setGameState((p) => ({
                              ...p,
                              qolToggles: { ...p.qolToggles, hideCompleted: e.target.checked }
                            }))
                          }
                          className="accent-amber-400"
                        />
                        未コンプのみ
                      </label>
                      {[1, 10, 'max'].map((amt) => (
                        <button
                          key={String(amt)}
                          onClick={() => setBuyAmount(amt)}
                          className={`px-1.5 py-0.5 border cursor-pointer ${
                            buyAmount === amt
                              ? 'bg-sky-900 border-sky-400 text-white font-bold'
                              : 'bg-slate-900 border-slate-700 text-slate-400 hover:text-slate-200'
                          }`}
                        >
                          {amt === 'max' ? 'MAX' : `${amt}x`}
                        </button>
                      ))}
                    </div>
                  </div>

                  {bottomTab === 'upgrades' && investSubTab !== 'breakthrough' && (
                    <div className="space-y-1.5">
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-1">
                        {UPGRADES_DEF.filter((u) => {
                          if (u.minAge && gameState.age < u.minAge) return false;
                          if (u.minCat && gameState.categoryId < u.minCat) return false;
                          if (u.minFans && (gameState.fans || 0) < u.minFans) return false;
                          if (!gearOpen(u.id)) return false;
                          const curLv = gameState.upgrades?.[u.id] || 0;
                          if (hideCompleted && curLv >= u.maxLv) return false;
                          return true;
                        }).map((upg) => {
                          const curLv = gameState.upgrades?.[upg.id] || 0;
                          const isMax = curLv >= upg.maxLv;
                          const calc = calcBulkPurchase(
                            curLv,
                            upg.maxLv,
                            buyAmount,
                            gameState.money,
                            gameState.tactics,
                            upg.baseG,
                            upg.basePt,
                            upg.growth
                          );
                          const singleG = Math.floor(upg.baseG * Math.pow(upg.growth, curLv));
                          const singlePt = Math.floor(upg.basePt * Math.pow(upg.growth, curLv));
                          const canAfford = !isGearDisabledByCh && !isMax && calc.count > 0;

                          return (
                            <button
                              key={upg.id}
                              onMouseEnter={() => setInspectorText(`🛒 ${upg.name}：${upg.desc}`)}
                              onClick={() => buyUpgrade(upg)}
                              disabled={!canAfford}
                              className={`p-1.5 border text-left flex flex-col justify-between ${
                                isMax
                                  ? 'bg-slate-900/50 border-slate-800 opacity-60'
                                  : canAfford
                                    ? 'bg-slate-950 hover:bg-slate-800 border-slate-700 cursor-pointer'
                                    : 'bg-slate-950/40 border-slate-800/70 opacity-45 cursor-not-allowed'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-1">
                                <span className="font-bold text-[9.5px] text-slate-100 truncate">{upg.name}</span>
                                <span className="font-mono text-[8.5px] text-slate-400 shrink-0">
                                  Lv.{curLv}/{upg.maxLv}
                                </span>
                              </div>
                              <div className="text-[8px] text-sky-300 truncate my-0.5">{upg.short}</div>
                              <div className="text-[8.5px] font-mono text-amber-300">
                                {isGearDisabledByCh
                                  ? '🔒 縛りチャレンジ禁止中'
                                  : isMax
                                    ? 'MAX完了'
                                    : calc.count > 1
                                      ? `+${calc.count}Lv (${formatYen(calc.totalG)}${
                                          calc.totalPt > 0 ? `/${formatNum(calc.totalPt)}Pt` : ''
                                        })`
                                      : `${formatYen(singleG)}${singlePt > 0 ? ` / ${formatNum(singlePt)}Pt` : ''}`}
                              </div>
                            </button>
                          );
                        })}
                      </div>

                      {ascCount >= 1 && (
                        <div className="bg-slate-950 border border-violet-900/70 p-1.5 space-y-1">
                          <div className="text-[9px] font-bold text-violet-200">
                            📡 宇宙との交信技術（{cosmicStageOf(gameState)}/{COSMIC_STAGES.length}）
                          </div>
                          {!cosmicOpen ? (
                            <div className="text-[8.5px] text-slate-400">
                              🔒 トロフィーを75%以上集めると解放（現在 {trophyDone}/{Math.ceil(trophyTotal * COSMIC_TROPHY_RATIO)}）
                            </div>
                          ) : cosmicStageOf(gameState) < COSMIC_STAGES.length ? (
                            (() => {
                              const st = COSMIC_STAGES[cosmicStageOf(gameState)];
                              const lifeRoom = Math.max(0, cosmicLifeCapOf(gameState) - (gameState.cosmicLifeInvested || 0));
                              const stageRoom = Math.max(0, st.cost - (gameState.cosmicInvested || 0));
                              const canPay = Math.floor(Math.min(gameState.money, lifeRoom, stageRoom));
                              const ageOk = (gameState.age || 0) <= COSMIC_MAX_AGE;
                              return (
                                <div className="flex items-center justify-between gap-2">
                                  <div className="min-w-0 text-[8.5px] text-slate-400 leading-snug tabular-nums">
                                    建設中「{st.name}」 {formatYen(gameState.cosmicInvested || 0)} / {formatYen(st.cost)}
                                    <br />
                                    この人生であと {formatYen(lifeRoom)} まで（投資できるのは10歳11ヶ月まで）
                                  </div>
                                  <button
                                    type="button"
                                    onClick={() => investCosmic(cosmicOpen)}
                                    disabled={!ageOk || canPay <= 0}
                                    className="px-2 py-1 bg-violet-700 hover:bg-violet-600 disabled:opacity-45 text-white font-mono text-[8.5px] font-bold cursor-pointer shrink-0 tabular-nums"
                                  >
                                    {ageOk ? `${formatYen(Math.max(0, canPay))} を投じる` : '11歳以降は投資できない'}
                                  </button>
                                </div>
                              );
                            })()
                          ) : gameState.cosmicContactWon ? (
                            <div className="text-[8.5px] text-violet-200">
                              👽 交信完了。ゼノ・イレブンに勝利済み
                              {laplaceActive(gameState) ? '（ラプラスの戦術眼 発動中）' : '（第3段階でラプラスの戦術眼が発動）'}
                            </div>
                          ) : (
                            <div className="flex items-center justify-between gap-2">
                              <div className="text-[8.5px] text-slate-400 leading-snug tabular-nums">
                                銀河ゲートが開いた。目安は総合力 {formatNum(CATEGORIES[XENO_ELEVEN_CAT].reqRating)}（月1回挑める）
                              </div>
                              <button
                                type="button"
                                onClick={challengeXenoEleven}
                                className="px-2 py-1 bg-violet-700 hover:bg-violet-600 text-white text-[8.5px] font-bold cursor-pointer shrink-0"
                              >
                                👽 ゼノ・イレブンと試合
                              </button>
                            </div>
                          )}
                        </div>
                      )}

                      {canConviction && (
                        <div className="bg-slate-950 border border-indigo-900/70 p-1.5 flex items-center justify-between gap-2">
                          <div className="min-w-0">
                            <div className="text-[9px] font-bold text-indigo-200">📈 実践戦術コンサルティング</div>
                            <div className="text-[8.5px] text-slate-400 leading-snug">
                              世界中のアナリストを私費で雇い、お金で経験と確信を買う。値段は年俸の25%から、この人生で買うたびに1.25倍
                              {(gameState.consultCount || 0) > 0 && `（この人生で${gameState.consultCount}回）`}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={buyConsulting}
                            disabled={gameState.money < consultPriceOf(gameState)}
                            className="px-2 py-1 bg-indigo-700 hover:bg-indigo-600 disabled:opacity-45 text-white font-mono text-[8.5px] font-bold cursor-pointer shrink-0 tabular-nums"
                          >
                            {formatYen(consultPriceOf(gameState))} → 確信+{formatNum(consultGainOf(gameState))}
                          </button>
                        </div>
                      )}

                      {canGear && (
                        <div className="bg-slate-950 border border-slate-800 p-1.5 space-y-1">
                          <div className="text-[9px] font-bold text-slate-300">
                            🏛️ 無制限投資
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-1">
                            {ENDLESS_INVEST_DEF.map((item) => {
                              const lv = gameState.endlessInvest?.[item.id] || 0;
                              const calc = calcBulkPurchase(
                                lv,
                                999,
                                buyAmount,
                                gameState.money,
                                gameState.tactics,
                                item.baseG,
                                item.basePt,
                                ENDLESS_INVEST_GROWTH
                              );
                              const singleG = Math.floor(item.baseG * Math.pow(ENDLESS_INVEST_GROWTH, lv));
                              const singlePt = Math.floor(item.basePt * Math.pow(ENDLESS_INVEST_GROWTH, lv));
                              const ok = calc.count > 0;
                              return (
                                <button
                                  key={item.id}
                                  onClick={() => buyEndlessInvest(item.id, item.name, item.baseG, item.basePt)}
                                  disabled={!ok}
                                  className={`p-1 border text-left ${
                                    ok
                                      ? 'bg-slate-900 hover:bg-slate-800 border-slate-700 cursor-pointer'
                                      : 'bg-slate-950/40 border-slate-800 opacity-45 cursor-not-allowed'
                                  }`}
                                >
                                  <div className="flex items-center justify-between font-bold text-[8.5px] text-slate-200">
                                    <span className="truncate">{item.name}</span>
                                    <span className="font-mono text-amber-300">Lv.{lv}</span>
                                  </div>
                                  <div className="text-[7.5px] text-sky-300">{item.desc}</div>
                                  <div className="text-[8px] font-mono text-amber-200">
                                    {calc.count > 1
                                      ? `+${calc.count}Lv (${formatYen(calc.totalG)}/${formatNum(calc.totalPt)}Pt)`
                                      : `${formatYen(singleG)} / ${formatNum(singlePt)}Pt`}
                                  </div>
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  {bottomTab === 'upgrades' && investSubTab === 'breakthrough' && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-1">
                      {BREAKTHROUGHS_DEF.filter((bt) => btOpen(bt.id) && (!hideCompleted || !gameState.breakthroughs?.[bt.id])).map((bt) => {
                        const unlocked = Boolean(gameState.breakthroughs?.[bt.id]);
                        const canAfford =
                          !isBtDisabledByCh &&
                          !unlocked &&
                          gameState.money >= bt.costMoney &&
                          gameState.tactics >= bt.costTactics;
                        return (
                          <button
                            key={bt.id}
                            onMouseEnter={() => setInspectorText(`⚡ ${bt.name}：${bt.desc}`)}
                            onClick={() => buyBreakthrough(bt)}
                            disabled={!canAfford}
                            className={`p-1.5 border text-left flex flex-col justify-between ${
                              unlocked
                                ? 'bg-amber-950/35 border-amber-500/80 text-amber-100'
                                : canAfford
                                  ? 'bg-slate-950 hover:bg-amber-950/30 border-amber-600/80 cursor-pointer'
                                  : 'bg-slate-950/40 border-slate-800 opacity-45 cursor-not-allowed'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-1">
                              <span className="font-bold text-[9.5px] text-amber-200 truncate">{bt.name}</span>
                              <span className="text-[7.5px] px-1 bg-amber-950 border border-amber-700 text-amber-300 shrink-0">
                                {bt.tag}
                              </span>
                            </div>
                            <div className="text-[8px] text-slate-200 my-0.5">{bt.short}</div>
                            <div className="text-[8.5px] font-mono font-bold text-amber-300">
                              {isBtDisabledByCh
                                ? '🔒 チャレンジ封印中'
                                : unlocked
                                  ? '✅ 永続解放済み'
                                  : `${formatYen(bt.costMoney)} / ${formatNum(bt.costTactics)}Pt`}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  )}

                  {bottomTab === 'social' && canHobby && (
                    <div className="space-y-1.5">
                      {/* 地元クラブへの出資は13周目から。v0.7 */}
                      {!canLocalClub && (gameState.localClubLv || 1) <= 1 ? null : gameState.categoryId >= 12 ? (
                      <div className="bg-emerald-950/25 border border-emerald-700/80 p-1.5 space-y-1">
                        <div className="flex flex-wrap items-center justify-between gap-1">
                          <span className="font-bold text-[9.5px] text-emerald-300 flex items-center gap-1">
                            <Shield size={11} /> 地元クラブ「
                            {renameTarget === 'home' ? renameEditor : homeClubNameOf(gameState)}」の運営 Lv.
                            {gameState.localClubLv || 1}
                            {renameTarget !== 'home' && (
                              <button
                                onClick={() => startRename('home')}
                                className="ml-1 px-1 border border-emerald-800 text-emerald-300/80 hover:text-emerald-200 text-[8px] font-normal cursor-pointer"
                              >
                                ✎ 名前
                              </button>
                            )}
                          </span>
                          {(() => {
                            const cLv = gameState.localClubLv || 1;
                            let allowedMax = 1;
                            for (let lv = 2; lv <= 7; lv++) {
                              if ((gameState.categoryId || 0) >= LOCAL_CLUB_REQ_CAT[lv]) allowedMax = lv;
                            }
                            const isMax = cLv >= 7;
                            const isCatLocked = !isMax && cLv >= allowedMax;
                            const tier = localClubTierCost(gameState);
                            const calc = calcBulkPurchase(
                              cLv,
                              allowedMax,
                              buyAmount,
                              gameState.money,
                              gameState.tactics,
                              tier.g,
                              tier.pt,
                              tier.growth
                            );
                            const singleG = Math.floor(tier.g * Math.pow(tier.growth, cLv));
                            const singlePt = Math.floor(tier.pt * Math.pow(tier.growth, cLv));
                            return (
                              <button
                                onClick={upgradeLocalClubTier}
                                disabled={isSoloDisabledByCh || isMax || isCatLocked || calc.count === 0}
                                className="px-2 py-0.5 bg-emerald-700 hover:bg-emerald-600 disabled:opacity-45 text-white font-mono text-[8.5px] font-bold cursor-pointer"
                              >
                                {isMax
                                  ? '世界王者クラブMAX'
                                  : isCatLocked
                                  ? `${localClubReqCatName(cLv + 1)}到達でLv.${cLv + 1}へ`
                                  : calc.count > 1
                                    ? `クラブ昇格 +${calc.count}Lv (${formatYen(calc.totalG)}/${formatNum(calc.totalPt)}Pt)`
                                    : `クラブ昇格 Lv.${cLv}→${cLv + 1} (${formatYen(singleG)}/${formatNum(singlePt)}Pt)`}
                              </button>
                            );
                          })()}
                        </div>

                        {/* 何をする機能なのか。v0.7.0 までは説明が1行も無く、オーナーから「わかりづら過ぎる」（2026-12-04） */}
                        <details className="text-[8.5px] text-slate-300 bg-slate-950/60 border border-emerald-900/70 px-1.5 py-1">
                          <summary className="cursor-pointer text-emerald-300 font-bold">これは何？（タップで説明）</summary>
                          <div className="space-y-1 mt-1 leading-relaxed">
                            <p>
                              生まれ育った町のクラブに、稼いだお金と確信を出資して育てる。あなたが所属しているクラブとは別。
                              育てたクラブは試合であなたを後押しする（試合の戦力に掛かる）。
                            </p>
                            <p>
                              <strong className="text-emerald-200">クラブのLv</strong>：Lv1上がるごとに試合の戦力 +4%。
                              上げるには、あなた自身が上のカテゴリに居る必要がある
                              （Lv2 欧州中堅／Lv3・4 欧州CC強豪／Lv5・6 {localClubReqCatName(6)}／Lv7 {localClubReqCatName(7)}）。
                              {(gameState.localClubMemoryLv || 1) > 1 && (
                                <span className="text-emerald-200">
                                  {' '}前の人生でLv.{gameState.localClubMemoryLv}まで育てた記憶があるので、昇格・同僚・施設の費用が
                                  {Math.round((1 - localClubMemoryMult(gameState)) * 100)}%安い。
                                </span>
                              )}
                            </p>
                            <p>
                              <strong className="text-emerald-200">同僚5人</strong>：それぞれ担当の戦力を上げる。さらに同僚のLvの合計1につき試合の戦力 +0.8%。
                              GKとCB、またはCFとWGがそろってLv3以上で戦力 ×1.07、5人全員Lv3以上で ×1.15。
                            </p>
                            <p>
                              <strong className="text-emerald-200">施設4つ</strong>：練習・回復・ファンと年俸・毎月の収入に効く。
                            </p>
                            <p className="text-amber-200/90">
                              タイムリープ・上位転生で、クラブLv・同僚・施設は全部最初に戻る（時間が5歳の春まで巻き戻るため）。
                              名前だけは次の人生にも引き継ぐ。チャレンジ「孤高のワンマンチーム」「無一文の求道神」中は効果なし。
                            </p>
                          </div>
                        </details>

                        <div className="grid grid-cols-2 sm:grid-cols-5 gap-1">
                          {LOCAL_CLUB_MATES.filter((m) => !hideCompleted || (gameState.clubMates?.[m.id] || 1) < m.maxLv).map((m) => {
                            const mLv = gameState.clubMates?.[m.id] || 1;
                            const isMax = mLv >= m.maxLv;
                            const calc = calcBulkPurchase(
                              mLv,
                              m.maxLv,
                              buyAmount,
                              gameState.money,
                              gameState.tactics,
                              Math.floor(m.baseG * localClubCostMult(gameState).g),
                              Math.floor(m.basePt * localClubCostMult(gameState).pt),
                              m.growth
                            );
                            const singleG = Math.floor(Math.floor(m.baseG * localClubCostMult(gameState).g) * Math.pow(m.growth, mLv));
                            const singlePt = Math.floor(Math.floor(m.basePt * localClubCostMult(gameState).pt) * Math.pow(m.growth, mLv));
                            const ok = !isSoloDisabledByCh && !isMax && calc.count > 0;
                            return (
                              <button
                                key={m.id}
                                onClick={() => investClubMate(m)}
                                disabled={!ok}
                                className={`p-1 border text-left ${
                                  ok
                                    ? 'bg-slate-950 hover:bg-slate-800 border-emerald-800/80 cursor-pointer'
                                    : 'bg-slate-950/40 border-slate-800 opacity-45 cursor-not-allowed'
                                }`}
                              >
                                <div className="flex items-center justify-between font-bold text-[8.5px] text-emerald-200">
                                  <span>
                                    {m.name}[{m.pos}]
                                  </span>
                                  <span className="font-mono text-amber-300">Lv.{mLv}</span>
                                </div>
                                <div className="text-[7.5px] text-slate-300 truncate">{m.short}</div>
                                <div className="text-[7.5px] font-mono text-amber-200">
                                  {isMax
                                    ? 'MAX'
                                    : calc.count > 1
                                      ? `+${calc.count}Lv (${formatYen(calc.totalG)})`
                                      : `${formatYen(singleG)}/${formatNum(singlePt)}Pt`}
                                </div>
                              </button>
                            );
                          })}
                        </div>

                        <div className="grid grid-cols-2 lg:grid-cols-4 gap-1">
                          {LOCAL_CLUB_FACILITIES.filter(
                            (f) => !hideCompleted || (gameState.clubFacilities?.[f.id] || 0) < f.maxLv
                          ).map((f) => {
                            const fLv = gameState.clubFacilities?.[f.id] || 0;
                            const isMax = fLv >= f.maxLv;
                            const calc = calcBulkPurchase(
                              fLv,
                              f.maxLv,
                              buyAmount,
                              gameState.money,
                              gameState.tactics,
                              Math.floor(f.baseG * localClubCostMult(gameState).g),
                              Math.floor(f.basePt * localClubCostMult(gameState).pt),
                              f.growth
                            );
                            const singleG = Math.floor(Math.floor(f.baseG * localClubCostMult(gameState).g) * Math.pow(f.growth, fLv));
                            const singlePt = Math.floor(Math.floor(f.basePt * localClubCostMult(gameState).pt) * Math.pow(f.growth, fLv));
                            const ok = !isSoloDisabledByCh && !isMax && calc.count > 0;
                            return (
                              <button
                                key={f.id}
                                onClick={() => investClubFacility(f)}
                                disabled={!ok}
                                className={`p-1 border text-left ${
                                  ok
                                    ? 'bg-slate-950 hover:bg-slate-800 border-sky-800/70 cursor-pointer'
                                    : 'bg-slate-950/40 border-slate-800 opacity-45 cursor-not-allowed'
                                }`}
                              >
                                <div className="flex items-center justify-between font-bold text-[8.5px] text-sky-200">
                                  <span className="truncate">{f.name}</span>
                                  <span className="font-mono text-amber-300 shrink-0">Lv.{fLv}</span>
                                </div>
                                <div className="text-[7.5px] text-slate-300 truncate">{f.short}</div>
                                <div className="text-[7.5px] font-mono text-amber-200">
                                  {isMax
                                    ? 'MAX'
                                    : calc.count > 1
                                      ? `+${calc.count}Lv (${formatYen(calc.totalG)})`
                                      : `${formatYen(singleG)}/${formatNum(singlePt)}Pt`}
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                      ) : (
                        <div className="bg-slate-950 border border-dashed border-slate-700 p-2 text-[9.5px] text-slate-400">
                          🔒 <strong className="text-slate-300">地元クラブ「{homeClubNameOf(gameState)}」への出資</strong>は、
                          あなたが欧州中堅リーグのクラブに所属すると始められる。
                          <div className="text-[8.5px] text-slate-500 mt-0.5">
                            稼いだお金と確信で生まれ育った町のクラブを育て、育てたクラブが試合であなたを後押しする（試合の戦力が上がる）。
                            クラブ・同僚・施設は人生ごとに最初からやり直し。
                          </div>
                        </div>
                      )}

                      {/* 永続知識・趣味＆未来予知記憶 */}
                      <div className="bg-slate-950 border border-slate-800 p-1.5 space-y-1">
                        <div className="flex flex-wrap items-center justify-between gap-1 text-[9px]">
                          <span className="font-bold text-amber-300">
                            🧠 頭の中の知識・趣味
                          </span>
                          <div className="flex items-center gap-1 flex-wrap">
                            {/* 未来予知・相場（資金が一気に増える）は14周目から。v0.7 */}
                            {(canInvestment || FORESIGHT_DEF.some((d) => (gameState[d.id] || 0) > 0)) && FORESIGHT_DEF.map((def) => {
                              const lv = gameState[def.id] || 0;
                              const isMax = lv >= def.maxLv;
                              const calc = calcBulkPurchase(
                                lv,
                                def.maxLv,
                                buyAmount,
                                gameState.money,
                                gameState.tactics,
                                def.baseG,
                                def.basePt,
                                def.growth
                              );
                              const singleG = Math.floor(def.baseG * Math.pow(def.growth, lv));
                              const singlePt = Math.floor(def.basePt * Math.pow(def.growth, lv));
                              return (
                                <button
                                  key={def.id}
                                  onClick={() => upgradeForesight(def.id)}
                                  disabled={isMax || calc.count === 0}
                                  title={`${def.name}：${def.short}`}
                                  className="px-1.5 py-0.5 bg-amber-900/70 hover:bg-amber-800 disabled:opacity-45 border border-amber-500 text-amber-200 text-[8px] font-mono cursor-pointer"
                                >
                                  {def.icon} {def.name} Lv.{lv}/{def.maxLv}{' '}
                                  {isMax
                                    ? '(MAX)'
                                    : calc.count > 1
                                      ? `(+${calc.count}Lv: ${formatYen(calc.totalG)})`
                                      : `(${formatYen(singleG)}/${formatNum(singlePt)}Pt)`}
                                </button>
                              );
                            })}
                            {/* スクール巡業はファンが条件なので9周目から / ブランドは15周目から。v0.7 */}
                            {(canFans || (gameState.brandProjects?.school_tour || 0) > 0) && (() => {
                              const maxAff = Math.min(
                                Math.floor((gameState.fans || 0) / 400),
                                Math.floor(gameState.money / 15000)
                              );
                              const cnt = buyAmount === 'max' ? maxAff : Math.min(buyAmount, maxAff);
                              return (
                                <button
                                  onClick={executeFanSchoolTour}
                                  disabled={cnt <= 0}
                                  className="px-1.5 py-0.5 bg-emerald-900/70 hover:bg-emerald-800 disabled:opacity-45 border border-emerald-500 text-emerald-200 text-[8px] font-mono cursor-pointer"
                                >
                                  🎪 スクール巡業{' '}
                                  {cnt > 1
                                    ? `×${cnt}回`
                                    : `(${formatNum(schoolTourCost(gameState.categoryId).fans)}ファン/${formatYen(
                                        schoolTourCost(gameState.categoryId).money
                                      )})`}
                                  {tourIsAuto && <span className="ml-1 text-emerald-400">自動</span>}
                                </button>
                              );
                            })()}
                            {(canBrand || (gameState.brandProjects?.sig_brand || 0) > 0) && (() => {
                              const bLv = gameState.brandProjects?.sig_brand || 0;
                              const calc = calcBulkPurchase(
                                bLv,
                                30,
                                buyAmount,
                                gameState.fans || 0,
                                gameState.money,
                                1500,
                                35000,
                                1.65
                              );
                              return (
                                <button
                                  onClick={buySignatureBrand}
                                  disabled={bLv >= 30 || calc.count === 0}
                                  className="px-1.5 py-0.5 bg-purple-900/70 hover:bg-purple-800 disabled:opacity-45 border border-purple-500 text-purple-200 text-[8px] font-mono cursor-pointer"
                                >
                                  👟 ブランド Lv.{bLv} {calc.count > 1 ? `(+${calc.count}Lv)` : '(1,500ファン)'}
                                </button>
                              );
                            })}
                          </div>
                        </div>

                        <div className="grid grid-cols-2 lg:grid-cols-4 gap-1">
                          {HOBBIES_DEF.filter((h) => !hideCompleted || (gameState.hobbies?.[h.id] || 0) < h.maxLv).map((hb) => {
                            const hLv = gameState.hobbies?.[hb.id] || 0;
                            const isMax = hLv >= hb.maxLv;
                            const lockedByAge = gameState.age < hb.minAge && hLv === 0;
                            const calc = calcBulkPurchase(
                              hLv,
                              hb.maxLv,
                              buyAmount,
                              gameState.money,
                              gameState.tactics,
                              hb.baseG,
                              hb.basePt,
                              hb.growth
                            );
                            const singleG = Math.floor(hb.baseG * Math.pow(hb.growth, hLv));
                            const singlePt = Math.floor(hb.basePt * Math.pow(hb.growth, hLv));
                            const ok = !lockedByAge && !isMax && calc.count > 0;
                            return (
                              <button
                                key={hb.id}
                                onClick={() => buyHobby(hb)}
                                disabled={!ok}
                                className={`p-1 border text-left ${
                                  isMax
                                    ? 'bg-amber-950/30 border-amber-600/70 text-amber-200'
                                    : ok
                                      ? 'bg-slate-900 hover:bg-slate-800 border-slate-700 cursor-pointer'
                                      : 'bg-slate-950/40 border-slate-800 opacity-45 cursor-not-allowed'
                                }`}
                              >
                                <div className="flex items-center justify-between font-bold text-[8.5px]">
                                  <span className="truncate">{hb.name}</span>
                                  <span className="font-mono text-amber-300 shrink-0">
                                    Lv.{hLv}/{hb.maxLv}
                                  </span>
                                </div>
                                <div className="text-[7.5px] text-slate-300 truncate">{hb.short}</div>
                                <div className="text-[7.5px] font-mono text-amber-200">
                                  {lockedByAge
                                    ? `🔒 ${hb.minAge}歳〜`
                                    : isMax
                                      ? '★極み永続'
                                      : calc.count > 1
                                        ? `+${calc.count}Lv (${formatYen(calc.totalG)})`
                                        : `${formatYen(singleG)}/${formatNum(singlePt)}Pt`}
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* ===== TAB 4: ゲノム（体格ゲノムコンプ状況表示＆未コンプ育成中 vs アーカイブ整理） ===== */}
              {bottomTab === 'genomes' && (
                <div className="space-y-1.5">
                  <div className="bg-slate-950 border border-sky-800/70 p-1.5 flex flex-wrap items-center justify-between gap-2 text-[8.5px]">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="font-bold text-sky-300">
                        🏃 体格ゲノムコンプ: {bodyGenomesMasteredCount}/4種
                      </span>
                      {bodyGenomesList.map((bg) => {
                        const lv = gameState.genomes?.[bg.id] || 0;
                        if (!bodyGenomeVisible(gameState, bg.id)) {
                          return (
                            <span key={bg.id} className="px-1 border font-mono text-[7.5px] bg-slate-900 border-slate-800 text-slate-500">
                              ？？？
                            </span>
                          );
                        }
                        return (
                          <span
                            key={bg.id}
                            className={`px-1 border font-mono text-[7.5px] ${
                              lv >= 5
                                ? 'bg-amber-950 border-amber-500 text-amber-200 font-bold'
                                : 'bg-slate-900 border-slate-700 text-slate-300'
                            }`}
                          >
                            {bg.name.replace('【体格】', '').replace('遺伝子', '')} Lv.{lv}/5
                          </span>
                        );
                      })}
                    </div>

                    {canPolicyDrawer && (
                      <button
                        type="button"
                        onClick={() => setShowPolicyDrawer(true)}
                        className="px-1.5 py-0.5 border border-emerald-700 text-emerald-300 font-bold cursor-pointer hover:text-white"
                        title="進路の自動選択は［⚙ 方針・自動化］で切り替える"
                      >
                        ⚙ 進路の自動選択: {gameState.qolToggles?.autoCareerPath ? 'ON' : 'OFF'}
                      </button>
                    )}
                  </div>

                  {top3ClosestGenomes.length > 0 && (
                    <div className="bg-slate-950 border border-amber-800/60 p-1.5 space-y-1">
                      <div className="text-[8.5px] font-bold text-amber-300 flex items-center gap-1">
                        <TrendingUp size={10} /> 次に覚醒間近の遺伝子 TOP3
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-1">
                        {top3ClosestGenomes.map(({ def, curLv, val, nextTarget, pct }) => (
                          <div key={def.id} className="bg-slate-900 border border-slate-800 px-1.5 py-1">
                            <div className="flex items-center justify-between text-[8.5px] font-bold text-slate-200">
                              <span className="truncate">{def.name}</span>
                              <span className="font-mono text-amber-300 shrink-0">→Lv.{curLv + 1}</span>
                            </div>
                            <div className="w-full h-1 bg-slate-950 my-0.5 overflow-hidden">
                              <div className="h-full bg-amber-400" style={{ width: `${pct}%` }} />
                            </div>
                            <div className="text-[7.5px] font-mono text-slate-400 flex justify-between">
                              <span className="truncate">{def.condition}</span>
                              <span className="shrink-0">
                                {formatNum(val)}/{formatNum(nextTarget)}
                              </span>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="flex items-center justify-between gap-1 bg-slate-950 border border-slate-800 p-1">
                    <div className="flex gap-1">
                      <button
                        onClick={() => setGenomeSubTab('active')}
                        className={`px-2 py-0.5 text-[9px] font-bold border cursor-pointer ${
                          genomeSubTab === 'active'
                            ? 'bg-amber-900/70 border-amber-400 text-amber-200'
                            : 'bg-slate-900 border-slate-700 text-slate-400'
                        }`}
                      >
                        🧬 育成中遺伝子 ({activeBaseGenomes.length})
                      </button>
                      <button
                        onClick={() => setGenomeSubTab('fused')}
                        className={`px-2 py-0.5 text-[9px] font-bold border cursor-pointer ${
                          genomeSubTab === 'fused'
                            ? 'bg-purple-900/70 border-purple-400 text-purple-200'
                            : 'bg-slate-900 border-slate-700 text-slate-400'
                        }`}
                      >
                        🌌 融合・隠し・共鳴
                      </button>
                      <button
                        onClick={() => setGenomeSubTab('archive')}
                        className={`px-2 py-0.5 text-[9px] font-bold border cursor-pointer ${
                          genomeSubTab === 'archive'
                            ? 'bg-slate-800 border-slate-500 text-slate-200'
                            : 'bg-slate-900 border-slate-700 text-slate-400'
                        }`}
                      >
                        📦 完了・アーカイブ ({archivedBaseGenomes.length})
                      </button>
                    </div>
                    <span className="text-[8.5px] text-slate-400 hidden sm:inline">
                      全7POS熟練: {Object.keys(POSITIONS).map((p) => `${p}:${gameState.careerPosMatches?.[p] || 0}`).join(' ')}
                    </span>
                  </div>

                  {genomeSubTab === 'active' && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-1">
                      {groupedActiveGenomes.map((grp) => (
                        <div key={grp.id} className="contents">
                          <div className="col-span-full flex items-baseline gap-1.5 pt-1">
                            <span className="text-[9px] font-bold text-sky-300">{grp.label}</span>
                            <span className="text-[8px] text-slate-500">{grp.hint}</span>
                            <span className="text-[8px] text-slate-600 font-mono">
                              {grp.items.filter((d) => (gameState.genomes?.[d.id] || 0) > 0).length}/
                              {grp.items.length}
                            </span>
                          </div>
                          {grp.items.map((def) => {
                        const curLv = gameState.genomes?.[def.id] || 0;
                        const val = def.getStatVal(gameState);
                        const isMax = !def.isPathGenome && curLv >= def.maxLv;
                        const nextTarget = genomeTargetAt(def, curLv + 1);
                        const prevBase = genomeTargetAt(def, curLv);
                        const pct = isMax
                          ? 100
                          : Math.min(100, Math.max(0, ((val - prevBase) / Math.max(1, nextTarget - prevBase)) * 100));

                        return (
                          <div
                            key={def.id}
                            className={`p-1.5 border ${
                              curLv > 0 ? 'bg-amber-950/20 border-amber-700/70' : 'bg-slate-950 border-slate-800'
                            }`}
                          >
                            <div className="flex items-center justify-between font-bold text-[9.5px]">
                              <span className={curLv > 0 ? 'text-amber-300' : 'text-slate-300'}>{def.name}</span>
                              <span className="font-mono text-[8.5px] text-slate-300">
                                {def.isPathGenome ? `Lv.${curLv} (Lv.5で収納)` : `Lv.${curLv}/${def.maxLv}`}
                              </span>
                            </div>
                            <div className="text-[8px] text-slate-400 mt-0.5">
                              {def.condition}:{' '}
                              <span className="font-mono text-slate-200">
                                {formatNum(val)}
                                {!isMax ? ` / ${formatNum(nextTarget)}` : ' (極意)'}
                              </span>
                            </div>
                            <div className="w-full h-1 bg-slate-900 my-1 overflow-hidden">
                              <div className="h-full bg-amber-400" style={{ width: `${pct}%` }} />
                            </div>
                            <div className="text-[8px] text-emerald-300">
                              {curLv > 0 ? def.effectDesc(curLv) : `未発現（Lv1: ${def.effectDesc(1)}）`}
                            </div>
                          </div>
                        );
                          })}
                        </div>
                      ))}
                    </div>
                  )}

                  {genomeSubTab === 'fused' && (
                    <div className="space-y-1.5">
                      <div className="space-y-1">
                        <div className="text-[9px] font-bold text-amber-300">
                          ⚡ 発動中の戦術・遺伝子共鳴コンボ ({activeSynergies.length}/{SYNERGY_COMBOS_DEF.length})
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-1">
                          {SYNERGY_COMBOS_DEF.map((syn) => {
                            const active = activeSynergies.some((x) => x.id === syn.id);
                            return (
                              <div
                                key={syn.id}
                                className={`p-1 border ${
                                  active
                                    ? 'bg-amber-950/40 border-amber-400 text-amber-100'
                                    : 'bg-slate-950/60 border-slate-800 text-slate-500'
                                }`}
                              >
                                <div className="font-bold text-[8.5px]">
                                  {active ? '⚡ ' : '○ '}
                                  {syn.name}
                                </div>
                                <div className="text-[7.5px] mt-0.5">{syn.condText}</div>
                                <div className="text-[7.5px] text-emerald-300">{syn.effectText}</div>
                              </div>
                            );
                          })}
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-1">
                        {FUSED_GENOME_DEF.map((fd) => {
                          const unlocked = (gameState.fusedGenomes || []).includes(fd.id);
                          const pNames = fd.parents
                            .map((pid) => {
                              const pDef = BASE_GENOME_DEF.find((b) => b.id === pid);
                              return `${pDef?.name || pid}(Lv.${gameState.genomes?.[pid] || 0}/5)`;
                            })
                            .join(' × ');
                          return (
                            <div
                              key={fd.id}
                              className={`p-1.5 border ${
                                unlocked
                                  ? 'bg-purple-950/35 border-purple-500 text-purple-100'
                                  : 'bg-slate-950/60 border-slate-800 text-slate-400'
                              }`}
                            >
                              <div className="flex items-center justify-between font-bold text-[9.5px]">
                                <span>{fd.name}</span>
                                <span className="font-mono text-[8px]">{unlocked ? '★融合済' : '未融合'}</span>
                              </div>
                              <div className="text-[8px] text-slate-400 mt-0.5">条件: {pNames}</div>
                              <div className="text-[8px] text-emerald-300 mt-0.5">{fd.effectDesc}</div>
                            </div>
                          );
                        })}
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-1 pt-1 border-t border-slate-800">
                        {SECRET_GENOME_DEF.map((sd) => {
                          const unlocked = (gameState.secretGenomes || []).includes(sd.id);
                          return (
                            <div
                              key={sd.id}
                              className={`p-1.5 border ${
                                unlocked
                                  ? 'bg-rose-950/35 border-rose-500 text-rose-100'
                                  : 'bg-slate-950/50 border-slate-800 text-slate-500'
                              }`}
                            >
                              <div className="font-bold text-[9.5px]">{unlocked ? sd.name : '🔮 【隠し遺伝子】？？？'}</div>
                              <div className="text-[8px] mt-0.5">ヒント: {sd.hint}</div>
                              {unlocked && <div className="text-[8px] text-emerald-300 mt-0.5">{sd.effectDesc}</div>}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {genomeSubTab === 'archive' && (
                    <div className="space-y-1">
                      <div className="text-[8.5px] text-slate-400">
                        ※ 進路ゲノムはLv.5到達でこちらへ自動整理されつつ、以降も超微量の限界超越成長を継続します。
                      </div>
                      {archivedBaseGenomes.length === 0 ? (
                        <div className="bg-slate-950 border border-slate-800 p-2 text-slate-400">
                          完了・アーカイブされた遺伝子はまだありません。
                        </div>
                      ) : (
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-1">
                          {archivedBaseGenomes.map((def) => {
                            const curLv = gameState.genomes?.[def.id] || 5;
                            const val = def.getStatVal(gameState);
                            return (
                              <div key={def.id} className="p-1.5 border bg-slate-950/70 border-slate-700 text-slate-300">
                                <div className="flex items-center justify-between font-bold text-[9px]">
                                  <span>{def.name}</span>
                                  <span className="font-mono text-[8px] text-amber-300">
                                    {def.isPathGenome ? `超越Lv.${curLv} (${formatNum(val)}勝)` : 'Lv.5 (融合完了)'}
                                  </span>
                                </div>
                                <div className="text-[8px] text-emerald-400 mt-0.5">{def.effectDesc(curLv)}</div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}

              {/* ===== TAB 5: タイムリープ（未コンプのみフィルタ＆2x→4x前提ロック＆8x追加＆宇宙試練シークレット化） ===== */}
              {bottomTab === 'reincarnate' && (
                <div className="space-y-1.5">
                  <div className="bg-slate-950 border border-slate-800 px-1.5 py-1 flex flex-wrap items-center justify-between gap-1 text-[9px]">
                    <div className="flex items-center gap-1">
                      <button
                        onClick={() => setLeapSubTab('crystal')}
                        className={`px-2 py-0.5 border font-bold cursor-pointer ${
                          leapSubTab === 'crystal'
                            ? 'bg-purple-900 border-purple-400 text-white'
                            : 'bg-slate-900 border-slate-700 text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        💎 結晶強化・転生
                      </button>
                      {canUnlockAscension && (
                        <button
                          onClick={() => setLeapSubTab('ascension')}
                          className={`px-2 py-0.5 border font-bold cursor-pointer ${
                            leapSubTab === 'ascension'
                              ? 'bg-amber-900 border-amber-400 text-white'
                              : 'bg-slate-900 border-slate-700 text-slate-400 hover:text-slate-200'
                          }`}
                        >
                          👑 上位転生・宇宙評議会
                        </button>
                      )}
                      {canUnlockAscension && (
                        <button
                          onClick={() => setLeapSubTab('challenges')}
                          className={`px-2 py-0.5 border font-bold cursor-pointer ${
                            leapSubTab === 'challenges'
                              ? 'bg-rose-900 border-rose-400 text-white'
                              : 'bg-slate-900 border-slate-700 text-slate-400 hover:text-slate-200'
                          }`}
                        >
                          ⚔️ 縛りチャレンジ({gameState.completedChallenges?.length || 0}/{CHALLENGES_DEF.length})
                        </button>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5 font-mono">
                      <label className="flex items-center gap-0.5 text-[8.5px] text-amber-300 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={hideCompleted}
                          onChange={(e) =>
                            setGameState((p) => ({
                              ...p,
                              qolToggles: { ...p.qolToggles, hideCompleted: e.target.checked }
                            }))
                          }
                          className="accent-amber-400"
                        />
                        未コンプのみ
                      </label>
                      {[1, 10, 'max'].map((amt) => (
                        <button
                          key={String(amt)}
                          onClick={() => setBuyAmount(amt)}
                          className={`px-1.5 py-0.5 border cursor-pointer ${
                            buyAmount === amt
                              ? 'bg-purple-900 border-purple-400 text-white font-bold'
                              : 'bg-slate-900 border-slate-700 text-slate-400 hover:text-slate-200'
                          }`}
                        >
                          {amt === 'max' ? 'MAX' : `${amt}x`}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* サブタブ①：通常タイムリープ ＆ 継承結晶アップグレード */}
                  {leapSubTab === 'crystal' && (
                    <div className="space-y-1.5">
                      {canEndLifeNow && (
                        <div className="bg-slate-950 border border-slate-700 p-1.5 flex items-center justify-between gap-2">
                          <div className="min-w-0">
                            <div className="font-bold text-[9.5px] text-slate-300">
                              任意タイムリープ
                            </div>
                            <div className="text-[8.5px] text-slate-500">
                              引退を待たずに5歳の春へ戻る。ここまでの成績はそのまま記録に残る
                            </div>
                          </div>
                          {!confirmEndLife ? (
                            <button
                              onClick={() => setConfirmEndLife(true)}
                              className="px-2 py-1 bg-slate-800 hover:bg-slate-700 border border-slate-600 text-slate-300 text-[9px] font-bold cursor-pointer shrink-0"
                            >
                              戻る
                            </button>
                          ) : (
                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                onClick={requestEndLife}
                                className="px-2 py-1 bg-rose-800 hover:bg-rose-700 border border-rose-500 text-white text-[9px] font-bold cursor-pointer"
                              >
                                5歳の春へ戻る
                              </button>
                              <button
                                onClick={() => setConfirmEndLife(false)}
                                className="px-2 py-1 bg-slate-900 border border-slate-700 text-slate-400 text-[9px] cursor-pointer"
                              >
                                まだ続ける
                              </button>
                            </div>
                          )}
                        </div>
                      )}
                      {/* 引退していない人生をここから切り上げられてしまっていた（2周目で押せた。オーナー指摘 2026-12-04）。
                          途中で戻れるのは上の「任意タイムリープ」（8周目＋結晶強化）だけ。ここは引退後だけ出す */}
                      {!gameState.isRetired && (
                        <div className="bg-slate-950 border border-dashed border-slate-700 p-1.5 text-[9px] text-slate-400">
                          この人生を最後まで走り切ると、5歳の春へ戻れる（いま引退した場合の獲得予定: 💎+{formatNum(legacyGain)}）。
                          {!canEndLifeNow && (
                            <span className="text-slate-500">
                              {' '}途中で切り上げる「任意タイムリープ」は{FREE_LEAP_MIN_GEN}周目から、結晶強化を買うと使える。
                            </span>
                          )}
                        </div>
                      )}
                      {gameState.isRetired && (
                      <div className="bg-purple-950/35 border border-purple-700 p-1.5 flex items-center justify-between gap-2">
                        <div>
                          <div className="font-bold text-purple-200">
                            記憶とゲノムを宿して5歳の春へタイムリープ（保有: 💎{formatNum(gameState.legacyPoints)}）
                          </div>
                          <div className="text-[8.5px] text-purple-300/80">
                            獲得予定: 💎+{formatNum(legacyGain)}（頭の中の知識・趣味・戦術熟練・ゲノムは永続継承）
                          </div>
                        </div>
                        {/* ここにあったタイムリープボタンは、画面下の大きいボタンと二重になっていた（Gemini 第7回答 §UI）。
                            実行は画面下のボタンだけにする */}
                        <div className="text-[9px] text-purple-200 shrink-0">↓ 画面下のボタンから</div>
                      </div>
                      )}

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-1">
                        {LEGACY_UPGRADES_DEF.filter((u) => legacyOpen(u.id) && (!hideCompleted || (gameState.legacyUpgrades?.[u.id] || 0) < u.maxLv)).map((upg) => {
                          const curLv = gameState.legacyUpgrades?.[upg.id] || 0;
                          const isMax = curLv >= upg.maxLv;
                          const reqMissing = upg.requiresId && (gameState.legacyUpgrades?.[upg.requiresId] || 0) < 1;
                          const calc = calcBulkSingleResource(
                            curLv,
                            upg.maxLv,
                            buyAmount,
                            gameState.legacyPoints,
                            upg.baseCost,
                            upg.growth
                          );
                          const singleCost = Math.floor(upg.baseCost * Math.pow(upg.growth, curLv));
                          const canAfford = !isMax && !reqMissing && calc.count > 0;
                          const isQol = Boolean(upg.tag);
                          return (
                            <button
                              key={upg.id}
                              onMouseEnter={() => setInspectorText(`💎 ${upg.name}：${upg.desc}`)}
                              onClick={() => buyLegacyUpgrade(upg)}
                              disabled={!canAfford}
                              className={`p-1.5 border text-left flex flex-col justify-between ${
                                isMax
                                  ? isQol
                                    ? 'bg-sky-950/35 border-sky-500/70 text-sky-100'
                                    : 'bg-slate-900/60 border-purple-700/50 opacity-75'
                                  : canAfford
                                    ? isQol
                                      ? 'bg-slate-950 hover:bg-sky-950/30 border-sky-500/80 cursor-pointer'
                                      : 'bg-slate-950 hover:bg-slate-800 border-purple-700/80 cursor-pointer'
                                    : 'bg-slate-950/50 border-slate-800 opacity-45 cursor-not-allowed'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-1">
                                <span
                                  className={`text-[9.5px] font-bold truncate ${isQol ? 'text-sky-200' : 'text-purple-200'}`}
                                >
                                  {upg.name}
                                </span>
                                <span className="text-[8.5px] font-mono text-slate-400 shrink-0">
                                  Lv.{curLv}/{upg.maxLv}
                                </span>
                              </div>
                              <div className="text-[8px] text-slate-300 my-0.5">{upg.short}</div>
                              <div
                                className={`text-[8.5px] font-mono font-bold ${isQol ? 'text-sky-300' : 'text-purple-300'}`}
                              >
                                {isMax
                                  ? '✅ 解放済み'
                                  : reqMissing
                                    ? '🔒 先に1.5x倍速思考を購入'
                                    : calc.count > 1
                                      ? `+${calc.count}Lv (💎 ${formatNum(calc.totalCost)})`
                                      : `💎 ${formatNum(singleCost)}`}
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* サブタブ②：上位転生（8x速度解放＆宇宙エンドコンテンツ試練シークレット表示！） */}
                  {leapSubTab === 'ascension' && canUnlockAscension && (
                    <div className="space-y-1.5">
                      <div className="bg-amber-950/30 border border-amber-500 p-1.5 space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <div>
                            <div className="font-bold text-amber-200 flex items-center gap-1">
                              <Crown size={11} />
                              {ascCount === 0
                                ? '第2段階転生「輪廻超越」'
                                : ascCount === 1
                                  ? '第3段階転生「星辰輪廻」'
                                  : ascCount === 2
                                    ? '第4段階転生「創世神転生」'
                                    : '第5段階転生「宇宙フットボール評議会」'}
                              （超越の聖杯: 🏆{formatNum(gameState.ascensionPoints || 0)}）
                            </div>
                            <div className="text-[8px] text-amber-300/80">
                              条件: 結晶強化合計Lv.{ascReqCrystalLv}以上(現在{legLvSum}) ＆{' '}
                              {CATEGORIES[ascReqCatId].name}到達 ＆ 縛り{ascReqChallenges}個制覇(現在
                              {clearedChallenges})
                              {ascCount === 1 && ` ＆ 宇宙との交信でゼノ・イレブンに勝利(${gameState.cosmicContactWon ? '済' : '未'})`}
                              （転生予定: 🏆+
                              {formatNum(ascensionGainPreview)}）
                            </div>
                            {/* v0.8: 何を持っていけるかを先に見せる（前世記憶のサルベージ） */}
                            <div className="text-[8px] text-slate-400">
                              持ち越し: 結晶強化・ブレイクスルー {Math.round(salvageRateOf(gameState.ascensionUpgrades) * 100)}%
                              {ascCount >= 1
                                ? `／習慣熟練・相場の記憶も ${Math.round(salvageRateOf(gameState.ascensionUpgrades) * 100)}%`
                                : '／習慣熟練・相場の記憶はそのまま'}
                              （聖杯「前世記憶のサルベージ」で増やせる）
                            </div>
                          </div>

                          {!confirmAscend ? (
                            <button
                              onClick={() => setConfirmAscend(true)}
                              disabled={!canAscendNow}
                              className="px-2 py-1 bg-amber-600 hover:bg-amber-500 disabled:opacity-40 text-slate-950 font-extrabold text-[9.5px] cursor-pointer shrink-0"
                            >
                              {canAscendNow ? `高次元転生 (+🏆${formatNum(ascensionGainPreview)})` : '条件未達'}
                            </button>
                          ) : (
                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                onClick={() => openCreatorModal('ascend')}
                                className="px-2 py-1 bg-rose-600 hover:bg-rose-500 text-white font-bold text-[9.5px] cursor-pointer"
                              >
                                聖杯獲得・転生確定
                              </button>
                              <button
                                onClick={() => setConfirmAscend(false)}
                                className="px-1.5 py-1 bg-slate-800 text-slate-300 text-[9.5px] cursor-pointer"
                              >
                                取消
                              </button>
                            </div>
                          )}
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-1">
                        {visibleAscensionUpgrades
                          .filter((u) => !hideCompleted || (gameState.ascensionUpgrades?.[u.id] || 0) < u.maxLv)
                          .map((upg) => {
                            const curLv = gameState.ascensionUpgrades?.[upg.id] || 0;
                            const isMax = upg.maxLv && curLv >= upg.maxLv;
                            const calc = calcBulkSingleResource(
                              curLv,
                              upg.maxLv,
                              buyAmount,
                              gameState.ascensionPoints || 0,
                              upg.baseCost,
                              upg.growth
                            );
                            const singleCost = Math.floor(upg.baseCost * Math.pow(upg.growth, curLv));
                            const canAfford = !isMax && calc.count > 0;

                            return (
                              <button
                                key={upg.id}
                                onMouseEnter={() => setInspectorText(`🏆 ${upg.name}：${upg.desc}`)}
                                onClick={() => buyAscensionUpgrade(upg)}
                                disabled={!canAfford}
                                className={`p-1 border text-left ${
                                  isMax
                                    ? 'bg-slate-900/60 border-amber-700/50 opacity-75'
                                    : canAfford
                                      ? 'bg-slate-950 hover:bg-slate-800 border-amber-600/80 cursor-pointer'
                                      : 'bg-slate-950/50 border-slate-800 opacity-45 cursor-not-allowed'
                                }`}
                              >
                                <div className="flex items-center justify-between">
                                  <span className="text-[9.5px] font-bold text-amber-200">{upg.name}</span>
                                  <span className="text-[8.5px] font-mono text-slate-400">
                                    Lv.{curLv}/{upg.maxLv}
                                  </span>
                                </div>
                                <div className="text-[8px] text-slate-300">{upg.short}</div>
                                <div className="text-[8.5px] font-mono font-bold text-amber-300">
                                  {isMax
                                    ? '✅ 解放済み'
                                    : calc.count > 1
                                      ? `+${calc.count}Lv (🏆 ${formatNum(calc.totalCost)})`
                                      : `🏆 ${formatNum(singleCost)}`}
                                </div>
                              </button>
                            );
                          })}
                      </div>

                      <div className="space-y-1 pt-1 border-t border-amber-800/50">
                        <div className="text-[9px] font-bold text-amber-200">
                          🔥 神域・宇宙エンドコンテンツ試練（達成したもののみ正体が明かされる）
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-1">
                          {ENDGAME_TRIALS_DEF.map((tr, idx) => {
                            const done = gameState.completedTrials?.includes(tr.id);
                            return (
                              <div
                                key={tr.id}
                                className={`p-1 border text-[8px] ${
                                  done
                                    ? 'bg-emerald-950/40 border-emerald-500 text-emerald-200'
                                    : 'bg-slate-950/70 border-slate-800 text-slate-500'
                                }`}
                              >
                                <div className="font-bold">
                                  {done ? `✅ ${tr.name}` : `🔒 シークレット試練 #${idx + 1}（未達成）`}
                                </div>
                                <div>
                                  {done
                                    ? `${tr.desc}（${tr.rewardText}）`
                                    : '極限のキャリアを歩むことで封印された試練が達成される…'}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    </div>
                  )}

                  {/* サブタブ③：縛り輪廻チャレンジ */}
                  {leapSubTab === 'challenges' && canUnlockAscension && (
                    <div className="space-y-1.5">
                      <div className="flex flex-wrap items-center justify-between gap-1 bg-rose-950/25 border border-rose-800/70 p-1.5">
                        <span className="text-[9px] font-bold text-rose-300">
                          ⚔️ 縛りチャレンジ（終了・棄権後は挑戦前の全資産へ完全復元！）
                        </span>
                        {gameState.activeChallenge && (
                          <button
                            onClick={abandonChallengeRun}
                            className="px-2 py-0.5 bg-slate-800 hover:bg-slate-700 border border-rose-500 text-rose-200 font-bold text-[8.5px] cursor-pointer"
                          >
                            🔄 挑戦終了＆元資産へ完全復元
                          </button>
                        )}
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-1">
                        {CHALLENGES_DEF.filter(
                          (ch) => !hideCompleted || clearedChLvOf(gameState, ch.id) < CHALLENGE_MAX_LV
                        ).map(
                          (ch) => {
                            // 段階制（v0.8）。制覇した次のLvに挑める
                            const clearedLv = clearedChLvOf(gameState, ch.id);
                            const done = clearedLv > 0;
                            const active = gameState.activeChallenge === ch.id;
                            const nextLv = Math.min(CHALLENGE_MAX_LV, clearedLv + 1);
                            const lvExp = challengeLvExp(nextLv);
                            const fmtPen = (v) => formatNum(Math.pow(v ?? 1, lvExp), 3);
                            return (
                              <div
                                key={ch.id}
                                className={`p-1.5 border flex flex-col justify-between ${
                                  done
                                    ? 'bg-emerald-950/30 border-emerald-500 text-emerald-100'
                                    : active
                                      ? 'bg-rose-950/50 border-rose-400 text-rose-100'
                                      : 'bg-slate-950 border-slate-800 text-slate-300'
                                }`}
                              >
                                <div>
                                  <div className="flex items-center justify-between font-bold text-[9.5px]">
                                    <span>
                                      {ch.code}: {ch.name}
                                    </span>
                                    <span className="font-mono text-[8px]">
                                      {active
                                        ? `🔥 Lv.${gameState.activeChallengeLv || 1} 挑戦中`
                                        : done
                                          ? `✅ Lv.${clearedLv} 制覇`
                                          : '未制覇'}
                                    </span>
                                  </div>
                                  <div className="text-[8px] text-rose-300 mt-0.5">{ch.ruleText}</div>
                                  <div className="text-[8px] text-slate-400">{ch.goalText}</div>
                                  <div className="text-[8px] text-amber-300 mt-0.5">{ch.rewardText}</div>
                                  {!active && clearedLv < CHALLENGE_MAX_LV && (
                                    <div className="text-[8px] text-slate-500 mt-0.5 tabular-nums">
                                      Lv.{nextLv} の減衰：成長×{fmtPen(ch.penalties?.growth)} ／ 上限×
                                      {fmtPen(ch.penalties?.cap)} ／ 戦力×{fmtPen(ch.penalties?.power)}
                                      {nextLv >= 2 ? '（2段目以降の制覇1つごとに 成長+2%・戦力+1.5%）' : ''}
                                    </div>
                                  )}
                                </div>
                                {!active && clearedLv < CHALLENGE_MAX_LV && (
                                  <button
                                    onClick={() => startChallengeRun(ch, nextLv)}
                                    disabled={Boolean(gameState.activeChallenge)}
                                    className="mt-1 py-0.5 bg-rose-800 hover:bg-rose-700 disabled:opacity-40 text-white font-bold text-[8.5px] cursor-pointer"
                                  >
                                    Lv.{nextLv} で輪廻スタート（資産保護付）
                                  </button>
                                )}
                              </div>
                            );
                          }
                        )}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* ===== TAB 6: 殿堂 ＆ マルチエンディング図鑑 ===== */}
              {bottomTab === 'hall' && (
                <div className="space-y-1.5">
                  {/* 精神年齢（v0.8）。オーナー「何年間タイムリープしてるか。タイムリープ総計回数も欲しい」 */}
                  <div
                    className="bg-slate-950 border border-indigo-900/70 px-2 py-1 text-[10px] text-slate-300 flex items-center justify-between gap-2 flex-wrap"
                    title={
                      gameState.totalMentalAgeMonths == null || gameState.mentalAgeEstimated
                        ? 'v0.7.2 以前の人生は記録が無いため、1周あたり30年として推定した値を含む'
                        : '5歳の春から生きた年月の合計'
                    }
                  >
                    <span>
                      🧠 精神年齢{' '}
                      <strong className="text-indigo-200 text-[12px] font-mono tabular-nums">
                        {formatNum(mentalAgeYearsOf(gameState))}歳
                      </strong>
                      {(gameState.totalMentalAgeMonths == null || gameState.mentalAgeEstimated) && (
                        <span className="text-[8.5px] text-slate-500">（推定を含む）</span>
                      )}
                    </span>
                    <span className="text-slate-400 font-mono tabular-nums">
                      肉体 {gameState.age}歳 / タイムリープ総計 {formatNum(timeLeapsOf(gameState))}回
                    </span>
                  </div>
                  <div className="bg-slate-950 border border-slate-800 px-2 py-1 text-[9.5px] text-slate-300 flex items-center justify-between gap-2">
                    <span>
                      🏠 地元 <strong className="text-slate-100">{hometownLabel(gameState.hometown)}</strong>
                    </span>
                    <span className="text-slate-400 truncate">地元クラブ「{homeClubNameOf(gameState)}」</span>
                  </div>
                  {/* ===== 倍率の内訳（v0.6）。数字がどこから来ているかを開示する ===== */}
                  {(() => {
                    const fx = (x) => (x >= 100 ? formatNum(x, 0) : Number(x || 0).toFixed(3));
                    const Row = ({ label, value, strong }) => (
                      <div
                        className={`flex items-center justify-between gap-2 ${
                          strong ? 'text-white font-bold border-t border-slate-800 pt-0.5' : 'text-slate-300'
                        }`}
                      >
                        <span className="truncate">{label}</span>
                        <span className="font-mono tabular-nums shrink-0">{value}</span>
                      </div>
                    );
                    const b = gameState.lastPowerBreakdown;
                    return (
                      <div className="bg-slate-950 border border-sky-900/70 p-2 space-y-1.5 text-[9.5px]">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-bold text-[11px] text-sky-300">📊 倍率の内訳</span>
                          <span className="text-[8.5px] text-slate-500">表示だけ。計算には触れない</span>
                        </div>
                        <div className="grid grid-cols-1 lg:grid-cols-2 gap-1.5">
                          <div className="border border-slate-800 p-1.5 space-y-0.5">
                            <div className="font-bold text-slate-200">
                              試合の戦力{b ? `（直近 ${b.stamp}）` : ''}
                            </div>
                            {!b ? (
                              <div className="text-slate-500">まだ試合をしていない。</div>
                            ) : (
                              <>
                                <Row label="倍率の素の積（遺伝子・道具・絆など）" value={`×${fx(b.raw)}`} />
                                <Row label="ソフトキャップ後" value={`×${fx(b.softcapped)}`} />
                                <Row label="結晶の蓄え" value={`×${fx(b.hoard)}`} />
                                <Row label="特化ボーナス" value={`×${fx(b.spec)}`} />
                                <Row label="縛りの減衰" value={`×${fx(b.chPenalty)}`} />
                                <Row label="＝ 全体倍率" value={`×${fx(b.global)}`} strong />
                                <Row label="15歳未満の頭の差" value={`×${fx(b.youthBrainEdge)}`} />
                                <Row label="格上相手のボーナス" value={`×${fx(b.underdogBoost)}`} />
                                <Row label="自分の出力（周回係数の前）" value={formatNum(b.rawMyPower, 1)} />
                                <Row label="周回係数（1〜29周目）" value={`×${fx(b.earlyGenScale)}`} />
                                <Row label="＝ 自分の戦力" value={formatNum(b.myTeamPower, 1)} strong />
                                <Row label="相手：カテゴリの基準値" value={formatNum(b.catOpp, 1)} />
                                <Row label={`相手：こちらの出力×${b.oppChase}`} value={formatNum(b.chaseOpp, 1)} />
                                <Row label="相手：総合力×0.5×周回係数" value={formatNum(b.ratingOpp, 1)} />
                                <Row
                                  label={`相手：連勝補正${b.isCupMatch ? '・カップ戦×1.15' : ''}`}
                                  value={`×${fx(b.streakOppScale)}`}
                                />
                                <Row label="＝ 相手の戦力（上3つの最大×補正）" value={formatNum(b.oppPower, 1)} strong />
                                <Row label="戦力比" value={fx(b.ratio)} strong />
                                <Row
                                  label="期待得点（自分 − 相手）"
                                  value={`${Number(b.myXg).toFixed(2)} − ${Number(b.oppXg).toFixed(2)}`}
                                />
                              </>
                            )}
                          </div>
                          <div className="border border-slate-800 p-1.5 space-y-1">
                            <div className="font-bold text-slate-200">練習1回の成長（いま）</div>
                            {DRILLS_DEF.filter((d) => gameState.unlocks[d.id]).map((d) => {
                              const { estDelta, breakdown: x } = getDrillEffectiveStats(gameState, d);
                              return (
                                <div key={d.id} className="border-t border-slate-800/80 pt-0.5">
                                  <div className="flex items-center justify-between gap-2">
                                    <span className="text-slate-200 font-bold">{d.cat}</span>
                                    <span className="font-mono text-emerald-300">
                                      +{estDelta >= 1 ? formatNum(estDelta, 1) : estDelta.toFixed(4)}
                                    </span>
                                  </div>
                                  <div className="font-mono text-[8.5px] text-slate-400 leading-snug">
                                    素×{fx(x.raw)}（うち年齢×{fx(x.stageMult)}）→ ソフトキャップ後×{fx(x.softcapped)}
                                    ・結晶×{fx(x.hoard)}・縛り×{fx(x.chPenalty)}・系統×{fx(x.specMult)}
                                    ・習慣×{fx(x.masteryBonus)}
                                    {x.firstGenScale !== 1 ? `・1周目×${fx(x.firstGenScale)}` : ''}
                                    {x.reps !== 1 ? `・回数×${x.reps}` : ''}
                                    {x.overRatio !== 1 ? `・器超過×${x.overRatio.toExponential(1)}` : ''}
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      </div>
                    );
                  })()}

                  {/* ===== トロフィー一覧 ===== */}
                  <div className="bg-gradient-to-r from-amber-950/40 to-slate-950 border border-amber-700/60 p-2 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-[11px] text-amber-200">🏆 トロフィー</span>
                      <span className="font-mono text-[10px] text-amber-300">
                        {trophyDone} / {trophyTotal}（{trophyPct}%）
                      </span>
                    </div>
                    <div className="w-full h-1.5 bg-slate-900 overflow-hidden">
                      <div className="h-full bg-amber-400" style={{ width: `${trophyPct}%` }} />
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-1">
                      {trophySections.map((sec) => {
                        const full = sec.done >= sec.total && sec.total > 0;
                        return (
                          <div
                            key={sec.key}
                            title={sec.items
                              .map((it) => `${it.got ? '✅' : '・'} ${it.name}`)
                              .join('\n')}
                            className={`p-1.5 border text-[9px] ${
                              full
                                ? 'bg-amber-950/40 border-amber-500 text-amber-100'
                                : 'bg-slate-950 border-slate-800 text-slate-300'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-1">
                              <span className="truncate">
                                {sec.icon} {sec.label}
                              </span>
                              {full && <span className="text-[8px] shrink-0">👑</span>}
                            </div>
                            <div className="font-mono text-[11px] font-bold mt-0.5">
                              {sec.done}
                              <span className="text-[8.5px] font-normal text-slate-400">/{sec.total}</span>
                            </div>
                            <div className="w-full h-0.5 bg-slate-900 mt-1 overflow-hidden">
                              <div
                                className={full ? 'h-full bg-amber-400' : 'h-full bg-sky-500'}
                                style={{ width: `${sec.total ? (sec.done / sec.total) * 100 : 0}%` }}
                              />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                    <div className="text-[8.5px] text-slate-500">
                      各カードにカーソルを合わせると、何を取って何が残っているかが出る。
                    </div>
                  </div>

                  {/* 称号（v0.7.1・Gemini 第5回答 §3-3）。手に入れたものから1つ選んで付ける */}
                  {(() => {
                    const earned = earnedTitleIds(gameState);
                    const current = equippedTitle(gameState);
                    return (
                      <div className="space-y-1">
                        <div className="text-[9px] font-bold text-slate-200">
                          🏷 称号（{earned.length}/{TITLES.length}）　いま：{current?.name}
                        </div>
                        <div className="text-[8.5px] text-slate-500">
                          何かを成し遂げると手に入る。押すと付け替える。次の人生でも同じ称号のまま。
                        </div>
                        <div className="flex flex-wrap gap-1">
                          {TITLES.map((ttl) => {
                            const got = earned.includes(ttl.id);
                            const on = current?.id === ttl.id;
                            return (
                              <button
                                key={ttl.id}
                                disabled={!got}
                                onClick={() => setGameState((prev) => ({ ...prev, equippedTitle: ttl.id }))}
                                title={got ? `条件：${ttl.how}` : ttl.hidden ? '条件不明' : `条件：${ttl.how}`}
                                className={`px-1.5 py-0.5 border text-[9px] ${
                                  on
                                    ? 'bg-amber-800 border-amber-400 text-white font-bold'
                                    : got
                                      ? 'bg-slate-900 border-slate-600 text-slate-200 hover:bg-slate-800 cursor-pointer'
                                      : 'bg-slate-950 border-slate-800 text-slate-600 cursor-not-allowed'
                                }`}
                              >
                                {got ? ttl.name : ttl.hidden ? '？？？' : `？？？（${ttl.how}）`}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })()}

                  <div className="space-y-1">
                    <div className="text-[9px] font-bold text-amber-300">
                      📖 キャリア・マルチエンディング図鑑 ({gameState.unlockedEndings?.length || 0}/{ENDINGS_DEF.length})
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-1">
                      {ENDINGS_DEF.map((ed) => {
                        const unlocked = gameState.unlockedEndings?.includes(ed.id);
                        const hintOpen = endingHintOpen(ed, gameState);
                        return (
                          <div
                            key={ed.id}
                            className={`p-1.5 border ${
                              unlocked
                                ? 'bg-amber-950/35 border-amber-500 text-amber-100'
                                : 'bg-slate-950/60 border-slate-800 text-slate-500'
                            }`}
                          >
                            <div className="flex items-center justify-between font-bold text-[9px]">
                              <span>
                                {ed.code}: {unlocked ? ed.name : '？？？'}
                              </span>
                              <span className="font-mono text-[8px]">{unlocked ? '★達成' : '未達成'}</span>
                            </div>
                            {hintOpen ? (
                              <>
                                <div className="text-[8px] mt-0.5">{ed.desc}</div>
                                <div className="text-[8px] text-emerald-300 mt-0.5">{ed.rewardText}</div>
                              </>
                            ) : (
                              <div className="text-[8px] mt-0.5">
                                条件不明。
                                {ed.hintGen === Infinity ? '上位転生を経ると' : `第${ed.hintGen}周目から`}手がかりが見える
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  <div className="space-y-1 pt-1 border-t border-slate-800">
                    <div className="text-[9px] font-bold text-slate-300">🏆 歴代タイムリープ記録（殿堂）</div>
                    {!gameState.hallOfFame || gameState.hallOfFame.length === 0 ? (
                      <div className="bg-slate-950 border border-slate-800 p-2 text-slate-400">
                        まだタイムリープの記録はありません。
                      </div>
                    ) : (
                      <div className="space-y-1">
                        {gameState.hallOfFame.map((h, idx) => (
                          <div
                            key={idx}
                            className="bg-slate-950 border border-slate-800 px-2 py-1 flex items-center justify-between text-[9px] font-mono tabular-nums"
                          >
                            <span className="text-amber-300 font-bold">
                              周回.{h.gen} {h.name} [{h.pos}/{h.height}cm]
                            </span>
                            <span className="text-slate-300">{h.cat}</span>
                            <span className="text-sky-300">ピーク総合{formatNum(h.rating, 1)}</span>
                            <span className="text-purple-300">
                              {h.crystals > 0 ? `+💎${formatNum(h.crystals)}` : '上位転生'}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          </section>
        </main>

      </div>
      {tutorialStep && (
        <TutorialPopup
          step={tutorialStep}
          total={FIRST_LIFE_TUTORIAL.length}
          onNext={() => completeTutorialStep(tutorialStep.id)}
          onSkip={skipTutorial}
        />
      )}

      {/* ================= スマホ：ボトムナビ（v1.0・Gemini 第9回答 §4-1） ================= */}
      <nav
        aria-label="画面の切り替え"
        className="md:hidden shrink-0 flex bg-slate-900 border-t border-slate-700 pb-[env(safe-area-inset-bottom)]"
      >
        {mobileNavDefs.map((tab) => (
          <button
            key={tab.id}
            onClick={() => selectMobileNav(tab.id)}
            aria-current={activeMobileNav === tab.id ? 'page' : undefined}
            className={`flex-1 min-w-0 h-12 flex flex-col items-center justify-center gap-0.5 cursor-pointer border-t-2 ${
              activeMobileNav === tab.id
                ? 'border-amber-400 bg-slate-800 text-amber-300'
                : 'border-transparent text-slate-400'
            }`}
          >
            <span className="text-[15px] leading-none">{tab.icon}</span>
            <span className="text-[9px] font-bold leading-none whitespace-nowrap">{tab.label}</span>
          </button>
        ))}
      </nav>

{/* ================= 画面右下フローティング通知（左下の結晶表示を塞がない配置！）。スマホではティッカーに重ねる ================= */}
{toasts.length > 0 && (
        <div className="max-md:hidden fixed bottom-2 right-2 z-40 flex flex-col gap-1 pointer-events-none max-w-xs">
          {toasts.map((t) => (
            <div
              key={t.id}
              className="bg-slate-900/95 border border-amber-500/80 px-2.5 py-1 shadow-lg text-[9px]"
            >
              <div className="font-bold text-amber-300">{t.title}</div>
              <div className="text-slate-200">{t.desc}</div>
            </div>
          ))}
        </div>
      )}

      {/* ================= モーダル⓪：初回＆アップデート時チュートリアル確認モーダル ================= */}
      {/* ================= モーダル：周回で新しく解放された機能 ================= */}
      {unlockModalItems.length > 0 && !creatorModal.open && (
        <div className="fixed inset-0 z-50 bg-black/85 flex items-center justify-center p-2">
          <div className="bg-slate-900 border border-sky-500 max-w-lg w-full p-3.5 space-y-3 text-xs max-h-[85vh] overflow-y-auto">
            <div className="border-b border-slate-800 pb-1.5">
              <div className="font-bold text-sm text-sky-300">
                🔓 第{gameState.totalGenerations || gameState.generation}周目・新しくできるようになったこと
              </div>
              <div className="text-[10px] text-slate-400">
                前の人生で得た知識が、ようやく形になった
              </div>
            </div>

            {unlockModalItems.map((u) => (
              <div key={u.id} className="space-y-1.5">
                <div className="font-bold text-[13px] text-sky-200">
                  {u.icon} {u.name}
                </div>
                <div className="text-[10px] text-emerald-300">{u.summary}</div>
                <div className="text-[11px] text-slate-200 leading-relaxed whitespace-pre-line bg-slate-950/70 border border-slate-800 p-2">
                  {u.flavor}
                </div>
                {/* 使い方。オーナー「新要素は出てくるたびに細かく説明をしてあげて」（2026-12-04） */}
                {u.howTo?.length > 0 && (
                  <div className="text-[10.5px] text-slate-300 bg-sky-950/30 border border-sky-900/70 p-2 space-y-0.5">
                    <div className="font-bold text-sky-300">使い方</div>
                    <ul className="list-disc pl-4 space-y-0.5 leading-relaxed">
                      {u.howTo.map((line) => (
                        <li key={line}>{line}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            ))}

            <button
              onClick={() => setGameState((prev) => ({ ...prev, pendingUnlocks: null }))}
              className="w-full py-2 bg-sky-700 hover:bg-sky-600 border border-sky-300 text-white font-bold text-xs cursor-pointer"
            >
              わかった
            </button>
          </div>
        </div>
      )}

      {/* 引退したが、まだタイムリープしていないとき。
          モーダルを閉じて最後の状態を眺められるように、ここに大きく出す */}
      {gameState.isRetired && !truckEventModal && !creatorModal.open && (
        <div className="fixed bottom-0 left-0 right-0 z-40 p-2 bg-gradient-to-t from-slate-950 via-slate-950/95 to-transparent">
          <div className="max-w-md mx-auto space-y-1.5">
            <button
              onClick={() => handleProceedFromTruckModal()}
              className="w-full py-3 bg-purple-700 hover:bg-purple-600 border-2 border-purple-300 text-white font-extrabold text-sm cursor-pointer"
            >
              5歳の春へタイムリープする（継承結晶 💎+{formatNum(legacyGain)}）
            </button>
            {canAscendNow && (
              <button
                onClick={() => handleProceedFromTruckModal('ascend')}
                className="w-full py-2 bg-amber-600 hover:bg-amber-500 border border-amber-300 text-slate-950 font-extrabold text-xs cursor-pointer"
              >
                👑 高次元転生する（超越の聖杯 🏆+{formatNum(ascensionGainPreview)}）
              </button>
            )}
            <button
              onClick={() => setTruckEventModal(gameState.pendingModal?.modal || null)}
              className="w-full py-1.5 bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-300 text-[10px] cursor-pointer"
            >
              この人生の成績をもう一度見る
            </button>
          </div>
        </div>
      )}

      {/* ================= モーダル: エンディング／上位転生の本文 ================= */}
      {gameState.pendingEnding && !creatorModal.open && (
        <div
          className="fixed inset-0 z-50 bg-black/90 flex items-center justify-center p-2"
          onClick={() => setGameState((prev) => ({ ...prev, pendingEnding: null }))}
        >
          <div
            className="bg-slate-900 border border-amber-400 max-w-md w-full p-3.5 space-y-2.5 text-xs max-h-[88vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="border-b border-slate-800 pb-1.5">
              <div className="font-bold text-sm text-amber-300">
                {gameState.pendingEnding.code} {gameState.pendingEnding.name}
              </div>
              {gameState.pendingEnding.sub && (
                <div className="text-[10px] text-slate-400">{gameState.pendingEnding.sub}</div>
              )}
            </div>
            <div className="text-[11px] text-slate-200 leading-relaxed whitespace-pre-line bg-slate-950/70 border border-slate-800 p-2.5">
              {gameState.pendingEnding.text}
            </div>
            {gameState.pendingEnding.reward && (
              <div className="text-[10px] text-emerald-300">{gameState.pendingEnding.reward}</div>
            )}
            {gameState.pendingEnding.offerLeap && canEndLifeNow && (
              <button
                onClick={() => {
                  setGameState((prev) => ({ ...prev, pendingEnding: null }));
                  requestEndLife();
                }}
                className="w-full py-2 bg-purple-700 hover:bg-purple-600 border border-purple-300 text-white font-bold text-xs cursor-pointer"
              >
                ここでタイムリープする
              </button>
            )}
            <button
              onClick={() => setGameState((prev) => ({ ...prev, pendingEnding: null }))}
              className="w-full py-2 bg-amber-700 hover:bg-amber-600 border border-amber-300 text-white font-bold text-xs cursor-pointer"
            >
              {gameState.pendingEnding.offerLeap ? 'このまま続ける' : '読み終えた'}
            </button>
          </div>
        </div>
      )}

      {tutorialModalOpen && !creatorModal.open && (
        <div className="fixed inset-0 z-50 bg-black/85 flex items-center justify-center p-2">
          <div className="bg-slate-900 border border-amber-400 max-w-md w-full p-3.5 space-y-2.5 text-xs">
            <div className="flex items-center justify-between border-b border-slate-800 pb-1.5">
              <span className="font-bold text-sm text-amber-300">
                ⚽ Football Chronicle v0.8 — 地元と、並行世界の記憶
              </span>
              <span className="text-[9px] font-mono px-1.5 py-0.5 bg-cyan-950 border border-cyan-500 text-cyan-200">
                GUIDE
              </span>
            </div>

            <div className="space-y-2 text-[10.5px] text-slate-200 leading-relaxed">
              <div className="bg-slate-950 border border-slate-800 p-2 space-y-1">
                <div className="font-bold text-sky-300">① 試合は大会日程どおり</div>
                <p>
                  リーグ戦は2月から12月まで、カテゴリに応じて年12〜38試合。月に3〜6試合あります。
                  天皇杯などのカップ戦は勝ち上がった分だけ続きます。18・22・26…歳の年はW杯があり、
                  プロで代表級の力があれば日本代表として出場します。
                </p>
              </div>

              <div className="bg-slate-950 border border-slate-800 p-2 space-y-1">
                <div className="font-bold text-emerald-300">② 居場所は勝点で決まる</div>
                <p>
                  社会人リーグから上は、1月にその年の勝点で昇格・残留・降格が決まります。
                  お金の柱は年俸で、昨季の勝点とチーム内の序列で毎年決め直します。勝利給は1勝で年俸の1%ほど、負けた試合は0です。
                  学生のうちは試合の結果に関係なく、毎月のお小遣い（大学は仕送り）が入ります。
                  チームの平均に届かないうちはベンチで、出番が減り、年俸も下がります。
                  社会人リーグで2年続けて降格ラインを割ると、契約の話が来なくなります。
                </p>
              </div>

              <div className="bg-slate-950 border border-slate-800 p-2 space-y-1">
                <div className="font-bold text-amber-300">③ 1周ごとに、できることが1つずつ増える</div>
                <p>
                  1周目は練習3つと試合だけ。練習AUTOと道具は2周目、確信は3周目、⚙方針・自動化は12周目から。
                  増えたときは、その周の始めに知らせます。上位転生を経ていれば全部開いています。
                  すでに買った道具や強化は、周回が足りなくてもそのまま使えます。
                </p>
              </div>

              <div className="bg-slate-950 border border-violet-900/70 p-2 space-y-1">
                <div className="font-bold text-violet-300">④ v0.8 で増えたもの</div>
                <p>
                  生まれる町（47都道府県）を選べます。体格と地元は、一度決めると次の人生でも同じです（結晶強化で変えられます）。
                  前の世界の記憶が、進路・初めての移籍・結婚・引退の場面で語られます。
                  縛りチャレンジは16種になり、それぞれ Lv.10 まで段階があります。
                  上位転生で手放す前世の資産は、聖杯「前世記憶のサルベージ」で持っていける割合を増やせます。
                  第2段階でトロフィーを75%集めると「宇宙との交信技術」が開きます。
                </p>
              </div>

              <p className="text-[9.5px] text-slate-400">
                2倍速以上では、試合のログをその月のまとめ1行にしています。
              </p>
            </div>

            <button
              type="button"
              onClick={closeTutorialModal}
              className="w-full py-2 bg-amber-500 hover:bg-amber-400 text-slate-950 font-extrabold text-xs cursor-pointer"
            >
              閉じてプレイを続ける（次回以降は自動非表示）
            </button>
          </div>
        </div>
      )}

      {/* ================= モーダル①：選手クリエイト（新規・通常転生・上位転生共通） ================= */}
      {creatorModal.open && (
        <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-2">
          <div className="bg-slate-900 border border-slate-700 max-w-md w-full p-3 space-y-2.5 text-xs">
            <div className="font-bold text-sm text-amber-300">
              {creatorModal.mode === 'new'
                ? '⚽ Football Chronicle — 選手プロフィール設定'
                : creatorModal.mode === 'ascend'
                  ? `👑 上位転生発動！（超越の聖杯 🏆+${creatorModal.ascensionAwarded || 0} 獲得 / 第${(gameState.totalGenerations || gameState.generation) + 1}周目）`
                  : `⏳ 第${(gameState.totalGenerations || gameState.generation) + 1}周目 — 新たなる輪廻の始まり`}
            </div>

            {creatorModal.mode === 'new' && (
              <div className="bg-indigo-950/50 border border-indigo-700 p-2 text-[10px] text-indigo-100 leading-snug">
                5歳から始まるサッカー育成放置RPG！練習と試合を重ねて成長し、才能の限界を迎えたら<strong>タイムリープ（転生）</strong>で頭の中の知識と遺伝子を宿したまま5歳の春へ戻り、世界の頂点を目指そう！
              </div>
            )}

            {creatorModal.mode === 'ascend' && (
              <div className="bg-amber-950/50 border border-amber-500 p-2 text-[10px] text-amber-100 leading-snug">
                上位転生により<strong>超越の聖杯 🏆+{creatorModal.ascensionAwarded || 0}</strong> を獲得しました！今世のポジションと体格を選択して、新たな次元へ旅立とう！
              </div>
            )}

            {creatorModal.selectedChallenge && (
              <div className="bg-rose-950/60 border border-rose-500 p-2 text-[10px] text-rose-100">
                🔥 縛りチャレンジ有効:{' '}
                <strong>{CHALLENGES_DEF.find((c) => c.id === creatorModal.selectedChallenge)?.name}</strong>
                （終了後は元の資産へ完全復元されます）
              </div>
            )}

            {creatorModal.mode === 'new' ? (
              <div className="space-y-1">
                <label className="text-[10px] text-slate-400 block">選手名</label>
                <input
                  type="text"
                  maxLength={14}
                  value={creatorModal.playerName}
                  onChange={(e) => setCreatorModal((prev) => ({ ...prev, playerName: e.target.value }))}
                  className="w-full bg-slate-950 border border-slate-700 px-2 py-1 text-slate-100 text-xs focus:outline-none focus:border-sky-400"
                />
              </div>
            ) : (
              // タイムリープは同一人物が5歳に戻るだけなので、名前は変わらない。
              // 変えたいときは「システム・セーブ管理」から。
              <div className="bg-slate-950 border border-slate-800 p-1.5 text-[10px] text-slate-400">
                選手名 <strong className="text-slate-100 text-[11px]">{creatorModal.playerName}</strong>
                <span className="ml-1 text-[9px]">（同じ人生をやり直すので変わらない。変更はシステム設定から）</span>
              </div>
            )}

            {/* 地元（v0.7.2）。名前と文章だけに効く。src/data/hometowns.js */}
            {canChooseHometown(creatorModal.mode) ? (
              <div className="space-y-1">
                <label className="text-[10px] text-slate-400 block" htmlFor="creator-hometown">
                  地元（チーム・学校・地元クラブの名前が変わる）
                </label>
                <select
                  id="creator-hometown"
                  value={creatorModal.hometown || ''}
                  onChange={(e) => setCreatorModal((prev) => ({ ...prev, hometown: e.target.value }))}
                  className="w-full bg-slate-950 border border-slate-700 px-2 py-1 text-slate-100 text-xs focus:outline-none focus:border-sky-400"
                >
                  <option value="">決めない（架空の港町・蒼空市）</option>
                  {HOMETOWN_REGIONS.map((region) => (
                    <optgroup key={region} label={region}>
                      {HOMETOWNS.filter((h) => h.region === region).map((h) => (
                        <option key={h.id} value={h.id}>
                          {h.pref}（{h.town}{h.suffix}）
                        </option>
                      ))}
                    </optgroup>
                  ))}
                </select>
                <div className="text-[9px] text-slate-400 leading-snug">
                  {getHometown(creatorModal.hometown)
                    ? `${hometownLabel(creatorModal.hometown)}。${getHometown(creatorModal.hometown).note}`
                    : '海沿いの地方都市。これまでの人生はここで育った。'}
                  {creatorModal.mode !== 'new' && !gameState.hometown && (
                    <span className="text-amber-300">（決めたら、次の人生からも同じ町に生まれる）</span>
                  )}
                </div>
              </div>
            ) : (
              <div className="bg-slate-950 border border-slate-800 p-1.5 text-[10px] text-slate-400">
                地元 <strong className="text-slate-100 text-[11px]">{hometownLabel(gameState.hometown)}</strong>
                <span className="ml-1 text-[9px]">（何度やり直しても、生まれる町は同じ）</span>
              </div>
            )}

            {!canChooseBody(creatorModal.mode) && (
              <div className="bg-slate-950 border border-slate-800 p-1.5 text-[10px] text-slate-400">
                体格 <strong className="text-slate-100 text-[11px]">{BODY_TYPES[gameState.bodyType]?.name || ''}（{BODY_TYPES[gameState.bodyType]?.height}cm）</strong>
                <span className="ml-1 text-[9px]">（生まれ持った骨格は、記憶を持ち越しても変わらない）</span>
              </div>
            )}
            <div className={`space-y-1 ${canChooseBody(creatorModal.mode) ? '' : 'hidden'}`}>
              <label className="text-[10px] text-slate-400 block">体格タイプ（体格ごとに固有ゲノム＆共鳴コンボあり）</label>
              <div className="grid grid-cols-2 gap-1">
                {Object.values(BODY_TYPES).map((b) => (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() => setCreatorModal((prev) => ({ ...prev, bodyType: b.id }))}
                    className={`p-1.5 border text-left cursor-pointer ${
                      creatorModal.bodyType === b.id
                        ? 'bg-sky-900/70 border-sky-400 text-white'
                        : 'bg-slate-950 border-slate-800 text-slate-300'
                    }`}
                  >
                    <div className="font-bold text-[10px]">{b.label}</div>
                    <div className="text-[8.5px] text-slate-400 leading-tight mt-0.5">{b.desc}</div>
                  </button>
                ))}
              </div>
            </div>

            <div className={`space-y-1 ${creatorModal.mode === 'new' ? '' : 'hidden'}`}>
              <label className="text-[10px] text-slate-400 block">
                出場ポジション（キャリア中はいつでも変更できる・50試合出場で特性永続習得）
              </label>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-1">
                {Object.values(POSITIONS).map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setCreatorModal((prev) => ({ ...prev, position: p.id }))}
                    className={`p-1 border text-left cursor-pointer ${
                      creatorModal.position === p.id
                        ? 'bg-emerald-900/70 border-emerald-400 text-white font-bold'
                        : 'bg-slate-950 border-slate-800 text-slate-300'
                    }`}
                  >
                    <div className="text-[9.5px]">{p.id}</div>
                    <div className="text-[8px] text-slate-400 truncate">{(p.label || p.name || '').split(' ')[1] || ''}</div>                  </button>
                ))}
              </div>
            </div>

            <button
              type="button"
              onClick={handleConfirmCreator}
              className="w-full py-2 bg-amber-600 hover:bg-amber-500 text-slate-950 font-extrabold text-xs cursor-pointer"
            >
              {creatorModal.mode === 'new' ? '5歳4月からキャリアを開始する' : '知識とゲノムを宿してキャリアを開始する'}
            </button>
          </div>
        </div>
      )}

      {/* ================= モーダル②：進路選択（12歳・15歳・18歳） ================= */}
      {/* 進路モーダルを閉じて状況を見ているあいだ。時間は止まったまま */}
      {careerChoiceModal && careerModalHidden && (
        <div className="fixed bottom-0 left-0 right-0 z-40 p-2 bg-gradient-to-t from-slate-950 via-slate-950/95 to-transparent">
          <div className="max-w-md mx-auto space-y-1">
            <div className="text-center text-[10px] text-amber-200">⏸ 進路が決まるまで時間は止まっています</div>
            <button
              onClick={() => setCareerModalHidden(false)}
              className="w-full py-3 bg-amber-600 hover:bg-amber-500 border-2 border-amber-300 text-slate-950 font-extrabold text-sm cursor-pointer"
            >
              🧭 進路を決める
            </button>
          </div>
        </div>
      )}

      {careerChoiceModal && !careerModalHidden && (
        <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-2">
          <div className="bg-slate-900 border border-amber-500/80 max-w-lg w-full p-3 space-y-2 text-xs">
            <div className="border-b border-slate-800 pb-1.5 flex items-start justify-between gap-2">
              <div>
                <div data-tutorial="career" className="font-bold text-sm text-amber-300">
                  {careerChoiceModal.heading}
                </div>
                <div className="text-[10px] text-slate-300">{careerChoiceModal.sub}</div>
              </div>
              <button
                onClick={() => setCareerModalHidden(true)}
                title="いったん閉じて能力や成績を確認する（時間は止まったまま）"
                className="text-[10px] text-slate-300 hover:text-white border border-slate-600 px-1.5 py-0.5 shrink-0 cursor-pointer"
              >
                いったん閉じて状況を見る
              </button>
            </div>

            {careerChoiceModal.memory && (
              <div className="text-left text-[10px] leading-relaxed text-indigo-100/90 bg-slate-950 border border-indigo-900/60 p-2 whitespace-pre-line max-h-40 overflow-y-auto">
                {careerChoiceModal.memory}
              </div>
            )}

            <div className="space-y-1.5 max-h-[65vh] overflow-y-auto pt-1">
              {careerChoiceModal.options.map((opt) => (
                <button
                  key={opt.id}
                  disabled={!opt.unlocked}
                  onClick={() => handleSelectCareerPath(opt)}
                  className={`w-full p-2 border text-left block ${
                    opt.unlocked
                      ? 'bg-slate-950 hover:bg-slate-800 border-sky-500/80 cursor-pointer'
                      : 'bg-slate-950/50 border-slate-800 opacity-50 cursor-not-allowed'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="font-bold text-[11px] text-slate-100">{opt.title}</span>
                    <span className="text-[9px] font-mono text-amber-300 shrink-0">{opt.reqText}</span>
                  </div>
                  <div className="text-[9.5px] text-slate-300 mt-0.5">{opt.perkSummary}</div>
                  {renderGenomeTag(opt.genomeId, opt.genomeName)}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ================= モーダル③：世代引退・タイムリープ演出 ================= */}
      {truckEventModal && (
        <div
          className="fixed inset-0 z-50 bg-black/85 flex items-center justify-center p-2"
          onClick={() => setTruckEventModal(null)}
        >
          <div
            className="bg-slate-900 border border-purple-500 max-w-md w-full p-3.5 space-y-2.5 text-xs max-h-[90vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-2">
              <div className="font-bold text-sm text-purple-300">{truckEventModal.heading}</div>
              <button
                onClick={() => setTruckEventModal(null)}
                title="閉じて最後の状態を見る（タイムリープは下のボタンから）"
                className="text-slate-400 hover:text-white text-sm leading-none shrink-0 cursor-pointer"
              >
                ✕
              </button>
            </div>
            <div className="space-y-1.5 text-[11px] text-slate-200 leading-relaxed">
              {truckEventModal.paragraphs.map((p, i) => (
                <p key={i}>{p}</p>
              ))}
            </div>

            {truckEventModal.career && (
              <div className="bg-slate-950 border border-slate-800 p-2 space-y-1.5">
                <div className="text-[10px] font-bold text-slate-300">
                  第{truckEventModal.career.gen}周目の生涯成績
                </div>
                <div className="grid grid-cols-3 gap-1 font-mono text-[10px]">
                  {[
                    ['出場', `${formatNum(truckEventModal.career.matches)}`],
                    ['勝利', `${formatNum(truckEventModal.career.wins)}`],
                    ['ゴール', `${formatNum(truckEventModal.career.goals)}`],
                    ['アシスト', `${formatNum(truckEventModal.career.assists)}`],
                    ['無失点', `${formatNum(truckEventModal.career.cleanSheets)}`],
                    ['MOM', `${formatNum(truckEventModal.career.moms)}`],
                    ['最終所属', truckEventModal.career.club],
                    ['ポジション', truckEventModal.career.pos],
                    ['ピーク総合', formatNum(truckEventModal.career.peak, 1)]
                  ].map(([k, v]) => (
                    <div key={k} className="bg-slate-900/70 border border-slate-800 px-1.5 py-1">
                      <div className="text-[8px] text-slate-500">{k}</div>
                      <div className="text-slate-100 truncate">{v}</div>
                    </div>
                  ))}
                </div>

                {(truckEventModal.seasons || []).length > 0 && (
                  <div className="space-y-1">
                    <button
                      onClick={() => setShowSeasonTable((v) => !v)}
                      className="text-[9.5px] text-sky-300 hover:text-sky-200 cursor-pointer"
                    >
                      {showSeasonTable ? '▼' : '▶'} 年ごとの成績（
                      {truckEventModal.seasons.length}シーズン）
                    </button>
                    {showSeasonTable && (
                      <div className="max-h-44 overflow-y-auto border border-slate-800">
                        <table className="w-full font-mono text-[9px]">
                          <thead className="sticky top-0 bg-slate-900 text-slate-400">
                            <tr>
                              <th className="px-1 py-0.5 text-left">歳</th>
                              <th className="px-1 py-0.5 text-left">所属</th>
                              <th className="px-1 py-0.5 text-right">出場</th>
                              <th className="px-1 py-0.5 text-right">勝</th>
                              <th className="px-1 py-0.5 text-right">G</th>
                              <th className="px-1 py-0.5 text-right">A</th>
                              <th className="px-1 py-0.5 text-right">無</th>
                              <th className="px-1 py-0.5 text-right">勝点</th>
                              <th className="px-1 py-0.5 text-right">年俸</th>
                              <th className="px-1 py-0.5 text-right">総合</th>
                            </tr>
                          </thead>
                          <tbody>
                            {truckEventModal.seasons
                              .slice()
                              .reverse()
                              .map((s, i) => (
                                <tr
                                  key={`${s.age}-${i}`}
                                  className="border-t border-slate-800/70 text-slate-300"
                                >
                                  <td className="px-1 py-0.5">{s.age}</td>
                                  <td className="px-1 py-0.5 truncate max-w-[110px]" title={s.league}>
                                    {s.club}
                                  </td>
                                  <td className="px-1 py-0.5 text-right">{formatNum(s.matches)}</td>
                                  <td className="px-1 py-0.5 text-right text-amber-200">
                                    {formatNum(s.wins)}
                                  </td>
                                  <td className="px-1 py-0.5 text-right text-rose-200">
                                    {formatNum(s.goals)}
                                  </td>
                                  <td className="px-1 py-0.5 text-right text-indigo-200">
                                    {formatNum(s.assists)}
                                  </td>
                                  <td className="px-1 py-0.5 text-right text-emerald-200">
                                    {formatNum(s.cleanSheets)}
                                  </td>
                                  <td className="px-1 py-0.5 text-right">{s.points ?? '-'}</td>
                                  <td
                                    className="px-1 py-0.5 text-right text-amber-200"
                                    title={s.salaryKind || ''}
                                  >
                                    {s.salary != null
                                      ? s.salaryKind === '年俸'
                                        ? formatYen(s.salary)
                                        : `(${formatYen(s.salary)})`
                                      : '-'}
                                  </td>
                                  <td className="px-1 py-0.5 text-right">{formatNum(s.rating, 1)}</td>
                                </tr>
                              ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
            <div className="bg-purple-950/50 border border-purple-700 p-2 text-[10px] text-purple-200 font-mono">
              獲得継承結晶: 💎 +{formatNum(legacyGain)}（次の周回で倍速解放や才能上限を強化しよう！）
            </div>
            {canAscendNow && (
              <button
                onClick={() => handleProceedFromTruckModal('ascend')}
                className="w-full py-2 bg-amber-600 hover:bg-amber-500 border border-amber-300 text-slate-950 font-extrabold text-xs cursor-pointer"
              >
                👑 高次元転生する（超越の聖杯 +{formatNum(ascensionGainPreview)}）
              </button>
            )}
            <button
              onClick={() => handleProceedFromTruckModal()}
              className="w-full py-2 bg-purple-700 hover:bg-purple-600 border border-purple-300 text-white font-bold text-xs cursor-pointer"
            >
              5歳の春へタイムリープする
            </button>
          </div>
        </div>
      )}

      {/* ================= [⚙ 方針・自動化] ドロワー（v0.6） =================
          システム詳細・道具タブ・遺伝子タブに散らばっていた自動化と事前指定をここに集めた。 */}
      {showPolicyDrawer && (
        <div className="fixed inset-0 z-50 bg-black/60 flex justify-end" onClick={() => setShowPolicyDrawer(false)}>
          <div
            className="w-full max-w-sm h-full bg-slate-900 border-l border-sky-700 p-3 space-y-2 text-[10px] text-left overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-800 pb-1">
              <span className="font-bold text-xs text-sky-300">⚙ 方針・自動化</span>
              <button
                onClick={() => setShowPolicyDrawer(false)}
                className="text-slate-400 hover:text-white cursor-pointer"
              >
                ✕
              </button>
            </div>
            <div className="bg-slate-950 border border-slate-800 p-2 space-y-2">
              <label className="flex items-center gap-1.5 text-[10px] text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={gameState.qolToggles?.pauseOnRebirth === true}
                  onChange={(e) =>
                    setGameState((prev) => ({
                      ...prev,
                      qolToggles: { ...prev.qolToggles, pauseOnRebirth: e.target.checked }
                    }))
                  }
                  className="accent-sky-400"
                />
                転生した直後に時間を止める（方針を決めてから再開できる）
              </label>

              <label className="flex items-center gap-1.5 text-[10px] text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={gameState.qolToggles?.autoLeapOnChallengeClear !== false}
                  onChange={(e) =>
                    setGameState((prev) => ({
                      ...prev,
                      qolToggles: { ...prev.qolToggles, autoLeapOnChallengeClear: e.target.checked }
                    }))
                  }
                  className="accent-sky-400"
                />
                縛りの目標に届いたら、その人生を終えて次へ進む
              </label>

              <label className="flex items-center gap-1.5 text-[10px] text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={gameState.qolToggles?.autoSocialRun === true}
                  onChange={(e) =>
                    setGameState((prev) => ({
                      ...prev,
                      qolToggles: { ...prev.qolToggles, autoSocialRun: e.target.checked }
                    }))
                  }
                  className="accent-sky-400"
                />
                交流を自動で消化する（弟子・コーチ・懇親会・巡業。資金と確信を使う）
              </label>

              <label className="flex items-center gap-1.5 text-[10px] text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(gameState.qolToggles?.autoReincarnate)}
                  onChange={(e) =>
                    setGameState((prev) => ({
                      ...prev,
                      qolToggles: { ...prev.qolToggles, autoReincarnate: e.target.checked }
                    }))
                  }
                  className="accent-sky-400"
                />
                引退したら自動でタイムリープする（演出とフレーバーはそのまま出る）
              </label>

              <div className="border-t border-slate-800 pt-1.5 space-y-1.5">
                <div className="text-[9.5px] font-bold text-slate-300">あらかじめ決めておく</div>

                <label className="flex items-center gap-1.5 text-[10px] text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(gameState.qolToggles?.autoCareerPath)}
                    onChange={(e) =>
                      setGameState((prev) => ({
                        ...prev,
                        qolToggles: { ...prev.qolToggles, autoCareerPath: e.target.checked }
                      }))
                    }
                    className="accent-sky-400"
                  />
                  進路を自動で選ぶ（進路選択で止まらなくなる）
                </label>

                {gameState.qolToggles?.autoCareerPath && (
                  <div className="flex gap-1 pl-4">
                    {[
                      { id: 'best', label: '上のカテゴリ優先' },
                      { id: 'genome', label: '未取得ゲノム優先' }
                    ].map((m) => (
                      <button
                        key={m.id}
                        onClick={() =>
                          setGameState((prev) => ({
                            ...prev,
                            qolToggles: { ...prev.qolToggles, autoPathMode: m.id }
                          }))
                        }
                        className={`px-1.5 py-0.5 text-[9px] border cursor-pointer ${
                          (gameState.qolToggles?.autoPathMode || 'best') === m.id
                            ? 'bg-sky-800 border-sky-400 text-white font-bold'
                            : 'bg-slate-900 border-slate-700 text-slate-400'
                        }`}
                      >
                        {m.label}
                      </button>
                    ))}
                  </div>
                )}

                <div className="space-y-1">
                  <label className="text-[9px] text-slate-400 block" htmlFor="setting-partner">
                    恋人（条件を満たしたらこの人に切り替える）
                  </label>
                  <select
                    id="setting-partner"
                    value={gameState.qolToggles?.preferredPartner || ''}
                    onChange={(e) =>
                      setGameState((prev) => ({
                        ...prev,
                        qolToggles: { ...prev.qolToggles, preferredPartner: e.target.value || null }
                      }))
                    }
                    className="w-full bg-slate-900 border border-slate-700 px-2 py-1 text-slate-100 text-[10px] focus:outline-none focus:border-sky-400"
                  >
                    <option value="">決めない（そのとき出会った人）</option>
                    {/* 一度でも出会った人だけ（v0.7.2。オーナー「結婚相手の自動化ネタバレがあるのやめて」）。
                        v0.7.1 までは、まだ出会っていない人の名前と出会う条件まで並んでいた */}
                    {Object.values(PARTNER_TYPES)
                      .filter((pt) => gameState.partnerRecords?.[pt.id] || gameState.qolToggles?.preferredPartner === pt.id)
                      .map((pt) => (
                        <option key={pt.id} value={pt.id}>
                          {pt.name}
                        </option>
                      ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="text-[9px] text-slate-400 block" htmlFor="setting-euro">
                    欧州に上がったときに行く国
                  </label>
                  <select
                    id="setting-euro"
                    value={gameState.qolToggles?.preferredEuroCountry || ''}
                    onChange={(e) =>
                      setGameState((prev) => ({
                        ...prev,
                        qolToggles: { ...prev.qolToggles, preferredEuroCountry: e.target.value || null }
                      }))
                    }
                    className="w-full bg-slate-900 border border-slate-700 px-2 py-1 text-slate-100 text-[10px] focus:outline-none focus:border-sky-400"
                  >
                    <option value="">決めない</option>
                    {Object.values(EURO_COUNTRIES).map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}（{c.leagueName}）
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {(gameState.legacyUpgrades?.auto_gear_agent || 0) >= 1 && (
                <label className="flex items-center gap-1.5 text-[10px] text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={gameState.qolToggles?.autoGearBuy !== false}
                    onChange={(e) =>
                      setGameState((prev) => ({
                        ...prev,
                        qolToggles: { ...prev.qolToggles, autoGearBuy: e.target.checked }
                      }))
                    }
                    className="accent-sky-400"
                  />
                  道具を自動で買う（自分の手で買ったことのあるLvまで）
                </label>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ================= モーダル⑤：システム詳細 ＆ セーブ管理 ================= */}
      {showHelp && (
        <div
          className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-2"
          onClick={() => setShowHelp(false)}
        >
          <div
            className="bg-slate-900 border border-slate-700 max-w-md w-full p-3 space-y-2 text-[10px] leading-relaxed max-h-[85vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-800 pb-1">
              <span className="font-bold text-xs text-amber-300">⚽ システム詳細 ＆ セーブデータ管理</span>
              <button onClick={() => setShowHelp(false)} className="text-slate-400 hover:text-white cursor-pointer">
                ✕
              </button>
            </div>
            <div className="bg-slate-950 border border-slate-800 p-2 space-y-2">
              <div className="font-bold text-[11px] text-sky-300">⚙️ 設定</div>

              <div className="space-y-1">
                <label className="text-[9px] text-slate-400 block" htmlFor="setting-player-name">
                  選手名（タイムリープしても変わらない。ここでだけ変更できる）
                </label>
                <input
                  id="setting-player-name"
                  type="text"
                  maxLength={14}
                  value={gameState.playerName}
                  onChange={(e) =>
                    setGameState((prev) => ({ ...prev, playerName: e.target.value.slice(0, 14) }))
                  }
                  className="w-full bg-slate-900 border border-slate-700 px-2 py-1 text-slate-100 text-[11px] focus:outline-none focus:border-sky-400"
                />
              </div>

              <div className="space-y-1">
                <label className="text-[9px] text-slate-400 block" htmlFor="setting-home-club">
                  地元クラブの名前（お気に入りのクラブ名を付けられる）
                </label>
                <input
                  id="setting-home-club"
                  type="text"
                  maxLength={16}
                  value={homeClubNameOf(gameState)}
                  onChange={(e) =>
                    setGameState((prev) => ({ ...prev, homeClubName: e.target.value.slice(0, 16) }))
                  }
                  className="w-full bg-slate-900 border border-slate-700 px-2 py-1 text-slate-100 text-[11px] focus:outline-none focus:border-sky-400"
                />
              </div>

              <p className="text-[9px] text-slate-400">
                自動化と「あらかじめ決めておく」設定は、上の［⚙ 方針・自動化］に移しました。
              </p>
            </div>

            <p>
              <strong className="text-sky-300">1. 持ち越せるのは、頭の中だけ：</strong>
              タイムリープすると体も年齢も、今の人間関係も、財布の中身もゼロに戻ります。
              残るのは頭の中にあるもの——知識、趣味、練習の習慣、遺伝子、相場の記憶だけです。
              才能は配られません。何をどの順で積めばいいかを知っているぶんだけ、前より少し遠くへ行けます。
            </p>
            <p>
              <strong className="text-amber-300">2. 「確信」とは：</strong>
              資金と並ぶもうひとつの資源です。同じ局面を何度も見てきたから、
              どの道具が効くか、どこに金を使えば伸びるかが分かっている——その量を表します。
              試合に出るほど、練習を重ねるほど増えます。道具・施設・投資はすべてこれを使います。
            </p>
            <p>
              <strong className="text-emerald-300">3. 弟子と恋人：</strong>
              弟子はひとつの人生でひとりだけ。途中で替えられません。全4人の図鑑を埋めるには最低4周かかります。
              恋人は好感度100で結婚（18歳以上）。相手は最初4人、上位転生を経ると8人になります。
              一度やりきった相手は、次の人生では手がかからなくなります（自動で進みます）。
            </p>
            <p>
              <strong className="text-rose-300">4. 縛りと上位転生：</strong>
              結晶強化が頭打ちになったら縛りチャレンジへ。4つ制覇すると上位転生（第2段階）の条件が開きます。
              上位転生では結晶もゲノムも地元クラブも手放し、代わりに超越の聖杯と、別次元の成長倍率を得ます。
              そこからまた積み直し、8つ制覇でさらに次の段階へ——という繰り返しです。
            </p>
            <p>
              <strong className="text-purple-300">5. 体は戻る、頭は戻らない：</strong>
              何度繰り返しても5歳の体は5歳のままです。腕相撲で20歳には勝てません。
              一方で頭の中は段階が上がるほど年齢の制約から外れ、子どもの試合では
              「どこに立てばいいか知っている」差がそのまま出ます。
            </p>

            {/* セーブデータ管理セクション */}
            <div className="border-t border-slate-800 pt-2 space-y-1.5">
              {isTutorialLife(gameState) && (
                <button
                  onClick={() => {
                    restartTutorial();
                    setShowHelp(false);
                  }}
                  className="w-full mb-1.5 py-1 px-2 bg-amber-950 hover:bg-amber-900 border border-amber-600 text-amber-200 font-bold cursor-pointer"
                >
                  🔰 1周目のチュートリアルをもう一度見る
                </button>
              )}
              <div className="font-bold text-slate-200">💾 セーブデータのバックアップ・復元</div>
              <div className="flex gap-1">
                <button
                  onClick={handleExportSave}
                  className="flex-1 py-1 px-2 bg-sky-950 hover:bg-sky-900 border border-sky-600 text-sky-200 font-bold flex items-center justify-center gap-1 cursor-pointer"
                >
                  <Download size={11} /> 書き出し(コピー)
                </button>
                <button
                  onClick={handleImportSave}
                  className="flex-1 py-1 px-2 bg-emerald-950 hover:bg-emerald-900 border border-emerald-600 text-emerald-200 font-bold flex items-center justify-center gap-1 cursor-pointer"
                >
                  <Upload size={11} /> テキストから復元
                </button>
              </div>
              <div className="flex gap-1">
                <button
                  onClick={handleDownloadSave}
                  className="flex-1 py-1 px-2 bg-sky-950 hover:bg-sky-900 border border-sky-600 text-sky-200 font-bold flex items-center justify-center gap-1 cursor-pointer"
                >
                  <Download size={11} /> ファイルに保存
                </button>
                <button
                  onClick={() => saveFileInputRef.current && saveFileInputRef.current.click()}
                  className="flex-1 py-1 px-2 bg-emerald-950 hover:bg-emerald-900 border border-emerald-600 text-emerald-200 font-bold flex items-center justify-center gap-1 cursor-pointer"
                >
                  <Upload size={11} /> ファイルから復元
                </button>
                <input
                  ref={saveFileInputRef}
                  type="file"
                  accept=".json,application/json"
                  onChange={handleImportSaveFile}
                  className="hidden"
                />
              </div>
              <textarea
                rows={2}
                value={saveTransferText}
                onChange={(e) => setSaveTransferText(e.target.value)}
                placeholder="書き出しデータ、または復元したいセーブJSONを貼り付け..."
                className="w-full bg-slate-950 border border-slate-800 p-1 text-[9px] font-mono text-slate-300 focus:outline-none focus:border-sky-500"
              />

              <div className="pt-1 flex items-center justify-between">
                {!confirmHardReset ? (
                  <button
                    onClick={() => setConfirmHardReset(true)}
                    className="px-2 py-1 bg-rose-950/60 hover:bg-rose-900 border border-rose-800 text-rose-300 text-[9px] flex items-center gap-1 cursor-pointer"
                  >
                    <RotateCcw size={10} /> 全データ初期化
                  </button>
                ) : (
                  <div className="flex items-center gap-1">
                    <button
                      onClick={() => {
                        try {
                          localStorage.removeItem(SAVE_KEY);
                          for (const k of LEGACY_SAVE_KEYS) localStorage.removeItem(k);
                        } catch (e) {
                          // ignore storage restrictions
                        }
                        setConfirmHardReset(false);
                        setShowHelp(false);
                        setCreatorModal({
                          open: true,
                          mode: 'new',
                          ascensionAwarded: 0,
                          playerName: '蒼井 翼',
                          bodyType: 'balanced',
                          position: 'CF',
                          selectedChallenge: null
                        });
                      }}
                      className="px-2 py-1 bg-rose-700 border border-rose-300 text-white font-bold text-[9px] cursor-pointer"
                    >
                      本当に完全消去する
                    </button>
                    <button
                      onClick={() => setConfirmHardReset(false)}
                      className="px-2 py-1 bg-slate-800 border border-slate-600 text-slate-300 text-[9px] cursor-pointer"
                    >
                      中止
                    </button>
                  </div>
                )}

                <button
                  onClick={() => setShowHelp(false)}
                  className="px-4 py-1 bg-slate-800 hover:bg-slate-700 border border-slate-600 text-slate-100 font-bold cursor-pointer"
                >
                  閉じる
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}