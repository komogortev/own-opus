import{aU as r}from"./generatePlanet-BObXXpZG.js";import{S as d,M as o,P as c,C as f}from"./earthPhoto-B4AS7Hfp.js";import{L as x}from"./lowSun-Bfto5dqX.js";import{D as m,a as g,L as v,b as h,N as s}from"./nightSky-BM1Ct9_P.js";const l=2e3,k=[l,l+1700],n={steeper:2,fill:.45,glint:[260,.11],nearGlint:[75,.3],lights:[1.5,-.13,.03]},i=t=>`vec3(${[t.r,t.g,t.b].map(a=>a.toFixed(5)).join(", ")})`,e=t=>Number.isInteger(t)?t.toFixed(1):String(t),u=`
#define TAU 6.283185307
uniform float uMetresPerReal;
uniform sampler2D uCoarse; // land's height, the sea's depth, real metres
${d}`,O=`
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
${u}
void main() {
  float a = uRings.x * ( exp( uRings.y * ring.x ) - 1.0 );
  vec3 d = normalize( uUp * cos( a ) + ( uEast * ring.y + uNorth * ring.z ) * sin( a ) );
  vec2 uv = mapAt( d );
  float h = texture2D( uCoarse, uv ).r;
  vec2 at = uv * vec2( ${e(o.heights.w)}, ${e(o.heights.h)} ) - 0.5;
  // rings wider apart than the map's points would take a peak here and miss one there
  float wide = ( a + uRings.x ) * uRings.z * ${e(o.heights.w)} / TAU;
  float w = inSquare( at, uHeightsAt, ${e(o.heights.w)} ) * ( 1.0 - smoothstep( 1.0, 3.0, wide ) );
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
}`,y=`
float glowOf( float lit, float sunHigh ) {
  float dark = 1.0 - smoothstep( ${e(n.lights[1])}, ${e(n.lights[2])}, sunHigh );
  // the brightest come first
  return lit * lit * smoothstep( 0.02, 0.12, lit ) * smoothstep( 1.0 - lit, 1.6 - lit, 1.6 * dark ) * ${e(n.lights[0])};
}`,p=`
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
}`,z=(t,a)=>`
#include <common>
#include <logdepthbuf_pars_fragment>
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
${u}
${c}
${f}
${x}
${y}
${p}
${m}
${g}
float over( float x, float soft ) { return smoothstep( -soft, soft, x ); }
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
  vec2 px = vec2( ${e(o.day0.w)}, ${e(o.day0.h)} );
  float longest = max( length( gx * px ), length( gy * px ) ); // the long way of it: towards the horizon many times the other
  float dots = max( sqrt( abs( gx.x * gy.y - gx.y * gy.x ) * px.x * px.y ), longest / 8.0 );

  // how much of the near ground's own colour and shore: only near him, whatever his height (render/earthPhoto.ts)
  float own = uNear > 0.0 ? uNear * ( 1.0 - photoShareAt( distance( uEye, vAt ) ) ) : 0.0;

  // --- the ground's height and lean, and where the sea begins
  vec2 coarse = texture2D( uCoarse, uv ).rg;
  float high = coarse.r, deep = coarse.g;
  vec2 at = uv * vec2( ${e(o.heights.w)}, ${e(o.heights.h)} ) - 0.5;
  float fine = inSquare( at, uHeightsAt, ${e(o.heights.w)} ) * ( 1.0 - smoothstep( 8.0, 20.0, longest ) ); // it is read point by point, so no card evens it out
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
      if ( uNear > 0.0 ) {
        // by a site as it was: its rivers and harbours are no coast of the map
        float free = freeCoast( d );
        shore = mix( mix( round1, coastSmooth( at ), uNear ), patchOf( kind, t ), mix( uNear, own, free ) );
      } else shore = round1;
      // how much it changes over a pixel, so that the coast is a line without steps
      vec2 ax = gx * vec2( ${e(o.heights.w)}, ${e(o.heights.h)} ), ay = gy * vec2( ${e(o.heights.w)}, ${e(o.heights.h)} );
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
    float metre = uMetresPerReal * ${e(o.heights.w)} / ( TAU * uRadius ); // of height, to one of the map's points at the equator
    vec2 rise = vec2( dot( wy, up * ux ) / max( 0.02, sqrt( flat2 ) ), -dot( uy, up * wx ) ) * metre;
    lean = mix( lean, -rise / sqrt( 1.0 + dot( rise, rise ) ), fine );
  }

  // --- the land's colour: NASA's from high up, the climate's low down
  vec3 paint = vec3( 0.0 );
  if ( own < 1.0 && land > 0.0 ) paint = photoAt( uv, gx, gy, dots );
  if ( own > 0.0 && land > 0.0 ) {
    float t = texture2D( uWarm, uv ).r - uLapse * high;
    vec3 stone = mix( ${i(t.tundra)}, ${i(t.alpine)}, over( high - ${e(a.alpineM)}, ${e(a.softM)} ) );
    vec3 c = mix( texture2D( uZones, uv ).rgb, stone, over( ${e(a.treesC)} - t, ${e(a.softC)} ) );
    c = mix( c, ${i(t.ice)}, over( -t, ${e(a.softC)} ) );
    if ( latDeg < -${e(a.ice[0])} || latDeg > ${e(a.ice[1])} ) c = ${i(t.ice)};
    paint = mix( paint, c, own );
  }

  // --- the sea's
  vec3 water = vec3( 0.0 );
  float frozen = 0.0;
  if ( land < 1.0 ) {
    float painted = 1.0 - exp( -max( deep, 0.0 ) * uMetresPerReal / ${e(a.seaDeepM)} );
    float share = 1.0 - pow( painted, ${e(1/a.shelfCurve)} );
    vec3 bands = mix( mix( ${i(t.sea[0])}, ${i(t.sea[1])}, smoothstep( ${e(r(a.bands[0])[0])}, ${e(r(a.bands[0])[1])}, share ) ), ${i(t.sea[2])}, smoothstep( ${e(r(a.bands[1])[0])}, ${e(r(a.bands[1])[1])}, share ) );
    water = mix( ${i(t.farDeep)}, ${i(t.farShelf)}, 0.5 * exp( -deep / 40.0 ) + 0.3 * exp( -deep / 600.0 ) );
    water = mix( water, bands, uNear );
    if ( abs( latDeg ) > ${e(a.ice[2]-3)} ) {
      float edgeOfIce = abs( latDeg ) - ${e(a.ice[2])} + mix( 2.6 * ( rough( uv * vec2( 90.0, 260.0 ) ) - 0.5 ) + 1.2 * ( rough( uv * vec2( 330.0, 900.0 ) ) - 0.5 ), 0.0, uNear );
      frozen = smoothstep( -0.08, 0.08, edgeOfIce );
      water = mix( water, ${i(t.ice)} * mix( 0.85, 1.0, uNear ), frozen );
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
  vec3 sunny = lowSunAt( sunHigh, ${i(t.low)} ); // near by too: the ground that takes over has it
  // the near ground's sky lights it all night: by night that comes late on the way down, as on the houses (world/farCities.ts), or the land would turn green while the towns go out
  float low = mix( ${e(v)} * uNear * uNear * uNear, uNear, smoothstep( -0.16, 0.12, sunHigh ) );
  float sky = mix( ${e(n.fill)} * smoothstep( -0.16, 0.12, sunHigh ), 1.0, low );
  vec3 fill = mix( ${i(t.below)}, ${i(t.above)}, 0.5 + 0.5 * dot( n, d ) ) + ${e(t.even)};
  vec3 light = sunny * ${e(a.sun)} * mix( 1.0, uWeather.x, uNear ) * day * max( 0.0, dot( n, uSun ) ) + fill * sky * mix( 1.0, uWeather.y, uNear ) + 0.012;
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
    float shade = cloudsOver( normalize( d + ${e(h.high)} * toSun * min( 4.0, 1.0 / max( 0.15, sunHigh ) ) ), max( px, 0.002 ), uMoonlit.z );
    float ahead = cloudsOver( normalize( d + 0.006 * toSun ), max( px, 0.003 ), uMoonlit.z );
    // its own side: what rises toward the Sun is lit, what falls away from it is in its own shade
    float side = clamp( 1.0 + ${e(h.relief)} * ( cloud - ahead ), 0.55, 1.25 );
    vec3 white = ( sunny * ( 0.12 + 0.88 * pow( max( 0.0, sunHigh ), 0.8 ) ) * side + ${i(t.above)} * 0.1 ) * ${e(h.white)};
    col *= 1.0 - ${e(h.shade)} * shade * sunlit * ( 1.0 - cloud );
    col = mix( col, white, sunlit * ${e(h.thick)} * smoothstep( 0.02, 0.75, cloud ) );
  }
  if ( dark > 0.0 ) {
    float moonHigh = dot( d, uMoon );
    float moon = uMoonlit.x * smoothstep( -0.03, 0.3, moonHigh );
    float shine = ${e(s.starlight)} + moon * ( 0.35 + 0.65 * max( 0.0, moonHigh ) );
    // thick cloud is the lighter, thin cloud lets the ground through
    vec3 own = ${i(t.moonlight)} * ( ${e(s.cloud)} * cloud * ( 0.45 + 0.55 * cloud ) * shine );
    vec3 under = ${i(t.moonlight)} * ${e(s.sea)} * shine * mix( vec3( 0.55, 0.85, 1.5 ), vec3( 1.3 ), land );
    float sheen = pow( max( 0.0, dot( d, normalize( eye + uMoon ) ) ), ${e(s.sheen[0])} );
    under += ( 1.0 - land ) * ( 1.0 - frozen ) * ${i(t.moonlight)} * ${e(s.sheen[1])} * sheen * moon;
    col += dark * mix( under, own, cloud );
  }
  // --- the cities at night: lit through dusk, the brightest first; low down the near ground's own lamps are all there is
  if ( sunHigh < ${e(n.lights[2])} && uNear < 1.0 ) {
    float lit = textureGrad( uNight, uv, gx, gy ).r;
    vec2 p1 = uv * vec2( ${e(o.night1.w)}, ${e(o.night1.h)} );
    float w1 = inSquare( p1, uNight1At, ${e(o.night1.w)} ) * ( 1.0 - smoothstep( 3.0, 5.0, dots ) );
    if ( w1 > 0.0 ) lit = mix( lit, textureGrad( uNight1, p1 / ${e(o.night1.tile*o.night1.n)}, gx * ${e(o.night1.w/(o.night1.tile*o.night1.n))}, gy * ${e(o.night1.h/(o.night1.tile*o.night1.n))} ).r, w1 );
    vec2 dots1 = vec2( ${e(o.night1.w)}, ${e(o.night1.h)} );
    float glow = glowOf( lit, sunHigh ) * uLights * ( 1.0 - low );
    glow *= 1.0 - ${e(1-s.through)} * cloud * dark;
    if ( glow > 0.0 ) glow *= townOf( p1, gx * dots1, gy * dots1, sqrt( flat2 ), lit );
    col += mix( ${i(t.lights)}, vec3( 1.0 ), 0.5 * lit * lit ) * glow;
  }
  gl_FragColor = vec4( col, 1.0 );
  #include <colorspace_fragment>
}`;export{y as G,k as N,l as O,O as V,z as f};
