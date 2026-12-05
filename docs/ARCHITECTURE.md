# ARCHITECTURE — Football Chronicle の現在地

最終更新: 2026-12-06 / 対象: `src/App.jsx` 14,578行（v1.0 開発中・feat/v1.0）

このファイルは「いまコードがどうなっているか」の地図。
「どう直すか」は [REFACTOR_PLAN.md](REFACTOR_PLAN.md)、「ゲームのルール」は [GAME_SPEC.md](GAME_SPEC.md) に分けてある。

---

## 1. ひとことで言うと

**アプリの大半が `src/App.jsx` 1ファイルに入っている。**
`src/lib/` への切り出しが始まったところ（Phase 1 の最初の一歩）。

| ファイル | 役割 | 行数 |
|---|---|---|
| `src/App.jsx` | データ定義・ゲームエンジン・UI の全部 | **14,578**（v1.0 開発中。下の行範囲表は v0.35 時点のままで古い。関数名で grep すること） |
| `src/lib/format.js` | `formatYen` / `formatNum`（テスト済み） | 28 |
| `src/lib/purchase.js` | `calcBulkPurchase` / `calcBulkSingleResource`（テスト済み） | 43 |
| `src/main.tsx` | `StrictMode` でマウントするだけ。`tailwind.css` → `index.css` の順に読む | 12 |
| `src/tailwind.css` / `tailwind.config.js` / `postcss.config.js` | Tailwind v3 のローカルビルド（v1.0〜） | — |
| `src/App.css` / `src/index.css` | Vite スターターの残骸。App.jsx は一切参照していない | — |
| `index.html` | ルート要素と `viewport-fit=cover` だけ。Tailwind の CDN は v1.0 で外した | 13 |

React のフック使用状況（App.jsx 全体）:

| フック | 個数 |
|---|---|
| `useState` | 25 |
| `useCallback` | 15 |
| `useEffect` | 10 |
| `useRef` | 2 |
| **`useMemo`** | **0** |
| **`useReducer`** | **0**（import すらされていない） |

---

## 2. 層の地図（行範囲つき）

> ⚠️ 行番号は変更のたびにずれる。**関数名・定数名で grep するのが確実。**
> ここの数字は「だいたいこのへん」の目安として使う。

