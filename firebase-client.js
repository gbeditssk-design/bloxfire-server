/* BLOXFIRE · login Google (Firebase Auth) + Firestore. Módulo ES pronto a usar: NÃO precisa de build. */
/* ===== BLOXFIRE · Firebase (login Google real + Firestore) ===== */
const CFG={apiKey:"AIzaSyBCIjmcMxQvzfGe74Iok9Lnm4U1QSoBQcM",authDomain:"bloxfiree-a35aa.firebaseapp.com",projectId:"bloxfiree-a35aa",storageBucket:"bloxfiree-a35aa.firebasestorage.app",messagingSenderId:"602255167534",appId:"1:602255167534:web:92ce923269205589c48fbf",measurementId:"G-P59R894SG6"};
const LSg=k=>{try{return localStorage.getItem(k)}catch(e){return null}},LSs=(k,v)=>{try{v==null?localStorage.removeItem(k):localStorage.setItem(k,v)}catch(e){}};
const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

const ov=document.createElement('div');ov.id='bfxAuth';
ov.style.cssText='position:fixed;inset:0;z-index:2147483000;background:#05060a;color:#fff;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2.4vh;font:600 3vh system-ui,sans-serif;text-align:center;padding:4vh;touch-action:auto';
document.body.appendChild(ov);
const BTN='font:700 3.2vh system-ui;color:#fff;background:linear-gradient(120deg,#ff4d12,#ff8a00);border:0;border-radius:1.2vh;padding:1.8vh 4vh;min-width:30vh;touch-action:manipulation';
function view(html,btns){ov.innerHTML='<div style="font:400 11vh Impact,system-ui;letter-spacing:.5vh;text-shadow:0 0 3vh #ff5a00">BLOX<b style="color:#ff4d12;font-weight:400">FIRE</b></div>'+html;
 (btns||[]).forEach(([label,fn,ghost])=>{const b=document.createElement('button');b.textContent=label;b.style.cssText=BTN+(ghost?';background:#222;border:.3vh solid #555':'');b.onclick=fn;ov.appendChild(b)})}
const wait=m=>view('<div style="width:6vh;height:6vh;border:.8vh solid #ff4d12;border-top-color:transparent;border-radius:50%;animation:bfxspin 1s linear infinite"></div><div>'+esc(m)+'</div><style>@keyframes bfxspin{to{transform:rotate(360deg)}}</style>');
const V='10.14.1',G='https://www.gstatic.com/firebasejs/'+V+'/';
const tmo=(p,ms,what)=>new Promise((ok,no)=>{const k=setTimeout(()=>no(Object.assign(new Error('tempo esgotado: '+what),{code:'timeout'})),ms);Promise.resolve(p).then(v=>{clearTimeout(k);ok(v)},e=>{clearTimeout(k);no(e)})});
const ownDomain=()=>/onrender\.com$/.test(location.hostname)&&!/[?&]ad=fb\b/.test(location.search);
const swapDomain=()=>{location.href=location.pathname+(ownDomain()?'?ad=fb':'')};
const domBtn=()=>/onrender\.com$/.test(location.hostname)?[[ownDomain()?'TENTAR COM DOMÍNIO FIREBASE':'TENTAR COM O DOMÍNIO DO JOGO',swapDomain,true]]:[];
const dbg=e=>((e&&(e.code||e.name))||'')+' '+((e&&e.message)||'');
const fail=(m,btns,detail)=>view('<div style="color:#ff8a7a;max-width:80vw;font-size:2.8vh">'+esc(m)+'</div>'+(detail?'<div style="font:1.9vh monospace;color:#8a8f9a;max-width:88vw;word-break:break-all">'+esc(detail)+'</div>':''),btns);

function errMsg(e){const c=e&&e.code||'';
 if(c==='auth/network-request-failed')return'Sem ligação à internet. Verifique a rede e tente novamente.';
 if(c==='auth/unauthorized-domain')return'Este domínio não está autorizado no Firebase (Authentication → Settings → Authorized domains: adicione bloxfire-server.onrender.com).';
 if(c==='auth/operation-not-allowed')return'O login com Google não está ativado no Firebase (Authentication → Sign-in method).';
 if(c==='auth/user-disabled')return'Esta conta foi desativada.';
 if(c==='auth/web-storage-unsupported')return'O navegador bloqueia o armazenamento necessário para o login. Ative cookies/armazenamento ou abra no Chrome.';
 if(c==='permission-denied'||c==='firestore/permission-denied')return'Sem permissão para ler a conta no Firestore. Publique as regras do ficheiro firestore.rules.';
 return'Erro: '+(c||(e&&e.message)||'desconhecido');}
const inAppWebView=()=>/; wv\)|FBAN|FBAV|Instagram|Line\/|MicroMessenger|TikTok/i.test(navigator.userAgent);

