import{j as c,u as R,M as V,Q as j,n as E,q as I,m as L,V as v,c as O,e as K,r as U}from"./three.module-DUBrTe6N.js";import{p as d}from"./palette-e-tnFoMu.js";const S={cover:.4,dark:0},g={sizes:[[.55,.56,0],[1.7,.25,7],[5.1,.115,3],[13,.05,5],[31,.025,1]],edge:[.8,.18],band:[-.06,.25]},h=t=>t.toFixed(4),G=(t,a,s)=>{const e=Math.min(1,Math.max(0,(s-t)/(a-t)));return e*e*(3-2*e)},Q=`
  uniform float cover;
  uniform float dark;
  uniform vec3 shift; // the planet's own stretch of the noise
  // w: what one pixel covers of the sheet, km
  float sheet(vec3 p, float w) {
    float n = 0.0;
    vec3 q = p + 0.12 * (noise(p * 2.9 + 11.0) - 0.5);
${g.sizes.map(([t,a,s],e)=>e<2?`    n += ${h(a)} * noise(p * ${h(t)} + ${h(s)});`:`    { float see = 1.0 - smoothstep(0.2, 0.7, w * ${h(t)}); n += ${h(a)} * (see > 0.0 ? mix(0.5, noise(q * ${h(t)} + ${h(s)}), see) : 0.5); }`).join(`
`)}
    return n;
  }
  float cloudShare(float n, float edge) {
    float body = smoothstep(edge + ${h(g.band[0])}, edge + ${h(g.band[1])}, n);
    return 0.96 * (1.0 - exp(-3.6 * body * body - 0.9 * body));
  }`,W=`
          vec3 at = up * r + d * t;
          vec3 over = normalize(at);
          float edge = mix(${h(g.edge[0])}, ${h(g.edge[1])}, cover);
          float w = pixel * t / sqrt(max(0.02, abs(dot(d, over))));
          float n = sheet(toBody * at + shift, w);
          float a = cover > 0.0 ? cloudShare(n, edge) : 0.0;
          if (a > 0.0) {
            float day = dayAt(at);
            // less cloud towards the star than here: this side is lit
            float n2 = sheet(toBody * (at + 0.28 * (star - over * dot(star, over))) + shift, max(w, 0.05));
            float lit = clamp(0.7 + 5.0 * (n - n2), 0.0, 1.0);
            // seen from under it the thick middle is in its own shade
            float under = height > cloudTop ? 0.0 : 0.34 * smoothstep(0.06, 0.3, n - edge);
            float shade = 0.42 * (1.0 - lit) + under;
            shade += (1.0 - shade) * 0.65 * dark; // never all of it, or a storm is one flat grey
            float high = smoothstep(0.2, 0.75, day);
            vec3 sunny = mix(dusk, cloud, high);
            vec3 shaded = mix(dusk * vec3(0.45, 0.42, 0.55), cloud * mix(vec3(0.50, 0.57, 0.68), vec3(0.50, 0.54, 0.58), dark), high) * mix(1.0, 0.4, dark);
            vec3 own = mix(night * 1.6, mix(sunny, shaded, shade), smoothstep(0.0, 0.4, day));
            own = mix(own, col / max(1.0 - see, 1e-3), 0.85 * smoothstep(3.0, 20.0, t));
            a *= cloudAmount * (1.0 - smoothstep(12.0, 30.0, t));
            sheetC = own;
            sheetA = a;
            col = mix(col, own, a);
            see *= 1.0 - a;
          }`,P=t=>[.754,.569,.429].map(a=>40*Y(t*a)),D=({cover:t,dark:a})=>({share:.9*G(.6,1,t),bright:.62-.4*a}),Y=t=>t-Math.floor(t),i={heightM:2e3,whole:.07,tops:[1,.8,.6,.4,.2],clearKm:[4,2.8,1.8,1.1,.8],perLayerS:1.3,lastOutS:3.6,outside:.3,cloud:.62},u=i.tops.length,ie=t=>Math.min(i.heightM,.7*t);function J(t,a=i.heightM){const s=t/a;if(s>=1)return 0;for(let o=1;o<u;o++)if(s>i.tops[o])return o-1+(i.tops[o-1]-s)/(i.tops[o-1]-i.tops[o]);const e=i.tops[u-1];return Math.min(u,u-1+(e-s)/(e-i.whole))}class re{value=0;key=null;heightM=0;update(a,s,e,o=i.heightM){const r=J(s,o),m=e!==this.key||Math.abs(s-this.heightM)>o/6+a*3*o?1/0:a/(r<this.value&&this.value<=1?i.lastOutS:i.perLayerS);return this.value+=Math.min(m,Math.max(-m,r-this.value)),this.key=e,this.heightM=s,this.value}}const X=new v(0,1,0),Z=`
  varying vec3 vDir;
  void main() {
    vDir = position;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }`,ee=`
  #define N ${u}
  uniform vec3 up;       // from the planet's middle to the eye, unit
  uniform float height;  // the eye over the sea, km
  uniform float radius;  // km
  uniform float tops[N]; // km
  uniform float clear[N];
  uniform float amount[N];
  uniform vec3 colours[N];
  uniform vec3 dusk;
  uniform vec3 night;
  uniform vec3 cloud;
  uniform float cloudTop;
  uniform float cloudAmount;
  uniform vec3 star;
  uniform vec3 look;     // where the camera looks
  uniform float starTan; // the star's disc on the picture one unit before the eye: half its width; 0: none
  uniform mat3 toBody;
  uniform float soft;    // 1: no bands
  uniform float over;    // 1: nothing but the sheet, over the ground that has been drawn since
  uniform float farAir;  // 1: the ground seen from up here has its air already
  uniform vec4 mist;     // rain, fog or dust about him: its colour, and how much of the sky is lost in it
  varying vec3 vDir;
  float hash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
  float noise(vec3 x) {
    vec3 i = floor(x), f = fract(x);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(mix(hash(i), hash(i + vec3(1, 0, 0)), f.x), mix(hash(i + vec3(0, 1, 0)), hash(i + vec3(1, 1, 0)), f.x), f.y),
               mix(mix(hash(i + vec3(0, 0, 1)), hash(i + vec3(1, 0, 1)), f.x), mix(hash(i + vec3(0, 1, 1)), hash(i + vec3(1, 1, 1)), f.x), f.y), f.z);
  }
  // flat steps with an edge one pixel wide
  float bands(float x, float n) {
    float v = x * n, i = floor(v), w = max(fwidth(v), 1e-4);
    return (i + smoothstep(1.0 - min(w, 1.0), 1.0, v - i)) / n;
  }
${Q}
  float dayAt(vec3 at) { return smoothstep(-0.12, 0.22, dot(normalize(at), star)); }
  void main() {
    vec3 d = normalize(vDir);
    float pixel = length(fwidth(d));
    float r = radius + height;
    float b = r * dot(up, d);
    float c = height * (2.0 * radius + height); // |eye|² − radius², without the loss of the two squares
    float disc = b * b - c;
    bool ground = b < 0.0 && disc > 0.0;
    float end = ground ? max(0.0, -b - sqrt(disc)) : 1e6;
    // straight down one sees the ground, towards the horizon the air: as the near ground's own haze does
    float across = ground ? end / max(sqrt(max(c, 0.0)), 1e-3) : 1.0;
    float veil = mix(0.12, 1.0, across * across);
    // near the change to the near ground, which has all but no haze from there: the far one may not have more
    if (ground) veil *= mix(1.0, smoothstep(0.25, 1.0, across), farAir);
    vec3 col = vec3(0.0);
    float see = 1.0; // of what is behind
    for (int i = 0; i < N; i++) {
      float q = b * b - (c - tops[i] * (2.0 * radius + tops[i]));
      if (q <= 0.0) continue;
      float s = sqrt(q);
      float from = max(0.0, -b - s), to = min(end, -b + s);
      if (to <= from) continue;
      float thick = 1.0 - exp(-(to - from) / clear[i]);
      float a = amount[i] * mix(bands(thick, 5.0), thick, soft);
      float day = dayAt(up * r + d * 0.5 * (from + min(to, from + 20.0)));
      vec3 own = mix(night, mix(dusk, colours[i], smoothstep(0.25, 0.8, day)), smoothstep(0.0, 0.4, day));
      a *= mix(0.35, 1.0, day) * veil;
      col = mix(col, own, a);
      see *= 1.0 - a;
    }
    // the sheet of cloud: thin, broken, two tones
    vec3 sheetC = vec3(0.0);
    float sheetA = 0.0;
    if (cloudAmount > 0.0) {
      float q = b * b - (c - cloudTop * (2.0 * radius + cloudTop));
      if (q > 0.0) {
        float s = sqrt(q);
        float t = height > cloudTop ? -b - s : -b + s;
        if (t > 0.0 && t < end && soft > 0.5) {${W}
        } else if (t > 0.0 && t < end) {
          vec3 at = up * r + d * t;
          vec3 p = toBody * at + shift;
          float cut = 0.545 + 0.575 * (0.4 - cover); // 0.4: a fair day's
          float n = 0.6 * noise(p * 0.55) + 0.28 * noise(p * 1.7 + 7.0) + 0.12 * noise(p * 5.1 + 3.0);
          float w = clamp(fwidth(n), 1e-4, 0.2);
          float far = 1.0 - smoothstep(8.0, 26.0, t); // too fine to draw far off
          float day = dayAt(at);
          float thin = smoothstep(cut - w, cut + w, n), thick = smoothstep(cut + 0.065 - w, cut + 0.065 + w, n);
          float a = cloudAmount * far * max(0.45 * thin, 0.85 * thick);
          vec3 own = mix(night * 1.6, mix(dusk, cloud, smoothstep(0.2, 0.7, day)), smoothstep(0.0, 0.4, day)) * mix(0.93, 1.0, thick) * mix(1.0, 0.45, dark);
          sheetC = own;
          sheetA = a;
          col = mix(col, own, a);
          see *= 1.0 - a;
        }
      }
    }
    if (over > 0.5) {
      // hills stand over the round ball's own edge: 100 m of them count as ground
      if (!(ground || (b < 0.0 && -disc < 0.2 * radius)) || sheetA < 0.002) discard;
      gl_FragColor = vec4(sheetC, sheetA);
      #include <colorspace_fragment>
      return;
    }
    if (mist.w > 0.0) {
      float a = mist.w * mix(1.0, 0.75, smoothstep(0.0, 0.7, dot(up, d)));
      col = mix(col, mist.rgb, a);
      see *= 1.0 - a;
    }
    float alpha = 1.0 - see;
    // the star shines through, round on the picture as it is drawn (roundStar.ts), and not beside it: a dark ring stood round it
    float ahead = dot(star, look);
    float off = ahead > 0.05 && starTan > 0.0 ? length(d / max(dot(d, look), 0.05) - star / ahead) : 1e3;
    float edge1 = 0.5 * pixel; // half a pixel or so to each side: it is some seven wide
    if (!ground) alpha *= 1.0 - 0.9 * (1.0 - smoothstep(starTan - edge1, starTan + edge1, off)) * (height > cloudTop ? 1.0 : (1.0 - mist.w) * (1.0 - smoothstep(0.6, 0.95, cover)));
    if (alpha < 0.002) discard;
    gl_FragColor = vec4(col / max(1.0 - see, 1e-3), alpha);
    #include <colorspace_fragment>
    // a screen has 256 steps, and over a whole sky they show as rings again: half a step of grain hides them
    gl_FragColor.rgb += soft * (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) - 0.5) / 255.0;
  }`,A=(t,a,s)=>{const e=Math.min(1,Math.max(0,(s-t)/(a-t)));return e*e*(3-2*e)},te=i.tops.findIndex(t=>t<i.cloud),F=new c;function oe(t,a,s){const{share:e,bright:o}=D(a??S);return e>0?s.lerp(F.setHex(d(t.cloud)).multiplyScalar(o),e):s}const B=(t,a,s)=>(s.setHex(d(t.colours.layers[a])),a>=te?oe(t.colours,t.clouds,s):s),H=(t,a)=>a.setHex(d(t.colours.dusk)).lerp(F.setHex(d(t.colours.cloud)).multiplyScalar(.25),D(t.clouds??S).share),N=(t,a)=>Math.min(1,Math.max(0,t-a));function ne(t,a,s){const[e,o]=[t.radiusM/1e3,t.eye.length()/1e3],r=Math.max(.001,o-e),l=t.eye.clone().normalize(),m=a.clone().addScaledVector(l,-a.dot(l)).normalize(),x=-Math.acos(e/(e+r))+.002,w=m.multiplyScalar(Math.cos(x)).addScaledVector(l,Math.sin(x)),f=o*l.dot(w),n=r*(2*e+r),[q,T,_]=[new c,new c,new v];let C=1;s.setRGB(0,0,0);for(let p=0;p<u;p++){const $=i.tops[p]*t.airM/1e3,M=f*f-(n-$*(2*e+$));if(M<=0)continue;const[y,b]=[Math.max(0,-f-Math.sqrt(M)),-f+Math.sqrt(M)];if(b<=y)continue;const k=A(-.12,.22,_.copy(l).multiplyScalar(o).addScaledVector(w,.5*(y+Math.min(b,y+20))).normalize().dot(t.star)),z=N(t.depth,p)*(1-Math.exp(-(b-y)*i.heightM/(i.clearKm[p]*t.airM)))*(.35+.65*k);H(t,q).lerp(B(t,p,T),A(.25,.8,k)),s.lerp(T.setHex(d(t.colours.night)).lerp(q,A(0,.4,k)),z),C*=1-z}return s.multiplyScalar(1/Math.max(1-C,.001))}class le{scene=new R;material;mesh;m4=new V;q=new j;constructor(){this.material=new E({uniforms:{up:{value:new v(0,1,0)},height:{value:0},radius:{value:1},tops:{value:i.tops.map(()=>0)},clear:{value:[...i.clearKm]},amount:{value:i.tops.map(()=>0)},colours:{value:i.tops.map(()=>new c)},dusk:{value:new c},night:{value:new c},cloud:{value:new c},cloudTop:{value:1},cloudAmount:{value:0},star:{value:new v(0,1,0)},look:{value:new v(0,0,-1)},starTan:{value:0},toBody:{value:new O},soft:{value:0},cover:{value:0},dark:{value:0},shift:{value:new v},mist:{value:new L},farAir:{value:0},over:{value:0}},vertexShader:Z,fragmentShader:ee,side:I,transparent:!0,depthTest:!1,depthWrite:!1}),this.mesh=new K(new U(1e3,48,24),this.material),this.mesh.name="air",this.mesh.frustumCulled=!1,this.scene.add(this.mesh)}sheetOver(a,s){const{height:e,cloudTop:o,cloudAmount:r,over:l}=this.material.uniforms;e.value<=o.value||r.value<=0||(l.value=1,a.render(this.scene,s),l.value=0)}render(a,s,e){const o=this.material.uniforms,r=e.eye.length();o.up.value.copy(e.eye).divideScalar(r),o.height.value=Math.max(.001,(r-e.radiusM)/1e3),o.radius.value=e.radiusM/1e3,o.star.value.copy(e.star),s.getWorldDirection(o.look.value),o.starTan.value=e.starTan,o.soft.value=e.soft?1:0,o.farAir.value=e.farAir??0;const{cover:l,dark:m,seed:x=0,turn:w=0}=e.clouds??S;o.toBody.value.setFromMatrix4(this.m4.makeRotationFromQuaternion(this.q.setFromAxisAngle(X,w).multiply(e.toBody))),o.shift.value.set(...P(x)),o.mist.value.set(e.mist?.colour.r??0,e.mist?.colour.g??0,e.mist?.colour.b??0,e.mist?.share??0);const f=Math.min(1,Math.max(0,1-(r-e.radiusM-e.airM)/(6*e.airM)));for(let n=0;n<u;n++)o.tops.value[n]=i.tops[n]*e.airM/1e3,o.clear.value[n]=i.clearKm[n]*e.airM/i.heightM,o.amount.value[n]=Math.max((1-(e.farAir??0))*i.outside*f,N(e.depth,n)),B(e,n,o.colours.value[n]);H(e,o.dusk.value),o.night.value.setHex(d(e.colours.night)),o.cloud.value.setHex(d(e.colours.cloud)),o.cloudTop.value=i.cloud*e.airM/1e3,o.cloudAmount.value=Math.min(1,e.depth),o.cover.value=l,o.dark.value=m,a.render(this.scene,s)}dispose(){this.mesh.geometry.dispose(),this.material.dispose()}}export{le as A,re as a,ie as b,i as c,J as d,ne as h,oe as u};
