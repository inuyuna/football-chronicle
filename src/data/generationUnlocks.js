// 周回を重ねるごとに1つずつ解放される要素。
//
// 方針（本人指示）:
//   2026-11-23「2週目以降で増える機能は1周に1つにして、説明とフレーバーテキストを
//                ちゃんと出すように」
//   2026-12-03「1周するたびに要素が増える。いろんな購買とか数字も、1つずつ増えていく
//                イメージ。1週目はできることが限られてる。……自動化とかも最初から
//                表示されてたら萎えるだろ？」
//   2026-12-04 Gemini 第4回答の統合解放表を本人が承認
//               （docs/gemini/2026-12-04_gemini_spec5.md §3）。
//
// v0.6 までは「機能」だけを周回で区切っていて、結晶強化16種・道具9種・
// ブレイクスルー7種・トップバーの数字は最初から全部見えていた。
// 3周目のテストプレイではブレイクスルー7種を3周目で全部買えてしまっていた。
// v0.7 から、個々の道具・ブレイクスルー・結晶強化・練習・画面の要素まで
// この表で周回に割り振る。
//
// flavor は「なぜ今それができるようになったのか」をタイムリープの文脈で説明する。
// 記憶だけを持って5歳に戻る以上、新しくできることは
// 「前の人生で得た知識が形になった」結果でなければならない（GAME_DESIGN §2）。
//
// 解放の判定は3つのどれか:
//   1. 上位転生を1度でも経ている
//   2. 通算の周回数が解放周回に達している
//   3. その要素をすでに持っている（v0.6 以前のセーブで買った道具など）
// 一度持ったものを取り上げない。76周目のセーブは全部開いたまま。

/**
 * @typedef {Object} GenerationUnlock
 * @property {string}   id        内部キー（pendingUnlocks に入る。既存セーブ互換のため旧 id は据え置き）
 * @property {number}   gen       この周回数に達すると解放される（totalGenerations）
 * @property {string}   name      見出し
 * @property {string}   summary   何ができるようになるか（1行）
 * @property {string}   flavor    解放時に出す本文
 * @property {string[]} howTo     どこで・どう使い・何が起きるか（v0.7.1。オーナー「新要素は出てくるたびに細かく説明をしてあげて」）
 * @property {string}   icon
 * @property {string[]} features  この解放で開く要素キー（isFeatureUnlocked で引く）
 */

