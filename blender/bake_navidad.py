"""Hornea el paquete de Navidad: el árbol gigante de la plazoleta (ramas cargadas de nieve, guirnalda dorada,
estrella), los renos (cuerpo de metaballs de Blender, cabeza aparte para que pueda pastar), el trineo con regalos,
el muñeco de nieve, las coronas de los faroles, los bastones de caramelo y los regalos.

A diferencia de models.bin (sólo forma + oclusión), cada pieza trae su **color por vértice** ya pintado (verde de las
agujas con nieve arriba, pelaje del reno, rayas del bastón...) multiplicado por la oclusión que hornea Cycles. Así una
pieza entera se dibuja con un solo material y el archivo queda chico: posiciones en 16 bits, normales y colores en 8.
Lo usan todos los niveles (también el celular), por eso las piezas tienen pocos triángulos.

Salida: blender/salida/navidad.bin; después correr `node scripts/empaquetar-modelos.mjs`, que lo achica a src/modelos/navidad.bin (el que baja la app) (4 bytes con el largo de la cabecera JSON, la cabecera y los datos).

Uso:  python blender/bake_navidad.py [pieza ...]     (sin nombres, todas)
      python blender/bake_navidad.py --preview       (además deja un PNG de cada pieza en $TMPDIR/huellita-blender-*/navidad)
"""
import json
import math
import os
import struct
import sys

import bpy
import numpy as np

sys.path.insert(0, os.path.dirname(__file__))
import common as C  # noqa: E402

OUT = os.path.join(os.path.dirname(__file__), 'salida', 'navidad.bin')
RNG = np.random.default_rng(1225)


def hexc(h):
    h = h.lstrip('#')
    return np.array([int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)], np.float32)


def sstep(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def noise3(p, freq=1.0, seed=0):
    """Ruido suave barato (suma de senos con fases fijas): alcanza para grumos y manchas."""
    p = np.asarray(p, np.float32) * freq
    r = np.random.default_rng(seed)
    acc = np.zeros(len(p), np.float32)
    amp = 1.0
    for _ in range(4):
        d = r.normal(size=3)
        d /= np.linalg.norm(d)
        ph = r.uniform(0, 6.28)
        acc += amp * np.sin(p @ d.astype(np.float32) * (1.7 + r.uniform(0, 1.3)) + ph)
        p = p * 1.93
        amp *= 0.55
    return acc / 1.9


# ---------- malla con color ----------
class M:
    def __init__(self):
        self.v = np.zeros((0, 3), np.float32)
        self.f = np.zeros((0, 3), np.int64)
        self.c = np.zeros((0, 3), np.float32)

    def add(self, v, f, c):
        v = np.asarray(v, np.float32).reshape(-1, 3)
        f = np.asarray(f, np.int64).reshape(-1, 3)
        c = np.broadcast_to(np.asarray(c, np.float32), (len(v), 3))
        self.f = np.vstack([self.f, f + len(self.v)])
        self.v = np.vstack([self.v, v])
        self.c = np.vstack([self.c, c])
        return self

    def extend(self, o):
        return self.add(o.v, o.f, o.c)

    def moved(self, fn):
        o = M()
        o.v = fn(self.v.copy()).astype(np.float32)
        o.f = self.f.copy()
        o.c = self.c.copy()
        return o

    def normals(self):
        a, b, c = (self.v[self.f[:, i]] for i in range(3))
        fn = np.cross(b - a, c - a)
        n = np.zeros_like(self.v)
        for i in range(3):
            np.add.at(n, self.f[:, i], fn)
        # Los vértices repetidos en la misma posición (polos, costuras) comparten la normal.
        key = np.round(self.v / 1e-4).astype(np.int64)
        _, inv = np.unique(key, axis=0, return_inverse=True)
        inv = inv.reshape(-1)
        acc = np.zeros((inv.max() + 1, 3), np.float32)
        np.add.at(acc, inv, n)
        n = acc[inv]
        return n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9)


def quads(q):
    q = np.asarray(q, np.int64).reshape(-1, 4)
    return np.concatenate([q[:, [0, 1, 2]], q[:, [0, 2, 3]]])


def grid_faces(nu, nv, wrap_u=True):
    idx = np.arange(nu * nv).reshape(nu, nv)
    q = []
    for i in range(nu if wrap_u else nu - 1):
        i2 = (i + 1) % nu
        for j in range(nv - 1):
            q.append([idx[i, j], idx[i, j + 1], idx[i2, j + 1], idx[i2, j]])
    return quads(q)


def ellipsoid(center, radii, color, nu=12, nv=8, R=None):
    u = np.linspace(0, 2 * math.pi, nu, endpoint=False)
    v = np.linspace(0, math.pi, nv)
    U, V = np.meshgrid(u, v, indexing='ij')
    P = np.stack([np.cos(U) * np.sin(V) * radii[0], np.cos(V) * radii[1], np.sin(U) * np.sin(V) * radii[2]], -1).reshape(-1, 3)
    if R is not None:
        P = P @ np.asarray(R, np.float32).T
    f = grid_faces(nu, nv)
    m = M().add(P + np.asarray(center, np.float32), f, color)
    return fix_winding(m)


def fix_winding(m):
    a, b, c = (m.v[m.f[:, i]] for i in range(3))
    ctr = m.v.mean(0)
    if ((a - ctr) * np.cross(b - a, c - a)).sum() < 0:
        m.f = m.f[:, ::-1].copy()
    return m


def lathe(profile, color, sides=16):
    prof = np.asarray(profile, np.float32)
    ang = np.linspace(0, 2 * math.pi, sides, endpoint=False)
    P = np.stack([np.cos(ang)[None, :] * prof[:, 0:1], np.broadcast_to(prof[:, 1:2], (len(prof), sides)), np.sin(ang)[None, :] * prof[:, 0:1]], -1)
    P = P.transpose(1, 0, 2).reshape(-1, 3)  # (lado, perfil)
    m = M().add(P, grid_faces(sides, len(prof)), color)
    return fix_winding(m)


def frame_along(path):
    path = np.asarray(path, np.float32)
    n = len(path)
    T = np.gradient(path, axis=0)
    T /= np.maximum(np.linalg.norm(T, axis=1, keepdims=True), 1e-9)
    # Marco que gira poco (transporte paralelo): sin retorcer el tubo.
    up = np.array([0, 1, 0], np.float32) if abs(T[0, 1]) < 0.9 else np.array([1, 0, 0], np.float32)
    A = np.zeros_like(path)
    a = np.cross(T[0], up)
    a /= np.linalg.norm(a)
    for i in range(n):
        a = a - T[i] * np.dot(a, T[i])
        a /= max(np.linalg.norm(a), 1e-9)
        A[i] = a
    B = np.cross(T, A)
    return T, A, B


def tube(path, radius, color, sides=8, caps=True):
    """Tubo por una poligonal abierta; `radius` puede ser un número o uno por punto; `color` uno o uno por punto."""
    path = np.asarray(path, np.float32)
    n = len(path)
    rad = np.broadcast_to(np.asarray(radius, np.float32), (n,))
    T, A, B = frame_along(path)
    ang = np.linspace(0, 2 * math.pi, sides, endpoint=False)
    ring = path[:, None, :] + rad[:, None, None] * (np.cos(ang)[None, :, None] * A[:, None, :] + np.sin(ang)[None, :, None] * B[:, None, :])
    colp = np.asarray(color, np.float32)
    colp = np.broadcast_to(colp, (n, 3)) if colp.ndim == 1 else colp
    P = ring.transpose(1, 0, 2).reshape(-1, 3)
    col = np.tile(colp, (sides, 1))  # índice = lado * n + punto
    m = M().add(P, grid_faces(sides, n), col)
    # Orientación: las caras tienen que mirar hacia afuera del eje.
    a, b, c = (m.v[m.f[:, i]] for i in range(3))
    k = m.f[:, 0] % n
    if (np.cross(b - a, c - a) * ((a + b + c) / 3 - path[k])).sum() < 0:
        m.f = m.f[:, ::-1].copy()
    if caps:
        for end, nb in ((0, 1), (n - 1, n - 2)):
            c0 = len(m.v)
            m.add([path[end]], np.zeros((0, 3)), colp[end])
            ids = np.arange(sides) * n + end
            fs = np.asarray([[c0, ids[k], ids[(k + 1) % sides]] for k in range(sides)], np.int64)
            a, b, c = (m.v[fs[:, i]] for i in range(3))
            if (np.cross(b - a, c - a) @ (path[end] - path[nb])).sum() < 0:
                fs = fs[:, ::-1]
            m.f = np.vstack([m.f, fs])
    return m


def rot_y(a):
    c, s = math.cos(a), math.sin(a)
    return np.array([[c, 0, s], [0, 1, 0], [-s, 0, c]], np.float32)


def rot_x(a):
    c, s = math.cos(a), math.sin(a)
    return np.array([[1, 0, 0], [0, c, -s], [0, s, c]], np.float32)


def rot_z(a):
    c, s = math.cos(a), math.sin(a)
    return np.array([[c, -s, 0], [s, c, 0], [0, 0, 1]], np.float32)


def box(c, h, color):
    x, y, z = c
    a, b, d = h
    P = np.array([[x - a, y - b, z - d], [x + a, y - b, z - d], [x + a, y + b, z - d], [x - a, y + b, z - d],
                  [x - a, y - b, z + d], [x + a, y - b, z + d], [x + a, y + b, z + d], [x - a, y + b, z + d]], np.float32)
    q = [[0, 3, 2, 1], [4, 5, 6, 7], [0, 1, 5, 4], [3, 7, 6, 2], [0, 4, 7, 3], [1, 2, 6, 5]]
    # Caras sueltas (filos duros).
    m = M()
    for f in q:
        m.add(P[f], quads([[0, 1, 2, 3]]), color)
    return m


# ---------- el árbol ----------
TREE_TOP = 12.2
TREE_BASE = 1.05
TREE_R0 = 3.3


def tree_radius(y):
    return TREE_R0 * np.clip((TREE_TOP - y) / (TREE_TOP - TREE_BASE), 0, 1) ** 1.02 + 0.12


NEEDLE_IN = hexc('#0a2a18')
NEEDLE_MID = hexc('#17552c')
NEEDLE_TIP = hexc('#3c8a42')
SNOW = hexc('#f2f6fc')


def frond(center, out_dir, L, W, T, droop, seed):
    """Una rama: un huso aplastado que sale del tronco, cae hacia la punta y tiene grumos de agujas."""
    nu, nv = 10, 8
    u = np.linspace(0, 2 * math.pi, nu, endpoint=False)
    v = np.linspace(0, math.pi, nv)
    U, V = np.meshgrid(u, v, indexing='ij')
    t = (1 - np.cos(V)) / 2  # 0 = junto al tronco, 1 = punta
    taper = np.sin(V) * (1 - 0.55 * t ** 2)
    x_ = (t - 0.5) * L
    s_ = np.cos(U) * taper * W
    w_ = np.sin(U) * taper * T * (1.0 + 0.25 * np.cos(U) ** 2)
    w_ = w_ - droop * t ** 2 * L * 0.35  # cae hacia la punta
    up = np.array([0, 1, 0], np.float32)
    side = np.cross(up, out_dir)
    side /= np.linalg.norm(side)
    P = x_[..., None] * out_dir + s_[..., None] * side + w_[..., None] * up
    P = P.reshape(-1, 3) + center
    m = M().add(P, grid_faces(nu, nv), [0, 0, 0])
    m = fix_winding(m)
    n = m.normals()
    # Grumos de agujas: se empuja cada vértice por su normal con ruido de frecuencia alta.
    bump = noise3(m.v, 5.5, seed) * 0.07 + noise3(m.v, 13.0, seed + 1) * 0.03
    m.v = m.v + n * bump[:, None] * (0.6 + 0.4 * min(L, 2.0))
    tt = t.reshape(-1)
    hue = 0.9 + 0.2 * RNG.random()
    col = NEEDLE_IN[None] * (1 - tt[:, None]) + NEEDLE_MID[None] * tt[:, None]
    col = col + (NEEDLE_TIP - NEEDLE_MID)[None] * sstep(0.65, 1.0, tt)[:, None]
    col *= hue
    m.c = col.astype(np.float32)
    m.t = tt
    return m


def paint_snow(m, amount=1.0, seed=3, lo=0.42, hi=0.78):
    n = m.normals()
    k = sstep(lo, hi, n[:, 1]) * amount
    k *= sstep(-0.2, 0.35, noise3(m.v, 2.2, seed) + 0.25)
    k = np.clip(k * 1.25, 0, 1)
    m.c = (m.c * (1 - k[:, None]) + SNOW[None] * k[:, None]).astype(np.float32)
    return m


def build_tree():
    m = M()
    # Tronco (casi no se ve, pero asoma abajo) y un cono interior oscuro que tapa los huecos entre ramas.
    m.extend(lathe([(0, 0), (0.48, 0), (0.42, 0.4), (0.3, 1.3), (0.22, 5), (0.1, 10.5), (0, 11.2)], hexc('#3b2616'), sides=12))
    core = [(0, TREE_BASE - 0.1)]
    for y in np.linspace(TREE_BASE, TREE_TOP - 0.2, 14):
        core.append((float(tree_radius(y)) * 0.62, float(y)))
    core.append((0, TREE_TOP - 0.05))
    cm = lathe(core, NEEDLE_IN * 0.8, sides=18)
    m.extend(cm)
    ornaments = []
    tiers = np.linspace(TREE_BASE + 0.15, TREE_TOP - 0.55, 19)
    for ti, y in enumerate(tiers):
        R = float(tree_radius(y))
        n = max(4, int(round(2 * math.pi * R / 0.78)))
        a0 = ti * 2.39996
        L = max(0.55, R * 0.78)
        for k in range(n):
            a = a0 + k / n * 2 * math.pi + RNG.uniform(-0.12, 0.12)
            d = np.array([math.sin(a), 0, math.cos(a)], np.float32)
            Lk = L * RNG.uniform(0.9, 1.08)
            c = d * (R - Lk * 0.5) + np.array([0, y + RNG.uniform(-0.08, 0.08), 0], np.float32)
            W = 0.36 + 0.09 * R
            T = 0.2 + 0.035 * R
            f = frond(c, d, Lk, W, T, 0.55 + 0.25 * RNG.random(), seed=ti * 31 + k)
            f = paint_snow(f, 0.8, seed=ti * 7 + k, lo=0.55, hi=0.92)
            m.extend(f)
            # Adornos colgando de la punta de algunas ramas.
            if RNG.random() < 0.62:
                tip = c + d * Lk * 0.44 - np.array([0, Lk * 0.16 + 0.12, 0], np.float32)
                size = 0.075 + 0.022 * R + RNG.uniform(-0.01, 0.015)
                ornaments.append([*np.round(tip, 3).tolist(), int(RNG.integers(0, 5)), round(size, 3)])
    # Luces: una espiral que da 7 vueltas apoyada en las puntas de las ramas.
    lights = []
    ys = np.linspace(TREE_BASE + 0.35, TREE_TOP - 0.7, 1200)
    ang = np.linspace(0, 7 * 2 * math.pi, len(ys))
    rr = tree_radius(ys) * 0.93
    pts = np.stack([np.sin(ang) * rr, ys - 0.15, np.cos(ang) * rr], 1)
    acc = 0.0
    for i in range(1, len(pts)):
        acc += np.linalg.norm(pts[i] - pts[i - 1])
        if acc > 0.4:
            acc = 0.0
            lights.append(np.round(pts[i], 3).tolist())
    m.extra = {'ornaments': ornaments, 'lights': lights, 'star': [0, TREE_TOP + 0.42, 0], 'radius': TREE_R0}
    return m


def build_tree_garland():
    """Guirnalda dorada de oropel: otra espiral, desfasada media vuelta, que cuelga en festones entre ramas."""
    ys = np.linspace(TREE_BASE + 0.6, TREE_TOP - 1.2, 700)
    ang = np.linspace(0, 5 * 2 * math.pi, len(ys)) + math.pi
    sag = np.abs(np.sin(ang * 3.5)) * -0.18
    rr = tree_radius(ys) * 0.97
    pts = np.stack([np.sin(ang) * rr, ys + sag, np.cos(ang) * rr], 1)
    pts = pts[::3]
    m = tube(pts, 0.05, hexc('#ffffff'), sides=6, caps=True)
    # Oropel: ondulado en el grosor (se lee como flecos).
    n = m.normals()
    m.v = m.v + n * (noise3(m.v, 30.0, 9) * 0.018)[:, None]
    return m


def build_tree_star():
    """Estrella de cinco puntas con volumen (el centro sobresale adelante y atrás) y un pie dorado."""
    pts = []
    for i in range(10):
        a = i / 10 * 2 * math.pi
        r = 0.6 if i % 2 == 0 else 0.26
        pts.append([math.sin(a) * r, math.cos(a) * r, 0.0])
    pts = np.array(pts, np.float32)
    m = M()
    for z in (0.17, -0.17):
        c0 = len(m.v)
        m.add(np.vstack([[[0, 0, z]], pts]), np.zeros((0, 3)), [1, 1, 1])
        fs = []
        for i in range(10):
            a, b = c0 + 1 + i, c0 + 1 + (i + 1) % 10
            fs.append([c0, a, b] if z < 0 else [c0, b, a])
        m.f = np.vstack([m.f, np.asarray(fs, np.int64)])
    # Las caras se separan para que los filos queden duros (la estrella brilla en facetas).
    o = M()
    for f in m.f:
        o.add(m.v[f], [[0, 1, 2]], [1, 1, 1])
    o.extend(lathe([(0, -0.95), (0.06, -0.95), (0.05, -0.5), (0.09, -0.42), (0.04, -0.3), (0, -0.28)], [1, 1, 1], sides=10))
    return fix_winding(o)


