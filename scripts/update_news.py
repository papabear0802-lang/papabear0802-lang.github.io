"""每 30 分鐘整理全球財經重點新聞（含稅務保險，國泰人壽相關新聞另外標記）。

不收港股相關新聞；稅務以個人遺產贈與稅、傳承與股票、不動產稅務為重點，
另收北區、中區、南區國稅局的個人稅務新聞與工商時報、經濟日報的稅務新聞；其他縣市國稅局、地方稅務局的新聞不收。

GitHub Actions 依 .github/workflows/update-news.yml 執行。
從鉅亨網（cnyes）的新聞列表、Google 新聞、Yahoo 股市的 RSS 抓標題與連結，
依主題分類、去掉重複標題，輸出 <out>/news.json，由 workflow 推到 news 分支，
網頁從 raw.githubusercontent.com 讀取（網頁本身不能直接跨網域抓這些新聞）。

只保留標題、來源、時間、連結與簡短摘要；單一來源失敗不影響其他來源。
"""
import argparse
import html
import json
import math
import re
import sys
import time
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET
from email.utils import parsedate_to_datetime
from pathlib import Path

UA = "Mozilla/5.0 (compatible; news-digest/1.0; +https://github.com/)"
KEEP_HOURS = 48
MAX_PER_CAT = 60

# 分類：key -> 頁面上的分頁名稱
CATS = {
    "top": "頭條",
    "us": "美股國際",
    "tw": "台股",
    "asia": "日股陸股",
    "bond": "債市匯市",
    "cmd": "原物料貴金屬",
    "tax": "稅務保險",
}

# 國泰人壽相關新聞：標記 k=1，網頁會特別標出並排在前面
# 稅務保險只收台灣：標題要有稅務或保險字眼，且不是國外新聞、不是香港或海外媒體
TAX_KW = re.compile(r"稅|遺產|傳承|繼承(?=.{0,8}(遺產|財產|土地|房|稅|權|人))|(家族|安養|保險金|遺囑|不動產|有價證券)信託|保險|壽險|產險|保單|保費|保戶|國稅局|財政部|金管會|保險局|理賠|年金|勞保|健保|退休金|人壽|國壽")
FOREIGN = re.compile(r"美國|美高中|中國|大陸|陸股|陸韓|港股|香港|港府|日本|韓國|德國|法國|英國|歐洲|歐盟|加拿大|澳洲|印度|越南|新加坡"
                     r"|川普|白宮|國會|聯準會|加密|比特幣|關稅|反傾銷|美股|民主黨|共和黨")
FOREIGN_SRC = re.compile(r"香港|Now|AAstocks|明報|星島|singtao|信報|頭條日報|東方|on\.cc|am730|etnet|新浪|世界新聞網|TradingView")
# 港股相關新聞一律不收（任何分頁）：標題或摘要提到港股、香港，或來源是香港媒體
HK = re.compile(r"港股|恆生|恒生|恆指|恒指|國企指數|港交所|聯交所|香港|港府|港元|港幣|港匯|港股通|南向資金|北水")
HK_SUM = re.compile(r"港股|恆生指數|恒生指數|恆指|恒指|港交所|港股通")  # 摘要只看明確的港股字眼
HK_SRC = re.compile(r"香港|Now|AAstocks|明報|星島|singtao|信報|頭條日報|東方|on\.cc|am730|etnet|經濟通|格隆匯")
# 稅務重點：個人遺產贈與稅、傳承安排、股票與不動產相關稅務（用在搜尋與篩選，新聞仍依時間排序）
TAX_FOCUS = re.compile(r"遺產|傳承|繼承(?=.{0,8}(遺產|財產|土地|房|稅|權|人))|(家族|安養|保險金|遺囑|不動產|有價證券)信託|贈與|遺贈|實質課稅|最低稅負|房地合一|房屋稅|地價稅|土地增值稅|土增稅|囤房稅|契稅|不動產|房產|房地產|奢侈稅"
                       r"|證所稅|證交稅|股利|股票.{0,4}稅|海外所得|綜所稅|個人所得|節稅|二代健保|補充保費")
