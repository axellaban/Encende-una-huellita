// Laboratorio: tira de cuadros de un movimiento, como una animación dibujada.
// npm run dev → /lab/movimiento.html?que=gente|perro|gato|otro&v=0:0,0.4:3.1,1.6:0&desde=0.4&cada=0.1&n=8
//   v: velocidad en m/s a partir de cada segundo (tiempo:velocidad); giro: igual, en rad/s; haz=wave (gesto al arrancar);
//   pose=sit (mascotas); lado=0.5 (0 = de frente, 1.57 = de costado); filas=2; vivo (sin tira: en movimiento)
import * as THREE from 'three';
import { createPet, lookFor, setXmasPets, loadPetKit, setUltraPets } from '../src/scene/petRig.js';
import { createCharacter, setXmasHats, setUltraCharacters } from '../src/scene/character.js';

import { createDeer } from '../src/scene/deer.js';
import { loadNavidadKit } from '../src/scene/navidad.js';

const q = new URLSearchParams(location.search);
const num = (k, d) => Number(q.get(k) ?? d);
const line = (txt) => txt.split(',').map((p) => p.split(':').map(Number));
const at = (l, t) => { let v = l[0][1]; for (const [a, b] of l) if (t >= a) v = b; return v; };
const V = line(q.get('v') || '0:0');
const G = line(q.get('giro') || '0:0');
const que = q.get('que') || 'gente';
const N = num('n', 8);
const rows = num('filas', 1);
const cols = Math.ceil(N / rows);
const renderer = new THREE.WebGLRenderer({ canvas: document.getElementById('c'), antialias: true });
renderer.setSize(innerWidth, innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
const scene = new THREE.Scene();
scene.background = new THREE.Color('#2b2147');
scene.add(new THREE.HemisphereLight('#c9b8f0', '#3c3424', 1.9));
const dl = new THREE.DirectionalLight('#fff0dc', 1.6);
dl.position.set(-3, 5, 4);
scene.add(dl);
setXmasHats(q.has('navidad'));
setXmasPets(q.has('navidad'));
if (q.has('ultra')) { setUltraPets(true); setUltraCharacters(true); }
await loadPetKit();
const kit = que === 'reno' ? await loadNavidadKit() : null;
const renoMat = new THREE.MeshLambertMaterial({ vertexColors: true });
const SP = que === 'reno' ? 2.6 : que === 'gente' ? 1.25 : 1.35;
const side = num('lado', 1.2);
function make() {
  if (que === 'gente') {
    const c = createCharacter({ hue: num('color', 150) });
    return { group: c.group, up: (dt, o) => c.update(dt, o), act: (k) => (k === 'sit' ? (c.sitting = true) : c[k]?.()), ch: c };
  }
  if (que === 'reno') {
    const d = createDeer({ kit, mat: renoMat, hips: kit.reindeer_trunk.userData.extra.hips, pivot: new THREE.Vector3(0, 1.28, 0.48), seed: 0.3 });
    return { group: d.g, act: () => {}, up: (dt, o) => d.update(dt, { speed: o.speed, turn: o.turn, fly: num('vuela', 0), graze: num('pasta', 0), look: num('mira', 0) }) };
  }
  const pet = createPet(lookFor({ id: 'm1', species: que, look: { fur: que === 'gato' ? 'naranja' : 'caramelo', ears: q.get('orejas') || 'down', size: 'm', snout: 'mid', pattern: 'solid', coat: 'normal', tail: q.get('cola') || 'fluffy' } }));
  return { group: pet.group, act: (k) => pet.anim.trigger(k), up: (dt, o) => pet.anim.update(dt, { ...o, excite: num('animo', 0.3), want: { [q.get('pose') || 'x']: true } }) };
}
// Avanza de verdad por el mundo (así la aceleración y las curvas se sienten), y después se pone en su cuadro de la tira.
function run(it, T) {
  let s = 0;
  let h = 0;
  const haz = q.get('haz');
  const t0 = num('desde', 0);
  let done = false;
  for (let t = 0; t < T; t += 1 / 60) {
    const want = at(V, t);
    s += Math.max(-0.2, Math.min(0.15, want - s));
    const w = at(G, t);
    h += w / 60;
    it.group.position.x += (Math.sin(h) * s) / 60;
    it.group.position.z += (Math.cos(h) * s) / 60;
    it.group.rotation.y = h;
    if (haz && !done && t >= t0) { done = true; it.act(haz); }
    it.up(1 / 60, { speed: s, turn: w, skating: q.has('patina'), gliding: q.has('planea') });
  }
}
const items = [];
for (let i = 0; i < N; i++) {
  const it = make();
  run(it, num('desde', 0) + (i + 1) * num('cada', 0.1));
  const box = new THREE.Group();
  box.position.set(((i % cols) - (cols - 1) / 2) * SP, -Math.floor(i / cols) * 1.75, 0);
  it.group.position.set(0, 0, 0);
  it.group.rotation.y = side;
  box.add(it.group);
  const floor = new THREE.Mesh(new THREE.BoxGeometry(SP * 0.96, 0.02, que === 'reno' ? 2.4 : 1.2).translate(0, -0.012, 0), new THREE.MeshLambertMaterial({ color: '#5a6a80' }));
  box.add(floor);
  scene.add(box);
  items.push(it);
}
const w = cols * SP;
const hgt = (w * innerHeight) / innerWidth;
const camera = new THREE.OrthographicCamera(-w / 2, w / 2, hgt / 2, -hgt / 2, 0.1, 50);
const midY = (que === 'gente' ? 0.72 : que === 'reno' ? 1.2 : 0.42) - ((rows - 1) * 1.75) / 2;
camera.position.set(0, midY + 1.2, 10);
camera.lookAt(0, midY, 0);
renderer.render(scene, camera);
document.title = `${renderer.info.render.calls} dibujos, ${renderer.info.programs.length} programas`;
window.ready = true;
