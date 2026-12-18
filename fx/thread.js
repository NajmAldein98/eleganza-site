/* الخيط الحي: خيط ذهبي يخيط الصفحة مع النزول، يثبّت زر بين كل قسمين، ويختم برسم التاج. لوحة وحدة ثابتة ترسم الجزء الظاهر بس. */
(()=>{const main=document.querySelector("main"),foot=document.querySelector("footer");if(!main||!foot)return;
const RM=matchMedia("(prefers-reduced-motion: reduce)").matches;
const end=document.createElement("section");end.className="cend";end.setAttribute("aria-hidden","true");end.innerHTML='<div class="cbox"><img src="img/crown-gem.png" alt="" loading="lazy"><i></i></div>';foot.before(end);
const box=end.firstChild,cv=document.createElement("canvas");cv.className="thr";cv.setAttribute("aria-hidden","true");document.body.append(cv);
const cx=cv.getContext("2d");let W=0,H=0,D=1,P=[],LEN=[],B=[],iE=0,total=0,cur=0,raf=0,maxS=1,yE=0;
const CR="22 189 22 60|40 63 78 92 90 145|112 130 130 105 132 84|134 105 153 130 175 145|187 92 225 63 243 60|243 189 22 189|22 207 243 207|243 232 22 232|22 207";
function bez(a,b,c,d,n,out){for(let i=1;i<=n;i++){const t=i/n,u=1-t;out.push([u*u*u*a[0]+3*u*u*t*b[0]+3*u*t*t*c[0]+t*t*t*d[0],u*u*u*a[1]+3*u*u*t*b[1]+3*u*t*t*c[1]+t*t*t*d[1]])}}
function seg(a,b,out){const n=Math.max(1,Math.round(Math.hypot(b[0]-a[0],b[1]-a[1])/5));for(let i=1;i<=n;i++)out.push([a[0]+(b[0]-a[0])*i/n,a[1]+(b[1]-a[1])*i/n])}
function build(){W=document.documentElement.clientWidth;H=innerHeight;D=Math.min(devicePixelRatio||1,2);cv.width=W*D;cv.height=H*D;
 const sy=scrollY,m=W<700?9:Math.min(46,W*.026),rtl=document.documentElement.dir!=="ltr";let side=rtl?1:0;const X=s=>s?W-m:m;
 const S=[...main.children].filter(e=>e.tagName==="SECTION"&&e.offsetHeight>60).map(e=>e.getBoundingClientRect().top+sy);const hero=main.querySelector(".hero");
 const y0=hero?hero.getBoundingClientRect().bottom+sy-H*.3:200;const pts=[[X(side),y0]];const marks=[];
 for(const y of S.filter(y=>y>y0+140)){const a=pts[pts.length-1],p=[X(side),y-34];seg(a,p,pts);side=1-side;const q=[X(side),y+34];const i0=pts.length;bez(p,[p[0],y+18],[q[0],y-18],q,Math.max(20,Math.round(W/7)),pts);marks.push((i0+pts.length)>>1)}
 const r=box.getBoundingClientRect(),bx=r.left,by=r.top+sy,k=r.width/256,C=(x,y)=>[bx+x*k,by+y*k];yE=end.getBoundingClientRect().top+sy;
 const a=pts[pts.length-1];seg(a,[a[0],yE+20],pts);iE=pts.length-1;const z=pts[iE];bez(z,[z[0],by+150*k],[C(side?300:-44,215)[0],C(0,215)[1]],C(side?243:22,189),40,pts);
 /* التاج: الجسم، ثم القاعدة، ثم الساق والألماسة */
 const L=p=>seg(pts[pts.length-1],C(...p),pts),Z=(b,c,d)=>bez(pts[pts.length-1],C(...b),C(...c),C(...d),26,pts);
 if(side){L([22,189]);L([22,60]);Z([60,66],[88,100],[90,145]);Z([112,130],[131,108],[132,84]);Z([134,108],[153,130],[175,145]);Z([177,100],[205,66],[243,60]);L([243,189])}
 else{L([243,189]);L([243,60]);Z([205,66],[177,100],[175,145]);Z([153,130],[134,108],[132,84]);Z([131,108],[112,130],[90,145]);Z([88,100],[60,66],[22,60]);L([22,189])}
 if(side){L([243,207]);L([22,207]);L([22,232]);L([243,232]);L([243,207]);L([175,207]);}else{L([22,207]);L([243,207]);L([243,232]);L([22,232]);L([22,207]);L([90,207])}
 Z([132,200],[132,150],[132,84]);L([132,50]);
 P=pts;LEN=new Float32Array(P.length);for(let i=1;i<P.length;i++)LEN[i]=LEN[i-1]+Math.hypot(P[i][0]-P[i-1][0],P[i][1]-P[i-1][1]);total=LEN[P.length-1];B=marks.map(i=>i);maxS=Math.max(1,document.documentElement.scrollHeight-H);go()}
function goal(){const s=scrollY;if(RM)return total;const sE=Math.min(maxS-1,Math.max(0,yE+20-H*.62));if(s<=sE){const y=s+H*.62;let a=0,b=iE;while(a<b){const c=(a+b)>>1;P[c][1]<y?a=c+1:b=c}return a?LEN[a]:0}
 const t=Math.min(1,(s-sE)/Math.max(1,(maxS-sE)*.94));return LEN[iE]+(total-LEN[iE])*t}
function draw(){const s=scrollY;cx.setTransform(D,0,0,D,0,0);cx.clearRect(0,0,W,H);cx.translate(0,-s);cx.lineCap="round";const w=W<700?2.4:3;
 const vis=y=>y>s-60&&y<s+H+60;let a=-1;
 const run=(dx,dy,st,lw)=>{cx.beginPath();let pen=false;for(let i=1;i<P.length;i++){if(LEN[i]>cur)break;const on=LEN[i]%21<13&&vis(P[i][1]);if(on){if(!pen)cx.moveTo(P[i-1][0]+dx,P[i-1][1]+dy);cx.lineTo(P[i][0]+dx,P[i][1]+dy)}pen=on}cx.strokeStyle=st;cx.lineWidth=lw;cx.stroke()};
 run(.8,1.8,"rgba(0,0,0,.38)",w);run(0,0,"#B88F3E",w);run(-.3,-.6,"#F1DDA6",w*.34);
 for(const i of B){if(!vis(P[i][1]))continue;const t=Math.min(1,(cur-LEN[i])/90);if(t<=0)continue;button(P[i][0],P[i][1],t)}
 /* الإبرة */
 let i=1;while(i<P.length-1&&LEN[i]<cur)i++;const p=P[i],o=P[Math.max(0,i-3)];if(cur<total-2&&cur>2&&vis(p[1])){needle(p[0],p[1],Math.atan2(p[1]-o[1],p[0]-o[0]))}
 end.classList.toggle("done",cur>=total-3)}
function button(x,y,t){const e=1+2.7*Math.pow(t-1,3)+1.7*Math.pow(t-1,2),r=(W<700?12:15)*e;cx.save();cx.translate(x,y);cx.rotate((1-t)*2.4);cx.fillStyle="rgba(0,0,0,.35)";cx.beginPath();cx.arc(1.5,3,r,0,7);cx.fill();
 const g=cx.createRadialGradient(-r*.4,-r*.5,1,0,0,r);g.addColorStop(0,"#F6E6BC");g.addColorStop(.55,"#C6A258");g.addColorStop(1,"#80602A");cx.fillStyle=g;cx.beginPath();cx.arc(0,0,r,0,7);cx.fill();cx.strokeStyle="rgba(70,48,14,.55)";cx.lineWidth=1;cx.beginPath();cx.arc(0,0,r*.72,0,7);cx.stroke();
 const h=r*.27;cx.fillStyle="#3b2a0d";for(const[a,b]of[[1,1],[1,-1],[-1,1],[-1,-1]]){cx.beginPath();cx.arc(a*h,b*h,r*.1,0,7);cx.fill()}if(t>.6){cx.strokeStyle="#FBEFCB";cx.lineWidth=r*.12;cx.beginPath();cx.moveTo(-h,-h);cx.lineTo(h,h);cx.moveTo(h,-h);cx.lineTo(-h,h);cx.stroke()}cx.restore()}
function needle(x,y,a){cx.save();cx.translate(x,y);cx.rotate(a);const L=W<700?38:50;cx.shadowColor="rgba(0,0,0,.45)";cx.shadowBlur=5;cx.shadowOffsetY=3;const g=cx.createLinearGradient(0,-3,0,3);g.addColorStop(0,"#fff");g.addColorStop(.5,"#BFC4C9");g.addColorStop(1,"#6d7277");cx.fillStyle=g;cx.beginPath();cx.moveTo(-4,0);cx.quadraticCurveTo(0,-3.2,9,-2.4);cx.lineTo(L,0);cx.lineTo(9,2.4);cx.quadraticCurveTo(0,3.2,-4,0);cx.fill();cx.shadowColor="transparent";cx.fillStyle="#2a2417";cx.beginPath();cx.ellipse(3.5,0,4,.95,0,0,7);cx.fill();cx.restore()}
function tick(){raf=0;const g=goal(),d=g-cur;if(Math.abs(d)>.6){cur+=RM?d:d*(Math.abs(d)>4000?.5:.13);draw();raf=requestAnimationFrame(tick)}else{cur=g;draw()}}
function go(){if(!raf)raf=requestAnimationFrame(tick)}
addEventListener("scroll",go,{passive:true});let to=0,h0=0;const re=()=>{clearTimeout(to);to=setTimeout(build,180)};addEventListener("resize",re);
new ResizeObserver(()=>{const h=document.documentElement.scrollHeight;if(Math.abs(h-h0)>4){h0=h;re()}}).observe(document.body);build()})();