# 國稅局只收北區、中區、南區國稅局的個人稅務新聞；臺北、高雄國稅局與各縣市地方稅務局的新聞不收（含活動、宣導）
TAX_EVENT = re.compile(r"宣導|講座|說明會|研習|座談|徵文|抽獎|摸彩|園遊會|志工|頒獎|表揚|競賽|比賽|有獎|租稅教育|校園|健走|路跑|快閃|闖關|劇團|彩繪|義賣|捐血|視察|揭牌|聯歡|嘉年華|市集|體驗|獲.{0,8}獎|廉能|首創|績優|頒發|感謝狀")
LOCAL_TAX = re.compile(r"國稅局|地稅局|稅務局|稅捐|稽徵")
EARNINGS = re.compile(r"稅後|稅前|EPS|自結")  # 公司財報不是稅務新聞
REGION_TAX = re.compile(r"(北區|中區|南區)國稅局")
OTHER_TAX = re.compile(r"(臺北|台北|北市|高雄|高市)國稅局|地稅局|稅務局|稅捐|稽徵")
PERSONAL_TAX = re.compile(r"綜所稅|所得稅|個人|遺產|贈與|繼承|房地合一|房屋|土地|不動產|扣除額|免稅額|免稅|退稅|報稅|申報|最低稅負|海外所得|股利|股票|租金|薪資|扶養|夫妻|子女|父母|配偶|長照|保險|信託|節稅|罰鍰|補稅|欠稅")
BUSINESS_TAX = re.compile(r"營業稅|營業人|營利事業|統一發票|發票|貨物稅|菸酒|公司|商號|廠商|進口|出口|扣繳義務")
COUNTY = re.compile(r"(臺|台)?(北|中|南)市|新北|桃園|新竹|苗栗|彰化|南投|雲林|嘉義|屏東|宜蘭|花蓮|臺東|台東|澎湖|金門|連江|基隆|高雄|臺南|台南|臺中|台中")
COUNTY_SVC = re.compile(r"攜手|便民|跨區|服務|稅務咱|據點|宣導|活動")
CATHAY = re.compile(r"國泰人壽|國泰金控|國泰金(?![價屬])|(?<![美中英德法韓泰])國壽")
# 國泰世華銀行相關新聞：標記 b=1，網頁一律置頂
CUB = re.compile(r"國泰世華|國泰銀行|Cathay United", re.I)

# 鉅亨網新聞列表（JSON）：分類代號 -> 本站分類
CNYES = [
    ("headline", "top"),
    ("wd_stock", "us"),
    ("us_stock", "us"),
    ("tw_stock", "tw"),
    ("cn_stock", "asia"),
    ("forex", "bond"),
    ("future", "cmd"),
]


def gnews_search(q):
    return ("https://news.google.com/rss/search?q=" + urllib.parse.quote(q + " when:1d")
            + "&hl=zh-TW&gl=TW&ceid=TW:zh-Hant")


