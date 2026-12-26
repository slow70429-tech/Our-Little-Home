// Our Little Home V3.0 — row-level cloud records.
// Keep HOME_SECRET and SHEET_ID Script Properties unchanged.
// Legacy HomeData / HomeInventory are read only during migration and never deleted.
const V3_SCHEMA={
 tasks:{name:'V3_家庭事項',header:['ID','事項名稱','分類','週期(天)','圖示','JSON','更新時間'],display:x=>[x.name,x.cat,x.cycle,x.icon]},
 logs:{name:'V3_完成紀錄',header:['ID','事項ID','事項名稱','完成日期','完成者','JSON','更新時間'],display:x=>[x.task,x.name,x.date,x.person]},
 shopping:{name:'V3_購物清單',header:['ID','品名','已購買','JSON','更新時間'],display:x=>[x.name,x.done?'是':'否']},
 products:{name:'V3_商品資料',header:['ID','品名','條碼','品牌','分類','JSON','更新時間'],display:x=>[x.name,x.barcode,x.brand,x.cat]},
 units:{name:'V3_庫存明細',header:['ID','商品ID','購買日','效期','開封日','JSON','更新時間'],display:x=>[x.product,x.bought,x.expiry,x.opened]}
};
const V3_KEYS={home:['tasks','logs','shopping'],inventory:['products','units']};
const V3_META='V3_同步設定';
function doGet(){return ContentService.createTextOutput(JSON.stringify({ok:true,service:'Our Little Home',rowApi:3,lookupApi:1,boardApi:1})).setMimeType(ContentService.MimeType.JSON)}
function doPost(e){
 const out=x=>ContentService.createTextOutput(JSON.stringify(x)).setMimeType(ContentService.MimeType.JSON);
 let lock;
 try{
   const q=JSON.parse(e.postData.contents),props=PropertiesService.getScriptProperties(),secret=props.getProperty('HOME_SECRET');
   if(!secret||secret.length<16||q.secret!==secret)return out({ok:false,error:'密鑰錯誤'});
   // Translation is authenticated, read-only, and does not open or modify any spreadsheet.
   if(q.action==='translateProduct'){
     const name=typeof q.name==='string'?q.name.trim().slice(0,100):'';
     const brand=typeof q.brand==='string'?q.brand.trim().slice(0,80):'';
     const translate=t=>t?LanguageApp.translate(t,'','zh-TW'):'';
     return out({ok:true,name:translate(name),brand:translate(brand)});
   }
   // Read-only barcode lookup, before any spreadsheet access.
   if(q.action==='lookupProduct')return out(v3LookupProduct_(q.barcode));
   const board=q.action==='boardSync';
   const m=/^(home|inventory)(Read|Apply)$/.exec(q.action||'');
   // Prevent old app clients from writing to the old snapshot after migration.
   if(!m&&!board)return out({ok:false,error:'請更新家庭小幫手 V3.0；舊版資料未變更'});
   const id=props.getProperty('SHEET_ID');if(!id)return out({ok:false,error:'未設定 SHEET_ID'});
   lock=LockService.getScriptLock();lock.waitLock(20000);
   const book=SpreadsheetApp.openById(id);
   if(board)return out(boardSync_(book,q.events));
   v3Migrate_(book,props,id);
   return out(m[2]==='Read'?v3Read_(book,m[1]):v3Apply_(book,m[1],q.ops));
 }catch(err){return out({ok:false,error:String(err.message||'雲端同步失敗').slice(0,160)})}
 finally{if(lock&&lock.hasLock())lock.releaseLock()}
}
function v3Canonical_(x){return Array.isArray(x)?x.map(v3Canonical_):x&&typeof x==='object'?Object.fromEntries(Object.keys(x).sort().map(k=>[k,v3Canonical_(x[k])])):x}
function v3Same_(a,b){return JSON.stringify(v3Canonical_(a))===JSON.stringify(v3Canonical_(b))}
function v3Id_(x){return typeof x==='string'&&/^[A-Za-z0-9_.-]+$/.test(x)&&x.length<=200}
function v3String_(x){return typeof x==='string'}
function v3ValidRecord_(k,x){
 if(!x||!v3Id_(x.id)||JSON.stringify(x).length>40000)return false;
 if(k==='tasks')return [x.name,x.icon,x.cat].every(v3String_)&&Number.isFinite(Number(x.cycle))&&Number(x.cycle)>0;
 if(k==='logs')return [x.task,x.name,x.date,x.person].every(v3String_);
 if(k==='shopping')return v3String_(x.name)&&typeof x.done==='boolean';
 if(k==='products')return [x.name,x.barcode,x.brand,x.cat].every(v3String_)&&!!x.name.trim();
 if(k==='units')return v3Id_(x.product)&&[x.bought,x.expiry,x.opened].every(v3String_);
 return false;
}
function v3Validate_(group,d){
 const keys=V3_KEYS[group];
 if(!d||!keys.every(k=>Array.isArray(d[k])&&d[k].every(r=>v3ValidRecord_(k,r))&&new Set(d[k].map(r=>r.id)).size===d[k].length))throw Error('資料格式異常，未寫入');
 if(group==='inventory'){const ids=new Set(d.products.map(r=>r.id));if(d.units.some(r=>!ids.has(r.product)))throw Error('庫存商品與批次關聯衝突，未寫入')}
}
function v3Empty_(group){return Object.fromEntries(V3_KEYS[group].map(k=>[k,[]]))}
function v3Legacy_(book,group){
 const name=group==='home'?'HomeData':'HomeInventory',sh=book.getSheetByName(name);
 if(!sh)return {rev:0,data:v3Empty_(group)};
 const rev=Number(sh.getRange('A1').getValue())||0;
 if(!Number.isSafeInteger(rev)||rev<0)throw Error('舊版資料版本異常，未移轉');
 let raw='';
 if(group==='home')raw=sh.getRange('B1').getValue();
 else if(sh.getLastColumn()>1)raw=sh.getRange(1,2,1,sh.getLastColumn()-1).getValues()[0].filter(x=>x!=='').map(x=>{if(typeof x!=='string'||x[0]!=='#')throw Error('舊版庫存格式異常，未移轉');return x.slice(1)}).join('');
 if(!raw&&rev>0)throw Error('舊版資料遺失，未移轉');
 const data=raw?JSON.parse(raw):v3Empty_(group);v3Validate_(group,data);return {rev,data};
}
function v3SafeCell_(x){return typeof x==='string'&&/^[=+\-@]/.test(x)?"'"+x:x}
function v3Row_(k,x){return ["'"+x.id,...V3_SCHEMA[k].display(x).map(v3SafeCell_),'#'+JSON.stringify(x),new Date()]}
function v3Migrate_(book,props,id){
 const marker='HOME_V3_MIGRATION_'+id,state=props.getProperty(marker);
 if(state==='done'){
   if(!book.getSheetByName(V3_META)||Object.values(V3_SCHEMA).some(t=>!book.getSheetByName(t.name)))throw Error('V3 工作表缺失，已暫停同步');
   return;
 }
 if(state&&state!=='running')throw Error('移轉狀態異常');
 // Validate both sources completely before writing any new sheets.
 const h=v3Legacy_(book,'home'),i=v3Legacy_(book,'inventory');
 if(!state&&[V3_META,...Object.values(V3_SCHEMA).map(t=>t.name)].some(n=>book.getSheetByName(n)))throw Error('已有同名 V3 工作表，請先確認，未覆蓋資料');
 props.setProperty(marker,'running');
 // Retry only the V3 sheets belonging to this unfinished migration; originals remain intact.
 for(const group of Object.keys(V3_KEYS)){
   const data=group==='home'?h.data:i.data;
   for(const k of V3_KEYS[group]){
     const schema=V3_SCHEMA[k],sh=book.getSheetByName(schema.name)||book.insertSheet(schema.name);
     sh.clearContents();sh.appendRow(schema.header);sh.setFrozenRows(1);
     if(data[k].length){v3Grow_(sh,data[k].length+1);sh.getRange(2,1,data[k].length,schema.header.length).setValues(data[k].map(x=>v3Row_(k,x)))}
   }
 }
 const meta=book.getSheetByName(V3_META)||book.insertSheet(V3_META);
 meta.clearContents();meta.getRange(1,1,3,2).setValues([['資料類別','版本'],['home',h.rev],['inventory',i.rev]]);
 SpreadsheetApp.flush();
 // Verify data before making migration authoritative.
 if(!v3Same_(v3Dataset_(book,'home').data,h.data)||!v3Same_(v3Dataset_(book,'inventory').data,i.data))throw Error('移轉驗證失敗，舊資料保留');
 props.setProperty(marker,'done');
}
function v3Grow_(sh,n){if(n>sh.getMaxRows())sh.insertRowsAfter(sh.getMaxRows(),n-sh.getMaxRows())}
function v3Dataset_(book,group){
 const data={},rows={};
 for(const k of V3_KEYS[group]){
   const schema=V3_SCHEMA[k],sh=book.getSheetByName(schema.name);
   const values=sh.getDataRange().getValues();
   if(!v3Same_(values[0].slice(0,schema.header.length),schema.header))throw Error('V3 工作表表頭遭修改');
   data[k]=[];rows[k]=new Map();
   for(let n=1;n<values.length;n++){
     const r=values[n],raw=r[schema.header.length-2];
     if(r.every(v=>v===''))continue;
     if(typeof raw!=='string'||raw[0]!=='#')throw Error('V3 工作表資料異常');
     const x=JSON.parse(raw.slice(1));if(![x.id,"'"+x.id].includes(String(r[0]))||rows[k].has(x.id))throw Error('V3 工作表 ID 異常');
     data[k].push(x);rows[k].set(x.id,n+1);
   }
 }
 v3Validate_(group,data);return {data,rows};
}
function v3RevCell_(book,group){const sh=book.getSheetByName(V3_META),n=group==='home'?2:3;if(sh.getRange(n,1).getValue()!==group)throw Error('版本工作表異常');return sh.getRange(n,2)}
function v3Read_(book,group){const {data}=v3Dataset_(book,group),rev=Number(v3RevCell_(book,group).getValue());if(!Number.isSafeInteger(rev)||rev<0)throw Error('雲端版本異常');return {ok:true,rowApi:3,rev,data:rev===0&&V3_KEYS[group].every(k=>!data[k].length)?null:data}}
function v3Apply_(book,group,ops){
 if(!Array.isArray(ops)||ops.length>10000)throw Error('待同步資料過多或格式異常');
 const current=v3Dataset_(book,group),seen=new Set(),changes=[];
 const maps=Object.fromEntries(V3_KEYS[group].map(k=>[k,new Map(current.data[k].map(r=>[r.id,r]))]));
 for(const op of ops){
   if(!op||!V3_KEYS[group].includes(op.kind)||!v3Id_(op.id)||!['before','after'].every(k=>op[k]===null||(v3ValidRecord_(op.kind,op[k])&&op[k].id===op.id)))throw Error('同步操作格式異常');
   const key=op.kind+':'+op.id;if(seen.has(key))throw Error('重複同步操作');seen.add(key);
   const map=maps[op.kind],old=map.get(op.id)||null;
   if(v3Same_(old,op.after))continue; // retry after a lost response is idempotent.
   if(!v3Same_(old,op.before))return {ok:false,error:'版本衝突，請重新同步'};
   if(op.after===null)map.delete(op.id);else map.set(op.id,op.after);
   changes.push(op);
 }
 const next=Object.fromEntries(V3_KEYS[group].map(k=>[k,[...maps[k].values()]]));v3Validate_(group,next);
 const cell=v3RevCell_(book,group);let rev=Number(cell.getValue());if(!Number.isSafeInteger(rev)||rev<0)throw Error('雲端版本異常');
 if(changes.length){
   // Bump revision first so a partial write remains visible. Apply only affected rows.
   cell.setValue(++rev);SpreadsheetApp.flush();
   const rank=op=>op.kind==='products'&&op.after!==null?0:op.kind==='products'?2:1;
   changes.sort((a,b)=>rank(a)-rank(b));
   // Clearing a row rather than deleting it keeps other row indexes stable.
   for(const op of changes){
     const sh=book.getSheetByName(V3_SCHEMA[op.kind].name),width=V3_SCHEMA[op.kind].header.length,row=current.rows[op.kind].get(op.id);
     if(op.after===null){if(row)sh.getRange(row,1,1,width).clearContent()}
     else if(row)sh.getRange(row,1,1,width).setValues([v3Row_(op.kind,op.after)]);
     else sh.appendRow(v3Row_(op.kind,op.after));
   }
   SpreadsheetApp.flush();
 }
 return {ok:true,rowApi:3,rev,data:v3Dataset_(book,group).data};
}

