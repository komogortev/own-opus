import{V as l,M as n,j as m}from"./three.module-DUBrTe6N.js";import{p}from"./palette-e-tnFoMu.js";const e=5,r=()=>({value:Array.from({length:e},()=>new l)}),i={lampFloor:r(),lampCeil:r(),lampDoor:{value:new l(2.79,4.745,5)},lampDoorR:{value:3},lampOn:{value:0},lampSeen:{value:1},lampUp:{value:new l(1,1,1)},lampFromView:{value:new n},lampPower:{value:new l(2.6,.8,0)},lampGlow:{value:0},lampFire:{value:new l},lampFireFrom:{value:new l(0,0,-1)},lampSelf:{value:0},lampSelfLight:{value:new m(p("hud.path"))},lampLight:{value:new m(p("lit.lamp"))},lampRim:{value:new m(p("yacht.strip"))}};function s(o,a){i.lampFromView.value.multiplyMatrices(o.matrixWorldInverse,a.matrixWorld).invert()}const t=`
uniform vec3 lampFloor[ ${e} ];
uniform vec3 lampCeil[ ${e} ];
uniform float lampOn;
uniform vec3 lampLight;
uniform float lampSelf;
uniform vec3 lampSelfLight;
// where a run is at this place along her
vec2 lampRun( vec3 k[ ${e} ], float z ) {
  vec2 at = k[ 0 ].xy;
  for ( int i = 1; i < ${e}; i ++ ) at = mix( at, k[ i ].xy, clamp( ( z - k[ i - 1 ].z ) / ( k[ i ].z - k[ i - 1 ].z ), 0.0, 1.0 ) );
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
${t}
uniform vec3 lampPower;
uniform vec3 lampDoor;
uniform float lampDoorR;
uniform float lampGlow;
uniform vec3 lampRim;
uniform float lampSeen;
uniform vec3 lampFire;
uniform vec3 lampFireFrom;
// one side's run: up is 1 for a strip in the floor, -1 for one in the ceiling
float lampFrom( vec2 at, float z, vec3 p, vec3 n, float up ) {
  vec3 d = vec3( at, z ) - p;
  float r = max( length( d ), 0.12 );
  d /= r;
  // a wall across her is lit by the length of the strip before it (behind her last wall there is none)
  float along = 0.5 * abs( n.z ) * clamp( ( n.z > 0.0 ? lampCeil[ ${e-1} ].z - p.z : p.z - lampCeil[ 0 ].z ) / r, 0.0, 1.0 ) * step( p.y, lampRun( lampCeil, z ).y + 0.1 );
  return ( max( dot( n, d ), 0.0 ) + along ) * ( 0.35 + 0.65 * max( - d.y * up, 0.0 ) ) / r * ( 1.0 - smoothstep( 6.0, 9.0, r ) );
}
vec3 shipLight( vec3 p, vec3 n ) {
  float z = clamp( p.z, lampFloor[ 0 ].z, lampFloor[ ${e-1} ].z );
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
  // the fire is all round her, most of it where she meets the air
  light += lampFire * ( 0.3 + 0.7 * max( dot( n, lampFireFrom ), 0.0 ) );
  return light * lampOn;
}`,v=`
float shipInside( vec3 p ) {
  vec2 y = vec2( lampRun( lampFloor, p.z ).y, lampRun( lampCeil, p.z ).y );
  return step( abs( p.x ), lampDoor.x ) * step( y.x - 0.3, p.y ) * step( p.y, y.y + 0.3 ) * step( lampFloor[ 0 ].z - 0.5, p.z ) * step( p.z, lampFloor[ ${e-1} ].z + 0.5 );
}`;function h(o){o.customProgramCacheKey=()=>"ship-lamps",o.onBeforeCompile=a=>{Object.assign(a.uniforms,i),a.vertexShader=a.vertexShader.replace("#include <common>",`#include <common>
uniform mat4 lampFromView;
varying vec3 vLampAt;`).replace("#include <project_vertex>",`#include <project_vertex>
  vLampAt = ( lampFromView * mvPosition ).xyz;`),a.fragmentShader=a.fragmentShader.replace("#include <common>",`#include <common>
uniform float lampSeen;
uniform vec3 lampRim;
uniform vec3 lampUp;
varying vec3 vLampAt;
${t}`).replace("#include <color_fragment>",`#include <color_fragment>
  if ( lampOn * lampSeen > 0.5 ) diffuseColor.rgb = lampStrip( vLampAt, diffuseColor.rgb, diffuseColor.rgb );
  else if ( distance( diffuseColor.rgb, lampRim ) < 0.05 ) diffuseColor.rgb *= lampUp;`)}}export{e as R,i as S,u as a,v as b,s as l,h as p};
