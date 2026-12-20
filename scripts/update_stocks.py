"""每天更新股價與技術指標。

GitHub Actions 依 .github/workflows/update-stocks.yml 的排程執行，一次更新一個市場：
- 台股收盤後更新台股上市、上櫃全部股票與 ETF
- 美股收盤後更新美股（NYSE、Nasdaq、NYSE American 等）全部股票與 ETF

輸出：
- app/stock-signals/data.json：自選清單（scripts/watchlist.json），含走勢資料
- <out>/u-tw.json、<out>/u-us.json：全市場摘要表
- <out>/d/<市場>_<代號>.json：每檔股票的走勢與指標
<out> 的內容會由 workflow 推到 data 分支，網頁從那裡讀。
"""
import argparse
import json
import math
import re
import sys
import time
from datetime import datetime, timezone, timedelta
from pathlib import Path

import pandas as pd
import requests

ROOT = Path(__file__).resolve().parent.parent
WATCHLIST = ROOT / "scripts" / "watchlist.json"
WATCH_OUT = ROOT / "app" / "stock-signals" / "data.json"
FCN_LIST = ROOT / "scripts" / "fcn_watchlist.json"
FCN_BARS = 300  # FCN 儀表板用的日線天數（顯示 250 天，多留一些算 52 週）
TPE = timezone(timedelta(hours=8))
BARS_KEPT = 250  # 給頁面畫圖用的天數（約一年）
UA = {"User-Agent": "Mozilla/5.0 (compatible; stock-signals/1.0)"}
SYM_OK = re.compile(r"^[A-Z0-9][A-Z0-9.\-]{0,9}$")


def yahoo_symbol(sym, mkt):
    if mkt == "tw":
        return sym + ".TW"
    if mkt == "two":
        return sym + ".TWO"
    return sym.replace(".", "-")


def key_of(e):
    return f"{e['mkt']}_{e['sym']}"


def group_of(mkt):
    return "us" if mkt == "us" else "tw"


# ---------- 股票清單 ----------

def get(url, timeout=60):
    r = requests.get(url, headers=UA, timeout=timeout)
    r.raise_for_status()
    return r


def tw_code_ok(code):
    # 4 碼是一般股票（含 0050 這類 4 碼 ETF）；00 開頭 5、6 碼是 ETF（含 B、L、R 等字尾）
    return bool(re.fullmatch(r"\d{4}", code) or re.fullmatch(r"00\d{3,4}[A-Z]?", code))


def tw_from_isin(mode, mkt):
    html = get(f"https://isin.twse.com.tw/isin/C_public.jsp?strMode={mode}").content.decode("cp950", "ignore")
    out = {}
    for code, name in re.findall(r"<td[^>]*>\s*([0-9A-Z]{4,6})\u3000([^<]+?)\s*</td>", html):
        if tw_code_ok(code):
            out[code] = {"sym": code, "name": name.strip(), "mkt": mkt}
    return out


def tw_universe():
    found = {}
    # 上市
    try:
        for it in get("https://openapi.twse.com.tw/v1/exchangeReport/STOCK_DAY_ALL").json():
            code, name = str(it.get("Code", "")).strip(), str(it.get("Name", "")).strip()
            if tw_code_ok(code):
                found[code] = {"sym": code, "name": name, "mkt": "tw"}
    except Exception as ex:
        print("上市清單（OpenAPI）失敗：", ex, file=sys.stderr)
    if sum(1 for v in found.values() if v["mkt"] == "tw") < 500:
        try:
            found.update(tw_from_isin(2, "tw"))
        except Exception as ex:
            print("上市清單（ISIN）失敗：", ex, file=sys.stderr)
    # 上櫃
    two = {}
    try:
        for it in get("https://www.tpex.org.tw/openapi/v1/tpex_mainboard_daily_close_quotes").json():
            code = str(it.get("SecuritiesCompanyCode") or it.get("Code") or "").strip()
            name = str(it.get("CompanyName") or it.get("CompanyAbbreviation") or it.get("Name") or "").strip()
            if tw_code_ok(code):
                two[code] = {"sym": code, "name": name, "mkt": "two"}
    except Exception as ex:
        print("上櫃清單（OpenAPI）失敗：", ex, file=sys.stderr)
    if len(two) < 300:
        try:
            two.update(tw_from_isin(4, "two"))
        except Exception as ex:
            print("上櫃清單（ISIN）失敗：", ex, file=sys.stderr)
    for code, v in two.items():
        found.setdefault(code, v)
    for v in found.values():
        v["etf"] = 1 if v["sym"].startswith("00") else 0
    return list(found.values())


