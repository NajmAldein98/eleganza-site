/* النسخ الاحتياطي اليومي والاسترجاع — للمدير فقط */
(()=>{
const SF=window.STAFF;if(!SF)return;
const $=i=>document.getElementById(i),{api,esc,say}=SF;
const KIND={daily:"يومية",manual:"يدوية",safety:"نسخة أمان قبل استرجاع"};
const when=t=>new Date(t).toLocaleString("ar-SA-u-ca-gregory-nu-latn",{timeZone:"Asia/Riyadh",weekday:"long",day:"numeric",month:"long",hour:"numeric",minute:"2-digit"});
let L=[],cur=null,busy=false;
const msg=(t,b)=>say("abk_msg",t,b);
async function load(){
  if(SF.role()==="staff")return;
  try{const r=await api("backup-list");L=r.list;pc(r.pc)}catch(e){$("abk").innerHTML='<p class="mut">'+esc(e.message)+"</p>";return}
  draw()}
function draw(){
  const last=L.find(m=>m.kind!=="safety"),old=!last||Date.now()-last.at>36*36e5;
  $("abk").innerHTML=(last?`<p style="margin:0 0 8px"><span class="pill ${old?"late":"ok"}">${old?"متأخرة":"سليمة"}</span> آخر نسخة: ${when(last.at)}<br><span class="mut" style="font-size:13px">${last.orders} طلب · ${last.files} ملف عميل · ${last.cards} بطاقة ولاء</span></p>`:'<p class="mut">ما فيه نسخة للحين. اضغط «انسخ الآن» لأول نسخة.</p>')+
    (L.length?`<label>استرجاع من نسخة<select id="abk_s"><option value="">اختر النسخة</option>${L.map(m=>`<option value="${esc(m.id)}">${when(m.at)} (${KIND[m.kind]})</option>`).join("")}</select></label>`:"");
  if($("abk_s"))$("abk_s").onchange=e=>{cur=e.target.value;$("abk_d").innerHTML="";if(cur)show()}}
function pc(k){$("abk_off").classList.toggle("hide",!k);$("abk_pc").textContent=!k?"غير مفعّلة. اضغط الزر لمفتاح تلصقه في ملف الكمبيوتر أول مرة.":k.last?"شغالة. آخر تنزيل: "+when(k.last):"المفتاح جاهز، والكمبيوتر ما نزّل شيء للحين."}
$("abk_key").onclick=()=>lock(async()=>{const {key}=await api("backup-key-new");await load();$("abk_kv").innerHTML=`<label style="margin-top:8px">انسخ المفتاح والصقه في ملف الكمبيوتر. يظهر مرة وحدة بس.<input id="abk_kx" readonly dir="ltr" value="${esc(key)}"></label>`;$("abk_kx").onclick=e=>e.target.select()});
$("abk_off").onclick=()=>lock(async()=>{await api("backup-key-off");$("abk_kv").innerHTML="";await load()});
async function make(safety){for(let i=0;i<40;i++){const r=await api("backup-run",{safety});if(r.done)return r.meta;msg("جاري النسخ… لا تسكّر الصفحة")}throw new Error("أخذت وقت طويل، جرّب مرة ثانية")}
async function lock(f){if(busy)return;busy=true;$("abk_run").disabled=true;document.querySelectorAll("#abk_d button,#abk_s").forEach(b=>b.disabled=true);
  try{await f()}catch(e){msg(e.message,true)}finally{busy=false;$("abk_run").disabled=false;document.querySelectorAll("#abk_d button,#abk_s").forEach(b=>b.disabled=false)}}
$("abk_run").onclick=()=>lock(async()=>{msg("جاري النسخ…");const m=await make(false);await load();$("abk_d").innerHTML="";msg("انحفظت النسخة وانفحصت ✓ ("+m.n+" سجل)")});
async function show(){const id=cur;msg("أقارن النسخة بالبيانات الحالية…");let r;try{r=await api("backup-missing",{id})}catch(e){msg(e.message,true);return}if(id!==cur)return;msg("");
  $("abk_d").innerHTML=`<div class="sub"><h3>سجلات انحذفت بعد هذي النسخة (${r.total})</h3>${r.items.length?`<p class="mut" style="font-size:13px;margin:0 0 6px">اختر اللي تبي ترجعه. ما يتغير أي سجل موجود. لو غيّرت رقم طلب أو تاريخ قيد، القديم يطلع هنا كأنه محذوف، فلا ترجعه.</p><div style="max-height:260px;overflow:auto">${r.items.map(x=>`<label class="chk" style="padding:8px 0;border-bottom:1px solid var(--line)"><input type="checkbox" value="${esc(x.key)}"><span><span class="mut">${esc(x.type)}</span> ${esc(x.label)}</span></label>`).join("")}</div><button class="sm g" type="button" id="abk_some" style="margin-top:10px">رجّع المختار</button>`:'<p class="mut" style="margin:0">ما فيه شيء محذوف.</p>'}</div>
  <details class="sub"><summary>استرجاع كامل للبرنامج</summary><p style="margin:8px 0">يرجّع كل البيانات مثل ما كانت في ${when(r.meta.at)}. أي طلب أو دفعة أو تعديل بعد هذا الوقت يختفي${r.added?`، ومنها <b>${r.added}</b> طلب أو ملف أو بطاقة جديدة`:""}. قبلها ناخذ نسخة أمان من الوضع الحالي، وتقدر ترجع لها. لا أحد يستخدم البرنامج وقت الاسترجاع.</p>
  <label>رمز المالك<input id="abk_c" type="password" inputmode="numeric" maxlength="12" dir="ltr" autocomplete="off"></label><button class="sm r" type="button" id="abk_all" style="margin-top:10px">رجّع كل البيانات</button></details>`;
  if($("abk_some"))$("abk_some").onclick=()=>{const keys=[...document.querySelectorAll("#abk_d input:checked")].map(x=>x.value);if(!keys.length)return msg("اختر سجل واحد على الأقل",true);
    if(keys.length>100)return msg("اختر ١٠٠ سجل كحد أقصى في المرة",true);
    lock(async()=>{msg("لحظة…");const x=await api("backup-restore-some",{id,keys});await show();msg("رجع "+x.added+" سجل مع المرتبط فيه ✓ حدّث الصفحة عشان يظهر")})};
  $("abk_all").onclick=()=>lock(async()=>{const code=$("abk_c").value.trim();if(!code)throw new Error("اكتب رمز المالك");
    const {pass}=await api("backup-restore-auth",{id,code});msg("آخذ نسخة أمان أول… لا تسكّر الصفحة");const s=await make(true);
    msg("جاري الاسترجاع… لا تسكّر الصفحة");let n=0;for(let i=0;;i++){const x=await api("backup-restore-all",{id,pass,safety:s.id});n+=x.changed;if(x.done)break;if(i>60)throw new Error("ما اكتمل الاسترجاع. اضغط الزر مرة ثانية ويكمل");msg("جاري الاسترجاع… "+n+" سجل")}
    await load();$("abk_d").innerHTML="";cur=null;msg("اكتمل الاسترجاع ✓ تغيّر "+n+" سجل. حدّث الصفحة")})}
const c=$("setC");let seen=false;new IntersectionObserver(x=>{if(x.some(y=>y.isIntersecting)&&!seen){seen=true;load()}}).observe($("abk"));
})();