/** @type {GenerationUnlock[]} */
export const GENERATION_UNLOCKS = [
  {
    id: 'gear',
    gen: 2,
    name: '練習AUTOと道具',
    icon: '🛒',
    features: ['gear', 'auto', 'crystals'],
    howTo: [
      '画面中央の練習の「AUTO」を押すと、毎月その練習を自動で続ける（同時に1つまで）',
      '「🏋 育成・装備」タブで道具が買える。2周目は「マイボール＆練習板」（技術の伸び +8%/Lv）と「栄養弁当＆プロテイン」（体力・精神の回復 +12%/Lv）',
      '道具のLvは人生ごとに0に戻る。引退後の「⏳ 転生・試練」タブで、継承結晶を使って次の人生にも残る強化が買える'
    ],
    summary: '練習を1つ、体が勝手に続けてくれるようになる。道具を2つ買えるようになる',
    flavor:
      '一度目の人生で、毎日同じメニューを繰り返した。\n' +
      '二度目の今は、考えなくても体がそのメニューを始めている。' +
      'ひとつだけなら、もう意識しなくても続けられる。\n' +
      '何が足りなかったかも分かっている。すり減ったボールで練習し続けたこと。' +
      '食事と回復をまともに考えなかったこと。\n' +
      '金はまだ無い。だが、何に使うべきかは分かっている。'
  },
  {
    id: 'conviction',
    gen: 3,
    name: '戦術研究と確信',
    icon: '🧠',
    features: ['tactics_drill', 'conviction'],
    howTo: [
      'トップバーに「確信」が出る。練習と試合で貯まる',
      '確信は道具・ブレイクスルーなどを買うときに、お金と一緒に払う',
      '「戦術研究」の練習（「戦術ノート＆映像集」も同時に解放）で、戦術眼が伸び、確信も多めに貯まる'
    ],
    summary: '「戦術研究」の練習と、通貨「確信」が使えるようになる',
    flavor:
      '同じ失点の場面を、もう二度見た。\n' +
      '一度目は何が起きたのか分からなかった。二度目は、起きる少し前に気づいた。\n' +
      '理屈が分かると、ボールの動きを先回りして見られるようになる。\n' +
      '「たぶんこうなる」が「こうなる」に変わった分だけ、確信と呼べるものが溜まっていく。'
  },
  {
    id: 'mental',
    gen: 4,
    name: '精神トレーニングとポジション変更',
    icon: '🫀',
    features: ['mental_drill', 'pos_change'],
    howTo: [
      '「精神トレーニング」の練習が増える。精神（試合と練習で減るゲージ）の上限と回復に効く',
      '「⚽ 試合・戦術」タブの「出場ポジション」で、いつでも無料でポジションを変えられる',
      '1つのポジションで50試合出ると、そのポジションの特性が手に入る'
    ],
    summary: '「精神トレーニング」の練習と、試合でのポジション変更ができるようになる',
    flavor:
      '四度目になると、折れかけた時の感覚を体が覚えている。\n' +
      'どこで心が切れそうになるか、その手前で何をすれば持ちこたえられるか。\n' +
      'それと、同じ場所に立ち続けていたことにも気づいた。' +
      '別の位置から見ると、同じ試合がまるで違って見える。'
  },
  {
    id: 'protege',
    gen: 5,
    name: '師弟継承',
    icon: '👥',
    features: ['protege', 'social_tab'],
    howTo: [
      '「🤝 人脈」タブが開く。後進（弟子）を1人選べる。1つの人生で1人',
      '月に1回「指導」できる（確信20・体力10）。指導するたびに絆のLvが1上がり、弟子ごとの効果が自分にも返る',
      'どの弟子とどこまで絆を深めたかは、次の人生にも記録が残る'
    ],
    summary: '後進を見つけて育てられるようになる。絆が自分の力にも還る',
    flavor:
      '五度目になって、ようやく周りが見えるようになった。\n' +
      '最初の何回かは自分のことで精一杯だった。その次は追い抜くことしか考えていなかった。\n' +
      'だが同じ時間を何度も繰り返していると、隣で伸び悩んでいる選手が、' +
      'どこで躓いているのかが手に取るように分かってしまう。\n' +
      '教えることは、自分の技術を言葉にすることでもある。'
  },
  {
    id: 'tactical_style',
    gen: 6,
    name: 'マイ戦術スタイル',
    icon: '📋',
    features: ['tactical_style'],
    howTo: [
      '「⚽ 試合・戦術」タブでチームの戦い方を4種類から選べる。切り替えは無料',
      'スタイルごとに試合の戦力や確信の貯まり方が変わる。同じスタイルで戦い続けると熟練度が上がり、効果が少しずつ強くなる'
    ],
    summary: 'チームの戦い方（ゲーゲンプレス・ポゼッションなど）を選べるようになる',
    flavor:
      '自分ひとりの動きだけを見ていた時期が長かった。\n' +
      '六度目で、ようやく11人の動きが一本の線でつながって見えた。\n' +
      'どこで奪い、どこで休み、どこで急ぐか。' +
      'チームの呼吸のようなものに、名前をつけられるようになった。'
  },
  {
    id: 'charm',
    gen: 7,
    name: '絆のお守り',
    icon: '🏅',
    features: ['charm'],
    howTo: [
      '人生の出来事で手に入る「お守り」を身につけられる（最初は1つ。結晶強化などで最大7つ）',
      'つけたお守りの効果だけが効く。つけ替えはいつでも無料'
    ],
    summary: '人生の出来事で得た品を身につけ、効果を受けられる',
    flavor:
      'ポケットに入れていた、何でもない物。\n' +
      '誰かにもらったキーホルダー、初めて勝った日のメダル、' +
      '何度目かの人生で見つけた小さな石。\n' +
      'それ自体に力があるわけではない。ただ、触れると思い出す。' +
      'どんな顔で誰が渡してくれたのかを。'
  },
  {
    id: 'free_leap',
    gen: 8,
    name: '任意タイムリープと過密日程',
    icon: '⏳',
    features: ['free_leap'],
    howTo: [
      '「⏳ 転生・試練」タブの結晶強化「【時間操作】任意タイムリープ」を買うと、15歳以上でこの人生を自分で切り上げられる',
      '切り上げても、その時点の成績で継承結晶が入る',
      'ブレイクスルー「過密日程カレンダー」も解放。1試合ごとの確信・ファン・ゲノムの蓄積が2倍になる（試合数は変わらない）'
    ],
    summary: '自分の意志で人生を切り上げられるようになる。1試合から得るものを増やせるようになる',
    flavor:
      '八度目ともなると、この人生でどこまで行けるかが途中で分かってしまう。\n' +
      '掴めるものを掴んだら、次へ行く。それを自分で決めてもいいのだと、ようやく思えた。\n' +
      '試合の数も、増やそうと思えば増やせる。体がもう、その日程に耐え方を知っている。'
  },
  {
    id: 'trait',
    gen: 9,
    name: 'ファンとハイブリッド特性',
    icon: '⚡',
    features: ['trait', 'fans'],
    howTo: [
      'トップバーにファンの数が出る（ファンは前の周回から裏で数えていた）',
      '各ポジションで50試合出て手に入れた特性を、同時に複数つけられる（最初は1つ。最大9つ）'
    ],
    summary: 'ファンの数が見えるようになる。複数ポジションの感覚を同時に宿せるようになる',
    flavor:
      '九度の人生で、いくつものポジションを経験してきた。\n' +
      'ゴール前の嗅覚。中盤で全体を見る目。最終ラインで時間を作る我慢。\n' +
      'それぞれ別の競技のようだったものが、ある日ひとつに繋がった。\n' +
      'スタンドの声にも、ようやく耳が向くようになった。' +
      '自分を見に来ている人がいる、ということを数えられるようになった。'
  },
  {
    id: 'hobby',
    gen: 10,
    name: '趣味・教養と初期資金の記憶',
    icon: '📚',
    features: ['hobby'],
    howTo: [
      '「🤝 人脈・経営」タブで趣味・教養が買える。チェス（戦術の伸び・確信）、栄養料理（体力の上限・回復）、ゴルフ（精神の上限・決定力）、名車コレクション知識（年俸・ファン）',
      '趣味のLvは次の人生にも残る'
    ],
    summary: 'サッカー以外のことに時間を使い、別方向から自分を伸ばす',
    flavor:
      'ボールだけを蹴り続けた人生を、もう何度も終えてきた。\n' +
      'そのたびに気づく。伸び悩んだ時期に効いたのは、' +
      '練習量ではなく、まったく関係のないところで得た何かだった。\n' +
      '本を読む。音楽を聴く。知らない街を歩く。\n' +
      '誰が支えてくれたかも、もう覚えている。最初の一歩に要る金は、頼る先を知っていれば集まる。'
  },
  {
    id: 'auto_expand',
    gen: 11,
    name: '練習AUTOの拡張',
    icon: '🔁',
    features: ['auto_expand'],
    howTo: [
      '道具「AUTO高速ルーティン表」や結晶強化などで、同時に AUTO にできる練習の数を増やせる（最大5つ）'
    ],
    summary: '同時に自動で続けられる練習の数を増やせるようになる',
    flavor:
      '十一度目。もうどの練習も、何百回とやってきた。\n' +
      'ひとつずつ順番に意識していたものが、いつの間にか同時に回っている。\n' +
      '体のほうが、頭より先に次のメニューへ移っている。'
  },
  {
    id: 'automation',
    gen: 12,
    name: '自動化',
    icon: '⚙',
    features: ['policy_drawer', 'automation'],
    howTo: [
      'ヘッダーの「⚙ 方針・自動化」ボタンで、あらかじめ方針を決めておける',
      '引退したら自動でタイムリープ、進路を自動で選ぶ、交流を自動で進める、などをオン・オフできる',
      '結晶強化で自動購入を買うと、道具の買い足しも任せられる'
    ],
    summary: '練習メニューの切り替えや道具の買い足しを、あらかじめ決めた方針で任せられるようになる',
    flavor:
      '何百回と繰り返したルーティンは、意識しなくても体が勝手に動く。\n' +
      '何をいつ買えばいいかも、もう迷わない。前の人生で同じ店に同じ順番で通った。\n' +
      '考える時間を、考えるべきことのために空けておけるようになった。'
  },
  {
    id: 'rival_coop',
    gen: 13,
    name: '宿敵との共闘と地元クラブ',
    icon: '⚔️',
    features: ['rival_coop', 'local_club'],
    howTo: [
      '宿敵に5回勝つと、宿敵との共闘が始まり、能力の上限が上がる（宿敵の段ごとに上がる能力が違う）',
      '地元クラブの運営も解放（「🤝 人脈・経営」タブ。あなたが欧州中堅リーグに所属すると始められる）'
    ],
    summary: '倒してきた宿敵と肩を並べられるようになる。地元クラブに投資できるようになる',
    flavor:
      '何度も叩きのめされ、何度も叩きのめしてきた相手がいる。\n' +
      '向こうは覚えていない。毎回、初めて会う顔をしている。\n' +
      'だがこちらは知っている。あの男がどこで熱くなり、どこで折れるか。' +
      'そして、どうすれば味方として最高に機能するかも。\n' +
      '自分が最初にボールを蹴った場所も、ずっとそこにある。育て直すことができる。'
  },
  {
    id: 'full_auto',
    gen: 14,
    name: '全自動と資産運用',
    icon: '💹',
    features: ['full_auto', 'investment'],
    howTo: [
      'ブレイクスルー「全自動AI&上限スキップ」と、結晶強化「敏腕秘書」（交流・師弟・装備を自動で消化）が買える',
      '「🤝 人脈・経営」タブの「頭の中の知識・趣味」に、未来の相場を使った資産運用が出る。毎月お金が入る'
    ],
    summary: '交流や進路の自動化、相場への投資ができるようになる',
    flavor:
      '十四度目。誰と出会い、どの道へ進むかで迷う時間は、もう必要ない。\n' +
      'どの年にどの相場が動くかも、何度も見てきた。\n' +
      '知っていることを使うのにためらいがなくなったのは、いつからだったか。'
  },
  {
    id: 'brand',
    gen: 15,
    name: 'シグネチャーブランド',
    icon: '👟',
    features: ['brand'],
    howTo: [
      '「🤝 人脈・経営」タブで、自分の名前のブランドを立ち上げられる（お金とファンを払う。最大Lv30）',
      'Lvごとに、毎月 +8,500円とファン +40人'
    ],
    summary: '自分の名を冠した商品を展開し、資金とファンを生む',
    flavor:
      '十五度目の人生で、ようやく名前に値段がつくようになった。\n' +
      '最初の人生では、自分の名前が商品になるなどと考えたこともなかった。\n' +
      'スパイクに刻まれた文字を見ても、まだ実感はない。' +
      'ただ、これで次の人生の準備ができる。'
  }
];