# ---------- renos ----------
def metaball_mesh(elements, resolution=0.035):
    """Arma una forma orgánica con metaballs de Blender y devuelve sus vértices (en coordenadas de la app: y arriba)."""
    bpy.ops.wm.read_factory_settings(use_empty=True)
    mb = bpy.data.metaballs.new('mb')
    mb.resolution = resolution
    mb.render_resolution = resolution
    mb.threshold = 0.6
    ob = bpy.data.objects.new('mb', mb)
    bpy.context.scene.collection.objects.link(ob)
    for e in elements:
        x, y, z = e['co']
        el = mb.elements.new()
        el.co = (x, -z, y)  # app (x, y, z) -> Blender (x, -z, y)
        el.radius = e['r']
        if 'size' in e:
            el.type = 'ELLIPSOID'
            sx, sy, sz = e['size']
            el.size_x, el.size_y, el.size_z = sx, sz, sy
        if 'stiff' in e:
            el.stiffness = e['stiff']
    dg = bpy.context.evaluated_depsgraph_get()
    me = bpy.data.meshes.new_from_object(ob.evaluated_get(dg))
    v = np.array([(p.co.x, p.co.z, -p.co.y) for p in me.vertices], np.float32)
    f = []
    for p in me.polygons:
        ids = list(p.vertices)
        for i in range(1, len(ids) - 1):
            f.append([ids[0], ids[i], ids[i + 1]])
    m = M().add(v, f, [0.5, 0.5, 0.5])
    return fix_winding(m)


VIS = 0.575  # con rigidez 2 y umbral 0,6, una metaball sola se ve de 0,575 veces su radio


def chain(p0, p1, rho0, rho1, n=None):
    """Bolitas en fila de p0 a p1 que se ven con radio rho0 -> rho1 (bien juntas: se funden en un cilindro)."""
    p0, p1 = np.asarray(p0, np.float32), np.asarray(p1, np.float32)
    L = float(np.linalg.norm(p1 - p0))
    n = n or max(2, int(math.ceil(L / (min(rho0, rho1) * 0.7))) + 1)
    return [{'co': (p0 * (1 - t) + p1 * t).tolist(), 'r': (rho0 * (1 - t) + rho1 * t) / VIS} for t in np.linspace(0, 1, n)]


def limb(pts, rhos):
    els = []
    for i in range(len(pts) - 1):
        els += chain(pts[i], pts[i + 1], rhos[i], rhos[i + 1])
    return els


FUR = hexc('#7b4f2e')
FUR_DARK = hexc('#4a2c18')
CREAM = hexc('#e8d6b8')
HOOF = hexc('#231710')


def color_reindeer(m, head=False):
    v = m.v
    n = m.normals()
    col = np.broadcast_to(FUR, (len(v), 3)).copy()
    # Lomo más oscuro, panza y pecho color crema.
    col = col * (1 - 0.35 * sstep(0.3, 0.95, n[:, 1])[:, None]) + FUR_DARK * 0.35 * sstep(0.3, 0.95, n[:, 1])[:, None]
    belly = sstep(-0.2, -0.75, n[:, 1]) * sstep(0.55, 0.9, v[:, 1])
    if not head:
        chest = sstep(0.25, 0.55, v[:, 2]) * sstep(1.45, 0.9, v[:, 1]) * sstep(0.6, -0.2, np.abs(v[:, 0]) * 4)
        belly = np.maximum(belly, chest * 0.9)
        # Patas: más oscuras abajo y pezuñas casi negras.
        lower = sstep(0.55, 0.2, v[:, 1])
        col = col * (1 - 0.45 * lower[:, None]) + FUR_DARK * 0.45 * lower[:, None]
        hoof = sstep(0.17, 0.11, v[:, 1])
        col = col * (1 - hoof[:, None]) + HOOF * hoof[:, None]
        tail = sstep(0.1, 0.0, np.linalg.norm(v - np.array([0, 1.22, -0.74]), axis=1) - 0.06)
        col = col * (1 - tail[:, None]) + CREAM * tail[:, None]
    else:
        # Hocico claro con nariz oscura; cuello con melena crema abajo.
        muzzle = sstep(0.97, 1.08, v[:, 2])
        col = col * (1 - 0.6 * muzzle[:, None]) + CREAM * 0.6 * muzzle[:, None]
        nose = sstep(0.07, 0.03, np.linalg.norm(v - np.array([0, 1.69, 1.15]), axis=1))
        col = col * (1 - nose[:, None]) + hexc('#1a100c') * nose[:, None]
        mane = sstep(-0.1, -0.6, n[:, 2]) * sstep(1.7, 1.35, v[:, 1]) * 0.0 + sstep(-0.3, -0.85, n[:, 1]) * sstep(1.75, 1.3, v[:, 1])
        belly = np.maximum(belly, mane)
    col = col * (1 - belly[:, None]) + CREAM * belly[:, None]
    # Manchitas de pelaje.
    col *= (0.93 + 0.07 * noise3(v, 9, 4))[:, None]
    m.c = col.astype(np.float32)
    return m


HEAD_PIVOT = np.array([0, 1.3, 0.5], np.float32)


def body_elements(rest=False):
    dy = -0.6 if rest else 0.0
    els = []
    els += chain([0, 1.04 + dy, -0.42], [0, 1.08 + dy, 0.3], 0.2, 0.22)
    els += chain([0, 1.0 + dy, -0.15], [0, 1.0 + dy, 0.15], 0.17, 0.17)
    els += chain([0, 1.12 + dy, 0.34], [0, 1.2 + dy, 0.46], 0.2, 0.15)
    els += chain([0, 1.1 + dy, -0.46], [0, 1.13 + dy, -0.56], 0.19, 0.15)
    els += chain([0, 1.16 + dy, -0.66], [0, 1.24 + dy, -0.76], 0.07, 0.05)  # colita
    for sx in (-1, 1):
        x = sx * 0.15
        if not rest:
            els += limb([[x, 0.96, 0.38], [x, 0.74, 0.42], [x, 0.5, 0.45], [x, 0.16, 0.43], [x, 0.05, 0.46]], [0.08, 0.065, 0.045, 0.035, 0.042])
            els += limb([[x * 0.9, 1.0, -0.44], [x, 0.78, -0.5], [x, 0.5, -0.6], [x, 0.16, -0.52], [x, 0.05, -0.49]], [0.12, 0.09, 0.048, 0.035, 0.042])
        else:
            # Echado: manos recogidas hacia adelante y los muslos traseros al costado.
            els += limb([[x, 0.4, 0.38], [x * 1.1, 0.1, 0.32], [x * 1.05, 0.07, 0.48], [x, 0.065, 0.57]], [0.075, 0.05, 0.04, 0.042])
            els += limb([[x * 1.2, 0.4, -0.38], [x * 1.6, 0.2, -0.3], [x * 1.75, 0.07, -0.48], [x * 1.55, 0.065, -0.74]], [0.13, 0.09, 0.045, 0.042])
    return els


def antler(sx):
    """Asta: un tronco que sube y se abre hacia atrás con tres puntas hacia adelante."""
    m = M()
    col = hexc('#cdb48c')
    base = np.array([sx * 0.06, 1.85, 0.84])
    main = [base]
    for t in np.linspace(0, 1, 9)[1:]:
        main.append(base + np.array([sx * (0.32 * t + 0.08 * t * t), 0.48 * t - 0.08 * t * t, -0.3 * t + 0.12 * t ** 3]))
    main = np.array(main, np.float32)
    rad = np.linspace(0.032, 0.012, len(main))
    m.extend(tube(main, rad, col, sides=6))
    for i, (k, ln) in enumerate([(2, 0.2), (4, 0.24), (6, 0.18), (8, 0.13)]):
        p0 = main[min(k, len(main) - 1)]
        d = np.array([sx * 0.15 * (i % 2), 0.7, 0.75 if i < 3 else -0.2])
        d /= np.linalg.norm(d)
        seg = np.array([p0 + d * ln * t for t in np.linspace(0, 1, 4)], np.float32)
        m.extend(tube(seg, np.linspace(0.02, 0.008, 4), col, sides=5))
    # Brote hacia adelante, sobre la frente.
    seg = np.array([base + np.array([sx * 0.04, 0.05, 0.03]) + np.array([sx * 0.02, 0.09, 0.14]) * t for t in np.linspace(0, 1, 4)], np.float32)
    m.extend(tube(seg, np.linspace(0.022, 0.009, 4), col, sides=5))
    return m


def build_reindeer_head():
    els = []
    els += chain([0, 1.28, 0.48], [0, 1.64, 0.78], 0.13, 0.085)
    els += chain([0, 1.4, 0.55], [0, 1.58, 0.68], 0.09, 0.07)  # melena del cuello
    els += chain([0, 1.74, 0.85], [0, 1.75, 0.88], 0.12, 0.12)
    els += chain([0, 1.73, 0.92], [0, 1.68, 1.08], 0.095, 0.065)
    els += chain([0, 1.66, 0.94], [0, 1.645, 1.02], 0.065, 0.055)
    m = metaball_mesh(els, 0.03)
    m = color_reindeer(m, head=True)
    # Orejas.
    for sx in (-1, 1):
        R = rot_z(sx * 0.9) @ rot_x(-0.3)
        m.extend(ellipsoid([sx * 0.14, 1.84, 0.8], [0.035, 0.1, 0.05], FUR * 1.05, nu=8, nv=6, R=R))
        m.extend(ellipsoid([sx * 0.15, 1.85, 0.815], [0.018, 0.075, 0.03], CREAM, nu=6, nv=5, R=R))
        # Ojos brillantes.
        m.extend(ellipsoid([sx * 0.1, 1.78, 0.94], [0.026, 0.03, 0.026], hexc('#0d0907'), nu=8, nv=6))
        m.extend(ellipsoid([sx * 0.108, 1.792, 0.958], [0.007, 0.007, 0.007], hexc('#ffffff'), nu=5, nv=4))
        m.extend(antler(sx))
    # Collar rojo con cascabel dorado.
    c = np.array([0, 1.42, 0.6], np.float32)
    X = np.array([1, 0, 0], np.float32)
    P = np.array([0, -0.63, 0.776], np.float32)
    ring = [c + 0.125 * (math.cos(a) * X + math.sin(a) * P) for a in np.linspace(0, 2 * math.pi, 25)]
    m.extend(tube(np.array(ring), 0.026, hexc('#b3122a'), sides=6))
    m.extend(ellipsoid(c + P * 0.19, [0.05, 0.05, 0.05], hexc('#e8b545'), nu=10, nv=7))
    return m


def build_reindeer_body():
    m = metaball_mesh(body_elements(False), 0.035)
    return color_reindeer(m)


def build_reindeer_rest():
    m = metaball_mesh(body_elements(True), 0.035)
    return color_reindeer(m)


# ---------- reno que camina: tronco sin patas + una pata delantera y una trasera sueltas ----------
# Las patas se arman en su lugar (para que el color salga igual que en el reno quieto) y después se corren para
# que la cadera quede en el origen: en JS se cuelgan de LEG_HIPS y se balancean alrededor de x.
LEG_F = [[0.15, 1.02, 0.37], [0.15, 0.96, 0.38], [0.15, 0.74, 0.42], [0.15, 0.5, 0.45], [0.15, 0.16, 0.43], [0.15, 0.05, 0.46]]
LEG_F_R = [0.075, 0.08, 0.065, 0.045, 0.035, 0.042]
LEG_B = [[0.135, 1.06, -0.43], [0.135, 1.0, -0.44], [0.15, 0.78, -0.5], [0.15, 0.5, -0.6], [0.15, 0.16, -0.52], [0.15, 0.05, -0.49]]
LEG_B_R = [0.11, 0.12, 0.09, 0.048, 0.035, 0.042]
LEG_HIPS = {'f': LEG_F[1], 'b': LEG_B[1]}


def build_reindeer_trunk():
    # El mismo cuerpo que body_elements(False), sin las patas.
    els = []
    els += chain([0, 1.04, -0.42], [0, 1.08, 0.3], 0.2, 0.22)
    els += chain([0, 1.0, -0.15], [0, 1.0, 0.15], 0.17, 0.17)
    els += chain([0, 1.12, 0.34], [0, 1.2, 0.46], 0.2, 0.15)
    els += chain([0, 1.1, -0.46], [0, 1.13, -0.56], 0.19, 0.15)
    els += chain([0, 1.16, -0.66], [0, 1.24, -0.76], 0.07, 0.05)  # colita
    # Hombros y muslos: tapan la unión con las patas cuando se balancean.
    for sx in (-1, 1):
        els += limb([[sx * 0.15, 0.98, 0.38], [sx * 0.15, 0.86, 0.405]], [0.085, 0.075])
        els += limb([[sx * 0.125, 1.02, -0.44], [sx * 0.14, 0.86, -0.48]], [0.125, 0.105])
    m = metaball_mesh(els, 0.035)
    m = color_reindeer(m)
    m.extra = {'hips': {'f': LEG_HIPS['f'], 'b': LEG_HIPS['b']}}
    return m


def _leg(pts, rhos, hip):
    m = metaball_mesh(limb(pts, rhos), 0.03)
    m = color_reindeer(m)
    m.v = (m.v - np.asarray(hip, np.float32)).astype(np.float32)
    return m


def build_reindeer_leg_f():
    return _leg(LEG_F, LEG_F_R, LEG_HIPS['f'])


def build_reindeer_leg_b():
    return _leg(LEG_B, LEG_B_R, LEG_HIPS['b'])


# ---------- trineo ----------
RED = hexc('#a5162a')
GOLD = hexc('#ffffff')


def build_sleigh():
    """Caja del trineo: costados con el borde de arriba en curva (respaldo alto, adelante enrulado), piso y asiento de
    terciopelo. Mira hacia +z. Los patines dorados son otra pieza (`sleigh_runner`, material metálico)."""
    m = M()
    zs = np.linspace(-0.85, 0.85, 34)
    top = 0.62 + 0.42 * sstep(-0.2, -0.85, zs) + 0.28 * sstep(0.25, 0.85, zs) - 0.06 * np.sin((zs + 0.85) * 3)
    bot = 0.36 + 0.05 * sstep(0.4, 0.85, zs)
    for sx in (-1, 1):
        for xx in (0.56, 0.5):
            P = np.stack([np.stack([np.full_like(zs, sx * xx), bot, zs], 1), np.stack([np.full_like(zs, sx * xx), top, zs], 1)], 1)
            P = P.reshape(-1, 3)
            f = grid_faces(len(zs), 2, wrap_u=False)
            if (sx > 0) == (xx < 0.53):
                f = f[:, ::-1]
            m.add(P, f, RED)
        # Canto superior (une las dos caras del costado).
        P = np.stack([np.stack([np.full_like(zs, sx * 0.5), top, zs], 1), np.stack([np.full_like(zs, sx * 0.56), top, zs], 1)], 1).reshape(-1, 3)
        f = grid_faces(len(zs), 2, wrap_u=False)
        m.add(P, f if sx > 0 else f[:, ::-1], RED * 1.1)
        # Filete dorado en el borde.
        path = np.stack([np.full_like(zs, sx * 0.565), top + 0.01, zs], 1)
        m.extend(tube(path, 0.022, hexc('#e0a83a'), sides=6))
        # Voluta dorada pintada en el costado.
        sp = []
        for t in np.linspace(0, 1, 30):
            a = t * 4.2 * math.pi
            r = 0.13 * (1 - t * 0.8)
            sp.append([sx * 0.57, 0.6 + math.sin(a) * r, 0.1 + math.cos(a) * r])
        m.extend(tube(np.array(sp), 0.011, hexc('#e8b545'), sides=5, caps=False))
    # Respaldo, frente, piso y asiento.
    m.extend(box([0, 0.73, -0.83], [0.5, 0.36, 0.03], RED * 0.9))
    m.extend(box([0, 0.55, 0.83], [0.5, 0.2, 0.03], RED * 0.9))
    m.extend(box([0, 0.37, 0], [0.5, 0.025, 0.85], hexc('#3a1a12')))
    m.extend(box([0, 0.55, -0.45], [0.48, 0.07, 0.3], hexc('#6d0f20')))
    m.extend(box([0, 0.85, -0.76], [0.48, 0.22, 0.06], hexc('#6d0f20')))
    # Regalos amontonados adelante, con sus cintas.
    gifts = [([0.18, 0.55, 0.35], [0.16, 0.16, 0.16], '#2f7a4a', '#f3d27a'), ([-0.2, 0.52, 0.42], [0.18, 0.13, 0.15], '#f2efe8', '#c2182e'),
             ([0.0, 0.75, 0.42], [0.12, 0.1, 0.12], '#c2182e', '#f3d27a'), ([-0.15, 0.5, 0.05], [0.14, 0.1, 0.18], '#2b5fa8', '#f2efe8'),
             ([0.25, 0.48, 0.0], [0.12, 0.09, 0.12], '#e8b545', '#c2182e')]
    for c, h, cb, cr in gifts:
        m.extend(box(c, h, hexc(cb)))
        m.extend(box(c, [h[0] + 0.005, h[1] + 0.005, h[2] * 0.18], hexc(cr)))
        m.extend(box(c, [h[0] * 0.18, h[1] + 0.006, h[2] + 0.005], hexc(cr)))
        m.extend(ellipsoid([c[0] - 0.04, c[1] + h[1] + 0.03, c[2]], [0.05, 0.03, 0.025], hexc(cr), nu=8, nv=5, R=rot_z(0.5)))
        m.extend(ellipsoid([c[0] + 0.04, c[1] + h[1] + 0.03, c[2]], [0.05, 0.03, 0.025], hexc(cr), nu=8, nv=5, R=rot_z(-0.5)))
    # Manta escocesa doblada sobre el asiento.
    m.extend(box([0.05, 0.65, -0.45], [0.42, 0.035, 0.22], hexc('#2d6a3e')))
    m.extend(box([0.05, 0.66, -0.45], [0.43, 0.03, 0.03], hexc('#c2182e')))
    return m