RSS = [
    ("Google 新聞", "https://news.google.com/rss/headlines/section/topic/BUSINESS?hl=zh-TW&gl=TW&ceid=TW:zh-Hant", "top"),
    ("Google 新聞", gnews_search("美股 OR 華爾街 OR 聯準會"), "us"),
    ("Google 新聞", gnews_search("台股 OR 加權指數 OR 台積電"), "tw"),
    ("Google 新聞", gnews_search("日股 OR 日經 OR 陸股 OR 上證 OR 滬深"), "asia"),
    ("Google 新聞", gnews_search("美債 OR 殖利率 OR 債市 OR 美元指數 OR 匯率"), "bond"),
    ("Google 新聞", gnews_search("油價 OR 金價 OR 黃金 OR 原物料 OR 銅價"), "cmd"),
    ("Google 新聞", gnews_search("國泰世華 OR 國泰世華銀行"), "top"),
    ("Google 新聞", gnews_search("國泰人壽 OR 國壽 OR 國泰金控"), "tax"),
    ("Google 新聞", gnews_search("壽險 OR 保險業 OR 保險局 OR 保單 OR 保費"), "tax"),
    ("Google 新聞", gnews_search("遺產稅 OR 贈與稅 OR 遺贈稅 OR 財富傳承 OR 資產傳承 OR 家族信託 OR 繼承"), "tax"),
    ("Google 新聞", gnews_search("房地合一 OR 房屋稅 OR 地價稅 OR 土地增值稅 OR 囤房稅 OR 不動產 稅"), "tax"),
    ("Google 新聞", gnews_search("股利所得 OR 證所稅 OR 證交稅 OR 最低稅負 OR 海外所得 OR 綜所稅 OR 節稅"), "tax"),
    ("Google 新聞", gnews_search("北區國稅局 OR 中區國稅局 OR 南區國稅局"), "tax"),
    ("Google 新聞", gnews_search("(遺產稅 OR 贈與稅 OR 房地合一 OR 房屋稅 OR 地價稅 OR 綜所稅 OR 所得稅 OR 節稅 OR 稅) site:ctee.com.tw"), "tax"),
    ("Google 新聞", gnews_search("(遺產稅 OR 贈與稅 OR 房地合一 OR 房屋稅 OR 地價稅 OR 綜所稅 OR 所得稅 OR 節稅 OR 稅) site:money.udn.com"), "tax"),
    ("Yahoo 股市", "https://tw.stock.yahoo.com/rss?category=intl-markets", "us"),
    ("Yahoo 股市", "https://tw.stock.yahoo.com/rss?category=tw-market", "tw"),
    ("Yahoo 股市", "https://tw.stock.yahoo.com/rss?category=news", "top"),
]


def get(url, timeout=20):
    req = urllib.request.Request(url, headers={"User-Agent": UA, "Accept": "*/*"})
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return r.read()


def clean(s, n=None):
    s = html.unescape(re.sub(r"<[^>]+>", " ", s or ""))
    s = re.sub(r"\s+", " ", s).strip()
    if n and len(s) > n:
        s = s[: n - 1].rstrip() + "…"
    return s


def safe_url(u):
    u = (u or "").strip()
    return u if re.match(r"^https?://", u) else ""


def from_cnyes(cat_code, cat, log):
    url = f"https://api.cnyes.com/media/api/v1/newslist/category/{cat_code}?limit=30"
    j = json.loads(get(url))
    rows = ((j.get("items") or {}).get("data")) or []
    out = []
    for x in rows:
        nid = x.get("newsId")
        t = clean(x.get("title"))
        ts = x.get("publishAt")
        if not (nid and t and ts):
            continue
        out.append({"t": t, "u": f"https://news.cnyes.com/news/id/{int(nid)}", "src": "鉅亨網",
                    "ts": int(ts), "s": clean(x.get("summary"), 120), "c": cat})
    log.append(f"cnyes/{cat_code}: {len(out)}")
    return out


def from_rss(src, url, cat, log):
    root = ET.fromstring(get(url))
    out = []
    for it in root.iter("item"):
        t = clean(it.findtext("title"))
        link = safe_url(it.findtext("link"))
        pub = it.findtext("pubDate")
        if not (t and link and pub):
            continue
        try:
            ts = int(parsedate_to_datetime(pub).timestamp())
        except Exception:
            continue
        s_el = it.find("source")
        who = clean(s_el.text) if s_el is not None and s_el.text else src
        full = who
        who = re.split(r"\s[-|｜]\s", who)[0].strip()[:20] or src  # 來源名稱太長就只留前段
        if who.replace(" ", "") == "Yahoo股市":
            who = "Yahoo 股市"
        # Google 新聞標題後面會接「 - 來源」
        for w in (full, who):
            if w and t.endswith(" - " + w):
                t = t[: -len(w) - 3].strip()
                break
        desc = "" if src == "Google 新聞" else clean(it.findtext("description"), 120)
        out.append({"t": t, "u": link, "src": who, "ts": ts, "s": desc, "c": cat})
    log.append(f"{src} {cat}: {len(out)}")
    return out