// 個々の道具・ブレイクスルー・結晶強化・練習の解放周回。
// ここに無い id は最初から解放されている扱い。
//
// Gemini 第4回答の表は道具名が実装と違っていたので（「ボロボロのマイボール」等）、
// 意味の近い実装の道具に割り当てた。割り当ての理由はコメントに残す。

/** 練習 */
export const DRILL_UNLOCK_GEN = {
  tech_drill: 1,
  phy_drill: 1,
  shoot_drill: 1,
  tactics_video: 3,
  mental_image: 4
};

/** 道具・自己投資（UPGRADES_DEF） */
export const GEAR_UNLOCK_GEN = {
  my_ball: 2, // ①ボロボロのマイボール
  bento_protein: 2, // ②テーピング＆アイシング（回復）。2周目は確信が無いので、確信なしで買える
  tactics_note: 3, // ③プロ試合の録画DVD（確信と同時）
  agility_gear: 4, // ④身体系
  part_time: 5, // 収入源。15歳以上の制限は別に残る
  sponsor_deal: 9, // ⑧ファンが条件なので、ファンと同時
  school_clinic: 9, // 同上
  custom_spikes: 10, // ⑨特注オーダーメイドスパイク
  ai_schedule: 11 // AUTO枠。AUTO枠の拡張と同時
};

