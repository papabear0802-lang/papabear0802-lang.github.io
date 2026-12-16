/* 耶誕主題（工具頁共用）：把頁首包成綠色主視覺，加燈串、問候語與飄雪 */
(function(){
  function lights(){var d=document.createElement('div');d.className='xlights';d.setAttribute('aria-hidden','true');
    for(var i=0;i<16;i++)d.appendChild(document.createElement('i'));return d}
  function greet(){var p=document.createElement('span');p.className='xgreet';p.textContent='🎄 聖誕快樂 Merry Christmas ✨';return p}
  function setup(){
    if(document.querySelector('.xhero'))return;
    var main=document.querySelector('main')||document.body, top=main.querySelector('.top'), hero;
    if(top){hero=top}
    else{var h1=main.querySelector('h1');if(!h1)return;hero=document.createElement('div');
      h1.parentNode.insertBefore(hero,h1);hero.appendChild(h1);
      var n=hero.nextElementSibling;if(n&&n.classList.contains('sub'))hero.appendChild(n)}
    hero.classList.add('xhero');hero.insertBefore(lights(),hero.firstChild);
    var h=hero.querySelector('h1');h.parentNode.insertBefore(greet(),h);
    if(!matchMedia('(prefers-reduced-motion: reduce)').matches&&!document.querySelector('.xsnow')){
      var w=document.createElement('div');w.className='xsnow';w.setAttribute('aria-hidden','true');
      var f=['❄','❅','❆','•'];for(var i=0;i<36;i++){var b=document.createElement('b');b.textContent=f[i%4];
        b.style.left=(Math.random()*100)+'%';b.style.fontSize=(8+Math.random()*12)+'px';
        b.style.animationDuration=(9+Math.random()*12)+'s';b.style.animationDelay=(-Math.random()*20)+'s';
        b.style.setProperty('--dx',(Math.random()*80-40)+'px');w.appendChild(b)}
      document.body.appendChild(w)}
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',setup);else setup();
  window.addEventListener('pageshow',setup);
})();