const DEF={coins:1250,dia:50,lvl:7,name:'JOGADOR',acc:'#e11d2e',glow:'#ff2a2a',m:[0,0,0],cl:[0,0,0],mus:1,sfx:1,vol:.6};
let fb={},user=null,status='a iniciar',timer=null,inflight=false,dirty=false,delay=4000,syncedOnce=false;

function snap(){const d=JSON.parse(JSON.stringify(S));delete d.acct;delete d.uid;delete d.fuid;delete d.photo;if(JSON.stringify(d).length>700000&&d.cfg)d.cfg.hist=[];return d}
function refresh(){try{hud()}catch(e){}try{applyEq()}catch(e){}try{setAcc(S.acc)}catch(e){}try{setGlow(S.glow)}catch(e){}}
function wipeLocalState(){ /* conta diferente neste aparelho: nunca enviar dados de outra conta */
 Object.keys(S).forEach(k=>delete S[k]);Object.assign(S,JSON.parse(JSON.stringify(DEF)));S.inv={};S.eq={};
 ['bfx_uid','bfx_code'].forEach(k=>LSs(k,null));try{document.cookie='bfx_uid=;max-age=0;path=/';document.cookie='bfx_code=;max-age=0;path=/'}catch(e){}
 save()}
function applyRemote(d){ /* 1.º login neste aparelho com conta existente na nuvem */
 let st={};try{st=JSON.parse(d.stateJson||'{}')}catch(e){}
 const lInv=S.inv||{},lOwn=S.wp&&S.wp.own||{};
 for(const k of Object.keys(st)){if(k==='__proto__'||k==='constructor'||k==='prototype')continue;S[k]=st[k]}
 const inv={};for(const k of new Set([...Object.keys(lInv),...Object.keys(S.inv||{})]))inv[k]=[...new Set([...(lInv[k]||[]),...((S.inv&&S.inv[k])||[])])];S.inv=inv;
 S.wp=S.wp||{sk:{},own:{}};S.wp.own=Object.assign({},S.wp.own,lOwn);
 if(d.wallet){S.coins=d.wallet.coins;S.dia=d.wallet.dia}
 if(d.lvl)S.lvl=d.lvl;
 if(/^\d{8}$/.test(d.publicId||''))S.uid=d.publicId;
 S.eq=S.eq||{};save();refresh()}
function applyServer(j){ /* resposta do /api/sync: só carteira, patente e ID (o resto já é local) */
 let ch=false;
 if(j.wallet){if(S.coins!==j.wallet.coins){S.coins=j.wallet.coins;ch=true}if(S.dia!==j.wallet.dia){S.dia=j.wallet.dia;ch=true}}
 if(j.lvl&&S.lvl!==j.lvl){S.lvl=j.lvl;ch=true}
 if(/^\d{8}$/.test(j.publicId||'')&&S.uid!==j.publicId){S.uid=j.publicId;ch=true}
 if(ch){try{localStorage.setItem('bfx',JSON.stringify(S))}catch(e){}refresh()}}

async function syncNow(retry){
 if(!user)return;if(inflight){dirty=true;return}
 inflight=true;status='a sincronizar…';
 try{
  const token=await user.getIdToken(!!retry),sentT=S._t||0,body=JSON.stringify({publicId:S.uid,state:snap()});
  const r=await fetch('/api/sync',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+token},body,keepalive:body.length<60000});
  if(r.status===401&&!retry){inflight=false;return syncNow(true)}
  if(r.status===401){status='sessão expirada';fail('A sua sessão expirou. Entre novamente.',[['ENTRAR COM GOOGLE',login]]);return}
  if(!r.ok)throw new Error('HTTP '+r.status);
  const j=await r.json();
  if(j&&j.ok){if((S._t||0)===sentT)applyServer(j);status='sincronizado ✔';delay=4000;syncedOnce=true}else throw new Error('resposta inválida');
 }catch(e){status='offline — a tentar de novo';delay=Math.min(60000,delay*2);clearTimeout(timer);timer=setTimeout(()=>syncNow(),delay)}
 finally{inflight=false;if(dirty){dirty=false;sched()}}}
function sched(){if(!user)return;clearTimeout(timer);timer=setTimeout(()=>syncNow(),delay>4000?delay:4000)}
const prevPut=window.idbPut;window.idbPut=function(){prevPut&&prevPut.apply(this,arguments);sched()};
document.addEventListener('visibilitychange',()=>{if(document.hidden&&user)syncNow()});

async function bootAccount(u){
 const prev=LSg('bfx_fuid');
 if(prev&&prev!==u.uid){wipeLocalState();LSs('bfx_fuid',null);await new Promise(r=>setTimeout(r,500));location.reload();return false}
 if(prev!==u.uid){ /* primeiro login neste aparelho: recupera a conta da nuvem, se existir */
  try{const s=await tmo(fb.getDoc(fb.doc(fb.db,'players',u.uid)),8000,'Firestore');if(s.exists())applyRemote(s.data())}
  catch(e){if(e&&e.code==='permission-denied')throw e}
 }
 LSs('bfx_fuid',u.uid);S.fuid=u.uid;S.photo=u.photoURL||'';
 if(!S.name||S.name==='JOGADOR')if(u.displayName)S.name=u.displayName.slice(0,24);
 save();refresh();user=u;syncNow();return true}

