import { defineConfig } from 'vite';
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const ROOT = import.meta.dirname;
const hash = (...parts) => {
  const h = createHash('sha256');
  parts.forEach((p) => h.update(p));
  return h.digest('base64url').slice(0, 8);
};
// El paquete Ultra se guarda un año en el navegador: la versión va en ?v= y cambia sola si cambia algún archivo.
const ultraDir = join(ROOT, 'public/ultra');
const ULTRA_V = hash(...readdirSync(ultraDir).sort().flatMap((f) => [f, readFileSync(join(ultraDir, f))]));

// Después de compilar: boot.js (los pedidos que arrancan con la página, antes que el programa) y sw.js (guarda el
// jardín en el dispositivo). Los dos necesitan los nombres finales de los archivos.
function arranque() {
  let out = 'dist';
  return {
    name: 'huellita-arranque',
    apply: 'build',
    configResolved(c) { out = resolve(c.root, c.build.outDir); },
    closeBundle() {
      const page = join(out, 'index.html');
      let html = readFileSync(page, 'utf8');
      const files = readdirSync(join(out, 'assets')).map((f) => `/assets/${f}`);
      const kit = files.find((f) => /\/navidad-[^/]*\.bin$/.test(f));
      const pets = files.find((f) => /\/mascotas-[^/]*\.bin$/.test(f));
      if (!kit || !pets) throw new Error('No encontré los paquetes de modelos en dist/assets.');
      const slim = (s) => s.replace(/^\s*\/\/.*\n/gm, '').replace(/^\s+/gm, '');
      const boot = slim(readFileSync(join(ROOT, 'src/boot.js'), 'utf8')).replace('__KIT__', kit).replace('__PETS__', pets);
      const name = `/assets/boot-${hash(boot)}.js`;
      writeFileSync(join(out, name), boot);
      html = html.replace('<script type="module"', `<script async src="${name}"></script>\n    <script type="module"`);
      if (!html.includes(name)) throw new Error('No pude sumar boot.js a la página.');
      writeFileSync(page, html);
      const all = [...files, name];
      const core = all.filter((f) => html.includes(f)); // programa, three, estilos, boot y la tipografía precargada
      const sw = readFileSync(join(ROOT, 'src/sw.js'), 'utf8').replace('new Set(__FILES__)', `new Set(${JSON.stringify(all)})`)
        .replace('const CORE = __CORE__', `const CORE = ${JSON.stringify(core)}`).replace("'__ULTRA__'", JSON.stringify(ULTRA_V));
      writeFileSync(join(out, 'sw.js'), sw);
    },
  };
}

export default defineConfig({
  plugins: [arranque()],
  define: { __ULTRA_V__: JSON.stringify(ULTRA_V) },
  server: {
    proxy: {
      '/api': 'http://127.0.0.1:8787',
      '/uploads': 'http://127.0.0.1:8787',
    },
  },
  build: {
    chunkSizeWarningLimit: 1200,
    rollupOptions: {
      output: {
        // three.js en su propio archivo: cambia poco, así quien vuelve no lo descarga de nuevo.
        manualChunks(id) {
          if (id.includes('node_modules/three')) return 'three';
          return undefined;
        },
      },
    },
  },
});
