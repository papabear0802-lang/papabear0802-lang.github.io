/* 耶誕主題（首頁與各工具頁共用）：頁首包成綠色主視覺，加燈串、問候語、星光、聖誕樹、雪橇、背景光暈、背景人物與飄雪 */
(function(){
  var RM=matchMedia('(prefers-reduced-motion: reduce)').matches;
  function el(t,c){var e=document.createElement(t);if(c)e.className=c;e.setAttribute('aria-hidden','true');return e}
  function lights(){var d=el('div','xlights');for(var i=0;i<16;i++)d.appendChild(document.createElement('i'));return d}
  function greet(){var p=document.createElement('span');p.className='xgreet';p.textContent='🎄 聖誕快樂 Merry Christmas ✨';return p}
  var TREE='<svg class="xtree" viewBox="0 0 150 180" aria-hidden="true">'
   +'<defs><linearGradient id="xtg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#2f9a5e"/><stop offset="1" stop-color="#14583a"/></linearGradient>'
   +'<radialGradient id="xsg"><stop offset="0" stop-color="#fff6c8"/><stop offset=".5" stop-color="#f2c14e"/><stop offset="1" stop-color="#f2c14e" stop-opacity="0"/></radialGradient></defs>'
   +'<ellipse cx="75" cy="172" rx="70" ry="9" fill="#fff" opacity=".85"/>'
   +'<rect x="68" y="146" width="14" height="20" rx="2" fill="#6b4226"/>'
   +'<path d="M75 40 L120 98 H100 L132 140 H18 L50 98 H30 Z" fill="url(#xtg)"/>'
   +'<path d="M75 22 L106 64 H90 L114 96 H36 L60 64 H44 Z" fill="#2a8a54"/>'
   +'<path d="M40 82 Q75 100 108 76 M30 122 Q78 142 122 116" fill="none" stroke="#f2c14e" stroke-width="2.5" stroke-linecap="round" opacity=".9"/>'
   +'<path d="M58 52 Q75 62 92 48" fill="none" stroke="#f2c14e" stroke-width="2" stroke-linecap="round" opacity=".9"/>'
   +'<circle class="tw" cx="62" cy="70" r="4.5" fill="#ff4d4d"/><circle class="tw d1" cx="92" cy="86" r="4.5" fill="#6ab8ff"/>'
   +'<circle class="tw d2" cx="50" cy="108" r="5" fill="#f2c14e"/><circle class="tw" cx="98" cy="122" r="5" fill="#ff4d4d"/>'
   +'<circle class="tw d1" cx="72" cy="112" r="4" fill="#fff"/><circle class="tw d2" cx="40" cy="132" r="4.5" fill="#6ab8ff"/>'
   +'<circle class="tw d1" cx="114" cy="134" r="4" fill="#f2c14e"/><circle class="tw" cx="80" cy="50" r="3.5" fill="#fff"/>'
   +'<circle cx="75" cy="18" r="16" fill="url(#xsg)" opacity=".8"/>'
   +'<path class="ts" d="M75 6 L78.5 15 L88 15.5 L80.5 21 L83 30 L75 25 L67 30 L69.5 21 L62 15.5 L71.5 15 Z" fill="#ffd95e" stroke="#fff3c4" stroke-width="1"/>'
   +'<rect x="22" y="150" width="26" height="20" rx="2" fill="#c62828"/><rect x="33" y="150" width="4" height="20" fill="#f2c14e"/><rect x="22" y="157" width="26" height="4" fill="#f2c14e"/>'
   +'<rect x="100" y="154" width="24" height="16" rx="2" fill="#1f6fd1"/><rect x="110" y="154" width="4" height="16" fill="#fff"/>'
   +'</svg>';
  var SLEIGH='<svg class="xsleigh" viewBox="0 0 140 40" aria-hidden="true" fill="#fff3c4">'
   +'<path d="M4 30 Q2 22 10 22 H34 L40 14 Q42 12 44 14 L40 26 H8 Q6 26 6 30 Z"/>'
   +'<path d="M2 33 H44 Q48 33 48 30" fill="none" stroke="#fff3c4" stroke-width="2"/>'
   +'<circle cx="22" cy="14" r="5" fill="#ff6b6b"/><path d="M19 9 L25 9 L22 2 Z" fill="#ff6b6b"/>'
   +'<path d="M48 24 L66 20 M74 20 L96 16" stroke="#fff3c4" stroke-width="1.2"/>'
   +'<path d="M66 22 Q66 16 72 16 H80 L84 10 L86 12 L83 18 Q82 24 76 24 L74 30 H72 L72 25 H68 L67 30 H65 Z"/>'
   +'<path d="M84 10 L82 5 M84 10 L88 6" stroke="#fff3c4" stroke-width="1.2"/>'
   +'<path d="M96 18 Q96 12 102 12 H110 L114 6 L116 8 L113 14 Q112 20 106 20 L104 26 H102 L102 21 H98 L97 26 H95 Z"/>'
   +'<path d="M114 6 L112 1 M114 6 L118 2" stroke="#fff3c4" stroke-width="1.2"/><circle cx="116" cy="10" r="1.6" fill="#ff4d4d"/>'
   +'</svg>';
  function decorate(hero){
    if(hero.querySelector('.xlayer'))return;
    hero.classList.add('xdeco');
    var L=el('div','xlayer');
    for(var i=0;i<26;i++){var s=el('i','xstar');s.style.left=(Math.random()*100)+'%';s.style.top=(Math.random()*70)+'%';
      var z=1+Math.random()*2;s.style.width=s.style.height=z+'px';s.style.animationDelay=(-Math.random()*3)+'s';
      s.style.animationDuration=(2+Math.random()*3)+'s';L.appendChild(s)}
    L.appendChild(el('div','xhill'));
    L.insertAdjacentHTML('beforeend',TREE+(RM?'':SLEIGH));
    hero.insertBefore(L,hero.firstChild);
  }
  function bokeh(){
    if(document.querySelector('.xbokeh'))return;
    var w=el('div','xbokeh'),c=['#f2c14e','#ff5d5d','#4dd88a','#f2c14e','#6ab8ff','#ff9a5d','#f2c14e','#4dd88a'];
    for(var i=0;i<8;i++){var s=document.createElement('span'),z=120+Math.random()*180;
      s.style.width=s.style.height=z+'px';s.style.left=(Math.random()*95-5)+'%';s.style.top=(15+Math.random()*85-5)+'%';
      s.style.background=c[i];s.style.animationDelay=(-Math.random()*9)+'s';w.appendChild(s)}
    document.body.appendChild(w);
  }
  function snow(){
    if(RM||document.querySelector('.xsnow'))return;
    var old=document.querySelector('.snow');if(old)old.remove();
    var w=el('div','xsnow'),n=innerWidth<600?26:48,f=['❄','❅','❆','•','•'];
    for(var i=0;i<n;i++){var b=document.createElement('b'),far=Math.random()<.4;b.textContent=f[i%5];if(far)b.className='far';
      b.style.left=(Math.random()*100)+'%';b.style.fontSize=(far?6+Math.random()*6:10+Math.random()*12)+'px';
      b.style.animationDuration=(far?16+Math.random()*12:9+Math.random()*10)+'s';b.style.animationDelay=(-Math.random()*24)+'s';
      b.style.setProperty('--dx',(Math.random()*90-45)+'px');w.appendChild(b)}
    document.body.appendChild(w);
  }
  /* 背景人物：原創簡筆造型（聖誕老人、雪人、薑餅人、拐杖糖、禮物、掛飾），放在所有內容後面 */
  var SANTA='<svg viewBox="0 0 160 200" aria-hidden="true">'
   +'<ellipse cx="80" cy="192" rx="60" ry="7" fill="#000" opacity=".12"/>'
   +'<rect x="50" y="160" width="22" height="30" rx="6" fill="#b71c1c"/><rect x="88" y="160" width="22" height="30" rx="6" fill="#b71c1c"/>'
   +'<path d="M44 186 h32 a8 8 0 0 1 0 8 h-34 a6 6 0 0 1 2-8z M84 186 h32 a8 8 0 0 1 2 8 h-34 a8 8 0 0 1 0-8z" fill="#2b2b2b"/>'
   +'<ellipse cx="80" cy="128" rx="48" ry="44" fill="#d32f2f"/>'
   +'<rect x="76" y="86" width="8" height="84" fill="#fff" opacity=".95"/>'
   +'<rect x="33" y="132" width="94" height="13" fill="#2b2b2b"/><rect x="71" y="129" width="18" height="19" rx="3" fill="none" stroke="#f2c14e" stroke-width="4"/>'
   +'<path d="M34 112 Q14 118 16 146" fill="none" stroke="#d32f2f" stroke-width="16" stroke-linecap="round"/><circle cx="17" cy="150" r="8" fill="#fff"/>'
   +'<g class="xwave"><path d="M126 110 Q148 98 146 72" fill="none" stroke="#d32f2f" stroke-width="16" stroke-linecap="round"/><circle cx="146" cy="66" r="8" fill="#fff"/></g>'
   +'<circle cx="80" cy="66" r="27" fill="#f6d2b3"/>'
   +'<path d="M52 66 Q52 112 80 116 Q108 112 108 66 Q100 82 80 82 Q60 82 52 66z" fill="#fff"/>'
   +'<path d="M66 82 Q80 74 94 82 Q87 90 80 86 Q73 90 66 82z" fill="#f4f4f4"/>'
   +'<circle cx="70" cy="62" r="3" fill="#2b2b2b"/><circle cx="90" cy="62" r="3" fill="#2b2b2b"/><circle cx="80" cy="72" r="4.5" fill="#e88b7a"/>'
   +'<circle cx="62" cy="72" r="4" fill="#f4a3a3" opacity=".7"/><circle cx="98" cy="72" r="4" fill="#f4a3a3" opacity=".7"/>'
   +'<path d="M52 50 Q60 14 98 18 Q118 22 126 44" fill="#d32f2f"/><circle cx="128" cy="46" r="9" fill="#fff"/>'
   +'<rect x="48" y="44" width="64" height="12" rx="6" fill="#fff"/>'
   +'</svg>';
  var SNOWMAN='<svg viewBox="0 0 140 200" aria-hidden="true">'
   +'<ellipse cx="70" cy="193" rx="58" ry="7" fill="#7fa6c2" opacity=".25"/>'
   +'<circle cx="70" cy="150" r="44" fill="#fdfdfd" stroke="#cfe0ec" stroke-width="2"/>'
   +'<circle cx="70" cy="92" r="32" fill="#fdfdfd" stroke="#cfe0ec" stroke-width="2"/>'
   +'<circle cx="70" cy="46" r="24" fill="#fdfdfd" stroke="#cfe0ec" stroke-width="2"/>'
   +'<path d="M40 88 L8 66 M16 72 L6 76 M16 72 L14 60" stroke="#6b4226" stroke-width="3.5" stroke-linecap="round" fill="none"/>'
   +'<path d="M100 88 L132 66 M124 72 L134 76 M124 72 L126 60" stroke="#6b4226" stroke-width="3.5" stroke-linecap="round" fill="none"/>'
   +'<path d="M46 66 Q70 76 94 66 L96 74 Q70 84 44 74 Z" fill="#c62828"/><path d="M84 72 L92 104 L80 104 L76 74 Z" fill="#c62828"/>'
   +'<path d="M84 80 L90 80 M86 90 L91 90" stroke="#fff" stroke-width="2"/>'
   +'<circle cx="62" cy="42" r="3" fill="#2b2b2b"/><circle cx="78" cy="42" r="3" fill="#2b2b2b"/>'
   +'<path d="M70 48 L90 52 L70 54 Z" fill="#f57c00"/>'
   +'<path d="M60 58 Q70 63 80 58" fill="none" stroke="#2b2b2b" stroke-width="2" stroke-dasharray="1 4" stroke-linecap="round"/>'
   +'<circle cx="70" cy="90" r="3.5" fill="#2b2b2b"/><circle cx="70" cy="104" r="3.5" fill="#2b2b2b"/><circle cx="70" cy="140" r="3.5" fill="#2b2b2b"/>'
   +'<rect x="46" y="24" width="48" height="6" rx="3" fill="#263238"/><rect x="54" y="2" width="32" height="24" rx="3" fill="#263238"/>'
   +'<rect x="54" y="18" width="32" height="5" fill="#2e7d32"/><circle cx="82" cy="20" r="3" fill="#c62828"/>'
   +'</svg>';
  var GINGER='<svg viewBox="0 0 120 150" aria-hidden="true">'
   +'<path d="M60 6 a22 22 0 0 1 22 22 a22 22 0 0 1-6 15 H104 a12 12 0 0 1 0 24 H84 V82 L100 126 a12 12 0 0 1-22 9 L60 102 L42 135 a12 12 0 0 1-22-9 L36 82 V67 H16 a12 12 0 0 1 0-24 H44 a22 22 0 0 1-6-15 A22 22 0 0 1 60 6z" fill="#b5693a" stroke="#8a4b24" stroke-width="2"/>'
   +'<path d="M14 50 q3 6 0 12 M106 50 q-3 6 0 12 M30 120 q6 2 10-4 M90 120 q-6 2-10-4" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round"/>'
   +'<circle cx="52" cy="24" r="3.2" fill="#fff"/><circle cx="68" cy="24" r="3.2" fill="#fff"/>'
   +'<path d="M50 34 Q60 42 70 34" fill="none" stroke="#fff" stroke-width="2.6" stroke-linecap="round"/>'
   +'<circle cx="60" cy="58" r="4.5" fill="#e53935"/><circle cx="60" cy="72" r="4.5" fill="#43a047"/><circle cx="60" cy="86" r="4.5" fill="#e53935"/>'
   +'<path d="M48 48 L60 53 L72 48 L72 58 L60 53 L48 58 Z" fill="#c62828"/>'
   +'</svg>';
  var CANE='<svg viewBox="0 0 90 160" aria-hidden="true"><defs><pattern id="xcs" width="14" height="14" patternUnits="userSpaceOnUse" patternTransform="rotate(40)"><rect width="14" height="14" fill="#fff"/><rect width="7" height="14" fill="#e53935"/></pattern></defs>'
   +'<path d="M22 156 V46 A22 22 0 0 1 66 46 V58" fill="none" stroke="#c9c9c9" stroke-width="17" stroke-linecap="round"/>'
   +'<path d="M22 156 V46 A22 22 0 0 1 66 46 V58" fill="none" stroke="url(#xcs)" stroke-width="15" stroke-linecap="round"/>'
   +'<path d="M14 30 Q4 22 10 12 Q20 14 22 26 Z" fill="#2e7d32"/><path d="M30 26 Q34 12 46 14 Q46 26 32 30 Z" fill="#388e3c"/>'
   +'<circle cx="22" cy="30" r="5" fill="#c62828"/><circle cx="29" cy="33" r="4.5" fill="#d32f2f"/></svg>';
  var GIFTS='<svg viewBox="0 0 150 90" aria-hidden="true">'
   +'<rect x="6" y="34" width="60" height="52" rx="4" fill="#1e88e5"/><rect x="31" y="34" width="10" height="52" fill="#f2c14e"/><rect x="6" y="52" width="60" height="9" fill="#f2c14e"/>'
   +'<path d="M36 34 Q20 18 26 12 Q34 10 36 30 Q38 10 46 12 Q52 18 36 34z" fill="#f2c14e"/>'
   +'<rect x="72" y="20" width="44" height="66" rx="4" fill="#c62828"/><rect x="90" y="20" width="8" height="66" fill="#fff"/>'
   +'<path d="M94 20 Q80 6 86 2 Q92 0 94 16 Q96 0 102 2 Q108 6 94 20z" fill="#fff"/>'
   +'<rect x="112" y="54" width="34" height="32" rx="3" fill="#43a047"/><rect x="126" y="54" width="6" height="32" fill="#c62828"/><rect x="112" y="66" width="34" height="6" fill="#c62828"/>'
   +'</svg>';
  function ORN(c){return '<svg viewBox="0 0 40 120" aria-hidden="true"><path d="M20 0 V78" stroke="#c9a640" stroke-width="1.5"/>'
   +'<rect x="14" y="76" width="12" height="9" rx="2" fill="#c9a640"/><circle cx="20" cy="100" r="18" fill="'+c+'"/>'
   +'<path d="M6 96 Q20 106 34 96" fill="none" stroke="#fff" stroke-width="2" opacity=".6"/><circle cx="13" cy="93" r="4" fill="#fff" opacity=".55"/></svg>'}
  function scene(){
    if(document.querySelector('.xscene'))return;
    var w=el('div','xscene');
    w.innerHTML='<div class="xf xsanta">'+SANTA+'</div><div class="xf xgifts">'+GIFTS+'</div>'
      +'<div class="xf xsnowman">'+SNOWMAN+'</div><div class="xf xginger">'+GINGER+'</div>'
      +'<div class="xf xcane">'+CANE+'</div>'
      +'<div class="xf xorn o1">'+ORN('#e53935')+'</div><div class="xf xorn o2">'+ORN('#f2c14e')+'</div>'
      +'<div class="xf xorn o3">'+ORN('#1e88e5')+'</div><div class="xf xorn o4">'+ORN('#43a047')+'</div>';
    document.body.appendChild(w);
    roomy();addEventListener('resize',roomy);
  }
  /* 兩側留白夠寬時人物完整顯示；不夠寬時淡淡的放在內容後面，不影響閱讀 */
  function roomy(){
    var w=document.querySelector('.xscene');if(!w)return;
    var m=document.querySelector('.band')||document.querySelector('main')||document.body,r=m.getBoundingClientRect();
    var c=getComputedStyle(m),pad=parseFloat(c.paddingLeft)||0;
    w.classList.toggle('xroom',r.left+pad>=150);
  }
  function setup(){
    var hero=document.querySelector('.xhero')||document.querySelector('.hero');
    if(!hero){
      var main=document.querySelector('main')||document.body,top=main.querySelector('.top');
      if(top){hero=top}
      else{var h1=main.querySelector('h1');if(!h1)return;hero=document.createElement('div');
        h1.parentNode.insertBefore(hero,h1);hero.appendChild(h1);
        var n=hero.nextElementSibling;if(n&&n.classList.contains('sub'))hero.appendChild(n)}
      hero.classList.add('xhero');hero.insertBefore(lights(),hero.firstChild);
      var h=hero.querySelector('h1');h.parentNode.insertBefore(greet(),h);
    }
    decorate(hero);bokeh();scene();snow();
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',setup);else setup();
  window.addEventListener('pageshow',setup);
})();