def build_sleigh_runner():
    """Patines: dos tubos que corren por el piso y se enrulan adelante, con soportes al cajón."""
    m = M()
    for sx in (-1, 1):
        pts = [[sx * 0.48, 0.05, -1.0], [sx * 0.48, 0.03, -0.5], [sx * 0.48, 0.03, 0.5], [sx * 0.48, 0.06, 0.9], [sx * 0.48, 0.2, 1.15],
               [sx * 0.48, 0.45, 1.22], [sx * 0.48, 0.62, 1.12], [sx * 0.48, 0.62, 0.98], [sx * 0.48, 0.52, 0.95], [sx * 0.48, 0.47, 1.03]]
        from_path = smooth(np.array(pts, np.float32), 6)
        m.extend(tube(from_path, 0.03, GOLD, sides=8))
        for z in (-0.6, 0.0, 0.55):
            m.extend(tube(np.array([[sx * 0.48, 0.04, z], [sx * 0.5, 0.2, z], [sx * 0.52, 0.38, z]], np.float32), 0.018, GOLD, sides=6))
    return m


def smooth(pts, per=6):
    ext = np.vstack([2 * pts[0] - pts[1], pts, 2 * pts[-1] - pts[-2]])
    out = []
    for i in range(1, len(ext) - 2):
        p0, p1, p2, p3 = ext[i - 1], ext[i], ext[i + 1], ext[i + 2]
        for t in np.linspace(0, 1, per, endpoint=False):
            out.append(0.5 * ((2 * p1) + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (-p0 + 3 * p1 - 3 * p2 + p3) * t ** 3))
    out.append(pts[-1])
    return np.array(out, np.float32)


# ---------- muñeco de nieve ----------
def lumpy_ball(c, r, seed, nu=20, nv=14):
    m = ellipsoid(c, [r, r * 0.94, r], SNOW, nu=nu, nv=nv)
    n = m.normals()
    m.v = m.v + n * (noise3(m.v, 3.0 / r, seed) * r * 0.045)[:, None]
    # Nieve con sombra azulada en lo de abajo.
    k = sstep(0.3, -0.8, n[:, 1])
    m.c = (SNOW * (1 - 0.18 * k[:, None]) + hexc('#bcd0ec') * 0.18 * k[:, None]).astype(np.float32)
    return m


def build_snowman():
    m = M()
    m.extend(lumpy_ball([0, 0.5, 0], 0.56, 1))
    m.extend(lumpy_ball([0, 1.22, 0], 0.4, 2))
    m.extend(lumpy_ball([0, 1.76, 0], 0.29, 3))
    coal = hexc('#15110f')
    for sx in (-1, 1):
        m.extend(ellipsoid([sx * 0.1, 1.84, 0.255], [0.035, 0.035, 0.025], coal, nu=8, nv=6))
    for i, a in enumerate(np.linspace(-0.55, 0.55, 5)):
        m.extend(ellipsoid([math.sin(a) * 0.19, 1.67 - math.cos(a) * 0.07 + 0.07, math.cos(a) * 0.235], [0.022] * 3, coal, nu=6, nv=5))
    for y, z in ((1.36, 0.385), (1.2, 0.4), (1.04, 0.38), (0.72, 0.53)):
        m.extend(ellipsoid([0, y, z], [0.04, 0.04, 0.03], coal, nu=8, nv=6))
    # Nariz de zanahoria.
    nose = np.array([[0, 1.76, 0.27], [0, 1.755, 0.37], [0, 1.75, 0.46]], np.float32)
    m.extend(tube(nose, np.array([0.045, 0.028, 0.006]), hexc('#e8731e'), sides=8))
    # Bufanda a rayas rojas y verdes, con la punta colgando.
    ring = []
    for a in np.linspace(0, 2 * math.pi, 31):
        ring.append([math.sin(a) * 0.3, 1.5 + 0.02 * math.sin(a * 3), math.cos(a) * 0.3])
    ring = np.array(ring, np.float32)
    stripe = np.where((np.arange(len(ring)) // 2) % 2 == 0, 1, 0)[:, None]
    cols = hexc('#c2182e') * stripe + hexc('#2d6a3e') * (1 - stripe)
    m.extend(tube(ring, 0.075, cols, sides=8))
    tail = np.array([[0.2, 1.48, 0.24], [0.26, 1.3, 0.3], [0.29, 1.12, 0.33], [0.3, 1.0, 0.33]], np.float32)
    tail = smooth(tail, 4)
    st = np.where((np.arange(len(tail)) // 2) % 2 == 0, 1, 0)[:, None]
    m.extend(tube(tail, np.linspace(0.07, 0.055, len(tail)), hexc('#c2182e') * st + hexc('#2d6a3e') * (1 - st), sides=6))
    # Gorro de lana con pompón.
    hat = lathe([(0.0, 1.93), (0.27, 1.93), (0.285, 1.98), (0.27, 2.04), (0.24, 2.12), (0.19, 2.22), (0.12, 2.3), (0.05, 2.35), (0, 2.36)],
                hexc('#2d6a3e'), sides=16)
    k = sstep(2.0, 1.95, hat.v[:, 1])
    hat.c = (hat.c * (1 - k[:, None]) + hexc('#f2efe8') * k[:, None]).astype(np.float32)
    m.extend(hat)
    m.extend(lumpy_ball([0, 2.4, 0], 0.075, 5, nu=10, nv=8))
    # Brazos de rama.
    for sx in (-1, 1):
        arm = np.array([[sx * 0.33, 1.3, 0], [sx * 0.6, 1.48, 0.05], [sx * 0.85, 1.62, 0.08]], np.float32)
        m.extend(tube(arm, np.linspace(0.028, 0.012, 3), hexc('#4a3020'), sides=5))
        tw = np.array([[sx * 0.72, 1.55, 0.06], [sx * 0.8, 1.72, 0.05]], np.float32)
        m.extend(tube(tw, np.array([0.012, 0.006]), hexc('#4a3020'), sides=4))
    return m


# ---------- corona, bastón, regalo ----------
def build_wreath():
    """Corona de pino (radio 0,32) con bayas y moño rojo abajo; mira hacia +z, centrada en el origen."""
    m = M()
    for i in range(46):
        a = i / 46 * 2 * math.pi
        for j in range(2):
            aa = a + j * 0.07
            rr = 0.32 + RNG.uniform(-0.06, 0.06)
            c = [math.sin(aa) * rr, math.cos(aa) * rr, RNG.uniform(-0.02, 0.04)]
            R = rot_z(-aa + RNG.uniform(-0.8, 0.8)) @ rot_x(RNG.uniform(-0.5, 0.5))
            e = ellipsoid(c, [0.05, 0.11, 0.032], NEEDLE_MID * RNG.uniform(0.75, 1.15), nu=5, nv=4, R=R)
            m.extend(e)
    m = paint_snow(m, 0.7, seed=8, lo=0.5, hi=0.9)
    for i in range(14):
        a = RNG.uniform(0, 2 * math.pi)
        c0 = np.array([math.sin(a) * 0.32, math.cos(a) * 0.32, 0.07])
        for k in range(3):
            m.extend(ellipsoid(c0 + RNG.normal(0, 0.022, 3), [0.022] * 3, hexc('#c8102e'), nu=6, nv=5))
    # Moño.
    red = hexc('#c2182e')
    for sx in (-1, 1):
        m.extend(ellipsoid([sx * 0.09, -0.3, 0.08], [0.1, 0.06, 0.03], red, nu=10, nv=6, R=rot_z(sx * 0.35)))
        tail = np.array([[sx * 0.02, -0.33, 0.08], [sx * 0.07, -0.45, 0.07], [sx * 0.1, -0.56, 0.06]], np.float32)
        m.extend(tube(tail, np.array([0.03, 0.026, 0.022]), red, sides=5))
    m.extend(ellipsoid([0, -0.31, 0.1], [0.04, 0.04, 0.035], red * 0.85, nu=8, nv=6))
    return m


def build_candy_cane():
    pts = [[0, 0, 0], [0, 0.35, 0], [0, 0.7, 0], [0, 0.88, 0]]
    for a in np.linspace(0, math.pi, 12)[1:]:
        pts.append([0, 0.88 + math.sin(a) * 0.13, (1 - math.cos(a)) * 0.13])
    pts.append([0, 0.8, 0.26])
    path = smooth(np.array(pts, np.float32), 6)
    sides = 10
    m = tube(path, 0.038, [1, 1, 1], sides=sides)
    # Rayas en espiral: según la distancia a lo largo y el ángulo alrededor.
    seg = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(path, axis=0), axis=1))])
    n = len(path)
    k_side = np.repeat(np.arange(sides), n)
    k_path = np.tile(np.arange(n), sides)
    phase = seg[k_path] / 0.11 + k_side / sides
    red = (np.floor(phase) % 2 == 0).astype(np.float32)
    col = hexc('#f4f1ec')[None] * (1 - red[:, None]) + hexc('#c8102e')[None] * red[:, None]
    m.c[:len(col)] = col
    return m


def build_gift_box():
    """Caja de regalo de 1 m (la app la escala y la tiñe), apoyada en y=0, con canto apenas redondeado."""
    m = M()
    s = 0.5
    m.extend(box([0, s, 0], [s, s, s], [1, 1, 1]))
    m.extend(box([0, 2 * s + 0.02, 0], [s + 0.03, 0.06, s + 0.03], [0.96, 0.96, 0.96]))  # tapa
    return m


def build_gift_ribbon():
    m = M()
    w = 0.09
    m.extend(box([0, 0.52, 0], [0.505, 0.53, w], [1, 1, 1]))
    m.extend(box([0, 0.52, 0], [w, 0.53, 0.505], [1, 1, 1]))
    m.extend(box([0, 1.04, 0], [0.535, 0.065, w], [1, 1, 1]))
    m.extend(box([0, 1.04, 0], [w, 0.065, 0.535], [1, 1, 1]))
    for a in (0.6, -0.6, 0.6 + math.pi, -0.6 + math.pi):
        R = rot_y(a) @ rot_z(0.45)
        m.extend(ellipsoid(np.array([math.cos(a) * 0.14, 1.16, -math.sin(a) * 0.14]), [0.17, 0.08, 0.05], [1, 1, 1], nu=10, nv=6, R=R))
    m.extend(ellipsoid([0, 1.14, 0], [0.07, 0.06, 0.07], [1, 1, 1], nu=8, nv=6))
    return m


# ---------- rincón de la fogata (lo más acogedor del jardín) ----------
BARK = hexc('#4a3021')
BARK_DARK = hexc('#2a1a12')
WOOD = hexc('#c79a62')
CHAR = hexc('#17110e')


def bark_tube(path, radius, seed, sides=14, cap_rings=True):
    """Tronco: tubo con corteza (surcos a lo largo y nudos), color de corteza con vetas y las puntas con anillos."""
    path = np.asarray(path, np.float32)
    n = len(path)
    T, A, B = frame_along(path)
    ang = np.linspace(0, 2 * math.pi, sides, endpoint=False)
    s = np.linspace(0, 1, n)
    rad = np.broadcast_to(np.asarray(radius, np.float32), (n,))
    ring = []
    cols = []
    for i in range(n):
        for k in range(sides):
            # Surcos de la corteza: más hondos cada tantos lados, que serpentean a lo largo.
            g = 0.9 + 0.1 * math.cos(ang[k] * 7 + s[i] * 9 + seed) + 0.04 * math.sin(s[i] * 23 + k * 1.7 + seed)
            r = rad[i] * g
            ring.append(path[i] + r * (math.cos(ang[k]) * A[i] + math.sin(ang[k]) * B[i]))
            cols.append(BARK * (0.72 + 0.4 * (g - 0.85)) + BARK_DARK * 0.0)
    ring = np.asarray(ring, np.float32).reshape(n, sides, 3).transpose(1, 0, 2).reshape(-1, 3)
    cols = np.asarray(cols, np.float32).reshape(n, sides, 3).transpose(1, 0, 2).reshape(-1, 3)
    m = M().add(ring, grid_faces(sides, n), cols)
    a, b, c = (m.v[m.f[:, i]] for i in range(3))
    k = m.f[:, 0] % n
    if (np.cross(b - a, c - a) * ((a + b + c) / 3 - path[k])).sum() < 0:
        m.f = m.f[:, ::-1].copy()
    if cap_rings:
        for end, nb in ((0, 1), (n - 1, n - 2)):
            # La cara cortada: anillos de crecimiento claros y oscuros, de afuera (corteza) hacia adentro.
            rr = np.linspace(1, 0, 6)
            P, Cc = [], []
            for j, f in enumerate(rr):
                for kk in range(sides):
                    P.append(path[end] + rad[end] * f * 0.93 * (math.cos(ang[kk]) * A[end] + math.sin(ang[kk]) * B[end]))
                    Cc.append(BARK_DARK if j == 0 else WOOD * (0.82 if j % 2 else 1.0))
            P = np.asarray(P, np.float32)
            f = []
            for j in range(len(rr) - 1):
                for kk in range(sides):
                    k2 = (kk + 1) % sides
                    f.append([j * sides + kk, j * sides + k2, (j + 1) * sides + k2, (j + 1) * sides + kk])
            fs = quads(f)
            a2, b2, c2 = (P[fs[:, i]] for i in range(3))
            if (np.cross(b2 - a2, c2 - a2) @ (path[end] - path[nb])).sum() < 0:
                fs = fs[:, ::-1]
            m.add(P, fs, np.asarray(Cc, np.float32))
    return m


def build_fire_ring():
    """Fogata: un aro de piedras con nieve arriba, la cama de brasas y ceniza, y leña armada en tienda (puntas
    quemadas). El fuego, las chispas y la luz van en la app. Centro en el origen, apoyado en y=0."""
    m = M()
    for i in range(12):
        a = i / 12 * 2 * math.pi + RNG.uniform(-0.08, 0.08)
        r = 0.66 + RNG.uniform(-0.03, 0.03)
        s = RNG.uniform(0.12, 0.17)
        st = ellipsoid([math.sin(a) * r, s * 0.55, math.cos(a) * r], [s * 1.25, s * 0.8, s], hexc('#6b6f78') * RNG.uniform(0.75, 1.1), nu=10, nv=7, R=rot_y(a))
        nrm = st.normals()
        st.v = st.v + nrm * (noise3(st.v, 9.0, i) * 0.025)[:, None]
        # Lo de adentro, ennegrecido por el fuego.
        inner = sstep(0.2, -0.6, (nrm[:, 0] * math.sin(a) + nrm[:, 2] * math.cos(a)))
        st.c = (st.c * (1 - 0.7 * inner[:, None]) + CHAR * 0.7 * inner[:, None]).astype(np.float32)
        m.extend(paint_snow(st, 0.75, seed=i, lo=0.72, hi=0.97))
    # Ceniza y brasas: un disco apenas abombado.
    rr = np.linspace(0, 0.56, 6)
    ang = np.linspace(0, 2 * math.pi, 20, endpoint=False)
    P, Cc = [], []
    for r in rr:
        for a in ang:
            P.append([math.sin(a) * r, 0.03 + 0.04 * (1 - r / 0.56), math.cos(a) * r])
            k = 1 - r / 0.56
            Cc.append(hexc('#3a2a24') * (1 - k) + hexc('#5a2a14') * k)
    f = []
    for j in range(len(rr) - 1):
        for kk in range(len(ang)):
            k2 = (kk + 1) % len(ang)
            f.append([j * len(ang) + kk, (j + 1) * len(ang) + kk, (j + 1) * len(ang) + k2, j * len(ang) + k2])
    bed = M().add(np.asarray(P, np.float32), quads(f), np.asarray(Cc, np.float32))
    a2, b2, c2 = (bed.v[bed.f[:, i]] for i in range(3))
    if np.cross(b2 - a2, c2 - a2)[:, 1].sum() < 0:
        bed.f = bed.f[:, ::-1].copy()
    m.extend(bed)
    # Leña en tienda: cinco palos que se juntan arriba del centro.
    apex = np.array([0, 0.62, 0], np.float32)
    for i in range(5):
        a = i / 5 * 2 * math.pi + 0.3
        base = np.array([math.sin(a) * 0.42, 0.05, math.cos(a) * 0.42], np.float32)
        top = apex + np.array([math.sin(a) * 0.06, 0, math.cos(a) * 0.06], np.float32)
        path = np.linspace(base, top + (top - base) * 0.12, 7)
        lg = bark_tube(path, np.linspace(0.06, 0.045, 7), i * 2, sides=9)
        # Puntas carbonizadas: cuanto más arriba, más negro.
        h = sstep(0.25, 0.6, lg.v[:, 1])
        lg.c = (lg.c * (1 - h[:, None]) + CHAR * h[:, None]).astype(np.float32)
        m.extend(lg)
    # Dos leños cruzados abajo.
    for a in (0.5, 0.5 + math.pi / 2):
        d = np.array([math.sin(a), 0, math.cos(a)], np.float32) * 0.36
        path = np.linspace(-d + [0, 0.1, 0], d + [0, 0.1, 0], 6)
        lg = bark_tube(path, 0.065, 7 + a, sides=9)
        lg.c = (lg.c * 0.5 + CHAR * 0.5).astype(np.float32)
        m.extend(lg)
    return m


def build_log_seat():
    """Tronco caído para sentarse (1,5 m a lo largo de x, apoyado en y=0) con nieve arriba y una ramita cortada."""
    m = M()
    xs = np.linspace(-0.75, 0.75, 16)
    path = np.stack([xs, 0.21 + 0.012 * np.sin(xs * 3), 0.015 * np.sin(xs * 2.2)], 1)
    lg = bark_tube(path, 0.21 * (1 + 0.05 * np.cos(xs * 2.1)), 3, sides=16)
    m.extend(paint_snow(lg, 0.9, seed=4, lo=0.62, hi=0.92))
    stub = np.array([[0.32, 0.36, -0.08], [0.38, 0.46, -0.13]], np.float32)
    m.extend(bark_tube(stub, np.array([0.045, 0.038]), 9, sides=8))
    return m


