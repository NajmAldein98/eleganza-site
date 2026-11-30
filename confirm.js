/* رسالة تأكيد قبل أي حذف أو تغيير — إليغانزا
   كل صفحة تضيف قواعدها: ELGCONFIRM.add([[selector, رسالة أو دالة, {danger}]], ...)
   الدالة ترجع نص الرسالة، أو null لو ما يحتاج تأكيد */
(()=>{
const RULES=[];let pass=null;
const css=`#elgc{position:fixed;inset:0;z-index:99999;display:grid;place-items:center;background:rgba(0,0,0,.55);padding:20px;-webkit-backdrop-filter:blur(3px);backdrop-filter:blur(3px)}
#elgc .b{background:#1b1a17;color:#f3ede2;border:1px solid #b69a66;border-radius:20px;max-width:380px;width:100%;padding:22px 20px 16px;box-shadow:0 20px 60px rgba(0,0,0,.5);font:500 16px/1.7 "IBM Plex Sans Arabic",Tahoma,sans-serif;direction:rtl;text-align:right;animation:elgcIn .18s ease-out}
#elgc .t{font-weight:700;font-size:18px;margin-bottom:6px;display:flex;gap:8px;align-items:center}
#elgc .m{white-space:pre-line;color:#d9d1c3}
#elgc .r{display:flex;gap:10px;margin-top:18px}
#elgc button{flex:1;min-height:48px;border-radius:14px;font:700 16px "IBM Plex Sans Arabic",Tahoma,sans-serif;cursor:pointer;border:1px solid #4a453c;background:transparent;color:#f3ede2}
#elgc button.y{background:#b69a66;border-color:#b69a66;color:#111}#elgc.danger button.y{background:#a12a1f;border-color:#a12a1f;color:#fff}
@keyframes elgcIn{from{transform:scale(.94);opacity:0}to{transform:none;opacity:1}}`;
function ask(msg,danger){return new Promise(res=>{if(!document.getElementById("elgcS")){const s=document.createElement("style");s.id="elgcS";s.textContent=css;document.head.appendChild(s)}
  const w=document.createElement("div");w.id="elgc";if(danger)w.className="danger";
  w.innerHTML=`<div class="b" role="alertdialog" aria-modal="true"><div class="t">${danger?"🗑️ تأكيد الحذف":"✋ تأكيد"}</div><div class="m"></div><div class="r"><button class="y" type="button">${danger?"نعم، احذف":"نعم، أكّد"}</button><button class="n" type="button">إلغاء</button></div></div>`;
  w.querySelector(".m").textContent=msg;document.body.appendChild(w);const y=w.querySelector(".y");y.focus();
  const done=v=>{w.remove();document.removeEventListener("keydown",kd,true);res(v)};
  const kd=e=>{if(e.key==="Escape"){e.preventDefault();done(false)}};document.addEventListener("keydown",kd,true);
  y.onclick=()=>done(true);w.querySelector(".n").onclick=()=>done(false);w.onclick=e=>{if(e.target===w)done(false)}})}
function match(el,kind){for(const[sel,msg,opt]of RULES){const k=(opt&&opt.on)||"click";if(k!==kind)continue;const t=el.closest&&el.closest(sel);if(!t)continue;
  let m;try{m=typeof msg==="function"?msg(t):msg}catch(e){m=null}if(m)return{t,m,danger:!!(opt&&opt.danger)}}return null}
// الضغط على الأزرار
document.addEventListener("click",e=>{if(e.target.closest&&e.target.closest("#elgc"))return;const b=e.target.closest&&e.target.closest("button,a");if(!b)return;
  if(pass===b){pass=null;return}
  const r=match(b,"click");if(!r)return;e.preventDefault();e.stopImmediatePropagation();
  ask(r.m,r.danger).then(ok=>{if(ok){pass=b;window.__elgOK=1;b.click();setTimeout(()=>{window.__elgOK=0},0)}})},true);
// إرسال النماذج (زر الحفظ أو Enter)
document.addEventListener("submit",e=>{const f=e.target;if(pass===f){pass=null;return}
  const r=match(f,"submit");if(!r)return;e.preventDefault();e.stopImmediatePropagation();
  ask(r.m,r.danger).then(ok=>{if(ok){pass=f;window.__elgOK=1;f.requestSubmit?f.requestSubmit():f.dispatchEvent(new Event("submit",{cancelable:true,bubbles:true}));setTimeout(()=>{window.__elgOK=0},0)}})},true);
// تأكيدات المتصفح القديمة: لو أكّدها الشباك الجديد ما تطلع مرة ثانية
const nat=window.confirm.bind(window);window.confirm=m=>window.__elgOK?true:nat(m);
window.ELGCONFIRM={add:(...r)=>RULES.push(...r),ask};
})();
