import{V as v,T as y,m as p,j as x,aA as g,aB as w,ad as M}from"./three.module-DUBrTe6N.js";import{d as A}from"./dataTexture-Ty31qaLn.js";import{p as S}from"./palette-e-tnFoMu.js";const N=2.2,f=t=>Math.min(1,Math.max(0,(t+.05)/.15)),D=.107,k=(t,o)=>o+(1-o)*f(t),h={fromM:150,toM:1100,least:.3},O=t=>{const o=Math.min(1,Math.max(0,(t-h.fromM)/(h.toM-h.fromM)));return 1-(1-h.least)*o*o*(3-2*o)},_=t=>t?.nightFill??(t?.airless?D:1);function P(t,o,u,n){const d=Math.acos(o/(o+Math.max(0,u)))+Math.acos(o/(o+Math.max(0,n)));return f(Math.sin(Math.min(Math.PI/2,Math.asin(Math.max(-1,Math.min(1,t)))+d)))>0}const G=`
float sunShareAt( float high ) { return clamp( ( high + 0.05 ) / 0.15, 0.0, 1.0 ); }
float fillShareAt( float high, float night ) { return mix( night, 1.0, sunShareAt( high ) ); }
float facingSun( float c, float soft ) { return soft > 0.5 ? max( 0.0, c ) : ( c < -0.333333 ? 90.0 : c < 0.333333 ? 170.0 : 255.0 ) / 255.0; }`,e={day0:{w:21600,h:10800,tile:360,n:6},day1:{w:10800,h:5400,tile:360,n:6},night1:{w:10800,h:5400,tile:360,n:6},heights:{w:5400,h:2700,tile:135,n:8}},i={fromM:900,wholeM:2800,upM:[150,500],ragged:.24,cliffM:[5,12]},$=2.4,m=12,b=(t,o,u)=>{const n=Math.min(1,Math.max(0,(u-t)/(o-t)));return n*n*(3-2*n)},q=t=>b(i.upM[0],i.upM[1],t),l=new y,r=A(new Int16Array(1),1,1,w,g);r.internalFormat="R16I";r.minFilter=r.magFilter=M;r.unpackAlignment=2;r.needsUpdate=!0;const c={uPhotoOn:{value:0},uDay:{value:l},uDay0:{value:l},uDay1:{value:l},uDay0At:{value:new v},uDay1At:{value:new v},uHeights:{value:r},uHeightsAt:{value:new v},uEarthSites:{value:Array.from({length:m},()=>new p(0,0,0,2))}};function z(){c.uPhotoOn.value=0,c.uDay.value=c.uDay0.value=c.uDay1.value=l,c.uHeights.value=r}const a=t=>Number.isInteger(t)?t.toFixed(1):String(t),T=t=>`vec3(${[t.r,t.g,t.b].map(o=>o.toFixed(5)).join(", ")})`,s=t=>t.tile*t.n,F=`
vec2 mapAt( vec3 d ) { return vec2( 0.5 + atan( d.z, d.x ) / 6.283185307, 0.5 + asin( clamp( d.y, -1.0, 1.0 ) ) / 3.141592654 ); }`,R=`
uniform highp isampler2D uHeights;
uniform vec3 uHeightsAt;   // the eye's dot, and how far round it the square is whole
${F}
// 1 in the square round the eye, 0 where it ends
float inSquare( vec2 at, vec3 eye, float w ) {
  vec2 d = abs( at - eye.xy );
  d.x = min( d.x, w - d.x );
  return eye.z > 0.0 ? 1.0 - smoothstep( 0.75 * eye.z, eye.z, max( d.x, d.y ) ) : 0.0;
}
float pointAt( ivec2 p ) {
  p.y = clamp( p.y, 0, ${e.heights.h-1} );
  return float( texelFetch( uHeights, ivec2( ( p.x + ${e.heights.w} ) % ${s(e.heights)}, p.y % ${s(e.heights)} ), 0 ).r );
}`,U=`
uniform sampler2D uDay;
uniform sampler2D uDay0;
uniform sampler2D uDay1;
uniform vec3 uDay0At;
uniform vec3 uDay1At;
float photoShareAt( float m ) { return smoothstep( ${a(i.fromM)}, ${a(i.wholeM)}, m ); }
vec3 photoAt( vec2 uv, vec2 gx, vec2 gy, float dots ) {
  vec3 c = vec3( 0.0 );
  vec2 p0 = uv * vec2( ${a(e.day0.w)}, ${a(e.day0.h)} ), p1 = uv * vec2( ${a(e.day1.w)}, ${a(e.day1.h)} );
  float w0 = inSquare( p0, uDay0At, ${a(e.day0.w)} ) * ( 1.0 - smoothstep( 1.2, 2.2, dots ) );
  float w1 = inSquare( p1, uDay1At, ${a(e.day1.w)} ) * ( 1.0 - smoothstep( 3.0, 5.0, dots ) );
  if ( w0 < 1.0 ) {
    if ( w1 < 1.0 ) { vec4 whole = textureGrad( uDay, uv, gx, gy ); c = whole.rgb / max( whole.a, 0.02 ); }
    if ( w1 > 0.0 ) c = mix( c, textureGrad( uDay1, p1 / ${a(s(e.day1))}, gx * ${a(e.day1.w/s(e.day1))}, gy * ${a(e.day1.h/s(e.day1))} ).rgb, w1 );
  }
  if ( w0 > 0.0 ) c = mix( c, textureGrad( uDay0, p0 / ${a(s(e.day0))}, gx * ${a(e.day0.w/s(e.day0))}, gy * ${a(e.day0.h/s(e.day0))} ).rgb, w0 );
  // lakes are all but black there: they take the sea's colour
  float lake = 1.0 - smoothstep( 0.03, 0.07, max( c.r, 0.6 * c.g ) );
  c = pow( max( c, 0.0 ), vec3( 2.2 ) );
  float grey = dot( c, vec3( 0.2126, 0.7152, 0.0722 ) );
  // what is bright already (snow, salt) is not made brighter than white
  return mix( c * mix( ${a($)}, 1.15, smoothstep( 0.2, 0.75, grey ) ), ${T(new x(S("planet.earth.far.deep")))}, lake );
}`,j=`
uniform vec4 uEarthSites[ ${m} ];
// 0 on and round a site, whose shores were made by hand
float freeCoast( vec3 d ) {
  float free = 1.0;
  for ( int i = 0; i < ${m}; i ++ ) free *= 1.0 - smoothstep( uEarthSites[ i ].w, uEarthSites[ i ].w + 0.00006, dot( d, uEarthSites[ i ].xyz ) );
  return free;
}
// as "between" of reliefGround.ts: smooth, keeps to the points, no higher and no lower than those beside it
vec4 joined( vec4 a, vec4 b, vec4 c, vec4 d, float t ) {
  vec4 m = c - b, l = b - a, r = d - c;
  vec4 s0 = mix( vec4( 0.0 ), 2.0 * l * m / ( l + m + vec4( equal( l + m, vec4( 0.0 ) ) ) ), vec4( greaterThan( l * m, vec4( 0.0 ) ) ) );
  vec4 s1 = mix( vec4( 0.0 ), 2.0 * m * r / ( m + r + vec4( equal( m + r, vec4( 0.0 ) ) ) ), vec4( greaterThan( m * r, vec4( 0.0 ) ) ) );
  return b + t * ( s0 + t * ( 3.0 * m - 2.0 * s0 - s1 + t * ( s0 + s1 - 2.0 * m ) ) );
}
float patchOf( mat4 v, vec2 t ) {
  vec4 rows = joined( v[ 0 ], v[ 1 ], v[ 2 ], v[ 3 ], t.x );
  return joined( vec4( rows.x ), vec4( rows.y ), vec4( rows.z ), vec4( rows.w ), t.y ).x;
}
vec4 nearSpline( float t ) { float s = 1.0 - t; return vec4( s * s * s, 3.0 * t * t * t - 6.0 * t * t + 4.0, -3.0 * t * t * t + 3.0 * t * t + 3.0 * t + 1.0, t * t * t ) / 6.0; }
float coastLine( vec2 at ) {
  ivec2 c = ivec2( floor( at ) );
  mat4 kind;
  for ( int x = 0; x < 4; x ++ ) for ( int y = 0; y < 4; y ++ ) kind[ x ][ y ] = pointAt( c + ivec2( x - 1, y - 1 ) ) > 0.0 ? 1.0 : -1.0;
  float all = dot( kind * vec4( 1.0 ), vec4( 1.0 ) );
  return abs( all ) > 15.5 ? sign( all ) * 2.0 : patchOf( kind, at - vec2( c ) );
}
float coastNoise( vec2 p ) { vec2 i = floor( p ), u = p - i; u *= u * ( 3.0 - 2.0 * u ); vec4 h = fract( sin( vec4( 0.0, 1.0, 57.0, 58.0 ) + dot( i, vec2( 1.0, 57.0 ) ) ) * 43758.5453 ); return mix( mix( h.x, h.y, u.x ), mix( h.z, h.w, u.x ), u.y ) - 0.5; }
vec2 coastWander( vec2 at ) {
  // counted anew every 512 points, or the noise is as coarse as a phone's numbers
  vec2 p = mod( at, 512.0 );
  return ${a(i.ragged)} * ( vec2( coastNoise( p * 1.9 ), coastNoise( p * 1.9 + 31.7 ) ) * 1.3 + vec2( coastNoise( p * 5.3 + 11.1 ), coastNoise( p * 5.3 + 47.9 ) ) * 0.7 );
}
float coastSmooth( vec2 at ) {
  at += coastWander( at );
  ivec2 c = ivec2( floor( at ) );
  vec2 t = at - vec2( c );
  mat4 near1;
  for ( int x = 0; x < 4; x ++ ) for ( int y = 0; y < 4; y ++ ) { float m = pointAt( c + ivec2( x - 1, y - 1 ) ); near1[ x ][ y ] = m > 0.0 ? clamp( m / 40.0, 0.5, 1.0 ) : clamp( m / 40.0, -0.8, -0.25 ); }
  return dot( nearSpline( t.y ), near1 * nearSpline( t.x ) ) + 0.18;
}`;export{j as C,G as D,c as E,e as M,U as P,R as S,i as a,N as b,z as c,m as d,F as e,O as f,P as g,k as h,_ as n,q as p,f as s};
