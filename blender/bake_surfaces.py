"""Hornea las superficies PBR del nivel Ultra: madera, madera pintada, piso del salón, piedra del camino,
azulejo de talavera y suelo de pasto.

Cada superficie se arma con geometría real en Blender (tablas, piedras y azulejos con bisel y separaciones,
repetidos alrededor del cuadro para que encastre), se mira desde arriba con una cámara ortográfica y se
renderiza en Cycles cuatro veces: color (sólo claro/oscuro), rugosidad, altura y oclusión ambiental.
De la altura sale el mapa de normales.

La disposición (cuántas tablas, de qué ancho, etc.) calza con las texturas de canvas de `src/scene/textures.js`
y `src/scene/muertos.js`: allá se dibuja el color y acá el relieve, así que si cambiás una, cambiá la otra.

Salida en public/ultra/: <clave>.n.webp (normales), <clave>.orm.webp (R oclusión, G rugosidad, B metal),
<clave>.d.webp (detalle de claro/oscuro que se multiplica sobre el color) y manifest.json.

Uso:  python blender/bake_surfaces.py [clave ...]     (sin claves, las hornea todas)
"""
import json
import os
import random
import sys
import time

import bpy
import numpy as np

sys.path.insert(0, os.path.dirname(__file__))
import common as C  # noqa: E402

OUT = os.path.join(os.path.dirname(__file__), '..', 'public', 'ultra')
RES = 1024


# ---------- campos de materiales ----------
def wood_fields(nt, p):
    """Veta de madera: bandas deformadas por ruido, estiradas a lo largo de la tabla."""
    co = nt.obj_coord()
    seed = nt.attr('seed')
    shift = nt.combine(nt.math('MULTIPLY', seed, 13.1), nt.math('MULTIPLY', seed, 7.7), nt.math('MULTIPLY', seed, 3.3))
    c2 = nt.vmath('ADD', co, shift)
    along_y = p['axis'] == 'y'
    cs = nt.vmath('MULTIPLY', c2, (1.0, 0.09, 1.0) if along_y else (0.09, 1.0, 1.0))
    wv = nt.wave(cs, p.get('rings', 110), direction='X' if along_y else 'Y', distortion=p.get('dist', 3.2))
    nz = nt.noise(cs, 16, detail=5)
    fine = nt.noise(c2, 150, detail=2)
    grain = nt.math('ADD', nt.math('MULTIPLY', wv, 0.55), nt.math('MULTIPLY', nz, 0.45))
    # Las bandas y el ruido se juntan cerca de 0,5: se estira el contraste para que la veta se note.
    grain = nt.math('MULTIPLY', nt.math('SUBTRACT', grain, 0.5), p.get('contrast', 2.6))
    grain = nt.math('ADD', grain, 0.5, clamp=True)
    # Poros finos y largos (no se estiran como la veta).
    fine = nt.noise(nt.vmath('MULTIPLY', c2, (1.0, 0.25, 1.0) if along_y else (0.25, 1.0, 1.0)), 420, detail=2)
    return grain, fine