/** ブレイクスルー（BREAKTHROUGHS_DEF） */
export const BREAKTHROUGH_UNLOCK_GEN = {
  limit_break_manual: 4,
  overcharge_body: 6,
  dense_schedule: 8,
  trait_slot_expander: 9,
  batch_5x_train: 11,
  reincarnate_compass: 13,
  smart_auto_all: 14
};

/** 結晶強化（LEGACY_UPGRADES_DEF） */
export const LEGACY_UNLOCK_GEN = {
  speed_2x: 2,
  cap_breaker: 2,
  growth_memory: 2,
  sharp_mind: 3,
  speed_4x: 4,
  iron_body: 6,
  charm_vessel: 7,
  free_leap: 8,
  trait_vessel_crystal: 9,
  club_connection: 10,
  patron_memory: 10,
  tactical_memory: 11,
  auto_drill_switcher: 12,
  auto_gear_agent: 12,
  market_memory: 13,
  auto_social_secretary: 14,
  // v0.7.2 地元の選び直し。仮置き（身長成長コントロールと同じ15周目）。Gemini と詰める
  hometown_move: 15,
  // v0.8 体格の選び直し（Gemini 第7回答 §3-4。オーナー「15周目くらいを想定」）
  height_control: 15
};

/** 上位転生を経ていれば周回数に関係なく全部開く。周回数の代わりに使う「進み具合」 */
export function progressGen(totalGenerations, ascensionCount = 0) {
  if ((ascensionCount || 0) >= 1) return Infinity;
  return Math.max(1, totalGenerations || 1);
}

