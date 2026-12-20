"""每天更新本季精選基金的走勢與分析。

GitHub Actions 依 .github/workflows/update-funds.yml 執行（Eric 2026/12/20 同意新增）。
只讀公開資料，不登入：
  - 基金淨值：MoneyDJ 淨值走勢資料（tBCDNavList），基金清單在 scripts/funds_config.json
  - 台股加權指數：證交所每月收盤指數
  - 標普 500：FRED 的 SP500（價格指數，不含股息）
輸出 <out>/funds.json，由 workflow 推到 funds 分支，網頁從 raw.githubusercontent.com 讀取。
<out>/cache/ 存歷史資料，某個來源當天抓不到時沿用上一份。
"""
import argparse
import csv
import io
import json
import math
import re
import sys
import time
import urllib.request
from datetime import date, datetime, timedelta, timezone
from pathlib import Path

TPE = timezone(timedelta(hours=8))
UA = ("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
      "(KHTML, like Gecko) Chrome/124.0 Safari/537.36")
START = date(2017, 12, 1)
BASE = date(2000, 1, 1)
LOG = []


def log(*a):
    s = " ".join(str(x) for x in a)
    print(s, file=sys.stderr)
    LOG.append(s)


def get(url, referer=None, tries=3, timeout=40):
    h = {"User-Agent": UA, "Accept-Language": "zh-TW,zh;q=0.9,en;q=0.5"}
    if referer:
        h["Referer"] = referer
    last = None
    for i in range(tries):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=h), timeout=timeout) as r:
                return r.read()
        except Exception as ex:  # 網路偶爾不穩，等一下再試
            last = ex
            time.sleep(4 * (i + 1))
    log("抓取失敗", url, repr(last))
    return None


def text(b):
    if b is None:
        return ""
    for enc in ("utf-8", "cp950", "big5"):
        try:
            return b.decode(enc)
        except UnicodeDecodeError:
            pass
    return b.decode("utf-8", "replace")


def pdate(s):
    s = s.strip()
    m = re.match(r"^(\d{2,4})[/-](\d{1,2})[/-](\d{1,2})$", s)
    if m:
        y, mo, d = int(m.group(1)), int(m.group(2)), int(m.group(3))
        if y < 1911:  # 民國年
            y += 1911
        return date(y, mo, d)
    m = re.match(r"^(\d{4})(\d{2})(\d{2})$", s)
    if m:
        return date(int(m.group(1)), int(m.group(2)), int(m.group(3)))
    return None


def num(s):
    try:
        v = float(str(s).replace(",", "").strip())
        return v if math.isfinite(v) else None
    except (TypeError, ValueError):
        return None


# ---------- 資料來源 ----------

def mdj_page(code, dom):
    path = "yp010000" if dom else "yp010001"
    url = f"https://www.moneydj.com/funddj/ya/{path}.djhtm?a={code}"
    t = text(get(url))
    m = re.search(r"<title>(.*?)</title>", t, re.S | re.I)
    return url, (m.group(1).strip() if m else "")


def _bcd(a, d0, d1, ref):
    url = (f"https://www.moneydj.com/funddj/bcd/tBCDNavList.djbcd?a={a}"
           f"&B={d0.year}-{d0.month}-{d0.day}&C={d1.year}-{d1.month}-{d1.day}&D=")
    t = text(get(url, referer=ref)).strip()
    parts = t.split()
    out = {}
    if len(parts) >= 2:
        for d, v in zip(parts[0].split(","), parts[1].split(",")):
            dd, vv = pdate(d), num(v)
            if dd and vv and vv > 0:
                out[dd.isoformat()] = vv
    return out, t[:80]