def build_stump():
    """Tocón que hace de mesita: corteza, la cara de arriba con anillos y un poco de nieve en el borde."""
    path = np.array([[0, -0.02, 0], [0, 0.08, 0], [0, 0.22, 0], [0, 0.42, 0]], np.float32)
    st = bark_tube(path, np.array([0.33, 0.27, 0.25, 0.245]), 11, sides=18)
    st.c = (st.c * 1.25).astype(np.float32)
    m = st  # sin nieve arriba: ahí se apoyan las tazas y se ven los anillos
    # Tres raíces que se meten en la nieve.
    for i in range(3):
        a = i / 3 * 2 * math.pi + 0.4
        d = np.array([math.sin(a), 0, math.cos(a)], np.float32)
        path = np.array([d * 0.2 + [0, 0.12, 0], d * 0.34 + [0, 0.04, 0], d * 0.46 + [0, -0.03, 0]], np.float32)
        m.extend(bark_tube(path, np.array([0.07, 0.05, 0.03]), 20 + i, sides=7, cap_rings=False))
    return m


def build_mug():
    """Taza de chocolate caliente con malvaviscos (roja con una guarda blanca). Apoyada en y=0, 11 cm de alto."""
    prof = [(0.0, 0.0), (0.042, 0.0), (0.046, 0.006), (0.048, 0.05), (0.0484, 0.058), (0.0486, 0.062), (0.0488, 0.078), (0.049, 0.082), (0.05, 0.11),
            (0.044, 0.11), (0.042, 0.06), (0.04, 0.012), (0.0, 0.012)]
    mug = lathe(prof, hexc('#b3172b'), sides=18)
    band = (mug.v[:, 1] > 0.06) & (mug.v[:, 1] < 0.08) & (np.hypot(mug.v[:, 0], mug.v[:, 2]) > 0.0485)
    mug.c[band] = hexc('#f4efe6')
    m = M().extend(mug)
    # Chocolate adentro.
    ang = np.linspace(0, 2 * math.pi, 18, endpoint=False)
    P = np.vstack([[[0, 0.098, 0]], np.stack([np.cos(ang) * 0.043, np.full_like(ang, 0.098), np.sin(ang) * 0.043], 1)]).astype(np.float32)
    f = [[0, 1 + (k + 1) % 18, 1 + k] for k in range(18)]
    m.add(P, f, hexc('#5a2f1a'))
    for i, (x, z) in enumerate(((0.012, 0.008), (-0.014, 0.01), (0.0, -0.016))):
        m.extend(box([x, 0.103, z], [0.011, 0.008, 0.011], hexc('#fbf6ee')).moved(lambda v, i=i, x=x, z=z: (v - [x, 0.103, z]) @ rot_y(i * 0.7).T + [x, 0.103, z]))
    handle = np.array([[0.048, 0.088, 0], [0.072, 0.085, 0], [0.082, 0.062, 0], [0.073, 0.038, 0], [0.049, 0.032, 0]], np.float32)
    m.extend(tube(smooth(handle, 4), 0.008, hexc('#b3172b'), sides=6))
    return m


def build_blanket():
    """Manta escocesa caída sobre un tronco de radio 0,21 (a lo largo de x, de 0,9 m de ancho): cuelga adelante y
    atrás con pliegues, con flecos en los bordes. El tartán va pintado en los vértices."""
    nx, ns = 40, 46
    R = 0.225
    xs = np.linspace(-0.45, 0.45, nx)
    # Corte transversal: cuelga adelante (z+), pasa por arriba del tronco y cae atrás.
    hang = 0.26
    pts = []
    for t in np.linspace(0, 1, ns):
        L = hang + math.pi * R + hang
        d = t * L
        if d < hang:
            pts.append((R + 0.004 * d, 0.21 - (hang - d) * 0.95, d))
        elif d < hang + math.pi * R:
            a = (d - hang) / R
            pts.append((R * math.cos(a), 0.21 + R * math.sin(a), d))
        else:
            e = d - hang - math.pi * R
            pts.append((-R - 0.004 * e, 0.21 - e * 0.95, d))
    P, Cc = [], []
    base = hexc('#9c1f2a')
    green = hexc('#1f4a32')
    navy = hexc('#1d2a4a')
    yellow = hexc('#e8c25a')
    for x in xs:
        for (z, y, d) in pts:
            # Pliegues en lo que cuelga (crecen hacia abajo).
            hangk = max(0.0, 0.21 - y) / 0.25
            zz = z + math.copysign(1, z) * 0.018 * hangk * math.sin(x * 21 + d * 2)
            yy = y + 0.01 * hangk * math.sin(x * 13)
            P.append([x, yy, zz])
            # Tartán: bandas anchas verdes y azules y una línea amarilla fina, en las dos direcciones.
            def band(u):
                u = (u % 0.3) / 0.3
                return 'g' if u < 0.22 else 'n' if 0.5 < u < 0.64 else 'y' if 0.82 < u < 0.86 else ''
            bx, bs = band(x + 0.45), band(d)
            c = base.copy()
            for b in (bx, bs):
                if b == 'g':
                    c = c * 0.45 + green * 0.55
                elif b == 'n':
                    c = c * 0.5 + navy * 0.5
                elif b == 'y':
                    c = c * 0.3 + yellow * 0.7
            Cc.append(c)
    P = np.asarray(P, np.float32)
    f = grid_faces(nx, ns, wrap_u=False)
    m = M().add(P, f, np.asarray(Cc, np.float32))
    # Que mire hacia afuera (arriba en la parte de arriba del tronco).
    a, b, c = (m.v[m.f[:, i]] for i in range(3))
    top = (a[:, 1] > 0.4)
    if (np.cross(b - a, c - a)[top, 1]).sum() < 0:
        m.f = m.f[:, ::-1].copy()
    # Doble cara: la manta se ve de los dos lados.
    back = M()
    back.v = m.v - m.normals() * 0.005
    back.f = m.f[:, ::-1].copy()
    back.c = m.c * 0.8
    m.extend(back)
    # Flecos: hilitos en los dos bordes de abajo.
    for end in (0, ns - 1):
        z, y, d = pts[end]
        for x in np.linspace(-0.43, 0.43, 22):
            path = np.array([[x, y + 0.004, z], [x + 0.004, y - 0.035, z + math.copysign(0.004, z)]], np.float32)
            m.extend(tube(path, 0.0045, base * 0.9, sides=4, caps=False))
    return m


def build_icicles():
    """Carámbanos: un reborde de nieve de 1 m a lo largo de x (en y=0) y estalactitas de hielo colgando, de largos
    distintos. La app los repite por el borde del muro del salón y bajo los techitos de los faroles."""
    m = M()
    xs = np.linspace(-0.5, 0.5, 14)
    ledge = np.stack([xs, 0.012 * np.sin(xs * 17), 0.01 * np.cos(xs * 11)], 1)
    m.extend(tube(ledge, 0.035 + 0.008 * np.sin(xs * 23), SNOW, sides=7, caps=False))
    ice = hexc('#cfe6fa')
    tip = hexc('#eaf6ff')
    for i, x in enumerate(np.linspace(-0.46, 0.46, 11) + RNG.uniform(-0.025, 0.025, 11)):
        L = RNG.uniform(0.06, 0.36) * (1.0 if i % 3 else 0.55)
        r0 = 0.012 + L * 0.06
        n = 7
        ys = -np.linspace(0.01, L, n) ** 1.0
        path = np.stack([np.full(n, x) + 0.01 * np.sin(np.linspace(0, 2, n) + i), ys, np.full(n, 0.005) + 0.006 * np.cos(np.linspace(0, 3, n) + i)], 1)
        rad = r0 * (1 - np.linspace(0, 1, n)) ** 0.9 + 0.0012
        cols = ice[None] * (1 - np.linspace(0, 1, n)[:, None]) + tip[None] * np.linspace(0, 1, n)[:, None]
        m.extend(tube(path, rad, cols, sides=6))
    return m


# ---------- guirnaldas de pino del salón ----------
SWAG_W = 1.9   # se hornea a su tamaño real y se guarda con el ancho en 1: la app la estira al largo de cada tramo
SWAG_SAG = 0.28  # la misma panza que la cuerda de lamparitas (`stringBetween` en navidad.js): las luces quedan entre las agujas


def swag_curve(t):
    return np.stack([(t - 0.5) * SWAG_W, -SWAG_SAG * 4 * t * (1 - t), np.zeros_like(t)], -1)


def pine_cone(c, L, R):
    """Piña chiquita colgando (eje hacia abajo), con escamas en anillos."""
    prof = []
    for k in range(7):
        y = -k / 6 * L
        r = R * math.sin(math.pi * (k + 0.6) / 7.2) * (1.0 if k % 2 else 0.82)
        prof.append((max(r, 0.002), y))
    prof.append((0.0, -L - 0.004))
    prof.insert(0, (0.0, 0.004))
    m = lathe(prof, hexc('#6b4226'), sides=7)
    tip = m.v[:, 1] < -L * 0.55
    m.c[tip] = hexc('#8a5a34')
    m.v += np.asarray(c, np.float32)
    return m


def needle_tuft(base, d, L, seed, k=9, col_in=None, col_tip=None):
    """Ramito de pino tipo cepillo: un tallito y agujas finitas (pirámides de 3 caras) que salen en espiral."""
    rng = np.random.default_rng(seed)
    d = np.asarray(d, np.float32)
    d = d / np.linalg.norm(d)
    up = np.array([0, 1, 0], np.float32) if abs(d[1]) < 0.9 else np.array([1, 0, 0], np.float32)
    a = np.cross(d, up)
    a /= np.linalg.norm(a)
    b = np.cross(d, a)
    col_in = NEEDLE_IN if col_in is None else col_in
    col_tip = NEEDLE_TIP if col_tip is None else col_tip
    V, F, Cc = [], [], []
    for i in range(k):
        t = (i + 0.5) / k
        p = np.asarray(base, np.float32) + d * (t * L)
        ph = i * 2.39996 + rng.uniform(0, 0.4)
        out = math.cos(ph) * a + math.sin(ph) * b
        nl = L * (0.42 - 0.22 * t) * rng.uniform(0.85, 1.15)
        tip = p + (out * 0.78 + d * 0.62) * nl
        w = 0.017
        o2 = np.cross(out, d)
        b0 = p + o2 * w
        b1 = p - o2 * w
        b2 = p - out * w * 0.6 + d * w
        n0 = len(V)
        V += [b0, b1, b2, tip]
        F += [[n0, n0 + 1, n0 + 3], [n0 + 1, n0 + 2, n0 + 3], [n0 + 2, n0, n0 + 3]]
        shade = rng.uniform(0.8, 1.15)
        Cc += [col_in * shade] * 3 + [col_tip * shade]
    # Puntita del ramito.
    p = np.asarray(base, np.float32) + d * L
    n0 = len(V)
    V += [p + a * 0.012, p - a * 0.012, p + b * 0.012, p + d * L * 0.25]
    F += [[n0, n0 + 2, n0 + 3], [n0 + 2, n0 + 1, n0 + 3], [n0 + 1, n0, n0 + 3]]
    Cc += [col_in] * 3 + [col_tip * 1.1]
    m = M().add(np.array(V, np.float32), np.array(F), np.array(Cc, np.float32))
    return m


def build_pine_swag():
    """Festón de pino colgando entre dos puntos (1,9 m, panza de 28 cm): ramitos de agujas finitas, piñas, bayas,
    dos bolitas y nieve en el lomo. Mira hacia +z (hacia el centro del salón). Se guarda con el ancho normalizado a 1."""
    m = M()
    n = 84
    for i in range(n):
        t = (i + RNG.uniform(0.2, 0.8)) / n
        p = swag_curve(np.array([t]))[0]
        thick = 0.06 + 0.05 * math.sin(math.pi * t)
        tang = np.array([SWAG_W, -SWAG_SAG * 4 * (1 - 2 * t), 0], np.float32)
        tang /= np.linalg.norm(tang)
        # Los ramitos salen hacia afuera del cordón, sobre todo hacia adelante, abajo y a lo largo.
        ph = RNG.uniform(-math.pi * 0.95, math.pi * 0.6)
        nrm = np.array([0, math.sin(ph), math.cos(ph)], np.float32)
        d = nrm * 0.75 + tang * RNG.choice([-1, 1]) * 0.6 + RNG.normal(0, 0.15, 3)
        L = RNG.uniform(0.16, 0.24) + thick * 0.6
        m.extend(needle_tuft(p + nrm * 0.03, d, L, int(RNG.integers(1 << 30)), k=9))
    m = paint_snow(m, 0.6, seed=21, lo=0.5, hi=0.9)
    # El cuerpo: un cordón mullido de agujas oscuras (lo que se ve entre los ramitos), sin nieve.
    k = 16
    core = swag_curve(np.linspace(0, 1, k))
    body = tube(core, 0.06 + 0.04 * np.sin(np.linspace(0, math.pi, k)), NEEDLE_IN * 1.1, sides=7, caps=False)
    body.v = body.v + body.normals() * (noise3(body.v, 14.0, 4) * 0.025)[:, None]
    m.extend(body)
    m = paint_snow(m, 0.6, seed=21, lo=0.5, hi=0.9)
    for t in (0.31, 0.69):
        p = swag_curve(np.array([t]))[0]
        m.extend(pine_cone(p + [0, -0.07, 0.07], 0.085, 0.032))
    for t in (0.2, 0.5, 0.8):
        c0 = swag_curve(np.array([t]))[0] + [0, -0.03, 0.1]
        for k in range(3):
            m.extend(ellipsoid(c0 + RNG.normal(0, 0.018, 3), [0.018] * 3, hexc('#c8102e'), nu=5, nv=4))
    for t, col in ((0.41, hexc('#d9a62a')), (0.59, hexc('#a3122a'))):
        p = swag_curve(np.array([t]))[0] + [0, -0.15, 0.08]
        m.extend(tube(np.array([p + [0, 0.09, 0], p + [0, 0.03, 0]]), 0.003, hexc('#c9a94a'), sides=4, caps=False))
        m.extend(ellipsoid(p, [0.036] * 3, col, nu=8, nv=6))
    return m


def build_bow():
    """Moño de terciopelo rojo con dos colitas sobre un ramito de pino y dos piñas (para los encuentros de los
    festones). Centro en el origen, mira hacia +z; las colitas caen hasta y≈-0,42."""
    m = M()
    for k in range(11):
        a = -math.pi / 2 + (k - 5) * 0.3
        d = np.array([math.cos(a), math.sin(a) * 0.8, 0.15], np.float32)
        m.extend(needle_tuft([0, 0, -0.04], d, RNG.uniform(0.2, 0.27), int(RNG.integers(1 << 30)), k=8))
    m = paint_snow(m, 0.5, seed=31, lo=0.55, hi=0.92)
    for sx in (-1, 1):
        m.extend(pine_cone([sx * 0.07, -0.1, 0.01], 0.09, 0.034))
    red = hexc('#b3122a')
    dark = hexc('#7d0c1d')
    for sx in (-1, 1):
        # Lazo: un óvalo hueco hecho tubo plano que sale del nudo.
        a = np.linspace(0, 2 * math.pi, 16)
        loop = np.stack([sx * (0.1 + np.cos(a + math.pi) * 0.1), np.sin(a) * 0.055 + 0.01, 0.06 + 0.015 * np.cos(a)], 1)
        loop[:, 0] += sx * 0.0
        r = 0.022 + 0.008 * (1 - np.cos(a)) / 2
        lp = tube(loop, r, red, sides=6, caps=False)
        shade = 0.85 + 0.15 * (lp.v[:, 1] > 0.02)
        lp.c = (lp.c * shade[:, None]).astype(np.float32)
        m.extend(lp)
        tail = smooth(np.array([[sx * 0.01, -0.02, 0.07], [sx * 0.06, -0.16, 0.075], [sx * 0.05, -0.3, 0.07], [sx * 0.09, -0.42, 0.065]], np.float32), 4)
        rad = np.linspace(0.024, 0.02, len(tail))
        tl = tube(tail, rad, red, sides=5)
        end = tl.v[:, 1] < -0.39
        tl.c[end] = dark
        m.extend(tl)
    m.extend(ellipsoid([0, 0.01, 0.085], [0.035, 0.032, 0.028], red * 0.9, nu=8, nv=6))
    return m



# ---------- el pueblito navideño (casas alrededor del jardín y en las afueras) ----------
# Cada casa son dos piezas: el cuerpo (`house_*`, con su color y oclusión) y la luz (`house_*_glow`: vidrios de las
# ventanas, faroles y lamparitas), que la app dibuja con un material que brilla (multiplica por un color HDR).
# Se arma con el frente hacia +z, apoyada en y=0 y centrada en el terreno que ocupa.
PLASTER = hexc('#efe1c6')
BEAM = hexc('#4b2e1d')
TRIM = hexc('#f2ece1')
SHINGLE = hexc('#6a2822')
SLATE = hexc('#3b404c')
STONE = hexc('#8f8880')
STONE_D = hexc('#625c56')
SHUT_G = hexc('#2c5639')
SHUT_R = hexc('#7e2520')
DOOR_R = hexc('#8a2621')
DOOR_G = hexc('#2b5036')
BRASS = hexc('#d8b15a')
PINE = hexc('#1d4a2b')
PINE_L = hexc('#3b7a44')
BERRY = hexc('#b3141f')
CURTAIN = hexc('#9c2a2a')
LACE = hexc('#efe6d6')
IRON = hexc('#23201f')
ICE = hexc('#cfe6fa')
# luces (en la pieza que brilla; la app las multiplica por un color HDR)
WARM_CORE = hexc('#ffd79a')
WARM_EDGE = hexc('#e7893a')
LAMP_GLOW = hexc('#ffc879')
FLAME = hexc('#ffd36b')
CANDLE = hexc('#fff2dc')
BULBS = [hexc('#ff3b2f'), hexc('#3cff5a'), hexc('#ffc23a'), hexc('#4f86ff'), hexc('#fff0c8')]
_VILLAGE = {}


