import{k as l}from"./three.module-D6bGCKP-.js";const w={on:{value:0}},r="#include <shadowmap_vertex>";function h(a,o=1){if(!a.vertexShader.includes(r))throw new Error("near shadow: no shadow step to replace");a.uniforms.nearShadow=w.on,a.vertexShader=`uniform float nearShadow;
${a.vertexShader.replace(r,`${r}
#if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
  if ( nearShadow > 0.5 ) vDirectionalShadowCoord[ 0 ] = directionalShadowMatrix[ 0 ] * vec4( mvPosition.xyz${o?" + normalize( transformedNormal ) * directionalLightShadows[ 0 ].shadowNormalBias":""}, 1.0 );
#endif`)}`}function c(a,o,n){const{shadowMap:e}=a,{enabled:d,type:s}=e;let t=!1;o.traverseVisible(i=>void(t||=!!i.isLight&&i.castShadow)),t&&(e.enabled=!0,e.type=l);try{n()}finally{e.enabled=d,e.type=s}}export{w as N,r as S,h as s,c as w};
