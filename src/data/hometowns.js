// 地元（出身の都道府県）。v0.7.2
//
// オーナー指示（2026-12-04）:
//   「地域選択入れようか。地元選択って感じで。」
//   → 47都道府県から選ぶ／効果は名前と文章だけ（バランスに影響しない）／
//     1周目で決めたら固定。あとで変えられるようにする（結晶強化「故郷の書き換え」）
//
// 都道府県名は実在。町の名前と、そこから作るチーム・学校の名前は架空にする
// （実在の市町村・クラブ・学校と同じ名前にならないよう、名物や地形をもとに作った造語）。
//
// チーム・学校の名前の候補（clubNames.js）は「蒼空」を地元の町の名前の置き場所として書いてある。
// localizeName() が「蒼空」を選んだ町の名前に、「県立」を「都立／道立／府立」に置き換える。
// 地元を決めていないセーブは、これまでどおり架空の港町「蒼空市」のまま。

/** 地元を決めていないときの町（v0.7.1 までの全セーブ） */
export const DEFAULT_TOWN = { town: '蒼空', suffix: '市', prefKind: '県' };

/**
 * @typedef {{id:string, pref:string, region:string, prefKind:'都'|'道'|'府'|'県',
 *   town:string, suffix:'市'|'区', note:string}} Hometown
 */

