# game-platform-sdk（平台 H5 SDK，複製進來的檔案）

- 來源：`game-platform/sdk/h5/dist/game-platform-sdk.mjs`、`game-platform/sdk/h5/types/index.d.ts`（改名成 `game-platform-sdk.d.mts`，讓 TypeScript 對到 `.mjs`）
- 版本：0.1.0
- 不要直接改這兩個檔案；平台出新版時整個覆蓋。
- 不用 `file:` 相依：平台的 `dist/` 不進版控，GitHub Pages 建置時會找不到。
- 遊戲裡只有 `src/systems/PlatformBridge.ts` 會 import 這個 SDK。
