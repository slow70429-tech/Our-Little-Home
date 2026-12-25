const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),path=require('node:path');
const root=path.join(__dirname,'..');let requests=[],apiCalls=[],mode='found',manualForm=null,pending,formStatus={textContent:''},seen=[],handlers={},modal={open:true,close(){this.open=false}},cfg={url:'url',secret:'secret'};
const ctx=vm.createContext({localStorage:{getItem:()=>null},cfg,navigator:{onLine:true},AbortController,setTimeout,clearTimeout,
fetch:async(url)=>{requests.push(url);if(mode==='defer')return new Promise(resolve=>pending=resolve);if(mode==='fail')throw Error('CORS');if(mode==='limit')return {status:429,ok:false};if(mode==='missing')return {status:404,ok:false,json:async()=>({status:'failure',result:{id:'product_not_found'}})};return {status:200,ok:true,json:async()=>({status:'success',product:{product_name:'',product_name_en:'Soy sauce',brands:'Kikkoman'}})}},
api:async(a,q)=>{apiCalls.push([a,q]);if(a==='lookupProduct')return {result:{status:'success',product:{product_name_zh:'洗衣精',brands:'測試牌'}}};if(a==='translateProduct')return {name:'翻譯名稱',brand:'翻譯品牌'};throw Error('unknown')},$:id=>id==='modal'?modal:id==='stockForm'?manualForm:id==='stockLookupStatus'?formStatus:null,toast(){},render(){}});
vm.runInContext(fs.readFileSync(path.join(root,'stock.js'),'utf8'),ctx);
const run=s=>vm.runInContext(s,ctx);
ctx.stockForm=(id='',prefill={})=>{seen.push({id,prefill});modal.open=true;handlers={};manualForm={isConnected:true,elements:Object.fromEntries(['name','brand','cat','barcode','originalName','originalBrand'].map(k=>[k,{value:prefill[k]||''}])),addEventListener:(k,fn)=>handlers[k]=fn,querySelector:()=>null};formStatus={textContent:''}};
(async()=>{
 let r=await run("stockLookup('12345678',()=>{})");assert.equal(r.p.name,'醬油');assert.equal(r.p.brand,'龜甲萬');assert.match(requests[0],/api\/v3/);assert.match(requests[0],/product_type=all/);
 mode='fail';r=await run("stockLookup('12345678',()=>{})");assert.equal(r.p.name,'洗衣精');assert.equal(apiCalls.at(-1)[0],'lookupProduct');
 mode='missing';r=await run("stockLookup('12345678',()=>{})");assert.equal(r.state,'missing');
 mode='limit';r=await run("stockLookup('12345678',()=>{})");assert.equal(r.state,'limited');
 ctx.navigator.onLine=false;r=await run("stockLookup('12345678',()=>{})");assert.equal(r.state,'offline');ctx.navigator.onLine=true;
 mode='defer';let promise=run("foundCode('12345678')");assert.equal(seen.at(-1).prefill.barcode,'12345678');assert.equal(seen.at(-1).prefill.lookupPending,true);
 manualForm.elements.name.value='手動品名';handlers.input({target:{name:'name'}});pending({status:200,ok:true,json:async()=>({status:'success',product:{product_name:'Soy sauce',brands:'Kikkoman'}})});await promise;assert.equal(manualForm.elements.name.value,'手動品名');assert.equal(manualForm.elements.brand.value,'龜甲萬');
 mode='defer';promise=run("foundCode('12345679')");const previous=manualForm;modal.open=false;previous.isConnected=false;pending({status:200,ok:true,json:async()=>({status:'success',product:{product_name:'Soy sauce'}})});await promise;assert.equal(previous.elements.name.value,'');
 mode='missing';await run("foundCode('12345678')");assert.match(formStatus.textContent,/未收錄/);assert.equal(manualForm.elements.barcode.value,'12345678');
 await run("foundCode('4710088423337')");assert.equal(seen.at(-1).prefill.name,'麥香奶茶');
 run("stock.data.products.push({id:'p',barcode:'12345678',name:'自訂',cat:'其他',brand:''})");await run("foundCode('12345678')");assert.equal(seen.at(-1).id,'p');
 const b=vm.createContext({ContentService:{MimeType:{JSON:'json'},createTextOutput:txt=>({setMimeType:()=>txt})},PropertiesService:{getScriptProperties:()=>({getProperty:()=> 'test-secret-123456'})},SpreadsheetApp:{openById(){throw Error('must not open spreadsheet')}},UrlFetchApp:{fetch:(url,opt)=>{assert.match(url,/api\/v3\/product\/12345678/);assert.match(opt.headers['User-Agent'],/OurLittleHome/);return {getResponseCode:()=>200,getContentText:()=>JSON.stringify({status:'success',product:{product_name:'測試',private:'omit'}})}}}});
 vm.runInContext(fs.readFileSync(path.join(root,'Code.gs'),'utf8'),b);
 const call=(secret,barcode)=>JSON.parse(b.doPost({postData:{contents:JSON.stringify({action:'lookupProduct',secret,barcode})}}));
 assert.equal(call('bad','12345678').ok,false);assert.equal(call('test-secret-123456','https://evil.example').ok,false);
 assert.deepEqual(call('test-secret-123456','12345678').result.product,{product_name:'測試'});
 console.log('PASS: v3, language fallback, authenticated server fallback, limit, missing, offline, instant intake, user edits preserved, cancelled lookup, known and saved products, no spreadsheet access.');
})().catch(e=>{console.error(e);process.exitCode=1});
