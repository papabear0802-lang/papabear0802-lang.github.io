"""整理本週全球重要經濟數據公布時間與預測值。

GitHub Actions 依 .github/workflows/update-news.yml 和新聞一起每 30 分鐘執行，
輸出 <out>/calendar.json，網頁從 raw.githubusercontent.com 讀取。
資料來源：Forex Factory 公開的本週行事曆（標題、幣別、時間、重要性、預測值、前值；不含實際公布值）。
標題翻成中文，翻不到的保留英文。
"""
import argparse
import json
import re
import sys
import time
import urllib.request

SRC = 'https://nfs.faireconomy.media/ff_calendar_thisweek.json'

REGION = {'USD': '美國', 'EUR': '歐元區', 'GBP': '英國', 'JPY': '日本', 'CNY': '中國', 'AUD': '澳洲',
          'NZD': '紐西蘭', 'CAD': '加拿大', 'CHF': '瑞士', 'All': '全球'}
IMPACT = {'High': 3, 'Medium': 2, 'Low': 1, 'Holiday': 0, 'Non-Economic': 0}

# 國家前綴（歐元區各國）
PREFIX = [('German ', '德國'), ('French ', '法國'), ('Italian ', '義大利'), ('Spanish ', '西班牙'), ('Belgian ', '比利時')]
# 修飾詞
MOD = [('Prelim ', '初值 '), ('Flash ', '初值 '), ('Final ', '終值 '), ('Revised ', '修正 '), ('Advance ', '初估 '),
       ('Second Estimate ', '第二次估算 '), ('Preliminary ', '初值 ')]
SUFFIX = [(' m/m', '月增率'), (' q/q', '季增率'), (' y/y', '年增率'), (' ytd/y', '年初至今年增率'), (' 3m/y', '三個月年增率'),
          (' q/y', '季年增率'), (' w/w', '週變動')]
