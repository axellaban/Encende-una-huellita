// Laboratorio: las caras de tu personaje, una por cuadrito (src/scene/charFace.js).
// npm run dev → /lab/gestos.html  (&hue=200 &navidad &giro=0.3 &caras=ternura,emocion &t=1.5 &zoom=1.2 &n)
import * as THREE from 'three';
import { createCharacter, setXmasHats } from '../src/scene/character.js';
import { MOODS } from '../src/scene/charFace.js';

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
setXmasHats(q.has('navidad'));
const names = q.get('caras')?.split(',') || Object.keys(MOODS);
const cols = Number(q.get('cols')) || Math.ceil(Math.sqrt(names.length * 1.6));
const rows = Math.ceil(names.length / cols);
const [w, h] = [Math.floor(innerWidth / cols), Math.floor(innerHeight / rows)];
const cam = new THREE.PerspectiveCamera(22, w / h, 0.05, 50);
const giro = Number(q.get('giro') ?? 0.3);
const at = new THREE.Vector3();
names.forEach((name, i) => {
  const me = createCharacter({ hue: Number(q.get('hue') || 200) });
  scene.add(me.group);
  me.mood = name;
  me.gaze = new THREE.Vector3(Math.sin(giro) * 2.5, 1.1, Math.cos(giro) * 2.5);
  for (let k = 0; k < Number(q.get('t') || 1.7) * 60; k++) me.update(1 / 60, {});
  me.group.updateMatrixWorld(true);
  me.head.getWorldPosition(at);
  const d = 2.1 / (Number(q.get('zoom')) || 1);
  cam.position.set(at.x + Math.sin(giro) * d, at.y + 0.05, at.z + Math.cos(giro) * d);
  cam.lookAt(at.x, at.y + 0.01, at.z);
  const [x, y] = [(i % cols) * w, innerHeight - (Math.floor(i / cols) + 1) * h];
  renderer.setViewport(x, y, w, h);
  renderer.setScissor(x, y, w, h);
  renderer.render(scene, cam);
  scene.remove(me.group);
  const tag = document.createElement('b');
  tag.textContent = name;
  tag.style.cssText = `position:fixed;left:${x + 8}px;top:${Math.floor(i / cols) * h + 6}px;font:14px sans-serif;color:#fff;text-shadow:0 1px 3px #000`;
  document.body.append(tag);
});
document.title = 'listo';
