/* قواعد رسائل التأكيد لصفحة الفريق */
(()=>{
const C=window.ELGCONFIRM;if(!C)return;
const g=id=>document.getElementById(id);
const val=id=>{const e=g(id);return e?String(e.value||"").trim():""};
const SF=()=>window.STAFF||{};const ord=b=>((SF().orders&&SF().orders())||[]).find(x=>x.id===b.dataset.id)||null;
const D={danger:true},S={on:"submit"};
const amt=v=>(Math.round((Number(String(v).replace(/[^\d.]/g,""))||0)*100)/100).toLocaleString("en-US")+" ريال";
C.add(
["#abk_key",()=>"إنشاء مفتاح جديد للكمبيوتر؟\nلو فيه مفتاح قديم يتوقف."],
["#abk_off",()=>"إيقاف مفتاح الكمبيوتر؟\nيتوقف التنزيل اليومي، والملفات اللي نزلت تبقى عندك.",D],
["#abk_some",()=>"ترجيع السجلات المختارة ("+document.querySelectorAll("#abk_d input:checked").length+")؟\nما يتغير أي سجل موجود."],
["#abk_all",()=>"استرجاع كامل للبرنامج؟\nكل اللي انضاف أو تعدّل بعد هذي النسخة يختفي. ناخذ نسخة أمان قبل ما نبدأ.",D],
/* ===== الحذف ===== */
['[data-a="del"]',b=>{const o=ord(b);if(!o)return "حذف الطلب نهائياً؟";const np=(o.pays||[]).filter(p=>p.key).length;
  return "حذف الطلب #"+o.id+" ("+o.name+") نهائياً؟"+(np?"\n• تنحذف دفعاته من الحسابات ("+np+")":"")+(o.invM?"\n• يرجع "+o.invM+" م من القماش للمخزون":"")+"\nما تقدر تتراجع بعد الحذف."},D],
['#o_pays [data-pt]',"حذف هذي الدفعة من الطلب؟\nتنحذف من الحسابات كمان.",D],
['[data-del]',"حذف هذا القيد من الحسابات نهائياً؟",D],
['[data-ac="billDel"]',b=>{const n=b.closest(".br").querySelector(".bn").value;return "حذف فاتورة «"+(n||"بدون اسم")+"» من القائمة؟\nتنحذف نهائياً لما تضغط «حفظ»."},D],
['[data-bu]',"التراجع عن دفع هالفاتورة؟\nينحذف قيدها من الحسابات.",D],
['[data-idel]',b=>{const it=(window.ADM&&ADM.inv()||[]).find(x=>x.id===b.dataset.idel);return "حذف قماش «"+(it?it.name:"")+"» من المخزون نهائياً؟"},D],
['#e_del',()=>"حذف الموظف «"+val("e_name")+"»؟\nحركاته السابقة تبقى في الحسابات.",D],
['[data-xd]',"حذف هذي الحركة؟\nلو لها قيد في الحسابات ينحذف معها.",D],
['[data-rq="rejected"]',"رفض طلب التطبيق هذا؟",D],
['#o_items [data-irm]',b=>"حذف «ثوب "+(Number(b.dataset.irm)+1)+"» من الطلب؟",D],
['#cItems [data-cdel]',b=>"حذف تكلفة «"+(b.closest('.cr').querySelector('.cn').value||'بدون اسم')+"»؟\nتنحذف نهائياً لما تضغط «حفظ التكاليف».",D],
['[data-cmdel]',b=>"حذف «"+b.dataset.cn+"» من ملف "+b.dataset.cmdel+"؟\nتنحذف مقاساته، وطلباته السابقة تبقى.",D],
['#cs_r .csx form:has([name=n])',f=>"إضافة «"+f.n.value.trim()+"» لملف العميل؟",S],
['#cs_r .csx form:has([name=code])',f=>"⚠️ حذف ملف العميل نهائياً؟\nتنحذف مقاساته وأفراده، وما تقدر ترجعه.",{on:"submit",danger:true}],
['#campR',"تصفير علامات «أُرسل ✓» في حملة الموسم؟",D],
['[data-a="undlv"]',"التراجع عن تسليم الطلب؟"],
/* ===== التغيير ===== */
['#of',()=>{const id=val("o_id"),p=val("o_pay");return (id?"حفظ التعديلات على الطلب #"+id+"؟":"تسجيل طلب جديد لـ«"+(val("o_name")||"العميل")+"»؟")+(Number(p)?"\n• دفعة "+amt(p)+(g("o_toacc")&&g("o_toacc").checked?" تنقيد في الحسابات":""):"")+(Number(val("o_invM"))&&!id?"\n• ينخصم "+val("o_invM")+" م من المخزون":"")},S],
['[data-a="next"],[data-a="prev"]',b=>{const o=ord(b);if(!o)return null;const to=o.stage+(b.dataset.a==="next"?1:-1);const st=((SF().stages&&SF().stages())||[])[to];return "نقل الطلب #"+o.id+" ("+o.name+") إلى مرحلة «"+(st||to)+"»؟"}],
['[data-a="dlv"]',b=>{const o=ord(b);if(!o)return "تأكيد تسليم الثوب للعميل؟";const left=SF().role&&SF().role()!=="staff"&&SF().bill?SF().bill(o).left:0;return "تأكيد تسليم الطلب #"+o.id+" لـ«"+o.name+"»؟"+(left>0?"\n⚠️ باقي عليه "+amt(left):"")}],
['[data-rq="confirmed"]',"تأكيد طلب التطبيق (اتفقت مع العميل على السعر)؟"],
['#st_save',"حفظ إعدادات المحل؟"],
['#scf',"تغيير رمز دخول الموظفين؟\nالموظفين يحتاجون الرمز الجديد.",S],
['#mform',"حفظ المقاسات؟\nتنحفظ في ملف العميل بدل القديمة.",S],
['#accF',()=>{const ed=g("accF").querySelector("h2").textContent.includes("تعديل"),inc=g("accF").querySelector(".seg .on.in");return ed?"حفظ التعديل على القيد؟":"تسجيل "+(inc?"دخل":"مصروف")+" بمبلغ "+amt(val("accAmt"))+"؟"},S],
['[data-ac="close"]',()=>val("clCount")===""?null:"تقفيل صندوق اليوم بمبلغ معدود "+amt(val("clCount"))+"؟"],
['[data-ac="target"]',()=>"حفظ هدف الشهر "+amt(val("tgAmt"))+"؟"],
['[data-ac="costs"]',"حفظ التكاليف؟\nتأثر على حساب ربح الطلبات الجديدة."],
['[data-ac="planSave"]',"حفظ الفواتير الثابتة والميزانيات ويوم الرواتب؟"],
['#invF',()=>"حفظ قماش «"+val("i_name")+"» في المخزون؟",S],
['[id^="mv_"] form',f=>{const n=f.querySelector('[name="m"]').value,inn=!!f.querySelector('[name="c"]');return (inn?"تسجيل توريد ":"تسجيل صرف ")+n+" م"+(inn&&Number(f.querySelector('[name="c"]').value)?"\n• ينقيد مصروف "+amt(f.querySelector('[name="c"]').value)+" في الحسابات":"")+"؟"},S],
['#empF',()=>"حفظ بيانات الموظف «"+val("e_name")+"»؟",S],
['[id^="ex_"] form',f=>{const t=f.querySelector("b").textContent;return "تسجيل "+t+" بمبلغ "+amt(f.querySelector('[name="a"]').value)+"؟"},S]
);
})();
