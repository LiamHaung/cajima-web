# Cajima Breaks｜一頁式介紹網站

CJMBKS（Cajima Breaks）線上開包平台的一頁式介紹網站：3D 卡包輪播、進店動畫、互動抽卡、吉祥物 3D 輪轉，支援中／英／日三語與手機版。

## 本機預覽
網站使用 ES modules 與 3D 模型，需透過本機伺服器開啟（直接雙擊 index.html 不會運作）：

```bash
python3 -m http.server 8000
# 開啟 http://localhost:8000
```

## 部署
純靜態網站，可直接部署到 GitHub Pages、Netlify、Vercel 或任何靜態主機。

## 結構
- `index.html`：主頁（樣式、文案、三語字典與互動程式都在這裡）
- `js/store.js`：3D 卡包輪播（Hero 與 STEP 2 共用）
- `lib/`：three.js 0.169
- `frames/`：STEP 1 進店序列幀
- `draw/`：STEP 3 互動抽卡（three.js r165，網站以 `?embed=1` 嵌入）
- `assets/`、`img/`、`video/`：模型、卡包貼圖、吉祥物、包裝影片