```
src/App.jsx  (13,085行 / v0.7.1 時点)
├─ 1–80        import（React + lucide-react + ./lib/* + ./data/*）
│               ※ lib: format / purchase / rng / growth / softcap
│               ※ data: romanceEvents / flavorText / generationUnlocks / seasonCalendar / clubNames / titles
│
├─ 82–2,990    【データ層】定数
│   ├─ 150     setClubBySlot（所属の枠と名前を一緒に変える。名前は src/data/clubNames.js。v0.7.1）
│   ├─ 159     markFirst（一生に一度の出来事。achievements に 'first_*' を積む。v0.7）
│   ├─ 167     isAgeEligibleForCategory（カテゴリの年齢下限。勝点昇格とスカウトで共用。v0.7）
│   ├─ 735     endingHintOpen（未達成EDの条件を周回まで伏せる。v0.7.1）
│   ├─ 894     CATEGORIES（19段。14=旧W杯の段は v0.7 で所属先にしない）
│   └─ 1,291   localClubReqCatName（地元クラブLvの条件カテゴリ名。cat14 を飛ばす。v0.7.1）
│               ※ モジュールスコープ。App の外にある = そのまま切り出せる
│
├─ 2,947–3,610 【純粋ユーティリティ】
│   ├─ 2,947  computeMoneyMult（お金の倍率。年俸に掛ける。v0.7.1）
│   ├─ 2,979  dejaVuMult（既視感ボーナス。試合の確信。v0.7.1）／2,982 addSeasonBonus
│   ├─ 3,034  BODY_CAP_CURVE / BRAIN_CAP_CURVE / interpAge / capAgeOf（器の年齢カーブ。毎月なめらか。v0.7.1）
│   ├─ 3,060  computeIndividualStatCaps
│   ├─ 3,317  applyStatGrowth
│   ├─ 3,348  getDrillEffectiveStats（UI予測。v0.6 で倍率の内訳 breakdown も返す）
│   └─ 3,603  specializationMult（特化ボーナス）
│
├─ 3,612      MiniBar（唯一のサブコンポーネント）
│
└─ 3,663–13,085  export default function App()
   ├─ 3,665      createInitialState
   ├─ 4,493      addZoneCharge
   ├─ 4,522      calculateLegacyGain
   ├─ 4,603      checkGenomeAwakening
   ├─ 4,781      executeDrillInternal
   ├─ 5,091      simulateAutoMatch（1試合だけ。fixture を受け取り {res, myGoals, oppGoals, myG, myA} を返す。v0.7）
   ├─ 5,615      promoteTo / 5,680 relegateTo（昇格・降格と文面。v0.7）
   ├─ 5,708      tryScoutPromotion（総合力のスカウト。上位転生前は学生年代→J3まで。v0.7）
   ├─ 5,727      playMonthFixtures（その月の試合を日程どおり消化。勝点・カップ・W杯・ベンチ・月まとめログ。v0.7）
   ├─ 5,884      closeSeason（1月。勝点で昇格・残留・降格、契約危機。v0.7）
   ├─ 5,935      triggerRandomLifeEvent
   ├─ 5,980–     advanceOneMonth（自動購入・加齢・器の毎月計算・シーズン終了・年俸/お小遣い・試合・引退判定）
   ├─             UIハンドラ・派生値（useMemo なし）
   ├─ 9,559      statCapRows / specNow（左カラムの能力バー用。v0.6）
   └─ 9,598–     JSX
      ├─ ヘッダー1段目（周回・名前・称号バッジ・速度・⚙方針・自動化・ガイド・設定。flex-wrap）
      ├─ 9,722  トップバー2段目（年齢・所属・POS・総合・出場/戦績・資金・年俸・確信・ファン・結晶。ラベル付き・折り返し。v0.7.1）
      ├─ 9,817  左カラム（引退の目安/最高総合・ZONE・体・能力バー〔器マーカー〕・特化ボーナス・人間関係・実況/年代記）
      ├─ 10,035 中央（練習カード → 6タブ。タブ列も flex-wrap）
      │          タブ id は保存互換のため据え置き:
      │          matches=試合・戦術（今季のリーグ戦・勝点ラインもここ） / upgrades=育成・装備 /
      │          social=人脈・経営（下に地元クラブ。「これは何？」の説明つき） / genomes=遺伝子 / reincarnate=転生・試練 /
      │          hall=殿堂・統計（倍率の内訳・称号・ED図鑑）
      ├─ 12,263 周回解放のモーダル（使い方 howTo つき。v0.7.1）とガイド
      ├─ 12,728 [⚙ 方針・自動化] ドロワー（showPolicyDrawer）
      └─ 12,918 システム詳細・セーブ管理モーダル（自動化の設定はドロワーへ移した）
```

### データ層（82–2,940）の内訳

定数 30個。代表的なもの:

| 定数 | 件数 | 中身 |
|---|---|---|
| `BASE_GENOME_DEF` | **45** | 通常23 / 体格4 / 進路18。`getStatVal(s)` ÷ `step` で Lv が決まる自動解放型 |
| `CATEGORIES` | 19 | 所属カテゴリ（キッズスクール→J1→欧州→W杯→宇宙評議会） |
| `LEGACY_UPGRADES_DEF` | 13 | 第1段階転生（継承結晶） |
| `FUSED_GENOME_DEF` | 12 | 融合ゲノム |
| `UPGRADES_DEF` | 9 | 道具・自己投資 |
| `CHALLENGES_DEF` / `ASCENSION_UPGRADES_DEF` / `SYNERGY_COMBOS_DEF` | 各8 | 縛り / 上位転生 / 共鳴コンボ |
| `ENDINGS_DEF` / `POSITION_TRAITS_DEF` / `BREAKTHROUGHS_DEF` | 各7 | ED / ハイブリッド特性 / ブレイクスルー |

**定数どうしの実依存は 1本だけ**: `BASE_GENOME_DEF` → `POSITIONS`
（`total_player_dna` の `getStatVal` が `Object.keys(POSITIONS)` を使う）。
他はすべて「id を文字列で持つ」間接参照なので、分割しても import は増えない。

### 純粋ユーティリティ

**切り出し済み（`src/lib/` / テストあり）**

