(()=>{
const RAW='https://raw.githubusercontent.com/papabear0802-lang/papabear0802-lang.github.io/data/';
const PAGE=100;
const $=id=>document.getElementById(id);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fmt=(n,dp)=>n==null||!isFinite(n)?'—':Number(n).toLocaleString('zh-TW',{minimumFractionDigits:dp,maximumFractionDigits:dp});
const dpOf=v=>v==null?2:Math.abs(v)>=1000?1:Math.abs(v)<1?4:2;
const cls=x=>x>0?'up':x<0?'dn':'';
const sign=x=>x>0?'+':'';
const pct=x=>x==null?'—':`${sign(x)}${fmt(x,2)}%`;
const vcls=v=>v==='偏多'?'b':v==='偏空'?'s':'n';
const verdictOf=s=>s>=2?'偏多':s<=-2?'偏空':'中性';
const TREND={1:'多頭','-1':'空頭',0:'盤整'};
const MKT={tw:'上市',two:'上櫃',us:'美股'};
const LIQ={tw:[0,1e7,1e8,1e9],us:[0,1e6,1e7,1e8]};
const money=(v,m)=>{if(v==null)return'—';if(m==='us'){return v>=1e9?'$'+fmt(v/1e9,1)+'B':v>=1e6?'$'+fmt(v/1e6,1)+'M':'$'+fmt(v/1e3,0)+'K'}return v>=1e8?fmt(v/1e8,1)+' 億':fmt(v/1e4,0)+' 萬'};
const SIG={
  bull:[1,()=>'均線多頭排列：收盤在月線之上，月線在季線之上'],bear:[-1,()=>'均線空頭排列：收盤在月線之下，月線在季線之下'],
  up20:[1,()=>'今天站上月線（20 日均線）'],dn20:[-1,()=>'今天跌破月線（20 日均線）'],
  kdg:[1,()=>'KD 黃金交叉'],kdgL:[1,()=>'KD 黃金交叉，且在 30 以下的低檔'],kdd:[-1,()=>'KD 死亡交叉'],kddH:[-1,()=>'KD 死亡交叉，且在 70 以上的高檔'],
  kob:[0,x=>`K 值 ${fmt(x.k,0)}，進入 80 以上超買區，短線容易震盪`],kos:[0,x=>`K 值 ${fmt(x.k,0)}，進入 20 以下超賣區，留意止跌訊號`],
  macdP:[1,()=>'MACD 柱狀體翻正，動能轉強'],macdN:[-1,()=>'MACD 柱狀體翻負，動能轉弱'],
  rsiH:[-1,x=>`RSI ${fmt(x.rsi,0)}，70 以上偏過熱`],rsiL:[1,x=>`RSI ${fmt(x.rsi,0)}，30 以下偏超賣`],
  bbU:[0,()=>'收盤突破布林上軌，走勢強但乖離大'],bbL:[0,()=>'收盤跌破布林下軌，走勢弱但乖離大'],
  volU:[1,x=>`成交量是 20 日均量的 ${fmt(x.vr,1)} 倍，價漲量增`],volD:[-1,x=>`成交量是 20 日均量的 ${fmt(x.vr,1)} 倍，價跌量增`],
  g1:[1,()=>'葛蘭碧買點 1：季線由下彎轉平或上揚，股價向上突破季線'],g2:[1,()=>'葛蘭碧買點 2：季線仍上揚，股價短暫跌破後又站回季線（假跌破）'],
  g3:[1,()=>'葛蘭碧買點 3：季線上揚，股價回測季線附近未跌破，再度上漲'],g4:[1,x=>`葛蘭碧買點 4：股價低於季線 ${fmt(Math.abs(bias(x)),0)}%，負乖離過大，今天出現反彈`],
  g5:[-1,()=>'葛蘭碧賣點 5：季線由上揚轉平或下彎，股價向下跌破季線'],g6:[-1,()=>'葛蘭碧賣點 6：季線仍下彎，股價短暫站上後又跌回季線（假突破）'],
  g7:[-1,()=>'葛蘭碧賣點 7：季線下彎，股價反彈到季線附近未站上，再度下跌'],g8:[-1,x=>`葛蘭碧賣點 8：股價高於季線 ${fmt(bias(x),0)}%，正乖離過大，今天開始拉回`],
  fibS:[1,()=>'回檔到費波納契關鍵支撐附近，今天止跌收紅'],fibR:[-1,()=>'反彈到費波納契關鍵壓力附近，今天轉弱收黑']};
function bias(x){return x.ma60?(x.c/x.ma60-1)*100:null}
const sigList=x=>(x.sig||[]).filter(c=>SIG[c]).map(c=>({p:SIG[c][0],text:SIG[c][1](x),code:c}));
const tvUrl=x=>'https://www.tradingview.com/chart/?symbol='+encodeURIComponent(x.mkt==='tw'?'TWSE:'+x.sym:x.mkt==='two'?'TPEX:'+x.sym:x.sym);

let view='watch',sortK='score',sortDir=-1,q='',page=0;
const F={v:'',s:[],t:'',l:0};
const sets={watch:null,tw:null,us:null};   // 每個範圍的資料：{updated,rows,note}
const loading={};
const details=new Map();                    // key → 完整資料（含走勢）

/* 完整資料（含走勢）整理成畫圖用的格式 */
function prep(x){
  if(x.B)return x;
  const ci=n=>x.cols.indexOf(n);
  x.B=x.bars.map(r=>({d:r[0],o:r[ci('o')],h:r[ci('h')],l:r[ci('l')],c:r[ci('c')],v:r[ci('v')],ma20:r[ci('ma20')],ma60:r[ci('ma60')],k:r[ci('k')],kd:r[ci('d')],dif:r[ci('dif')],dea:r[ci('dea')],osc:r[ci('osc')]}));
  const n=x.B.length,back=k=>n>k?x.B[n-1-k].c:null,last=x.B[n-1],prev=x.B[n-2];
  x.w=back(5)?(last.c/back(5)-1)*100:null;
  x.m=back(21)?(last.c/back(21)-1)*100:null;
  x.rng=prev?(last.h-last.l)/prev.c*100:null;
  const t20=x.B.slice(-20).filter(b=>b.v!=null);
  x.tv=t20.length?t20.reduce((s,b)=>s+b.c*b.v,0)/t20.length:null;
  x.trend=x.ma20==null||x.ma60==null?null:(x.c>x.ma20&&x.ma20>x.ma60)?1:(x.c<x.ma20&&x.ma20<x.ma60)?-1:0;
  x.key=x.mkt+'_'+x.sym;
  return x;
}
/* 表格每一列的共同格式 */
function rowFromItem(x){
  prep(x);
  return {key:x.key,sym:x.sym,name:x.name,mkt:x.mkt,etf:x.mkt!=='us'&&x.sym.startsWith('00')?1:0,date:x.date,c:x.c,pct:x.pct,w:x.w,m:x.m,rng:x.rng,trend:x.trend,
    k:x.k,d:x.d,rsi:x.rsi,osc:x.osc,vr:x.vr,tv:x.tv,hi52:x.hi52,lo52:x.lo52,ma20:x.ma20,ma60:x.ma60,score:x.score,verdict:x.verdict,pe:x.val?.pe??null,pes:x.val?.pes??null,eps:x.val?.eps??null,
    sig:x.signals.map(g=>g.code).filter(Boolean),sigs:x.signals,top:x.signals[0]?.text||''};
}
function rowFromArr(cols,a){
  const o={};cols.forEach((c,i)=>o[c]=a[i]);
  o.key=o.mkt+'_'+o.sym;o.etf=o.etf?1:0;o.verdict=verdictOf(o.score);o.sigs=sigList(o);o.top=o.sigs[0]?.text||'';
  return o;
}

function load(v){
  if(sets[v]||loading[v])return;
  loading[v]=true;
  const url=v==='watch'?'data.json':RAW+`u-${v}.json`;
  fetch(url,{cache:'no-cache'}).then(r=>{if(!r.ok)throw new Error(r.status);return r.json()}).then(d=>{
    if(v==='watch'){
      (d.items||[]).forEach(x=>{prep(x);details.set(x.key,x)});
      sets.watch={updated:d.updated,rows:(d.items||[]).map(rowFromItem),missing:d.missing||[]};
    }else{
      sets[v]={updated:d.updated,rows:d.rows.map(a=>rowFromArr(d.cols,a)),missing:d.missing||[],fresh:d.fresh};
    }
      applyLive(v);
  }).catch(()=>{sets[v]={rows:[],err:true}}).finally(()=>{loading[v]=false;if(view===v)render();if(sets[v]&&!sets[v].err)fetchLive(v)});
}

/* 即時報價：網頁直接向 TradingView 抓，每 10 秒更新；技術指標仍依每日收盤 */
const TVS='https://scanner.tradingview.com/',LIVE_MS=10*1000,TVCOLS=['name','close','change_abs','time'];
const USEX={left:'exchange',operation:'in_range',right:['NASDAQ','NYSE','AMEX','CBOE']};
const live={watch:null,tw:null,us:null},liveBusy={};
const tvName=s=>String(s).replace(/-/g,'.');
const hhmm=t=>new Date(t).toLocaleTimeString('zh-TW',{hour:'2-digit',minute:'2-digit',second:'2-digit',hour12:false,timeZone:'Asia/Taipei'});
function tvScan(m,body){return fetch(TVS+m+'/scan',{method:'POST',body:JSON.stringify(body)}).then(r=>{if(!r.ok)throw new Error('HTTP '+r.status);return r.json()}).then(j=>{if(!j||!Array.isArray(j.data))throw new Error('格式不符');return[m,j.data]})}
function liveKeyOf(m,r){const ex=String(r.s).split(':')[0],n=r.d[0];
  if(m==='taiwan')return ex==='TWSE'?'tw_'+n:ex==='TPEX'?'two_'+n:null;
  return 'us_'+n}
function applyLive(v){
  const S=sets[v],L=live[v];if(!S||!S.rows||!L||!L.map)return;
  let n=0;
  S.rows.forEach(x=>{
    if(!x.d0)x.d0={c:x.c,pct:x.pct,date:x.date};
    const q=L.map.get(x.mkt==='us'?'us_'+tvName(x.sym):x.key);
    const base=x.d0;x.c=base.c;x.pct=base.pct;x.date=base.date;x.chg=null;x.live=false;
    if(!q)return;
    const [,c,chg,t]=q;
    if(!(c>0)||!isFinite(chg)||!t||!(base.c>0))return;
    if(c/base.c>1.5||c/base.c<0.5)return;                    // 差太多多半是對錯標的，不採用
    const qd=new Date((t+(x.mkt==='us'?-5:8)*3600)*1000).toISOString().slice(0,10);
    if(base.date&&qd<base.date)return;                        // 比每日資料舊，不採用
    x.c=c;x.chg=chg;x.pct=c-chg>0?chg/(c-chg)*100:base.pct;x.date=qd;x.live=true;n++;
  });
  L.n=n;
}
function fetchLive(v,force){
  if(liveBusy[v])return;
  const L=live[v];if(!force&&L&&Date.now()-L.at<LIVE_MS-3000)return;
  let jobs;
  if(v==='tw')jobs=[tvScan('taiwan',{columns:TVCOLS,range:[0,6000]})];
  else if(v==='us')jobs=[tvScan('america',{filter:[USEX],columns:TVCOLS,range:[0,30000]})];
  else{
    const S=sets.watch;if(!S||!S.rows||!S.rows.length)return;
    const tw=S.rows.filter(x=>x.mkt!=='us').map(x=>x.sym),us=S.rows.filter(x=>x.mkt==='us').map(x=>tvName(x.sym));
    jobs=[];
    if(tw.length)jobs.push(tvScan('taiwan',{filter:[{left:'name',operation:'in_range',right:tw}],columns:TVCOLS,range:[0,500]}));
    if(us.length)jobs.push(tvScan('america',{filter:[USEX,{left:'name',operation:'in_range',right:us}],columns:TVCOLS,range:[0,500]}));
  }
  liveBusy[v]=true;if(view===v)render();
  Promise.all(jobs).then(rs=>{
    const map=new Map();
    rs.forEach(([m,data])=>data.forEach(r=>{const k=r&&r.d&&liveKeyOf(m,r);if(k&&!map.has(k))map.set(k,r.d)}));
    live[v]={at:Date.now(),map};applyLive(v);
  }).catch(e=>{const P=live[v];if(P&&P.map&&Date.now()-P.at<5*60*1000){P.fail=String(e&&e.message||e);return}/* 偶爾抓不到時先保留上一次報價 */live[v]={at:Date.now(),map:null,err:String(e&&e.message||e)};const S=sets[v];if(S&&S.rows)S.rows.forEach(x=>{if(x.d0){x.c=x.d0.c;x.pct=x.d0.pct;x.date=x.d0.date;x.live=false}})})
  .finally(()=>{liveBusy[v]=false;if(view===v)render()});
}
setInterval(()=>{if(!document.hidden)fetchLive(view)},LIVE_MS);
document.addEventListener('visibilitychange',()=>{if(!document.hidden){const L=live[view];if(!L||Date.now()-L.at>2*60*1000)fetchLive(view,true)}});
const liveNote=v=>v==='us'?'美股延遲約 15 分鐘':v==='tw'?'上市延遲約 15 分鐘、上櫃即時':'上市與美股延遲約 15 分鐘、上櫃即時';
function liveText(v,S){
  const L=live[v],dbg=/[?&]debug/.test(location.search);
  if(L&&L.map)return`<span class="live">報價 ${hhmm(L.at)} 更新</span> 網頁開著時每 10 秒自動更新（${liveNote(v)}）· 技術指標依每日收盤，資料 ${esc(S.updated)} · ${fmt(S.rows.length,0)} 檔`;
  if(liveBusy[v])return`抓取最新報價中… · 每日收盤資料 ${esc(S.updated)} · ${fmt(S.rows.length,0)} 檔`;
  if(L&&L.err)return`<span class="live">更新 ${esc(S.updated)}（台北）</span> 最新報價暫時抓不到，先顯示每日收盤${dbg?'（'+esc(L.err)+'）':''} · ${fmt(S.rows.length,0)} 檔`;
  return`<span class="live">更新 ${esc(S.updated)}（台北）</span> ${fmt(S.rows.length,0)} 檔`;
}

const GB=['g1','g2','g3','g4'],GS=['g5','g6','g7','g8'];
const hasSig=(x,c)=>{const g=x.sig||[];return g.includes(c)||(c==='kdg'&&g.includes('kdgL'))||(c==='kdd'&&g.includes('kddH'))||(c==='gB'&&GB.some(k=>g.includes(k)))||(c==='gS'&&GS.some(k=>g.includes(k)))};
function filtered(){
  const S=sets[view];if(!S)return[];
  const s=q.trim().toLowerCase();
  const a=S.rows.filter(x=>
    (!s||x.sym.toLowerCase().includes(s)||String(x.name).toLowerCase().includes(s))&&
    (!F.v||x.verdict===F.v)&&
    F.s.every(c=>hasSig(x,c))&&
    (F.t===''||String(x.etf)===F.t)&&
    (!F.l||(x.tv!=null&&x.tv>=LIQ[x.mkt==='us'?'us':'tw'][F.l])));
  const val=x=>sortK==='trend'?x.trend:sortK==='pe'?peNow(x):x[sortK];
  return a.sort((p,r)=>{const A=val(p),B=val(r);
    if(sortK==='pe'&&(A==null)!==(B==null))return A==null?1:-1; /* 沒有本益比的一律排最後 */
    if(typeof A==='string'||typeof B==='string')return sortDir*String(A??'').localeCompare(String(B??''),'zh-Hant');
    return sortDir*((A??-1e18)-(B??-1e18))||((r.tv??0)-(p.tv??0))});
}
let current=[];
function render(){
  document.querySelectorAll('th[data-k]').forEach(th=>th.querySelector('.ar').textContent=th.dataset.k===sortK?(sortDir>0?'↑':'↓'):'↕');
  const S=sets[view];
  if(!S){$('upd').textContent='資料載入中…';$('cnt').textContent='';$('list').innerHTML='<tr><td colspan="9" class="load">資料載入中…</td></tr>';$('pager').innerHTML='';load(view);return}
  if(S.err||!S.rows.length){
    $('upd').textContent=view==='watch'?'資料載入失敗，請重新整理頁面。':'全市場資料還沒產生，第一次更新完成後就會出現。';
    $('cnt').textContent='';$('list').innerHTML=`<tr><td colspan="9" class="empty">${view==='watch'?'還沒有資料。':'目前還沒有全市場資料，請先看「自選」。'}</td></tr>`;$('pager').innerHTML='';return}
  fetchLive(view);
  $('upd').innerHTML=liveText(view,S)+
    (view==='watch'&&S.missing.length?` · 這次沒抓到：${esc(S.missing.join('、'))}`:'')+
    (view!=='watch'&&S.missing.length?` · 另有 ${fmt(S.missing.length,0)} 檔這次沒抓到資料（多半是剛上市），沿用上次資料或暫不列入`:'');
  current=filtered();
  const pages=Math.max(1,Math.ceil(current.length/PAGE));if(page>=pages)page=pages-1;
  const a=current.slice(page*PAGE,page*PAGE+PAGE);
  $('cnt').textContent=current.length===S.rows.length?`共 ${fmt(current.length,0)} 檔`:`符合條件 ${fmt(current.length,0)} 檔（共 ${fmt(S.rows.length,0)} 檔）`;
  $('list').innerHTML=a.length?a.map(x=>{const dp=dpOf(x.c),tr=TREND[x.trend]||'—';return`<tr tabindex="0" data-s="${esc(x.key)}">
    <td><a class="tk" href="${esc(tvUrl(x))}" target="_blank" rel="noopener" title="在 TradingView 查看 ${esc(x.sym)} K 線">${esc(x.sym)}</a></td>
    <td class="co"><b>${esc(x.name)}</b><small>${MKT[x.mkt]||''}${x.etf?' · ETF':''} · ${esc(x.date)}</small></td>
    <td class="r num"><b>${fmt(x.c,dp)}</b><br><span class="${cls(x.pct)}" style="font-size:14px">${pct(x.pct)}</span></td>
    <td class="r num">${peTxt(peNow(x),x.pes)}</td>
    <td><div class="two"><span>週</span><b class="${cls(x.w)}">${pct(x.w)}</b><span>月</span><b class="${cls(x.m)}">${pct(x.m)}</b></div></td>
    <td class="hide-s"><div class="two"><span>日振幅</span><b>${x.rng==null?'—':fmt(x.rng,2)+'%'}</b><span>趨勢</span><b class="${x.trend===1?'up':x.trend===-1?'dn':''}">${tr}</b></div></td>
    <td class="hide-s"><div class="two"><span>KD</span><b>${fmt(x.k,0)}／${fmt(x.d,0)}</b><span>RSI</span><b>${fmt(x.rsi,0)}</b></div></td>
    <td class="hide-s r num">${money(x.tv,x.mkt)}</td>
    <td><span class="v ${vcls(x.verdict)}">${esc(x.verdict)} ${sign(x.score)}${x.score}</span>${x.top?`<span class="sig1">${esc(x.top)}</span>`:''}</td></tr>`}).join('')
    :'<tr><td colspan="9" class="empty">沒有符合條件的股票。</td></tr>';
  $('pager').innerHTML=pages>1?`<button type="button" data-p="-1" ${page?'':'disabled'}>上一頁</button><span>第 ${page+1}／${pages} 頁（第 ${fmt(page*PAGE+1,0)}–${fmt(Math.min(current.length,page*PAGE+PAGE),0)} 檔）</span><button type="button" data-p="1" ${page<pages-1?'':'disabled'}>下一頁</button>`:'';
}
$('pager').addEventListener('click',e=>{const b=e.target.closest('[data-p]');if(!b||b.disabled)return;page+=+b.dataset.p;hidePop();render();$('tblBox').scrollIntoView?.({block:'start'})});

/* 圖：K 線＋均線＋成交量，完整版再加 KD 與 MACD */
function chart(x,days,full){
  const b=x.B.slice(-days);
  const FB=full&&x.fib?fibLv(x.fib):null,W=full?720:540,L=4,R=FB?112:56,T=8;
  const P1=[T,full?210:170],PV=[P1[1]+4,P1[1]+(full?44:36)];
  const P2=full?[PV[1]+22,PV[1]+92]:null,P3=full?[P2[1]+22,P2[1]+92]:null;
  const H=(full?P3[1]:PV[1])+18;
  const n=b.length,cw=(W-L-R)/n,X=i=>L+cw*i+cw/2,bw=Math.max(1,cw*.62);
  const vals=b.flatMap(d=>[d.h,d.l,d.ma20,d.ma60]).filter(v=>v!=null);if(FB)vals.push(FB.hi,FB.lo);
  let hi=Math.max(...vals),lo=Math.min(...vals);const pad=(hi-lo)*.05||Math.abs(hi)*.01||1;hi+=pad;lo-=pad;
  const Y=v=>P1[0]+(hi-v)/(hi-lo)*(P1[1]-P1[0]);
  const vm=Math.max(...b.map(d=>d.v||0))||1,YV=v=>PV[1]-(v||0)/vm*(PV[1]-PV[0]);
  let s='';
  for(let i=0;i<=4;i++){const v=lo+(hi-lo)*i/4,y=Y(v);s+=`<line x1="${L}" x2="${W-R}" y1="${y}" y2="${y}" stroke="var(--rule)"/>`+(FB?'':`<text x="${W-R+4}" y="${y+4}" font-size="11" fill="var(--mute)">${fmt(v,dpOf(v))}</text>`)}
  const step=Math.ceil(n/(full?7:5));b.forEach((d,i)=>{if(i%step===0)s+=`<text x="${i===0?L:X(i)}" y="${H-4}" font-size="11" fill="var(--mute)" text-anchor="${i===0?'start':'middle'}">${esc(d.d.slice(5).replace('-','/'))}</text>`});
  b.forEach((d,i)=>{if(d.c==null||d.o==null||d.h==null||d.l==null)return;const c=d.c>=d.o?'var(--up)':'var(--dn)',x0=X(i);
    s+=`<rect x="${x0-bw/2}" y="${YV(d.v)}" width="${bw}" height="${PV[1]-YV(d.v)}" fill="var(--vol)" opacity=".7"/>`;
    s+=`<line x1="${x0}" x2="${x0}" y1="${Y(d.h)}" y2="${Y(d.l)}" stroke="${c}"/><rect x="${x0-bw/2}" y="${Math.min(Y(d.o),Y(d.c))}" width="${bw}" height="${Math.max(1,Math.abs(Y(d.o)-Y(d.c)))}" fill="${c}"/>`});
  const line=(key,f,col)=>{const p=b.map((d,i)=>d[key]==null?null:X(i).toFixed(1)+','+f(d[key]).toFixed(1)).filter(Boolean).join(' ');return p?`<polyline points="${p}" fill="none" stroke="${col}" stroke-width="1.6"/>`:''};
  s+=line('ma20',Y,'var(--ma20)')+line('ma60',Y,'var(--ma60)');
  if(FB){ /* 費波納契：一律 0＝一年收盤低、1＝一年收盤高，各比例價格標在右側 */
    const all=FB.all;
    const y38=Y(all.find(a=>a[0]===.382)[1]),y62=Y(all.find(a=>a[0]===.618)[1]);
    s+=`<rect x="${L}" y="${Math.min(y38,y62)}" width="${W-R-L}" height="${Math.abs(y62-y38)}" fill="var(--fib)" opacity=".07"/>`;
    const lab=all.map(([r,p])=>({r,p,y:Y(p),ty:Y(p)})).sort((a,b)=>a.y-b.y);
    const tagY=Y(b[n-1].c);
    for(let i=0;i<lab.length;i++){const a=lab[i];if(i&&a.ty<lab[i-1].ty+13)a.ty=lab[i-1].ty+13;if(Math.abs(a.ty-tagY)<13)a.ty=tagY+(a.ty<tagY?-13:13)}
    lab.forEach(a=>{const key=a.r===.382||a.r===.5||a.r===.618,end=a.r===0||a.r===1;
      s+=`<line x1="${L}" x2="${W-R}" y1="${a.y}" y2="${a.y}" stroke="var(--fib)" stroke-width="${end?1.2:1}" stroke-dasharray="${end?'':key?'5 3':'2 4'}" opacity="${key||end?.9:.55}"/>`;
      s+=`<text x="${W-R+4}" y="${a.ty+4}" font-size="11" fill="var(--fib)"${key?' font-weight="700"':''}>${a.r}｜${fmt(a.p,dpOf(a.p))}</text>`});
    const pt=(d,p,lbl,above)=>{const i=b.findIndex(z=>z.d===d);if(i<0)return;const cx=X(i),cy=Y(p),ty=above?cy-8:cy+16;
      s+=`<circle cx="${cx}" cy="${cy}" r="3.5" fill="none" stroke="var(--fib)" stroke-width="1.5"/><text x="${Math.min(Math.max(cx,L+40),W-R-40)}" y="${ty}" font-size="10.5" fill="var(--fib)" text-anchor="middle">${lbl} ${fmt(p,dpOf(p))}（${esc(d.slice(5).replace('-','/'))}）</text>`};
    pt(FB.hd,FB.hi,'一年收盤高',true);pt(FB.ld,FB.lo,'一年收盤低',false);
  }
  const last=b[n-1];s+=`<rect x="${W-R+1}" y="${Y(last.c)-8}" width="${Math.min(R-2,58)}" height="16" rx="3" fill="${last.c>=(b[n-2]||last).c?'var(--up)':'var(--dn)'}"/><text x="${W-R+4}" y="${Y(last.c)+4}" font-size="11" fill="#fff">${fmt(last.c,dpOf(last.c))}</text>`;
  if(full){
    const Yk=v=>P2[0]+(100-v)/100*(P2[1]-P2[0]);
    const mm=Math.max(...b.flatMap(d=>[d.dif,d.dea,d.osc].filter(v=>v!=null).map(Math.abs)))||1;
    const Ym=v=>(P3[0]+P3[1])/2-v/mm*(P3[1]-P3[0])/2;
    [20,80].forEach(v=>{s+=`<line x1="${L}" x2="${W-R}" y1="${Yk(v)}" y2="${Yk(v)}" stroke="var(--rule)" stroke-dasharray="3 3"/><text x="${W-R+4}" y="${Yk(v)+4}" font-size="11" fill="var(--mute)">${v}</text>`});
    s+=`<line x1="${L}" x2="${W-R}" y1="${Ym(0)}" y2="${Ym(0)}" stroke="var(--rule)"/><text x="${L}" y="${P2[0]-6}" font-size="11" fill="var(--mute)">KD</text><text x="${L}" y="${P3[0]-6}" font-size="11" fill="var(--mute)">MACD</text>`;
    b.forEach((d,i)=>{if(d.osc!=null)s+=`<rect x="${X(i)-bw/2}" y="${Math.min(Ym(0),Ym(d.osc))}" width="${bw}" height="${Math.abs(Ym(d.osc)-Ym(0))}" fill="${d.osc>=0?'var(--up)':'var(--dn)'}" opacity=".55"/>`});
    s+=line('k',Yk,'var(--ma20)')+line('kd',Yk,'var(--ma60)')+line('dif',Ym,'var(--ma20)')+line('dea',Ym,'var(--ma60)');
  }
  return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(x.sym)} 近 ${n} 日走勢">${s}</svg>`;
}
const legend=(full,x)=>`<div class="legend"><span><i style="background:var(--ma20)"></i>MA20${full?'／K／DIF':''}</span><span><i style="background:var(--ma60)"></i>MA60${full?'／D／DEA':''}</span><span><i style="background:var(--vol)"></i>成交量</span>${full&&x&&x.fib?'<span><i style="background:var(--fib)"></i>費波納契</span>':''}</div>`;
/* 統一刻度：不論漲跌，0＝一年收盤低點、1＝一年收盤高點，各比例＝低點＋(高−低)×比例 */
const FIB_R=[0.236,0.382,0.5,0.618,0.786];
function fibLv(f){const all=[0,...FIB_R,1].map(r=>[r,f.lo+(f.hi-f.lo)*r]);return {...f,all,lv:all.slice(1,-1)}}
function fibHtml(x,dp){
  if(!x.fib)return `<p class="small">${(x.bars||[]).length<40?`上市只有 ${(x.bars||[]).length} 個交易日，資料還不夠，暫不計算費波納契位置。`:'近一年高低點差距不到 10%，不計算費波納契位置。'}</p>`;
  const f=fibLv(x.fib),up=f.dir==='up',c=x.c,sup=f.lv.filter(([,p])=>p<c).sort((a,b)=>b[1]-a[1])[0],res=f.lv.filter(([,p])=>p>c).sort((a,b)=>a[1]-b[1])[0];
  const lvls=f.all.slice().reverse();
  return `<p class="small">1 為一年收盤高點 ${fmt(f.hi,dp)}（${esc(f.hd)}），0 為一年收盤低點 ${fmt(f.lo,dp)}（${esc(f.ld)}），由高到低排列。近一年${up?'先低後高，屬上漲波段，下方各位置看回檔支撐':'先高後低，屬下跌波段，上方各位置看反彈壓力'}。高低點以每日收盤價計算，不含上下影線。</p>
    <div class="fib">${lvls.map(([r,p])=>`<div class="${p<c?'b':'a'}${r===.382||r===.5||r===.618?' k':''}"><b>${r}</b><span>${fmt(p,dp)}</span></div>`).join('')}</div>
    <p class="small">目前 ${fmt(c,dp)}：下方最近支撐 ${sup?`${sup[0]}（${fmt(sup[1],dp)}）`:'—'}，上方最近壓力 ${res?`${res[0]}（${fmt(res[1],dp)}）`:'—'}。</p>`;
}
function gvHtml(x,dp){
  if(x.ma60==null)return `<p class="small">上市只有 ${x.B.length} 個交易日，還沒有季線（60 日均線），暫不判斷葛蘭碧八大法則。</p>`;
  const b=bias(x),B=x.B,n=B.length,m=B.map(d=>d.ma60);
  const s20=n>21&&m[n-1]!=null&&m[n-21]!=null?m[n-1]-m[n-21]:null;
  const dir=s20==null?'—':s20>0?'上揚':s20<0?'下彎':'走平';
  const g=x.signals.filter(z=>z.code&&z.code[0]==='g');
  return `<p class="small">以季線（60 日均線）為準：季線近 20 日${dir}，股價${b==null?'—':b>=0?`在季線之上，正乖離 ${fmt(b,1)}%`:`在季線之下，負乖離 ${fmt(-b,1)}%`}。${g.length?'':'今天沒有觸發葛蘭碧八大法則的買賣點。'}</p>`;
}
const rowOf=key=>current.find(r=>r.key===key)||(sets[view]&&sets[view].rows.find(r=>r.key===key));

/* 走勢資料：自選已在 data.json 裡，其他從 data 分支讀 */
const pending=new Map();
function getDetail(key){
  if(details.has(key))return Promise.resolve(details.get(key));
  if(!pending.has(key))pending.set(key,fetch(RAW+'d/'+encodeURIComponent(key)+'.json').then(r=>{if(!r.ok)throw new Error(r.status);return r.json()})
    .then(x=>{prep(x);details.set(key,x);return x}).finally(()=>pending.delete(key)));
  return pending.get(key);
}

/* 浮動預覽 */
const pop=$('pop');let popKey=null,popTimer=null;
function popHtml(x,det){
  const dp=dpOf(x.c),sg=det?det.signals:x.sigs;
  const body=det?legend(false,det)+chart(det,250,false):(det===false?'<div class="load">走勢圖暫時讀不到，點一下再試。</div>':'<div class="load">載入走勢圖…</div>');
  return `<div class="pt"><div><b>${esc(x.sym)}</b> ${esc(x.name)} <span class="small">${esc(x.date)}</span></div>
    <div><b class="${cls(x.pct)}">${fmt(x.c,dp)}</b> <span class="${cls(x.pct)}">${pct(x.pct)}</span> <span class="v ${vcls(x.verdict)}">${esc(x.verdict)} ${sign(x.score)}${x.score}</span></div></div>
    ${body}
    <div class="mini">
      <div><b>月線 MA20</b><span>${fmt(x.ma20,dp)}</span></div>
      <div><b>季線 MA60</b><span>${fmt(x.ma60,dp)}</span></div>
      <div><b>KD</b><span>${fmt(x.k,0)}／${fmt(x.d,0)}</span></div>
      <div><b>RSI</b><span>${fmt(x.rsi,0)}</span></div>
      <div><b>MACD 柱</b><span class="${cls(x.osc)}">${fmt(x.osc,dpOf(x.osc))}</span></div>
      <div><b>本益比</b><span>${peTxt(peNow(x),x.pes)}</span></div>
      <div><b>52 週高</b><span>${fmt(x.hi52,dp)}</span></div>
      <div><b>52 週低</b><span>${fmt(x.lo52,dp)}</span></div>
    </div>
    ${sg.length?`<ul>${sg.slice(0,3).map(g=>`<li class="${g.p>0?'up':g.p<0?'dn':''}">・${esc(g.text)}</li>`).join('')}</ul>`:''}
    <div class="foot">點一下看完整分析（含 KD、MACD 圖）</div>`;
}
let lastXY=[0,0];
function showPop(key){
  const x=rowOf(key);if(!x)return;
  if(popKey!==key){
    popKey=key;clearTimeout(popTimer);
    const det=details.get(key);
    pop.innerHTML=popHtml(x,det||null);
    if(!det)popTimer=setTimeout(()=>getDetail(key).then(d=>{if(popKey===key){pop.innerHTML=popHtml(x,d);placePop(...lastXY)}}).catch(()=>{if(popKey===key){pop.innerHTML=popHtml(x,false);placePop(...lastXY)}}),150);
  }
  pop.classList.add('on');
}
function placePop(cx,cy){
  lastXY=[cx,cy];
  const w=pop.offsetWidth,h=pop.offsetHeight,vw=innerWidth,vh=innerHeight,g=18;
  let x=cx+g;if(x+w>vw-8)x=Math.max(8,cx-g-w);
  let y=cy-h/2;y=Math.max(8,Math.min(vh-h-8,y));
  pop.style.left=x+'px';pop.style.top=y+'px';
}
function hidePop(){pop.classList.remove('on');popKey=null;clearTimeout(popTimer);document.querySelectorAll('tr.hov').forEach(t=>t.classList.remove('hov'))}
const list=$('list');
list.addEventListener('pointermove',e=>{
  if(e.pointerType!=='mouse')return;
  const tr=e.target.closest('tr[data-s]'),td=e.target.closest('td');
  if(!tr||!td||td!==tr.cells[0]){hidePop();return}  // 只有游標在代號那一格才跳出
  document.querySelectorAll('tr.hov').forEach(t=>t!==tr&&t.classList.remove('hov'));tr.classList.add('hov');
  showPop(tr.dataset.s);placePop(e.clientX,e.clientY);
});
list.addEventListener('pointerleave',hidePop);
list.addEventListener('focusin',e=>{const tr=e.target.closest('tr[data-s]');if(!tr)return;showPop(tr.dataset.s);const r=tr.getBoundingClientRect();placePop(Math.min(r.left+260,innerWidth-40),r.top+r.height/2)});
list.addEventListener('focusout',hidePop);
addEventListener('scroll',hidePop,{passive:true});

/* 完整分析 */
/* 本益比：pes = ok 有數值、loss 近四季虧損、na 沒有資料 */
function peTxt(pe,pes){return pe!=null?fmt(pe,pe>=100?0:1)+' 倍':pes==='loss'?'虧損':'—'}
/* 本益比＝目前股價（網頁開著時用最新報價）÷ 近四季 EPS，跟畫面上的股價同步 */
function peNow(x,price){const p=price??x.c;return x.eps>0&&p>0?p/x.eps:(x.eps==null&&x.pes==='ok'?x.pe:null)}
function peCells(x,price){
  const v=x.val||{},src=v.src==='yahoo'?'Yahoo Finance':v.src==='twse'?'證交所':v.src==='tpex'?'櫃買中心':'';
  const pe=peNow({eps:v.eps,pe:v.pe,pes:v.pes,c:x.c},price);
  const note=v.pes==='loss'?'近四季 EPS 為負':v.pes==='na'?(x.mkt==='us'?'沒有 EPS 資料':'虧損或未公布'):x.val?'':'ETF 或沒有資料';
  if(x.mkt==='us')return cell('本益比（最新價）',peTxt(pe,v.pes),[v.eps!=null?`近四季 EPS ${fmt(v.eps,2)}`:'',note,src].filter(Boolean).join('・'))+
    cell('預估本益比',v.fpe!=null?fmt(v.fpe,v.fpe>=100?0:1)+' 倍':'—',v.pb!=null?`股價淨值比 ${fmt(v.pb,2)}`:'');
  return cell('本益比（最新價）',peTxt(pe,v.pes),[v.eps!=null?`近四季 EPS ${fmt(v.eps,2)}`:'',note].filter(Boolean).join('・'))+
    cell('殖利率／淨值比',`${v.dy!=null?fmt(v.dy,2)+'%':'—'}／${v.pb!=null?fmt(v.pb,2):'—'}`,src?`${src}${v.vd?' '+esc(v.vd.slice(5).replace('-','/')):''} 公布`:'');
}
function cell(t,v,note){return`<div class="cell"><b>${esc(t)}</b><span>${v}</span>${note?`<em>${esc(note)}</em>`:''}</div>`}
function openDlg(){const d=$('dlg');if(d.showModal&&!d.open)d.showModal();else d.setAttribute('open','')}
function openDetail(key){
  const r=rowOf(key);if(!r)return;hidePop();
  const det=details.get(key);
  if(!det){
    $('detail').innerHTML=`<h2>${esc(r.name)} <span class="small">${esc(r.sym)}</span></h2><div class="load">載入中…</div>`;openDlg();
    getDetail(key).then(()=>{if($('dlg').open)openDetail(key)}).catch(()=>{$('detail').innerHTML=`<h2>${esc(r.name)} <span class="small">${esc(r.sym)}</span></h2><div class="load">走勢資料暫時讀不到，請稍後再試。</div>`});
    return;
  }
  const x=det,dp=dpOf(x.c),L=r.live?r:null,pc=L?L.c:x.c,pchg=L?L.chg:x.chg,ppct=L?L.pct:x.pct;
  const pos52=(x.hi52!=null&&x.lo52!=null&&x.hi52>x.lo52)?Math.round((x.c-x.lo52)/(x.hi52-x.lo52)*100):null;
  $('detail').innerHTML=`<div class="dh"><div><h2>${esc(x.name)} <span class="small">${esc(x.sym)} · ${x.mkt==='us'?'美股 USD':(MKT[x.mkt]||'台股')+' TWD'}</span></h2><p class="small">${L?`${esc(L.date)} 最新報價（${hhmm(live[view]?.at||Date.now())} 抓取）；圖與指標依 ${esc(x.date)} 收盤`:`${esc(x.date)} 收盤`} · <a href="${esc(tvUrl(x))}" target="_blank" rel="noopener">在 TradingView 查看</a></p></div>
    <div style="text-align:right"><div class="px ${cls(pchg)}">${fmt(pc,dp)}</div><div class="${cls(pchg)}">${sign(pchg)}${fmt(pchg,dp)}（${pct(ppct)}）</div></div></div>
    <p style="margin:10px 0 0"><span class="v ${vcls(x.verdict)}">技術面${esc(x.verdict)}（${sign(x.score)}${x.score}）</span></p>
    ${legend(true,x)}${chart(x,250,true)}
    <div class="grid">
      ${cell('績效 週／月',`<span class="${cls(x.w)}">${pct(x.w)}</span>／<span class="${cls(x.m)}">${pct(x.m)}</span>`,'')}
      ${cell('月線 MA20',fmt(x.ma20,dp),x.ma20!=null?(x.c>=x.ma20?'在月線之上':'在月線之下'):'')}
      ${cell('季線 MA60',fmt(x.ma60,dp),x.ma60!=null?(x.c>=x.ma60?'在季線之上':'在季線之下'):'')}
      ${cell('KD',`${fmt(x.k,0)}／${fmt(x.d,0)}`,x.k>80?'超買區':x.k<20?'超賣區':x.k>x.d?'K 在 D 之上':'K 在 D 之下')}
      ${cell('RSI 14',fmt(x.rsi,0),x.rsi>=70?'偏過熱':x.rsi<=30?'偏超賣':'中間區')}
      ${cell('MACD 柱',fmt(x.osc,dpOf(x.osc)),x.osc>=0?'動能偏強':'動能偏弱')}
      ${cell('布林上／下軌',`${fmt(x.bbu,dp)}<br>${fmt(x.bbl,dp)}`,'')}
      ${cell('量比',fmt(x.vr,2),x.vr>=1.5?'明顯放量':x.vr<.7?'量縮':'')}
      ${cell('日均成交值',money(x.tv,x.mkt),'近 20 個交易日')}
      ${peCells(x,pc)}
      ${cell('52 週位置',pos52==null?'—':pos52+'%',`高 ${fmt(x.hi52,dp)}／低 ${fmt(x.lo52,dp)}`)}
    </div>
    <b>費波納契回檔／反彈位</b>
    ${fibHtml(x,dp)}
    <b>葛蘭碧八大法則</b>
    ${gvHtml(x,dp)}
    <b>今天的訊號</b>
    <ul class="sig">${x.signals.length?x.signals.map(g=>`<li><span class="t">${esc(g.tag)}</span><span class="${g.p>0?'up':g.p<0?'dn':''}">${esc(g.text)}</span></li>`).join(''):'<li>今天沒有明顯的技術訊號。</li>'}</ul>`;
  openDlg();
}
$('closeBtn').addEventListener('click',()=>$('dlg').close());
$('dlg').addEventListener('click',e=>{if(e.target===$('dlg'))$('dlg').close()});
list.addEventListener('click',e=>{if(e.target.closest('a'))return;const tr=e.target.closest('tr[data-s]');if(tr)openDetail(tr.dataset.s)});
list.addEventListener('keydown',e=>{const tr=e.target.closest('tr[data-s]');if(tr&&!e.target.closest('a')&&(e.key==='Enter'||e.key===' ')){e.preventDefault();openDetail(tr.dataset.s)}});

$('mkt').addEventListener('click',e=>{const b=e.target.closest('[data-m]');if(!b)return;view=b.dataset.m;page=0;hidePop();document.querySelectorAll('#mkt button').forEach(x=>x.classList.toggle('on',x===b));render()});
let qt=null;$('q').addEventListener('input',e=>{clearTimeout(qt);qt=setTimeout(()=>{q=e.target.value;page=0;render()},150)});
[['fV','v'],['fT','t'],['fL','l']].forEach(([id,k])=>$(id).addEventListener('change',e=>{F[k]=k==='l'?+e.target.value:e.target.value;page=0;render()}));
document.querySelector('thead').addEventListener('click',e=>{const th=e.target.closest('th[data-k]');if(!th)return;const k=th.dataset.k;if(k===sortK)sortDir=-sortDir;else{sortK=k;sortDir=(k==='sym'||k==='name')?1:-1}page=0;render()});
/* 訊號篩選：最多 5 個，要同時符合 */
const MAXSIG=5,sigRow=$('sigRow');
function sigSync(){
  const sel=[...sigRow.querySelectorAll('select')];
  F.s=[...new Set(sel.map(x=>x.value).filter(Boolean))];
  sel.forEach(x=>x.nextElementSibling.hidden=sel.length===1&&!x.value);
  let add=sigRow.querySelector('.add');
  if(sel.length<MAXSIG&&sel.every(x=>x.value)){if(!add){add=document.createElement('button');add.type='button';add.className='add';add.textContent='＋ 再加一個訊號';sigRow.appendChild(add)}}
  else if(add)add.remove();
  page=0;render();
}
function sigAdd(){const n=$('sigTpl').content.firstElementChild.cloneNode(true);const add=sigRow.querySelector('.add');sigRow.insertBefore(n,add);return n}
sigRow.addEventListener('change',sigSync);
sigRow.addEventListener('click',e=>{
  if(e.target.closest('.add')){const n=sigAdd();sigSync();n.querySelector('select').focus();return}
  const rm=e.target.closest('.rm');if(!rm)return;
  const all=sigRow.querySelectorAll('.sg');
  if(all.length>1)rm.parentElement.remove();else rm.previousElementSibling.value='';
  sigSync();
});
sigAdd();sigSync();
})();
