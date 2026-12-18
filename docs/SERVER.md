# 遊戲伺服器（Cloudflare Workers ＋ D1）

平台玩家的鑽石存在伺服器：前端只能「看餘額」與「說要買什麼」，加鑽石只有平台的發放做得到。
不在平台外框裡（本機直接開、APK）是訪客，鑽石存在裝置上，不連伺服器。

| 位置 | 內容 |
| --- | --- |
| `server/` | 後端程式，端點一覽在 `server/index.ts` 檔頭 |
| `server/migrations/` | 資料表 |
| `wrangler.jsonc` | Cloudflare 的設定（專案名、資料庫、認得的遊戲 id） |
| `server/test/` | 自動測試與模擬平台 |

規格照平台的「遊戲端串接」文件，這款遊戲是沒有角色（`none`）的那一種：只做發放與發放查詢，`roleId` 等於 `uid`。
簽章金鑰當成 UTF-8 文字直接拿來算 HMAC。

## 排行榜

- 開局時 `POST /api/rounds` 登記，結束時 `POST /api/scores` 帶著那一局的編號送分，一局只算第一次
- 伺服器依難度與經過的時間算出最高可能的分數，超過就不收。分數仍是前端算的，擋不住刻意造假的合理分數，所以不要拿名次發獎勵
- 改了計分、路線或難度的數值（`src/data/*.json`），伺服器的上限會跟著變，要重新部署
- 回給前端的只有匿名代號，沒有別人的 uid
- 刪掉一位玩家的成績：`npx wrangler d1 execute DB --remote --command "DELETE FROM scores WHERE uid = '<uid>'"`

## 本機測試

```bash
npm run build && npm test    # 自動測試，不用登入 Cloudflare
```

實際操作要開兩個終端機，再用瀏覽器打開 http://127.0.0.1:5173 ：

```bash
npm run dev:server           # 遊戲 ＋ 後端（8787）；第一次先把 .dev.vars.example 複製成 .dev.vars
npm run dev:platform         # 模擬平台（5173）
```

## 第一次部署

在專案資料夾依序執行：

1. `npx wrangler login`：瀏覽器會打開 Cloudflare，按允許
2. `npx wrangler d1 create mrt-squeeze --update-config=false`：建立資料庫。名稱跟 `wrangler.jsonc` 的 `database_name` 一樣，之後的指令會自己用名稱找到它
3. `npm run deploy`：建表、打包、上傳。第一次會問 workers.dev 的帳號名稱，取好之後網址是 `https://mrt-squeeze.<帳號名稱>.workers.dev`
4. `npx wrangler secret put DELIVERY_KEY`：貼上平台產生的測試金鑰（畫面不會顯示）。沒設定時遊戲照樣能玩，只是收不到發放

接著在平台設定：

| 欄位 | 值 |
| --- | --- |
| H5 遊戲網址 | `https://mrt-squeeze.<帳號名稱>.workers.dev/` |
| 角色選擇方式 | `none` |
| `baseUrl` | `https://mrt-squeeze.<帳號名稱>.workers.dev/gameplatform` |

## 之後更新

`npm run deploy`（會先套用新的資料表，再打包上傳）。

要像 Pages 那樣推上 GitHub 就自動部署：Cloudflare 後台 → Workers & Pages → `mrt-squeeze` → Settings → Builds → 連結 repo，
Build command 填 `npm run build`，Deploy command 填 `npx wrangler deploy`。
⚠️ 自動部署預設的權限不含 D1，所以先把 `database_id`（`npx wrangler d1 list` 的 uuid，不是機密）加進 `wrangler.jsonc` 的 `d1_databases`；
之後資料表有改時，先在本機跑 `npx wrangler d1 migrations apply DB --remote`。

## 維運

- 看即時紀錄：`npx wrangler tail`
- 查一位玩家的異動：`npx wrangler d1 execute DB --remote --command "SELECT * FROM ledger WHERE uid = '<uid>' ORDER BY created_at DESC LIMIT 20"`
- 換金鑰：先設 `DELIVERY_KEY_NEXT`，平台換過去之後把 `DELIVERY_KEY` 改成新的，再刪掉 `DELIVERY_KEY_NEXT`
- 退款時平台不會通知遊戲，鑽石要自己收回（目前沒有做工具）
