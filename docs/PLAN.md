# 捷運擠車廂 H5 小遊戲｜專案規劃

Nov 10, 2026 · @Chia

## 專案概要

《門要關了！》是一款直向手機 H5 小遊戲：在車門關閉前，把月台上的乘客往車廂裡塞，塞得越多、越有秩序分數越高。一局約 2–3 分鐘，用 emoji 乘客營造可愛又有點崩潰的通勤感。

| 項目 | 規劃 |
| --- | --- |
| 類型 | 物理堆疆＋時間壓力的休閒遊戲 |
| 平台 | 手機瀏覽器為主（直向），桌機也能玩 |
| 操作 | 單指拖曳／點擊，無需教學就能上手 |
| 目標玩家 | 通勤族、學生，在等車或通勤時玩幾局 |
| 一局時長 | 6–8 站，約 2–3 分鐘 |
| 部署 | GitHub Pages，免費、無廣告；可放進遊戲平台外框，用鑽石儲值（見決策紀錄） |
| 開發方式 | 在 Claude Code 實作，本文件作為規格書 |

## 核心玩法

每一站是一個回合：車門打開 10 秒，玩家把月台上的乘客拖進車廂，車門關閉時結算。車廂是橫向剖面畫面，乘客是有物理碰撞的圓角圖塊，會互相推擠。

**操作**

- 拖曳月台上的乘客，放開後把他「推」進車廂（用力滑越快，推得越深）
- 點車廂內的乘客：觸發各自的小動作（背包移到胸前、收起手機、往裡面移動）
- 一站最多可用 1 次「請往車廂內移動」廣播：整廂乘客往內側挤一點

**規則與結算**

- 車門關閉時，身體有一半以上在車廂內 = 上車成功
- 卡在門線上 = 「夹到了」：車門重開，扣滿意度並加 3 秒延誤
- 沒上車的乘客留在月台，下一站開始前會生氣，扣滿意度
- 到站時會有乘客下車，負責空出位置，空位變成下一站的空間

**計分**

| 事件 | 分數 |
| --- | --- |
| 每位乘客成功上車 | +100 |
| 一站全員上車 | +500 且連擊倍率 +1 |
| 特殊乘客到達指定位置（例：長者到博愛座） | +300 |
| 夹到門 | −200，連擊歸零 |
| 乘客被擠到超過壓力上限 | −150 |

**遊戲結束**：跑完整條路線的站數，或「乘客滿意度」歸零。結算畫面給一個會心一笑的稱號，例如「沙丁魚職人」、「博愛座守護者」，方便截圖分享。

## 關卡與進程

一局 = 一條路線，難度隨站數往「轉乘大站」爬升，尖峰後稍微放鬆，節奏簡單好調。路線用虛構的「北城捷運」，站名可以是令人會心的仑仑版（待決定，見文末）。

**難度參數（全部寫在 JSON 設定檔，方便調整）**

- 月台乘客數：第 1 站 4 人 → 尖峰站 12 人
- 開門秒數：10 秒 → 尖峰站 7 秒
- 下車人數：轉乘站會一口氣下一大波
- 特殊乘客出現機率：隨站數提高

**第一條路線：板南線 新埔 → 忠孝復興（8 站）**

取板南線連續 8 站，台北車站與忠孝復興兩個轉乘站是尖峰，中間的閃身寺是喘口氣的休息站，終點直接收在最擠的一站。

| 站序 | 原站名 | 遊戲站名 | 梗 | 月台人數 | 開門秒數 | 備註 |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | 新埔 | 辛普 | 為了心上人天天擠這班車 | 4 | 10 | 教學站 |
| 2 | 江子翠 | 薑汁脆 | 早餐還沒吃完就上車 | 5 | 10 |  |
| 3 | 龍山寺 | 籠山寺 | 車廂開始像關進籠子 | 6 | 9 |  |
| 4 | 西門 | 膝門 | 膝蓋卡在車門邊 | 8 | 9 | 上車多、下車少 |
| 5 | 台北車站 | 抬背車站 | 腳不用著地，被人抬著走 | 12 | 7 | 轉乘尖峰，先下一大波 |
| 6 | 善導寺 | 閃身寺 | 要側身才閃得進去 | 5 | 9 | 喘息站，可加緊急煞車事件 |
| 7 | 忠孝新生 | 忠孝心聲 | 每個人的內心 OS | 8 | 8 |  |
| 8 | 忠孝復興 | 忠孝負心 | 說好要等你，車門還是關了 | 12 | 7 | 轉乘尖峰、終點站 |