async function login(){
 let lk=null;try{wait('A abrir o login do Google…');const p=new fb.GoogleAuthProvider();p.setCustomParameters({prompt:'select_account'});
  lk=setTimeout(()=>fail('O login do Google não abriu.',[['TENTAR DE NOVO',login],...domBtn()],'sem navegação após 15 s'),15000);addEventListener('pagehide',()=>clearTimeout(lk));
  await fb.signInWithRedirect(fb.auth,p)}
 catch(e){clearTimeout(lk);console.error('[bfx] login',e);fail(errMsg(e),[['TENTAR DE NOVO',login],...domBtn()],dbg(e))}}
function showLogin(err){
 const w=inAppWebView()?'<div style="font-size:2.4vh;color:#ffb400;max-width:80vw">O Google bloqueia o login dentro de apps embutidas. Abra este endereço no Chrome.</div>':'';
 view('<div style="font-size:3vh;max-width:80vw">Entre com a sua conta Google para guardar o progresso na nuvem.</div>'+(err?'<div style="color:#ff8a7a;font-size:2.6vh;max-width:80vw">'+esc(err)+'</div>':'')+w,[['ENTRAR COM GOOGLE',login]])}

async function signOutAll(){try{clearTimeout(timer);user=null;await fb.signOut(fb.auth)}catch(e){}wipeLocalState();LSs('bfx_fuid',null);setTimeout(()=>location.reload(),500)}
window.BFXAuth={signOut:signOutAll,get user(){return user},get status(){return status},sync:()=>syncNow()};
const _cr=window.cloudRows;
if(typeof _cr==='function')window.cloudRows=function(){let x='';try{x=_cr()}catch(e){}
 if(!user)return x;return x+'<div class="cfgRow"><span>Conta Google</span><b style="color:#ffb400">'+esc(user.email||user.displayName||user.uid)+'</b></div><div class="cfgRow"><span>Nuvem (Firebase)</span><b style="color:#ffb400">'+esc(status)+'</b></div><div class="cfgRow"><span></span><button class="cfgBtn ghost" onclick="BFXAuth.signOut()">SAIR DA CONTA</button></div>'};

window.BFXAuthLoaded=1;
(async()=>{
 wait('A verificar a sessão…');
 let stage='import';
 try{
  const [A,Au,Fs]=await tmo(Promise.all([import(G+'firebase-app.js'),import(G+'firebase-auth.js'),import(G+'firebase-firestore.js')]),20000,'carregar o Firebase (gstatic.com)');
  stage='initializeApp';const cfg=Object.assign({},CFG);if(ownDomain())cfg.authDomain=location.host;const app=A.initializeApp(cfg);
  stage='getAuth';const auth=Au.getAuth(app);
  stage='initializeFirestore';const db=Fs.initializeFirestore(app,{experimentalAutoDetectLongPolling:true});
  fb={auth,db,doc:Fs.doc,getDoc:Fs.getDoc,GoogleAuthProvider:Au.GoogleAuthProvider,signInWithRedirect:Au.signInWithRedirect,signOut:Au.signOut};
  stage='getRedirectResult';let redirectErr=null;try{await tmo(Au.getRedirectResult(auth),15000,'resultado do login')}catch(e){redirectErr=e;console.error('[bfx] getRedirectResult',e)}
  stage='onAuthStateChanged';
  const dog=setTimeout(()=>fail('O Firebase não respondeu a verificar a sessão.',[['TENTAR DE NOVO',()=>location.reload()],...domBtn()],'sem resposta em 20 s'),20000);
  Au.onAuthStateChanged(auth,async u=>{
   clearTimeout(dog);
   if(!u){user=null;showLogin(redirectErr?errMsg(redirectErr)+' ['+dbg(redirectErr)+']':'');redirectErr=null;return}
   wait('A carregar a sua conta…');
   try{if(await bootAccount(u))ov.remove()}
   catch(e){console.error('[bfx] bootAccount',e);fail(errMsg(e),[['TENTAR DE NOVO',()=>location.reload()],['SAIR',signOutAll,true]],dbg(e))}
  },e=>{clearTimeout(dog);console.error('[bfx] auth state',e);fail(errMsg(e),[['TENTAR DE NOVO',()=>location.reload()],...domBtn()],dbg(e))});
 }catch(e){console.error('[bfx] init',stage,e);fail('Falha ao iniciar o Firebase (etapa: '+stage+').',[['TENTAR DE NOVO',()=>location.reload()]],dbg(e))}
})();