BASE = {
    'CPI': '消費者物價指數 CPI', 'Core CPI': '核心 CPI', 'Median CPI': '中位數 CPI', 'Trimmed CPI': '截尾 CPI',
    'National Core CPI': '全國核心 CPI', 'Tokyo Core CPI': '東京核心 CPI', 'Common CPI': '共同 CPI',
    'PPI': '生產者物價指數 PPI', 'Core PPI': '核心 PPI', 'PPI Input': 'PPI 投入', 'PPI Output': 'PPI 產出',
    'RPI': '零售物價指數 RPI', 'HPI': '房價指數', 'IPPI': '工業產品價格', 'RMPI': '原物料價格', 'NHPI': '新屋價格',
    'PCE Price Index': 'PCE 物價指數', 'Core PCE Price Index': '核心 PCE 物價指數',
    'Retail Sales': '零售銷售', 'Core Retail Sales': '核心零售銷售',
    'GDP': '國內生產毛額 GDP', 'GDP Price Index': 'GDP 平減指數',
    'Unemployment Rate': '失業率', 'Unemployment Claims': '初領失業救濟金人數', 'Employment Change': '就業人數變動',
    'Non-Farm Employment Change': '非農就業人數', 'ADP Non-Farm Employment Change': 'ADP 非農就業人數',
    'ADP Weekly Employment Change': 'ADP 週就業人數', 'Average Hourly Earnings': '平均時薪',
    'Average Earnings Index': '平均薪資指數', 'Claimant Count Change': '申請失業救濟人數變動',
    'HMRC Payrolls Change': 'HMRC 受薪人數變動', 'JOLTS Job Openings': 'JOLTS 職缺數',
    'Manufacturing PMI': '製造業 PMI', 'Services PMI': '服務業 PMI', 'Composite PMI': '綜合 PMI',
    'ISM Manufacturing PMI': 'ISM 製造業 PMI', 'ISM Services PMI': 'ISM 服務業 PMI',
    'Caixin Manufacturing PMI': '財新製造業 PMI', 'Caixin Services PMI': '財新服務業 PMI',
    'Industrial Production': '工業生產', 'Capacity Utilization Rate': '產能利用率',
    'Manufacturing Sales': '製造業銷售', 'Wholesale Sales': '批發銷售', 'Business Inventories': '企業庫存',
    'Core Machinery Orders': '核心機械訂單', 'Durable Goods Orders': '耐久財訂單', 'Core Durable Goods Orders': '核心耐久財訂單',
    'Factory Orders': '工廠訂單', 'Trade Balance': '貿易收支', 'Current Account': '經常帳',
    'Import Prices': '進口物價', 'Export Prices': '出口物價',
    'Housing Starts': '新屋開工', 'Building Permits': '建築許可', 'Pending Home Sales': '成屋待完成銷售',
    'Existing Home Sales': '成屋銷售', 'New Home Sales': '新屋銷售', 'New Home Prices': '新屋價格',
    'NAHB Housing Market Index': 'NAHB 房屋市場指數', 'Rightmove HPI': 'Rightmove 房價指數',
    'Empire State Manufacturing Index': '紐約州製造業指數', 'Philly Fed Manufacturing Index': '費城聯準製造業指數',
    'Richmond Manufacturing Index': '里奇蒙製造業指數', 'Chicago PMI': '芝加哥 PMI',
    'CB Consumer Confidence': '世界大型企業聯合會消費者信心', 'CB Leading Index': '世界大型企業聯合會領先指標',
    'UoM Consumer Sentiment': '密大消費者信心', 'UoM Inflation Expectations': '密大通膨預期',
    'Prelim UoM Consumer Sentiment': '密大消費者信心初值',
    'Crude Oil Inventories': 'EIA 原油庫存', 'Natural Gas Storage': '天然氣庫存', 'API Weekly Statistical Bulletin': 'API 原油庫存',
    'TIC Long-Term Purchases': '外資買進美國長期證券', 'Foreign Securities Purchases': '外資買進加國證券',
    'Federal Funds Rate': '聯準會利率決策', 'FOMC Statement': 'FOMC 聲明', 'FOMC Press Conference': 'FOMC 記者會',
    'FOMC Meeting Minutes': 'FOMC 會議紀要', 'FOMC Economic Projections': 'FOMC 經濟預測',
    'Official Bank Rate': '英國央行利率決策', 'MPC Official Bank Rate Votes': '英國央行利率投票', 'Monetary Policy Summary': '英國央行貨幣政策摘要',
    'BOE Inflation Letter': '英國央行通膨信函',
    'Main Refinancing Rate': '歐洲央行利率決策', 'ECB Press Conference': '歐洲央行記者會',
    'BOJ Policy Rate': '日本央行利率決策', 'BOJ Press Conference': '日本央行記者會',
    'Cash Rate': '澳洲央行利率決策', 'Overnight Rate': '加拿大央行利率決策', 'Official Cash Rate': '紐西蘭央行利率決策',
    'SNB Policy Rate': '瑞士央行利率決策', 'Loan Prime Rate': '貸款市場報價利率 LPR', '1-y Loan Prime Rate': '一年期 LPR',
    '5-y Loan Prime Rate': '五年期 LPR', 'Monetary Policy Statement': '貨幣政策聲明',
    'Tankan Manufacturing Index': '短觀大型製造業指數', 'Tankan Non-Manufacturing Index': '短觀大型非製造業指數',
    'Tertiary Industry Activity': '第三產業活動指數',
    'ZEW Economic Sentiment': 'ZEW 經濟景氣指數', 'ifo Business Climate': 'ifo 企業景氣指數',
    'GfK Consumer Climate': 'GfK 消費者信心', 'GfK Consumer Confidence': 'GfK 消費者信心',
    'NBB Business Climate': '比利時央行企業信心', 'CBI Industrial Order Expectations': 'CBI 工業訂單預期',
    'SECO Consumer Climate': '瑞士消費者信心', 'SECO Economic Forecasts': '瑞士經濟預測',
    'Westpac Consumer Sentiment': 'Westpac 消費者信心', 'MI Leading Index': 'MI 領先指標', 'MI Inflation Expectations': 'MI 通膨預期',
    'ANZ Business Confidence': 'ANZ 企業信心', 'BusinessNZ Services Index': 'BusinessNZ 服務業指數',
    'GDT Price Index': '全球乳製品價格指數', 'FPI': '食品價格指數',
    'M2 Money Supply': 'M2 貨幣供給', 'New Loans': '新增人民幣貸款', 'Fixed Asset Investment': '固定資產投資',
    'NBS Press Conference': '國家統計局記者會', 'Industrial Profits': '工業企業利潤',
    'SNB Quarterly Bulletin': '瑞士央行季報', 'EU Economic Summit': '歐盟高峰會', 'G20 Meetings': 'G20 會議',
    'Bank Holiday': '銀行假日', 'Christmas Day': '聖誕節休市', 'Boxing Day': '節禮日休市', "New Year's Day": '元旦休市',
}
SPEAKER = [(r'^FOMC Member (\w+) Speaks$', r'聯準會官員 \1 談話'), (r'^Fed Chair (\w+) Speaks$', r'聯準會主席 \1 談話'),
           (r'^ECB President (\w+) Speaks$', r'歐洲央行總裁 \1 談話'), (r'^BOE Gov (\w+) Speaks$', r'英國央行總裁 \1 談話'),
           (r'^BOJ Gov (\w+) Speaks$', r'日本央行總裁 \1 談話'), (r'^BOC Gov (\w+) Speaks$', r'加拿大央行總裁 \1 談話'),
           (r'^RBA Gov (\w+) Speaks$', r'澳洲央行總裁 \1 談話'), (r'^RBA Assist Gov (\w+) Speaks$', r'澳洲央行助理總裁 \1 談話'),
           (r'^MPC Member (\w+) Speaks$', r'英國央行委員 \1 談話'), (r'^SNB Chairman (\w+) Speaks$', r'瑞士央行總裁 \1 談話'),
           (r'^RBNZ Gov (\w+) Speaks$', r'紐西蘭央行總裁 \1 談話')]


