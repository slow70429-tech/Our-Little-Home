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
