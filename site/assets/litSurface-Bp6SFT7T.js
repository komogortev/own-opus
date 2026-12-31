import{at as Ce,R as re,a1 as xe,a as we,L as ye,j as g,Z as be,a7 as Le,m as se,l as de,M as he,V as Pe,s as De,D as Ne}from"./three.module-D6bGCKP-.js";import{p as w}from"./palette-D1ltlqD1.js";import{S as Ee,s as Se}from"./nearShadow-GNvwqoO0.js";import{p as $e,a as Oe}from"./propLook-CtyTRbBA.js";import{S as $,o as Re}from"./surfaces-Cnz_LIWl.js";import{R as F,C as G}from"./stationShape-BltogEum.js";import{S as Me,a as ke,b as He}from"./shipLamps-DEpLJoFD.js";const H=["plain","oak","linen","wool","carpet","plaster","brushed","tile","terry","planks"],Ft={oak:{layer:"oak",rough:.5,metal:0,tile:.62},planks:{layer:"planks",rough:.42,metal:0,tile:.9},lacquer:{layer:"plain",rough:.38,metal:0,tile:1},linen:{layer:"linen",rough:.92,metal:0,tile:.08},wool:{layer:"wool",rough:.96,metal:0,tile:.14},carpet:{layer:"carpet",rough:1,metal:0,tile:.22},terry:{layer:"terry",rough:1,metal:0,tile:.09},plaster:{layer:"plaster",rough:.88,metal:0,tile:.6},steel:{layer:"brushed",rough:.3,metal:1,tile:.2},chrome:{layer:"plain",rough:.1,metal:1,tile:1},ceramic:{layer:"plain",rough:.12,metal:0,tile:1},tile:{layer:"tile",rough:.2,metal:0,tile:.4},mirror:{layer:"plain",rough:.03,metal:1,tile:1},frost:{layer:"plain",rough:.45,metal:0,tile:1},paper:{layer:"plain",rough:.95,metal:0,tile:1}},oe=512,ie=256,N=(()=>{let e=20231;return Float32Array.from({length:ie*ie},()=>((e=e*16807%2147483647)-1)/2147483646)})();function f(e,t,a,o,i=0){const[l,n]=[e*a,t*o],[r,s]=[Math.floor(l),Math.floor(n)];let[c,p]=[l-r,n-s];c=c*c*(3-2*c),p=p*p*(3-2*p);const m=(R,L)=>N[((R%a+a)%a+i*37+((L%o+o)%o+i*91)*ie)%N.length],d=m(r,s)+(m(r+1,s)-m(r,s))*c,O=m(r,s+1)+(m(r+1,s+1)-m(r,s+1))*c;return d+(O-d)*p}const Ke=Math.PI*2,me=e=>.5+.5*Math.sin(e*Ke),le={oak:{deep:1.6,rule:(e,t)=>{const a=f(e,t,3,1,1)*.9+f(e,t,9,2,2)*.22,o=(e*15+a*2.6)%1,i=Math.pow(o,3),l=Math.max(0,f(e,t,170,7,3)-.66)*2.6,n=f(e,t,240,14,4)-.5;return[.6-l*.5-i*.12+n*.1,.06-i*.15-l*.24+n*.1+(f(e,t,4,1,5)-.5)*.16,i*.1+l*.25]}},linen:{deep:2.4,rule:(e,t)=>{const[a,o]=[Math.floor(e*64),Math.floor(t*64)],i=(a+o)%2===0,[l,n]=[e*64-a,t*64-o],[r,s]=[Math.sin(l*Math.PI),Math.sin(n*Math.PI)],c=i?f(e,t,64,9,1):f(e,t,9,64,2),p=i?r*(.55+.45*s):s*(.55+.45*r);return[p*(.75+c*.35),(p-.6)*.22+(c-.5)*.18,0]}},wool:{deep:3,rule:(e,t)=>{const a=me(e*26+t*26+(f(e,t,40,40,1)-.5)*.35),o=me(e*26-t*78),i=f(e,t,160,160,2);return[a*.7+o*.15+i*.25,(a-.5)*.26+(i-.5)*.25+(f(e,t,6,6,3)-.5)*.12,0]}},carpet:{deep:4,rule:(e,t)=>{const a=Math.floor(t*40),[o,i]=[e*40+a%2*.5,t*40],[l,n]=[o-Math.floor(o)-.5,i-a-.5],r=N[(Math.floor(o)%40*7+a*311)%N.length],s=Math.max(0,1-(l*l+n*n)*3.6),c=f(e,t,170,170,1);return[s*(.7+r*.3)+c*.25,(s-.6)*.5+(r-.5)*.24+(c-.5)*.2,0]}},terry:{deep:4,rule:(e,t)=>{const[a,o]=[f(e,t,60,60,1),f(e,t,120,120,2)];return[a*.7+o*.5,(a-.5)*.3+(o-.5)*.2,0]}},plaster:{deep:.8,rule:(e,t)=>[f(e,t,7,7,1)*.5+f(e,t,23,23,2)*.3+f(e,t,90,90,3)*.16,(f(e,t,5,5,4)-.5)*.02,(f(e,t,11,11,5)-.5)*.12]},brushed:{deep:.5,rule:(e,t)=>{const a=f(e,t,250,5,1);return[a,(a-.5)*.1,(a-.5)*.3]}},tile:{deep:5,rule:(e,t)=>{const a=Math.floor(t*4),o=(e*2+a%2*.5)%1,i=t*4-a,l=Math.min(Math.min(o,1-o)*.2,Math.min(i,1-i)*.1),n=Math.min(1,Math.max(0,(l-.0012)/.0025)),r=N[(Math.floor((e*2+a%2*.5)%2)*53+a*17)%N.length];return[n*n*(3-2*n),n>0?(r-.5)*.1:-.3,n>0?0:.6]}}};le.planks=le.oak;let Q=null;function Ge(e=oe){const t=new Uint8Array(e*e*4*H.length).fill(128),a=new Float32Array(e*e);return H.forEach((o,i)=>{const l=le[o];if(!l)return;const n=i*e*e*4;if(o==="planks")return void t.copyWithin(n,H.indexOf("oak")*e*e*4,(H.indexOf("oak")+1)*e*e*4);for(let r=0;r<e;r++)for(let s=0;s<e;s++){const[c,p,m]=l.rule((s+.5)/e,(r+.5)/e),d=r*e+s;a[d]=c,t[n+d*4+2]=Math.min(255,Math.max(0,Math.round((.5+p)*255))),t[n+d*4+3]=Math.min(255,Math.max(0,Math.round((.5+m*.5)*255)))}for(let r=0;r<e;r++)for(let s=0;s<e;s++){const c=a[r*e+(s+1)%e]-a[r*e+(s+e-1)%e],p=a[(r+1)%e*e+s]-a[(r+e-1)%e*e+s],m=Math.hypot(c*l.deep,p*l.deep,1),d=n+(r*e+s)*4;t[d]=Math.round((.5-c*l.deep/m/2)*255),t[d+1]=Math.round((.5-p*l.deep/m/2)*255)}}),t}function It(){if(Q)return Q;const e=new Ce(Ge(),oe,oe,H.length);return e.format=re,e.wrapS=e.wrapT=xe,e.minFilter=we,e.magFilter=ye,e.generateMipmaps=!0,e.anisotropy=4,e.needsUpdate=!0,Q=e}const K={fine:[512,512],wear:[256,256],sheet:[1024,512]},_e=8,M=e=>Math.min(255,Math.max(0,Math.round(e*255))),A=(e,t,a)=>{const o=Math.min(1,Math.max(0,(a-e)/(t-e)));return o*o*(3-2*o)},We=.085,h=.085,v=.535,W=.31,u=.915,x=.085,y=.5,Ve={T:[[0,u,.62,u],[W,0,W,.77]],E:[[h,0,h,1],[.24,u,.62,u],[.24,y,.54,y],[.24,x,.62,x]],R:[[h,0,h,1],[.24,u,.5,u],[v,.58,v,.87],[.24,y,.5,y],[.36,.36,.55,0]],N:[[h,0,h,1],[v,0,v,1],[.235,.9,.385,.1]],O:[[h,.1,h,.9],[v,.1,v,.9],[.2,u,.42,u],[.2,x,.42,x]],S:[[.12,u,.6,u],[h,.58,h,.87],[.12,y,.5,y],[v,.13,v,.42],[.02,x,.5,x]],P:[[h,0,h,1],[.24,u,.5,u],[v,.58,v,.87],[.24,y,.5,y]],F:[[h,0,h,1],[.24,u,.62,u],[.24,y,.54,y]],U:[[h,.13,h,1],[v,.13,v,1],[.2,x,.42,x]],L:[[h,0,h,1],[.24,x,.62,x]],A:[[h,0,h,.87],[v,0,v,.87],[.12,u,.5,u],[.24,.42,.38,.42]],I:[[W,0,W,1]],C:[[h,.13,h,.87],[.2,u,.62,u],[.2,x,.62,x]],V:[[.08,1,.24,.05],[.54,1,.38,.05]],"-":[[.12,y,.5,y]],0:[[h,.1,h,.9],[v,.1,v,.9],[.2,u,.42,u],[.2,x,.42,x]],3:[[.02,u,.5,u],[v,.58,v,.87],[.2,y,.5,y],[v,.13,v,.42],[.02,x,.5,x]],5:[[.02,u,.6,u],[h,.58,h,.8],[.02,y,.5,y],[v,.13,v,.42],[.02,x,.5,x]]},V=.84;function Ue(e,t,[a,o,i,l]){const[n,r]=[i-a,l-o],s=Math.hypot(n,r),[c,p]=[e-(a+i)/2,t-(o+l)/2],m=Math.abs((c*n+p*r)/s)-s/2,d=Math.abs((c*r-p*n)/s)-We;return Math.min(Math.max(m,d),0)+Math.hypot(Math.max(m,0),Math.max(d,0))}function I(e,t,a,o){const i=(a.length-1)*V+.62,[l,n]=[e/o+i/2,t/o+.5];let r=1/0;for(let s=Math.max(0,Math.floor(l/V)-1);s<=Math.min(a.length-1,Math.floor(l/V)+1);s++)for(const c of Ve[a[s]]??[])r=Math.min(r,Ue(l-s*V,n,c));return r===1/0?9:r*o}const z=(e,t,a,o,i=0)=>{const[l,n]=[Math.abs(e)-a+i,Math.abs(t)-o+i];return Math.min(Math.max(l,n),0)+Math.hypot(Math.max(l,0),Math.max(n,0))-i},_=(e,t=.007)=>1-A(t*.6,t*1.7,Math.abs(e)),qe=(e,t,a,o,i,l)=>{const n=Math.round(e/a*(i/2))*(2*a/i),r=Math.round(t/o*(l/2))*(2*o/l);return Math.abs(Math.abs(e)-a)<Math.abs(Math.abs(t)-o)?Math.hypot(Math.abs(e)-a,t-r):Math.hypot(e-n,Math.abs(t)-o)},U=(e,t,a,o,i,l,n)=>{const r=z(e,t,a,o,i),s=r<-.02?qe(e,t,a-.05,o-.05,l,n):1,c=_(s-.011,.004);return[.006*(1-A(-.012,0,r))-.008*_(r)-.002*c,Math.max(.8*_(r),.55*c)]},X={cover:{at:[0,256,256,256],wide:1.2,draw:(e,t)=>{let[a,o]=U(e,t,.5,.42,.08,8,6);for(const l of[-1,1])z(e+.5,t-.24*l,.035,.075,.01)<0&&(a=.016,o=.12);const i=z(e-.36,t,.05,.1,.045);return i<0&&(a-=.014*A(0,-.012,i),o=.75),z(e-.36,t,.017,.075,.01)<0&&(a=.006,o=.1),[a,o,I(e-.12,t,"PULL",.085)]}},vent:{at:[256,256,256,256],wide:1.2,draw:(e,t)=>{const[a,o]=U(e,t,.52,.36,.05,8,6);if(z(e,t,.42,.26,.03)>0)return[a,o,I(e,t-.46,"VENT",.07)];const l=((t+.26)/.065%1+1)%1,n=Math.abs(e)<.012?1:0;return[n?.004:.02*l-.016,n?.2:.92*(1-A(.05,.55,l)),9]}},cap:{at:[512,256,256,256],wide:1.2,draw:(e,t)=>{const a=Math.hypot(e,t),o=z(e*.8+t*.6,t*.8-e*.6,.09,.014,.01)<0,i=Math.max(_(a-.2),.7*_(a-.14),o?.9:0),l=a>.15&&a<.19?_(Math.hypot(a-.17,.17*((Math.atan2(t,e)/Math.PI*4+8)%1-.5)*(Math.PI/4))-.008,.004):0;return[.01*(1-A(.186,.2,a))-.008*_(a-.14)-(o?.01:0),Math.max(i,.5*l),Math.min(I(e,t-.34,"FUEL",.09),Math.abs(a-.26)-.008)]}},service:{at:[768,256,256,256],wide:1.2,draw:(e,t)=>{const[a,o]=[U(e+.27,t,.22,.26,.04,4,4),U(e-.27,t,.22,.26,.04,4,4)];return[a[0]+o[0],Math.max(a[1],o[1]),I(e,t-.35,"SERVICE",.07)]}},name:{at:[0,0,512,256],wide:4.3,draw:(e,t)=>[0,0,Math.min(I(e,t-.2,"TERN",1.02),I(e-.9,t+.66,"TN-053",.26))]},tread:{at:[512,0,256,256],wide:1.2,draw:(e,t)=>[0,0,Math.min(I(e,t+.085,"STEP",.12),I(e,t-.085,"NO",.12),Math.abs(z(e,t,.36,.23))-.009)]},grille:{at:[768,0,256,256],wide:1.2,draw:(e,t)=>{const a=Math.hypot(e,t),o=Math.round(t/.062),i=(Math.round(e/.072-(o&1)*.5)+(o&1)*.5)*.072,l=a<.31&&Math.hypot(i,o*.062)<.27?1-A(.018,.026,Math.hypot(e-i,t-o*.062)):0;return[.008*(1-A(.35,.365,a))-.008*_(a-.37)-.02*l,Math.max(.8*_(a-.37),.95*l),9]}}},ce=Object.keys(X),J={fine:5,sheet:1};function*je(e,[t,a]){const o=new Float32Array(t*a);for(let i=0;i<a;i++,yield)for(let l=0;l<t;l++){const[n,r]=[(l+.5)/t,(i+.5)/a],s=.6*f(n,r,58,58,1)+.4*f(n,r,121,121,2),c=Math.max(0,f(n+r/7,r,7,256,3)-.86)*A(.5,.7,f(n,r,5,5,4))+Math.max(0,f(n,r,250,6,5)-.9)*A(.55,.75,f(n,r,4,4,6));o[i*t+l]=s-2*c;const p=(i*t+l)*4;e[p+2]=M(.5+.35*(f(n,r,19,19,7)-.5)+.25*(f(n,r,90,90,8)-.5)+1.6*c-.8*Math.max(0,f(n,r,170,170,9)-.88)),e[p+3]=M(.5+.5*(f(n,r,13,13,10)-.5)+.3*(f(n,r,61,61,11)-.5)+2.5*c)}yield*Ae(e,o,t,a,()=>.09*J.fine,!0)}function*Ae(e,t,a,o,i,l){const n=(r,s)=>t[(l?(s+o)%o:Math.min(o-1,Math.max(0,s)))*a+(l?(r+a)%a:Math.min(a-1,Math.max(0,r)))];for(let r=0;r<o;r++,yield)for(let s=0;s<a;s++){const c=.5*i(s,r);e[(r*a+s)*4]=M(.5-.5*c*(n(s+1,r)-n(s-1,r))),e[(r*a+s)*4+1]=M(.5-.5*c*(n(s,r+1)-n(s,r-1)))}}function*Be(e,[t,a]){for(let o=0;o<a;o++,yield)for(let i=0;i<t;i++){const[l,n]=[(i+.5)/t,(o+.5)/a],r=(o*t+i)*4;e[r]=M(.5*f(l,n,4,4,1)+.3*f(l,n,9,9,2)+.2*f(l,n,22,22,3)),e[r+1]=M(.55*f(l,n,31,2,4)+.45*f(l,n,77,4,5)),e[r+2]=M(.5*f(l,n,17,40,6)+.5*f(l,n,47,101,7)),e[r+3]=M(.6*f(l,n,13,13,8)+.4*f(l,n,41,41,9))}}function*Je(e,[t,a]){const o=new Float32Array(t*a),i=new Float32Array(t*a);for(let l=0;l<t*a;l++)e[l*4]=e[l*4+1]=128,e[l*4+2]=e[l*4+3]=0;yield;for(const l of Object.values(X)){const[n,r,s,c]=l.at,p=l.wide/s;for(let m=0;m<c;m++,yield)for(let d=0;d<s;d++){const[O,R,L]=l.draw((d+.5-s/2)*p,(m+.5-c/2)*p),C=(r+m)*t+n+d;o[C]=O,i[C]=1/p,e[C*4+2]=M(.5-L/p/(2*_e)),e[C*4+3]=M(R)}}yield*Ae(e,o,t,a,(l,n)=>i[n*t+l]*J.sheet,!1)}const Ye={fine:je,wear:Be,sheet:Je};function*Xe(e,t){yield*Ye[e](t,K[e])}const D=[4.4,2.1],Fe=8,E=12,ne=["high","low","top","bottom"],Qe={high:[["name",-24.2,5.25],["cover",-20.9,7.25],["vent",-12.1,7.35],["cover",-3.3,7.3],["service",11,6],["vent",14.3,5.5,.9]],low:[["cap",-16.5,3.4,.9],["service",-7.7,3.15],["grille",-1.1,3.1],["cover",9.9,3.3]],top:[["vent",-25.3,-1.5,.9],["cover",-16.5,1.6],["tread",-11,2.5],["tread",-5.5,-2.75],["tread",1.1,2.9],["cover",5.5,-1.6],["vent",9.9,1.6]],bottom:[["cap",-19.8,1.05,.8],["service",-9.9,-1.3,.9],["cover",-3.3,1.3],["grille",5.5,-1.3],["vent",9.9,0]]},Ze=e=>Math.min(E-1,Math.max(0,Math.floor(e/D[0])+Fe));function et(){const e=Array.from({length:ne.length*E},()=>new se(0,0,-1,1));return ne.forEach((t,a)=>{for(const[o,i,l,n=1]of Qe[t])e[a*E+Ze(i)].set(i,l,ce.indexOf(o),X[o].wide*n)}),e}const tt=()=>ce.map(e=>{const[t,a]=K.sheet,[o,i,l,n]=X[e].at;return new se(o/t,i/a,l/t,n/a)});function at(e,[t,a],o){const i=new be(e,t,a,re,Le);return o&&(i.wrapS=i.wrapT=xe),i.magFilter=ye,i.minFilter=we,i.generateMipmaps=!0,i.anisotropy=o?8:4,i.needsUpdate=!0,i}const Z=(...e)=>{const t=new be(new Uint8Array(e),1,1,re,Le);return t.needsUpdate=!0,t},q={fine:Z(128,128,128,128),wear:Z(128,128,0,128),sheet:Z(128,128,0,0)},j={coatFine:{value:q.fine},coatWear:{value:q.wear},coatSheet:{value:q.sheet},coatPlace:{value:et()},coatCell:{value:tt()},coatDust:{value:new g(w("yacht.coat.dust"))},coatHeat:{value:new g(w("yacht.coat.heat"))},coatBare:{value:new g(w("yacht.coat.bare"))},coatInk:{value:new g(w("yacht.coat.ink"))},coatFrame:{value:new g(w("yacht.coat.frame"))},coatGlass:{value:new g(w("yacht.coat.glass"))},coatPaint:{value:new g(w("yacht.coat.purple"))},coatGround:{value:new g(0)},coatNight:{value:.5}},ee={fine:"coatFine",wear:"coatWear",sheet:"coatSheet"},ot=6;class Tt{made=[];on=!1;gone=!1;ready=Promise.resolve();start(){this.on||this.gone||(this.on=!0,this.ready=this.paint())}async paint(){for(const t of["wear","fine","sheet"]){const[a,o]=K[t],i=new Uint8Array(a*o*4),l=Xe(t,i);for(let r=!1;!r;){if(await new Promise(s=>setTimeout(s,0)),this.gone)return;for(const s=performance.now();!r&&performance.now()-s<ot;)r=!!l.next().done}const n=at(i,K[t],t!=="sheet");n.name=`coat:${t}`,this.made.push(n),j[ee[t]].value=n}}dispose(){this.gone=!0;for(const t of["wear","fine","sheet"])this.made.includes(j[ee[t]].value)&&(j[ee[t]].value=q[t]);for(const t of this.made)t.dispose();this.made.length=0}}const k=e=>e.toFixed(4),te=K.sheet,it=`
#define COAT_KIND ${$.indexOf("coat")}
#define SPAR_KIND ${$.indexOf("spar")}
uniform sampler2D coatFine;
uniform sampler2D coatWear;
uniform sampler2D coatSheet;
uniform vec4 coatPlace[ ${ne.length*E} ];
uniform vec4 coatCell[ ${ce.length} ];
uniform vec3 coatDust;
uniform vec3 coatHeat;
uniform vec3 coatBare;
uniform vec3 coatInk;
uniform vec3 coatFrame;
uniform vec3 coatGlass;
uniform vec3 coatPaint;
uniform vec3 coatGround;
uniform float coatNight;
// a band from 0 to wide from an edge, d away from it; finer than a pixel it is as much fainter
vec2 coatBand( vec2 d, float wide, vec2 w ) { return ( 1.0 - smoothstep( vec2( 0.6 * wide ), vec2( 0.6 * wide ) + max( w, vec2( 0.8 * wide ) ), d ) ) * min( vec2( 1.0 ), 1.6 * wide / w ); }
// a ring or a dot: 1 where d is below 0
float coatDot( float d, float w ) { return clamp( 0.5 - d / max( w, 1e-4 ), 0.0, 1.0 ); }
// panes in a band of her deckhouse and at her bow: x along it, y up; 1 on glass, 0 on its frame
float coatPanes( vec2 at, vec2 half2, float every, float bar, vec2 w ) {
  vec2 in2 = half2 - abs( at );
  float post = abs( fract( at.x / every + 0.5 ) - 0.5 ) * every;
  return min( coatDot( bar - in2.x, w.x ), coatDot( bar - in2.y, w.y ) ) * coatDot( bar * 0.6 - post, w.x );
}
void shipCoat( vec3 p, vec3 n, vec3 px, vec3 py, inout vec3 colour, inout float rough, inout float metal, inout vec3 tilt, inout vec3 glow ) {
  // the way she faces here: a runs to the reader's right, b up (on her back and belly a runs along her)
  vec3 m = abs( n );
  bool flat1 = m.y > 0.7;
  bool end = ! flat1 && m.z > 0.7;
  vec3 a = flat1 ? vec3( 0.0, 0.0, 1.0 ) : end ? vec3( sign( n.z ), 0.0, 0.0 ) : vec3( 0.0, 0.0, - sign( n.x ) );
  vec3 b = flat1 ? vec3( sign( n.y ), 0.0, 0.0 ) : vec3( 0.0, 1.0, 0.0 );
  vec2 uv = vec2( dot( p, a ), dot( p, b ) );
  vec2 dx = vec2( dot( px, a ), dot( px, b ) );
  vec2 dy = vec2( dot( py, a ), dot( py, b ) );
  vec2 w = max( sqrt( dx * dx + dy * dy ), vec2( 1e-4 ) );
  float wide = max( w.x, w.y );
  colour = coatPaint; // the plates' edges and her deckhouse's two ends are bone in toy
  if ( ! flat1 && p.y > 9.18 ) { // her deckhouse: dark panes all round
    vec2 at = vec2( end ? p.x : p.z + 2.0, p.y - 9.66 );
    vec2 half2 = vec2( end ? 1.82 : 4.8, 0.32 );
    float inside = min( coatDot( abs( at.x ) - half2.x, w.x ), coatDot( abs( at.y ) - half2.y, w.y ) );
    if ( inside > 0.0 ) {
      float pane = coatPanes( at, half2, end ? 1.2133 : 1.6, 0.05, w );
      colour = mix( colour, mix( coatFrame, coatGlass, pane ), inside );
      rough = mix( 0.5, 0.06, pane );
      metal = 0.0;
      glow += inside * pane * skinPane * 0.22 * skinNight * ( 0.4 + 0.6 * smoothstep( -0.3, 0.3, at.y ) );
      return;
    }
  }
  // plates, some cut in two
  vec2 g = vec2( uv.x, uv.y + ( flat1 || end ? ${k(D[1]/2)} : 0.0 ) );
  vec2 size = vec2( ${k(D[0])}, ${k(D[1])} );
  vec2 id = floor( g / size );
  vec2 l = g - id * size;
  id += 31.0 * floor( n.xy * 1.4 + 0.5 );
  if ( litHash( id + 2.3 ) > 0.45 ) {
    size.x *= 0.5;
    float right = step( size.x, l.x );
    id.x += 0.5 * right;
    l.x -= right * size.x;
  }
  float seen = 1.0 - smoothstep( 0.25, 0.7, max( w.x / size.x, w.y / size.y ) );
  vec3 dice = mix( vec3( 0.5 ), vec3( litHash( id ), litHash( id + 5.7 ), litHash( id + 11.3 ) ), seen );
  vec2 e = min( l, size - l );
  vec2 side = sign( size * 0.5 - l );
  vec2 left = 1.0 - smoothstep( vec2( 0.2 ), vec2( 0.45 ), w / size );
  vec2 cut2 = coatBand( e, 0.007, w ) * left;
  float joint = max( cut2.x, cut2.y );
  vec2 slope = - side * coatBand( max( e - 0.008, 0.0 ), 0.022, w ) * 0.34 * left; // edges rolled over toward the joint
  // no plate lies quite as the next, and none is quite flat
  slope += seen * ( 0.018 * ( dice.xy - 0.5 ) + 0.02 * ( l / size - 0.5 ) * ( dice.yx + 0.3 ) );
  // screws along the joints
  float near = 1.0 - smoothstep( 0.004, 0.013, wide );
  float screw = 0.0;
  if ( near > 0.0 ) {
    vec2 s = e.x < e.y ? vec2( e.x - 0.055, ( fract( l.y / 0.21 ) - 0.5 ) * 0.21 ) : vec2( ( fract( l.x / 0.2 ) - 0.5 ) * 0.2, e.y - 0.055 );
    float r = length( s );
    screw = near * coatDot( abs( r - 0.0105 ) - 0.0022, wide );
    slope += near * coatDot( r - 0.009, wide ) * 9.0 * s;
  }
  // paint and weather
  vec4 grain = textureGrad( coatFine, uv / 0.8 + 7.0 * dice.xy * seen, dx / 0.8, dy / 0.8 );
  slope += ( grain.rg - 0.50196 ) * ${k(2/J.fine)};
  vec4 broad = textureGrad( coatWear, uv / 12.7 + n.xy, dx / 12.7, dy / 12.7 );
  vec2 down = vec2( 1.0 / 2.9, 1.0 / 8.3 );
  vec4 run = flat1 ? textureGrad( coatWear, uv.yx * down, dx.yx * down, dy.yx * down ) : textureGrad( coatWear, uv * down, dx * down, dy * down );
  float under = flat1 ? 0.35 : exp( - ( size.y - l.y ) / 0.8 ); // rain runs down from a joint
  float streak = smoothstep( 0.5, 0.74, run.g ) * ( 0.25 + 0.75 * under );
  colour *= 0.98 + 0.07 * ( dice.z - 0.5 ) + 0.12 * ( broad.r - 0.5 ) + 0.12 * ( grain.b - 0.5 );
  float grey = dot( colour, vec3( 0.3, 0.6, 0.1 ) );
  if ( n.y > 0.7 ) colour = mix( colour, vec3( grey ) * 1.25, 0.12 + 0.12 * broad.a ); // the sun has bleached her back
  colour *= 1.0 - 0.13 * streak;
  rough += 0.12 * ( dice.y - 0.5 ) + 0.3 * ( grain.a - 0.5 ) + 0.16 * ( 0.5 - broad.r ) + 0.12 * streak;
  // dust from the ground, low on her
  float dust = smoothstep( 4.6, 1.3, p.y + 2.4 * ( broad.a - 0.5 ) ) * ( 0.5 + 0.5 * run.g );
  colour = mix( colour, coatDust * 0.8, 0.3 * dust );
  rough += 0.3 * dust;
  // browned by her jets toward the stern
  float hot = smoothstep( 8.5, 15.5, p.z + 4.0 * ( broad.r - 0.5 ) + 2.0 * ( run.g - 0.5 ) );
  colour = mix( colour, coatHeat, 0.8 * hot );
  rough += 0.2 * hot;
  // worn through to the metal, here and there along the edges
  float edge = min( e.x, e.y );
  float chip = smoothstep( 0.68, 0.72, run.b + 0.5 * ( grain.b - 0.5 ) - 2.2 * edge ) * seen * ( 1.0 - smoothstep( 0.02, 0.06, wide ) );
  colour = mix( colour, coatBare * 0.6, 0.6 * chip );
  metal = mix( metal, 0.6, chip );
  colour *= ( 1.0 - 0.72 * joint ) * ( 1.0 - 0.6 * screw );
  rough += 0.3 * joint;
  // what is let into this column of her
  if ( ! end ) {
    int row = flat1 ? ( n.y > 0.0 ? 2 : 3 ) : ( p.y > ${k(2*D[1])} ? 0 : 1 );
    vec4 s = coatPlace[ row * ${E} + clamp( int( floor( p.z / ${k(D[0])} ) ) + ${Fe}, 0, ${E-1} ) ];
    if ( s.z >= 0.0 ) {
      vec4 c = coatCell[ int( s.z + 0.5 ) ];
      float perM = c.z / s.w; // of the sheet's width, a metre
      vec2 k = vec2( perM, perM * ${k(te[0]/te[1])} );
      vec2 at = ( uv - ( flat1 ? vec2( s.x, s.y * b.x ) : vec2( s.x * a.z, s.y ) ) ) * k;
      vec2 room = 0.5 * c.zw - 0.004 - abs( at );
      if ( min( room.x, room.y ) > 0.0 ) {
        vec4 t = textureGrad( coatSheet, c.xy + 0.5 * c.zw + at, dx * k, dy * k );
        slope = slope * ( 1.0 - 0.5 * t.a ) + ( t.rg - 0.50196 ) * ${k(2/J.sheet)};
        colour *= 1.0 - 0.85 * t.a;
        rough = mix( rough, 0.8, 0.7 * t.a );
        float ink = clamp( 0.5 + ( t.b - 0.5 ) * ${k(2*_e/te[0])} / ( perM * wide ), 0.0, 1.0 ) * step( 0.004, t.b );
        colour = mix( colour, coatInk * 0.8, ink * ( 0.8 - 0.35 * smoothstep( 0.55, 0.7, run.b ) ) );
        rough = mix( rough, 0.55, ink );
      }
    }
  }
  if ( ! flat1 && ! end ) {
    // small round panes along each flank, forward of her door, each in a ring of metal
    float r = length( vec2( abs( fract( p.z / 1.6 ) - 0.5 ) * 1.6, p.y - ( 5.7 - 0.012 * p.z ) ) );
    if ( r < 0.42 && p.z > - 19.2 && p.z < 0.0 ) {
      float ring = coatDot( r - 0.36, wide );
      float hole = coatDot( r - 0.27, wide ) * min( 1.0, 0.5 / wide );
      vec2 out2 = vec2( ( fract( uv.x / 1.6 ) - 0.5 ) * 1.6, p.y - ( 5.7 - 0.012 * p.z ) ) / max( r, 0.05 );
      slope = mix( slope, out2 * ( r - 0.315 ) * 9.0 * near, ring * ( 1.0 - hole ) );
      slope *= 1.0 - hole;
      colour = mix( colour, coatBare * 0.6, ring );
      colour *= 1.0 - 0.6 * coatDot( abs( r - 0.375 ) - 0.012, wide );
      metal = mix( metal, 0.85, ring );
      rough = mix( rough, 0.34, ring );
      colour = mix( colour, coatGlass, hole );
      metal *= 1.0 - hole;
      rough = mix( rough, 0.07, hole );
      glow += hole * skinPane * ( 0.95 + 1.1 * ( p.y - 5.7 + 0.012 * p.z ) ) * ( 0.4 + 0.6 * litHash( vec2( floor( p.z / 1.6 ), sign( n.x ) ) ) ) * ( 0.03 + 0.97 * skinNight );
    }
    // the frame of her round door
    vec2 d = vec2( p.z - 5.0, ( p.y - 4.745 ) * 1.0229 );
    float q = length( d );
    if ( q < 3.4 ) {
      float ring = coatDot( abs( q - 3.06 ) - 0.19, wide );
      float turn = atan( d.y, d.x ) * 7.6394; // 48 screws
      float dot1 = near * coatDot( abs( length( vec2( ( fract( turn ) - 0.5 ) * q / 7.6394, q - 3.14 ) ) - 0.014 ) - 0.003, wide );
      colour *= 1.0 - 0.5 * coatDot( abs( q - 3.26 ) - 0.012, wide ) ;
      colour = mix( colour, coatFrame * 1.6, ring ) * ( 1.0 - 0.6 * dot1 );
      metal = mix( metal, 0.7, ring );
      rough = mix( rough, 0.42 + 0.4 * ( grain.a - 0.5 ), ring );
    }
  }
  rough = clamp( rough, 0.16, 1.0 );
  tilt = slope.x * a + slope.y * b;
  // each length of her flank is two flat halves that lie a hair apart: lit as the one plate it is
  if ( ! flat1 && ! end ) tilt += normalize( vec3( 0.975 * sign( n.x ), - 0.21, p.z < -10.0 ? -0.055 : p.z < 2.0 ? -0.027 : p.z < 8.0 ? 0.0 : 0.125 ) ) - n;
}
// her masts: pale tubes in lengths, a metal collar where two meet; y runs along them, their own metres
void shipSpar( vec3 p, vec3 n, vec3 px, vec3 py, inout vec3 colour, inout float rough, inout float metal, inout vec3 tilt ) {
  if ( abs( n.y ) > 0.7 ) return;
  vec3 round1 = normalize( vec3( p.x, 0.0, p.z ) );
  tilt = round1 - n;
  float turn = atan( p.x, p.z );
  float w = max( length( vec2( dot( px, vec3( 0.0, 1.0, 0.0 ) ), dot( py, vec3( 0.0, 1.0, 0.0 ) ) ) ), 1e-4 );
  float at = ( fract( p.y / 3.6 ) - 0.5 ) * 3.6;
  float collar = coatDot( abs( at ) - 0.09, w );
  float line = max( coatBand( vec2( abs( abs( at ) - 0.1 ) ), 0.006, vec2( w ) ).x, 0.0 );
  vec3 across = cross( vec3( 0.0, 1.0, 0.0 ), n );
  vec2 uv = vec2( dot( p, across ), p.y );
  vec2 dx = vec2( dot( px, across ), px.y );
  vec2 dy = vec2( dot( py, across ), py.y );
  uv.x += floor( turn * 1.27324 ) * 0.37;
  vec4 wear = textureGrad( coatWear, uv / vec2( 2.3, 6.1 ), dx / vec2( 2.3, 6.1 ), dy / vec2( 2.3, 6.1 ) );
  colour *= 0.74 + 0.22 * ( wear.r - 0.5 ) - 0.16 * smoothstep( 0.5, 0.75, wear.g );
  rough += 0.3 * ( 0.5 - wear.a );
  colour = mix( colour, coatBare * 0.62, collar ) * ( 1.0 - 0.7 * line );
  metal = mix( metal, 0.85, collar );
  rough = clamp( mix( rough, 0.36, collar ), 0.16, 1.0 );
}
// her windscreen from outside: dark glass in a frame, two posts; what it mirrors lies over it
void coatScreen( vec3 p, vec3 mirrored, inout vec3 light, inout float alpha ) {
  float half1 = mix( 1.04, 1.84, clamp( ( p.y - 3.82 ) / 4.2, 0.0, 1.0 ) );
  vec2 w = max( fwidth( p.xy ), vec2( 1e-4 ) );
  float pane = min( coatDot( abs( p.x ) - half1 + 0.13, w.x ), min( coatDot( 3.95 - p.y, w.y ), coatDot( p.y - 7.88, w.y ) ) );
  pane *= 1.0 - coatDot( abs( abs( p.x ) - half1 * 0.36 ) - 0.035, w.x );
  pane *= 1.0 - coatDot( abs( p.y - 5.1 ) - 0.035, w.y );
  vec3 body = mix( coatFrame * 0.25, coatGlass, pane );
  alpha = mix( 1.0, 0.8, pane );
  light = body + mirrored * mix( 0.25, 1.0, pane );
}
`,ae={flood:1.5,pane:1.5},lt={skinNight:{value:0},skinLamp:{value:new g(w("space.lamp"))},skinPane:{value:new g(w("space.pane"))},skinPaneCool:{value:new g(w("space.pane.cool"))},skinJets:{value:Array.from({length:6},()=>new se)},skinGas:{value:new g(w("gas.thin"))}},P=e=>String($.indexOf(e)),b=e=>e.toFixed(4),nt=`
#ifdef LIT_OWN_FRAME
uniform mat4 lampFromView;
uniform vec4 skinJets[ 6 ];
uniform vec3 skinGas;
// what her jets throw on her: each a ball of light a little way out of its nozzle
vec3 jetLight( vec3 p, vec3 n ) {
  float e = 0.0;
  for ( int i = 0; i < 6; i ++ ) {
    if ( skinJets[ i ].w <= 0.0 ) continue;
    vec3 d = skinJets[ i ].xyz - p;
    float r2 = dot( d, d );
    e += skinJets[ i ].w * max( dot( n, d ) / sqrt( r2 ) + 0.12, 0.0 ) * 9.0 / ( 1.5 + r2 );
  }
  return mix( skinGas, vec3( 1.0 ), 0.35 ) * e;
}
#endif
flat varying float vLitThin;
uniform float skinNight;
uniform vec3 skinLamp;
uniform vec3 skinPane;
uniform vec3 skinPaneCool;
// a line every so many metres, this wide; thinner than a pixel it is as much fainter
float skinLine( float x, float every, float wide ) {
  float w = max( fwidth( x ), 1e-4 );
  float d = abs( fract( x / every + 0.5 ) - 0.5 ) * every;
  float at = max( wide, w );
  return ( 1.0 - smoothstep( 0.4 * at, 0.4 * at + w, d ) ) * min( 1.0, wide / w ) * ( 1.0 - smoothstep( 0.25, 0.5, w / every ) );
}
// along (level) and up a surface, from the way it faces
void skinAxes( vec3 n, out vec3 a, out vec3 b ) {
  a = abs( n.y ) > 0.94 ? vec3( 1.0, 0.0, 0.0 ) : normalize( vec3( n.z, 0.0, - n.x ) );
  b = cross( n, a );
}
void spaceSkin( int what, float thin, vec3 p, vec3 n, vec3 own, inout vec3 colour, inout float rough, inout float metal, inout vec3 tilt, inout vec3 glow ) {
  vec3 a, b;
  skinAxes( n, a, b );
  vec2 uv = vec2( dot( p, a ), dot( p, b ) );
#ifdef LIT_OWN_FRAME
  if ( abs( n.y ) < 0.94 ) uv = vec2( p.z, p.y ); // her flanks lean: plates run along her
  else uv = p.zx;
#endif
  if ( what == ${P("window")} ) { // panes: rooms behind them, some dark, brighter to their ceilings
    float cell = floor( uv.x / 3.2 );
    float dice = litHash( vec2( cell, floor( uv.y / 5.6 ) + floor( atan( p.x, p.z ) * 20.0 ) ) );
    float up = fract( ( p.y + 0.9 ) / 5.6 );
    float frame = skinLine( uv.x, 3.2, 0.22 );
    vec3 room = mix( skinPane, skinPaneCool, step( 0.72, fract( dice * 7.3 ) ) );
    glow += room * ( 0.25 + 0.75 * up ) * step( 0.22, dice ) * ( 0.35 + 0.65 * fract( dice * 13.7 ) ) * ( 1.0 - frame ) * ${b(ae.pane)} * ( 0.35 + 0.65 * skinNight );
    colour = mix( vec3( 0.012, 0.016, 0.022 ), vec3( 0.05 ), frame );
    rough = 0.08;
    metal = 0.0;
    return;
  }
  if ( what == ${P("solar")} ) { // cells in rows, silver threads between
    float grid = max( skinLine( uv.x, 2.0, 0.05 ), skinLine( uv.y, 2.0, 0.05 ) );
    float cell = litHash( floor( uv / 2.0 + 0.5 ) );
    colour *= 0.7 + 0.7 * cell;
    colour = mix( colour, vec3( 0.35, 0.37, 0.4 ), 0.7 * grid );
    tilt += 0.006 * ( litHash( floor( uv / 2.0 + 0.5 ) + 3.1 ) - 0.5 ) * a;
    rough = 0.16 + 0.1 * cell;
    return;
  }
  if ( what == ${P("fabric")} || what == ${P("glass")} ) return;
  bool coat = what == ${P("hull")};
#ifdef LIT_OWN_FRAME
  vec2 size = vec2( 4.4, 2.1 );
  float wide = 0.028;
#else
  vec2 size = vec2( 4.0, 3.0 );
  float wide = 0.09;
#endif
  if ( coat ) colour = own; // her coat is all her own colour
  // rows of plates, each row begun a part of a plate on
  float row = coat ? 0.0 : floor( uv.y / size.y ); // hers run straight along her
  vec2 q = vec2( uv.x / size.x + 0.5 * mod( row, 2.0 ), uv.y / size.y );
  vec2 id = floor( q ) + floor( 7.0 * n.xz + 0.5 ) * 17.0;
  float seen = 1.0 - smoothstep( 0.25, 0.7, max( fwidth( uv.x ) / size.x, fwidth( uv.y ) / size.y ) );
  float d1 = mix( 0.5, litHash( id ), seen );
  float d2 = mix( 0.5, litHash( id + 5.7 ), seen );
  float d3 = mix( 0.5, litHash( id + 11.3 ), seen );
  float joint = max( skinLine( uv.y, size.y, wide ), skinLine( uv.x + 0.5 * size.x * mod( row, 2.0 ), size.x, wide ) ) * step( 1.0, thin ); // no joints across a bar
  // smaller doors and covers in some of the plates, seen from near
  vec2 in1 = abs( fract( q ) - 0.5 ) * size;
  float lid = step( coat ? 0.86 : 0.8, d3 ) * step( max( abs( in1.x - size.x * 0.05 ), in1.y ), size.y * 0.3 ) * seen;
  float grime = litSpot( p * 0.23 ) * 0.6 + litSpot( p * vec3( 1.3, 0.35, 1.3 ) ) * 0.4;
  colour *= ( coat ? 0.93 + 0.12 * d1 : 0.82 + 0.3 * d1 ) * ( 0.78 + 0.36 * grime ) * ( 1.0 - 0.1 * lid );
  colour = mix( colour, vec3( dot( colour, vec3( 0.3, 0.6, 0.1 ) ) ) * vec3( 0.9, 0.86, 0.8 ), 0.12 * ( 1.0 - grime ) );
  colour *= 1.0 - 0.62 * joint;
  rough = clamp( rough * ( coat ? 0.85 + 0.3 * d2 : 0.72 + 0.62 * d2 ) + 0.22 * ( 0.5 - grime ) + 0.12 * lid + 0.3 * joint, 0.12, 1.0 );
  // no plate lies quite as the next, and none is quite flat
  tilt += ( coat ? 0.022 : 0.035 ) * ( ( d1 - 0.5 ) * a + ( d2 - 0.5 ) * b );
  tilt += 0.02 * seen * ( ( litSpot( p * 0.9 ) - 0.5 ) * a + ( litSpot( p * 0.9 + 9.0 ) - 0.5 ) * b );
  if ( what == ${P("foil")} ) tilt += 0.16 * ( ( litSpot( p * 0.7 ) - 0.5 ) * a + ( litSpot( p * 0.7 + 5.0 ) - 0.5 ) * b );
  if ( coat ) {
    metal = 0.35;
    // worn dull toward her stern, where the gas goes by, and along her keel
    float worn = smoothstep( 6.0, 16.0, p.z ) * 0.5 + 0.35 * smoothstep( 3.6, 1.6, p.y );
    colour *= 1.0 - 0.35 * worn * ( 0.5 + 0.5 * grime );
    rough = clamp( rough + 0.3 * worn, 0.1, 1.0 );
    // a row of small round panes along each flank, forward of her door; a pale line under them
    float flank = smoothstep( 0.6, 0.75, abs( n.x ) ) * step( - 19.0, p.z ) * step( p.z, 0.2 );
    vec2 at = vec2( abs( fract( p.z / 1.6 ) - 0.5 ) * 1.6, p.y - ( 5.7 - 0.012 * p.z ) );
    float px = max( fwidth( p.z ), fwidth( p.y ) );
    float r = length( at );
    float hole = flank * ( 1.0 - smoothstep( 0.27 - 0.5 * px, 0.27 + px, r ) ) * min( 1.0, 0.5 / max( px, 0.01 ) );
    float rim = flank * ( 1.0 - smoothstep( 0.38, 0.38 + px, r ) );
    colour = mix( colour, vec3( 0.2, 0.2, 0.22 ), 0.7 * rim );
    colour = mix( colour, vec3( 0.01 ), hole );
    rough = mix( rough, 0.1, hole );
    glow += hole * skinPane * ${b(ae.pane)} * ( 0.4 + 0.6 * litHash( vec2( floor( p.z / 1.6 ), sign( n.x ) ) ) ) * ( 0.06 + 0.94 * skinNight );
  }
}
// the floodlights: pools of light on what stands before them; nothing hides from them, so they reach only a little way
vec3 spaceLamps( vec3 p, vec3 n ) {
  if ( skinNight <= 0.0 ) return vec3( 0.0 );
  float e = 0.0;
#ifdef LIT_OWN_FRAME
  // under the edge of her roof, down her flanks, every 7 m; and one on her stern
  float along = ( fract( p.z / 7.0 ) - 0.5 ) * 7.0;
  float roof = 8.3 + 0.032 * min( p.z, 0.0 );
  float down = roof - p.y;
  e += smoothstep( 0.3, 0.8, abs( n.x ) ) * exp( - along * along / ( 0.5 + 0.35 * max( down, 0.0 ) ) ) * exp( - max( down, 0.0 ) / 2.6 ) * 0.8;
  e += smoothstep( 0.3, 0.8, n.y ) * exp( - along * along / 3.0 ) * 0.3;
  e += smoothstep( 0.4, 0.9, n.z ) * exp( - max( down, 0.0 ) / 3.5 ) * 0.7;
  e += smoothstep( 0.4, 0.9, - n.z ) * 0.12;
#else
  float r = length( p.xz );
  float turn = atan( p.x, p.z );
  if ( r > ${b(F.r-40)} && r < ${b(F.r+48)} ) { // the ring: two lamps over each module, on both its faces
    float s = ( fract( turn * ${b(F.segments/2/Math.PI)} * 2.0 ) - 0.5 ) * ${b(Math.PI*F.r/F.segments)};
    float under = ${b(F.y+9)} - p.y;
    e += exp( - s * s / ( 14.0 + 5.0 * max( under, 0.0 ) ) ) * exp( - abs( under ) / 9.0 ) * ( 0.25 + 0.75 * abs( dot( n.xz, p.xz / r ) ) );
  } else if ( r < 130.0 ) { // the core: rings of lamps that light down it
    float s = ( fract( turn * ${b(8/Math.PI)} ) - 0.5 );
    float under = mod( ${b(G.towerTop)} - p.y, 78.0 );
    float out1 = 0.2 + 0.8 * max( dot( n.xz, p.xz / max( r, 1.0 ) ), 0.0 );
    if ( p.y < ${b(G.towerTop)} ) e += exp( - s * s * 26.0 / ( 1.0 + 0.06 * under ) ) * exp( - under / 26.0 ) * out1;
    else e += exp( - ( p.y - ${b(G.towerTop)} ) / 16.0 ) * 0.5 * out1 + 0.3 * smoothstep( 0.2, 0.7, n.y ) * exp( - max( ${b(G.coneTop)} - p.y, 0.0 ) / 10.0 );
  } else if ( r < ${b(F.r)} ) e += 0.2; // the spokes, by their own strips
  else e += 0.12 * exp( - ( r - ${b(F.r)} ) / 90.0 );
#endif
  return skinLamp * e * skinNight * ${b(ae.flood)};
}`,T={sun:3.1,day:.95,night:.006,stars:.012,exposure:1,sky:.42,edgeDeg:[-.4,.5,3.5],lampsDeg:[2,12]},zt=(e,t)=>e?.startsWith("mars")?{day:"space.day.mars",air:"space.air.mars",sky:"space.air.mars"}:t?{day:"space.day.grey",air:null}:{day:"space.day.earth",air:"space.air.earth",sky:"lit.sky"},ue=(e=0,t=0,a=0)=>({value:new Pe(e,t,a)}),Ie={spaceOn:{value:0},spaceDim:{value:new g(1,1,1)},spaceDown:ue(0,-1,0),spaceSun:ue(0,1,0),spaceSize:{value:new de(.9,.44)},spaceDay:{value:new g(0)},spaceNight:{value:new g(0)},spaceAir:{value:new g(0)},spaceSky:{value:new g(0)},shadeHer:{value:new he},shadeAll:{value:new he},shadeHerMap:{value:null},shadeAllMap:{value:null},shadeTexel:{value:new de(0,0)}},Y=(e,t,a)=>{const o=Math.min(1,Math.max(0,(a-e)/(t-e)));return o*o*(3-2*o)};function Te(e){const t=Math.asin(Math.min(1,e.radiusM/Math.max(1,e.distM)));return(Math.acos(Math.min(1,Math.max(-1,e.toSun.dot(e.toPlanet))))-t)*180/Math.PI}function rt(e,t){const a=Te(e),[o,i,l]=T.edgeDeg;return t.setHex(w("tmpl.ext.light.key")),e.look.air&&t.lerp(st.setHex(w("space.dusk")),1-Y(i,l,a)),Y(o,i,a)}const st=new g,Ct=e=>1-Y(...T.lampsDeg,Te(e));function Pt(e,t){const a=rt(e,t),o=Ie;o.spaceOn.value=1,o.spaceDown.value.copy(e.toPlanet),o.spaceSun.value.copy(e.toSun);const i=Math.min(.9995,e.radiusM/Math.max(1,e.distM));o.spaceSize.value.set(i,Math.sqrt(1-i*i));const l=T.sun/Math.PI;if(o.spaceDay.value.setHex(w(e.look.day)).multiplyScalar(l*T.day),o.spaceNight.value.setHex(w("space.night")).multiplyScalar(T.night),o.spaceAir.value.set(0),o.spaceSky.value.set(0),e.look.air){o.spaceAir.value.setHex(w(e.look.air)).multiplyScalar(l*.8);const n=Y(-.12,.25,-e.toSun.dot(e.toPlanet));o.spaceSky.value.setHex(w(e.look.sky??e.look.air)).multiplyScalar(e.air*(.02+n)*T.sky)}return T.sun*a}const ct=`
uniform float spaceOn;
uniform vec3 spaceDim;
uniform vec3 spaceDown;
uniform vec3 spaceSun;
uniform vec2 spaceSize;
uniform vec3 spaceDay;
uniform vec3 spaceNight;
uniform vec3 spaceAir;
uniform vec3 spaceSky;
uniform mat4 shadeHer;
uniform mat4 shadeAll;
uniform highp sampler2DShadow shadeHerMap;
uniform highp sampler2DShadow shadeAllMap;
uniform vec2 shadeTexel;
vec3 spaceSeen( vec3 way, float rough ) {
  float c = dot( way, spaceDown );
  float soft = 0.006 + 0.75 * rough * rough;
  float on = smoothstep( spaceSize.y - soft, spaceSize.y + soft, c );
  // where that way meets the ball, its middle 1 away
  float t = c - sqrt( max( spaceSize.x * spaceSize.x - 1.0 + c * c, 0.0 ) );
  vec3 n = normalize( way * t - spaceDown );
  float high = dot( n, spaceSun );
  float day = smoothstep( -0.08 - rough * 0.35, 0.45 + rough * 0.4, high ) * mix( 0.45, 1.0, clamp( high, 0.0, 1.0 ) );
  vec3 ground = spaceDay;
  if ( rough < 0.45 ) { // cloud and open sea, for what is smooth enough to show them
    float cloud = litSpot( n * 9.0 ) * 0.6 + litSpot( n * 23.0 + 4.0 ) * 0.4;
    ground *= mix( 1.0, 0.65 + 0.9 * smoothstep( 0.42, 0.72, cloud ), 1.0 - rough / 0.45 );
  }
  vec3 seen = ( ground * day + spaceNight ) * on;
  // the bright line of its air, on the Sun's side
  float line = exp( - abs( c - spaceSize.y ) / ( 0.012 + 0.6 * rough * rough ) ) * 0.02 / ( 0.02 + 0.6 * rough * rough );
  seen += spaceAir * line * smoothstep( -0.25, 0.3, high );
  // down in the air the sky is all round but under her
  seen += spaceSky * ( 1.0 - on );
  return seen;
}
vec3 spaceFall( vec3 facing ) {
  float c = dot( facing, spaceDown );
  float s2 = spaceSize.x * spaceSize.x;
  // a ball that fills half the sky lights even what faces along it, a small one only what faces it
  float share = s2 * mix( max( c, 0.0 ), 0.5 + 0.5 * c, s2 * s2 );
  vec3 fall = spaceSeen( normalize( spaceDown + 0.55 * facing ), 1.0 ) * share;
  fall += spaceSky * ( 0.5 - 0.5 * c );
  return PI * fall + ${T.stars};
}
float shadeIn( highp sampler2DShadow map, vec3 at, float texel ) {
  if ( at.x < 0.0 || at.x > 1.0 || at.y < 0.0 || at.y > 1.0 || at.z > 1.0 ) return 1.0;
  vec2 one = 0.75 / vec2( textureSize( map, 0 ) );
  return 0.25 * ( texture( map, at + vec3( one.x, one.y * 0.4, 0.0 ) ) + texture( map, at + vec3( - one.x * 0.4, one.y, 0.0 ) )
    + texture( map, at + vec3( - one.x, - one.y * 0.4, 0.0 ) ) + texture( map, at + vec3( one.x * 0.4, - one.y, 0.0 ) ) );
}
// the place and the way it faces are the eye's
float sunShade( vec3 at, vec3 facing ) {
  float left = 1.0;
  if ( shadeTexel.x > 0.0 ) left = shadeIn( shadeHerMap, ( shadeHer * vec4( at + facing * shadeTexel.x * 2.0, 1.0 ) ).xyz, shadeTexel.x );
  if ( shadeTexel.y > 0.0 && left > 0.0 ) left = min( left, shadeIn( shadeAllMap, ( shadeAll * vec4( at + facing * shadeTexel.y * 2.0, 1.0 ) ).xyz, shadeTexel.y ) );
  return left;
}`,ze={panel:{rough:.55,metal:0,slot:"lit.panel",keep:.85,plate:[0,0]},metal:{rough:.32,metal:.85,slot:"lit.metal",keep:.45,plate:[0,0]},fabric:{rough:.95,metal:0,slot:"lit.panel",keep:.9,plate:[0,0]},glazed:{rough:.15,metal:0,slot:"lit.panel",keep:.95,plate:[0,0]},floor:{rough:.3,metal:0,slot:"lit.floor",keep:.12,plate:[1.2,1.2]},ceiling:{rough:.85,metal:0,slot:"lit.ceiling",keep:.04,plate:[2.4,1.2]},wall:{rough:.5,metal:0,slot:"lit.wall",keep:.08,plate:[0,1.3]},glass:{rough:.04,metal:0,slot:"lit.glass",keep:.25,plate:[0,0]},hull:{rough:.45,metal:0,slot:"lit.panel",keep:.8,plate:[2.4,1.3]},worn:{rough:.55,metal:0,slot:"lit.metal",keep:1,plate:[0,0],wear:"paint"},steel:{rough:.42,metal:.55,slot:"lit.metal",keep:.6,plate:[0,0],wear:"metal"},wood:{rough:.6,metal:0,slot:"lit.panel",keep:1,plate:[0,0],wear:"grain"},rock:{rough:.95,metal:0,slot:"lit.panel",keep:1,plate:[0,0],wear:"rock"},plaster:{rough:.9,metal:0,slot:"lit.panel",keep:1,plate:[0,0],wear:"plaster"},sand:{rough:1,metal:0,slot:"lit.panel",keep:1,plate:[0,0],wear:"sand"},sheet:{rough:.55,metal:0,slot:"lit.metal",keep:1,plate:[0,0],wear:"sheet"},awning:{rough:.95,metal:0,slot:"lit.panel",keep:1,plate:[0,0]},foil:{rough:.34,metal:.9,slot:"lit.metal",keep:1,plate:[0,0],wear:"foil"},dyed:{rough:.95,metal:0,slot:"lit.panel",keep:1,plate:[0,0]},solar:{rough:.14,metal:.25,slot:"space.solar",keep:.2,plate:[0,0]},window:{rough:.08,metal:0,slot:"tmpl.ext.window",keep:1,plate:[0,0]},coat:{rough:.34,metal:.12,slot:"lit.panel",keep:1,plate:[0,0]},spar:{rough:.42,metal:0,slot:"lit.panel",keep:1,plate:[0,0]}},S={exposure:{value:1.15},fill:{value:.35},glare:{value:.12},toScreen:{value:1},people:{value:0},flat:{value:1.5},ground:{value:0},detail:{value:1},wind:{value:0}},ve={slow:1.9,fast:3.7,roundS:20*Math.PI},ft=e=>({...e,facets:!1,rim:null}),pt=["paint","metal","grain","rock","plaster","sand","sheet","foil"],B=$.map(e=>ze[e]),dt={litPaint:{value:B.map(e=>new g(w(e.slot)))},litHow:{value:B.flatMap(e=>[e.rough,e.metal,e.keep,e.wear?pt.indexOf(e.wear)+1:0])},litPlate:{value:B.flatMap(e=>[...e.plate])}},ht=`
varying vec3 vLitAt;
varying vec3 vLitUp;
flat varying int vLitKind;
#ifdef LIT_SPACE
flat varying float vLitThin; // the thinnest a part is, m
#endif
#ifdef LIT_KIND_EACH
attribute float plKind;
#endif
#ifdef LIT_SITE
uniform float litWind;
#endif
#ifdef LIT_FROM_VIEW
uniform mat4 litFromView;
#endif
#ifdef LIT_OWN_FRAME
uniform mat4 lampFromView;
varying vec3 vLampAt;
varying vec3 vLampN;
#endif`,mt=`
  vec4 litAt = vec4( transformed, 1.0 );
  vec3 litUp = objectNormal;
#ifdef USE_INSTANCING
  litAt = instanceMatrix * litAt;
  litUp = mat3( instanceMatrix ) * litUp;
#endif
#ifdef LIT_SPACE
  vLitThin = 9.0;
#ifdef USE_INSTANCING
  vLitThin = min( length( instanceMatrix[ 0 ].xyz ), min( length( instanceMatrix[ 1 ].xyz ), length( instanceMatrix[ 2 ].xyz ) ) );
  if ( vLitThin < 0.6 ) vLitThin = max( vLitThin, 0.5 * min( length( instanceMatrix[ 0 ].xyz ), min( length( instanceMatrix[ 1 ].xyz ), 9.0 ) ) ); // a plate is thin, a bar is thin twice
#endif
#endif
  vLitAt = ( modelMatrix * litAt ).xyz;
  vLitUp = mat3( modelMatrix ) * litUp;
#ifdef LIT_FROM_VIEW
  vLitAt = ( litFromView * mvPosition ).xyz; // so far from the scene's middle a place there is kilometres off: from the eye it is right
  vLitUp = mat3( litFromView ) * ( normalMatrix * litUp );
#endif
#ifdef LIT_OWN_FRAME
  vLitAt = transformed;
  vLitUp = objectNormal;
  vLampAt = ( lampFromView * mvPosition ).xyz;
  vLampN = mat3( lampFromView ) * ( normalMatrix * objectNormal );
#endif
#ifdef LIT_SITE
  vLitAt = litAt.xyz; // the card counts a planet in quarter metres; its group's own metres are fine
  vLitUp = litUp;
#endif
#ifdef LIT_KIND_EACH
  vLitKind = int( plKind + 0.5 );
#else
  vLitKind = LIT_KIND;
#endif
#ifdef LIT_SITE
  if ( vLitKind == LIT_AWNING ) { // two slow waves over the site, so strips side by side stay joined
    float stir = 0.022 * sin( ${ve.slow} * litWind + 1.7 * litAt.x + 0.6 * litAt.z ) + 0.012 * sin( ${ve.fast} * litWind - 1.1 * litAt.x + 2.3 * litAt.z );
    mvPosition.xyz += mat3( modelViewMatrix ) * vec3( 0.0, stir, 0.0 );
    gl_Position = projectionMatrix * mvPosition;
  }
#endif`,fe=`
// the filmic curve (Narkowicz's fit): bright lamps roll off, no hard white
vec3 litCurve( vec3 c ) { return clamp( ( c * ( 2.51 * c + 0.03 ) ) / ( c * ( 2.43 * c + 0.59 ) + 0.14 ), 0.0, 1.0 ); }`,ut=`
#ifdef LIT_FROM_VIEW
uniform mat4 litFromView;
#endif
#define LIT_KINDS ${B.length}
uniform vec3 litPaint[ LIT_KINDS ];
uniform vec4 litHow[ LIT_KINDS ];
uniform vec2 litPlate[ LIT_KINDS ];
uniform float litExposure;
uniform float litFill;
uniform float litGlare;
uniform float litToScreen;
varying vec3 vLitAt;
varying vec3 vLitUp;
flat varying int vLitKind;
#ifdef LIT_SITE
uniform float litDetail;
#endif
float litHash( vec2 p ) { return fract( sin( dot( p, vec2( 12.9898, 78.233 ) ) ) * 43758.5453 ); }
// one set of joints, faded out where they are finer than a pixel
float litJoint( float x, float size ) {
  float w = fwidth( x );
  float d = abs( fract( x / size + 0.5 ) - 0.5 ) * size;
  return ( 1.0 - smoothstep( 0.004, 0.004 + max( w, 0.002 ) * 1.5, d ) ) * clamp( 0.012 / max( w, 1e-4 ), 0.0, 1.0 );
}
// soft spots in space, 0..1, from a grid of dice (P86: no pictures for wear either)
float litDie( vec3 p ) { p = fract( p * 0.1031 ); p += dot( p, p.zyx + 31.32 ); return fract( ( p.x + p.y ) * p.z ); }
float litSpot( vec3 p ) {
  vec3 i = floor( p );
  vec3 f = p - i;
  f = f * f * ( 3.0 - 2.0 * f );
  vec2 e = vec2( 0.0, 1.0 );
  return mix(
    mix( mix( litDie( i ), litDie( i + e.yxx ), f.x ), mix( litDie( i + e.xyx ), litDie( i + e.yyx ), f.x ), f.y ),
    mix( mix( litDie( i + e.xxy ), litDie( i + e.yxy ), f.x ), mix( litDie( i + e.xyy ), litDie( i + e.yyy ), f.x ), f.y ), f.z );
}
// how much of a pattern this fine is left at this distance: half a spot a pixel and it is its mean
// folds that run four ways: the way the one on top leans (xyz), and how high it is, 0 to 1 (w)
vec4 litFold( vec3 q ) {
  vec3 a = vec3( 0.83, 0.41, 0.37 ), b = vec3( -0.52, 0.71, 0.48 ), c = vec3( 0.29, -0.63, 0.72 ), d = vec3( 0.61, 0.57, -0.55 );
  vec4 f = fract( vec4( dot( q, a ), dot( q, b ), dot( q, c ), dot( q, d ) ) ) - 0.5;
  vec4 h = abs( f );
  vec4 top = vec4( sign( f.x ) * a, h.x );
  if ( h.y > top.w ) top = vec4( sign( f.y ) * b, h.y );
  if ( h.z > top.w ) top = vec4( sign( f.z ) * c, h.z );
  if ( h.w > top.w ) top = vec4( sign( f.w ) * d, h.w );
  top.w *= 2.0;
  return top;
}
float litFine( float spotM ) { return 1.0 - smoothstep( 0.25, 0.6, max( length( dFdx( vLitAt ) ), length( dFdy( vLitAt ) ) ) / spotM ); }
${fe}
#ifdef LIT_OWN_FRAME
varying vec3 vLampAt;
varying vec3 vLampN;
${ke}
#endif`,vt=`
  vec4 litK = litHow[ vLitKind ];
  vec3 litOwn = diffuseColor.rgb;
  diffuseColor.rgb = mix( litPaint[ vLitKind ], diffuseColor.rgb, litK.z );
#ifdef LIT_DYED
  // the full Sun and the curve after it make a deep colour pale: it goes in deeper, by half at most, and white as it is
  float litWhite = min( diffuseColor.r, min( diffuseColor.g, diffuseColor.b ) ) / max( max( diffuseColor.r, max( diffuseColor.g, diffuseColor.b ) ), 1e-4 );
  diffuseColor.rgb *= mix( 0.5, 1.0, litWhite * litWhite );
#endif
  float litRough = litK.x;
  float litMetal = litK.y;
  float litHigh = 0.0; // how far the surface stands out here, m
  vec3 litTilt = vec3( 0.0 ); // how it leans here besides, m a metre, in the thing's own axes
  if ( litK.w > 0.5 ) {
    float broad = litSpot( vLitAt * 5.0 );
    float fineLeft = litFine( 0.03 );
#ifdef LIT_SITE
    fineLeft *= litDetail;
#endif
    float fine = 0.5; // worked out only where some of it is left to see
    if ( fineLeft > 0.0 ) fine = mix( 0.5, litSpot( vLitAt * 34.0 ), fineLeft );
    if ( litK.w > 7.5 ) { // foil: flat bits between creases that run every way, large ones and small ones
      vec3 q = vLitAt * 3.1 + 0.5 * vec3( litSpot( vLitAt * 2.3 ), litSpot( vLitAt * 2.3 + 7.0 ), litSpot( vLitAt * 2.3 + 13.0 ) );
      vec4 big = litFold( q );
      vec4 fineFold = litFold( q.yzx * 2.7 + 4.0 );
      float crease = big.w;
      litTilt = litFine( 0.12 ) * 0.3 * big.xyz + litFine( 0.05 ) * 0.16 * fineFold.zxy;
      diffuseColor.rgb *= 0.86 + 0.14 * broad + 0.16 * ( crease - 0.5 );
      litRough += 0.16 * ( broad - 0.5 );
    } else if ( litK.w < 1.5 || litK.w > 6.5 ) { // paint: dulled in patches, dirt run down it, chipped through to the metal
      float run = litSpot( vLitAt * vec3( 22.0, 1.6, 22.0 ) );
      float chip = smoothstep( 0.72, 0.76, 0.55 * broad + 0.45 * fine ) * litFine( 0.05 );
      diffuseColor.rgb *= ( 0.8 + 0.32 * broad ) * ( 1.0 - 0.16 * smoothstep( 0.55, 0.9, run ) );
      diffuseColor.rgb = mix( diffuseColor.rgb, litPaint[ vLitKind ] * 0.7, chip );
      litRough = mix( litRough + 0.25 * ( broad - 0.5 ), 0.38, chip );
      litMetal = 0.7 * chip;
      if ( litK.w > 6.5 && abs( normalize( vLitUp ).y ) < 0.5 ) { // ribs, a third of a metre each, on its sides
        float rib = fract( ( abs( normalize( vLitUp ).x ) > 0.7 ? vLitAt.z : vLitAt.x ) / 0.32 );
        float up = smoothstep( 0.0, 0.2, rib ) - smoothstep( 0.5, 0.7, rib );
        litHigh = 0.045 * up;
        diffuseColor.rgb *= 0.8 + 0.2 * up;
      }
    } else if ( litK.w < 2.5 ) { // metal: brushed, stained brown in spots, bright where hands go
      float brushLeft = litFine( 0.006 );
      float brush = 0.5;
      if ( brushLeft > 0.0 ) brush = mix( 0.5, litSpot( vLitAt * vec3( 40.0, 260.0, 40.0 ) ), brushLeft );
      float stain = smoothstep( 0.58, 0.8, 0.6 * broad + 0.4 * fine );
      diffuseColor.rgb *= 0.86 + 0.2 * broad + 0.12 * ( brush - 0.5 );
      diffuseColor.rgb = mix( diffuseColor.rgb, diffuseColor.rgb * vec3( 0.66, 0.5, 0.38 ), 0.7 * stain );
      litRough = clamp( litRough + 0.3 * ( broad - 0.5 ) + 0.16 * ( brush - 0.5 ) + 0.3 * stain, 0.1, 1.0 );
      litMetal *= 1.0 - 0.6 * stain;
    } else if ( litK.w < 3.5 ) { // wood: grain along her length, boards a shade apart
      vec3 q = vLitAt * vec3( 1.0, 1.0, 0.07 );
      float ring = 0.5 + 0.5 * sin( 170.0 * ( q.x + q.y ) + 9.0 * litSpot( q * 14.0 ) );
      ring = mix( 0.5, ring, litFine( 0.02 ) );
      diffuseColor.rgb *= 0.88 + 0.12 * ring + 0.24 * ( litSpot( q * 9.0 ) - 0.5 ) + 0.1 * ( fine - 0.5 );
      litRough += 0.18 * ( 0.5 - ring );
    } else if ( litK.w < 4.5 ) { // rock: beds one over another, bent a little, cracked and pitted
      float bend = litSpot( vLitAt * 0.35 );
      float bed = vLitAt.y * 2.2 + 2.6 * bend;
      float bands = mix( 0.5, litSpot( vec3( 0.0, bed * 2.0, 0.0 ) ), litFine( 0.12 ) );
      float near = litFine( 0.11 );
#ifdef LIT_SITE
      near *= litDetail;
#endif
      float pits = 0.5;
      if ( near > 0.0 ) pits = mix( 0.5, litSpot( vLitAt * 9.0 ), near );
      diffuseColor.rgb *= 0.62 + 0.34 * bands + 0.22 * broad + 0.26 * bend;
      diffuseColor.rgb = mix( diffuseColor.rgb, diffuseColor.rgb * vec3( 1.18, 0.98, 0.82 ), smoothstep( 0.45, 0.8, bend ) );
      diffuseColor.rgb = mix( vec3( dot( diffuseColor.rgb, vec3( 0.3, 0.6, 0.1 ) ) ), diffuseColor.rgb, 0.72 );
      litHigh = near * ( 0.10 * bands + 0.05 * pits + 0.012 * fine );
    } else if ( litK.w < 5.5 ) { // plaster, concrete: patches, damp at the foot, hair cracks
      float patches = litSpot( vLitAt * 1.3 );
      // a hair's breadth, whatever the distance: as thick as a finger they looked drawn on (New York, 2026-12-30)
      // where a slow noise crosses its middle: of a wide one, or the lines close into little rings, like worms on the wall
      float crackAt = litSpot( vLitAt * 0.45 + 0.1 * vec3( litSpot( vLitAt * 5.0 ), litSpot( vLitAt * 5.0 + 5.0 ), litSpot( vLitAt * 5.0 + 9.0 ) ) + 0.022 * litSpot( vLitAt * 31.0 ) ), crackPx = max( fwidth( crackAt ), 1e-4 );
      float crack = ( 1.0 - smoothstep( 0.0007, 0.0007 + max( 1.5 * crackPx, 0.0005 ), abs( crackAt - 0.5 ) ) ) * clamp( 0.0014 / crackPx, 0.0, 1.0 );
      float crackLeft = litFine( 0.02 );
      crack *= crackLeft > 0.0 ? smoothstep( 0.66, 0.8, litSpot( vLitAt * 0.35 + 7.0 ) ) * crackLeft : 0.0;
      diffuseColor.rgb *= ( 0.78 + 0.26 * patches + 0.12 * ( fine - 0.5 ) ) * ( 1.0 - 0.5 * crack );
      diffuseColor.rgb *= mix( 0.72, 1.0, smoothstep( 0.0, 0.7, vLitAt.y + 0.3 * broad ) );
      litHigh = 0.006 * fine + 0.01 * broad - 0.008 * crack;
    } else { // sand: blown, a shade here and there, grains near by
      diffuseColor.rgb = mix( vec3( dot( diffuseColor.rgb, vec3( 0.3, 0.6, 0.1 ) ) ), diffuseColor.rgb, 0.62 );
      diffuseColor.rgb *= 0.68 + 0.2 * litSpot( vLitAt * 0.9 ) + 0.14 * ( fine - 0.5 );
      litHigh = 0.008 * fine + 0.02 * broad;
    }
  }
  vec2 litP = litPlate[ vLitKind ];
#ifdef LIT_SPACE
  vec3 litGlow = vec3( 0.0 );
#ifdef LIT_OWN_FRAME
  vec3 coatX = dFdx( vLitAt );
  vec3 coatY = dFdy( vLitAt );
  if ( vLitKind == COAT_KIND ) {
    shipCoat( vLitAt, normalize( vLitUp ), coatX, coatY, diffuseColor.rgb, litRough, litMetal, litTilt, litGlow );
    totalEmissiveRadiance += litGlow;
  } else if ( vLitKind == SPAR_KIND ) shipSpar( vLitAt, normalize( vLitUp ), coatX, coatY, diffuseColor.rgb, litRough, litMetal, litTilt );
  else
#endif
  if ( spaceOn > 0.5 ) {
    litP = vec2( 0.0 );
    spaceSkin( vLitKind, vLitThin, vLitAt, normalize( vLitUp ), litOwn, diffuseColor.rgb, litRough, litMetal, litTilt, litGlow );
    totalEmissiveRadiance += litGlow;
  }
#endif
  if ( litP.y > 0.0 ) {
    vec3 litN = abs( normalize( vLitUp ) );
    float litJ;
    vec2 litCell; // which plate, and how many of them a pixel spans
    vec2 litSpan;
    if ( litN.y > 0.6 ) {
      litJ = max( litJoint( vLitAt.x, max( litP.x, litP.y ) ), litJoint( vLitAt.z, litP.y ) );
      vec2 litQ = vec2( vLitAt.x / max( litP.x, litP.y ), vLitAt.z / litP.y );
      litCell = floor( litQ + 0.5 );
      litSpan = fwidth( litQ );
    } else {
      float litS = vLitAt.y;
      litJ = litJoint( litS, litP.y );
      litCell = vec2( floor( litS / litP.y + 0.5 ), 0.0 );
      litSpan = vec2( fwidth( litS / litP.y ), 0.0 );
      if ( litP.x > 0.0 ) { // upright joints too
        float litH = litN.x > litN.z ? vLitAt.z : vLitAt.x;
        litJ = max( litJ, litJoint( litH, litP.x ) );
        litCell.y = floor( litH / litP.x + 0.5 );
        litSpan.y = fwidth( litH / litP.x );
      }
    }
    // each plate a shade of its own; all the mean where a pixel takes in a good part of one, or far ones run into streaks
    float litVar = mix( litHash( litCell ), 0.5, smoothstep( 0.08, 0.35, max( litSpan.x, litSpan.y ) ) );
    diffuseColor.rgb *= ( 0.96 + 0.08 * litVar ) * ( 1.0 - 0.45 * litJ );
    litRough = clamp( litRough + ( litVar - 0.5 ) * 0.08 + 0.4 * litJ, 0.02, 1.0 );
  }`,gt=`#include <normal_fragment_maps>
  // a height's step, and a lean that is known: taken as it is, for a step between points shows as squares where it breaks
  vec2 litStep = vec2( dFdx( litHigh ) + dot( litTilt, dFdx( vLitAt ) ), dFdy( litHigh ) + dot( litTilt, dFdy( vLitAt ) ) );
  if ( litDetail > 0.5 && litStep != vec2( 0.0 ) ) {
    vec3 sx = dFdx( - vViewPosition );
    vec3 sy = dFdy( - vViewPosition );
    vec3 r1 = cross( sy, normal );
    vec3 r2 = cross( normal, sx );
    float det = dot( sx, r1 );
    vec2 dh = clamp( litStep, - 0.7 * length( sx ), 0.7 * length( sx ) );
    normal = normalize( abs( det ) * normal - sign( det ) * ( dh.x * r1 + dh.y * r2 ) );
  }`,xt=`
#ifdef LIT_GLASS
  // lit, a toy's tint is milk: clear glass clearer (0.7 to 0.4), frosted nearly as it is (0.95 to 0.88)
  diffuseColor.a = pow( diffuseColor.a, 2.5 );
  float litA = clamp( diffuseColor.a + max( totalSpecular.r, max( totalSpecular.g, totalSpecular.b ) ), 0.0, 1.0 );
  outgoingLight = ( totalDiffuse * diffuseColor.a + totalSpecular ) / max( litA, 1e-3 );
  diffuseColor.a = litA;
#if defined( LIT_SPACE ) && defined( LIT_OWN_FRAME )
  // her windscreen: dark from outside, in a frame; from her seat as it was
  if ( ( lampFromView * vec4( 0.0, 0.0, 0.0, 1.0 ) ).z < vLampAt.z ) coatScreen( vLampAt, totalSpecular, outgoingLight, diffuseColor.a );
  else outgoingLight = litOwn, diffuseColor.a = opacity;
#endif
#endif
#include <opaque_fragment>`,wt=`#include <normal_fragment_maps>
#ifdef LIT_SPACE
  vec3 litFlat = normalize( cross( dFdx( vViewPosition ), dFdy( vViewPosition ) ) );
  if ( spaceOn > 0.5 ) normal = litFlat; // plates are flat: a round shade on them and their own flat shadow do not agree
#ifdef LIT_OWN_FRAME
  if ( vLitKind == SPAR_KIND ) { // a mast has a frame of its own: its lean by how the place changes from pixel to pixel, in metres
    vec3 sx = dFdx( - vViewPosition ) * length( lampFromView[ 0 ].xyz );
    vec3 sy = dFdy( - vViewPosition ) * length( lampFromView[ 0 ].xyz );
    vec3 r1 = cross( sy, litFlat );
    vec3 r2 = cross( litFlat, sx );
    float det = dot( sx, r1 );
    normal = normalize( abs( det ) * litFlat + sign( det ) * ( dot( litTilt, coatX ) * r1 + dot( litTilt, coatY ) * r2 ) );
  } else if ( ( spaceOn > 0.5 || vLitKind == COAT_KIND ) && litTilt != vec3( 0.0 ) ) {
#else
  if ( spaceOn > 0.5 && litTilt != vec3( 0.0 ) ) {
#endif
#ifdef LIT_OWN_FRAME
    normal = normalize( normal + litTilt * mat3( lampFromView ) / length( lampFromView[ 0 ].xyz ) ); // turned back: her own axes to the eye's
#else
#ifdef LIT_FROM_VIEW
    normal = normalize( normal + litTilt * mat3( litFromView ) / length( litFromView[ 0 ].xyz ) );
#else
    normal = normalize( normal + mat3( viewMatrix ) * litTilt );
#endif
#endif
  }
#endif`,yt=`#include <lights_fragment_maps>
#ifdef LIT_SPACE
  float litSun = 1.0;
  if ( spaceOn > 0.5 ) {
    vec3 spaceFace = inverseTransformDirection( normal, viewMatrix );
    vec3 spaceWay = inverseTransformDirection( reflect( - geometryViewDir, normal ), viewMatrix );
    iblIrradiance += spaceFall( spaceFace ) + spaceLamps( vLitAt, normalize( vLitUp ) );
#ifdef LIT_OWN_FRAME
    iblIrradiance += jetLight( vLampAt, normalize( vLampN ) * faceDirection );
#endif
    radiance += spaceSeen( normalize( mix( spaceWay, spaceFace, material.roughness * material.roughness ) ), material.roughness );
    litSun = sunShade( - vViewPosition, litFlat );
  }
#ifdef LIT_OWN_FRAME
  else if ( vLitKind == COAT_KIND ) iblIrradiance += coatNight * spaceLamps( vLitAt, normalize( vLitUp ) ) + coatGround * max( 0.0, - normalize( vLitUp ).y + 0.15 ); // the same lamps, down on the ground, and what the ground throws back
#endif
#endif`;function Dt(e,t,a=!1,o=!1,i=!1,l=null){const n=e,r=ze[t],s=new De({roughness:r.rough,metalness:r.metal,vertexColors:n.vertexColors,fog:n.fog});s.name=`lit:${t}`,s.color=n.color,"emissive"in n&&(s.emissive=n.emissive),s.polygonOffset=e.polygonOffset,s.polygonOffsetFactor=e.polygonOffsetFactor,s.polygonOffsetUnits=e.polygonOffsetUnits,t==="glass"&&e.side===Ne&&(s.forceSinglePass=!0);const c=!!e.userData.ownFrame,p=!!e.userData.sunless,m=$e(e),d=Re(e);m&&Oe(s,ft(m.look),m.o);const[O,R]=[s.onBeforeCompile,m?s.customProgramCacheKey():""];return s.customProgramCacheKey=()=>`lit|${t}|${+a}${+c}${o?"s":""}${i?"o":""}${l?"v":""}${p?"|sunless":""}|${R}|${d?.key??""}`,s.onBeforeCompile=(L,C)=>{m&&O.call(s,L,C),Object.assign(L.uniforms,dt,{litExposure:S.exposure,litFill:S.fill,litGlare:S.glare,litToScreen:S.toScreen,litWind:S.wind,litDetail:S.detail},c?Me:null,i?{...Ie,...lt}:null,i&&c?j:null,l?{litFromView:l}:null);const pe=`${i?`#define LIT_SPACE
`:""}${l?`#define LIT_FROM_VIEW
`:""}#define LIT_KIND ${$.indexOf(t)}
${a?`#define LIT_KIND_EACH
`:""}${t==="glass"?`#define LIT_GLASS
`:""}${t==="dyed"?`#define LIT_DYED
`:""}${c?`#define LIT_OWN_FRAME
`:""}${o?`#define LIT_SITE
#define LIT_AWNING ${$.indexOf("awning")}
`:""}`;o&&Se(L),L.vertexShader=L.vertexShader.replace("#include <common>",`#include <common>
${pe}${ht}`).replace("#include <project_vertex>",`#include <project_vertex>
${mt}`),L.fragmentShader=L.fragmentShader.replace("#include <common>",`#include <common>
${pe}${ut}${i?ct+nt+(c?it:""):""}`).replace("#include <color_fragment>",`#include <color_fragment>
${vt}`).replace("#include <normal_fragment_maps>",o?gt:i?wt:"#include <normal_fragment_maps>").replace("#include <roughnessmap_fragment>","float roughnessFactor = litRough;").replace("#include <metalnessmap_fragment>","float metalnessFactor = litMetal;").replace("#include <lights_fragment_maps>",`irradiance *= litFill;
#ifdef LIT_OWN_FRAME
  irradiance += shipLight( vLampAt, normalize( vLampN ) * faceDirection );
#endif
`+yt).replace("#include <aomap_fragment>",`#include <aomap_fragment>
  reflectedLight.directSpecular *= litGlare;${i?`
  reflectedLight.directDiffuse *= litSun * mix( vec3( 1.0 ), spaceDim, spaceOn );
  reflectedLight.directSpecular *= litSun * mix( vec3( 1.0 ), spaceDim, spaceOn );`:""}${p?`
  reflectedLight.directDiffuse = reflectedLight.directSpecular = vec3( 0.0 );`:""}`).replace("#include <opaque_fragment>",xt).replace("#include <tonemapping_fragment>",`if ( litToScreen > 0.5 ) gl_FragColor.rgb = litCurve( gl_FragColor.rgb * litExposure );
#ifdef LIT_OWN_FRAME
  // her deck lies a finger over its strips: they show through it
  if ( lampOn * lampSeen > 0.5 && vLampN.y > 0.9 * length( vLampN ) ) gl_FragColor.rgb = lampStrip( vLampAt, lampRim, gl_FragColor.rgb );
#endif`),d&&(d.paint(L),d.gloss&&(L.fragmentShader=L.fragmentShader.replace("float roughnessFactor = litRough;",`float roughnessFactor = mix( litRough, 0.07, ${d.gloss} );`).replace("#include <normal_fragment_maps>",`litHigh *= 1.0 - ${d.gloss}; litTilt *= 1.0 - ${d.gloss};
vec3 litBare = normal;
#include <normal_fragment_maps>`).replace("#include <clearcoat_normal_fragment_maps>",`normal = normalize( mix( normal, litBare, smoothstep( 0.02, 0.15, fwidth( ${d.gloss} ) ) ) );
#include <clearcoat_normal_fragment_maps>`)))},s}function Nt(e){Object.assign(e.uniforms,{litGround:S.ground,litExposure:S.exposure}),e.fragmentShader=e.fragmentShader.replace("#include <common>",`#include <common>
uniform float litGround; uniform float litExposure;
${fe}`).replace("#include <lights_fragment_maps>",`if ( litGround > 0.0 ) irradiance *= litGround;
#include <lights_fragment_maps>`).replace("#include <tonemapping_fragment>",`#include <tonemapping_fragment>
  if ( litGround > 0.0 ) gl_FragColor.rgb = litCurve( litExposure * mix( vec3( dot( gl_FragColor.rgb, vec3( 0.3, 0.6, 0.1 ) ) ), gl_FragColor.rgb, 0.68 ) );`)}const ge=new WeakSet;function Et(e){if(ge.has(e))return;ge.add(e);const[t,a]=[e.onBeforeCompile,e.customProgramCacheKey()],o="isMeshStandardMaterial"in e?"litFill":"litFlat";e.customProgramCacheKey=()=>`${a}|person`,e.onBeforeCompile=(i,l)=>{t.call(e,i,l),i.vertexShader.includes(Ee)&&Se(i),Object.assign(i.uniforms,{litPeople:S.people,litExposure:S.exposure,litFill:S.fill,litFlat:S.flat,litGlare:S.glare},Me),i.fragmentShader=i.fragmentShader.replace("#include <common>",`#include <common>
uniform float litPeople; uniform float litExposure; uniform float litFill; uniform float litFlat; uniform float litGlare; uniform mat4 lampFromView;
${fe}
${ke}
${He}`).replace("#include <lights_fragment_maps>",`irradiance *= mix( 1.0, ${o}, litPeople );
if ( lampOn > 0.5 ) { // aboard: her strips, as on her walls
  vec3 litShip = ( lampFromView * vec4( - vViewPosition, 1.0 ) ).xyz;
  irradiance += litPeople * shipInside( litShip ) * shipLight( litShip, normalize( mat3( lampFromView ) * normal ) );
}
#include <lights_fragment_maps>`).replace("#include <aomap_fragment>",`#include <aomap_fragment>
  reflectedLight.directSpecular *= mix( 1.0, litGlare, litPeople );`).replace("#include <tonemapping_fragment>",`#include <tonemapping_fragment>
  gl_FragColor.rgb = mix( gl_FragColor.rgb, litCurve( gl_FragColor.rgb * litExposure ), litPeople );`)},e.needsUpdate=!0}export{fe as C,Ft as F,S as L,Ie as S,ve as W,Nt as a,Dt as b,lt as c,T as d,Ct as e,Tt as f,j as g,H as h,It as i,Et as l,zt as p,Pt as s};
