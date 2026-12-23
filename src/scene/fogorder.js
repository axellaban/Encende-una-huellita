// Calidad Ahorro: no hay composer, y three mezcla la niebla al final, con los colores ya convertidos para la pantalla. Los
// shaders propios la mezclan antes (como en las otras calidades): a la misma distancia, los pinos quedaban mucho más pálidos
// que el pasto donde están parados. Acá la niebla de three pasa a mezclarse antes del tono, igual que la nuestra.
import * as THREE from 'three';

export function fogBeforeTone() {
  const C = THREE.ShaderChunk;
  if (C.opaque_fragment.includes('FOG_YA')) return;
  C.opaque_fragment += `
  #ifdef USE_FOG
    #define FOG_YA
    {
      #ifdef FOG_EXP2
        float fk = 1.0 - exp(-fogDensity * fogDensity * vFogDepth * vFogDepth);
      #else
        float fk = smoothstep(fogNear, fogFar, vFogDepth);
      #endif
      // fogColor llega en el color de la pantalla: de vuelta a lineal.
      gl_FragColor.rgb = mix(gl_FragColor.rgb, sRGBTransferEOTF(vec4(fogColor, 1.0)).rgb, fk);
    }
  #endif
  `;
  C.fog_fragment = `#ifndef FOG_YA\n${C.fog_fragment}\n#endif\n`;
}
