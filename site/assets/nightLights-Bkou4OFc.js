import{V as M,j as v}from"./three.module-DUBrTe6N.js";import{p}from"./palette-e-tnFoMu.js";import{p as w}from"./surfaces-CuxTtWx2.js";const S=.6,l={real:.3,toy:.2},W=`
uniform vec3 uTownWet;
float wetHash( vec2 p ) { vec3 q = fract( vec3( p.xyx ) * 0.1031 ); q += dot( q, q.yzx + 33.33 ); return fract( ( q.x + q.y ) * q.z ); }
float wetNoise( vec2 p ) {
  vec2 i = floor( p ), f = fract( p );
  f = f * f * ( 3.0 - 2.0 * f );
  return mix( mix( wetHash( i ), wetHash( i + vec2( 1, 0 ) ), f.x ), mix( wetHash( i + vec2( 0, 1 ) ), wetHash( i + vec2( 1, 1 ) ), f.x ), f.y );
}
// how high a spot lies, 0 to 1; what is too fine to draw is its mean
float wetHeight( vec2 p, float px ) {
  float a = mix( wetNoise( p / BIG_M ), 0.5, smoothstep( 0.22 * BIG_M, 0.9 * BIG_M, px ) );
  float b = mix( wetNoise( p / 0.8 + 5.3 ), 0.5, smoothstep( 0.2, 0.7, px ) );
  return clamp( 0.5 + 1.7 * ( REAL_B( a, b ) - 0.5 ), 0.0, 1.0 );
}`,d=t=>W.replace(/BIG_M/g,t==="real"?"2.7":"1.5").replace("REAL_B( a, b )",t==="real"?"0.66 * a + 0.34 * b":"a"),y=t=>t==="real"?"smoothstep( 0.8 * wetH, 0.8 * wetH + 0.25, uTownWet.x )":"smoothstep( -wetE, wetE, 1.02 * uTownWet.x - ( 0.05 + 0.9 * wetH ) )",T=t=>`
  if ( vStreet.x > 0.0 && max( uTownWet.y, uTownWet.z ) > 0.0 ) {
    vec3 look_ = normalize( vWetEye );
    float up_ = max( -look_.y, 0.0 );
    float off_ = vStreet.w + vWetAt.z;
    float meets = ( vStreet.y - off_ * sign( look_.z ) ) * up_ / max( abs( look_.z ), 1e-4 );
    float stops = vStreet.z > 0.0 ? 1.0 - smoothstep( 0.85 * vStreet.z, 1.15 * vStreet.z, meets ) : 0.0;
#ifdef USE_FOG
    vec3 sky_ = fogColor;
#else
    vec3 sky_ = vec3( 0.5 );
#endif
    // by the kerb it lies lower
    float low_ = wetH - 0.12 * smoothstep( 0.75, 1.0, abs( off_ ) / vStreet.x );
    float far_ = smoothstep( 0.8, 2.4, wetPx );
${t==="real"?`    float pool = mix( 1.0 - smoothstep( ${l[t]} * uTownWet.z - 0.05, ${l[t]} * uTownWet.z + 0.001, low_ ), 0.6 * ${l[t]}, far_ ) * step( 0.001, uTownWet.z );
    float shine = ( 0.02 + 0.98 * pow( 1.0 - up_, 5.0 ) ) * max( 0.55 * uTownWet.y, pool );
    outgoingLight = mix( outgoingLight, sky_ * mix( mix( 1.0, 0.85, up_ ), 0.28, stops ), shine );`:`    float pool = smoothstep( wetE, -wetE, low_ - ${l[t]} * uTownWet.z ) * step( 0.001, uTownWet.z ) * ( 1.0 - far_ );
    outgoingLight = mix( outgoingLight, sky_ * mix( 0.95, 0.4, step( 0.5, stops ) ), 0.45 * pool );`}
  }
  #include <opaque_fragment>`;function g(t,...e){let a=t;for(const[o,n]of e){if(!a.includes(o))throw new Error(`wet town shader: ${o} not found`);a=a.replace(o,n)}return a}function F(t,e,a,o){t.onBeforeCompile=n=>{n.uniforms.uTownWet=a,n.vertexShader=g(n.vertexShader,["#include <common>",`#include <common>
varying vec3 vWetAt;
varying float vWetUp;${o?`
attribute vec4 street;
varying vec4 vStreet;
varying vec3 vWetEye;`:""}`],["#include <project_vertex>",`#include <project_vertex>
  vec3 wetX = instanceMatrix[ 0 ].xyz;
  vec3 wetZ = instanceMatrix[ 2 ].xyz;
  float wideZ = length( wetZ );
  vWetAt = vec3( ( instanceMatrix * vec4( transformed, 1.0 ) ).xz, position.z * wideZ );
  vWetUp = normalize( mat3( instanceMatrix ) * ( normal / vec3( dot( wetX, wetX ), dot( instanceMatrix[ 1 ].xyz, instanceMatrix[ 1 ].xyz ), wideZ * wideZ ) ) ).y;${o?`
  vStreet = street;
  mat3 wetTurn = mat3( modelViewMatrix );
  vWetEye = vec3( dot( mvPosition.xyz, wetTurn * normalize( wetX ) ), dot( mvPosition.xyz, wetTurn[ 1 ] ), dot( mvPosition.xyz, wetTurn * ( wetZ / wideZ ) ) );`:""}`]),n.fragmentShader=g(n.fragmentShader,["#include <common>",`#include <common>
varying vec3 vWetAt;
varying float vWetUp;${o?`
varying vec4 vStreet;
varying vec3 vWetEye;`:""}${d(e)}`],["#include <color_fragment>",`#include <color_fragment>
  float wetPx = max( length( dFdx( vWetAt.xy ) ), length( dFdy( vWetAt.xy ) ) );
  float wetH = 1.0;
  float wetE = 0.01;
  if ( uTownWet.x + uTownWet.y + uTownWet.z > 0.0 ) {
    wetH = wetHeight( vWetAt.xy, wetPx );
    wetE = clamp( fwidth( wetH ), 0.002, 0.3 );
    diffuseColor.rgb *= mix( 1.0, ${S}, ${y(e)} * step( 0.001, uTownWet.x ) * smoothstep( 0.6, 0.8, vWetUp ) );
  }`],...o?[["#include <opaque_fragment>",T(e)]]:[])},t.customProgramCacheKey=()=>`wet-town|${e}|${o?"paint":"built"}`,t.needsUpdate=!0}const f={film:.22,puddle:.74,grassKeeps:.72,roofKeeps:.8,goneM:[400,950]},r=t=>t.toFixed(3),h={value:new M},U=`${d("real")}
float cityWetSeen( float farM ) { return 1.0 - smoothstep( ${r(f.goneM[0])}, ${r(f.goneM[1])}, farM ); }
float cityDamp( float wetH ) { return ${y("real")} * smoothstep( 0.0, 0.05, uTownWet.x ); }
float cityShine( float wetH, float px ) {
  float pool = ( 1.0 - smoothstep( ${r(l.real)} * uTownWet.z - 0.12, ${r(l.real)} * uTownWet.z + 0.001, wetH ) ) * smoothstep( 0.0, 0.05, uTownWet.z );
  return max( ${r(f.film)} * uTownWet.y, ${r(f.puddle)} * mix( pool, ${r(.6*l.real)} * uTownWet.z, smoothstep( 0.8, 2.4, px ) ) );
}`,E=`uniform vec3 uTownWet;
uniform vec3 uTownUp;`,z=`
  if ( uTownWet.x > 0.0 ) diffuseColor.rgb *= mix( 1.0, ${r(f.roofKeeps)}, uTownWet.x * smoothstep( 0.35, 0.7, dot( normalize( vNormal ), mat3( viewMatrix ) * uTownUp ) ) * ( 1.0 - smoothstep( ${r(f.goneM[0])}, ${r(f.goneM[1])}, length( vViewPosition ) ) ) );`,$={uTownWet:h,uTownUp:h},P=(t="planet.earth.far.lights")=>({uCityNight:{value:0},uStreetLamp:{value:new v(p(t))}}),I=t=>{const e=Math.min(1,Math.max(0,(.06-t)/.14));return e*e*(3-2*e)},u={fromM:150,toM:1600,times:5.5},A=t=>{const e=Math.min(1,Math.max(0,(t-u.fromM)/(u.toM-u.fromM)));return 1+(u.times-1)*e*e*(3-2*e)},s={share:.34,bright:.9,lampsM:30,poolM:9,street:.34},m=t=>t.toFixed(3),C=()=>({uWarm:{value:new v(p("planet.earth.far.lights"))},uCool:{value:new v(p("street.lamp"))}}),q=`
flat varying vec2 vHouse;`,D=`
  vHouse = vec2( floor( fract( sin( dot( floor( instanceMatrix[ 3 ].xyz * 2.0 ), vec3( 12.9898, 78.233, 37.719 ) ) ) * 4375.5453 ) * 997.0 ), normal.x > 0.5 ? 1.0 : normal.x < -0.5 ? 2.0 : normal.z > 0.5 ? 3.0 : 4.0 );`,V=`
uniform float uCityNight;
uniform vec3 uWarm, uCool;
flat varying vec2 vHouse;
float windowOf( vec3 c ) { c = fract( c * vec3( 0.1031, 0.1030, 0.0973 ) ); c += dot( c, c.yzx + 33.33 ); return fract( ( c.x + c.y ) * c.z ); }`,_=`
#ifdef USE_COLOR
  { vec3 off = vColor.rgb - uCool; if ( uCityNight > 0.0 && dot( off, off ) < 1e-5 ) totalEmissiveRadiance += uCool * 0.85 * uCityNight; }
#endif`;function Z(t,e,a=$){const o={...x(e),...a};return w(t,{key:"city-lamp-paint",paint:n=>{Object.assign(n.uniforms,o),n.fragmentShader=i(i(i(n.fragmentShader,"#include <common>",`uniform float uCityNight;
uniform vec3 uCool;
${E}`),"#include <color_fragment>",z),"#include <emissivemap_fragment>",_)}})}const j=`
  if ( uCityNight > 0.0 && band > 0.0 ) {
    float px = max( fwidth( vWall.x ), 1e-4 );
    float at = ( vWall.x - 0.5 ) / bayM;
    float one = windowOf( vec3( floor( at ), floor( vWall.z / vWall.w ) + 7.0, vHouse.x + 211.0 * vHouse.y ) );
    // some houses are awake, some asleep
    float share = ${m(s.share)} * ( 0.35 + 1.3 * windowOf( vec3( vHouse.x, 3.0, 5.0 ) ) );
    float lit = mix( step( 1.0 - share, one ) * ( 0.45 + 0.55 * fract( one * 91.7 ) ), 0.62 * share, smoothstep( 0.35, 0.8, px / bayM ) );
    totalEmissiveRadiance += mix( uWarm, uCool, fract( one * 37.3 ) ) * room * lit * band * ${m(s.bright)} * uCityNight;
  }
${_}`,H=`
/** Metres along the street and across it from its middle, how wide it is, and 1 for a street; 0: a piece of a square. */
varying vec4 vStreet;`,b=`
  {
    float wM = length( instanceMatrix[ 0 ].xyz ), lM = length( instanceMatrix[ 2 ].xyz );
    float across = min( wM, lM ), along = max( wM, lM );
    vStreet = vec4( lM > wM ? vec2( position.z * lM, position.x * wM ) : vec2( position.x * wM, position.z * lM ), across, across < 32.0 && along > 2.0 * across && along > 45.0 ? 1.0 : 0.0 );
  }`,L=`
  if ( uCityNight > 0.0 ) {
    float n = floor( vStreet.x / ${m(s.lampsM)} + 0.5 );
    vec2 off = vec2( vStreet.x - n * ${m(s.lampsM)}, vStreet.y - ( mod( n, 2.0 ) < 0.5 ? 0.42 : -0.42 ) * min( vStreet.z, 24.0 ) );
    float pool = mix( 0.03, exp( - dot( off, off ) / ${m(s.poolM*s.poolM)} ), step( 0.5, vStreet.w ) );
    totalEmissiveRadiance += uStreetLamp * ( 0.3 + 0.9 * min( diffuseColor.rgb, vec3( 0.35 ) ) ) * ( 0.14 + pool ) * ${m(s.street)} * uCityNight;
  }`,i=(t,e,a)=>{if(!t.includes(e))throw new Error(`city: chunk ${e} not found`);return t.replace(e,`${e}
${a}`)},x=t=>({...t,...C()});function k(t,e){const a=x(e);return w(t,{key:"city-post",paint:o=>{Object.assign(o.uniforms,a),o.vertexShader=i(i(o.vertexShader,"#include <common>",`attribute float lamp;
varying float vLamp;`),"#include <begin_vertex>","vLamp = lamp;"),o.fragmentShader=i(i(o.fragmentShader,"#include <common>",`uniform float uCityNight;
uniform vec3 uStreetLamp;
varying float vLamp;`),"#include <emissivemap_fragment>","  totalEmissiveRadiance += 1.6 * uStreetLamp * step( 0.5, vLamp ) * uCityNight;")}})}function B(t,e,a,o){const n=x(e);return w(t,{key:a?"city-street-ground":"city-street",gloss:o,paint:c=>{Object.assign(c.uniforms,n),c.vertexShader=i(i(c.vertexShader,"#include <common>",H),"#include <begin_vertex>",b),c.fragmentShader=i(i(c.fragmentShader,"#include <common>",`uniform float uCityNight;
uniform vec3 uStreetLamp;
varying vec4 vStreet;`),"#include <emissivemap_fragment>",L),a?.(c)}})}export{S as D,q as H,s as N,U as W,i as a,f as b,$ as c,V as d,E as e,z as f,P as g,D as h,j as i,h as j,B as k,I as l,k as m,x as n,F as o,A as s,Z as w};
