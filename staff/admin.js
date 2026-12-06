/* مخزون الأقمشة + الموظفين (رواتب وسلف) — للمدير فقط */
(()=>{
const $=id=>document.getElementById(id);
const ST=()=>window.STAFF,esc=t=>ST().esc(t);
const money=n=>(Math.round((n||0)*100)/100).toLocaleString("en-US",{maximumFractionDigits:2});
const today=()=>new Date().toLocaleDateString("en-CA",{timeZone:"Asia/Riyadh"});
const fmt=t=>new Date(t).toLocaleDateString("ar-SA-u-ca-gregory-nu-latn",{day:"numeric",month:"short"});
const num=v=>Number(String(v||"").replace(/[^\d.\-]/g,""))||0;
const METHODS=["نقد","مدى","تحويل بنكي","STC Pay"];
const css=`<style>
.adm .it{display:grid;grid-template-columns:1fr auto;gap:6px 10px;align-items:center;padding:12px 0;border-bottom:1px solid var(--line)}
.adm .big{font:700 22px "IBM Plex Sans Arabic";font-variant-numeric:tabular-nums;white-space:nowrap}
.adm .low{color:#e88b7d}.adm .okc{color:#8fd1ae}
.adm .meter{grid-column:1/-1;height:8px;border-radius:9px;background:#2e2b26;overflow:hidden}.adm .meter i{display:block;height:100%}
.adm .acts{grid-column:1/-1;display:flex;flex-wrap:wrap;gap:6px}
.adm .kv{display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:8px}
.adm .kv div{background:#181715;border:1px solid var(--line);border-radius:14px;padding:10px}.adm .kv small{display:block;color:var(--mut);font-size:12px}
.adm details{border-top:1px solid var(--line);margin-top:8px;padding-top:8px}.adm summary{cursor:pointer;color:var(--g2)}
</style>`;

/* ===================== المخزون ===================== */
let INV=[],IEDIT=null;
async function loadInv(){const R=$("invRoot");R.innerHTML=css+'<p class="mut">لحظة…</p>';try{INV=(await ST().api("inv-list")).items;drawInv()}catch(e){R.innerHTML=css+'<p class="msg bad">'+esc(e.message)+'</p>'}}
function drawInv(){const low=INV.filter(i=>i.meters<=i.min),val=INV.reduce((a,i)=>a+Math.max(0,i.meters)*(i.cost||0),0),tot=INV.reduce((a,i)=>a+Math.max(0,i.meters),0);
  const e=IEDIT;
  $("invRoot").innerHTML=css+`<div class="adm" style="display:grid;gap:12px">
  <div class="kv"><div><small>أنواع الأقمشة</small><b class="big">${INV.length}</b></div><div><small>إجمالي الأمتار</small><b class="big">${money(tot)}</b></div><div><small>قيمة المخزون</small><b class="big">${money(val)}</b></div><div><small>تحت الحد</small><b class="big ${low.length?"low":"okc"}">${low.length}</b></div></div>
  ${low.length?`<div class="card" style="border-color:#8e2f25"><b class="low">⚠️ أقمشة قاربت تخلص:</b> ${low.map(i=>esc(i.name)+" ("+money(i.meters)+" م)").join("، ")}</div>`:""}
  <form class="card" id="invF" style="display:grid;gap:10px"><h2>${e?"تعديل "+esc(e.name):"قماش جديد"}</h2>
    <div class="f"><label>اسم القماش<input id="i_name" maxlength="60" required value="${e?esc(e.name):""}" placeholder="مثال: ياباني توري أبيض"></label>
    <label>اسم القماش المصنعي<input id="i_mname" maxlength="60" value="${e?esc(e.mname||""):""}" placeholder="الاسم أو الكود من المصنع (اختياري)"></label>
    ${e?"":`<label>الرصيد الحالي (متر)<input id="i_m" inputmode="decimal" dir="ltr" placeholder="0"></label>`}
    <label>نوع القماش<select id="i_faces"><option value="2"${!e||e.faces!==1?" selected":""}>وجهين</option><option value="1"${e&&e.faces===1?" selected":""}>وجه</option></select></label>
    <label>حد التنبيه (متر)<input id="i_min" inputmode="decimal" dir="ltr" value="${e?e.min||"":"10"}"></label>
    <label>تكلفة المتر (ريال)<input id="i_cost" inputmode="decimal" dir="ltr" value="${e?e.cost||"":""}"></label>
    <label>المورّد<input id="i_sup" maxlength="60" value="${e?esc(e.supplier||""):""}"></label></div>
    <div class="row"><button class="btn" style="flex:1">${e?"حفظ":"أضف للمخزون"}</button>${e?'<button class="sm" type="button" id="i_x">إلغاء</button>':""}</div><div class="msg" id="i_msg"></div></form>
  <div class="card"><h2>الأقمشة</h2>${INV.length?INV.map(i=>{const p=Math.min(100,i.min?i.meters/(i.min*3)*100:100);return `<div class="it">
    <span><b>${esc(i.name)}</b>${i.supplier?' <span class="mut">· '+esc(i.supplier)+'</span>':""}<br><span class="mut" style="font-size:13px">${i.mname?"المصنعي: "+esc(i.mname)+" · ":""}${i.faces===1?"وجه":"وجهين"} · ${i.cost?"المتر "+money(i.cost)+" ر.س · ":""}التنبيه عند ${money(i.min)} م</span></span>
    <span class="big ${i.meters<=i.min?"low":""}">${money(i.meters)} <small style="font-size:13px">م</small></span>
    <span class="meter"><i style="width:${Math.max(2,p)}%;background:${i.meters<=i.min?"#8e2f25":"#2f6b4f"}"></i></span>
    <span class="acts"><button class="sm g" type="button" data-in="${i.id}">+ توريد</button><button class="sm" type="button" data-out="${i.id}">− صرف</button><button class="sm" type="button" data-log="${i.id}">السجل</button><button class="sm" type="button" data-ie="${i.id}">تعديل</button><button class="sm r" type="button" data-idel="${i.id}">حذف</button></span>
    <div id="mv_${i.id}" style="grid-column:1/-1"></div></div>`}).join(""):'<p class="mut">ما فيه أقمشة. أضف أول قماش من فوق.</p>'}
    <p class="mut" style="font-size:13px;margin:10px 0 0">لما تكتب اسم القماش في الطلب بنفس الاسم هنا مع عدد الأمتار، ينقص من المخزون لحاله.</p></div></div>`;
  $("invF").onsubmit=async ev=>{ev.preventDefault();ST().say("i_msg","لحظة…");
    const item={id:e?e.id:undefined,name:$("i_name").value,min:num($("i_min").value),cost:num($("i_cost").value),supplier:$("i_sup").value,mname:$("i_mname").value,faces:Number($("i_faces").value),meters:e?undefined:num(($("i_m")||{}).value)};
    try{await ST().api("inv-save",{item});IEDIT=null;await loadInv();window.ELGINV&&ELGINV(INV)}catch(er){ST().say("i_msg",er.message,true)}};
  if($("i_x"))$("i_x").onclick=()=>{IEDIT=null;drawInv()};
  $("invRoot").querySelector(".adm").onclick=async ev=>{const b=ev.target.closest("button");if(!b)return;
    const d=b.dataset;
    if(d.ie){IEDIT=INV.find(x=>x.id===d.ie);drawInv();scrollTo({top:0,behavior:"smooth"});return}
    if(d.idel){if(!confirm("حذف هذا القماش من المخزون؟"))return;try{await ST().api("inv-del",{id:d.idel});await loadInv()}catch(er){alert(er.message)}return}
    if(d.in||d.out){const id=d.in||d.out,inn=!!d.in,box=$("mv_"+id);
      box.innerHTML=`<form class="row" style="flex-wrap:wrap;margin-top:8px;gap:6px"><input name="m" inputmode="decimal" dir="ltr" placeholder="الأمتار" style="flex:1;min-width:90px" required>${inn?`<input name="c" inputmode="decimal" dir="ltr" placeholder="التكلفة الكلية (ر.س)" style="flex:1;min-width:120px"><select name="me" style="width:auto">${METHODS.map(x=>"<option>"+x+"</option>").join("")}</select>`:""}<input name="n" placeholder="${inn?"ملاحظة (فاتورة المورد)":"السبب (عينة، تالف…)"}" style="flex:2;min-width:140px"><button class="sm g">${inn?"سجّل التوريد":"سجّل الصرف"}</button></form>${inn?'<div class="mut" style="font-size:13px">لو كتبت التكلفة تنقيد مصروف «أقمشة ومواد» في الحسابات لحالها.</div>':""}`;
      box.querySelector("form").onsubmit=async fe=>{fe.preventDefault();const f=new FormData(fe.target);const m=num(f.get("m"));if(!m)return;
        try{await ST().api("inv-move",{id,delta:inn?m:-m,note:f.get("n"),cost:inn?num(f.get("c")):0,method:f.get("me")});await loadInv();window.ELGINV&&ELGINV(INV)}catch(er){alert(er.message)}};return}
    if(d.log){const box=$("mv_"+d.log);box.innerHTML='<p class="mut">لحظة…</p>';try{const l=(await ST().api("inv-log",{id:d.log})).log;
      box.innerHTML=l.length?'<table style="width:100%;font-size:13px;margin-top:6px">'+l.map(x=>'<tr><td class="mut">'+fmt(x.t)+'</td><td>'+esc(x.note)+'</td><td style="text-align:left;white-space:nowrap" class="'+(x.delta<0?"low":"okc")+'" dir="ltr">'+(x.delta>0?"+":"")+money(x.delta)+'</td></tr>').join("")+'</table>':'<p class="mut">ما فيه حركات.</p>'}catch(er){box.textContent=er.message}}}}

/* ===================== الموظفين ===================== */
const TY={adv:"سلفة",bonus:"مكافأة",ded:"خصم",paid:"راتب مصروف"};
let E={month:today().slice(0,7),emps:[],items:[],edit:null};
async function loadEmp(){const R=$("empRoot");R.innerHTML=css+'<p class="mut">لحظة…</p>';try{const r=await ST().api("emp-list",{month:E.month});E.emps=r.emps;E.items=r.items;drawEmp()}catch(e){R.innerHTML=css+'<p class="msg bad">'+esc(e.message)+'</p>'}}
function sheet(emp){const it=E.items.filter(x=>x.emp===emp.id),s=t=>it.filter(x=>x.type===t).reduce((a,x)=>a+x.amount,0);
  const adv=s("adv"),bonus=s("bonus"),ded=s("ded"),paid=s("paid"),net=emp.salary+bonus-ded-adv;return{it,adv,bonus,ded,paid,net,left:Math.round((net-paid)*100)/100}}
function drawEmp(){const ed=E.edit,act=E.emps.filter(x=>x.active!==false);
  const T=act.reduce((a,x)=>{const s=sheet(x);a.sal+=x.salary;a.net+=s.net;a.paid+=s.paid+s.adv;a.left+=Math.max(0,s.left);return a},{sal:0,net:0,paid:0,left:0});
  $("empRoot").innerHTML=css+`<div class="adm" style="display:grid;gap:12px">
  <div class="card row" style="flex-wrap:wrap"><b>الشهر</b><input type="month" id="e_m" value="${E.month}" dir="ltr" style="width:auto;flex:1;min-width:0"></div>
  <div class="kv"><div><small>إجمالي الرواتب</small><b class="big">${money(T.sal)}</b></div><div><small>المستحق بعد السلف والخصومات</small><b class="big">${money(T.net)}</b></div><div><small>المصروف (رواتب وسلف)</small><b class="big okc">${money(T.paid)}</b></div><div><small>الباقي يتصرف</small><b class="big ${T.left?"low":""}">${money(T.left)}</b></div></div>
  <div class="card"><h2>كشف ${E.month}</h2>${act.length?act.map(emp=>{const s=sheet(emp);return `<div class="it" style="grid-template-columns:1fr auto">
    <span><b>${esc(emp.name)}</b> <span class="mut">${esc(emp.role||"")}</span><br><span class="mut" style="font-size:13px">الراتب ${money(emp.salary)}${s.bonus?" · مكافأة "+money(s.bonus):""}${s.ded?" · خصم "+money(s.ded):""}${s.adv?" · سلف "+money(s.adv):""}</span></span>
    <span style="text-align:left"><span class="mut" style="font-size:12px">${s.left>0?"الباقي له":"تم الصرف ✓"}</span><br><b class="big ${s.left>0?"":"okc"}">${money(Math.max(0,s.left))}</b></span>
    <span class="acts"><button class="sm g" type="button" data-pay="${emp.id}">💵 صرف الراتب</button><button class="sm" type="button" data-x="adv" data-e="${emp.id}">سلفة</button><button class="sm" type="button" data-x="bonus" data-e="${emp.id}">مكافأة</button><button class="sm" type="button" data-x="ded" data-e="${emp.id}">خصم</button><button class="sm" type="button" data-ee="${emp.id}">تعديل</button></span>
    <div id="ex_${emp.id}" style="grid-column:1/-1"></div>
    ${s.it.length?`<details style="grid-column:1/-1"><summary>حركات الشهر (${s.it.length})</summary>${s.it.map(x=>`<div class="row" style="font-size:14px;padding:4px 0"><span style="flex:1">${fmt(x.t)} · ${TY[x.type]}${x.note?" · "+esc(x.note):""}</span><b>${money(x.amount)}</b><button class="sm r" type="button" data-xd="${esc(x.key)}" style="min-height:30px">حذف</button></div>`).join("")}</details>`:""}</div>`}).join(""):'<p class="mut">أضف الموظفين من تحت.</p>'}</div>
  <form class="card" id="empF" style="display:grid;gap:10px"><h2>${ed?"تعديل "+esc(ed.name):"موظف جديد"}</h2>
    <div class="f"><label>الاسم<input id="e_name" required maxlength="40" value="${ed?esc(ed.name):""}"></label><label>الوظيفة<input id="e_role" maxlength="30" value="${ed?esc(ed.role||""):""}" placeholder="خيّاط، قصّاص، مكوى…"></label><label>الراتب الشهري (ريال)<input id="e_sal" inputmode="decimal" dir="ltr" value="${ed?ed.salary||"":""}"></label><label>الجوال<input id="e_ph" inputmode="tel" dir="ltr" value="${ed?esc(ed.phone||""):""}"></label></div>
    ${ed?`<label class="chk"><input type="checkbox" id="e_act" ${ed.active!==false?"checked":""}> على رأس العمل</label>`:""}
    <div class="row"><button class="btn" style="flex:1">${ed?"حفظ":"أضف الموظف"}</button>${ed?'<button class="sm" type="button" id="e_x">إلغاء</button><button class="sm r" type="button" id="e_del">حذف</button>':""}</div><div class="msg" id="e_msg"></div></form>
  ${E.emps.some(x=>x.active===false)?`<div class="card mut">موظفين سابقين: ${E.emps.filter(x=>x.active===false).map(x=>`<button class="sm" type="button" data-ee="${x.id}">${esc(x.name)}</button>`).join(" ")}</div>`:""}
  <p class="mut" style="font-size:13px">السلفة وصرف الراتب ينقيدون مصروف في الحسابات لحالهم. المكافأة والخصم يأثرون على الكشف بس، وينصرفون مع الراتب.</p></div>`;
  $("e_m").onchange=ev=>{if(ev.target.value){E.month=ev.target.value;loadEmp()}};
  $("empF").onsubmit=async ev=>{ev.preventDefault();ST().say("e_msg","لحظة…");
    try{await ST().api("emp-save",{emp:{id:ed?ed.id:undefined,name:$("e_name").value,role:$("e_role").value,salary:num($("e_sal").value),phone:$("e_ph").value,active:ed?$("e_act").checked:true}});E.edit=null;loadEmp()}catch(er){ST().say("e_msg",er.message,true)}};
  if($("e_x"))$("e_x").onclick=()=>{E.edit=null;drawEmp()};
  if($("e_del"))$("e_del").onclick=async()=>{if(!confirm("حذف الموظف؟ (حركاته السابقة تبقى في الحسابات)"))return;await ST().api("emp-del",{id:ed.id});E.edit=null;loadEmp()};
  $("empRoot").querySelector(".adm").onclick=async ev=>{const b=ev.target.closest("button");if(!b)return;const d=b.dataset;
    if(d.ee){E.edit=E.emps.find(x=>x.id===d.ee);drawEmp();$("empF").scrollIntoView({behavior:"smooth"});return}
    if(d.xd){if(!confirm("حذف الحركة؟ (لو لها قيد في الحسابات ينحذف معها)"))return;try{await ST().api("empx-del",{key:d.xd});loadEmp()}catch(er){alert(er.message)}return}
    if(d.pay||d.x){const id=d.pay||d.e,type=d.pay?"paid":d.x,emp=E.emps.find(x=>x.id===id),s=sheet(emp),box=$("ex_"+id);
      box.innerHTML=`<form class="row" style="flex-wrap:wrap;gap:6px;margin-top:8px"><b style="width:100%">${TY[type]} · ${esc(emp.name)}</b><input name="a" inputmode="decimal" dir="ltr" placeholder="المبلغ" value="${type==="paid"&&s.left>0?s.left:""}" style="flex:1;min-width:100px" required>${type==="adv"||type==="paid"?`<select name="me" style="width:auto">${METHODS.map(x=>"<option>"+x+"</option>").join("")}</select>`:""}<input name="n" placeholder="ملاحظة" style="flex:2;min-width:120px"><button class="sm g">سجّل</button><button class="sm" type="button" onclick="this.closest('form').remove()">إلغاء</button></form>`;
      box.querySelector("form").onsubmit=async fe=>{fe.preventDefault();const f=new FormData(fe.target);
        try{await ST().api("empx-add",{item:{emp:id,month:E.month,type,amount:num(f.get("a")),method:f.get("me")||"نقد",note:f.get("n")}});loadEmp()}catch(er){alert(er.message)}}}}}
window.ADM={loadInv,loadEmp,inv:()=>INV};
})();
