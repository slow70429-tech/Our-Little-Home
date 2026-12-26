const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const src=fs.readFileSync(require('node:path').join(__dirname,'../Code.gs'),'utf8');
const props=new Map([['HOME_SECRET','test-secret-123456'],['SHEET_ID','test']]);
const norm=x=>typeof x==='string'&&x.startsWith("'")?x.slice(1):x;
class Sheet{
 constructor(){this.a=[];this.capacity=1000}
 getRange(a,b,h=1,w=1){if(typeof a==='string'){b=a.startsWith('A')?1:2;a=1}const sh=this;return {getValue:()=>sh.a[a-1]?.[b-1]??'',getValues:()=>Array.from({length:h},(_,i)=>Array.from({length:w},(_,j)=>sh.a[a+i-1]?.[b+j-1]??'')),setValue:v=>sh.getRange(a,b).setValues([[v]]),setValues(v){v.forEach((r,i)=>r.forEach((x,j)=>{sh.a[a+i-1]??=[];sh.a[a+i-1][b+j-1]=norm(x)}));return this},clearContent(){return this.setValues(Array.from({length:h},()=>Array(w).fill('')))}}}
 getLastRow(){return this.a.length}
 getLastColumn(){return Math.max(1,...this.a.map(x=>x.length))}
 getDataRange(){return this.getRange(1,1,Math.max(1,this.getLastRow()),this.getLastColumn())}
 appendRow(r){this.getRange(this.getLastRow()+1,1,1,r.length).setValues([r])}
 clearContents(){this.a=[]}
 setFrozenRows(){}
 getMaxRows(){return this.capacity}
 insertRowsAfter(n,d){this.capacity+=d}
}
const sheets=new Map();const book={getSheetByName:n=>sheets.get(n),insertSheet:n=>{const s=new Sheet();sheets.set(n,s);return s}};
const ctx=vm.createContext({SpreadsheetApp:{openById:()=>book,flush(){}},PropertiesService:{getScriptProperties:()=>({getProperty:k=>props.get(k),setProperty:(k,v)=>props.set(k,v)})},LockService:{getScriptLock:()=>({waitLock(){},hasLock:()=>true,releaseLock(){}})},ContentService:{MimeType:{JSON:'json'},createTextOutput:text=>({setMimeType:()=>text})}});
vm.runInContext(src,ctx);
const call=(action,ops=[],secret='test-secret-123456')=>JSON.parse(ctx.doPost({postData:{contents:JSON.stringify({action,ops,secret})}}));
const task=(id,name='事項')=>({id,name,icon:'🏠',cat:'居家',cycle:7});
const log={id:'l',task:'t',name:'紀錄',date:'2026-12-23',person:'爸爸'};
const home={tasks:[task('t')],logs:[log],shopping:[]};
const product={id:'p',name:'牛奶',barcode:'123',brand:'品牌',cat:'飲料'};
const unit={id:'u',product:'p',bought:'2026-12-23',expiry:'',opened:''};
const inventory={products:[product],units:[unit]};
book.insertSheet('HomeData').appendRow([5,JSON.stringify(home)]);
book.insertSheet('HomeInventory').appendRow([8,'#'+JSON.stringify(inventory)]);
assert.equal(call('homeRead',[],'bad').ok,false);assert.equal(sheets.size,2);
ctx.LanguageApp={translate:(text,from,to)=>{assert.equal(to,'zh-TW');return '中文:'+text}};
const translate=(secret)=>JSON.parse(ctx.doPost({postData:{contents:JSON.stringify({action:'translateProduct',name:'Milk',brand:'AGV',secret})}}));
assert.equal(translate('bad').ok,false);assert.deepEqual(translate('test-secret-123456'),{ok:true,name:'中文:Milk',brand:'中文:AGV'});assert.equal(sheets.size,2);

let h=call('homeRead');assert.deepEqual(h.data,home);assert.equal(h.rev,5);
let i=call('inventoryRead');assert.deepEqual(i.data,inventory);assert.equal(i.rev,8);
assert.equal(call('write').ok,false);assert.equal(book.getSheetByName('HomeData').getRange('B1').getValue(),JSON.stringify(home));
const a={kind:'tasks',id:'a',before:null,after:task('a')},b={kind:'tasks',id:'b',before:null,after:task('b')};
assert.equal(call('homeApply',[a]).rev,6);assert.equal(call('homeApply',[b]).rev,7);assert.deepEqual(call('homeRead').data.tasks.map(x=>x.id),['t','a','b']);
assert.equal(call('homeApply',[a]).rev,7); // retry no duplicate
const edit={kind:'tasks',id:'t',before:task('t'),after:task('t','新名稱')};
assert.equal(call('homeApply',[edit]).ok,true);
assert.equal(call('homeApply',[{...edit,after:task('t','舊裝置覆蓋')}]).ok,false);
assert.equal(call('homeApply',[{kind:'tasks',id:'a',before:task('a'),after:null}]).ok,true);
assert(!call('homeRead').data.tasks.some(x=>x.id==='a'));
assert.equal(call('inventoryApply',[{kind:'products',id:'p',before:product,after:null}]).ok,false);
assert.equal(call('inventoryApply',[{kind:'products',id:'p',before:product,after:null},{kind:'units',id:'u',before:unit,after:null}]).ok,true);
assert.deepEqual(call('inventoryRead').data,{products:[],units:[]});
assert.equal(book.getSheetByName('HomeInventory').getRange('B1').getValue(),'#'+JSON.stringify(inventory));
assert.equal(call('homeRead').data.logs[0].id,'l');
console.log('PASS: backend migration, original backup, auth, old-version block, two devices, idempotent retry, conflicts, deletes, inventory integrity.');


const boardCall=(events=[],secret='test-secret-123456')=>JSON.parse(ctx.doPost({postData:{contents:JSON.stringify({action:'boardSync',events,secret})}}));
const event=(id,type,fields={})=>({id,type,person:'爸爸',at:'2026-12-27T02:00:00.000Z',...fields});
const post=event('p1','post',{text:'=HYPERLINK("test")'}),reply=event('r1','reply',{person:'媽媽',target:'p1',text:'好！'}),read=event('read1','read',{person:'媽媽',target:'p1'});
const snapshot=[call('homeRead'),call('inventoryRead')];
assert.equal(boardCall([post],'bad').ok,false);
assert(!sheets.has('V34_家庭留言板'));
assert.deepEqual(boardCall().events,[]);
assert.deepEqual(boardCall([post]).events,[post]);
assert.deepEqual(boardCall([post,reply,read]).events,[post,reply,read]);
assert.equal(boardCall([event('bad','reply',{target:'missing',text:'bad'})]).ok,false);
assert.equal(boardCall([{...post,text:'changed'}]).ok,false);
assert.equal(boardCall([event('bad-delete','delete',{person:'媽媽',target:'p1'})]).ok,false);
assert.equal(boardCall([event('pin1','pin',{target:'p1',value:true})]).ok,true);
assert.equal(boardCall([event('heart1','heart',{person:'媽媽',target:'p1',value:true})]).ok,true);
assert.equal(boardCall([event('delete1','delete',{target:'p1'})]).ok,true);
assert.equal(boardCall().events.length,6);
assert.deepEqual([call('homeRead'),call('inventoryRead')],snapshot);
console.log('PASS: board authenticated, isolated, retry idempotence, reply, read, pin, heart, deletion, invalid target and unchanged legacy data.');
