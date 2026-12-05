/* v12.6 全站简繁转换（只改变网页显示，不修改数据库内容）
   - 简体模式：页面上所有繁体文字（包括会员发的帖子、评论、私信、库存、公告、称呼等）显示为简体。
   - 繁體模式：页面上所有简体文字显示为繁体（台湾用字）。
   - 不转换：图片、输入框/文本框里正在编辑的内容（避免把转换后的文字保存回数据库）。
   - 转换词库：OpenCC（opencc-js，MIT / Apache-2.0），文件 opencc-full.js / opencc-t2cn.js 与本文件放在同一目录。
   - 词库加载前先用内置常用字表即时转换，加载完成后自动改用完整词库。 */
(function(){
'use strict';
if(window.__ccgZhToggle)return;window.__ccgZhToggle=true;
const BASE=(()=>{try{return new URL('.',document.currentScript.src).href}catch(e){return './'}})();
const VERSION=(()=>{try{return new URL(document.currentScript.src).search}catch(e){return ''}})();
const quickTw={"爱":"愛","书":"書","图":"圖","馆":"館","发":"發","台":"臺","们":"們","这":"這","个":"個","为":"為","与":"與","关":"關","闭":"閉","开":"開","页":"頁","录":"錄","册":"冊","号":"號","码":"碼","阅":"閱","請":"請","认":"認","确":"確","审":"審","过":"過","会":"會","員":"員","进":"進","门":"門","间":"間","时":"時","对":"對","话":"話","单":"單","选":"選","择":"擇","转":"轉","换":"換","语":"語","简":"簡","体":"體","传":"傳","递":"遞","帮":"幫","查":"查","库":"庫","线":"線","览":"覽","联":"聯","络":"絡","显":"顯","经":"經","圣":"聖","场":"場","张":"張","马":"馬","陈":"陳","丽":"麗","灵":"靈","旧":"舊","区":"區","种":"種","类":"類","项":"項","记":"記","说":"說","标":"標","题":"題","数":"數","归":"歸","还":"還","冻":"凍","结":"結","优":"優","检":"檢","处":"處","权":"權","状":"狀","态":"態","变":"變","编":"編","辑":"輯","报":"報","贴":"貼","达":"達","邮":"郵","电":"電","历":"歷","条":"條","礼":"禮","贡":"貢","献":"獻","众":"眾","户":"戶","备":"備","注":"註","证":"證","专":"專","业":"業","丢":"丟","两":"兩","临":"臨","乐":"樂","习":"習","云":"雲","产":"產","仅":"僅","从":"從","余":"餘","储":"儲","儿":"兒","兴":"興","内":"內","写":"寫","决":"決","况":"況","准":"準","减":"減","击":"擊","则":"則","刚":"剛","创":"創","删":"刪","别":"別","务":"務","动":"動","协":"協","占":"佔","压":"壓","参":"參","双":"雙","后":"後","吗":"嗎","听":"聽","启":"啟","员":"員","响":"響","围":"圍","块":"塊","复":"復","够":"夠","夹":"夾","学":"學","实":"實","寻":"尋","导":"導","将":"將","尝":"嘗","尽":"盡","属":"屬","幂":"冪","并":"並","应":"應","异":"異","弹":"彈","强":"強","当":"當","怀":"懷","总":"總","扫":"掃","护":"護","据":"據","无":"無","暂":"暫","机":"機","来":"來","档":"檔","横":"橫","欢":"歡","毁":"毀","沟":"溝","没":"沒","测":"測","浏":"瀏","滚":"滾","满":"滿","灯":"燈","点":"點","独":"獨","现":"現","画":"畫","监":"監","盖":"蓋","离":"離","称":"稱","稳":"穩","筛":"篩","红":"紅","约":"約","级":"級","纯":"純","纵":"縱","练":"練","组":"組","终":"終","绘":"繪","给":"給","绝":"絕","统":"統","继":"繼","续":"續","维":"維","绿":"綠","缓":"緩","缩":"縮","网":"網","范":"範","获":"獲","补":"補","见":"見","规":"規","视":"視","触":"觸","计":"計","订":"訂","让":"讓","议":"議","许":"許","设":"設","访":"訪","识":"識","试":"試","诗":"詩","询":"詢","该":"該","详":"詳","误":"誤","请":"請","读":"讀","负":"負","败":"敗","账":"賬","质":"質","资":"資","赖":"賴","赞":"贊","载":"載","较":"較","输":"輸","迁":"遷","运":"運","连":"連","逻":"邏","邻":"鄰","里":"裡","钮":"鈕","链":"鏈","销":"銷","错":"錯","键":"鍵","镜":"鏡","问":"問","闲":"閒","队":"隊","随":"隨","隐":"隱","须":"須","预":"預","领":"領","频":"頻","额":"額","饰":"飾","验":"驗","龙":"龍"};
const quickCn={};for(const [s,t] of Object.entries(quickTw))if(s!==t&&!quickCn[t])quickCn[t]=s;
const languages={zh:'简体中文',tw:'繁體中文'};
let language='zh';
try{const v=localStorage.getItem('ccg-language');if(languages[v])language=v}catch(e){}
let toTw=null,toCn=null;const cache={tw:new Map(),zh:new Map()};
const HAN=/[㐀-鿿豈-﫿]/;
function convert(text){
 if(typeof text!=='string'||!text||!HAN.test(text))return text;
 const c=cache[language];const hit=c.get(text);if(hit!==undefined)return hit;
 let out;
 if(language==='tw')out=toTw?toTw(text):Array.from(text).map(ch=>quickTw[ch]||ch).join('');
 else out=toCn?toCn(text):Array.from(text).map(ch=>quickCn[ch]||ch).join('');
 if(c.size>20000)c.clear();c.set(text,out);return out;
}
// 词库按需加载：简体模式只需较小的“繁→简”词库；切到繁體时再加载完整词库。
const loading={};
function loadScript(file){
 if(loading[file])return loading[file];
 return loading[file]=new Promise((resolve,reject)=>{const s=document.createElement('script');s.src=BASE+file+VERSION;s.async=true;s.onload=resolve;s.onerror=()=>{delete loading[file];reject(Error('无法加载 '+file))};document.head.appendChild(s)});
}
function ensureDictionary(){
 const want=language;
 const file=language==='tw'||toTw?'opencc-full.js':'opencc-t2cn.js';
 if(language==='tw'&&toTw)return;if(language==='zh'&&toCn)return;
 loadScript(file).then(()=>{
  const O=window.OpenCC;if(!O)return;
  try{toCn=O.Converter({from:'tw',to:'cn'});if(file==='opencc-full.js')toTw=O.Converter({from:'cn',to:'tw'})}catch(e){console.warn('简繁词库初始化失败',e);return}
  cache.tw.clear();cache.zh.clear();if(language===want||toTw)applyAll();
 }).catch(e=>console.warn('简繁转换词库加载失败，暂用常用字表',e));
}
// 记录每个文字节点/属性的原文，以及最后一次由本脚本写入的内容；页面脚本更新内容时自动识别为新原文。
const origText=new WeakMap(),lastText=new WeakMap(),origAttr=new WeakMap();
const ATTRS=['placeholder','title','aria-label','alt'];
const SKIP='script,style,textarea,noscript,[data-no-translate]';
function skipped(el){return !el||!!el.closest(SKIP)}
function doText(node){
 const v=node.nodeValue;if(!v||!v.trim())return;
 if(skipped(node.parentElement))return;
 if(!origText.has(node)||v!==lastText.get(node))origText.set(node,v);
 const next=convert(origText.get(node));lastText.set(node,next);if(v!==next)node.nodeValue=next;
}
function doAttrs(el){
 if(skipped(el))return;
 for(const a of ATTRS){
  if(!el.hasAttribute(a))continue;
  let rec=origAttr.get(el);if(!rec){rec={};origAttr.set(el,rec)}
  const v=el.getAttribute(a),r=rec[a];
  if(!r||v!==r.last)rec[a]={orig:v,last:v};
  const next=convert(rec[a].orig);rec[a].last=next;if(v!==next)el.setAttribute(a,next);
 }
}
function doTree(root){
 if(root.nodeType===3){doText(root);return}
 if(root.nodeType!==1&&root.nodeType!==11)return;
 if(root.nodeType===1){if(skipped(root))return;doAttrs(root)}
 const w=document.createTreeWalker(root,NodeFilter.SHOW_TEXT|NodeFilter.SHOW_ELEMENT,{acceptNode:n=>n.nodeType===1&&n.matches(SKIP)?NodeFilter.FILTER_REJECT:NodeFilter.FILTER_ACCEPT});
 let n;while((n=w.nextNode())){if(n.nodeType===3)doText(n);else doAttrs(n)}
}
let titleOrig='',titleLast=null;
function doTitle(){const t=document.title;if(titleLast===null||t!==titleLast)titleOrig=t;titleLast=convert(titleOrig);if(t!==titleLast)document.title=titleLast}
function applyAll(){document.documentElement.lang=language==='tw'?'zh-Hant':'zh-CN';if(document.body)doTree(document.body);doTitle()}
// 弹窗文字（提示、确认、输入框说明）也转换；输入框里的默认值不转换。
const nativeAlert=window.alert.bind(window),nativeConfirm=window.confirm.bind(window),nativePrompt=window.prompt.bind(window);
window.alert=m=>nativeAlert(m===undefined?m:convert(String(m)));
window.confirm=m=>nativeConfirm(m===undefined?m:convert(String(m)));
window.prompt=(m,d)=>d===undefined?nativePrompt(m===undefined?m:convert(String(m))):nativePrompt(m===undefined?m:convert(String(m)),d);
window.CCGZh={convert:s=>convert(s),get language(){return language}};
function makeSwitch(){
 let old=document.getElementById('mcgLanguageSwitch'),floating=false;
 if(!old){old=document.createElement('span');floating=true;document.body.appendChild(old)}
 const select=document.createElement('select');select.id='mcgLanguageSwitch';select.setAttribute('aria-label','选择语言 / 選擇語言');select.dataset.noTranslate='';
 for(const [key,label] of Object.entries(languages)){const o=document.createElement('option');o.value=key;o.textContent=label;select.append(o)}
 if(floating)select.style.cssText='position:fixed;right:12px;bottom:calc(12px + env(safe-area-inset-bottom,0px));z-index:2147483001;min-height:40px;padding:6px 10px;border:1px solid #24583e;border-radius:9px;background:#fff;color:#24583e;font-size:14px;box-shadow:0 2px 10px #0003';
 old.replaceWith(select);select.value=language;
 select.onchange=()=>{language=select.value;try{localStorage.setItem('ccg-language',language)}catch(e){}ensureDictionary();applyAll()};
}
function init(){
 makeSwitch();ensureDictionary();applyAll();
 const pending=new Set();let scheduled=false;
 const flush=()=>{scheduled=false;const list=[...pending];pending.clear();for(const n of list)if(n.isConnected)doTree(n)};
 new MutationObserver(records=>{
  for(const r of records){
   if(r.type==='characterData')pending.add(r.target);
   else if(r.type==='attributes')pending.add(r.target);
   else r.addedNodes.forEach(n=>pending.add(n));
  }
  if(!scheduled&&pending.size){scheduled=true;queueMicrotask(flush)}
 }).observe(document.body,{subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:ATTRS});
 const t=document.querySelector('title');if(t)new MutationObserver(doTitle).observe(t,{childList:true,characterData:true,subtree:true});
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();
})();