/** @type {Hometown[]} */
export const HOMETOWNS = [
  // --- 北海道・東北 ---
  { id: 'hokkaido', pref: '北海道', region: '北海道・東北', prefKind: '道', town: '雪原台', suffix: '市', note: '冬はグラウンドが雪に埋まる。体育館のフットサルでボールを覚えた' },
  { id: 'aomori', pref: '青森県', region: '北海道・東北', prefKind: '県', town: '林檎坂', suffix: '市', note: '坂の多いりんごの町。坂道ダッシュが毎日の練習' },
  { id: 'iwate', pref: '岩手県', region: '北海道・東北', prefKind: '県', town: '鉄瓶野', suffix: '市', note: '隣町との練習試合まで車で1時間かかる' },
  { id: 'miyagi', pref: '宮城県', region: '北海道・東北', prefKind: '県', town: '杜の浦', suffix: '市', note: '海と杜に挟まれた町。試合の日は浜風が強い' },
  { id: 'akita', pref: '秋田県', region: '北海道・東北', prefKind: '県', town: '竿燈原', suffix: '市', note: '夏祭りの太鼓がグラウンドまで聞こえる' },
  { id: 'yamagata', pref: '山形県', region: '北海道・東北', prefKind: '県', town: '紅花沢', suffix: '市', note: '盆地の夏は暑く、冬は雪。どちらの季節も走り込みがきつい' },
  { id: 'fukushima', pref: '福島県', region: '北海道・東北', prefKind: '県', town: '桃ノ郷', suffix: '市', note: '桃畑の向こうに山が見える。少年団のコーチは桃農家' },

  // --- 関東 ---
  { id: 'ibaraki', pref: '茨城県', region: '関東', prefKind: '県', town: '霞浦台', suffix: '市', note: '湖のそばの平らな町。どこまでもまっすぐ走れる' },
  { id: 'tochigi', pref: '栃木県', region: '関東', prefKind: '県', town: '雷都野', suffix: '市', note: '夏の夕方は雷で練習が止まる' },
  { id: 'gunma', pref: '群馬県', region: '関東', prefKind: '県', town: '空風原', suffix: '市', note: '冬の空っ風で、蹴ったロングボールが戻ってくる' },
  { id: 'saitama', pref: '埼玉県', region: '関東', prefKind: '県', town: '彩野台', suffix: '市', note: 'サッカー少年団が町内に5つある。日曜の朝はどこかで試合' },
  { id: 'chiba', pref: '千葉県', region: '関東', prefKind: '県', town: '菜花浜', suffix: '市', note: '春は菜の花、夏は海。砂浜で走らされた' },
  { id: 'tokyo', pref: '東京都', region: '関東', prefKind: '都', town: '青嵐', suffix: '区', note: '人工芝のグラウンドは予約で埋まっている。河川敷が練習場' },
  { id: 'kanagawa', pref: '神奈川県', region: '関東', prefKind: '県', town: '潮風台', suffix: '市', note: '坂の上から海が見える。港の倉庫街がランニングコース' },

  // --- 中部 ---
  { id: 'niigata', pref: '新潟県', region: '中部', prefKind: '県', town: '雪椿', suffix: '市', note: '田んぼの真ん中にグラウンド。冬は雪かきが筋トレ' },
  { id: 'toyama', pref: '富山県', region: '中部', prefKind: '県', town: '剱嶺', suffix: '市', note: '晴れた日はグラウンドから立山の稜線が見える' },
  { id: 'ishikawa', pref: '石川県', region: '中部', prefKind: '県', town: '箔ノ浦', suffix: '市', note: '雨と雪が多い。室内練習場のある学校は少ない' },
  { id: 'fukui', pref: '福井県', region: '中部', prefKind: '県', town: '恐竜谷', suffix: '市', note: '恐竜の骨が出る谷の町。少年団のエンブレムも恐竜' },
  { id: 'yamanashi', pref: '山梨県', region: '中部', prefKind: '県', town: '葡萄峡', suffix: '市', note: 'ぶどう畑の坂道を毎朝走った' },
  { id: 'nagano', pref: '長野県', region: '中部', prefKind: '県', town: '雪嶺高原', suffix: '市', note: '標高が高く空気が薄い。ここで走れれば平地は楽' },
  { id: 'gifu', pref: '岐阜県', region: '中部', prefKind: '県', town: '鵜飼川', suffix: '市', note: '川沿いの河川敷グラウンド。ボールが川に落ちたら泳いで取る' },
  { id: 'shizuoka', pref: '静岡県', region: '中部', prefKind: '県', town: '茶霧台', suffix: '市', note: '町じゅうがサッカー好き。小学校の昼休みは全員ボールを蹴る' },
  { id: 'aichi', pref: '愛知県', region: '中部', prefKind: '県', town: '金鯱', suffix: '市', note: '工場の町。少年団のスポンサーは部品工場' },

  // --- 近畿 ---
  { id: 'mie', pref: '三重県', region: '近畿', prefKind: '県', town: '真珠浦', suffix: '市', note: '入り江の町。漁船の音で朝練が始まる' },
  { id: 'shiga', pref: '滋賀県', region: '近畿', prefKind: '県', town: '鳰の海', suffix: '市', note: '湖岸の芝生広場がいちばん広い練習場' },
  { id: 'kyoto', pref: '京都府', region: '近畿', prefKind: '府', town: '古都ヶ丘', suffix: '市', note: '寺の境内でリフティングをして怒られた' },
  { id: 'osaka', pref: '大阪府', region: '近畿', prefKind: '府', town: '浪花台', suffix: '市', note: '商店街のおっちゃんたちが試合のたびに野次を飛ばしに来る' },
  { id: 'hyogo', pref: '兵庫県', region: '近畿', prefKind: '県', town: '異人坂', suffix: '市', note: '山と海の間の細長い町。坂を上れば山、下りれば港' },
  { id: 'nara', pref: '奈良県', region: '近畿', prefKind: '県', town: '鹿鳴台', suffix: '市', note: 'グラウンドに鹿が入ってきて試合が止まる' },
  { id: 'wakayama', pref: '和歌山県', region: '近畿', prefKind: '県', town: '蜜柑浜', suffix: '市', note: 'みかん山の段々畑を駆け上がるのが少年団の名物練習' },

  // --- 中国・四国 ---
  { id: 'tottori', pref: '鳥取県', region: '中国・四国', prefKind: '県', town: '砂丘原', suffix: '市', note: '砂の上を走らされた脚は、芝の上では軽い' },
  { id: 'shimane', pref: '島根県', region: '中国・四国', prefKind: '県', town: '縁結野', suffix: '市', note: '人が少なく、少年団は学年をまたいで11人' },
  { id: 'okayama', pref: '岡山県', region: '中国・四国', prefKind: '県', town: '白桃台', suffix: '市', note: '晴れの日が多い。雨で練習が中止になった記憶がない' },
  { id: 'hiroshima', pref: '広島県', region: '中国・四国', prefKind: '県', town: '鯉城', suffix: '市', note: '野球の町。サッカーをやっている子はクラスに2人' },
  { id: 'yamaguchi', pref: '山口県', region: '中国・四国', prefKind: '県', town: '河豚ヶ浦', suffix: '市', note: '海峡を渡る船を見ながら壁当てをした' },
  { id: 'tokushima', pref: '徳島県', region: '中国・四国', prefKind: '県', town: '渦潮', suffix: '市', note: '夏は踊りの練習でサッカーが休みになる' },
  { id: 'kagawa', pref: '香川県', region: '中国・四国', prefKind: '県', town: '溜池野', suffix: '市', note: 'ため池の土手がランニングコース。昼はうどん' },
  { id: 'ehime', pref: '愛媛県', region: '中国・四国', prefKind: '県', town: '鯛ノ浦', suffix: '市', note: '島へ渡るフェリーで遠征に行く' },
  { id: 'kochi', pref: '高知県', region: '中国・四国', prefKind: '県', town: '鰹浦', suffix: '市', note: '台風の多い町。風の中でボールを止める練習になった' },

  // --- 九州・沖縄 ---
  { id: 'fukuoka', pref: '福岡県', region: '九州・沖縄', prefKind: '県', town: '屋台浜', suffix: '市', note: '練習帰りに屋台の前を通るのがいちばんつらい' },
  { id: 'saga', pref: '佐賀県', region: '九州・沖縄', prefKind: '県', town: '干潟野', suffix: '市', note: '干潟のぬかるみで鍛えた体幹は簡単には倒れない' },
  { id: 'nagasaki', pref: '長崎県', region: '九州・沖縄', prefKind: '県', town: '坂ノ港', suffix: '市', note: '平らな土地がほとんどない。グラウンドまで階段を200段' },
  { id: 'kumamoto', pref: '熊本県', region: '九州・沖縄', prefKind: '県', town: '火の国台', suffix: '市', note: '火山の見える町。誰よりも走る先輩の背中を追いかけた' },
  { id: 'oita', pref: '大分県', region: '九州・沖縄', prefKind: '県', town: '湯けむり台', suffix: '市', note: '練習のあとは温泉。疲れの抜け方だけは日本一' },
  { id: 'miyazaki', pref: '宮崎県', region: '九州・沖縄', prefKind: '県', town: '南風浜', suffix: '市', note: '冬でも暖かい。プロのキャンプを見に行くのが毎年の楽しみ' },
  { id: 'kagoshima', pref: '鹿児島県', region: '九州・沖縄', prefKind: '県', town: '南洲台', suffix: '市', note: '火山灰の降る日は、ボールが灰色になる' },
  { id: 'okinawa', pref: '沖縄県', region: '九州・沖縄', prefKind: '県', town: '珊瑚浜', suffix: '市', note: '裸足で砂浜のサッカー。靴を履いたのは小学3年から' }
];