def xf(m, R=None, t=(0, 0, 0)):
    o = M()
    v = m.v if R is None else m.v @ np.asarray(R, np.float32).T
    o.v = (v + np.asarray(t, np.float32)).astype(np.float32)
    o.f = m.f.copy()
    o.c = m.c.copy()
    return o


def poly(pts, color, out):
    """Polígono convexo (en abanico) con la cara hacia `out`."""
    P = np.asarray(pts, np.float32)
    f = np.array([[0, i, i + 1] for i in range(1, len(P) - 1)], np.int64)
    n = np.zeros(3, np.float32)
    for i in range(1, len(P) - 1):
        n += np.cross(P[i] - P[0], P[i + 1] - P[0])
    if np.dot(n, out) < 0:
        f = f[:, ::-1].copy()
    return M().add(P, f, color)


def obox(c, h, R, color):
    return xf(box([0, 0, 0], h, color), R, c)


def beam(p0, p1, t, d, color, up=(0, 0, 1)):
    """Viga de sección t x d entre dos puntos (para el entramado y las vigas inclinadas)."""
    p0, p1 = np.asarray(p0, np.float32), np.asarray(p1, np.float32)
    ax = p1 - p0
    L = float(np.linalg.norm(ax))
    X = ax / L
    Z = np.asarray(up, np.float32)
    Y = np.cross(Z, X)
    Y /= np.linalg.norm(Y)
    Z = np.cross(X, Y)
    R = np.stack([X, Y, Z], 1)
    return obox((p0 + p1) / 2, [L / 2, t / 2, d / 2], R, color)


def octa(c, s, color):
    P = np.array([[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]], np.float32) * np.asarray(s, np.float32)
    f = [[0, 2, 4], [4, 2, 1], [1, 2, 5], [5, 2, 0], [4, 3, 0], [1, 3, 4], [5, 3, 1], [0, 3, 5]]
    return fix_winding(M().add(P + np.asarray(c, np.float32), f, color))


def subdiv(m, maxlen=0.7):
    """Parte triángulos por el lado más largo hasta que ningún lado pase de `maxlen` (caras planas: sin grietas)."""
    V = [tuple(v) for v in m.v]
    C = [tuple(c) for c in m.c]
    out = []
    stack = [tuple(f) for f in m.f]
    while stack:
        a, b, c = stack.pop()
        pa, pb, pc = (np.array(V[i]) for i in (a, b, c))
        L = [np.linalg.norm(pb - pa), np.linalg.norm(pc - pb), np.linalg.norm(pa - pc)]
        k = int(np.argmax(L))
        if L[k] <= maxlen:
            out.append((a, b, c))
            continue
        i0, i1, i2 = [(a, b, c), (b, c, a), (c, a, b)][k]
        V.append(tuple((np.array(V[i0]) + np.array(V[i1])) / 2))
        C.append(tuple((np.array(C[i0]) + np.array(C[i1])) / 2))
        mid = len(V) - 1
        stack.append((i0, mid, i2))
        stack.append((mid, i1, i2))
    o = M()
    o.v = np.array(V, np.float32)
    o.c = np.array(C, np.float32)
    o.f = np.array(out, np.int64)
    return o


def gable_prism(hw, h, ridge, z0, z1, color):
    pent = [(-hw, 0), (hw, 0), (hw, h), (0, ridge), (-hw, h)]
    m = M()
    m.extend(poly([(x, y, z1) for x, y in pent], color, [0, 0, 1]))
    m.extend(poly([(x, y, z0) for x, y in pent], color, [0, 0, -1]))
    for i in range(1, 5):
        (xa, ya), (xb, yb) = pent[i], pent[(i + 1) % 5]
        out = np.array([(xa + xb) / 2, (ya + yb) / 2 - h * 0.55, 0], np.float32)
        m.extend(poly([(xa, ya, z0), (xb, yb, z0), (xb, yb, z1), (xa, ya, z1)], color, out))
    return subdiv(m, 1.25)


def snow_sheet(O, U, V, N, thick, seed, nu=8, nv=None, feather=0.02):
    """Manto de nieve sobre una superficie plana (techo, alero, toldo): grumoso, más fino en los bordes laterales."""
    O, U, V, N = (np.asarray(a, np.float32) for a in (O, U, V, N))
    nv = nv or max(4, int(np.linalg.norm(V) / 0.45) + 1)
    us = np.linspace(0, 1, nu)
    vs = np.linspace(0, 1, nv)
    P = []
    for u in us:
        for v in vs:
            P.append(O + U * u + V * v)
    P = np.array(P, np.float32)
    uu = np.repeat(us, nv)
    vv = np.tile(vs, nu)
    lump = noise3(P, 1.6, seed)
    edge = np.sqrt(sstep(0, feather, vv) * sstep(0, feather, 1 - vv))
    th = thick * (0.78 + 0.22 * lump) * edge * (0.85 + 0.15 * sstep(0.0, 0.3, uu))
    P = P + N[None] * (0.012 + th[:, None])
    col = SNOW[None] * (0.96 + 0.04 * lump[:, None]) + np.array([-0.04, -0.02, 0.0], np.float32) * (1 - edge[:, None])
    m = M().add(P, grid_faces(nu, nv, wrap_u=False), np.clip(col, 0, 1))
    a, b, c = (m.v[m.f[:, i]] for i in range(3))
    if (np.cross(b - a, c - a) @ N).sum() < 0:
        m.f = m.f[:, ::-1].copy()
    return m


def eave_roll(p0, p1, N, r, seed, icicles=True, rng=None):
    """Rodete de nieve que cuelga del borde del alero, con carámbanos de largos distintos."""
    p0, p1, N = (np.asarray(a, np.float32) for a in (p0, p1, N))
    L = float(np.linalg.norm(p1 - p0))
    n = max(4, int(L / 0.35) + 1)
    k = np.linspace(0, 1, n)
    path = p0[None] * (1 - k[:, None]) + p1[None] * k[:, None]
    lump = noise3(path, 2.1, seed)
    path = path + N[None] * (0.01 * lump[:, None])
    rad = r * (0.8 + 0.25 * lump) * np.sqrt(sstep(0, 0.04, k) * sstep(0, 0.04, 1 - k) + 0.12)
    m = tube(path, rad, SNOW, sides=6)
    if icicles:
        rng = rng or np.random.default_rng(seed)
        cnt = int(L / 0.55)
        for i in range(cnt):
            t = (i + rng.uniform(0.2, 0.8)) / cnt
            base = p0 + (p1 - p0) * t - np.array([0, r * 0.7, 0], np.float32)
            Li = rng.uniform(0.08, 0.5) * (1.0 if rng.uniform() > 0.35 else 0.4)
            nn = 4
            ys = np.linspace(0, Li, nn)
            pth = np.stack([np.full(nn, base[0]), base[1] - ys, np.full(nn, base[2])], 1)
            rr = (0.018 + Li * 0.07) * (1 - np.linspace(0, 1, nn)) ** 0.9 + 0.002
            cols = ICE[None] * (1 - np.linspace(0, 1, nn)[:, None]) + np.array([0.93, 0.97, 1.0], np.float32)[None] * np.linspace(0, 1, nn)[:, None]
            m.extend(tube(pth, rr, cols, sides=4))
    return m


def roof(hw, h, ridge, hl, ov=0.45, oe=0.4, col=SHINGLE, thick=0.28, seed=0, fascia=TRIM, T=0.14):
    """Techo a dos aguas con la cumbrera a lo largo de z: losas, manto de nieve, rodetes, carámbanos y frisos.
    Devuelve la malla y las líneas de los aleros (para colgar lamparitas)."""
    m = M()
    slope = (ridge - h) / hw
    a = math.atan(slope)
    ex, ey = hw + ov, h - ov * slope
    zl = hl + oe
    L = math.hypot(ex, ridge - ey) + T * 0.7
    rng = np.random.default_rng(seed + 7)
    eaves = []
    for s in (-1, 1):
        nrm = np.array([s * math.sin(a), math.cos(a), 0], np.float32)
        down = np.array([s * math.cos(a), -math.sin(a), 0], np.float32)  # de la cumbrera al alero
        eave = np.array([s * ex, ey, 0], np.float32)
        top = np.array([0, ridge, 0], np.float32)
        mid = (eave + top) / 2 - down * (T * 0.35) + nrm * T / 2
        m.extend(obox(mid, [L / 2, T / 2, zl], rot_z(-s * a), col))
        O = eave + nrm * T - down * 0.03 + np.array([0, 0, -zl], np.float32)
        U = top - eave + nrm * 0.0
        V = np.array([0, 0, 2 * zl], np.float32)
        m.extend(snow_sheet(O, U, V, nrm, thick, seed + s * 3, nu=8))
        roll0 = eave + nrm * (T + thick * 0.45) + down * 0.05
        m.extend(eave_roll(roll0 + np.array([0, 0, -zl + 0.02], np.float32), roll0 + np.array([0, 0, zl - 0.02], np.float32), nrm, thick * 0.62, seed + s * 11, rng=rng))
        eaves.append((eave + np.array([0, -0.06, -zl], np.float32), eave + np.array([0, -0.06, zl], np.float32)))
        # borde mullido en los hastiales: la nieve asoma redondeada por los frentes en vez de afinarse
        for zz in (-zl + thick * 0.35, zl - thick * 0.35):
            q0 = eave + nrm * (T + thick * 0.5) + down * 0.03 + np.array([0, 0, zz], np.float32)
            q1 = top + nrm * (T + thick * 0.5) + np.array([0, 0, zz], np.float32)
            m.extend(eave_roll(q0, q1, nrm, thick * 0.55, abs(seed + int(zz * 10) + s) + 1, icicles=False))
        # frisos de los frentes (tablas del borde, de color)
        for zz in (-zl - 0.03, zl + 0.03):
            p0 = eave + down * 0.02 - nrm * 0.05 + np.array([0, 0, zz], np.float32)
            p1 = top - nrm * 0.05 + np.array([0, 0, zz], np.float32)
            m.extend(beam(p0, p1, 0.22, 0.06, fascia, up=(0, 0, 1)))
    # cumbrera cargada de nieve
    ry = ridge + T / math.cos(a) + thick * 0.55
    m.extend(eave_roll([0, ry, -zl + 0.05], [0, ry, zl - 0.05], [0, 1, 0], thick * 0.8, seed + 21, icicles=False))
    rakes = [((s * ex, ey + 0.05, zz), (0, ridge + 0.2, zz)) for s in (-1, 1) for zz in (-zl - 0.08, zl + 0.08)]
    return m, eaves, rakes


def chimney(x, z, y0, y1, hw, seed, col=STONE):
    m = M()
    rng = np.random.default_rng(seed)
    m.extend(box([x, (y0 + y1) / 2, z], [hw, (y1 - y0) / 2, hw], col))
    # piedras que asoman
    for i in range(14):
        face = rng.integers(4)
        yy = rng.uniform(y0 + 0.3, y1 - 0.2)
        off = rng.uniform(-hw * 0.7, hw * 0.7)
        c = col * rng.uniform(0.75, 1.1)
        if face < 2:
            s = 1 if face == 0 else -1
            m.extend(box([x + s * (hw + 0.012), yy, z + off], [0.012, 0.07, rng.uniform(0.08, 0.16)], np.clip(c, 0, 1)))
        else:
            s = 1 if face == 2 else -1
            m.extend(box([x + off, yy, z + s * (hw + 0.012)], [rng.uniform(0.08, 0.16), 0.07, 0.012], np.clip(c, 0, 1)))
    m.extend(box([x, y1 + 0.05, z], [hw + 0.07, 0.05, hw + 0.07], STONE_D))
    m.extend(box([x, y1 + 0.13, z], [hw * 0.45, 0.06, hw * 0.45], IRON))
    sn = ellipsoid([x, y1 + 0.12, z], [hw + 0.06, 0.07, hw + 0.06], SNOW, nu=10, nv=5)
    m.extend(sn)
    return m, [x, y1 + 0.2, z]


def glass(w, h, z=0.015, nx=3, ny=4, bright=1.0):
    xs = np.linspace(-w / 2, w / 2, nx)
    ys = np.linspace(-h / 2, h / 2, ny)
    P, C = [], []
    for x in xs:
        for y in ys:
            P.append([x, y, z])
            d = math.hypot(x / (w * 0.6), (y - h * 0.12) / (h * 0.62))
            k = float(np.clip(1 - d, 0, 1))
            C.append((WARM_EDGE * (1 - k) + WARM_CORE * k) * bright)
    m = M().add(P, grid_faces(nx, ny, wrap_u=False), np.clip(np.array(C), 0, 1))
    a, b, c = (m.v[m.f[:, i]] for i in range(3))
    if (np.cross(b - a, c - a)[:, 2]).sum() < 0:
        m.f = m.f[:, ::-1].copy()
    return m


