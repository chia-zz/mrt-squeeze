# Android 測試用 APK

測試「APK 能不能被安裝、啟動」用的 app，不會上架。

## 架構

- `android/`：Kotlin 寫的 WebView 外殼，只有一個畫面（`MainActivity.kt`）
- 遊戲本體是 `npm run build:android` 產生的 `dist-android/`（資源路徑改成相對路徑），整包放進 APK，**不用連網**
- 遊戲用 `https://appassets.androidplatform.net/assets/index.html?mockPay=1` 載入（WebViewAssetLoader）
- app 裡沒有平台外框：當訪客玩、存檔存在手機裡，商店是模擬付款
- 只能直向、全螢幕；按返回鍵會先問要不要離開
- 最低 Android 7（API 24），target API 35；不要求任何權限

## 打包（GitHub Actions，`.github/workflows/android.yml`）

本機不用裝 Android Studio。

| 觸發 | 結果 |
| --- | --- |
| 推上 `main` 或 `feature/android-app` | 打包 APK，放在那次執行的 Artifacts（要登入 GitHub，下載下來是 zip） |
| 推 `android-v*` 標籤（例如 `android-v0.1.0`） | 另外建一個 GitHub Release，手機可以直接下載 APK |
| Actions 頁面按「Run workflow」 | 跟推上分支一樣 |

版本碼（versionCode）＝ 1000 ＋ Actions 的執行次數，每次都會遞增，新版才能直接蓋過舊版安裝；從 1000 起跳是因為測試平台要求版本碼大於平台上現有的版本（101）。版本名稱（versionName）跟著 `package.json` 的 `version`。

### 簽章金鑰（只要設定一次）

金鑰在本機的 `keystore.local/`（不進 git）。到 GitHub repo 的 **Settings → Secrets and variables → Actions → New repository secret**，新增兩個：

| Name | 內容 |
| --- | --- |
| `ANDROID_KEYSTORE_BASE64` | `keystore.local/ANDROID_KEYSTORE_BASE64.txt` 的全部內容 |
| `ANDROID_KEYSTORE_PASSWORD` | `keystore.local/ANDROID_KEYSTORE_PASSWORD.txt` 的內容 |

沒設定也能打包，但會用臨時金鑰簽章：每次可能不同，下一版要先移除舊 app 才能裝。
**請備份 `keystore.local/`**，金鑰不見就只能換新金鑰，所有測試機都要先移除舊 app。

## 安裝步驟（給測試的人）

1. 用手機打開 Release 頁面，點 `mrt-squeeze-….apk` 下載
2. 下載完點開檔案。第一次會提示「基於安全考量，你的手機目前不允許安裝這個來源的應用程式」→ 點「設定」→ 打開「允許這個來源」→ 返回
3. 點「安裝」。如果 Play 安全防護跳出「未知的應用程式」，點「更多詳細資料」→「仍要安裝」
4. 桌面出現「門要關了！」藍底列車圖示，點開就能玩

裝不起來時請回報：手機型號、Android 版本、錯誤訊息的截圖。常見原因：

| 訊息 | 原因 | 處理 |
| --- | --- | --- |
| 應用程式未安裝／與現有套件衝突 | 手機上已有簽章不同的舊版 | 先移除舊的「門要關了！」再裝 |
| 剖析套件時發生問題 | 下載不完整，或 Android 版本低於 7 | 重新下載；確認 Android 版本 |
| 沒有出現安裝選項 | 沒允許「不明來源」 | 照第 2 步打開 |