def build_board(nt, mode, kind, p):
    tone = nt.attr('tone')
    pz = nt.separate(nt.position())[2]
    if kind in ('planks', 'paint', 'deck'):
        grain, fine = wood_fields(nt, p)
        if mode == 'albedo':
            lo, span = p['albedo']
            nt.emit(nt.math('MULTIPLY', tone, nt.math('ADD', lo, nt.math('MULTIPLY', grain, span))))
        elif mode == 'rough':
            nt.emit(nt.math('ADD', p['rough'], nt.math('MULTIPLY', fine, p['rough_var'])))
        else:
            h = nt.math('ADD', pz, nt.math('ADD', nt.math('MULTIPLY', nt.math('SUBTRACT', grain, 0.5), p['grain_h']),
                                          nt.math('MULTIPLY', nt.math('SUBTRACT', fine, 0.5), p.get('pore_h', 0.0014))))
            nt.emit(nt.math('MULTIPLY', h, 50.0))
    elif kind == 'stone':
        co = nt.obj_coord()
        seed = nt.attr('seed')
        c2 = nt.vmath('ADD', co, nt.combine(nt.math('MULTIPLY', seed, 9.3), nt.math('MULTIPLY', seed, 4.1), 0.0))
        big = nt.noise(c2, 14, detail=4)
        mid = nt.noise(c2, 60, detail=3)
        if mode == 'albedo':
            v = nt.math('MULTIPLY', nt.math('ADD', 0.62, nt.math('MULTIPLY', big, 0.6)), nt.math('ADD', 0.84, nt.math('MULTIPLY', mid, 0.3)))
            nt.emit(nt.math('MULTIPLY', tone, v))
        elif mode == 'rough':
            nt.emit(nt.math('ADD', 0.82, nt.math('MULTIPLY', mid, 0.14)))
        else:
            h = nt.math('ADD', pz, nt.math('ADD', nt.math('MULTIPLY', nt.math('SUBTRACT', big, 0.5), 0.0035),
                                          nt.math('MULTIPLY', nt.math('SUBTRACT', mid, 0.5), 0.0016)))
            nt.emit(nt.math('MULTIPLY', h, 50.0))
    elif kind == 'tile':
        co = nt.obj_coord()
        n1 = nt.noise(co, 7, detail=3)
        n2 = nt.noise(co, 55, detail=2)
        if mode == 'albedo':
            nt.emit(1.0)
        elif mode == 'rough':
            nt.emit(nt.math('ADD', 0.24, nt.math('MULTIPLY', n2, 0.12)))
        else:
            h = nt.math('ADD', pz, nt.math('ADD', nt.math('MULTIPLY', nt.math('SUBTRACT', n1, 0.5), 0.0012),
                                          nt.math('MULTIPLY', nt.math('SUBTRACT', n2, 0.5), 0.00015)))
            nt.emit(nt.math('MULTIPLY', h, 50.0))


def build_base(nt, mode, kind, p):
    """El fondo (juntas, mortero): oscuro, rugoso y a altura 0."""
    pz = nt.separate(nt.position())[2]
    if kind == 'ground':
        co = nt.obj_coord()
        blot = nt.noise(co, 5, detail=4)
        speck = nt.noise(co, 70, detail=3)
        clump = nt.voronoi(co, 130)  # distancia al centro de cada mata
        if mode == 'albedo':
            nt.emit(nt.math('MULTIPLY', nt.math('ADD', 0.5, nt.math('MULTIPLY', blot, 0.7)),
                            nt.math('MULTIPLY', nt.math('ADD', 0.78, nt.math('MULTIPLY', speck, 0.4)),
                                    nt.math('ADD', 0.75, nt.math('MULTIPLY', nt.math('SUBTRACT', 1.0, clump, clamp=True), 0.35)))))
        elif mode == 'rough':
            nt.emit(nt.math('ADD', 0.9, nt.math('MULTIPLY', speck, 0.08)))
        else:
            h = nt.math('ADD', nt.math('MULTIPLY', nt.math('SUBTRACT', blot, 0.5), 0.008),
                        nt.math('ADD', nt.math('MULTIPLY', nt.math('SUBTRACT', speck, 0.5), 0.003),
                                nt.math('MULTIPLY', nt.math('SUBTRACT', 1.0, clump, clamp=True), 0.005)))
            nt.emit(nt.math('MULTIPLY', nt.math('ADD', h, 0.02), 50.0))
        return
    if mode == 'albedo':
        nt.emit(0.04)
    elif mode == 'rough':
        nt.emit(1.0)
    else:
        nt.emit(nt.math('MULTIPLY', pz, 50.0))


