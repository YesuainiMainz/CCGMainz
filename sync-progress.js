/* v12.9 服务器同步进度条（平台首页 platform.html 与管理中心 admin.html 共用）
   必须在 Firestore SDK 之后、页面其他脚本之前加载。
   进度来自真实的同步事件，不是定时动画：
   - 每个数据监听算 1 项，收到服务器（不是本机缓存）的数据才算完成；断线后自动变回未完成，重连后再逐项完成；
   - 每次写入算 1 项，服务器确认后才算完成；
   - 管理中心的本机待上传队列（库存操作、离线照片）也计入。
   本文件只观察，不改变原有读写的参数、结果和报错。 */
(function(){
 'use strict';
 var box=document.getElementById('ccgSyncProgress');
 var fs=window.firebase&&window.firebase.firestore;
 if(!box||typeof fs!=='function')return;
 var fill=box.querySelector('.ccg-sync-fill'),track=box.querySelector('.ccg-sync-track'),label=box.querySelector('.ccg-sync-text');
 var pending=new Set();        // 尚未得到服务器确认的项目
 var done=0,failed=0,queue=0,shown=0,cycle=false,lastSync=null,everSynced=false;
 var queueSource=null,busySource=null,endTimer=0,slowTimer=0,slow=false,drawQueued=false;
 function busy(){return pending.size+queue>0}
 // 每有一项完成就重新计时；15 秒没有任何进展时提示网络较慢。
 function progress(){slow=false;clearTimeout(slowTimer);slowTimer=busy()?setTimeout(function(){slow=true;draw()},15000):0}
 function begin(){
  clearTimeout(endTimer);endTimer=0;
  if(!cycle){cycle=true;done=0;failed=0;shown=0}
 }
 function changed(){
  progress();
  // 稍等片刻再结束本轮，让登录后紧接着开始的读取算在同一轮里。
  if(cycle&&!busy()&&!endTimer)endTimer=setTimeout(function(){
   endTimer=0;if(busy())return;
   cycle=false;
   if(done>0){lastSync=new Date();everSynced=true}
   draw();
  },600);
  draw();
 }
 function start(task){if(pending.has(task))return;begin();pending.add(task);changed()}
 function finish(task,result){
  if(!pending.delete(task))return;
  if(result==='ok')done++;else if(result==='fail'){done++;failed++}
  changed();
 }
 function refresh(){
  if(!queueSource)return;
  var n=0;try{n=Math.max(0,Number(queueSource())||0)}catch(e){return}
  if(n===queue)return;
  if(n>queue)begin();else done+=queue-n;
  queue=n;changed();
 }
 function draw(){if(drawQueued)return;drawQueued=true;setTimeout(function(){drawQueued=false;paint()},50)}
 function paint(){
  var left=pending.size+queue,total=done+left,offline=navigator.onLine===false,state,text;
  if(cycle){
   var pct=total?Math.floor(done/total*100):0;
   // 同一轮内新增项目时进度条不倒退；全部确认之前不显示 100%。
   shown=Math.min(99,Math.max(shown,pct));
   state=offline||slow?'wait':'run';
   text=offline?'网络已断开，联网后继续同步 · 还剩 '+left+' 项':
    slow?'等待服务器响应 · 还剩 '+left+' 项':
    '正在与服务器同步 '+shown+'%'+(left?' · 还剩 '+left+' 项':'');
  }else if(offline){state='wait';text='网络已断开'+(everSynced?'，显示的是 '+clock()+' 同步的内容':'')}
  else if(everSynced){
   shown=100;state=failed?'warn':'ok';
   text=failed?'同步结束，其中 '+failed+' 项未成功 · '+clock():'已与服务器同步 100% · '+clock();
  }else{shown=0;state='idle';text='等待与服务器同步'}
  box.dataset.state=state;fill.style.width=shown+'%';
  track.setAttribute('aria-valuenow',String(shown));track.setAttribute('aria-valuetext',text);
  if(label.textContent!==text)label.textContent=text;
 }
 function clock(){return lastSync?lastSync.toLocaleTimeString('zh-CN',{hour12:false}):''}

 // —— 观察 Firestore：原调用照常执行，另外附带一个相同查询的状态监听（同一连接共用数据，不重复下载）。
 function watchListen(proto){
  if(!proto||typeof proto.onSnapshot!=='function')return;
  var original=proto.onSnapshot;
  proto.onSnapshot=function(){
   var off=original.apply(this,arguments),task={},offWatch=null,closed=false;
   try{
    start(task);
    offWatch=original.call(this,{includeMetadataChanges:true},function(s){
     if(closed)return;
     if(s.metadata.fromCache)start(task);else finish(task,'ok');
    },function(){finish(task,'fail')});
   }catch(e){finish(task,'drop')}
   return function(){
    closed=true;finish(task,'drop');
    try{if(offWatch)offWatch()}catch(e){}
    return off();
   };
  };
 }
 function watchPromise(proto,name,options){
  if(!proto||typeof proto[name]!=='function')return;
  var original=proto[name];
  proto[name]=function(){
   var result=original.apply(this,arguments);
   try{
    if(options.skip&&options.skip(this,arguments))return result;
    var task={};start(task);
    result.then(function(v){finish(task,options.read&&v&&v.metadata&&v.metadata.fromCache?'drop':'ok')},
     function(){finish(task,'fail')});
   }catch(e){}
   return result;
  };
 }
 // 管理中心每 12 秒的连接检查不算同步，避免进度条反复闪动。
 function probe(ref){return /^(admins\/|private\/inventory$)/.test(ref&&ref.path||'')}
 // 队列上传期间的写入已按“待上传”项计算，不重复计数。
 function queued(){try{return !!(busySource&&busySource())}catch(e){return false}}
 try{
  watchListen(fs.Query&&fs.Query.prototype);
  watchListen(fs.DocumentReference&&fs.DocumentReference.prototype);
  watchPromise(fs.Query&&fs.Query.prototype,'get',{read:true});
  watchPromise(fs.DocumentReference&&fs.DocumentReference.prototype,'get',{read:true,skip:probe});
  ['set','update','delete'].forEach(function(n){watchPromise(fs.DocumentReference&&fs.DocumentReference.prototype,n,{skip:queued})});
  watchPromise(fs.CollectionReference&&fs.CollectionReference.prototype,'add',{});
  watchPromise(fs.WriteBatch&&fs.WriteBatch.prototype,'commit',{});
  watchPromise(fs.Firestore&&fs.Firestore.prototype,'runTransaction',{skip:queued});
 }catch(e){console.warn('同步进度条未能启动',e)}
 window.addEventListener('online',function(){progress();draw()});
 window.addEventListener('offline',draw);
 window.CCGSyncProgress={
  // count()：本机待上传数量；isUploading()：队列是否正在上传。
  useQueue:function(count,isUploading){queueSource=count;busySource=isUploading;refresh()},
  refresh:refresh
 };
 paint();
})();