US_BAD_NAME = re.compile(
    r"\b(warrants?|rights?|units?|preferred|pfd|notes? due|debentures?|subordinated|when[- ]issued|"
    r"perpetual|trust preferred|baby bonds?|senior notes?)\b", re.I)


def parse_pipe(text):
    lines = [ln for ln in text.splitlines() if ln and not ln.startswith("File Creation Time")]
    head = lines[0].split("|")
    return [dict(zip(head, ln.split("|"))) for ln in lines[1:]]


def us_universe():
    out = {}
    src = [("https://www.nasdaqtrader.com/dynamic/SymDir/nasdaqlisted.txt", "Symbol"),
           ("https://www.nasdaqtrader.com/dynamic/SymDir/otherlisted.txt", "ACT Symbol")]
    for url, col in src:
        try:
            rows = parse_pipe(get(url).text)
        except Exception as ex:
            print("美股清單失敗：", url, ex, file=sys.stderr)
            continue
        for it in rows:
            sym = (it.get(col) or "").strip().upper()
            name = (it.get("Security Name") or "").strip()
            if it.get("Test Issue") == "Y" or not SYM_OK.match(sym):
                continue
            if re.search(r"\.(U|W|WS|R|RT|WI)$", sym) or US_BAD_NAME.search(name):
                continue
            short = re.split(r"\s+-\s+", name)[0].strip()
            short = re.sub(r"\s*\b(New\s+)?(Common Stock|Common Shares|Ordinary Shares?)\b.*$", "", short, flags=re.I).strip() or sym
            out[sym] = {"sym": sym, "name": short, "mkt": "us", "etf": 1 if it.get("ETF") == "Y" else 0}
    return list(out.values())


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
    """依最後兩天的指標給出訊號。每個訊號：(分數, 類別, 說明, 代碼)。"""
    t, y = x.iloc[-1], x.iloc[-2]
    s = []

    def ok(*vals):
        return all(pd.notna(vv) for vv in vals)

    if ok(t.ma20, t.ma60):
        if t.c > t.ma20 > t.ma60:
            s.append((1, "趨勢", "均線多頭排列：收盤在月線之上，月線在季線之上", "bull"))
        elif t.c < t.ma20 < t.ma60:
            s.append((-1, "趨勢", "均線空頭排列：收盤在月線之下，月線在季線之下", "bear"))
    if ok(t.ma20, y.ma20):
        if y.c <= y.ma20 and t.c > t.ma20:
            s.append((1, "均線", "今天站上月線（20 日均線）", "up20"))
        elif y.c >= y.ma20 and t.c < t.ma20:
            s.append((-1, "均線", "今天跌破月線（20 日均線）", "dn20"))
    if y.k <= y.d and t.k > t.d:
        low = t.k < 30
        s.append((1, "KD", "KD 黃金交叉" + ("，且在 30 以下的低檔" if low else ""), "kdgL" if low else "kdg"))
    elif y.k >= y.d and t.k < t.d:
        high = t.k > 70
        s.append((-1, "KD", "KD 死亡交叉" + ("，且在 70 以上的高檔" if high else ""), "kddH" if high else "kdd"))
    if t.k > 80:
        s.append((0, "KD", f"K 值 {t.k:.0f}，進入 80 以上超買區，短線容易震盪", "kob"))
    elif t.k < 20:
        s.append((0, "KD", f"K 值 {t.k:.0f}，進入 20 以下超賣區，留意止跌訊號", "kos"))
    if ok(t.osc, y.osc):
        if y.osc <= 0 < t.osc:
            s.append((1, "MACD", "MACD 柱狀體翻正，動能轉強", "macdP"))
        elif y.osc >= 0 > t.osc:
            s.append((-1, "MACD", "MACD 柱狀體翻負，動能轉弱", "macdN"))
    if ok(t.rsi):
        if t.rsi >= 70:
            s.append((-1, "RSI", f"RSI {t.rsi:.0f}，70 以上偏過熱", "rsiH"))
        elif t.rsi <= 30:
            s.append((1, "RSI", f"RSI {t.rsi:.0f}，30 以下偏超賣", "rsiL"))
    if ok(t.bbu, t.bbl):
        if t.c > t.bbu:
            s.append((0, "布林", "收盤突破布林上軌，走勢強但乖離大", "bbU"))
        elif t.c < t.bbl:
            s.append((0, "布林", "收盤跌破布林下軌，走勢弱但乖離大", "bbL"))
    s += granville(x)
    s += fib_signals(x)
    if ok(t.vr) and t.vr >= 1.5:
        upd = t.c > y.c
        s.append((1 if upd else -1, "量能",
                  f"成交量是 20 日均量的 {t.vr:.1f} 倍，" + ("價漲量增" if upd else "價跌量增"), "volU" if upd else "volD"))
    return s