def mdj_navs(code, dom, today):
    """境內基金直接用代碼；境外基金的代碼寫法不同，依序試幾種，記下哪一種有資料。"""
    path = "yp010000" if dom else "yp010001"
    ref = f"https://www.moneydj.com/funddj/ya/{path}.djhtm?a={code}"
    variants = [code] if dom else [code, code.lower(), code + ".OT", code.lower() + ".ot"]
    for a in variants:
        got, head = _bcd(a, START, today, ref)
        if not got:  # 有些代碼一次只給較短的區間，改成分年抓
            for y in range(START.year, today.year + 1):
                part, _ = _bcd(a, max(START, date(y, 1, 1)), min(today, date(y, 12, 31)), ref)
                got.update(part)
                if y == START.year + 1 and not got:
                    break
        log("MoneyDJ 淨值", a, "筆數", len(got), "" if got else repr(head))
        if got:
            return got
        time.sleep(1)
    return {}


def resolve_code(f):
    """依序試設定裡的代碼，網頁標題要有基金名稱的關鍵字才採用。"""
    dom = bool(f.get("dom"))
    for code in f["mdj"]:
        url, title = mdj_page(code, dom)
        ok = f["expect"] in title and (not f.get("expect2") or f["expect2"].replace(" ", "") in title.replace(" ", ""))
        log("MoneyDJ 代碼", code, "OK" if ok else "不符", title[:80])
        if ok:
            return code
        time.sleep(1)
    return None


# ---------- 境外基金：MoneyDJ 近 30 天淨值 + Yahoo Finance 歷史淨值 ----------
# MoneyDJ 的淨值走勢資料只給境內基金；境外基金的歷史改從 Yahoo Finance（經 yfinance）抓，
# 並用 MoneyDJ 網頁上近 30 天的淨值核對，日期重疊處差距要在 0.5% 以內才採用，確保是同一個級別。

def mdj_recent(code, dom, today):
    path = "yp010000" if dom else "yp010001"
    t = text(get(f"https://www.moneydj.com/funddj/ya/{path}.djhtm?a={code}"))
    out, y, prev = {}, today.year, None
    for mm, dd, v in re.findall(r">\s*(\d{2})/(\d{2})\s*</td>\s*<td[^>]*>\s*([\d.,]+)\s*</td>", t):
        m, d = int(mm), int(dd)
        if prev and (m, d) > prev:  # 往回跨年
            y -= 1
        prev = (m, d)
        try:
            dt_ = date(y, m, d)
        except ValueError:
            continue
        if dt_ > today:
            dt_ = date(y - 1, m, d)
        vv = num(v)
        if vv:
            out[dt_.isoformat()] = vv
    return out


def yahoo_hist(sym, start):
    import yfinance as yf
    for i in range(3):
        try:
            h = yf.Ticker(sym).history(start=start.isoformat(), auto_adjust=False, actions=False)
            if h is not None and not h.empty:
                return {ix.date().isoformat(): float(v) for ix, v in h["Close"].items() if v == v and v > 0}
        except Exception as ex:
            log("Yahoo 下載失敗", sym, repr(ex)[:120])
        time.sleep(5 * (i + 1))
    return {}