**其餘站名諧音（之後做第二條路線或反向路線用）**

| 原站名 | 遊戲站名 | 梗 |
| --- | --- | --- |
| 頂埔 | 頂不 | 頂不住了 |
| 永寧 | 擁擰 | 擁擠到身體扭成一團 |
| 土城 | 凸城 | 被擠到某個部位凸出來 |
| 海山 | 嗨閃 | 打完招呼就被擠開 |
| 亞東醫院 | 壓痛醫院 | 被壓到喊痛 |
| 府中 | 扶中 | 扶好、站中間 |
| 板橋 | 搬喬 | 搬來搬去喬位置 |
| 忠孝敦化 | 忠孝蹲滑 | 想蹲下卻滑倒 |
| 國父紀念館 | 國父擠念館 | 擠到只剩念頭 |
| 市政府 | 是真扶 | 這次是真的要扶好 |
| 永春 | 擁春 | 擁擠的春天 |
| 後山埤 | 厚衫皮 | 冬天大家穿太厚 |
| 昆陽 | 睏樣 | 一臉沒睡飽 |
| 南港 | 難扛 | 背包重到扛不住 |
| 南港展覽館 | 難扛站懶館 | 終點站，站到不想動 |

畫面上只出現諧音站名與自訂的線色，不用台北捷運的標誌、站名牌樣式或廣播錄音。

**乘客種類**

| 乘客 | 體積 | 特性 | 互動 |
| --- | --- | --- | --- |
| 上班族 | 中 | 普通乘客，基準單位 | 無 |
| 學生 | 小 | 輕、好推 | 無 |
| 背包客 | 大 | 背後大背包佔位子 | 點一下把背包移到胸前，體積縮小 |
| 低頭族 | 中 | 好像在睡覺，很重、不太會動 | 點一下收起手機，變回普通乘客 |
| 長者 | 中 | 需要座位，不能被擠 | 送到博愛座區額外加分 |
| 孕婦／抱嬰兒 | 中 | 同長者，壓力上限最低 | 同長者 |
| 大行李箱 | 大 | 很重、很難推 | 無，是障礙物類型 |

**隨機事件（第 2 版加入）**

- 緊急煩車：整廂乘客往一側滑
- 下雨天：乘客拿雨傘，體積變大
- 演唱會散場：月台突然爆滿

## 難度（簡單／普通／困難）

試玩回饋「有點難」，因此**把目前的數值定為「困難」**，「普通」與「簡單」從這組數值往下放寬，不重新平衡整條路線。`route.json` 每站的數值維持不變，難度只是在上面套一層修正。

**選擇方式**

- 標題頁開始前選難度，預設「普通」；上次選的難度存在 localStorage，下次自動帶入
- 一局中不能切換難度；暫停選單顯示目前難度，但不提供切換
- 最高分依難度分開記錄，結算頁顯示目前難度與該難度的最高分
- 分數不依難度加權：三種難度分開排名，不需要互相換算

**難度修正參數**

| 參數 | 對應設定 | 簡單 | 普通 | 困難（現行） |
| --- | --- | --- | --- | --- |
| 開門秒數 | `route.json` `doorSeconds` | +3 秒 | +1.5 秒 | ±0 |
| 月台人數 | `route.json` `platform` | ×0.7 | ×0.85 | ×1 |
| 乘客壓力上限 | `passengers.json` `pressureLimit` | +2 | +1 | ±0 |
| 夾門扣滿意度 | `satisfaction.jam` | ×0.5 | ×0.75 | ×1 |
| 沒上車扣滿意度（每人） | `satisfaction.leftBehindEach` | ×0.5 | ×0.75 | ×1 |
| 被擠爆扣滿意度（每人） | `satisfaction.overPressureEach` | ×0.5 | ×0.75 | ×1 |
| 夾門延誤秒數 | `door.jamDelaySec` | 2 秒 | 3 秒 | 3 秒 |
| 彈弓自動瞄準角度 | `push.slingAimAssistDeg` | 28° | 20° | 16° |
| 每站廣播次數 | `actions.broadcastPerStation` | 2 | 1 | 1 |

