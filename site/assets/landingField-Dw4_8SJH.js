import{M as st,Q as G,E as it,V as _,b3 as nt,j as H,e as O,aZ as rt,x as lt,aT as j,B as D,b as K,W as Y,P as at,G as L,l as Q,n as ut,O as ct,J as ft,b7 as ht,K as dt,C as ot,a1 as pt,S as mt,f as vt}from"./three.module-DUBrTe6N.js";import{S as gt}from"./buildCity-BOiUMwpX.js";import{s as yt}from"./stand-D-ISG1BT.js";import{A as wt}from"./generatePlanet-BObXXpZG.js";import{p as W,a as V}from"./palette-e-tnFoMu.js";const q={points:3200,edges:.86,tallM:15,wideM:17,leastM:22,seenM:1700},E=r=>{const e=Math.sin((r+1)*78.233)*43758.5453;return e-Math.floor(e)},xt=r=>r.parts.reduce((e,t)=>Math.max(e,t.up+t.size[1]),0);function Mt(r,e){const t=e.filter(a=>a.parts.length>5&&xt(a)>q.leastM),i=new Set;return r.map(a=>{const l=t.map(s=>({l:s,d:Math.hypot(s.e-a.e,s.n-a.n)})).filter(s=>s.d<q.seenM).sort((s,f)=>s.d-f.d),h=l.find(s=>!i.has(s.l.place))??l[0];return h?(i.add(h.l.place),h.l):null})}const X=new Map;function bt(r){let e=X.get(r);if(!e){const t=gt[r](),i=t.index?t.toNonIndexed():t,a=new nt(t,24);X.set(r,e={lines:Float32Array.from(a.attributes.position.array),faces:Float32Array.from(i.attributes.position.array)}),t.dispose(),a.dispose()}return e}function Tt(r,e=q.points){const t=new st,i=new G,a=new _,l=new _,h=new _,s=new _,f=new _,u=new _,g=new G,y=[],T=[],w=[],b=[];let[S,c]=[0,0];for(const n of r.parts){i.setFromEuler(new it(0,-n.turnDeg*Math.PI/180,0)),n.tipDeg&&i.multiply(g.setFromAxisAngle(a.set(0,0,1),-n.tipDeg*Math.PI/180)),t.compose(f.set(n.e,n.up,-n.n),i,u.set(...n.size));const M=bt(n.shape);for(let x=0;x<M.lines.length;x+=6)l.fromArray(M.lines,x).applyMatrix4(t),h.fromArray(M.lines,x+3).applyMatrix4(t),y.push(...l.toArray(),...h.toArray()),T.push(S+=l.distanceTo(h));for(let x=0;x<M.faces.length;x+=9)l.fromArray(M.faces,x).applyMatrix4(t),h.fromArray(M.faces,x+3).applyMatrix4(t),s.fromArray(M.faces,x+6).applyMatrix4(t),w.push(...l.toArray(),...h.toArray(),...s.toArray()),b.push(c+=f.subVectors(h,l).cross(a.subVectors(s,l)).length())}const d=(n,M)=>{let[x,z]=[0,n.length-1];for(;x<z;){const B=x+z>>1;n[B]<M?x=B+1:z=B}return x},o=new Float32Array(e*3),p=Math.round(e*q.edges);for(let n=0;n<e;n++){if(n<p){const M=d(T,(n+E(n))/p*S)*6;l.fromArray(y,M).lerp(h.fromArray(y,M+3),E(n*3+1))}else{const M=d(b,E(n*3+2)*c)*9;let[x,z]=[E(n*5+3),E(n*7+4)];x+z>1&&(x=1-x,z=1-z),l.fromArray(w,M),h.fromArray(w,M+3).sub(l),s.fromArray(w,M+6).sub(l),l.addScaledVector(h,x).addScaledVector(s,z)}l.toArray(o,n*3)}let[m,v,A,N,F,P]=[1/0,-1/0,1/0,-1/0,1/0,-1/0];for(let n=0;n<o.length;n+=3)m=Math.min(m,o[n]),v=Math.max(v,o[n]),A=Math.min(A,o[n+1]),N=Math.max(N,o[n+1]),F=Math.min(F,o[n+2]),P=Math.max(P,o[n+2]);const U=Math.min(q.tallM/(N-A||1),q.wideM/(Math.hypot(v-m,P-F)||1));for(let n=0;n<o.length;n+=3)o[n]=(o[n]-(m+v)/2)*U,o[n+1]=(o[n+1]-A)*U,o[n+2]=(o[n+2]-(F+P)/2)*U;return o}const k={shaftM:15,wallM:1.7,beaconM:170,beaconWideM:13,band:[.31,6.6,3],sparks:150,sparksM:19,figureM:9.6,rings:[[.52,2.6],[.33,5.2],[.2,7.4]]},I=`
uniform float uT; uniform float uR; uniform float uNight; uniform float uNear; uniform vec3 uLight; uniform vec3 uCore; uniform vec3 uWarn; uniform float uState;
float hash( vec2 p ) { return fract( sin( dot( p, vec2( 41.3, 289.1 ) ) ) * 43758.5453 ); }
float noise( vec2 p ) { vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f ); return mix( mix( hash( i ), hash( i + vec2( 1.0, 0.0 ) ), f.x ), mix( hash( i + vec2( 0.0, 1.0 ) ), hash( i + 1.0 ), f.x ), f.y ); }
// long calm, then some uneven tenths of a second in which it does not hold
float burst() { return step( 0.9 - 0.1 * uNear, hash( vec2( floor( uT * 0.9 ), 3.0 ) ) ) * step( 0.35, hash( vec2( floor( uT * 7.0 ), 7.0 ) ) ); }
`,St=`${I}
uniform vec2 uHer; varying vec2 vAt;
const float TAU = 6.2831853;
// a line no thinner than the picture can show: farther off it grows dim, not ragged
float line( float d, float w ) { float f = fwidth( d ) * 0.75, k = max( w, f ); return ( 1.0 - smoothstep( k - f * 0.5, k + f, abs( d ) ) ) * min( 1.0, w / k * 1.4 ); }
float arcs( float a, float n, float fill, float turn ) { float x = fract( a / TAU * n + turn ); return smoothstep( 0.0, 0.012, x ) * ( 1.0 - smoothstep( fill, fill + 0.012, x ) ); }
void main() {
  float b = burst(), row = floor( vAt.y / 0.5 ), slip = ( hash( vec2( row, floor( uT * 13.0 ) ) ) - 0.5 ) * step( 0.55, hash( vec2( row, floor( uT * 7.0 ) ) ) ) * 2.6 * b;
  vec2 p = vAt + vec2( slip, 0.0 );
  float r = length( p ), q = r / uR, a = atan( p.y, p.x ) + 3.14159265, t = uT * ( 1.0 + 1.5 * uNear );
  float near = 1.0 - smoothstep( 0.1, 0.5, fwidth( r ) ); // the small work only where it can be seen
  // from close by a broad piece of light is made of fine rows, not of paint
  float close = 1.0 - smoothstep( 0.03, 0.12, fwidth( vAt.x ) + fwidth( vAt.y ) ), rows = mix( 1.0, 0.35 + 0.9 * smoothstep( 0.35, 0.65, abs( fract( ( p.x + p.y ) * 3.2 - uT * 0.25 ) - 0.5 ) * 2.0 ), close );
  float g = 0.0;
  g += line( r - uR * 0.965, 0.09 ) * 1.0;
  g += line( r - uR * 0.925, 0.5 ) * step( 0.6, fract( a / TAU * 144.0 ) ) * 0.5 * near * rows;
  g += line( r - uR * 0.845, 0.34 ) * arcs( a, 5.0, 0.62, t * 0.012 ) * 0.42 * rows;
  g += line( r - uR * 0.80, 0.05 ) * 0.8 + line( r - uR * 0.785, 0.05 ) * arcs( a, 3.0, 0.8, - t * 0.02 );
  // small fields of work, lit and unlit, as a board's
  float sec = floor( a / TAU * 72.0 + t * 0.12 ), ringN = floor( ( q - 0.63 ) / 0.03 ), cell = hash( vec2( sec, ringN ) );
  float inCells = step( 0.63, q ) * step( q, 0.75 ), edge = step( 0.12, fract( a / TAU * 72.0 + t * 0.12 ) ) * step( 0.2, fract( ( q - 0.63 ) / 0.03 ) );
  g += inCells * edge * step( 0.62, cell ) * ( 0.16 + 0.34 * step( 0.93, hash( vec2( sec + floor( uT * 3.0 ), ringN ) ) ) ) * mix( 0.5, 1.0, near ) * rows;
  g += line( r - uR * 0.58, 0.07 ) * 0.9;
  g += line( r - uR * 0.52, 0.16 ) * arcs( a, 3.0, 0.45, - t * 0.05 ) * 1.1;
  g += line( r - uR * 0.43, 0.05 ) * step( 0.5, fract( a / TAU * 60.0 + t * 0.4 ) );
  g += line( r - uR * 0.335, 0.2 ) * arcs( a, 2.0, 0.72, t * 0.08 ) * 0.8;
  g += line( r - uR * 0.24, 0.09 ) * 1.2;
  // four marks towards the middle, where she is to stand
  float cross_ = min( abs( p.x ), abs( p.y ) ); g += line( cross_, 0.06 ) * step( 0.27, q ) * step( q, 0.42 ) * 0.9;
  // a pulse goes out from the middle; for one who comes it goes in
  float wave = fract( uT * 0.22 ), front = mix( wave, 1.0 - wave, step( 0.02, uNear ) );
  g += exp( - pow( ( q - front ) / 0.035, 2.0 ) ) * ( 1.0 - wave ) * 0.35;
  float core = exp( - q * q * 34.0 ) * ( 0.75 + 0.1 * sin( uT * 2.1 ) ) * ( 1.0 - 0.6 * uNear ), haze = exp( - q * q * 4.0 ) * 0.1;
  // off the middle, a line from her to it
  float len = length( uHer ), off = uNear * smoothstep( 3.0, 6.0, len ) * step( len, uR * 2.5 );
  vec2 way = uHer / max( len, 0.01 ); float along = dot( p, way ), across = length( p - way * clamp( along, 0.0, len ) );
  float lead = off * line( across, 0.16 ) * step( 0.4, fract( along * 0.5 + uT * 2.0 ) );
  float shown = 1.0 - smoothstep( uR * 0.975, uR * 0.985, length( vAt ) );
  g *= 1.0 - 0.35 * b * hash( vec2( row, floor( uT * 19.0 ) ) );
  vec3 light = uLight * ( g * 1.15 + haze ) + uCore * ( core * 1.2 + g * g * 0.35 ) + uWarn * lead * 1.4;
  // where the rows slip the colours part
  light += vec3( light.b, 0.0, light.b * 0.4 ) * b * step( 0.01, abs( slip ) ) * 0.4;
  gl_FragColor = vec4( light * shown * mix( 1.0, 1.25, uNight ), clamp( 0.25 * core + 0.2 * g, 0.0, 0.5 ) * shown );
  #include <colorspace_fragment>
}`,At=`${I}
uniform float uWall; varying vec2 vUv2; varying float vFace;
void main() {
  float v = vUv2.y, x = vUv2.x, b = burst();
  float streak = noise( vec2( x * mix( 46.0, 150.0, uWall ), v * 1.6 - uT * 0.5 ) ), fine = noise( vec2( x * 190.0, v * 3.0 - uT * 1.2 ) );
  float shaft = pow( 1.0 - v, 1.7 ) * ( 0.25 + 0.85 * streak * streak + 0.35 * step( 0.8, fine ) * ( 1.0 - v ) ) * ( 1.0 - uNear ) * 0.24;
  float wall = pow( 1.0 - v, 2.4 ) * ( 0.3 + 0.5 * step( 0.5, fract( x * 144.0 ) ) * step( v, 0.45 ) + 0.4 * streak ) * ( 0.45 + 0.4 * uNear );
  float scan = 0.82 + 0.18 * sin( v * 210.0 - uT * 9.0 ), k = mix( shaft, wall, uWall ) * scan * ( 1.0 - 0.5 * b * hash( vec2( floor( v * 24.0 ), floor( uT * 15.0 ) ) ) );
  k *= mix( 0.35 + 0.65 * vFace, 1.0, uWall ); // round, not flat
  gl_FragColor = vec4( mix( uLight, uCore, ( 1.0 - v ) * 0.35 ) * k * mix( 1.0, 1.3, uNight ), k * 0.35 );
  #include <colorspace_fragment>
}`,J="varying vec2 vUv2; varying float vFace; void main() { vUv2 = uv; vec4 at = modelViewMatrix * vec4( position, 1.0 ); vFace = abs( dot( normalize( normalMatrix * normal ), normalize( at.xyz ) ) ); gl_Position = projectionMatrix * at; }",_t=`${I}
uniform float uK; varying vec2 vAt;
void main() {
  float a = atan( vAt.y, vAt.x ) / 6.2831853 + 0.5, dots = step( 0.45, fract( a * ( 40.0 + 20.0 * uK ) + uT * ( 0.5 - 0.35 * uK ) ) ), gap = step( 0.16, fract( a * 2.0 - uT * 0.03 * ( 1.0 + uK ) ) );
  float k = dots * gap * ( 1.0 - 0.8 * uNear ) * ( 0.75 - 0.4 * burst() );
  gl_FragColor = vec4( mix( uLight, uCore, 0.25 ) * k, k * 0.4 );
  #include <colorspace_fragment>
}`,kt="uniform float uT; uniform float uK; varying vec2 vAt; void main() { vAt = position.xz; vec3 p = position; p.y += 0.28 * sin( uT * 0.7 + uK * 2.1 ); gl_Position = projectionMatrix * modelViewMatrix * vec4( p, 1.0 ); }",Ct=`
uniform float uT; uniform float uR; uniform float uNear; uniform float uTall; attribute vec4 seed; varying float vK;
void main() {
  float rise = fract( seed.x + uT * ( 0.03 + 0.05 * seed.y ) ), a = seed.z * 6.2831853 + uT * 0.05 * ( seed.y - 0.5 ), r = uR * mix( 0.12 + 0.3 * seed.w, 0.9, step( 0.8, seed.y ) );
  vec4 at = modelViewMatrix * vec4( cos( a ) * r, rise * uTall * ( 0.35 + 0.65 * seed.w ), sin( a ) * r, 1.0 );
  vK = smoothstep( 0.0, 0.08, rise ) * pow( 1.0 - rise, 1.3 ) * ( 1.0 - 0.75 * uNear ) * ( 0.6 + 0.4 * sin( uT * 5.0 * ( 0.4 + seed.y ) + seed.z * 40.0 ) );
  gl_Position = projectionMatrix * at;
  gl_PointSize = clamp( ( 0.16 + 0.34 * seed.w * seed.w ) * projectionMatrix[1][1] * 520.0 / max( 1.0, - at.z ), 1.5, 26.0 );
}`,Nt=`
uniform vec3 uLight; uniform vec3 uCore; varying float vK;
void main() { float d = length( gl_PointCoord - 0.5 ) * 2.0, k = vK * ( exp( - d * d * 7.0 ) * 0.7 + smoothstep( 0.3, 0.05, d ) ) * step( d, 1.0 ); gl_FragColor = vec4( mix( uLight, uCore, smoothstep( 0.5, 0.0, d ) ) * k, k * 0.4 );
  #include <colorspace_fragment>
}`,Ft=`${I}
uniform float uFoot; uniform float uHigh; varying float vK;
void main() {
  float b = burst(), row = floor( position.y / 0.35 ), a = uT * 0.16, y = position.y / uHigh;
  float slip = ( hash( vec2( row, floor( uT * 13.0 ) ) ) - 0.5 ) * step( 0.5, hash( vec2( row, floor( uT * 7.0 ) ) ) ) * 1.6 * b;
  vec3 p = vec3( cos( a ) * position.x + sin( a ) * position.z + slip, position.y + uFoot, cos( a ) * position.z - sin( a ) * position.x );
  vec4 at = modelViewMatrix * vec4( p, 1.0 );
  float scan = exp( - pow( ( y - fract( uT * 0.09 ) * 1.3 ) / 0.035, 2.0 ) ), size = 0.085 * projectionMatrix[1][1] * 520.0 / max( 1.0, - at.z );
  // one that would be under a pixel is a pixel, and dimmer: from afar it does not boil
  vK = ( 0.5 + 0.9 * scan + 0.25 * hash( vec2( position.x * 31.0 + position.z * 17.0, floor( uT * 3.0 ) ) ) ) * ( 1.0 - uNear ) * mix( 0.8, 1.15, uNight ) * ( 1.0 - 0.45 * b ) * min( 1.0, size * size / 2.6 + 0.12 );
  gl_Position = projectionMatrix * at;
  gl_PointSize = clamp( size, 1.6, 9.0 );
}`,zt=`
uniform vec3 uLight; uniform vec3 uCore; varying float vK;
void main() { float d = length( gl_PointCoord - 0.5 ) * 2.0, k = vK * ( 1.0 - smoothstep( 0.45, 1.0, d ) ); gl_FragColor = vec4( mix( uLight, uCore, 0.45 ) * k, k * 0.35 );
  #include <colorspace_fragment>
}`,Vt=`
uniform vec2 uSize; varying float vX; varying float vY;
void main() {
  vX = position.x * 2.0; vY = position.y;
  vec3 up = normalize( ( modelViewMatrix * vec4( 0.0, 1.0, 0.0, 0.0 ) ).xyz ), at = ( modelViewMatrix * vec4( 0.0, position.y * uSize.y, 0.0, 1.0 ) ).xyz, side = normalize( cross( up, - at ) );
  gl_Position = projectionMatrix * vec4( at + side * position.x * uSize.x, 1.0 );
}`,Pt=`${I}
varying float vX; varying float vY;
float sig( float y ) { return abs( sin( y * 61.0 - uT * 1.9 ) * sin( y * 23.0 + uT * 0.7 ) * sin( y * 9.0 - uT * 0.5 ) ) * 0.75 + 0.25 * noise( vec2( y * 260.0, floor( uT * 9.0 ) ) ) * abs( sin( y * 14.0 - uT * 0.8 ) ); }
void main() {
  float b = burst(), x = abs( vX ), f = fwidth( vX ), fade = pow( 1.0 - vY, 1.35 ) * smoothstep( 0.0, 0.035, vY );
  float glow = exp( - x * x * 5.0 ) * ( 1.0 - smoothstep( 0.75, 1.0, x ) ), edge = exp( - pow( ( x - 0.42 ) / 0.05, 2.0 ) ) * 0.35;
  float rows = 0.78 + 0.22 * sin( vY * 900.0 - uT * 6.0 ) * ( 1.0 - smoothstep( 0.2, 1.4, fwidth( vY * 900.0 ) ) );
  float s = sig( vY ) * 0.3 + 0.012, wave = 1.0 - smoothstep( s, s + max( 0.02, f * 1.5 ), x );
  float quiet = 1.0 - 0.7 * uNear, day = mix( 0.42, 1.0, uNight ), hold = 1.0 - 0.6 * b * hash( vec2( floor( vY * 40.0 ), floor( uT * 15.0 ) ) );
  float air = ( glow * 0.3 + edge * 0.35 ) * rows * fade, w = wave * fade * 0.85;
  vec3 light = uLight * air + mix( uCore, uWarn, 0.25 * step( 0.72, sig( vY + 0.3 ) ) ) * w;
  gl_FragColor = vec4( light * quiet * day * hold, ( air * 0.3 + w * 0.6 ) * quiet * hold );
  #include <colorspace_fragment>
}`,Ut=`${I}
uniform sampler2D uText; varying vec2 vUv2;
void main() {
  float b = burst(), row = floor( vUv2.y * 26.0 ), slip = ( hash( vec2( row, floor( uT * 13.0 ) ) ) - 0.5 ) * 0.05 * b;
  vec2 at = vec2( fract( vUv2.x * 3.0 - uT * 0.012 + slip ), vUv2.y );
  float cut = texture2D( uText, at ).r, fine = 1.0 - smoothstep( 0.25, 0.7, fwidth( vUv2.y * 26.0 ) );
  vec2 cell = fract( vec2( vUv2.x * 26.0 * 3.0 * 8.0, vUv2.y * 26.0 ) ) - 0.5;
  float lamp = mix( 0.62, ( 1.0 - smoothstep( 0.28, 0.5, length( cell ) ) ) * 1.35, fine );
  float rim = 1.0 - smoothstep( 0.0, 0.03, min( vUv2.y, 1.0 - vUv2.y ) ), k = ( cut * lamp + 0.05 + 0.4 * rim ) * ( gl_FrontFacing ? 1.0 : 0.16 ) * ( 1.0 - uNear ) * ( 1.0 - 0.4 * b );
  gl_FragColor = vec4( mix( uLight, uCore, cut * 0.75 ) * k, k * 0.7 );
  #include <colorspace_fragment>
}`;function Rt(r){const e=typeof document>"u"?null:document.createElement("canvas"),t=e&&(Object.assign(e,{width:1024,height:128}),e.getContext("2d"));if(!e||!t)return null;t.fillStyle=V("holo.core"),t.textAlign="center",t.textBaseline="middle",t.font="600 92px 'Bahnschrift', 'Segoe UI', system-ui, sans-serif","letterSpacing"in t&&(t.letterSpacing="12px"),t.fillText(r.toUpperCase(),512,68,900);const i=new ot(e);return i.anisotropy=8,i.wrapS=pt,i}class Ot{constructor(e,t,i,a,l=null){this.R=i,this.group.name=`pad-hologram:${e}`;const h={uT:a.t,uNight:a.night,uR:{value:i},uNear:this.near,uHer:this.her,uState:this.state,uLight:{value:new H(W("holo.light"))},uCore:{value:new H(W("holo.core"))},uWarn:{value:new H(W("holo.warn"))}},s=(c,d,o,p={},m=!1)=>{const v=new ut({name:`pad-${c}`,transparent:!0,depthWrite:!1,side:2,blending:dt,blendEquation:ht,blendSrc:ft,blendDst:ct,polygonOffset:m,polygonOffsetFactor:-12,polygonOffsetUnits:-48,uniforms:{...h,...p},vertexShader:d,fragmentShader:o});return this.made.push(v),v},f=(c,d)=>(c.renderOrder=d,this.made.push(c.geometry),this.low.add(c),c);f(new O(new rt(i,72).rotateX(-Math.PI/2),s("disc","varying vec2 vAt; void main() { vAt = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }",St,{},!0)),2).name=`landing-field:${e}`;const u=(c,d,o,p)=>f(new O(new j(d,c,o,64,1,!0).translate(0,o/2,0),s(p?"wall":"shaft",J,At,{uWall:{value:p}})),4);u(i*.17,i*.22,k.shaftM,0),u(i*.965,i*.965,k.wallM,1),k.rings.forEach(([c,d],o)=>f(new O(new lt(i*c-.07,i*c+.07,96).rotateX(-Math.PI/2).translate(0,d,0),s("hoop",kt,_t,{uK:{value:o}})),5));const[g,y,T]=k.band,w=Rt(t);w&&(this.made.push(w),f(new O(new j(i*g,i*g,T,96,1,!0).translate(0,y,0),s("band",J,Ut,{uText:{value:w}})),5));const b=new Float32Array(k.sparks*4).map((c,d)=>{const o=Math.sin((d+1)*127.1)*43758.5453;return o-Math.floor(o)}),S=new D().setAttribute("position",new K(new Float32Array(k.sparks*3),3)).setAttribute("seed",new K(b,4));if(f(new Y(S,s("sparks",Ct,Nt,{uTall:{value:k.sparksM}})),6).frustumCulled=!1,l?.length){const c=l.reduce((o,p,m)=>m%3===1?Math.max(o,p):o,.1),d=new Y(new D().setAttribute("position",new K(l,3)),s("figure",Ft,zt,{uFoot:{value:k.figureM},uHigh:{value:c}}));d.name="pad-figure",f(d,6).frustumCulled=!1}this.beacon=new O(new at(1,1,1,24).translate(0,.5,0),s("beacon",Vt,Pt,{uSize:{value:new Q(k.beaconWideM,k.beaconM)}})),this.made.push(this.beacon.geometry),this.beacon.renderOrder=3,this.beacon.frustumCulled=!1,this.group.add(this.low,this.beacon)}group=new L;her={value:new Q(1e3,1e3)};near={value:0};state={value:0};beacon;low=new L;made=[];dispose(){this.group.removeFromParent(),this.made.forEach(e=>e.dispose())}}const R={ground:null,at:new _,up:0},oe={ground:null,at:new _},C={upM:260,nearM:90,overM:.07,everyS:.25,seenM:900,beaconM:6e3,places:6,placesM:1600,apartDeg:32};function Z(r,e,t,i){const a=`${e} ${String(r).padStart(2,"0")}`;if(i)return{title:a,lines:[],state:2};if(!t)return{title:a,lines:[],state:0};const l=t.sinks>6&&t.up<60?"slower":t.off>12?`${Math.round(t.off)} m off`:"";return{title:a,lines:[`${t.up<10?t.up.toFixed(1):Math.round(t.up)} m`,l],state:1}}function qt(r,e){const t=[],i=e.map(a=>({p:a,d:Math.hypot(a.e-r.e,a.n-r.n),way:Math.atan2(a.e-r.e,a.n-r.n)})).filter(a=>a.d>45&&a.d<C.placesM).sort((a,l)=>a.d-l.d);for(const{p:a,d:l,way:h}of i){if(t.length>=C.places)break;t.some(s=>s.name===a.name||Math.abs(Math.atan2(Math.sin(s.way-h),Math.cos(s.way-h)))<C.apartDeg*Math.PI/180)||t.push({name:a.name,far:l<950?`${Math.round(l/10)*10} m`:`${(l/1e3).toFixed(1)} km`,way:h})}return t}const It=r=>Math.PI/2-Math.min(1.35,Math.max(0,r));class tt{constructor(e,t){this.w=e,this.h=t,this.long=e/t,this.canvas&&(this.canvas.width=e,this.canvas.height=t),this.map=this.canvas&&new ot(this.canvas),this.map&&(this.map.anisotropy=8,this.map.colorSpace=mt),this.mesh=new O(new at(1,1),new vt({map:this.map,transparent:!0,depthWrite:!1,fog:!1,side:2})),this.mesh.matrixAutoUpdate=!1,this.mesh.renderOrder=3}mesh;canvas=typeof document>"u"?null:document.createElement("canvas");map;was="";long;write(e,t){if(e===this.was)return;this.was=e;const i=this.canvas?.getContext("2d");!i||!this.map||(i.clearRect(0,0,this.w,this.h),i.textAlign="center",i.textBaseline="middle",t(i,this.w,this.h),this.map.needsUpdate=!0)}dispose(){this.mesh.geometry.dispose(),this.mesh.material.dispose(),this.map?.dispose()}}function $(r,e,t,i,a,l,h=300,s=.08){const f=y=>{r.font=`${h} ${y}px 'Bahnschrift', 'Segoe UI', system-ui, sans-serif`,"letterSpacing"in r&&(r.letterSpacing=`${(y*s).toFixed(1)}px`)};f(l);const u=Math.min(1,a/Math.max(1,r.measureText(e).width));u<1&&f(Math.floor(l*u));const g=r.fillStyle;r.shadowColor=V("tmpl.recess"),r.shadowBlur=l*u*.22,r.fillText(e,t,i),r.fillText(e,t,i),r.shadowColor=V("holo.light"),r.shadowBlur=l*u*.3,r.fillStyle=g,r.fillText(e,t,i),r.shadowBlur=0}class se{constructor(e,t,i,a,l=[],h=[]){this.layer=e,this.flat=t,this.city=a;const s=Mt(i,h);this.group.name="landing-fields",this.group.userData.fields=this,this.pads=i.map((f,u)=>{const g=f.acrossM/2-3,y=yt(t,e.desc.radius,f.e,f.n,C.overM),T=new Ot(f.id,Z(u+1,a,null,!1).title,g,{t:this.at,night:this.night},s[u]?Tt(s[u]):null);T.group.position.copy(y.position),T.group.quaternion.copy(y.quaternion),T.group.updateMatrixWorld();const w=new tt(1024,384),b=qt(f,l).map(o=>{const p=new tt(640,150);return p.write(o.name,(m,v,A)=>{m.fillStyle=V("holo.core"),$(m,o.name,v/2,A*.32,v-40,56,400,.04),m.fillStyle=V("holo.light"),$(m,o.far,v/2,A*.78,v-40,44,400,.06)}),{words:p,place:o}});w.mesh.name=`landing-words:${f.id}`,this.group.add(T.group,w.mesh,...b.map(o=>o.words.mesh));const S=new _(1,0,0).applyQuaternion(y.quaternion),c=new _(0,1,0).applyQuaternion(y.quaternion),d=new _(0,0,-1).applyQuaternion(y.quaternion);return{pad:f,field:T,says:w,round:b,told:"",R:g,ground:{position:y.position,east:S,north:d,up:c}}}),e.scene.add(this.group)}group=new L;pads;at={value:0};night={value:0};was=NaN;last={up:NaN,s:NaN,sinks:0};update(e,t,i,a){this.at.value=t%3600,this.night.value=i;const{ground:l,at:h}=R,s=l===this.layer?wt(this.flat,this.layer.desc.radius,h):null;if(!(Math.abs(t-this.was)<C.everyS)||!!s&&Math.abs(R.up-this.last.up)>.5||!!s!=!Number.isNaN(this.last.up)){const{up:u,s:g}=this.last;this.last={up:s?R.up:NaN,s:t,sinks:s&&t>g&&t-g<1&&(u-R.up)/(t-g)||0},this.was=t}this.pads.forEach((u,g)=>{const y=Math.hypot(u.pad.e-e.e,u.pad.n-e.n,e.up),T=y<C.seenM;u.field.group.visible=y<C.beaconM,u.field.low.visible=u.says.mesh.visible=T;for(const o of u.round)o.words.mesh.visible=T;if(!T)return;const w=u.field,b=!s&&!!a&&Math.hypot(a.e-u.pad.e,a.n-u.pad.n)<u.pad.acrossM/2,S=s?Math.hypot(s.e-u.pad.e,s.n-u.pad.n):1/0,c=!b&&s&&S<C.nearM&&R.up<C.upM?{off:S,up:R.up,sinks:this.last.sinks}:null;c?w.her.value.set(s.e-u.pad.e,-(s.n-u.pad.n)):b&&w.her.value.set(a.e-u.pad.e,-(a.n-u.pad.n)),w.near.value+=((c?1-Math.min(1,c.up/C.upM):b?.75:0)-w.near.value)*.1;const d=Z(g+1,this.city,c,b);w.state.value=d.state,u.told=[d.title,...d.lines].join("|"),u.says.write(u.told,(o,p,m)=>{const[v,A]=d.lines;v&&(o.fillStyle=V("holo.core"),$(o,v,p/2,m*.56,p-80,190,300,.02)),A&&(o.fillStyle=V("holo.warn"),$(o,A,p/2,m*.88,p-80,62,400)),o.fillStyle=V(v?"holo.light":"holo.core"),$(o,d.title,p/2,v?m*.16:m*.5,p-80,v?60:118,300,v?.12:.1)}),u.says.mesh.material.opacity=b?0:t*.9%7<.09?.45:.96,this.face(u,b||!!c)})}told(e){return this.pads[e]?.told??""}placesOf(e){return this.pads[e]?.round.map(t=>t.place)??[]}face(e,t){const{position:i,up:a,east:l,north:h}=e.ground,s=this.layer.camera,f=Et.copy(s.position).sub(i),u=Math.max(.3,f.dot(a)),g=$t.copy(f).addScaledVector(a,-f.dot(a)),y=g.length();y<1.5&&(g.copy(Bt.set(0,-1,0).applyQuaternion(s.quaternion)),g.addScaledVector(a,-g.dot(a))),g.normalize();const T=(o,p,m)=>{const v=Ht.copy(s.position).sub(p),A=v.dot(a),N=Kt.copy(v).addScaledVector(a,-A),F=N.length();F<1?N.copy(g):N.divideScalar(F);const P=It(Math.atan2(A,F)),U=Wt.crossVectors(a,N).normalize(),n=Lt.copy(N).multiplyScalar(-Math.cos(P)).addScaledVector(a,Math.sin(P)),M=m/o.long;o.mesh.matrix.makeBasis(Gt.copy(U).multiplyScalar(m),jt.copy(n).multiplyScalar(M),et.crossVectors(U,n)).setPosition(Yt.copy(p).addScaledVector(n,M/2)),o.mesh.matrixWorldNeedsUpdate=!0},w=y<e.R*1.05&&u<25,b=Qt.set(0,0,-1).applyQuaternion(s.quaternion);b.addScaledVector(a,-b.dot(a)).normalize();const S=Dt.copy(i),c=f.length(),d=Math.min(e.R*.95,Math.max(5,c*(t?.26:.2)));t?S.addScaledVector(g,-e.R*.55).addScaledVector(a,1):S.addScaledVector(a,w?5:9),T(e.says,S,d),t||(e.says.mesh.visible=!1);for(const{words:o,place:p}of e.round){const m=et.copy(l).multiplyScalar(Math.sin(p.way)).addScaledVector(h,Math.cos(p.way)),v=Math.min(e.R*.62,Math.max(3.4,c*.17));o.mesh.visible=c<320&&(!w||m.dot(b)>.35),o.mesh.visible&&T(o,Xt.copy(i).addScaledVector(m,e.R*.93).addScaledVector(a,1.9),v)}}dispose(){this.group.removeFromParent();for(const e of this.pads)e.field.dispose(),e.says.dispose(),e.round.forEach(t=>t.words.dispose())}}const[Et,$t,Bt,Ht,Kt,Wt,Lt,Gt,jt,Dt,et,Yt,Qt,Xt]=Array.from({length:14},()=>new _);export{C as F,oe as H,se as L,R as a};
