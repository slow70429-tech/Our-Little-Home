// 綁定至家庭專用 Google 試算表。設定指令碼屬性 HOME_SECRET、SHEET_ID。
function doPost(e) {
  const out = x => ContentService.createTextOutput(JSON.stringify(x)).setMimeType(ContentService.MimeType.JSON);
  let lock;
  try {
    const q = JSON.parse(e.postData.contents), props = PropertiesService.getScriptProperties();
    const secret = props.getProperty('HOME_SECRET');
    if (!secret || secret.length < 16 || q.secret !== secret) return out({ok:false,error:'密鑰錯誤'});
    lock = LockService.getScriptLock(); lock.waitLock(15000);
    const book = SpreadsheetApp.openById(props.getProperty('SHEET_ID'));
    if(q.action === 'stockRead' || q.action === 'stockWrite') return out(handleStock_(book,q));
    const sheet = book.getSheetByName('HomeData') || book.insertSheet('HomeData');
    const rev = Number(sheet.getRange('A1').getValue()) || 0;
    const raw = sheet.getRange('B1').getValue();
    if(q.action === 'read') return out({ok:true,rev,data:raw?JSON.parse(raw):null});
    if(q.action !== 'write' || q.rev !== rev) return out({ok:false,error:'版本衝突，請重新同步'});
    const d=q.data;
    if(!d || !['tasks','logs','shopping'].every(k=>Array.isArray(d[k]))) return out({ok:false,error:'資料格式錯誤'});
    const json=JSON.stringify(d);
    if(json.length>45000) return out({ok:false,error:'資料超過目前容量，請先備份'});
    sheet.getRange('A1:B1').setValues([[rev+1,json]]); SpreadsheetApp.flush();
    return out({ok:true,rev:rev+1});
  } catch(err) { return out({ok:false,error:'伺服器錯誤，請檢查部署設定'}); }
  finally {if(lock && lock.hasLock())lock.releaseLock();}
}

// V2.4 庫存獨立工作表。舊版 read/write 仍僅存取 HomeData。
function handleStock_(book,q) {
  let sh=book.getSheetByName('HomeInventory');
  let rev=sh ? Number(sh.getRange('A1').getValue()) || 0 : 0;
  let raw='';
  if(sh && sh.getLastColumn()>1){
    const cells=sh.getRange(1,2,1,sh.getLastColumn()-1).getValues()[0];
    raw=cells.filter(v=>v!=='').map(v=>{if(typeof v!=='string'||v.charAt(0)!=='#')throw Error('Invalid inventory chunk');return v.slice(1)}).join('');
  }
  if(q.action==='stockRead')return {ok:true,stockApi:1,rev:rev,data:raw?JSON.parse(raw):null};
  if(q.rev!==rev)return {ok:false,error:'版本衝突，請重新同步'};
  const d=q.data;
  if(!d||!Array.isArray(d.products)||!Array.isArray(d.units))return {ok:false,error:'庫存格式錯誤'};
  const ids=new Set();
  for(const p of d.products){if(!p||typeof p.id!=='string'||!/^[-.\w]+$/.test(p.id)||ids.has(p.id)||typeof p.name!=='string'||!p.name.trim()||typeof p.barcode!=='string'||typeof p.brand!=='string'||typeof p.cat!=='string')return {ok:false,error:'商品格式錯誤'};ids.add(p.id)}
  const units=new Set();
  for(const u of d.units){if(!u||typeof u.id!=='string'||!/^[-.\w]+$/.test(u.id)||units.has(u.id)||!ids.has(u.product)||typeof u.expiry!=='string'||typeof u.opened!=='string'||typeof u.bought!=='string')return {ok:false,error:'庫存批次格式錯誤'};units.add(u.id)}
  const json=JSON.stringify(d);
  if(json.length>300000)return {ok:false,error:'庫存容量上限，請先備份'};
  if(!sh)sh=book.insertSheet('HomeInventory');
  const chunks=[];for(let i=0;i<json.length;){let end=Math.min(i+30000,json.length);if(end<json.length&&json.charCodeAt(end-1)>=0xD800&&json.charCodeAt(end-1)<=0xDBFF)end--;chunks.push('#'+json.slice(i,end));i=end;}
  const width=Math.max(sh.getLastColumn(),chunks.length+1);
  const row=[rev+1,...chunks];while(row.length<width)row.push('');
  if(sh.getMaxColumns()<width)sh.insertColumnsAfter(sh.getMaxColumns(),width-sh.getMaxColumns());
  sh.getRange(1,1,1,width).setValues([row]);SpreadsheetApp.flush();
  return {ok:true,stockApi:1,rev:rev+1};
}
function doGet(){return ContentService.createTextOutput(JSON.stringify({ok:true,service:'Our Little Home',stockApi:1})).setMimeType(ContentService.MimeType.JSON)}