def match(a, b):
    common = sorted(set(a) & set(b))
    if len(common) < 5:
        return None
    diffs = sorted(abs(a[k] / b[k] - 1) for k in common)
    return diffs[len(diffs) // 2]


def mdj_isin(code):
    t = text(get(f"https://www.moneydj.com/funddj/yp/yp011001.djhtm?a={code}"))
    m = re.search(r"ISIN[^<]*</t[dh]>\s*<td[^>]*>\s*([A-Z]{2}[A-Z0-9]{9}\d)", t) or re.search(r"\b((?:LU|IE|GB)[A-Z0-9]{9}\d)\b", t)
    return m.group(1) if m else None


def yahoo_symbol(f, recent, code):
    import yfinance as yf
    seen = []
    for sym in f.get("ysym", []):
        h = yahoo_hist(sym, date.today() - timedelta(days=60))
        mm = match(h, recent) if h else None
        log("Yahoo 指定代號", sym, "筆數", len(h), "中位差距", None if mm is None else round(mm * 100, 3))
        if mm is not None and mm < 0.005:
            return sym
    isin = f.get("isin") or mdj_isin(code)
    log(f["short"], "ISIN", isin)
    for q in ([isin] if isin else []) + f.get("yq", []):
        try:
            res = yf.Search(q, max_results=15).quotes
            log("Yahoo 搜尋", q, "結果", len(res))
        except Exception as ex:
            log("Yahoo 搜尋失敗", q, repr(ex)[:120])
            continue
        for r in res:
            sym = r.get("symbol")
            if not sym or sym in seen or r.get("quoteType") not in ("MUTUALFUND", "ETF", None):
                continue
            seen.append(sym)
            h = yahoo_hist(sym, date.today() - timedelta(days=60))
            mm = match(h, recent) if h else None
            log("Yahoo 候選", sym, (r.get("longname") or r.get("shortname") or "")[:70], "中位差距", None if mm is None else round(mm * 100, 3))
            if mm is not None and mm < 0.005:
                return sym
            time.sleep(1)
    return None


# ---------- 持股與配置（MoneyDJ 手機版持股頁） ----------

def _pairs_after(t, key):
    """在 key 之後找 JS 圖表資料，回傳 [(名稱, 比例)]。"""
    i = t.find(key)
    if i < 0:
        return []
    seg = t[i:i + 6000]
    out = []
    m1 = re.search(r"categories\s*:\s*\[(.*?)\]", seg, re.S)
    m2 = re.search(r"data\s*:\s*\[(.*?)\]", seg, re.S)
    if m1 and m2:
        labs = re.findall(r"['\"]([^'\"]+)['\"]", m1.group(1))
        vals = [num(x) for x in re.split(r",", re.sub(r"[{}\s]|y:", "", m2.group(1))) if x]
        out = [(a, v) for a, v in zip(labs, vals) if v is not None]
    if not out:
        for a, v in re.findall(r"\[\s*['\"]([^'\"<>]{1,20})['\"]\s*,\s*([\d.]+)\s*\]", seg):
            out.append((a, float(v)))
    if not out:
        for a, v in re.findall(r"name\s*:\s*['\"]([^'\"<>]{1,20})['\"]\s*,\s*y\s*:\s*([\d.]+)", seg):
            out.append((a, float(v)))
    return out


def mdj_holdings(code, dom):
    page = "a4" if dom else "b4"
    t = text(get(f"https://m.moneydj.com/{page}.aspx?a={code}"))
    res = {}
    for key, name, dim in (("依產業", "ind", "IndustryClass"), ("依區域", "reg", "AreaClass")):
        if key not in t:
            continue
        pr = mdj_alloc(code, dim)
        if pr:
            d = re.search(key + r"\(資料日期[:：](\d{4}/\d{2}/\d{2})", t)
            res[name] = {"date": d.group(1) if d else "", "items": sorted(pr, key=lambda x: -x[1])[:12]}
        time.sleep(0.5)
    rows = re.findall(r"<td[^>]*>\s*([^<>]{2,80}?),([^<>,]{1,12}),([^<>,]{1,12})\s*</td>\s*<td[^>]*>\s*([\d.]+)\s*</td>", t)
    if rows:
        d = re.search(r"持股明細\(資料日期[:：](\d{4}/\d{2}/\d{2})", t)
        res["top"] = {"date": d.group(1) if d else "", "items": [(n.strip(), float(v), ind.strip(), c.strip()) for n, ind, c, v in rows[:10]]}
    log("持股頁", code, {k: len(v["items"]) for k, v in res.items()})
    return res


def mdj_alloc(code, dim):
    """MoneyDJ 手機版持股圖的資料（IndustryClass 產業、AreaClass 區域）。"""
    url = f"https://m.moneydj.com/MobileDJDataService.svc/getFundStockHoldingChartData/{code}/{dim}"
    raw = text(get(url, referer=f"https://m.moneydj.com/b4.aspx?a={code}")).strip()
    try:
        j = json.loads(raw)
    except ValueError:
        log("配置資料不是 JSON", code, dim, raw[:200])
        return []
    if isinstance(j, dict) and isinstance(j.get("chartData"), list):
        out = []
        for it in j["chartData"]:
            lab, v = it.get("V1"), it.get("V2")
            v = num(v[0] if isinstance(v, list) and v else v)
            if lab and v is not None and v > 0:
                out.append((str(lab).strip(), v))
        if out:
            return out
    if isinstance(j, dict):
        for k in ("d", "Data", "data", "Result", "result"):
            if k in j:
                j = j[k]
                break
    if isinstance(j, str):
        try:
            j = json.loads(j)
        except ValueError:
            pass
    out = []
    if isinstance(j, list):
        for it in j:
            lab = val = None
            if isinstance(it, dict):
                for v in it.values():
                    if lab is None and isinstance(v, str) and num(v) is None and v.strip():
                        lab = v.strip()
                    elif val is None and num(v) is not None and not isinstance(v, bool):
                        val = num(v)
            elif isinstance(it, (list, tuple)) and len(it) >= 2:
                lab, val = str(it[0]), num(it[1])
            if lab and val is not None and val > 0:
                out.append((lab, val))
    if not out:
        log("配置資料沒解析到", code, dim, raw[:300])
    return out


def twse_month(d):
    ymd = f"{d.year}{d.month:02d}01"
    for url in (f"https://www.twse.com.tw/rwd/zh/TAIEX/MI_5MINS_HIST?date={ymd}&response=json",
                f"https://www.twse.com.tw/indicesReport/MI_5MINS_HIST?response=json&date={ymd}"):
        t = text(get(url))
        try:
            j = json.loads(t)
        except ValueError:
            continue
        rows = j.get("data") or []
        if j.get("stat") not in (None, "OK") and not rows:
            continue
        out = {}
        for r in rows:
            dd, c = pdate(str(r[0])), num(r[-1])
            if dd and c:
                out[dd.isoformat()] = c
        if out:
            return out
    return None


def taiex(cache, today):
    have = dict(cache)
    months = []
    m = date(START.year, START.month, 1)
    while m <= today:
        months.append(m)
        m = date(m.year + (m.month == 12), m.month % 12 + 1, 1)
    have_months = {k[:7] for k in have}
    recent = set(x.isoformat()[:7] for x in months[-2:])
    todo = [x for x in months if x.isoformat()[:7] not in have_months or x.isoformat()[:7] in recent]
    for x in todo:
        got = twse_month(x)
        if got:
            have.update(got)
        else:
            log("證交所指數沒抓到", x.isoformat()[:7])
        time.sleep(2.5)  # 證交所限制查詢頻率
    return have


def sp500(cache):
    out = dict(cache)
    t = text(get("https://fred.stlouisfed.org/graph/fredgraph.csv?id=SP500", tries=3, timeout=120))
    n = 0
    for row in csv.reader(io.StringIO(t)):
        if len(row) >= 2:
            d, v = pdate(row[0]), num(row[1])
            if d and v:
                out[d.isoformat()] = v
                n += 1
    if not n:
        got = yahoo_hist("^GSPC", START)
        log("FRED 標普 500 沒抓到，改用 Yahoo ^GSPC", len(got), "筆")
        out.update(got)
    return out


def yahoo_index(cache, syms, minrows=500):
    """依序試 Yahoo 代碼，用第一個資料夠多的；都失敗就沿用快取。回傳 (資料, 代碼)。"""
    for sym in syms:
        got = yahoo_hist(sym, START)
        got = {k: v for k, v in got.items() if date.fromisoformat(k).weekday() < 5}  # 去掉週末的暫時報價
        if len(got) >= minrows:
            return got, sym
        log("Yahoo 指數資料不足", sym, len(got), "筆")
    return {k: v for k, v in cache.items() if k != "_sym"}, cache.get("_sym")


# ---------- 計算 ----------

def ser(dic):
    ks = sorted(dic)
    return [(date.fromisoformat(k), dic[k]) for k in ks]


def at_or_before(s, d):
    """d 當天或之前最後一筆。"""
    lo, hi, ans = 0, len(s) - 1, None
    while lo <= hi:
        mid = (lo + hi) // 2
        if s[mid][0] <= d:
            ans, lo = s[mid], mid + 1
        else:
            hi = mid - 1
    return ans


def ret(s, d0, d1, inception=None):
    """d0 收盤到 d1 收盤的報酬（%）。基金在 d0 還沒成立回傳 'na'，沒資料回傳 None。"""
    if inception and d0 < inception:
        return "na"
    a, b = at_or_before(s, d0), at_or_before(s, d1)
    if not a or not b or b[0] <= a[0] or (d0 - a[0]).days > 12:
        return None
    return round((b[1] / a[1] - 1) * 100, 2)


def window(s, d0):
    return [x for x in s if x[0] >= d0]


def mdd(s):
    peak, worst = None, 0.0
    for _, v in s:
        peak = v if peak is None or v > peak else peak
        worst = min(worst, v / peak - 1)
    return round(worst * 100, 2) if s else None


def vol(s):
    if len(s) < 30:
        return None
    r = [math.log(s[i][1] / s[i - 1][1]) for i in range(1, len(s))]
    m = sum(r) / len(r)
    sd = math.sqrt(sum((x - m) ** 2 for x in r) / (len(r) - 1))
    return round(sd * math.sqrt(252) * 100, 1)


def month_end(y, m):
    return date(y + (m == 12), m % 12 + 1, 1) - timedelta(days=1)


def metrics(s, inception, last):
    if not s:
        return {}
    s = [x for x in s if not inception or x[0] >= inception]
    if not s:
        return {}
    navd, nav = s[-1]
    y0 = date(last.year - 1, 12, 31)
    ytd_lab = "今年以來"
    ytd = ret(s, y0, last, inception)
    if ytd == "na":
        ytd, ytd_lab = round((nav / s[0][1] - 1) * 100, 2), "成立以來"
    one = last - timedelta(days=365)
    r1 = ret(s, one, last, inception)
    w1 = window(s, one)
    ann, ann_lab = None, "資料未滿 1 年"
    three = last - timedelta(days=365 * 3 + 1)
    if (inception or s[0][0]) <= three:
        a = at_or_before(s, three)
        if a:
            yrs = (navd - a[0]).days / 365.25
            ann, ann_lab = round(((nav / a[1]) ** (1 / yrs) - 1) * 100, 1), "近 3 年"
    elif s and (navd - s[0][0]).days >= 365:
        yrs = (navd - s[0][0]).days / 365.25
        ann, ann_lab = round(((nav / s[0][1]) ** (1 / yrs) - 1) * 100, 1), "成立以來"
    return {"nav": nav, "navDate": navd.isoformat(), "ytd": ytd, "ytdLab": ytd_lab,
            "r1y": None if r1 == "na" else r1, "mdd1y": mdd(w1) if (navd - (w1[0][0] if w1 else navd)).days > 300 else None,
            "vol1y": vol(w1) if w1 and (w1[-1][0] - w1[0][0]).days > 300 else None,
            "ann": ann, "annLab": ann_lab}



# ---------- 基金速查（MoneyDJ 年化配息、淨值、今年以來、去年報酬） ----------
# 跟原本每個平日 9:17 的 Claude 排程讀同樣三頁：淨值頁、績效頁、配息頁（手機版）。
# 只在新資料日期比現有的新（或現有是空的）才覆蓋；抓不到就保留原值，不推估。

def _cells(row):
    return [re.sub(r"\s+", " ", re.sub(r"<[^>]+>", " ", c)).strip()
            for c in re.findall(r"<t[dh][^>]*>(.*?)</t[dh]>", row, re.S | re.I)]


def _rows(t):
    return [_cells(r) for r in re.findall(r"<tr[^>]*>(.*?)</tr>", t, re.S | re.I)]


def _ds(s):
    m = re.search(r"(\d{4})/(\d{1,2})/(\d{1,2})", s or "")
    return f"{m.group(1)}/{int(m.group(2)):02d}/{int(m.group(3)):02d}" if m else None


def qr_perf(code, dom):
    path = "yp012000" if dom else "yp012001"
    rows = _rows(text(get(f"https://www.moneydj.com/funddj/yp/{path}.djhtm?a={code}")))
    res = {}
    for i, r in enumerate(rows):
        if not res.get("ytdDate") and any("淨值日期" in c for c in r) and any("今年" in c for c in r):
            yi = next(k for k, c in enumerate(r) if "今年" in c)
            ni = next((k for k, c in enumerate(r) if "淨值" in c and "日期" not in c), 1)
            for r2 in rows[i + 1:i + 3]:
                if r2 and _ds(r2[0]) and len(r2) > yi:
                    res["ytdDate"] = _ds(r2[0])
                    res["ytd"] = num(r2[yi])
                    res["pnav"] = num(r2[ni]) if len(r2) > ni else None
                    break
        if r and "近五年年報酬率" in r[0] and "y25" not in res:
            yrs = r[1:]
            for r2 in rows[i + 1:i + 3]:
                if r2 and "年報酬率" in r2[0]:
                    for y, v in zip(yrs, r2[1:]):
                        if y.strip() == "2025":
                            res["y25"] = num(v.split("/")[0])
                    break
    return res


def qr_div(code, dom):
    page = "a5" if dom else "B5"
    rows = _rows(text(get(f"https://m.moneydj.com/{page}.aspx?a={code}")))
    for i, r in enumerate(rows):
        if any("年化配息率" in c for c in r):
            for r2 in rows[i + 1:]:
                if r2 and _ds(r2[0]):
                    return {"divDate": _ds(r2[0]), "rate": num(r2[-1])}
            break
    return {}


def quickref(out, today):
    src = Path("app/fund-quickref/data.json")
    if not src.exists():
        log("基金速查：找不到 data.json，略過")
        return
    base = json.loads(src.read_text(encoding="utf-8"))
    prevp = out / "quickref.json"
    prev = {}
    if prevp.exists():
        try:
            prev = {f["code"]: f.get("dj") or {} for f in json.loads(prevp.read_text(encoding="utf-8"))["funds"]}
        except Exception:
            prev = {}
    key = lambda d: (d or "").replace("/", "")
    changed = 0
    for f in base["funds"]:
        dj = dict(f.get("dj") or {})
        for k, (dk, flds) in {"nav": ("navDate", ("nav", "navDate")), "ytd": ("ytdDate", ("ytd", "ytdDate", "y25")),
                               "rate": ("divDate", ("rate", "divDate"))}.items():
            p = prev.get(f["code"], {})
            if key(p.get(dk)) > key(dj.get(dk)):
                for x in flds:
                    if x in p:
                        dj[x] = p[x]
        code, dom = f["code"], bool(f.get("dom"))
        got = {}
        try:
            rec = mdj_recent(code, dom, today)
            if rec:
                d = max(rec)
                got["navDate"], got["nav"] = d.replace("-", "/"), rec[d]
        except Exception as ex:
            log("速查淨值頁失敗", code, repr(ex)[:100])
        try:
            pf = qr_perf(code, dom)
        except Exception as ex:
            pf = {}
            log("速查績效頁失敗", code, repr(ex)[:100])
        try:
            dv = qr_div(code, dom)
        except Exception as ex:
            dv = {}
            log("速查配息頁失敗", code, repr(ex)[:100])
        if pf.get("pnav") and pf.get("ytdDate") and key(pf["ytdDate"]) > key(got.get("navDate")):
            got["navDate"], got["nav"] = pf["ytdDate"], pf["pnav"]
        upd = []
        if got.get("nav") is not None and key(got["navDate"]) >= key(dj.get("navDate")):
            if (dj.get("nav"), dj.get("navDate")) != (got["nav"], got["navDate"]):
                upd.append("淨值")
            dj["nav"], dj["navDate"] = got["nav"], got["navDate"]
        if pf.get("ytd") is not None and key(pf["ytdDate"]) >= key(dj.get("ytdDate")):
            if dj.get("ytdDate") != pf["ytdDate"]:
                upd.append("今年以來")
            dj["ytd"], dj["ytdDate"] = pf["ytd"], pf["ytdDate"]
        if pf.get("y25") is not None:
            dj["y25"] = pf["y25"]
        if dv.get("rate") is not None and key(dv["divDate"]) >= key(dj.get("divDate")):
            if dj.get("divDate") != dv["divDate"]:
                upd.append("配息")
            dj["rate"], dj["divDate"] = dv["rate"], dv["divDate"]
        f["dj"] = dj
        changed += bool(upd)
        log("速查", code, "淨值", dj.get("nav"), dj.get("navDate"), "今年以來", dj.get("ytd"), dj.get("ytdDate"),
            "配息", dj.get("rate"), dj.get("divDate"), "更新：" + ("、".join(upd) or "無"))
        time.sleep(1)
    base["updated"] = datetime.now(TPE).strftime("%Y-%m-%d %H:%M")
    prevp.write_text(json.dumps(base, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    log("基金速查完成，有更新的基金", changed, "檔")

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", required=True)
    ap.add_argument("--config", default="scripts/funds_config.json")
    a = ap.parse_args()
    out = Path(a.out)
    cdir = out / "cache"
    cdir.mkdir(parents=True, exist_ok=True)
    cfg = json.loads(Path(a.config).read_text(encoding="utf-8"))
    today = datetime.now(TPE).date()

    def load(name):
        p = cdir / name
        return json.loads(p.read_text()) if p.exists() else {}

    codes = load("codes.json")
    navs = {}
    for f in cfg["funds"]:
        old = load(f"nav_{f['id']}.json")
        code = codes.get(f["id"])
        if not code or code not in f["mdj"]:
            code = resolve_code(f)
        got = {}
        if code and f.get("dom"):
            got = mdj_navs(code, True, today)
        elif code:
            recent = mdj_recent(code, False, today)
            log(f["short"], "MoneyDJ 近 30 天", len(recent), "筆")
            ysym = codes.get(f["id"] + "_y")
            if ysym:
                hist = yahoo_hist(ysym, START)
                mm = match(hist, recent) if recent and hist else None
                if recent and (mm is None or mm > 0.005):
                    log(f["short"], "Yahoo", ysym, "和 MoneyDJ 對不上，重新找")
                    ysym = None
            if not ysym and recent:
                ysym = yahoo_symbol(f, recent, code)
            if ysym:
                codes[f["id"] + "_y"] = ysym
                got = yahoo_hist(ysym, START)
            got.update(recent)  # 近 30 天以 MoneyDJ 為準
        if code and got:
            codes[f["id"]] = code
        merged = dict(old)
        merged.update(got)
        log(f["short"], "代碼", code, "本次", len(got), "筆，合計", len(merged), "筆，最新", max(merged) if merged else "—")
        navs[f["id"]] = merged
        (cdir / f"nav_{f['id']}.json").write_text(json.dumps(merged, separators=(",", ":")))
        time.sleep(1.5)
    (cdir / "codes.json").write_text(json.dumps(codes, ensure_ascii=False))

    hold = load("holdings.json")
    for f in cfg["funds"]:
        code = codes.get(f["id"])
        if not code:
            continue
        try:
            h = mdj_holdings(code, bool(f.get("dom")))
        except Exception as ex:
            log("持股頁解析失敗", code, repr(ex)[:120])
            h = {}
        if h:
            hold[f["id"]] = h
        time.sleep(1)
    (cdir / "holdings.json").write_text(json.dumps(hold, ensure_ascii=False))

    tw = taiex(load("taiex.json"), today)
    (cdir / "taiex.json").write_text(json.dumps(tw, separators=(",", ":")))
    sp = sp500(load("sp500.json"))
    (cdir / "sp500.json").write_text(json.dumps(sp, separators=(",", ":")))
    log("加權指數", len(tw), "筆，最新", max(tw) if tw else "—", "；標普 500", len(sp), "筆，最新", max(sp) if sp else "—")

    extra = {}
    for key, syms in (("ndx", ["^IXIC"]), ("acwi", ["^892400-USD-STRD", "ACWI"])):
        got, sym = yahoo_index(load(f"{key}.json"), syms)
        if got:
            (cdir / f"{key}.json").write_text(json.dumps({**got, "_sym": sym}, separators=(",", ":")))
            extra[key] = (got, sym)
        log(key, "用", sym, len(got), "筆，最新", max(got) if got else "—")

    S = {"twii": ser(tw), "spx": ser(sp)}
    for key, (got, _) in extra.items():
        S[key] = ser(got)
    inc = {}
    for f in cfg["funds"]:
        inc[f["id"]] = date.fromisoformat(f["inception"])
        S[f["id"]] = [x for x in ser(navs[f["id"]]) if x[0] >= inc[f["id"]]]
    if not S["twii"]:
        raise SystemExit("加權指數沒有資料，不更新")
    last = S["twii"][-1][0]

    # 表格欄位：台股全年下跌的年度、近 12 個月台股跌超過 3% 的月份（最深 4 個）、本月至今、今年以來
    tws = S["twii"]
    cols = []
    jan = {"k": f"m{last.year}01", "lab": f"{last.year} 年 1 月", "d0": date(last.year - 1, 12, 31), "d1": month_end(last.year, 1), "dd": False}
    mons = []
    y, m = last.year, last.month
    for _ in range(12):
        m -= 1
        if m == 0:
            y, m = y - 1, 12
        d0 = month_end(y, m - 1) if m > 1 else date(y - 1, 12, 31)
        d1 = month_end(y, m)
        r = ret(tws, d0, d1)
        if isinstance(r, float) and r < -3:
            mons.append((r, {"k": f"m{y}{m:02d}", "lab": f"{y} 年 {m} 月", "d0": d0, "d1": d1, "dd": True}))
    picked = [c for _, c in sorted(mons, key=lambda x: x[0])[:4]]
    if last.month > 1 and jan["k"] not in [c["k"] for c in picked]:
        picked.append(jan)
    for c in sorted(picked, key=lambda c: c["k"]):
        cols.append(c)
    cur0 = month_end(last.year, last.month - 1) if last.month > 1 else date(last.year - 1, 12, 31)
    cols.append({"k": "mtd", "lab": f"{last.year} 年 {last.month} 月（至 {last.month}/{last.day}）", "d0": cur0, "d1": last, "dd": True})
    cols.append({"k": "ytd", "lab": f"{last.year} 今年以來", "d0": date(last.year - 1, 12, 31), "d1": last})

    table = {}
    for k, s in S.items():
        i = inc.get(k)
        table[k] = {c["k"]: ret(s, c["d0"], c["d1"], i) for c in cols}

    M = {k: metrics(S[k], None, last) for k in ("twii", "spx", *extra)}
    for f in cfg["funds"]:
        M[f["id"]] = metrics(S[f["id"]], inc[f["id"]], last)

    # 走勢圖：近 3 年多一點，日期用 2000/1/1 起的天數
    c0 = last - timedelta(days=365 * 3 + 20)
    series = {}
    for k, s in S.items():
        w = [x for x in s if x[0] >= c0]
        series[k] = {"t": [(d - BASE).days for d, _ in w], "v": [round(v, 4) for _, v in w]}

    res = {
        "updated": datetime.now(TPE).strftime("%Y-%m-%d %H:%M"),
        "last": last.isoformat(),
        "base": BASE.isoformat(),
        "cols": [{"k": c["k"], "lab": c["lab"], "dd": bool(c.get("dd"))} for c in cols],
        "table": table,
        "metrics": M,
        "series": series,
        "codes": codes,
        "holdings": hold,
        "idxsym": {k: sym for k, (_, sym) in extra.items()},
        "log": LOG[-120:],
    }
    try:
        quickref(out, today)
    except Exception as ex:  # 速查失敗不影響走勢資料
        log("基金速查失敗", repr(ex)[:200])
    res["log"] = LOG[-160:]
    (out / "funds.json").write_text(json.dumps(res, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    log("完成", (out / "funds.json").stat().st_size, "bytes")


if __name__ == "__main__":
    main()
