import{j as o,n as c,q as l,l as d,V as m,e as u,r as f}from"./three.module-D6bGCKP-.js";import{p as r}from"./palette-D1ltlqD1.js";const s=i=>({zenith:r(`sky.${i}.zenith`),band:r(`sky.${i}.band`),cloud:r(`sky.${i}.cloud`)});function h(i){switch(i){case"street":return s("street");case"opening.wake":case"opening.lab":return s("opening");case"zoo.exhibit":return s("zoo");case"reception.evening":return s("reception");case"concert.house":case"concert.defy":return s("concert");case"concert.confirm":return s("confirm")}}function z(i,e){const t=Math.min(1,Math.max(0,(i.dot(e)+.15)/.4));return t*t*(3-2*t)}const v=[.018,.007],p=1.5,y=1e3,x=`
  varying vec3 vDir;
  void main() {
    vDir = position;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }`,b=`
  uniform vec3 zenith;
  uniform vec3 band;
  uniform vec3 cloud;
  uniform vec3 up;
  uniform float day;
  uniform float time;
  uniform vec2 wind;
  varying vec3 vDir;
  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float vnoise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
  }
  void main() {
    vec3 d = normalize(vDir);
    float h = dot(d, up);
    // Painted bands, band → zenith in five flat steps (P4), wider near the horizon.
    float q = floor(pow(clamp(h, 0.0, 1.0), 0.55) * 5.0) / 4.0;
    vec3 sky = mix(band, zenith, clamp(q, 0.0, 1.0));
    // Past the horizon (beyond the planet's limb) the band falls off to the zenith colour.
    if (h < 0.0) sky = mix(band, zenith, clamp(-h * 3.0, 0.0, 1.0));
    // Clouds on a sky plane above the station, two octaves, two flat tones.
    vec3 e1 = normalize(cross(up, abs(up.y) < 0.9 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0)));
    vec3 e2 = cross(up, e1);
    vec2 uv = vec2(dot(d, e1), dot(d, e2)) / (max(h, 0.0) + 0.25);
    float n = 0.65 * vnoise(uv * 1.6 + wind * time) + 0.35 * vnoise(uv * 3.3 - wind.yx * time * 1.6);
    float fade = smoothstep(0.02, 0.15, h) * (1.0 - smoothstep(0.6, 0.95, h));
    float aa = fwidth(n);
    float c1 = smoothstep(0.56 - aa, 0.56 + aa, n) * fade;
    float c2 = smoothstep(0.67 - aa, 0.67 + aa, n) * fade;
    sky = mix(sky, cloud * 0.8, c1);
    sky = mix(sky, cloud, c2);
    // Night: the gradient sinks, the band keeps a faint glow (the lit limb behind the planet).
    sky *= mix(vec3(0.14, 0.15, 0.2) + 0.1 * (1.0 - clamp(h * 4.0, 0.0, 1.0)), vec3(1.0), day);
    gl_FragColor = vec4(sky, 1.0);
    #include <colorspace_fragment>
  }`;class g{mesh;material;from=h("street");to=h("street");t=1;a=new o;b=new o;constructor(e={}){this.material=new c({uniforms:{zenith:{value:new o},band:{value:new o},cloud:{value:new o},up:{value:new m(0,1,0)},day:{value:1},time:{value:0},wind:{value:new d(...v)}},vertexShader:x,fragmentShader:b,side:l,depthTest:!1,depthWrite:!1}),this.mesh=new u(new f(y,48,24),this.material),this.mesh.name="sky:painted",this.mesh.frustumCulled=!1,this.mesh.renderOrder=-1e3,this.mesh.visible=e.atmosphere===!0,this.apply()}set(e){this.from=this.current(),this.to=h(e),this.t=0}current(){const e=this.t*this.t*(3-2*this.t),t=(n,a)=>this.a.setHex(n).lerp(this.b.setHex(a),e).getHex();return this.t>=1?this.to:{zenith:t(this.from.zenith,this.to.zenith),band:t(this.from.band,this.to.band),cloud:t(this.from.cloud,this.to.cloud)}}update(e,t,n){const a=this.material.uniforms;a.time.value+=e,a.up.value.copy(t),a.day.value=n,this.t<1&&(this.t=Math.min(1,this.t+e/p),this.apply())}apply(){const e=this.current(),t=this.material.uniforms;t.zenith.value.setHex(e.zenith),t.band.value.setHex(e.band),t.cloud.value.setHex(e.cloud)}dispose(){this.mesh.geometry.dispose(),this.material.dispose()}}export{g as P,z as d};