GV_BIAS = 15  # 葛蘭碧第 4、8 法則：與季線乖離超過 15% 視為乖離過大


def granville(x):
    """葛蘭碧八大法則，以季線（60 日均線）為準，只看今天是否觸發。"""
    if len(x) < 81:
        return []
    m, c, l, h = x["ma60"], x["c"], x["l"], x["h"]
    t, y = x.iloc[-1], x.iloc[-2]
    if any(pd.isna(v) for v in (t.ma60, y.ma60, m.iloc[-6], m.iloc[-11], m.iloc[-21])):
        return []
    s5 = t.ma60 - m.iloc[-6]           # 近 5 日季線斜率
    s20 = t.ma60 - m.iloc[-21]         # 近 20 日季線斜率
    was_dn = m.iloc[-11] < m.iloc[-21]  # 10～20 天前季線還在下彎
    was_up = m.iloc[-11] > m.iloc[-21]
    rising, falling = s5 > 0 and s20 > 0, s5 < 0 and s20 < 0
    bias = (t.c / t.ma60 - 1) * 100
    up_x = y.c <= y.ma60 and t.c > t.ma60
    dn_x = y.c >= y.ma60 and t.c < t.ma60
    c5, m5, l5, h5 = c.iloc[-6:-1], m.iloc[-6:-1], l.iloc[-6:], h.iloc[-6:]
    out = []
    # 買進訊號
    if up_x and was_dn and s5 >= 0:
        out.append((1, "葛蘭碧", "葛蘭碧買點 1：季線由下彎轉平或上揚，股價向上突破季線", "g1"))
    elif up_x and rising:
        out.append((1, "葛蘭碧", "葛蘭碧買點 2：季線仍上揚，股價短暫跌破後又站回季線（假跌破）", "g2"))
    elif rising and (c5 > m5).all() and t.c > t.ma60 and (l5.min() <= t.ma60 * 1.02) and t.c > y.c:
        out.append((1, "葛蘭碧", "葛蘭碧買點 3：季線上揚，股價回測季線附近未跌破，再度上漲", "g3"))
    if bias <= -GV_BIAS and t.c > y.c:
        out.append((1, "葛蘭碧", f"葛蘭碧買點 4：股價低於季線 {abs(bias):.0f}%，負乖離過大，今天出現反彈", "g4"))
    # 賣出訊號
    if dn_x and was_up and s5 <= 0:
        out.append((-1, "葛蘭碧", "葛蘭碧賣點 5：季線由上揚轉平或下彎，股價向下跌破季線", "g5"))
    elif dn_x and falling:
        out.append((-1, "葛蘭碧", "葛蘭碧賣點 6：季線仍下彎，股價短暫站上後又跌回季線（假突破）", "g6"))
    elif falling and (c5 < m5).all() and t.c < t.ma60 and (h5.max() >= t.ma60 * 0.98) and t.c < y.c:
        out.append((-1, "葛蘭碧", "葛蘭碧賣點 7：季線下彎，股價反彈到季線附近未站上，再度下跌", "g7"))
    if bias >= GV_BIAS and t.c < y.c:
        out.append((-1, "葛蘭碧", f"葛蘭碧賣點 8：股價高於季線 {bias:.0f}%，正乖離過大，今天開始拉回", "g8"))
    return out


FIB_DAYS = 250          # 費波納契以近一年（約 250 個交易日）的最高、最低收盤價計算
FIB_R = [0.236, 0.382, 0.5, 0.618, 0.786]
FIB_KEY = (0.382, 0.5, 0.618)
FIB_NEAR = 1.5          # 收盤或當日低／高點距離關鍵位 1.5% 以內算「到達」


