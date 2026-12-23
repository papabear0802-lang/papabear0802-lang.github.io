/* 工具頁密碼：只存加鹽後的 SHA-256，不存明碼。通過後只記在這次瀏覽（sessionStorage），關掉分頁後要重新輸入。
   各年齡利益表（hm-ages.bin）以這組密碼經 PBKDF2 推導的 AES-GCM 金鑰加密；解鎖時推導金鑰並只存在這次瀏覽。 */
(function(){
  var H='99db50dd2b5bae13937a79e8e62c25eb4d18e060e7db6c6d5ea620f6458e2679',K='pb_policy_loan',SALT='papabear-policy-loan:';
  try{if(sessionStorage.getItem(K)===H&&sessionStorage.getItem(K+'_k'))return}catch(e){}
  var st=document.createElement('style');
  st.textContent='body>*:not(#lock){display:none!important}'+
  '#lock{position:fixed;inset:0;z-index:99;display:grid;place-items:center;padding:16px;background:linear-gradient(160deg,#0f4d34,#0b2f22);font:16px/1.6 "Noto Sans TC",system-ui,sans-serif}'+
  '#lock form{width:min(360px,100%);background:light-dark(#ffffff,#111d20);color:light-dark(#14161a,#e6eef0);border-radius:18px;padding:26px 24px;box-shadow:0 12px 40px rgba(0,0,0,.35)}'+
  '#lock h1{font:700 22px/1.3 "Noto Sans TC",sans-serif;margin:0 0 4px}'+
  '#lock p{margin:0 0 16px;color:light-dark(#5b6670,#93a3a8);font-size:14px}'+
  '#lock label{display:block;font-size:14px;margin-bottom:6px}'+
  '#lock input{width:100%;box-sizing:border-box;font:inherit;padding:10px 12px;min-height:46px;border-radius:10px;border:1px solid light-dark(#dfe5e7,#24343a);background:light-dark(#fff,#0d1416);color:inherit}'+
  '#lock button{margin-top:12px;width:100%;min-height:46px;border:0;border-radius:10px;background:#0f4d34;color:#fff8e7;font:700 16px/1 inherit;font-family:inherit;cursor:pointer}'+
  '#lock a{display:inline-block;margin-top:12px;color:inherit;font-size:14px}'+
  '#lock button:focus-visible,#lock input:focus-visible{outline:3px solid #f4c430;outline-offset:2px}'+
  '#lock .err{color:light-dark(#c62828,#ff7a7a);font-size:14px;min-height:22px;margin:8px 0 0}';
  document.head.appendChild(st);
  function hex(b){return Array.prototype.map.call(new Uint8Array(b),function(x){return('0'+x.toString(16)).slice(-2)}).join('')}
  function show(){
    if(document.getElementById('lock'))return;
    var g=document.createElement('div');g.id='lock';
    g.innerHTML='<form autocomplete="off"><h1>恆美傳世保單質借再購</h1><p>這個工具需要密碼。每次重新打開都要輸入。</p>'+
      '<label for="lpw">密碼</label><input id="lpw" type="password" inputmode="numeric" required autofocus>'+
      '<button type="submit">進入</button><p class="err" id="lerr" role="alert"></p><a href="../../">← 回首頁</a></form>';
    document.body.appendChild(g);
    var f=g.querySelector('form'),pw=g.querySelector('#lpw'),er=g.querySelector('#lerr');pw.focus();
    f.addEventListener('submit',function(e){
      e.preventDefault();
      if(!(window.crypto&&crypto.subtle)){er.textContent='這個瀏覽器無法驗證密碼，請改用其他瀏覽器。';return}
      crypto.subtle.digest('SHA-256',new TextEncoder().encode(SALT+pw.value)).then(function(b){
        if(hex(b)===H){
          var enc=new TextEncoder();
          crypto.subtle.importKey('raw',enc.encode(pw.value),'PBKDF2',false,['deriveKey']).then(function(bk){
            return crypto.subtle.deriveKey({name:'PBKDF2',salt:enc.encode('papabear-hm-data:v1'),iterations:200000,hash:'SHA-256'},bk,{name:'AES-GCM',length:256},true,['decrypt'])
          }).then(function(k){return crypto.subtle.exportKey('raw',k)}).then(function(raw){
            try{sessionStorage.setItem(K,H);sessionStorage.setItem(K+'_k',btoa(String.fromCharCode.apply(null,new Uint8Array(raw))))}catch(x){}
            g.remove();st.remove();dispatchEvent(new Event('resize'));dispatchEvent(new Event('pb-unlocked'))
          }).catch(function(){try{sessionStorage.setItem(K,H)}catch(x){}g.remove();st.remove();dispatchEvent(new Event('resize'))})
        }
        else{er.textContent='密碼不對，請再試一次。';pw.select()}
      });
    });
  }
  if(document.body)show();else document.addEventListener('DOMContentLoaded',show);
})();
