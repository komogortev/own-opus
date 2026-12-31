import{V as o,M as n,j as p}from"./three.module-D6bGCKP-.js";import{p as m}from"./palette-D1ltlqD1.js";const a=5,r=()=>({value:Array.from({length:a},()=>new o)}),t={lampFloor:r(),lampCeil:r(),lampDoor:{value:new o(2.79,4.745,5)},lampDoorR:{value:3},lampOn:{value:0},lampSeen:{value:1},lampUp:{value:new o(1,1,1)},lampFromView:{value:new n},lampPower:{value:new o(2.6,.8,0)},lampGlow:{value:0},lampSelf:{value:0},lampSelfLight:{value:new p(m("hud.path"))},lampLight:{value:new p(m("lit.lamp"))},lampRim:{value:new p(m("yacht.strip"))}};function s(l,e){t.lampFromView.value.multiplyMatrices(l.matrixWorldInverse,e.matrixWorld).invert()}const i=`
uniform vec3 lampFloor[ ${a} ];
uniform vec3 lampCeil[ ${a} ];
uniform float lampOn;
uniform vec3 lampLight;
uniform float lampSelf;
uniform vec3 lampSelfLight;
// where a run is at this place along her
vec2 lampRun( vec3 k[ ${a} ], float z ) {
  vec2 at = k[ 0 ].xy;
  for ( int i = 1; i < ${a}; i ++ ) at = mix( at, k[ i ].xy, clamp( ( z - k[ i - 1 ].z ) / ( k[ i ].z - k[ i - 1 ].z ), 0.0, 1.0 ) );
  return at;
}
// a strip as he sees it: a lamp, near white, with the warm rim it is drawn in; own where there is none
vec3 lampStrip( vec3 p, vec3 rim, vec3 own ) {
  vec2 f = lampRun( lampFloor, p.z );
  vec2 c = lampRun( lampCeil, p.z );
  float x = abs( p.y - f.y ) < 0.12 ? abs( abs( p.x ) - f.x ) : 1.0;
  if ( abs( p.y - c.y ) < 0.12 ) x = min( x, 0.5 * abs( abs( p.x ) - c.x ) ); // the walls hide its outer half
  return x < 0.15 ? mix( mix( lampLight * 1.15, lampSelfLight, lampSelf ), mix( rim, lampSelfLight * 0.7, lampSelf ), smoothstep( 0.075, 0.15, x ) ) : own;
}`,u=`
${i}
uniform vec3 lampPower;
uniform vec3 lampDoor;
uniform float lampDoorR;
uniform float lampGlow;
uniform vec3 lampRim;
uniform float lampSeen;
// one side's run: up is 1 for a strip in the floor, -1 for one in the ceiling
float lampFrom( vec2 at, float z, vec3 p, vec3 n, float up ) {
  vec3 d = vec3( at, z ) - p;
  float r = max( length( d ), 0.12 );
  d /= r;
  // a wall across her is lit by the length of the strip before it (behind her last wall there is none)
  float along = 0.5 * abs( n.z ) * clamp( ( n.z > 0.0 ? lampCeil[ ${a-1} ].z - p.z : p.z - lampCeil[ 0 ].z ) / r, 0.0, 1.0 ) * step( p.y, lampRun( lampCeil, z ).y + 0.1 );
  return ( max( dot( n, d ), 0.0 ) + along ) * ( 0.35 + 0.65 * max( - d.y * up, 0.0 ) ) / r * ( 1.0 - smoothstep( 6.0, 9.0, r ) );
}
vec3 shipLight( vec3 p, vec3 n ) {
  float z = clamp( p.z, lampFloor[ 0 ].z, lampFloor[ ${a-1} ].z );
  vec2 f = lampRun( lampFloor, z );
  vec2 c = lampRun( lampCeil, z );
  float e = lampPower.x * ( lampFrom( c, z, p, n, -1.0 ) + lampFrom( vec2( - c.x, c.y ), z, p, n, -1.0 ) )
    + lampPower.y * ( lampFrom( f, z, p, n, 1.0 ) + lampFrom( vec2( - f.x, f.y ), z, p, n, 1.0 ) );
  vec3 light = mix( lampLight, lampSelfLight, lampSelf ) * e;
  if ( lampGlow > 0.0 ) {
    // round the door on each flank, on what faces out; along the strip on her back, on what faces up
    vec3 q = vec3( abs( p.x ), p.yz ) - lampDoor;
    float door = exp( - max( length( q ) - lampDoorR, 0.0 ) / 0.7 ) * smoothstep( 0.2, 0.6, n.x * sign( p.x ) );
    float back = exp( - max( abs( p.x ) - 0.24, 0.0 ) / 0.45 ) * smoothstep( 0.5, 0.8, n.y ) * step( c.y - 0.2, p.y ) * step( p.z, 1.0 );
    light += lampRim * lampGlow * max( door, back );
  }
  return light * lampOn;
}`,v=`
float shipInside( vec3 p ) {
  vec2 y = vec2( lampRun( lampFloor, p.z ).y, lampRun( lampCeil, p.z ).y );
  return step( abs( p.x ), lampDoor.x ) * step( y.x - 0.3, p.y ) * step( p.y, y.y + 0.3 ) * step( lampFloor[ 0 ].z - 0.5, p.z ) * step( p.z, lampFloor[ ${a-1} ].z + 0.5 );
}`;function h(l){l.customProgramCacheKey=()=>"ship-lamps",l.onBeforeCompile=e=>{Object.assign(e.uniforms,t),e.vertexShader=e.vertexShader.replace("#include <common>",`#include <common>
uniform mat4 lampFromView;
varying vec3 vLampAt;`).replace("#include <project_vertex>",`#include <project_vertex>
  vLampAt = ( lampFromView * mvPosition ).xyz;`),e.fragmentShader=e.fragmentShader.replace("#include <common>",`#include <common>
uniform float lampSeen;
uniform vec3 lampRim;
uniform vec3 lampUp;
varying vec3 vLampAt;
${i}`).replace("#include <color_fragment>",`#include <color_fragment>
  if ( lampOn * lampSeen > 0.5 ) diffuseColor.rgb = lampStrip( vLampAt, diffuseColor.rgb, diffuseColor.rgb );
  else if ( distance( diffuseColor.rgb, lampRim ) < 0.05 ) diffuseColor.rgb *= lampUp;`)}}export{a as R,t as S,u as a,v as b,s as l,h as p};