def norm(t):
    return re.sub(r"[\s\W_]+", "", t.lower())[:40]



# ---------- 類似新聞合併：同一件事只留最新一則，註明另有幾則 ----------
ENT_BI = {"國泰", "泰世", "世華", "華銀", "銀行", "人壽", "泰人", "國壽", "金控", "泰金", "cathay"}


def _title(t):
    return re.split(r"\s*[|｜]\s*| - ", t)[0]


def _bigrams(t):
    out = set()
    for seg in re.findall(r"[\u4e00-\u9fff]+|[a-z0-9]+", _title(t).lower()):
        if re.match(r"[a-z0-9]", seg):
            if len(seg) > 1:
                out.add(seg)
        elif len(seg) > 1:
            out.update(seg[i:i + 2] for i in range(len(seg) - 1))
    return out


def merge_similar(items, window=36 * 3600, th=0.5):
    """items 已依時間新到舊排序。回傳合併後的清單，代表那則加上 n（另有幾則）與 ns（其他來源）。"""
    T = [_bigrams(x["t"]) for x in items]
    N = len(items)
    df = {}
    for s in T:
        for b in s:
            df[b] = df.get(b, 0) + 1
    idf = {b: math.log(N / c) for b, c in df.items()}
    w = lambda s: sum(idf.get(b, 0) for b in s)

    A = [set(re.findall(r"[a-z]{2,}", _title(x["t"]).lower())) for x in items]
    ANN = [bool(re.search(r"公告|宣布.{0,6}(股息|配息)|宣佈.{0,6}(股息|配息)", x["t"])) for x in items]

    def sim(a, b):
        sh = T[a] & T[b]
        if len(sh) < 3:
            return 0.0
        if A[a] and A[b] and not (A[a] & A[b]):  # 英文代號或公司名不同，例如兩家公司的配息公告
            return 0.0
        ws = w(sh)
        if ws < 0.35 * max(w(T[a]), w(T[b])):  # 只有套語相同（例如「發生火災情形及因應措施」）不算同一件事
            return 0.0
        r = ws / max(1e-9, min(w(T[a]), w(T[b])))
        if (ANN[a] or ANN[b]) and r < 0.85:  # 公司公告格式相同，只有公司名不同時不合併
            return 0.0
        return r

    group = list(range(N))
    members = {}
    # 1) 國泰世華、國泰人壽這類特定公司的新聞：同一事件常有幾十種寫法，用群組內反覆出現的字詞歸成一件事
    for tag in ("b", "k"):
        idx = [i for i in range(N) if items[i].get(tag)]
        if len(idx) < 4:
            continue
        cnt = {}
        for i in idx:
            for b in T[i] - ENT_BI:
                cnt[b] = cnt.get(b, 0) + 1
        hot = {b for b, c in cnt.items() if c >= max(4, 0.12 * len(idx))}
        ev = [i for i in idx if len(T[i] & hot) >= 2]
        if len(ev) >= 3:
            head = ev[0]
            for i in ev:
                if abs(items[i]["ts"] - items[head]["ts"]) <= window:
                    group[i] = head
    # 2) 其他新聞：標題用字高度重疊（同一則新聞被不同媒體轉載、或同一事件的不同標題）就合併
    reps = []
    for i in range(N):
        if group[i] != i:
            continue
        best, bs = None, 0.0
        for r in reps:
            if abs(items[r]["ts"] - items[i]["ts"]) > window:
                continue
            s = max(sim(j, i) for j in members[r])
            if s >= th and s > bs:
                best, bs = r, s
        if best is None:
            reps.append(i)
            members[i] = [i]
        else:
            group[i] = best
            members[best].append(i)
    out = []
    by = {}
    for i in range(N):
        g = i
        while group[g] != g:
            g = group[g]
        by.setdefault(g, []).append(i)
    for g in sorted(by, key=lambda g: -items[g]["ts"]):
        x = dict(items[g])
        rest = [items[j] for j in by[g] if j != g]
        if rest:
            x["n"] = len(rest)
            srcs = []
            for r in rest:
                if r["src"] not in srcs and r["src"] != x["src"]:
                    srcs.append(r["src"])
            x["ns"] = srcs[:4]
            if any(r.get("b") for r in rest):
                x["b"] = 1
            if any(r.get("k") for r in rest):
                x["k"] = 1
        out.append(x)
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", default="news-out")
    a = ap.parse_args()
    out_dir = Path(a.out)
    out_dir.mkdir(parents=True, exist_ok=True)

    log, items, ok = [], [], 0
    for code, cat in CNYES:
        try:
            got = from_cnyes(code, cat, log)
            items += got
            ok += bool(got)
        except Exception as e:  # 某個分類不存在或暫時失敗就略過
            log.append(f"cnyes/{code}: FAIL {type(e).__name__} {e}")
        time.sleep(0.3)
    for src, url, cat in RSS:
        try:
            got = from_rss(src, url, cat, log)
            items += got
            ok += bool(got)
        except Exception as e:
            log.append(f"{src} {cat}: FAIL {type(e).__name__} {e}")
        time.sleep(0.3)
    print("\n".join(log))

    if not ok:
        print("所有新聞來源都失敗，保留上一份", file=sys.stderr)
        return 1

    now = int(time.time())
    items = [x for x in items if now - KEEP_HOURS * 3600 <= x["ts"] <= now + 600]
    items.sort(key=lambda x: -x["ts"])
    seen, per, final = set(), {}, []
    for x in items:
        k = norm(x["t"])
        if not k or k in seen:
            continue
        text = x["t"] + " " + (x.get("s") or "")
        if HK.search(x["t"]) or HK_SUM.search(x.get("s") or "") or HK_SRC.search(x["src"]):
            continue
        cub = bool(CUB.search(text))
        if cub:
            x["b"] = 1
        cathay = bool(CATHAY.search(text))
        if cub and not cathay:
            pass  # 國泰世華一律保留，不受分類上限與稅務篩選影響
        elif cathay:
            x["k"] = 1
        elif x["c"] == "tax":
            if not TAX_KW.search(x["t"]) or FOREIGN.search(x["t"]) or FOREIGN_SRC.search(x["src"]):
                continue
            if TAX_EVENT.search(x["t"]) or EARNINGS.search(x["t"]):
                continue
            if LOCAL_TAX.search(x["t"]):
                # 只留北區、中區、南區國稅局的個人稅務新聞
                if (not REGION_TAX.search(x["t"]) or OTHER_TAX.search(x["t"])
                        or BUSINESS_TAX.search(x["t"]) or not PERSONAL_TAX.search(x["t"])):
                    continue
            elif COUNTY.search(x["t"]) and COUNTY_SVC.search(x["t"]) and "稅" in x["t"]:
                continue  # 縣市稅務機關的服務、活動新聞
        elif per.get(x["c"], 0) >= MAX_PER_CAT:
            continue
        seen.add(k)
        per[x["c"]] = per.get(x["c"], 0) + 1
        final.append(x)

    final = [x for x in final if len(re.sub(r"\W", "", _title(x["t"]))) >= 6]  # 「討論牆」這類沒有內容的標題不收
    before = len(final)
    final = merge_similar(final)
    print(f"類似新聞合併：{before} 則 → {len(final)} 則")
    doc = {"updated": now, "cats": CATS, "items": final}
    (out_dir / "news.json").write_text(json.dumps(doc, ensure_ascii=False, separators=(",", ":")), "utf-8")
    print(f"國泰世華相關 {sum(1 for x in final if x.get('b'))} 則")
    print(f"國泰人壽相關 {sum(1 for x in final if x.get('k'))} 則")
    print(f"寫入 {len(final)} 則：" + ", ".join(f"{CATS[k]} {v}" for k, v in per.items()))
    return 0


if __name__ == "__main__":
    sys.exit(main())
