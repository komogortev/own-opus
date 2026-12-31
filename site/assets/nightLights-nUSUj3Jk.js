import{j as f}from"./three.module-D6bGCKP-.js";import{p as u}from"./palette-D1ltlqD1.js";import{p as l}from"./surfaces-Cnz_LIWl.js";const S=()=>({uCityNight:{value:0}}),w=e=>{const t=Math.min(1,Math.max(0,(.06-e)/.14));return t*t*(3-2*t)},c={fromM:150,toM:1600,times:5.5},C=e=>{const t=Math.min(1,Math.max(0,(e-c.fromM)/(c.toM-c.fromM)));return 1+(c.times-1)*t*t*(3-2*t)},n={share:.34,bright:.9,lampsM:30,poolM:9,street:.34},s=e=>e.toFixed(3),g=()=>({uWarm:{value:new f(u("planet.earth.far.lights"))},uCool:{value:new f(u("street.lamp"))}}),E=`
flat varying vec2 vHouse;`,_=`
  vHouse = vec2( floor( fract( sin( dot( floor( instanceMatrix[ 3 ].xyz * 2.0 ), vec3( 12.9898, 78.233, 37.719 ) ) ) * 4375.5453 ) * 997.0 ), normal.x > 0.5 ? 1.0 : normal.x < -0.5 ? 2.0 : normal.z > 0.5 ? 3.0 : 4.0 );`,N=`
uniform float uCityNight;
uniform vec3 uWarm, uCool;
flat varying vec2 vHouse;
float windowOf( vec3 c ) { c = fract( c * vec3( 0.1031, 0.1030, 0.0973 ) ); c += dot( c, c.yzx + 33.33 ); return fract( ( c.x + c.y ) * c.z ); }`,v=`
#ifdef USE_COLOR
  { vec3 off = vColor.rgb - uCool; if ( uCityNight > 0.0 && dot( off, off ) < 1e-5 ) totalEmissiveRadiance += uCool * 0.85 * uCityNight; }
#endif`;function b(e,t){const i=m(t);return l(e,{key:"city-lamp-paint",paint:o=>{Object.assign(o.uniforms,i),o.fragmentShader=a(a(o.fragmentShader,"#include <common>",`uniform float uCityNight;
uniform vec3 uCool;`),"#include <emissivemap_fragment>",v)}})}const O=`
  if ( uCityNight > 0.0 && band > 0.0 ) {
    float px = max( fwidth( vWall.x ), 1e-4 );
    float at = ( vWall.x - 0.5 ) / bayM;
    float one = windowOf( vec3( floor( at ), floor( vWall.z / vWall.w ) + 7.0, vHouse.x + 211.0 * vHouse.y ) );
    // some houses are awake, some asleep
    float share = ${s(n.share)} * ( 0.35 + 1.3 * windowOf( vec3( vHouse.x, 3.0, 5.0 ) ) );
    float lit = mix( step( 1.0 - share, one ) * ( 0.45 + 0.55 * fract( one * 91.7 ) ), 0.62 * share, smoothstep( 0.35, 0.8, px / bayM ) );
    totalEmissiveRadiance += mix( uWarm, uCool, fract( one * 37.3 ) ) * room * lit * band * ${s(n.bright)} * uCityNight;
  }
${v}`,p=`
/** Metres along the street and across it from its middle, how wide it is, and 1 for a street; 0: a piece of a square. */
varying vec4 vStreet;`,d=`
  {
    float wM = length( instanceMatrix[ 0 ].xyz ), lM = length( instanceMatrix[ 2 ].xyz );
    float across = min( wM, lM ), along = max( wM, lM );
    vStreet = vec4( lM > wM ? vec2( position.z * lM, position.x * wM ) : vec2( position.x * wM, position.z * lM ), across, across < 32.0 && along > 2.0 * across && along > 45.0 ? 1.0 : 0.0 );
  }`,h=`
  if ( uCityNight > 0.0 ) {
    float n = floor( vStreet.x / ${s(n.lampsM)} + 0.5 );
    vec2 off = vec2( vStreet.x - n * ${s(n.lampsM)}, vStreet.y - ( mod( n, 2.0 ) < 0.5 ? 0.42 : -0.42 ) * min( vStreet.z, 24.0 ) );
    float pool = mix( 0.03, exp( - dot( off, off ) / ${s(n.poolM*n.poolM)} ), step( 0.5, vStreet.w ) );
    totalEmissiveRadiance += uWarm * ( 0.3 + 0.9 * min( diffuseColor.rgb, vec3( 0.35 ) ) ) * ( 0.14 + pool ) * ${s(n.street)} * uCityNight;
  }`,a=(e,t,i)=>{if(!e.includes(t))throw new Error(`city: chunk ${t} not found`);return e.replace(t,`${t}
${i}`)},m=e=>({...e,...g()});function H(e,t){const i=m(t);return l(e,{key:"city-post",paint:o=>{Object.assign(o.uniforms,i),o.vertexShader=a(a(o.vertexShader,"#include <common>",`attribute float lamp;
varying float vLamp;`),"#include <begin_vertex>","vLamp = lamp;"),o.fragmentShader=a(a(o.fragmentShader,"#include <common>",`uniform float uCityNight;
uniform vec3 uWarm;
varying float vLamp;`),"#include <emissivemap_fragment>","  totalEmissiveRadiance += 1.6 * uWarm * step( 0.5, vLamp ) * uCityNight;")}})}function L(e,t,i){const o=m(t);return l(e,{key:i?"city-street-ground":"city-street",paint:r=>{Object.assign(r.uniforms,o),r.vertexShader=a(a(r.vertexShader,"#include <common>",p),"#include <begin_vertex>",d),r.fragmentShader=a(a(r.fragmentShader,"#include <common>",`uniform float uCityNight;
uniform vec3 uWarm;
varying vec4 vStreet;`),"#include <emissivemap_fragment>",h),i?.(r)}})}export{E as H,n as N,a,N as b,S as c,_ as d,O as e,L as f,H as g,w as l,m as n,C as s,b as w};
