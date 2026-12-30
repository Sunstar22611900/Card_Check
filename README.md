# 2027 台灣刷卡攻略（Card Check）

彙整 PTT、Dcard、Threads 與各銀行官網公告之 2027 台灣熱門信用卡權益推薦系統，支援**消費地點反查最適合卡片**、**行動支付綁定組合比對**、**街邊店／百貨賣場排除提醒**、**網購與國外消費情境切換**、**自訂消費地點**以及**優惠到期自動檢查更新**。

## 主要功能

- **消費地點找神卡**：內建 85+ 台灣常見消費通路（麥當勞、7-ELEVEN、全聯、momo、日本實體等），支援別名搜尋與「我的持有卡片 vs 全站最高回饋」雙區比較。
- **行動支付與排除提醒**：自動避開小額支付／超商／全聯不計一般消費的地雷，直接列出街邊店限定或商場排除條款。
- **網購／國外消費情境切換**：支援手動切換國內實體、網購線上刷卡、國外消費（含 1.5% 海外交易手續費提醒）。
- **我的卡包 & 自訂消費地點**：持有卡片清單與自訂商家自動儲存於瀏覽器 `localStorage`。
- **優惠效期監控與自動同步**：自動解析 `validPeriod` 警示過期卡片，啟動時自動檢查 GitHub 最新 `cards_2027.json`。

## 本機開發與啟動

```bash
cd webapp
npm install
npm run dev
```

建置靜態檔案：

```bash
cd webapp
npm run lint
npm run build
```

## GitHub Actions 定期更新機制

本專案包含兩個 GitHub Actions Workflow：

1. **`.github/workflows/update-cards.yml`（每月 1 日與 15 日 09:00 CST 自動執行，或手動觸發）**
   - 執行 `scripts/check-and-update-cards.mjs` 巡檢所有卡片的 `validPeriod` 與 `status2027` 狀態，並產出 `data/expiry_report.md`。
   - **開啟 AI 聯網自動更新（選用）**：於 GitHub Repository `Settings → Secrets and variables → Actions` 新增 Secret `GEMINI_API_KEY`。當偵測到有卡片優惠過期或仍為 `pending_2027_using_2026h2` 時，腳本會自動透過 Gemini API 搭配 Google Search 查詢官網最新公告並驗證格式後更新 `data/cards_2027.json`，再自動 commit 與同步至前端資料。
   - 若無設定 `GEMINI_API_KEY`，工作流仍會產生定期巡檢報告並於仍有過期／待公告卡片時自動建立或更新單一追蹤 Issue，提醒進行資料更新。

2. **`.github/workflows/deploy-pages.yml`（推播至 `main` 時自動部署）**
   - 自動建置 `webapp` 並部署至 GitHub Pages。
   - 啟用方式：前往 Repository `Settings → Pages`，將 **Build and deployment → Source** 改為 **GitHub Actions** 即可獲得線上免費網頁。