function v3LookupProduct_(barcode){
 if(typeof barcode!=='string'||!/^\d{8,14}$/.test(barcode))return {ok:false,error:'條碼格式不正確'};
 const fields='product_name,product_name_en,product_name_ja,product_name_zh,product_name_zh_tw,product_name_zh_hant,product_name_zh_hk,product_name_zh_cn,generic_name,generic_name_en,generic_name_zh,brands,brands_en,brands_zh,brands_zh_tw,quantity,categories_tags';
 const url='https://world.openfoodfacts.org/api/v3/product/'+encodeURIComponent(barcode)+'?product_type=all&lc=zh&cc=tw&fields='+encodeURIComponent(fields);
 const response=UrlFetchApp.fetch(url,{headers:{'User-Agent':'OurLittleHome/3.3 (https://slow70429-tech.github.io/Our-Little-Home/)'},muteHttpExceptions:true,followRedirects:true});
 const status=response.getResponseCode();
 if(status===429)return {ok:true,state:'limited'};
 if(status!==200&&status!==404)return {ok:true,state:'error'};
 let result;try{result=JSON.parse(response.getContentText())}catch(e){return {ok:true,state:'error'}}
 // Return only requested product fields and status; never household data.
 const product={};if(result.product)for(const k of fields.split(','))if(Object.prototype.hasOwnProperty.call(result.product,k)){
  const v=result.product[k];if(typeof v==='string')product[k]=v.slice(0,300);else if(k==='categories_tags'&&Array.isArray(v))product[k]=v.filter(x=>typeof x==='string').slice(0,100).map(x=>x.slice(0,120));
 }
 return {ok:true,result:{status:result.status,result:{id:result.result&&result.result.id},...(result.product?{product}: {})}};
}


