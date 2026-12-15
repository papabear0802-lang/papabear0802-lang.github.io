# 投資工具中心

用 GitHub Pages 架設的個人投資工具網站。

| 網址路徑 | 工具 |
|---|---|
| `/` | 工具首頁 |
| `/app/stock-signals/` | 股票技術指標速查（每個交易日自動更新） |
| `/app/fcn-simulator/` | FCN／ELN 試算器 |
| `/app/fx/` | 外匯交叉匯率與技術線型（11 種貨幣，約每 10 分鐘更新） |
| `/app/fcn-dashboard/` | FCN／ELN 條件模擬儀表板（單一標的、三檔 Worst-of，股價自動更新） |
| `/app/fund-quickref/` | 本季精選基金速查 |

## 股票自動更新

- `.github/workflows/update-stocks.yml` 在台股收盤後（台北 14:30）更新台股上市、上櫃全部股票與 ETF，美股收盤後（台北隔天 06:30）更新美股全部股票與 ETF。也可以在 Actions 頁面按 Run workflow 手動跑，選 all、tw、us 或 watch（只更新自選）。
- 股票清單來源：台股用證交所、櫃買中心的公開資料，美股用 Nasdaq Trader 的上市清單。股價來自 Yahoo Finance（透過 yfinance 抓日線），算出均線、KD、MACD、RSI、布林通道與量比。
- 自選清單在 `scripts/watchlist.json`，結果寫進 `app/stock-signals/data.json`。
- FCN 儀表板的標的清單在 `scripts/fcn_watchlist.json`（代號與備註，可自行增刪），每次執行都會抓清單裡每檔最近 300 個交易日的日線，寫成 data 分支的 `fcn.json`。
- 全市場資料推到 `data` 分支（每次覆蓋，只留最新一份），網頁從 raw.githubusercontent.com 讀取：`u-tw.json`、`u-us.json` 是摘要表，`d/` 資料夾是每檔股票的走勢與指標。

## 外匯自動更新

- `.github/workflows/update-fx.yml` 每 10 分鐘執行 `scripts/update_fx.py`（GitHub 排程忙時會晚幾分鐘），抓 10 種貨幣兌美元的報價：日線約 1.5 年、15 分鐘線 5 天。
- 結果寫成 `fx` 分支的 `fx.json`（只留最新一份），報價沒變（例如週末休市）就不推新版本。交叉匯率、指標與判讀都在網頁上換算。

本站內容僅供個人研究參考，不構成任何投資建議。
