"""每週基金資金流向：ICI（美國投資公司協會）公開的 Combined Estimated Long-Term Flows and ETF Net Issuance。
只讀 ICI 網站公開的 xls，不登入、不送資料。輸出 flows.json。"""
import argparse, io, json, sys, time, urllib.request
from datetime import datetime, timezone, timedelta
from pathlib import Path

TPE = timezone(timedelta(hours=8))
UA = {"User-Agent": "Mozilla/5.0 (fund-quickref weekly flows)"}


def get(url, tries=3):
    for i in range(tries):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=60) as r:
                return r.read()
        except Exception as ex:
            print("下載失敗", url, repr(ex)[:160])
            time.sleep(5 * (i + 1))
    return b""


def frames(raw):
    import pandas as pd
    for kw in ({"engine": "xlrd"}, {"engine": "openpyxl"}, {}):
        try:
            return pd.read_excel(io.BytesIO(raw), sheet_name=None, header=None, **kw)
        except Exception as ex:
            print("read_excel", kw, repr(ex)[:120])
    try:
        return {f"html{i}": t for i, t in enumerate(pd.read_html(io.BytesIO(raw)))}
    except Exception as ex:
        print("read_html", repr(ex)[:120])
    return {}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", required=True)
    ap.add_argument("--inspect", action="store_true")
    a = ap.parse_args()
    out = Path(a.out); out.mkdir(parents=True, exist_ok=True)
    year = datetime.now(TPE).year
    raw = b""
    for y in (year, year - 1):
        raw = get(f"https://www.ici.org/combined_flows_data_{y}.xls")
        if raw:
            print("ICI", y, len(raw), "bytes", raw[:8])
            break
    if not raw:
        sys.exit("ICI 檔案沒抓到")
    fs = frames(raw)
    if a.inspect:
        import pandas as pd
        pd.set_option("display.width", 250); pd.set_option("display.max_columns", 40)
        for name, df in fs.items():
            print("=== sheet", name, df.shape)
            print(df.head(30).to_string())
            print("... last rows")
            print(df.tail(8).to_string())
        return
    sys.exit("解析還沒寫好，先用 --inspect")


if __name__ == "__main__":
    main()
