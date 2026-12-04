// 並行世界の記憶（v0.8・Gemini 第7回答 §3-5）。
//
// タイムリープで「前の世界」を覚えている主人公が、
// 同じ分岐点に立ったときに前の世界を思い出す。その文章を作る。
//
// 差し込む場面は4つ:
//   進路選択 / 各国への初移籍 / 結婚 / 引退
//
// 書くときのルール（flavorText.js と同じ）:
//   - 数字と名前は記録から持ってくる。記録が無いところは書かない
//   - 感情を説明しない。前の世界の事実と、いまの世界の事実を並べて置く
//   - 前の世界の相手は、この世界ではこちらを覚えていない（docs/GAME_DESIGN.md §2）
//   - 実在の人名・クラブ名・学校名は使わない

const n = (v) => Number(v || 0);
const MAX_RIVAL_NAMES = 5;

/**
 * 人生1回ぶんの記録を、並行世界の記憶に積む。
 *
 * prev はひとつ前までの記憶。life はいま終わった人生の要約（App.jsx の pwSnapshotOf）。
 * 「直前の世界」は上書きし、宿敵の勝ち負けは名前を貯めていく。
 *
 * @param {any} prev
 * @param {{gen:number, age:number, catName:string, club:string, partner:string|null,
 *          disciple:string|null, rival:string|null, rivalBeaten:boolean, goals:number}} life
 */
export const recordParallelWorld = (prev, life) => {
  const base = prev || {};
  const defeated = [...(base.defeatedRivals || [])];
  const lost = [...(base.lostRivals || [])];
  if (life?.rival) {
    // 同じ相手に勝った世界と負けた世界の両方を覚えておく（もう片方の一覧からは消さない）。
    // 最新の結果を前に置く
    const list = life.rivalBeaten ? defeated : lost;
    const idx = list.indexOf(life.rival);
    if (idx >= 0) list.splice(idx, 1);
    list.unshift(life.rival);
    if (list.length > MAX_RIVAL_NAMES) list.length = MAX_RIVAL_NAMES;
  }
  return {
    worlds: n(base.worlds) + 1,
    prevGen: n(life?.gen),
    prevAge: n(life?.age),
    prevCareer: life?.catName || base.prevCareer || '',
    prevClub: life?.club || '',
    prevPartner: life?.partner || null,
    prevDisciple: life?.disciple || null,
    prevGoals: n(life?.goals),
    // いちばん最近に誰かと結婚した世界・弟子を育てた世界も覚えておく
    lastPartner: life?.partner || base.lastPartner || null,
    lastDisciple: life?.disciple || base.lastDisciple || null,
    defeatedRivals: defeated,
    lostRivals: lost
  };
};

const hasMemory = (mem) => Boolean(mem && n(mem.worlds) >= 1);

/**
 * 進路選択の場面。
 * @param {any} mem 並行世界の記憶
 * @param {any} s いまの state
 * @param {number} ageKey 7 / 12 / 15 / 18 / 22
 */
export const pwCareerText = (mem, s, ageKey) => {
  if (!hasMemory(mem)) return null;
  const name = s.playerName || '';
  const lines = [];
  lines.push(`${n(ageKey)}歳の春。前にもこの場所に立ったことがある。`);
  if (mem.prevCareer) {
    lines.push(
      `ひとつ前の世界で、${name}は${mem.prevCareer}まで行った。` +
        (mem.prevClub ? `最後の所属は${mem.prevClub}。` : '') +
        `${n(mem.prevAge)}歳でスパイクを脱いだ。`
    );
  }
  lines.push(
    'そのときもこの年齢で道を選んだ。選んだ理由は覚えている。' +
      '選ばなかったほうの道がどこへ続いていたのかは、まだ知らない。'
  );
  if (mem.lostRivals?.length) {
    lines.push(`${mem.lostRivals[0]}には、あの世界で最後まで届かなかった。こちらの名前すら、向こうは覚えていない。`);
  } else if (mem.defeatedRivals?.length) {
    lines.push(`${mem.defeatedRivals[0]}には、あの世界で勝った。この世界の彼は、まだ負けたことを知らない。`);
  }
  if (mem.lastDisciple) {
    lines.push(`弟子だった${mem.lastDisciple}は、いまはどこかのグラウンドで、師匠のいない練習をしているはずだ。`);
  }
  lines.push(
    `${n(mem.worlds)}回ぶんの世界を見てきた。どの道を選んでも、5歳の体からやり直したことに変わりはない。` +
      '違うのは、頭の中にある地図の広さだけだ。'
  );
  lines.push('今回はどこへ行くか。決めるのは、いまここにいる自分だ。');
  return lines.join('\n');
};

