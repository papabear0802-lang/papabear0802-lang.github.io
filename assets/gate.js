/* 進站密碼：只存加鹽後的 SHA-256，不存明碼。通過後只記在這次瀏覽（sessionStorage），關掉瀏覽器或分頁後再開要重新輸入。
   注意：這是前端擋門，用來擋一般訪客；網站原始碼與資料在 GitHub 仍是公開的。 */
(function(){
  var H='90d002eb250c8b00668fab0c332d51b2c9047cdb530ac28ec0de0955d5fb0897', K='pb_gate', SALT='papabear-tools:';
  var P=location.pathname.replace(/index\.html$/,'');if(P!=='/'&&P!=='')return; /* 只有首頁要密碼 */
  try{localStorage.removeItem(K)}catch(e){}
  try{if(sessionStorage.getItem(K)===H)return}catch(e){}
  var st=document.createElement('style');st.id='gate-hide';
  st.textContent='body>*:not(#gate){display:none!important}'+
  '#gate{position:fixed;inset:0;z-index:99;display:grid;place-items:center;padding:16px;background:radial-gradient(circle at 20% 0,#1d6b4a,#0a3a27 70%);font:16px/1.6 "Noto Sans TC",system-ui,sans-serif}'+
  '#gate form{width:min(360px,100%);background:light-dark(#ffffff,#111d20);color:light-dark(#14161a,#e6eef0);border-radius:18px;padding:26px 24px;box-shadow:0 12px 40px rgba(0,0,0,.35);border-top:6px solid transparent;border-image:repeating-linear-gradient(135deg,#c62828 0 10px,#fff 10px 20px) 6}'+
  '#gate h1{font:700 24px/1.2 "Noto Serif TC",serif;margin:0 0 4px}'+
  '#gate p{margin:0 0 16px;color:light-dark(#5b6670,#93a3a8);font-size:14px}'+
  '#gate label{display:block;font-size:14px;margin-bottom:6px}'+
  '#gate input{width:100%;box-sizing:border-box;font:inherit;padding:10px 12px;min-height:46px;border-radius:10px;border:1px solid light-dark(#dfe5e7,#24343a);background:light-dark(#fff,#0d1416);color:inherit}'+
  '#gate button{margin-top:12px;width:100%;min-height:46px;border:0;border-radius:10px;background:#0f4d34;color:#fff8e7;font:700 16px/1 inherit;font-family:inherit;cursor:pointer}'+
  '#gate button:focus-visible,#gate input:focus-visible{outline:3px solid #f4c430;outline-offset:2px}'+
  '#gate .err{color:light-dark(#c62828,#ff7a7a);font-size:14px;min-height:22px;margin:8px 0 0}';
  document.head.appendChild(st);
  function hex(buf){return Array.prototype.map.call(new Uint8Array(buf),function(b){return('0'+b.toString(16)).slice(-2)}).join('')}
  function show(){
    if(document.getElementById('gate'))return;
    var g=document.createElement('div');g.id='gate';
    g.innerHTML='<form autocomplete="off"><h1>🎄 投資工具中心</h1><p>請輸入密碼進入。每次重新打開網站都需要輸入。</p>'+
      '<label for="gpw">密碼</label><input id="gpw" type="password" required autofocus>'+
      '<button type="submit">進入</button><p class="err" id="gerr" role="alert"></p></form>';
    document.body.appendChild(g);
    var f=g.querySelector('form'),pw=g.querySelector('#gpw'),er=g.querySelector('#gerr');
    pw.focus();
    f.addEventListener('submit',function(e){
      e.preventDefault();
      if(!(window.crypto&&crypto.subtle)){er.textContent='這個瀏覽器無法驗證密碼，請改用其他瀏覽器。';return}
      crypto.subtle.digest('SHA-256',new TextEncoder().encode(SALT+pw.value)).then(function(b){
        if(hex(b)===H){try{sessionStorage.setItem(K,H)}catch(x){}g.remove();st.remove();}
        else{er.textContent='密碼不對，請再試一次。';pw.select();}
      });
    });
  }
  if(document.body)show();else document.addEventListener('DOMContentLoaded',show);
})();