| 関数 | 場所 | 備考 |
|---|---|---|
| `formatYen` / `formatNum` | `src/lib/format.js` | 兆・億・万の分岐が丸ごと重複している。統合は Phase 2-4 |
| `calcBulkPurchase` | `src/lib/purchase.js` | 二重通貨（資金+戦術Pt）の 1x/10x/MAX 一括購入 |
| `calcBulkSingleResource` | `src/lib/purchase.js` | 単一通貨版。`calcBulkPurchase` とループ構造が同一 |

**App.jsx に残っているもの（2,870–3,610）**

| 関数 | 行 | 備考 |
|---|---|---|
| `getCareerStageInfo` | 2,870 | ライフステージ（衰え期の成長減衰込み） |
| `getDynamicHeight` | 2,888 | 年齢連動の身長 |
| `getSquadRoleInfo` | 2,896 | **`CATEGORIES[categoryId]` と添字アクセス**（id と index の一致前提） |
| `getHabitMilestoneMult` | 2,907 | 習慣熟練のマイルストーン倍率 |
| `getTotalRating` | 2,919 | tec+phy+iq+sht |
| `getEffectiveMaxResources` | 2,925 | オーバーチャージ適用後の体力・精神上限 |
| `getActiveSynergies` | 2,934 | **try/catch で例外を握りつぶしている** |
| `computeMaxCharmSlots` | 2,992 | お守り枠（最大5） |
| `computeMaxTraitSlots` | 3,003 | 特性枠（最大6） |
| `clampEquippedLists` | 3,019 | **引数 `s` を直接ミューテート** |
| `computeIndividualStatCaps` | 3,060 | **位置引数 19個**（最後の age は月を含む capAgeOf）。能力上限算出の中核（175行） |
| `applyStatGrowth` | 3,317 | **引数 `s.stats[key]` を直接ミューテート** |
| `getDrillEffectiveStats` | 3,348 | 140行。乗算の塊。予想成長量の算出 |
| `computeOptimalAutoList` | 3,524 | AUTO枠の最適練習リスト |

（モジュール先頭寄りに `getUnrivaledRank` / `getFanRankInfo` もあるが、
定数定義の間に挟まっている。詳細は [GAME_SPEC.md](GAME_SPEC.md)）

---

## 3. データフロー

```
setInterval (tickMs = max(125, 1000/gameSpeed))
  │
  └─ setGameState(prev => {
       if (prev.isRetired) return prev
       if (prev.pendingModal) return prev        ← モーダル待ちの間は時間を止める
       next = { ...prev, <22個のネストを手書きで浅くコピー> }
       const requested = advanceOneMonth(next)   ← next を直接ミューテートする
       if (requested) next.pendingModal = requested   ← null で上書きしない
       return next
     })
       │
       ├─ advanceOneMonth が内部で呼ぶもの:
       │    executeDrillInternal / simulateAutoMatch /
       │    triggerRandomLifeEvent / checkGenomeAwakening /
       │    applyStatGrowth / computeIndividualStatCaps …
       │
       └─ 戻り値 = { type:'career'|'truck', modal:{...} } または null
            │
            └─ useEffect([gameState.pendingModal])  ← 開くだけ。ここでは消さない
                 └─ setCareerChoiceModal / setTruckEventModal
                      │
                      └─ 選択・確定したハンドラが pendingModal を null にする
                         （handleSelectCareerPath / handleProceedFromTruckModal）
```

### この経路が3回壊れていた（2026-11-19 に修正）

1. **戻り値が常に捨てられていた**
   `setGameState` の updater 内でローカル変数に代入し、直後に読んでいた。
   React 18 以降 updater は非同期に実行されるため読む時点では必ず `null`。
   **進路選択と引退が一度も発火しなかった** = 周回要素がゲーム内から到達不能だった。

2. **モーダル表示中にタブを閉じると消えていた**
   `pendingModal` をオートセーブから除外していたため、
   `triggeredEvents` のフラグだけ立って進路選択が永久に失われた。
   → **`pendingModal` も永続化する。** 放置ゲームなのでタブを閉じるのは普通の操作。

3. **次のティックが `null` で上書きしていた**
   モーダルを開く useEffect が走るまでの1ティック分で次の月が進み、
   積んだ `pendingModal` が消えることがあった（タイミング依存。15歳の進路が実際に飛んだ）。
   → **updater の先頭で `prev.pendingModal` をガードし、代入も「返ってきたときだけ」にする。**

