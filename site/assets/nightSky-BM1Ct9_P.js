import{H as i,y as n}from"./three.module-DUBrTe6N.js";const l=()=>[new i(14413567,3813408,.6),new n(16777215,.15)],r={cloud:.06,sea:.0046,starlight:.2,sheen:[46,.045],through:.45,air:{high:4.9,thick:.3,light:.3}},c={white:.86,thick:.94,shade:.4,high:.0035,relief:2.2},u=.12,f=.45,t=s=>Number.isInteger(s)?s.toFixed(1):String(s);function d(s,o){const a=(1-s.dot(o))/2;return Math.max(0,a)**2.2}const p=`
float darkOf( float sunHigh ) { return smoothstep( ${t(.03)}, ${t(.2)}, -sunHigh ); }`,m=`
float airglow( float past, float high, float thick, float ground ) {
  float inside = smoothstep( high + thick, high - 0.4 * thick, past );
  // the way through a thin shell, longer the flatter it is met, no longer than its bend lets it be
  float flatness = sqrt( max( 0.0, 1.0 - ( past * past ) / ( high * high ) ) + 2.0 * thick / high );
  float seen = sqrt( 2.0 * thick / high ) / flatness;
  // a line, with the dark under it: what is spread over the ball is too faint for an eye used to the towns
  return inside * seen * seen * seen * ( 1.0 - 0.8 * ground );
}`,e={of:5,by:.05,each:.004,layers:7,long:1.3},g=`
float lump( vec3 p ) {
  vec3 i = floor( p ), u = p - i;
  u = u * u * ( 3.0 - 2.0 * u );
  uvec3 q = uvec3( ivec3( i ) + 8192 );
  vec4 a, b;
  for ( int k = 0; k < 8; k ++ ) {
    uvec3 c = q + uvec3( k & 1, ( k >> 1 ) & 1, k >> 2 );
    uint h = c.x * 1597334677u ^ c.y * 3812015801u ^ c.z * 2798796415u;
    h = ( h ^ ( h >> 15u ) ) * 2246822519u;
    float v = float( ( h ^ ( h >> 13u ) ) & 65535u ) / 65535.0;
    if ( k < 4 ) a[ k ] = v; else b[ k - 4 ] = v;
  }
  vec4 m = mix( a, b, u.z );
  return mix( mix( m.x, m.y, u.x ), mix( m.z, m.w, u.x ), u.y );
}
float cloudsOver( vec3 d, float px, float turn ) {
  float c = cos( turn ), s = sin( turn );
  vec3 p = vec3( c * d.x - s * d.z, d.y, s * d.x + c * d.z );
  // drawn out along the winds, and rolled up a little
  vec3 bend = vec3( lump( p * ${t(e.of)} + 3.1 ), lump( p * ${t(e.of)} + 17.7 ), lump( p * ${t(e.of)} + 41.3 ) ) - 0.5;
  vec3 q = p * vec3( 1.0, ${t(e.long)}, 1.0 ) + ${t(e.by)} * bend;
  float n = 0.0, size = 4.5, part = 0.36;
  for ( int k = 0; k < ${e.layers}; k ++ ) {
    float see = 1.0 - smoothstep( 0.25, 0.8, px * size );
    n += part * ( see > 0.0 ? mix( 0.5, lump( q * size + float( k ) * 7.3 ), see ) : 0.5 );
    q += ${t(e.each)} * bend.zxy;
    size *= 2.35;
    part *= 0.66;
  }
  n /= 1.0011;
  // wet round the middle and in the west winds, clear in between
  float lat = abs( d.y );
  float wet = 0.05 * cos( 9.0 * lat ) + 0.03 * smoothstep( 0.55, 0.85, lat );
  return smoothstep( 0.465, 0.71, n + wet );
}`;export{m as A,p as D,u as L,r as N,g as a,c as b,f as c,d as m,l as s};
