// Laboratorio: las caras de las mascotas, una por cuadrito (src/scene/petFace.js).
// npm run dev → /lab/caras.html?que=luca|perro|gato|otro  (&giro=0.35 &caras=ternura,alegria &pose=sit &look={"fur":"negro"} &n)
// Cada cara se ve ya asentada (&t=1.5). Con &hasta=0.2 se ve a mitad de camino desde la calma.
import * as THREE from 'three';
import { createPet, lookFor, loadPetKit } from '../src/scene/petRig.js';
import { setTufts } from '../src/scene/petFur.js';
import { FACES } from '../src/scene/petFace.js';
import { FEATURED } from '../server/seed.js';

const q = new URLSearchParams(location.search);
const renderer = new THREE.WebGLRenderer({ canvas: document.getElementById('c'), antialias: true, preserveDrawingBuffer: true });
renderer.setSize(innerWidth, innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.setScissorTest(true);
const night = q.has('n');
const scene = new THREE.Scene();
scene.background = new THREE.Color(night ? '#1d1433' : '#a9cbe2');
scene.add(new THREE.HemisphereLight(night ? '#a184d8' : '#cfe2f2', night ? '#2c2414' : '#7a7a52', night ? 1.3 : 1.5));
const dl = new THREE.DirectionalLight(night ? '#c3c4ff' : '#fff0d2', night ? 0.9 : 2.1);
dl.position.set(-3, 5, 4);
scene.add(dl);
setTufts(1);
await loadPetKit();
const que = q.get('que') || 'luca';
const F = Array.isArray(FEATURED) ? FEATURED[0] : Object.values(FEATURED)[0];
const extra = q.get('look') ? JSON.parse(q.get('look')) : {};
const m = que === 'luca' ? F : { id: 'cara', species: que, look: { fur: que === 'gato' ? 'naranja' : 'caramelo', size: 'm', ears: 'down', coat: 'normal', pattern: que === 'gato' ? 'tabby' : 'solid', eyes: que === 'gato' ? 'green' : 'honey', ...extra } };
const names = q.get('caras')?.split(',') || Object.keys(FACES);
const cols = Number(q.get('cols')) || Math.ceil(Math.sqrt(names.length * 1.2));
const rows = Math.ceil(names.length / cols);
const [w, h] = [Math.floor(innerWidth / cols), Math.floor(innerHeight / rows)];
const cam = new THREE.PerspectiveCamera(24, w / h, 0.05, 50);
const giro = Number(q.get('giro') ?? 0.35);
const at = new THREE.Vector3();
names.forEach((name, i) => {
  const pet = createPet(lookFor(m));
  scene.add(pet.group);
  const run = (face, sec) => { for (let k = 0; k < sec * 60; k++) pet.anim.update(1 / 60, { speed: 0, turn: 0, excite: 0.5, look: new THREE.Vector3(0, 0.75 * pet.s, 6), want: { [q.get('pose') || 'sit']: true }, face }); };
  if (q.has('hasta')) { run('calma', 1.5); run(name, Number(q.get('hasta'))); } else run(name, Number(q.get('t') || 1.5));
  pet.group.updateMatrixWorld(true);
  pet.headWorld(at);
  const d = 1.45 * pet.s / (Number(q.get('zoom')) || 1);
  cam.position.set(at.x + Math.sin(giro) * d, at.y + 0.1 * pet.s, at.z + 0.1 + Math.cos(giro) * d);
  cam.lookAt(at.x, at.y + 0.02 * pet.s, at.z + 0.1 * pet.s);
  const [x, y] = [(i % cols) * w, innerHeight - (Math.floor(i / cols) + 1) * h];
  renderer.setViewport(x, y, w, h);
  renderer.setScissor(x, y, w, h);
  renderer.render(scene, cam);
  scene.remove(pet.group);
  const tag = document.createElement('b');
  tag.textContent = name;
  tag.style.cssText = `position:fixed;left:${x + 8}px;top:${Math.floor(i / cols) * h + 6}px;font:14px sans-serif;color:#fff;text-shadow:0 1px 3px #000`;
  document.body.append(tag);
});
document.title = 'listo';
