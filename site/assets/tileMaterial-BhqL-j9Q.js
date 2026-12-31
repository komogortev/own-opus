import{Z as _e,R as De,a1 as ze,L as Pe,a as Ce,b as I,i as pe,j as F,D as Re,m as Oe,V as Z,l as Le,M as xe,ao as Te}from"./three.module-D6bGCKP-.js";import{a as Ie}from"./litSurface-Bp6SFT7T.js";import{D as Ne}from"./daylight-CFByRD1W.js";import{s as ke}from"./nearShadow-GNvwqoO0.js";import{c as He}from"./surfaces-Cnz_LIWl.js";import{p as D}from"./palette-D1ltlqD1.js";import{I as Ue,c as Be,E as Q,P as ye,s as je,d as p,B as X,e as R,Z as Ve}from"./generatePlanet-EfaGsYau.js";import{M as qe,a as Ke}from"./moonGround-DSdeuwkD.js";const Ze=6,we=16,Xe=10,B=["umbrella","round","pointed","giant","bush","palm","pine"],Ye={umbrella:{height:[4.5,8.5],spread:.72,trunk:.05,bare:.6},round:{height:[5,11],spread:.4,trunk:.08,bare:.3},pointed:{height:[6,14],spread:.2,trunk:.11,bare:.12},giant:{height:[12,22],spread:.34,trunk:.075,bare:.5},bush:{height:[.6,2.1],spread:.75,trunk:0,bare:0},palm:{height:[4.5,9.5],spread:.26,trunk:.085,bare:.8},pine:{height:[8,15],spread:.19,trunk:.085,bare:.52}},ne=6,Je=45,Qe=e=>e*Math.PI/2,eo=e=>Math.max(we,2**Math.round(Math.log2(Qe(e)/Ze))),Xo=e=>Math.log2(eo(e)/we),Yo=e=>e.zoneAt?e.liquid==="water":e.paletteName==="temperate",oo=72;function Jo(e,o){const n=Math.abs(Math.asin(o.y/Math.hypot(o.x,o.y,o.z))*180/Math.PI);if(n>oo)return;if(e.zoneAt)return e.zoneAt(o);const t=e.terrain.seaLevel,r=e.elevationAt(o),i=(r-t)/(1-t);if(!(i<.06||i>=.6||e.colorAt(o,r)===Ue))return i>=.35||n>50?"boreal":n<24?"savanna":"temperate"}function Qo(e,o){const n=o*Xe,t=Ye[B[e[n+6]]];return t.trunk?{x:e[n],y:e[n+1],z:e[n+2],radius:Math.max(.1,t.trunk*e[n+4]),height:Math.max(2.4,e[n+3]*t.bare)}:null}const j=256,M=(e,o,n)=>{let t=Math.imul(e,374761393)^Math.imul(o,668265263)^Math.imul(n,2147483647);return t=Math.imul(t^t>>>13,1274126177),((t^t>>>16)>>>0)/4294967296},P=(e,o)=>(e%o+o)%o;function E(e,o,n,t){const[r,i]=[e*n,o*n],[s,a]=[Math.floor(r),Math.floor(i)],[m,u]=[r-s,i-a].map(c=>c*c*(3-2*c)),l=(c,g)=>M(P(s+c,n),P(a+g,n),t);return(l(0,0)*(1-m)+l(1,0)*m)*(1-u)+(l(0,1)*(1-m)+l(1,1)*m)*u}function to(e,o,n){const[t,r]=[e*n,o*n],[i,s]=[Math.floor(t),Math.floor(r)];let a=0;for(let m=-1;m<=1;m++)for(let u=-1;u<=1;u++){const[l,c]=[P(i+u,n),P(s+m,n)];if(M(l,c,7)>.45)continue;const g=.14+.3*M(l,c,8)**2,d=(t-i-u-.25-.5*M(l,c,9))/g,v=(r-s-m-.25-.5*M(l,c,10))/(g*(.65+.35*M(l,c,11))),b=d*d+v*v;b<1&&(a=Math.max(a,.58+.2*M(l,c,12)-.26*d-.3*b*b))}return Math.min(1,a)}function no(e,o,n){let[t,r]=[0,.5];for(const i of ro){const[s,a,m]=[Math.floor(e/i),Math.floor(o/i),Math.floor(n/i)],[u,l,c]=[e/i-s,o/i-a,n/i-m].map(v=>v*v*(3-2*v)),g=(v,b,A)=>M(s+v+31*(m+A),a+b,21+(m+A)),d=v=>(g(0,0,v)*(1-u)+g(1,0,v)*u)*(1-l)+(g(0,1,v)*(1-u)+g(1,1,v)*u)*l;t+=r*(d(0)*(1-c)+d(1)*c),r*=r===.5?.6:2/3}return t}const ro=[700,260,95];let C;function Se(){if(C)return C;const e=j,o=Array.from({length:4},()=>new Float32Array(e*e));for(let n=0;n<e;n++)for(let t=0;t<e;t++){const[r,i,s]=[t/e,n/e,n*e+t];o[0][s]=.4*M(t,n,1)+.35*E(r,i,96,2)+.25*E(r,i,40,3),o[1][s]=.5*E(r,i,12,4)+.3*E(r,i,26,5)+.2*E(r,i,54,6),o[2][s]=to(r,i,22),o[3][s]=.6*E(r,i,5,13)+.3*E(r,i,11,14)+.1*E(r,i,23,15)}C=new Uint8Array(e*e*4);for(let n=0;n<4;n++){const t=o[n];let r=0,i=0;for(const a of t)r+=a/t.length,i+=a*a/t.length;const s=n===2?0:.19/Math.sqrt(i-r*r);for(let a=0;a<t.length;a++)C[a*4+n]=Math.round(255*Math.min(1,Math.max(0,s?.5+(t[a]-r)*s:t[a])))}return C}function re(e,o,n){const t=j,r=Se(),[i,s]=[e*t-.5,o*t-.5],[a,m]=[Math.floor(i),Math.floor(s)],[u,l]=[i-a,s-m],c=(g,d)=>r[(P(m+d,t)*t+P(a+g,t))*4+n]/255;return(c(0,0)*(1-u)+c(1,0)*u)*(1-l)+(c(0,1)*(1-u)+c(1,1)*u)*l}function et(){const e=new _e(Se(),j,j,De);return e.wrapS=e.wrapT=ze,e.magFilter=Pe,e.minFilter=Ce,e.generateMipmaps=!0,e.anisotropy=8,e.needsUpdate=!0,e}const x=1024,$={fine:[384,96],clump:[61,-40],patch:[23,13],wide:[5,-4]},G=(e,o,n)=>{const t=Math.min(1,Math.max(0,(n-e)/(o-e)));return t*t*(3-2*t)};function ao([e,o,n],t=0){const[r,i]=[Math.max(e,o,n),Math.min(e,o,n)],s=G(.5,.75,i);if(s===0&&n>1.2*e&&n>o)return{green:0,dry:0,stone:0,snow:0,land:0};const a=(o-e)/Math.max(e,o,1e-6),m=G(.2,.35,r>0?(r-i)/r:0)*(1-s),u=G(.2,.55,a)*m,l=.2126*e+.7152*o+.0722*n,c=G(-.24,-.08,a)*m*(1-u)*(1-t*G(.56,.64,l)),g=(1-u-c)*(1-s)*(1-G(.2,.42,l));return{green:u,dry:c,stone:g,snow:s,land:1}}const V={patch:.6,wide:.4},ae={green:.66,dry:.56},Me=.42,be=[1.02,1,.42];function ot(e,o){const n=.2126*e[0]+.7152*e[1]+.0722*e[2];return e.map((t,r)=>t+(n*be[r]-t)*Me*o)}const Ee=14,We=.55,z=[.379,.617],ie=([e,o],n,t)=>[(e*n+o*t)/x,(e*t-o*n)/x];function io(e){const o=e.map(t=>Math.abs(t)**8),n=o[0]+o[1]+o[2];return[o[0]/n,o[1]/n,o[2]/n]}function tt(e,o,n=.5){const t=n*Ee,r=Math.floor(t),i=G(.2,.8,t-r),s=([l,c])=>re(l+r*z[0],c+r*z[1],3)*(1-i)+re(l+(r+1)*z[0],c+(r+1)*z[1],3)*i,a=io(o),m=[[e[1],e[2]],[e[2],e[0]],[e[0],e[1]]];let u=0;for(let l=0;l<3;l++){if(a[l]<.02)continue;const[c,g]=m[l];u+=a[l]*(V.patch*s(ie($.patch,c,g))+V.wide*s(ie($.wide,c,g)))}return .5+(u-.5)*1.35+(n-.5)*We}function nt(e,o,n,t,r,i=!1){const s=n.length/3,a=new Float32Array(s*4),m=o.map(d=>d-Math.floor(d/x)*x),u=r&&Float32Array.from({length:s},(d,v)=>r.at({x:r.positions[v*3]+o[0],y:r.positions[v*3+1]+o[1],z:r.positions[v*3+2]+o[2]})),l=(d,v)=>{const b=new Uint8Array(s*4);let A;for(let W=0;W<s;W++){const S=W*3,K=u?u[W]:0,_=A&&(!u||K===u[W-1])&&d[S]===d[S-3]&&d[S+1]===d[S-2]&&d[S+2]===d[S-1]?A:ao([d[S],d[S+1],d[S+2]],K);A=_,b.set([i?0:255*_.green,i?0:255*_.dry,255*_.stone,255*_.snow],W*4),v&&a.set([m[0],m[1],m[2],_.land*(1+K)],W*4)}return b};e.setAttribute("groundMix",new I(l(n,!0),4,!0)),e.setAttribute("morphMix",new I(l(t,!1),4,!0)),e.setAttribute("grainFrom",new I(a,4));const c=e.getAttribute("position"),g=new Float32Array(s);for(let d=0;d<s;d++)g[d]=c?no(c.getX(d)+o[0],c.getY(d)+o[1],c.getZ(d)+o[2]):.5;e.setAttribute("groundWide",new I(g,1))}const se={decl:`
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
  vFlat = dot( objectNormal, normalize( tileWorld0 ) );`},N=([e,o])=>`mat2( ${(e/x).toFixed(8)}, ${(-o/x).toFixed(8)}, ${(o/x).toFixed(8)}, ${(e/x).toFixed(8)} )`,y=e=>e.toFixed(4),so=`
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
const mat2 FINE = ${N($.fine)};
const mat2 CLUMP = ${N($.clump)};
const mat2 PATCH = ${N($.patch)};
const mat2 WIDE = ${N($.wide)};
vec3 gFine = vec3( 0.0 );
vec3 gClump = vec3( 0.0 );
float gPatch = 0.0;
void groundSide( vec2 q, vec2 dx, vec2 dy, float w ) {
  gPatch += w * ( ${y(V.patch)} * groundUneven( PATCH * q, PATCH * dx, PATCH * dy ).a + ${y(V.wide)} * groundUneven( WIDE * q, WIDE * dx, WIDE * dy ).a );
#ifdef GROUND_REAL
  gFine += w * textureGrad( uGround, FINE * q, FINE * dx, FINE * dy ).rgb;
  gClump += w * groundUneven( CLUMP * q, CLUMP * dx, CLUMP * dy ).rgb;
#endif
}`,co=.7,Ge=`
  #ifdef USE_FOG
  gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor, smoothstep( fogNear, mix( 1.0, ${co}, smoothstep( 150.0, 600.0, fogFar ) ) * fogFar, vFogDepth ) );
  #endif`;function rt(e){const[o,n]=[e.onBeforeCompile.bind(e),e.customProgramCacheKey.bind(e)];return e.onBeforeCompile=(t,r)=>{if(o(t,r),!t.fragmentShader.includes("#include <fog_fragment>"))throw new Error("hazed as ground: no fog in this material");t.fragmentShader=t.fragmentShader.replace("#include <fog_fragment>",Ge)},e.customProgramCacheKey=()=>`${n()}|ground-haze`,e}const uo=.58,q="// ground end",lo=`
#include <color_fragment>
  float gLand = min( vGrain.w, 1.0 );
  if ( gLand > 0.01 ) {
    float gSoft = clamp( vGrain.w - 1.0, 0.0, 1.0 );
    vec3 gDx = dFdx( vGrain.xyz );
    vec3 gDy = dFdy( vGrain.xyz );
    // from the air the patches go before their repeat is seen; along the ground they stay
    float gSee = gLand * ( 1.0 - smoothstep( 1.0, 5.0, min( length( gDx ), length( gDy ) ) ) );
    float gStep = vWide * ${y(Ee)};
    gFromA = floor( gStep ) * vec2( ${z.map(y).join(", ")} );
    gFromB = gFromA + vec2( ${z.map(y).join(", ")} );
    gAB = smoothstep( 0.2, 0.8, fract( gStep ) );
    vec3 gW = pow( abs( normalize( vGroundN ) ), vec3( 8.0 ) );
    gW /= gW.x + gW.y + gW.z;
    if ( gW.x > 0.02 ) groundSide( vGrain.yz, gDx.yz, gDy.yz, gW.x );
    if ( gW.y > 0.02 ) groundSide( vGrain.zx, gDx.zx, gDy.zx, gW.y );
    if ( gW.z > 0.02 ) groundSide( vGrain.xy, gDx.xy, gDy.xy, gW.z );
    gPatch = 0.5 + ( gPatch - 0.5 ) * 1.35 + ( vWide - 0.5 ) * ${y(We)};
    vec3 gBase = diffuseColor.rgb;
    float gGrass = vGroundMix.x + vGroundMix.y;
    float gSand = max( 0.0, 1.0 - gGrass - vGroundMix.z - vGroundMix.w );
    float gSoilFrom = mix( ${y(ae.green)}, ${y(ae.dry)}, vGroundMix.y / max( gGrass, 0.001 ) );
    vec3 gSoil = mix( uSoil, uSoilDry, vGroundMix.y / max( gGrass, 0.001 ) );
    // stone keeps something of the land's own colour: rust on Mars, grey on the Moon
    vec3 gStone = mix( uStone, gBase, 0.45 );
    vec3 gC = gBase;
#ifdef GROUND_REAL
    gC = mix( gC, dot( gC, vec3( 0.2126, 0.7152, 0.0722 ) ) * vec3( ${be.map(y).join(", ")} ), ${y(Me)} * vGroundMix.x );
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
    diffuseColor.rgb = mix( gBase, max( gC, 0.0 ), gSee ) * mix( 1.0, ${y(uo)}, uWet * gLand * ( 1.0 - vGroundMix.w ) );
  }
  ${q}`;function mo(e,o,n){const t=s=>({value:new F(D(s))});Object.assign(n.uniforms,{uGround:{value:o},uSoil:t("ground.soil"),uSoilDry:t("ground.soilDry"),uStone:t("ground.stone")});const r=(s,a,m)=>{if(!s.includes(a))throw new Error(`ground shader: ${a} not found`);return s.replace(a,m)},i=r(n.fragmentShader,"#include <common>",`#include <common>
${e==="real"?`#define GROUND_REAL
`:""}${so}`);n.fragmentShader=r(i,"#include <color_fragment>",lo)}const fo=()=>new pe({vertexColors:!0}),go=[.62,.24,.22],ce=[.02,.075],ee=[{turns:[118,46],drift:[1/60,1/90]},{turns:[-52,87],drift:[1/100,-1/75]}],Fe=900,vo=[[52,.05,.3],[23,.055,1.1],[10.5,.055,2.2],[4.6,.05,.7],[2.1,.045,1.7]],O=vo.flatMap(([e,o,n],t)=>{const[r,i]=[Math.cos(n),Math.sin(n)],[s,a]=[Math.cos(.9+.8*t),Math.sin(.9+.8*t)];return[[r*s,i,r*a],[-i*s,r,-i*a],[-a,0,s]].map((m,u)=>{const l=e*(1+.13*(u-1)),c=m.map(d=>Math.round(d*x/l)),g=2*Math.PI*Math.hypot(...c)/x;return{turns:c,high:o/g,slope:o,beats:Math.round(Math.sqrt(9.81*g)*Fe/(2*Math.PI))}})}),ue=[0,.02,.07,.2,.42],ho=.45,po=Be.map(e=>{const[o,n]=[e.latDeg*Math.PI/180,e.lonDeg*Math.PI/180],t=e.radiusM+e.falloffM;return{dir:[Math.cos(o)*Math.cos(n),ye*Math.sin(o),Math.cos(o)*Math.sin(n)],whole:Math.cos((t+300)/Q),none:Math.cos((t+1500)/Q)}}),L=je(Q,ye),T=e=>e.toFixed(9),k=e=>`vec3( ${e.map(o=>o.toFixed(9)).join(", ")} )`,le={decl:`
attribute vec2 shore;
attribute vec3 water;
varying float vShore;
varying vec3 vWater;
varying vec3 vPans;
varying float vRiver;`,main:`
  vShore = mix( shore.x, shore.y, tileMorph );
  vWater = water;
  vPans = vec3( dot( tileWorld0, ${k(L.east)} ), dot( tileWorld0, ${k(L.north)} ), dot( tileWorld0, ${k(L.dir)} ) );
  vec3 seaDir = normalize( tileWorld0 );
  vRiver = 0.0;
  ${po.map(e=>`vRiver = max( vRiver, smoothstep( ${T(e.none)}, ${T(e.whole)}, dot( seaDir, ${k(e.dir)} ) ) );`).join(`
  `)}`},Y=([e,o])=>`mat2( ${(e/x).toFixed(8)}, ${(-o/x).toFixed(8)}, ${(o/x).toFixed(8)}, ${(e/x).toFixed(8)} )`,f=e=>e.toFixed(6),me=e=>`uSeaTime * vec2( ${ee[e].drift.map(T).join(", ")} )`,xo=`
uniform float uSeaTime;
uniform vec3 uSeabed;
uniform vec3 uFoam;
uniform vec3 uShallows;
varying float vShore;
varying vec3 vWater;
varying vec3 vPans;
varying float vRiver;
uniform vec3 uRiver;
uniform vec3 uPans[ 4 ];
float seaStill = 0.0;
const mat2 RIPPLE0 = ${Y(ee[0].turns)};
const mat2 RIPPLE1 = ${Y(ee[1].turns)};
const mat2 BED = ${Y($.clump)};
vec3 seaN = vec3( 0.0 );
float seaGlint = 0.0;
// the waves: how much of the sea there is to have any, how it leans, and how much of its lean is finer than a pixel
float seaWaves = 0.0;
vec3 seaLean = vec3( 0.0, 1.0, 0.0 );
float seaRough = 0.0;
const vec3 WAVE_K[ ${O.length} ] = vec3[]( ${O.map(e=>`vec3( ${e.turns.map(o=>f(2*Math.PI*o/x)).join(", ")} )`).join(", ")} );
const float RIVER_HAS[ ${ue.length} ] = float[]( ${ue.map(f).join(", ")} );
const vec2 WAVE_A[ ${O.length} ] = vec2[]( ${O.map(e=>`vec2( ${f(e.high)}, ${f(2*Math.PI*e.beats/Fe)} )`).join(", ")} );
// slope of the ripples on one side of the grain
vec2 seaSlope( vec2 q ) {
  vec2 a = RIPPLE0 * q + ${me(0)};
  vec2 b = RIPPLE1 * q + ${me(1)};
  return vec2( texture2D( uGround, a ).g + texture2D( uGround, b ).g, texture2D( uGround, a + vec2( 0.37, 0.61 ) ).g + texture2D( uGround, b + vec2( 0.53, 0.19 ) ).g ) - 1.0;
}
vec3 seaBedAt( vec2 q, vec2 dx, vec2 dy ) {
  return vec3( textureGrad( uGround, FINE * q, FINE * dx, FINE * dy ).r, textureGrad( uGround, BED * q, BED * dx, BED * dy ).g, textureGrad( uGround, PATCH * q, PATCH * dx, PATCH * dy ).a );
}`,yo=`
  float seaPx = min( length( dFdx( vGrain.xyz ) ), length( dFdy( vGrain.xyz ) ) );
  float seaSee = 1.0 - smoothstep( 0.5, 2.5, seaPx );
  float shoreW = fwidth( vShore );
  vec3 waterOwn = mix( vWater, uRiver, 0.85 * vRiver );
  float panned = 0.0;
  float dyke = 0.0;
  if ( vPans.z > 0.0 ) {
    ${L.rounds.map(([e,o,n])=>`seaStill = max( seaStill, 1.0 - smoothstep( ${f(n-40)}, ${f(n)}, distance( vPans.xy, vec2( ${f(e)}, ${f(o)} ) ) ) );`).join(`
    `)}
    if ( seaStill > 0.0 && dot( vPans.xy, vPans.xy ) < ${f(L.rounds.find(([e,o])=>Math.hypot(e,o)<1)[3]**2)} ) {
      float row = floor( dot( vPans.xy, vec2( ${f(Math.sin(p.turn)/p.wideM)}, ${f(Math.cos(p.turn)/p.wideM)} ) ) );
      vec2 pan = vec2( dot( vPans.xy, vec2( ${f(Math.cos(p.turn))}, ${f(-Math.sin(p.turn))} ) ) + ${f(p.pushM)} * row, dot( vPans.xy, vec2( ${f(Math.sin(p.turn))}, ${f(Math.cos(p.turn))} ) ) ) / vec2( ${f(p.longM)}, ${f(p.wideM)} );
      vec2 inPan = fract( pan );
      vec2 off = min( inPan, 1.0 - inPan ) * vec2( ${f(p.longM)}, ${f(p.wideM)} );
      panned = 1.0;
      waterOwn = uPans[ int( mod( 3.0 * floor( pan.x ) + 2.0 * row + mod( floor( 0.5 * row ), 2.0 ), 4.0 ) ) ];
      dyke = 1.0 - smoothstep( ${f(p.dykeM)}, ${f(p.dykeM+.5)} + seaPx, min( off.x, off.y ) );
    }
  }
  float seaFresh = 1.0 - seaStill;
  // land up to the shore's own line, water from it on
  vec3 landOwn = diffuseColor.rgb;
  diffuseColor.rgb = mix( landOwn, mix( waterOwn, 0.86 * uFoam, dyke ), smoothstep( -0.6 * shoreW, 0.6 * shoreW, vShore ) );
  // m of depth a metre of ground
  float shoreUp = max( 0.004, max( abs( dFdx( vShore ) ) / length( dFdx( vGrain.xyz ) ), abs( dFdy( vShore ) ) / length( dFdy( vGrain.xyz ) ) ) );
  if ( vShore > -${f(X)} && seaSee > 0.0 ) {
    vec3 up = normalize( vGroundN );
    vec3 sDx = dFdx( vGrain.xyz );
    vec3 sDy = dFdy( vGrain.xyz );
    vec3 sW = pow( abs( up ), vec3( 8.0 ) );
    sW /= sW.x + sW.y + sW.z;
    vec3 slope = vec3( 0.0 );
    if ( sW.x > 0.02 ) slope += sW.x * vec3( 0.0, seaSlope( vGrain.yz ) );
    if ( sW.y > 0.02 ) slope += sW.y * vec3( 1.0, 0.0, 1.0 ) * seaSlope( vGrain.zx ).yxx;
    if ( sW.z > 0.02 ) slope += sW.z * vec3( seaSlope( vGrain.xy ), 0.0 );
    float depth = max( vShore, 0.0 );
    seaN = normalize( up + slope * 0.22 * ( 1.0 - 0.7 * seaStill ) * mix( 1.0, ${f(ho)}, vRiver ) * smoothstep( 0.0, 0.5, depth ) );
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
    vec3 through = exp( -vec3( ${go.map(f).join(", ")} ) * ( way + depth ) );
    vec3 sea = mix( mix( mix( uShallows, waterOwn, max( panned, 0.8 * vRiver ) ), waterOwn, smoothstep( 1.0, 6.0, depth ) ), sand, through * ( 1.0 - 0.75 * panned ) );
    #ifdef USE_FOG
    // flat along the water he sees the sky in it
    sea = mix( sea, fogColor, 0.55 * through.g * pow( 1.0 - max( dot( V, seaN ), 0.0 ), 4.0 ) );
    #endif
    // the edge runs up and back, each stretch of shore in its own time
    float beat = uSeaTime * 0.62831853 + 12.0 * seaBeat;
    float edge = mix( ${f(ce[0])}, ${f(ce[1])}, 0.5 + 0.5 * seaFresh * sin( beat ) );
    float wet = smoothstep( edge - shoreW - 0.002, edge + shoreW + 0.002, vShore );
    // m out from the edge: a thin line, and behind it lace that thins out
    float outM = ( vShore - edge ) / shoreUp + 0.5 * ( bed.y - 0.5 );
    float foam = smoothstep( -0.12 - seaPx, 0.05, outM ) * ( smoothstep( 0.45 + seaPx, 0.1, outM ) + 0.75 * seaFresh * smoothstep( 2.6, 0.2, outM ) * smoothstep( 0.5, 0.62, 0.6 * bed.y + 0.4 * bed.x ) );
    // a strip of sand, dark where the water has just been
    float strip = smoothstep( -${f(.8*X)}, -${f(.5*X)}, vShore + 0.1 * ( bed.y - 0.5 ) );
    vec3 shoreC = mix( landOwn, sand * mix( 0.96, 0.7, smoothstep( -0.02, 0.01, vShore ) ), strip );
    vec3 seaC = mix( mix( shoreC, sea, wet ), uFoam, 0.9 * min( 1.0, foam ) );
    seaC = mix( seaC, uFoam * ( 0.86 + 0.16 * ( bed.x - 0.5 ) ), dyke * step( 0.0, vShore ) );
    diffuseColor.rgb = mix( diffuseColor.rgb, seaC, seaSee );
    seaGlint = wet * seaSee * ( 1.0 - smoothstep( 0.05, 0.4, seaPx ) );
  }
  seaWaves = smoothstep( 0.15, 1.6, vShore ) * ( 1.0 - dyke );
  if ( seaWaves > 0.0 ) {
    vec3 up = normalize( vGroundN );
    float px = max( length( dFdx( vGrain.xyz ) ), length( dFdy( vGrain.xyz ) ) );
    vec3 lean = vec3( 0.0 );
    float crest = 0.0;
    // no wave keeps its line for long, and gusts go over them: so many alike would be a weave from above
    vec3 wW = pow( abs( up ), vec3( 4.0 ) );
    wW /= wW.x + wW.y + wW.z;
    vec4 bent = vec4( 0.0 );
    vec2 go = uSeaTime * vec2( ${T(2/900)}, ${T(1/900)} );
    if ( wW.x > 0.03 ) bent += wW.x * vec4( texture2D( uGround, WIDE * vGrain.yz + go ).a, texture2D( uGround, PATCH * vGrain.yz - go ).a, texture2D( uGround, WIDE * vGrain.zy * 2.0 - go.yx ).a, texture2D( uGround, WIDE * vGrain.yz * 5.0 ).a );
    if ( wW.y > 0.03 ) bent += wW.y * vec4( texture2D( uGround, WIDE * vGrain.zx + go ).a, texture2D( uGround, PATCH * vGrain.zx - go ).a, texture2D( uGround, WIDE * vGrain.xz * 2.0 - go.yx ).a, texture2D( uGround, WIDE * vGrain.zx * 5.0 ).a );
    if ( wW.z > 0.03 ) bent += wW.z * vec4( texture2D( uGround, WIDE * vGrain.xy + go ).a, texture2D( uGround, PATCH * vGrain.xy - go ).a, texture2D( uGround, WIDE * vGrain.yx * 2.0 - go.yx ).a, texture2D( uGround, WIDE * vGrain.xy * 5.0 ).a );
    bent = ( bent - 0.5 ) * 2.0;
    float gust = clamp( 1.0 + 0.9 * bent.x + 0.5 * bent.z, 0.35, 1.7 );
    vec3 off = vec3( 7.0 * bent.y + 9.0 * bent.x, 8.0 * bent.z - 6.0 * bent.w, 6.0 * bent.w + 9.0 * bent.x );
    for ( int i = 0; i < ${O.length}; i ++ ) {
      vec3 k = WAVE_K[ i ];
      vec3 flatK = k - up * dot( k, up );
      float see = 1.0 - smoothstep( 0.45, 1.7, px * length( flatK ) );
      float a = dot( k, vGrain.xyz ) - WAVE_A[ i ].y * uSeaTime + off[ i % 3 ];
      float has = mix( 1.0, RIVER_HAS[ i / 3 ], vRiver );
      see *= gust * ( 1.0 - 0.92 * seaStill ) * has;
      lean += WAVE_A[ i ].x * see * cos( a ) * flatK;
      crest += WAVE_A[ i ].x * see * sin( a );
      seaRough += 0.5 * WAVE_A[ i ].x * WAVE_A[ i ].x * ( 1.0 - min( 1.0, see ) ) * has * has * dot( flatK, flatK ) * ( 1.0 - 0.97 * seaStill );
    }
    // the small ripples on them while they are near
    vec3 fine = seaSee > 0.0 && dot( seaN, seaN ) > 0.5 ? ( seaN - up ) * seaSee : vec3( 0.0 );
    seaLean = normalize( up - lean * seaWaves + fine );
    // light comes through a crest; the steepest break
    diffuseColor.rgb *= 1.0 + seaWaves * clamp( 0.55 * crest, -0.35, 0.5 );
    diffuseColor.rgb += seaWaves * uShallows * 0.16 * ( 1.0 - vRiver ) * smoothstep( 0.15, 0.8, crest );
    float lace = texture2D( uGround, RIPPLE0 * vGrain.zx + RIPPLE1 * vGrain.yz ).g;
    float breaks = smoothstep( 0.75, 1.15, crest + 0.5 * ( lace - 0.5 ) ) * smoothstep( 0.5, 0.75, lace ) * ( 1.0 - smoothstep( 0.15, 0.7, px ) );
    diffuseColor.rgb = mix( diffuseColor.rgb, uFoam, 0.75 * ( 1.0 - vRiver ) * seaWaves * breaks );
  }`,wo=`
  if ( seaWaves > 0.0 ) {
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
  #if NUM_DIR_LIGHTS > 0
  if ( seaGlint > 0.0 ) {
    vec3 sunH = normalize( inverseTransformDirection( directionalLights[ 0 ].direction, viewMatrix ) + inverseTransformDirection( normalize( vViewPosition ), viewMatrix ) );
    outgoingLight += directionalLights[ 0 ].color * seaGlint * 0.35 * pow( max( dot( seaN, sunH ), 0.0 ), 260.0 );
  }
  #endif
  #include <opaque_fragment>`;function So(e,o){Object.assign(e.uniforms,{uSeaTime:o,uSeabed:{value:new F(D("ground.seabed"))},uFoam:{value:new F(D("ground.foam"))},uShallows:{value:new F(D("ground.shallows"))},uRiver:{value:new F(D("ground.river"))},uPans:{value:["blue","milk","jade","green"].map(t=>new F(D(`ground.pan.${t}`)))}});const n=(t,r)=>{if(!e.fragmentShader.includes(t))throw new Error(`sea shader: ${t} not found`);e.fragmentShader=e.fragmentShader.replace(t,r)};n("void main() {",`${xo}
void main() {`),n(q,yo),n("#include <opaque_fragment>",wo)}const de=[315,340],$e=600,Ae=1.8,fe=[1900,2400],Mo=1.6,at=e=>Math.min(1.25,($e/Math.max(e,1))**Ae),bo={umbrella:[.62,.78],round:[.25,.62],pointed:[.08,.16],giant:[.42,.7],palm:[.72,.84],pine:[.5,.78]},h=e=>e.toFixed(4),oe=e=>`vec3( ${e.map(h).join(", ")} )`,Eo=`
uniform vec3 uFocus;
attribute vec4 treeAt;
attribute vec3 treeOf;
attribute vec3 treeLeaf;
varying vec3 vLeaf;
const vec2 FORM[ ${B.length} ] = vec2[ ${B.length} ]( ${B.map(e=>`vec2( ${(e==="bush"?[0,.5]:bo[e]).map(h).join(", ")} )`).join(", ")} );`,Wo=`
  vec3 treeW = ( modelMatrix * vec4( treeAt.xyz, 1.0 ) ).xyz;
  vec3 treeUp = normalize( treeW );
  float treeD = distance( treeW, uFocus );
  float treeS = min( 1.25, pow( ${h($e)} / max( treeD, 1.0 ), ${h(Ae)} ) );
  float treeK = clamp( ( treeS - treeOf.y ) / ( 0.2 * treeS ), 0.0, 1.0 ) * smoothstep( ${h(de[0])}, ${h(de[1])}, treeD ) * ( 1.0 - smoothstep( ${h(fe[0])}, ${h(fe[1])}, treeD ) );
  float treeWide = treeAt.w > 0.0 ? treeOf.x * treeK * min( ${h(Mo)}, 1.0 / sqrt( min( treeS, 1.0 ) ) ) : 0.0;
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
  vLeaf = treeStem ? ${oe(R.bark)} * 0.6 : treeLeaf * ( position.y < 0.5 ? 0.62 : position.y < 1.5 ? 0.84 : 1.0 );`,Go=`
  vec3 transformed = treeAt.xyz + treeOut * treeWide + treeUp * ( treeAt.w * treeK * treeH );`,Fo=`
  #ifdef USE_FOG
  gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor, smoothstep( fogNear, mix( 1.0, 0.7, smoothstep( 600.0, 1500.0, fogFar ) ) * fogFar, vFogDepth ) );
  #endif`,w=(e,o,n)=>{if(!e.includes(o))throw new Error(`far woods shader: ${o} not found`);return e.replace(o,n)};function it(e){const o=new pe({side:Re});return o.name="farWoods",o.onBeforeCompile=n=>{Object.assign(n.uniforms,e);let t=w(n.vertexShader,"#include <common>",`#include <common>${Eo}`);t=w(t,"#include <beginnormal_vertex>",Wo),n.vertexShader=w(t,"#include <begin_vertex>",Go);let r=w(n.fragmentShader,"#include <common>",`#include <common>
varying vec3 vLeaf;`);r=w(r,"#include <color_fragment>","diffuseColor.rgb = vLeaf;"),r=w(r,"#include <fog_fragment>",Fo),n.fragmentShader=w(r,"#include <normal_fragment_begin>",`float faceDirection = 1.0;
vec3 normal = normalize( vNormal );
vec3 nonPerturbedNormal = normal;`)},o.customProgramCacheKey=()=>"farWoods",o}const st={position:new Float32Array([0,0,0,1,1,0,0,1,1,-1,1,0,0,1,-1,0,2,0,-1,3,0,1,3,0,0,3,0,0,0,0,1.14,1,0,-.57,1,.987,-.57,1,-.987,0,2,0]),index:new Uint16Array([5,2,1,5,3,2,5,4,3,5,1,4,0,1,2,0,2,3,0,3,4,0,4,1,6,7,8,13,11,10,13,12,11,13,10,12,9,10,11,9,11,12,9,12,10]),full:{start:0,count:27},plain:{start:27,count:18}},ct=800,te=2,$o={uWoods:{value:0},uTowns:{value:Array.from({length:te},()=>new Oe)}},ge=[650,1900],ut=[1500,2800],H=Ve.earth,U=[{ground:H.temperate,leaf:R.temperate,over:.17,side:.21},{ground:H.boreal,leaf:R.boreal,over:.15,side:.23},{ground:H.rainforest,leaf:R.rainforest,over:.8,side:.9},{ground:H.river,leaf:R.temperate,over:.1,side:.13}],ve=[.05,.15],Ao=`
  if ( uWoods * vWoods > 0.0 && vGrain.w > 0.5 && vGroundMix.x > 0.02 ) {
    float woodsIn = uWoods * vWoods * smoothstep( ${h(ge[0])}, ${h(ge[1])}, length( vViewPosition ) ) * smoothstep( 0.76, 0.86, vFlat );
    if ( woodsIn > 0.0 ) {
      vec4 woodsOff = vec4( ${U.map(e=>`distance( vColor.rgb, ${oe(e.ground)} )`).join(", ")} );
      vec4 woodsW = exp( - woodsOff * woodsOff * 600.0 ) + 1e-6;
      woodsW /= dot( woodsW, vec4( 1.0 ) );
      float woodsLike = 1.0 - smoothstep( ${h(ve[0])}, ${h(ve[1])}, min( min( woodsOff.x, woodsOff.y ), min( woodsOff.z, woodsOff.w ) ) );
      vec3 woodsLeaf = ${U.map((e,o)=>`woodsW.${"xyzw"[o]} * ${oe(e.leaf)}`).join(" + ")};
      float woodsUp = clamp( abs( dot( normalize( vNormal ), normalize( vViewPosition ) ) ), 0.03, 1.0 );
      float woodsDeep = dot( woodsW, vec4( ${U.map(e=>h(e.over)).join(", ")} ) ) + dot( woodsW, vec4( ${U.map(e=>h(e.side)).join(", ")} ) ) * sqrt( 1.0 - woodsUp * woodsUp ) / woodsUp;
      // thick and thin, as the woods stand in patches
      woodsDeep *= clamp( 2.4 * gPatch - 0.2, 0.15, 1.9 );
      diffuseColor.rgb = mix( diffuseColor.rgb, 0.8 * woodsLeaf, woodsIn * woodsLike * ( 1.0 - exp( - woodsDeep ) ) );
    }
  }
  ${q}`,_o=`void main() {
  vWoods = 1.0;
  for ( int i = 0; i < ${te}; i ++ ) vWoods *= smoothstep( ${h(ne)}, ${h(ne+Je)}, distance( ( modelMatrix * vec4( position, 1.0 ) ).xyz, uTowns[ i ].xyz ) - uTowns[ i ].w );`;function Do(e){Object.assign(e.uniforms,$o);const o=w(e.fragmentShader,"#include <common>",`#include <common>
uniform float uWoods;
varying float vWoods;`);e.vertexShader=w(w(e.vertexShader,"#include <common>",`#include <common>
uniform vec4 uTowns[ ${te} ];
varying float vWoods;`),"void main() {",_o),e.fragmentShader=w(o,q,Ao)}const zo={uHerOn:{value:0},uHerFromView:{value:new xe},uHerSea:{value:new F}},J={x:2.4,z0:-10.3,z1:11.3},Po={uOtherReach:{value:0},uOtherFromView:{value:new xe}},Co=`
float otherGone( float m, float reach ) { return smoothstep( 0.8, 0.98, m / reach ); }
float otherTurn( vec2 at ) { return fract( 52.9829189 * fract( dot( floor( at ), vec2( 0.06711056, 0.00583715 ) ) ) ); }`,Ro=`
uniform float uOtherReach;
uniform mat4 uOtherFromView;
${Co}`,Oo=`
  if ( uOtherReach > 0.0 && otherTurn( gl_FragCoord.xy ) >= otherGone( length( ( uOtherFromView * vec4( - vViewPosition, 1.0 ) ).xz ), uOtherReach ) ) discard;`,Lo=`
uniform float uHerOn;
uniform mat4 uHerFromView;
uniform vec3 uHerSea;`,To=`
  if ( uHerOn > 0.5 ) {
    vec3 her = ( uHerFromView * vec4( - vViewPosition, 1.0 ) ).xyz;
    if ( abs( her.x ) < ${J.x.toFixed(2)} && her.z > ${J.z0.toFixed(2)} && her.z < ${J.z1.toFixed(2)} && abs( her.y - 3.2 ) < 1.0 ) {
      if ( uHerOn < 1.5 ) discard;
      outgoingLight = uHerSea;
    }
  }
  #include <opaque_fragment>`,lt=()=>({uFocus:{value:new Z},uMorphOn:{value:1},uWet:{value:0},uSunAt:{value:new Z},uEyeLight:{value:new Z(1,1,1)}}),Io=`
  vec3 tileWorld0 = (modelMatrix * vec4(position, 1.0)).xyz;
  float tileMorph = uMorphOn * clamp((distance(tileWorld0, uFocus) - uMorphRange.x) / (uMorphRange.y - uMorphRange.x), 0.0, 1.0);
`,he="getDirectionalLightInfo( directionalLight, directLight );";function No(e,o){Object.assign(e.uniforms,{uSunAt:o.uSunAt,uEyeLight:o.uEyeLight});const n=(t,r)=>{if(!e.fragmentShader.includes(t))throw new Error(`tile shader: chunk ${t} not found`);e.fragmentShader=e.fragmentShader.replace(t,r)};n("#include <common>",`#include <common>
uniform vec3 uSunAt;
uniform vec3 uEyeLight;
varying float vSunHigh;
${Ne}`),n("#include <lights_fragment_begin>",`bool sunSet = dot( uSunAt, uSunAt ) > 0.0;
${Te.lights_fragment_begin}`),n(he,`${he}
    if ( sunSet ) directLight.color *= uEyeLight.x * sunShareAt( vSunHigh );`),n("#include <lights_fragment_maps>",`if ( sunSet ) irradiance *= uEyeLight.y * fillShareAt( vSunHigh, uEyeLight.z );
  #include <lights_fragment_maps>`)}function ko(e){Object.assign(e.uniforms,qe);const o=(t,r,i)=>{if(!t.includes(r))throw new Error(`tile shader: chunk ${r} not found`);return t.replace(r,i)};e.vertexShader=o(o(e.vertexShader,"varying float vSunHigh;",`varying float vSunHigh;
varying vec3 vMoonAt;`),"vSunHigh = dot(",`vMoonAt = tileWorld0;
  vSunHigh = dot(`);let n=o(e.fragmentShader,"#include <common>",`#include <common>
varying vec3 vMoonAt;
${Ke}`);n=o(n,"#include <color_fragment>",`#include <color_fragment>
  if ( uMoonOn > 0.0 ) {
    moonAt( vMoonAt, 1.0, vSunHigh );
    diffuseColor.rgb = mix( diffuseColor.rgb, moonColour, uMoonOn );
  }`),e.fragmentShader=o(n,"#include <normal_fragment_maps>",`#include <normal_fragment_maps>
  normal = normalize( normal - mat3( viewMatrix ) * moonSlope * uMoonOn );`)}function mt(e,o,n,t){const r=t?.sea,i=t?.look==="real"?fo():He({vertexColors:!0,gradientMap:n}),s={value:new Le(o[0],o[1])};return i.onBeforeCompile=a=>{a.uniforms.uFocus=e.uFocus,a.uniforms.uMorphOn=e.uMorphOn,a.uniforms.uMorphRange=s;const m=a.vertexShader;a.vertexShader=m.replace("#include <common>",`#include <common>
uniform vec3 uFocus;
uniform float uMorphOn;
uniform vec2 uMorphRange;
attribute vec3 morphPos;
attribute vec3 morphNormal;
attribute vec3 morphColor;
uniform vec3 uSunAt;
varying float vSunHigh;${t?se.decl:""}${r?le.decl:""}`).replace("#include <color_vertex>",`#include <color_vertex>
${Io}
#ifdef USE_COLOR
  vColor.rgb = mix(vColor.rgb, morphColor, tileMorph);
#endif
  vSunHigh = dot( normalize( tileWorld0 ), uSunAt );`).replace("#include <beginnormal_vertex>",`vec3 objectNormal = normalize(mix(vec3(normal), morphNormal, tileMorph));
#ifdef USE_TANGENT
  vec3 objectTangent = vec3(tangent.xyz);
#endif`).replace("#include <begin_vertex>",`vec3 transformed = mix(vec3(position), morphPos, tileMorph);${t?se.main:""}${r?le.main:""}`);for(const u of["#include <common>","#include <color_vertex>","#include <beginnormal_vertex>","#include <begin_vertex>"])if(!m.includes(u))throw new Error(`tile morph shader: chunk ${u} not found`);if(t?.look==="real"&&(ke(a,0),Ie(a)),a.uniforms.uWet=e.uWet,No(a,e),Object.assign(a.uniforms,zo,Po),t&&mo(t.look,t.texture,a),t?.look==="real"&&Do(a),r&&So(a,r),t?.moon&&ko(a),!a.fragmentShader.includes("#include <opaque_fragment>"))throw new Error("tile shader: nowhere for the water in her");if(a.fragmentShader=a.fragmentShader.replace("void main() {",`${Lo}${Ro}
void main() {${Oo}`).replace("#include <opaque_fragment>",To),t?.look==="real"){if(!a.fragmentShader.includes("#include <fog_fragment>"))throw new Error("tile shader: no haze to replace");a.fragmentShader=a.fragmentShader.replace("#include <fog_fragment>",Ge)}},i.customProgramCacheKey=()=>t?`surface-tile-morph|${t.look}${r?"|sea":""}${t.moon?"|moon":""}`:"surface-tile-morph",i}export{fe as F,x as G,zo as H,Po as O,Ye as P,Fe as S,ut as T,go as W,Co as a,eo as b,lt as c,mt as d,nt as e,ao as f,et as g,rt as h,tt as i,ae as j,uo as k,Yo as l,ot as m,it as n,$o as o,Jo as p,de as q,ct as r,st as s,at as t,Xe as u,Xo as v,no as w,we as x,B as y,Qo as z};
