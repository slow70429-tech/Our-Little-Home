const fs=require('node:fs'), vm=require('node:vm'), assert=require('node:assert/strict');
const html=fs.readFileSync(require('node:path').join(__dirname,'../index.html'),'utf8');
const script=html.match(/<script>([\s\S]*?)<\/script>/)[1];
const functions=script.slice(script.indexOf('const clone='),script.indexOf('function initV2()'));
const defaults=[['冷氣濾網','❄️','家電',30],['洗衣機清潔','🧺','家電',30],['更換床單','🛏️','居家',14],['大福玩具清潔','🧸','大福',7],['浴室清潔','🚿','居家',7],['更換牙刷','🪥','生活',90]];
const task=(id,name='測試')=>({id,name,icon:'🏠',cat:'居家',cycle:7});
const log=(id,task='t')=>({id,task,name:'紀錄',date:'2026-12-23',person:'爸爸'});
const shop=(id)=>({id,name:'牛奶',done:false});
const d=(tasks=[],logs=[],shopping=[])=>({tasks,logs,shopping});
const copy=x=>JSON.parse(JSON.stringify(x));
function device(server,data,config={}){
 const storage=new Map(),ctx=vm.createContext({defaults, s:{...copy(data),person:config.person||'爸爸'},
 cfg:{url:'test',secret:'test',...copy(config)},busy:false,timer:null,status:'',homeConflict:null,key:'s',
 navigator:{onLine:true},document:{hidden:false},$:()=>({open:false}),render(){},toast(){},persistCfg(){},
 setTimeout(){return 1},clearTimeout(){},localStorage:{getItem:k=>storage.get(k)||null,setItem:(k,v)=>storage.set(k,v)},
 api:async(action,q)=>{if(action==='homeRead')return {rowApi:3,rev:server.rev,data:copy(server.data)};server.writes=(server.writes||0)+1;if(server.beforeWrite)await server.beforeWrite(ctx);const next=copy(server.data||d());for(const op of q.ops){const rows=next[op.kind],i=rows.findIndex(r=>r.id===op.id),old=i<0?null:rows[i];const eq=(a,b)=>JSON.stringify(a)===JSON.stringify(b);if(eq(old,op.after))continue;if(!eq(old,op.before))throw Error('版本衝突，請重新同步');if(i>=0)rows.splice(i,1);if(op.after)rows.push(copy(op.after));}server.data=next;return {rowApi:3,rev:++server.rev,data:copy(next)}}});
 vm.runInContext(functions,ctx);return {ctx,storage,run:(resolution)=>ctx.syncNow(false,resolution)};
}
const ids=(x,k)=>Array.from(x[k],v=>v.id).sort();
(async()=>{
 // Exact reported case: existing cloud revision and locally dirty legacy client, no base.
 const cloud={rev:5,data:d([task('r')],[log('rlog','r')],[shop('rshop')])};
 const dad=device(cloud,d([task('l')],[log('llog','l')],[shop('lshop')]),{dirty:true});
 await dad.run();assert.equal(dad.ctx.status,'已同步');assert.deepEqual(ids(cloud.data,'logs'),['llog','rlog']);assert.deepEqual(ids(cloud.data,'shopping'),['lshop','rshop']);assert(dad.storage.get('home-sync-recovery-v27'));
 const mom=device(cloud,d(),{person:'媽媽'});await mom.run();assert.deepEqual(ids(mom.ctx.s,'logs'),['llog','rlog']);assert.equal(mom.ctx.s.person,'媽媽');
 // Both clients concurrently add data from same known baseline.
 dad.ctx.s.logs.push(log('newdad','l'));dad.ctx.cfg.dirty=true;mom.ctx.s.shopping.push(shop('newmom'));mom.ctx.cfg.dirty=true;
 await dad.run();await mom.run();await dad.run();assert.deepEqual(ids(dad.ctx.s,'shopping'),['lshop','newmom','rshop']);assert.deepEqual(ids(mom.ctx.s,'logs'),['llog','newdad','rlog']);
 // Deletion with baseline does not resurrect.
 mom.ctx.s.logs=mom.ctx.s.logs.filter(l=>l.id!=='llog');await mom.run();await dad.run();assert(!dad.ctx.s.logs.some(l=>l.id==='llog'));
 // New device defaults are not copied into an existing cloud.
 const fresh=d(defaults.map((a,i)=>({id:'default'+i,name:a[0],icon:a[1],cat:a[2],cycle:a[3]})));
 const freshPhone=device(cloud,fresh,{dirty:true});const rev=cloud.rev;await freshPhone.run();assert.equal(cloud.rev,rev);assert.deepEqual(ids(freshPhone.ctx.s,'tasks'),['l','r']);
 // Independently generated default IDs with a local log: merge into remote ID and retain reference.
 const defaultCloud={rev:2,data:d(fresh.tasks.map(t=>({...t,id:'remote-'+t.id})))};
 const offline=copy(fresh);offline.logs.push(log('offline','default0'));
 const old=device(defaultCloud,offline,{dirty:true});await old.run();assert.equal(defaultCloud.data.tasks.length,6);assert.equal(defaultCloud.data.logs[0].task,'remote-default0');
 // Same ID edited without baseline: explicit choice and automatic backup.
 const conflictCloud={rev:7,data:d([task('t','雲端')])};const conflicting=device(conflictCloud,d([task('t','手機')]),{dirty:true});await conflicting.run();assert.equal(conflictCloud.rev,7);assert.equal(conflicting.ctx.homeConflict.conflicts.length,1);
 const c=conflicting.ctx.homeConflict;await conflicting.run({rev:c.rev,local:c.local,remote:c.remote,choices:{'tasks:t':'local'}});assert.equal(conflictCloud.data.tasks[0].name,'手機');assert.equal(conflicting.ctx.status,'已同步');
 // Stale conflict choice cannot overwrite newly written remote version.
 const staleCloud={rev:3,data:d([task('t','甲')])};const stale=device(staleCloud,d([task('t','乙')]),{dirty:true});await stale.run();const sc=stale.ctx.homeConflict;staleCloud.rev++;staleCloud.data.tasks[0].name='丙';await stale.run({rev:sc.rev,local:sc.local,remote:sc.remote,choices:{'tasks:t':'local'}});assert.equal(staleCloud.data.tasks[0].name,'丙');assert(stale.ctx.homeConflict);
 // Remote vanished unexpectedly: preserve local.
 const missing={rev:0,data:null};const absent=device(missing,d([task('x')]),{rev:4,base:d([task('x')])});await absent.run();assert.match(absent.ctx.status,/不存在/);assert.equal(missing.writes,undefined);
 // Save during in-flight write: new local edit is still pending and sent on retry.
 const during={rev:0,data:null,beforeWrite:async ctx=>{ctx.s.shopping.push(shop('later'));ctx.cfg.seq=1;delete during.beforeWrite}};
 const racing=device(during,d([task('x')]),{dirty:true});await racing.run();assert.equal(racing.ctx.cfg.dirty,true);assert.equal(racing.ctx.s.shopping.length,1);await racing.run();assert.deepEqual(ids(during.data,'shopping'),['later']);
 // Compare-and-swap race: retry picks up concurrent cloud edits, does not overwrite.
 const race={rev:1,data:d([task('a')]),beforeWrite:async()=>{race.rev++;race.data.logs.push(log('other','a'));delete race.beforeWrite}};
 const cas=device(race,d([task('a')],[],[shop('mine')]),{base:d([task('a')]),rev:1,dirty:true});await cas.run();assert.equal(cas.ctx.status,'已同步');await cas.run();assert.deepEqual(ids(race.data,'logs'),['other']);assert.deepEqual(ids(race.data,'shopping'),['mine']);
 console.log('PASS: 10 synchronization scenarios (legacy repair, two devices, delete, defaults, conflict, stale choice, missing cloud, edit during write, CAS retry).');
})().catch(e=>{console.error(e);process.exitCode=1});
