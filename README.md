# 投資工具中心

用 GitHub Pages 架設的個人投資工具網站。

| 網址路徑 | 工具 |
|---|---|
| `/` | 工具首頁 |
| `/app/stock-signals/` | 股票技術指標速查（每個交易日自動更新） |
| `/app/fcn-simulator/` | FCN／ELN 試算器 |
| `/app/fund-quickref/` | 本季精選基金速查 |

## 股票自動更新

- `.github/workflows/update-stocks.yml` 在台股收盤後（台北 14:30）和美股收盤後（台北隔天 06:30）各跑一次，也可以在 Actions 頁面按 Run workflow 手動跑。
- 要增減股票，改 `scripts/watchlist.json`。
- 資料來源是 Yahoo Finance，透過 yfinance 抓日線，算出均線、KD、MACD、RSI、布林通道與量比，寫進 `app/stock-signals/data.json`。

本站內容僅供個人研究參考，不構成任何投資建議。