def fib_levels(x):
    w = x.tail(FIB_DAYS)
    if len(w) < 40:
        return None
    # 用收盤價的最高、最低點（不看上下影線），避免單日長影線拉高或壓低回檔位
    hi, lo = w["c"].max(), w["c"].min()
    if pd.isna(hi) or pd.isna(lo) or lo <= 0 or hi / lo < 1.1:
        return None
    hd, ld = w["c"].idxmax(), w["c"].idxmin()
    up = hd > ld  # 先低後高：上漲波段，看回檔支撐；先高後低：下跌波段，看反彈壓力
    # 不論漲跌一律以收盤低點為 0、收盤高點為 1，比例由下往上計算
    lv = [(rr, lo + (hi - lo) * rr) for rr in FIB_R]
    return {"up": up, "hi": hi, "lo": lo, "hd": hd, "ld": ld, "lv": lv}


def fib_signals(x):
    f = fib_levels(x)
    if not f:
        return []
    t, y = x.iloc[-1], x.iloc[-2]
    out = []
    for rr, p in f["lv"]:
        if rr not in FIB_KEY:
            continue
        if f["up"] and t.c >= p * 0.995 and min(t.l, t.c) <= p * (1 + FIB_NEAR / 100) and t.c > y.c:
            out.append((1, "費波納契", f"回檔到費波納契 {rr:g} 支撐（{p:.4g}）附近，今天止跌收紅", "fibS"))
            break
        if not f["up"] and t.c <= p * 1.005 and max(t.h, t.c) >= p * (1 - FIB_NEAR / 100) and t.c < y.c:
            out.append((-1, "費波納契", f"反彈到費波納契 {rr:g} 壓力（{p:.4g}）附近，今天轉弱收黑", "fibR"))
            break
    return out


def verdict(score):
    if score >= 2:
        return "偏多"
    if score <= -2:
        return "偏空"
    return "中性"


def r(v, n=2):
    if v is None:
        return None
    v = float(v)
    return None if math.isnan(v) or math.isinf(v) else round(v, n)


def build(entry, df):
    """回傳 (完整資料, 摘要列)。"""
    x = indicators(df)
    t, y = x.iloc[-1], x.iloc[-2]
    sig = signals(x)
    score = sum(p for p, _, _, _ in sig)
    hi52 = x["h"].tail(250).max()
    lo52 = x["l"].tail(250).min()
    tail = x.tail(BARS_KEPT)
    cols = ["o", "h", "l", "c", "v", "ma20", "ma60", "k", "d", "dif", "dea", "osc"]
    pdp = 2 if t.c >= 10 else 3 if t.c >= 1 else 4
    dp = {"o": pdp, "h": pdp, "l": pdp, "c": pdp, "v": 0, "ma20": pdp, "ma60": pdp,
          "k": 1, "d": 1, "dif": pdp + 1, "dea": pdp + 1, "osc": pdp + 1}
    bars = []
    for i, row in tail.iterrows():
        vals = [r(row[cc], dp[cc]) for cc in cols]
        vals[4] = None if vals[4] is None else int(vals[4])
        bars.append([i.strftime("%Y-%m-%d")] + vals)
    item = {
        "sym": entry["sym"], "name": entry.get("name") or entry["sym"], "mkt": entry["mkt"],
        "date": x.index[-1].strftime("%Y-%m-%d"),
        "c": r(t.c, 4), "chg": r(t.c - y.c, 4), "pct": r((t.c / y.c - 1) * 100),
        "ma5": r(t.ma5), "ma20": r(t.ma20), "ma60": r(t.ma60), "ma120": r(t.ma120),
        "rsi": r(t.rsi, 1), "k": r(t.k, 1), "d": r(t.d, 1),
        "dif": r(t.dif, 3), "dea": r(t.dea, 3), "osc": r(t.osc, 3),
        "bbu": r(t.bbu), "bbl": r(t.bbl), "vr": r(t.vr),
        "hi52": r(hi52), "lo52": r(lo52),
        "score": score, "verdict": verdict(score),
        "signals": [{"p": p, "tag": g, "text": tx, "code": cd} for p, g, tx, cd in sig],
        "cols": ["dt"] + cols, "bars": bars,
    }
    f = fib_levels(x)
    if f:
        item["fib"] = {"dir": "up" if f["up"] else "down", "hi": r(f["hi"], pdp), "lo": r(f["lo"], pdp),
                       "hd": f["hd"].strftime("%Y-%m-%d"), "ld": f["ld"].strftime("%Y-%m-%d"),
                       "days": FIB_DAYS, "lv": [[rr, r(p, pdp)] for rr, p in f["lv"]]}
    item["bias60"] = r((t.c / t.ma60 - 1) * 100) if pd.notna(t.ma60) and t.ma60 else None
    def close_on(day):
        w = x["c"][x.index <= pd.Timestamp(day)]
        return float(w.iloc[-1]) if len(w) else None
    val = val_of(entry.get("val"), float(t.c), close_on)
    if val:
        item["val"] = val
    c = x["c"]
    back = lambda k: c.iloc[-1 - k] if len(c) > k else None
    w = (t.c / back(5) - 1) * 100 if back(5) else None
    m = (t.c / back(21) - 1) * 100 if back(21) else None
    rng = (t.h - t.l) / y.c * 100 if y.c else None
    if pd.notna(t.ma20) and pd.notna(t.ma60):
        trend = 1 if t.c > t.ma20 > t.ma60 else -1 if t.c < t.ma20 < t.ma60 else 0
    else:
        trend = None
    tv = (x["c"] * x["v"]).tail(20).mean()
    row = [entry["sym"], item["name"], entry["mkt"], entry.get("etf", 0), item["date"],
           item["c"], item["pct"], r(w), r(m), r(rng), trend, item["k"], item["d"], item["rsi"],
           item["osc"], item["vr"], r(tv, 0), item["hi52"], item["lo52"], item["ma20"], item["ma60"],
           score, [cd for _, _, _, cd in sig], val["pe"] if val else None,
           (val["pes"] if val else None), (val.get("eps") if val else None)]
    return item, row


