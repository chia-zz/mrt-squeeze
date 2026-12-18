# 門要關了！
- 規格以 docs/PLAN.md 為準，改動玩法前先問我
- 技術：Vite + TypeScript + Phaser 4（Matter）；後端是 Cloudflare Workers ＋ D1（`server/`，見 docs/SERVER.md）
- 設計尺寸 720x1280 直向，Scale.FIT
- 數值一律寫在 src/data/*.json，不要寫死在程式裡；介面文字集中在 src/data/strings.json
- 資源路徑用 import.meta.env.BASE_URL
- 乘客一律用 emoji，不新增圖片素材
- 不要把 raw-assets/ 加入 git
- 平台玩家的鑽石只有伺服器能改，前端不能自己加
- 每次改完跑 npm run build 確認可以建置；動到 server/ 再跑 npm test