export const HOMETOWN_REGIONS = ['北海道・東北', '関東', '中部', '近畿', '中国・四国', '九州・沖縄'];

const BY_ID = Object.fromEntries(HOMETOWNS.map((h) => [h.id, h]));

/** id から地元を引く。決めていない・不明なら null */
export function getHometown(id) {
  return (id && BY_ID[id]) || null;
}

/** 地元の町（決めていなければ蒼空市） */
export function hometownTownOf(id) {
  const h = getHometown(id);
  return h ? { town: h.town, suffix: h.suffix, prefKind: h.prefKind } : DEFAULT_TOWN;
}

/** 「〇〇県 △△市」の表示。決めていなければ「架空の港町・蒼空市」 */
export function hometownLabel(id) {
  const h = getHometown(id);
  return h ? `${h.pref} ${h.town}${h.suffix}` : `${DEFAULT_TOWN.town}${DEFAULT_TOWN.suffix}`;
}

/**
 * 「蒼空」を置き場所にして書いた名前を、地元の町の名前に置き換える。
 * - 「蒼空市立」→「<町><市|区>立」
 * - 「県立」→「都立／道立／府立」（地元を決めたときだけ）
 * - 残りの「蒼空」→「<町>」
 */
export function localizeName(name, hometownId) {
  if (typeof name !== 'string') return name;
  const h = getHometown(hometownId);
  if (!h) return name;
  return name
    .replaceAll('蒼空市', `${h.town}${h.suffix}`)
    .replaceAll('県立', `${h.prefKind}立`)
    .replaceAll('蒼空', h.town);
}

/** 地元クラブの既定の名前。プレイヤーが名前を変えていればそちら */
export const DEFAULT_HOME_CLUB_NAME = '蒼空FC';
export function homeClubNameOf(s) {
  const custom = s?.homeClubName;
  if (custom && custom !== DEFAULT_HOME_CLUB_NAME) return custom;
  return localizeName(DEFAULT_HOME_CLUB_NAME, s?.hometown);
}
