"""每日更新觀察清單的股價與技術指標，寫入 app/stock-signals/data.json。

GitHub Actions 依 .github/workflows/update-stocks.yml 的排程執行。
要增減股票，改 scripts/watchlist.json 即可。
"""
import json
import math
import sys
from datetime import datetime, timezone, timedelta
from pathlib import Path

import pandas as pd

ROOT = Path(__file__).resolve().parent.parent
WATCHLIST = ROOT / "scripts" / "watchlist.json"
OUT = ROOT / "app" / "stock-signals" / "data.json"
TPE = timezone(timedelta(hours=8))
BARS_KEPT = 130  # 給頁面畫圖用的天數


def yahoo_symbol(sym, mkt):
    if mkt == "tw":
        return sym + ".TW"
    if mkt == "two":
        return sym + ".TWO"
    return sym


def indicators(df):
    """df 欄位：o h l c v，依日期排序。回傳加上指標欄位的 DataFrame。"""
    c, h, l, v = df["c"], df["h"], df["l"], df["v"]
    out = df.copy()
    for n in (5, 20, 60, 120):
        out[f"ma{n}"] = c.rolling(n).mean()
    # RSI 14（Wilder 平滑）
    d = c.diff()
    up = d.clip(lower=0).ewm(alpha=1 / 14, adjust=False).mean()
    dn = (-d.clip(upper=0)).ewm(alpha=1 / 14, adjust=False).mean()
    rs = up / dn.replace(0, math.nan)
    out["rsi"] = 100 - 100 / (1 + rs)
    out.loc[dn == 0, "rsi"] = 100
    # KD（9,3,3，台股常用算法）
    lo9, hi9 = l.rolling(9).min(), h.rolling(9).max()
    rsv = ((c - lo9) / (hi9 - lo9).replace(0, math.nan) * 100).fillna(50)
    k_vals, d_vals, k, dd = [], [], 50.0, 50.0
    for i, r in enumerate(rsv):
        if i >= 8:
            k = k * 2 / 3 + r / 3
            dd = dd * 2 / 3 + k / 3
        k_vals.append(k)
        d_vals.append(dd)
    out["k"], out["d"] = k_vals, d_vals
    # MACD（12,26,9）
    ema12 = c.ewm(span=12, adjust=False).mean()
    ema26 = c.ewm(span=26, adjust=False).mean()
    out["dif"] = ema12 - ema26
    out["dea"] = out["dif"].ewm(span=9, adjust=False).mean()
    out["osc"] = out["dif"] - out["dea"]
    # 布林通道（20, 2）
    sd = c.rolling(20).std()
    out["bbu"] = out["ma20"] + 2 * sd
    out["bbl"] = out["ma20"] - 2 * sd
    # 量比
    out["vr"] = v / v.rolling(20).mean()
    return out


def signals(x):
    """依最後兩天的指標給出訊號。每個訊號：(分數, 類別, 說明)。"""
    t, y = x.iloc[-1], x.iloc[-2]
    s = []

    def ok(*vals):
        return all(pd.notna(vv) for vv in vals)

    if ok(t.ma20, t.ma60):
        if t.c > t.ma20 > t.ma60:
            s.append((1, "趨勢", "均線多頭排列：收盤在月線之上，月線在季線之上"))
        elif t.c < t.ma20 < t.ma60:
            s.append((-1, "趨勢", "均線空頭排列：收盤在月線之下，月線在季線之下"))
    if ok(t.ma20, y.ma20):
        if y.c <= y.ma20 and t.c > t.ma20:
            s.append((1, "均線", "今天站上月線（20 日均線）"))
        elif y.c >= y.ma20 and t.c < t.ma20:
            s.append((-1, "均線", "今天跌破月線（20 日均線）"))
    if y.k <= y.d and t.k > t.d:
        s.append((1, "KD", "KD 黃金交叉" + ("，且在 30 以下的低檔" if t.k < 30 else "")))
    elif y.k >= y.d and t.k < t.d:
        s.append((-1, "KD", "KD 死亡交叉" + ("，且在 70 以上的高檔" if t.k > 70 else "")))
    if t.k > 80:
        s.append((0, "KD", f"K 值 {t.k:.0f}，進入 80 以上超買區，短線容易震盪"))
    elif t.k < 20:
        s.append((0, "KD", f"K 值 {t.k:.0f}，進入 20 以下超賣區，留意止跌訊號"))
    if ok(t.osc, y.osc):
        if y.osc <= 0 < t.osc:
            s.append((1, "MACD", "MACD 柱狀體翻正，動能轉強"))
        elif y.osc >= 0 > t.osc:
            s.append((-1, "MACD", "MACD 柱狀體翻負，動能轉弱"))
    if ok(t.rsi):
        if t.rsi >= 70:
            s.append((-1, "RSI", f"RSI {t.rsi:.0f}，70 以上偏過熱"))
        elif t.rsi <= 30:
            s.append((1, "RSI", f"RSI {t.rsi:.0f}，30 以下偏超賣"))
    if ok(t.bbu, t.bbl):
        if t.c > t.bbu:
            s.append((0, "布林", "收盤突破布林上軌，走勢強但乖離大"))
        elif t.c < t.bbl:
            s.append((0, "布林", "收盤跌破布林下軌，走勢弱但乖離大"))
    if ok(t.vr) and t.vr >= 1.5:
        s.append((1 if t.c > y.c else -1, "量能",
                  f"成交量是 20 日均量的 {t.vr:.1f} 倍，" + ("價漲量增" if t.c > y.c else "價跌量增")))
    return s