/** 解放周回の表から、その id が開いているか（持っていれば開いている） */
export function isItemUnlocked(table, id, totalGenerations, ascensionCount = 0, owned = false) {
  if (owned) return true;
  const gen = table[id];
  if (gen == null) return true;
  return progressGen(totalGenerations, ascensionCount) >= gen;
}

/** 周回数に対して解放されている要素キーの集合を返す */
export function unlockedFeatureIds(totalGenerations, ascensionCount = 0) {
  const g = progressGen(totalGenerations, ascensionCount);
  const set = new Set();
  for (const u of GENERATION_UNLOCKS) {
    if (g >= u.gen) {
      set.add(u.id);
      for (const f of u.features) set.add(f);
    }
  }
  return set;
}

/** その要素（解放の id か features のキー）が開いているか */
export function isFeatureUnlocked(id, totalGenerations, ascensionCount = 0) {
  const u = GENERATION_UNLOCKS.find((x) => x.id === id || x.features.includes(id));
  if (!u) return true;
  return progressGen(totalGenerations, ascensionCount) >= u.gen;
}

/**
 * 前回の周回数から今回へ上がったときに、新しく解放されたものを返す。
 * 解放モーダルを出すのに使う。
 */
export function newlyUnlocked(prevGen, nextGen, ascensionCount = 0) {
  if (ascensionCount >= 1) return [];
  return GENERATION_UNLOCKS.filter((u) => u.gen > (prevGen || 1) && u.gen <= (nextGen || 1));
}
