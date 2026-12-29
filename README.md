# 門要關了！（mrt-squeeze）

直向手機 H5 小遊戲：在車門關閉前，把月台上的乘客塞進車廂。

## 開發

```bash
npm install
npm run dev      # 本機開發，手機連同一個 Wi-Fi 開終端機顯示的 Network 網址
npm run build    # 建置到 dist/
```

## APK
- 版本名稱：1.1.0
- 版本碼：1004（算法是 1000 加上打包次數，之後每打包一次自動加 1）
- APK 下載：https://github.com/chia-zz/mrt-squeeze/releases/download/android-v1.1.0/mrt-squeeze-1.1.0-4.apk
- Release 頁面：https://github.com/chia-zz/mrt-squeeze/releases/tag/android-v1.1.0

規格書見 [docs/PLAN.md](docs/PLAN.md)。

## 授權

程式碼採 MIT 授權。乘客使用系統 emoji 繪製，repo 內沒有第三方插圖；外部素材（例如音效）的來源記在 [public/assets/CREDITS.md](public/assets/CREDITS.md)。
