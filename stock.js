/* Our Little Home V3.3 — independent pantry storage and sync. */
const STOCK_KEY='our-little-home-inventory-v24';
const stockEmpty=()=>({products:[],units:[]});
let stock={data:stockEmpty(),base:stockEmpty(),rev:0,seq:0,dirty:false,url:'',last:''};
try{let v=JSON.parse(localStorage.getItem(STOCK_KEY));if(v&&validStock(v.data)&&validStock(v.base))stock=v}catch{}
let stockBusy=false,stockTimer,stockState='尚未同步',stockCat='全部',stockQuery='',stockFilter='all',scanSession=0,scanControls=null,scanStream=null,ocrSession=0,scriptLoads={};
const stockCats=['調味料','飲料','食品','消耗品','大福','其他'];
const stockIcon=c=>({'調味料':'🧂','飲料':'🥤','食品':'🥫','消耗品':'🧴','大福':'🧸','其他':'📦'}[c]||'📦');
// Local suggestions: source-provided Chinese first, curated Taiwan names and phrases second.
// Never fabricate a full translation for unknown words; preserve the original.
const stockKnown={'4710088423337':{name:'麥香奶茶',brand:'統一',cat:'飲料',originalName:'Mine Shine Milk Tea Drink',originalBrand:'Uni-President'}};
const stockNameRules=[
[/\b(?:milk[ -]+peanut soup|peanut soup (?:with|and) milk|peanut milk soup)\b/gi,'牛奶花生湯'],
[/\b(?:sweet peanut soup|peanut soup)\b/gi,'花生湯'],
[/\b(?:mung bean soup|green bean soup)\b/gi,'綠豆湯'],
[/\bred bean soup\b/gi,'紅豆湯'],[/\bgrass jelly(?: drink)?\b/gi,'仙草'],

[/\bmine[ -]?shine milk tea(?: drink)?\b/gi,'麥香奶茶'],
[/\bmine[ -]?shine black tea(?: drink)?\b/gi,'麥香紅茶'],
[/\bmine[ -]?shine green tea(?: drink)?\b/gi,'麥香綠茶'],
[/\bextra virgin olive oil\b/gi,'初榨橄欖油'],[/\blight soy sauce\b/gi,'薄鹽醬油'],[/\bdark soy sauce\b/gi,'老抽'],[/\bsoy sauce\b/gi,'醬油'],
[/\boyster(?: flavou?r(?:ed)?)? sauce\b/gi,'蠔油'],[/\bfish sauce\b/gi,'魚露'],[/\bsesame oil\b/gi,'芝麻香油'],[/\bolive oil\b/gi,'橄欖油'],[/\bvegetable oil\b/gi,'植物油'],[/\bcanola oil\b/gi,'芥花油'],[/\bsunflower oil\b/gi,'葵花油'],
[/\brice vinegar\b/gi,'米醋'],[/\bapple cider vinegar\b/gi,'蘋果醋'],[/\brice wine\b/gi,'米酒'],[/\bmirin\b/gi,'味醂'],[/\bblack pepper\b/gi,'黑胡椒'],[/\bwhite pepper\b/gi,'白胡椒'],[/\bsea salt\b/gi,'海鹽'],[/\btable salt\b/gi,'食鹽'],[/\bgarlic powder\b/gi,'蒜粉'],[/\bonion powder\b/gi,'洋蔥粉'],[/\bchili sauce\b/gi,'辣椒醬'],[/\btomato ketchup\b/gi,'番茄醬'],[/\bketchup\b/gi,'番茄醬'],[/\bmayonnaise\b/gi,'美乃滋'],[/\bsugar\b/gi,'糖'],[/\bvinegar\b/gi,'醋'],[/\bsalt\b/gi,'鹽'],
[/\bmilk tea(?: drink)?\b/gi,'奶茶'],[/\bblack tea(?: drink)?\b/gi,'紅茶'],[/\bgreen tea(?: drink)?\b/gi,'綠茶'],[/\boolong tea(?: drink)?\b/gi,'烏龍茶'],[/\bsoy milk\b/gi,'豆漿'],[/\boat milk\b/gi,'燕麥奶'],[/\bwhole milk\b/gi,'全脂牛奶'],[/\bfresh milk\b/gi,'鮮奶'],[/\bchocolate milk\b/gi,'巧克力牛奶'],[/\borange juice\b/gi,'柳橙汁'],[/\bapple juice\b/gi,'蘋果汁'],[/\bsparkling water\b/gi,'氣泡水'],[/\bmineral water\b/gi,'礦泉水'],[/\bcoffee\b/gi,'咖啡'],
[/\binstant noodles\b/gi,'泡麵'],[/\bwhite rice\b/gi,'白米'],[/\bbrown rice\b/gi,'糙米'],[/\brolled oats\b/gi,'燕麥片'],[/\boatmeal\b/gi,'燕麥'],[/\bpotato chips\b/gi,'洋芋片'],[/\bpeanut butter\b/gi,'花生醬'],[/\bmilk powder\b/gi,'奶粉'],[/\binfant formula\b/gi,'嬰兒配方奶粉'],[/\bdiapers?\b/gi,'尿布'],[/\bbaby wipes\b/gi,'嬰兒濕紙巾'],[/\bdish(?:washing)? liquid\b/gi,'洗碗精'],[/\blaundry detergent\b/gi,'洗衣精'],[/\btoilet paper\b/gi,'衛生紙'],[/\bpaper towels?\b/gi,'廚房紙巾'],[/\btoothpaste\b/gi,'牙膏'],[/\bshampoo\b/gi,'洗髮精'],[/\bbody wash\b/gi,'沐浴乳'],
[/\bkikkoman\b/gi,'龜甲萬'],[/\blee kum kee\b/gi,'李錦記'],[/\buni[ -]?president\b/gi,'統一'],
[/醤油/g,'醬油'],[/お茶/g,'茶'],[/抹茶/g,'抹茶'],[/ごま油/g,'芝麻油'],[/オリーブオイル/g,'橄欖油'],[/みりん/g,'味醂'],[/緑茶/g,'綠茶'],[/ウーロン茶/g,'烏龍茶'],[/ミルクティー/g,'奶茶'],[/牛乳/g,'牛奶']
];
const stockBrandRules=[[/^(?:agv(?: products?)?(?: corporation| corp\.?| co\.,? ltd\.?)?|agv food(?:s)?(?: corporation)?)$/i,'愛之味'],[/^uni[ -]?president(?: enterprises(?: corp\.?)?)?$/i,'統一'],[/^kikkoman$/i,'龜甲萬'],[/^lee kum kee$/i,'李錦記'],[/^i-mei$/i,'義美'],[/^wei chuan$/i,'味全'],[/^kuang chuan$/i,'光泉'],[/^taiwan tobacco and liquor(?: corporation)?$/i,'台灣菸酒'],[/^kagome$/i,'可果美'],[/^pampers$/i,'幫寶適'],[/^huggies$/i,'好奇'],[/^nes[t]lé$/i,'雀巢'],[/^nestle$/i,'雀巢']];
const stockTwChars={'酱':'醬','盐':'鹽','麦':'麥','饮':'飲','绿':'綠','红':'紅','乌':'烏','橄榄':'橄欖','柠檬':'檸檬','鲜':'鮮','奶茶饮料':'奶茶飲料','调味':'調味','鸡':'雞','鱼':'魚','虾':'蝦','面条':'麵條','饼干':'餅乾','饼':'餅','饺':'餃','坚果':'堅果','无糖':'無糖','脱脂':'脫脂','浓':'濃','买':'買','湿':'濕','纸':'紙','剂':'劑','皂':'皂','统':'統','义':'義','宝':'寶','乐':'樂','优':'優','质':'質','产':'產','净':'淨','洁':'潔','软':'軟','钙':'鈣','维':'維','麦片':'麥片','黄':'黃','蓝':'藍','莓':'莓','龙':'龍','莲':'蓮','汤':'湯'};
function stockTw(t){for(const [a,b] of Object.entries(stockTwChars))t=t.split(a).join(b);return t}
function stockText(v,max=100){return typeof v==='string'?v.trim().slice(0,max):''}
function stockClassify(name,brand='',tags=[]){
 const t=(name+' '+brand+' '+(Array.isArray(tags)?tags.join(' '):'')).toLowerCase().replace(/[-_]/g,' ');
 if(/牛奶花生湯|milk[ -]+peanut soup|peanut soup (?:with|and) milk|peanut milk soup/.test(t))return '飲料';
 if(/嬰兒|寶寶|尿布|配方奶|baby food|infant|diaper|baby wipes|toddler/.test(t))return '大福';
 if(/洗碗|洗衣|清潔劑|衛生紙|濕紙巾|牙膏|洗髮|沐浴|dishwash|detergent|toilet paper|paper towel|toothpaste|shampoo|body wash|cleaning product/.test(t))return '消耗品';
 if(/醬油|蠔油|魚露|調味|辣椒醬|番茄醬|香油|橄欖油|芥花油|植物油|葵花油|味醂|米酒|胡椒|海鹽|食鹽|蒜粉|洋蔥粉|美乃滋|米醋|蘋果醋|^糖$|^鹽$|soy sauce|oyster sauce|fish sauce|condiment|seasoning|spice|vinegar|cooking oil|olive oil|sesame oil|pepper|ketchup|mayonnaise|mirin|rice wine|\bsalt\b|\bsugar\b/.test(t))return '調味料';
 if(/奶茶|鮮奶|牛奶|豆漿|咖啡|果汁|柳橙汁|蘋果汁|飲料|紅茶|綠茶|烏龍茶|礦泉水|氣泡水|燕麥奶|beverage|\bdrinks?\b|\btea\b|\bcoffee\b|\bjuice\b|\bmilk\b|sparkling water|mineral water|\bcola\b/.test(t)&&!/奶粉|milk powder/.test(t))return '飲料';
 if(/米|燕麥|麵|泡麵|餅乾|洋芋片|花生醬|奶粉|食品|\bfood\b|noodle|\brice\b|oat|snack|biscuit|cereal|bread|chocolate|pasta|milk powder/.test(t))return '食品';
 return '其他';
}
function stockLocalize(code,p={}){
 const known=stockKnown[code],raw=[p.product_name,p.name,p.product_name_en,p.product_name_ja,p.generic_name,p.generic_name_en].map(x=>stockText(x)).find(Boolean)||'',rawBrand=[p.brands,p.brand,p.brands_en].map(x=>stockText(x,80)).find(Boolean)||'';
 const zh=[p.product_name_zh_tw,p.product_name_zh_hant,p.product_name_zh,p.product_name_zh_hk,p.product_name_zh_cn,p.generic_name_zh].map(x=>stockText(x)).find(x=>/[\u3400-\u9fff]/.test(x))||'';let name=zh?stockTw(zh):raw,brand=[p.brands_zh_tw,p.brands_zh].map(x=>stockText(x,80)).find(Boolean)||rawBrand;
 if(!zh){for(const [r,v] of stockNameRules)name=name.replace(r,v);name=stockTw(name)}
 for(const [r,v] of stockBrandRules)brand=brand.replace(r,v);brand=stockTw(brand);
 if(known){name=known.name;brand=known.brand}
 let cat=known?.cat||stockClassify(name+' '+raw,'',p.categories_tags);
 const originalName=raw||known?.originalName||'',originalBrand=rawBrand||known?.originalBrand||'';
 return {barcode:code,name:stockText(name),brand:stockText(brand,80),cat,originalName,originalBrand,source:known?'local':zh?'zh':raw?'off':'',suggested:!!known||!!zh||name!==raw,partial:stockNeedsChinese(name)||stockNeedsChinese(brand)};
}
function stockNeedsChinese(t){return !!stockText(t)&&/[a-z]{3,}/i.test(t.replace(/\b(?:ml|kg|g|l|cc|oz)\b/gi,''))}
async function stockCloudChinese(p){
 const name=stockNeedsChinese(p.name)&&p.source!=='zh'?(p.originalName||p.name):'',brand=stockNeedsChinese(p.brand)?(p.originalBrand||p.brand):'';
 if(!name&&!brand)return p;
 if(!cfg.url||!cfg.secret||!navigator.onLine)return p;
 try{
  const r=await api('translateProduct',{name,brand});
  const zhName=stockText(r.name),zhBrand=stockText(r.brand,80);
  const n=name&&/[\u3400-\u9fff]/.test(zhName)?stockTw(zhName):p.name;
  const b=brand&&/[\u3400-\u9fff]/.test(zhBrand)?stockTw(zhBrand):p.brand;
  if(n===p.name&&b===p.brand)return p;
  const cat=p.cat==='其他'?stockClassify(n,b):p.cat;
  return {...p,name:n,brand:b,cat,source:'translation',suggested:true,partial:stockNeedsChinese(n)||stockNeedsChinese(b)};
 }catch{return p}
}
function stockSuggestion(p){
 const sug=stockLocalize(p.barcode,{name:p.name,brand:p.brand});
 // Never overwrite a user's Chinese name automatically; suggest only a changed name/brand or clear misclassification.
 const name= /[\u3400-\u9fff]/.test(p.name)?p.name:sug.name||p.name;
 const brand= /[\u3400-\u9fff]/.test(p.brand)?p.brand:sug.brand||p.brand;
 const cat=sug.cat!=='其他'&&sug.cat!==p.cat?sug.cat:p.cat;
 return {name,brand,cat,originalName:p.originalName||p.name,originalBrand:p.originalBrand||p.brand,changed:name!==p.name||brand!==p.brand||cat!==p.cat};
}
function stockOrigin(p){return (p.originalName&&p.originalName!==p.name||p.originalBrand&&p.originalBrand!==p.brand)?'<small class="stock-origin">原文：'+esc([p.originalName,p.originalBrand].filter(Boolean).join(' · '))+'</small>':''}
function stockSourceFields(p){return (p.originalName?'<input type="hidden" name="originalName" value="'+esc(p.originalName)+'">':'')+(p.originalBrand?'<input type="hidden" name="originalBrand" value="'+esc(p.originalBrand)+'">':'')}
function stockQtyStep(n){let el=$('stockQty');if(el)el.value=Math.min(100,Math.max(1,(Number(el.value)||1)+n))}
const stockDate=d=>/^\d{4}-\d{2}-\d{2}$/.test(d||'')&&!isNaN(Date.parse(d))&&new Date(Date.parse(d)).toISOString().slice(0,10)===d;
const stockDays=d=>stockDate(d)?Math.round((Date.parse(d)-Date.parse(today()))/86400000):null;
const stockCode=v=>String(v||'').trim().replace(/\s/g,'');
const isBarcode=v=>/^\d{8,14}$/.test(v);
const stockById=id=>stock.data.products.find(p=>p.id===id);
const stockUnits=id=>stock.data.units.filter(u=>u.product===id);
const stockOrder=(a,b)=>(a.expiry||'9999-99-99').localeCompare(b.expiry||'9999-99-99')||a.bought.localeCompare(b.bought)||a.id.localeCompare(b.id);
const stockEqual=(a,b)=>same(a,b);
function validStock(d){return !!d&&['products','units'].every(k=>Array.isArray(d[k])&&new Set(d[k].map(x=>x.id)).size===d[k].length&&d[k].every(x=>x&&typeof x.id==='string'&&/^[\w.-]+$/.test(x.id)))&&d.products.every(p=>typeof p.name==='string'&&p.name.trim()&&typeof p.cat==='string'&&typeof p.barcode==='string'&&typeof p.brand==='string')&&d.units.every(u=>d.products.some(p=>p.id===u.product)&&typeof u.bought==='string'&&typeof u.expiry==='string'&&typeof u.opened==='string')}
function stockPersist(){localStorage.setItem(STOCK_KEY,JSON.stringify(stock))}
function stockSave(){stock.seq++;stock.dirty=true;stockState='等待同步';stockPersist();clearTimeout(stockTimer);stockTimer=setTimeout(()=>syncStock(true),800)}
function stockMerge(base,local,remote){let out=stockEmpty();for(let k of ['products','units']){const b=new Map(base[k].map(x=>[x.id,x])),l=new Map(local[k].map(x=>[x.id,x])),r=new Map(remote[k].map(x=>[x.id,x]));for(const id of new Set([...b.keys(),...l.keys(),...r.keys()])){let B=b.get(id),L=l.get(id),R=r.get(id),v;if(stockEqual(L,R))v=L;else if(stockEqual(B,L))v=R;else if(stockEqual(B,R))v=L;else throw Error('庫存同筆資料衝突，已保留本機，請先備份');if(v)out[k].push(v)}}if(!validStock(out))throw Error('庫存商品與批次有衝突，已保留本機');return out}
function stockRefresh(){if(!$('modal').open&&!document.activeElement?.matches('input,select,textarea'))render();else {let el=$('stockSyncLabel');if(el)el.textContent=stockStatusText()}}
function stockStatusText(){return stockState+(stock.last?' · 最後成功 '+stock.last:'')}
async function syncStock(quiet=false){
 if(!cfg.url||!cfg.secret){stockState='本機模式';if(!quiet)toast('請先設定家庭雲端');stockRefresh();return}
 if(stockBusy||document.hidden&&quiet)return;
 if(stock.url&&stock.url!==cfg.url&&(stock.data.products.length||stock.data.units.length||stock.rev)){stockState='雲端網址已變更，庫存已暫停同步';stockRefresh();return}
 if(!navigator.onLine){stockState='離線，等待同步';stockRefresh();return}
 stockBusy=true;stockState='同步中';let seq=stock.seq,retry=false;const url=cfg.url;
 try{
   let remote;try{remote=await api('inventoryRead',{})}catch(e){if(e.message.includes('版本衝突'))throw Error('請先部署 V3.0 Apps Script 庫存後端');throw e}
   if(remote.rowApi!==3)throw Error('請先部署 V3.0 Apps Script 庫存後端');
   if(cfg.url!==url)return;
   if(!Number.isSafeInteger(remote.rev)||remote.rev<0||remote.data!==null&&!validStock(remote.data))throw Error('雲端庫存格式異常，未覆蓋資料');
   if(stock.seq!==seq){retry=true;return}
   if(!remote.data&&stock.rev>0)throw Error('雲端庫存不存在，已保留本機資料');
   let local=clone(stock.data),next=remote.data?((stock.dirty||!stockEqual(stock.base,local))?stockMerge(stock.base,local,remote.data):remote.data):local;
   if((remote.data&&!stockEqual(next,remote.data))||(!remote.data&&(next.products.length||next.units.length))){
     let result=await api('inventoryApply',{ops:rowOperations(['products','units'],remote.data,next)});
     if(result.rowApi!==3||!Number.isSafeInteger(result.rev)||result.rev<remote.rev||!validStock(result.data))throw Error('庫存寫入回應異常');
     next=result.data;
     if(stock.seq!==seq){let merged=stockMerge(local,stock.data,next);stock.data=merged;stock.base=clone(next);stock.rev=result.rev;stock.url=url;stock.dirty=!stockEqual(merged,next);retry=stock.dirty}
     else {stock.data=clone(next);stock.base=clone(next);stock.rev=result.rev;stock.dirty=false;stock.url=url}
   }else {stock.data=clone(next);stock.base=clone(next);stock.rev=remote.rev;stock.dirty=false;stock.url=url}
   stock.last=new Date().toLocaleString('zh-TW');stockState=stock.dirty?'等待同步':'已同步';
 }catch(e){if(e.message.includes('版本衝突'))retry=true;stockState=e.message.includes('版本衝突')?'雲端版本更新，稍後重試':e.message.includes('伺服器錯誤')?'庫存後端異常，請確認已部署 V3.0':e.message||'庫存同步失敗'}
 finally {stockBusy=false;stockPersist();stockRefresh();if(retry){clearTimeout(stockTimer);stockTimer=setTimeout(()=>syncStock(true),800)}}
}
function stockInit(){stockState=stock.dirty?'等待同步':cfg.url&&cfg.secret?'尚未同步':'本機模式';document.addEventListener('visibilitychange',()=>{if(document.hidden){if(scanStream||scanControls)stopScan();}else if(cfg.url&&cfg.secret)syncStock(true)});window.addEventListener('online',()=>syncStock(true));window.addEventListener('pagehide',stopScan);$('modal').addEventListener('close',()=>{if(!$('modal').open){stopScan();ocrSession++;}});setInterval(()=>{if(!document.hidden&&!$('modal').open&&cfg.url&&cfg.secret)syncStock(true)},30000);if(cfg.url&&cfg.secret)syncStock(true)}
function syncAll(){syncNow();syncStock();boardSync()}
function stockSetFilter(v){stockFilter=v;render()}
function stockSetCat(v){stockCat=v;render()}
function stockSearch(v){stockQuery=v;let el=$('stockResults');if(el)el.innerHTML=stockCards()}
function stockStats(){let active=stock.data.units,soon=active.filter(u=>{let n=stockDays(u.expiry);return n!==null&&n>=0&&n<=30}).length,expired=active.filter(u=>stockDays(u.expiry)!==null&&stockDays(u.expiry)<0).length,low=stock.data.products.filter(p=>stockUnits(p.id).filter(u=>!u.opened).length===0).length;return{soon,expired,low}}
function stockView(){let t=stockStats();return `<div class="stock-intro"><div><h2>家裡還有什麼？</h2><p>買回家掃一下，開封、用完各按一下。</p></div><button class="primary scan-main" onclick="scanDialog()">▥ 掃描入庫</button><button class="stock-add" onclick="stockForm()">＋ 手動新增</button></div><div class="stock-metrics"><button onclick="stockSetFilter('all')" class="${stockFilter==='all'?'chosen':''}"><b>${stock.data.products.length}</b><small>全部品項</small></button><button onclick="stockSetFilter('expiry')" class="${stockFilter==='expiry'?'chosen':''}"><b>${t.soon+t.expired}</b><small>30 天內／逾期</small></button><button onclick="stockSetFilter('low')" class="${stockFilter==='low'?'chosen':''}"><b>${t.low}</b><small>沒有備品</small></button></div><div class="stock-sync"><small id="stockSyncLabel">☁ 庫存 ${esc(stockStatusText())}</small><button onclick="syncStock()">同步</button></div><input class="stock-search" type="search" placeholder="搜尋品名、品牌、條碼" value="${esc(stockQuery)}" oninput="stockSearch(this.value)"><div class="chips">${['全部',...stockCats].map(c=>`<button class="${stockCat===c?'active':''}" onclick="stockSetCat('${c}')">${c}</button>`).join('')}</div><div id="stockResults">${stockCards()}</div><p class="muted">效期為包裝日期紀錄；開封保存請依包裝說明。商品查詢來源：<a href="https://world.openfoodfacts.org/" target="_blank" rel="noopener">Open Food Facts</a>（ODbL）。</p>`}
function stockCards(){let q=stockQuery.toLowerCase().trim(),arr=stock.data.products.filter(p=>{let u=stockUnits(p.id),due=u.some(x=>stockDays(x.expiry)!==null&&stockDays(x.expiry)<=30),low=!u.some(x=>!x.opened);return(stockCat==='全部'||p.cat===stockCat)&&(p.name+' '+p.brand+' '+p.barcode+' '+(p.originalName||'')+' '+(p.originalBrand||'')).toLowerCase().includes(q)&&(stockFilter==='all'||stockFilter==='expiry'&&due||stockFilter==='low'&&low)});arr.sort((a,b)=>a.name.localeCompare(b.name,'zh-Hant'));return arr.map(p=>{let u=stockUnits(p.id),opened=u.filter(x=>x.opened),spare=u.filter(x=>!x.opened),eligible=spare.filter(x=>stockDays(x.expiry)===null||stockDays(x.expiry)>=0),next=u.filter(x=>x.expiry).sort(stockOrder)[0],d=next?stockDays(next.expiry):null;let exp=d===null?'未記錄效期':d<0?'已逾期 '+Math.abs(d)+' 天':d===0?'今天到期':d<=30?'剩 '+d+' 天到期':'最近效期 '+next.expiry;return `<article class="card stock-card"><div class="stock-card-head"><span class="emoji">${stockIcon(p.cat)}</span><div class="stock-name"><button class="bare" onclick="stockDetail('${p.id}')"><b>${esc(p.name)}</b></button><small>${esc([p.brand,p.cat].filter(Boolean).join(' · '))}</small></div><button onclick="stockForm('${p.id}')">＋ 入庫</button></div><div class="stock-counts"><div><b>${opened.length}</b><small>使用中</small></div><div><b class="${!spare.length?'late':''}">${spare.length}</b><small>未開封備品</small></div><div><button class="bare" onclick="stockDetail('${p.id}')">批次詳情 ›</button><small class="${d!==null&&d<=30?'late':''}">${esc(exp)}</small></div></div><div class="stock-actions">${stockChineseButton(p)}<button ${eligible.length?'':'disabled'} onclick="stockOpen('${p.id}')">開封一件</button><button ${opened.length?'':'disabled'} onclick="stockConsume('${p.id}')">用完一件</button>${!spare.length?`<button onclick="stockShop('${p.id}',true)">補貨</button>`:''}</div></article>`}).join('')||`<div class="card stock-empty"><span>📦</span><h3>${stock.data.products.length?'沒有符合的商品':'還沒有庫存商品'}</h3><p>${stock.data.products.length?'試試其他分類或搜尋。':'先從醬油、香油、鹽、洗碗精開始吧。'}</p>${stock.data.products.length?'':'<button class="primary" onclick="scanDialog()">掃描第一件商品</button>'}</div>`}
function stockShop(id,manual=false){const p=stockById(id);if(!p)return;let x=s.shopping.find(x=>!x.done&&(x.stockProduct===id||x.name.trim()===p.name.trim()));if(!x){s.shopping.push({id:uid(),name:p.name,done:false,stockProduct:id});save();if(manual)toast('已加入採買清單')}else if(manual)toast('採買清單已有這項商品')}
function stockOpen(id){let u=stockUnits(id).filter(x=>!x.opened&&(stockDays(x.expiry)===null||stockDays(x.expiry)>=0)).sort(stockOrder)[0];if(!u)return toast('沒有可開封的備品');u.opened=today();stockSave();if(!stockUnits(id).some(x=>!x.opened&&(stockDays(x.expiry)===null||stockDays(x.expiry)>=0)))stockShop(id);render();toast('已記錄開封'+(!stockUnits(id).some(x=>!x.opened)?'，已提醒補貨':''))}
function stockConsume(id){let u=stockUnits(id).filter(x=>x.opened).sort(stockOrder)[0];if(!u)return toast('沒有使用中的商品');stockRemoveUnit(u.id,false)}
function stockRemoveUnit(id,ask=true){let u=stock.data.units.find(x=>x.id===id);if(!u)return;if(ask&&!confirm('移除這一件庫存？'))return;stock.data.units=stock.data.units.filter(x=>x.id!==id);stockSave();if(!stockUnits(u.product).some(x=>!x.opened&&(stockDays(x.expiry)===null||stockDays(x.expiry)>=0)))stockShop(u.product);if($('modal').open)$('modal').close();render();toast('已更新庫存')}
function stockApplyChinese(id){
 const p=stockById(id);if(!p)return;const sug=stockSuggestion(p);
 if(!sug.changed)return stockEdit(id);
 if(!confirm('將商品名稱改為「'+sug.name+'」'+(sug.brand?'，品牌「'+sug.brand+'」':'')+'？庫存件數與效期不變。'))return;
 Object.assign(p,{name:sug.name,brand:sug.brand,cat:sug.cat,originalName:sug.originalName,originalBrand:sug.originalBrand});stockSave();render();toast('已更新中文品名，等待同步');
}
function stockChineseButton(p){
 const sug=stockSuggestion(p);
 return sug.changed&&(sug.name!==p.name||sug.brand!==p.brand)?'<button onclick="stockApplyChinese(\''+p.id+'\')">套用中文</button>':stockNeedsChinese(p.name)||stockNeedsChinese(p.brand)?'<button onclick="stockEdit(\''+p.id+'\')">中文化</button>':'';
}
async function stockTranslateForm(btn){
 const form=btn.closest('form'),name=form.elements.name,brand=form.elements.brand;
 const initial={name:name.value,brand:brand.value,cat:form.elements.cat.value};btn.disabled=true;btn.textContent='翻譯中…';
 const local=stockLocalize(form.elements.barcode.value,initial);
 const request={...local,name:/[\u3400-\u9fff]/.test(initial.name)?initial.name:local.name,brand:/[\u3400-\u9fff]/.test(initial.brand)?initial.brand:local.brand,cat:initial.cat};
 const r=await stockCloudChinese(request);
 if(!form.isConnected)return;
 if(name.value===initial.name&&brand.value===initial.brand){name.value=r.name;brand.value=r.brand;if(r.name!==initial.name||r.brand!==initial.brand)toast('已填入建議，請核對後儲存');else toast('未取得中文翻譯，可手動修改。請確認 V3.1 翻譯服務已部署。')}
 btn.disabled=false;btn.textContent='翻譯成中文';
}
function stockDetail(id){let p=stockById(id);if(!p)return;let list=stockUnits(id).sort(stockOrder);show(`<h2>${stockIcon(p.cat)} ${esc(p.name)}</h2><p>${esc([p.brand,p.barcode].filter(Boolean).join(' · '))||'未設定品牌／條碼'}</p>${stockOrigin(p)}<div class="line"><button class="primary" onclick="$('modal').close();stockForm('${id}')">＋ 入庫</button><button onclick="$('modal').close();stockEdit('${id}')">編輯商品</button></div><h3>庫存批次（${list.length} 件）</h3>${list.map(u=>`<div class="stock-batch"><b>${u.opened?'使用中':'未開封'}</b><small>購入：${esc(u.bought)}${u.opened?' · 開封 '+esc(u.opened):''}</small><small class="${stockDays(u.expiry)!==null&&stockDays(u.expiry)<=30?'late':''}">效期：${esc(u.expiry||'未填寫')}${stockDays(u.expiry)!==null&&stockDays(u.expiry)<0?' · 已逾期':''}</small><div class="line"><button onclick="$('modal').close();stockEditUnit('${u.id}')">修改日期</button><button onclick="stockRemoveUnit('${u.id}')">移除</button></div></div>`).join('')||'<p>暫無庫存，可再次掃描或入庫。</p>'}<button onclick="$('modal').close()">關閉</button>${list.length?'':` <button onclick="stockDeleteProduct('${id}')">刪除商品</button>`}`)}
function stockDeleteProduct(id){if(stockUnits(id).length)return toast('先清空庫存');if(!confirm('刪除商品資料？'))return;stock.data.products=stock.data.products.filter(x=>x.id!==id);stockSave();$('modal').close();render()}
function stockEdit(id,apply=false,back=false){let p=stockById(id);if(!p)return;let sug=stockSuggestion(p),display=apply?{...p,...sug}:p;if($('modal').open)$('modal').close();show(`<form onsubmit="stockEditSave(event,'${id}',${back})"><h2 tabindex="-1" autofocus>編輯商品</h2>${!apply&&sug.changed?`<button class="wide" type="button" onclick="stockEdit('${id}',true,${back})">套用中文／分類建議</button>`:''}${stockFields(display)}${stockSourceFields({...display,originalName:display.originalName||p.name,originalBrand:display.originalBrand||p.brand})}<button type="button" class="wide" onclick="stockTranslateForm(this)">翻譯成中文</button>${stockOrigin(display)}<div class="stock-form-actions"><button class="primary">儲存</button><button type="button" onclick="$('modal').close()">取消</button></div></form>`)}
function stockFields(p,compact=false){let other=`<label>品牌（選填）<input name="brand" maxlength="80" value="${esc(p.brand||'')}"></label><label>條碼（選填）<input name="barcode" inputmode="numeric" pattern="[0-9]{8,14}" value="${esc(p.barcode||'')}"></label>`;return `<label>品名<input name="name" maxlength="100" value="${esc(p.name||'')}" required></label><label>分類<select name="cat">${stockCats.map(c=>`<option ${p.cat===c?'selected':''}>${c}</option>`).join('')}</select></label>${compact?`<details class="stock-form-details"><summary>品牌、條碼${p.brand?' · '+esc(p.brand):''}</summary>${other}${stockOrigin(p)}</details>`:other}`}
function stockEditSave(e,id,back=false){e.preventDefault();let f=Object.fromEntries(new FormData(e.target)),p=stockById(id);if(!p)return toast('商品已不存在');if(!f.name.trim())return toast('請輸入品名');f.barcode=stockCode(f.barcode);if(f.barcode&&stock.data.products.some(x=>x.id!==id&&x.barcode===f.barcode))return toast('已有相同條碼商品');Object.assign(p,f,{name:f.name.trim()});stockSave();$('modal').close();render();if(back)stockForm(id)}
function stockEditUnit(id){let u=stock.data.units.find(x=>x.id===id);if(!u)return;show(`<form onsubmit="stockUnitSave(event,'${id}')"><h2>修改批次日期</h2><label>購買日期<input type="date" name="bought" value="${esc(u.bought)}" required max="${today()}"></label><label>有效期限<input type="date" name="expiry" value="${esc(u.expiry)}"></label><label>開封日期（空白表示未開封）<input type="date" name="opened" value="${esc(u.opened)}" max="${today()}"></label><button class="primary">儲存</button> <button type="button" onclick="$('modal').close()">取消</button></form>`)}
function stockUnitSave(e,id){e.preventDefault();let u=stock.data.units.find(x=>x.id===id);if(!u)return toast('該批次已不存在');let f=Object.fromEntries(new FormData(e.target));if(f.opened&&f.opened<f.bought)return toast('開封日期不能早於購入日期');Object.assign(u,f);stockSave();$('modal').close();render()}
function stockForm(id='',prefill={}){let p=stockById(id)||{name:'',brand:'',cat:'其他',barcode:'',...prefill},sug=id?stockSuggestion(p):null;show(`<form id="stockForm" onsubmit="stockReceive(event,'${id}')"><h2 tabindex="-1" autofocus>${id?'商品入庫':'新增商品'}</h2>${id?`<div class="stock-product-summary"><span class="emoji">${stockIcon(p.cat)}</span><div><strong>${esc(p.name)}</strong><small>${esc([p.brand,p.cat].filter(Boolean).join(' · '))} · 現有 ${stockUnits(id).length} 件</small></div><button type="button" onclick="stockEdit('${id}',false,true)">編輯</button></div>${sug.changed?`<div class="stock-suggest"><span>中文／分類建議：${esc(sug.name)} · ${esc(sug.cat)}</span><button type="button" onclick="stockEdit('${id}',true,true)">套用</button></div>`:''}`:`${prefill.source?`<small class="stock-origin">${prefill.source==='local'?'本機台灣商品對照':prefill.source==='zh'?'商品資料庫中文名稱':prefill.source==='translation'?'Google 翻譯建議（請核對包裝）':prefill.suggested?'常用商品詞彙已轉換':'商品名稱來源：Open Food Facts'}${prefill.partial?' · 部分原文保留，請確認名稱':' · 請確認包裝'}</small>`:''}${prefill.lookupPending?`<div id="stockLookupStatus" class="stock-suggest" role="status">已掃到條碼 ${esc(p.barcode)} · 查詢中…</div>`:''}${stockFields(p,!!p.barcode)}${prefill.lookupPending?'<input type="hidden" name="originalName"><input type="hidden" name="originalBrand">':stockSourceFields(p)}<button type="button" class="wide" onclick="stockTranslateForm(this)">翻譯成中文</button>`}<label>數量<div class="stock-qty"><button type="button" aria-label="減少數量" onclick="stockQtyStep(-1)">−</button><input id="stockQty" type="number" inputmode="numeric" name="qty" min="1" max="100" step="1" value="1" required><button type="button" aria-label="增加數量" onclick="stockQtyStep(1)">＋</button></div></label><label>有效期限（選填）<input id="stockExpiry" name="expiry" type="date"></label><button class="stock-ocr" type="button" onclick="$('expiryPhoto').click()">📷 拍效期（實驗）</button><input hidden id="expiryPhoto" type="file" accept="image/*" capture="environment" onchange="readExpiry(this)"><div id="ocrResult" role="status"></div><label class="line stock-open-check"><input style="width:auto" type="checkbox" name="opened"> 這批已開封（今天）</label><div class="stock-form-actions"><button class="primary">確認入庫</button><button type="button" onclick="$('modal').close()">取消</button></div></form>`)}
function stockReceive(e,id){e.preventDefault();let f=Object.fromEntries(new FormData(e.target)),qty=Number(f.qty),p=stockById(id);if(!Number.isInteger(qty)||qty<1||qty>100)return toast('請輸入 1～100 件');if(id&&!p)return toast('商品已不存在，請重新掃描');if(!p){let barcode=stockCode(f.barcode);if(!f.name.trim())return toast('請輸入品名');if(barcode&&!isBarcode(barcode))return toast('條碼格式不正確');p=barcode&&stock.data.products.find(x=>x.barcode===barcode);if(p&&!confirm('此條碼已有商品，加入「'+p.name+'」？'))return;if(!p){p={id:barcode?'barcode-'+barcode:uid(),name:f.name.trim(),brand:(f.brand||'').trim(),cat:f.cat,barcode};if(f.originalName)p.originalName=stockText(f.originalName);if(f.originalBrand)p.originalBrand=stockText(f.originalBrand,80);stock.data.products.push(p)}}for(let i=0;i<qty;i++)stock.data.units.push({id:uid(),product:p.id,bought:today(),expiry:f.expiry||'',opened:f.opened?today():''});stockSave();$('modal').close();stockCat='全部';stockFilter='all';stockQuery='';render();toast('已入庫 '+qty+' 件')}
function loadLocalScript(path){if(!scriptLoads[path])scriptLoads[path]=new Promise((resolve,reject)=>{let script=document.createElement('script');script.src=path;script.onload=resolve;script.onerror=()=>{delete scriptLoads[path];script.remove();reject(Error('掃描元件無法載入'))};document.head.append(script)});return scriptLoads[path]}
function stopScan(){scanSession++;try{scanControls?.stop()}catch{}scanControls=null;try{scanStream?.getTracks().forEach(t=>t.stop())}catch{}scanStream=null}
function scanDialog(){show(`<h2>掃描商品條碼</h2><div class="scan-viewport"><video id="stockVideo" muted playsinline autoplay></video><div class="scan-frame"></div></div><p id="scanNote" role="status">將商品條碼對準掃描框，或輸入條碼。</p><div class="line"><button type="button" onclick="startScan()">開啟相機</button><button type="button" onclick="$('barcodePhoto').click()">拍照／選圖</button></div><input hidden id="barcodePhoto" type="file" accept="image/*" capture="environment" onchange="scanPhoto(this)"><form class="line" onsubmit="event.preventDefault();foundCode($('scanCode').value)"><input id="scanCode" inputmode="numeric" placeholder="手動輸入條碼" required><button class="primary">查詢</button></form><button onclick="stopScan();$('modal').close()">取消</button>`);startScan()}
function scanNote(t){let el=$('scanNote');if(el)el.textContent=t}
async function startScan(){stopScan();let token=scanSession;if(!navigator.mediaDevices?.getUserMedia)return scanNote('此瀏覽器不支援相機，請選圖或輸入條碼。');try{scanNote('正在啟動相機…');await loadLocalScript('./vendor/zxing-browser.min.js');if(token!==scanSession||!$('stockVideo'))return;let stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'}},audio:false});if(token!==scanSession||!$('stockVideo')){stream.getTracks().forEach(t=>t.stop());return}scanStream=stream;let reader=new ZXingBrowser.BrowserMultiFormatReader();let controls=await reader.decodeFromStream(stream,$('stockVideo'),(result,error,ctl)=>{if(token!==scanSession||!result)return;let code=stockCode(result.getText());if(isBarcode(code)){ctl.stop();foundCode(code)}else scanNote('請掃描商品數字條碼（EAN／UPC）。')});if(token!==scanSession){controls.stop();return}scanControls=controls;scanNote('對準商品條碼，辨識成功後會自動停止。')}catch(e){if(token===scanSession){stopScan();scanNote('相機無法使用，請允許相機權限、使用 HTTPS，或選圖／手動輸入。')}}}
async function scanPhoto(input){let file=input.files[0];if(!file)return;stopScan();let token=scanSession,url=URL.createObjectURL(file);try{scanNote('辨識照片中…');await loadLocalScript('./vendor/zxing-browser.min.js');let r=await new ZXingBrowser.BrowserMultiFormatReader().decodeFromImageUrl(url);if(token===scanSession)foundCode(r.getText())}catch{if(token===scanSession)scanNote('找不到條碼，請換一張清楚照片或手動輸入。')}finally{URL.revokeObjectURL(url)}}
const STOCK_LOOKUP_FIELDS='product_name,product_name_en,product_name_ja,product_name_zh,product_name_zh_tw,product_name_zh_hant,product_name_zh_hk,product_name_zh_cn,generic_name,generic_name_en,generic_name_zh,brands,brands_en,brands_zh,brands_zh_tw,quantity,categories_tags';
function stockLookupResult(j,code){
 if(!j||typeof j!=='object')return {state:'error'};
 if(j.product&&((j.status===1||j.status==='1')||typeof j.status==='string'&&j.status.startsWith('success'))){
   const p=stockLocalize(code,j.product);
   return p.name?{state:'found',p}:{state:'incomplete',p};
 }
 if((j.status===0||j.status==='0')||j.result?.id==='product_not_found')return {state:'missing'};
 return {state:'error'};
}
async function stockLookupDirect(code,version=3){
 const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),6500);
 try{
  const url='https://world.openfoodfacts.org/api/v'+version+'/product/'+encodeURIComponent(code)+'?product_type=all&lc=zh&cc=tw&fields='+encodeURIComponent(STOCK_LOOKUP_FIELDS);
  const r=await fetch(url,{signal:controller.signal,credentials:'omit'});
  if(r.status===429)return {state:'limited'};
  if(r.status===404){
   // V3 explicit not-found JSON; generic HTTP 404 may mean the endpoint is unavailable.
   try{const j=await r.json();if(stockLookupResult(j,code).state==='missing')return {state:'missing'}}catch{}
   return {state:'error'};
  }
  if(!r.ok)return {state:'error'};
  return stockLookupResult(await r.json(),code);
 }catch(e){return {state:e?.name==='AbortError'?'timeout':'error'}}
 finally{clearTimeout(timer)}
}
async function stockLookup(code,notify){
 if(!navigator.onLine)return {state:'offline'};
 let r=await stockLookupDirect(code);
 if(r.state==='found'||r.state==='missing'||r.state==='incomplete'||r.state==='limited')return r;
 // An optional, authenticated Apps Script route can handle network/CORS failures.
 if(cfg.url&&cfg.secret){
  notify('瀏覽器查詢失敗，改用家庭雲端備援…');
  try{const q=await api('lookupProduct',{barcode:code});r=stockLookupResult(q.result,code);if(r.state!=='error')return r;if(q.state==='limited')return {state:'limited'}}catch{}
 }
 notify('嘗試相容查詢…');
 return stockLookupDirect(code,2);
}
function stockLookupFormAlive(form,code){return !!form&&form.isConnected&&$('modal').open&&$('stockForm')===form&&form.elements.barcode.value===code}
async function foundCode(raw){
 let code=stockCode(raw);if(!isBarcode(code))return scanNote('請輸入 8～14 位數字商品條碼。');
 stopScan();let p=stock.data.products.find(x=>x.barcode===code);
 if(p){$('modal').close();stockForm(p.id);return}
 if(stockKnown[code]){$('modal').close();stockForm('',stockLocalize(code));return}
 // Open the intake form immediately, even if the network is slow or offline.
 $('modal').close();stockForm('',{barcode:code,cat:'其他',lookupPending:true});
 const form=$('stockForm'),status=$('stockLookupStatus');
 if(!form||!status)return;
 const edited=new Set();
 form.addEventListener('input',e=>{if(e.target.name)edited.add(e.target.name)});
 form.addEventListener('change',e=>{if(e.target.name)edited.add(e.target.name)});
 const alive=()=>stockLookupFormAlive(form,code),note=t=>{if(alive())status.textContent='條碼 '+code+' · '+t};
 const set=(key,value)=>{if(!edited.has(key))form.elements[key].value=value||''};
 const apply=p=>{if(!alive())return;set('name',p.name);set('brand',p.brand);set('cat',p.cat);if(!edited.has('name'))set('originalName',p.originalName);if(!edited.has('brand'))set('originalBrand',p.originalBrand);
 const summary=form.querySelector('.stock-form-details summary');if(summary)summary.textContent='品牌、條碼'+(form.elements.brand.value?' · '+form.elements.brand.value:'');};
 let r;
 try{r=await stockLookup(code,note)}catch{r={state:'error'}}
 if(!alive())return;
 if(r.p)apply(r.p);
 if(r.state==='found'){
   note('已查到商品，請核對包裝。');
   if(stockNeedsChinese(r.p.name)||stockNeedsChinese(r.p.brand)){
     note('已帶入品名，中文建議查詢中（可直接入庫）…');
     const before={name:form.elements.name.value,brand:form.elements.brand.value,cat:form.elements.cat.value};
     const translated=await stockCloudChinese(r.p);
     if(!alive())return;
     // Do not replace manual edits or a name the user translated during lookup.
     for(const k of ['name','brand','cat'])if(form.elements[k].value!==before[k])edited.add(k);
     apply(translated);note('已查到商品，請核對品名；部分原文可能保留。');
   }
 }else{
  const messages={missing:'資料庫未收錄此商品',incomplete:'資料庫有條碼，但未提供品名',offline:'目前離線',timeout:'查詢逾時',limited:'資料庫查詢頻率受限，請稍後重試',error:'商品資料庫連線失敗'};
  note((messages[r.state]||messages.error)+'。可手動填寫一次，入庫後下次掃描會自動帶入。');
 }
}
function expiryCandidates(str){let set=new Set();for(let m of String(str).matchAll(/(?:^|[^\d])(20\d{2}|1\d{2})[\s.\/年-]+(\d{1,2})[\s.\/月-]+(\d{1,2})(?=日|[^\d]|$)/g)){let y=Number(m[1]);if(y<200)y+=1911;let d=y+'-'+m[2].padStart(2,'0')+'-'+m[3].padStart(2,'0');if(stockDate(d))set.add(d)}for(let m of String(str).matchAll(/\b(20\d{2})(\d{2})(\d{2})\b/g)){let d=m[1]+'-'+m[2]+'-'+m[3];if(stockDate(d))set.add(d)}return [...set]}
async function readExpiry(input){let file=input.files[0];if(!file)return;let token=++ocrSession,worker;let target=$('ocrResult');if(!target)return;target.textContent='正在載入文字辨識（首次可能較慢）…';try{await loadLocalScript('./vendor/tesseract.min.js');if(token!==ocrSession)return;worker=await Tesseract.createWorker('eng',1,{workerPath:'https://cdn.jsdelivr.net/npm/tesseract.js@6.0.1/dist/worker.min.js',corePath:'https://cdn.jsdelivr.net/npm/tesseract.js-core@6.0.0',logger:m=>{if(token===ocrSession&&$('ocrResult')&&m.status==='recognizing text')$('ocrResult').textContent='辨識中 '+Math.round(m.progress*100)+'%'}});if(token!==ocrSession)return;let r=await worker.recognize(file);if(token!==ocrSession||!$('ocrResult'))return;let dates=expiryCandidates(r.data.text);$('ocrResult').innerHTML=dates.length?'請核對包裝上的效期，再點選日期：<div class="line">'+dates.map(d=>`<button type="button" onclick="$('stockExpiry').value='${d}';$('ocrResult').textContent='已選擇 ${d}，請再核對包裝'">${d}</button>`).join('')+'</div>':'沒有辨識到完整日期，請手動輸入。';}catch{if(token===ocrSession&&$('ocrResult'))$('ocrResult').textContent='辨識失敗，請手動選擇日期。'}finally{if(worker)await worker.terminate().catch(()=>{})}}

