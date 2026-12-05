// v12.5 访客访问控制
// ★ 访客白名单：未登录访客可以打开的页面文件名（全部小写）。
//   以后新增允许访客查看的页面，只需在下面的列表里加上文件名，例如：['music.html','about.html']
window.CCG_GUEST_PAGES=['music.html','library.html'];
(()=>{'use strict';
const pages=window.CCG_GUEST_PAGES.map(x=>String(x).toLowerCase());
// 取链接对应的页面文件名，例如 ./church.html?x=1 → church.html
function pageName(href){try{const u=new URL(href,location.href);return (u.pathname.split('/').pop()||'platform.html').toLowerCase()}catch(e){return ''}}
function isGuestPage(href){return pages.includes(pageName(href))}
// 登录后可返回的页面：只允许本站同目录的 .html 页面（不含管理中心、平台首页本身）。
function safeNext(value){
 const v=String(value||'');
 if(!/^[A-Za-z0-9_-]+\.html(\?[A-Za-z0-9_=&%.\-]*)?$/.test(v))return '';
 const name=v.split('?')[0].toLowerCase();
 if(name==='platform.html'||name==='admin.html'||name==='index.html')return '';
 return v;
}
function currentPage(){return (location.pathname.split('/').pop()||'')+location.search}
function loginUrl(next){const n=safeNext(next);return './platform.html?login=1'+(n?'&next='+encodeURIComponent(n):'')}
window.CCGGuestAccess={pages,pageName,isGuestPage,safeNext,loginUrl};
// 页面守卫：<script src="./guest-access.js" data-guard="login"> 放在页面脚本之后。
// 访客（未登录）打开不在白名单里的页面时，自动跳转到平台登录。已登录用户不受影响。
const me=document.currentScript;
if(!me||me.dataset.guard!=='login'||isGuestPage(location.href))return;
try{
 if(!window.firebase||!window.FZH_FIREBASE_CONFIG)return;
 const app=firebase.apps.find(a=>a.name==='[DEFAULT]')||firebase.initializeApp(window.FZH_FIREBASE_CONFIG);
 app.auth().onAuthStateChanged(u=>{if(!u)location.replace(loginUrl(currentPage()))});
}catch(e){console.warn('访客访问检查失败',e)}
})();