ROW_COLS = ["sym", "name", "mkt", "etf", "date", "c", "pct", "w", "m", "rng", "trend", "k", "d", "rsi",
            "osc", "vr", "tv", "hi52", "lo52", "ma20", "ma60", "score", "sig", "pe", "pes", "eps"]


# ---------- 下載 ----------

MIN_BARS = 30        # 一般股票至少要 30 個交易日才列入
MIN_BARS_WATCH = 10  # 自選清單裡剛上市的股票（例如 Anthropic）放寬到 10 天，長天期指標資料不夠的先空白


def extract(raw, ys, multi, need=MIN_BARS):
    try:
        d = raw[ys] if multi else raw
    except KeyError:
        return None
    d = d.rename(columns={"Open": "o", "High": "h", "Low": "l", "Close": "c", "Volume": "v"})
    if "c" not in d:
        return None
    d = d[["o", "h", "l", "c", "v"]].dropna(subset=["c"])
    d = d[d["c"] > 0]
    return d if len(d) >= need else None


def fetch(entries, chunk=150, period="1y"):
    import yfinance as yf
    frames, todo = {}, list(entries)
    for attempt in range(2):
        missing = []
        for i in range(0, len(todo), chunk):
            part = todo[i:i + chunk]
            syms = [yahoo_symbol(e["sym"], e["mkt"]) for e in part]
            raw = None
            for tries in range(3):
                try:
                    raw = yf.download(syms, period=period, interval="1d", auto_adjust=False,
                                      group_by="ticker", progress=False, threads=True)
                    break
                except Exception as ex:
                    print("下載失敗，稍後重試：", ex, file=sys.stderr)
                    time.sleep(30 * (tries + 1))
            multi = raw is not None and isinstance(raw.columns, pd.MultiIndex)
            for e, ys in zip(part, syms):
                d = extract(raw, ys, multi, MIN_BARS_WATCH if e.get("_watch") else MIN_BARS) if raw is not None and not raw.empty else None
                if d is None:
                    missing.append(e)
                else:
                    frames[key_of(e)] = d
            print(f"  {min(i + chunk, len(todo))}/{len(todo)}，已取得 {len(frames)} 檔", flush=True)
            time.sleep(1)
        if not missing or attempt == 1:
            break
        print(f"重試沒抓到的 {len(missing)} 檔", flush=True)
        time.sleep(60)
        todo, chunk = missing, 50
    return frames


