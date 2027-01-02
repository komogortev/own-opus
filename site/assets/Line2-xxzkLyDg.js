import{g as re,Q as le,E as de,A as G}from"./actionKinds-DwiWKTZF.js";import{i as ce}from"./device-C6KINm_Q.js";import{aI as fe,aJ as he,aK as V,aL as ue,aM as pe}from"./generatePlanet-BObXXpZG.js";import{h as me,U as q,af as N,ag as U,b5 as ve,ai as R,d as Z,V as _,n as ge,b6 as C,a2 as ee,l as we,a3 as O,e as ye,m as L,ay as Se,M as xe,X as be}from"./three.module-DUBrTe6N.js";const Me={dock:"M21 4v16M21 7h-4v10h4M3 9h6l4 3-4 3H3zM17 12h-1",undock:"M21 4v16M21 7h-4v10h4M2 9h5l4 3-4 3H2zM14 12h-2",stepOut:"M3 5h7v6l7 7M2 20h20M17 13v5h-5",leave:"M10 4H4v16h6M9 12h12M17 8l4 4-4 4",helm:"M12 5a7 7 0 1 0 0 14a7 7 0 1 0 0-14M12 2v20M2 12h20M5 5l14 14M19 5L5 19",take:"M12 14V3M8 7l4-4 4 4M4 13v7h16v-7",talk:"M3 4h18v12h-9l-5 5v-5H3zM8 10h.01M12 10h.01M16 10h.01",chat:"M3 4h18v12h-9l-5 5v-5H3z",use:"M4 20h16v-5H4zM8 15v-3h8v3M12 2v6M9 6l3 3 3-3",sails:"M12 2v20M12 4c6 3 8 8 8 13h-8M12 7c-4 2-6 6-6 10h6",places:"M3 6h.01M3 12h.01M3 18h.01M8 6h9M8 12h13M8 18h7",fly:"M3 20c2-8 8-12 14-13M12 4l6 3-3 6M20 18h.01",hands:"M9 3h6v6H9zM2 12h6v6H2zM9 12h6v6H9zM16 12h6v6h-6z",sleep:"M20 14A8.5 8.5 0 1 1 10 4a7 7 0 0 0 10 10z",music:"M9 18V5l11-2v13M9 18a3 3 0 1 1-6 0a3 3 0 1 1 6 0M20 16a3 3 0 1 1-6 0a3 3 0 1 1 6 0"};function _e(s){const e="http://www.w3.org/2000/svg",t=document.createElementNS(e,"svg");t.setAttribute("viewBox","0 0 24 24"),t.style.cssText="width:1.25em;height:1.25em;flex:none;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round";const n=document.createElementNS(e,"path");return n.setAttribute("d",Me[s]),t.dataset.kind=s,t.appendChild(n),t}const p={size:.05,maxWidth:.7,from:.15,growS:.25,holdS:.7,shrinkS:.35,againS:10,againFootM:8,againShipM:150,dockAgainS:3,ownPressS:2,sinkTo:.4,sinkFoot:{share:.16,px:72}},ze=(s=p.holdS)=>p.growS+s+p.shrinkS;class Ee{constructor(e=new Set){this.told=e}now=null;queue=[];known=new Map;kinds=new Set;t=0;pressedAt=-1/0;seen=null;see(e,t,n=!1){const i=n?p.againShipM:p.againFootM;for(const[d,c]of this.known)d!==e?.id&&Math.hypot(t.x-c.at.x,t.y-c.at.y,t.z-c.at.z)>i&&(c.far=!0);if(this.seen=e?.id??null,!e)return;const{topic:r}=e;if(le.has(e.kind))return;if(!de.has(e.kind)){const d=this.now?.offer.topic===r||this.queue.some(c=>c.offer.topic===r);!this.told.has(r)&&!d&&this.offer(e,()=>this.seen===e.id,{shown:()=>this.told.add(r)});return}const o=this.known.get(e.id),a=!o||(e.kind==="dock"?this.t-o.last>p.dockAgainS:o.far&&this.t-o.last>p.againS);this.known.set(e.id,{at:{...t},last:this.t,far:a?!1:o.far}),a&&(this.kinds.has(e.kind)&&this.t-this.pressedAt<p.ownPressS||this.offer(e,()=>this.seen===e.id))}offer(e,t=()=>!0,n={}){this.kinds.add(e.kind),this.queue.push({offer:e,live:t,...n}),this.queue.sort((i,r)=>G[r.offer.kind]-G[i.offer.kind])}pressed(){this.pressedAt=this.t}tick(e){this.t+=e;const t=this.now;if(t){const n=t.s;t.s+=e,t.s>=ze(t.holdS)||!t.live()?this.now=null:n<p.growS&&t.s>=p.growS&&t.shown?.()}for(;!this.now&&this.queue.length;){const n=this.queue.shift();n.live()&&(this.now={...n,s:0})}}}const $=s=>1-(1-Math.min(1,Math.max(0,s)))**3;function Ae(s,e=!1,t=p.holdS){const{growS:n,shrinkS:i,from:r}=p,o=Math.min(1,s/n),a=Math.min(1,Math.max(0,(s-n-t)/i));return e?{scale:1,toPlace:0,alpha:o*(1-a)}:{scale:r+(1-r)*$(o),toPlace:a*a*(3-2*a),alpha:$(o*1.5)}}function Oe(s,e,t,n=()=>globalThis.matchMedia?.("(prefers-reduced-motion: reduce)").matches??!1,i=re){const r=new Ee(i),o=document.createElement("div");o.dataset.testid="action-pop",o.setAttribute("aria-hidden","true"),o.style.cssText="position:absolute;left:0;top:0;display:none;align-items:center;gap:.5em;padding:.4em .7em;border-radius:.45em;white-space:pre;background:rgba(9,9,11,.78);border:.05em solid rgba(245,158,11,.75);color:#fde68a;font:600 1px/1.3 system-ui,sans-serif;pointer-events:none;user-select:none;z-index:15;transform-origin:50% 50%",s.appendChild(o);let a=null,d=e;const c=()=>{o.style.display="none",d.style.opacity=""},w=l=>{const m=document.createElement("span");m.textContent=l.key,m.style.cssText="padding:0 .4em;border:.07em solid currentColor;border-radius:.25em;color:#fff";const z=document.createElement("span");z.textContent=l.text,o.replaceChildren(_e(l.kind),...ce()?[]:[m],z)},g=()=>{const l=r.now;if(!l)return a=null,c();const m=s.clientWidth,z=s.clientHeight;o.style.display="flex",a!==l.offer&&(d.style.opacity="",d=l.place??e,w(a=l.offer)),o.style.fontSize=`${(z*p.size*(l.size??1)).toFixed(1)}px`;const A=Math.min(1,m*p.maxWidth/(o.offsetWidth||1)),D=n(),b=Ae(l.s,D,l.holdS),B=s.getBoundingClientRect(),v=d.style.display==="none"?null:d.getBoundingClientRect(),{share:M,px:ne}=p.sinkFoot,H=l.sinks?{x:m/2,y:z*(1-M)-ne-p.sinkTo*A*o.offsetHeight/2,k:p.sinkTo*A}:v&&v.height?{x:v.left-B.left+v.width/2,y:v.top-B.top+v.height/2,k:v.height/(o.offsetHeight||1)}:{x:m/2,y:z*.7,k:.4},se=b.scale*A*(1-b.toPlace)+H.k*b.toPlace,oe=m/2+(H.x-m/2)*b.toPlace,j=z*(l.down??.5),ae=j+(H.y-j)*b.toPlace;o.style.transform=`translate(${oe.toFixed(1)}px, ${ae.toFixed(1)}px) translate(-50%, -50%) scale(${se.toFixed(3)})`,o.style.opacity=(b.alpha*(l.sinks?1-b.toPlace:1)).toFixed(3),d.style.opacity=D?"":"0"};return{pops:r,frame(l){const m=t();if(m==="hidden")return c();m||r.tick(l),g()},hide:c,dispose:()=>(c(),o.remove())}}function*He(s){const e=s.heightmap,t=s.terrain?.seaLevel,n=s.terrain?.maxHeight;if(!e||t===void 0||n===void 0)return;if(fe(e)){const r=s.climate&&he(e,s.radius,s.climate);yield,s.detail&&s.detail.shaping!==!1&&(yield*V(ue(e),0,n,s.radius,r?.shaping));return}const i=s.climate&&pe(e,t,n,s.radius,s.climate);yield,s.detail&&s.detail.shaping!==!1&&(yield*V(e,t,n,s.radius,i?.detail))}const X=new R,k=new _;class te extends me{constructor(){super(),this.isLineSegmentsGeometry=!0,this.type="LineSegmentsGeometry";const e=[-1,2,0,1,2,0,-1,1,0,1,1,0,-1,0,0,1,0,0,-1,-1,0,1,-1,0],t=[-1,2,1,2,-1,1,1,1,-1,-1,1,-1,-1,-2,1,-2],n=[0,2,1,2,3,1,2,4,3,4,5,3,4,6,5,6,7,5];this.setIndex(n),this.setAttribute("position",new q(e,3)),this.setAttribute("uv",new q(t,2))}applyMatrix4(e){const t=this.attributes.instanceStart,n=this.attributes.instanceEnd;return t!==void 0&&(t.applyMatrix4(e),n.applyMatrix4(e),t.needsUpdate=!0),this.boundingBox!==null&&this.computeBoundingBox(),this.boundingSphere!==null&&this.computeBoundingSphere(),this}setPositions(e){let t;e instanceof Float32Array?t=e:Array.isArray(e)&&(t=new Float32Array(e));const n=new N(t,6,1);return this.setAttribute("instanceStart",new U(n,3,0)),this.setAttribute("instanceEnd",new U(n,3,3)),this.instanceCount=this.attributes.instanceStart.count,this.computeBoundingBox(),this.computeBoundingSphere(),this}setColors(e){let t;e instanceof Float32Array?t=e:Array.isArray(e)&&(t=new Float32Array(e));const n=new N(t,6,1);return this.setAttribute("instanceColorStart",new U(n,3,0)),this.setAttribute("instanceColorEnd",new U(n,3,3)),this}fromWireframeGeometry(e){return this.setPositions(e.attributes.position.array),this}fromEdgesGeometry(e){return this.setPositions(e.attributes.position.array),this}fromMesh(e){return this.fromWireframeGeometry(new ve(e.geometry)),this}fromLineSegments(e){const t=e.geometry;return this.setPositions(t.attributes.position.array),this}computeBoundingBox(){this.boundingBox===null&&(this.boundingBox=new R);const e=this.attributes.instanceStart,t=this.attributes.instanceEnd;e!==void 0&&t!==void 0&&(this.boundingBox.setFromBufferAttribute(e),X.setFromBufferAttribute(t),this.boundingBox.union(X))}computeBoundingSphere(){this.boundingSphere===null&&(this.boundingSphere=new Z),this.boundingBox===null&&this.computeBoundingBox();const e=this.attributes.instanceStart,t=this.attributes.instanceEnd;if(e!==void 0&&t!==void 0){const n=this.boundingSphere.center;this.boundingBox.getCenter(n);let i=0;for(let r=0,o=e.count;r<o;r++)k.fromBufferAttribute(e,r),i=Math.max(i,n.distanceToSquared(k)),k.fromBufferAttribute(t,r),i=Math.max(i,n.distanceToSquared(k));this.boundingSphere.radius=Math.sqrt(i),isNaN(this.boundingSphere.radius)&&console.error("THREE.LineSegmentsGeometry.computeBoundingSphere(): Computed radius is NaN. The instanced position data is likely to have NaN values.",this)}}toJSON(){}}O.line={worldUnits:{value:1},linewidth:{value:1},resolution:{value:new we},dashOffset:{value:0},dashScale:{value:1},dashSize:{value:1},gapSize:{value:1}};C.line={uniforms:ee.merge([O.common,O.fog,O.line]),vertexShader:`
		#include <common>
		#include <color_pars_vertex>
		#include <fog_pars_vertex>
		#include <logdepthbuf_pars_vertex>
		#include <clipping_planes_pars_vertex>

		uniform float linewidth;
		uniform vec2 resolution;

		attribute vec3 instanceStart;
		attribute vec3 instanceEnd;

		attribute vec3 instanceColorStart;
		attribute vec3 instanceColorEnd;

		#ifdef WORLD_UNITS

			varying vec4 worldPos;
			varying vec3 worldStart;
			varying vec3 worldEnd;

			#ifdef USE_DASH

				varying vec2 vUv;

			#endif

		#else

			varying vec2 vUv;

		#endif

		#ifdef USE_DASH

			uniform float dashScale;
			attribute float instanceDistanceStart;
			attribute float instanceDistanceEnd;
			varying float vLineDistance;

		#endif

		float trimSegmentAlpha( const in vec4 start, const in vec4 end ) {

			// compute the interpolation factor needed to trim the segment so it terminates
			// between the camera plane and the near plane

			// conservative estimate of the near plane
			float a = projectionMatrix[ 2 ][ 2 ]; // 3nd entry in 3th column
			float b = projectionMatrix[ 3 ][ 2 ]; // 3nd entry in 4th column

			// we need different nearEstimate formula for reversed and default depth buffer
			// a is positive with a reversed depth buffer so it can be used for controlling the code flow
			float nearEstimate = ( a > 0.0 ) ? ( - b / ( a + 1.0 ) ) : ( - 0.5 * b / a );

			return ( nearEstimate - start.z ) / ( end.z - start.z );

		}

		void main() {

			#ifdef USE_COLOR

				vColor.xyz = ( position.y < 0.5 ) ? instanceColorStart : instanceColorEnd;

			#endif

			float aspect = resolution.x / resolution.y;

			// camera space
			vec4 start = modelViewMatrix * vec4( instanceStart, 1.0 );
			vec4 end = modelViewMatrix * vec4( instanceEnd, 1.0 );

			#ifdef USE_DASH

				float lineDistanceStart = dashScale * instanceDistanceStart;
				float lineDistanceEnd = dashScale * instanceDistanceEnd;

			#endif

			#ifdef WORLD_UNITS

				worldStart = start.xyz;
				worldEnd = end.xyz;

			#else

				vUv = uv;

			#endif

			// special case for perspective projection, and segments that terminate either in, or behind, the camera plane
			// clearly the gpu firmware has a way of addressing this issue when projecting into ndc space
			// but we need to perform ndc-space calculations in the shader, so we must address this issue directly
			// perhaps there is a more elegant solution -- WestLangley

			bool perspective = ( projectionMatrix[ 2 ][ 3 ] == - 1.0 ); // 4th entry in the 3rd column

			if ( perspective ) {

				if ( start.z < 0.0 && end.z >= 0.0 ) {

					float alpha = trimSegmentAlpha( start, end );
					end.xyz = mix( start.xyz, end.xyz, alpha );

					#ifdef USE_DASH

						lineDistanceEnd = mix( lineDistanceStart, lineDistanceEnd, alpha );

					#endif

				} else if ( end.z < 0.0 && start.z >= 0.0 ) {

					float alpha = trimSegmentAlpha( end, start );
					start.xyz = mix( end.xyz, start.xyz, alpha );

					#ifdef USE_DASH

						lineDistanceStart = mix( lineDistanceEnd, lineDistanceStart, alpha );

					#endif

				}

			}

			#ifdef USE_DASH

				vLineDistance = ( position.y < 0.5 ) ? lineDistanceStart : lineDistanceEnd;
				vUv = uv;

			#endif

			// clip space
			vec4 clipStart = projectionMatrix * start;
			vec4 clipEnd = projectionMatrix * end;

			// ndc space
			vec3 ndcStart = clipStart.xyz / clipStart.w;
			vec3 ndcEnd = clipEnd.xyz / clipEnd.w;

			// direction
			vec2 dir = ndcEnd.xy - ndcStart.xy;

			// account for clip-space aspect ratio
			dir.x *= aspect;
			dir = normalize( dir );

			#ifdef WORLD_UNITS

				vec3 worldDir = normalize( end.xyz - start.xyz );
				vec3 tmpFwd = perspective ? normalize( mix( start.xyz, end.xyz, 0.5 ) ) : vec3( 0.0, 0.0, - 1.0 );
				vec3 worldUp = normalize( cross( worldDir, tmpFwd ) );
				vec3 worldFwd = cross( worldDir, worldUp );
				worldPos = position.y < 0.5 ? start: end;

				// height offset
				float hw = linewidth * 0.5;
				worldPos.xyz += position.x < 0.0 ? hw * worldUp : - hw * worldUp;

				// don't extend the line if we're rendering dashes because we
				// won't be rendering the endcaps
				#ifndef USE_DASH

					// cap extension
					worldPos.xyz += position.y < 0.5 ? - hw * worldDir : hw * worldDir;

					// add width to the box
					worldPos.xyz += worldFwd * hw;

					// endcaps
					if ( position.y > 1.0 || position.y < 0.0 ) {

						worldPos.xyz -= worldFwd * 2.0 * hw;

					}

				#endif

				// project the worldpos
				vec4 clip = projectionMatrix * worldPos;

				// shift the depth of the projected points so the line
				// segments overlap neatly
				vec3 clipPose = ( position.y < 0.5 ) ? ndcStart : ndcEnd;

				// only shift the depth of vertices in front of the camera (#35137)
				if ( clip.w > 0.0 ) clip.z = clipPose.z * clip.w;

			#else

				vec2 offset = vec2( dir.y, - dir.x );
				// undo aspect ratio adjustment
				dir.x /= aspect;
				offset.x /= aspect;

				// sign flip
				if ( position.x < 0.0 ) offset *= - 1.0;

				// endcaps
				if ( position.y < 0.0 ) {

					offset += - dir;

				} else if ( position.y > 1.0 ) {

					offset += dir;

				}

				// adjust for linewidth
				offset *= linewidth;

				// adjust for clip-space to screen-space conversion // maybe resolution should be based on viewport ...
				offset /= resolution.y;

				// select end
				vec4 clip = ( position.y < 0.5 ) ? clipStart : clipEnd;

				// back to clip space
				offset *= clip.w;

				clip.xy += offset;

			#endif

			gl_Position = clip;

			vec4 mvPosition = ( position.y < 0.5 ) ? start : end; // this is an approximation

			#include <logdepthbuf_vertex>
			#include <clipping_planes_vertex>
			#include <fog_vertex>

		}
		`,fragmentShader:`
		uniform vec3 diffuse;
		uniform float opacity;
		uniform float linewidth;

		#ifdef USE_DASH

			uniform float dashOffset;
			uniform float dashSize;
			uniform float gapSize;

		#endif

		varying float vLineDistance;

		#ifdef WORLD_UNITS

			varying vec4 worldPos;
			varying vec3 worldStart;
			varying vec3 worldEnd;

			#ifdef USE_DASH

				varying vec2 vUv;

			#endif

		#else

			varying vec2 vUv;

		#endif

		#include <common>
		#include <color_pars_fragment>
		#include <fog_pars_fragment>
		#include <logdepthbuf_pars_fragment>
		#include <clipping_planes_pars_fragment>

		vec2 closestLineToLine(vec3 p1, vec3 p2, vec3 p3, vec3 p4) {

			float mua;
			float mub;

			vec3 p13 = p1 - p3;
			vec3 p43 = p4 - p3;

			vec3 p21 = p2 - p1;

			float d1343 = dot( p13, p43 );
			float d4321 = dot( p43, p21 );
			float d1321 = dot( p13, p21 );
			float d4343 = dot( p43, p43 );
			float d2121 = dot( p21, p21 );

			float denom = d2121 * d4343 - d4321 * d4321;

			float numer = d1343 * d4321 - d1321 * d4343;

			mua = numer / denom;
			mua = clamp( mua, 0.0, 1.0 );
			mub = ( d1343 + d4321 * ( mua ) ) / d4343;
			mub = clamp( mub, 0.0, 1.0 );

			return vec2( mua, mub );

		}

		void main() {

			float alpha = opacity;
			vec4 diffuseColor = vec4( diffuse, alpha );

			#include <clipping_planes_fragment>

			#ifdef USE_DASH

				if ( vUv.y < - 1.0 || vUv.y > 1.0 ) discard; // discard endcaps

				if ( mod( vLineDistance + dashOffset, dashSize + gapSize ) > dashSize ) discard; // todo - FIX

			#endif

			#ifdef WORLD_UNITS

				float len;

				if ( isOrthographic ) {

					// View rays are parallel to the z axis so the distance reduces to camera-space XY
					vec2 lineDir = worldEnd.xy - worldStart.xy;
					float t = clamp( dot( worldPos.xy - worldStart.xy, lineDir ) / dot( lineDir, lineDir ), 0.0, 1.0 );
					len = length( worldStart.xy + lineDir * t - worldPos.xy );

				} else {

					// Find the closest points on the view ray and the line segment
					vec3 rayEnd = normalize( worldPos.xyz ) * 1e5;
					vec3 lineDir = worldEnd - worldStart;
					vec2 params = closestLineToLine( worldStart, worldEnd, vec3( 0.0, 0.0, 0.0 ), rayEnd );

					vec3 p1 = worldStart + lineDir * params.x;
					vec3 p2 = rayEnd * params.y;
					vec3 delta = p1 - p2;
					len = length( delta );

				}

				float norm = len / linewidth;

				#ifndef USE_DASH

					#ifdef USE_ALPHA_TO_COVERAGE

						float dnorm = fwidth( norm );
						alpha = 1.0 - smoothstep( 0.5 - dnorm, 0.5 + dnorm, norm );

					#else

						if ( norm > 0.5 ) {

							discard;

						}

					#endif

				#endif

			#else

				#ifdef USE_ALPHA_TO_COVERAGE

					// artifacts appear on some hardware if a derivative is taken within a conditional
					float a = vUv.x;
					float b = ( vUv.y > 0.0 ) ? vUv.y - 1.0 : vUv.y + 1.0;
					float len2 = a * a + b * b;
					float dlen = fwidth( len2 );

					if ( abs( vUv.y ) > 1.0 ) {

						alpha = 1.0 - smoothstep( 1.0 - dlen, 1.0 + dlen, len2 );

					}

				#else

					if ( abs( vUv.y ) > 1.0 ) {

						float a = vUv.x;
						float b = ( vUv.y > 0.0 ) ? vUv.y - 1.0 : vUv.y + 1.0;
						float len2 = a * a + b * b;

						if ( len2 > 1.0 ) discard;

					}

				#endif

			#endif

			#include <logdepthbuf_fragment>
			#include <color_fragment>

			gl_FragColor = vec4( diffuseColor.rgb, alpha );

			#include <tonemapping_fragment>
			#include <colorspace_fragment>
			#include <fog_fragment>
			#include <premultiplied_alpha_fragment>

		}
		`};class ie extends ge{constructor(e){super({type:"LineMaterial",uniforms:ee.clone(C.line.uniforms),vertexShader:C.line.vertexShader,fragmentShader:C.line.fragmentShader,clipping:!0}),this.isLineMaterial=!0,this.setValues(e)}get color(){return this.uniforms.diffuse.value}set color(e){this.uniforms.diffuse.value=e}get worldUnits(){return"WORLD_UNITS"in this.defines}set worldUnits(e){e===!0!==this.worldUnits&&(this.needsUpdate=!0),e===!0?this.defines.WORLD_UNITS="":delete this.defines.WORLD_UNITS}get linewidth(){return this.uniforms.linewidth.value}set linewidth(e){this.uniforms.linewidth&&(this.uniforms.linewidth.value=e)}get dashed(){return"USE_DASH"in this.defines}set dashed(e){e===!0!==this.dashed&&(this.needsUpdate=!0),e===!0?this.defines.USE_DASH="":delete this.defines.USE_DASH}get dashScale(){return this.uniforms.dashScale.value}set dashScale(e){this.uniforms.dashScale.value=e}get dashSize(){return this.uniforms.dashSize.value}set dashSize(e){this.uniforms.dashSize.value=e}get dashOffset(){return this.uniforms.dashOffset.value}set dashOffset(e){this.uniforms.dashOffset.value=e}get gapSize(){return this.uniforms.gapSize.value}set gapSize(e){this.uniforms.gapSize.value=e}get opacity(){return this.uniforms.opacity.value}set opacity(e){this.uniforms&&(this.uniforms.opacity.value=e)}get resolution(){return this.uniforms.resolution.value}set resolution(e){this.uniforms.resolution.value.copy(e)}get alphaToCoverage(){return"USE_ALPHA_TO_COVERAGE"in this.defines}set alphaToCoverage(e){this.defines&&(e===!0!==this.alphaToCoverage&&(this.needsUpdate=!0),e===!0?this.defines.USE_ALPHA_TO_COVERAGE="":delete this.defines.USE_ALPHA_TO_COVERAGE)}}const I=new L,J=new _,K=new _,f=new L,h=new L,y=new L,F=new _,W=new xe,u=new Se,Q=new _,P=new R,T=new Z,S=new L;let x,E;function Y(s,e,t){return S.set(0,0,-e,1).applyMatrix4(s.projectionMatrix),S.multiplyScalar(1/S.w),S.x=E/t.width,S.y=E/t.height,S.applyMatrix4(s.projectionMatrixInverse),S.multiplyScalar(1/S.w),Math.abs(Math.max(S.x,S.y))}function Ue(s,e){const t=s.matrixWorld,n=s.geometry,i=n.attributes.instanceStart,r=n.attributes.instanceEnd,o=Math.min(n.instanceCount,i.count);for(let a=0,d=o;a<d;a++){u.start.fromBufferAttribute(i,a),u.end.fromBufferAttribute(r,a),u.applyMatrix4(t);const c=new _,w=new _;x.distanceSqToSegment(u.start,u.end,w,c),w.distanceTo(c)<E*.5&&e.push({point:w,pointOnLine:c,distance:x.origin.distanceTo(w),object:s,face:null,faceIndex:a,uv:null,uv1:null})}}function De(s,e,t){const n=e.projectionMatrix,r=s.material.resolution,o=s.matrixWorld,a=s.geometry,d=a.attributes.instanceStart,c=a.attributes.instanceEnd,w=Math.min(a.instanceCount,d.count),g=-e.near;x.at(1,y),y.w=1,y.applyMatrix4(e.matrixWorldInverse),y.applyMatrix4(n),y.multiplyScalar(1/y.w),y.x*=r.x/2,y.y*=r.y/2,y.z=0,F.copy(y),W.multiplyMatrices(e.matrixWorldInverse,o);for(let l=0,m=w;l<m;l++){if(f.fromBufferAttribute(d,l),h.fromBufferAttribute(c,l),f.w=1,h.w=1,f.applyMatrix4(W),h.applyMatrix4(W),f.z>g&&h.z>g)continue;if(f.z>g){const v=f.z-h.z,M=(f.z-g)/v;f.lerp(h,M)}else if(h.z>g){const v=h.z-f.z,M=(h.z-g)/v;h.lerp(f,M)}f.applyMatrix4(n),h.applyMatrix4(n),f.multiplyScalar(1/f.w),h.multiplyScalar(1/h.w),f.x*=r.x/2,f.y*=r.y/2,h.x*=r.x/2,h.y*=r.y/2,u.start.copy(f),u.start.z=0,u.end.copy(h),u.end.z=0;const A=u.closestPointToPointParameter(F,!0);u.at(A,Q);const D=be.lerp(f.z,h.z,A),b=D>=-1&&D<=1,B=F.distanceTo(Q)<E*.5;if(b&&B){u.start.fromBufferAttribute(d,l),u.end.fromBufferAttribute(c,l),u.start.applyMatrix4(o),u.end.applyMatrix4(o);const v=new _,M=new _;x.distanceSqToSegment(u.start,u.end,M,v),t.push({point:M,pointOnLine:v,distance:x.origin.distanceTo(M),object:s,face:null,faceIndex:l,uv:null,uv1:null})}}}class Le extends ye{constructor(e=new te,t=new ie({color:Math.random()*16777215})){super(e,t),this.isLineSegments2=!0,this.type="LineSegments2"}computeLineDistances(){const e=this.geometry,t=e.attributes.instanceStart,n=e.attributes.instanceEnd,i=new Float32Array(2*t.count);for(let o=0,a=0,d=t.count;o<d;o++,a+=2)J.fromBufferAttribute(t,o),K.fromBufferAttribute(n,o),i[a]=a===0?0:i[a-1],i[a+1]=i[a]+J.distanceTo(K);const r=new N(i,2,1);return e.setAttribute("instanceDistanceStart",new U(r,1,0)),e.setAttribute("instanceDistanceEnd",new U(r,1,1)),this}raycast(e,t){const n=this.material.worldUnits,i=e.camera;if(i===null&&!n&&console.error('LineSegments2: "Raycaster.camera" needs to be set in order to raycast against LineSegments2 while worldUnits is set to false.'),n===!1&&(this.material.resolution.x===0||this.material.resolution.y===0))return;const r=e.params.Line2!==void 0&&e.params.Line2.threshold||0;x=e.ray;const o=this.matrixWorld,a=this.geometry,d=this.material;E=d.linewidth+r,a.boundingSphere===null&&a.computeBoundingSphere(),T.copy(a.boundingSphere).applyMatrix4(o);let c;if(n)c=E*.5;else{const g=Math.max(i.near,T.distanceToPoint(x.origin));c=Y(i,g,d.resolution)}if(T.radius+=c,x.intersectsSphere(T)===!1)return;a.boundingBox===null&&a.computeBoundingBox(),P.copy(a.boundingBox).applyMatrix4(o);let w;if(n)w=E*.5;else{const g=Math.max(i.near,P.distanceToPoint(x.origin));w=Y(i,g,d.resolution)}P.expandByScalar(w),x.intersectsBox(P)!==!1&&(n?Ue(this,t):De(this,i,t))}onBeforeRender(e){const t=this.material.uniforms;t&&t.resolution&&(e.getViewport(I),this.material.uniforms.resolution.value.set(I.z,I.w))}}class Be extends te{constructor(){super(),this.isLineGeometry=!0,this.type="LineGeometry"}setPositions(e){const t=e.length-3,n=new Float32Array(2*t);for(let i=0;i<t;i+=3)n[2*i]=e[i],n[2*i+1]=e[i+1],n[2*i+2]=e[i+2],n[2*i+3]=e[i+3],n[2*i+4]=e[i+4],n[2*i+5]=e[i+5];return super.setPositions(n),this}setColors(e){const t=e.length-3,n=new Float32Array(2*t);for(let i=0;i<t;i+=3)n[2*i]=e[i],n[2*i+1]=e[i+1],n[2*i+2]=e[i+2],n[2*i+3]=e[i+3],n[2*i+4]=e[i+4],n[2*i+5]=e[i+5];return super.setColors(n),this}setFromPoints(e){const t=e.length-1,n=new Float32Array(6*t);for(let i=0;i<t;i++)n[6*i]=e[i].x,n[6*i+1]=e[i].y,n[6*i+2]=e[i].z||0,n[6*i+3]=e[i+1].x,n[6*i+4]=e[i+1].y,n[6*i+5]=e[i+1].z||0;return super.setPositions(n),this}fromLine(e){const t=e.geometry;return this.setPositions(t.attributes.position.array),this}}class Ie extends Le{constructor(e=new Be,t=new ie({color:Math.random()*16777215})){super(e,t),this.isLine2=!0,this.type="Line2"}}export{Be as L,ie as a,Ie as b,He as g,Oe as m};
