// Farolitos de papel, llamitas y resplandores: todos los del jardín en tres dibujos.
// Cada farolito eran nueve dibujos (papel, aros, tapita, borla, hilo, llama, halo) y cada vela, diez; entre el salón, la
// ofrenda, el camino y el cielo sumaban más de seiscientos por cuadro. Ahora el farolito es un grupo vacío que se mueve
// como siempre (se mece, sube, se apaga) y acá se copia su lugar a una malla instanciada, sólo si está a la vista.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { peek } from './peek.js';
import { glowTexture, lanternTexture, flameTexture, flameTextureHD } from './textures.js';

const lamps = []; // { o, tint, fade, cord, glow, flick, halo }
const flames = []; // { o, x, y, w, h, color, glow: { y, size, color, k } }
const NMAX = 160;
const QMAX = 1100;

export function addLamp(entry) { lamps.push(entry); return entry; }
export function dropLamp(o) { const i = lamps.findIndex((l) => l.o === o); if (i >= 0) lamps.splice(i, 1); }
export function addFlame(entry) { flames.push(entry); return entry; }

// aPart: color propio de la pieza; w = 1 papel (dibujo teñido), 0 madera o borla, −1 el hilo del que cuelga.
function lanternGeometry() {
  const prof = [];
  for (let i = 0; i <= 12; i++) prof.push(new THREE.Vector2(0.1 + Math.sin((i / 12) * Math.PI) * 0.085, (i / 12 - 0.5) * 0.36));
  const part = (g, col, w) => {
    const c = new THREE.Color(col[0], col[1], col[2]);
    const n = g.attributes.position.count;
    const a = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b, w], i * 4);
    g.setAttribute('aPart', new THREE.BufferAttribute(a, 4));
    return g;
  };
  const wood = new THREE.Color('#3a2418').toArray();
  const ring = () => new THREE.TorusGeometry(0.1, 0.012, 5, 14).rotateX(Math.PI / 2);
  return mergeGeometries([
    part(new THREE.LatheGeometry(prof, 16), [1, 1, 1], 1),
    part(ring().translate(0, 0.18, 0), wood, 0),
    part(ring().translate(0, -0.18, 0), wood, 0),
    part(new THREE.CylinderGeometry(0.03, 0.06, 0.04, 8).translate(0, 0.2, 0), wood, 0),
    part(new THREE.ConeGeometry(0.022, 0.1, 6).rotateX(Math.PI).translate(0, -0.26, 0), [1.5, 0.35, 0.5], 0),
    part(new THREE.CylinderGeometry(0.0045, 0.0045, 1, 4, 1, true).translate(0, 0.5, 0), new THREE.Color('#2a1d16').toArray(), -1),
  ]);
}

