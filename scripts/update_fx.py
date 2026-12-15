"""每 10 分鐘更新外匯報價。

GitHub Actions 依 .github/workflows/update-fx.yml 執行。
抓 10 種貨幣對美元的報價（Yahoo Finance，經 yfinance），交叉匯率由網頁自己換算。
輸出 <out>/fx.json，由 workflow 推到 fx 分支，網頁從 raw.githubusercontent.com 讀取。

fx.json 只記錄報價本身的時間，不記錄這次執行的時間；
所以休市時內容不變，workflow 就不會推新版本。
"""
import argparse
import json
import math
import sys
import time
from pathlib import Path

import pandas as pd

# 依頁面顯示順序；USD 是基準，不用抓
CCY = ["USD", "TWD", "JPY", "AUD", "ZAR", "CNY", "EUR", "CAD", "GBP", "NZD", "CHF"]
NAME = {"USD": "美元", "TWD": "台幣", "JPY": "日圓", "AUD": "澳幣", "ZAR": "南非幣", "CNY": "人民幣",
        "EUR": "歐元", "CAD": "加幣", "GBP": "英鎊", "NZD": "紐幣", "CHF": "瑞郎"}
DAILY_BARS = 400  # 約 1.5 年，夠算 60 日均線並顯示 1 年
INTRA_DAYS = "5d"
INTRA_IV = "15m"


def sym(c):
    return f"USD{c}=X"


def sig(v):
    """依大小保留有效位數，避免日圓、南非幣小數太短或太長。"""
    if v is None:
        return None
    v = float(v)
    if math.isnan(v) or math.isinf(v) or v <= 0:
        return None
    return float(f"{v:.6g}")


def download(tickers, **kw):
    import yfinance as yf
    for tries in range(3):
        try:
            raw = yf.download(tickers, auto_adjust=False, group_by="ticker", progress=False,
                              threads=True, **kw)
            if raw is not None and not raw.empty:
                return raw
        except Exception as ex:
            print("下載失敗，稍後重試：", ex, file=sys.stderr)
        time.sleep(10 * (tries + 1))
    return None


def part(raw, t):
    if raw is None:
        return None
    try:
        df = raw[t] if isinstance(raw.columns, pd.MultiIndex) else raw
    except KeyError:
        return None
    df = df.rename(columns=str.lower)[["open", "high", "low", "close"]].dropna(subset=["close"])
    df = df[df["close"] > 0]
    return df if len(df) else None


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", default="fx-out")
    a = ap.parse_args()
    out = Path(a.out)
    out.mkdir(parents=True, exist_ok=True)
    old = {}
    try:
        old = json.loads((out / "fx.json").read_text(encoding="utf-8"))
    except Exception:
        pass

    tickers = [sym(c) for c in CCY[1:]]
    daily = download(tickers, period="2y", interval="1d")
    intra = download(tickers, period=INTRA_DAYS, interval=INTRA_IV)

    res = {"daily": {}, "intra": {}, "last": {}}
    miss = []
    for c in CCY[1:]:
        t = sym(c)
        d, i = part(daily, t), part(intra, t)
        if d is None:
            miss.append(c)
            for k in ("daily", "intra", "last"):
                if c in old.get(k, {}):
                    res[k][c] = old[k][c]
            continue
        d = d.tail(DAILY_BARS)
        res["daily"][c] = [[ix.strftime("%Y-%m-%d"), sig(r.open), sig(r.high), sig(r.low), sig(r.close)]
                           for ix, r in d.iterrows()]
        if i is not None:
            idx = i.index.tz_convert("UTC") if i.index.tz is not None else i.index.tz_localize("UTC")
            res["intra"][c] = [[int(ix.timestamp()), sig(r.close)] for ix, r in zip(idx, i.itertuples())]
            lt, lp = res["intra"][c][-1]
        else:
            lt, lp = None, res["daily"][c][-1][4]
        res["last"][c] = {"p": lp, "t": lt}

    if not res["daily"]:
        print("一筆匯率都沒抓到。", file=sys.stderr)
        sys.exit(1)
    ts = [v["t"] for v in res["last"].values() if v.get("t")]
    payload = {
        "base": "USD",
        "ccy": CCY,
        "name": NAME,
        "src": "Yahoo Finance 國際外匯報價（經 yfinance 取得），非銀行牌告匯率",
        "quote_time": max(ts) if ts else None,  # 最新一筆報價的 UTC 秒數
        "intra_interval": INTRA_IV,
        "daily_cols": ["dt", "o", "h", "l", "c"],
        "missing": miss,
        **res,
    }
    (out / "fx.json").write_text(json.dumps(payload, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(f"匯率 {len(res['daily'])} 種，沒抓到：{miss}，最新報價 {payload['quote_time']}")


if __name__ == "__main__":
    main()