// V3.4 board is independent of the V3 migration and of home/inventory revisions.
// Called only after shared-secret verification and with the existing script lock held.
const BOARD_SHEET='V34_家庭留言板';
const BOARD_HEADERS=['ID','時間','成員','動作','目標ID','JSON'];
function boardEventValid_(e){
 if(!e||!v3Id_(e.id)||!['爸爸','媽媽'].includes(e.person)||typeof e.at!=='string'||!Number.isFinite(Date.parse(e.at))||JSON.stringify(e).length>5000)return false;
 if(!['post','reply','pin','read','heart','delete'].includes(e.type)||e.type!=='post'&&!v3Id_(e.target))return false;
 if(['post','reply'].includes(e.type))return typeof e.text==='string'&&e.text.trim().length>0&&e.text.length<=1000;
 if(['pin','heart'].includes(e.type))return typeof e.value==='boolean';
 return true;
}
function boardSync_(book,incoming){
 if(!Array.isArray(incoming)||incoming.length>100||!incoming.every(boardEventValid_)||new Set(incoming.map(e=>e.id)).size!==incoming.length)throw Error('留言同步格式異常，未寫入');
 let sh=book.getSheetByName(BOARD_SHEET);
 if(!sh){sh=book.insertSheet(BOARD_SHEET);sh.appendRow(BOARD_HEADERS);sh.setFrozenRows(1)}
 const values=sh.getDataRange().getValues();
 if(!v3Same_(values[0].slice(0,BOARD_HEADERS.length),BOARD_HEADERS))throw Error('留言表頭異常，未寫入');
 const events=[],byId=new Map();
 for(const row of values.slice(1)){
  if(row.every(v=>v===''))continue;
  if(typeof row[5]!=='string'||row[5][0]!=='#')throw Error('留言資料異常，未寫入');
  const e=JSON.parse(row[5].slice(1));
  if(!boardEventValid_(e)||![e.id,"'"+e.id].includes(String(row[0]))||byId.has(e.id))throw Error('留言資料 ID 異常，未寫入');
  events.push(e);byId.set(e.id,e);
 }
 const added=[];
 for(const e of incoming){
  if(byId.has(e.id)){if(!v3Same_(byId.get(e.id),e))throw Error('留言 ID 衝突，未寫入');continue}
  if(e.type!=='post'){
   const target=byId.get(e.target);
   if(!target||!(e.type==='read'?['post','reply'].includes(target.type):target.type==='post'))throw Error('留言目標不存在，未寫入');
   if(e.type==='delete'&&e.person!==target.person)throw Error('只能刪除自己的留言');
  }
  byId.set(e.id,e);added.push(e);
 }
 if(added.length){
  const row=sh.getLastRow()+1;v3Grow_(sh,row+added.length-1);
  sh.getRange(row,1,added.length,BOARD_HEADERS.length).setValues(added.map(e=>["'"+e.id,new Date(e.at),e.person,e.type,e.target?"'"+e.target:'','#'+JSON.stringify(e)]));
  SpreadsheetApp.flush();
 }
 return {ok:true,boardApi:1,events:events.concat(added)};
}