def verdict(score):
    if score >= 2:
        return "偏多"
    if score <= -2:
        return "偏空"
    return "中性"


def r(v, n=2):
    return None if v is None or (isinstance(v, float) and math.isnan(v)) else round(float(v), n)


def build_item(entry, df):
    x = indicators(df)
    t, y = x.iloc[-1], x.iloc[-2]
    sig = signals(x)
    score = sum(p for p, _, _ in sig)
    hi52 = x["h"].tail(250).max()
    lo52 = x["l"].tail(250).min()
    tail = x.tail(BARS_KEPT)
    cols = ["o", "h", "l", "c", "v", "ma20", "ma60", "k", "d", "dif", "dea", "osc"]
    bars = [[i.strftime("%Y-%m-%d")] + [r(row[cc], 4) for cc in cols] for i, row in tail.iterrows()]
    return {
        "sym": entry["sym"], "name": entry.get("name", entry["sym"]), "mkt": entry["mkt"],
        "date": x.index[-1].strftime("%Y-%m-%d"),
        "c": r(t.c, 4), "chg": r(t.c - y.c, 4), "pct": r((t.c / y.c - 1) * 100),
        "ma5": r(t.ma5), "ma20": r(t.ma20), "ma60": r(t.ma60), "ma120": r(t.ma120),
        "rsi": r(t.rsi, 1), "k": r(t.k, 1), "d": r(t.d, 1),
        "dif": r(t.dif, 3), "dea": r(t.dea, 3), "osc": r(t.osc, 3),
        "bbu": r(t.bbu), "bbl": r(t.bbl), "vr": r(t.vr),
        "hi52": r(hi52), "lo52": r(lo52),
        "score": score, "verdict": verdict(score),
        "signals": [{"p": p, "tag": g, "text": tx} for p, g, tx in sig],
        "cols": ["dt"] + cols, "bars": bars,
    }


def fetch(entries):
    import yfinance as yf
    syms = [yahoo_symbol(e["sym"], e["mkt"]) for e in entries]
    raw = yf.download(syms, period="1y", interval="1d", auto_adjust=False,
                      group_by="ticker", progress=False, threads=True)
    frames = {}
    for e, ys in zip(entries, syms):
        try:
            d = raw[ys] if len(syms) > 1 else raw
            d = d.rename(columns={"Open": "o", "High": "h", "Low": "l", "Close": "c", "Volume": "v"})
            d = d[["o", "h", "l", "c", "v"]].dropna(subset=["c"])
            if len(d) >= 30:
                frames[e["sym"]] = d
        except KeyError:
            pass
    return frames


def main():
    entries = json.loads(WATCHLIST.read_text(encoding="utf-8"))["stocks"]
    frames = fetch(entries)
    items, missing = [], []
    for e in entries:
        df = frames.get(e["sym"])
        if df is None:
            missing.append(e["sym"])
            continue
        items.append(build_item(e, df))
    if not items:
        print("沒有抓到任何資料，保留舊檔。", file=sys.stderr)
        sys.exit(1)
    data = {
        "updated": datetime.now(TPE).strftime("%Y-%m-%d %H:%M"),
        "source": "Yahoo Finance 日線資料（經 yfinance 取得）",
        "missing": missing,
        "items": items,
    }
    OUT.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(f"更新 {len(items)} 檔，缺 {len(missing)} 檔：{missing}")


if __name__ == "__main__":
    main()
