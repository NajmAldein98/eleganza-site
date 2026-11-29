/* الحسابات اليومية لإليغانزا — للمدير فقط. القيود تنحفظ في الخادم، وتنزل ملف Excel مفصّل متى ما بغيت */
(()=>{
const $=id=>document.getElementById(id);
const ST=()=>window.STAFF;
const esc=t=>ST().esc(t);
const CATS={in:["تفصيل ثياب","تعديلات","توصيل","بيع أقمشة","بطاقات هدايا","عربون","أخرى"],
            out:["أقمشة ومواد","رواتب وأجور","إيجار","كهرباء وماء","صيانة","تسويق وإعلانات","توصيل وشحن","اشتراكات وبرامج","مستلزمات المحل","سلف موظفين","مصاريف متنوعة","أخرى"]};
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
#accRoot .kpi{background:#181715;border:1px solid var(--line);border-radius:16px;padding:10px;min-width:0}
#accRoot .kpi small{color:var(--mut);display:block;font-size:12px}
#accRoot .kpi b{font:700 clamp(14px,4.3vw,20px) "IBM Plex Sans Arabic";font-variant-numeric:tabular-nums;white-space:nowrap}
#accRoot .in{color:#8fd1ae}#accRoot .outc{color:#e88b7d}
#accRoot .seg{display:flex;background:#111;border:1px solid var(--line);border-radius:99px;padding:3px}
#accRoot .seg button{flex:1;border:0;background:none;color:var(--mut);border-radius:99px;min-height:42px;font:600 15px "IBM Plex Sans Arabic"}
#accRoot .seg button.on.in{background:#2f6b4f;color:#fff}#accRoot .seg button.on.out{background:#8e2f25;color:#fff}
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
  A.month=r.entries;A.closes=r.closes||[];A.targets=r.targets||{};A.orders=o.orders||[];A.costs=o.costs||{labor:0,extras:0};A.prev=p.entries||[];if(!A.inv)try{A.inv=(await ST().api("inv-list")).items}catch(e){A.inv=[]}}
function oProfit(o){const t=billT(o),q=o.qty||1;let c=o.cost;if(!c){const it=(A.inv||[]).find(i=>i.name===o.fabric);c={fab:(o.invM||0)*(it&&it.cost||0),lab:q*(A.costs.labor||0),ext:q*(A.costs.extras||0)}}
  const cost=c.fab+c.lab+c.ext;return{t,cost,p:t-cost,m:t?(t-cost)/t*100:0,c}}
function profitCard(){const mk=A.day.slice(0,7),C=A.costs||{},ords=A.orders.filter(o=>billT(o)>0&&new Date(o.created).toLocaleDateString("en-CA",{timeZone:"Asia/Riyadh"}).slice(0,7)===mk).map(o=>({o,...oProfit(o)}));
  const T=ords.reduce((a,x)=>({t:a.t+x.t,c:a.c+x.cost,p:a.p+x.p}),{t:0,c:0,p:0}),mg=T.t?Math.round(T.p/T.t*100):0;
  const byF={};ords.forEach(x=>{const k=x.o.fabric||"بدون قماش محدد";const f=byF[k]=byF[k]||{n:0,t:0,p:0};f.n+=x.o.qty||1;f.t+=x.t;f.p+=x.p});
  const low=ords.filter(x=>x.m<(C.margin||40)).sort((a,b)=>a.m-b.m).slice(0,5);
  const mpt=C.meters||4,mt=C.margin||40,calc=(A.inv||[]).filter(i=>i.cost).map(i=>{const base=i.cost*mpt+(C.labor||0)+(C.extras||0);return[i.name,base,base/(1-mt/100)]});
  return `<div class="card"><h2>💹 ربحية الطلبات (${mk})</h2>
  ${ords.length?`<div class="kpis"><div class="kpi"><small>مبيعات الطلبات</small><b>${money(T.t)}</b></div><div class="kpi"><small>تكلفتها</small><b class="outc">${money(T.c)}</b></div><div class="kpi"><small>الربح · الهامش</small><b class="${T.p<0?"outc":"in"}">${money(T.p)}</b><small>${mg}%</small></div></div>
  <table style="margin-top:10px"><thead><tr><th>القماش</th><th class="n">ثياب</th><th class="n">ربح الثوب</th><th class="n">الهامش</th></tr></thead><tbody>${Object.entries(byF).sort((a,b)=>b[1].p-a[1].p).map(([k,f])=>`<tr><td>${esc(k)}</td><td class="n">${f.n}</td><td class="n ${f.p<0?"outc":"in"}">${money(f.p/f.n)}</td><td class="n">${f.t?Math.round(f.p/f.t*100):0}%</td></tr>`).join("")}</tbody></table>
  ${low.length?`<p style="margin:10px 0 4px"><b class="outc">⚠️ طلبات هامشها أقل من ${mt}%:</b></p>${low.map(x=>`<div class="mut" style="font-size:14px">#${esc(x.o.id)} · ${esc(x.o.name)} · ${esc(x.o.fabric||"")} — ربح ${money(x.p)} (${Math.round(x.m)}%)</div>`).join("")}`:""}`:'<p class="mut">ما فيه طلبات بأسعار هذا الشهر. اكتب السعر في كل طلب عشان يحسب الربح.</p>'}
  <details style="margin-top:12px"><summary style="cursor:pointer;font-weight:700">⚙️ التكاليف وحاسبة السعر</summary>
   <div class="f" style="margin-top:10px"><label>أجرة خياطة الثوب (ريال)<input id="cLab" inputmode="decimal" dir="ltr" value="${C.labor||""}"></label><label>إكسسوارات الثوب (أزرار، خيوط، تغليف)<input id="cExt" inputmode="decimal" dir="ltr" value="${C.extras||""}"></label><label>أمتار الثوب الواحد (متوسط)<input id="cMt" inputmode="decimal" dir="ltr" value="${mpt}"></label><label>هامش الربح المستهدف %<input id="cMg" inputmode="decimal" dir="ltr" value="${mt}"></label></div>
   <button class="sm g" type="button" data-ac="costs" style="margin-top:8px">حفظ التكاليف</button><span class="msg" id="cMsg"></span>
   <p class="mut" style="font-size:13px">أجرة الخياطة: لو الخيّاط براتب، اقسم راتبه على عدد الثياب اللي يخيطها في الشهر. تكلفة المتر تنحفظ لكل قماش في «المخزون».</p>
   ${calc.length?`<table><thead><tr><th>القماش</th><th class="n">تكلفة الثوب</th><th class="n">السعر المقترح</th></tr></thead><tbody>${calc.map(([n,b,p])=>`<tr><td>${esc(n)}</td><td class="n">${money(b)}</td><td class="n in">${money(Math.ceil(p/5)*5)}</td></tr>`).join("")}</tbody></table><p class="mut" style="font-size:13px">السعر المقترح يحقق هامش ${mt}%، ومقرّب لأقرب ٥ ريال.</p>`:'<p class="mut" style="font-size:13px">أضف تكلفة المتر للأقمشة في «المخزون» عشان تطلع لك الأسعار المقترحة.</p>'}
  </details></div>`}
const billT=o=>Math.max(0,(o.qty||1)*(o.unit||0)-(o.disc||0));
const pct=(a,b)=>b?Math.round((a-b)/b*100):null;
function closeCard(dayL){const cash=dayL.filter(e=>e.method==="نقد"),ci=cash.filter(e=>e.type==="in").reduce((a,e)=>a+e.amount,0),co=cash.filter(e=>e.type==="out").reduce((a,e)=>a+e.amount,0);
  const cl=A.closes.find(c=>c.date===A.day),prevC=A.closes.filter(c=>c.date<A.day).sort((a,b)=>b.date.localeCompare(a.date))[0];
  const opening=cl?cl.opening:(prevC?prevC.counted:0),exp=Math.round((opening+ci-co)*100)/100;
  return `<div class="card"><h2>🔒 تقفيل الصندوق · ${dayName(A.day)}</h2>
  <div class="kpis"><div class="kpi"><small>رصيد أول اليوم</small><input id="clOpen" inputmode="decimal" dir="ltr" value="${opening}" style="min-height:40px;font-weight:700"></div><div class="kpi"><small>كاش اليوم</small><b class="in" style="display:block">+${money(ci)}</b><b class="outc" style="display:block">−${money(co)}</b></div><div class="kpi"><small>المفروض في الدرج</small><b id="clExp">${money(exp)}</b></div></div>
  ${cl?`<p style="margin:10px 0 0">انقفل: عدّيت <b>${money(cl.counted)}</b> · الفرق <b class="${cl.diff<0?"outc":cl.diff>0?"in":""}">${cl.diff>0?"+":""}${money(cl.diff)}</b>${cl.diff?(cl.diff<0?" (عجز)":" (زيادة)"):" ✓ مطابق"}${cl.note?' · <span class="mut">'+esc(cl.note)+'</span>':""}</p>`:""}
  <div class="row" style="margin-top:10px;flex-wrap:wrap"><input id="clCount" inputmode="decimal" dir="ltr" placeholder="الكاش اللي عدّيته" style="flex:1;min-width:130px" value="${cl?cl.counted:""}"><input id="clNote" placeholder="ملاحظة" style="flex:1;min-width:120px" value="${cl?esc(cl.note||""):""}"><button class="sm g" type="button" data-ac="close">${cl?"تحديث التقفيل":"قفّل اليوم"}</button></div>
  <div class="msg" id="clMsg"></div><p class="mut" style="font-size:13px;margin:6px 0 0">يحسب بس القيود اللي طريقتها «نقد». رصيد أول اليوم = اللي عدّيته في آخر تقفيل.</p></div>`}
function targetCard(m){const mk=A.day.slice(0,7),t=A.targets[mk]||0,end=monthEnd(A.day),isCur=mk===today().slice(0,7);
  const daysLeft=isCur?Math.max(1,Number(end.slice(8))-Number(today().slice(8))+1):0,p=t?Math.min(100,m.i/t*100):0,need=t?Math.max(0,t-m.i):0;
  return `<div class="card"><h2>🎯 هدف الشهر</h2>${t?`<div style="display:flex;justify-content:space-between;font-variant-numeric:tabular-nums"><b class="in">${money(m.i)}</b><span class="mut">من ${money(t)}</span></div>
  <div style="height:14px;border-radius:9px;background:#2e2b26;overflow:hidden;margin:8px 0"><i style="display:block;height:100%;width:${p}%;background:linear-gradient(90deg,#b0915a,#e6c98a)"></i></div>
  <p style="margin:0">${p>=100?"🏆 حققت الهدف! ":"أنجزت <b>"+Math.round(p)+"%</b>"}${need&&isCur?" · باقي <b>"+money(need)+"</b> يعني تقريباً <b>"+money(need/daysLeft)+"</b> يومياً لين آخر الشهر":""}</p>`:'<p class="mut" style="margin:0 0 8px">حدد هدف دخل الشهر، ويوريك كل يوم وين وصلت وكم تحتاج يومياً.</p>'}
  <div class="row" style="margin-top:10px"><input id="tgAmt" inputmode="decimal" dir="ltr" placeholder="الهدف بالريال" value="${t||""}" style="flex:1"><button class="sm g" type="button" data-ac="target">حفظ الهدف</button></div></div>`}
function reportCard(m){const mk=A.day.slice(0,7),ords=A.orders.filter(o=>new Date(o.created).toLocaleDateString("en-CA",{timeZone:"Asia/Riyadh"}).slice(0,7)===mk);
  const vals=ords.map(billT).filter(v=>v>0),avg=vals.length?vals.reduce((a,b)=>a+b,0)/vals.length:0,pcs=ords.reduce((a,o)=>a+(o.qty||1),0);
  const fab={};ords.forEach(o=>{if(o.fabric)fab[o.fabric]=(fab[o.fabric]||0)+(o.qty||1)});const topF=Object.entries(fab).sort((a,b)=>b[1]-a[1]).slice(0,3);
  const wd={};A.month.filter(e=>e.type==="in").forEach(e=>{const k=dayName(e.date);wd[k]=(wd[k]||0)+e.amount});const bestD=Object.entries(wd).sort((a,b)=>b[1]-a[1])[0];
  const pv=sums(A.prev),ci=pct(m.i,pv.i),cn=pct(m.n,pv.n),marg=m.i?Math.round(m.n/m.i*100):0;
  const done=A.orders.filter(o=>o.done&&o.created&&new Date(o.done).toLocaleDateString("en-CA",{timeZone:"Asia/Riyadh"}).slice(0,7)===mk),lead=done.length?Math.round(done.reduce((a,o)=>a+(o.done-o.created),0)/done.length/864e5*10)/10:null;
  const ch=v=>v===null?"":` <span class="${v<0?"outc":"in"}" style="font-size:13px">${v>0?"▲":"▼"}${Math.abs(v)}% عن الشهر اللي قبل</span>`;
  return `<div class="card"><h2>📊 تقرير الشهر</h2><div style="display:grid;gap:8px">
  <div>الدخل <b>${money(m.i)}</b>${ch(ci)}</div><div>الصافي <b>${money(m.n)}</b>${ch(cn)} · هامش الربح <b>${marg}%</b></div>
  <div>الطلبات الجديدة <b>${ords.length}</b> · الثياب <b>${pcs}</b> · متوسط قيمة الطلب <b>${money(avg)}</b></div>
  ${lead!==null?`<div>متوسط مدة التفصيل <b>${lead}</b> يوم (من الاستلام لين جاهز)</div>`:""}
  ${topF.length?`<div>أكثر الأقمشة طلباً: ${topF.map(([f,n])=>"<b>"+esc(f)+"</b> ("+n+")").join("، ")}</div>`:""}
  ${bestD?`<div>أقوى يوم في الأسبوع: <b>${bestD[0]}</b> (${money(bestD[1])})</div>`:""}</div></div>`}
async function load(){if(ST().role()!=="owner"){$("accRoot").innerHTML='<p class="mut">الحسابات للمدير فقط.</p>';return}
  $("accRoot").innerHTML=css+'<p class="mut">لحظة…</p>';try{await loadMonth();draw()}catch(e){$("accRoot").innerHTML=css+'<p class="msg bad">'+esc(e.message)+'</p>'}}

function draw(){const dayL=A.month.filter(e=>e.date===A.day),d=sums(dayL),m=sums(A.month);
  const byDay={};for(const e of A.month){(byDay[e.date]=byDay[e.date]||[]).push(e)}
  const days=Object.keys(byDay).sort().reverse();
  const catT={};for(const e of A.month){const k=e.type+"|"+e.cat;catT[k]=(catT[k]||0)+e.amount}
  const catRows=Object.entries(catT).sort((a,b)=>b[1]-a[1]);const mx=Math.max(1,...catRows.map(r=>r[1]));
  const ed=A.edit;
  $("accRoot").innerHTML=css+`
  <div class="card"><div class="row" style="flex-wrap:wrap">
    <button class="sm" type="button" data-ac="prev" aria-label="اليوم السابق">→</button>
    <input type="date" id="accDay" value="${A.day}" dir="ltr" style="width:auto;flex:1;min-width:0">
    <button class="sm" type="button" data-ac="next" aria-label="اليوم التالي">←</button>
    <button class="sm g" type="button" data-ac="today">اليوم</button></div>
    <div class="mut" style="margin-top:6px">${dayName(A.day)} ${A.day}</div></div>

  <div class="kpis"><div class="kpi"><small>دخل اليوم</small><b class="in">${money(d.i)}</b></div><div class="kpi"><small>مصروف اليوم</small><b class="outc">${money(d.o)}</b></div><div class="kpi"><small>صافي اليوم</small><b class="${d.n<0?"outc":""}">${money(d.n)}</b></div></div>
  <div class="kpis"><div class="kpi"><small>دخل الشهر</small><b class="in">${money(m.i)}</b></div><div class="kpi"><small>مصروف الشهر</small><b class="outc">${money(m.o)}</b></div><div class="kpi"><small>صافي الشهر</small><b class="${m.n<0?"outc":""}">${money(m.n)}</b></div></div>
  ${targetCard(m)}

  <form class="card" id="accF" style="display:grid;gap:10px">
    <h2>${ed?"تعديل قيد":"قيد جديد"} <span class="mut" style="font-size:14px">· ${A.day}</span></h2>
    <div class="seg"><button type="button" class="in ${A.type==="in"?"on":""}" data-ty="in">دخل +</button><button type="button" class="out ${A.type==="out"?"on":""}" data-ty="out">مصروف −</button></div>
    <label>المبلغ (ريال)<input class="amtin" id="accAmt" inputmode="decimal" dir="ltr" placeholder="0.00" value="${ed?ed.amount:""}" required></label>
    <div><div class="mut" style="margin-bottom:6px">التصنيف</div><div class="chs">${CATS[A.type].map(c=>`<button type="button" class="ch ${A.cat===c?"on":""}" data-cat="${esc(c)}">${esc(c)}</button>`).join("")}</div>${A.cat==="أخرى"?`<input id="accCatX" maxlength="40" placeholder="اكتب التصنيف" value="${esc(A.catX)}" style="margin-top:8px">`:""}</div>
    <div><div class="mut" style="margin-bottom:6px">طريقة الدفع</div><div class="chs">${METHODS.map(c=>`<button type="button" class="ch ${A.method===c?"on":""}" data-me="${esc(c)}">${esc(c)}</button>`).join("")}</div>${A.method==="أخرى"?`<input id="accMethX" maxlength="20" placeholder="اكتب طريقة الدفع" value="${esc(A.methX)}" style="margin-top:8px">`:""}</div>
    <div class="f"><label>رقم الطلب (اختياري)<input id="accOrd" inputmode="numeric" dir="ltr" value="${ed?esc(ed.order||""):""}"></label><label>الوصف<input id="accNote" maxlength="200" value="${ed?esc(ed.note||""):""}" placeholder="مثال: فاتورة كهرباء نوفمبر"></label></div>
    <div class="row"><button class="btn" type="submit" style="flex:1">${ed?"حفظ التعديل":"سجّل القيد"}</button>${ed?'<button class="sm" type="button" data-ac="cancel">إلغاء</button>':""}</div>
    <div class="msg" id="accMsg" role="status"></div>
  </form>

  <div class="card"><h2>قيود ${dayName(A.day)}</h2>${dayL.length?dayL.slice().reverse().map(e=>`<div class="ent"><span class="dotc" style="background:${e.type==="in"?"#2f6b4f":"#8e2f25"}"></span><span><b>${esc(e.cat)}</b>${e.auto?' <span class="mut" style="font-size:12px">· تلقائي من الطلب</span>':""} <span class="mut">· ${esc(e.method)}${e.order?" · طلب "+esc(e.order):""}</span>${e.note?'<br><span class="mut">'+esc(e.note)+'</span>':""}</span><span class="amt ${e.type==="in"?"in":"outc"}">${e.type==="in"?"+":"−"}${money(e.amount)}<br><button class="sm" type="button" data-ed="${esc(e.key)}" style="min-height:32px">تعديل</button> <button class="sm r" type="button" data-del="${esc(e.key)}" style="min-height:32px">حذف</button></span></div>`).join(""):'<p class="mut">ما فيه قيود لهذا اليوم.</p>'}</div>

  ${closeCard(dayL)}
  <div class="card"><h2>أيام الشهر</h2>${days.length?`<table><thead><tr><th>اليوم</th><th class="n">دخل</th><th class="n">مصروف</th><th class="n">صافي</th></tr></thead><tbody>${days.map(dd=>{const x=sums(byDay[dd]);return `<tr data-go="${dd}" style="cursor:pointer"><td>${dayName(dd)} <span class="mut">${dd.slice(8)}</span></td><td class="n in">${money(x.i)}</td><td class="n outc">${money(x.o)}</td><td class="n">${money(x.n)}</td></tr>`}).join("")}</tbody></table>`:'<p class="mut">ما فيه قيود هذا الشهر.</p>'}</div>

  <div class="card"><h2>حسب التصنيف (هذا الشهر)</h2>${catRows.length?catRows.map(([k,v])=>{const[t,c]=k.split("|");return `<div class="bar row" style="padding:4px 0"><span>${esc(c)}</span><span style="display:block;height:10px;border-radius:9px;background:#2e2b26;overflow:hidden"><i style="display:block;height:100%;width:${v/mx*100}%;background:${t==="in"?"#2f6b4f":"#8e2f25"}"></i></span><b class="n" style="text-align:left">${money(v)}</b></div>`}).join(""):'<p class="mut">—</p>'}</div>

  ${(()=>{const R=A.orders.map(o=>{const t=Math.max(0,(o.qty||1)*(o.unit||0)-(o.disc||0)),p=(o.pays||[]).reduce((a,x)=>a+x.amount,0);return{o,left:Math.round((t-p)*100)/100}}).filter(x=>x.left>0).sort((a,b)=>b.left-a.left);
    return `<div class="card"><h2>مستحقات عند العملاء <span class="mut" style="font-size:15px">· ${money(R.reduce((a,x)=>a+x.left,0))} ريال</span></h2>${R.length?R.slice(0,30).map(x=>`<div class="ent" style="grid-template-columns:1fr auto"><span><b>${esc(x.o.name)}</b> <span class="mut">· طلب ${esc(x.o.id)}${x.o.stage>=5?" · جاهز":""}</span></span><span class="amt outc">${money(x.left)}</span></div>`).join(""):'<p class="mut">ما فيه مبالغ متبقية. كل الطلبات مسددة.</p>'}</div>`})()}
  ${reportCard(m)}
  ${profitCard()}
  <div class="card"><h2>ملف Excel</h2><p class="mut" style="margin:0 0 10px">ملف مرتّب فيه: السجل التفصيلي، والملخص اليومي، والشهري، وحسب التصنيف، وطرق الدفع. والمجاميع فيه معادلات تحسب لحالها لو عدّلت.</p>
    <div class="xl"><button class="btn" type="button" data-xl="month">Excel هذا الشهر</button><button class="btn" type="button" data-xl="all" style="background:#2a2622;color:var(--g2)">Excel كل السجل</button></div>
    <div class="row" style="margin-top:10px;flex-wrap:wrap"><input type="date" id="xlFrom" dir="ltr" value="${monthStart(A.day)}" style="width:auto;flex:1;min-width:0"><span class="mut">إلى</span><input type="date" id="xlTo" dir="ltr" value="${A.day}" style="width:auto;flex:1;min-width:0"><button class="sm g" type="button" data-xl="range" style="flex-basis:100%">Excel لهذه الفترة</button></div>
    <div class="msg" id="xlMsg" role="status"></div></div>`;
  bind()}

function bind(){const R=$("accRoot");
  R.onclick=async e=>{const t=e.target.closest("button,tr[data-go]");if(!t)return;
    if(t.dataset.ty){A.type=t.dataset.ty;A.cat=CATS[A.type][0];keep();draw();restore();return}
    if(t.dataset.cat){A.cat=t.dataset.cat;keep();draw();restore();if(A.cat==="أخرى")$("accCatX").focus();return}
    if(t.dataset.me){A.method=t.dataset.me;keep();draw();restore();if(A.method==="أخرى")$("accMethX").focus();return}
    if(t.dataset.ac==="prev")return setDay(addDays(A.day,-1));
    if(t.dataset.ac==="next")return setDay(addDays(A.day,1));
    if(t.dataset.ac==="today")return setDay(today());
    if(t.dataset.ac==="cancel"){A.edit=null;draw();return}
    if(t.dataset.ac==="close"){const v=$("clCount").value;if(v===""){ST().say("clMsg","اكتب الكاش اللي عدّيته",true);return}
      const dayL=A.month.filter(e=>e.date===A.day&&e.method==="نقد"),op=Number($("clOpen").value)||0,exp=op+dayL.reduce((a,e)=>a+(e.type==="in"?e.amount:-e.amount),0);
      try{const r=await ST().api("close-set",{date:A.day,opening:op,expected:exp,counted:Number(String(v).replace(/[^\d.]/g,"")),note:$("clNote").value});A.closes=A.closes.filter(c=>c.date!==A.day).concat(r.close);draw()}catch(er){ST().say("clMsg",er.message,true)}return}
    if(t.dataset.ac==="costs"){const n=id=>Number(String($(id).value).replace(/[^\d.]/g,""))||0;try{const r=await ST().api("costs-set",{labor:n("cLab"),extras:n("cExt"),meters:n("cMt"),margin:n("cMg")});A.costs=r.costs;draw();ST().say("cMsg"," انحفظت ✓")}catch(er){ST().say("cMsg",er.message,true)}return}
    if(t.dataset.ac==="target"){try{const r=await ST().api("target-set",{month:A.day.slice(0,7),amount:Number(String($("tgAmt").value).replace(/[^\d.]/g,""))});A.targets=r.targets;draw()}catch(er){alert(er.message)}return}
    if(t.dataset.go)return setDay(t.dataset.go);
    if(t.dataset.ed){const en=A.month.find(x=>x.key===t.dataset.ed);if(en){A.edit=en;A.type=en.type;
      if(CATS[en.type].includes(en.cat)){A.cat=en.cat;A.catX=""}else{A.cat="أخرى";A.catX=en.cat==="أخرى"?"":en.cat}
      if(METHODS.includes(en.method)){A.method=en.method;A.methX=""}else{A.method="أخرى";A.methX=en.method==="أخرى"?"":en.method}draw();scrollTo({top:$("accF").offsetTop-90,behavior:"smooth"})}return}
    if(t.dataset.del){if(!confirm("حذف هذا القيد؟"))return;try{await ST().api("acc-del",{key:t.dataset.del});A.month=A.month.filter(x=>x.key!==t.dataset.del);draw()}catch(er){alert(er.message)}return}
    if(t.dataset.xl)return exportXL(t.dataset.xl)};
  $("accDay").onchange=e=>{if(e.target.value)setDay(e.target.value)};
  $("accF").onsubmit=async e=>{e.preventDefault();if(A.busy)return;const amt=Number(String($("accAmt").value).replace(/[^\d.]/g,""));
    if(!(amt>0)){ST().say("accMsg","اكتب المبلغ",true);return}
    A.busy=true;ST().say("accMsg","لحظة…");
    const cat=A.cat==="أخرى"?(($("accCatX")||{}).value||"").trim()||"أخرى":A.cat,method=A.method==="أخرى"?(($("accMethX")||{}).value||"").trim()||"أخرى":A.method;
    const entry={date:A.day,type:A.type,amount:amt,cat,method,order:$("accOrd").value.replace(/\D/g,""),note:$("accNote").value.trim()};
    try{await ST().api(A.edit?"acc-update":"acc-add",{entry,key:A.edit?A.edit.key:undefined});A.edit=null;A.catX="";A.methX="";await loadMonth();draw();ST().say("accMsg","انحفظ القيد ✓")}
    catch(er){ST().say("accMsg",er.message,true)}finally{A.busy=false}}}
let kept={};function keep(){kept={amt:$("accAmt").value,ord:$("accOrd").value,note:$("accNote").value};if($("accCatX"))A.catX=$("accCatX").value;if($("accMethX"))A.methX=$("accMethX").value}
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
  const po=A.orders.filter(o=>billT(o)>0).map(o=>{const x=oProfit(o);return[o.id,new Date(o.created).toLocaleDateString("en-CA",{timeZone:"Asia/Riyadh"}),o.name,o.fabric||"",o.qty||1,x.t,Math.round(x.c.fab*100)/100,Math.round(x.c.lab*100)/100,Math.round(x.c.ext*100)/100,Math.round(x.cost*100)/100,Math.round(x.p*100)/100,Math.round(x.m)+"%",o.cost?"":"تقديري"]}).filter(r=>(!from||r[1]>=from)&&(!to||r[1]<=to));
  if(po.length){const ws8=X.utils.aoa_to_sheet([["رقم الطلب","التاريخ","العميل","القماش","العدد","السعر","تكلفة القماش","الخياطة","الإكسسوارات","التكلفة","الربح","الهامش","ملاحظة"],...po]);
    for(let r=2;r<=po.length+1;r++)["F","G","H","I","J","K"].forEach(c=>{if(ws8[c+r])ws8[c+r].z=NF});ws8["!cols"]=[{wch:10},{wch:12},{wch:18},{wch:18},{wch:6},{wch:11},{wch:11},{wch:10},{wch:11},{wch:11},{wch:11},{wch:8},{wch:8}];X.utils.book_append_sheet(wb,ws8,"ربحية الطلبات")}
  /* ٨) تقفيل الصندوق */
  try{const cl=(await ST().api("acc-list",{from,to})).closes||[];if(cl.length){const ws7=X.utils.aoa_to_sheet([["التاريخ","اليوم","رصيد أول اليوم","المفروض","المعدود","الفرق","ملاحظة"],...cl.sort((a,b)=>a.date.localeCompare(b.date)).map(c=>[c.date,dayName(c.date),c.opening,c.expected,c.counted,c.diff,c.note||""])]);
    ws7["!cols"]=[{wch:12},{wch:10},{wch:14},{wch:14},{wch:14},{wch:12},{wch:30}];X.utils.book_append_sheet(wb,ws7,"تقفيل الصندوق")}}catch(e){}
  wb.Workbook={Views:[{RTL:true}]};wb.Props={Title:"حسابات إليغانزا",Author:"إليغانزا للخياطة"};
  X.writeFile(wb,"Eleganza-حسابات-"+label+".xlsx");msg("نزل الملف ✓")}

window.ACC={load};
})();
