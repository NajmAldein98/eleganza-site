/* القماش الحي: كل قماش يتنفس بهدوء، ويتموج وينثني تحت الإصبع. رسّام واحد يخدم كل الأقمشة. */
(()=>{const RM=matchMedia("(prefers-reduced-motion: reduce)").matches;const gc=document.createElement("canvas"),gl=gc.getContext("webgl",{antialias:false,preserveDrawingBuffer:true});if(!gl)return;
const V="attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}";
const F=`precision highp float;uniform vec2 R;uniform vec3 C;uniform float T,S,Z;uniform vec4 Q[6];uniform vec3 M;
float h(vec2 p){float f=sin(p.x*3.1+p.y*1.3+T*.55+S)*.026+sin(p.x*1.4-p.y*3.7-T*.4+S*2.)*.02+sin((p.x+p.y)*6.+T*.7+S)*.007;
 for(int i=0;i<6;i++){float a=T-Q[i].z;if(Q[i].w>0.&&a<2.6){float d=distance(p,Q[i].xy);f+=Q[i].w*.024*exp(-a*1.9)*exp(-pow((d-a*.75)*4.2,2.))*cos((d-a*.75)*17.);}}
 float m=distance(p,M.xy);f-=M.z*.085*exp(-m*m*26.);f+=M.z*.03*exp(-pow((m-.3)*8.,2.));return f;}
void main(){vec2 p=gl_FragCoord.xy/R.y;float e=.006;float a=h(p),b=h(p+vec2(e,0.)),c=h(p+vec2(0.,e));vec3 n=normalize(vec3(a-b,a-c,e*.9));
 vec2 q=(p+n.xy*.02)*Z;float w=sin(q.x*6.2832)*.5+.5,v=sin(q.y*6.2832)*.5+.5,ck=step(.5,fract((floor(q.x)+floor(q.y))*.5));float tx=mix(w,v,ck);
 vec3 l=normalize(vec3(-.45,.62,.62));float df=max(dot(n,l),0.),sp=pow(max(dot(reflect(-l,n),vec3(0.,0.,1.)),0.),22.);
 float lu=dot(C,vec3(.3,.59,.11));vec3 k=C*(.42+.86*df)*(.93+.07*tx)+sp*mix(.2,.12,lu);k-=(1.-smoothstep(.0,.9,n.z))*.1;gl_FragColor=vec4(k,1.);}`;
const sh=(t,s)=>{const o=gl.createShader(t);gl.shaderSource(o,s);gl.compileShader(o);return o},pr=gl.createProgram();gl.attachShader(pr,sh(gl.VERTEX_SHADER,V));gl.attachShader(pr,sh(gl.FRAGMENT_SHADER,F));gl.linkProgram(pr);if(!gl.getProgramParameter(pr,gl.LINK_STATUS))return;gl.useProgram(pr);
gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),gl.STATIC_DRAW);gl.enableVertexAttribArray(0);gl.bindAttribLocation(pr,0,"p");gl.vertexAttribPointer(gl.getAttribLocation(pr,"p"),2,gl.FLOAT,false,0,0);
const U=n=>gl.getUniformLocation(pr,n),u={R:U("R"),C:U("C"),T:U("T"),S:U("S"),Q:U("Q"),M:U("M"),Z:U("Z")};const A=new Set();let raf=0,last=0;const t0=performance.now(),now=()=>(performance.now()-t0)/1000+10;
const io=new IntersectionObserver(es=>{es.forEach(e=>{const c=e.target._c;if(c){c.on=e.isIntersecting;if(c.on&&!c.seen){c.seen=1;c.q[0]=[.2,.3,now()+.25,.9]}}});go()},{threshold:.05});
function add(el,z){if(el._c)return;const cv=document.createElement("canvas");cv.className="clo";cv.setAttribute("aria-hidden","true");el.append(cv);const c={el,cv,x:cv.getContext("2d"),z,s:A.size*1.7,q:Array.from({length:6},()=>[0,0,-9,0]),k:0,m:[.5,.5,0],tm:0,lx:0,ly:0,dist:0};el._c=c;A.add(c);
 const at=e=>{const r=el.getBoundingClientRect();return[(e.clientX-r.left)/r.height,1-(e.clientY-r.top)/r.height]};
 el.addEventListener("pointerdown",e=>{const[a,b]=at(e);c.m=[a,b,c.m[2]];c.tm=1;c.dist=0;c.lx=e.clientX;c.ly=e.clientY;c.q[c.k++%6]=[a,b,now(),1]});
 el.addEventListener("pointermove",e=>{const[a,b]=at(e);c.m[0]=a;c.m[1]=b;c.tm=1;const d=Math.hypot(e.clientX-c.lx,e.clientY-c.ly);if(d>34){c.dist+=d;c.lx=e.clientX;c.ly=e.clientY;c.q[c.k++%6]=[a,b,now(),Math.min(1,.35+d/60)]}});
 ["pointerup","pointerleave","pointercancel"].forEach(k=>el.addEventListener(k,()=>c.tm=0));
 el.addEventListener("click",e=>{if(c.dist>24){e.preventDefault();e.stopPropagation();c.dist=0}},true);io.observe(el)}
function paint(c){const r=c.el.getBoundingClientRect(),D=Math.min(devicePixelRatio||1,2),w=Math.round(r.width*D),h=Math.round(r.height*D);if(!w||!h)return;if(c.cv.width!==w||c.cv.height!==h){c.cv.width=w;c.cv.height=h}if(gc.width<w||gc.height<h){gc.width=Math.max(gc.width,w);gc.height=Math.max(gc.height,h)}
 c.m[2]+=(c.tm-c.m[2])*.12;const m=getComputedStyle(c.el).backgroundColor.match(/[\d.]+/g)||[200,200,200];gl.viewport(0,0,w,h);gl.uniform2f(u.R,w,h);gl.uniform3f(u.C,m[0]/255,m[1]/255,m[2]/255);gl.uniform1f(u.T,now());gl.uniform1f(u.S,c.s);gl.uniform1f(u.Z,r.height/c.z);gl.uniform4fv(u.Q,new Float32Array(c.q.flat()));gl.uniform3f(u.M,...c.m);gl.drawArrays(gl.TRIANGLES,0,3);c.x.drawImage(gc,0,gc.height-h,w,h,0,0,w,h)}
function loop(t){raf=0;let any=false;A.forEach(c=>{if(!c.el.isConnected){A.delete(c);return}if(c.on)any=true});if(!any||document.hidden)return;if(t-last>30){last=t;A.forEach(c=>c.on&&paint(c))}if(!RM)raf=requestAnimationFrame(loop)}
function go(){if(!raf)raf=requestAnimationFrame(loop)}document.addEventListener("visibilitychange",go);
const g=document.getElementById("fgrid"),z=document.getElementById("zTex"),scan=()=>{g&&g.querySelectorAll(".tex").forEach(e=>add(e,3.2))};if(g){scan();new MutationObserver(scan).observe(g,{childList:true})}if(z){add(z,6);new MutationObserver(()=>{const c=z._c;c.seen=0;c.q[0]=[.3,.5,now()+.2,1];go()}).observe(z,{attributes:true,attributeFilter:["style"]})}})();