# ---------- 本益比 ----------

def num(v):
    try:
        v = float(str(v).replace(",", "").strip())
    except (TypeError, ValueError):
        return None
    return None if math.isnan(v) or math.isinf(v) else v


def pick(d, *names):
    low = {str(k).lower(): v for k, v in d.items()}
    for n in names:
        if n.lower() in low:
            return low[n.lower()]
    return None


def roc_date(v):
    """證交所、櫃買中心的日期是民國年，例如 1151218 → 2026-12-18。"""
    d = re.sub(r"\D", "", str(v or ""))
    if len(d) == 7:
        return f"{int(d[:3]) + 1911}-{d[3:5]}-{d[5:]}"
    if len(d) == 8:
        return f"{d[:4]}-{d[4:6]}-{d[6:]}"
    return None


def val_tw():
    """台股本益比：證交所（上市）與櫃買中心（上櫃）每日公布的本益比、殖利率、股價淨值比。"""
    out = {}
    src = [("tw", "https://openapi.twse.com.tw/v1/exchangeReport/BWIBBU_ALL",
            ("Code",), ("PEratio", "PEratio(倍)"), ("DividendYield",), ("PBratio",)),
           ("two", "https://www.tpex.org.tw/openapi/v1/tpex_mainboard_peratio_analysis",
            ("SecuritiesCompanyCode", "Code"), ("PriceEarningRatio", "PEratio"), ("YieldRatio", "DividendYield"),
            ("PriceBookRatio", "PBratio"))]
    for mkt, url, kc, kp, ky, kb in src:
        try:
            rows = get(url).json()
        except Exception as ex:
            print(f"{mkt} 本益比下載失敗：", ex, file=sys.stderr)
            continue
        n = 0
        for it in rows:
            code = str(pick(it, *kc) or "").strip()
            if not code:
                continue
            pe = num(pick(it, *kp))
            out[f"{mkt}_{code}"] = {"pe": pe if pe and pe > 0 else None, "dy": num(pick(it, *ky)),
                                     "pb": num(pick(it, *kb)), "src": "twse" if mkt == "tw" else "tpex",
                                     "vd": roc_date(pick(it, "Date"))}
            n += pe is not None and pe > 0
        print(f"{mkt} 本益比：{len(rows)} 檔，其中 {n} 檔有本益比", flush=True)
        if rows:
            print("  欄位：", list(rows[0].keys()), flush=True)
    return out


def val_us(entries, chunk=150):
    """美股本益比：Yahoo Finance 報價資料的近四季本益比（trailingPE）、近四季 EPS 與預估本益比。"""
    out = {}
    try:
        from yfinance.data import YfData
        yd = YfData()
    except Exception as ex:
        print("美股本益比：yfinance 無法使用", ex, file=sys.stderr)
        return out
    syms = {yahoo_symbol(e["sym"], e["mkt"]): key_of(e) for e in entries}
    fields = "trailingPE,forwardPE,epsTrailingTwelveMonths,priceToBook,quoteType"

    def batch(part):
        for tries in range(4):
            try:
                return yd.get_raw_json("https://query1.finance.yahoo.com/v7/finance/quote",
                                       params={"symbols": ",".join(part), "fields": fields})
            except Exception as ex:
                print("美股本益比下載失敗，稍後重試：", ex, file=sys.stderr)
                # 通常是 Yahoo 的登入憑證過期或被限速：清掉重拿，等久一點
                for a in ("_crumb", "_cookie"):
                    if hasattr(yd, a):
                        setattr(yd, a, None)
                time.sleep(30 * (tries + 1))
        return None

    todo = list(syms)
    for rnd in range(2):  # 第二輪只補第一輪沒拿到的
        for i in range(0, len(todo), chunk):
            res = batch(todo[i:i + chunk])
            for q in ((res or {}).get("quoteResponse") or {}).get("result") or []:
                k = syms.get(q.get("symbol"))
                if not k:
                    continue
                pe, eps = num(q.get("trailingPE")), num(q.get("epsTrailingTwelveMonths"))
                out[k] = {"pe": pe if pe and pe > 0 else None, "eps": eps, "fpe": num(q.get("forwardPE")),
                          "pb": num(q.get("priceToBook")), "src": "yahoo"}
            time.sleep(1)
        got = set(out)
        todo = [ys for ys, k in syms.items() if k not in got]
        if not todo or rnd == 1:
            break
        print(f"美股本益比：第一輪沒拿到 {len(todo)} 檔，一分鐘後補抓", flush=True)
        time.sleep(60)
        chunk = 100
    n = sum(1 for v in out.values() if v["pe"])
    print(f"美股本益比：取得 {len(out)}/{len(syms)} 檔，其中 {n} 檔有本益比", flush=True)
    return out