**計算規則**

- 月台人數：`round(原人數 × 倍率)`，最少 2 人
- 壓力上限：只套用在原值低於 99 的乘客（大行李箱是障礙物，不受影響）
- 扣分用的「分數」（`scoring`）三種難度都一樣，只調滿意度，避免簡單模式分數太低、沒有成就感
- 其他沒列出的數值（物理、計分、連擊）三種難度相同

**資料位置**

- 新增 `src/data/difficulty.json`，內含 `default: "normal"` 與 `easy`／`normal`／`hard` 三組修正值，上表所有數值都寫在這裡，程式不寫死
- 介面文字（「簡單」「普通」「困難」「選擇難度」「最高分（{difficulty}）」等）加進 `strings.json`
- localStorage 最高分的 key 依難度區分，例如 `best.easy`／`best.normal`／`best.hard`；舊版的最高分沿用為「困難」

**驗收**

- [ ] 第一次玩的人選「簡單」，能在不看教學以外的提示下跑完 8 站
- [ ] 「普通」大約有一半的玩家能跑完全程
- [ ] 「困難」的手感跟現行版本完全相同
- [ ] 換難度後重開一局，數值正確套用（可在開發模式下印出每站實際的人數與秒數）

上表是第一版數值，試玩後只需要調整 `difficulty.json`。

## 美術與音效素材清單

乘客一律用 emoji 呈現（`config.json` 的 `art.passengerStyle: "emoji"`），之後新增的乘客種類也一樣；場景與 UI 用程式畫（簡單色塊＋圓角）。**不新增圖片素材**，也不用 irasutoya 或 AI 生成的人物圖。

| 素材 | 做法 | 備註 |
| --- | --- | --- |
| 乘客（上班族、學生、背包客、低頭族、長者、孕婦／抱嬰兒、大行李箱） | emoji，寫在 `passengers.json` 的 `emoji` 陣列 | 同一類可列多個 emoji，每位乘客隨機一個 |
| 乘客的配件（背包、手機） | 疊一個小 emoji（`passengers.json` 的 `badge`） | 背包客「背後／胸前」用配件的位置與大小區分 |
| 乘客類型的辨識底色 | 程式畫的半透明圓角底（`passengers.json` 的 `color`） | 也標示物理碰撞範圍 |
| 結算表情（開心／崩潰） | emoji | — |
| 車廂剖面、月台、車門 | 程式繪製 | — |
| 按鈕、計時條、滿意度條 | 程式繪製 | — |
| 標題封面主視覺、OG 圖 | 程式繪製＋emoji 組合 | — |
| 門將關閉提示音、電車聲、背景音樂 | 免費音效網站（用前確認條款）或自己做 | 來源記在 `public/assets/CREDITS.md` |

**emoji 處理規格**

- emoji 在 BootScene 用 Canvas 文字畫成貼圖，不放圖片檔，也不打包 sprite atlas
- 字型依序指定 `Apple Color Emoji`、`Segoe UI Emoji`、`Noto Color Emoji`，由系統字型繪製
- 物理碰撞範圍用 `passengers.json` 的 `w`／`h` 圓角矩形，不照 emoji 輪廓算
- 新增乘客種類時只改 `passengers.json`（emoji、配件、底色、體積），不用動程式
- 選 emoji 時優先用 Unicode 12 以前就有的字元；組合字（ZWJ 序列，例如 🧑‍💼）在舊系統可能拆成兩個字顯示

**系統 emoji 在不同裝置上長得不一樣**

- iOS、Android、Windows、各家 Android 廠牌的 emoji 圖案、配色、粗細都不同，同一位乘客在不同手機上看起來會不一樣，這是預期中的
- 因此**乘客類型不能只靠 emoji 長相辨識**：類型靠底色、體積與配件區分，emoji 只負責「可愛」
- 舊系統或缺字時可能顯示成方框（豆腐字），實測至少要看 iOS Safari、Android Chrome、Windows Chrome
- 截圖分享出去的結算圖也會是玩家自己裝置上的樣子