いずれも `git log` の `8f68da8` 以降を参照。
**この3つは「ゲームの根幹が動いていなかった」という同じ一点に収束する。**
7歳から22歳の強制タイムリープ → 第2周目開始までを実機で通して確認済み。

---

## 4. 構造上の弱点（リファクタの根拠）

優先度順。詳細な対処は [REFACTOR_PLAN.md](REFACTOR_PLAN.md)。

### 🔴 P0: エンジンが state を直接ミューテートする

`advanceOneMonth` と配下のエンジン関数群は、受け取った `newState` を書き換えていく。
不変性を保っているのは、メインループが手書きで並べた **22個のネストオブジェクトの浅いコピーだけ**。
このリストに載っていないネストが増えた瞬間、前の state が汚染される。

→ **`advanceOneMonth` の分割や useReducer 化より先に、ここを潰す必要がある。**
順序を間違えると、分割後に原因不明の state 汚染が出る。

### 🔴 P0: `Math.random()` がエンジン内に 7箇所直書き

試合結果・人生イベント・宿敵決闘などが直接 `Math.random()` を呼ぶ。
**同じ入力から同じ結果を再現できない = テストもバランスシミュレーションも書けない。**

→ RNG を引数で注入する形に変える。これが自動化の前提条件。

### 🔴 P0: 未定義識別子を通す網が二重に空いている

- `_oxlintrc.json` に `no-undef` がない
- `tsconfig.app.json` に `allowJs` がないので `.jsx` は `tsc -b` の対象外

実際にこれで 3件の未定義識別子（うち1件はゲームを落とすもの）が本番まで素通りしていた。
`tsconfig.check.json` を追加して検出できるようにしたが、CI に組み込むまでが対策。

### 🟠 P1: 価格計算が JSX とハンドラで二重に書かれている

「表示する値段」と「実際に引かれる値段」が別の場所に同じ数字で書かれている。
片方だけ動かすと**表示と課金が静かにズレる**。

| 項目 | JSX側 | ハンドラ側 | 重複している定数 |
|---|---|---|---|
| 未来予知・競馬記憶 | 7,989付近 | 5,296 | `22000, 120, 1.82`, maxLv `20` |
| ~~蒼空FCクラブ昇格~~ | v0.7.2 で `localClubTierCost(s)` に統一済み | — | — |
| スクール巡業 | 8,015付近 | 5,317付近 | `400`(ファン), `15000`(円) |
| シグネチャーブランド | 8,032付近 | 5,346付近 | `1500, 35000, 1.65`, maxLv `30` |
| 青空FC財団3種 | **定義が JSX にしかない** | 5,458付近 | 成長率 `1.38` |

### 🟠 P1: `useMemo` がゼロ

派生値 約60個（6,497–6,657）が毎レンダー全部走る。
さらに JSX 内で `calcBulkPurchase` をカード1枚ごとに呼んでいる（MAX購入時は内部でループ）。
ゲームループが毎ティック `setGameState` するので、**実質毎ティック全件再計算**。

### ✅ 解決済み（v1.0）: Tailwind が Play CDN だった

v1.0 で Tailwind v3 のローカルビルドに移した（`tailwind.config.js` / `postcss.config.js` / `src/tailwind.css`）。
**v4 にしないこと。** v4 はネイティブバイナリ（`@tailwindcss/oxide`）を読むので、開発機の Application Control ポリシーで落ちる。

### 🟠 P1: `createInitialState` の位置引数 22〜26個 / `computeIndividualStatCaps` の位置引数 17個

呼び出し側が 4箇所にコピペされている。引数の順番を間違えても誰も気づかない。

### 🟡 P2: オートセーブが毎ティック同期書き込み

`useEffect([gameState])` で `JSON.stringify(gameState)` を `localStorage` へ。
state は毎ティック変わるので、125ms〜1000ms ごとに全 state をシリアライズしている。

### 🟡 P2: アクセシビリティがゼロ

JSX 2,500行に `aria-*` / `role=` / `onKeyDown` が **0件**。
`title=` も 1件だけ。モーダル5枚すべてに Esc もフォーカストラップもない。
`text-[7.5px]` 級の文字が常用され、root に `select-none` が掛かっているのでコピーもできない。

---

## 5. 既知のゲームバランス上のバグ