export function createLightField(scene, { hd = false } = {}) {
  const geo = lanternGeometry();
  const inst = new THREE.InstancedBufferAttribute(new Float32Array(NMAX * 2), 2).setUsage(THREE.DynamicDrawUsage); // cuánto se ve, largo del hilo
  geo.setAttribute('aLamp', inst);
  const mat = new THREE.MeshBasicMaterial({ map: lanternTexture(), side: THREE.DoubleSide });
  mat.onBeforeCompile = (sh) => {
    sh.vertexShader = `attribute vec4 aPart; attribute vec2 aLamp; varying vec4 vPart; varying float vSeen;\n${sh.vertexShader}`
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vPart = aPart; vSeen = aLamp.x;
        if (aPart.w < 0.0) transformed.y = 0.2 + position.y * aLamp.y;`);
    sh.fragmentShader = `varying vec4 vPart; varying float vSeen;\n${sh.fragmentShader}`
      .replace('#include <map_fragment>', '#include <map_fragment>\nif (vPart.w < 0.5) diffuseColor.rgb = vPart.rgb;')
      .replace('#include <color_fragment>', `if (vPart.w > 0.5) diffuseColor.rgb *= vColor.rgb;
        // Al apagarse se deshace en un tramado.
        if (vSeen < 0.99 && fract(52.9829189 * fract(dot(floor(gl_FragCoord.xy), vec2(0.06711056, 0.00583715)))) > vSeen) discard;`);
  };
  mat.customProgramCacheKey = () => 'farolitos-1';
  peek(mat, { hang: true });
  const body = new THREE.InstancedMesh(geo, mat, NMAX);
  body.name = 'farolitos';
  body.frustumCulled = false;
  body.count = 0;
  body.userData.noAO = true;
  body.setColorAt(0, new THREE.Color(1, 1, 1));
  body.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  body.instanceColor.setUsage(THREE.DynamicDrawUsage);

  // Llamitas y resplandores: cuadraditos que miran a la cámara. aAt: lugar y ancho; aCol: color y fuerza; aKind: alto y cuál es
  // (0 la llama, 1 el resplandor, 2 el resplandor que se apaga de cerca: a 2 m tapaba media pantalla).
  const quad = new THREE.InstancedBufferGeometry();
  quad.index = new THREE.BufferAttribute(new Uint16Array([0, 1, 2, 0, 2, 3]), 1);
  quad.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0]), 3));
  const qAt = new THREE.InstancedBufferAttribute(new Float32Array(QMAX * 4), 4).setUsage(THREE.DynamicDrawUsage);
  const qCol = new THREE.InstancedBufferAttribute(new Float32Array(QMAX * 4), 4).setUsage(THREE.DynamicDrawUsage);
  const qKind = new THREE.InstancedBufferAttribute(new Float32Array(QMAX * 2), 2).setUsage(THREE.DynamicDrawUsage);
  quad.setAttribute('aAt', qAt);
  quad.setAttribute('aCol', qCol);
  quad.setAttribute('aKind', qKind);
  quad.instanceCount = 0;
  const qMat = new THREE.ShaderMaterial({
    uniforms: { uFlame: { value: hd ? flameTextureHD() : flameTexture() }, uGlow: { value: glowTexture() }, uFog: { value: 0 } },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: `attribute vec4 aAt; attribute vec4 aCol; attribute vec2 aKind; uniform float uFog; varying vec2 vUv; varying vec4 vC; varying float vK;
      void main(){
        vec4 mv = viewMatrix * vec4(aAt.xyz, 1.0);
        mv.xy += position.xy * vec2(aAt.w, aKind.x);
        vUv = position.xy + 0.5; vC = aCol; vK = aKind.y;
        float d = -mv.z;
        vC.a *= exp(-uFog * uFog * d * d);
        if (aKind.y > 1.5) vC.a *= smoothstep(1.5, 5.0, d);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `uniform sampler2D uFlame; uniform sampler2D uGlow; varying vec2 vUv; varying vec4 vC; varying float vK;
      void main(){
        vec4 f = texture2D(uFlame, vUv);
        vec4 g = texture2D(uGlow, vUv);
        vec4 t = vK < 0.5 ? f : g;
        gl_FragColor = vec4(t.rgb * vC.rgb, t.a * vC.a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const lights = new THREE.Mesh(quad, qMat);
  lights.name = 'llamitas';
  lights.frustumCulled = false;
  lights.renderOrder = 2;
  scene.add(body, lights);

  const view = new THREE.Matrix4();
  const fr = new THREE.Frustum();
  const ball = new THREE.Sphere();
  const p = new THREE.Vector3();
  const c = new THREE.Color();
  const shown = (o) => { let q = o; while (q) { if (!q.visible) return false; if (q === scene) return true; q = q.parent; } return false; };
  let nq = 0;
  const put = (x, y, z, w, h, col, k, kind) => {
    if (nq >= QMAX || k <= 0.004) return;
    qAt.array.set([x, y, z, w], nq * 4);
    qCol.array.set([col.r, col.g, col.b, k], nq * 4);
    qKind.array.set([h, kind], nq * 2);
    nq++;
  };
  const upload = (a, n) => { a.clearUpdateRanges(); a.addUpdateRange(0, n * a.itemSize); a.needsUpdate = true; };
  return {
    body,
    lights,
    stats: { lamps: 0, quads: 0 },
    // Después de poner al día las posiciones de la escena y antes de dibujar.
    update(camera) {
      view.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
      fr.setFromProjectionMatrix(view);
      if (scene.fog?.density !== undefined) qMat.uniforms.uFog.value = scene.fog.density;
      let n = 0;
      nq = 0;
      for (const l of lamps) {
        if (n >= NMAX || l.fade <= 0.01) continue;
        const e = l.o.matrixWorld;
        const s = e.getMaxScaleOnAxis();
        ball.center.setFromMatrixPosition(e);
        ball.radius = Math.max(0.5, l.glow * 0.5) * s;
        if (!fr.intersectsSphere(ball) || !shown(l.o)) continue;
        e.toArray(body.instanceMatrix.array, n * 16);
        body.setColorAt(n, c.setRGB(l.tint[0] * 0.52, l.tint[1] * 0.52, l.tint[2] * 0.52));
        inst.array[n * 2] = l.fade;
        inst.array[n * 2 + 1] = l.cord ? l.cord / s - 0.2 : 0;
        n++;
        p.set(0, -0.06, 0).applyMatrix4(e);
        put(p.x, p.y, p.z, (0.06 + l.flick * 0.006) * s, (0.11 + l.flick * 0.016) * s, c.setRGB(2.2, 1.6, 0.9), l.fade, 0);
        p.setFromMatrixPosition(e);
        put(p.x, p.y, p.z, l.glow * s, l.glow * s, c.setRGB(l.tint[0] * 0.28, l.tint[1] * 0.28, l.tint[2] * 0.28), l.fade * (0.82 + l.flick * 0.12), 2);
      }
      for (const f of flames) {
        const e = f.o.matrixWorld;
        const s = e.getMaxScaleOnAxis();
        ball.center.setFromMatrixPosition(e);
        ball.radius = 0.4 * s;
        if (!fr.intersectsSphere(ball) || !shown(f.o)) continue;
        p.set(0, f.glowY, 0).applyMatrix4(e);
        put(p.x, p.y, p.z, 0.34 * s, 0.34 * s, f.glowColor, f.k, 1);
        p.set(f.x, f.y, 0).applyMatrix4(e);
        put(p.x, p.y, p.z, f.w * s, f.h * s, f.color, 1, 0);
      }
      body.count = n;
      quad.instanceCount = nq;
      body.visible = n > 0;
      lights.visible = nq > 0;
      if (n) { upload(body.instanceMatrix, n); upload(body.instanceColor, n); upload(inst, n); }
      if (nq) { upload(qAt, nq); upload(qCol, nq); upload(qKind, nq); }
      this.stats.lamps = n;
      this.stats.quads = nq;
    },
  };
}