# ---------- geometría de cada superficie (en píxeles del canvas, convertidos a metros) ----------
class Layout:
    def __init__(self, size_px):
        self.S = size_px
        self.rnd = random.Random(7)

    def X(self, px):
        return px / self.S - 0.5

    def Y(self, py):
        return 0.5 - py / self.S

    def box(self, x0, y0, x1, y1, z, bevel, segs=3, wrap=((0, 0),), name='b', props=None):
        props = props or {'seed': self.rnd.random(), 'tone': 0.8 + self.rnd.random() * 0.38}
        objs = []
        for dx, dy in wrap:
            ob = C.add_box(self.X(x0 + dx * self.S), self.Y(y1 + dy * self.S), self.X(x1 + dx * self.S), self.Y(y0 + dy * self.S),
                           z, props, bevel=bevel, segments=segs, name=name)
            ob['role'] = 'board'
            objs.append(ob)
        return objs

    def base(self, margin=0.3, name='base'):
        ob = C.add_box(-0.5 - margin, -0.5 - margin, 0.5 + margin, 0.5 + margin, 0.0, {'seed': 0.0, 'tone': 1.0}, name=name)
        ob['role'] = 'base'
        return ob


WRAP3 = [(dx, dy) for dx in (-1, 0, 1) for dy in (-1, 0, 1)]
WRAPX = [(dx, 0) for dx in (-1, 0, 1)]


def layout_planks(L, key):
    """8 tablas verticales de 32 px con una junta de ~3 px (como en woodTexture y paintedWallTexture)."""
    L.base()
    for k in range(8):
        # La tabla ocupa todo el alto con margen: encastra en vertical mezclando la imagen (ver `seamless`).
        L.box(k * 32 + 2.5, -90, k * 32 + 31.5, 346, 0.006 + L.rnd.random() * 0.0012, 0.0035, wrap=WRAPX, name='plank')


def layout_deck(L, key):
    """Tablones de 128x32 px en hileras de a 32 px, salteadas cada media tabla (como en floorTexture)."""
    L.base()
    for r in range(8):
        off = 64 if r % 2 else 0
        for j in range(3):
            x0 = off + 128 * j
            props = {'seed': L.rnd.random(), 'tone': 0.78 + L.rnd.random() * 0.4}
            wraps = [(dx, 0) for dx in (-1, 0, 1)] if x0 + 128 > 256 or x0 < 0 else [(0, 0)]
            if x0 >= 256:
                continue
            L.box(x0 + 2.5, r * 32 + 2.5, x0 + 127.5, r * 32 + 31.5, 0.005 + L.rnd.random() * 0.0012, 0.003, wrap=wraps, props=props, name='board')


def layout_stone(L, key):
    """Adoquines de 64x32 px, en hileras salteadas (como en stoneTexture), con esquinas redondeadas."""
    L.base()
    for r in range(8):
        off = 32 if r % 2 else 0
        for k in range(4):
            x0 = k * 64 + off
            L.box(x0 + 3, r * 32 + 3, x0 + 61, r * 32 + 29, 0.009 + L.rnd.random() * 0.003, 0.011, segs=4, wrap=WRAPX, name='stone')


def layout_tile(L, key):
    """Un azulejo que ocupa todo el cuadro, con un biselito en los bordes (como en talaveraTexture)."""
    L.base(margin=0.1)
    props = {'seed': 0.3, 'tone': 1.0}
    L.box(0.5, 0.5, 127.5, 127.5, 0.0045, 0.011, segs=4, wrap=WRAP3, props=props, name='tile')


def layout_ground(L, key):
    L.base()  # sólo el fondo, que ya es el suelo