/**
 * 各国への初移籍の場面。
 * @param {any} mem
 * @param {any} s
 * @param {string} countryName
 */
export const pwEuroText = (mem, s, countryName) => {
  if (!hasMemory(mem)) return null;
  const lines = [];
  lines.push(`空港の到着ロビーで、${s.playerName || ''}は一度だけ足を止めた。`);
  if (mem.prevCareer) {
    lines.push(`ひとつ前の世界では、${mem.prevCareer}が行き止まりだった。${countryName}の空気を吸うことはなかった。`);
  }
  if (mem.prevPartner) {
    lines.push(`あの世界で隣にいた${mem.prevPartner}は、この世界ではまだ他人のままだ。見送りに来る人の顔ぶれも違う。`);
  }
  if (mem.defeatedRivals?.length) {
    lines.push(`${mem.defeatedRivals[0]}に勝った世界がある。負けた世界もある。どちらも同じ自分だった。`);
  }
  lines.push(
    '何周しても、海を渡る日の胸の重さは減らなかった。慣れたのは手続きだけで、' +
      '知らない言葉で名前を呼ばれる瞬間は、毎回はじめてだった。'
  );
  lines.push('荷物は軽い。持ってきたものの大半は、頭の中に入っている。');
  return lines.join('\n');
};

/**
 * 結婚の場面。
 * @param {any} mem
 * @param {any} s
 * @param {string} partnerName
 */
export const pwMarriageText = (mem, s, partnerName) => {
  const name = s.playerName || '';
  const lines = [];
  lines.push(`${n(s.age)}歳。${partnerName}と結婚した。`);
  if (!hasMemory(mem)) {
    lines.push('式の日取りも、指輪の大きさも、二人で決めた。誰に教わったわけでもない。');
    return lines.join('\n');
  }
  if (mem.lastPartner && mem.lastPartner === partnerName) {
    lines.push(
      `別の世界でも、${name}はこの人を選んだ。向こうはそれを知らない。` +
        '知らないまま、前の世界と同じところで笑った。'
    );
    lines.push('何度やり直しても同じ人に惹かれるのが、運命なのか、ただの癖なのか。答えは出していない。');
  } else if (mem.lastPartner) {
    lines.push(
      `別の世界では、${mem.lastPartner}と家庭を築いた。` +
        'この世界のその人とは、すれ違っても挨拶をする程度の他人のままだ。'
    );
    lines.push('あの世界の暮らしを覚えているのは、自分ひとりだけになった。それを誰かに話すつもりはない。');
  } else {
    lines.push(`${n(mem.worlds)}回の世界のどこでも、ここまで来たことはなかった。今回がはじめてだ。`);
  }
  lines.push(
    'タイムリープすれば、この人もこちらを忘れる。分かっていて結婚した。' +
      '覚えているほうが背負えばいい、と決めている。'
  );
  return lines.join('\n');
};

/**
 * 引退の場面。
 * @param {any} mem
 * @param {any} s
 * @param {string} catName いまの世界の最終所属
 */
export const pwRetireText = (mem, s, catName) => {
  if (!hasMemory(mem)) return null;
  const lines = [];
  if (mem.prevCareer) {
    const same = mem.prevCareer === catName;
    lines.push(
      same
        ? `ひとつ前の世界と同じ${catName}で終わった。`
        : `ひとつ前の世界は${mem.prevCareer}で終わった。今回は${catName}だった。`
    );
  }
  if (mem.prevGoals || s.goals) {
    lines.push(`あの世界で${n(mem.prevGoals)}点。この世界で${n(s.goals)}点。`);
  }
  if (mem.lostRivals?.length && mem.defeatedRivals?.length) {
    lines.push(
      `${mem.defeatedRivals[0]}に勝った世界と、${mem.lostRivals[0]}に届かなかった世界。` +
        'どちらも同じ5歳の春から始まった。'
    );
  }
  lines.push(
    `並べてみても、どちらが正しかったのかは分からない。${n(mem.worlds) + 1}回ぶんの世界は、` +
      'どれも一度きりで、どれもやり直された。'
  );
  return lines.join('\n');
};
