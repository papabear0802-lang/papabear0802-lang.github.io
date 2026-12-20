/* 本季精選基金：走勢比較、歷史漲跌幅比較、基金卡片、重點結論、市場資金流向
   淨值與指數由 GitHub Actions 每天更新到 funds 分支（scripts/update_funds.py）。
   規模、持股、排名、資金流向是固定資料，日期寫在畫面上。 */
(() => {
const RAW = 'https://raw.githubusercontent.com/papabear0802-lang/papabear0802-lang.github.io/funds/funds.json';
const CFG = '../../scripts/funds_config.json';
const $ = s => document.querySelector(s);
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const pct = (v, d = 2) => v == null || v === 'na' || !isFinite(v) ? '—' : (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v).toFixed(d) + '%';
const cls = v => typeof v !== 'number' ? 'z' : v > 0 ? 'up' : v < 0 ? 'dn' : 'z';
const IDX = [
  {id: 'twii', short: '台股加權', name: '台灣加權指數', sub: '證交所收盤指數', color: '#1d1d1f', dash: ''},
  {id: 'spx', short: '標普 500', name: '標普 500 指數', sub: 'FRED，價格指數', color: '#8a8f98', dash: '5 4'},
];
const PAL = ['#e4572e', '#2e86de', '#17a589', '#8e44ad', '#0aa37f', '#c0392b', '#d68910', '#1f6feb', '#6c5ce7', '#b9770e'];
let D, C, F = [], ALL = [], sel, range = '1y';

// ---------- 市場資金流向（EPFR，經摩根資產管理「市場聚焦」整理，資料截至 2026/12/09） ----------
const FLOW = {
  asof: '2026/12/09', week: '12/3～12/9',
  cols: ['11/5～11/11', '11/12～11/18', '11/19～11/25', '11/26～12/2', '12/3～12/9', '2026年以來', '2025年', '2024年', '2023年'],
  groups: [
    ['股票型', [
      ['國際型', [145, 151, 68.3, 79, -6.37, 5412, 2325, 1212, 298]],
      ['美國', [636, 456, 234, 145, 46.8, 7067, 3883, 5354, 1019]],
      ['歐洲', [4.39, 14.8, -7.36, 1.92, 11.3, -182, 579, -678, -664]],
      ['亞太', [41.7, -38.8, -42.7, -29.1, 0.74, 429, 153, 35.6, 129]],
      ['新興市場合計', [147, 83.4, 367, 12.1, 55.5, 1475, 1203, 1436, 944], 1],
      ['全球型新興市場', [23.9, 26.1, 14, 37.2, 0.44, 845, 366, -176, 52.6]],
      ['新興亞洲', [127, 58.7, 359, -21.5, 54.3, 504, 752, 1692, 883]],
      ['拉丁美洲', [-5.93, -3.98, -5.41, -3.76, 0.23, 81.9, 51.6, -73.1, 17.6]],
      ['新興歐非中東', [1.24, 2.63, -0.81, 0.04, 0.51, 44.4, 33.8, -5.95, -9.01]],
    ]],
    ['債券型與貨幣型', [
      ['債券型合計', [2.79, -74, -5.87, -120, 8.16, 7921, 7883, 6173, 2808], 1],
      ['非投資等級債', [3.95, -10.3, -14.2, -16.7, 2.68, 151, 368, 567, -161]],
      ['新興市場債', [-14.9, -75.5, -44.9, -46, 13.6, 396, 828, -241, -362]],
      ['投資等級債', [19.4, -20.1, 49.1, -48.8, 24.8, 6910, 5829, 4405, 2691]],
      ['貨幣型', [-179, 3.78, -400, 963, 193, 6246, 11629, 11435, 13403]],
    ]],
  ],
};
const fnum = v => (v > 0 ? '+' : v < 0 ? '−' : '') + (Math.abs(v) >= 100 ? Math.round(Math.abs(v)).toLocaleString() : String(+Math.abs(v).toPrecision(3)));

// ---------- 走勢圖 ----------
const DAY = 864e5;
let BASE0;
const tDate = t => new Date(BASE0 + t * DAY);
const md = d => `${d.getUTCFullYear()}/${String(d.getUTCMonth() + 1).padStart(2, '0')}/${String(d.getUTCDate()).padStart(2, '0')}`;
function startT() {
  const last = new Date(D.last + 'T00:00:00Z'), lt = (last - BASE0) / DAY;
  if (range === 'ytd') return (Date.UTC(last.getUTCFullYear() - 1, 11, 31) - BASE0) / DAY;
  return lt - ({'3m': 91, '6m': 183, '1y': 365, '3y': 1096}[range]);
}
function lines() {
  const t0 = startT(), out = [];
  for (const s of ALL) {
    if (!sel.has(s.id)) continue;
    const x = D.series[s.id];
    if (!x || !x.t.length) continue;
    let i = x.t.findIndex(t => t >= t0);
    if (i < 0) continue;
    // 起點用期間開始前最後一筆（沒有就用第一筆）
    if (i > 0 && x.t[i] > t0) i--;
    const b = x.v[i], pts = [];
    for (let j = i; j < x.t.length; j++) pts.push([Math.max(x.t[j], t0), (x.v[j] / b - 1) * 100]);
    out.push({s, pts, late: x.t[i] > t0 + 5});
  }
  return out;
}
function drawChart() {
  const L = lines(), W = 1000, H = 400, pl = 52, pr = 210, pt = 14, pb = 34;
  const svg = $('#fq-chart');
  if (!L.length) { svg.innerHTML = `<text x="${W / 2}" y="${H / 2}" text-anchor="middle" class="ax">點上方名稱加入比較</text>`; return; }
  const t0 = startT(), t1 = Math.max(...L.map(l => l.pts.at(-1)[0]));
  let lo = Math.min(0, ...L.flatMap(l => l.pts.map(p => p[1]))), hi = Math.max(0, ...L.flatMap(l => l.pts.map(p => p[1])));
  const span = hi - lo || 1, step = [1, 2, 5, 10, 20, 25, 50, 100].find(s => span / s <= 8) || 200;
  lo = Math.floor(lo / step) * step; hi = Math.ceil(hi / step) * step;
  const X = t => pl + (t - t0) / ((t1 - t0) || 1) * (W - pl - pr), Y = v => pt + (hi - v) / (hi - lo) * (H - pt - pb);
  let g = '';
  for (let v = lo; v <= hi + 1e-9; v += step) g += `<line x1="${pl}" x2="${W - pr}" y1="${Y(v)}" y2="${Y(v)}" class="${v === 0 ? 'z0' : 'gl'}"/><text x="${pl - 6}" y="${Y(v) + 4}" text-anchor="end" class="ax">${v > 0 ? '+' : ''}${v}%</text>`;
  // 月份刻度
  const d0 = tDate(t0), d1 = tDate(t1), months = (d1.getUTCFullYear() - d0.getUTCFullYear()) * 12 + d1.getUTCMonth() - d0.getUTCMonth();
  const every = months > 24 ? 6 : months > 9 ? 1 : 1;
  for (let y = d0.getUTCFullYear(), m = d0.getUTCMonth() + 1; ; m++) {
    if (m > 11) { y++; m = 0; }
    const t = (Date.UTC(y, m, 1) - BASE0) / DAY;
    if (t > t1) break;
    if (t < t0 || m % every) continue;
    const lab = m === 0 ? String(y) : `${m + 1}月`;
    if (months > 24 && m !== 0) continue;
    g += `<text x="${X(t)}" y="${H - 10}" text-anchor="middle" class="ax">${lab}</text><line x1="${X(t)}" x2="${X(t)}" y1="${H - pb}" y2="${H - pb + 4}" class="gl"/>`;
  }
  let p = '';
  for (const l of L) p += `<polyline fill="none" stroke="${l.s.color}" stroke-width="${l.s.idx ? 2 : 2.2}" ${l.s.dash ? `stroke-dasharray="${l.s.dash}"` : ''} points="${l.pts.map(q => X(q[0]).toFixed(1) + ',' + Y(q[1]).toFixed(1)).join(' ')}"/>`;
  // 右側標籤，避免重疊
  const labs = L.map(l => ({l, y: Y(l.pts.at(-1)[1]), v: l.pts.at(-1)[1]})).sort((a, b) => a.y - b.y);
  for (let i = 1; i < labs.length; i++) if (labs[i].y - labs[i - 1].y < 15) labs[i].y = labs[i - 1].y + 15;
  const over = labs.length ? labs.at(-1).y - (H - pb) : 0;
  if (over > 0) labs.forEach(a => a.y -= over);
  let t = '';
  for (const a of labs) t += `<line x1="${W - pr + 2}" x2="${W - pr + 12}" y1="${a.y}" y2="${a.y}" stroke="${a.l.s.color}" stroke-width="2" ${a.l.s.dash ? 'stroke-dasharray="3 2"' : ''}/><text x="${W - pr + 16}" y="${a.y + 4}" class="lb"><tspan class="${cls(a.v)}" font-weight="700">${pct(a.v, 1)}</tspan> ${esc(a.l.s.short)}</text>`;
  svg.innerHTML = g + p + t + `<line id="fq-x" y1="${pt}" y2="${H - pb}" class="xh" visibility="hidden"/>`;
  svg._m = {L, X, t0, t1, pl, pr, W};
  const late = L.filter(l => l.late).map(l => l.s.short);
  $('#fq-period').textContent = `期間：${md(tDate(t0))} 起到最新。標普 500 為價格指數（不含股息）；基金為原幣淨值報酬（累積級別，已含息）。` + (late.length ? `${late.join('、')} 在期間開始後才成立，從成立日起算。` : '');
}
function hover(e) {
  const svg = $('#fq-chart'), m = svg._m, tip = $('#fq-tip');
  if (!m) return;
  const r = svg.getBoundingClientRect(), x = (e.clientX - r.left) / r.width * m.W;
  if (x < m.pl || x > m.W - m.pr) { tip.hidden = true; svg.querySelector('#fq-x')?.setAttribute('visibility', 'hidden'); return; }
  const t = m.t0 + (x - m.pl) / (m.W - m.pl - m.pr) * (m.t1 - m.t0);
  const rows = m.L.map(l => { let q = l.pts[0]; for (const p of l.pts) { if (p[0] <= t) q = p; else break; } return [l.s, q[1]]; }).sort((a, b) => b[1] - a[1]);
  const xl = svg.querySelector('#fq-x'); xl.setAttribute('x1', x); xl.setAttribute('x2', x); xl.setAttribute('visibility', 'visible');
  tip.innerHTML = `<b>${md(tDate(Math.round(t)))}</b>` + rows.map(([s, v]) => `<div><i style="background:${s.color}"></i>${esc(s.short)}<span class="${cls(v)}">${pct(v, 1)}</span></div>`).join('');
  tip.hidden = false;
  const box = svg.parentElement.getBoundingClientRect();
  tip.style.left = Math.min(e.clientX - box.left + 14, box.width - tip.offsetWidth - 4) + 'px';
  tip.style.top = (e.clientY - box.top + 10) + 'px';
}
function chips() {
  $('#fq-chips').innerHTML = ALL.map(s => `<button type="button" class="chip${sel.has(s.id) ? ' on' : ''}" data-id="${s.id}" aria-pressed="${sel.has(s.id)}" style="--c:${s.color}"><i ${s.dash ? 'class="dash"' : ''}></i>${esc(s.short)}</button>`).join('');
}
function toggle(id) {
  sel.has(id) ? sel.delete(id) : sel.add(id);
  try { localStorage.setItem('fqSel', JSON.stringify([...sel])); } catch (e) {}
  chips(); drawChart(); table();
}

// ---------- 歷史漲跌幅比較 ----------
function table() {
  const cols = D.cols;
  $('#fq-hist thead').innerHTML = `<tr><th>基金／採用級別</th>${cols.map(c => `<th class="n">${esc(c.lab)}</th>`).join('')}</tr>`;
  const rowsAll = [IDX[0], ...F];
  $('#fq-hist tbody').innerHTML = rowsAll.map(s => {
    const r = D.table[s.id] || {}, idx = !!s.idx;
    return `<tr class="${idx ? 'idx' : ''}${sel.has(s.id) ? ' sel' : ''}" data-id="${s.id}"><td><button type="button" class="nm" title="點一下加入或取消走勢比較"><i style="background:${s.color}"></i>${esc(s.short)}${s.new ? '<span class="nw">新增</span>' : ''}</button><small>${esc(idx ? s.sub : s.cls)}</small></td>${cols.map(c => {
      const v = r[c.k];
      return `<td class="n ${v === 'na' ? 'na' : cls(v)}">${v === 'na' ? '未成立' : pct(v)}</td>`;
    }).join('')}</tr>`;
  }).join('');
}

// ---------- 震盪月份重點觀察 ----------
function months() {
  const dd = D.cols.filter(c => c.dd), tw = D.table.twii || {}, out = [];
  const mlab = c => c.k === 'mtd' ? c.lab.replace(/^\d+ 年 /, '').replace(/（.*/, '') : c.lab.replace(/^\d+ 年 /, '');
  const mtd = D.cols.find(c => c.k === 'mtd');
  if (mtd && typeof tw.mtd === 'number' && tw.mtd < 0) {
    const have = F.filter(f => typeof D.table[f.id]?.mtd === 'number'), worse = have.filter(f => D.table[f.id].mtd < tw.mtd);
    const deep = Math.min(...have.map(f => D.table[f.id].mtd));
    out.push(worse.length ? {red: 0, h: `${mlab(mtd)}有資料的 ${have.length} 檔中，${worse.length} 檔跌得比台股多。`, t: `台股 ${pct(tw.mtd)}，基金最深 ${pct(deep)}。`}
      : {red: 0, h: `${mlab(mtd)}有資料的 ${have.length} 檔全數跌得比台股少。`, t: `台股 ${pct(tw.mtd)}，基金最深只到 ${pct(deep)}。`});
  }
  for (const f of F) {
    const bad = dd.filter(c => typeof tw[c.k] === 'number' && tw[c.k] < 0 && typeof D.table[f.id]?.[c.k] === 'number' && D.table[f.id][c.k] < tw[c.k]);
    if (bad.length) out.push({red: 1, h: `${f.short}在 ${bad.map(mlab).join('、')}跌得比台股還多。`, t: bad.map(c => `${pct(D.table[f.id][c.k])} vs ${pct(tw[c.k])}`).join('、') + '。'});
  }
  const mm = dd.filter(c => c.k !== 'mtd');
  const best = F.map(f => ({f, v: mm.map(c => D.table[f.id]?.[c.k]).filter(v => typeof v === 'number')})).filter(x => x.v.length === mm.length && mm.length)
    .map(x => ({...x, w: Math.min(...x.v), i: x.v.indexOf(Math.min(...x.v))})).sort((a, b) => b.w - a.w)[0];
  if (best) out.push({red: 0, h: `${best.f.short}在震盪月最抗跌。`, t: `近 12 個月 ${mm.length} 個震盪月裡，最深只跌 ${pct(best.w)}（${mlab(mm[best.i])}）。`});
  $('#fq-months').innerHTML = out.map(o => `<div class="obs${o.red ? ' red' : ''}"><b>${esc(o.h)}</b>${esc(o.t)}</div>`).join('');
  $('#fq-months-h').textContent = `${D.last.slice(0, 4)} 年震盪月份重點觀察`;
}

// ---------- 基金卡片 ----------
function tile(lab, v, sub, raw) {
  return `<div class="tl"><span>${esc(lab)}</span><b class="${raw ? '' : cls(v)}">${raw ?? pct(v, 1)}</b>${sub ? `<small>${esc(sub)}</small>` : ''}</div>`;
}
function cards() {
  const tw = D.metrics.twii || {};
  $('#fq-cards').innerHTML = F.map(f => {
    const m = D.metrics[f.id] || {}, young = (new Date(D.last) - new Date(f.inception)) / DAY < 365;
    const ratio = m.vol1y && tw.vol1y ? (m.vol1y / tw.vol1y).toFixed(1) : null;
    const risk = young ? `成立未滿 1 年，績效紀錄還短。` : m.vol1y == null ? `淨值歷史還在累積，近 1 年的跌幅和波動之後會出現。` + (f.ccy === 'USD' ? '以美元計價，換回台幣會受匯率影響。' : '')
      : `近 1 年最大跌幅 ${pct(m.mdd1y, 1)}，台股同期 ${pct(tw.mdd1y, 1)}。年化波動 ${m.vol1y ?? '—'}%，約台股的 ${ratio ?? '—'} 倍。` + (f.tech ? `前十大持股有 ${f.tech}% 在科技類，產業集中。` : '') + (f.ccy === 'USD' ? '以美元計價，換回台幣會受匯率影響。' : '');
    const unit = f.ccy === 'USD' ? 'USD' : 'TWD';
    return `<article class="card${f.new ? ' nw' : ''}">
      <header><h3>${esc(f.name)}</h3><span class="tag">${f.new ? '新增・' : ''}${esc(f.tag)}</span></header>
      <p class="meta">${esc(f.cls)}｜${esc(f.inception.replaceAll('-', '/'))} 成立｜${esc(f.rr)}</p>
      <div class="tiles">
        ${tile(m.ytdLab || '今年以來', m.ytd)}${tile('近 1 年', young ? null : m.r1y)}${tile('近 1 年最大跌幅', young ? null : m.mdd1y)}
        ${tile('年化報酬', m.ann, m.annLab)}${tile('年化波動', null, young ? '' : `近 1 年・台股 ${tw.vol1y ?? '—'}%`, young || m.vol1y == null ? '—' : m.vol1y + '%')}${tile('同類排名', null, f.rank ? '近 1 年・' + f.rank[1] : '', f.rank ? f.rank[0] : '—')}
      </div>
      <p class="desc">${esc(f.desc)}</p>
      <p class="top"><b>前 5 大持股（${esc(f.top5date)}）：</b>${esc(f.top5)}</p>
      <p class="risk">風險：${esc(risk)}</p>
      ${f.note ? `<p class="risk">${esc(f.note)}</p>` : ''}
      <footer>
        <div class="code">國泰世華申購代號 <code>${esc(f.cathay)}</code><button type="button" class="cp" data-code="${esc(f.cathay)}">複製</button></div>
        <p class="src">最新淨值 ${m.nav != null ? esc(+m.nav.toFixed(4)) + ' ' + unit : '—'}（${esc((m.navDate || '').replaceAll('-', '/'))}）｜淨值：MoneyDJ；規模、持股、排名：鉅亨網</p>
      </footer>
    </article>`;
  }).join('');
}

// ---------- 重點結論 ----------
function conclude() {
  const M = D.metrics, tw = M.twii || {}, sp = M.spx || {}, T = D.table, out = [];
  const mm = D.cols.filter(c => c.dd && c.k !== 'mtd');
  const avg = id => { const v = mm.map(c => T[id]?.[c.k]).filter(x => typeof x === 'number'); return v.length === mm.length && mm.length ? v.reduce((a, b) => a + b, 0) / v.length : null; };
  const twAvg = avg('twii');
  const av = F.map(f => ({f, a: avg(f.id)})).filter(x => x.a != null).sort((a, b) => b.a - a.a);
  if (av.length && twAvg != null) {
    const worse = av.filter(x => x.a < twAvg);
    out.push(`<b>震盪時最抗跌：${esc(av[0].f.short)}。</b>近 12 個月台股跌超過 3% 的 ${mm.length} 個月，它平均 ${pct(av[0].a, 1)}，台股平均 ${pct(twAvg, 1)}。` + (worse.length ? `${worse.map(x => `${esc(x.f.short)}（${pct(x.a, 1)}）`).join('、')}平均跌得比台股還多。` : ''));
  }
  const r1 = F.filter(f => typeof M[f.id]?.r1y === 'number').sort((a, b) => M[b.id].r1y - M[a.id].r1y);
  if (r1.length) {
    const beat = r1.filter(f => M[f.id].r1y > (tw.r1y ?? Infinity)).length, low = r1.at(-1);
    out.push(`<b>近 1 年報酬最高：${esc(r1[0].short)} ${pct(M[r1[0].id].r1y, 1)}。</b>台股 ${pct(tw.r1y, 1)}、標普 500 ${pct(sp.r1y, 1)}；${r1.length} 檔中有 ${beat} 檔贏過台股，最低的是${esc(low.short)}（${pct(M[low.id].r1y, 1)}）。`);
  }
  const vv = F.filter(f => typeof M[f.id]?.vol1y === 'number').sort((a, b) => M[a.id].vol1y - M[b.id].vol1y);
  if (vv.length) out.push(`<b>波動最低：${esc(vv[0].short)}（年化 ${M[vv[0].id].vol1y}%）。</b>但近 1 年最大跌幅仍有 ${pct(M[vv[0].id].mdd1y, 1)}，低波動不等於保本；波動最高的是${esc(vv.at(-1).short)}（${M[vv.at(-1).id].vol1y}%）。`);
  const eq = FLOW.groups[0][1].filter(r => !r[2]), wk = 4;
  const inn = [...eq].sort((a, b) => b[1][wk] - a[1][wk])[0], outf = [...eq].sort((a, b) => a[1][wk] - b[1][wk])[0];
  const mmf = FLOW.groups[1][1].find(r => r[0] === '貨幣型');
  out.push(`<b>全球資金（${FLOW.week}）：</b>股票型流入最多是${esc(inn[0])}（${fnum(inn[1][wk])} 億美元），${outf[1][wk] < 0 ? `流出最多是${esc(outf[0])}（${fnum(outf[1][wk])} 億美元）` : `沒有股票型類別淨流出`}。貨幣型基金${mmf[1][wk] >= 0 ? '流入' : '流出'} ${fnum(Math.abs(mmf[1][wk]))} 億美元。`);
  $('#fq-concl').innerHTML = out.map((o, i) => `<li><span>${i + 1}</span><p>${o}</p></li>`).join('');
}

// ---------- 市場資金流向 ----------
function flows() {
  const wk = 4, rows = FLOW.groups.flatMap(g => g[1]);
  const mx = Math.max(...rows.map(r => Math.abs(r[1][wk])));
  $('#fq-flow-h').textContent = `本週（${FLOW.week}）各類基金淨流入／流出，億美元`;
  $('#fq-bars').innerHTML = FLOW.groups.map(([g, rs]) => `<p class="grp">${esc(g)}</p>` + rs.map(([n, v]) => {
    const w = Math.abs(v[wk]) / mx * 50;
    return `<div class="fb"><span>${esc(n)}</span><div class="trk"><i class="${v[wk] < 0 ? 'neg' : 'pos'}" style="${v[wk] < 0 ? `right:50%;width:${w}%` : `left:50%;width:${w}%`}"></i></div><b class="${cls(v[wk])}">${fnum(v[wk])} 億</b></div>`;
  }).join('')).join('');
  // 該注意的變化：上週流出、本週流入；近 5 週全數流入
  const ch = [];
  for (const [n, v] of rows) if (v[3] < 0 && v[4] > 0) ch.push(['flip', `${n}由流出轉為流入，本週 ${fnum(v[4])} 億美元。`]);
  for (const [n, v] of rows) if (v[3] > 0 && v[4] < 0) ch.push(['down', `${n}由流入轉為流出，本週 ${fnum(v[4])} 億美元。`]);
  for (const [n, v] of rows) if (v.slice(0, 5).every(x => x > 0)) ch.push(['up', `${n}本頁收錄的 5 週全數流入，本週 ${fnum(v[4])} 億美元。`]);
  $('#fq-chg').innerHTML = ch.map(([k, t]) => `<li class="${k}"><i>${k === 'flip' ? '⇄' : k === 'up' ? '↑' : '↓'}</i>${esc(t)}</li>`).join('');
  // 熱度表：週資料跟週資料比、年度跟年度比
  const head = `<tr><th>億美元</th>${FLOW.cols.map(c => `<th class="n">${esc(c)}</th>`).join('')}</tr>`;
  const scale = (i) => Math.max(...rows.map(r => Math.abs(r[1][i])));
  const wmax = Math.max(...[0, 1, 2, 3, 4].map(scale)), ymax = Math.max(...[5, 6, 7, 8].map(scale));
  const body = FLOW.groups.map(([g, rs]) => `<tr class="g"><td colspan="${FLOW.cols.length + 1}">${esc(g)}</td></tr>` + rs.map(([n, v, b]) => `<tr${b ? ' class="b"' : ''}><td>${esc(n)}</td>${v.map((x, i) => {
    const a = Math.min(1, Math.sqrt(Math.abs(x) / (i < 5 ? wmax : ymax))) * 0.75;
    return `<td class="n hm" style="background:${x >= 0 ? `rgba(214,69,65,${a.toFixed(2)})` : `rgba(39,140,90,${a.toFixed(2)})`}">${fnum(x)}</td>`;
  }).join('')}</tr>`).join('')).join('');
  $('#fq-heat').innerHTML = `<thead>${head}</thead><tbody>${body}</tbody>`;
}

// ---------- 啟動 ----------
function render() {
  chips(); drawChart(); table(); months(); cards(); conclude();
  $('#fq-upd').textContent = `淨值與指數更新：${D.updated}（台北時間），最新資料日 ${D.last.replaceAll('-', '/')}`;
}
async function init() {
  flows();
  try {
    const [d, c] = await Promise.all([fetch(RAW, {cache: 'no-store'}).then(r => r.json()), fetch(CFG, {cache: 'no-store'}).then(r => r.json())]);
    D = d; C = c; BASE0 = Date.parse(D.base + 'T00:00:00Z');
  } catch (e) {
    $('#fq-upd').textContent = '基金淨值資料載入失敗，請稍後重新整理。';
    return;
  }
  F = C.funds.map((f, i) => ({...f, color: PAL[i % PAL.length]}));
  ALL = [...IDX.map(s => ({...s, idx: 1})), ...F];
  const def = ['twii', 'spx', 'pimco', 'blk_figo', 'cathay_twhd'];
  try { const s = JSON.parse(localStorage.getItem('fqSel')); sel = new Set(Array.isArray(s) && s.length ? s : def); } catch (e) { sel = new Set(def); }
  render();
  $('#fq-chips').addEventListener('click', e => { const b = e.target.closest('.chip'); if (b) toggle(b.dataset.id); });
  $('#fq-hist').addEventListener('click', e => { const b = e.target.closest('.nm'); if (b) toggle(b.closest('tr').dataset.id); });
  $('#fq-range').addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    range = b.dataset.r; document.querySelectorAll('#fq-range button').forEach(x => x.setAttribute('aria-pressed', x === b)); drawChart();
  });
  const svg = $('#fq-chart');
  svg.addEventListener('pointermove', hover);
  svg.addEventListener('pointerleave', () => { $('#fq-tip').hidden = true; svg.querySelector('#fq-x')?.setAttribute('visibility', 'hidden'); });
  $('#fq-cards').addEventListener('click', async e => {
    const b = e.target.closest('.cp'); if (!b) return;
    try { await navigator.clipboard.writeText(b.dataset.code); b.textContent = '已複製'; } catch (x) { b.textContent = '請手動複製'; }
    setTimeout(() => b.textContent = '複製', 1500);
  });
}
init();
})();
