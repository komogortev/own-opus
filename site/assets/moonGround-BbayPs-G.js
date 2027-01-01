import{Z as y,_ as x,T as w,a0 as M,a1 as z,a as k,L as C}from"./three.module-DUBrTe6N.js";import{i as g}from"./device-C6KINm_Q.js";import{k as b}from"./index-ASe2b0AO.js";const S="/own-opus/assets/moonPicture-CcrJLxPq.webp",O={cache:"moon-picture",built:/\/assets\/moonPicture-[^/]+\.webp$/};async function L(o=S,e=g()){const t=await fetch(o);if(!t.ok)throw new Error(`the Moon's picture did not load (${t.status})`);return b(o,t.clone(),O),$(await t.blob(),e?4096:0,e?2048:0)}function $(o,e,t){if(typeof Worker>"u")return createImageBitmap(o,{colorSpaceConversion:"none",...e?{resizeWidth:e,resizeHeight:t,resizeQuality:"medium"}:{}});const n=new Worker(new URL("/own-opus/assets/unpack.worker-DkVkbkt2.js",import.meta.url),{type:"module"});return new Promise((r,c)=>{n.onmessage=u=>u.data.picture?r(u.data.picture):c(new Error(u.data.error)),n.onerror=u=>c(new Error(u.message||"the worker did not start")),n.postMessage({blob:o,w:e,h:t})}).finally(()=>n.terminate())}const i={curve:2.4,gain:1.75,cells:[140,52,19,7],tone:[1.05,1,.93],earthshine:[3.8,1.6],stones:[.5,.5,.52]},F=.8,a={w:512,h:256},h=new y(new Uint8Array([128]),1,1,x);h.needsUpdate=!0;let l="no",m=1/0,v=null;const f={uMoonMap:{value:h},uMoonOn:{get value(){return Math.min(1,Math.max(0,(performance.now()-m)/1e3/F))}}};function d(o){const e=new w(o);return e.format=x,e.colorSpace=M,e.wrapS=z,e.minFilter=k,e.magFilter=C,e.anisotropy=8,e.flipY=!1,e.unpackAlignment=1,e.needsUpdate=!0,e}function I(o=t=>L(void 0,t||g()),e=!1){if(l==="whole"||l==="half"&&!e||typeof createImageBitmap>"u")return;const t=l==="half";l=e?"whole":"half",o(!e).then(async n=>{if(t){const r=f.uMoonMap.value;f.uMoonMap.value=d(n),r!==h&&r.dispose(),m=Math.min(m,performance.now());return}v=A(await createImageBitmap(n,{resizeWidth:a.w,resizeHeight:a.h,resizeQuality:"high"}).catch(()=>n)),f.uMoonMap.value=d(n),m=performance.now()},n=>console.warn("[moon]",n))}function A(o){if(typeof OffscreenCanvas>"u")return null;const e=new OffscreenCanvas(a.w,a.h).getContext("2d",{willReadFrequently:!0});return e?(e.imageSmoothingQuality="high",e.drawImage(o,0,0,a.w,a.h),e.getImageData(0,0,a.w,a.h).data):null}const p=(o,e)=>i.gain*o**i.curve*i.tone[e];function D(o,e){if(!v)return null;const t=Math.min(a.w-1,Math.max(0,Math.floor((e+180)/360*a.w))),n=Math.min(a.h-1,Math.max(0,Math.floor((90-o)/180*a.h))),r=v[(n*a.w+t)*4]/255;return[p(r,0),p(r,1),p(r,2)]}function H(o){o.customProgramCacheKey=()=>"moon-in-the-sky",o.onBeforeCompile=e=>{Object.assign(e.uniforms,f);const t=(n,r,c)=>{if(!n.includes(r))throw new Error(`moon: chunk ${r} not found`);return n.replace(r,c)};e.vertexShader=t(t(e.vertexShader,"#include <common>",`#include <common>
varying vec3 vMoonAt;`),"#include <begin_vertex>",`#include <begin_vertex>
  vMoonAt = position;`),e.fragmentShader=t(t(e.fragmentShader,"#include <common>",`#include <common>
varying vec3 vMoonAt;
${E}`),"#include <color_fragment>",`#include <color_fragment>
  moonAt( vMoonAt, 17375.0, 1.0 );
  diffuseColor.rgb = mix( diffuseColor.rgb, moonColour, uMoonOn );`)}}const s=o=>Number.isInteger(o)?o.toFixed(1):String(o),E=`
uniform sampler2D uMoonMap;
uniform float uMoonOn;
vec3 moonColour = vec3( 0.0 );
vec3 moonSlope = vec3( 0.0 );
uvec3 moonHash( uvec3 v ) {
  v = v * 1664525u + 1013904223u;
  v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y;
  v ^= v >> 16u;
  v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y;
  return v;
}
/** Between dots, soft: four reads in the place of sixteen. */
float moonSoft( vec2 uv, vec2 size ) {
  vec2 p = uv * size - 0.5, i = floor( p ), t = p - i;
  vec2 t2 = t * t, t3 = t2 * t;
  vec2 a = ( 1.0 - t ) * ( 1.0 - t ) * ( 1.0 - t ) / 6.0, b = ( 4.0 - 6.0 * t2 + 3.0 * t3 ) / 6.0, d = t3 / 6.0, c = 1.0 - a - b - d;
  vec2 s0 = a + b, s1 = c + d;
  vec4 at = vec4( i - 0.5 + b / s0, i + 1.5 + d / s1 ) / size.xyxy;
  return ( textureLod( uMoonMap, at.xy, 0.0 ).r * s0.x + textureLod( uMoonMap, at.zy, 0.0 ).r * s1.x ) * s0.y + ( textureLod( uMoonMap, at.xw, 0.0 ).r * s0.x + textureLod( uMoonMap, at.zw, 0.0 ).r * s1.x ) * s1.y;
}
/** Craters some \`cell\` metres apart; each is round on the ball. */
void moonCraters( vec3 up, float r, float cell, float share ) {
  float shell = r / cell;
  vec3 p = up * shell, from = floor( p - 0.5 );
  for ( int k = 0; k < 8; k ++ ) {
    vec3 c = from + vec3( k & 1, ( k >> 1 ) & 1, k >> 2 );
    uvec3 h = moonHash( uvec3( ivec3( c ) + 40000 ) + uint( cell ) );
    c += 0.15 + 0.7 * vec3( h & 1023u ) / 1023.0;
    float far = length( c );
    if ( abs( far - shell ) > 0.4 ) continue;
    vec3 more = vec3( ( h >> 10u ) & 1023u ) / 1023.0;
    float size = mix( 0.09, 0.33, more.x * more.x );
    vec3 away = p - c * ( shell / far );
    float x = length( away ) / size;
    if ( x > 1.5 ) continue;
    // old ones are worn flat, few are fresh
    float deep = mix( 0.1, 0.5, more.y * more.y * more.y ) * share;
    float rise = 2.6 * x * x * x * (  1.0 - smoothstep( 0.82, 1.0, x ) ) - 0.7 * smoothstep( 0.85, 1.05, x ) * ( 1.0 - smoothstep( 1.05, 1.5, x ) );
    moonSlope += away / max( length( away ), 1e-5 ) * deep * rise;
    moonColour *= 1.0 + 0.35 * deep * ( 1.0 - smoothstep( 0.9, 1.5, x ) );
  }
}
void moonAt( vec3 at, float metres, float sunHigh ) {
  float r = length( at );
  vec3 up = at / r, dx = dFdx( at ) / r, dy = dFdy( at ) / r;
  // the seam at the far side has no edge: its steps are worked out, not taken from the neighbours
  float flatR2 = max( dot( up.xz, up.xz ), 1e-6 ), cosLat = sqrt( flatR2 );
  vec2 uv = vec2( 0.5 + atan( up.z, up.x ) / 6.283185307, 0.5 + asin( clamp( up.y, -1.0, 1.0 ) ) / 3.141592654 );
  vec2 ux = vec2( ( up.x * dx.z - up.z * dx.x ) / flatR2 / 6.283185307, dx.y / cosLat / 3.141592654 );
  vec2 uy = vec2( ( up.x * dy.z - up.z * dy.x ) / flatR2 / 6.283185307, dy.y / cosLat / 3.141592654 );
  vec2 size = vec2( textureSize( uMoonMap, 0 ) );
  float grey = textureGrad( uMoonMap, uv, ux, uy ).r;
  float dots = max( length( ux * size ), length( uy * size ) );
  if ( dots < 1.0 ) grey = mix( moonSoft( uv, size ), grey, smoothstep( 0.6, 1.0, dots ) );
  moonColour = ${s(i.gain)} * pow( grey, ${s(i.curve)} ) * vec3( ${i.tone.map(s).join(", ")} );
  float m = r * metres, wide = sqrt( length( dx ) * length( dy ) ) * m; // a point of the screen, m of the ground
${i.cells.map(o=>`  if ( wide < ${s(o/6)} ) moonCraters( up, m, ${s(o)}, 1.0 - smoothstep( ${s(o/20)}, ${s(o/6)}, wide ) );`).join(`
`)}
  // the Earth stands still over 0 N 0 E: the Moon always turns the same side to it
  float night = 1.0 - clamp( ( sunHigh + 0.05 ) / 0.15, 0.0, 1.0 ), earth = smoothstep( -0.1, 0.35, up.x ) * night;
  moonColour *= mix( 1.0, ${s(i.earthshine[0])} * max( 0.2, 1.0 - ${s(i.earthshine[1])} * ( moonSlope.x - up.x * dot( moonSlope, up ) ) ), earth );
}`;export{f as M,E as a,I as b,i as c,D as m,H as p};
