/* الحسابات اليومية لإليغانزا — للمدير فقط. القيود تنحفظ في الخادم، وتنزل ملف Excel مفصّل متى ما بغيت */
(()=>{
const $=id=>document.getElementById(id);
const ST=()=>window.STAFF;
const esc=t=>ST().esc(t);
const CATS={in:["تفصيل ثياب","تعديلات","توصيل","بيع أقمشة","بطاقات هدايا","عربون","أخرى"],
            out:["أقمشة ومواد","عمولات قماش","رواتب وأجور","قص","مكبس","تطريز","مغسلة","مشغل وخياطين خارجيون","سلف موظفين","صندوق الإيجار","إيجار من الصندوق","إيجار","الكفيل","كهرباء وماء","صيانة","حكومية وتراخيص وإقامات","مواصلات","تسويق وإعلانات","توصيل وشحن","اشتراكات وبرامج","مستلزمات المحل","خصومات وإرجاع للعملاء","فرع الرياض","سداد ديون سابقة","مسحوبات المالك","تحويل للاحتياطي","مصاريف متنوعة","أخرى"]};
/* بنود لازم يكون لها وصف (لمن أو لأي شيء) عشان ما تتكرر الدفعات المجهولة */
const NEEDNOTE=["رواتب وأجور","سلف موظفين","مصاريف متنوعة","سداد ديون سابقة","أخرى"];
const METHODS=["نقد","مدى","فيزا / ماستر","تحويل بنكي","تابي","تمارا","STC Pay","أخرى"];
const DAYS=["الأحد","الاثنين","الثلاثاء","الأربعاء","الخميس","الجمعة","السبت"];
const today=()=>new Date().toLocaleDateString("en-CA",{timeZone:"Asia/Riyadh"});
const addDays=(d,n)=>{const x=new Date(d+"T12:00:00Z");x.setUTCDate(x.getUTCDate()+n);return x.toISOString().slice(0,10)};
const dayName=d=>DAYS[new Date(d+"T12:00:00Z").getUTCDay()];
const money=n=>(Math.round(n*100)/100).toLocaleString("ar-SA-u-nu-latn",{minimumFractionDigits:2,maximumFractionDigits:2});
const monthStart=d=>d.slice(0,7)+"-01";
const monthEnd=d=>{const x=new Date(d.slice(0,7)+"-01T12:00:00Z");x.setUTCMonth(x.getUTCMonth()+1);x.setUTCDate(0);return x.toISOString().slice(0,10)};
const A={day:today(),type:"in",cat:"تفصيل ثياب",method:"نقد",catX:"",methX:"",month:[],prev:[],closes:[],targets:{},orders:[],edit:null,busy:false};

const css=`<style>
#accRoot .kpis{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px}
#accRoot .pk{cursor:pointer}#accRoot .kpi.pk:hover,#accRoot .kpi.pk:active{border-color:#B69A66}#accRoot tr.pk:active td{background:rgba(182,154,102,.12)}#accRoot .kpi{background:#181715;border:1px solid var(--line);border-radius:16px;padding:10px;min-width:0}
#accRoot .kpi small{color:var(--mut);display:block;font-size:12px}
#accRoot .kpi b{font:700 clamp(14px,4.3vw,20px) "IBM Plex Sans Arabic";font-variant-numeric:tabular-nums;white-space:nowrap}
#accRoot .in{color:#8fd1ae}#accRoot .outc{color:#e88b7d}
#accRoot .seg{display:flex;background:#111;border:1px solid var(--line);border-radius:99px;padding:3px}
#accRoot .seg button{flex:1;border:0;background:none;color:var(--mut);border-radius:99px;min-height:42px;font:600 15px "IBM Plex Sans Arabic"}
#accRoot .seg button.on:not(.in):not(.out){background:#B69A66;color:#111}#accRoot .seg button.on.in{background:#2f6b4f;color:#fff}#accRoot .seg button.on.out{background:#8e2f25;color:#fff}
#accRoot .chs{display:flex;flex-wrap:wrap;gap:6px}
#accRoot .ch{border:1px solid #3a362f;background:none;color:var(--iv);border-radius:99px;min-height:38px;padding:0 12px;font:500 14px "IBM Plex Sans Arabic"}
#accRoot .ch.on{background:var(--g);border-color:var(--g);color:#111}
#accRoot .ent{display:grid;grid-template-columns:auto 1fr auto;gap:10px;align-items:center;padding:10px 0;border-bottom:1px solid var(--line)}
#accRoot .ent .dotc{width:10px;height:10px;border-radius:50%}
#accRoot .ent .amt{font-weight:700;font-variant-numeric:tabular-nums;white-space:nowrap;text-align:left}
#accRoot table{width:100%;border-collapse:collapse;font-size:14px}
#accRoot th,#accRoot td{padding:8px 6px;border-bottom:1px solid var(--line);text-align:start}
#accRoot td.n,#accRoot th.n{text-align:left;font-variant-numeric:tabular-nums;white-space:nowrap}
#accRoot .bar{display:grid;grid-template-columns:minmax(0,8.5em) 1fr auto;gap:8px}
#accRoot .xl{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:8px}
#accRoot .amtin{font-size:24px;font-weight:700;text-align:center;min-height:56px}
</style>`;

function sums(list){let i=0,o=0;for(const e of list){if(e.type==="in")i+=e.amount;else o+=e.amount}return{i,o,n:i-o}}
const prevMonth=d=>{const x=new Date(d.slice(0,7)+"-15T12:00:00Z");x.setUTCMonth(x.getUTCMonth()-1);return x.toISOString().slice(0,10)};
async function loadMonth(){const pm=prevMonth(A.day);ST().api("inv-list").then(x=>{A.inv=x.items}).catch(()=>{});const[r,o,p]=await Promise.all([ST().api("acc-list",{from:monthStart(A.day),to:monthEnd(A.day)}),ST().api("orders").catch(()=>({orders:[]})),ST().api("acc-list",{from:monthStart(pm),to:monthEnd(pm)}).catch(()=>({entries:[]}))]);
  try{const pg=await ST().api("plan-get",{month:A.day.slice(0,7)});A.plan=pg.plan;A.paid=pg.paid;A.prior=pg.prior||{}}catch(e){A.plan={bills:[],budgets:{},payday:27};A.paid=[];A.prior={}}
  try{A.emp=await ST().api("emp-list",{month:today().slice(0,7)})}catch(e){A.emp=null}
  try{const ck="elg_y_in",c=JSON.parse(localStorage.getItem(ck)||"{}");if(c.d===today())A.yApp=c.v;else{const f=addDays(today(),-364),y=(await ST().api("acc-list",{from:f,to:today()})).entries;A.yApp=y.filter(e=>e.type==="in").reduce((a,e)=>a+e.amount,0);localStorage.setItem(ck,JSON.stringify({d:today(),v:A.yApp}))}}catch(e){A.yApp=0}
  A.yIn=(A.yApp||0)+priorSum()
  A.month=r.entries;A.closes=r.closes||[];A.targets=r.targets||{};A.orders=o.orders||[];A.costs=o.costs||{labor:0,extras:0};A.prev=p.entries||[];if(!A.inv)try{A.inv=(await ST().api("inv-list")).items}catch(e){A.inv=[]}}
// يوم الطلب في الحسابات = تاريخ إصدار الفاتورة لو انكتب
const oDay=o=>o.issued||new Date(o.created).toLocaleDateString("en-CA",{timeZone:"Asia/Riyadh"});
const entHTML=e=>`<div class="ent"><span class="dotc" style="background:${e.type==="in"?"#2f6b4f":"#8e2f25"}"></span><span><b>${esc(e.cat)}</b>${e.auto?' <span class="mut" style="font-size:12px">· تلقائي من الطلب</span>':""} <span class="mut">· ${esc(e.method)}${e.order?" · طلب "+esc(e.order):""}</span>${e.note?'<br><span class="mut">'+esc(e.note)+'</span>':""}</span><span class="amt ${e.type==="in"?"in":"outc"}">${e.type==="in"?"+":"−"}${money(e.amount)}<br>${e.vno?`<button class="sm g" type="button" data-vp="${esc(e.key)}" style="min-height:32px">🧾 سند ${e.vno}</button> `:""}<button class="sm" type="button" data-ed="${esc(e.key)}" style="min-height:32px">تعديل</button> <button class="sm r" type="button" data-del="${esc(e.key)}" style="min-height:32px">حذف</button></span></div>`;
/* طلب خارجي (شغل مشغّل): ربحه = المبلغ − الرسوم. الطلب العادي اللي فيه ثياب يبقى عادي حتى لو تعدّل بعد الاستلام */
const isMP=o=>!!o.mp&&(!!o.ext||!(o.items&&o.items.length));
/* تكلفة القماش: لكل ثوب = أمتاره × سعر متر قماشه من المخزون (القماش الخارجي ما له تكلفة) */
function fabCost(o){const cost=n=>{const it=(A.inv||[]).find(i=>i.name===n);return it&&it.cost||0};
  if(o.items&&o.items.length&&o.items.some(x=>Number(x.meters)>0))return o.items.reduce((a,x)=>a+(Number(x.meters)||0)*cost(x.fabric),0);
  const fs=[...new Set((o.items||[]).map(x=>x.fabric).filter(Boolean))];return (o.invM||0)*cost(fs.length===1?fs[0]:o.fabric)}
const EMBP=()=>window.EMBC||[25,30,35,40,45,80,100,120,150];
/* عدد الثياب اللي عليها تكاليف (القطع «بدون تكاليف» ما تنحسب) — محسوبة هنا مباشرة بدون الاعتماد على صفحة الطلبات */
const cQ=o=>(o.items&&o.items.length)?o.items.reduce((a,x)=>a+(x.nocost?0:(x.qty||1)),0):(o.qty||1);
function oProfit(o){const t=billT(o),q=cQ(o),em=embOf(o).c;let c=o.cost;if(isMP(o)){c={fab:0,lab:0,ext:em};const cost=(o.fee||0)+em;return{t,cost,p:t-cost,m:t?(t-cost)/t*100:0,c}}c={fab:c&&c.fab!=null?c.fab:fabCost(o),lab:q*perThobe(),ext:0};
  c={...c,ext:(c.ext||0)+em};const cost=c.fab+c.lab+c.ext+(o.fee||0);return{t,cost,p:t-cost,m:t?(t-cost)/t*100:0,c}}
function costRow(x){return `<div class="row cr" style="gap:6px"><input class="cn" placeholder="اسم التكلفة (مثال: كي وتغليف)" value="${esc(x.name||"")}" style="flex:2;min-width:0"><input class="ca" inputmode="decimal" dir="ltr" placeholder="ريال" value="${x.amount||""}" style="flex:1;min-width:0"><button class="sm r" type="button" data-cdel style="min-height:40px">حذف</button></div>`}
function costTot(){const t=[...document.querySelectorAll("#cItems .ca")].reduce((a,i)=>a+(Number(String(i.value).replace(/[^\d.]/g,""))||0),0);if($("cTot"))$("cTot").textContent=money(t)}
function profitCard(){const mk=A.day.slice(0,7),C=A.costs||{},ords=A.orders.filter(o=>billT(o)>0&&oDay(o).slice(0,7)===mk).map(o=>({o,...oProfit(o)}));
  const T=ords.reduce((a,x)=>({t:a.t+x.t,c:a.c+x.cost,p:a.p+x.p}),{t:0,c:0,p:0}),mg=T.t?Math.round(T.p/T.t*100):0;
  const byF={};ords.forEach(x=>{const k=x.o.fabric||"بدون قماش محدد";const f=byF[k]=byF[k]||{n:0,t:0,p:0};f.n+=x.o.qty||1;f.t+=x.t;f.p+=x.p});
  const low=ords.filter(x=>x.m<(C.margin||40)).sort((a,b)=>a.m-b.m).slice(0,5);
  const mpt=C.meters||4,mt=C.margin||40,calc=(A.inv||[]).filter(i=>i.cost).map(i=>{const base=i.cost*mpt+(C.labor||0)+(C.extras||0);return[i.name,base,base/(1-mt/100)]});
  return `<div class="card" id="accProfit"><h2>💹 ربحية الطلبات (${mk})</h2>
  ${ords.length?`<div class="kpis"><div class="kpi pk" data-pk="p:sales"><small>مبيعات الطلبات ›</small><b>${money(T.t)}</b></div><div class="kpi pk" data-pk="p:cost"><small>تكلفتها ›</small><b class="outc">${money(T.c)}</b></div><div class="kpi pk" data-pk="p:p"><small>الربح · الهامش ›</small><b class="${T.p<0?"outc":"in"}">${money(T.p)}</b><small>${mg}%</small></div></div>
  <table style="margin-top:10px"><thead><tr><th>القماش</th><th class="n">ثياب</th><th class="n">ربح الثوب</th><th class="n">الهامش</th></tr></thead><tbody>${Object.entries(byF).sort((a,b)=>b[1].p-a[1].p).map(([k,f])=>`<tr class="pk" data-pk="p:f:${esc(k)}"><td>${esc(k)} ›</td><td class="n">${f.n}</td><td class="n ${f.p<0?"outc":"in"}">${money(f.p/f.n)}</td><td class="n">${f.t?Math.round(f.p/f.t*100):0}%</td></tr>`).join("")}</tbody></table>
  ${low.length?`<p style="margin:10px 0 4px"><b class="outc">⚠️ طلبات هامشها أقل من ${mt}%:</b></p>${low.map(x=>`<div class="mut pk" data-po="${esc(x.o.id)}" style="font-size:14px">#${esc(x.o.id)} · ${esc(x.o.name)} · ${esc(x.o.fabric||"")} — ربح ${money(x.p)} (${Math.round(x.m)}%)</div>`).join("")}`:""}`:'<p class="mut">ما فيه طلبات بأسعار هذا الشهر. اكتب السعر في كل طلب عشان يحسب الربح.</p>'}
  <div class="pkOut" id="pkOut_p"></div>
  <details style="margin-top:12px"><summary style="cursor:pointer;font-weight:700">⚙️ التكاليف وحاسبة السعر</summary>
   <div style="margin-top:10px"><b>تكاليف الثوب الواحد</b> <span class="mut" style="font-size:13px">(غير القماش)</span>
   <div id="cItems" style="display:grid;gap:6px;margin-top:6px">${(C.items&&C.items.length?C.items:[{name:"أجرة الخياطة",amount:C.labor||""},{name:"إكسسوارات (أزرار، خيوط، تغليف)",amount:C.extras||""}]).map(costRow).join("")}</div>
   <div class="row" style="margin-top:6px;justify-content:space-between"><button class="sm" type="button" data-ac="cAdd">＋ إضافة تكلفة</button><span class="mut">المجموع للثوب: <b id="cTot">${money((C.items||[]).reduce((a,x)=>a+(Number(x.amount)||0),0)||(C.labor||0)+(C.extras||0))}</b></span></div></div>
   <div class="f" style="margin-top:10px"><label>أمتار الثوب الواحد (متوسط)<input id="cMt" inputmode="decimal" dir="ltr" value="${mpt}"></label><label>هامش الربح المستهدف %<input id="cMg" inputmode="decimal" dir="ltr" value="${mt}"></label></div>
   <button class="sm g" type="button" data-ac="costs" style="margin-top:8px">حفظ التكاليف</button><span class="msg" id="cMsg"></span>
   <p class="mut" style="font-size:13px">أجرة الخياطة: لو الخيّاط براتب، اقسم راتبه على عدد الثياب اللي يخيطها في الشهر. تكلفة المتر تنحفظ لكل قماش في «المخزون».</p>
   ${calc.length?`<table><thead><tr><th>القماش</th><th class="n">تكلفة الثوب</th><th class="n">السعر المقترح</th></tr></thead><tbody>${calc.map(([n,b,p])=>`<tr><td>${esc(n)}</td><td class="n">${money(b)}</td><td class="n in">${money(Math.ceil(p/5)*5)}</td></tr>`).join("")}</tbody></table><p class="mut" style="font-size:13px">السعر المقترح يحقق هامش ${mt}%، ومقرّب لأقرب ٥ ريال.</p>`:'<p class="mut" style="font-size:13px">أضف تكلفة المتر للأقمشة في «المخزون» عشان تطلع لك الأسعار المقترحة.</p>'}
  </details></div>`}
/* ===== الهامش الأساسي: المبيعات − (تكلفة الثوب الثابتة ×عدد الثياب) − تكلفة التطريز حسب نوعه (بدون القماش) ===== */
function baseCard(){const mk=A.day.slice(0,7),C=A.costs||{},per=(C.items&&C.items.length?C.items.reduce((a,x)=>a+(Number(x.amount)||0),0):(C.labor||0)+(C.extras||0));
  const ords=A.orders.filter(o=>billT(o)>0&&oDay(o).slice(0,7)===mk);let S=0,N=0,E=0;const ET={};
  for(const o of ords){const t=billT(o),its=(o.items&&o.items.length)?o.items:null,q=its?its.reduce((a,x)=>a+(x.nocost?0:(x.qty||1)),0):(o.qty||1);S+=t;if(!isMP(o))N+=q;
    for(const x of its||[]){if(x.nocost)continue;const n=parseInt((x.opts||{})["نوع التطريز"]);if(x.opts&&x.opts["التطريز"]==="تطريز"&&n>=1&&n<=9){const c=EMBP()[n-1]*(x.qty||1);E+=c;const k="تطريز "+n;ET[k]=ET[k]||{n:0,c:0};ET[k].n+=x.qty||1;ET[k].c+=c}}}
  const fix=N*per,M=S-fix-E,pc=S?Math.round(M/S*100):0;
  return `<div class="card" id="accBase"><h2>🧮 الهامش الأساسي (${mk})</h2>
  ${ords.length?`<div class="kpis"><div class="kpi pk" data-pk="b:sales"><small>مبيعات الطلبات ›</small><b>${money(S)}</b><small>${N} ثوب</small></div><div class="kpi pk" data-pk="b:fix"><small>تكلفة الثياب (${money(per)} × ${N}) ›</small><b class="outc">${money(fix)}</b></div><div class="kpi pk" data-pk="b:emb"><small>التطريز ›</small><b class="outc">${money(E)}</b></div></div>
  <div class="kpi pk" data-pk="b:m" style="margin-top:8px;text-align:center"><small>الهامش الأساسي ›</small><b class="${M<0?"outc":"in"}" style="font-size:26px">${money(M)}</b><small>${pc}% من المبيعات</small></div>
  ${Object.keys(ET).length?`<table style="margin-top:10px"><thead><tr><th>نوع التطريز</th><th class="n">ثياب</th><th class="n">التكلفة</th></tr></thead><tbody>${Object.entries(ET).sort().map(([k,v])=>`<tr class="pk" data-pk="b:e:${k.replace(/\D/g,"")}"><td>${k} ›</td><td class="n">${v.n}</td><td class="n outc">${money(v.c)}</td></tr>`).join("")}</tbody></table>`:""}
  <p class="mut" style="font-size:13px;margin-top:8px">الهامش الأساسي = مبيعات الشهر − ${money(per)} عن كل ثوب − تكلفة التطريز حسب نوعه. ما ينخصم منه القماش ولا الإيجار والرواتب. تعدّل الـ ${money(per)} من «⚙️ التكاليف وحاسبة السعر» تحت.</p><div class="pkOut" id="pkOut_b"></div>`:'<p class="mut">ما فيه طلبات بأسعار هذا الشهر.</p>'}</div>`}
/* ===== التفاصيل عند الضغط على أي خانة في «الهامش الأساسي» و«ربحية الطلبات» ===== */
function perThobe(){const C=A.costs||{};return C.items&&C.items.length?C.items.reduce((a,x)=>a+(Number(x.amount)||0),0):(C.labor||0)+(C.extras||0)}
function embOf(o,type){let c=0,n=0;for(const x of o.items||[]){if(x.nocost)continue;const k=parseInt((x.opts||{})["نوع التطريز"]);if(x.opts&&x.opts["التطريز"]==="تطريز"&&k>=1&&k<=9&&(!type||k===type)){c+=EMBP()[k-1]*(x.qty||1);n+=x.qty||1}}return{c,n}}
function mRows(){const mk=A.day.slice(0,7),per=perThobe();return A.orders.filter(o=>billT(o)>0&&oDay(o).slice(0,7)===mk).map(o=>{const t=billT(o),its=(o.items&&o.items.length)?o.items:null,q=its?its.reduce((a,x)=>a+(x.nocost?0:(x.qty||1)),0):(o.qty||1),fix=isMP(o)?0:q*per,em=embOf(o).c,P=oProfit(o);
  return{o,t,q,fix,em,bm:t-fix-em,fab:P.c.fab||0,lab:(P.c.lab||0)+((P.c.ext||0)-em),fee:o.fee||0,cost:P.cost,p:P.p,m:P.m}})}
function pkShow(k){const box=$(k[0]==="b"?"pkOut_b":"pkOut_p");if(!box)return;if(box.dataset.k===k){box.innerHTML="";box.dataset.k="";return}
  let L=mRows(),h="",mode=k[0];const [,w,...r]=k.split(":"),v=r.join(":");
  if(k==="b:sales"||k==="p:sales"){h="كل طلبات الشهر ومبيعاتها";}
  else if(k==="b:fix"){h="تكلفة الثياب لكل طلب ("+money(perThobe())+" × عدد الثياب)";L=L.filter(x=>x.fix>0).sort((a,b)=>b.fix-a.fix)}
  else if(k==="b:emb"){h="كل الطلبات اللي فيها تطريز";L=L.filter(x=>x.em>0).sort((a,b)=>b.em-a.em)}
  else if(k==="b:m"){h="الهامش الأساسي لكل طلب (الأقل فوق)";L.sort((a,b)=>a.bm-b.bm)}
  else if(w==="e"){const n=Number(v);h="طلبات تطريز "+n;L=L.filter(x=>embOf(x.o,n).n>0).map(x=>({...x,em:embOf(x.o,n).c,en:embOf(x.o,n).n}))}
  else if(k==="p:cost"){h="تكلفة كل طلب (الأعلى فوق)";L.sort((a,b)=>b.cost-a.cost)}
  else if(k==="p:p"){h="ربح كل طلب (الأقل فوق)";L.sort((a,b)=>a.p-b.p)}
  else if(w==="f"){h="طلبات القماش: "+v;L=L.filter(x=>(x.o.fabric||"بدون قماش محدد")===v)}
  if(k.endsWith("sales"))L.sort((a,b)=>oDay(b.o).localeCompare(oDay(a.o)));
  const tot=f=>money(L.reduce((a,x)=>a+x[f],0)),btn=x=>`<button class="sm" type="button" data-po="${esc(x.o.id)}">فتح</button> <button class="sm" type="button" data-pp="${esc(x.o.id)}">📄</button>`;
  const head=mode==="b"?["الطلب","التاريخ","ثياب","المبيعات","تكلفة الثياب","التطريز","الهامش الأساسي",""]:["الطلب","القماش","ثياب","المبيعات","القماش (تكلفة)","خياطة وإكسسوار","التطريز","رسوم","التكلفة","الربح · الهامش",""];
  const row=x=>mode==="b"?[`#${esc(x.o.id)} · ${esc(x.o.name)}`,esc(oDay(x.o)),x.q+(x.en?` (تطريز ${x.en})`:""),money(x.t),money(x.fix),money(x.em),`<b class="${x.bm<0?"outc":"in"}">${money(x.bm)}</b>`,btn(x)]
    :[`#${esc(x.o.id)} · ${esc(x.o.name)}<br><small class="mut">${esc(oDay(x.o))}</small>`,esc(x.o.fabric||"—"),x.q,money(x.t),money(x.fab),money(x.lab),money(x.em),money(x.fee),money(x.cost),`<b class="${x.p<0?"outc":"in"}">${money(x.p)}</b> <small>${Math.round(x.m)}%</small>`,btn(x)];
  const foot=mode==="b"?["المجموع ("+L.length+" طلب)","",L.reduce((a,x)=>a+(x.en||x.q),0),tot("t"),tot("fix"),tot("em"),tot("bm"),""]:["المجموع ("+L.length+" طلب)","",L.reduce((a,x)=>a+x.q,0),tot("t"),tot("fab"),tot("lab"),tot("em"),tot("fee"),tot("cost"),tot("p"),""];
  box.dataset.k=k;
  box.innerHTML=`<div style="margin-top:12px;border-top:1px solid var(--line);padding-top:10px"><div class="row" style="justify-content:space-between"><b>${h}</b><button class="sm" type="button" data-pkx="1">✕ إغلاق</button></div>
  ${L.length?`<div style="overflow-x:auto"><table style="margin-top:8px;min-width:${mode==="b"?620:860}px"><thead><tr>${head.map((x,i)=>`<th${i>1?' class="n"':''}>${x}</th>`).join("")}</tr></thead><tbody>${L.map(x=>`<tr>${row(x).map((c,i)=>`<td${i>1?' class="n"':''}>${c}</td>`).join("")}</tr>`).join("")}<tr>${foot.map((c,i)=>`<td${i>1?' class="n"':''}><b>${c}</b></td>`).join("")}</tr></tbody></table></div>`:'<p class="mut">ما فيه طلبات.</p>'}</div>`;
  box.scrollIntoView({behavior:"smooth",block:"nearest"})}
document.addEventListener("click",async e=>{const t=e.target.closest("#accRoot [data-pk],#accRoot [data-po],#accRoot [data-pp],#accRoot [data-pkx]");if(!t)return;e.stopPropagation();
  if(t.dataset.pkx){const b=t.closest(".pkOut");b.innerHTML="";b.dataset.k="";return}
  if(t.dataset.pk)return pkShow(t.dataset.pk);
  const id=t.dataset.po||t.dataset.pp,o=A.orders.find(x=>x.id===id);if(!o)return;
  if(t.dataset.pp)return ST().x.printOrder(o,"inv");
  ST().x.openOrder(id)},true);
/* ===== مراجعة التطريز: طلبات فيها «تطريز» بدون نوع، أو كلمة تطريز مكتوبة بدل ما تنختار ===== */
function embIssues(){const R=[];for(const o of A.orders){const its=o.items||[],why=[];
  its.forEach((x,i)=>{const op=x.opts||{},tag=its.length>1?" (ثوب "+(i+1)+")":"";
    if(op["التطريز"]==="تطريز"&&!(parseInt(op["نوع التطريز"])>=1))why.push("اختار «تطريز» بدون نوع"+tag);
    for(const [f,l] of [["fabric","القماش"],["kind","النوع"],["note","ملاحظة الثوب"]])if(/تطريز|تطرير/.test(String(x[f]||""))&&!(op["التطريز"]==="تطريز"&&parseInt(op["نوع التطريز"])>=1))why.push("مكتوب «"+String(x[f]).slice(0,30)+"» في "+l+tag)});
  if(!its.length&&/تطريز/.test([o.fabric,o.item,o.pnote].join(" ")))why.push("مكتوب تطريز في الطلب بدون اختيار");
  if(why.length)R.push({o,why})}return R.sort((a,b)=>oDay(b.o).localeCompare(oDay(a.o)))}
function embCheckCard(){const L=embIssues();
  return `<div class="card" id="accEmbChk"><h2>🧵 مراجعة التطريز ${L.length?`<span class="outc" style="font-size:15px">(${L.length} طلب يحتاج تصليح)</span>`:""}</h2>
  ${L.length?`<p class="mut" style="margin:0 0 8px;font-size:13px">هذي الطلبات ما تنحسب تكلفة تطريزها لأن نوعه مو مختار. افتح الطلب واختر من «التطريز ← تطريز ← نوع التطريز» (1–9)، واكتب القماش الصح في خانة القماش، واحفظ.</p>
  <div style="overflow-x:auto"><table><thead><tr><th>الطلب</th><th>التاريخ</th><th>المشكلة</th><th></th></tr></thead><tbody>${L.map(x=>`<tr><td>#${esc(x.o.id)} · ${esc(x.o.name)}</td><td>${esc(oDay(x.o))}</td><td>${x.why.map(esc).join("<br>")}</td><td><button class="sm" type="button" data-po="${esc(x.o.id)}">فتح</button></td></tr>`).join("")}</tbody></table></div>`:'<p class="mut" style="margin:0">✓ كل طلبات التطريز محدد نوعها.</p>'}</div>`}
const billT=o=>Math.max(0,(o.sub!=null?o.sub:(o.qty||1)*(o.unit||0))-(o.disc||0)+(o.ship||0));
const pct=(a,b)=>b?Math.round((a-b)/b*100):null;
/* ===== ضريبة القيمة المضافة: دخل آخر ١٢ شهر (التطبيق + مبيعات ما قبل التطبيق) ===== */
const VAT=375000;
const last12=()=>{const L=[],mk=today().slice(0,7);let y=+mk.slice(0,4),m=+mk.slice(5);for(let i=0;i<12;i++){L.unshift(y+"-"+String(m).padStart(2,"0"));if(--m<1){m=12;y--}}return L};
const priorSum=()=>{const w=last12();return Object.entries(A.prior||{}).filter(([k])=>w.includes(k)).reduce((a,[,v])=>a+v,0)};
function vatCard(){const y=A.yIn||0,p=Math.min(100,y/VAT*100),w=(()=>{const L=[],mk=today().slice(0,7);let y=+mk.slice(0,4),m=+mk.slice(5);for(let i=0;i<12;i++){if(--m<1){m=12;y--}L.unshift(y+"-"+String(m).padStart(2,"0"))}return L})(),P=A.prior||{};
  return `<div class="card" id="accVat"><h2>🧾 ضريبة القيمة المضافة</h2><p style="margin:0 0 6px">دخل آخر ١٢ شهر <b>${money(y)}</b> من حد التسجيل الإلزامي <b>${money(VAT)}</b></p>
  <span style="display:block;height:10px;border-radius:9px;background:#2e2b26;overflow:hidden"><i style="display:block;height:100%;width:${p}%;background:${y>=VAT?"#8e2f25":y>=300000?"#b8862f":"#2f6b4f"}"></i></span>
  <p class="mut" style="font-size:13px;margin:6px 0 0">${y>=VAT?"تجاوزت الحد: لازم تسجّل خلال ٣٠ يوم. راجع محاسب.":"لو تجاوزت الحد لازم تسجّل خلال ٣٠ يوم."} الرقم يشمل التطبيق + «مبيعات قبل التطبيق» (${money(priorSum())}).</p>
  <details style="margin-top:8px"><summary>مبيعات قبل التطبيق (من ملفات Excel)</summary><p class="mut" style="font-size:13px">اكتب مجموع مبيعات كل شهر قبل ما تبدأ تسجّل في التطبيق. الأشهر اللي سجّلتها في التطبيق اتركها فاضية عشان ما تنحسب مرتين.</p>
  <div class="f">${w.map(k=>`<label>${MN[+k.slice(5)-1]} ${k.slice(0,4)}<input class="prM" data-m="${k}" inputmode="decimal" dir="ltr" value="${P[k]||""}"></label>`).join("")}</div>
  <button class="sm g" type="button" data-ac="priorSave" style="margin-top:8px">حفظ</button><span class="msg" id="prMsg"></span></details></div>`}
/* ===== مركز التنبيهات ===== */
/* صندوق الإيجار: القسط الشهري يُحسب مصروف إيجار، ودفع الإيجار السنوي من الصندوق ما يُحسب مرة ثانية */
const DRAW="مسحوبات المالك",RESV="تحويل للاحتياطي",RENTF="صندوق الإيجار",RENTP="إيجار من الصندوق",isOwn=e=>e.cat===DRAW||e.cat===RESV||e.cat===RENTP;
const EVERY=[["monthly","شهري",12],["2m","كل شهرين",6],["3m","ربع سنوي",4],["6m","نصف سنوي",2],["yearly","سنوي",1],["custom","أشهر محددة",0]];
const MN=["يناير","فبراير","مارس","أبريل","مايو","يونيو","يوليو","أغسطس","سبتمبر","أكتوبر","نوفمبر","ديسمبر"];
const bMonths=b=>b.months&&b.months.length?b.months:(b.month?[b.month]:[]);
const evCount=(ev,b)=>ev==="custom"?Math.max(1,Math.min(12,parseInt(b&&b.count)||bMonths(b||{}).length||1)):(EVERY.find(x=>x[0]===ev)||EVERY[0])[2];
const evLabel=b=>b.every==="monthly"?"شهري":(EVERY.find(x=>x[0]===b.every)||[0,"سنوي"])[1]+": "+bMonths(b).map(m=>MN[m-1]).join("، ");
function billDue(b,mk){if(b.every!=="monthly"&&!bMonths(b).includes(Number(mk.slice(5))))return null;const last=Number(monthEnd(mk+"-01").slice(8));return mk+"-"+String(Math.min(b.day,last)).padStart(2,"0")}
function alerts(){const L=[],T=today(),mk=T.slice(0,7),inMonth=A.day.slice(0,7)===mk;const add=(lvl,txt,act)=>L.push({lvl,txt,act});
  if(inMonth&&A.plan){for(const b of A.plan.bills){const due=billDue(b,mk);if(!due||A.paid.some(p=>p.id===b.id))continue;const d=Math.round((new Date(due+"T12:00:00Z")-new Date(T+"T12:00:00Z"))/864e5);
    if(d<0)add(3,`فاتورة «${b.name}» متأخرة ${-d} يوم (${money(b.amount)})`,"bills");else if(d<=3)add(2,`فاتورة «${b.name}» تستحق ${d?"بعد "+d+" يوم":"اليوم"} (${money(b.amount)})`,"bills")}}
  const yd=addDays(T,-1);if(A.month.some(e=>e.date===yd&&e.method==="نقد")&&!A.closes.some(c=>c.date===yd))add(2,"ما قفّلت صندوق أمس","close");
  const lc=A.closes.slice().sort((a,b)=>b.date.localeCompare(a.date))[0];if(lc&&lc.diff<0&&lc.date>=addDays(T,-7))add(3,`عجز ${money(-lc.diff)} في صندوق ${dayName(lc.date)} ${lc.date.slice(5)}`,"close");
  const rdy=A.orders.filter(o=>o.stage>=5&&!o.delivered&&Date.now()-(o.done||o.updated||o.created)>3*864e5);if(rdy.length)add(2,`${rdy.length} ثوب جاهز وما استلمه صاحبه من أكثر من ٣ أيام`,"orders");
  const late=A.orders.filter(o=>o.due&&o.due<T&&o.stage<5);if(late.length)add(3,`${late.length} طلب فات موعد تسليمه`,"orders");
  const owed=A.orders.reduce((a,o)=>{const t=billT(o),p=(o.pays||[]).reduce((x,y)=>x+y.amount,0);return a+(o.stage>=5&&t>p?t-p:0)},0);if(owed>0)add(1,`${money(owed)} ريال باقية عند عملاء ثيابهم جاهزة`,"recv");
  const low=(A.inv||[]).filter(i=>i.meters<=i.min);if(low.length)add(2,`${low.length} قماش تحت حد التنبيه: ${low.slice(0,3).map(i=>i.name).join("، ")}`,"inv");
  if(inMonth){const sp={};A.month.filter(e=>e.type==="out").forEach(e=>sp[e.cat]=(sp[e.cat]||0)+e.amount);
    for(const[c,b]of Object.entries(A.plan&&A.plan.budgets||{})){const v=sp[c]||0;if(v>b)add(3,`«${c}» تجاوز الميزانية: ${money(v)} من ${money(b)}`,"budget");else if(v>=b*.8)add(2,`«${c}» وصل ${Math.round(v/b*100)}٪ من ميزانيته`,"budget")}
    const tg=A.targets[mk],dn=Number(T.slice(8)),dl=Number(monthEnd(T).slice(8));if(tg&&dn>=7){const inc=A.month.filter(e=>e.type==="in").reduce((a,e)=>a+e.amount,0),proj=inc/dn*dl;if(proj<tg*.95)add(2,`بهالوتيرة بتوصل تقريباً ${money(proj)} من هدف ${money(tg)}`,"target")}
    const draw=A.month.filter(e=>e.cat===DRAW).reduce((a,e)=>a+e.amount,0),m=sums(A.month),op=m.n+A.month.filter(isOwn).reduce((a,e)=>a+e.amount,0);if(draw&&draw>op)add(3,`مسحوباتك (${money(draw)}) أكثر من ربح الشهر (${money(op)})`,"draw");
    const sal=((A.plan&&A.plan.bills)||[]).filter(b=>b.cat===DRAW).reduce((a,b)=>a+b.amount,0);if(sal&&draw>sal)add(3,`سحبت ${money(draw)} هالشهر، وراتبك الثابت ${money(sal)}`,"draw");
    const gap=[];for(let d=monthStart(T);d<T;d=addDays(d,1))if(!A.month.some(e=>e.date===d&&e.type==="in"))gap.push(d);
    if(gap.length>=2)add(3,`${gap.length} يوم هالشهر ما فيها دخل مسجّل (أولها ${gap[0].slice(5)}). أكملها من كشف مدى والبنك`,"gap:"+gap[0]);
    const un=A.month.filter(e=>NEEDNOTE.includes(e.cat)&&!(e.note||"").trim()).length;if(un)add(2,`${un} قيد بدون وصف (رواتب أو سلف أو متنوعة). اكتب لمن أو لأي شيء`,"")}
  if(A.emp&&A.plan&&Number(T.slice(8))>=A.plan.payday){const it=A.emp.items||[];const left=(A.emp.emps||[]).filter(e=>e.active!==false).filter(e=>{const x=it.filter(i=>i.emp===e.id),s=t=>x.filter(i=>i.type===t).reduce((a,i)=>a+i.amount,0);return e.salary+s("bonus")-s("ded")-s("adv")-s("paid")>0});if(left.length)add(2,`رواتب ${left.length} موظف ما انصرفت للحين (يوم الرواتب ${A.plan.payday})`,"emp")}
  let lb=0;try{lb=Number(localStorage.getItem("elg_last_backup"))||0}catch(e){}if(Date.now()-lb>7*864e5)add(1,lb?"آخر نسخة احتياطية من "+Math.floor((Date.now()-lb)/864e5)+" يوم":"ما نزّلت نسخة احتياطية للحين","backup");
  if(A.yIn>=300000)add(A.yIn>=375000?3:2,`دخلك آخر ١٢ شهر ${money(A.yIn)}: حد التسجيل الإلزامي في ضريبة القيمة المضافة ٣٧٥,٠٠٠`,"vat");
  const wk=A.orders.filter(o=>billT(o)>0&&Date.now()-o.created<7*864e5).map(o=>({o,...oProfit(o)})).filter(x=>x.m<((A.costs||{}).margin||40)-10);if(wk.length)add(1,`${wk.length} طلب هالأسبوع ربحه أقل من هدفك بكثير`,"profit");
  try{if(window.PLAN_ALERTS)PLAN_ALERTS().forEach(x=>add(x.lvl,x.txt,"plan"))}catch(e){}
  return L.sort((a,b)=>b.lvl-a.lvl)}
const GO={bills:"accBills",close:"accClose",budget:"accBud",target:"accTarget",recv:"accRecv",profit:"accProfit"};
function alertCard(L){const tab=document.querySelector('.tab[data-v="acc"]');if(tab){const n=L.filter(x=>x.lvl>=2).length;tab.textContent="الحسابات"+(n?" ("+n+"⚠️)":"")}
  return `<div class="card" id="accAlerts" style="border-color:${L.some(x=>x.lvl===3)?"#8e2f25":"var(--line)"}"><h2>🔔 التنبيهات</h2>${L.length?L.map(x=>`<div class="ent" style="grid-template-columns:auto 1fr auto"><span>${x.lvl===3?"🔴":x.lvl===2?"🟠":"🔵"}</span><span>${esc(x.txt)}</span>${GO[x.act]||["orders","inv","emp","backup","plan"].includes(x.act)||String(x.act).startsWith("gap:")?`<button class="sm" type="button" data-go2="${x.act}" style="min-height:32px">افتح</button>`:"<span></span>"}</div>`).join(""):'<p class="mut" style="margin:0">✅ كل شي تمام. ما فيه شي يحتاج انتباهك.</p>'}</div>`}
function billsCard(){const mk=A.day.slice(0,7),P=A.plan||{bills:[]},T=today(),rows=P.bills.map(b=>({b,due:billDue(b,mk),paid:A.paid.find(p=>p.id===b.id)})).filter(x=>x.due).sort((a,b)=>a.due.localeCompare(b.due));
  const tot=rows.reduce((a,x)=>a+x.b.amount,0),pd=rows.filter(x=>x.paid).reduce((a,x)=>a+x.paid.amount,0);
  return `<div class="card" id="accBills"><h2>📅 الفواتير الثابتة · ${mk}</h2>${rows.length?`<p class="mut" style="margin:0 0 6px">انصرف ${money(pd)} من ${money(tot)}</p>`+rows.map(({b,due,paid})=>{const d=Math.round((new Date(due+"T12:00:00Z")-new Date(T+"T12:00:00Z"))/864e5);
    return `<div class="ent" style="grid-template-columns:1fr auto"><span><b>${esc(b.name)}</b> <span class="mut">· ${esc(b.cat)} · يوم ${b.day}${b.every!=="monthly"?" · "+esc(evLabel(b)):""}</span><br><span class="${paid?"in":d<0?"outc":"mut"}" style="font-size:13px">${paid?"مدفوع ✓ "+money(paid.amount):d<0?"متأخر "+(-d)+" يوم":d===0?"يستحق اليوم":"باقي "+d+" يوم"}</span></span>
    <span class="amt">${money(b.amount)}<br>${paid?`<button class="sm" type="button" data-bu="${b.id}" style="min-height:30px">تراجع</button>`:`<button class="sm g" type="button" data-bp="${b.id}" style="min-height:30px">دفعت</button>`}</span></div>`}).join(""):'<p class="mut">أضف الإيجار والكهرباء والاشتراكات، والنظام ينبهك قبل كل موعد بـ٣ أيام.</p>'}
  <details style="margin-top:10px"><summary style="cursor:pointer;font-weight:700">✏️ إدارة الفواتير الثابتة</summary><div id="billEd" style="display:grid;gap:8px;margin-top:8px">${(P.bills.length?P.bills:[]).map(billRow).join("")}</div>
  <div class="row" style="margin-top:8px;flex-wrap:wrap"><button class="sm" type="button" data-ac="billAdd">+ فاتورة</button><button class="sm" type="button" data-ac="billPreset">⚡ أضف اشتراكات المشروع</button><label class="row" style="gap:6px">يوم الرواتب<input id="payday" inputmode="numeric" dir="ltr" value="${(A.plan||{}).payday||27}" style="width:70px"></label><button class="sm g" type="button" data-ac="planSave">حفظ</button><span class="msg" id="planMsg"></span></div></details></div>`}
function billRow(b){b=b||{id:"",name:"",cat:"مصاريف متنوعة",amount:"",day:1,every:"monthly",month:1,method:"تحويل بنكي"};
  return `<div class="br" data-id="${esc(b.id)}" style="display:grid;grid-template-columns:1.1fr .8fr 1.4fr;gap:6px;align-items:center;border:1px solid var(--line);border-radius:12px;padding:8px"><input class="bn" placeholder="اسم الفاتورة (مثال: إيجار المحل)" value="${esc(b.name)}" style="grid-row:1;grid-column:1/3"><select class="bc" style="grid-row:2;grid-column:1/4">${CATS.out.map(c=>`<option ${c===b.cat?"selected":""}>${esc(c)}</option>`).join("")}</select><input class="ba" style="grid-row:3;grid-column:1" inputmode="decimal" dir="ltr" placeholder="المبلغ" value="${b.amount||""}"><label style="grid-row:3;grid-column:2;font-size:13px;display:flex;align-items:center;gap:4px">يوم<input class="bd" inputmode="numeric" dir="ltr" value="${b.day}"></label><select class="be" style="grid-row:3;grid-column:3">${EVERY.map(([v,l])=>`<option value="${v}" ${b.every===v?"selected":""}>${l}</option>`).join("")}</select><button class="sm r" type="button" data-ac="billDel" style="grid-row:1;grid-column:3;min-height:40px">حذف</button>${b.every!=="monthly"?monthPick(b):""}</div>`}
function monthPick(b){const ms=bMonths(b),n=evCount(b.every,b);
  return `<div style="grid-row:4;grid-column:1/-1">${b.every==="custom"?`<label style="font-size:13px;display:flex;align-items:center;gap:6px;margin-bottom:6px">عدد الدفعات في السنة<input class="bcnt" inputmode="numeric" dir="ltr" value="${n}" style="width:64px"></label>`:""}
  <div class="mut" style="font-size:13px;margin-bottom:4px">اختر ${n===1?"شهر الاستحقاق":"أشهر الاستحقاق ("+n+")"}: <b class="bmc">${ms.length}/${n}</b>${b.every!=="custom"&&n>1?" · اختر أول شهر ويتعبى الباقي لحاله":""}</div>
  <div class="chs">${MN.map((m,i)=>`<button type="button" class="ch ${ms.includes(i+1)?"on":""}" data-mo="${i+1}" style="min-height:34px;padding:0 10px;font-size:13px">${m}</button>`).join("")}</div><input type="hidden" class="bms" value="${ms.join(",")}"></div>`}
function rowData(r){return{id:r.dataset.id,name:r.querySelector(".bn").value,cat:r.querySelector(".bc").value,amount:Number(r.querySelector(".ba").value)||0,day:r.querySelector(".bd").value,every:r.querySelector(".be").value,
  months:r.querySelector(".bms")?r.querySelector(".bms").value.split(",").filter(Boolean).map(Number):[],count:r.querySelector(".bcnt")?r.querySelector(".bcnt").value:undefined}}
function rerow(r){if(!r||!r.isConnected||!r.parentNode)return;const d=rowData(r),n=evCount(d.every,d);if(d.every!=="monthly"&&d.months.length>n)d.months=d.months.slice(0,n);try{r.outerHTML=billRow(d)}catch(e){}}
function budgetCard(){const mk=A.day.slice(0,7),B=(A.plan||{}).budgets||{},sp={};A.month.filter(e=>e.type==="out").forEach(e=>sp[e.cat]=(sp[e.cat]||0)+e.amount);
  const cats=CATS.out.filter(c=>c!=="أخرى");
  return `<div class="card" id="accBud"><h2>💼 الميزانيات · ${mk}</h2>${Object.keys(B).length?Object.entries(B).map(([c,b])=>{const v=sp[c]||0,p=v/b*100;return `<div style="padding:6px 0"><div class="row" style="justify-content:space-between"><span>${esc(c)}</span><span class="mut" style="font-variant-numeric:tabular-nums">${money(v)} / ${money(b)}</span></div><div style="height:9px;border-radius:9px;background:#2e2b26;overflow:hidden;margin-top:4px"><i style="display:block;height:100%;width:${Math.min(100,p)}%;background:${p>100?"#8e2f25":p>=80?"#c08a3e":"#2f6b4f"}"></i></div></div>`}).join(""):'<p class="mut">حدد سقف شهري لكل مصروف، والنظام ينبهك عند ٨٠٪ وعند التجاوز.</p>'}
  <details style="margin-top:10px"><summary style="cursor:pointer;font-weight:700">✏️ عدّل الميزانيات</summary><div class="f" style="margin-top:8px">${cats.map(c=>`<label>${esc(c)}<input class="bgt" data-c="${esc(c)}" inputmode="decimal" dir="ltr" value="${B[c]||""}" placeholder="بدون"></label>`).join("")}</div><button class="sm g" type="button" data-ac="planSave" style="margin-top:8px">حفظ الميزانيات</button></details></div>`}
function readPlan(){const bills=[...document.querySelectorAll("#billEd .br")].map(rowData);
  const budgets={};document.querySelectorAll(".bgt").forEach(i=>{const v=Number(String(i.value).replace(/[^\d.]/g,""));if(v)budgets[i.dataset.c]=v});return{bills,budgets,payday:$("payday")?$("payday").value:(A.plan||{}).payday}}
function closeCard(dayL){const cash=dayL.filter(e=>e.method==="نقد"),ci=cash.filter(e=>e.type==="in").reduce((a,e)=>a+e.amount,0),co=cash.filter(e=>e.type==="out").reduce((a,e)=>a+e.amount,0);
  const cl=A.closes.find(c=>c.date===A.day),prevC=A.closes.filter(c=>c.date<A.day).sort((a,b)=>b.date.localeCompare(a.date))[0];
  const opening=cl?cl.opening:(prevC?prevC.counted:0),exp=Math.round((opening+ci-co)*100)/100;
  return `<div class="card" id="accClose"><h2>🔒 تقفيل الصندوق · ${dayName(A.day)}</h2>
  <div class="kpis"><div class="kpi"><small>رصيد أول اليوم</small><input id="clOpen" inputmode="decimal" dir="ltr" value="${opening}" style="min-height:40px;font-weight:700"></div><div class="kpi"><small>كاش اليوم</small><b class="in" style="display:block">+${money(ci)}</b><b class="outc" style="display:block">−${money(co)}</b></div><div class="kpi"><small>المفروض في الدرج</small><b id="clExp">${money(exp)}</b></div></div>
  ${cl?`<p style="margin:10px 0 0">انقفل: عدّيت <b>${money(cl.counted)}</b> · الفرق <b class="${cl.diff<0?"outc":cl.diff>0?"in":""}">${cl.diff>0?"+":""}${money(cl.diff)}</b>${cl.diff?(cl.diff<0?" (عجز)":" (زيادة)"):" ✓ مطابق"}${cl.note?' · <span class="mut">'+esc(cl.note)+'</span>':""}</p>`:""}
  <div class="row" style="margin-top:10px;flex-wrap:wrap"><input id="clCount" inputmode="decimal" dir="ltr" placeholder="الكاش اللي عدّيته" style="flex:1;min-width:130px" value="${cl?cl.counted:""}"><input id="clNote" placeholder="ملاحظة" style="flex:1;min-width:120px" value="${cl?esc(cl.note||""):""}"><button class="sm g" type="button" data-ac="close">${cl?"تحديث التقفيل":"قفّل اليوم"}</button></div>
  <div class="msg" id="clMsg"></div><p class="mut" style="font-size:13px;margin:6px 0 0">يحسب بس القيود اللي طريقتها «نقد». رصيد أول اليوم = اللي عدّيته في آخر تقفيل.</p></div>`}
function targetCard(m){const mk=A.day.slice(0,7),t=A.targets[mk]||0,end=monthEnd(A.day),isCur=mk===today().slice(0,7);
  const daysLeft=isCur?Math.max(1,Number(end.slice(8))-Number(today().slice(8))+1):0,p=t?Math.min(100,m.i/t*100):0,need=t?Math.max(0,t-m.i):0;
  return `<div class="card" id="accTarget"><h2>🎯 هدف الشهر</h2>${t?`<div style="display:flex;justify-content:space-between;font-variant-numeric:tabular-nums"><b class="in">${money(m.i)}</b><span class="mut">من ${money(t)}</span></div>
  <div style="height:14px;border-radius:9px;background:#2e2b26;overflow:hidden;margin:8px 0"><i style="display:block;height:100%;width:${p}%;background:linear-gradient(90deg,#b0915a,#e6c98a)"></i></div>
  <p style="margin:0">${p>=100?"🏆 حققت الهدف! ":"أنجزت <b>"+Math.round(p)+"%</b>"}${need&&isCur?" · باقي <b>"+money(need)+"</b> يعني تقريباً <b>"+money(need/daysLeft)+"</b> يومياً لين آخر الشهر":""}</p>`:'<p class="mut" style="margin:0 0 8px">حدد هدف دخل الشهر، ويوريك كل يوم وين وصلت وكم تحتاج يومياً.</p>'}
  <div class="row" style="margin-top:10px"><input id="tgAmt" inputmode="decimal" dir="ltr" placeholder="الهدف بالريال" value="${t||""}" style="flex:1"><button class="sm g" type="button" data-ac="target">حفظ الهدف</button></div></div>`}
function reportCard(m){const mk=A.day.slice(0,7),ords=A.orders.filter(o=>oDay(o).slice(0,7)===mk);
  const vals=ords.map(billT).filter(v=>v>0),avg=vals.length?vals.reduce((a,b)=>a+b,0)/vals.length:0,pcs=ords.reduce((a,o)=>a+(o.qty||1),0);
  const fab={};ords.forEach(o=>{if(o.fabric)fab[o.fabric]=(fab[o.fabric]||0)+(o.qty||1)});const topF=Object.entries(fab).sort((a,b)=>b[1]-a[1]).slice(0,3);
  const wd={};A.month.filter(e=>e.type==="in").forEach(e=>{const k=dayName(e.date);wd[k]=(wd[k]||0)+e.amount});const bestD=Object.entries(wd).sort((a,b)=>b[1]-a[1])[0];
  const pv=sums(A.prev),ci=pct(m.i,pv.i),cn=pct(m.n,pv.n),marg=m.i?Math.round(m.n/m.i*100):0;
  const done=A.orders.filter(o=>o.done&&o.created&&new Date(o.done).toLocaleDateString("en-CA",{timeZone:"Asia/Riyadh"}).slice(0,7)===mk),lead=done.length?Math.round(done.reduce((a,o)=>a+(o.done-o.created),0)/done.length/864e5*10)/10:null;
  const ch=v=>v===null?"":` <span class="${v<0?"outc":"in"}" style="font-size:13px">${v>0?"▲":"▼"}${Math.abs(v)}% عن الشهر اللي قبل</span>`;
  return `<div class="card"><h2>📊 تقرير الشهر</h2><div style="display:grid;gap:8px">
  <div>الدخل <b>${money(m.i)}</b>${ch(ci)}</div><div>الصافي <b>${money(m.n)}</b>${ch(cn)} · هامش الربح <b>${marg}%</b></div>
  ${(()=>{const dr=A.month.filter(e=>e.cat===DRAW).reduce((a,e)=>a+e.amount,0),rs=A.month.filter(e=>e.cat===RESV).reduce((a,e)=>a+e.amount,0),rf=A.month.filter(e=>e.cat===RENTF).reduce((a,e)=>a+e.amount,0),op=m.n+A.month.filter(isOwn).reduce((a,e)=>a+e.amount,0),sug=Math.max(0,op*.1);
    return `<div>ربح المحل التشغيلي <b>${money(op)}</b>${dr?` · مسحوباتك <b>${money(dr)}</b>`:""}</div><div>الاحتياطي: حوّلت <b>${money(rs)}</b> من المقترح <b>${money(sug)}</b> (١٠٪)${rs>=sug&&sug?" ✓":""}</div><div>صندوق الإيجار: حوّلت <b>${money(rf)}</b> هالشهر${rf?" ✓":" · المقترح ٣,٩٥٨"}</div>`})()}
  ${(()=>{const L={loyal6:"خصم الثوب السادس",free11:"ثياب مجانية (الثوب ١١)",ref:"خصومات الأصدقاء المدعوين",offer:"العروض",other:"خصومات خاصة"},d={};let sh=0,shn=0;ords.forEach(o=>{if(o.disc){const k=o.discWhy||"other";d[k]=(d[k]||0)+o.disc}if(o.ship){sh+=o.ship;shn++}});
    const tot=Object.values(d).reduce((a,b)=>a+b,0);return (tot||sh)?`<div style="border-top:1px solid var(--line);padding-top:8px;margin-top:4px"><b>🎁 تكلفة برامج الولاء والدعوة والعروض: ${money(tot)}</b>${tot&&m.i?` <span class="mut">(${Math.round(tot/m.i*100)}٪ من الدخل)</span>`:""}${Object.entries(d).map(([k,v])=>`<div class="mut" style="font-size:14px">${L[k]}: ${money(v)}</div>`).join("")}${sh?`<div class="mut" style="font-size:14px">🚚 رسوم توصيل محصّلة: ${money(sh)} (${shn} طلب)</div>`:""}</div>`:""})()}
  <div>الطلبات الجديدة <b>${ords.length}</b> · الثياب <b>${pcs}</b> · متوسط قيمة الطلب <b>${money(avg)}</b></div>
  ${lead!==null?`<div>متوسط مدة التفصيل <b>${lead}</b> يوم (من الاستلام لين جاهز)</div>`:""}
  ${topF.length?`<div>أكثر الأقمشة طلباً: ${topF.map(([f,n])=>"<b>"+esc(f)+"</b> ("+n+")").join("، ")}</div>`:""}
  ${(()=>{const S={};ords.forEach(o=>{const k=o.src||"غير محدد";S[k]=S[k]||{n:0,v:0};S[k].n++;S[k].v+=billT(o)});const R=Object.entries(S).sort((a,b)=>b[1].v-a[1].v);
    return R.length?`<div style="border-top:1px solid var(--line);padding-top:8px;margin-top:4px"><b>📣 من أين جانا العملاء</b>${R.map(([k,x])=>`<div class="mut" style="font-size:14px">${esc(k)}: ${x.n} طلب · ${money(x.v)}</div>`).join("")}${(()=>{const T={};ords.forEach(o=>{if(o.src==="أخرى"&&o.srcOther){const t=o.srcOther.trim();T[t]=(T[t]||0)+1}});const L=Object.entries(T).sort((a,b)=>b[1]-a[1]);return L.length?`<div class="mut" style="font-size:13px;margin-top:4px;padding-inline-start:10px">«أخرى» بالتفصيل: ${L.map(([t,n])=>esc(t)+(n>1?" ("+n+")":"")).join("، ")}</div>`:""})()}</div>`:""})()}
  ${bestD?`<div>أقوى يوم في الأسبوع: <b>${bestD[0]}</b> (${money(bestD[1])})</div>`:""}</div></div>`}
async function load(){if(ST().role()!=="owner"){$("accRoot").innerHTML='<p class="mut">الحسابات للمدير فقط.</p>';return}
  $("accRoot").innerHTML=css+'<p class="mut">لحظة…</p>';try{await loadMonth();draw()}catch(e){$("accRoot").innerHTML=css+'<p class="msg bad">'+esc(e.message)+'</p>'}}

function draw(){const dayL=A.month.filter(e=>e.date===A.day),d=sums(dayL),m=sums(A.month);
  const byDay={};for(const e of A.month){(byDay[e.date]=byDay[e.date]||[]).push(e)}
  const days=Object.keys(byDay).sort().reverse();
  const catT={};for(const e of A.month){const k=e.type+"|"+e.cat;catT[k]=(catT[k]||0)+e.amount}
  const catRows=Object.entries(catT).sort((a,b)=>b[1]-a[1]);const mx=Math.max(1,...catRows.map(r=>r[1]));
  const ed=A.edit;
  $("accRoot").innerHTML=css+alertCard(alerts())+`
  <div class="card"><div class="row" style="flex-wrap:wrap">
    <button class="sm" type="button" data-ac="prev" aria-label="اليوم السابق">→</button>
    <input type="date" id="accDay" value="${A.day}" dir="ltr" style="width:auto;flex:1;min-width:0">
    <button class="sm" type="button" data-ac="next" aria-label="اليوم التالي">←</button>
    <button class="sm g" type="button" data-ac="today">اليوم</button></div>
    <div class="mut" style="margin-top:6px">${dayName(A.day)} ${A.day}</div></div>

  <div class="kpis"><div class="kpi"><small>دخل اليوم</small><b class="in">${money(d.i)}</b></div><div class="kpi"><small>مصروف اليوم</small><b class="outc">${money(d.o)}</b></div><div class="kpi"><small>صافي اليوم</small><b class="${d.n<0?"outc":""}">${money(d.n)}</b></div></div>
  <div class="kpis"><div class="kpi"><small>دخل الشهر</small><b class="in">${money(m.i)}</b></div><div class="kpi"><small>مصروف الشهر</small><b class="outc">${money(m.o)}</b></div><div class="kpi"><small>صافي الشهر</small><b class="${m.n<0?"outc":""}">${money(m.n)}</b></div></div>
  ${targetCard(m)}
  ${billsCard()}
  ${budgetCard()}

  <form class="card" id="accF" style="display:grid;gap:10px">
    <h2>${ed?"تعديل قيد":"قيد جديد"} <span class="mut" style="font-size:14px">· ${A.day}</span></h2>
    <div class="seg"><button type="button" class="in ${A.type==="in"?"on":""}" data-ty="in">دخل +</button><button type="button" class="out ${A.type==="out"?"on":""}" data-ty="out">مصروف −</button></div>
    <label>📅 تاريخ القيد <span class="mut" style="font-size:12px">(يدخل في الربح بهالتاريخ)</span><input type="date" id="accDate" dir="ltr" value="${kept.date||(ed?ed.date:A.day)}" max="${new Date().toLocaleDateString("en-CA",{timeZone:"Asia/Riyadh"})}"></label>
    <label>المبلغ (ريال)<input class="amtin" id="accAmt" inputmode="decimal" dir="ltr" placeholder="0.00" value="${ed?ed.amount:""}" required></label>
    <div><div class="mut" style="margin-bottom:6px">التصنيف</div><div class="chs">${CATS[A.type].map(c=>`<button type="button" class="ch ${A.cat===c?"on":""}" data-cat="${esc(c)}">${esc(c)}</button>`).join("")}</div>${A.cat==="أخرى"?`<input id="accCatX" maxlength="40" placeholder="اكتب التصنيف" value="${esc(A.catX)}" style="margin-top:8px">`:""}</div>
    <div><div class="mut" style="margin-bottom:6px">طريقة الدفع</div><div class="chs">${METHODS.map(c=>`<button type="button" class="ch ${A.method===c?"on":""}" data-me="${esc(c)}">${esc(c)}</button>`).join("")}</div>${A.method==="أخرى"?`<input id="accMethX" maxlength="20" placeholder="اكتب طريقة الدفع" value="${esc(A.methX)}" style="margin-top:8px">`:""}</div>
    <div class="f"><label>رقم الطلب (اختياري)<input id="accOrd" inputmode="numeric" dir="ltr" value="${ed?esc(ed.order||""):""}"></label><label>الوصف<input id="accNote" maxlength="200" value="${ed?esc(ed.note||""):""}" placeholder="${NEEDNOTE.includes(A.cat)?"لازم: لمن أو لأي شيء (مثال: راتب أكرم نوفمبر)":"مثال: فاتورة كهرباء نوفمبر"}"></label></div>
    ${A.type==="out"?`<p class="mut" style="margin:0;font-size:13px">${A.cat==="إيجار"?"💡 لو دفعت الإيجار من صندوق الإيجار اختر «إيجار من الصندوق» عشان ما ينحسب مرتين. ":A.cat===RENTF?"💡 القسط الشهري للإيجار (٣,٩٥٨). حوّله لحساب منفصل وما تلمسه. ":""}🏠 مصاريف البيت والعائلة ما تنسجل هنا. اللي تاخذه لنفسك سجّله مرة وحدة «مسحوبات المالك».</p>`:""}
    <div><div class="mut" style="margin-bottom:6px">🧾 السند</div><div class="seg"><button type="button" class="${A.vch?"":"on"}" data-vc="0">بدون</button><button type="button" class="${A.vch?"on":""}" data-vc="1">${A.type==="in"?"سند قبض":"سند صرف"}${ed&&ed.vno?" رقم "+ed.vno:""}</button></div>
      ${A.vch?`<input id="accParty" maxlength="80" placeholder="${A.type==="in"?"استلمنا من (اسم الشخص)":"صرفنا إلى (اسم الشخص أو الجهة)"}" value="${esc(kept.party!=null?kept.party:(ed?ed.party||"":""))}" style="margin-top:8px"><p class="mut" style="margin:4px 0 0;font-size:13px">يطلع له سند برقم متسلسل، وتلقاه في «التقرير ← 🧾 السندات» وتقدر تطبعه.</p>`:""}</div>
    <div class="row"><button class="btn" type="submit" style="flex:1">${ed?"حفظ التعديل":"سجّل القيد"}</button>${ed?'<button class="sm" type="button" data-ac="cancel">إلغاء</button>':""}</div>
    <div class="msg" id="accMsg" role="status"></div>
  </form>

  <div class="card"><h2>قيود ${dayName(A.day)}</h2>${dayL.length?dayL.slice().reverse().map(entHTML).join(""):'<p class="mut">ما فيه قيود لهذا اليوم.</p>'}</div>

  ${closeCard(dayL)}
  <div class="card"><h2>أيام الشهر</h2>${days.length?`<table><thead><tr><th>اليوم</th><th class="n">دخل</th><th class="n">مصروف</th><th class="n">صافي</th></tr></thead><tbody>${days.map(dd=>{const x=sums(byDay[dd]);const op=A.openDay===dd;return `<tr data-dopen="${dd}" style="cursor:pointer${op?";background:rgba(182,154,102,.12)":""}"><td>${op?"▾":"◂"} ${dayName(dd)} <span class="mut">${dd.slice(8)}</span></td><td class="n in">${money(x.i)}</td><td class="n outc">${money(x.o)}</td><td class="n">${money(x.n)}</td></tr>`+(op?`<tr><td colspan="4" style="padding:4px 0 10px">${byDay[dd].slice().reverse().map(entHTML).join("")}<button class="sm" type="button" data-go="${dd}" style="margin-top:6px">افتح اليوم كامل (تقفيل الصندوق وقيد جديد)</button></td></tr>`:"")}).join("")}</tbody></table>`:'<p class="mut">ما فيه قيود هذا الشهر.</p>'}</div>

  <div class="card"><h2>حسب التصنيف (هذا الشهر)</h2>${catRows.length?catRows.map(([k,v])=>{const[t,c]=k.split("|");return `<div class="bar row" style="padding:4px 0"><span>${esc(c)}</span><span style="display:block;height:10px;border-radius:9px;background:#2e2b26;overflow:hidden"><i style="display:block;height:100%;width:${v/mx*100}%;background:${t==="in"?"#2f6b4f":"#8e2f25"}"></i></span><b class="n" style="text-align:left">${money(v)}</b></div>`}).join(""):'<p class="mut">—</p>'}</div>

  ${(()=>{const R=A.orders.map(o=>{const t=Math.max(0,(o.qty||1)*(o.unit||0)-(o.disc||0)),p=(o.pays||[]).reduce((a,x)=>a+x.amount,0);return{o,left:Math.round((t-p)*100)/100}}).filter(x=>x.left>0).sort((a,b)=>b.left-a.left);
    return `<div class="card" id="accRecv"><h2>مستحقات عند العملاء <span class="mut" style="font-size:15px">· ${money(R.reduce((a,x)=>a+x.left,0))} ريال</span></h2>${R.length?R.slice(0,30).map(x=>`<div class="ent" style="grid-template-columns:1fr auto"><span><b>${esc(x.o.name)}</b> <span class="mut">· طلب ${esc(x.o.id)}${x.o.stage>=5?" · جاهز":""}</span></span><span class="amt outc">${money(x.left)}</span></div>`).join(""):'<p class="mut">ما فيه مبالغ متبقية. كل الطلبات مسددة.</p>'}</div>`})()}
  ${reportCard(m)}
  ${vatCard()}
  ${embCheckCard()}
  ${baseCard()}
  ${profitCard()}
  <div class="card"><h2>ملف Excel</h2><p class="mut" style="margin:0 0 10px">ملف مرتّب فيه: السجل التفصيلي، والملخص اليومي، والشهري، وحسب التصنيف، وطرق الدفع. والمجاميع فيه معادلات تحسب لحالها لو عدّلت.</p>
    <div class="xl"><button class="btn" type="button" data-xl="month">Excel هذا الشهر</button><button class="btn" type="button" data-xl="all" style="background:#2a2622;color:var(--g2)">Excel كل السجل</button></div>
    <div class="row" style="margin-top:10px;flex-wrap:wrap"><input type="date" id="xlFrom" dir="ltr" value="${monthStart(A.day)}" style="width:auto;flex:1;min-width:0"><span class="mut">إلى</span><input type="date" id="xlTo" dir="ltr" value="${A.day}" style="width:auto;flex:1;min-width:0"><button class="sm g" type="button" data-xl="range" style="flex-basis:100%">Excel لهذه الفترة</button></div>
    <div class="msg" id="xlMsg" role="status"></div></div>`;
  bind()}

function bind(){const R=$("accRoot");
  R.onclick=async e=>{const t=e.target.closest("button,tr[data-go],tr[data-dopen]");if(!t)return;
    if(t.dataset.ty){A.type=t.dataset.ty;A.cat=CATS[A.type][0];keep();draw();restore();return}
    if(t.dataset.cat){A.cat=t.dataset.cat;keep();draw();restore();if(A.cat==="أخرى")$("accCatX").focus();return}
    if(t.dataset.me){A.method=t.dataset.me;keep();draw();restore();if(A.method==="أخرى")$("accMethX").focus();return}
    if(t.dataset.ac==="prev")return setDay(addDays(A.day,-1));
    if(t.dataset.ac==="next")return setDay(addDays(A.day,1));
    if(t.dataset.ac==="today")return setDay(today());
    if(t.dataset.ac==="cancel"){A.edit=null;A.vch=false;kept={};draw();return}
    if(t.dataset.vc!=null){keep();A.vch=t.dataset.vc==="1";draw();restore();if(A.vch&&$("accParty"))$("accParty").focus();return}
    if(t.dataset.ac==="close"){const v=$("clCount").value;if(v===""){ST().say("clMsg","اكتب الكاش اللي عدّيته",true);return}
      const dayL=A.month.filter(e=>e.date===A.day&&e.method==="نقد"),op=Number($("clOpen").value)||0,exp=op+dayL.reduce((a,e)=>a+(e.type==="in"?e.amount:-e.amount),0);
      try{const r=await ST().api("close-set",{date:A.day,opening:op,expected:exp,counted:Number(String(v).replace(/[^\d.]/g,"")),note:$("clNote").value});A.closes=A.closes.filter(c=>c.date!==A.day).concat(r.close);draw()}catch(er){ST().say("clMsg",er.message,true)}return}
    if(t.dataset.go2){const g=t.dataset.go2;if(g==="plan"){const tb=document.querySelector('.tab[data-v="rep"]');if(tb){window.REPORT_MODE="fin";tb.click()}return}if(g.startsWith("gap:"))return setDay(g.slice(4));if(GO[g]){$(GO[g]).scrollIntoView({behavior:"smooth"});return}
      if(g==="backup"){document.querySelector('.tab[data-v="orders"]').click();setTimeout(()=>$("setC").scrollIntoView({behavior:"smooth"}),300);return}
      if(g==="draw")return;document.querySelector('.tab[data-v="'+g+'"]').click();return}
    if(t.dataset.mo){const r=t.closest(".br"),d=rowData(r),n=evCount(d.every,d),m=Number(t.dataset.mo);let ms=d.months;
      if(ms.includes(m))ms=ms.filter(x=>x!==m);
      else if(d.every!=="custom"&&n>1&&ms.length===0){const step=12/n;ms=Array.from({length:n},(_,i)=>((m-1+i*step)%12)+1)}
      else if(ms.length>=n){if(n===1)ms=[m];else{alert("اخترت "+n+" أشهر. شيل شهر قبل ما تختار غيره، أو غيّر عدد الدفعات.");return}}
      else ms=ms.concat(m);
      r.querySelector(".bms").value=ms.sort((a,b)=>a-b).join(",");rerow(r);return}
    if(t.dataset.ac==="billPreset"){const have=[...document.querySelectorAll("#billEd .bn")].map(i=>i.value);
      const P=[{name:"استضافة Netlify (Personal $9)",cat:"اشتراكات وبرامج",amount:34,day:28,every:"monthly"},
        {name:"دومين eleganza-tailor.com (Namecheap)",cat:"اشتراكات وبرامج",amount:76,day:20,every:"yearly",months:[11]},
        {name:"اشتراك Claude",cat:"اشتراكات وبرامج",amount:0,day:1,every:"monthly"},
        {name:"راتبي (مسحوبات المالك)",cat:"مسحوبات المالك",amount:9000,day:1,every:"monthly"},
        {name:"صندوق الإيجار",cat:"صندوق الإيجار",amount:3958,day:1,every:"monthly"},
        {name:"الكفيل",cat:"الكفيل",amount:2000,day:1,every:"monthly"},
        {name:"تحويل للاحتياطي",cat:"تحويل للاحتياطي",amount:0,day:1,every:"monthly"}];
      let n=0;P.forEach(b=>{if(!have.includes(b.name)){$("billEd").insertAdjacentHTML("beforeend",billRow({id:"",...b}));n++}});
      ST().say("planMsg",n?"انضافت "+n+". عدّل المبالغ الفاضية واضغط «حفظ»":"موجودة كلها");return}
    if(t.dataset.ac==="priorSave"){const P={};document.querySelectorAll(".prM").forEach(i=>{const v=Number(String(i.value).replace(/[^\d.]/g,""));if(v)P[i.dataset.m]=v});
      try{const r=await ST().api("prior-set",{prior:P});A.prior=r.prior;A.yIn=(A.yApp||0)+priorSum();draw();setTimeout(()=>{const d=document.querySelector("#accVat details");if(d)d.open=true;ST().say("prMsg"," انحفظت ✓")},0)}catch(er){ST().say("prMsg",er.message,true)}return}
    if(t.dataset.ac==="billAdd"){$("billEd").insertAdjacentHTML("beforeend",billRow());return}
    if(t.dataset.ac==="billDel"){t.closest(".br").remove();return}
    if(t.dataset.ac==="planSave"){const cur=readPlan();const bad=cur.bills.find(b=>b.name&&b.every!=="monthly"&&!b.months.length);if(bad){alert("اختر أشهر الاستحقاق لفاتورة «"+bad.name+"»");return}if(!document.querySelector("#billEd .br")&&A.plan&&A.plan.bills.length&&!$("billEd").closest("details").open)cur.bills=A.plan.bills;
      try{const r=await ST().api("plan-save",{plan:cur});A.plan=r.plan;draw()}catch(er){alert(er.message)}return}
    if(t.dataset.bp){const b=A.plan.bills.find(x=>x.id===t.dataset.bp),v=prompt("المبلغ المدفوع لـ«"+b.name+"»",b.amount);if(v===null)return;
      try{const r=await ST().api("bill-pay",{id:b.id,month:A.day.slice(0,7),amount:Number(v)||b.amount});A.paid.push(r.paid);await loadMonth();draw()}catch(er){alert(er.message)}return}
    if(t.dataset.bu){if(!confirm("تراجع عن الدفع؟ (ينحذف قيده من الحسابات)"))return;try{await ST().api("bill-pay",{id:t.dataset.bu,month:A.day.slice(0,7),undo:true});await loadMonth();draw()}catch(er){alert(er.message)}return}
    if(t.dataset.ac==="cAdd"){$("cItems").insertAdjacentHTML("beforeend",costRow({}));$("cItems").lastElementChild.querySelector(".cn").focus();return}
    if(t.dataset.cdel!=null){t.closest(".cr").remove();costTot();return}
    if(t.dataset.ac==="costs"){const n=id=>Number(String($(id).value).replace(/[^\d.]/g,""))||0;const items=[...document.querySelectorAll("#cItems .cr")].map(r=>({name:r.querySelector(".cn").value.trim(),amount:Number(String(r.querySelector(".ca").value).replace(/[^\d.]/g,""))||0})).filter(x=>x.name||x.amount);
      try{const r=await ST().api("costs-set",{items,meters:n("cMt"),margin:n("cMg")});A.costs=r.costs;draw();ST().say("cMsg"," انحفظت ✓")}catch(er){ST().say("cMsg",er.message,true)}return}
    if(t.dataset.ac==="target"){try{const r=await ST().api("target-set",{month:A.day.slice(0,7),amount:Number(String($("tgAmt").value).replace(/[^\d.]/g,""))});A.targets=r.targets;draw()}catch(er){alert(er.message)}return}
    if(t.dataset.dopen){A.openDay=A.openDay===t.dataset.dopen?"":t.dataset.dopen;const y=scrollY;draw();scrollTo(0,y);return}
    if(t.dataset.go)return setDay(t.dataset.go);
    if(t.dataset.ed){const en=A.month.find(x=>x.key===t.dataset.ed);if(en){A.edit=en;A.type=en.type;A.vch=!!en.vno;kept={};
      if(CATS[en.type].includes(en.cat)){A.cat=en.cat;A.catX=""}else{A.cat="أخرى";A.catX=en.cat==="أخرى"?"":en.cat}
      if(METHODS.includes(en.method)){A.method=en.method;A.methX=""}else{A.method="أخرى";A.methX=en.method==="أخرى"?"":en.method}draw();scrollTo({top:$("accF").offsetTop-90,behavior:"smooth"})}return}
    if(t.dataset.vp){const en=A.month.find(x=>x.key===t.dataset.vp);if(en&&window.VCH)VCH.printAcc(en);return}
    if(t.dataset.del){if(!confirm("حذف هذا القيد؟"+((A.month.find(x=>x.key===t.dataset.del)||{}).vno?" (وسنده بعد)":"")))return;try{await ST().api("acc-del",{key:t.dataset.del});A.month=A.month.filter(x=>x.key!==t.dataset.del);draw()}catch(er){alert(er.message)}return}
    if(t.dataset.xl)return exportXL(t.dataset.xl)};
  $("accDay").onchange=e=>{if(e.target.value){kept.date="";setDay(e.target.value)}};
  R.oninput=e=>{if(e.target.classList&&e.target.classList.contains("ca"))costTot()};
  R.onchange=e=>{const r=e.target.closest&&e.target.closest(".br");if(r&&(e.target.classList.contains("be")||e.target.classList.contains("bcnt")))setTimeout(()=>rerow(r),0)};
  $("accF").onsubmit=async e=>{e.preventDefault();if(A.busy)return;const amt=Number(String($("accAmt").value).replace(/[^\d.]/g,""));
    if(!(amt>0)){ST().say("accMsg","اكتب المبلغ",true);return}
    if(NEEDNOTE.includes(A.cat)&&!$("accNote").value.trim()){ST().say("accMsg","اكتب في الوصف لمن أو لأي شيء",true);$("accNote").focus();return}
    A.busy=true;ST().say("accMsg","لحظة…");
    const cat=A.cat==="أخرى"?(($("accCatX")||{}).value||"").trim()||"أخرى":A.cat,method=A.method==="أخرى"?(($("accMethX")||{}).value||"").trim()||"أخرى":A.method;
    const dt=($("accDate")||{}).value||A.day;const entry={date:/^\d{4}-\d{2}-\d{2}$/.test(dt)?dt:A.day,type:A.type,amount:amt,cat,method,order:$("accOrd").value.replace(/\D/g,""),note:$("accNote").value.trim(),vch:!!A.vch,party:(($("accParty")||{}).value||"").trim()};
    try{const rr=await ST().api(A.edit?"acc-update":"acc-add",{entry,key:A.edit?A.edit.key:undefined});A.edit=null;A.vch=false;A.catX="";A.methX="";kept={};if(window.VCH)VCH.reset();await loadMonth();draw();ST().say("accMsg","انحفظ القيد ✓"+(rr.vno?" · سند رقم "+rr.vno:"")+(entry.date!==A.day?" بتاريخ "+entry.date+" (يطلع في يومه وشهره)":""))}
    catch(er){ST().say("accMsg",er.message,true)}finally{A.busy=false}}}
let kept={};function keep(){kept={amt:$("accAmt").value,ord:$("accOrd").value,note:$("accNote").value,date:($("accDate")||{}).value,party:$("accParty")?$("accParty").value:kept.party};if($("accCatX"))A.catX=$("accCatX").value;if($("accMethX"))A.methX=$("accMethX").value}
function restore(){if(kept.amt!=null){$("accAmt").value=kept.amt;$("accOrd").value=kept.ord;$("accNote").value=kept.note}}
async function setDay(d){const sameMonth=d.slice(0,7)===A.day.slice(0,7);A.day=d;A.edit=null;if(!sameMonth){$("accRoot").insertAdjacentHTML("afterbegin",'<p class="mut">لحظة…</p>');await loadMonth()}draw()}

/* ===== ملف Excel ===== */
async function exportXL(kind){const msg=t=>ST().say("xlMsg",t);if(!window.XLSX){msg("لحظة، جاري تحميل أداة Excel… جرّب بعد ثواني");return}
  let from,to,label;
  if(kind==="month"){from=monthStart(A.day);to=monthEnd(A.day);label=A.day.slice(0,7)}
  else if(kind==="range"){from=$("xlFrom").value;to=$("xlTo").value;if(!from||!to||from>to){ST().say("xlMsg","اختر فترة صحيحة",true);return}label=from+"_"+to}
  else{from="";to="";label="كل-السجل"}
  msg("لحظة، أجهّز الملف…");
  let list;try{list=(await ST().api("acc-list",{from,to})).entries}catch(e){ST().say("xlMsg",e.message,true);return}
  if(!list.length){ST().say("xlMsg","ما فيه قيود في هذي الفترة",true);return}
  const X=window.XLSX,wb=X.utils.book_new();const NF="#,##0.00";
  const fmtT=t=>t?new Date(t).toLocaleString("en-GB",{timeZone:"Asia/Riyadh",hour12:false}):"";
  /* ١) السجل التفصيلي */
  const H1=["م","التاريخ","اليوم","النوع","التصنيف","دخل (ريال)","مصروف (ريال)","طريقة الدفع","رقم الطلب","الوصف","وقت التسجيل"];
  const rows=list.map((e,i)=>[i+1,e.date,dayName(e.date),e.type==="in"?"دخل":"مصروف",e.cat,e.type==="in"?e.amount:0,e.type==="out"?e.amount:0,e.method,e.order||"",e.note||"",fmtT(e.t)]);
  const ws1=X.utils.aoa_to_sheet([["سجل حسابات إليغانزا للخياطة"+(from?" — من "+from+" إلى "+to:" — كل السجل")],[],H1,...rows]);
  const first=4,last=first+rows.length-1,tr=last+1;const tot=sums(list);
  ws1["A"+tr]={t:"s",v:"الإجمالي"};ws1["F"+tr]={t:"n",f:`SUM(F${first}:F${last})`,v:tot.i,z:NF};ws1["G"+tr]={t:"n",f:`SUM(G${first}:G${last})`,v:tot.o,z:NF};
  ws1["A"+(tr+1)]={t:"s",v:"الصافي"};ws1["F"+(tr+1)]={t:"n",f:`F${tr}-G${tr}`,v:tot.n,z:NF};
  for(let r=first;r<=last;r++){["F","G"].forEach(c=>{if(ws1[c+r])ws1[c+r].z=NF})}
  ws1["!ref"]="A1:K"+(tr+1);ws1["!cols"]=[{wch:5},{wch:12},{wch:10},{wch:8},{wch:18},{wch:14},{wch:14},{wch:14},{wch:10},{wch:34},{wch:20}];
  ws1["!merges"]=[{s:{r:0,c:0},e:{r:0,c:10}}];ws1["!autofilter"]={ref:`A3:K${last}`};
  X.utils.book_append_sheet(wb,ws1,"السجل التفصيلي");
  /* ٢) الملخص اليومي (معادلات مرتبطة بالسجل) */
  const byDay={};for(const e of list){(byDay[e.date]=byDay[e.date]||[]).push(e)}
  const days=Object.keys(byDay).sort();let run=0;
  const ws2=X.utils.aoa_to_sheet([["التاريخ","اليوم","الدخل","المصروف","الصافي","الرصيد التراكمي","عدد القيود"]]);
  days.forEach((d,i)=>{const r=i+2,x=sums(byDay[d]);run+=x.n;
    X.utils.sheet_add_aoa(ws2,[[d,dayName(d)]],{origin:"A"+r});
    ws2["C"+r]={t:"n",f:`SUMIFS('السجل التفصيلي'!F:F,'السجل التفصيلي'!B:B,A${r})`,v:x.i,z:NF};
    ws2["D"+r]={t:"n",f:`SUMIFS('السجل التفصيلي'!G:G,'السجل التفصيلي'!B:B,A${r})`,v:x.o,z:NF};
    ws2["E"+r]={t:"n",f:`C${r}-D${r}`,v:x.n,z:NF};
    ws2["F"+r]={t:"n",f:i?`F${r-1}+E${r}`:`E${r}`,v:run,z:NF};
    ws2["G"+r]={t:"n",v:byDay[d].length}});
  const t2=days.length+2;ws2["A"+t2]={t:"s",v:"الإجمالي"};
  ["C","D","E"].forEach((c,k)=>ws2[c+t2]={t:"n",f:`SUM(${c}2:${c}${t2-1})`,v:[tot.i,tot.o,tot.n][k],z:NF});
  ws2["!ref"]="A1:G"+t2;ws2["!cols"]=[{wch:12},{wch:10},{wch:14},{wch:14},{wch:14},{wch:16},{wch:10}];
  X.utils.book_append_sheet(wb,ws2,"الملخص اليومي");
  /* ٣) الملخص الشهري */
  const byM={};for(const e of list){const k=e.date.slice(0,7);(byM[k]=byM[k]||[]).push(e)}
  const mRows=Object.keys(byM).sort().map(k=>{const x=sums(byM[k]);return[k,x.i,x.o,x.n,x.i?Math.round(x.n/x.i*1000)/10+"%":"—"]});
  const ws3=X.utils.aoa_to_sheet([["الشهر","الدخل","المصروف","الصافي","هامش الربح"],...mRows,["الإجمالي",tot.i,tot.o,tot.n,tot.i?Math.round(tot.n/tot.i*1000)/10+"%":"—"]]);
  for(let r=2;r<=mRows.length+2;r++)["B","C","D"].forEach(c=>{if(ws3[c+r])ws3[c+r].z=NF});ws3["!cols"]=[{wch:10},{wch:14},{wch:14},{wch:14},{wch:12}];
  X.utils.book_append_sheet(wb,ws3,"الملخص الشهري");
  /* ٤) حسب التصنيف */
  const cat={};for(const e of list){const k=(e.type==="in"?"دخل":"مصروف")+"|"+e.cat;cat[k]=cat[k]||{v:0,n:0};cat[k].v+=e.amount;cat[k].n++}
  const cRows=Object.entries(cat).sort((a,b)=>a[0].localeCompare(b[0])||b[1].v-a[1].v).map(([k,o])=>{const[t,c]=k.split("|");const base=t==="دخل"?tot.i:tot.o;return[t,c,o.v,o.n,base?Math.round(o.v/base*1000)/10+"%":"—"]});
  const ws4=X.utils.aoa_to_sheet([["النوع","التصنيف","الإجمالي","عدد القيود","النسبة من النوع"],...cRows]);
  for(let r=2;r<=cRows.length+1;r++)if(ws4["C"+r])ws4["C"+r].z=NF;ws4["!cols"]=[{wch:8},{wch:20},{wch:14},{wch:10},{wch:14}];
  X.utils.book_append_sheet(wb,ws4,"حسب التصنيف");
  /* ٥) طرق الدفع */
  const me={};for(const e of list){me[e.method]=me[e.method]||{i:0,o:0};me[e.method][e.type==="in"?"i":"o"]+=e.amount}
  const meRows=Object.entries(me).map(([k,o])=>[k,o.i,o.o,o.i-o.o]);
  const ws5=X.utils.aoa_to_sheet([["طريقة الدفع","دخل","مصروف","الصافي"],...meRows]);
  for(let r=2;r<=meRows.length+1;r++)["B","C","D"].forEach(c=>{if(ws5[c+r])ws5[c+r].z=NF});ws5["!cols"]=[{wch:16},{wch:14},{wch:14},{wch:14}];
  X.utils.book_append_sheet(wb,ws5,"طرق الدفع");
  /* ٦) المستحقات عند العملاء (وقت التنزيل) */
  const rec=A.orders.map(o=>{const p=(o.pays||[]).reduce((a,x)=>a+x.amount,0);return[o.id,o.name,o.item,o.file||"",billT(o),p,Math.round((billT(o)-p)*100)/100,o.delivered?"مستلم":o.stage>=5?"جاهز":"قيد التفصيل"]}).filter(r=>r[6]>0);
  if(rec.length){const ws6=X.utils.aoa_to_sheet([["رقم الطلب","العميل","الطلب","رقم الملف","الإجمالي","المدفوع","المتبقي","الحالة"],...rec,["الإجمالي","","","",rec.reduce((a,r)=>a+r[4],0),rec.reduce((a,r)=>a+r[5],0),rec.reduce((a,r)=>a+r[6],0),""]]);
    for(let r=2;r<=rec.length+2;r++)["E","F","G"].forEach(c=>{if(ws6[c+r])ws6[c+r].z=NF});ws6["!cols"]=[{wch:10},{wch:20},{wch:22},{wch:10},{wch:12},{wch:12},{wch:12},{wch:12}];X.utils.book_append_sheet(wb,ws6,"مستحقات العملاء")}
  /* ٧) ربحية الطلبات */
  const po=A.orders.filter(o=>billT(o)>0).map(o=>{const x=oProfit(o);return[o.id,oDay(o),o.name,o.fabric||"",o.qty||1,x.t,Math.round(x.c.fab*100)/100,Math.round(x.c.lab*100)/100,Math.round(x.c.ext*100)/100,Math.round(x.cost*100)/100,Math.round(x.p*100)/100,Math.round(x.m)+"%",o.cost?"":"تقديري"]}).filter(r=>(!from||r[1]>=from)&&(!to||r[1]<=to));
  if(po.length){const ws8=X.utils.aoa_to_sheet([["رقم الطلب","التاريخ","العميل","القماش","العدد","الإجمالي (بعد الخصم والتوصيل)","تكلفة القماش","تكاليف الثوب","إضافية","التكلفة","الربح","الهامش","ملاحظة"],...po]);
    for(let r=2;r<=po.length+1;r++)["F","G","H","I","J","K"].forEach(c=>{if(ws8[c+r])ws8[c+r].z=NF});ws8["!cols"]=[{wch:10},{wch:12},{wch:18},{wch:18},{wch:6},{wch:11},{wch:11},{wch:10},{wch:11},{wch:11},{wch:11},{wch:8},{wch:8}];X.utils.book_append_sheet(wb,ws8,"ربحية الطلبات")}
  /* ٨) تقفيل الصندوق */
  try{const cl=(await ST().api("acc-list",{from,to})).closes||[];if(cl.length){const ws7=X.utils.aoa_to_sheet([["التاريخ","اليوم","رصيد أول اليوم","المفروض","المعدود","الفرق","ملاحظة"],...cl.sort((a,b)=>a.date.localeCompare(b.date)).map(c=>[c.date,dayName(c.date),c.opening,c.expected,c.counted,c.diff,c.note||""])]);
    ws7["!cols"]=[{wch:12},{wch:10},{wch:14},{wch:14},{wch:14},{wch:12},{wch:30}];X.utils.book_append_sheet(wb,ws7,"تقفيل الصندوق")}}catch(e){}
  wb.Workbook={Views:[{RTL:true}]};wb.Props={Title:"حسابات إليغانزا",Author:"إليغانزا للخياطة"};
  X.writeFile(wb,"Eleganza-حسابات-"+label+".xlsx");msg("نزل الملف ✓")}

async function peek(){if(ST().role()!=="owner")return;try{await loadMonth();alertCard(alerts())}catch(e){}}
window.ACC={load,peek,loadMonth,A,alerts,today,addDays,monthStart,monthEnd,billT,oDay,oProfit,isOwn,DRAW,CATS,METHODS};
})();