WOOD = dict(axis='y', rings=110, dist=3.2, albedo=(0.32, 0.95), rough=0.62, rough_var=0.3, grain_h=0.0042, pore_h=0.0016)
SURFACES = {
    'planks': dict(layout=layout_planks, size=256, kind='planks', p=WOOD, seamless=(0,), normal=1.6, detail=True),
    'paint': dict(layout=layout_planks, size=256, kind='paint',
                  p=dict(WOOD, rings=70, dist=1.6, albedo=(0.8, 0.28), rough=0.48, rough_var=0.18, grain_h=0.0012, pore_h=0.0005), seamless=(0,), normal=1.3, detail=True),
    'deck': dict(layout=layout_deck, size=256, kind='deck', p=dict(WOOD, axis='x', rings=90), seamless=(), normal=1.5, detail=True),
    'stone': dict(layout=layout_stone, size=256, kind='stone', p={}, seamless=(), normal=1.4, detail=True),
    'tile': dict(layout=layout_tile, size=128, kind='tile', p={}, seamless=(), normal=5.0, detail=False, res=512),
    'ground': dict(layout=layout_ground, size=256, kind='ground', p={}, seamless=(0, 1), normal=1.2, detail=True),
}


# ---------- horneado ----------
def bake(key, spec):
    t0 = time.time()
    res = spec.get('res', RES)
    sc = C.reset(res, samples=24)
    L = Layout(spec['size'])
    spec['layout'](L, key)
    objs = [o for o in bpy.data.objects if o.type == 'MESH']

    def mats(mode):
        return {
            'board': C.make_mat(f'{key}-{mode}-board', lambda nt: build_board(nt, mode, spec['kind'], spec['p'])),
            'base': C.make_mat(f'{key}-{mode}-base', lambda nt: build_base(nt, mode, spec['kind'], spec['p'])),
        }

    out = {}
    for mode in ('albedo', 'rough', 'height'):
        m = mats(mode)
        for o in objs:
            o.data.materials[0] = m[o['role']]
        out[mode] = C.render_exr(f'{key}-{mode}')[:, :, 0]
        print('  ', mode, 'min/mean/max', float(out[mode].min()), float(out[mode].mean()), float(out[mode].max()), flush=True)
    # Oclusión: cielo blanco parejo y todo difuso blanco, sin rebotes.
    sc.cycles.samples = 128
    C.set_world((1, 1, 1), 1.0)
    white = bpy.data.materials.new('white')
    white.use_nodes = True
    white.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (1, 1, 1, 1)
    bpy.context.view_layer.material_override = white
    out['ao'] = C.render_exr(f'{key}-ao')[:, :, 0]

    if spec['seamless']:
        for k in out:
            out[k] = C.seamless(out[k], spec['seamless'])

    height_m = out['height'] / 50.0
    normal = C.normal_from_height(height_m, 1.0 / res, spec['normal'])
    ao = np.clip(out['ao'], 0, 1) ** 0.7
    rough = np.clip(out['rough'], 0.04, 1)
    orm = np.stack([ao, rough, np.zeros_like(ao)], axis=-1)

    os.makedirs(OUT, exist_ok=True)
    sizes = {
        'n': C.save_webp(normal, os.path.join(OUT, f'{key}.n.webp'), 92),
        'orm': C.save_webp(orm, os.path.join(OUT, f'{key}.orm.webp'), 90),
    }
    info = {'res': res}
    if spec['detail']:
        a = out['albedo']
        d = C.to_srgb(a / np.percentile(a, 98))
        # Se multiplica sobre el color del canvas (en sRGB), así que oscurece: `gain` lo compensa en el material
        # (con la mediana: lo que cuenta es el color de la superficie, no las juntas, que ya vienen oscuras).
        info['gain'] = round(float(1.0 / np.median(np.power(d, 2.2))), 3)
        sizes['d'] = C.save_webp(d, os.path.join(OUT, f'{key}.d.webp'), 88)
    print(f'{key}: {time.time() - t0:.0f} s, {sum(sizes.values()) / 1024:.0f} KB {sizes}', flush=True)
    return info


if __name__ == '__main__':
    keys = sys.argv[1:] or list(SURFACES)
    path = os.path.join(OUT, 'manifest.json')
    manifest = json.load(open(path)) if os.path.exists(path) else {}
    for k in keys:
        manifest[k] = bake(k, SURFACES[k])
    os.makedirs(OUT, exist_ok=True)
    json.dump(manifest, open(path, 'w'), indent=1, sort_keys=True)