## 素材授權注意事項

- 系統 emoji 由玩家裝置的系統字型繪製，遊戲本身不散布任何 emoji 圖檔，repo 也不放圖片素材
- 如果之後想讓各裝置長得一樣、改用 Twemoji、Noto Emoji 等開源 emoji 圖檔，要先確認授權條款（例如署名要求），把圖檔與授權寫進 `public/assets/CREDITS.md`，並更新本節
- 音效等外部素材一律在 `public/assets/CREDITS.md` 記下來源網址、是否加工、是否 AI 生成

**公開 repo 的處理方式**

- 程式碼用 MIT 授權；repo 內沒有第三方插圖，不需要另外排除
- 本機的參考素材或草稿放 `raw-assets/`，寫進 `.gitignore`，不入庫

**其他**

- 不要使用台北捷運的官方標誌、路線圖設計或實際的車廂廣播錄音，用虛構路線與自製提示音

## 技術架構與專案結構

用 Phaser（內建 Matter.js 物理）＋ TypeScript ＋ Vite，打包成純靜態檔案，完全不需要後端，剛好符合 GitHub Pages。

| 項目 | 選擇 | 理由 |
| --- | --- | --- |
| 遊戲引擎 | Phaser（當下最新穩定版） | 場景管理、輸入、資源載入、音效全包，文件與範例多 |
| 物理 | Phaser 內建的 Matter.js | 乘客互相推擠、堆疊的手感就靠它 |
| 語言 | TypeScript | 乘客類型、關卡設定有型別，Claude Code 修改時比較不易出錯 |
| 建置工具 | Vite | 開發伺服器快，輸出靜態檔，設定 `base` 就能上 Pages |
| 儲存 | localStorage | 最高分、音量設定、鑽石餘額（暫存，之後以遊戲伺服器為準），第一版不做線上排行榜 |
| 畫面 | 設計尺寸 720×1280，Scale.FIT 置中 | 直向手機為主，桌機上兩側留白 |

**目錄結構**

```text
mrt-squeeze/
├─ index.html
├─ vite.config.ts            # base: '/mrt-squeeze/'
├─ public/
│  └─ assets/
│     ├─ audio/
│     └─ CREDITS.md
├─ src/
│  ├─ main.ts               # Phaser 設定、註冊場景
│  ├─ scenes/               # Boot, Title, Game, Result
│  ├─ objects/              # Passenger, Carriage, Door, Platform
│  ├─ systems/              # Scoring, StationFlow, Satisfaction
│  ├─ data/
│  │  ├─ passengers.json    # 各類乘客參數
│  │  ├─ route.json         # 站名與每站難度
│  │  └─ difficulty.json    # 簡單／普通／困難的修正值
│  └─ ui/                   # HUD、按鈕、計時條
├─ raw-assets/               # 本機草稿素材，不入庫
├─ CLAUDE.md
└─ .github/workflows/deploy.yml
```

**資料設計要點**：乘客的體積、重量、壓力上限、可互動動作全部寫在 `passengers.json`，站點的人數、開門秒數、下車比例寫在 `route.json`。調難度只改 JSON，不用動程式。

**場景流程**如下圖：

&#91;embedded content: 場景流程 · 4 個場景，Game 內每站循環\]

Boot 與 Title 只跑一次；到站、開門、關門、行駛都在同一個 Game 場景裡循環，結束條件成立才切到 Result。

## 開發里程碑

先用色塊做出「很好擠」的手感，再換上 emoji；手感不好玩的話，美術再可愛也救不回來。每個階段結束都部署一次，用手機實測。

**M0｜專案骨架（半天）**

- [ ] Vite ＋ TypeScript ＋ Phaser 專案初始化
- [ ] 推上 GitHub，設好 Actions 自動部署到 Pages
- [ ] 手機開得起來一個空白的 Phaser 畫面

**M1｜核心手感原型，全色塊（1–2 天）**