def val_of(v, price, close_on=None):
    """整理成頁面用的欄位。本益比一律用「最新收盤價 ÷ 近四季 EPS」自己算，跟表格股價同一天。
    美股 EPS 用 Yahoo 的近四季 EPS；台股用交易所公布當天的收盤價 ÷ 公布的本益比換算回近四季 EPS。
    pes：ok 有本益比、loss 近四季虧損、na 沒有資料。"""
    if not v:
        return None
    eps = v.get("eps")
    src_pe = v.get("pe")
    if eps is None and src_pe:
        base = close_on(v.get("vd")) if (close_on and v.get("vd")) else None
        eps = (base or price) / src_pe if (base or price) else None
    pe = price / eps if (eps and eps > 0 and price) else None
    if pe:
        pes = "ok"
    elif eps is not None and eps <= 0:
        pes = "loss"
    else:
        pes = "na"
    d = {"pe": r(pe), "pes": pes, "src": v.get("src")}
    if eps is not None:
        d["eps"] = r(eps, 4)
    for k in ("fpe", "pb", "dy"):
        if v.get(k) is not None:
            d[k] = r(v[k])
    if d.get("fpe") is not None and d["fpe"] <= 0:
        d["fpe"] = None
    if v.get("vd"):
        d["vd"] = v["vd"]
    return d


# ---------- 主程式 ----------

def load_json(p):
    try:
        return json.loads(Path(p).read_text(encoding="utf-8"))
    except Exception:
        return None


