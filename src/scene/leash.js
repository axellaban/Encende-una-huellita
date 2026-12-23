// La correa: una soguita con peso de verdad. Cuelga, se balancea, se apoya en el piso y se estira cuando tu mascota se
// adelanta. Antes se dibujaba sólo en algunos estados y a menos de 4 m (por eso se perdía de vista a cada rato), y de lejos
// era más finita que un punto de la pantalla. Ahora está siempre que van juntos y nunca baja de un par de píxeles.
import * as THREE from 'three';

const N = 16; // puntos de la soga
const SIDES = 5;
const REST = 2.3; // lo que mide floja
const LONG = 9; // más lejos que esto, se suelta (de a poco)

export function createLeash(scene) {
  const p = Array.from({ length: N }, () => new THREE.Vector3());
  const old = Array.from({ length: N }, () => new THREE.Vector3());
  const pos = new Float32Array(N * SIDES * 3);
  const nor = new Float32Array(N * SIDES * 3);
  const idx = [];
  for (let i = 0; i < N - 1; i++) for (let k = 0; k < SIDES; k++) { const a = i * SIDES + k; const b = i * SIDES + ((k + 1) % SIDES); idx.push(a, b, a + SIDES, b, b + SIDES, a + SIDES); }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
  geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3).setUsage(THREE.DynamicDrawUsage));
  geo.setIndex(idx);
  const mesh = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ color: '#d0402c', emissive: '#8a1c12', emissiveIntensity: 0.75, side: THREE.DoubleSide }));
  mesh.name = 'correa';
  mesh.frustumCulled = false;
  mesh.visible = false;
  mesh.userData.noSnow = true;
  scene.add(mesh);
  const d = new THREE.Vector3();
  const t = new THREE.Vector3();
  const u = new THREE.Vector3();
  const w = new THREE.Vector3();
  let k = 0; // cuánto se ve (se afina hasta desaparecer: nunca de golpe)
  let len = REST;

  return {
    mesh,
    get on() { return k > 0.3; },
    // a: tu mano; b: su collar; want: si van con correa; floor(x, z): el piso; cam: la cámara.
    update(dt, a, b, want, floor, cam) {
      const far = a && b ? a.distanceTo(b) : NaN;
      const ok = want && Number.isFinite(far) && far < LONG;
      if (!Number.isFinite(far)) { k = 0; mesh.visible = false; return; }
      const first = k <= 0;
      k = Math.min(1, Math.max(0, k + (ok ? dt * 5 : -dt * 4)));
      if (k <= 0) { mesh.visible = false; return; }
      mesh.visible = true;
      len += (Math.max(REST, far * 1.05) - len) * Math.min(1, dt * 6);
      const jump = first || p[0].distanceToSquared(a) > 9 || p[N - 1].distanceToSquared(b) > 9;
      if (jump) {
        len = Math.max(REST, far * 1.05);
        for (let i = 0; i < N; i++) {
          const s = i / (N - 1);
          p[i].lerpVectors(a, b, s);
          p[i].y -= Math.sin(Math.PI * s) * Math.max(0.03, (len - far) * 0.4);
          old[i].copy(p[i]);
        }
      }
      const h = Math.min(dt, 0.033);
      const drag = Math.exp(-h * 2.6);
      for (let i = 1; i < N - 1; i++) {
        d.subVectors(p[i], old[i]).multiplyScalar(drag);
        if (d.lengthSq() > 0.09) d.setLength(0.3);
        old[i].copy(p[i]);
        p[i].add(d);
        p[i].y -= 9 * h * h;
      }
      const seg = len / (N - 1);
      const y0 = Math.min(a.y, b.y);
      for (let it = 0; it < 14; it++) {
        p[0].copy(a);
        p[N - 1].copy(b);
        for (let i = 0; i < N - 1; i++) {
          d.subVectors(p[i + 1], p[i]);
          const l = Math.max(d.length(), 1e-5);
          if (l < seg && it > 2) continue; // floja: se dobla, no empuja
          d.multiplyScalar(((l - seg) / l) * 0.5);
          if (i > 0) p[i].add(d); else p[i + 1].sub(d);
          if (i < N - 2) p[i + 1].sub(d); else p[i].add(d);
        }
      }
      p[0].copy(a);
      p[N - 1].copy(b);
      for (let i = 1; i < N - 1; i++) {
        if (p[i].y > y0 - 0.02) continue;
        const f = floor(p[i].x, p[i].z) + 0.03;
        if (p[i].y < f) { p[i].y = f; old[i].x += (p[i].x - old[i].x) * 0.5; old[i].z += (p[i].z - old[i].z) * 0.5; }
      }
      // El tubito: en cada punto, un anillo del grosor que haga falta para verse desde donde está la cámara.
      const tan = cam ? Math.tan(THREE.MathUtils.degToRad(cam.fov / 2)) * 2 : 1.15;
      for (let i = 0; i < N; i++) {
        t.subVectors(p[Math.min(N - 1, i + 1)], p[Math.max(0, i - 1)]);
        if (t.lengthSq() < 1e-8) t.set(0, 1, 0);
        t.normalize();
        u.set(-t.z, 0, t.x);
        if (u.lengthSq() < 1e-6) u.set(1, 0, 0);
        u.normalize();
        w.crossVectors(t, u);
        const px = cam ? (cam.position.distanceTo(p[i]) * tan) / Math.max(320, innerHeight) : 0.004;
        const r = Math.min(0.035, Math.max(0.0125, px * 1.35)) * k;
        for (let s = 0; s < SIDES; s++) {
          const q = (s / SIDES) * Math.PI * 2;
          const cs = Math.cos(q);
          const sn = Math.sin(q);
          const o = (i * SIDES + s) * 3;
          nor[o] = u.x * cs + w.x * sn; nor[o + 1] = u.y * cs + w.y * sn; nor[o + 2] = u.z * cs + w.z * sn;
          pos[o] = p[i].x + nor[o] * r; pos[o + 1] = p[i].y + nor[o + 1] * r; pos[o + 2] = p[i].z + nor[o + 2] * r;
        }
      }
      geo.attributes.position.needsUpdate = true;
      geo.attributes.normal.needsUpdate = true;
    },
  };
}