- [ ] 車廂、月台、車門的物理邊界
- [ ] 乘客物理體，可拖曳與「推」進車廂
- [ ] 開關門計時、上車判定、夹門判定
- [ ] 驗收：用手機玩 5 分鐘覺得「擠」本身就好玩

**M2｜完整一局（1–2 天）**

- [ ] 多站流程：到站下車 → 開門 → 關門 → 行駛
- [ ] 計分、連擊、滿意度、遊戲結束判定
- [ ] 標題頁、結算頁、最高分紀錄
- [ ] 乘客類型與站點難度讀 JSON

**M3｜美術與音效（2–3 天）**

- [ ] 乘客改用 emoji（含配件與辨識底色），在 iOS／Android／Windows 實測顯示
- [ ] 特殊乘客互動（背包、手機、博愛座）
- [ ] 簡單動畫：擠壓變形、表情切換、車廂晃動
- [ ] 音效與背景音樂，含靜音鍵

**M4｜打磨與分享（1–2 天）**

- [ ] 結算稱號、結算圖一鍵分享（Web Share API）
- [ ] OG 封面圖與網頁標題，貼到 LINE／FB 有預覽
- [ ] 新手提示、音效開關、在 iOS Safari 與 Android Chrome 實測
- [ ] 找 3–5 位朋友試玩並調難度

**M5｜之後可加（選做）**：隨機事件、多條路線、每日挑戰種子、PWA 離線遊玩。

## GitHub Pages 部署流程

用 GitHub Actions 在每次 push 到 `main` 時自動 build 並部署，網址會是 `https://<你的帳號>.github.io/mrt-squeeze/`。

1. 建立公開 repo `mrt-squeeze`（免費帳號的 Pages 需要公開 repo）
2. `vite.config.ts` 設 `base: '/mrt-squeeze/'`，否則部署後圖片與 JS 會 404
3. 程式裡載入資源一律用相對路徑或 `import.meta.env.BASE_URL`，不要寫死 `/assets/...`
4. Repo 的 Settings → Pages → Source 選「GitHub Actions」
5. 加入下方 workflow，push 後到 Actions 分頁看部署結果

```yaml
# .github/workflows/deploy.yml（action 版本號請以當下最新版為準）
name: Deploy to GitHub Pages
on:
  push:
    branches: [main]
  workflow_dispatch:
permissions:
  contents: read
  pages: write
  id-token: write
concurrency:
  group: pages
  cancel-in-progress: true
jobs:
  build:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: 22
          cache: npm
      - run: npm ci
      - run: npm run build
      - uses: actions/upload-pages-artifact@v3
        with:
          path: dist
  deploy:
    needs: build
    runs-on: ubuntu-latest
    environment:
      name: github-pages
      url: ${{ steps.deployment.outputs.page_url }}
    steps:
      - id: deployment
        uses: actions/deploy-pages@v4
```

之後想用自己的網域，在 Pages 設定填自訂網域，並把 `base` 改回 `'/'`。

## 交給 Claude Code 的起手 prompt 與 CLAUDE.md 建議

把這份文件匯出成 Markdown 放進 repo 的 `docs/PLAN.md`，再用一個里程碑一個對話的方式推進，每次只做一個 M，做完就部署、手機測。

**第一個 prompt（M0 ＋ M1）**

```text
請閱讀 docs/PLAN.md。先完成 M0 與 M1：
1. 用 Vite + TypeScript + Phaser（Matter 物理）初始化專案，目錄照文件的「目錄結構」。
2. 加入 .github/workflows/deploy.yml，vite base 設為 '/mrt-squeeze/'。
3. M1 全部用色塊，不要載入任何圖片：車廂剖面、月台、車門，
   可拖曳並推進車廂的乘客、開關門計時與上車／夹門判定。
4. 乘客參數讀 src/data/passengers.json。
完成後告訴我如何在本機與手機上測試。
```

**CLAUDE.md 建議內容**

```markdown
# 門要關了！
- 規格以 docs/PLAN.md 為準，改動玩法前先問我
- 技術：Vite + TypeScript + Phaser（Matter），純靜態，無後端
- 設計尺寸 720x1280 直向，Scale.FIT
- 數值一律寫在 src/data/*.json，不要寫死在程式裡；介面文字集中在 src/data/strings.json
- 資源路徑用 import.meta.env.BASE_URL
- 乘客一律用 emoji，不新增圖片素材
- 不要把 raw-assets/ 加入 git
- 每次改完跑 npm run build 確認可以建置
```

