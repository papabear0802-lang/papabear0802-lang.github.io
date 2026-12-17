/* 耶誕主題（首頁與各工具頁共用）：頁首包成綠色主視覺，加燈串、問候語、星光、聖誕樹、雪橇、背景光暈與飄雪 */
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
    decorate(hero);bokeh();snow();
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',setup);else setup();
  window.addEventListener('pageshow',setup);
})();
