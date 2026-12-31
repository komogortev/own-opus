const __vite__mapDeps=(i,m=__vite__mapDeps,d=(m.f||(m.f=["assets/farCities-CBAJ4JkD.js","assets/shader-BGorPvxE.js","assets/three.module-D6bGCKP-.js","assets/palette-D1ltlqD1.js","assets/daylight-CFByRD1W.js","assets/buildCity-BssakBfB.js","assets/surfaces-Cnz_LIWl.js","assets/nightLights-nUSUj3Jk.js","assets/BufferGeometryUtils-w9o5hMc1.js","assets/stand-sUxurf-w.js","assets/generatePlanet-EfaGsYau.js","assets/random-DpEzjwWT.js","assets/cape-BfKB36Rl.js","assets/index-ASe2b0AO.js","assets/preload-helper-Iy1IJ4W_.js","assets/groundWait-D98mWmUG.js","assets/screenDoor-C93YoQoa.js","assets/skyLights-DcBMYs-f.js","assets/doors-BgQ5ugCw.js","assets/universes-0NYEI4dD.js","assets/worldDate-BUDPdjxC.js","assets/cityLayout-C28Pybdf.js","assets/parisPlan-BLX3rZft.js","assets/openHouses-5-108apM.js","assets/newYorkGrid-SdwX1_i8.js","assets/passages-OOIhqpAm.js","assets/inSteps-CQUzsvw1.js","assets/gizaFar-DE4Qm1P-.js","assets/pyramids-DA3LeAQu.js","assets/farEarth-6hrZgIWf.js","assets/farEarth-CsUyT8HJ.js","assets/dataTexture-B_jWajSv.js","assets/site-C6Ld6gcb.js","assets/generateSettlement-DtD5jioQ.js","assets/stationShape-BltogEum.js","assets/airShells-CH1wFpg-.js","assets/weather-BFgxzL56.js","assets/index-MDnBqnGL.js","assets/weatherOf-DbYKFvJj.js","assets/activeProfile-BlpJ2Kph.js","assets/station-CRM2gF00.js","assets/time-BBnwBqR0.js","assets/pause-DcV_-FpX.js","assets/device-Cy9nyz4x.js","assets/places-BEYjkW5_.js"])))=>i.map(i=>d[i]);
import{_ as q}from"./preload-helper-Iy1IJ4W_.js";import{s as xt}from"./developmentPlaces-Dc6CA8tQ.js";import{e as k,P as yt,n as F,A as St,V as m,M as pt,G as D,r as j,al as bt,x as Mt,D as Lt,j as R,_ as _t,L as Z,a1 as kt,B as $,b as I,aL as tt,W as et,aX as At,w as Tt,o as st,Q as ft,aR as Rt,u as Pt,t as Et,y as zt,aY as Bt,f as Ct,U as Ot,aC as Ft,aD as Dt}from"./three.module-D6bGCKP-.js";import{p as b,c as Nt,B as Wt}from"./palette-D1ltlqD1.js";import{m as qt}from"./starfield-DBpwqomL.js";import{an as It,ao as Ht,Y as Ut,V as Vt,m as Gt,ap as $t,f as jt,S as Yt,b as Kt,a4 as B,aq as Qt,p as Xt,k as Jt,t as Zt}from"./generatePlanet-EfaGsYau.js";import{u as te,v as ee,a as se}from"./activeProfile-BlpJ2Kph.js";import{U as ie,p as oe}from"./station-CRM2gF00.js";import{s as ae}from"./dockingContract-qIW-25D_.js";import{I as ne,W as re}from"./buildService-vWW7LsOe.js";import{L as C,a as le,P as ce}from"./proximity-BQYoRQv4.js";import{t as ue}from"./screenDoor-C93YoQoa.js";import{c as he,a as me,b as de}from"./smallMoon-CcjExcOB.js";import{S as it,D as pe,n as fe}from"./daylight-CFByRD1W.js";import{s as ve}from"./skyLights-DcBMYs-f.js";import{n as ge}from"./farEarth-CsUyT8HJ.js";import{N as we}from"./shader-BGorPvxE.js";import{M as xe,a as ye,b as Se}from"./moonGround-DSdeuwkD.js";import{d as be}from"./dataTexture-B_jWajSv.js";import{i as Me}from"./generateSettlement-DtD5jioQ.js";import{s as Le,p as _e}from"./site-C6Ld6gcb.js";import{c as H,l as ke}from"./surfaces-Cnz_LIWl.js";import{p as Ae}from"./stationB-CMVu1lAc.js";import{c as Te}from"./climatesAhead-DATCto4p.js";import{l as Re}from"./weatherOf-DbYKFvJj.js";const ot=[.12,.3],Pe=1.3,Ee=`
varying vec3 vStarAt;
varying vec3 vStarEye;
float starHash(vec3 p) { p = fract(p * vec3(0.3183099, 0.3678794, 0.2718282) + vec3(0.1, 0.71, 0.37)); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float starNoise(vec3 x) {
  vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(starHash(i), starHash(i + vec3(1, 0, 0)), f.x), mix(starHash(i + vec3(0, 1, 0)), starHash(i + vec3(1, 1, 0)), f.x), f.y),
    mix(mix(starHash(i + vec3(0, 0, 1)), starHash(i + vec3(1, 0, 1)), f.x), mix(starHash(i + vec3(0, 1, 1)), starHash(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}
vec3 starFace(vec3 c) {
  vec3 p = normalize(vStarAt);
  float mu = clamp(dot(p, normalize(vStarEye - p)), 0.0, 1.0), dots = length(fwidth(p)), near = 1.0 - smoothstep(0.02, 0.09, dots);
  if (near <= 0.0) return c; // a point of light: as it was
  float big = starNoise(p * 5.0) * 0.6 + starNoise(p * 11.0 + 4.0) * 0.4, grain = starNoise(p * 38.0 + 3.0 * big) * 0.6 + starNoise(p * 90.0) * 0.4;
  float spot = smoothstep(0.86, 0.94, starNoise(p * 8.0 + 17.0) + 0.12 * (grain - 0.5)) * smoothstep(0.75, 0.4, abs(p.y));
  vec3 hot = c * (0.86 + 0.34 * grain) + vec3(0.16, 0.12, 0.05) * smoothstep(0.55, 0.8, big);
  hot *= mix(vec3(0.86, 0.3, 0.06), vec3(1.14, 1.1, 1.0), pow(mu, 0.7));
  hot *= 1.0 - 0.72 * spot;
  return mix(c, hot, near);
}`;function ze(i,e){const t=new k(new yt(2,2),new F({name:"star glow",transparent:!0,depthWrite:!1,blending:St,uniforms:{uColour:{value:i},uRadius:{value:e}},vertexShader:`#include <common>
#include <logdepthbuf_pars_vertex>
uniform float uRadius; varying vec2 vAt; varying float vNear;
void main() {
  vec4 middle = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0);
  vAt = position.xy * 5.0;
  vNear = smoothstep(0.03, 0.1, uRadius / max(length(middle.xyz), 1e-6));
  gl_Position = projectionMatrix * vec4(middle.xyz + vec3(vAt * uRadius, 0.0), 1.0);
  #include <logdepthbuf_vertex>
}`,fragmentShader:`#include <common>
#include <logdepthbuf_pars_fragment>
uniform vec3 uColour; varying vec2 vAt; varying float vNear;
void main() {
  #include <logdepthbuf_fragment>
  float r = length(vAt), a = atan(vAt.y, vAt.x);
  float g = exp(-3.2 * max(r - 0.95, 0.0)) * (0.94 + 0.06 * sin(a * 5.0 + 1.0) * sin(a * 9.0 + r));
  gl_FragColor = vec4(uColour * vec3(1.0, 0.72, 0.4) * 0.5 * g * smoothstep(5.0, 3.0, r) * vNear, 1.0);
  #include <colorspace_fragment>
}`}));return t.name="star glow",t.frustumCulled=!1,t.raycast=()=>{},t}function Be(i,e){i.onBeforeCompile=t=>{t.uniforms.starRadius={value:e},t.vertexShader=`uniform float starRadius;
varying vec3 vStarAt;
varying vec3 vStarEye;
${t.vertexShader}`.replace("#include <project_vertex>",`#include <project_vertex>
  vStarAt = normalize(position);
  vStarEye = (inverse(modelViewMatrix) * vec4(0.0, 0.0, 0.0, 1.0)).xyz / starRadius;
  {
    vec4 middle = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0);
    float across = starRadius / max(length(middle.xyz), 1e-6);
    vec4 disc = projectionMatrix * middle;
    vec3 out_ = normalize((modelViewMatrix * vec4(position, 0.0)).xyz);
    disc.xy += vec2(projectionMatrix[0][0], projectionMatrix[1][1]) * out_.xy * across * ${Pe.toFixed(1)} * disc.w;
    if (disc.w > 0.0) gl_Position = mix(disc, gl_Position, smoothstep(${ot[0].toFixed(2)}, ${ot[1].toFixed(2)}, across));
  }`),t.fragmentShader=`${Ee}
${t.fragmentShader}`.replace("#include <opaque_fragment>",`#include <opaque_fragment>
  gl_FragColor.rgb = starFace(gl_FragColor.rgb);`)},i.customProgramCacheKey=()=>"round-star-face"}const at=5e5,nt=6e5,rt=1e7,lt=1.1;function Ce(i,e,t,s){const a=(te(t)+i.radiusM)*s,n=Math.max(0,...e.filter(l=>l.id!==t.id).map(l=>ee(t,l)*s));return{starU:a,planetU:n}}function Oe(i,e,t,s){if(!t)return{shellU:at,windowFarU:nt,systemFarU:rt};const{starU:a,planetU:n}=Ce(i,e,t,s);return{shellU:at,windowFarU:Math.max(nt,lt*a),systemFarU:Math.max(rt,lt*Math.max(a,n))}}const Fe=.01,De=300;function Ne(i){return i.parent.surfaceGravity*i.parent.radiusM*i.parent.radiusM}function We(i,e=Fe){return e*Ne(i)}const qe=.5,Ie=.25,_=["low","mid","high"],vt=["mid","high"],He=vt.flatMap(i=>[{id:`prefetch:${i}`,enter:C[i]*qe,exit:C[i]*Ie,predictive:!0},{id:`show:${i}`,enter:C[i],exit:C[i]*le}]);class Ue{constructor(e,t={}){this.service=e,this.evictEnabled=t.evict??!0,this.onChange=t.onChange}bodies=new Map;nextTicket=1;disposed=!1;evictEnabled;onChange;counts={built:0,disposed:0,dropped:0};assemble={last:0,max:0};doors=new Map;still=new WeakMap;add(e,t,s,a,n,l){if(this.bodies.has(e))throw new Error(`body ${e} already streamed`);const o=he(t,"low");l?.(o.mesh),this.counts.built++,n.add(o.mesh),this.bodies.set(e,{id:e,seed:s,params:a,group:n,dress:l,slots:new Map([["low",{state:"ready",mesh:o,ticket:0}]]),showBands:new Set,shown:"low",shownMesh:o})}handle(e){const t=this.bodies.get(e.bodyId);if(!t||this.disposed)return;const[s,a]=e.band.split(":");vt.includes(a)&&(s==="prefetch"?e.inside?this.request(t,a):this.evictEnabled&&this.evict(t,a):s==="show"&&(e.inside?(t.showBands.add(a),this.request(t,a)):t.showBands.delete(a),this.sync(t)))}cover(e,t){const s=this.bodies.get(e);if(!s)return;s.covered=t>=1,s.door&&(s.door.value=-t);const a=s.shownMesh.mesh;a.visible=!s.covered,a.material=t>0&&t<1?this.moving(s,s.shownMesh):this.still.get(s.shownMesh)??a.material}givingWay(e){const t=this.bodies.get(e);return t&&new k(t.shownMesh.mesh.geometry,this.moving(t,t.shownMesh))}moving(e,t){let s=this.doors.get(t);return s||(this.still.set(t,t.mesh.material),this.doors.set(t,s=ue(t.mesh.material,e.door??={value:0}))),s}rest(e,t){const s=this.bodies.get(e);if(!(!s||this.disposed||!!s.resting===t)&&(s.resting=t,t))for(const a of s.slots.values())a.mesh?.mesh.geometry.dispose()}levelOf(e){return this.bodies.get(e)?.shown}detail(e){const t=this.bodies.get(e);if(!t)return;const s=[],a=[];for(const n of _){const l=t.slots.get(n);l?.state==="ready"?s.push(n):l?.state==="pending"&&a.push(n)}return{shown:t.shown,target:this.target(t),ready:s,pending:a}}stats(){let e=0;for(const t of this.bodies.values())for(const s of t.slots.values())s.state==="pending"&&e++;return{...this.counts,live:this.counts.built-this.counts.disposed,pending:e,assembleMs:{...this.assemble}}}dispose(){if(!this.disposed){this.disposed=!0;for(const e of this.bodies.values()){for(const t of e.slots.values())t.mesh&&this.free(t.mesh);e.slots.clear()}this.bodies.clear()}}target(e){for(let t=_.length-1;t>0;t--)if(e.showBands.has(_[t]))return _[t];return"low"}request(e,t){if(e.slots.has(t))return;const s=this.nextTicket++;e.slots.set(t,{state:"pending",ticket:s}),this.service.build({seed:e.seed,params:e.params,detail:t}).then(a=>{const n=e.slots.get(t);if(this.disposed||!n||n.ticket!==s){this.counts.dropped++;return}const l=performance.now();n.mesh=me(a),e.dress?.(n.mesh.mesh),n.state="ready",this.counts.built++;const o=performance.now()-l;this.assemble.last=o,this.assemble.max=Math.max(this.assemble.max,o),this.sync(e),this.onChange?.(e.id)},()=>{const a=e.slots.get(t);a&&a.ticket===s&&e.slots.delete(t)})}evict(e,t){if(t==="low")return;const s=e.slots.get(t);s&&(e.slots.delete(t),this.sync(e),s.mesh&&this.free(s.mesh),this.onChange?.(e.id))}sync(e){const t=_.indexOf(this.target(e));let s="low";for(let n=t;n>=0;n--)if(e.slots.get(_[n])?.state==="ready"){s=_[n];break}const a=e.slots.get(s).mesh;a.mesh.visible=!e.covered,a!==e.shownMesh&&(e.shownMesh.mesh.material=this.still.get(e.shownMesh)??e.shownMesh.mesh.material,e.group.remove(e.shownMesh.mesh),e.group.add(a.mesh),e.shownMesh=a,e.shown=s)}free(e){this.doors.get(e)?.dispose(),this.doors.delete(e),e.dispose(),this.counts.disposed++}}const Ve=1.3;class Ge{constructor(e,t,s,a,n,l,o,c=!1){this.id=e,this.desc=t,this.unitsPerMetre=s,this.airless=a,this.lit=l,this.picture=c,this.ball.uBallM.value=1/s;const[d,r]=ve();if(a){const{r:h,g:u,b:p}=o,f=.2126*h+.7152*u+.0722*p;this.u.uFarEven.value.set(f/h,f/u,f/p)}this.u.uLowSoft.value=l.look==="real"?1:0,this.u.uLowNight.value=n;for(const[h,u]of[[this.u.uLowAbove,d.color],[this.u.uLowBelow,d.groundColor]])h.value.set(u.r,u.g,u.b).multiplyScalar(d.intensity).addScalar(r.intensity)}share=0;u={uLow:{value:0},uLowSun:{value:new m},uLowSky:{value:new m},uLowSoft:{value:1},uLowNight:{value:1},uLowLight:{value:new m(it,1,0)},uLowAbove:{value:new m},uLowBelow:{value:new m},uFarEven:{value:new m(1,1,1)}};ball={uBallSun:{value:new m},uBallUp:{value:new m},uBallM:{value:1}};up=new m;back=new pt;dress(e){const t=e.material;t.customProgramCacheKey=()=>this.picture?"planet-low-light|moon":"planet-low-light",t.onBeforeCompile=s=>{Object.assign(s.uniforms,this.u);const a=(n,l,o)=>{if(!n.includes(l))throw new Error(`low light: chunk ${l} not found`);return n.replace(l,o)};s.vertexShader=a(a(s.vertexShader,"#include <common>",`#include <common>
varying vec3 vLowUp;
varying vec3 vLowN;`),"#include <beginnormal_vertex>",`#include <beginnormal_vertex>
  vLowUp = mat3( modelMatrix ) * position;
  vLowN = mat3( modelMatrix ) * objectNormal;`),s.fragmentShader=a(a(s.fragmentShader,"#include <common>",`#include <common>
varying vec3 vLowUp;
varying vec3 vLowN;
uniform float uLow, uLowSoft, uLowNight;
uniform vec3 uLowSun, uLowSky, uLowLight, uLowAbove, uLowBelow, uFarEven;
${pe}`),"#include <opaque_fragment>",`outgoingLight += reflectedLight.directDiffuse * ( uFarEven - 1.0 ); // the Sun's part alone: her night has no yellow to take out
  if ( uLow > 0.0 ) {
    vec3 lowN = normalize( vLowN );
    float high = dot( normalize( vLowUp ), uLowSun );
    vec3 low = vec3( uLowLight.x * sunShareAt( high ) * facingSun( dot( lowN, uLowSun ), uLowSoft ) )
      + uLowLight.y * fillShareAt( high, uLowNight ) * mix( uLowBelow, uLowAbove, 0.5 + 0.5 * dot( lowN, uLowSky ) );
    outgoingLight = mix( outgoingLight, diffuseColor.rgb * low * RECIPROCAL_PI, uLow );
  }
  #include <opaque_fragment>`),this.picture&&this.paint(s,a)},e.onBeforeRender=(s,a,n)=>this.before(e,new m().setFromMatrixPosition(n.matrixWorld))}paint(e,t){Object.assign(e.uniforms,xe,this.ball),e.vertexShader=t(t(e.vertexShader,"#include <common>",`#include <common>
varying vec3 vBall;
varying vec3 vBallN;`),"#include <beginnormal_vertex>",`#include <beginnormal_vertex>
  vBall = position;
  vBallN = objectNormal;`),e.fragmentShader=t(t(e.fragmentShader,"#include <common>",`#include <common>
varying vec3 vBall;
varying vec3 vBallN;
uniform vec3 uBallSun, uBallUp;
uniform float uBallM;
${ye}`),"#include <opaque_fragment>",`if ( uMoonOn > 0.0 ) {
    vec3 up = normalize( vBall );
    moonAt( vBall, uBallM, dot( up, uBallSun ) );
    vec3 n = normalize( mix( up, normalize( vBallN ), uLow ) - moonSlope );
    float high = dot( up, uBallSun ), sun = max( 0.0, dot( n, uBallSun ) );
    // from afar the full Moon is as light at its edge as in its middle
    sun = mix( ${Ve} * pow( sun, 0.6 ), sun, uLow );
    vec3 light = vec3( uLowLight.x * sunShareAt( high ) * sun ) + uLowLight.y * fillShareAt( high, uLowNight ) * mix( uLowBelow, uLowAbove, 0.5 + 0.5 * dot( n, uBallUp ) );
    outgoingLight = mix( outgoingLight, moonColour * light * RECIPROCAL_PI, uMoonOn );
  }
  #include <opaque_fragment>`)}before(e,t){const{u:s,up:a,desc:n}=this,{elements:l}=e.matrixWorld;a.set(t.x-l[12],t.y-l[13],t.z-l[14]);const o=a.length();this.airless?s.uLowSky.value.copy(a).divideScalar(o):s.uLowSky.value.set(0,1,0).transformDirection(e.matrixWorld),this.picture&&(Se(),this.ball.uBallUp.value.copy(a).transformDirection(this.back.copy(e.matrixWorld).invert()),this.ball.uBallSun.value.set(-l[12],-l[13],-l[14]).transformDirection(this.back));const c=(o-n.radius)/this.unitsPerMetre;if(this.share=0,c<we[1]+n.maxHeight/this.unitsPerMetre&&(e.worldToLocal(a.copy(t)).normalize(),this.share=ge((o-n.surfaceRadiusAt(a))/this.unitsPerMetre)),s.uLow.value=this.share,!this.share)return;s.uLowSun.value.set(-l[12],-l[13],-l[14]).normalize();const d=this.lit.weather?.(this.id,a);s.uLowLight.value.set(it*(d?.sun??1),d?.sky??1,0)}}const ct=`
#include <common>
#include <logdepthbuf_pars_vertex>
varying vec3 vAt;
varying vec3 vWorld;
varying vec3 vOut;
void main() {
  vAt = position;
  vWorld = ( modelMatrix * vec4( position, 1.0 ) ).xyz;
  vOut = normalize( mat3( modelMatrix ) * normal );
  gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );
  #include <logdepthbuf_vertex>
}`,gt=`
float h31( vec3 p ) { p = fract( p * 0.3183099 + 0.1 ); p *= 17.0; return fract( p.x * p.y * p.z * ( p.x + p.y + p.z ) ); }
float n3( vec3 x ) {
  vec3 i = floor( x ), f = fract( x ); f = f * f * ( 3.0 - 2.0 * f );
  return mix( mix( mix( h31( i ), h31( i + vec3( 1, 0, 0 ) ), f.x ), mix( h31( i + vec3( 0, 1, 0 ) ), h31( i + vec3( 1, 1, 0 ) ), f.x ), f.y ),
    mix( mix( h31( i + vec3( 0, 0, 1 ) ), h31( i + vec3( 1, 0, 1 ) ), f.x ), mix( h31( i + vec3( 0, 1, 1 ) ), h31( i + vec3( 1, 1, 1 ) ), f.x ), f.y ), f.z );
}
float fbm( vec3 p ) { float s = 0.0, a = 0.5; for ( int i = 0; i < 5; i ++ ) { s += a * n3( p ); p = p * 2.03 + 7.1; a *= 0.5; } return s; }`,$e=`
float daylight( vec3 at, vec3 up ) { return smoothstep( -0.12, 0.35, dot( up, normalize( uStar - at ) ) ); }`,je=`
#include <common>
#include <logdepthbuf_pars_fragment>
uniform vec3 uLight, uDark, uPole, uSpot, uStar;
uniform float uBands, uWild, uTurn, uHasSpot, uSeed, uTime;
varying vec3 vAt, vWorld, vOut;
${gt}
${$e}
vec3 about( vec3 p, float a ) { return vec3( cos( a ) * p.x + sin( a ) * p.z, p.y, cos( a ) * p.z - sin( a ) * p.x ); }
void main() {
  #include <logdepthbuf_fragment>
  vec3 p = normalize( vAt );
  float lat = asin( clamp( p.y, -1.0, 1.0 ) ) / 1.5708;
  // each band goes round at its own pace; where two meet they curl
  float pace = sin( lat * uBands * 1.7 + uSeed );
  vec3 q = about( p, uTurn );
  // the wind takes the clouds along; so that it never winds them up to threads they are taken from anew, by turns, one lot fading in as the other goes
  float curl = 0.0, fine = 0.0;
  for ( int i = 0; i < 2; i ++ ) {
    float ph = fract( uTime / 46.0 + 0.5 * float( i ) ), w = 1.0 - abs( 2.0 * ph - 1.0 );
    vec3 r = about( q, 0.66 * ( ph - 0.5 ) * ( pace + 0.35 * sin( lat * 41.0 + uSeed ) ) ) + float( i ) * 11.3;
    float cu = fbm( vec3( r.x * 3.0, r.y * 14.0, r.z * 3.0 ) + uSeed + vec3( 0.0, 0.0, uTime * 0.011 ) ) - 0.5;
    curl += w * cu;
    fine += w * ( fbm( vec3( r.x * 9.0, r.y * 60.0, r.z * 9.0 ) + 2.6 * cu + vec3( uTime * 0.02, 0.0, 0.0 ) ) - 0.5 );
  }
  float at = lat + uWild * ( 0.085 * curl + 0.012 * fine );
  // no two bands alike: some wide and pale, some narrow and deep, with hair-thin ones in them
  float band = 0.5 + 0.5 * sin( at * uBands * 2.5 + 1.9 * sin( at * 5.3 + uSeed ) + 1.1 * sin( at * 12.7 + 2.0 * uSeed ) );
  float deep = 0.3 + 0.9 * n3( vec3( at * uBands * 1.1 + 40.0, uSeed, 5.0 ) ), hair = n3( vec3( at * uBands * 9.0 + 40.0, uSeed, 9.0 ) ) - 0.5;
  float dark = clamp( ( 1.0 - smoothstep( 0.25, 0.8, band + 0.7 * uWild * fine ) ) * deep + 0.4 * uWild * hair + 0.5 * uWild * fine, 0.0, 1.0 );
  vec3 c = mix( uLight, uDark, dark );
  c *= 1.0 + 0.5 * ( 0.2 + uWild ) * fine;
  c = mix( c, uPole, smoothstep( 0.62, 0.95, abs( lat ) + 0.06 * curl ) );
  // a string of white ovals in the south, each with its own small wheel
  float lon = atan( q.z, q.x ) + uTime * 0.0035, cell = floor( lon * 2.2281 ), own = h31( vec3( cell, uSeed, 3.0 ) );
  vec2 o = vec2( ( fract( lon * 2.2281 ) - 0.5 ) / 2.2281, ( lat + 0.43 + 0.012 * own ) * 1.5708 );
  float od = length( o * vec2( 15.0, 26.0 ) ) / ( 0.6 + 0.5 * own );
  c = mix( c, uLight * ( 1.06 + 0.1 * sin( 7.0 * od - 3.0 * atan( o.y, o.x ) - uTime * 0.5 ) ), ( 0.35 + 0.65 * uWild ) * uWild * smoothstep( 1.0, 0.62, od ) );
  if ( uHasSpot > 0.5 ) {
    vec2 s = vec2( atan( q.z, q.x ) - 1.0, ( lat + 0.24 ) * 1.5708 );
    float d = length( s * vec2( 4.6, 8.6 ) );
    float swirl = 0.5 + 0.5 * sin( 9.0 * d - 2.0 * atan( s.y * 2.0, s.x ) + uTime * 0.35 + 2.0 * curl );
    c = mix( c, mix( uSpot, uLight, 0.18 * swirl ), smoothstep( 1.05, 0.8, d ) );
    c = mix( c, uLight, 0.7 * smoothstep( 0.22, 0.0, abs( d - 1.12 ) ) );
  }
  vec3 V = normalize( cameraPosition - vWorld );
  float rim = 1.0 - max( dot( V, vOut ), 0.0 );
  float day = daylight( vWorld, vOut );
  c = c * ( 0.015 + 1.02 * day ) * ( 1.0 - 0.45 * rim * rim ) + uLight * 0.25 * day * pow( rim, 5.0 );
  // lightning under the clouds of the night: a place lights up for a moment, here and there
  float beat = floor( uTime * 2.6 );
  vec3 g = floor( q * 15.0 );
  float strikes = step( 0.9945, h31( g + beat * 0.37 ) ) * pow( 1.0 - fract( uTime * 2.6 ), 2.0 );
  c += vec3( 0.62, 0.74, 1.0 ) * strikes * smoothstep( 0.75, 0.1, length( fract( q * 15.0 ) - 0.5 ) * 1.6 ) * ( 0.4 + 1.6 * max( fine + 0.3, 0.0 ) ) * ( 1.0 - smoothstep( 0.0, 0.12, day ) ) * uWild;
  gl_FragColor = vec4( c, 1.0 );
  #include <colorspace_fragment>
}`,Ye=`
#include <common>
#include <logdepthbuf_pars_fragment>
uniform vec3 uRing, uStar, uMiddle;
uniform float uFrom, uTo, uRadius, uShare, uSeed;
varying vec3 vAt, vWorld, vOut;
${gt}
void main() {
  #include <logdepthbuf_fragment>
  float r = length( vAt ) / uRadius, k = ( r - uFrom ) / ( uTo - uFrom );
  float many = 0.55 * n3( vec3( k * 34.0, uSeed, 0.0 ) ) + 0.3 * n3( vec3( k * 130.0, 3.0, uSeed ) ) + 0.15 * n3( vec3( k * 420.0, 1.0, uSeed ) );
  // the inner ring faint, a gap (Cassini's) at three quarters of the way out
  float thick = smoothstep( 0.0, 0.05, k ) * smoothstep( 1.0, 0.97, k ) * mix( 0.25, 1.0, smoothstep( 0.18, 0.3, k ) ) * ( 1.0 - 0.93 * smoothstep( 0.025, 0.012, abs( k - 0.72 ) ) );
  // the planet's shadow lies over it
  vec3 L = normalize( uStar - vWorld ), o = vWorld - uMiddle;
  float along = dot( o, L );
  float shade = along < 0.0 ? smoothstep( 0.97, 1.03, length( o - L * along ) / uRadius ) : 1.0;
  gl_FragColor = vec4( uRing * ( 0.55 + 0.6 * many ) * ( 0.04 + 0.96 * shade ), uShare * thick * ( 0.35 + 0.75 * many ) );
  #include <colorspace_fragment>
}`;function Ke(i,e){const{gas:t}=i,s=i.radiusM*e,a=u=>({value:new R(b(u))}),n=new D;n.name=`${i.id}:gas`;const l={value:new m},o={uTime:{value:0},uLight:a(t.light),uDark:a(t.dark),uPole:a(t.pole),uSpot:a(t.spot??t.dark),uHasSpot:{value:t.spot?1:0},uBands:{value:t.bands},uWild:{value:t.wild},uTurn:{value:0},uSeed:{value:i.seed},uStar:l},c=new k(new j(s,128,80),new F({uniforms:o,vertexShader:ct,fragmentShader:je,side:bt}));c.name=i.id;const d=new D;d.rotation.x=(i.obliquityDeg??0)*Math.PI/180,d.add(c);const r=[c.geometry,c.material],h={value:n.position};if(t.ring){const{from:u,to:p,slot:f,share:w}=t.ring,g=new k(new Mt(u*s,p*s,192,1).rotateX(-Math.PI/2),new F({uniforms:{uRing:a(f),uStar:l,uMiddle:h,uFrom:{value:u},uTo:{value:p},uRadius:{value:s},uShare:{value:w},uSeed:{value:i.seed}},vertexShader:ct,fragmentShader:Ye,transparent:!0,depthWrite:!1,side:Lt}));g.name=`${i.id}:ring`,d.add(g),r.push(g.geometry,g.material)}return n.add(d),{group:n,update(u){const p=i.rotationPeriodS??36e3;o.uTime.value=u%46e3,o.uTurn.value=u%p/p*2*Math.PI},dispose:()=>(n.removeFromParent(),r.forEach(u=>u.dispose()))}}const Qe=`
#include <common>
#include <logdepthbuf_pars_vertex>
varying vec3 vAt, vWorld, vOut;
varying mat3 vTurn;
void main() {
  vAt = position;
  vTurn = mat3( modelMatrix );
  vWorld = ( modelMatrix * vec4( position, 1.0 ) ).xyz;
  vOut = normalize( vTurn * normal );
  gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );
  #include <logdepthbuf_vertex>
}`,Xe=`
#include <common>
#include <logdepthbuf_pars_fragment>
uniform vec3 uLow, uPlain, uHigh, uBright, uAir;
uniform float uSeed, uShare, uCraters, uRays, uCracks, uVents, uPatch, uEdge, uHeart, uHasAir, uTime;
uniform vec2 uCaps;
#ifdef MAPPED
uniform sampler2D uMap;
#endif
varying vec3 vAt, vWorld, vOut;
varying mat3 vTurn;
float h31( vec3 p ) { p = fract( p * vec3( 0.3183099, 0.3678794, 0.2718282 ) + vec3( 0.1, 0.71, 0.37 ) ); p *= 17.0; return fract( p.x * p.y * p.z * ( p.x + p.y + p.z ) ); }
float n3( vec3 x ) {
  vec3 i = floor( x ), f = fract( x ); f = f * f * ( 3.0 - 2.0 * f );
  return mix( mix( mix( h31( i ), h31( i + vec3( 1, 0, 0 ) ), f.x ), mix( h31( i + vec3( 0, 1, 0 ) ), h31( i + vec3( 1, 1, 0 ) ), f.x ), f.y ),
    mix( mix( h31( i + vec3( 0, 0, 1 ) ), h31( i + vec3( 1, 0, 1 ) ), f.x ), mix( h31( i + vec3( 0, 1, 1 ) ), h31( i + vec3( 1, 1, 1 ) ), f.x ), f.y ), f.z );
}
vec3 h33( vec3 p ) { p = fract( p * vec3( 0.1031, 0.1030, 0.0973 ) ); p += dot( p, p.yxz + 33.33 ); return fract( ( p.xxy + p.yxx ) * p.zyx ); }
// three fields for the price of one
vec3 v3( vec3 x ) {
  vec3 i = floor( x ), f = fract( x ); f = f * f * ( 3.0 - 2.0 * f );
  return mix( mix( mix( h33( i ), h33( i + vec3( 1, 0, 0 ) ), f.x ), mix( h33( i + vec3( 0, 1, 0 ) ), h33( i + vec3( 1, 1, 0 ) ), f.x ), f.y ),
    mix( mix( h33( i + vec3( 0, 0, 1 ) ), h33( i + vec3( 1, 0, 1 ) ), f.x ), mix( h33( i + vec3( 0, 1, 1 ) ), h33( i + vec3( 1, 1, 1 ) ), f.x ), f.y ), f.z );
}
float fbm( vec3 p, int n ) { float s = 0.0, a = 0.5; for ( int i = 0; i < 7; i ++ ) { if ( i >= n ) break; s += a * n3( p ); p = p * 2.03 + 7.1; a *= 0.5; } return s; }
// one crater to a cell of space at most, where that cell meets the ball: how the ground leans there (xyz), how much it is floor (w); \`young\`: a bright one, with rays
vec4 crater( vec3 p, float s, float seed, float many, out float young, out float off ) {
  vec3 q = p * s + seed, i = floor( q ), f = fract( q ) - 0.5;
  young = 0.0; off = 9.0;
  if ( h31( i + 1.7 ) > many ) return vec4( 0.0 );
  vec3 c = ( vec3( h31( i + 3.1 ), h31( i + 5.2 ), h31( i + 7.9 ) ) - 0.5 ) * 0.3, d = f - c;
  float R = 0.1 + 0.11 * h31( i + 9.3 ), x = length( d ) / R;
  // its dust ends before the cell does
  vec3 e = abs( f );
  off = x; young = step( 0.86, h31( i + 12.1 ) ) * ( 1.0 - smoothstep( 0.3, 0.48, max( e.x, max( e.y, e.z ) ) ) );
  if ( x > 1.75 ) return vec4( 0.0 );
  // down to a level floor, up to the rim, and away outside
  float lean = x < 1.0 ? 2.4 * smoothstep( 0.35, 0.95, x ) : - 2.2 * exp( - ( x - 1.0 ) * 5.0 );
  return vec4( normalize( d + 1e-5 ) * lean * ( 1.0 - smoothstep( 1.4, 1.75, x ) ), 1.0 - smoothstep( 0.55, 0.95, x ) );
}
void main() {
  #include <logdepthbuf_fragment>
  vec3 p = normalize( vAt ), lean = vec3( 0.0 );
  float north = - p.y; // the planets' north is −y here
  // what is smaller than a dot of the picture is left out, or it swarms as she turns
  float dot_ = length( fwidth( p ) ), fine = 1.0 - smoothstep( 0.004, 0.02, dot_ );
  vec3 q0 = p * 2.1 + uSeed, w = 0.53 * v3( q0 ) + 0.27 * v3( q0 * 2.03 + 7.1 ) + 0.14 * v3( q0 * 4.12 + 21.5 ) - 0.47;
  #ifdef CLOUDS
  vec3 c;
  #else
  float big = fbm( p * uPatch + 1.6 * w + uSeed, 6 ), small = fbm( p * 9.0 + 2.0 * w + uSeed, 6 );
  float low = 1.0 - smoothstep( 0.42 - 0.3 * ( 1.0 - uEdge ), 0.42 + 0.02 + 0.3 * ( 1.0 - uEdge ), big + 0.25 * ( small - 0.47 ) ), high = smoothstep( 0.5, 0.62, big + 0.4 * ( small - 0.47 ) );
  vec3 c = mix( mix( uPlain, uLow, 0.8 * low ), uHigh, 0.75 * high );
  c *= 0.82 + 0.38 * small;
  float rough = 1.0;
  #ifdef MAPPED
  {
    // its real heights: mountains, canyons and basins where they are, and the slopes they throw their shadows by
    vec2 at = vec2( 0.5 + atan( p.z, p.x ) / 6.283185307, 0.5 + asin( clamp( p.y, -1.0, 1.0 ) ) / 3.141592654 ), t = 1.0 / vec2( 512.0, 256.0 );
    // past the map's own seam the way round is short, not the whole width: no blur there
    float hz = textureLod( uMap, at, 0.0 ).r, hx = textureLod( uMap, at + vec2( t.x, 0.0 ), 0.0 ).r - textureLod( uMap, at - vec2( t.x, 0.0 ), 0.0 ).r, hy = textureLod( uMap, at + vec2( 0.0, t.y ), 0.0 ).r - textureLod( uMap, at - vec2( 0.0, t.y ), 0.0 ).r;
    float round_ = max( 0.12, length( p.xz ) ); vec3 east = vec3( - p.z, 0.0, p.x ) / round_, up_ = cross( east, p );
    lean += ( east * hx / round_ - up_ * hy ) * 9.0;
    float g = hz + 0.05 * ( small - 0.47 );
    c = mix( uLow, uPlain, smoothstep( 0.12, 0.34, g ) );
    c = mix( c, uHigh, smoothstep( 0.32, 0.56, g + 0.34 * ( big - 0.47 ) ) );
    c = mix( c, uHigh * 1.12, 0.8 * ( 1.0 - smoothstep( 0.03, 0.1, g ) ) );
    // dark ground the wind has swept, where it will; and dust over all
    c *= mix( 1.0, 0.46, smoothstep( 0.46, 0.6, fbm( p * 2.4 + 1.2 * w + 12.0, 5 ) ) * ( 1.0 - smoothstep( 0.5, 0.7, g ) ) );
    c *= 0.84 + 0.34 * small;
    rough = smoothstep( 0.22, 0.42, g ) * ( 1.0 - smoothstep( 0.55, 0.7, g ) );
  }
  #endif
  #ifdef CRATERS
  {
    float s = 2.6;
    for ( int i = 0; i < 6; i ++ ) {
      float young, off, seen = 1.0 - smoothstep( 0.12, 0.35, dot_ * s );
      if ( seen > 0.0 ) {
        vec4 k = crater( p, s, uSeed + float( i ) * 17.3, uCraters * 0.92, young, off );
        k *= rough; young *= rough;
        lean += k.xyz * seen * ( 0.62 - 0.05 * float( i ) );
        // and a second lot between the first
        float y2, o2; vec4 k2 = crater( p.zxy, s * 1.31, uSeed + float( i ) * 29.1 + 5.0, uCraters * 0.8, y2, o2 );
        k2 *= rough;
        lean += k2.yzx * seen * ( 0.5 - 0.04 * float( i ) );
        c = mix( c, mix( uLow, uPlain, 0.5 ), 0.3 * k2.w * seen );
        c = mix( c, mix( uLow, uPlain, 0.35 ), 0.35 * k.w * seen );
        // a young one lies in a splash of bright dust
        float splash = young * uRays * exp( - max( 0.0, off - 0.8 ) * 1.6 ) * ( 0.45 + 0.75 * n3( p * s * 9.0 + 3.0 ) );
        c = mix( c, uBright, clamp( splash * seen, 0.0, 0.8 ) );
      }
      s *= 1.95;
    }
    lean += ( vec3( n3( p * 60.0 ), n3( p * 60.0 + 9.0 ), n3( p * 60.0 + 21.0 ) ) - 0.5 ) * 0.5 * fine;
  }
  #endif
  #ifdef CRACKS
  {
    // long lines where two fields meet, double and brown, over white ice; and blotches of the same brown
    float l = 0.0;
    for ( int i = 0; i < 4; i ++ ) {
      float a = float( i ) * 1.9 + uSeed; vec3 ax = normalize( vec3( sin( a ), cos( a * 1.7 ), sin( a * 2.3 + 1.0 ) ) );
      float v = dot( p, ax ) * ( 3.0 + float( i ) ) + 0.9 * ( fbm( p * 1.7 + a, 4 ) - 0.47 ), e = abs( fract( v ) - 0.5 ) , wide = 0.012 + 0.9 * dot_ * ( 3.0 + float( i ) );
      l = max( l, ( 1.0 - smoothstep( wide * 0.4, wide * 1.7, e ) ) * smoothstep( 0.36, 0.56, n3( p * 3.0 + a ) ) * min( 1.0, 0.018 / wide ) );
    }
    c = mix( c, uLow * vec3( 0.7, 0.5, 0.38 ), uCracks * clamp( 0.85 * l + 0.28 * smoothstep( 0.52, 0.7, fbm( p * 4.0 + 80.0, 5 ) ), 0.0, 0.9 ) );
  }
  #endif
  #ifdef VENTS
  for ( int i = 0; i < 2; i ++ ) {
    float s = i == 0 ? 2.7 : 5.1; vec3 q = p * s + uSeed + float( i ) * 7.0, k = floor( q );
    if ( h31( k + 1.3 ) < 0.62 ) {
      vec3 d = fract( q ) - 0.5 - ( vec3( h31( k + 3.1 ), h31( k + 5.2 ), h31( k + 7.9 ) ) - 0.5 ) * 0.3;
      float x = length( d ) / ( 0.09 + 0.13 * h31( k + 9.3 ) ) + 0.7 * ( small - 0.47 );
      // a black lake, and what it threw out round it: a pale ring or a rust-red one
      vec3 ring = h31( k + 11.0 ) > 0.45 ? uBright : mix( uLow, vec3( uPlain.r, uPlain.g * 0.35, 0.03 ), 0.75 );
      c = mix( c, ring, 0.75 * uVents * smoothstep( 1.9, 1.1, x ) * smoothstep( 0.35, 0.8, x ) );
      c = mix( c, uLow * 0.45, uVents * smoothstep( 0.55, 0.4, x ) );
    }
  }
  #endif
  #ifdef HEART
  {
    vec3 m = normalize( vec3( 0.35, -0.3, 0.88 ) ); vec2 h = vec2( dot( p - m, normalize( cross( vec3( 0, 1, 0 ), m ) ) ), m.y - p.y );
    if ( dot( p, m ) > 0.0 ) {
      // two lobes above a point
      float two = min( length( h - vec2( -0.2, 0.12 ) ) - 0.27, length( h - vec2( 0.2, 0.12 ) ) - 0.27 ), foot = max( abs( h.x ) * 0.82 - h.y * 0.62 - 0.32, h.y - 0.09 );
      float in_ = 1.0 - smoothstep( -0.02, 0.03, min( two, foot ) + 0.12 * ( small - 0.47 ) );
      c = mix( c, uBright * ( 0.93 + 0.14 * small ), uHeart * in_ );
      lean *= 1.0 - in_;
    }
  }
  #endif
  float cap = max( smoothstep( uCaps.x, uCaps.x + 0.05, north + 0.09 * ( small - 0.47 ) ), smoothstep( - uCaps.y, - uCaps.y + 0.05, - north + 0.09 * ( small - 0.47 ) ) );
  c = mix( c, uBright, cap );
  #endif
  #ifdef CLOUDS
  {
    // a deck in long streaks swept back from its middle, as a Y lying down; slow
    float lat = p.y, a = 0.9 * abs( lat ) + uTime * 0.0004; vec3 q = vec3( cos( a ) * p.x + sin( a ) * p.z, p.y, cos( a ) * p.z - sin( a ) * p.x );
    float f = fbm( vec3( q.x * 2.2, q.y * 6.5, q.z * 2.2 ) + 1.3 * w + uSeed, 6 ), g = fbm( vec3( q.x * 5.0, q.y * 22.0, q.z * 5.0 ) + 2.0 * w, 5 );
    vec3 deck = mix( mix( uHigh, uPlain, 0.55 ), uBright * 1.06, smoothstep( 0.3, 0.66, f + 0.45 * ( g - 0.47 ) ) );
    c = mix( deck, uBright, 0.5 * smoothstep( 0.7, 0.95, abs( lat ) ) );
  }
  #endif
  vec3 up = vOut, L = normalize( - vWorld ), V = normalize( cameraPosition - vWorld );
  lean -= p * dot( lean, p );
  vec3 n = normalize( up - normalize( vTurn * ( lean + 1e-6 ) ) * min( 1.1, length( lean ) ) * 0.55 );
  float sun = dot( up, L ), day = smoothstep( -0.03, 0.06, sun ) * max( 0.0, dot( n, L ) );
  // without air the ground shines back at the Sun evenly to its very edge; under cloud the edge is dim and the evening long
  day = mix( day, smoothstep( -0.14, 0.75, sun ), uHasAir );
  float rim = 1.0 - max( 0.0, dot( V, up ) );
  c = c * ( 0.012 + 1.18 * pow( day, 0.82 ) ) * ( 1.0 - 0.3 * uHasAir * rim * rim );
  c += uAir * uHasAir * 0.55 * pow( rim, 3.5 ) * smoothstep( -0.2, 0.4, sun );
  gl_FragColor = vec4( c, uShare );
  #include <colorspace_fragment>
}`,ut={goneM:1950,overR:.045},Je=(i,e)=>{const t=Math.min(1,Math.max(0,(i-ut.goneM)/(ut.overR*e)));return t*t*(3-2*t)},Ze=(i,e)=>e?It[i]??null:null;function ts(i,e,t,s,a,n){const[l,o,c,d]=i.slots.map(x=>({value:new R(b(x))})),r=x=>({value:x}),h={uLow:l,uPlain:o,uHigh:c,uBright:d,uAir:{value:new R(b(i.air??i.slots[3]))},uHasAir:r(i.air?i.thin??1:0),uSeed:r(Ht(s)),uShare:r(1),uTime:r(0),uCraters:r(i.craters??0),uRays:r(i.rays??0),uCracks:r(i.cracks??0),uVents:r(i.vents??0),uPatch:r(i.patch??1.4),uEdge:r(i.edge??.3),uHeart:r(i.heart??0),uCaps:{value:{x:i.caps?.[0]??2,y:i.caps?.[1]??2}}},u=i.mapped&&n?be(Uint8Array.from(n.data,x=>Math.round(255*Math.max(0,x)/(n.maxValue??255))),n.width,n.height,_t):null;u&&Object.assign(u,{wrapS:kt,minFilter:Z,magFilter:Z,unpackAlignment:1,needsUpdate:!0}),i.caps?i.caps[1]>1&&(h.uCaps.value.y=-2):h.uCaps.value.y=-2;const p={MAPPED:u,CRATERS:i.craters,CRACKS:i.cracks,VENTS:i.vents,HEART:i.heart,CLOUDS:i.clouds},f=Object.fromEntries(Object.entries(p).filter(([,x])=>x).map(([x])=>[x,""])),w=new k(new j(e,128,80),new F({name:"far rock",defines:f,uniforms:{...h,uMap:{value:u}},vertexShader:Qe,fragmentShader:Xe,transparent:!0}));w.name="far-rock";const g=new m,P=new m;return w.onBeforeRender=(x,S,E)=>{const z=g.setFromMatrixPosition(E.matrixWorld).distanceTo(P.setFromMatrixPosition(w.matrixWorld))-e;h.uShare.value=Je(z/t,e/t),h.uTime.value=a()%1e5},{mesh:w,dispose:()=>(w.removeFromParent(),w.geometry.dispose(),w.material.dispose(),u?.dispose())}}const T={l1FromM:5e3,l2FromM:1700,lightPx:3,dotPx:4,nightSinElevation:Math.sin(-3*Math.PI/180),patchLiftM:1},es=["city","cosmoport"];function ss(i,e){return e?i>T.l1FromM?"L1":i>T.l2FromM?"L2":"L3":"L0"}function is(i,e){return i.dot(e)<T.nightSinElevation}const U=i=>i.split(":")[0],A=new m,ht=new ft;function os(i,e,t){const[s,a,n]=i.scale,l=i.kit==="box"?[-s/2,-a/2,-n/2]:i.kit==="dome"?[-s,0,-n]:i.kit==="vault"?[-s/2,0,-n]:[-s,-a/2,-n],o=i.kit==="box"?[s/2,a/2,n/2]:i.kit==="dome"?[s,a,n]:i.kit==="vault"?[s/2,a,n]:[s,a/2,n];ht.fromArray(i.quaternion);for(let c=0;c<8;c++)A.set(c&1?o[0]:l[0],c&2?o[1]:l[1],c&4?o[2]:l[2]).applyQuaternion(ht),A.x+=i.position[0],A.y+=i.position[1],A.z+=i.position[2],e.min(A),t.max(A)}const as=.5;function ns(i,e){const t=i.params.grade,s=i.parts.filter(r=>r.kit==="light"&&r.slot),a=s.map(r=>({position:[...r.position],slot:r.slot})),n=s.findIndex(r=>U(r.tag)==="mast"),l=a[n>=0?n:0],o=new Map;for(const r of i.parts){if(r.kit==="light"||r.kit==="collider"||U(r.tag).startsWith("pad"))continue;const h=U(r.tag),u=o.get(h)??{min:new m(1/0,1/0,1/0),max:new m(-1/0,-1/0,-1/0),slot:null};os(r,u.min,u.max),u.slot??=r.slot,o.set(h,u)}const c=[...o.values()].filter(r=>r.slot).map(r=>({center:r.min.clone().add(r.max).multiplyScalar(.5).toArray(),size:r.max.clone().sub(r.min).toArray(),slot:r.slot})),d=[...o.values()].filter(r=>r.slot);for(const r of a){const[h,u,p]=r.position;for(const f of d)h>=f.min.x&&h<=f.max.x&&p>=f.min.z&&p<=f.max.z&&u>=f.min.y&&u<=f.max.y&&(r.position[1]=Math.max(r.position[1],f.max.y+as))}return{grade:t,lights:a,beacon:t==="outpost"&&l?l:null,massing:c,pads:i.pads.map(r=>({center:[...r.center],radiusM:r.radiusM})),patchRadiusM:e/2}}const rs="tmpl.panel",ls="tmpl.metal",cs=new m,us=new m,mt=new m,O=new m;function hs(i,e){const t=e.unitsPerMetre,s=new D;s.name="settlement:orbit-lod",s.position.copy(e.frame.origin),s.quaternion.copy(e.frame.quaternion),s.scale.setScalar(t);const a=new R,n=i.beacon?[i.beacon,...i.lights.filter(v=>v!==i.beacon)]:i.lights,l=new Float32Array(n.length*3),o=new Float32Array(n.length*3);n.forEach((v,y)=>{l.set(v.position,y*3),a.setHex(b(v.slot)),o.set([a.r,a.g,a.b],y*3)});const c=new $;c.setAttribute("position",new I(l,3)),c.setAttribute("color",new I(o,3)),c.computeBoundingSphere();const d=new tt({size:T.lightPx,sizeAttenuation:!1,vertexColors:!0,depthWrite:!1}),r=new et(c,d);r.name="settlement:lights",r.frustumCulled=!1,s.add(r);let h=null;const u=[c,d];if(es.includes(i.grade)){const v=new $;v.setAttribute("position",new I(new Float32Array([0,0,0]),3));const y=new tt({size:T.dotPx,sizeAttenuation:!1,color:b("tmpl.glow.warm"),depthWrite:!1});h=new et(v,y),h.name="settlement:dot",h.frustumCulled=!1,s.add(h),u.push(v,y)}const p=Nt(Wt),f=new At(i.patchRadiusM,32).rotateX(-Math.PI/2).translate(0,T.patchLiftM,0),w=H({color:b(rs),gradientMap:p,polygonOffset:!0,polygonOffsetFactor:-1,polygonOffsetUnits:-1}),g=new k(f,w);g.name="settlement:patch",s.add(g),u.push(p,f,w);const P=new Tt(1,1,1),x=H({gradientMap:p}),S=new st(P,x,Math.max(1,i.massing.length));S.count=i.massing.length;const E=new pt,z=new ft;i.massing.forEach((v,y)=>{S.setMatrixAt(y,E.compose(new m(...v.center),z,new m(...v.size))),S.setColorAt(y,a.setHex(b(v.slot)))}),S.name="settlement:massing",S.computeBoundingSphere();const Y=new Rt(1,1,.5,24),K=H({color:b(ls),gradientMap:p}),L=new st(Y,K,Math.max(1,i.pads.length));L.count=i.pads.length,i.pads.forEach((v,y)=>L.setMatrixAt(y,E.compose(new m(...v.center),z,new m(v.radiusM,1,v.radiusM)))),L.name="settlement:pads",L.computeBoundingSphere(),s.add(S,L),u.push(P,x,Y,K);const wt=e.lightsOn!==!1,N={group:s,data:i,lights:r,dot:h,state:{level:"L1",night:!1,lights:0,massing:!1,patch:!0},apply(v,y){O.copy(e.frame.origin),mt.copy(O).normalize();const M=ss(cs.subVectors(v,O).length()/t,v.length()<=e.soiRadius),Q=is(mt,us.subVectors(y,O).normalize()),X=wt&&Q,J=X?M==="L1"&&i.beacon?1:M==="L1"||M==="L2"?n.length:0:0;c.setDrawRange(0,J),h&&(h.visible=X&&M==="L0");const W=M==="L2";return S.visible=W,L.visible=W,g.visible=M==="L1"||M==="L2",N.state={level:M,night:Q,lights:J+(h?.visible?1:0),massing:W,patch:g.visible},N.state},dispose(){s.removeFromParent(),S.dispose(),L.dispose();for(const v of u)v.dispose();s.clear()}};return N}const V=new m,dt=new m;function ms(i){const e=()=>i.group.parent,t=(s,a,n)=>{const l=e();l&&(n.getWorldPosition(V),l.worldToLocal(V),l.worldToLocal(dt.set(0,0,0)),i.apply(V,dt))};i.lights.onBeforeRender=t}const ds=Vt,G=Ut,ps={id:"system",unitsPerMetre:$t,detailBudget:{sphereSegments:32,maxInstances:4e3,shadowMapSize:0},retained:["*"],impostors:"none",enterAt:1/0,exitAt:1/0};class fs{params;scene=new Pt;camera;eye;reach;sunIntensity;sunColour;nearGround=null;farAir=null;photo=null;active=!1;simTime=0;star;planets;smallMoons;farRocks=[];settlementLods;lastState;tracker=new ce(He);streamer;service;ownsService;bandListeners=new Set;attractorList;clock;frames;pose=Gt();riders=new Map;stationAtt=null;constructor(e={}){this.clock=e.clock,this.frames=new ie(e.planets??G,e.stations??e.station),this.ownsService=!e.buildService,this.service=e.buildService??new ne,this.streamer=new Ue(this.service,{evict:e.evict}),this.params=e.params??ps,this.star=e.star??ds;const t=this.params.unitsPerMetre;this.params.detailBudget.sphereSegments,this.reach=Oe(this.star,e.planets??G,e.station?.parent,t),this.camera=new Et(60,e.aspect??16/9,.01,this.reach.systemFarU),this.eye=this.camera,this.scene.background=new R(329226),this.scene.add(new zt(16777215,.08));const s=new Bt(b("sky.farSun"),3,0,0);s.name="sun-light",this.sunIntensity=s.intensity,this.sunColour=s.color,this.scene.add(s);const a=new k(new j(this.star.radiusM*t,96,64),new Ct({color:this.star.colour}));Be(a.material,this.star.radiusM*t),a.name=this.star.id,e.ground&&a.add(ze(a.material.color,this.star.radiusM*t)),this.scene.add(a);const n=(o,c)=>{const d=Xt(o,t),r=Jt(o,t),h=new D;h.name=o.id,this.scene.add(h);const u=this.makeOrbitLine(o);this.scene.add(u),c&&this.moonPaths.push({path:u,of:c});const p=e.ground&&new Ge(o.id,r,t,!!o.airless,fe(o),e.ground,s.color,o.picture==="moon");if(o.gas){const g=Ke(o,t);this.giants.push({giant:g,of:h}),this.scene.add(g.group)}else this.streamer.add(o.id,r,o.seed,d,h,p&&(g=>p.dress(g)));const f=Ze(o.id,!!e.ground&&!o.gas);if(f){const g=ts(f,(r.radius+r.maxHeight)*1.0005,t,o.seed,()=>this.simTime,d.heightmap);h.add(g.mesh),this.farRocks.push(g)}const w={id:o.id,position:h.position,radius:r.radius,soiRadius:r.soiRadius};return{stub:o,desc:r,group:h,pos:[0,0,0],velocity:new m,body:w,parent:c}},l=(e.planets??G).map(o=>n(o));this.planets=[...l,...l.flatMap(o=>jt(o.stub).map(c=>n(c,o)))],this.smallMoons=l.flatMap(o=>(o.stub.smallMoons??[]).map(c=>de(c,t,o.desc.soiRadius)));for(const o of this.smallMoons)this.scene.add(o.group);if(this.settlementLods=(e.settlements??[]).flatMap(o=>{const c=this.planets.find(f=>Yt[f.stub.id]===o.body);if(!c)return[];const d=Me({grade:o.grade,seed:o.seed,profile:o.profile,entranceDeg:o.entranceDeg}),r=c.desc.flats?.find(f=>f.id===o.id),h=Le(o.latDeg,o.lonDeg).normalize(),u=_e(o.latDeg,o.lonDeg,r?r.levelRadiusM:c.desc.surfaceRadiusAt(h)),p=hs(ns(d,Kt[o.grade][o.profile]),{frame:u,unitsPerMetre:t,soiRadius:c.desc.soiRadius});return p.group.name=`settlement:${o.id}`,ms(p),c.group.add(p.group),[{siteId:o.id,bodyId:c.stub.id,lod:p}]}),this.tracker.on(o=>{this.streamer.handle(o);for(const c of this.bandListeners)c(o)}),this.attractorList=[{id:this.star.id,kind:"star",position:a.position,radius:this.star.radiusM*t,surfaceRadius:this.star.radiusM*t,mu:0,velocity:new m},...this.planets.filter(o=>!o.parent).map(o=>({id:o.stub.id,kind:"planet",position:o.group.position,radius:o.desc.radius,surfaceRadius:o.desc.radius+o.desc.maxHeight,soiRadius:o.desc.soiRadius,mu:o.desc.G*o.desc.mass,velocity:o.velocity}))],e.station){const o=Math.hypot(...ae(e.station.id).ports[0].marker.position.filter((c,d)=>d!==1));this.stationAtt={id:e.station.id,kind:"station",position:new m,radius:o*t,surfaceRadius:o*t,mu:We(e.station)*t*t*t,velocity:new m,softeningM:De*t}}this.scene.add(this.makeStarfield(Math.min(3e3,this.params.detailBudget.maxInstances))),this.lastState={simTime:0,camera:{position:[0,0,0],quaternion:[0,0,0,1]}},this.placeBodies()}enter(e){const t=this.params.unitsPerMetre;this.simTime=this.clock?.sky??e.simTime;const[s,a,n]=e.camera.position;this.camera.position.set(s*t,a*t,n*t),this.camera.quaternion.fromArray(e.camera.quaternion),this.camera.updateMatrixWorld(),this.placeBodies(),this.tracker.resetMotion(),this.updateDetail(0),this.active=!0}timeScale=1;tick(e){if(this.active&&(this.sky!==B.changes&&(this.placeBodies(),this.tracker.resetMotion(),e>0||this.updateDetail(0)),e>0)){this.simTime=this.clock?this.clock.sky:this.simTime+e*this.timeScale;for(const t of this.planets)t.velocity.copy(t.group.position);this.stationAtt?.velocity.copy(this.stationAtt.position),this.placeBodies();for(const t of this.planets)t.velocity.subVectors(t.group.position,t.velocity).divideScalar(e);this.stationAtt?.velocity.subVectors(this.stationAtt.position,this.stationAtt.velocity).divideScalar(e),this.updateDetail(e)}}get isActive(){return this.active}attractors(){return this.attractorList}stationAttractor(){return this.stationAtt}descriptor(e){return this.planets.find(t=>t.stub.id===e)?.desc}planetLevels(){return Object.fromEntries(this.planets.filter(e=>!e.stub.gas).map(e=>[e.stub.id,this.streamer.levelOf(e.stub.id)]))}planetDetail(){return this.planets.filter(e=>!e.stub.gas).map(e=>({id:e.stub.id,...this.streamer.detail(e.stub.id),proximity:this.tracker.get(e.stub.id)}))}streamerStats(){return this.streamer.stats()}onBand(e){return this.bandListeners.add(e),()=>this.bandListeners.delete(e)}resetMotion(){this.tracker.resetMotion()}exit(){return this.active&&(this.lastState=this.captureState(),this.active=!1),this.lastState}describe(){const e=this.params.unitsPerMetre,t=[{id:this.star.id,kind:"star",radiusM:this.star.radiusM,positionM:[0,0,0]},...this.planets.map(s=>({id:s.stub.id,kind:"planet",radiusM:s.stub.radiusM,positionM:[s.pos[0]/e,s.pos[1]/e,s.pos[2]/e]}))];return{id:this.params.id,params:this.params,active:this.active,simTime:this.simTime,bodies:t}}dispose(){for(const e of this.settlementLods)e.lod.dispose();for(const e of this.smallMoons)e.dispose();for(const e of this.farRocks)e.dispose();for(const{giant:e}of this.giants)e.dispose();this.active=!1,this.bandListeners.clear(),this.streamer.dispose(),this.ownsService&&this.service.dispose(),this.scene.traverse(e=>{const t=e;t.geometry?.dispose();const s=t.material;Array.isArray(s)?s.forEach(a=>a.dispose()):s?.dispose()}),this.scene.clear()}updateDetail(e){this.tracker.update({position:this.eye.position,fovDeg:this.eye.fov},this.planets.map(t=>t.body),e)}captureState(){const e=this.params.unitsPerMetre,t=this.camera.position,s=this.camera.quaternion;return{simTime:this.simTime,camera:{position:[t.x/e,t.y/e,t.z/e],quaternion:[s.x,s.y,s.z,s.w]}}}ride(e,t){if(!this.frames.frame(t))throw new Error(`no frame "${t}"`);return this.riders.set(e,t),this.placeRider(e,t),()=>void this.riders.delete(e)}placeRider(e,t){const s=this.frames.pose(t,this.simTime,this.pose);e.position.copy(s.position).multiplyScalar(this.params.unitsPerMetre),e.quaternion.copy(s.quaternion)}sky=-1;placeBodies(){const e=this.params.unitsPerMetre;if(this.sky!==B.changes){this.sky=B.changes;for(const{line:t,id:s}of this.orbitLines){const a=B.of(s);a?t.quaternion.fromArray(a.turn):t.quaternion.identity()}}for(const[t,s]of this.riders)this.placeRider(t,s);this.stationAtt&&this.stationAtt.position.copy(this.frames.pose(this.stationAtt.id,this.simTime,this.pose).position).multiplyScalar(e);for(const t of this.planets){const s=this.frames.pose(t.stub.id,this.simTime,this.pose).position.multiplyScalar(e);t.pos[0]=s.x,t.pos[1]=s.y,t.pos[2]=s.z,t.group.position.copy(s),t.group.rotation.y=oe(t.stub,this.simTime)}for(const{path:t,of:s}of this.moonPaths)t.position.copy(s.group.position);for(const t of this.smallMoons)this.placeRider(t.group,t.group.name);for(const{giant:t,of:s}of this.giants)t.group.position.copy(s.position),t.update(this.simTime)}giants=[];orbitLines=[];moonPaths=[];makeOrbitLine(e){const t=this.params.unitsPerMetre,s=256,a=new Float32Array(s*3),n=[0,0,0];for(let c=0;c<s;c++)Qt(e.orbit,e.orbit.period*c/s,n),a.set([n[0]*t,n[1]*t,n[2]*t],c*3);const l=new $;l.setAttribute("position",new Ot(a,3));const o=new Ft(l,new Dt({color:e.colour,transparent:!0,opacity:.35}));return o.name=`${e.id}-orbit`,o.userData.insideHidden=!0,this.orbitLines.push({line:o,id:e.id}),o}makeStarfield(e){const t=qt(e,this.reach.shellU);return t.matrixAutoUpdate=!1,t.matrixWorldAutoUpdate=!1,t.onBeforeRender=(s,a,n)=>{t.matrixWorld.makeTranslation(n.matrixWorld.elements[12],n.matrixWorld.elements[13],n.matrixWorld.elements[14])},t}}const vs="system";async function Us(i){return(await gs(i)).layer}function gs(i){const e=i.profileStamp();return i.part(vs,async()=>{const[t,{mountFarCities:s},{mountFarGiza:a},{mountFarEarth:n}]=await Promise.all([i.profile(),q(()=>import("./farCities-CBAJ4JkD.js"),__vite__mapDeps([0,1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16,17,18,19,20,21,22,23,24,25,26])),q(()=>import("./gizaFar-DE4Qm1P-.js"),__vite__mapDeps([27,2,4,9,10,11,3,12,13,14,15,28,17,6,0,1,5,7,8,16,18,19,20,21,22,23,24,25,26])),q(()=>import("./farEarth-6hrZgIWf.js"),__vite__mapDeps([29,30,2,31,10,11,3,12,13,14,15,32,33,34,35,17,4,1,36,37,19,38,39,40,41,42,43,44])),Te(se().planets)]),l=new re,o=Zt.filter(r=>r.profile===t.grade&&xt(r)),c=new fs({buildService:l,star:t.star,planets:t.planets,station:t.station,stations:Ae(t),clock:i.clock,settlements:o,ground:{look:ke(t.grade),weather:Re(t.planets,()=>i.clock.sky)}}),d=n(c,i.clock);return{layer:c,service:l,earth:d,far:s(c),giza:a(c)}},({layer:t,service:s,earth:a,far:n,giza:l})=>(l?.dispose(),n.dispose(),a?.dispose(),t.dispose(),s.dispose()),e)}export{Us as a,gs as s};