def sprigs(m, x0, x1, y, z, seed, berries=True, n=None):
    rng = np.random.default_rng(seed)
    n = n or max(3, int((x1 - x0) / 0.2))
    g = M()
    for i in range(n):
        x = x0 + (x1 - x0) * (i + 0.5) / n
        g.extend(ellipsoid([x, y + rng.uniform(0.02, 0.06), z + rng.uniform(-0.04, 0.04)], [0.11, rng.uniform(0.08, 0.12), 0.09], PINE * rng.uniform(0.8, 1.2), nu=6, nv=4))
    paint_snow(g, 1.0, seed, lo=0.3, hi=0.8)
    m.extend(g)
    if berries:
        for i in range(n // 2):
            x = x0 + (x1 - x0) * rng.uniform(0.1, 0.9)
            m.extend(ellipsoid([x, y + 0.09, z + 0.07], [0.024, 0.024, 0.024], BERRY, nu=4, nv=3))


def window(w, h, shutter=None, frame=TRIM, curtain=CURTAIN, flower=True, candle=True, seed=0, sill=True):
    """Ventana mirando a +z con la pared en z=0: marco, parteluz, cortinas, postigos, alféizar nevado,
    jardinera con ramitas y bayas y una velita eléctrica. Devuelve (cuerpo, luz)."""
    b, g = M(), M()
    g.extend(glass(w, h))
    t, d = 0.08, 0.12
    b.extend(box([0, h / 2 + t / 2, d / 2], [w / 2 + t, t / 2, d / 2], frame))
    b.extend(box([0, -h / 2 - t / 2, d / 2], [w / 2 + t, t / 2, d / 2], frame))
    for s in (-1, 1):
        b.extend(box([s * (w / 2 + t / 2), 0, d / 2], [t / 2, h / 2, d / 2], frame))
    b.extend(box([0, 0, 0.032], [0.022, h / 2, 0.018], frame))
    b.extend(box([0, h * 0.14, 0.032], [w / 2, 0.022, 0.018], frame))
    # cortinas recogidas y cenefa
    for s in (-1, 1):
        cw = w * 0.13
        b.extend(poly([[s * (w / 2), h / 2 - 0.02, 0.024], [s * (w / 2 - cw * 1.6), h / 2 - 0.02, 0.024],
                       [s * (w / 2 - cw * 0.7), -h * 0.05, 0.024], [s * (w / 2 - cw * 0.9), -h / 2 + 0.02, 0.024],
                       [s * (w / 2), -h / 2 + 0.02, 0.024]], curtain, [0, 0, 1]))
    b.extend(box([0, h / 2 - 0.07, 0.026], [w / 2, 0.06, 0.006], curtain * 0.85))
    b.extend(box([0, h / 2 - 0.135, 0.027], [w / 2, 0.008, 0.005], LACE))
    if sill:
        b.extend(box([0, -h / 2 - t - 0.025, 0.12], [w / 2 + 0.15, 0.03, 0.14], frame))
        b.extend(ellipsoid([0, -h / 2 - t + 0.01, 0.13], [w / 2 + 0.12, 0.04, 0.11], SNOW, nu=8, nv=4))
    if shutter is not None:
        sw = w * 0.27
        for s in (-1, 1):
            cx = s * (w / 2 + t + 0.02 + sw)
            b.extend(box([cx, 0, 0.03], [sw, h / 2 + 0.04, 0.022], shutter))
            for k in (-0.22, 0.22):
                b.extend(box([cx, k * h, 0.056], [sw * 0.85, 0.018, 0.006], shutter * 0.75))
            b.extend(octa([cx, h * 0.33, 0.058], [0.05, 0.06, 0.004], shutter * 0.45))
            b.extend(ellipsoid([cx, h / 2 + 0.06, 0.04], [sw + 0.02, 0.035, 0.05], SNOW, nu=6, nv=3))
    if flower:
        by = -h / 2 - t - 0.2
        b.extend(box([0, by, 0.16], [w / 2 + 0.05, 0.11, 0.12], BEAM))
        b.extend(box([0, by + 0.1, 0.285], [w / 2 + 0.06, 0.02, 0.012], BEAM * 1.25))
        sprigs(b, -w / 2, w / 2, by + 0.12, 0.16, seed)
    if candle:
        cx = -w * 0.26
        g.extend(box([cx, -h / 2 + 0.12, 0.05], [0.022, 0.09, 0.012], CANDLE))
        g.extend(ellipsoid([cx, -h / 2 + 0.25, 0.05], [0.018, 0.038, 0.01], FLAME, nu=6, nv=4))
        b.extend(box([cx, -h / 2 + 0.028, 0.05], [0.04, 0.012, 0.02], BRASS))
    return b, g


def wreath(c, r=0.24, tr=0.075, seed=0):
    m = M()
    rng = np.random.default_rng(seed)
    n = 18
    a = np.linspace(0, 2 * math.pi, n + 1)
    path = np.stack([c[0] + np.cos(a) * r, c[1] + np.sin(a) * r, np.full(n + 1, c[2])], 1)
    m.extend(tube(path, tr * (1 + 0.15 * np.sin(a * 7)), PINE, sides=6, caps=False))
    for i in range(6):
        aa = rng.uniform(0, 2 * math.pi)
        m.extend(ellipsoid([c[0] + math.cos(aa) * r, c[1] + math.sin(aa) * r, c[2] + 0.05], [0.08, 0.055, 0.04], PINE_L * rng.uniform(0.7, 1.1), nu=5, nv=3))
    for i in range(5):
        aa = rng.uniform(0, 2 * math.pi)
        m.extend(ellipsoid([c[0] + math.cos(aa) * r * 1.05, c[1] + math.sin(aa) * r * 1.05, c[2] + 0.075], [0.027, 0.027, 0.027], BERRY, nu=4, nv=3))
    by = c[1] - r - 0.02
    for s in (-1, 1):
        m.extend(ellipsoid([c[0] + s * 0.08, by, c[2] + 0.08], [0.09, 0.05, 0.03], BERRY, nu=8, nv=5, R=rot_z(s * 0.4)))
        m.extend(beam([c[0], by, c[2] + 0.07], [c[0] + s * 0.1, by - 0.2, c[2] + 0.07], 0.05, 0.01, BERRY))
    m.extend(ellipsoid([c[0], by, c[2] + 0.09], [0.035, 0.035, 0.03], BERRY * 0.85, nu=6, nv=4))
    return m


def door(w=1.0, h=2.1, col=DOOR_R, lamp=1, glass_top=False, step=0.3, seed=0, frame=TRIM):
    """Puerta mirando a +z con la base en y=0 (el escalón baja `step`): tableros, aldaba, corona y farol."""
    b, g = M(), M()
    b.extend(box([0, h / 2, 0.04], [w / 2, h / 2, 0.04], col))
    for py, ph in ((0.27, 0.2), (0.62, 0.12)):
        for s in (-1, 1):
            b.extend(box([s * w * 0.22, py * h, 0.088], [w * 0.15, ph * h, 0.01], np.clip(col * 1.15, 0, 1)))
    if glass_top:
        gg = glass(w * 0.62, h * 0.28, z=0.085, nx=2, ny=3, bright=1.1)
        g.extend(xf(gg, None, [0, h * 0.8, 0]))
        b.extend(box([0, h * 0.8, 0.095], [0.016, h * 0.14, 0.01], col))
    t = 0.1
    b.extend(box([0, h + t / 2, 0.08], [w / 2 + t, t / 2, 0.08], frame))
    for s in (-1, 1):
        b.extend(box([s * (w / 2 + t / 2), h / 2, 0.08], [t / 2, h / 2, 0.08], frame))
    b.extend(ellipsoid([w * 0.36, h * 0.47, 0.11], [0.035, 0.035, 0.03], BRASS, nu=6, nv=4))
    if not glass_top:
        b.extend(wreath([0, h * 0.7, 0.12], seed=seed))
    else:
        b.extend(wreath([0, h + 0.32, 0.14], r=0.2, tr=0.06, seed=seed))
    if step > 0:
        b.extend(box([0, -step / 2, 0.34], [w / 2 + 0.35, step / 2, 0.34], STONE))
        b.extend(ellipsoid([-(w / 2 + 0.25), 0.0, 0.5], [0.22, 0.08, 0.2], SNOW, nu=8, nv=5))
        b.extend(ellipsoid([(w / 2 + 0.28), 0.0, 0.42], [0.18, 0.07, 0.24], SNOW, nu=8, nv=5))
    if lamp:
        lx = lamp * (w / 2 + 0.36)
        ly = h * 0.86
        b.extend(box([lx, ly + 0.05, 0.08], [0.025, 0.025, 0.08], IRON))
        b.extend(box([lx, ly - 0.06, 0.2], [0.1, 0.02, 0.1], IRON))
        b.extend(box([lx, ly + 0.2, 0.2], [0.11, 0.025, 0.11], IRON))
        b.extend(octa([lx, ly + 0.27, 0.2], [0.09, 0.07, 0.09], IRON))
        for sx in (-1, 1):
            for sz in (-1, 1):
                b.extend(box([lx + sx * 0.085, ly + 0.07, 0.2 + sz * 0.085], [0.012, 0.13, 0.012], IRON))
        g.extend(box([lx, ly + 0.07, 0.2], [0.075, 0.12, 0.075], LAMP_GLOW))
    return b, g


def lights(b, g, p0, p1, hooks, sag=0.12, seed=0, per=2):
    """Cuerda de lamparitas de colores con panza entre ganchos (el cable va en el cuerpo, las lamparitas en la luz)."""
    p0, p1 = np.asarray(p0, np.float32), np.asarray(p1, np.float32)
    n = hooks * 2 + 1
    k = np.linspace(0, 1, n)
    pts = p0[None] * (1 - k[:, None]) + p1[None] * k[:, None]
    pts[:, 1] -= sag * np.sin(np.pi * ((k * hooks) % 1.0))
    b.extend(tube(pts, 0.012, hexc('#18301c'), sides=3, caps=False))
    nb = hooks * per
    for i in range(nb):
        t = (i + 0.5) / nb
        p = p0 * (1 - t) + p1 * t
        p[1] -= sag * math.sin(math.pi * ((t * hooks) % 1.0)) + 0.045
        g.extend(octa(p, [0.035, 0.055, 0.035], BULBS[(i + seed) % len(BULBS)]))


def drift(c, r, seed):
    m = ellipsoid(c, r, SNOW, nu=10, nv=5)
    lump = noise3(m.v, 2.5, seed)
    m.v = (m.v + (m.v - np.asarray(c, np.float32)) * 0.12 * lump[:, None]).astype(np.float32)
    return m


def bush(c, r, seed):
    m = ellipsoid(c, r, PINE, nu=9, nv=5)
    lump = noise3(m.v, 3.0, seed)
    m.v = (m.v + (m.v - np.asarray(c, np.float32)) * 0.18 * lump[:, None]).astype(np.float32)
    m.c = (m.c * (0.85 + 0.3 * (lump[:, None] * 0.5 + 0.5))).astype(np.float32)
    return paint_snow(m, 1.0, seed, lo=0.2, hi=0.7)


def place(dst, src, R, t):
    dst.extend(xf(src, R, t))


def _house_a():
    """Cabaña de entramado con el frente a dos aguas: revoque crema, vigas oscuras, techo rojo cargado de nieve."""
    b, g = M(), M()
    hw, h, ridge, hl = 2.6, 2.8, 5.3, 3.0
    b.extend(box([0, 0.18, 0], [hw + 0.1, 0.18, hl + 0.1], STONE))
    b.extend(gable_prism(hw, h, ridge, -hl, hl, PLASTER))
    T = 0.11
    for zf, sz in ((hl, 1), (-hl, -1)):
        zz = zf + sz * 0.025
        for s in (-1, 1):
            b.extend(box([s * (hw - T / 2), (0.36 + h) / 2, zz], [T / 2, (h - 0.36) / 2, 0.03], BEAM))
            b.extend(beam([s * hw, h, zz], [0, ridge, zz], T, 0.06, BEAM))
            b.extend(beam([s * hw * 0.82, h, zz], [s * hw * 0.34, h + (ridge - h) * 0.62, zz], T * 0.8, 0.06, BEAM))
        b.extend(box([0, h, zz], [hw, T / 2, 0.03], BEAM))
        b.extend(box([0, 0.42, zz], [hw, T / 2, 0.03], BEAM))
    for s in (-1, 1):
        xx = s * (hw + 0.025)
        for z in (-hl + T / 2, 0, hl - T / 2):
            b.extend(box([xx, (0.36 + h) / 2, z], [0.03, (h - 0.36) / 2, T / 2], BEAM))
        b.extend(box([xx, h - 0.02, 0], [0.03, T / 2, hl], BEAM))
        b.extend(box([xx, 0.42, 0], [0.03, T / 2, hl], BEAM))
    # ventanas y puerta
    for s in (-1, 1):
        wb, wg = window(0.82, 1.08, SHUT_G, seed=3 + s, candle=(s < 0))
        place(b, wb, None, [s * 1.62, 1.6, hl])
        place(g, wg, None, [s * 1.62, 1.6, hl])
    wb, wg = window(0.62, 0.74, None, flower=False, candle=False, seed=9)
    place(b, wb, None, [0, 3.85, hl])
    place(g, wg, None, [0, 3.85, hl])
    for s in (-1, 1):
        for z in (-1.4, 1.4):
            wb, wg = window(0.78, 1.0, SHUT_G, flower=(z > 0), candle=(z < 0), seed=int(5 + z * 3 + s))
            place(b, wb, rot_y(s * math.pi / 2), [s * hw, 1.6, z])
            place(g, wg, rot_y(s * math.pi / 2), [s * hw, 1.6, z])
    wb, wg = window(0.78, 1.0, SHUT_G, flower=False, seed=13)
    place(b, wb, rot_y(math.pi), [0, 1.6, -hl])
    place(g, wg, rot_y(math.pi), [0, 1.6, -hl])
    db, dg = door(1.0, 2.1, DOOR_R, lamp=1, step=0.36, seed=4)
    place(b, db, None, [0, 0.36, hl])
    place(g, dg, None, [0, 0.36, hl])
    rb, eaves, rakes = roof(hw, h, ridge, hl, col=SHINGLE, thick=0.3, seed=11)
    b.extend(rb)
    slope = (ridge - h) / hw
    cb, top = chimney(1.35, -1.5, ridge - slope * 1.35 - 0.4, ridge + 0.9, 0.36, 5)
    b.extend(cb)
    for p0, p1 in rakes:
        if p0[2] > 0:
            lights(b, g, p0, p1, 6, sag=0.08, seed=int(p0[0] > 0))
    for p0, p1 in eaves:
        lights(b, g, p0, p1, 7, sag=0.1, seed=2)
    for s in (-1, 1):
        b.extend(bush([s * 0.98, 0.3, hl + 0.42], [0.34, 0.32, 0.3], 30 + s))
        b.extend(drift([s * (hw + 0.3), 0.06, hl * 0.2], [0.5, 0.22, 1.6], 40 + s))
    b.extend(drift([0.4, 0.05, -hl - 0.35], [1.8, 0.2, 0.45], 44))
    b.extra = {'chimney': top, 'foot': [hw + 0.5, hl + 0.6], 'door': [0, hl + 0.9]}
    return b, g


def log(p0, p1, r, seed, sides=6):
    p0, p1 = np.asarray(p0, np.float32), np.asarray(p1, np.float32)
    d = (p1 - p0) / np.linalg.norm(p1 - p0)
    pts = np.array([p0, p0 + d * 0.03, p1 - d * 0.03, p1], np.float32)
    shade = 0.85 + 0.3 * np.random.default_rng(abs(int(seed)) + 1).uniform()
    cols = np.array([WOOD, BARK * shade, BARK * shade * 1.06, WOOD], np.float32)
    return tube(pts, r, np.clip(cols, 0, 1), sides=sides)


def sled(c, R):
    m = M()
    red = hexc('#b2221f')
    for x in (-0.18, 0.18):
        a = np.linspace(0, math.pi * 0.55, 6)
        run = [[x, 0.0, -0.45 + i * 0.16] for i in range(6)] + [[x, 0.12 - 0.12 * math.cos(t), 0.38 + 0.12 * math.sin(t)] for t in a[1:]]
        m.extend(tube(np.array(run, np.float32), 0.018, IRON, sides=5))
        for z in (-0.3, 0.05, 0.3):
            m.extend(box([x, 0.07, z], [0.015, 0.07, 0.015], IRON))
    for i in range(5):
        m.extend(box([0, 0.15, -0.36 + i * 0.17], [0.24, 0.018, 0.065], red))
    return xf(m, R, c)


def _house_b():
    """Cabaña de troncos con galería: troncos cruzados en las esquinas, chimenea de piedra, banco, leña y trineo."""
    b, g = M(), M()
    hx, hz, h, ridge = 3.2, 2.4, 2.62, 4.55
    r = 0.155
    rng = np.random.default_rng(21)
    b.extend(box([0, 0.12, 0], [hx + 0.05, 0.12, hz + 0.05], STONE_D))
    for i in range(9):
        y = 0.24 + 0.15 + 0.3 * i
        for s in (-1, 1):
            b.extend(log([-hx - 0.3, y, s * hz], [hx + 0.3, y, s * hz], r, i * 2 + s))
        y2 = y + 0.15
        if y2 < h + 0.1:
            for s in (-1, 1):
                b.extend(log([s * hx, y2, -hz - 0.3], [s * hx, y2, hz + 0.3], r, i * 3 + s + 50))
    y = h + 0.12
    while y < ridge - 0.25:
        half = hz * (ridge - y) / (ridge - h)
        for s in (-1, 1):
            b.extend(log([s * hx, y, -half], [s * hx, y, half], r * 0.95, int(y * 10) + s))
        y += 0.3
    b.extend(box([0, (h + 0.24) / 2, 0], [hx - 0.1, (h - 0.24) / 2, hz - 0.1], BARK_DARK))
    rb, eaves, rakes = roof(hz, h, ridge, hx, ov=0.55, oe=0.5, col=hexc('#3a2a22'), thick=0.34, seed=17, fascia=hexc('#5a3a26'))
    Rr = rot_y(math.pi / 2)
    b.extend(xf(rb, Rr))
    eaves = [(Rr @ p0, Rr @ p1) for p0, p1 in eaves]
    # galería
    dz0, dz1 = hz + r, hz + 1.9
    b.extend(box([0, 0.14, (dz0 + dz1) / 2], [2.7, 0.14, (dz1 - dz0) / 2], hexc('#7a5536')))
    for i in range(9):
        b.extend(box([-2.4 + i * 0.6, 0.285, (dz0 + dz1) / 2], [0.008, 0.006, (dz1 - dz0) / 2], BARK_DARK))
    for s in (-1, 1):
        b.extend(log([s * 2.45, 0.28, dz1 - 0.15], [s * 2.45, 2.32, dz1 - 0.15], 0.1, 70 + s))
    pa = math.atan((2.55 - 2.25) / (dz1 + 0.2 - dz0))
    pr = rot_x(pa)
    pc = np.array([0, (2.55 + 2.25) / 2 + 0.06, (dz0 + dz1 + 0.2) / 2], np.float32)
    b.extend(obox(pc, [2.85, 0.06, (dz1 + 0.2 - dz0) / 2 / math.cos(pa)], pr, hexc('#3a2a22')))
    pn = pr @ np.array([0, 1, 0], np.float32)
    O = np.array([-2.85, 2.58, dz0], np.float32) + pn * 0.04
    b.extend(snow_sheet(O, [0, -0.3, dz1 + 0.2 - dz0], [5.7, 0, 0], pn, 0.22, 33, nu=5))
    b.extend(eave_roll([-2.8, 2.27, dz1 + 0.22], [2.8, 2.27, dz1 + 0.22], pn, 0.13, 34))
    b.extend(log([-2.6, 2.22, dz1 - 0.15], [2.6, 2.22, dz1 - 0.15], 0.09, 77))
    lights(b, g, [-2.8, 2.12, dz1 + 0.24], [2.8, 2.12, dz1 + 0.24], 8, sag=0.11, seed=1)
    for p0, p1 in eaves:
        if p0[2] > 0:
            lights(b, g, p0 + np.array([0, -0.04, 0.02], np.float32), p1 + np.array([0, -0.04, 0.02], np.float32), 9, sag=0.12, seed=3)
    # puerta, ventanas
    db, dg = door(1.0, 2.05, DOOR_G, lamp=-1, step=0, seed=8, frame=hexc('#6a4529'))
    place(b, db, None, [0, 0.28, hz + r])
    place(g, dg, None, [0, 0.28, hz + r])
    for s in (-1, 1):
        wb, wg = window(1.0, 0.95, None, frame=hexc('#6a4529'), curtain=hexc('#a33b2a'), seed=60 + s, candle=(s > 0))
        place(b, wb, None, [s * 1.75, 1.5, hz + r])
        place(g, wg, None, [s * 1.75, 1.5, hz + r])
    wb, wg = window(0.9, 0.9, None, frame=hexc('#6a4529'), flower=False, seed=64)
    place(b, wb, rot_y(-math.pi / 2), [-hx - r, 1.5, 0])
    place(g, wg, rot_y(-math.pi / 2), [-hx - r, 1.5, 0])
    wb, wg = window(0.9, 0.9, None, frame=hexc('#6a4529'), flower=False, seed=65)
    place(b, wb, rot_y(math.pi), [0.8, 1.5, -hz - r])
    place(g, wg, rot_y(math.pi), [0.8, 1.5, -hz - r])
    # chimenea de piedra apilada en el costado
    cx = hx + 0.5
    yy = 0.0
    while yy < ridge + 0.8:
        w0 = 0.62 if yy < 2.4 else 0.4
        for k in range(3):
            a = k * math.pi * 2 / 3 + yy * 1.7 + rng.uniform(-0.2, 0.2)
            px = cx + math.cos(a) * w0 * 0.42
            pz = math.sin(a) * w0 * 0.42
            b.extend(obox([px, yy + 0.12, pz], [w0 * 0.36, 0.13, w0 * 0.32], rot_y(a + rng.uniform(-0.2, 0.2)), np.clip(STONE * rng.uniform(0.7, 1.15), 0, 1)))
        yy += 0.32
    b.extend(box([cx, ridge * 0.5, 0], [0.3, ridge * 0.5 + 0.4, 0.3], STONE_D))
    b.extend(box([cx, ridge + 0.85, 0], [0.32, 0.05, 0.32], STONE_D))
    b.extend(ellipsoid([cx, ridge + 0.92, 0], [0.34, 0.08, 0.34], SNOW, nu=10, nv=5))
    top = [cx, ridge + 1.0, 0]
    # banco, leña y trineo
    bx = 1.75
    b.extend(box([bx, 0.72, dz0 + 0.28], [0.62, 0.035, 0.17], hexc('#8a6240')))
    b.extend(box([bx, 0.98, dz0 + 0.12], [0.62, 0.14, 0.025], hexc('#8a6240')))
    for s in (-1, 1):
        b.extend(box([bx + s * 0.55, 0.5, dz0 + 0.28], [0.03, 0.2, 0.14], hexc('#5c3d25')))
    b.extend(box([bx - 0.25, 0.79, dz0 + 0.3], [0.2, 0.04, 0.14], hexc('#b8382f')))
    for row in range(3):
        for k in range(4 - (row == 2)):
            zc = 1.0 + k * 0.21 + row * 0.1
            b.extend(log([-hx - 0.55, 0.12 + row * 0.19, zc], [-hx - 0.2, 0.12 + row * 0.19, zc], 0.095, row * 7 + k))
    b.extend(drift([-hx - 0.38, 0.62, 1.32], [0.22, 0.06, 0.42], 81))
    b.extend(sled([-1.0, 0.3, hz + r + 0.2], rot_x(-1.25)))
    b.extend(bush([-2.9, 0.3, dz1 + 0.35], [0.4, 0.38, 0.36], 82))
    b.extend(drift([2.9, 0.06, dz1 + 0.3], [0.6, 0.25, 0.5], 83))
    b.extend(drift([0, 0.05, -hz - 0.5], [2.6, 0.22, 0.5], 84))
    b.extra = {'chimney': top, 'foot': [hx + 0.9, hz + 1.9], 'door': [0, dz1 + 0.6]}
    return b, g


def lap_wall(b, x0, x1, z, y0, y1, ridge=None, hw=None, h=None, col=None, out=1, seed=0, step=0.24, axis='z'):
    """Tablas solapadas (siding) en una pared; con `ridge` recorta el triángulo del hastial."""
    rng = np.random.default_rng(seed)
    y = y0
    while y < y1 - 0.02:
        ya, yb = y, min(y + step, y1)
        def half(yy):
            if ridge is None or yy <= h:
                return (x1 - x0) / 2
            return max(0.0, hw * (ridge - yy) / (ridge - h))
        c = np.clip(col * rng.uniform(0.92, 1.05), 0, 1)
        xm = (x0 + x1) / 2
        wa, wb_ = half(ya), half(yb)
        if wa <= 0.01:
            break
        lip = 0.028
        if axis == 'z':
            q = [[xm - wa, ya, z + out * lip], [xm + wa, ya, z + out * lip], [xm + wb_, yb, z], [xm - wb_, yb, z]]
            b.extend(subdiv(poly(q, c, [0, 0.12, out]), 1.6))
            b.extend(poly([[xm - wa, ya, z], [xm + wa, ya, z], [xm + wa, ya, z + out * lip], [xm - wa, ya, z + out * lip]], c * 0.7, [0, -1, 0]))
        else:
            q = [[z + out * lip, ya, xm - wa], [z + out * lip, ya, xm + wa], [z, yb, xm + wb_], [z, yb, xm - wb_]]
            b.extend(subdiv(poly(q, c, [out, 0.12, 0]), 1.6))
            b.extend(poly([[z, ya, xm - wa], [z, ya, xm + wa], [z + out * lip, ya, xm + wa], [z + out * lip, ya, xm - wa]], c * 0.7, [0, -1, 0]))
        y += step


def _house_c():
    """Casita alta de dos pisos con tablas solapadas azul petróleo, mirador con arbolito y ventana redonda."""
    b, g = M(), M()
    hw, h, ridge, hl = 2.2, 5.2, 7.5, 2.6
    base = hexc('#5a8fa6')
    b.extend(box([0, 0.2, 0], [hw + 0.08, 0.2, hl + 0.08], STONE))
    b.extend(gable_prism(hw - 0.01, h, ridge - 0.01, -hl + 0.01, hl - 0.01, base * 0.8))
    lap_wall(b, -hw, hw, hl, 0.4, ridge, ridge=ridge, hw=hw, h=h, col=base, out=1, seed=1)
    lap_wall(b, -hw, hw, -hl, 0.4, ridge, ridge=ridge, hw=hw, h=h, col=base, out=-1, seed=2)
    lap_wall(b, -hl, hl, hw, 0.4, h, col=base, out=1, seed=3, axis='x')
    lap_wall(b, -hl, hl, -hw, 0.4, h, col=base, out=-1, seed=4, axis='x')
    for sx in (-1, 1):
        for sz in (-1, 1):
            b.extend(box([sx * (hw + 0.02), (0.4 + h) / 2, sz * (hl + 0.02)], [0.07, (h - 0.4) / 2, 0.07], TRIM))
    b.extend(box([0, 2.75, 0], [hw + 0.06, 0.07, hl + 0.06], TRIM))
    b.extend(box([0, h - 0.04, hl + 0.04], [hw + 0.06, 0.06, 0.05], TRIM))
    # mirador de la planta baja con un arbolito adentro
    mx, mw, md = -0.85, 0.85, 0.55
    zf = hl + md
    b.extend(box([mx, 0.62, hl + md / 2], [mw + 0.08, 0.22, md / 2 + 0.03], TRIM))
    gw = glass(mw * 2 - 0.16, 1.15, z=0.0, nx=3, ny=4)
    place(g, gw, None, [mx, 1.47, zf])
    for s in (-1, 1):
        gs = glass(md - 0.08, 1.15, z=0.0, nx=2, ny=4)
        place(g, gs, rot_y(s * math.pi / 2), [mx + s * mw, 1.47, hl + md / 2])
    for x in (mx - mw, mx - mw / 3, mx + mw / 3, mx + mw):
        b.extend(box([x, 1.47, zf + 0.02], [0.04, 0.62, 0.04], TRIM))
    b.extend(box([mx, 0.88, zf + 0.04], [mw + 0.05, 0.04, 0.06], TRIM))
    b.extend(box([mx, 2.08, zf + 0.04], [mw + 0.08, 0.05, 0.06], TRIM))
    tri = M()
    for i, (yb, wb_) in enumerate(((1.0, 0.3), (1.32, 0.24), (1.6, 0.17))):
        tri.extend(poly([[mx - wb_, yb, zf + 0.012], [mx + wb_, yb, zf + 0.012], [mx, yb + 0.42, zf + 0.012]], hexc('#173a22'), [0, 0, 1]))
    b.extend(tri)
    for k in range(9):
        a = k * 2.4
        yy = 1.08 + (k / 9) * 0.85
        ww = 0.26 * (1 - (k / 9)) + 0.03
        g.extend(octa([mx + math.sin(a) * ww * 0.8, yy, zf + 0.02], [0.018, 0.018, 0.006], BULBS[k % 5]))
    g.extend(octa([mx, 2.05, zf + 0.02], [0.035, 0.035, 0.006], BULBS[2]))
    pa = math.atan(0.35 / md)
    pr = rot_x(pa)
    b.extend(obox([mx, 2.32, hl + md / 2 + 0.05], [mw + 0.15, 0.05, (md + 0.15) / 2 / math.cos(pa)], pr, SLATE))
    pn = pr @ np.array([0, 1, 0], np.float32)
    b.extend(snow_sheet([mx - mw - 0.14, 2.49, hl + 0.02], [0, -0.33, md + 0.12], [mw * 2 + 0.28, 0, 0], pn, 0.18, 91, nu=4))
    b.extend(eave_roll([mx - mw - 0.1, 2.2, zf + 0.15], [mx + mw + 0.1, 2.2, zf + 0.15], pn, 0.1, 92))
    # puerta con dos escalones
    db, dg = door(0.92, 2.1, hexc('#7a1f1c'), lamp=0, step=0, seed=12)
    place(b, db, None, [1.25, 0.4, hl + 0.035])
    place(g, dg, None, [1.25, 0.4, hl + 0.035])
    b.extend(box([1.25, 0.28, hl + 0.35], [0.62, 0.12, 0.35], STONE))
    b.extend(box([1.25, 0.1, hl + 0.62], [0.62, 0.1, 0.3], STONE))
    b.extend(drift([1.25, 0.18, hl + 0.88], [0.5, 0.06, 0.12], 93))
    # farol colgado a la derecha de la puerta
    lx = 1.25 + 0.83
    b.extend(box([lx, 2.25, hl + 0.08], [0.025, 0.025, 0.08], IRON))
    b.extend(box([lx, 2.42, hl + 0.2], [0.1, 0.025, 0.1], IRON))
    b.extend(box([lx, 2.12, hl + 0.2], [0.09, 0.02, 0.09], IRON))
    g.extend(box([lx, 2.27, hl + 0.2], [0.07, 0.12, 0.07], LAMP_GLOW))
    # primer piso
    for s in (-1, 1):
        wb, wg = window(0.78, 1.12, SHUT_R, seed=95 + s, candle=(s > 0))
        place(b, wb, None, [s * 1.0, 4.1, hl + 0.035])
        place(g, wg, None, [s * 1.0, 4.1, hl + 0.035])
    lights(b, g, [-hw, 3.35, hl + 0.32], [hw, 3.35, hl + 0.32], 6, sag=0.1, seed=4)
    # ventana redonda del altillo
    n = 12
    a = np.linspace(0, 2 * math.pi, n, endpoint=False)
    oc = np.array([0, 6.25, hl + 0.045], np.float32)
    P = [oc] + [oc + np.array([math.cos(t) * 0.36, math.sin(t) * 0.36, 0], np.float32) for t in a]
    C = [WARM_CORE] + [WARM_EDGE] * n
    f = [[0, 1 + i, 1 + (i + 1) % n] for i in range(n)]
    gm = M().add(P, f, np.array(C))
    av, bv, cv = (gm.v[gm.f[:, i]] for i in range(3))
    if (np.cross(bv - av, cv - av)[:, 2]).sum() < 0:
        gm.f = gm.f[:, ::-1].copy()
    g.extend(gm)
    ring = np.array([oc + np.array([math.cos(t) * 0.42, math.sin(t) * 0.42, 0.04], np.float32) for t in np.linspace(0, 2 * math.pi, 17)])
    b.extend(tube(ring, 0.06, TRIM, sides=6, caps=False))
    b.extend(box([0, 6.25, hl + 0.065], [0.36, 0.02, 0.02], TRIM))
    b.extend(box([0, 6.25, hl + 0.065], [0.02, 0.36, 0.02], TRIM))
    b.extend(wreath([0, 6.25, hl + 0.1], r=0.46, tr=0.06, seed=96))
    # costados
    for s in (-1, 1):
        for y in (1.55, 4.1):
            wb, wg = window(0.72, 1.05, SHUT_R, flower=(y < 2), candle=False, seed=int(97 + s + y))
            place(b, wb, rot_y(s * math.pi / 2), [s * (hw + 0.035), y, 0.3])
            place(g, wg, rot_y(s * math.pi / 2), [s * (hw + 0.035), y, 0.3])
    rb, eaves, rakes = roof(hw, h, ridge, hl, ov=0.35, oe=0.35, col=SLATE, thick=0.3, seed=27)
    b.extend(rb)
    slope = (ridge - h) / hw
    cb, top = chimney(-1.0, -1.2, ridge - slope * 1.0 - 0.4, ridge + 0.7, 0.3, 28, col=hexc('#9a5040'))
    b.extend(cb)
    for p0, p1 in rakes:
        if p0[2] > 0:
            lights(b, g, p0, p1, 7, sag=0.07, seed=int(p0[0] > 0) * 2)
    b.extend(bush([-2.05, 0.3, hl + 0.45], [0.3, 0.34, 0.28], 98))
    b.extend(drift([0, 0.05, -hl - 0.35], [1.6, 0.2, 0.4], 99))
    b.extra = {'chimney': top, 'foot': [hw + 0.4, hl + 1.0], 'door': [1.25, hl + 1.2]}
    return b, g


def _house_d():
    """La panadería del pueblo: vidriera llena de panes, tortas y regalitos, toldo a rayas, cartel con corazón y dos buhardillas."""
    b, g = M(), M()
    hz, hx, h, ridge = 2.5, 3.1, 3.3, 5.4
    wall = hexc('#f0d9b5')
    green = hexc('#24503a')
    b.extend(box([0, 0.15, 0], [hx + 0.08, 0.15, hz + 0.08], STONE_D))
    core = gable_prism(hz, h, ridge, -hx, hx, wall)
    b.extend(xf(core, rot_y(math.pi / 2)))
    for sx in (-1, 1):
        for sz in (-1, 1):
            b.extend(box([sx * (hx + 0.02), (0.3 + h) / 2, sz * (hz + 0.02)], [0.08, (h - 0.3) / 2, 0.08], green))
    b.extend(box([0, h - 0.08, hz + 0.04], [hx + 0.08, 0.1, 0.06], green))
    b.extend(box([0, 0.38, hz + 0.03], [hx, 0.08, 0.04], green))
    # vidriera
    vx, vw, vh, vy = -1.05, 2.5, 1.55, 1.45
    gw = glass(vw, vh, z=0.0, nx=4, ny=4, bright=1.08)
    place(g, gw, None, [vx, vy, hz + 0.01])
    t = 0.1
    b.extend(box([vx, vy + vh / 2 + t / 2, hz + 0.07], [vw / 2 + t, t / 2, 0.07], green))
    b.extend(box([vx, vy - vh / 2 - t / 2, hz + 0.09], [vw / 2 + t, t / 2, 0.09], green))
    for x in (vx - vw / 2 - t / 2, vx - vw / 6, vx + vw / 6, vx + vw / 2 + t / 2):
        b.extend(box([x, vy, hz + 0.07], [t / 2 if abs(abs(x - vx) - vw / 2 - t / 2) < 0.01 else 0.03, vh / 2, 0.07], green))
    rng = np.random.default_rng(55)
    for sy in (vy - vh / 2 + 0.05, vy + 0.08):
        b.extend(box([vx, sy, hz + 0.06], [vw / 2, 0.02, 0.05], hexc('#8a5a34')))
        x = vx - vw / 2 + 0.16
        while x < vx + vw / 2 - 0.15:
            kind = rng.integers(3)
            if kind == 0:
                b.extend(ellipsoid([x, sy + 0.08, hz + 0.065], [0.13, 0.07, 0.04], hexc('#b5733a'), nu=8, nv=5))
                b.extend(box([x, sy + 0.12, hz + 0.106], [0.08, 0.006, 0.004], hexc('#e8c090')))
                x += 0.3
            elif kind == 1:
                b.extend(tube(np.array([[x, sy + 0.02, hz + 0.065], [x, sy + 0.16, hz + 0.065]], np.float32), 0.1, hexc('#f4e6d0'), sides=8))
                b.extend(ellipsoid([x, sy + 0.17, hz + 0.065], [0.1, 0.025, 0.04], hexc('#c0222c'), nu=8, nv=4))
                b.extend(ellipsoid([x, sy + 0.21, hz + 0.065], [0.025, 0.025, 0.02], hexc('#d0202a'), nu=5, nv=4))
                x += 0.3
            else:
                c = [hexc('#b3222a'), hexc('#2c6a3c'), hexc('#e0b040')][rng.integers(3)]
                s_ = rng.uniform(0.07, 0.11)
                b.extend(box([x, sy + 0.02 + s_, hz + 0.06], [s_, s_, 0.035], c))
                b.extend(box([x, sy + 0.02 + s_, hz + 0.097], [0.012, s_, 0.002], BRASS))
                x += s_ * 2 + 0.12
    # toldo a rayas con volados
    aw0, aw1 = vy + vh / 2 + 0.25, vy + vh / 2 - 0.15
    ad = 0.85
    n = 10
    for i in range(n):
        x0 = vx - vw / 2 - 0.2 + i * (vw + 0.4) / n
        x1 = x0 + (vw + 0.4) / n
        c = hexc('#c0262c') if i % 2 == 0 else hexc('#f4efe6')
        b.extend(poly([[x0, aw0, hz + 0.05], [x1, aw0, hz + 0.05], [x1, aw1, hz + ad], [x0, aw1, hz + ad]], c, [0, 1, 0.4]))
        b.extend(poly([[x0, aw0 - 0.02, hz + 0.05], [x1, aw0 - 0.02, hz + 0.05], [x1, aw1 - 0.02, hz + ad], [x0, aw1 - 0.02, hz + ad]], c * 0.75, [0, -1, -0.4]))
        b.extend(poly([[x0, aw1, hz + ad], [x1, aw1, hz + ad], [(x0 + x1) / 2, aw1 - 0.2, hz + ad]], c, [0, 0, 1]))
        b.extend(poly([[x0, aw1, hz + ad - 0.005], [x1, aw1, hz + ad - 0.005], [(x0 + x1) / 2, aw1 - 0.2, hz + ad - 0.005]], c * 0.75, [0, 0, -1]))
    an = np.array([0, ad, 0.4], np.float32)
    an /= np.linalg.norm(an)
    b.extend(snow_sheet([vx - vw / 2 - 0.18, aw0 + 0.01, hz + 0.08], [0, aw1 - aw0, ad - 0.06], [vw + 0.36, 0, 0], an, 0.1, 57, nu=4))
    b.extend(eave_roll([vx - vw / 2 - 0.15, aw1 + 0.05, hz + ad], [vx + vw / 2 + 0.15, aw1 + 0.05, hz + ad], an, 0.07, 58))
    for s in (-1, 1):
        b.extend(beam([vx + s * (vw / 2 + 0.18), aw0, hz + 0.05], [vx + s * (vw / 2 + 0.18), aw1, hz + ad], 0.025, 0.025, IRON))
    # puerta con vidrio, farol
    db, dg = door(1.0, 2.15, green, lamp=1, glass_top=True, step=0.3, seed=14, frame=green)
    place(b, db, None, [1.65, 0.3, hz])
    place(g, dg, None, [1.65, 0.3, hz])
    # cartel colgante con un corazón
    sx_ = -hx + 0.05
    b.extend(box([sx_ - 0.05, 2.95, hz + 0.4], [0.02, 0.02, 0.4], IRON))
    b.extend(beam([sx_ - 0.05, 2.95, hz + 0.05], [sx_ - 0.05, 2.65, hz + 0.05], 0.02, 0.02, IRON))
    b.extend(beam([sx_ - 0.05, 2.65, hz + 0.05], [sx_ - 0.05, 2.95, hz + 0.5], 0.02, 0.02, IRON))
    for zz in (hz + 0.35, hz + 0.65):
        b.extend(box([sx_ - 0.05, 2.86, zz], [0.008, 0.09, 0.008], IRON))
    b.extend(box([sx_ - 0.05, 2.55, hz + 0.5], [0.025, 0.24, 0.3], hexc('#7a4e2c')))
    for s in (-1, 1):
        xx = sx_ - 0.05 + s * 0.03
        b.extend(ellipsoid([xx, 2.6, hz + 0.44], [0.01, 0.07, 0.07], hexc('#c0222c'), nu=6, nv=4))
        b.extend(ellipsoid([xx, 2.6, hz + 0.56], [0.01, 0.07, 0.07], hexc('#c0222c'), nu=6, nv=4))
        b.extend(poly([[xx, 2.6, hz + 0.37], [xx, 2.6, hz + 0.63], [xx, 2.42, hz + 0.5]], hexc('#c0222c'), [s, 0, 0]))
    b.extend(ellipsoid([sx_ - 0.05, 2.8, hz + 0.5], [0.04, 0.03, 0.3], SNOW, nu=8, nv=4))
    # techo y buhardillas
    rb, eaves, rakes = roof(hz, h, ridge, hx, ov=0.45, oe=0.4, col=hexc('#5b2a24'), thick=0.3, seed=37)
    Rr = rot_y(math.pi / 2)
    b.extend(xf(rb, Rr))
    eaves = [(Rr @ p0, Rr @ p1) for p0, p1 in eaves]
    slope = (ridge - h) / hz
    for s in (-1, 1):
        dx = s * 1.45
        zf = 1.75
        yb = h + (hz - zf) * slope - 0.05
        dm = gable_prism(0.5, 0.78, 1.22, -1.4, 0.0, wall)
        place(b, dm, None, [dx, yb, zf])
        wb, wg = window(0.48, 0.52, None, frame=green, flower=False, candle=(s > 0), seed=70 + s, sill=False)
        place(b, wb, None, [dx, yb + 0.42, zf])
        place(g, wg, None, [dx, yb + 0.42, zf])
        rr, _, _ = roof(0.5, 0.78, 1.22, 0.7, ov=0.12, oe=0.14, col=hexc('#5b2a24'), thick=0.16, seed=71 + s, T=0.08)
        place(b, rr, None, [dx, yb, zf - 0.7])
    cb, top = chimney(-1.9, -1.1, ridge - 0.9, ridge + 0.85, 0.34, 38, col=hexc('#8c4a3a'))
    b.extend(cb)
    for p0, p1 in eaves:
        if p0[2] > 0:
            lights(b, g, p0 + np.array([0, -0.05, 0.03], np.float32), p1 + np.array([0, -0.05, 0.03], np.float32), 9, sag=0.12, seed=0)
    b.extend(bush([2.75, 0.32, hz + 0.45], [0.32, 0.34, 0.3], 59))
    b.extend(drift([-2.7, 0.06, hz + 0.5], [0.5, 0.2, 0.4], 60))
    b.extend(drift([0, 0.05, -hz - 0.4], [2.8, 0.22, 0.45], 61))
    b.extra = {'chimney': top, 'foot': [hx + 0.5, hz + 1.0], 'door': [1.65, hz + 1.0]}
    return b, g


def _village(name):
    if name not in _VILLAGE:
        _VILLAGE[name] = {'house_a': _house_a, 'house_b': _house_b, 'house_c': _house_c, 'house_d': _house_d}[name]()
    return _VILLAGE[name]


def build_pine_snow():
    """Pino nevado de 3,2 m (la app lo escala): pisos de ramas caídas con nieve encima y tronco."""
    m = M()
    m.extend(tube(np.array([[0, 0, 0], [0, 0.9, 0]], np.float32), [0.14, 0.11], BARK, sides=6))
    tiers = [(0.45, 1.25, 1.15), (1.05, 1.0, 1.0), (1.6, 0.78, 0.85), (2.1, 0.55, 0.75), (2.55, 0.32, 0.65)]
    for i, (y, r, hgt) in enumerate(tiers):
        prof = [(0.02, y + hgt), (r * 0.35, y + hgt * 0.62), (r * 0.8, y + hgt * 0.18), (r, y - 0.02), (r * 0.82, y + 0.02), (0.05, y + 0.12)]
        t = lathe(prof, PINE, sides=11)
        ang = np.arctan2(t.v[:, 2], t.v[:, 0])
        wob = 1 + 0.1 * np.sin(ang * 5 + i) * sstep(0.2, 1.0, np.hypot(t.v[:, 0], t.v[:, 2]) / r)
        t.v[:, 0] *= wob
        t.v[:, 2] *= wob
        t.v[:, 1] -= 0.08 * np.sin(ang * 5 + i) * (np.hypot(t.v[:, 0], t.v[:, 2]) / r)
        k = np.clip((t.v[:, 1] - y) / hgt, 0, 1)
        t.c = (PINE[None] * (1 - k[:, None]) * 0.8 + PINE_L[None] * k[:, None] * 0.75 + PINE[None] * 0.2).astype(np.float32)
        paint_snow(t, 1.0, 120 + i, lo=0.35, hi=0.75)
        m.extend(t)
    return m


def build_fence():
    """Tramo de cerca de 2,4 m a lo largo de x (estacas con punta, dos travesaños y nieve encima)."""
    m = M()
    wood = hexc('#e9e2d4')
    dark = hexc('#5a3c26')
    for x in (-1.2, 1.2):
        m.extend(box([x, 0.5, 0], [0.06, 0.5, 0.06], dark))
        m.extend(ellipsoid([x, 1.02, 0], [0.09, 0.05, 0.09], SNOW, nu=8, nv=4))
    for y in (0.35, 0.8):
        m.extend(box([0, y, -0.05], [1.2, 0.04, 0.025], dark))
        m.extend(ellipsoid([0, y + 0.05, -0.05], [1.18, 0.025, 0.04], SNOW, nu=12, nv=4))
    for i in range(7):
        x = -0.9 + i * 0.3
        m.extend(box([x, 0.46, -0.09], [0.055, 0.42, 0.015], wood))
        m.extend(poly([[x - 0.055, 0.88, -0.09], [x + 0.055, 0.88, -0.09], [x, 0.97, -0.09]], wood, [0, 0, -1]))
        m.extend(poly([[x - 0.055, 0.88, -0.075], [x + 0.055, 0.88, -0.075], [x, 0.97, -0.075]], wood, [0, 0, 1]))
        m.extend(ellipsoid([x, 0.9, -0.085], [0.04, 0.03, 0.025], SNOW, nu=6, nv=4))
    m.extend(drift([0, 0.0, 0], [1.3, 0.14, 0.3], 140))
    return m


PIECES = {
    'tree': build_tree,
    'tree_garland': build_tree_garland,
    'tree_star': build_tree_star,
    'reindeer_body': build_reindeer_body,
    'reindeer_rest': build_reindeer_rest,
    'reindeer_head': build_reindeer_head,
    'reindeer_trunk': build_reindeer_trunk,
    'reindeer_leg_f': build_reindeer_leg_f,
    'reindeer_leg_b': build_reindeer_leg_b,
    'sleigh': build_sleigh,
    'sleigh_runner': build_sleigh_runner,
    'snowman': build_snowman,
    'wreath': build_wreath,
    'candy_cane': build_candy_cane,
    'gift_box': build_gift_box,
    'gift_ribbon': build_gift_ribbon,
    'fire_ring': build_fire_ring,
    'log_seat': build_log_seat,
    'stump': build_stump,
    'mug': build_mug,
    'blanket': build_blanket,
    'icicles': build_icicles,
    'pine_swag': build_pine_swag,
    'bow': build_bow,
}
AO_DIST = {'pine_swag': 0.12, 'bow': 0.1, 'fire_ring': 0.4, 'log_seat': 0.3, 'stump': 0.3, 'mug': 0.04, 'blanket': 0.15, 'icicles': 0.08, 'reindeer_trunk': 0.5, 'reindeer_leg_f': 0.25, 'reindeer_leg_b': 0.25, 'tree': 1.4, 'tree_garland': 0.6, 'reindeer_body': 0.5, 'reindeer_rest': 0.5, 'snowman': 0.5, 'sleigh': 0.5}

NORM_X = {'pine_swag': 1 / SWAG_W}

for _n in ('house_a', 'house_b', 'house_c', 'house_d'):
    PIECES[_n] = (lambda n: lambda: _village(n)[0])(_n)
    PIECES[_n + '_glow'] = (lambda n: lambda: _village(n)[1])(_n)
PIECES['pine_snow'] = build_pine_snow
PIECES['fence'] = build_fence
AO_DIST.update({'house_a': 0.7, 'house_b': 0.7, 'house_c': 0.7, 'house_d': 0.7, 'pine_snow': 0.5, 'fence': 0.25})
NO_AO = {'house_a_glow', 'house_b_glow', 'house_c_glow', 'house_d_glow'}
HARD = {'house_a', 'house_b', 'house_c', 'house_d', 'fence', 'house_a_glow', 'house_b_glow', 'house_c_glow', 'house_d_glow'}


# ---------- oclusión en Blender ----------
def bake_ao(name, m, distance):
    sc = C.reset(64, samples=48)
    sc.cycles.max_bounces = 0
    sc.world.light_settings.distance = distance
    me = bpy.data.meshes.new(name)
    me.from_pydata(m.v.tolist(), [], m.f.tolist())
    me.update()
    ob = bpy.data.objects.new(name, me)
    sc.collection.objects.link(ob)
    for p in me.polygons:
        p.use_smooth = True
    attr = me.color_attributes.new('AO', 'FLOAT_COLOR', 'POINT')
    me.color_attributes.active_color = attr
    mat = bpy.data.materials.new('m')
    mat.use_nodes = True
    ob.data.materials.append(mat)
    C.set_world((1, 1, 1), 1.0)
    sc.world.light_settings.distance = distance
    bpy.context.view_layer.objects.active = ob
    ob.select_set(True)
    sc.cycles.bake_type = 'AO'
    bpy.ops.object.bake(type='AO', target='VERTEX_COLORS')
    arr = np.zeros(len(me.vertices) * 4, np.float32)
    attr.data.foreach_get('color', arr)
    return arr.reshape(-1, 4)[:, 0]


def flat_normals(m):
    """Normales sin fundir vértices repetidos: las caras sueltas de las cajas quedan con filo (casas, cercas)."""
    a, b, c = (m.v[m.f[:, i]] for i in range(3))
    fn = np.cross(b - a, c - a)
    n = np.zeros_like(m.v)
    for i in range(3):
        np.add.at(n, m.f[:, i], fn)
    return n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9)


