// Laboratorio: la escultura del Fausto gigante, sola (arcilla). /lab/guardian.html?cam=x,y,z,mx,my,mz&c=1.4
import * as THREE from 'three';
import { sculpt } from '../src/scene/guardianshape.js';
// &real: como se ve en el jardín, en metros. &hora=13 &vista=0..5 &t=3 &alta=0 (la malla de lejos) &ola=0.4 (la caricia) &fog=0.009
async function real() {
  const { loadGuardian, createGuardian } = await import('../src/scene/guardian.js');
  const { GUARD, toWorld } = await import('../src/scene/guardianplan.js');
  const { dayAt, DAY_U } = await import('../src/scene/daylight.js');
  const { EffectComposer } = await import('three/examples/jsm/postprocessing/EffectComposer.js');
  const { RenderPass } = await import('three/examples/jsm/postprocessing/RenderPass.js');
  const { UnrealBloomPass } = await import('three/examples/jsm/postprocessing/UnrealBloomPass.js');
  const { OutputPass } = await import('three/examples/jsm/postprocessing/OutputPass.js');
  const NIGHT = { top: '#0a0f2c', mid: '#1b1a4a', low: '#3b2a5c', horizon: '#6a4468', fog: '#241c40', bg: '#1b1a4a', hemiSky: '#8a86d0', hemiGround: '#3a2c40', key: '#c3c4ff', hemiK: 1, moonK: 1 };
  const pal = dayAt(Number(q.get('hora') ?? 23), NIGHT, {});
  const sc = new THREE.Scene();
  const fog = { color: new THREE.Color(pal.fog), density: Number(q.get('fog') || 0.009) };
  sc.add(new THREE.Mesh(new THREE.SphereGeometry(3000, 40, 24), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: { a: { value: new THREE.Color(pal.horizon) }, b: { value: new THREE.Color(pal.mid) }, c: { value: new THREE.Color(pal.top) }, f: { value: fog.color }, m: { value: new THREE.Vector3(-150, 150, -300).normalize() }, d: DAY_U.uDay },
    vertexShader: 'varying vec3 v; void main(){ v = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'uniform vec3 a, b, c, f, m; uniform float d; varying vec3 v; void main(){ vec3 n = normalize(v); vec3 k = mix(f, mix(a, mix(b, c, smoothstep(0.2, 0.8, n.y)), smoothstep(0.05, 0.3, n.y)), smoothstep(-0.02, 0.1, n.y)); float g = dot(n, m); k += (1.0 - d) * (vec3(0.9, 0.92, 1.0) * smoothstep(0.9975, 0.998, g) + vec3(0.25, 0.25, 0.4) * pow(max(g, 0.0), 30.0)); gl_FragColor = vec4(k, 1.0); }' })));
  const gr = new THREE.Mesh(new THREE.CircleGeometry(900, 48).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: new THREE.Color('#5d6b2a').multiplyScalar(0.12 + 0.6 * DAY_U.uDay.value) }));
  sc.add(gr);
  sc.fog = new THREE.FogExp2(fog.color, fog.density);
  const tier = { grass: q.get('alta') === '0' ? 6000 : 20000 };
  const G = createGuardian(sc, { tier, fog, parts: await loadGuardian() });
  // Un muñequito de 1,7 m, para la escala.
  const man = new THREE.Mesh(new THREE.CapsuleGeometry(0.28, 1.15, 4, 10), new THREE.MeshBasicMaterial({ color: '#ff9a3c' }));
  sc.add(man);
  const views = [
    // [dónde estás (medidas de Fausto), cámara atrás (m), cuánto mira para arriba, fov]
    { at: [0, 0.78], back: 5, up: 0.52, fov: 58 }, { at: [0, 0.36], back: 4, up: 0.95, fov: 62 }, { at: [0.35, 0.9], back: 5, up: 0.42, fov: 58 },
    { w: [0, 21], back: 5, up: 0.2, fov: 58 }, { fly: [0, 92, 0.75], to: 0.9, fov: 40 }, { at: [0.02, 0.21], back: 3.5, up: 0.12, fov: 58 },
  ];
  const v = views[Number(q.get('vista') || 0)];
  const cam = new THREE.PerspectiveCamera(v.fov, innerWidth / innerHeight, 0.1, 6000);
  if (v.fly) { const [x, z] = toWorld(v.fly[0], v.fly[2]); cam.position.set(x, v.fly[1], z); cam.lookAt(GUARD.x, v.to * GUARD.H, GUARD.z); man.visible = false; } else {
    const [x, z] = v.w || toWorld(...v.at);
    man.position.set(x, 0.85, z);
    const a = Math.atan2(GUARD.x - x, GUARD.z - z);
    cam.position.set(x - Math.sin(a) * v.back, 2.2, z - Math.cos(a) * v.back);
    cam.lookAt(cam.position.x + Math.sin(a) * 10, cam.position.y + Math.tan(v.up) * 10, cam.position.z + Math.cos(a) * 10);
  }
  const who = v.fly ? cam.position : man.position;
  for (let i = 0; i < Number(q.get('t') || 5) * 30; i++) G.update(1 / 30, cam.position, who, fog);
  G.U.uShow.value = 1;
  if (q.has('ojos')) G.U.uBlink.value = Number(q.get('ojos')); else G.U.uBlink.value = 0;
  if (q.has('ola')) { const [x, z] = toWorld(0.083, 0.16); G.caress(new THREE.Vector3(x, 1.2, z)); G.U.uWave.value.w = Number(q.get('ola')); G.U.uGlow.value = 1; }
  renderer.setScissorTest(false);
  const comp = new EffectComposer(renderer);
  comp.addPass(new RenderPass(sc, cam));
  comp.addPass(new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), 0.5, 0.45, 0.9));
  comp.addPass(new OutputPass());
  comp.render();
  document.title = 'listo';
}
const q = new URLSearchParams(location.search);
const renderer = new THREE.WebGLRenderer({ canvas: document.getElementById('c'), antialias: true, preserveDrawingBuffer: true });
const N = (q.get('v') || 'frente,tres,lado,abajo').split(',');
const V = {
  frente: [0, 0.6, 2.2, 0, 0.5, 0, 30], tres: [1.5, 0.7, 1.6, 0, 0.48, 0, 30], lado: [2.2, 0.55, 0, 0, 0.5, 0, 30], abajo: [0.12, 0.02, 0.75, 0, 0.62, 0, 75],
  cara: [0, 0.86, 1.1, 0, 0.86, 0.1, 24], cara3: [0.62, 0.92, 0.95, 0, 0.87, 0.16, 24], perfil: [1.1, 0.86, 0.2, 0, 0.86, 0.18, 24], mano: [0.05, 0.06, 0.45, 0.08, 0.05, 0.08, 40], espalda: [-1.2, 0.8, -1.7, 0, 0.45, 0, 32],
};
renderer.setPixelRatio(1);
renderer.setSize(innerWidth, innerHeight, false);
renderer.setScissorTest(true);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
const scene = new THREE.Scene();
scene.background = new THREE.Color('#8fa6bd');
scene.add(new THREE.HemisphereLight('#dfe8ff', '#5a4a3a', 1.1));
const d = new THREE.DirectionalLight('#ffe9cc', 2.4);
d.position.set(1.4, 2, 1.6);
scene.add(d);
if (q.has('real')) await real();
else {
const m = sculpt(Number(q.get('c') || 1.3));
const g = new THREE.BufferGeometry();
g.setAttribute('position', new THREE.Float32BufferAttribute(m.pos, 3));
g.setAttribute('normal', new THREE.Float32BufferAttribute(m.nor, 3));
g.setAttribute('color', new THREE.Float32BufferAttribute(m.col.map((v) => v / 255), 3));
g.setIndex(m.idx);
scene.add(new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: q.get('color') || '#8a7f78', vertexColors: true, roughness: 0.6 })));
scene.add(new THREE.Mesh(new THREE.PlaneGeometry(6, 6).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#7d9a62' })));
const cols = Math.ceil(Math.sqrt(N.length));
const rows = Math.ceil(N.length / cols);
const [w, h] = [innerWidth / cols, innerHeight / rows];
N.forEach((n, i) => {
  const v = V[n];
  const cam = new THREE.PerspectiveCamera(v[6], w / h, 0.01, 50);
  cam.position.set(v[0], v[1], v[2]);
  cam.lookAt(v[3], v[4], v[5]);
  const [x, y] = [(i % cols) * w, innerHeight - (Math.floor(i / cols) + 1) * h];
  renderer.setViewport(x, y, w, h);
  renderer.setScissor(x, y, w, h);
  renderer.render(scene, cam);
});
document.title = `listo ${m.nv} v ${m.idx.length / 3} t`;
console.log(document.title);
}
