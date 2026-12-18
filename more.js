/* يجمع الأقسام الطويلة (مستشار القماش، الهدية، الأذواق، السياسة) في قائمة تنفتح عند الضغط. الروابط مثل #gift تفتح قسمها لحالها. */
(()=>{const $=i=>document.getElementById(i),en=()=>document.documentElement.lang==="en";
const T={k:["وش تحتاج اليوم؟","What do you need today?"],quiz:["وش القماش اللي يناسبك؟","Which fabric suits you?","أربعة أسئلة ونرشّح لك","Four questions, one pick"],gift:["أهدِ ثوبًا","Gift a thobe","والمقاس علينا","We handle the fitting"],prefs:["علّمنا ذوقك","Tell us your taste","توصلك الأخبار اللي تناسبك بس","Only news that suits you"],policy:["التعديل والاستبدال","Alterations & returns","سياستنا كاملة","Our full policy"]};
const faq=$("faq");if(!faq)return;
const sec=document.createElement("section");sec.className="band svc";sec.id="services";sec.innerHTML='<div class="wrap"><h2></h2><ul class="sl"></ul></div>';faq.before(sec);const ul=sec.querySelector("ul");
for(const id of ["quiz","gift","prefs","policy"]){const el=id==="policy"?$("pol"):$(id);if(!el)continue;
 const li=document.createElement("li");li.innerHTML='<button type="button" aria-expanded="false"><span><b></b><small></small></span><i aria-hidden="true"></i></button><div class="bdy"></div>';li.dataset.k=id;
 li.lastChild.append(el);li.firstChild.onclick=()=>open(id,li.firstChild.getAttribute("aria-expanded")!=="true");ul.append(li)}
if($("policy"))$("policy").remove();
function open(id,on,go){[...ul.children].forEach(l=>{const y=on&&l.dataset.k===id;l.firstChild.setAttribute("aria-expanded",String(y));l.lastChild.classList.toggle("open",y);if(y){l.querySelectorAll(".rv").forEach(x=>x.classList.add("in"));if(go)setTimeout(()=>l.scrollIntoView({behavior:"smooth",block:"start"}),60)}})}
function txt(){const e=en()?1:0;sec.querySelector("h2").textContent=T.k[e];[...ul.children].forEach(l=>{const t=T[l.dataset.k];l.querySelector("b").textContent=t[e];l.querySelector("small").textContent=t[2+e]})}
const st=$("story"),jn=$("journey");if(st&&jn)st.after(jn);
txt();new MutationObserver(txt).observe(document.documentElement,{attributes:true,attributeFilter:["lang"]});
const h=()=>{const k=location.hash.slice(1);if(T[k]&&k!=="k")open(k,true,true)};addEventListener("hashchange",h);document.addEventListener("click",e=>{const a=e.target.closest('a[href^="#"]');if(a&&T[a.hash.slice(1)])setTimeout(()=>open(a.hash.slice(1),true,true),0)});h();
})();

/* فيديو الواجهة: ينتظر نهاية الافتتاحية، ويتوقف خارج الشاشة */
(()=>{const v=document.getElementById("hv");if(!v)return;if(matchMedia("(prefers-reduced-motion: reduce)").matches||(navigator.connection&&navigator.connection.saveData))return;let on=false;const go=()=>{on&&!document.getElementById("intro")?v.play().catch(()=>{}):v.pause()};
new IntersectionObserver(e=>{on=e[0].isIntersecting;go()},{threshold:.1}).observe(v);new MutationObserver(go).observe(document.body,{childList:true});document.addEventListener("visibilitychange",()=>document.hidden?v.pause():go())})();