def finish(name, m):
    ao = np.ones(len(m.v), np.float32) if name in NO_AO else bake_ao(name, m, AO_DIST.get(name, 0.35))
    if name in NORM_X:  # se guarda con el ancho en 1 (después de hornear, para que la oclusión salga a escala real)
        m.v = (m.v * [NORM_X[name], 1, 1]).astype(np.float32)
    nrm = flat_normals(m) if name in HARD else m.normals()
    if name in NO_AO:
        return m.v, nrm, np.clip(m.c, 0, 1), m.f, ao
    col = m.c * (0.32 + 0.68 * ao[:, None])
    return m.v, nrm, np.clip(col, 0, 1), m.f, ao


# ---------- archivo ----------
def align4(b):
    return b + b'\0' * ((-len(b)) % 4)


def write_bin(path, parts, extras):
    head = {}
    blob = b''
    for name, (pos, nor, col, idx) in parts.items():
        lo, hi = pos.min(0), pos.max(0)
        span = np.maximum(hi - lo, 1e-6)
        q = np.round((pos - lo) / span * 65535).astype(np.uint16)
        n8 = np.round(np.clip(nor, -1, 1) * 127).astype(np.int8)
        c8 = np.round(col * 255).astype(np.uint8)
        big = len(pos) > 65535
        ib = idx.astype(np.uint32 if big else np.uint16)
        e = {'vertices': len(pos), 'triangles': len(idx), 'lo': lo.round(5).tolist(), 'hi': hi.round(5).tolist(), 'i32': big}
        e['pos'] = len(blob); blob = align4(blob + q.tobytes())
        e['nor'] = len(blob); blob = align4(blob + n8.tobytes())
        e['col'] = len(blob); blob = align4(blob + c8.tobytes())
        e['idx'] = len(blob); blob = align4(blob + ib.tobytes())
        if name in extras:
            e['extra'] = extras[name]
        head[name] = e
    hb = json.dumps(head, separators=(',', ':')).encode()
    hb += b' ' * ((-len(hb)) % 4)
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, 'wb') as fh:
        fh.write(struct.pack('<I', len(hb)) + hb + blob)