実装と説明文が食い違っているもの。[GAME_SPEC.md](GAME_SPEC.md) に詳細。

1. **進路ゲノムの成長ボーナスに Lv5 クランプが掛かっていない**（`getDrillEffectiveStats` 内 9箇所）。
   説明文と上限ボーナス側は `Math.min(5, lv)` なのに、成長倍率側だけ素の Lv を掛けている。
   同じ関数内の `young_pro_dna` だけ正しくクランプされている = 書き忘れ。
   Lv50 なら説明の +20% ではなく +200% になる。
2. **`applyStatGrowth` だけチャレンジ中のブレイクスルー封印を見ていない**。
   UI の予想成長量は 1/18 で表示されるのに、実際の加算は 1/6 で走る。
3. **`world_acad_12_dna` / `galaxy_cantera_15_dna` の上限ボーナス表記が実値と 3倍ずれている**。

---

## 6. 開発環境の注意点

### Vite 8 (rolldown) は使えない

このマシン（ARM64 Windows）では Windows の Application Control ポリシーが
**未署名の `.node` の DLL ロードをブロック**する。rolldown はネイティブバインディングを
`.node` で読むため、`ERR_DLOPEN_FAILED` でビルドが落ちる。

Vite 7 の esbuild は `esbuild.exe` を子プロセスで起動する形なのでポリシーの対象外。
**`vite@^7` / `@vitejs/plugin-react@^5` に固定すること。**

WASM 版（`@rolldown/binding-wasm32-wasi`）も試したが、WASI が Windows パスを解決できず
`vite.config.ts` をエントリとして解決できなかった。この道は閉じている。

### `package.json` に残っている不要な依存

WASM 回避を試した名残。Vite 7 では不要:
`@napi-rs/wasm-runtime` / `@emnapi/core` / `@emnapi/runtime`

### dev サーバーの起動

`.claude/launch.json`（`Desktop\Claud` 側）に `football-chronicle` が定義済み。
`npm run dev --prefix <path>` では cwd が変わらず `vite.config.ts` を解決できないため、
`cmd /c cd /d <path> && npm run dev` の形にしてある。

---

## v0.35 で増えたもの（2026-11-23）

### `src/lib/`

| ファイル | 役割 |
|---|---|
| `softcap.js` | 乗算で積み上がる倍率の対数圧縮。**新しい倍率を足すときは必ずこの内側に入れる** |
| `growth.js` | `overCapRatio` に加えて `overCapDiminishing`（上限超過の指数減衰）|

### `src/data/`

| ファイル | 役割 |
|---|---|
| `flavorText.js` | エンディング7種 / タイムリープ（周回帯で5パターン）/ 上位転生（段階別4パターン）/ 宿敵の初対面 |
| `romanceEvents.js` | 恋愛の段階定義と、相手4人 × 節目5段階の本文 |
| `generationUnlocks.js` | 周回ごとの機能解放（v0.3。v0.7 で道具・ブレイクスルー・結晶強化も周回ごとに）|
| `seasonCalendar.js` | v0.7 の年間大会カレンダー。リーグ戦数・勝点ライン・カップ戦・W杯・ベンチ・1試合の係数。React 非依存の純粋関数 |
| `clubNames.js` | v0.7.1。所属の枠ごとの架空のチーム・学校名。「蒼空」は地元の町の置き場所（v0.7.2） |
| `hometowns.js` | v0.7.2。地元の47都道府県と架空の町。`localizeName` / `homeClubNameOf` / `hometownLabel` |
| `parallelWorld.js` | v0.8。並行世界の記憶。`recordParallelWorld`（人生の要約を積む）と、進路・初移籍・結婚・引退の文章 `pwCareerText` / `pwEuroText` / `pwMarriageText` / `pwRetireText` |

### state に増えたキー

