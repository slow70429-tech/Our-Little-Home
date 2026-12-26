const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const src=fs.readFileSync(require('node:path').join(__dirname,'../board.js'),'utf8');
const store=new Map();let apiImpl,serial=0;
const ctx=vm.createContext({s:{person:'爸爸'},cfg:{url:'home-a',secret:'secret'},page:7,document:{hidden:false,activeElement:null},navigator:{onLine:true},localStorage:{getItem:k=>store.get(k)||null,setItem:(k,v)=>store.set(k,v)},$:()=>({open:false}),render(){},toast(){},uid:()=>String(++serial),setTimeout:()=>1,clearTimeout(){},api:(...args)=>apiImpl(...args),console});
vm.runInContext(src,ctx);
const run=s=>vm.runInContext(s,ctx);
const e=(id,type,fields={})=>({id,type,person:'爸爸',at:'2026-12-27T01:00:00Z',...fields});
const events=[e('a','post',{text:'A'}),e('b','post',{person:'媽媽',text:'B'}),e('r','reply',{person:'媽媽',target:'a',text:'hey'}),e('pin','pin',{target:'a',value:true}),e('heart','heart',{target:'a',person:'媽媽',value:true})];
ctx.events=events;
assert.equal(run('boardModel(events).posts[0].id'),'a');
assert.equal(run('boardModel(events).posts[0].hearts.has("媽媽")'),true);
assert.equal(run('boardUnread(boardModel(events)).length'),2);
ctx.read=e('read','read',{target:'r'});
assert.equal(run('boardUnread(boardModel([...events,read])).length'),1);
ctx.del=e('del','delete',{target:'a'});
assert.equal(run('boardModel([...events,del]).posts.length'),1);
ctx.bad=e('bad','post',{text:' '});assert.equal(run('boardValid(bad)'),false);
async function test(){
 assert.equal(run('boardWrite([{type:"post",text:"local"}])'),true);
 apiImpl=async(action,data)=>({boardApi:1,events:[...events,...data.events]});
 await run('boardSync()');
 assert.equal(run('boardReadStore().pending.length'),0);
 assert.equal(run('boardCurrent().posts.length'),3);
 await run('boardSync()'); // cloud dropped prior local post; must preserve
 assert.equal(run('boardCurrent().posts.length'),3);
 assert.match(run('boardState'),/缺失/);
 // per-household isolation
 run('cfg.url="home-b"');
 assert.equal(run('boardCurrent().posts.length'),0);
 run('cfg.url="home-a"');
 assert.equal(run('boardCurrent().posts.length'),3);
 assert.equal(run('boardWrite([{type:"post",text:"offline pending"}])'),true);
 apiImpl=async()=>{throw Error('offline')};await run('boardSync()');assert.equal(run('boardReadStore().pending.length'),1);
 console.log('PASS: board model, distinct households, offline queue, successful sync, missing cloud protection.');
}
test().catch(e=>{console.error(e);process.exitCode=1});
