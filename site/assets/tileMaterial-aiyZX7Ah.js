import{Z as Oe,R as Re,a1 as Te,L as Ne,a as Ie,b as U,i as Me,j as b,m as ie,D as ke,V,l as He,M as be,ao as Ue}from"./three.module-DUBrTe6N.js";import{a as Ve,t as Be}from"./litSurface-BjcvMlTJ.js";import{E as je,S as qe,P as Ke,C as Ze,M as I,a as Q,D as Xe}from"./earthPhoto-B4AS7Hfp.js";import{L as Ye}from"./lowSun-Bfto5dqX.js";import{s as Qe}from"./nearShadow-CmRSmn6F.js";import{c as Je}from"./surfaces-CuxTtWx2.js";import{p as _}from"./palette-e-tnFoMu.js";import{I as eo,d as oo,E as te,P as $e,e as to,f as x,B as J,i as N,Z as no}from"./generatePlanet-BObXXpZG.js";import{M as ao,a as ro}from"./moonGround-BbayPs-G.js";const io=6,Ee=16,so=10,Z=["umbrella","round","pointed","giant","bush","palm","pine"],co={umbrella:{height:[4.5,8.5],spread:.72,trunk:.05,bare:.6},round:{height:[5,11],spread:.4,trunk:.08,bare:.3},pointed:{height:[6,14],spread:.2,trunk:.11,bare:.12},giant:{height:[12,22],spread:.34,trunk:.075,bare:.5},bush:{height:[.6,2.1],spread:.75,trunk:0,bare:0},palm:{height:[4.5,9.5],spread:.26,trunk:.085,bare:.8},pine:{height:[8,15],spread:.19,trunk:.085,bare:.52}},ce=6,uo=45,lo=e=>e*Math.PI/2,mo=e=>Math.max(Ee,2**Math.round(Math.log2(lo(e)/io))),vt=e=>Math.log2(mo(e)/Ee),pt=e=>e.zoneAt?e.liquid==="water":e.paletteName==="temperate",ho=72;function xt(e,o){const n=Math.abs(Math.asin(o.y/Math.hypot(o.x,o.y,o.z))*180/Math.PI);if(n>ho)return;if(e.zoneAt)return e.zoneAt(o);const t=e.terrain.seaLevel,a=e.elevationAt(o),r=(a-t)/(1-t);if(!(r<.06||r>=.6||e.colorAt(o,a)===eo))return r>=.35||n>50?"boreal":n<24?"savanna":"temperate"}function wt(e,o){const n=o*so,t=co[Z[e[n+6]]];return t.trunk?{x:e[n],y:e[n+1],z:e[n+2],radius:Math.max(.1,t.trunk*e[n+4]),height:Math.max(2.4,e[n+3]*t.bare)}:null}const C=256,$=(e,o,n)=>{let t=Math.imul(e,374761393)^Math.imul(o,668265263)^Math.imul(n,2147483647);return t=Math.imul(t^t>>>13,1274126177),((t^t>>>16)>>>0)/4294967296},O=(e,o)=>(e%o+o)%o;function G(e,o,n,t){const[a,r]=[e*n,o*n],[s,i]=[Math.floor(a),Math.floor(r)],[h,l]=[a-s,r-i].map(u=>u*u*(3-2*u)),m=(u,f)=>$(O(s+u,n),O(i+f,n),t);return(m(0,0)*(1-h)+m(1,0)*h)*(1-l)+(m(0,1)*(1-h)+m(1,1)*h)*l}function fo(e,o,n){const[t,a]=[e*n,o*n],[r,s]=[Math.floor(t),Math.floor(a)];let i=0;for(let h=-1;h<=1;h++)for(let l=-1;l<=1;l++){const[m,u]=[O(r+l,n),O(s+h,n)];if($(m,u,7)>.45)continue;const f=.14+.3*$(m,u,8)**2,d=(t-r-l-.25-.5*$(m,u,9))/f,v=(a-s-h-.25-.5*$(m,u,10))/(f*(.65+.35*$(m,u,11))),E=d*d+v*v;E<1&&(i=Math.max(i,.58+.2*$(m,u,12)-.26*d-.3*E*E))}return Math.min(1,i)}function go(e,o,n){let[t,a]=[0,.5];for(const r of vo){const[s,i,h]=[Math.floor(e/r),Math.floor(o/r),Math.floor(n/r)],[l,m,u]=[e/r-s,o/r-i,n/r-h].map(v=>v*v*(3-2*v)),f=(v,E,z)=>$(s+v+31*(h+z),i+E,21+(h+z)),d=v=>(f(0,0,v)*(1-l)+f(1,0,v)*l)*(1-m)+(f(0,1,v)*(1-l)+f(1,1,v)*l)*m;t+=a*(d(0)*(1-u)+d(1)*u),a*=a===.5?.6:2/3}return t}const vo=[700,260,95];let T;function Ge(){if(T)return T;const e=C,o=Array.from({length:4},()=>new Float32Array(e*e));for(let n=0;n<e;n++)for(let t=0;t<e;t++){const[a,r,s]=[t/e,n/e,n*e+t];o[0][s]=.4*$(t,n,1)+.35*G(a,r,96,2)+.25*G(a,r,40,3),o[1][s]=.5*G(a,r,12,4)+.3*G(a,r,26,5)+.2*G(a,r,54,6),o[2][s]=fo(a,r,22),o[3][s]=.6*G(a,r,5,13)+.3*G(a,r,11,14)+.1*G(a,r,23,15)}T=new Uint8Array(e*e*4);for(let n=0;n<4;n++){const t=o[n];let a=0,r=0;for(const i of t)a+=i/t.length,r+=i*i/t.length;const s=n===2?0:.19/Math.sqrt(r-a*a);for(let i=0;i<t.length;i++)T[i*4+n]=Math.round(255*Math.min(1,Math.max(0,s?.5+(t[i]-a)*s:t[i])))}return T}function ue(e,o,n){const t=C,a=Ge(),[r,s]=[e*t-.5,o*t-.5],[i,h]=[Math.floor(r),Math.floor(s)],[l,m]=[r-i,s-h],u=(f,d)=>a[(O(h+d,t)*t+O(i+f,t))*4+n]/255;return(u(0,0)*(1-l)+u(1,0)*l)*(1-m)+(u(0,1)*(1-l)+u(1,1)*l)*m}function yt(){const e=new Oe(Ge(),C,C,Re);return e.wrapS=e.wrapT=Te,e.magFilter=Ne,e.minFilter=Ie,e.generateMipmaps=!0,e.anisotropy=8,e.needsUpdate=!0,e}const g=1024,S={fine:[384,96],clump:[61,-40],patch:[23,13],wide:[5,-4]},D=(e,o,n)=>{const t=Math.min(1,Math.max(0,(n-e)/(o-e)));return t*t*(3-2*t)};function po([e,o,n],t=0){const[a,r]=[Math.max(e,o,n),Math.min(e,o,n)],s=D(.5,.75,r);if(s===0&&n>1.2*e&&n>o)return{green:0,dry:0,stone:0,snow:0,land:0};const i=(o-e)/Math.max(e,o,1e-6),h=D(.2,.35,a>0?(a-r)/a:0)*(1-s),l=D(.2,.55,i)*h,m=.2126*e+.7152*o+.0722*n,u=D(-.24,-.08,i)*h*(1-l)*(1-t*D(.56,.64,m)),f=(1-l-u)*(1-s)*(1-D(.2,.42,m));return{green:l,dry:u,stone:f,snow:s,land:1}}const X={patch:.6,wide:.4},le={green:.66,dry:.56},We=.42,Fe=[1.02,1,.42];function St(e,o){const n=.2126*e[0]+.7152*e[1]+.0722*e[2];return e.map((t,a)=>t+(n*Fe[a]-t)*We*o)}const Ae=14,_e=.55,P=[.379,.617],me=([e,o],n,t)=>[(e*n+o*t)/g,(e*t-o*n)/g];function xo(e){const o=e.map(t=>Math.abs(t)**8),n=o[0]+o[1]+o[2];return[o[0]/n,o[1]/n,o[2]/n]}function Mt(e,o,n=.5){const t=n*Ae,a=Math.floor(t),r=D(.2,.8,t-a),s=([m,u])=>ue(m+a*P[0],u+a*P[1],3)*(1-r)+ue(m+(a+1)*P[0],u+(a+1)*P[1],3)*r,i=xo(o),h=[[e[1],e[2]],[e[2],e[0]],[e[0],e[1]]];let l=0;for(let m=0;m<3;m++){if(i[m]<.02)continue;const[u,f]=h[m];l+=i[m]*(X.patch*s(me(S.patch,u,f))+X.wide*s(me(S.wide,u,f)))}return .5+(l-.5)*1.35+(n-.5)*_e}function bt(e,o,n,t,a,r=!1){const s=n.length/3,i=new Float32Array(s*4),h=o.map(d=>d-Math.floor(d/g)*g),l=a&&Float32Array.from({length:s},(d,v)=>a.at({x:a.positions[v*3]+o[0],y:a.positions[v*3+1]+o[1],z:a.positions[v*3+2]+o[2]})),m=(d,v)=>{const E=new Uint8Array(s*4);let z;for(let A=0;A<s;A++){const M=A*3,Y=l?l[A]:0,L=z&&(!l||Y===l[A-1])&&d[M]===d[M-3]&&d[M+1]===d[M-2]&&d[M+2]===d[M-1]?z:po([d[M],d[M+1],d[M+2]],Y);z=L,E.set([r?0:255*L.green,r?0:255*L.dry,255*L.stone,255*L.snow],A*4),v&&i.set([h[0],h[1],h[2],L.land*(1+Y)],A*4)}return E};e.setAttribute("groundMix",new U(m(n,!0),4,!0)),e.setAttribute("morphMix",new U(m(t,!1),4,!0)),e.setAttribute("grainFrom",new U(i,4));const u=e.getAttribute("position"),f=new Float32Array(s);for(let d=0;d<s;d++)f[d]=u?go(u.getX(d)+o[0],u.getY(d)+o[1],u.getZ(d)+o[2]):.5;e.setAttribute("groundWide",new U(f,1))}const he={decl:`
attribute vec4 groundMix;
attribute vec4 morphMix;
attribute vec4 grainFrom;
attribute float groundWide;
varying float vWide;
varying vec4 vGroundMix;
varying vec4 vGrain;
varying vec3 vGroundN;
varying float vFlat;`,main:`
  vGroundMix = mix( groundMix, morphMix, tileMorph );
  vGrain = vec4( transformed + grainFrom.xyz, grainFrom.w );
  vGroundN = objectNormal;
  vWide = groundWide;
  vFlat = dot( objectNormal, normalize( tileWorld0 ) );`},B=([e,o])=>`mat2( ${(e/g).toFixed(8)}, ${(-o/g).toFixed(8)}, ${(o/g).toFixed(8)}, ${(e/g).toFixed(8)} )`,w=e=>e.toFixed(4),wo=`
uniform sampler2D uGround;
uniform vec3 uSoil;
uniform vec3 uSoilDry;
uniform vec3 uStone;
uniform float uWet;
varying vec4 vGroundMix;
varying vec4 vGrain;
varying vec3 vGroundN;
varying float vFlat;
varying float vWide;
vec2 gFromA;
vec2 gFromB;
float gAB;
vec4 groundUneven( vec2 q, vec2 dx, vec2 dy ) {
  return mix( textureGrad( uGround, q + gFromA, dx, dy ), textureGrad( uGround, q + gFromB, dx, dy ), gAB );
}
const mat2 FINE = ${B(S.fine)};
const mat2 CLUMP = ${B(S.clump)};
const mat2 PATCH = ${B(S.patch)};
const mat2 WIDE = ${B(S.wide)};
vec3 gFine = vec3( 0.0 );
vec3 gClump = vec3( 0.0 );
float gPatch = 0.0;
void groundSide( vec2 q, vec2 dx, vec2 dy, float w ) {
  gPatch += w * ( ${w(X.patch)} * groundUneven( PATCH * q, PATCH * dx, PATCH * dy ).a + ${w(X.wide)} * groundUneven( WIDE * q, WIDE * dx, WIDE * dy ).a );
#ifdef GROUND_REAL
  gFine += w * textureGrad( uGround, FINE * q, FINE * dx, FINE * dy ).rgb;
  gClump += w * groundUneven( CLUMP * q, CLUMP * dx, CLUMP * dy ).rgb;
#endif
}`,yo=.7,De=`
  #ifdef USE_FOG
  gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor, smoothstep( fogNear, mix( 1.0, ${yo}, smoothstep( 150.0, 600.0, fogFar ) ) * fogFar, vFogDepth ) );
  #endif`;function $t(e){const[o,n]=[e.onBeforeCompile.bind(e),e.customProgramCacheKey.bind(e)];return e.onBeforeCompile=(t,a)=>{if(o(t,a),!t.fragmentShader.includes("#include <fog_fragment>"))throw new Error("hazed as ground: no fog in this material");t.fragmentShader=t.fragmentShader.replace("#include <fog_fragment>",De)},e.customProgramCacheKey=()=>`${n()}|ground-haze`,e}const So=.58,R="// ground end",Mo=`
#include <color_fragment>
  float gLand = min( vGrain.w, 1.0 );
  if ( gLand > 0.01 ) {
    float gSoft = clamp( vGrain.w - 1.0, 0.0, 1.0 );
    vec3 gDx = dFdx( vGrain.xyz );
    vec3 gDy = dFdy( vGrain.xyz );
    // from the air the patches go before their repeat is seen; along the ground they stay
    float gSee = gLand * ( 1.0 - smoothstep( 1.0, 5.0, min( length( gDx ), length( gDy ) ) ) );
    float gStep = vWide * ${w(Ae)};
    gFromA = floor( gStep ) * vec2( ${P.map(w).join(", ")} );
    gFromB = gFromA + vec2( ${P.map(w).join(", ")} );
    gAB = smoothstep( 0.2, 0.8, fract( gStep ) );
    vec3 gW = pow( abs( normalize( vGroundN ) ), vec3( 8.0 ) );
    gW /= gW.x + gW.y + gW.z;
    if ( gW.x > 0.02 ) groundSide( vGrain.yz, gDx.yz, gDy.yz, gW.x );
    if ( gW.y > 0.02 ) groundSide( vGrain.zx, gDx.zx, gDy.zx, gW.y );
    if ( gW.z > 0.02 ) groundSide( vGrain.xy, gDx.xy, gDy.xy, gW.z );
    gPatch = 0.5 + ( gPatch - 0.5 ) * 1.35 + ( vWide - 0.5 ) * ${w(_e)};
    vec3 gBase = diffuseColor.rgb;
    float gGrass = vGroundMix.x + vGroundMix.y;
    float gSand = max( 0.0, 1.0 - gGrass - vGroundMix.z - vGroundMix.w );
    float gSoilFrom = mix( ${w(le.green)}, ${w(le.dry)}, vGroundMix.y / max( gGrass, 0.001 ) );
    vec3 gSoil = mix( uSoil, uSoilDry, vGroundMix.y / max( gGrass, 0.001 ) );
    // stone keeps something of the land's own colour: rust on Mars, grey on the Moon
    vec3 gStone = mix( uStone, gBase, 0.45 );
    vec3 gC = gBase;
#ifdef GROUND_REAL
    gC = mix( gC, dot( gC, vec3( 0.2126, 0.7152, 0.0722 ) ) * vec3( ${Fe.map(w).join(", ")} ), ${w(We)} * vGroundMix.x );
    float gBroken = gPatch + 0.30 * ( gClump.g - 0.5 ) + 0.16 * ( gFine.r - 0.5 );
    float gBare = smoothstep( gSoilFrom - 0.05, gSoilFrom + 0.07, gBroken ) * step( 0.02, gGrass ) * min( 1.0, gGrass * 1.4 ) * ( 1.0 - gSoft );
    // there the grass is only drier in patches, with no edge to them
    gC *= mix( vec3( 1.0 ), vec3( 1.2, 1.04, 0.82 ), 0.6 * gSoft * gGrass * smoothstep( gSoilFrom - 0.22, gSoilFrom + 0.2, gBroken ) );
    // blades, or grains; clumps of darker and drier
    float gAmp = 0.62 * gGrass + 0.22 * gSand + 0.42 * vGroundMix.z + 0.07 * vGroundMix.w;
    gC *= 1.0 + gAmp * ( 1.5 * ( gFine.r - 0.5 ) + 0.6 * ( gClump.g - 0.5 ) );
    gC *= 1.0 + ( 0.5 * gGrass + 0.22 * ( 1.0 - gGrass ) * ( 1.0 - 0.7 * vGroundMix.w ) ) * ( 0.5 - gPatch );
    // on a dune's pale grass less red would be mint
    gC.r *= 1.0 + gGrass * ( 1.0 - 0.75 * gSoft * vGroundMix.y ) * ( 0.32 * ( gClump.r - 0.5 ) + 0.45 * ( gPatch - 0.5 ) );
    vec3 gEarth = gSoil * ( 1.0 + 0.55 * ( gFine.r - 0.5 ) + 0.5 * ( gClump.g - 0.5 ) );
    gC = mix( gC, gEarth, gBare );
    // pebbles: many on stony ground and bare soil, few in grass
    float gPebbly = clamp( 0.9 * gBare + 0.95 * vGroundMix.z + 0.35 * gSand + 0.25 * vGroundMix.y, 0.0, 1.0 ) * ( 1.0 - gSoft );
    float gThere = smoothstep( 0.05, 0.4, gFine.b ) * smoothstep( 0.78 - 0.5 * gPebbly, 0.9 - 0.5 * gPebbly, gClump.g + 0.25 * gPebbly );
    gC = mix( gC, gStone * ( 0.45 + 1.0 * gFine.b ), gThere * min( 1.0, 2.0 * gPebbly ) );
    // stone where it is steep
    float gRock = smoothstep( 0.86, 0.74, vFlat + 0.12 * ( gClump.g - 0.5 ) ) * ( 1.0 - vGroundMix.w );
    gC = mix( gC, gStone * ( 0.85 + 0.9 * ( gClump.g - 0.5 ) + 0.4 * ( gFine.r - 0.5 ) ), gRock );
#else
    float gE = fwidth( gPatch ) + 0.002;
    gC *= 1.0 + 0.07 * ( 1.0 - 0.6 * vGroundMix.w ) * ( smoothstep( 0.42 + gE, 0.42 - gE, gPatch ) - smoothstep( 0.54 - gE, 0.54 + gE, gPatch ) );
    float gBare = smoothstep( gSoilFrom + 0.06 - gE, gSoilFrom + 0.06 + gE, gPatch ) * step( 0.5, gGrass ) * ( 1.0 - gSoft );
    gC = mix( gC, mix( gSoil, gBase, 0.3 ), gBare );
    gC = mix( gC, gStone, smoothstep( 0.8, 0.79, vFlat ) * ( 1.0 - vGroundMix.w ) );
#endif
    diffuseColor.rgb = mix( gBase, max( gC, 0.0 ), gSee ) * mix( 1.0, ${w(So)}, uWet * gLand * ( 1.0 - vGroundMix.w ) );
  }
  ${R}`;function bo(e,o,n){const t=s=>({value:new b(_(s))});Object.assign(n.uniforms,{uGround:{value:o},uSoil:t("ground.soil"),uSoilDry:t("ground.soilDry"),uStone:t("ground.stone")});const a=(s,i,h)=>{if(!s.includes(i))throw new Error(`ground shader: ${i} not found`);return s.replace(i,h)},r=a(n.fragmentShader,"#include <common>",`#include <common>
${e==="real"?`#define GROUND_REAL
`:""}${wo}`);n.fragmentShader=a(r,"#include <color_fragment>",Mo)}const $o=()=>new Me({vertexColors:!0}),Eo=[.62,.24,.22],Go=12,de=[.02,.075],ne=[{turns:[118,46],drift:[1/60,1/90]},{turns:[-52,87],drift:[1/100,-1/75]}],ae=[{north:24,slant:11,along:150},{north:-37,slant:16,along:97}],W={own:.06,moonlit:.08,sky:[.9,2.6],stars:.0025,path:[.018,1],rough:8},ze=900,Wo=[[52,.05,.3],[23,.055,1.1],[10.5,.055,2.2],[4.6,.05,.7],[2.1,.045,1.7]],Fo=Wo.flatMap(([e,o,n],t)=>{const[a,r]=[Math.cos(n),Math.sin(n)],[s,i]=[Math.cos(.9+.8*t),Math.sin(.9+.8*t)];return[[a*s,r,a*i],[-r*s,a,-r*i],[-i,0,s]].map((h,l)=>{const m=e*(1+.13*(l-1)),u=h.map(d=>Math.round(d*g/m)),f=2*Math.PI*Math.hypot(...u)/g;return{turns:u,high:o/f,slope:o,beats:Math.round(Math.sqrt(9.81*f)*ze/(2*Math.PI))}})}),Le=[0,.02,.07,.2,.42],Ao=.45,_o=oo.map(e=>{const[o,n]=[e.latDeg*Math.PI/180,e.lonDeg*Math.PI/180],t=e.radiusM+e.falloffM;return{dir:[Math.cos(o)*Math.cos(n),$e*Math.sin(o),Math.cos(o)*Math.sin(n)],whole:Math.cos((t+300)/te),none:Math.cos((t+1500)/te)}}),k=to(te,$e),H=e=>e.toFixed(9),j=e=>`vec3( ${e.map(o=>o.toFixed(9)).join(", ")} )`,fe={decl:`
attribute vec2 shore;
attribute vec3 water;
varying float vShore;
varying vec3 vWater;
varying vec3 vPans;
varying float vRiver;`,main:`
  vShore = mix( shore.x, shore.y, tileMorph );
  vWater = water;
  vPans = vec3( dot( tileWorld0, ${j(k.east)} ), dot( tileWorld0, ${j(k.north)} ), dot( tileWorld0, ${j(k.dir)} ) );
  vec3 seaDir = normalize( tileWorld0 );
  vRiver = 0.0;
  ${_o.map(e=>`vRiver = max( vRiver, smoothstep( ${H(e.none)}, ${H(e.whole)}, dot( seaDir, ${j(e.dir)} ) ) );`).join(`
  `)}`},ee=([e,o])=>`mat2( ${(e/g).toFixed(8)}, ${(-o/g).toFixed(8)}, ${(o/g).toFixed(8)}, ${(e/g).toFixed(8)} )`,c=e=>e.toFixed(6),ge=e=>`uSeaTime * vec2( ${ne[e].drift.map(H).join(", ")} )`,ve=(e,o)=>`${c(e[o].north/g)} * q.x, ${c(e[o].slant/g)} * q.x + ${c(e[o].along/g)} * q.y`,Do=e=>Math.min(1,.5*2*Math.PI*Math.hypot(...e.turns)/g),zo=`
uniform float uSeaTime;
uniform vec3 uSeabed;
uniform vec3 uFoam;
uniform vec3 uShallows;
uniform vec3 uMoonlight;
varying float vShore;
varying vec3 vWater;
varying vec3 vPans;
varying float vRiver;
uniform vec3 uRiver;
uniform vec3 uPans[ 4 ];
float seaStill = 0.0;
const mat2 RIPPLE0 = ${ee(ne[0].turns)};
const mat2 RIPPLE1 = ${ee(ne[1].turns)};
const mat2 BED = ${ee(S.clump)};
vec3 seaN = vec3( 0.0 );
float seaGlint = 0.0;
// the waves: how much of the sea there is to have any, how it leans, and how much of its lean is finer than a pixel
float seaWaves = 0.0;
vec3 seaLean = vec3( 0.0, 1.0, 0.0 );
float seaRough = 0.0;
float seaNight = 0.0;
float seaHigh = 0.0; // how high over it he is, m
uniform vec4 uMoonSea; // the way to the Moon, and how much of a full one's light there is
// slope of the ripples on one side of the grain, q.x to the north: x that way, y along the wind
vec2 seaRipples( vec2 q, vec2 soft ) {
  vec2 a = vec2( ${ve(ae,0)} ) + ${ge(0)};
  vec2 b = vec2( ${ve(ae,1)} ) + ${ge(1)};
  return vec2( 0.4 * ( textureLod( uGround, a + vec2( 0.37, 0.61 ), soft.x ).g + textureLod( uGround, b + vec2( 0.53, 0.19 ), soft.y ).g - 1.0 ), textureLod( uGround, a, soft.x ).g + textureLod( uGround, b, soft.y ).g - 1.0 );
}
vec3 seaBedAt( vec2 q, vec2 dx, vec2 dy ) {
  return vec3( textureGrad( uGround, FINE * q, FINE * dx, FINE * dy ).r, textureGrad( uGround, BED * q, BED * dx, BED * dy ).g, textureGrad( uGround, PATCH * q, PATCH * dx, PATCH * dy ).a );
}`;function Lo(e){const o=Fo.slice(3*e,3*e+3),n=r=>`vec3( ${o.map((s,i)=>c(r(s,i))).join(", ")} )`,t=r=>r.turns.map(s=>2*Math.PI*s/g),a=e<2;return`{
      const mat3 K = mat3( ${o.flatMap(t).map(c).join(", ")} );
      vec3 kUp = up * K;
      vec3 steep2 = max( ${n(r=>Math.hypot(...t(r))**2)} - kUp * kUp, 0.0 ), steep = sqrt( steep2 );
      vec3 shown = ( 1.0 - smoothstep( 0.45, 1.7, px * steep ) ) * low; // from high up the swell too is but roughness: it lay there as scales
      // a swell comes in groups, each of its waves with its own, or it lies in bars
      vec3 much = ${["group.xyz","group.wxy"][e]??"ruffled"} * ( 0.1 + 1.7 * smoothstep( ${a?"0.0":"0.25"}, 0.95, abs( wind * K ) / max( steep, 1e-5 ) ) ) * ( still * mix( 1.0, ${c(Le[e])}, vRiver ) ) * ${n(r=>r.high)};
      seaRough += 0.5 * dot( steep2 * ( 1.0 - shown ), much * much );
      if ( shown.x + shown.y + shown.z > 0.0 ) { // else too small to be seen: they only roughen
        vec3 a = vGrain.xyz * K - ${n(r=>2*Math.PI*r.beats/ze)} * uSeaTime + off * ${n(Do)} + vWide * ${n((r,s)=>21*s-24)};
        vec3 tall = shown * much, c = tall * cos( a );
        top = tall * sin( a );
        lean += K * c - up * dot( kUp, c );
        crest += top.x + top.y + top.z;${e===1||e===2?" chop += top.x + top.y + top.z;":""}
      }
    }`}const Po=e=>`
  float shoreV = vShore;${e}
  seaNight = dot( uSunAt, uSunAt ) > 0.0 ? smoothstep( ${c(-.02)}, ${c(.14)}, - vSunHigh ) : 0.0;
  float seaPx = min( length( dFdx( vGrain.xyz ) ), length( dFdy( vGrain.xyz ) ) );
  float seaSee = 1.0 - smoothstep( 0.5, 2.5, seaPx );
  float shoreW = fwidth( shoreV );
  vec3 waterOwn = mix( vWater, uRiver, 0.85 * vRiver );
  float panned = 0.0;
  float dyke = 0.0;
  if ( vPans.z > 0.0 ) {
    ${k.rounds.map(([o,n,t])=>`seaStill = max( seaStill, 1.0 - smoothstep( ${c(t-40)}, ${c(t)}, distance( vPans.xy, vec2( ${c(o)}, ${c(n)} ) ) ) );`).join(`
    `)}
    if ( seaStill > 0.0 && dot( vPans.xy, vPans.xy ) < ${c(k.rounds.find(([o,n])=>Math.hypot(o,n)<1)[3]**2)} ) {
      float row = floor( dot( vPans.xy, vec2( ${c(Math.sin(x.turn)/x.wideM)}, ${c(Math.cos(x.turn)/x.wideM)} ) ) );
      vec2 pan = vec2( dot( vPans.xy, vec2( ${c(Math.cos(x.turn))}, ${c(-Math.sin(x.turn))} ) ) + ${c(x.pushM)} * row, dot( vPans.xy, vec2( ${c(Math.sin(x.turn))}, ${c(Math.cos(x.turn))} ) ) ) / vec2( ${c(x.longM)}, ${c(x.wideM)} );
      vec2 inPan = fract( pan );
      vec2 off = min( inPan, 1.0 - inPan ) * vec2( ${c(x.longM)}, ${c(x.wideM)} );
      panned = 1.0;
      waterOwn = uPans[ int( mod( 3.0 * floor( pan.x ) + 2.0 * row + mod( floor( 0.5 * row ), 2.0 ), 4.0 ) ) ];
      dyke = 1.0 - smoothstep( ${c(x.dykeM)}, ${c(x.dykeM+.5)} + seaPx, min( off.x, off.y ) );
    }
  }
  float seaFresh = 1.0 - seaStill;
  // land up to the shore's own line, water from it on
  vec3 landOwn = diffuseColor.rgb;
  diffuseColor.rgb = mix( landOwn, mix( waterOwn, 0.86 * uFoam, dyke ), smoothstep( -0.6 * shoreW, 0.6 * shoreW, shoreV ) );
  // m of depth a metre of ground
  float shoreUp = max( 0.004, max( abs( dFdx( shoreV ) ) / length( dFdx( vGrain.xyz ) ), abs( dFdy( shoreV ) ) / length( dFdy( vGrain.xyz ) ) ) );
  if ( shoreV > -${c(J)} && seaSee > 0.0 ) {
    vec3 up = normalize( vGroundN );
    vec3 sDx = dFdx( vGrain.xyz );
    vec3 sDy = dFdy( vGrain.xyz );
    vec3 sW = pow( abs( up ), vec3( 8.0 ) );
    sW /= sW.x + sW.y + sW.z;
    vec3 slope = vec3( 0.0 );
    // one read each, blurred by the middle of the pixel's two sides: eight along the long one were 1.5 to 2 ms more on a GTX 1050 Ti
    vec2 soft = log2( max( sqrt( length( sDx ) * length( sDy ) ), 1e-4 ) * vec2( ${ae.map(o=>c(o.along*C/g)).join(", ")} ) );
    if ( sW.x > 0.02 ) slope += sW.x * vec3( 0.0, seaRipples( vGrain.yz, soft ) );
    if ( sW.y > 0.02 ) slope += sW.y * vec3( 1.0, 0.0, 1.0 ) * seaRipples( vGrain.zx, soft ).yxx;
    if ( sW.z > 0.02 ) slope += sW.z * vec3( seaRipples( vGrain.yx, soft ).yx, 0.0 );
    float depth = max( shoreV, 0.0 );
    seaN = normalize( up + slope * 0.22 * ( 1.0 - 0.7 * seaStill ) * mix( 1.0, ${c(Ao)}, vRiver ) * smoothstep( 0.0, 0.5, depth ) );
    if ( depth > ${c(Go)} && dyke <= 0.0 ) {
      // deep: nothing of the bed comes back up, and no shore is near; the same sums as below with what is nothing there left out
      diffuseColor.rgb = mix( diffuseColor.rgb, waterOwn, seaSee );
      seaGlint = seaSee * ( 1.0 - smoothstep( 0.05, 0.4, seaPx ) );
    } else {
    vec3 V = inverseTransformDirection( normalize( vViewPosition ), viewMatrix );
    vec3 R = refract( -V, seaN, 0.75 );
    float way = depth / max( 0.35, -dot( R, up ) );
    vec3 B = vGrain.xyz + R * way;
    vec3 bed = vec3( 0.0 );
    float seaBeat = 0.0;
    if ( sW.x > 0.02 ) { bed += sW.x * seaBedAt( B.yz, sDx.yz, sDy.yz ); seaBeat += sW.x * textureGrad( uGround, WIDE * vGrain.yz, WIDE * sDx.yz, WIDE * sDy.yz ).a; }
    if ( sW.y > 0.02 ) { bed += sW.y * seaBedAt( B.zx, sDx.zx, sDy.zx ); seaBeat += sW.y * textureGrad( uGround, WIDE * vGrain.zx, WIDE * sDx.zx, WIDE * sDy.zx ).a; }
    if ( sW.z > 0.02 ) { bed += sW.z * seaBedAt( B.xy, sDx.xy, sDy.xy ); seaBeat += sW.z * textureGrad( uGround, WIDE * vGrain.xy, WIDE * sDx.xy, WIDE * sDy.xy ).a; }
    vec3 sand = uSeabed * ( 1.0 + 0.5 * ( bed.x - 0.5 ) + 0.5 * ( bed.y - 0.5 ) - 0.9 * max( 0.0, bed.z - 0.52 ) );
    sand = mix( sand, uFoam * ( 0.84 + 0.2 * ( bed.x - 0.5 ) ), 0.8 * seaStill );
    vec3 through = exp( -vec3( ${Eo.map(c).join(", ")} ) * ( way + depth ) );
    vec3 sea = mix( mix( mix( uShallows, waterOwn, max( panned, 0.8 * vRiver ) ), waterOwn, smoothstep( 1.0, 6.0, depth ) ), sand, through * ( 1.0 - 0.75 * panned ) );
    #ifdef USE_FOG
    // flat along the water he sees the sky in it
    sea = mix( sea, fogColor, 0.55 * through.g * pow( 1.0 - max( dot( V, seaN ), 0.0 ), 4.0 ) );
    #endif
    // the edge runs up and back, each stretch of shore in its own time
    float beat = uSeaTime * 0.62831853 + 12.0 * seaBeat;
    float edge = mix( ${c(de[0])}, ${c(de[1])}, 0.5 + 0.5 * seaFresh * sin( beat ) );
    float wet = smoothstep( edge - shoreW - 0.002, edge + shoreW + 0.002, shoreV );
    // m out from the edge: a thin line, and behind it lace that thins out
    float outM = ( shoreV - edge ) / shoreUp + 0.5 * ( bed.y - 0.5 );
    float foam = smoothstep( -0.12 - seaPx, 0.05, outM ) * ( smoothstep( 0.45 + seaPx, 0.1, outM ) + 0.75 * seaFresh * smoothstep( 2.6, 0.2, outM ) * smoothstep( 0.5, 0.62, 0.6 * bed.y + 0.4 * bed.x ) );
    // a strip of sand, dark where the water has just been
    float strip = smoothstep( -${c(.8*J)}, -${c(.5*J)}, shoreV + 0.1 * ( bed.y - 0.5 ) );
    vec3 shoreC = mix( landOwn, sand * mix( 0.96, 0.7, smoothstep( -0.02, 0.01, shoreV ) ), strip );
    vec3 seaC = mix( mix( shoreC, sea, wet ), uFoam, 0.9 * min( 1.0, foam ) );
    seaC = mix( seaC, uFoam * ( 0.86 + 0.16 * ( bed.x - 0.5 ) ), dyke * step( 0.0, shoreV ) );
    diffuseColor.rgb = mix( diffuseColor.rgb, seaC, seaSee );
    seaGlint = wet * seaSee * ( 1.0 - smoothstep( 0.05, 0.4, seaPx ) );
    }
  }
  seaWaves = smoothstep( 0.15, 1.6, shoreV ) * ( 1.0 - dyke );
  if ( seaWaves > 0.0 ) {
    vec3 up = normalize( vGroundN );
    float px = max( length( dFdx( vGrain.xyz ) ), length( dFdy( vGrain.xyz ) ) );
    float away = length( vViewPosition );
    seaHigh = max( away * dot( inverseTransformDirection( vViewPosition / away, viewMatrix ), up ), 0.11 * away );
    vec3 lean = vec3( 0.0 );
    float crest = 0.0;
    // no wave keeps its line for long, and gusts go over them: so many alike would be a weave from above
    vec3 wW = pow( abs( up ), vec3( 4.0 ) );
    wW /= wW.x + wW.y + wW.z;
    vec4 bent = vec4( 0.0 );
    // soft patches, so one read does, blurred by the pixel's long side: eight along it each, as the grain is read, were 0.5 ms more on a GTX 1050 Ti
    vec4 soft = log2( max( px, 1e-4 ) * vec4( ${[Math.hypot(...S.wide),Math.hypot(...S.patch),2*Math.hypot(...S.wide),5*Math.hypot(...S.wide)].map(o=>c(o*C/g)).join(", ")} ) );
    vec2 go = uSeaTime * vec2( ${H(2/900)}, ${H(1/900)} );
    if ( wW.x > 0.03 ) bent += wW.x * vec4( textureLod( uGround, WIDE * vGrain.yz + go, soft.x ).a, textureLod( uGround, PATCH * vGrain.yz - go, soft.y ).a, textureLod( uGround, WIDE * vGrain.zy * 2.0 - go.yx, soft.z ).a, textureLod( uGround, WIDE * vGrain.yz * 5.0, soft.w ).a );
    if ( wW.y > 0.03 ) bent += wW.y * vec4( textureLod( uGround, WIDE * vGrain.zx + go, soft.x ).a, textureLod( uGround, PATCH * vGrain.zx - go, soft.y ).a, textureLod( uGround, WIDE * vGrain.xz * 2.0 - go.yx, soft.z ).a, textureLod( uGround, WIDE * vGrain.zx * 5.0, soft.w ).a );
    if ( wW.z > 0.03 ) bent += wW.z * vec4( textureLod( uGround, WIDE * vGrain.xy + go, soft.x ).a, textureLod( uGround, PATCH * vGrain.xy - go, soft.y ).a, textureLod( uGround, WIDE * vGrain.yx * 2.0 - go.yx, soft.z ).a, textureLod( uGround, WIDE * vGrain.xy * 5.0, soft.w ).a );
    bent = ( bent - 0.5 ) * 2.0;
    vec3 off = vec3( 7.0 * bent.y + 9.0 * bent.x, 8.0 * bent.z - 6.0 * bent.w, 6.0 * bent.w + 9.0 * bent.x );
    // they stand across the wind, in stretches that are ruffled or calm, which have no repeat (wideAt)
    vec3 wind = normalize( vec3( - up.z, 0.0001, up.x ) );
    float ruffled = mix( 0.2, 1.5, smoothstep( 0.3, 0.7, vWide + 0.2 * bent.x ) );
    ruffled = mix( ruffled, 0.85, smoothstep( 0.3, 2.5, px ) ); // far off one cannot tell them apart
    float chop = 0.0;
    float low = 1.0 - smoothstep( 500.0, 1400.0, seaHigh ), still = 1.0 - 0.92 * seaStill;
    vec4 group = mix( clamp( 0.62 + 0.9 * bent, 0.1, 1.2 ), vec4( 0.62 ), smoothstep( 0.3, 2.5, px ) );
    vec3 top;
    ${Le.map((o,n)=>Lo(n)).join(`
    `)}
    seaRough += 0.003 * ruffled * ( 1.0 - 0.97 * seaStill ) * ( 1.0 - seaSee );
    // the small ripples on them while they are near
    vec3 fine = seaSee > 0.0 && dot( seaN, seaN ) > 0.5 ? ( seaN - up ) * seaSee * ruffled : vec3( 0.0 );
    seaLean = normalize( up - lean * seaWaves + fine );
    // light comes through a crest; the steepest break
    diffuseColor.rgb *= 1.0 + seaWaves * clamp( 0.3 * crest + 0.5 * chop, -0.35, 0.5 );
    diffuseColor.rgb += seaWaves * uShallows * 0.1 * ( 1.0 - vRiver ) * smoothstep( 0.1, 1.2, crest + 1.5 * chop ) * ( 1.0 - 0.8 * smoothstep( 0.1, 0.8, px ) );
    float lace = texture2D( uGround, RIPPLE0 * vGrain.zx + RIPPLE1 * vGrain.yz ).g;
    float breaks = smoothstep( 0.85, 1.4, crest + 0.5 * ( lace - 0.5 ) ) * smoothstep( 0.5, 0.75, lace ) * smoothstep( 0.2, 0.5, chop ) * ( 1.0 - smoothstep( 0.15, 0.7, px ) ); // where a short one tops the swell, not a whole hill of it
    diffuseColor.rgb = mix( diffuseColor.rgb, uFoam, 0.75 * ( 1.0 - vRiver ) * seaWaves * breaks );
  }`,Co=`
  if ( seaWaves > 0.0 && seaNight < 1.0 ) {
    vec3 V = inverseTransformDirection( normalize( vViewPosition ), viewMatrix );
    vec3 up = normalize( vGroundN );
    float facing = max( dot( V, seaLean ), 0.0 );
    #ifdef USE_FOG
    // it mirrors the sky: pale low down, deeper higher up. What is finer than a pixel turns some of it to him: never a whole mirror
    vec3 to = reflect( - V, seaLean );
    vec3 skyC = mix( fogColor, fogColor * vec3( 0.42, 0.62, 0.9 ), smoothstep( 0.0, 0.6, dot( to, up ) ) );
    float mirror = 0.02 + 0.98 * pow( 1.0 - facing, 5.0 ) / ( 1.0 + 26.0 * seaRough );
    outgoingLight = mix( outgoingLight, skyC, clamp( mirror, 0.0, 0.85 ) * seaWaves );
    #endif
    #if NUM_DIR_LIGHTS > 0
    // the Sun, broken by every lean there is
    vec3 L = inverseTransformDirection( directionalLights[ 0 ].direction, viewMatrix );
    float c = max( dot( seaLean, normalize( L + V ) ), 0.001 ), m2 = 0.0011 + 2.0 * seaRough;
    float spread = exp( ( c * c - 1.0 ) / ( c * c * m2 ) ) / ( 3.14159 * m2 * c * c * c * c );
    outgoingLight += directionalLights[ 0 ].color * seaWaves * min( 2.5, 0.011 * spread * smoothstep( -0.02, 0.12, dot( L, up ) ) );
    #endif
  }
  if ( seaWaves * seaNight > 0.0 ) {
    vec3 V = inverseTransformDirection( normalize( vViewPosition ), viewMatrix );
    vec3 up = normalize( vGroundN );
    float facing = max( dot( V, seaLean ), 0.0 ), moonUp = smoothstep( -0.02, 0.1, dot( uMoonSea.xyz, up ) ) * uMoonSea.w;
    vec3 dark = vWater * ( ${c(W.own)} + ${c(W.moonlit)} * moonUp );
    #ifdef USE_FOG
    vec3 skyC = fogColor * ( ${c(W.sky[0])} + ${c(W.sky[1])} * exp( - 7.0 * max( dot( reflect( - V, seaLean ), up ), 0.0 ) ) ) + ${c(W.stars)} * vec3( 0.7, 0.85, 1.0 );
    dark = mix( dark, skyC, clamp( 0.02 + 0.98 * pow( 1.0 - facing, 5.0 ) / ( 1.0 + ${c(W.rough)} * seaRough ), 0.0, 0.9 ) );
    #endif
    if ( moonUp > 0.0 ) {
      // broken by every lean there is, as the Sun by day
      float c = max( dot( seaLean, normalize( uMoonSea.xyz + V ) ), 0.001 ), m2 = 0.0011 + 2.0 * seaRough;
      float spread = exp( ( c * c - 1.0 ) / ( c * c * m2 ) ) / ( 3.14159 * m2 * c * c * c * c );
      // toward the far Earth's own, which is a faint sheen (NIGHT.sheen), before that takes over at 1,700 m
      dark += uMoonlight * moonUp * mix( 1.0, 0.25, smoothstep( 500.0, 1600.0, seaHigh ) ) * min( ${c(W.path[1])}, ${c(W.path[0])} * spread );
    }
    outgoingLight = mix( outgoingLight, dark, seaWaves * seaNight );
  }
  #if NUM_DIR_LIGHTS > 0
  if ( seaGlint > 0.0 ) {
    vec3 sunH = normalize( inverseTransformDirection( directionalLights[ 0 ].direction, viewMatrix ) + inverseTransformDirection( normalize( vViewPosition ), viewMatrix ) );
    outgoingLight += directionalLights[ 0 ].color * seaGlint * 0.35 * pow( max( dot( seaN, sunH ), 0.0 ), 260.0 );
  }
  #endif
  #include <opaque_fragment>`;function Oo(e,o,n="",t={value:new ie(0,1,0,0)}){Object.assign(e.uniforms,{uSeaTime:o,uSeabed:{value:new b(_("ground.seabed"))},uFoam:{value:new b(_("ground.foam"))},uShallows:{value:new b(_("ground.shallows"))},uRiver:{value:new b(_("ground.river"))},uMoonlight:{value:new b(_("planet.earth.far.moonlight"))},uMoonSea:t,uPans:{value:["blue","milk","jade","green"].map(r=>new b(_(`ground.pan.${r}`)))}});const a=(r,s)=>{if(!e.fragmentShader.includes(r))throw new Error(`sea shader: ${r} not found`);e.fragmentShader=e.fragmentShader.replace(r,s)};a("void main() {",`${zo}
void main() {`),a(R,Po(n)),a("#include <opaque_fragment>",Co)}const F=e=>e.toFixed(1),Ro=`
uniform float uPhotoOn;
${qe}
${Ke}
${Ze}`,To=`
  float photoW = uPhotoOn > 0.0 ? uPhotoOn * photoShareAt( length( vViewPosition ) ) : 0.0;
  vec3 photoDir = vec3( 0.0 );
  vec2 photoUv = vec2( 0.0 );
  if ( photoW > 0.0 ) {
    photoDir = normalize( cameraPosition - ( vec4( vViewPosition, 0.0 ) * viewMatrix ).xyz );
    photoUv = mapAt( photoDir );
    // how it changes over a pixel, worked out: at the date line a difference between two pixels would be the whole map
    vec3 dx = dFdx( photoDir ), dy = dFdy( photoDir );
    float flat2 = max( 1e-9, photoDir.x * photoDir.x + photoDir.z * photoDir.z );
    vec2 gx = vec2( ( photoDir.x * dx.z - photoDir.z * dx.x ) / flat2, 2.0 * dx.y / sqrt( flat2 ) ) / 6.283185307;
    vec2 gy = vec2( ( photoDir.x * dy.z - photoDir.z * dy.x ) / flat2, 2.0 * dy.y / sqrt( flat2 ) ) / 6.283185307;
    vec2 px = vec2( ${F(I.day0.w)}, ${F(I.day0.h)} );
    float dots = max( sqrt( abs( gx.x * gy.y - gx.y * gy.x ) * px.x * px.y ), max( length( gx * px ), length( gy * px ) ) / 8.0 );
    diffuseColor.rgb = mix( diffuseColor.rgb, photoAt( photoUv, gx, gy, dots ), photoW );
  }
  ${R}`,No=`
  if ( photoW > 0.0 && vShore > -${F(Q.cliffM[1])} ) {
    vec2 at = photoUv * vec2( ${F(I.heights.w)}, ${F(I.heights.h)} ) - 0.5;
    float w = photoW * inSquare( at, uHeightsAt, ${F(I.heights.w)} ) * freeCoast( photoDir ) * ( 1.0 - smoothstep( ${F(Q.cliffM[0])}, ${F(Q.cliffM[1])}, - vShore ) );
    float line = w > 0.0 ? coastLine( at ) : 2.0;
    if ( abs( line ) < 1.5 ) {
      // a river or a lake that is cut into the ground is in no point of the map: it stays
      if ( ( line > 0.0 ) != ( vShore < 0.0 ) ) w *= 1.0 - smoothstep( 0.15, 0.4, abs( line ) );
      shoreV = mix( vShore, - 5.0 * coastSmooth( at ), w );
    }
  }`;function Io(e){Object.assign(e.uniforms,je);for(const[o,n]of[["void main() {",`${Ro}
void main() {`],[R,To]]){if(!e.fragmentShader.includes(o))throw new Error(`tile photo shader: ${o} not found`);e.fragmentShader=e.fragmentShader.replace(o,n)}}const pe=[315,340],Pe=600,Ce=1.8,xe=[1900,2400],ko=1.6,Et=e=>Math.min(1.25,(Pe/Math.max(e,1))**Ce),Ho={umbrella:[.62,.78],round:[.25,.62],pointed:[.08,.16],giant:[.42,.7],palm:[.72,.84],pine:[.5,.78]},p=e=>e.toFixed(4),re=e=>`vec3( ${e.map(p).join(", ")} )`,Uo=`
uniform vec3 uFocus;
attribute vec4 treeAt;
attribute vec3 treeOf;
attribute vec3 treeLeaf;
varying vec3 vLeaf;
const vec2 FORM[ ${Z.length} ] = vec2[ ${Z.length} ]( ${Z.map(e=>`vec2( ${(e==="bush"?[0,.5]:Ho[e]).map(p).join(", ")} )`).join(", ")} );`,Vo=`
  vec3 treeW = ( modelMatrix * vec4( treeAt.xyz, 1.0 ) ).xyz;
  vec3 treeUp = normalize( treeW );
  float treeD = distance( treeW, uFocus );
  float treeS = min( 1.25, pow( ${p(Pe)} / max( treeD, 1.0 ), ${p(Ce)} ) );
  float treeK = clamp( ( treeS - treeOf.y ) / ( 0.2 * treeS ), 0.0, 1.0 ) * smoothstep( ${p(pe[0])}, ${p(pe[1])}, treeD ) * ( 1.0 - smoothstep( ${p(xe[0])}, ${p(xe[1])}, treeD ) );
  float treeWide = treeAt.w > 0.0 ? treeOf.x * treeK * min( ${p(ko)}, 1.0 / sqrt( min( treeS, 1.0 ) ) ) : 0.0;
  vec3 treeE = normalize( cross( treeUp, abs( treeUp.y ) < 0.9 ? vec3( 0.0, 1.0, 0.0 ) : vec3( 1.0, 0.0, 0.0 ) ) );
  // each turned its own way
  float treeTurn = treeOf.y * 97.0;
  vec3 treeX = treeE * cos( treeTurn ) + cross( treeUp, treeE ) * sin( treeTurn );
  vec3 treeOut = treeX * position.x + cross( treeUp, treeX ) * position.z;
  vec2 treeForm = FORM[ int( treeOf.z + 0.5 ) ];
  bool treeStem = position.y > 2.5;
  float treeH = treeStem ? ( length( position.xz ) > 0.5 ? treeForm.x + 0.05 : -0.12 ) : position.y < 0.5 ? treeForm.x : position.y < 1.5 ? treeForm.y : 1.0;
  // the stem: a narrow facet turned to the eye
  if ( treeStem ) treeOut = 0.09 * position.x * normalize( cross( treeUp, treeW - cameraPosition ) );
  vec3 objectNormal = normalize( ( treeStem ? vec3( 0.0 ) : 0.75 * treeOut ) + treeUp * ( position.y < 0.5 ? 0.25 : 0.85 ) );
  vLeaf = treeStem ? ${re(N.bark)} * 0.6 : treeLeaf * ( position.y < 0.5 ? 0.62 : position.y < 1.5 ? 0.84 : 1.0 );`,Bo=`
  vec3 transformed = treeAt.xyz + treeOut * treeWide + treeUp * ( treeAt.w * treeK * treeH );`,jo=`
  #ifdef USE_FOG
  gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor, smoothstep( fogNear, mix( 1.0, 0.7, smoothstep( 600.0, 1500.0, fogFar ) ) * fogFar, vFogDepth ) );
  #endif`,y=(e,o,n)=>{if(!e.includes(o))throw new Error(`far woods shader: ${o} not found`);return e.replace(o,n)};function Gt(e){const o=new Me({side:ke});return o.name="farWoods",o.onBeforeCompile=n=>{Object.assign(n.uniforms,e);let t=y(n.vertexShader,"#include <common>",`#include <common>${Uo}`);t=y(t,"#include <beginnormal_vertex>",Vo),n.vertexShader=y(t,"#include <begin_vertex>",Bo);let a=y(n.fragmentShader,"#include <common>",`#include <common>
varying vec3 vLeaf;`);a=y(a,"#include <color_fragment>","diffuseColor.rgb = vLeaf;"),a=y(a,"#include <fog_fragment>",jo),n.fragmentShader=y(a,"#include <normal_fragment_begin>",`float faceDirection = 1.0;
vec3 normal = normalize( vNormal );
vec3 nonPerturbedNormal = normal;`)},o.customProgramCacheKey=()=>"farWoods",o}const Wt={position:new Float32Array([0,0,0,1,1,0,0,1,1,-1,1,0,0,1,-1,0,2,0,-1,3,0,1,3,0,0,3,0,0,0,0,1.14,1,0,-.57,1,.987,-.57,1,-.987,0,2,0]),index:new Uint16Array([5,2,1,5,3,2,5,4,3,5,1,4,0,1,2,0,2,3,0,3,4,0,4,1,6,7,8,13,11,10,13,12,11,13,10,12,9,10,11,9,11,12,9,12,10]),full:{start:0,count:27},plain:{start:27,count:18}},Ft=800,se=2,qo={uWoods:{value:0},uTowns:{value:Array.from({length:se},()=>new ie)}},we=[650,1900],At=[1500,2800],q=no.earth,K=[{ground:q.temperate,leaf:N.temperate,over:.17,side:.21},{ground:q.boreal,leaf:N.boreal,over:.15,side:.23},{ground:q.rainforest,leaf:N.rainforest,over:.8,side:.9},{ground:q.river,leaf:N.temperate,over:.1,side:.13}],ye=[.05,.15],Ko=`
  if ( uWoods * vWoods > 0.0 && vGrain.w > 0.5 && vGroundMix.x > 0.02 ) {
    float woodsIn = uWoods * vWoods * smoothstep( ${p(we[0])}, ${p(we[1])}, length( vViewPosition ) ) * smoothstep( 0.76, 0.86, vFlat );
    if ( woodsIn > 0.0 ) {
      vec4 woodsOff = vec4( ${K.map(e=>`distance( vColor.rgb, ${re(e.ground)} )`).join(", ")} );
      vec4 woodsW = exp( - woodsOff * woodsOff * 600.0 ) + 1e-6;
      woodsW /= dot( woodsW, vec4( 1.0 ) );
      float woodsLike = 1.0 - smoothstep( ${p(ye[0])}, ${p(ye[1])}, min( min( woodsOff.x, woodsOff.y ), min( woodsOff.z, woodsOff.w ) ) );
      vec3 woodsLeaf = ${K.map((e,o)=>`woodsW.${"xyzw"[o]} * ${re(e.leaf)}`).join(" + ")};
      float woodsUp = clamp( abs( dot( normalize( vNormal ), normalize( vViewPosition ) ) ), 0.03, 1.0 );
      float woodsDeep = dot( woodsW, vec4( ${K.map(e=>p(e.over)).join(", ")} ) ) + dot( woodsW, vec4( ${K.map(e=>p(e.side)).join(", ")} ) ) * sqrt( 1.0 - woodsUp * woodsUp ) / woodsUp;
      // thick and thin, as the woods stand in patches
      woodsDeep *= clamp( 2.4 * gPatch - 0.2, 0.15, 1.9 );
      diffuseColor.rgb = mix( diffuseColor.rgb, 0.8 * woodsLeaf, woodsIn * woodsLike * ( 1.0 - exp( - woodsDeep ) ) );
    }
  }
  ${R}`,Zo=`void main() {
  vWoods = 1.0;
  for ( int i = 0; i < ${se}; i ++ ) vWoods *= smoothstep( ${p(ce)}, ${p(ce+uo)}, distance( ( modelMatrix * vec4( position, 1.0 ) ).xyz, uTowns[ i ].xyz ) - uTowns[ i ].w );`;function Xo(e){Object.assign(e.uniforms,qo);const o=y(e.fragmentShader,"#include <common>",`#include <common>
uniform float uWoods;
varying float vWoods;`);e.vertexShader=y(y(e.vertexShader,"#include <common>",`#include <common>
uniform vec4 uTowns[ ${se} ];
varying float vWoods;`),"void main() {",Zo),e.fragmentShader=y(o,R,Ko)}const Yo={uHerOn:{value:0},uHerFromView:{value:new be},uHerSea:{value:new b}},oe={x:2.4,z0:-10.3,z1:11.3},Qo={uOtherReach:{value:0},uOtherFromView:{value:new be}},Jo=`
float otherGone( float m, float reach ) { return smoothstep( 0.8, 0.98, m / reach ); }
float otherTurn( vec2 at ) { return fract( 52.9829189 * fract( dot( floor( at ), vec2( 0.06711056, 0.00583715 ) ) ) ); }`,et=`
uniform float uOtherReach;
uniform mat4 uOtherFromView;
${Jo}`,ot=`
  if ( uOtherReach > 0.0 && otherTurn( gl_FragCoord.xy ) >= otherGone( length( ( uOtherFromView * vec4( - vViewPosition, 1.0 ) ).xz ), uOtherReach ) ) discard;`,tt=`
uniform float uHerOn;
uniform mat4 uHerFromView;
uniform vec3 uHerSea;`,nt=`
  if ( uHerOn > 0.5 ) {
    vec3 her = ( uHerFromView * vec4( - vViewPosition, 1.0 ) ).xyz;
    if ( abs( her.x ) < ${oe.x.toFixed(2)} && her.z > ${oe.z0.toFixed(2)} && her.z < ${oe.z1.toFixed(2)} && abs( her.y - 3.2 ) < 1.0 ) {
      if ( uHerOn < 1.5 ) discard;
      outgoingLight = uHerSea;
    }
  }
  #include <opaque_fragment>`,_t=()=>({uFocus:{value:new V},uMorphOn:{value:1},uWet:{value:0},uSunAt:{value:new V},uEyeLight:{value:new V(1,1,1)},uMoonSea:{value:new ie(0,1,0,0)},uLowSun:{value:new b(1,1,1)},uEyeSun:{value:new V(1,1,1)}}),at=`
  vec3 tileWorld0 = (modelMatrix * vec4(position, 1.0)).xyz;
  float tileMorph = uMorphOn * clamp((distance(tileWorld0, uFocus) - uMorphRange.x) / (uMorphRange.y - uMorphRange.x), 0.0, 1.0);
`,Se="getDirectionalLightInfo( directionalLight, directLight );";function rt(e,o){Object.assign(e.uniforms,{uSunAt:o.uSunAt,uEyeLight:o.uEyeLight,uLowSun:o.uLowSun,uEyeSun:o.uEyeSun});const n=(t,a)=>{if(!e.fragmentShader.includes(t))throw new Error(`tile shader: chunk ${t} not found`);e.fragmentShader=e.fragmentShader.replace(t,a)};n("#include <common>",`#include <common>
uniform vec3 uSunAt;
uniform vec3 uEyeLight;
uniform vec3 uLowSun;
uniform vec3 uEyeSun;
varying float vSunHigh;
${Xe}${Ye}`),n("#include <lights_fragment_begin>",`bool sunSet = dot( uSunAt, uSunAt ) > 0.0;
${Ue.lights_fragment_begin}`),n(Se,`${Se}
    if ( sunSet ) directLight.color *= uEyeLight.x * sunShareAt( vSunHigh );
    if ( sunSet ) directLight.color *= uEyeSun * lowSunAt( vSunHigh, uLowSun );`),n("#include <lights_fragment_maps>",`if ( sunSet ) irradiance *= uEyeLight.y * fillShareAt( vSunHigh, uEyeLight.z );
  #include <lights_fragment_maps>`)}function it(e){Object.assign(e.uniforms,ao);const o=(t,a,r)=>{if(!t.includes(a))throw new Error(`tile shader: chunk ${a} not found`);return t.replace(a,r)};e.vertexShader=o(o(e.vertexShader,"varying float vSunHigh;",`varying float vSunHigh;
varying vec3 vMoonAt;`),"vSunHigh = dot(",`vMoonAt = tileWorld0;
  vSunHigh = dot(`);let n=o(e.fragmentShader,"#include <common>",`#include <common>
varying vec3 vMoonAt;
${ro}`);n=o(n,"#include <color_fragment>",`#include <color_fragment>
  if ( uMoonOn > 0.0 ) {
    moonAt( vMoonAt, 1.0, vSunHigh );
    diffuseColor.rgb = mix( diffuseColor.rgb, moonColour, uMoonOn );
  }`),e.fragmentShader=o(n,"#include <normal_fragment_maps>",`#include <normal_fragment_maps>
  normal = normalize( normal - mat3( viewMatrix ) * moonSlope * uMoonOn );`)}function Dt(e,o,n,t){const a=t?.sea,r=t?.look==="real"?$o():Je({vertexColors:!0,gradientMap:n}),s={value:new He(o[0],o[1])};return r.onBeforeCompile=i=>{i.uniforms.uFocus=e.uFocus,i.uniforms.uMorphOn=e.uMorphOn,i.uniforms.uMorphRange=s;const h=i.vertexShader;i.vertexShader=h.replace("#include <common>",`#include <common>
uniform vec3 uFocus;
uniform float uMorphOn;
uniform vec2 uMorphRange;
attribute vec3 morphPos;
attribute vec3 morphNormal;
attribute vec3 morphColor;
uniform vec3 uSunAt;
varying float vSunHigh;${t?he.decl:""}${a?fe.decl:""}`).replace("#include <color_vertex>",`#include <color_vertex>
${at}
#ifdef USE_COLOR
  vColor.rgb = mix(vColor.rgb, morphColor, tileMorph);
#endif
  vSunHigh = dot( normalize( tileWorld0 ), uSunAt );`).replace("#include <beginnormal_vertex>",`vec3 objectNormal = normalize(mix(vec3(normal), morphNormal, tileMorph));
#ifdef USE_TANGENT
  vec3 objectTangent = vec3(tangent.xyz);
#endif`).replace("#include <begin_vertex>",`vec3 transformed = mix(vec3(position), morphPos, tileMorph);${t?he.main:""}${a?fe.main:""}`);for(const l of["#include <common>","#include <color_vertex>","#include <beginnormal_vertex>","#include <begin_vertex>"])if(!h.includes(l))throw new Error(`tile morph shader: chunk ${l} not found`);if(t?.look==="real"&&(Qe(i,0),Ve(i)),t?.photo&&Be(i),i.uniforms.uWet=e.uWet,rt(i,e),Object.assign(i.uniforms,Yo,Qo),t&&bo(t.look,t.texture,i),t?.look==="real"&&Xo(i),t?.photo&&Io(i),a&&Oo(i,a,t?.photo?No:"",e.uMoonSea),t?.moon&&it(i),!i.fragmentShader.includes("#include <opaque_fragment>"))throw new Error("tile shader: nowhere for the water in her");if(i.fragmentShader=i.fragmentShader.replace("void main() {",`${tt}${et}
void main() {${ot}`).replace("#include <opaque_fragment>",nt),t?.look==="real"){if(!i.fragmentShader.includes("#include <fog_fragment>"))throw new Error("tile shader: no haze to replace");i.fragmentShader=i.fragmentShader.replace("#include <fog_fragment>",De)}},r.customProgramCacheKey=()=>t?`surface-tile-morph|${t.look}${a?"|sea":""}${t.moon?"|moon":""}${t.photo?"|photo":""}`:"surface-tile-morph",r}export{xe as F,g as G,Yo as H,Qo as O,co as P,ze as S,At as T,Eo as W,Jo as a,mo as b,_t as c,Dt as d,bt as e,po as f,yt as g,$t as h,Mt as i,le as j,So as k,pt as l,St as m,Gt as n,qo as o,xt as p,pe as q,Ft as r,Wt as s,Et as t,so as u,vt as v,go as w,Ee as x,Z as y,wt as z};
