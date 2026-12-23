// Laboratorio: personajes y mascotas de cerca, con la luz y el bloom del jardín.
// npm run dev → /lab/cerca.html?que=perros|gatos|otros|gente  (&pose=sit &poses=belly,curl &t=1.5 congela &ultra &navidad &giro=0.6 &d=1)
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { createPet, lookFor, setUltraPets, setPetFur, setXmasPets, loadPetKit } from '../src/scene/petRig.js';
import { createCharacter, setUltraCharacters, setXmasHats } from '../src/scene/character.js';

const q = new URLSearchParams(location.search);
const renderer = new THREE.WebGLRenderer({ canvas: document.getElementById('c'), antialias: true });
renderer.setPixelRatio(1);
renderer.setSize(innerWidth, innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
const scene = new THREE.Scene();
scene.background = new THREE.Color('#1d1433');
scene.add(new THREE.HemisphereLight('#a184d8', '#2c2414', 1.3));
const dl = new THREE.DirectionalLight('#c3c4ff', 0.9);
dl.position.set(-3, 5, 4);
const warm = new THREE.PointLight('#ffb36b', 5, 9, 1.6);
warm.position.set(2.2, 1.6, 2.4);
scene.add(dl, warm);
if (q.has('dia')) { scene.background.set('#9cc4e0'); scene.children[0].color.set('#cfe2f2'); scene.children[0].groundColor.set('#7a7a52'); scene.children[0].intensity = 1.5; dl.color.set('#fff0d2'); dl.intensity = 2.1; warm.intensity = 0; }
scene.add(new THREE.Mesh(new THREE.PlaneGeometry(40, 40).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ color: q.has('navidad') ? '#8f97b5' : q.has('dia') ? '#6f9a48' : '#2f4a2b' })));
if (q.has('ultra')) { setUltraPets(true); setUltraCharacters(true, null); }
setXmasHats(q.has('navidad'));
setXmasPets(q.has('navidad'));
setPetFur(Number(q.get('pelo') || 0));
await loadPetKit();
const que = q.get('que') || 'perros';
const pose = q.get('pose') || 'idle';
const giro = Number(q.get('giro') ?? 0.55);
const SETS = {
  perros: [
    { fur: 'caramelo', ears: 'down', size: 'm', snout: 'mid', pattern: 'solid', coat: 'normal', eyes: 'honey', tail: 'thin' },
    { fur: 'dorado', ears: 'down', size: 'm', snout: 'mid', pattern: 'solid', coat: 'fluffy', eyes: 'dark', tail: 'fluffy' },
    { fur: 'negro', ears: 'tip', size: 'm', snout: 'long', pattern: 'tuxedo', coat: 'short', eyes: 'honey', tail: 'thin' },
    { fur: 'blanco', ears: 'down', size: 'm', snout: 'mid', pattern: 'solid', coat: 'curly', eyes: 'dark', tail: 'bob' },
    { fur: 'crema', ears: 'up', size: 'm', snout: 'flat', pattern: 'mask', coat: 'short', eyes: 'dark', tail: 'curl' },
    { fur: 'gris', ears: 'up', size: 'm', snout: 'long', pattern: 'bicolor', coat: 'normal', eyes: 'blue', tail: 'fluffy' },
  ].map((look) => ({ species: 'perro', look })),
  gatos: [
    { fur: 'naranja', pattern: 'tabby', coat: 'normal', eyes: 'green' },
    { fur: 'negro', pattern: 'solid', coat: 'short', eyes: 'amber' },
    { fur: 'crema', pattern: 'mask', coat: 'short', eyes: 'blue' },
    { fur: 'blanco', pattern: 'calico', coat: 'normal', eyes: 'green' },
    { fur: 'gris', pattern: 'solid', coat: 'fluffy', eyes: 'amber', tail: 'fluffy' },
    { fur: 'atigrado', pattern: 'tabby', coat: 'normal', eyes: 'honey' },
  ].map((look) => ({ species: 'gato', look: { size: 'l', ...look } })),
};
SETS.otros = [{ species: 'otro', look: { fur: 'crema' } }, { species: 'otro', look: { fur: 'marron', pattern: 'bicolor' } }, { species: 'otro', look: { fur: 'blanco' } }];
// Las destacadas y sus compañeros, por su id (que=luca, que=fausto): con &solo, uno solo; que=juntos, todos en fila.
const { FEATURED, FRIENDS } = await import('../server/seed.js');
for (const f of [...FEATURED, ...FRIENDS]) SETS[f.id] = q.has('solo') ? [f] : [f, f, f];
SETS.juntos = [...FEATURED, ...FRIENDS];
if (q.get('look')) for (const k in SETS) SETS[k] = SETS[k].map((f) => ({ ...f, look: { ...f.look, ...JSON.parse(q.get('look')) } }));
const items = [];
if (que === 'gente') {
  [30, 150, 212, 364 + 40, 720 + 281, 1080 + 7].forEach((hue, i) => {
    const c = createCharacter({ hue });
    c.group.position.set(((i % 3) - 1) * 1.15, 0, Math.floor(i / 3) * -1.3);
    c.group.rotation.y = giro * (i % 2 ? -1 : 1);
    scene.add(c.group);
    items.push((dt) => {
      if (pose === 'wave' && !c.busy) c.wave();
      if (pose === 'smile') c.smile(1);
      c.sitting = pose === 'sit';
      c.update(dt, { speed: pose === 'walk' ? 2 : pose === 'run' ? 4.5 : 0, turn: 0 });
    });
  });
} else {
  SETS[que].forEach((m, i) => {
    const pet = createPet({ ...lookFor({ id: `m${i}`, ...m }), ...(q.get('ropa') ? { wear: q.get('ropa').split(',')[i % q.get('ropa').split(',').length] } : {}) });
    pet.group.position.set(((i % 3) - 1) * 1.15, 0, Math.floor(i / 3) * -1.35);
    pet.group.rotation.y = q.get('giros') ? Number(q.get('giros').split(',')[i]) : giro;
    scene.add(pet.group);
    const V = { walk: 0.8, trot: 1.9, gallop: 4.2 };
    items.push((dt) => pet.anim.update(dt, { speed: (V[pose] || 0) * pet.s, turn: 0, excite: q.has('feliz') ? 1 : 0.2, want: { [q.get('poses')?.split(',')[i] || pose]: true, side: Number(q.get('lado')) || 0 } }));
  });
}
const d = Number(q.get('d') || 1);
const people = que === 'gente';
const camera = new THREE.PerspectiveCamera(32, innerWidth / innerHeight, 0.05, 100);
camera.position.set(0, (people ? 1.6 : 1.35) * d, 4.6 * d);
camera.lookAt(0, people ? 0.62 : 0.36, -0.5);
// ?cam=x,y,z,mx,my,mz: cámara y punto que mira.
if (q.get('cam')) { const c = q.get('cam').split(',').map(Number); camera.position.set(c[0], c[1], c[2]); camera.lookAt(c[3], c[4], c[5]); }
const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
composer.addPass(new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), 0.5, 0.45, 0.9));
composer.addPass(new OutputPass());
const step = (dt) => items.forEach((f) => f(dt));
if (q.has('t')) {
  for (let i = 0; i < Number(q.get('t')) * 60; i++) step(1 / 60);
  composer.render();
  document.title = `listo ${renderer.info.programs.length} programas`;
} else {
  const clock = new THREE.Clock();
  renderer.setAnimationLoop(() => { step(Math.min(0.05, clock.getDelta())); composer.render(); });
}
window.__lab = { scene, camera, THREE, composer, renderer };
