function u(o,c){const n=o.clone(),[t,a]=[o.onBeforeCompile,o.customProgramCacheKey];return n.customProgramCacheKey=()=>`${a.call(o)}|door`,n.onBeforeCompile=(r,l)=>{t.call(o,r,l),r.uniforms.uDoor=c;const e="#include <clipping_planes_fragment>";if(!r.fragmentShader.includes(e))throw new Error(`screen door: chunk ${e} not found`);r.fragmentShader=r.fragmentShader.replace("#include <common>",`#include <common>
uniform float uDoor;`).replace(e,`${e}
  float doorAt = fract( 52.9829189 * fract( dot( floor( gl_FragCoord.xy ), vec2( 0.06711056, 0.00583715 ) ) ) );
  if ( uDoor >= 0.0 ? doorAt >= uDoor : doorAt < -uDoor ) discard;`)},n}export{u as t};