| キー | 意味 |
|---|---|
| `pendingEnding` | エンディング／上位転生の本文モーダル。立っている間はゲームループが止まる |
| `lastRomanceMonth` | 恋愛の月1回制限 |
| `lastProtegeMonth` | 師弟特訓の月1回制限 |
| `patronPaid` | 15歳の支援金を受け取ったか |
| `season` | v0.7。今季のリーグ戦 `{catId, played, w, d, l, points, gf, ga}`。ベンチの試合も含むチームの成績 |
| `lastSeason` | v0.7。昨季の成績＋`projected`（途中加入の換算勝点）。アジア/欧州チャンピオンカップの出場判定に使う |
| `cupRun` | v0.7。今季のカップの勝ち上がり `{[cupId]: {round, out, won}}`。W杯は `world_cup`（`groupPts` 等つき）。1月に空にする |
| `cupTitlesThisSeason` | v0.7。今季優勝したカップの id。クラブ世界一決定戦の出場判定 |
| `contractCrisis` / `contractExpired` | v0.7。社会人リーグで勝点が降格ライン未満のシーズン数。2回（24歳以上）で契約満了＝引退 |
| `contract` | v0.7。クラブから入るお金 `{catId, age, kind:'お小遣い'|'仕送り'|'年俸', monthly, annual, moneyMult}`。年齢・カテゴリ・お金の倍率（v0.7.1）が変わると決め直す |
| `seasonIncome` | v0.7.1。今シーズンの `{age, salary, bonus}`（年俸と勝利給の合計。資金の説明と計測用） |
| `clubSlot` / `customClubNames` | v0.7.1。所属の枠（`cat9` / `path_j_jy` など）と、プレイヤーが付けた名前（枠ごと。人生をまたいで残る） |
| `homeClubName` | 地元クラブの名前。v0.7.1 からタイムリープ・上位転生で引き継ぐ |
| `equippedTitle` | v0.7.1。付けている称号の id（src/data/titles.js）。人生をまたいで残る |
| `hometown` | v0.7.2。地元の都道府県 id（src/data/hometowns.js）。null は架空の蒼空市。名前と文章だけに効く。人生をまたいで固定（`hometown_move` で選び直せる） |
| `seenEuroIntros` | v0.7.2。移籍の文章を見た欧州の国の id。人生をまたいで残る（`euroIntroEnding` / `enterEuroCountry`） |
| `localClubMemoryLv` | v0.7.2。それまでの人生で蒼空FCを育てた最高Lv。クラブ昇格の費用割引だけに使う（`localClubTierCost`） |
| `totalMentalAgeMonths` / `totalTimeLeaps` / `mentalAgeEstimated` / `lifeStartAge` | v0.8。精神年齢（過去の人生で生きた月数）とタイムリープ総計。人生をまたいで残す（`mentalAgeCarry`）。推定値を含むかどうか |
| `consultCount` | v0.8。この人生でコンサルティングを買った回数（値段が1.25倍ずつ上がる） |
| `challengeLevels` / `activeChallengeLv` | v0.8。縛りごとの制覇Lv（人生をまたぐ）／挑戦中の縛りのLv（`chPenalty` の指数） |
| `parallelWorldMemory` | v0.8。並行世界の記憶（src/data/parallelWorld.js）。タイムリープ・上位転生のたびに更新 |
| `cosmicStage` / `cosmicInvested` / `cosmicContactWon` | v0.8。宇宙との交信技術の段階（0〜5）・建設中の段階への投資額・ゼノ・イレブンに勝ったか。人生をまたいで残す |
| `cosmicLifeInvested` / `xenoLastTryMonth` | v0.8。この人生で交信技術に入れた額（段階費用の半分まで）／ゼノ・イレブン戦の月1回制限 |
| `promotedThisLife` / `nationalCaps` | v0.7。この人生で勝点昇格したか（周回2以降の初回だけ文面を変える）／W杯の招集回数 |

### 「同じ式を二重に持っている」箇所（触るときは両方）

| 実挙動 | UI予測 |
|---|---|
| `executeDrillInternal` の `rawMult` → `softcap` | `getDrillEffectiveStats` の `rawGlobalMult` → `softcap` |
| `executeDrillInternal` の `mult`（softcap の外の `chPenalty` と `ascensionStageMult`。v0.8） | `getDrillEffectiveStats` の `globalMult`（同じ） |
| `applyStatGrowth` の `overCapDiminishing` | `getDrillEffectiveStats` の `overCapDiminishing` |
| `doRomanceEvent` | `advanceOneMonth` 内の自動消化（秘書Lv2）|

片方だけ直すと「表示と実挙動がズレる」。実際にバランス調整で踏んでいる。

## v0.8 で増えた仕組み（2026-12-04）

