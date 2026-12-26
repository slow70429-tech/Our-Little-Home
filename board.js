// V3.4: independent, append-only family board. Shared key remains the household boundary.
const BOARD_STORE='our-little-home-board-v34:';
const boardPeople=['爸爸','媽媽'];
let boardBusy=false,boardTimer,boardState='尚未同步',boardFilter='all',boardClosedScope='';
function boardPerson(){return boardPeople.includes(s.person)?s.person:'爸爸'}
function boardKey(){return BOARD_STORE+(cfg.url||'local')}
function boardReadStore(k=boardKey()){
 const raw=localStorage.getItem(k);
 if(!raw)return {events:[],pending:[]};
 const d=JSON.parse(raw);
 if(!d||!Array.isArray(d.events)||!Array.isArray(d.pending)||![...d.events,...d.pending].every(boardValid))throw Error('留言本機資料異常，未覆蓋');
 return d;
}
function boardValid(e){
 const id=x=>typeof x==='string'&&/^[A-Za-z0-9_.-]{1,200}$/.test(x);
 return !!e&&id(e.id)&&boardPeople.includes(e.person)&&typeof e.at==='string'&&Number.isFinite(Date.parse(e.at))&&
 ['post','reply','pin','read','heart','delete'].includes(e.type)&&
 (e.type==='post'||id(e.target))&&
 (['post','reply'].includes(e.type)?typeof e.text==='string'&&e.text.trim().length>0&&e.text.length<=1000:
 ['pin','heart'].includes(e.type)?typeof e.value==='boolean':true);
}
function boardJoin(a,b){const seen=new Set();return [...a,...b].filter(e=>!seen.has(e.id)&&seen.add(e.id))}
function boardModel(events){
 const posts=new Map(),items=new Map(),reads=new Map(),deleted=new Set();
 for(const e of boardJoin(events,[])){
  if(e.type==='post'){posts.set(e.id,{...e,pinned:false,replies:[],hearts:new Set()});items.set(e.id,e)}
  else if(e.type==='reply'&&posts.has(e.target)&&!deleted.has(e.target)){posts.get(e.target).replies.push(e);items.set(e.id,e)}
  else if(e.type==='read'&&items.has(e.target)){if(!reads.has(e.target))reads.set(e.target,new Set());reads.get(e.target).add(e.person)}
  else if(e.type==='delete'&&posts.has(e.target)&&posts.get(e.target).person===e.person)deleted.add(e.target)
  else if(e.type==='pin'&&posts.has(e.target))posts.get(e.target).pinned=e.value;
  else if(e.type==='heart'&&posts.has(e.target)){const h=posts.get(e.target).hearts;if(e.value)h.add(e.person);else h.delete(e.person)}
 }
 return {posts:[...posts.values()].filter(p=>!deleted.has(p.id)).reverse().sort((a,b)=>Number(b.pinned)-Number(a.pinned)),reads};
}
function boardCurrent(){const d=boardReadStore();return boardModel(boardJoin(d.events,d.pending))}
function boardUnread(model,person=boardPerson()){
 return model.posts.flatMap(p=>[p,...p.replies]).filter(e=>e.person!==person&&!model.reads.get(e.id)?.has(person));
}
function boardWrite(entries){
 try{
  const k=boardKey(),d=boardReadStore(k);
  const events=entries.map(e=>({id:uid(),at:new Date().toISOString(),person:boardPerson(),...e}));
  if(!events.every(boardValid))throw Error('留言格式不正確');
  d.pending.push(...events);localStorage.setItem(k,JSON.stringify(d));
  boardState=cfg.url&&cfg.secret?'等待同步':'僅此裝置';clearTimeout(boardTimer);
  if(cfg.url&&cfg.secret)boardTimer=setTimeout(()=>boardSync(true),650);
  return true;
 }catch(e){toast(e.message||'無法儲存留言');return false}
}
function boardCurrentStatus(){try{const d=boardReadStore();return !cfg.url||!cfg.secret?'未連線・僅此裝置':d.pending.length?boardState+' · '+d.pending.length+' 筆待同步':boardState}catch{return '本機留言資料異常'}}
function boardRefresh(){if((page===0||page===7)&&!$('modal').open&&!document.activeElement?.matches('input,select,textarea'))render()}
async function boardSync(quiet=false){
 if(!cfg.url||!cfg.secret){if(!quiet)toast('請先到設定連接家庭雲端');return}
 if(boardBusy||quiet&&document.hidden)return;
 if(!navigator.onLine){boardState='離線，等待同步';boardRefresh();return}
 const k=boardKey(),secret=cfg.secret;
 boardBusy=true;boardState='同步中';boardRefresh();let retry=false;
 try{
  const before=boardReadStore(k),pending=before.pending.slice(0,100);
  const r=await api('boardSync',{events:pending});
  if(r.boardApi!==1||!Array.isArray(r.events)||!r.events.every(boardValid)||new Set(r.events.map(e=>e.id)).size!==r.events.length)throw Error('留言後端回應異常');
  if(k!==boardKey()||secret!==cfg.secret)return;
  const latest=boardReadStore(k),ids=new Set(r.events.map(e=>e.id));
  if(before.events.some(e=>!ids.has(e.id)))throw Error('雲端留言有缺失，已保留本機');
  if(pending.some(e=>!ids.has(e.id)))throw Error('留言尚未確認寫入，請重試');
  const next={events:r.events,pending:latest.pending.filter(e=>!ids.has(e.id))};
  localStorage.setItem(k,JSON.stringify(next));retry=next.pending.length>0;
  boardState=retry?'等待同步':'已同步';
 }catch(e){if(k===boardKey())boardState=(e.message||'').includes('請更新家庭小幫手')?'需要部署 V3.4 Apps Script':e.message||'同步失敗'}
 finally{boardBusy=false;boardRefresh();if(retry){clearTimeout(boardTimer);boardTimer=setTimeout(()=>boardSync(true),800)}}
}
function boardInit(){
 window.addEventListener('online',()=>boardSync(true));document.addEventListener('visibilitychange',()=>{if(!document.hidden)boardSync(true)});
 window.addEventListener('storage',e=>{if(e.key===boardKey())boardRefresh()});
 setInterval(()=>{if(!document.hidden&&cfg.url&&cfg.secret)boardSync(true)},30000);
 if(cfg.url&&cfg.secret)boardSync(true);
}
function boardHome(){
 try{const model=boardCurrent(),n=boardUnread(model).length;return `<button class="stock-home board-home" onclick="go(7)">📌 家庭留言板 <small>${n?'<span class="board-unread">'+n+' 則未讀</span>':model.posts.length?'查看家庭留言':'一起分享生活小事'}</small><span>›</span></button>`}
 catch{return '<button class="stock-home" onclick="go(7)">📌 家庭留言板 <small>資料需確認</small><span>›</span></button>'}
}
function boardTime(e){return new Date(e.at).toLocaleString('zh-TW',{month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit'})}
function boardView(){
 let m;try{m=boardCurrent()}catch(e){return '<div class="card"><p>'+esc(e.message)+'</p></div>'}
 const person=boardPerson(),unread=boardUnread(m),unreadIds=new Set(unread.map(x=>x.id));
 const posts=m.posts.filter(p=>boardFilter==='all'||boardFilter==='pinned'&&p.pinned||boardFilter==='unread'&&[p,...p.replies].some(x=>unreadIds.has(x.id)));
 return `<div class="board-toolbar"><div><small>以 ${esc(person)} 身分留言</small><div role="status" class="syncstatus">☁ ${esc(boardCurrentStatus())}</div></div><button onclick="boardSync()">同步</button></div>
 <button class="primary wide board-new" onclick="boardCompose()">＋ 新增留言</button>
 <div class="board-filters">${[['all','全部'],['unread','未讀 '+unread.length],['pinned','置頂']].map(([v,n])=>`<button class="${boardFilter===v?'active':''}" onclick="boardSetFilter('${v}')">${n}</button>`).join('')}${unread.length?'<button onclick="boardMarkAll()">全部標為已讀</button>':''}</div>
 ${posts.map(p=>boardCard(p,m,person,unreadIds)).join('')||'<div class="card board-empty"><span>📌</span><h2>'+ (boardFilter==='all'?'還沒有留言':'沒有符合條件的留言')+'</h2><p>'+ (boardFilter==='all'?'把今天想告訴家人的事記在這裡。':'可以切換到全部留言。')+'</p></div>'}
 <p class="muted">留言與家事資料分開同步。首次啟用需更新 Apps Script；離線留言會保留在目前家庭中。</p><button onclick="boardExport()">匯出留言備份</button>`;
}
function boardCard(p,m,person,unreadIds){
 const other=boardPeople.find(x=>x!==p.person),read=m.reads.get(p.id)?.has(other),unread=[p,...p.replies].some(x=>unreadIds.has(x.id));
 return `<article class="card board-post ${p.pinned?'board-pinned':''}">
 ${p.pinned?'<small class="board-pin-label">📌 置頂留言</small>':''}
 <div class="board-author"><span class="board-avatar">${p.person==='媽媽'?'👩':'👨'}</span><div><b>${esc(p.person)}</b><small>${esc(boardTime(p))}</small></div><small class="${unread?'board-unread':''}">${unread?'未讀':p.person===person?read?'對方已讀':'對方未讀':'已讀'}</small></div>
 <div class="board-text">${esc(p.text)}</div>
 <div class="board-actions"><button aria-pressed="${p.hearts.has(person)}" onclick="boardToggle('heart','${p.id}')">${p.hearts.has(person)?'❤️':'♡'} ${p.hearts.size||''}</button><button onclick="boardCompose('${p.id}')">回覆 ${p.replies.length||''}</button><button onclick="boardToggle('pin','${p.id}')">${p.pinned?'取消置頂':'置頂'}</button>${unread?`<button onclick="boardMark('${p.id}')">標為已讀</button>`:''}</div>
 ${p.replies.length?`<div class="board-replies">${p.replies.map(r=>`<div><div class="board-reply-meta"><b>${esc(r.person)}</b><small>${esc(boardTime(r))}${unreadIds.has(r.id)?' · 未讀':''}</small></div><div class="board-text">${esc(r.text)}</div></div>`).join('')}</div>`:''}
 <div class="board-actions board-secondary"><button onclick="boardShopping('${p.id}')">加入採買</button><button onclick="boardTask('${p.id}')">轉成家事</button>${p.person===person?`<button onclick="boardDelete('${p.id}')">刪除</button>`:''}</div>
 </article>`;
}
function boardSetFilter(f){boardFilter=f;render()}
function boardCompose(target=''){
 if(target&&!boardCurrent().posts.some(p=>p.id===target))return toast('留言已不存在');
 show(`<form onsubmit="boardSubmit(event,'${target}')"><h2>${target?'回覆留言':'新增留言'}</h2><small>留言者：${esc(boardPerson())}</small><label>內容<textarea name="text" maxlength="1000" rows="5" required placeholder="想跟家人說什麼？"></textarea></label>${target?'':'<label class="board-check"><input type="checkbox" name="pin"> 置頂留言</label>'}<button class="primary">送出</button> <button type="button" onclick="$('modal').close()">取消</button></form>`);
}
function boardSubmit(e,target){
 e.preventDefault();const f=new FormData(e.target),text=String(f.get('text')||'').trim();if(!text)return toast('請輸入留言');
 if(target&&!boardCurrent().posts.some(p=>p.id===target))return toast('留言已不存在');
 const id=uid(),entries=[{id,type:target?'reply':'post',...(target?{target}:{}),text}];
 if(!target&&f.has('pin'))entries.push({type:'pin',target:id,value:true});
 if(boardWrite(entries)){$('modal').close();boardFilter='all';render();toast('留言已儲存')}
}
function boardToggle(type,id){
 const p=boardCurrent().posts.find(x=>x.id===id);if(!p)return;
 if(boardWrite([{type,target:id,value:type==='pin'?!p.pinned:!p.hearts.has(boardPerson())}]))render();
}
function boardMark(id){const m=boardCurrent(),p=m.posts.find(x=>x.id===id);if(!p)return;const ids=new Set([p,...p.replies].map(e=>e.id));const entries=boardUnread(m).filter(e=>ids.has(e.id)).map(e=>({type:'read',target:e.id}));if(entries.length&&boardWrite(entries))render()}
function boardMarkAll(){const entries=boardUnread(boardCurrent()).map(e=>({type:'read',target:e.id}));if(entries.length&&boardWrite(entries))render()}
function boardDelete(id){const p=boardCurrent().posts.find(x=>x.id===id);if(p&&p.person===boardPerson()&&confirm('刪除這則留言（含回覆）？'))if(boardWrite([{type:'delete',target:id}]))render()}
function boardShopping(id){
 const p=boardCurrent().posts.find(x=>x.id===id);if(!p)return;
 show(`<form onsubmit="boardShoppingSave(event)"><h2>加入採買清單</h2><label>品名<input name="name" required maxlength="150" value="${esc(p.text.slice(0,150))}"></label><button class="primary">加入</button> <button type="button" onclick="$('modal').close()">取消</button></form>`);
}
function boardShoppingSave(e){e.preventDefault();const name=String(new FormData(e.target).get('name')).trim();if(!name)return; if(s.shopping.some(x=>!x.done&&x.name===name))return toast('清單已有這個品項');s.shopping.push({id:uid(),name,done:false});save();$('modal').close();render();toast('已加入採買清單')}
function boardTask(id){const p=boardCurrent().posts.find(x=>x.id===id);if(!p)return;edit();$('modal').querySelector('[name=name]').value=p.text.slice(0,100)}
function boardExport(){try{const d=boardReadStore(),a=document.createElement('a'),url=URL.createObjectURL(new Blob([JSON.stringify(d,null,2)],{type:'application/json'}));a.href=url;a.download='family-board-backup.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),2000)}catch(e){toast(e.message)}}
