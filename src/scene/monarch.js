// El dibujo y la forma de un ala de monarca: los usan las alas de los pisos altos (wings.js) y las mariposas del jardín
// (butterflies.js).
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

// ---------- el dibujo de las alas ----------
// Un ala de monarca pintada: naranja con nervaduras negras, borde negro con pintitas blancas. Mitad izquierda del lienzo: la de
// adelante; mitad derecha: la de atrás. La bisagra (el cuerpo) queda a la izquierda de cada mitad.
export function monarchTexture() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const g = c.getContext('2d');
  const wing = (ox, pts, cells, dots) => {
    g.save();
    g.translate(ox, 0);
    const shape = () => { g.beginPath(); g.moveTo(...pts[0]); for (let i = 1; i < pts.length; i += 3) g.bezierCurveTo(...pts[i], ...pts[i + 1], ...pts[i + 2]); g.closePath(); };
    shape();
    g.fillStyle = '#150b0c';
    g.fill();
    shape();
    g.clip();
    // Las celdas de color, entre las nervaduras.
    for (const cell of cells) {
      const gr = g.createLinearGradient(0, 128, 230, 110);
      gr.addColorStop(0, '#ff9d1c');
      gr.addColorStop(0.55, '#f9720f');
      gr.addColorStop(1, '#d9430c');
      g.fillStyle = gr;
      g.beginPath();
      const n = cell.length;
      // Con las puntas redondeadas: pasa por la mitad de cada lado.
      for (let i = 0; i < n; i++) {
        const a = cell[i];
        const b = cell[(i + 1) % n];
        const m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
        if (i === 0) { const z = cell[n - 1]; g.moveTo((z[0] + a[0]) / 2, (z[1] + a[1]) / 2); }
        g.quadraticCurveTo(a[0], a[1], m[0], m[1]);
      }
      g.fill();
    }
    for (const [x, y, r, col] of dots) { g.fillStyle = col || '#fff6e6'; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill(); }
    g.restore();
  };
  const rim = (list, r) => list.map(([x, y], i) => [x, y, r * (0.75 + 0.5 * ((i * 7) % 3) / 2)]);
  wing(0, [[4, 150], [40, 90], [130, 14], [214, 12], [250, 14], [252, 44], [240, 74], [226, 116], [206, 150], [186, 176], [130, 196], [50, 184], [4, 150]], [
    [[16, 146], [60, 100], [118, 66], [138, 78], [120, 122], [66, 146]],
    [[126, 60], [168, 38], [186, 46], [150, 78]],
    [[146, 86], [186, 56], [200, 72], [186, 98], [140, 116]],
    [[134, 124], [184, 106], [180, 134], [128, 146]],
    [[120, 152], [176, 142], [160, 166], [108, 170]],
    [[22, 156], [68, 152], [112, 150], [98, 172], [54, 172]],
  ], [...rim([[206, 26], [224, 30], [236, 44], [234, 62], [226, 82], [218, 100], [208, 120], [198, 138], [186, 154], [170, 168]], 4.4), ...rim([[196, 38], [212, 46], [218, 62], [210, 84]], 3), [214, 60, 5, '#ffb347']]);
  wing(256, [[4, 96], [60, 58], [140, 50], [184, 74], [226, 100], [222, 156], [192, 196], [160, 236], [96, 238], [58, 200], [26, 168], [2, 130], [4, 96]], [
    [[18, 100], [66, 74], [104, 84], [96, 128], [52, 136]],
    [[112, 78], [150, 76], [178, 96], [150, 116], [106, 118]],
    [[106, 126], [152, 122], [184, 108], [188, 142], [120, 152]],
    [[108, 158], [184, 150], [170, 184], [122, 182]],
    [[92, 136], [102, 160], [116, 190], [100, 206], [70, 176]],
    [[26, 128], [82, 140], [62, 170], [40, 158]],
  ], [...rim([[196, 92], [208, 112], [212, 134], [206, 158], [194, 178], [178, 198], [158, 214], [136, 224], [112, 224], [88, 214]], 4.6), ...rim([[192, 120], [196, 146], [184, 168], [164, 190], [140, 206], [116, 210]], 3)]);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
// Un ala (la derecha) de tamaño 1: adelante y atrás en una sola malla, con un poco de comba. Mira a +z, crece hacia +x.
export function wingGeometry() {
  const part = (u0, w, h, y0, z, tilt) => {
    const g = new THREE.PlaneGeometry(1, 1, 7, 5).translate(0.5, 0, 0);
    const p = g.attributes.position;
    const uv = g.attributes.uv;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i);
      const y = p.getY(i);
      uv.setX(i, u0 + uv.getX(i) * 0.5);
      p.setXYZ(i, x * w, y * h + y0, z - 0.16 * x * x * w - 0.05 * y * y);
    }
    return g.rotateZ(tilt);
  };
  const g = mergeGeometries([part(0, 1.0, 0.92, 0.2, 0, 0.14), part(0.5, 0.8, 0.82, -0.36, -0.03, -0.12)]);
  g.computeVertexNormals();
  return g;
}