def read_bin(path):
    data = open(path, 'rb').read()
    hl = struct.unpack('<I', data[:4])[0]
    head = json.loads(data[4:4 + hl])
    base = 4 + hl
    parts, extras = {}, {}
    for name, e in head.items():
        lo, hi = np.array(e['lo'], np.float32), np.array(e['hi'], np.float32)
        nv, nt = e['vertices'], e['triangles']
        q = np.frombuffer(data, np.uint16, nv * 3, base + e['pos']).reshape(-1, 3)
        pos = lo + q.astype(np.float32) / 65535 * (hi - lo)
        nor = np.frombuffer(data, np.int8, nv * 3, base + e['nor']).reshape(-1, 3).astype(np.float32) / 127
        col = np.frombuffer(data, np.uint8, nv * 3, base + e['col']).reshape(-1, 3).astype(np.float32) / 255
        idx = np.frombuffer(data, np.uint32 if e['i32'] else np.uint16, nt * 3, base + e['idx']).reshape(-1, 3).astype(np.int64)
        parts[name] = (pos, nor, col, idx)
        if 'extra' in e:
            extras[name] = e['extra']
    return parts, extras


def preview(parts, names):
    outdir = os.path.join(C.TMP, 'navidad')
    os.makedirs(outdir, exist_ok=True)
    from mathutils import Vector
    if 'reindeer_head' in parts and 'reindeer_body' in parts and 'reindeer_head' in names:
        names = list(names) + ['reindeer', 'reindeer_lying']
        for key, body, dy in (('reindeer', 'reindeer_body', 0.0), ('reindeer_lying', 'reindeer_rest', -0.6)):
            hp, hn, hc, hi = parts['reindeer_head']
            bp, bn, bc, bi = parts[body]
            parts = dict(parts)
            parts[key] = (np.vstack([bp, hp + np.array([0, dy, 0], np.float32)]), np.vstack([bn, hn]), np.vstack([bc, hc]), np.vstack([bi, hi + len(bp)]))
    for n in names:
        pos, nor, col, idx = parts[n]
        sc = C.reset(640, samples=24)
        me = bpy.data.meshes.new(n)
        bv = np.stack([pos[:, 0], -pos[:, 2], pos[:, 1]], 1)
        me.from_pydata(bv.tolist(), [], idx.tolist())
        me.update()
        for p in me.polygons:
            p.use_smooth = True
        attr = me.color_attributes.new('Col', 'FLOAT_COLOR', 'POINT')
        rgba = np.concatenate([col ** 2.2, np.ones((len(col), 1), np.float32)], 1)
        attr.data.foreach_set('color', rgba.reshape(-1))
        ob = bpy.data.objects.new(n, me)
        sc.collection.objects.link(ob)
        mat = bpy.data.materials.new('pv')
        mat.use_nodes = True
        nt = mat.node_tree
        a = nt.nodes.new('ShaderNodeVertexColor')
        a.layer_name = 'Col'
        nt.links.new(a.outputs['Color'], nt.nodes['Principled BSDF'].inputs['Base Color'])
        nt.nodes['Principled BSDF'].inputs['Roughness'].default_value = 0.8
        me.materials.append(mat)
        lo, hi = bv.min(0), bv.max(0)
        c = (lo + hi) / 2
        size = float(np.linalg.norm(hi - lo))
        cam = sc.camera
        cam.data.type = 'PERSP'
        cam.data.lens = 50
        eye = Vector((c[0] + size * 1.2, c[1] - size * 0.5, c[2] + size * 0.25)) if n.startswith('reindeer') else Vector((c[0] + size * 0.5, c[1] - size * 1.15, c[2] + size * 0.35))
        cam.location = eye
        cam.rotation_euler = (Vector(c.tolist()) - eye).to_track_quat('-Z', 'Y').to_euler()
        bpy.ops.object.light_add(type='SUN', location=(2, -3, 4))
        bpy.context.object.data.energy = 3.0
        bpy.context.object.rotation_euler = (math.radians(45), 0, math.radians(30))
        C.set_world((0.3, 0.32, 0.4), 1.0)
        sc.cycles.max_bounces = 2
        sc.view_settings.view_transform = 'Standard'
        sc.render.image_settings.file_format = 'PNG'
        sc.render.image_settings.color_depth = '8'
        sc.render.filepath = os.path.join(outdir, n + '.png')
        bpy.ops.render.render(write_still=True)
    print('previews en', outdir)


def main():
    args = [a for a in sys.argv[1:] if not a.startswith('--')]
    names = args or list(PIECES)
    parts, extras = read_bin(OUT) if os.path.exists(OUT) else ({}, {})
    for n in names:
        m = PIECES[n]()
        pos, nor, col, idx, ao = finish(n, m)
        parts[n] = (pos, nor, col, idx)
        if hasattr(m, 'extra'):
            extras[n] = m.extra
        else:
            extras.pop(n, None)
        print(f'{n}: {len(pos)} vértices, {len(idx)} triángulos, AO {ao.min():.2f}–{ao.mean():.2f}', flush=True)
    parts = {k: parts[k] for k in PIECES if k in parts}
    write_bin(OUT, parts, extras)
    print('navidad.bin:', os.path.getsize(OUT) // 1024, 'KB')
    if '--preview' in sys.argv:
        preview(parts, names)


if __name__ == '__main__':
    main()
