import{B as C,b as y,j as x,V as A}from"./three.module-DUBrTe6N.js";import{p as _}from"./palette-e-tnFoMu.js";const F={chamfer:0,facets:!1,contact:null,rim:null,ao:null},S={chamfer:.018,facets:!0,contact:{height:.05,keep:.62},rim:{slot:"look.rim",strength:.28,width:.32},ao:null},M={...S,contact:null,ao:{probe:.06,keep:[.8,.6],radius:.09,floor:!0}},B={chamfer:.25,facets:!0,contact:null,rim:{slot:"look.rim",strength:.22,width:.3},ao:null},b=t=>`c${t.chamfer}|f${+t.facets}|a${t.contact?`${t.contact.height},${t.contact.keep}`:"-"}|r${t.rim?`${t.rim.slot},${t.rim.strength},${t.rim.width}`:"-"}|o${t.ao?`${t.ao.probe},${t.ao.keep.join(",")},${t.ao.radius},${+t.ao.floor}`:"-"}`,O=t=>t.chamfer<=0&&!t.facets&&!t.contact&&!t.rim&&!t.ao;function U(){const t=[],o=[],v=[],g=e=>[e.x*.5,(e.y+1)/2,e.z*.5],i=(e,n)=>{const l=[-e.x,-e.y,-e.z];return l[n]=0,[g(e),l]},d=(e,n)=>{const l=e.map(([r,m])=>new A(r[0]+m[0]*.1,r[1]+m[1]*.1,r[2]+m[2]*.1)),u=new A().subVectors(l[1],l[0]).cross(new A().subVectors(l[2],l[0])).dot(n)>=0?[0,1,2]:[0,2,1],s=n.clone().normalize();for(const r of u)t.push(...e[r][0]),v.push(...e[r][1]),o.push(s.x,s.y,s.z)},P=(e,n)=>{d([e[0],e[1],e[2]],n),d([e[0],e[2],e[3]],n)},a=(e,n,l)=>new A(e,n,l),c=["x","y","z"];for(let e=0;e<3;e++)for(const n of[-1,1]){const[l,f]=[(e+1)%3,(e+2)%3],u=[[-1,-1],[1,-1],[1,1],[-1,1]].map(([r,m])=>{const p=a(0,0,0);return p[c[e]]=n,p[c[l]]=r,p[c[f]]=m,i(p,e)}),s=a(0,0,0);s[c[e]]=n,P(u,s)}for(let e=0;e<3;e++){const n=(e+1)%3,l=(e+2)%3;for(const f of[-1,1])for(const u of[-1,1]){const s=m=>{const p=a(0,0,0);return p[c[e]]=f,p[c[n]]=u,p[c[l]]=m,p},r=a(0,0,0);r[c[e]]=f,r[c[n]]=u,P([i(s(-1),e),i(s(1),e),i(s(1),n),i(s(-1),n)],r)}}for(const e of[-1,1])for(const n of[-1,1])for(const l of[-1,1]){const f=a(e,n,l);d([i(f,0),i(f,1),i(f,2)],f.clone())}const h=new C;return h.setAttribute("position",new y(new Float32Array(t),3)),h.setAttribute("normal",new y(new Float32Array(o),3)),h.setAttribute("chamfer",new y(new Float32Array(v),3)),h}const R=`
#ifdef USE_INSTANCING
  vec3 plScale = vec3( length( mat3( instanceMatrix )[ 0 ] ), length( mat3( instanceMatrix )[ 1 ] ), length( mat3( instanceMatrix )[ 2 ] ) );
#else
  vec3 plScale = vec3( length( modelMatrix[ 0 ].xyz ), length( modelMatrix[ 1 ].xyz ), length( modelMatrix[ 2 ].xyz ) );
#endif
`,$=`#ifdef PL_AO
attribute vec4 plAoLo;
attribute vec4 plAoHi;
varying vec3 vPlUnit;
varying vec3 vPlScl;
varying vec4 vPlAoLo;
varying vec4 vPlAoHi;
#endif`,w=`#ifdef PL_AO
varying vec3 vPlUnit;
varying vec3 vPlScl;
varying vec4 vPlAoLo;
varying vec4 vPlAoHi;
#endif`,z=`#ifdef PL_AO
  vec3 plU = vec3( vPlUnit.x + 0.5, vPlUnit.y, vPlUnit.z + 0.5 ) * vPlScl;
  vec3 plR = min( vec3( plAoRadius ), 0.35 * vPlScl );
  vec3 plLo = 1.0 - step( plR, plU );
  vec3 plHi = 1.0 - step( plR, vPlScl - plU );
  vec3 plA0 = 1.0 - plHi * ( 1.0 - plLo );
  vec3 plA1 = 1.0 - plLo * ( 1.0 - plHi );
  vec4 plWyz = vec4( plA0.y * plA0.z, plA0.y * plA1.z, plA1.y * plA0.z, plA1.y * plA1.z );
  vec4 plCm = max( vPlAoLo * plWyz * plA0.x, vPlAoHi * plWyz * plA1.x );
  outgoingLight *= max( max( plCm.x, plCm.y ), max( plCm.z, plCm.w ) );
#endif`,L=new WeakMap,W=t=>L.get(t);function T(t,o,v){if(O(o))return;L.set(t,{look:o,o:v});const g=v.chamfered&&o.chamfer>0,i=!!v.ao&&!!o.ao;t.flatShading=o.facets;const d=o.rim?new x(_(o.rim.slot)).multiplyScalar(o.rim.strength):new x(0),P=`${b(o)}|${+g}|${+i}`;t.customProgramCacheKey=()=>P,t.onBeforeCompile=a=>{a.uniforms.plChamfer={value:o.chamfer},a.uniforms.plContact={value:o.contact?[o.contact.height,o.contact.keep]:[0,1]},a.uniforms.plRimColor={value:d},a.uniforms.plRimWidth={value:o.rim?.width??0},a.uniforms.plAoRadius={value:o.ao?.radius??0};const c=[g&&"#define PL_CHAMFER",o.contact&&"#define PL_CONTACT",o.rim&&"#define PL_RIM",i&&"#define PL_AO"].filter(Boolean).join(`
`);a.vertexShader=a.vertexShader.replace("#include <common>",`#include <common>
${c}
uniform float plChamfer;
#ifdef PL_CHAMFER
attribute vec3 chamfer;
#endif
varying float vPlBaseY;
varying float vPlHeight;
varying float vPlEdge;
${$}`).replace("#include <beginnormal_vertex>",`#include <beginnormal_vertex>
${R}
#ifdef PL_CHAMFER
  objectNormal *= plScale;
#endif`).replace("#include <begin_vertex>",`#include <begin_vertex>
#ifdef PL_CHAMFER
  float plW = min( plChamfer, 0.3 * min( plScale.x, min( plScale.y, plScale.z ) ) );
  transformed += chamfer * plW / plScale;
#endif
  vPlBaseY = transformed.y * plScale.y;
  vPlHeight = plScale.y;
  // a chamfer strip or corner: its (object) normal leans on two or three axes; a face leans on one
#ifdef PL_CHAMFER
  vPlEdge = step( 1.5, step( 0.01, abs( normal.x ) ) + step( 0.01, abs( normal.y ) ) + step( 0.01, abs( normal.z ) ) );
#else
  vPlEdge = 0.0;
#endif
#ifdef PL_AO
  vPlUnit = position;
  vPlScl = plScale;
  vPlAoLo = plAoLo;
  vPlAoHi = plAoHi;
#endif`),a.fragmentShader=a.fragmentShader.replace("#include <common>",`#include <common>
${c}
uniform vec2 plContact;
uniform vec3 plRimColor;
uniform float plRimWidth;
uniform float plAoRadius;
varying float vPlBaseY;
varying float vPlHeight;
varying float vPlEdge;
${w}`).replace("#include <opaque_fragment>",`#ifdef PL_CONTACT
  float plH = min( plContact.x, 0.35 * vPlHeight );
  float plAo = vPlBaseY < plH * 0.5 ? plContact.y : ( vPlBaseY < plH ? mix( plContact.y, 1.0, 0.5 ) : 1.0 );
  outgoingLight *= plAo;
#endif
${z}
#ifdef PL_RIM
  float plFres = 1.0 - clamp( dot( normal, normalize( vViewPosition ) ), 0.0, 1.0 );
  // on the chamfer strips only: a flat face has one Fresnel value, so a rim on it lit the whole face
  outgoingLight += plRimColor * step( 1.0 - plRimWidth, plFres ) * step( 0.5, vPlEdge );
#endif
#include <opaque_fragment>`)},t.needsUpdate=!0}export{B as E,M as P,T as a,S as b,F as c,U as d,O as l,W as p};