def zh(title):
    t = title.strip()
    for pat, rep in SPEAKER:
        if re.match(pat, t):
            return re.sub(pat, rep, t)
    pre = ''
    for en, c in PREFIX:
        if t.startswith(en):
            pre, t = c, t[len(en):]
            break
    suf = ''
    for en, c in SUFFIX:
        if t.endswith(en):
            suf, t = c, t[:-len(en)]
            break
    mod = ''
    if t not in BASE:
        for en, c in MOD:
            if t.startswith(en) and t[len(en):] in BASE:
                mod, t = c.strip(), t[len(en):]
                break
    if t not in BASE:
        return None
    s = pre + BASE[t]
    if mod:
        s += ' ' + mod
    if suf:
        s += ' ' + suf
    return s.replace('  ', ' ')


def fetch(url, tries=3):
    last = None
    for i in range(tries):
        try:
            req = urllib.request.Request(url, headers={'User-Agent': 'Mozilla/5.0 (papabear tools)'})
            with urllib.request.urlopen(req, timeout=30) as r:
                return json.loads(r.read().decode('utf-8'))
        except Exception as e:  # noqa
            last = e
            time.sleep(5 * (i + 1))
    raise last


def to_epoch(s):
    # 2026-12-14T08:30:00-05:00
    from datetime import datetime
    return int(datetime.fromisoformat(s).timestamp())


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--out', required=True)
    ap.add_argument('--src', help='用本機 JSON 檔測試')
    a = ap.parse_args()
    raw = json.load(open(a.src, encoding='utf-8')) if a.src else fetch(SRC)
    if not isinstance(raw, list) or not raw:
        print('行事曆沒有資料', file=sys.stderr)
        sys.exit(1)
    ev = []
    for r in raw:
        try:
            t = to_epoch(r['date'])
        except Exception:
            continue
        title = r.get('title', '')
        ev.append({'t': t, 'c': r.get('country', ''), 'r': REGION.get(r.get('country', ''), r.get('country', '')),
                   'imp': IMPACT.get(r.get('impact', ''), 1), 'en': title, 'zh': zh(title),
                   'f': r.get('forecast') or '', 'p': r.get('previous') or ''})
    ev.sort(key=lambda x: (x['t'], -x['imp']))
    import os
    os.makedirs(a.out, exist_ok=True)
    out = {'updated': int(time.time()), 'source': 'Forex Factory', 'events': ev}
    with open(os.path.join(a.out, 'calendar.json'), 'w', encoding='utf-8') as f:
        json.dump(out, f, ensure_ascii=False, separators=(',', ':'))
    miss = sorted({e['en'] for e in ev if not e['zh']})
    print(f'{len(ev)} 筆；沒翻到 {len(miss)} 種：' + '、'.join(miss[:40]))


if __name__ == '__main__':
    main()