- **縛りの判定は定義側を見る**: `CHALLENGES_DEF[].bans` と `chBans(s, kind)`。kind は gear / bt / club / social / protege / charm / invest。id の並びを直書きしない
- **縛りの数値**: `chPenalty(s, key)`（growth / cap / power。Lv の指数込み）、報酬は `chRewardMult(s, key)` と `chCapReward(completedChallenges)`。CH10/11 の能力別1/100は `applyStatGrowth` の先頭、CH14/15 は試合の `oppPower` と `myGoals`、CH9 は引退判定
- **`computeIndividualStatCaps` の引数は 20個**（最後に `activeChallengeLv`）。呼び出しは8か所
- **上位転生の段階倍率** `ascensionStageMult(ascensionCount)` は上限と伸びの両方で使う
- **周回係数** `earlyGenPowerOf(gen)`（折れ線）。旧 `EARLY_GEN_POWER` 配列は消えた。上位転生前の相手の追随は `preAscOppChaseOf(gen)`（係数÷勝てる上限 `EARLY_GEN_WIN_CAP`）。**係数だけ変えて追随を 0.74 固定のままにすると詰む**（v0.8 の初回実装で実際に起きた）
- **前世記憶のサルベージ** `salvageRateOf` / `salvageLevels` / `salvageFlags`。上位転生（`handleConfirmCreator` の ascend）の中だけで使う
- **宇宙との交信技術** `COSMIC_STAGES` / `investCosmic(open)` / `challengeXenoEleven` / `laplaceActive(s)`。解放条件（トロフィー75%）は画面側の `cosmicOpen` で判定してハンドラに渡す
- **人生をまたいで残すキーを足すとき**は、`createInitialState` の persistentPerks 読み取りに加えて、持ち越しの4か所（縛り開始・縛り棄権・上位転生・タイムリープ）に書く。目印は `challengeLevels: { ...(prev|workingPrev.challengeLevels || {}) },` の行

## v1.0 で増えた仕組み（2026-12-06）

- **裏に回っている間** `isPageHidden` / `catchUpElapsed(elapsedMs)` / `VISIBILITY_CATCHUP_MIN_MS`。裏にいる間はゲームループを止め、戻ったら経過分をまとめて進める。起動時の経過分（`offlineDoneRef`）も同じ `catchUpElapsed` を使う。一時停止中・モーダル中は `catchUpBlockedRef` で止める
- **セーブの版** `SAVE_FORMAT_VERSION`（いま 1）。オートセーブと書き出しに `saveVersion` を付ける。ない＝v1.0 より前。**キー `football_chronicle_v0_12_save` は変えない**。形式を変えたら番号を上げ、起動時の移行（`useState(() => { const parsed = initialBootInfo.loaded ...`）に足す
- **セーブの復元** `applyImportedSave(text)`。テキストもファイル（`handleImportSaveFile`）も、localStorage に書いてから再読み込みする（起動時の移行を必ず通すため）。最終プレイ時刻はいまに置き換える。ファイル保存は `handleDownloadSave`
- **スマホ（md 未満）の画面** `mobileView`（'practice' | 'panel'）と `mobileNavDefs` / `selectMobileNav`。PC 用の要素に `max-md:hidden` を付けて出し分けている（コンポーネントは分けていない）。遺伝子と転生はスマホでは1タブにまとめ、パネル上部の切り替えボタンで `bottomTab` を 'genomes' / 'reincarnate' に切り替える
- **実況ティッカー** `tickerEntry` / `tickerRef` / `TICKER_IMPORTANT_TYPES`（levelup・story）/ `TICKER_LOCK_MS`。スマホだけ。トーストはスマホではティッカーに重ねて1枚だけ出す（`isMobileViewport()` で枚数を絞るのは `pushToast` 側）
- **年代記の行** `chronicleLogList`。PC の左カラムとスマホの年代記で共用
- **1周目のチュートリアル** `FIRST_LIFE_TUTORIAL`（7ステップ）/ `isTutorialLife(s)` / `TutorialPopup`（モジュール直下の部品）/ `tutorialStep`（描画直前に決める）/ `tutorialBlockRef`（ゲームループが読む）。指す先は `data-tutorial` 属性（stats / drill / speed / log / capbar / career / leap）。state は `tutorialDone`（済んだ id の配列）と `tutorialSkipped`。**テストと計測は `closeTutorialIfOpen` で閉じる**（閉じないと時間が止まったまま）