def dump(p, obj):
    Path(p).parent.mkdir(parents=True, exist_ok=True)
    Path(p).write_text(json.dumps(obj, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--market", choices=["all", "tw", "us", "watch"], default="all")
    ap.add_argument("--out", default=str(ROOT / "data-out"))
    ap.add_argument("--limit", type=int, default=0, help="測試用：每個市場只抓前幾檔")
    a = ap.parse_args()
    out = Path(a.out)
    now = datetime.now(TPE).strftime("%Y-%m-%d %H:%M")
    watch = json.loads(WATCHLIST.read_text(encoding="utf-8"))["stocks"]
    for e in watch:
        e.setdefault("etf", 1 if e["mkt"] != "us" and e["sym"].startswith("00") else 0)
        e["_watch"] = 1
    groups = {"all": ["tw", "us"], "tw": ["tw"], "us": ["us"], "watch": []}[a.market]

    universes, olds = {}, {}
    for g in groups:
        old = load_json(out / f"u-{g}.json")
        olds[g] = {f"{rw[2]}_{rw[0]}": rw for rw in (old or {}).get("rows", [])}
        uni = tw_universe() if g == "tw" else us_universe()
        need = 1000 if g == "tw" else 3000
        if len(uni) < need:
            print(f"{g} 清單只取得 {len(uni)} 檔，改用上次的清單", file=sys.stderr)
            if olds[g]:
                uni = [{"sym": rw[0], "name": rw[1], "mkt": rw[2], "etf": rw[3]} for rw in olds[g].values()]
        # 自選清單一定要在裡面，名稱用自選清單的
        names = {key_of(e): e for e in watch if group_of(e["mkt"]) == g}
        uni = [names.pop(key_of(e), e) for e in uni] + list(names.values())
        uni = [e for e in uni if SYM_OK.match(e["sym"])]
        if a.limit:
            uni = uni[:a.limit] + [e for e in watch if group_of(e["mkt"]) == g and e not in uni[:a.limit]]
        universes[g] = uni
        print(f"{g}：{len(uni)} 檔", flush=True)

    todo = {key_of(e): e for g in groups for e in universes[g]}
    for e in watch:
        todo.setdefault(key_of(e), e)
    t0 = time.time()
    frames = fetch(list(todo.values()))
    print(f"下載完成，{len(frames)}/{len(todo)} 檔，用了 {time.time() - t0:.0f} 秒", flush=True)

    t0 = time.time()
    vals = {}
    if any(group_of(e["mkt"]) == "tw" for e in todo.values()):
        vals.update(val_tw())
    us_e = [e for k, e in todo.items() if e["mkt"] == "us" and k in frames]
    if us_e:
        vals.update(val_us(us_e))
    for k, e in todo.items():
        if k in vals:
            e["val"] = vals[k]
    print(f"本益比下載完成，用了 {time.time() - t0:.0f} 秒", flush=True)

    items = {}
    for k, df in frames.items():
        try:
            items[k] = build(todo[k], df)
        except Exception as ex:
            print("計算失敗：", k, ex, file=sys.stderr)

    for g in groups:
        rows, missing, fresh = [], [], 0
        keep = set()
        for e in universes[g]:
            k = key_of(e)
            if k in items:
                item, row = items[k]
                dump(out / "d" / f"{k}.json", item)
                rows.append(row)
                fresh += 1
                keep.add(k)
            elif k in olds[g]:
                rows.append(olds[g][k])  # 這次沒抓到，沿用上次
                keep.add(k)
                missing.append(e["sym"])
            else:
                missing.append(e["sym"])
        if not fresh:
            print(f"{g} 一檔都沒抓到，保留舊資料", file=sys.stderr)
            continue
        for f in (out / "d").glob("*.json"):
            if group_of(f.stem.split("_", 1)[0]) == g and f.stem not in keep:
                f.unlink()
        dump(out / f"u-{g}.json", {"updated": now, "market": g, "count": len(rows), "fresh": fresh,
                                    "missing": missing[:200], "cols": ROW_COLS, "rows": rows})
        print(f"{g}：寫入 {len(rows)} 檔（本次更新 {fresh}，沒抓到 {len(missing)}）", flush=True)

    old_watch = {key_of(i): i for i in (load_json(WATCH_OUT) or {}).get("items", [])}
    witems, wmiss = [], []
    for e in watch:
        k = key_of(e)
        if k in items:
            witems.append(items[k][0])
        elif k in old_watch:
            witems.append(old_watch[k])
            wmiss.append(e["sym"])
        else:
            wmiss.append(e["sym"])
    if not witems:
        print("自選清單沒有任何資料。", file=sys.stderr)
        sys.exit(1)
    dump(WATCH_OUT, {"updated": now, "source": "Yahoo Finance 日線資料（經 yfinance 取得）",
                     "missing": wmiss, "items": witems})
    print(f"自選清單 {len(witems)} 檔，沒抓到：{wmiss}")
    build_fcn(out, now)


def build_fcn(out, now):
    """FCN／ELN 儀表板用：清單裡每檔最近 300 個交易日的日線。"""
    lst = json.loads(FCN_LIST.read_text(encoding="utf-8"))["stocks"]
    entries = [{"sym": e["sym"], "mkt": "us", "note": e.get("note", "")} for e in lst]
    frames = fetch(entries, chunk=60, period="2y")
    old = {i["sym"]: i for i in (load_json(out / "fcn.json") or {}).get("items", [])}
    items, miss = [], []
    for e in entries:
        df = frames.get(key_of(e))
        if df is None:
            if e["sym"] in old:
                items.append({**old[e["sym"]], "note": e["note"]})
            miss.append(e["sym"])
            continue
        df = df.tail(FCN_BARS)
        c = float(df["c"].iloc[-1])
        dp = 2 if c >= 10 else 3 if c >= 1 else 4
        bars = [[i.strftime("%Y-%m-%d"), r(row.o, dp), r(row.h, dp), r(row.l, dp), r(row.c, dp),
                 None if pd.isna(row.v) else int(row.v)] for i, row in df.iterrows()]
        items.append({"sym": e["sym"], "note": e["note"], "bars": bars})
    if not items:
        print("FCN 清單沒有任何資料。", file=sys.stderr)
        return
    dump(out / "fcn.json", {"updated": now, "cols": ["dt", "o", "h", "l", "c", "v"], "missing": miss, "items": items})
    print(f"FCN 清單 {len(items)} 檔，沒抓到：{miss}")


if __name__ == "__main__":
    main()
