const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const map=new Map();let calls=0;
const ctx=vm.createContext({localStorage:{getItem:k=>map.get(k),setItem:(k,v)=>map.set(k,v)},cfg:{url:'test',secret:'test'},navigator:{onLine:true},api:async(a,q)=>{assert.equal(a,'translateProduct');calls++;return {name:'有機杏仁飲',brand:'測試牌'}},confirm:()=>true,render(){},toast(){},setTimeout:()=>1,clearTimeout(){}});
vm.runInContext(fs.readFileSync('stock.js','utf8'),ctx);
const run=(js)=>vm.runInContext(js,ctx);
(async()=>{
 let p=run("stockLocalize('12345678',{product_name:'Milk peanut soup',brands:'Agv Products Corporation'})");
 assert.equal(p.name,'牛奶花生湯');assert.equal(p.brand,'愛之味');assert.equal(p.cat,'飲料');
 let m=run("stockLocalize('4710088423337',{product_name:'Mine Shine Milk Tea Drink',brands:'Uni-President'})");assert.equal(m.name,'麥香奶茶');assert.equal(m.brand,'統一');
 let n=run("stockLocalize('12345678',{product_name:'Organic almond beverage',brands:'Test brand'})");
 ctx.p=n;let r=await run('stockCloudChinese(p)');assert.equal(r.name,'有機杏仁飲');assert.equal(r.brand,'測試牌');assert.equal(r.originalName,n.originalName);assert.equal(calls,1);
 ctx.api=async()=>{throw Error('not deployed')};r=await run('stockCloudChinese(p)');assert.equal(r.name,n.name);
 run("stock.data={products:[{id:'p',barcode:'12345678',name:'Milk peanut soup',brand:'Agv Products Corporation',cat:'飲料'}],units:[{id:'u1',product:'p',bought:'2026-12-23',expiry:'',opened:'2026-12-23'},{id:'u2',product:'p',bought:'2026-12-23',expiry:'',opened:''},{id:'u3',product:'p',bought:'2026-12-23',expiry:'',opened:''}]};");
 const units=run('JSON.stringify(stock.data.units)');assert.match(run('stockChineseButton(stock.data.products[0])'),/套用中文/);
 run("stockApplyChinese('p')");assert.equal(run('stock.data.products[0].name'),'牛奶花生湯');assert.equal(run('stock.data.products[0].brand'),'愛之味');assert.equal(run('JSON.stringify(stock.data.units)'),units);assert.equal(run('stock.data.products[0].barcode'),'12345678');assert.equal(run('stock.dirty'),true);assert.equal(run('validStock(stock.data)'),true);
 console.log('PASS: exact screenshot, 麥香, translation and fallback, existing ID/three batches preserved.');
})().catch(e=>{console.error(e);process.exit(1)});
