(()=>{'use strict';
const $=id=>document.getElementById(id);
const cfg=window.FZH_FIREBASE_CONFIG;
let resolveReady,rejectReady;
const ready=new Promise((resolve,reject)=>{resolveReady=resolve;rejectReady=reject});
window.CCGMember={user:null,profile:null,ready};
const status=$('memberStatus');
function message(v){status.textContent=v}
function memberStatusText(profile){return profile?.status==='disabled'?'该账号已被管理员停用。如需恢复，请联系管理员。':profile?.status==='rejected'?'该账号未获批准，请联系管理员。':'账号正在等待管理员审核，审核通过后可使用图书馆和爱心站'}
function isApproved(profile){return !!profile && (!profile.status || profile.status==='approved')}
function panel(name){for(const id of ['loginPanel','registerPanel','recoveryPanel','loggedInPanel'])$(id).hidden=id!==name}
// v12.5：访客可浏览首页；登录框收在顶部登录栏里，点击“登录/注册/我的账号”展开。
const guest=window.CCGGuestAccess||{isGuestPage:()=>false,safeNext:()=>''};
const params=new URLSearchParams(location.search);
let pendingNext=guest.safeNext(params.get('next'));
let authKnown=false,resolveAuthKnown;const authKnownReady=new Promise(r=>resolveAuthKnown=r);
function showAuthCard(open){const card=$('memberAuth');card.hidden=!open;if(open)card.scrollIntoView({block:'start',behavior:'smooth'})}
function setInboxVisible(on){const box=$('memberInboxSection');if(box)box.hidden=!on}
function updateTopBar(u,profile){
 $('topLogin').hidden=!!u;$('topRegister').hidden=!!u;$('topAccount').hidden=!u;
 const nameEl=$('topUserName');nameEl.hidden=!u;nameEl.textContent=u?('已登录：'+(profile?.name||u.email||'')):'';
 for(const b of document.querySelectorAll('[data-tile-badge]')){
  const href=b.closest('a.tile')?.getAttribute('href')||'';
  if(u){b.hidden=true;continue}
  const ok=guest.isGuestPage(href);b.hidden=false;b.className='tile-badge'+(ok?' guest-ok':'');b.textContent=ok?'访客可浏览':'🔒 登录后可用';
 }
}
function openAuth(view,text){
 if(window.CCGMember.user)panel('loggedInPanel');else panel(view==='register'?'registerPanel':'loginPanel');
 if(text)message(text);else if(!window.CCGMember.user)message(view==='register'?'请填写注册资料':'请使用账号和密码登录');
 showAuthCard(true);
}
function goNextIfAny(){if(!pendingNext)return false;const n=pendingNext;pendingNext='';location.href='./'+n;return true}
window.CCGPlatformAuth={open:openAuth};
function errorText(e){const codes={'auth/email-already-in-use':'该邮箱已注册，请直接登录','auth/invalid-credential':'账号或密码错误','auth/weak-password':'密码强度不足','auth/invalid-email':'邮箱格式不正确','auth/too-many-requests':'请求过于频繁，请稍后再试'};return codes[e.code]||e.message||String(e)}
function lockInputs(locked){$('memberEmail').disabled=locked;$('memberPassword').disabled=locked}
async function profileFor(u){const ref=db.collection('platformMembers').doc(u.uid),snap=await ref.get();return snap.exists?snap.data():null}
let auth,db;
try{
 if(!window.firebase||!cfg)throw Error('Firebase 配置尚未加载');
 if(!firebase.apps.length)firebase.initializeApp(cfg);
 auth=firebase.auth();db=firebase.firestore();
 if(typeof db.enablePersistence==='function')db.enablePersistence({synchronizeTabs:true}).catch(e=>{if(e.code!=='failed-precondition'&&e.code!=='unimplemented')console.warn('Firestore 缓存不可用',e)});
 auth.setPersistence(firebase.auth.Auth.Persistence.LOCAL).catch(()=>{});
}catch(e){message('登录服务无法启动：'+e.message);rejectReady(e);return}
function loggedOut(){$('passwordChangeForm').hidden=true;$('passwordChangeForm').reset();window.CCGMember.user=null;window.CCGMember.profile=null;lockInputs(false);$('memberPassword').value='';setInboxVisible(false);updateTopBar(null,null);panel('loginPanel');message('请使用账号和密码登录');
 if(params.get('login')==='1'&&!authKnown){message('该页面需要登录后才能查看，请先登录；还没有账号请点击注册。');showAuthCard(true)}else if(!authKnown)showAuthCard(false)}
let profileWatchUnsub=null;
auth.onAuthStateChanged(async u=>{
 if(profileWatchUnsub){profileWatchUnsub();profileWatchUnsub=null}
 if(!u){loggedOut();authKnown=true;resolveAuthKnown();return}
 try{
  let profile=await profileFor(u);
  window.CCGMember.user=u;window.CCGMember.profile=profile;
  $('memberEmail').value=u.email||'';$('memberPassword').value='';lockInputs(true);
  $('loggedInIdentity').textContent='当前账号：'+(u.email||'')+(profile?' · '+profile.name:'');
  panel('loggedInPanel');$('passwordChangeForm').hidden=true;$('passwordChangeForm').reset();setInboxVisible(isApproved(profile));updateTopBar(u,profile);
  // 已批准会员默认收起账号框（点“我的账号”可展开）；未批准或缺资料时展开，显示审核状态。
  showAuthCard(!isApproved(profile));
  if(!authKnown){authKnown=true;resolveAuthKnown()}
  $('completeProfile').hidden=!!profile;
  $('profilePanel').hidden=true;
  message(profile?(isApproved(profile)?'登录成功':memberStatusText(profile)):'当前没有会员申请记录。请点击补充称呼资料，重新提交审核申请。');
  if(isApproved(profile)){resolveReady({user:u,profile});if(goNextIfAny())return}
  profileWatchUnsub=db.collection('platformMembers').doc(u.uid).onSnapshot(snap=>{
   const latest=snap.exists?snap.data():null;window.CCGMember.profile=latest;
   setInboxVisible(isApproved(latest));updateTopBar(u,latest);
   $('loggedInIdentity').textContent='当前账号：'+(u.email||'')+(latest?' · '+latest.name:'');
   $('completeProfile').hidden=!!latest;
   if(isApproved(latest)){message('管理员已批准，会员功能现已开放');resolveReady({user:u,profile:latest});}
   else if(latest)message(memberStatusText(latest));
   else message('当前没有会员申请记录。请补充称呼资料，重新提交审核申请。');
  },e=>console.warn('会员状态实时更新失败',e));
 }catch(e){message('加载会员资料失败：'+errorText(e));if(!authKnown){authKnown=true;resolveAuthKnown()}}
});
$('memberForm').addEventListener('submit',async e=>{e.preventDefault();const email=$('memberEmail').value.trim(),pass=$('memberPassword').value;message('正在登录…');try{await auth.signInWithEmailAndPassword(email,pass)}catch(err){message('登录失败：'+errorText(err))}});
$('register').onclick=()=>{panel('registerPanel');message('请填写注册资料')};
$('backLogin').onclick=()=>{panel('loginPanel');message('请登录')};
$('registerForm').addEventListener('submit',async e=>{e.preventDefault();const name=$('realName').value.trim(),email=$('registerEmail').value.trim(),pass=$('registerPassword').value;if(!name||name.length>40)return message('教会内的称呼应为1至40字');message('正在注册…');try{
 const result=await auth.createUserWithEmailAndPassword(email,pass);
 await db.collection('platformMembers').doc(result.user.uid).set({name,email:result.user.email,createdAt:firebase.firestore.FieldValue.serverTimestamp(),status:'pending'});
 const profile=await profileFor(result.user);window.CCGMember.user=result.user;window.CCGMember.profile=profile;
 $('loggedInIdentity').textContent='当前账号：'+result.user.email+' · '+name;$('memberEmail').value=result.user.email;$('memberPassword').value='';lockInputs(true);panel('loggedInPanel');setInboxVisible(false);updateTopBar(result.user,{name});showAuthCard(true);$('completeProfile').hidden=true;message('注册申请已提交，等待管理员批准；批准前不能借书、进入爱心站和查看我的消息。');
 }catch(err){message('注册失败：'+errorText(err))}});
$('completeProfile').onclick=()=>{$('profilePanel').hidden=false};
$('saveProfile').onclick=async()=>{const u=auth.currentUser,name=$('profileName').value.trim();if(!u||!name||name.length>40)return message('请输入1至40字的教会内称呼');try{await db.collection('platformMembers').doc(u.uid).set({name,email:u.email,createdAt:firebase.firestore.FieldValue.serverTimestamp(),status:'pending'});const profile=await profileFor(u);window.CCGMember.profile=profile;setInboxVisible(false);updateTopBar(u,profile);$('completeProfile').hidden=true;$('profilePanel').hidden=true;$('loggedInIdentity').textContent='当前账号：'+u.email+' · '+name;message('称呼资料已保存，等待管理员审核')}catch(err){message('保存失败：'+errorText(err))}};
$('logout').onclick=async()=>{if(!confirm('确定退出登录吗？'))return;try{await auth.signOut()}catch(e){message('退出失败：'+errorText(e))}};
$('forgotAccount').onclick=()=>{panel('recoveryPanel');$('passwordResetEmail').value=$('memberEmail').value.trim();$('passwordResetStatus').textContent='';$('recoveryStatus').textContent='';message('请输入注册邮箱以重置密码')};
$('backRecovery').onclick=()=>{panel('loginPanel');message('请登录')};
$('passwordResetForm').addEventListener('submit',async e=>{
 e.preventDefault();
 const email=$('passwordResetEmail').value.trim();
 if(!email)return;
 const btn=$('sendPasswordReset');btn.disabled=true;
 $('passwordResetStatus').textContent='正在发送重置邮件…';
 try{
  await auth.sendPasswordResetEmail(email);
  $('passwordResetStatus').textContent='如果该邮箱已注册且可以接收邮件，您将收到密码重置链接。请检查收件箱及垃圾邮件文件夹。';
 }catch(err){
  if(['auth/user-not-found','auth/invalid-email'].includes(err.code)){
   $('passwordResetStatus').textContent='如果该邮箱已注册且可以接收邮件，您将收到密码重置链接。请检查收件箱及垃圾邮件文件夹。';
  }else{
   $('passwordResetStatus').textContent='邮件发送失败：'+errorText(err);
  }
 }finally{btn.disabled=false}
});

$('recoveryForm').addEventListener('submit',async e=>{
 e.preventDefault();const name=$('recoveryName').value.trim();if(!name||name.length>40){$('recoveryStatus').textContent='请输入1至40字的称呼';return}
 const btn=$('recoveryForm').querySelector('button[type="submit"]');btn.disabled=true;$('recoveryStatus').textContent='正在发送…';
 try{await db.collection('accountRecoveryRequests').add({name,createdAt:firebase.firestore.FieldValue.serverTimestamp(),status:'pending'});$('recoveryStatus').textContent='请求已提交管理员，请等待人工核对。为保护账户安全，管理员不能查看原密码。'}
 catch(err){$('recoveryStatus').textContent='提交失败：'+errorText(err)}finally{btn.disabled=false}
});

$('showPasswordChange').onclick=()=>{
 const form=$('passwordChangeForm');form.hidden=!form.hidden;
 form.reset();$('passwordChangeStatus').textContent='';
 if(!form.hidden)$('oldMemberPassword').focus();
};
$('cancelPasswordChange').onclick=()=>{$('passwordChangeForm').reset();$('passwordChangeForm').hidden=true;$('passwordChangeStatus').textContent=''};
$('passwordChangeForm').addEventListener('submit',async e=>{
 e.preventDefault();
 const u=auth.currentUser,oldPass=$('oldMemberPassword').value,newPass=$('newMemberPassword').value,confirmPass=$('confirmMemberPassword').value;
 const status=$('passwordChangeStatus'),submit=$('passwordChangeForm').querySelector('button[type="submit"]');
 if(!u||!u.email)return status.textContent='请先登录账号';
 if(newPass.length<6)return status.textContent='新密码至少需要6位';
 if(newPass!==confirmPass)return status.textContent='两次输入的新密码不一致';
 if(oldPass===newPass)return status.textContent='新密码不能与当前密码相同';
 submit.disabled=true;status.textContent='正在验证当前密码…';
 try{
  const credential=firebase.auth.EmailAuthProvider.credential(u.email,oldPass);
  await u.reauthenticateWithCredential(credential);
  await u.updatePassword(newPass);
  $('passwordChangeForm').reset();$('passwordChangeForm').hidden=true;
  message('密码修改成功。下次登录请使用新密码。');
 }catch(err){status.textContent='修改失败：'+errorText(err)}
 finally{submit.disabled=false}
});
// v12.5 顶部登录栏按钮
$('topLogin').onclick=()=>openAuth('login');
$('topRegister').onclick=()=>openAuth('register');
$('topAccount').onclick=()=>{const card=$('memberAuth');if(card.hidden)openAuth('account');else showAuthCard(false)};
// v12.5 访客点击不在白名单里的页面：自动跳到登录（顶部登录框），登录后回到该页面。已批准会员不受影响。
async function guardTile(e){
 const a=e.target.closest&&e.target.closest('#memberServices a.tile');
 if(!a||e.defaultPrevented)return;
 const href=a.getAttribute('href')||'';
 if(guest.isGuestPage(href))return;
 if(authKnown&&window.CCGMember.user&&isApproved(window.CCGMember.profile))return;
 e.preventDefault();
 if(!authKnown){await authKnownReady;if(window.CCGMember.user&&isApproved(window.CCGMember.profile)){location.href=href;return}}
 if(!window.CCGMember.user){pendingNext=guest.safeNext(href.replace(/^\.\//,''));openAuth('login','该页面需要登录后才能查看，请先登录；还没有账号请点击注册。');return}
 const p=window.CCGMember.profile;
 openAuth('account',p?memberStatusText(p):'当前没有会员申请记录。请补充称呼资料，重新提交审核申请。');
}
document.addEventListener('click',guardTile);
})();