## 決策紀錄

| 項目 | 決定 | 對規劃的影響 |
| --- | --- | --- |
| 遊戲名稱 | 《門要關了！》；開門倒數最後 3 秒顯示「車門即將關閉」 | 專案概要與 CLAUDE.md 已同步改名 |
| 站名 | 板南線站名諧音版，見「關卡與進程」 | `route.json` 存諧音站名；不用官方標誌、路線圖設計與廣播錄音 |
| 介面語言 | 先做繁體中文 | 文字仍集中在一個檔案，之後要加語言不用改程式 |
| 推乘客操作 | M1 做「拖曳放開」與「彈弓式」兩種，實測決定 | M1 多一項驗收：手機上比較兩種手感 |
| 廣告／App | 不放廣告、不做原生 App；儲值另見「鑽石與儲值」 | 美術改用 emoji 後沒有插圖授權的限制 |
| 線上排行榜 | 不做 | 只用 localStorage 存最高分；跟朋友比分靠結算圖分享 |
| 難度 | 加入簡單／普通／困難，現行數值定為「困難」，預設「普通」 | 見「難度」一節；數值放 `difficulty.json`，最高分依難度分開記 |
| 美術改用 emoji | 乘客與之後新增的乘客種類都用 emoji，不用 irasutoya，不新增圖片素材 | 拿掉 irasutoya 授權、20 張上限、sprite atlas 的規定；各裝置 emoji 長相不同，乘客類型改靠底色與體積辨識 |
| 鑽石與儲值 | 加入，模擬接遊戲平台的儲值視窗 | 鑽石用來多買廣播（💎20）與滿意度歸零續命（💎60，一局一次）；遊戲內商店點品項用 `postMessage` 叫平台的儲值視窗，只做遊戲端；數值與品項放 `config.json`，通訊集中在 `systems/PlatformBridge.ts` |
| 平台身分 | 不做登入畫面，接收平台帶來的 `#token=<JWT>`；在平台外框裡驗證失敗就擋下，請玩家回平台重開 | 用平台的 H5 SDK（複製在 `src/vendor/game-platform-sdk/`）：`getLoginTicket` 取票、`verifyToken` 在前端驗簽（ES256、aud＝`g_41`、iss＝`gameplatform`）；通過後 `sub` 記在 sessionStorage，重新整理不再重新驗票；存檔 key 依 `sub` 分帳號；付款改用 `sdk.pay({ productCode, roleId: sub })`；不在平台外框裡（本機開發）當訪客，沿用不分帳號的存檔；沒有後端，鑽石由前端發放，只能當示範 |
| 平台商品與待辦 | 商店顯示平台 `getProducts()` 的名稱與價格，拿不到時用 `config.json`；鑽石數量仍以 `config.json` 為準 | 登入票驗不過時用 `getLoginTicket({ refresh: true })` 跟外框要新票再驗一次。**等平台通知上線日再改（平台、後端、遊戲同一天換）**：① 遊戲識別碼改 App ID：`config.json` 的 `platform.gameId` 改成 `test_41`、`init({ appId })`，登入票 `aud` 變 `test_41`，舊 session 會因 `aud` 檢查自動失效重驗；② SDK 改用網址引用 `https://test.is520.com/sdk/h5/v1/game-platform-sdk.js`（或 ESM 版），拿掉 `src/vendor/game-platform-sdk/` |
| Android 測試 APK | 做一個測安裝、啟動用的 app，不上架；同一個 repo 的 `android/`，Kotlin + WebView 外殼 | 遊戲用 `npm run build:android`（相對路徑）整包放進 APK，不連網；app 裡沒有平台外框，當訪客玩、商店開模擬付款（`?mockPay=1`）；GitHub Actions 雲端打包，本機不裝 Android Studio；詳見 `docs/ANDROID.md` |

- [x] 確認遊戲名稱
- [x] 列出路線的諧音站名
