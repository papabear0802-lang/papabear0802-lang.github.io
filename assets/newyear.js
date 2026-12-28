/* 新年主題（首頁與各工具頁共用）：頁首包成紅金主視覺，加燈泡串、問候語、星光、金色煙火、福燈籠、2027 金字、背景光暈、燈籠鞭炮紅包元寶與金色彩帶 */
(function(){
  var RM=matchMedia('(prefers-reduced-motion: reduce)').matches;
  var GOLD=['#ffd76a','#fff1b8','#ff4d4d','#ff9a3d','#ffe066','#ff6fae','#ffd76a','#9be7ff'];
  function el(t,c){var e=document.createElement(t);if(c)e.className=c;e.setAttribute('aria-hidden','true');return e}
  function lights(){var d=el('div','xlights');for(var i=0;i<16;i++)d.appendChild(document.createElement('i'));return d}
  function greet(){var p=document.createElement('span');p.className='xgreet';p.textContent='🎆 新年快樂 Happy New Year 2027 🧧';return p}
  function LANTERN(t){return '<svg viewBox="0 0 120 200" aria-hidden="true">'
   +'<defs><radialGradient id="xlg'+t+'" cx=".45" cy=".4" r=".7"><stop offset="0" stop-color="#ff6b5a"/><stop offset=".6" stop-color="#d81e24"/><stop offset="1" stop-color="#8e0c12"/></radialGradient>'
   +'<radialGradient id="xlh'+t+'"><stop offset="0" stop-color="#fff2b0" stop-opacity=".9"/><stop offset="1" stop-color="#ffd76a" stop-opacity="0"/></radialGradient></defs>'
   +'<path d="M60 0 V26" stroke="#c9a640" stroke-width="2"/>'
   +'<rect x="38" y="24" width="44" height="12" rx="3" fill="#e6b53a"/>'
   +'<ellipse class="lg" cx="60" cy="94" rx="64" ry="58" fill="url(#xlh'+t+')"/>'
   +'<ellipse cx="60" cy="94" rx="52" ry="58" fill="url(#xlg'+t+')"/>'
   +'<path d="M60 36 Q34 94 60 152 M60 36 Q86 94 60 152 M60 36 Q16 94 60 152 M60 36 Q104 94 60 152" fill="none" stroke="#ffb3a0" stroke-width="1.6" opacity=".55"/>'
   +'<text x="60" y="110" text-anchor="middle" font-family="Noto Serif TC,serif" font-weight="700" font-size="44" fill="#ffd76a" stroke="#8e0c12" stroke-width=".8">福</text>'
   +'<rect x="38" y="148" width="44" height="12" rx="3" fill="#e6b53a"/>'
   +'<path d="M48 160 V196 M54 160 V200 M60 160 V198 M66 160 V200 M72 160 V196" stroke="#e6b53a" stroke-width="2.4" stroke-linecap="round"/>'
   +'<circle cx="60" cy="166" r="5" fill="#d81e24"/>'
   +'</svg>'}
  var CRACK=(function(){var s='<svg viewBox="0 0 60 220" aria-hidden="true"><path d="M30 0 V200" stroke="#c9a640" stroke-width="2"/>';
    for(var i=0;i<9;i++){var y=14+i*21,x=i%2?32:10;s+='<rect x="'+x+'" y="'+y+'" width="18" height="16" rx="3" fill="#d81e24" stroke="#8e0c12"/><rect x="'+x+'" y="'+(y+6)+'" width="18" height="3" fill="#ffd76a"/>'}
    return s+'<path d="M30 200 L26 214 M30 200 L34 214 M30 200 V218" stroke="#ffd76a" stroke-width="2" stroke-linecap="round"/></svg>'})();
  var ENV='<svg viewBox="0 0 120 150" aria-hidden="true"><ellipse cx="60" cy="146" rx="50" ry="4" fill="#000" opacity=".12"/>'
   +'<rect x="16" y="10" width="88" height="130" rx="8" fill="#d81e24"/><path d="M16 18 Q60 62 104 18 V10 H16 Z" fill="#b5141b"/>'
   +'<circle cx="60" cy="48" r="16" fill="#ffd76a"/><text x="60" y="55" text-anchor="middle" font-family="Noto Serif TC,serif" font-weight="700" font-size="20" fill="#b5141b">福</text>'
   +'<path d="M30 84 H90 M30 98 H90 M30 112 H90" stroke="#ffd76a" stroke-width="2" opacity=".6"/></svg>';
  var INGOT='<svg viewBox="0 0 160 100" aria-hidden="true"><ellipse cx="80" cy="94" rx="70" ry="5" fill="#000" opacity=".12"/>'
   +'<defs><linearGradient id="xig" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff1b8"/><stop offset=".5" stop-color="#f5c84c"/><stop offset="1" stop-color="#b8860b"/></linearGradient></defs>'
   +'<path d="M14 54 Q40 40 56 56 Q80 70 104 56 Q120 40 146 54 Q140 88 80 90 Q20 88 14 54 Z" fill="url(#xig)" stroke="#9a6f0a"/>'
   +'<ellipse cx="80" cy="50" rx="26" ry="18" fill="url(#xig)" stroke="#9a6f0a"/>'
   +'<circle cx="26" cy="80" r="11" fill="url(#xig)" stroke="#9a6f0a"/><rect x="22" y="76" width="8" height="8" fill="#b8860b"/>'
   +'<circle cx="136" cy="82" r="9" fill="url(#xig)" stroke="#9a6f0a"/><rect x="133" y="79" width="6" height="6" fill="#b8860b"/></svg>';
  function burst(host,x,y,r,color,delay,dur){
    var f=el('div','xfw');f.style.left=x;f.style.top=y;f.style.color=color;
    for(var k=0;k<14;k++){var i=document.createElement('i');i.style.setProperty('--a',(k*360/14)+'deg');i.style.setProperty('--r',r+'px');
      i.style.setProperty('--dl',delay+'s');i.style.setProperty('--d',dur+'s');f.appendChild(i)}
    host.appendChild(f);
  }
  function decorate(hero){
    if(hero.querySelector('.xlayer'))return;
    hero.classList.add('xdeco');
    var L=el('div','xlayer');
    for(var i=0;i<26;i++){var s=el('i','xstar');s.style.left=(Math.random()*100)+'%';s.style.top=(Math.random()*70)+'%';
      var z=1+Math.random()*2;s.style.width=s.style.height=z+'px';s.style.animationDelay=(-Math.random()*3)+'s';
      s.style.animationDuration=(2+Math.random()*3)+'s';L.appendChild(s)}
    L.appendChild(el('div','xglow'));
    var y=el('div','xyear');y.textContent='2027';L.appendChild(y);
    if(!RM){var P=[[12,28],[34,18],[58,30],[78,16],[24,60],[66,58]];
      P.forEach(function(p,j){burst(L,p[0]+'%',p[1]+'%',30+Math.random()*26,GOLD[j%GOLD.length],j*0.7+Math.random()*0.5,3.2+Math.random()*1.4)})}
    L.insertAdjacentHTML('beforeend','<svg class="xlantern" viewBox="0 0 120 200" aria-hidden="true">'+LANTERN('h').replace(/^<svg[^>]*>/,''));
    hero.insertBefore(L,hero.firstChild);
  }
  function bokeh(){
    if(document.querySelector('.xbokeh'))return;
    var w=el('div','xbokeh'),c=['#ffd76a','#ff4d4d','#ff9a3d','#ffd76a','#e8323c','#ffcf5a','#ff6b5a','#ffd76a'];
    for(var i=0;i<8;i++){var s=document.createElement('span'),z=120+Math.random()*180;
      s.style.width=s.style.height=z+'px';s.style.left=(Math.random()*95-5)+'%';s.style.top=(15+Math.random()*85-5)+'%';
      s.style.background=c[i];s.style.animationDelay=(-Math.random()*9)+'s';w.appendChild(s)}
    document.body.appendChild(w);
  }
  function confetti(){
    if(RM||document.querySelector('.xsnow'))return;
    var old=document.querySelector('.snow');if(old)old.remove();
    var w=el('div','xsnow'),n=innerWidth<600?26:50,sym=['✦','✧','•','✦'];
    for(var i=0;i<n;i++){var b=document.createElement('b'),far=Math.random()<.35,col=GOLD[i%GOLD.length];
      if(i%3===0){b.className='c'+(far?' far':'');b.style.background=col}
      else{b.textContent=sym[i%4];b.style.color=col;b.style.fontSize=(far?7+Math.random()*5:11+Math.random()*10)+'px';if(far)b.className='far'}
      b.style.left=(Math.random()*100)+'%';
      b.style.animationDuration=(far?15+Math.random()*12:8+Math.random()*9)+'s';b.style.animationDelay=(-Math.random()*24)+'s';
      b.style.setProperty('--dx',(Math.random()*90-45)+'px');w.appendChild(b)}
    document.body.appendChild(w);
  }
  function scene(){
    if(document.querySelector('.xscene'))return;
    var w=el('div','xscene');
    w.innerHTML='<div class="xf xl1">'+LANTERN('a')+'</div><div class="xf xl2">'+LANTERN('b')+'</div>'
      +'<div class="xf xcrack">'+CRACK+'</div><div class="xf xenv">'+ENV+'</div><div class="xf xingot">'+INGOT+'</div>';
    document.body.appendChild(w);
    roomy();addEventListener('resize',roomy);
  }
  /* 兩側留白夠寬時裝飾完整顯示；不夠寬時淡淡的放在內容後面，不影響閱讀 */
  function roomy(){
    var w=document.querySelector('.xscene');if(!w)return;
    var m=document.querySelector('.band')||document.querySelector('main')||document.body,r=m.getBoundingClientRect();
    var c=getComputedStyle(m),pad=parseFloat(c.paddingLeft)||0;
    w.classList.toggle('xroom',r.left+pad>=150);
  }
  function setup(){
    var hero=document.querySelector('.xhero')||document.querySelector('.hero');
    if(!hero){
      var main=document.querySelector('main')||document.body,top=main.querySelector('.top')||document.querySelector('header.top');
      if(top){hero=top}
      else{var h1=main.querySelector('h1');if(!h1)return;hero=document.createElement('div');
        h1.parentNode.insertBefore(hero,h1);hero.appendChild(h1);
        var n=hero.nextElementSibling;if(n&&n.classList.contains('sub'))hero.appendChild(n)}
      hero.classList.add('xhero');hero.insertBefore(lights(),hero.firstChild);
      var h=hero.querySelector('h1');if(h)h.parentNode.insertBefore(greet(),h);
    }
    decorate(hero);bokeh();scene();confetti();
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',setup);else setup();
  window.addEventListener('pageshow',setup);
})();
