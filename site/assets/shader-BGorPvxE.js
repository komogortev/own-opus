const r={cloud:.06,sea:.0046,starlight:.2,sheen:[46,.045],through:.45,air:{high:4.9,thick:.3,light:.3}},l={white:.86,thick:.94,shade:.4,high:.0035,relief:2.2},f=.12,p=.45,s=o=>Number.isInteger(o)?o.toFixed(1):String(o);function w(o,i){const d=(1-o.dot(i))/2;return Math.max(0,d)**2.2}const m=`
float darkOf( float sunHigh ) { return smoothstep( ${s(.03)}, ${s(.2)}, -sunHigh ); }`,$=`
float airglow( float past, float high, float thick, float ground ) {
  float inside = smoothstep( high + thick, high - 0.4 * thick, past );
  // the way through a thin shell, longer the flatter it is met, no longer than its bend lets it be
  float flatness = sqrt( max( 0.0, 1.0 - ( past * past ) / ( high * high ) ) + 2.0 * thick / high );
  float seen = sqrt( 2.0 * thick / high ) / flatness;
  // a line, with the dark under it: what is spread over the ball is too faint for an eye used to the towns
  return inside * seen * seen * seen * ( 1.0 - 0.8 * ground );
}`,h={of:5,by:.05,each:.004,layers:7,long:1.3},x=`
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
  vec3 bend = vec3( lump( p * ${s(h.of)} + 3.1 ), lump( p * ${s(h.of)} + 17.7 ), lump( p * ${s(h.of)} + 41.3 ) ) - 0.5;
  vec3 q = p * vec3( 1.0, ${s(h.long)}, 1.0 ) + ${s(h.by)} * bend;
  float n = 0.0, size = 4.5, part = 0.36;
  for ( int k = 0; k < ${h.layers}; k ++ ) {
    float see = 1.0 - smoothstep( 0.25, 0.8, px * size );
    n += part * ( see > 0.0 ? mix( 0.5, lump( q * size + float( k ) * 7.3 ), see ) : 0.5 );
    q += ${s(h.each)} * bend.zxy;
    size *= 2.35;
    part *= 0.66;
  }
  n /= 1.0011;
  // wet round the middle and in the west winds, clear in between
  float lat = abs( d.y );
  float wet = 0.05 * cos( 9.0 * lat ) + 0.03 * smoothstep( 0.55, 0.85, lat );
  return smoothstep( 0.465, 0.71, n + wet );
}`,t={day0:{w:21600,h:10800,tile:360,n:6},day1:{w:10800,h:5400,tile:360,n:6},night1:{w:10800,h:5400,tile:360,n:6},heights:{w:5400,h:2700,tile:135,n:8}},u=2e3,b=[u,u+1700],n={gain:2.4,saturation:1,steeper:2,fill:.45,glint:[260,.11],nearGlint:[75,.3],lights:[1.5,-.13,.03]},a=o=>`vec3(${[o.r,o.g,o.b].map(i=>i.toFixed(5)).join(", ")})`,e=o=>Number.isInteger(o)?o.toFixed(1):String(o),v=`
vec2 mapAt( vec3 d ) { return vec2( 0.5 + atan( d.z, d.x ) / 6.283185307, 0.5 + asin( clamp( d.y, -1.0, 1.0 ) ) / 3.141592654 ); }`,c=`
#define TAU 6.283185307
uniform float uMetresPerReal;
uniform highp isampler2D uHeights;
uniform sampler2D uCoarse; // land's height, the sea's depth, real metres
uniform vec3 uHeightsAt;   // the eye's dot, and how far round it the square is whole
${v}
// 1 in the square round the eye, 0 where it ends
float inSquare( vec2 at, vec3 eye, float w ) {
  vec2 d = abs( at - eye.xy );
  d.x = min( d.x, w - d.x );
  return eye.z > 0.0 ? 1.0 - smoothstep( 0.75 * eye.z, eye.z, max( d.x, d.y ) ) : 0.0;
}
float pointAt( ivec2 p ) {
  p.y = clamp( p.y, 0, ${t.heights.h-1} );
  return float( texelFetch( uHeights, ivec2( ( p.x + ${t.heights.w} ) % ${t.heights.tile*t.heights.n}, p.y % ${t.heights.tile*t.heights.n} ), 0 ).r );
}`,k=`
#include <common>
#include <logdepthbuf_pars_vertex>
attribute vec3 ring; // which ring, 0 to 1; its direction
uniform vec3 uUp;
uniform vec3 uEast;
uniform vec3 uNorth;
uniform vec3 uRings;   // from the middle out, rad: a * ( e^( k t ) - 1 ), t 0 to 1: a, k; and k over the number of rings
uniform float uRadius; // m
uniform float uUnits;  // the layer's units a metre
varying vec3 vDir;
varying vec3 vAt;
${c}
void main() {
  float a = uRings.x * ( exp( uRings.y * ring.x ) - 1.0 );
  vec3 d = normalize( uUp * cos( a ) + ( uEast * ring.y + uNorth * ring.z ) * sin( a ) );
  vec2 uv = mapAt( d );
  float h = texture2D( uCoarse, uv ).r;
  vec2 at = uv * vec2( ${e(t.heights.w)}, ${e(t.heights.h)} ) - 0.5;
  // rings wider apart than the map's points would take a peak here and miss one there
  float wide = ( a + uRings.x ) * uRings.z * ${e(t.heights.w)} / TAU;
  float w = inSquare( at, uHeightsAt, ${e(t.heights.w)} ) * ( 1.0 - smoothstep( 1.0, 3.0, wide ) );
  if ( w > 0.0 ) {
    vec2 i = floor( at ), t = at - i;
    ivec2 p = ivec2( i );
    float fine = mix( mix( max( 0.0, pointAt( p ) ), max( 0.0, pointAt( p + ivec2( 1, 0 ) ) ), t.x ), mix( max( 0.0, pointAt( p + ivec2( 0, 1 ) ) ), max( 0.0, pointAt( p + ivec2( 1, 1 ) ) ), t.x ), t.y );
    h = mix( h, fine, w );
  }
  vDir = d;
  vAt = d * ( uRadius + h * uMetresPerReal );
  gl_Position = projectionMatrix * modelViewMatrix * vec4( vAt * uUnits, 1.0 );
  #include <logdepthbuf_vertex>
}`,g=`
float glowOf( float lit, float sunHigh ) {
  float dark = 1.0 - smoothstep( ${e(n.lights[1])}, ${e(n.lights[2])}, sunHigh );
  // the brightest come first
  return lit * lit * smoothstep( 0.02, 0.12, lit ) * smoothstep( 1.0 - lit, 1.6 - lit, 1.6 * dark ) * ${e(n.lights[0])};
}`,y=`
vec3 hash3( vec2 c ) {
  vec3 q = fract( vec3( c.xyx ) * vec3( 0.1031, 0.1030, 0.0973 ) );
  q += dot( q, q.yxz + 33.33 );
  return fract( ( q.xxy + q.yzz ) * q.zyx );
}
// lamps, one at the most to a cell: each a soft dot of its size, or of the pixel's where that is larger, with the same light in all
float lampsOf( vec2 p, vec2 jx, vec2 jy, float thin, float share, float wide ) {
  mat2 J = mat2( jx * vec2( thin, 1.0 ), jy * vec2( thin, 1.0 ) );
  vec2 a = vec2( J[ 0 ].x, J[ 1 ].x ), b = vec2( J[ 0 ].y, J[ 1 ].y );
  float w2 = wide * wide, xx = w2 + 0.25 * dot( a, a ), yy = w2 + 0.25 * dot( b, b ), xy = 0.25 * dot( a, b );
  float det = xx * yy - xy * xy;
  vec2 c0 = floor( p - 0.5 );
  float sum = 0.0;
  for ( int i = 0; i < 4; i ++ ) {
    vec2 c = c0 + vec2( i & 1, i >> 1 );
    vec3 h = hash3( c );
    vec2 d = ( p - c - 0.5 - 0.5 * ( h.xy - 0.5 ) ) * vec2( thin, 1.0 );
    float on = smoothstep( 0.0, 0.15, share - h.z );
    sum += on * ( 0.4 + 1.2 * fract( h.z * 57.0 + h.x ) ) * exp( -0.5 * ( yy * d.x * d.x - 2.0 * xy * d.x * d.y + xx * d.y * d.y ) / det );
  }
  float shareOn = max( 0.02, share - 0.075 );
  // its even mean where the pixel is so wide that the four cells no longer hold it
  return mix( sum * thin / ( TAU * sqrt( det ) * shareOn ), 1.0, smoothstep( 0.10, 0.2, max( xx, yy ) ) );
}
// the main streets: the seams between cells
float streetsOf( vec2 p, vec2 jx, vec2 jy, float thin ) {
  vec2 q = vec2( p.x * thin, p.y );
  vec2 c0 = floor( p );
  float f1 = 9.0, f2 = 9.0, k1 = 0.0, k2 = 0.0;
  for ( int i = 0; i < 9; i ++ ) {
    vec2 c = c0 + vec2( i % 3 - 1, i / 3 - 1 );
    vec3 h = hash3( c + 71.0 );
    vec2 d = ( c + h.xy - p ) * vec2( thin, 1.0 );
    float r = length( d );
    if ( r < f1 ) { f2 = f1; k2 = k1; f1 = r; k1 = h.z; } else if ( r < f2 ) { f2 = r; k2 = h.z; }
  }
  float px = max( length( jx * vec2( thin, 1.0 ) ), length( jy ) );
  float w = 0.04 + px;
  float busy = 2.0 * fract( 7.0 * ( k1 + k2 ) ); // no two streets as bright
  return mix( busy * exp( -( f2 - f1 ) * ( f2 - f1 ) / ( w * w ) ) * 0.3 / w, 1.0, smoothstep( 0.25, 0.6, px ) );
}
float townOf( vec2 p, vec2 jx, vec2 jy, float thin, float lit ) {
  float near = 1.0 - smoothstep( 0.35, 0.8, max( length( jx * vec2( thin, 1.0 ) ), length( jy ) ) );
  if ( near <= 0.0 ) return 1.0;
  // the streets a little bent; the lamps not, or they would be drawn out to strokes
  vec2 q = p + 0.3 * sin( p.yx * 0.7 + 1.3 );
  float share = clamp( 0.06 + 0.5 * lit, 0.0, 0.6 );
  float fine = lampsOf( p * 4.0, jx * 4.0, jy * 4.0, thin, share, 0.11 );
  float mid = lampsOf( p * 1.7 + 17.3, jx * 1.7, jy * 1.7, thin, share, 0.07 );
  float ways = streetsOf( q * 0.45, jx * 0.45, jy * 0.45, thin );
  float lanes = streetsOf( q * 1.7 + 5.1, jx * 1.7, jy * 1.7, thin );
  float grid = smoothstep( 0.15, 0.55, lit );
  return mix( 1.0, 0.6 * ( 0.06 + mix( 0.5, 0.3, grid ) * fine + mix( 0.44, 0.14, grid ) * mid + grid * ( 0.28 * ways + 0.22 * lanes ) ), near );
}`,z=(o,i)=>`
#include <common>
#include <logdepthbuf_pars_fragment>
uniform sampler2D uDay;
uniform sampler2D uDay0;
uniform sampler2D uDay1;
uniform vec3 uDay0At;
uniform vec3 uDay1At;
uniform sampler2D uNight;
uniform sampler2D uNight1;
uniform float uLights;
uniform vec3 uNight1At;
uniform sampler2D uSlopes;
uniform sampler2D uZones;
uniform sampler2D uWarm;
uniform float uLapse;
uniform float uRadius;
uniform float uNear;
uniform vec3 uSun;
uniform vec3 uEye;     // m, from the middle
uniform vec3 uMoon;    // the way to the Moon
uniform vec3 uMoonlit; // how much of a full Moon's light; how much of the clouds shows from here; how far they have gone round, rad
uniform vec2 uWeather; // what the weather over the eye leaves of the Sun's and the sky's light
uniform float uSlopeRows;
uniform float uDoor; // this share of the pixels is drawn, as it comes in (render/screenDoor.ts: the others are what it takes the place of)
varying vec3 vDir;
varying vec3 vAt;
${c}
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
${g}
${y}
${m}
${x}
float over( float x, float soft ) { return smoothstep( -soft, soft, x ); }
vec3 linear( vec3 c ) { return pow( max( c, 0.0 ), vec3( 2.2 ) ); }
float rough( vec2 p ) { vec2 i = floor( p ), u = p - i; u *= u * ( 3.0 - 2.0 * u ); vec4 h = fract( sin( vec4( 0.0, 1.0, 57.0, 58.0 ) + dot( i, vec2( 1.0, 57.0 ) ) ) * 43758.5453 ); return mix( mix( h.x, h.y, u.x ), mix( h.z, h.w, u.x ), u.y ); }
void main() {
  if ( uDoor < 1.0 && fract( 52.9829189 * fract( dot( floor( gl_FragCoord.xy ), vec2( 0.06711056, 0.00583715 ) ) ) ) >= uDoor ) discard;
  #include <logdepthbuf_fragment>
  vec3 d = normalize( vDir );
  vec2 uv = mapAt( d );
  // the maps' own slopes on the screen, worked out: at the date line a difference between two pixels would be the whole map
  vec3 dx = dFdx( d ), dy = dFdy( d );
  float flat2 = max( 1e-9, d.x * d.x + d.z * d.z );
  vec2 gx = vec2( ( d.x * dx.z - d.z * dx.x ) / flat2, 2.0 * dx.y / sqrt( flat2 ) ) / TAU;
  vec2 gy = vec2( ( d.x * dy.z - d.z * dy.x ) / flat2, 2.0 * dy.y / sqrt( flat2 ) ) / TAU;
  float latDeg = -90.0 + 180.0 * ( 1.0 - uv.y );
  // dots of the finest map a pixel covers
  vec2 px = vec2( ${e(t.day0.w)}, ${e(t.day0.h)} );
  float longest = max( length( gx * px ), length( gy * px ) ); // the long way of it: towards the horizon many times the other
  float dots = max( sqrt( abs( gx.x * gy.y - gx.y * gy.x ) * px.x * px.y ), longest / 8.0 );

  // --- the ground's height and lean, and where the sea begins
  vec2 coarse = texture2D( uCoarse, uv ).rg;
  float high = coarse.r, deep = coarse.g;
  vec2 at = uv * vec2( ${e(t.heights.w)}, ${e(t.heights.h)} ) - 0.5;
  float fine = inSquare( at, uHeightsAt, ${e(t.heights.w)} ) * ( 1.0 - smoothstep( 8.0, 20.0, longest ) ); // it is read point by point, so no card evens it out
  // each map is read only where it shows: at the change to the near ground all of them together were the dearest picture
  vec4 whole = vec4( 0.0 );
  vec2 lean = vec2( 0.0 );
  if ( fine < 1.0 ) {
    whole = textureGrad( uDay, uv, gx, gy );
    lean = ( textureGrad( uSlopes, vec2( uv.x, uv.y * uSlopeRows ), gx, gy ).rg * 255.0 - 128.0 ) / 127.0;
  }
  float land = whole.a;
  if ( fine > 0.0 ) {
    ivec2 c = ivec2( floor( at ) );
    vec2 t = at - vec2( c );
    // by columns: v[ x ][ y ]
    mat4 v, kind, up;
    for ( int x = 0; x < 4; x ++ ) for ( int y = 0; y < 4; y ++ ) {
      float m = pointAt( c + ivec2( x - 1, y - 1 ) );
      v[ x ][ y ] = m;
      kind[ x ][ y ] = m > 0.0 ? 1.0 : -1.0;
      up[ x ][ y ] = max( m, 0.0 );
    }
    // the lean, and from high up the coast, by a curve that is smooth in its slope too, or both would show the map's squares
    vec4 wx = vec4( ( 1.0 - t.x ) * ( 1.0 - t.x ) * ( 1.0 - t.x ), 3.0 * t.x * t.x * t.x - 6.0 * t.x * t.x + 4.0, -3.0 * t.x * t.x * t.x + 3.0 * t.x * t.x + 3.0 * t.x + 1.0, t.x * t.x * t.x ) / 6.0;
    vec4 wy = vec4( ( 1.0 - t.y ) * ( 1.0 - t.y ) * ( 1.0 - t.y ), 3.0 * t.y * t.y * t.y - 6.0 * t.y * t.y + 4.0, -3.0 * t.y * t.y * t.y + 3.0 * t.y * t.y + 3.0 * t.y + 1.0, t.y * t.y * t.y ) / 6.0;
    vec4 ux = vec4( -( 1.0 - t.x ) * ( 1.0 - t.x ), 3.0 * t.x * t.x - 4.0 * t.x, -3.0 * t.x * t.x + 2.0 * t.x + 1.0, t.x * t.x ) / 2.0;
    vec4 uy = vec4( -( 1.0 - t.y ) * ( 1.0 - t.y ), 3.0 * t.y * t.y - 4.0 * t.y, -3.0 * t.y * t.y + 2.0 * t.y + 1.0, t.y * t.y ) / 2.0;
    float shore = kind[ 1 ][ 1 ];
    if ( abs( dot( kind * vec4( 1.0 ), vec4( 1.0 ) ) ) < 15.5 ) {
      // low down the near ground's own shore, to the metre; from high up one without its corners, a point of land alone in the sea still there
      // (by the heights beside it, which say how near the shore is)
      mat4 near1;
      for ( int x = 0; x < 4; x ++ ) near1[ x ] = mix( clamp( v[ x ] / 40.0, -0.8, -0.25 ), clamp( v[ x ] / 40.0, 0.5, 1.0 ), step( 0.5, v[ x ] ) );
      float round1 = dot( wy, near1 * wx ) + 0.18;
      vec2 along = vec2( dot( wy, near1 * ux ), dot( uy, near1 * wx ) );
      shore = mix( round1, patchOf( kind, t ), uNear );
      // how much it changes over a pixel, so that the coast is a line without steps
      vec2 ax = gx * vec2( ${e(t.heights.w)}, ${e(t.heights.h)} ), ay = gy * vec2( ${e(t.heights.w)}, ${e(t.heights.h)} );
      ax /= max( 1.0, length( ax ) );
      ay /= max( 1.0, length( ay ) );
      float edge = max( 1e-4, abs( dot( along, ax ) ) + abs( dot( along, ay ) ) );
      land = mix( land, smoothstep( -0.7 * edge, 0.7 * edge, shore ), fine );
    } else land = mix( land, step( 0.0, shore ), fine );
    if ( uNear > 0.0 ) high = mix( high, patchOf( up, t ), fine );
    // the depth evenly between its points is enough
    float depth = -min( 0.0, mix( mix( v[ 1 ][ 1 ], v[ 2 ][ 1 ], t.x ), mix( v[ 1 ][ 2 ], v[ 2 ][ 2 ], t.x ), t.y ) ) * clamp( -shore, 0.0, 1.0 );
    if ( uNear < 1.0 ) {
      // from high up by the smooth curve, and by the depth alone: with the shore in it the shallows broke off at the map's squares, in saw teeth
      mat4 under;
      for ( int x = 0; x < 4; x ++ ) under[ x ] = -min( v[ x ], 0.0 );
      depth = mix( dot( wy, under * wx ), depth, uNear );
    }
    deep = mix( deep, depth, fine );
    float metre = uMetresPerReal * ${e(t.heights.w)} / ( TAU * uRadius ); // of height, to one of the map's points at the equator
    vec2 rise = vec2( dot( wy, up * ux ) / max( 0.02, sqrt( flat2 ) ), -dot( uy, up * wx ) ) * metre;
    lean = mix( lean, -rise / sqrt( 1.0 + dot( rise, rise ) ), fine );
  }

  // --- the land's colour: NASA's from high up, the climate's low down
  vec3 paint = vec3( 0.0 );
  if ( uNear < 1.0 && land > 0.0 ) {
    vec3 c = vec3( 0.0 );
    vec2 p0 = uv * px, p1 = uv * vec2( ${e(t.day1.w)}, ${e(t.day1.h)} );
    float w0 = inSquare( p0, uDay0At, ${e(t.day0.w)} ) * ( 1.0 - smoothstep( 1.2, 2.2, dots ) );
    float w1 = inSquare( p1, uDay1At, ${e(t.day1.w)} ) * ( 1.0 - smoothstep( 3.0, 5.0, dots ) );
    if ( w0 < 1.0 ) {
      if ( w1 < 1.0 ) {
        if ( fine >= 1.0 ) whole = textureGrad( uDay, uv, gx, gy );
        c = whole.rgb / max( whole.a, 0.02 );
      }
      if ( w1 > 0.0 ) c = mix( c, textureGrad( uDay1, p1 / ${e(t.day1.tile*t.day1.n)}, gx * ${e(t.day1.w/(t.day1.tile*t.day1.n))}, gy * ${e(t.day1.h/(t.day1.tile*t.day1.n))} ).rgb, w1 );
    }
    if ( w0 > 0.0 ) c = mix( c, textureGrad( uDay0, p0 / ${e(t.day0.tile*t.day0.n)}, gx * ${e(t.day0.w/(t.day0.tile*t.day0.n))}, gy * ${e(t.day0.h/(t.day0.tile*t.day0.n))} ).rgb, w0 );
    // lakes are all but black there: they take the sea's colour
    float lake = 1.0 - smoothstep( 0.03, 0.07, max( c.r, 0.6 * c.g ) );
    c = linear( c );
    float grey = dot( c, vec3( 0.2126, 0.7152, 0.0722 ) );
    // what is bright already (snow, salt) is not made brighter than white
    paint = max( mix( vec3( grey ), c, ${e(n.saturation)} ), 0.0 ) * mix( ${e(n.gain)}, 1.15, smoothstep( 0.2, 0.75, grey ) );
    paint = mix( paint, ${a(o.farDeep)}, lake );
  }
  if ( uNear > 0.0 && land > 0.0 ) {
    float t = texture2D( uWarm, uv ).r - uLapse * high;
    vec3 stone = mix( ${a(o.tundra)}, ${a(o.alpine)}, over( high - ${e(i.alpineM)}, ${e(i.softM)} ) );
    vec3 c = mix( texture2D( uZones, uv ).rgb, stone, over( ${e(i.treesC)} - t, ${e(i.softC)} ) );
    c = mix( c, ${a(o.ice)}, over( -t, ${e(i.softC)} ) );
    if ( latDeg < -${e(i.ice[0])} || latDeg > ${e(i.ice[1])} ) c = ${a(o.ice)};
    paint = mix( paint, c, uNear );
  }

  // --- the sea's
  vec3 water = vec3( 0.0 );
  float frozen = 0.0;
  if ( land < 1.0 ) {
    float painted = 1.0 - exp( -max( deep, 0.0 ) * uMetresPerReal / ${e(i.seaDeepM)} );
    float share = 1.0 - pow( painted, ${e(1/i.shelfCurve)} );
    vec3 bands = share < ${e(i.bands[0])} ? ${a(o.sea[0])} : share < ${e(i.bands[1])} ? ${a(o.sea[1])} : ${a(o.sea[2])};
    water = mix( ${a(o.farDeep)}, ${a(o.farShelf)}, 0.5 * exp( -deep / 40.0 ) + 0.3 * exp( -deep / 600.0 ) );
    water = mix( water, bands, uNear );
    if ( abs( latDeg ) > ${e(i.ice[2]-3)} ) {
      float edgeOfIce = abs( latDeg ) - ${e(i.ice[2])} + mix( 2.6 * ( rough( uv * vec2( 90.0, 260.0 ) ) - 0.5 ) + 1.2 * ( rough( uv * vec2( 330.0, 900.0 ) ) - 0.5 ), 0.0, uNear );
      frozen = smoothstep( -0.08, 0.08, edgeOfIce );
      water = mix( water, ${a(o.ice)} * mix( 0.85, 1.0, uNear ), frozen );
    }
  }

  // --- the light: as SurfaceLayer's Sun and sky, by the hour of each place
  vec3 east = normalize( vec3( -d.z, 0.0, d.x ) + vec3( 1e-9, 0.0, 0.0 ) );
  vec3 north = cross( east, d );
  north = north.y > 0.0 ? -north : north;
  lean *= land * mix( ${e(n.steeper)}, 1.0, uNear );
  vec3 n = normalize( d + east * lean.x + north * lean.y );
  float sunHigh = dot( d, uSun );
  float day = clamp( ( sunHigh + 0.05 ) / 0.15, 0.0, 1.0 );
  vec3 sunny = mix( mix( ${a(o.low)}, vec3( 1.0 ), smoothstep( 0.0, 0.28, sunHigh ) ), vec3( 1.0 ), uNear );
  // the near ground's sky lights it all night: by night that comes late on the way down, as on the houses (world/farCities.ts), or the land would turn green while the towns go out
  float low = mix( ${e(f)} * uNear * uNear * uNear, uNear, smoothstep( -0.16, 0.12, sunHigh ) );
  float sky = mix( ${e(n.fill)} * smoothstep( -0.16, 0.12, sunHigh ), 1.0, low );
  vec3 fill = mix( ${a(o.below)}, ${a(o.above)}, 0.5 + 0.5 * dot( n, d ) ) + ${e(o.even)};
  vec3 light = sunny * ${e(i.sun)} * mix( 1.0, uWeather.x, uNear ) * day * max( 0.0, dot( n, uSun ) ) + fill * sky * mix( 1.0, uWeather.y, uNear ) + 0.012;
  vec3 col = mix( water, paint, land ) * light * RECIPROCAL_PI;
  // the Sun in the water, broad with the waves
  vec3 eye = normalize( uEye - vAt );
  float glint = pow( max( 0.0, dot( d, normalize( eye + uSun ) ) ), mix( ${e(n.glint[0])}, ${e(n.nearGlint[0])}, uNear ) );
  col += ( 1.0 - land ) * ( 1.0 - frozen ) * day * sunny * glint * mix( ${e(n.glint[1])}, ${e(n.nearGlint[1])}, uNear );
  // --- the night's own light: the Moon, or the stars alone, on clouds and sea
  float dark = darkOf( sunHigh ) * uMoonlit.y, cloud = 0.0, sunlit = uMoonlit.y * ( 1.0 - uNear ) * day;
  if ( dark > 0.0 || sunlit > 0.0 ) cloud = cloudsOver( d, sqrt( length( dx ) * length( dy ) ), uMoonlit.z );
  // --- by day the same clouds in the Sun: white on top, blue-grey where they are thin or he is low, and a shade beside each
  if ( sunlit > 0.0 ) {
    float px = sqrt( length( dx ) * length( dy ) );
    vec3 toSun = normalize( uSun - sunHigh * d + vec3( 1e-6 ) );
    float shade = cloudsOver( normalize( d + ${e(l.high)} * toSun * min( 4.0, 1.0 / max( 0.15, sunHigh ) ) ), max( px, 0.002 ), uMoonlit.z );
    float ahead = cloudsOver( normalize( d + 0.006 * toSun ), max( px, 0.003 ), uMoonlit.z );
    // its own side: what rises toward the Sun is lit, what falls away from it is in its own shade
    float side = clamp( 1.0 + ${e(l.relief)} * ( cloud - ahead ), 0.55, 1.25 );
    vec3 white = ( sunny * ( 0.12 + 0.88 * pow( max( 0.0, sunHigh ), 0.8 ) ) * side + ${a(o.above)} * 0.1 ) * ${e(l.white)};
    col *= 1.0 - ${e(l.shade)} * shade * sunlit * ( 1.0 - cloud );
    col = mix( col, white, sunlit * ${e(l.thick)} * smoothstep( 0.02, 0.75, cloud ) );
  }
  if ( dark > 0.0 ) {
    float moonHigh = dot( d, uMoon );
    float moon = uMoonlit.x * smoothstep( -0.03, 0.3, moonHigh );
    float shine = ${e(r.starlight)} + moon * ( 0.35 + 0.65 * max( 0.0, moonHigh ) );
    // thick cloud is the lighter, thin cloud lets the ground through
    vec3 own = ${a(o.moonlight)} * ( ${e(r.cloud)} * cloud * ( 0.45 + 0.55 * cloud ) * shine );
    vec3 under = ${a(o.moonlight)} * ${e(r.sea)} * shine * mix( vec3( 0.55, 0.85, 1.5 ), vec3( 1.3 ), land );
    float sheen = pow( max( 0.0, dot( d, normalize( eye + uMoon ) ) ), ${e(r.sheen[0])} );
    under += ( 1.0 - land ) * ( 1.0 - frozen ) * ${a(o.moonlight)} * ${e(r.sheen[1])} * sheen * moon;
    col += dark * mix( under, own, cloud );
  }
  // --- the cities at night: lit through dusk, the brightest first; low down the near ground's own lamps are all there is
  if ( sunHigh < ${e(n.lights[2])} && uNear < 1.0 ) {
    float lit = textureGrad( uNight, uv, gx, gy ).r;
    vec2 p1 = uv * vec2( ${e(t.night1.w)}, ${e(t.night1.h)} );
    float w1 = inSquare( p1, uNight1At, ${e(t.night1.w)} ) * ( 1.0 - smoothstep( 3.0, 5.0, dots ) );
    if ( w1 > 0.0 ) lit = mix( lit, textureGrad( uNight1, p1 / ${e(t.night1.tile*t.night1.n)}, gx * ${e(t.night1.w/(t.night1.tile*t.night1.n))}, gy * ${e(t.night1.h/(t.night1.tile*t.night1.n))} ).r, w1 );
    vec2 dots1 = vec2( ${e(t.night1.w)}, ${e(t.night1.h)} );
    float glow = glowOf( lit, sunHigh ) * uLights * ( 1.0 - low );
    glow *= 1.0 - ${e(1-r.through)} * cloud * dark;
    if ( glow > 0.0 ) glow *= townOf( p1, gx * dots1, gy * dots1, sqrt( flat2 ), lit );
    col += mix( ${a(o.lights)}, vec3( 1.0 ), 0.5 * lit * lit ) * glow;
  }
  gl_FragColor = vec4( col, 1.0 );
  #include <colorspace_fragment>
}`;export{$ as A,m as D,g as G,p as L,t as M,b as N,u as O,k as V,r as a,v as b,f as c,z as f,w as m};
