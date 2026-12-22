"""Hornea los modelos HD del nivel Ultra: la ofrenda de Luca (escalones con mantel plegado y ribetes), el marco
dorado de su retrato y los marcos moldurados del muro (nichos de los pasillos y vitrinas del salón).

Cada pieza se arma con geometría de verdad (molduras barridas, mantel con pliegues, rosetones de cempasúchil) y
después Blender (Cycles) hornea la oclusión ambiental en los vértices: las juntas, los pliegues y el contacto
entre escalones salen oscurecidos sin costar nada en tiempo real. Los colores y materiales los pone la app
(`src/ultra/models.js`), para que el oro, el mantel y la madera sigan siendo los mismos de siempre.

Salida: blender/salida/models.bin (después `node scripts/empaquetar-ultra.mjs` lo achica a public/ultra/models.bin; cabecera JSON + posiciones, normales, oclusión e índices de cada pieza).

Uso:  python blender/bake_models.py [pieza ...]        (sin nombres, las hornea todas)
      python blender/bake_models.py --preview          (además deja PNG de cada una en $TMPDIR/huellita-preview)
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

OUT = os.path.join(os.path.dirname(__file__), 'salida', 'models.bin')


# ---------- malla en numpy ----------
class Mesh:
    """Triángulos sueltos (cada cara con sus vértices) más una etiqueta de material opcional."""

    def __init__(self):
        self.v = np.zeros((0, 3), np.float32)
        self.f = np.zeros((0, 3), np.int32)
        self.shade = np.zeros(0, np.float32)  # multiplica la oclusión de cada vértice (variación de tono de la madera)

    def add(self, verts, faces, shade=1.0):
        verts = np.asarray(verts, np.float32).reshape(-1, 3)
        faces = np.asarray(faces, np.int32).reshape(-1, 3)
        self.f = np.vstack([self.f, faces + len(self.v)])
        self.v = np.vstack([self.v, verts])
        self.shade = np.concatenate([self.shade, np.broadcast_to(np.asarray(shade, np.float32), (len(verts),))])
        return self

    def extend(self, other, shade=None):
        sh = other.shade if shade is None else other.shade * shade
        return self.add(other.v, other.f, sh)

    def transformed(self, fn):
        m = Mesh()
        m.v = fn(self.v.copy()).astype(np.float32)
        m.f = self.f.copy()
        m.shade = self.shade.copy()
        return m


def quads_to_tris(q):
    q = np.asarray(q, np.int32)
    return np.concatenate([q[:, [0, 1, 2]], q[:, [0, 2, 3]]])


def grid_mesh(P, flip=False):
    """P: (nu, nv, 3) puntos de una grilla -> triángulos (u hacia un lado, v hacia el otro)."""
    nu, nv = P.shape[:2]
    idx = np.arange(nu * nv).reshape(nu, nv)
    q = np.stack([idx[:-1, :-1], idx[1:, :-1], idx[1:, 1:], idx[:-1, 1:]], axis=-1).reshape(-1, 4)
    if flip:
        q = q[:, ::-1]
    return Mesh().add(P.reshape(-1, 3), quads_to_tris(q))


def face_normals(m):
    a, b, c = m.v[m.f[:, 0]], m.v[m.f[:, 1]], m.v[m.f[:, 2]]
    return np.cross(b - a, c - a)  # sin normalizar: el largo es el doble del área


def loop_normals(m, angle_deg=38.0):
    """Normales suaves salvo en los filos duros (más de `angle_deg` entre caras vecinas). Devuelve (N,3) por vértice
    de cada cara (3 por triángulo)."""
    fn = face_normals(m)
    area = np.linalg.norm(fn, axis=1)
    unit = fn / np.maximum(area[:, None], 1e-12)
    key = np.round(m.v / 1e-5).astype(np.int64)
    _, inv = np.unique(key, axis=0, return_inverse=True)
    inv = inv.reshape(-1)
    from collections import defaultdict
    by_pos = defaultdict(list)
    for fi in range(len(m.f)):
        for k in range(3):
            by_pos[inv[m.f[fi, k]]].append(fi)
    cos_t = math.cos(math.radians(angle_deg))
    out = np.zeros((len(m.f), 3, 3), np.float32)
    for fi in range(len(m.f)):
        for k in range(3):
            acc = np.zeros(3)
            for fj in by_pos[inv[m.f[fi, k]]]:
                if np.dot(unit[fi], unit[fj]) >= cos_t:
                    acc += fn[fj]
            n = np.linalg.norm(acc)
            out[fi, k] = acc / n if n > 1e-12 else unit[fi]
    return out


# ---------- piezas ----------
def coords(L, r, step, ends=(True, True)):
    """Posiciones 1D de 0 a L, más juntas cerca de los extremos redondeados (así el redondeo se ve suave)."""
    n = max(2, int(round((L - 2 * r) / step)))
    mid = np.linspace(r, L - r, n + 1)
    lo = [0, r * 0.18, r * 0.42, r * 0.7] if ends[0] else []
    hi = [L - r * 0.7, L - r * 0.42, L - r * 0.18, L] if ends[1] else []
    if not ends[0]:
        mid = np.linspace(0, L - r, n + 1)
    if not ends[1]:
        mid = np.concatenate([mid[:-1], [L]]) if not ends[0] else mid
    pts = np.unique(np.round(np.concatenate([lo, mid, hi]), 6))
    return pts


def rounded_project(p, half, r):
    """Lleva puntos de la superficie de una caja (centrada) a la de la misma caja con aristas redondeadas."""
    inner = np.maximum(half - r, 0)
    q = np.clip(p, -inner, inner)
    d = p - q
    ln = np.linalg.norm(d, axis=-1, keepdims=True)
    return np.where(ln > 1e-9, q + d / np.maximum(ln, 1e-9) * r, p)


def cloth_tier(w, h, d, zc, r=0.03, folds=True, seed=0.0):
    """Un escalón cubierto por un mantel: arriba, frente y los dos costados, con aristas redondeadas y pliegues que
    caen del borde de arriba (hacia adentro, para no pisar el papel picado que cuelga adelante)."""
    rng = np.random.default_rng(int(seed * 1000) + 3)
    hx, hy, hz = w / 2, h / 2, d / 2
    step = 0.04
    cx = coords(w, r, step)          # de 0 a w
    cz = coords(d, r, step)
    cy = coords(h + 0.2, r, step, ends=(False, True))  # el suelo queda 0.2 por debajo (no se ve): se recorta abajo
    cy = cy[cy >= 0.2 - 1e-6] - 0.2 if False else cy
    ys = np.unique(np.round(np.concatenate([np.linspace(0, h - r, max(3, int(h / 0.05))), h - np.array([r * 0.7, r * 0.42, r * 0.18, 0])]), 6))
    # Caja centrada con el piso 'r' por debajo de y=0, así el redondeo de abajo queda bajo tierra.
    box_half = np.array([hx, (h + r) / 2, hz])
    box_c = np.array([0.0, (h - r) / 2, zc])

    def project(P):
        return rounded_project(P - box_c, box_half, r) + box_c

    xs = cx - hx
    zs = cz - hz
    m = Mesh()
    # arriba
    X, Z = np.meshgrid(xs, zs, indexing='ij')
    top = np.stack([X, np.full_like(X, h), Z + zc], -1)
    m.extend(grid_mesh(project(top), flip=True))
    # frente (z = +hz)
    X, Y = np.meshgrid(xs, ys, indexing='ij')
    front = np.stack([X, Y, np.full_like(X, hz + zc)], -1)
    # costados
    Zs, Y2 = np.meshgrid(zs, ys, indexing='ij')
    left = np.stack([np.full_like(Zs, -hx), Y2, Zs + zc], -1)
    right = np.stack([np.full_like(Zs, hx), Y2, Zs + zc], -1)

    def fold(P, axis_coord, normal_sign, phase):
        """Empuja hacia adentro: pliegues verticales que se abren hacia abajo."""
        s = P[..., axis_coord]
        t = np.clip((h - P[..., 1]) / max(h, 1e-6), 0, 1)       # 0 arriba, 1 en el piso
        mask = np.clip((t - 0.12) / 0.5, 0, 1) ** 1.2
        a = np.sin(s * 22.0 + phase + 0.9 * np.sin(s * 5.3 + phase * 2.0))
        b = np.sin(s * 9.0 + phase * 1.7)
        depth = (0.5 + 0.5 * a) * 0.012 + (0.5 + 0.5 * b) * 0.006
        return depth * mask

    if folds:
        fd = fold(front, 0, 1, 0.6 + seed)
        front = front.copy()
        front[..., 2] -= fd
        for P, sx, ph in ((left, -1, 1.7 + seed), (right, 1, 3.1 + seed)):
            dd = fold(P, 2, 1, ph)
            P[..., 0] -= sx * dd
    # Los costados y el frente se redondean con la misma caja (el redondeo ya está en `project`).
    m.extend(grid_mesh(project(front)))
    m.extend(grid_mesh(project(left), flip=True))
    m.extend(grid_mesh(project(right)))
    return m


def tube(path, radius, sides=8, closed=True):
    """Tubo (cordón) siguiendo una poligonal."""
    path = np.asarray(path, np.float32)
    n = len(path)
    ring = []
    for i in range(n):
        t = path[(i + 1) % n] - path[i - 1] if closed else path[min(i + 1, n - 1)] - path[max(i - 1, 0)]
        t /= max(np.linalg.norm(t), 1e-9)
        up = np.array([0, 1, 0], np.float32) if abs(t[1]) < 0.9 else np.array([1, 0, 0], np.float32)
        a = np.cross(t, up)
        a /= np.linalg.norm(a)
        b = np.cross(t, a)
        ring.append([path[i] + radius * (math.cos(k / sides * 2 * math.pi) * a + math.sin(k / sides * 2 * math.pi) * b) for k in range(sides)])
    ring = np.array(ring)
    rows = n if closed else n - 1
    q = []
    for i in range(rows):
        j = (i + 1) % n
        for k in range(sides):
            k2 = (k + 1) % sides
            q.append([i * sides + k, i * sides + k2, j * sides + k2, j * sides + k])
    return Mesh().add(ring.reshape(-1, 3), quads_to_tris(q))


def rect_path(hx, hz, y, per_side=20, r=0.03, z0=0.0, sides=('front', 'left', 'right')):
    """Camino por el borde de arriba del escalón (frente y costados) a la altura y."""
    pts = []
    for t in np.linspace(0, 1, per_side):
        pts.append([-hx, y, z0 - hz + t * 2 * hz])  # costado izquierdo, de atrás hacia adelante
    for t in np.linspace(0, 1, per_side * 2)[1:]:
        pts.append([-hx + t * 2 * hx, y, z0 + hz])
    for t in np.linspace(1, 0, per_side)[1:]:
        pts.append([hx, y, z0 - hz + t * 2 * hz])
    return np.array(pts, np.float32)


def sphere(center, radii, rot_z=0.0, rot_y=0.0, nu=10, nv=7):
    u = np.linspace(0, 2 * math.pi, nu, endpoint=False)
    v = np.linspace(0, math.pi, nv)
    U, V = np.meshgrid(u, v, indexing='ij')
    P = np.stack([np.cos(U) * np.sin(V) * radii[0], np.sin(U) * np.sin(V) * radii[1], np.cos(V) * radii[2]], -1)
    cz, sz = math.cos(rot_z), math.sin(rot_z)
    R = np.array([[cz, -sz, 0], [sz, cz, 0], [0, 0, 1]], np.float32)
    P = P @ R.T
    P = P + np.asarray(center, np.float32)
    idx = np.arange(nu * nv).reshape(nu, nv)
    q = []
    for i in range(nu):
        i2 = (i + 1) % nu
        for j in range(nv - 1):
            q.append([idx[i, j], idx[i, j + 1], idx[i2, j + 1], idx[i2, j]])
    return Mesh().add(P.reshape(-1, 3), quads_to_tris(q))


def rosette(center, size, petals=12, layers=2):
    """Flor de cempasúchil de relieve: capas de pétalos alargados alrededor de un botón, mirando a +z."""
    m = Mesh()
    cx, cy, cz = center
    for L in range(layers):
        k = petals - L * 3
        rad = size * (0.55 - L * 0.17)
        for i in range(k):
            a = (i + 0.5 * (L % 2)) / k * 2 * math.pi
            px, py = math.cos(a) * rad, math.sin(a) * rad
            m.extend(sphere((cx + px, cy + py, cz + size * (0.1 + L * 0.12)), (size * 0.5, size * 0.17, size * 0.13), rot_z=a, nu=8, nv=5))
    m.extend(sphere((cx, cy, cz + size * 0.34), (size * 0.28, size * 0.28, size * 0.2), nu=10, nv=6))
    return m


# ---------- marcos ----------
# Perfil de la moldura, de afuera hacia adentro: (cuánto hacia adentro, altura) en fracción del ancho `t`
# y del alto `depth`. Un listón con bisel, un cordón, un cavetto y un labio que mira al retrato.
PROFILE = [(0.00, 0.00), (0.00, 0.50), (0.07, 0.66), (0.20, 0.72), (0.30, 0.96), (0.42, 0.78), (0.58, 0.58), (0.72, 0.50),
           (0.82, 0.74), (0.94, 0.66), (1.00, 0.56), (1.00, 0.00)]


def rounded_rect_ring(hw, hh, r, segs):
    """Anillo de vértices (en sentido antihorario visto desde +z) de un rectángulo con esquinas redondeadas."""
    r = max(min(r, hw - 1e-4, hh - 1e-4), 1e-4)
    pts = []
    for (cx, cy, a0) in ((hw - r, hh - r, 0), (-hw + r, hh - r, 90), (-hw + r, -hh + r, 180), (hw - r, -hh + r, 270)):
        for s in range(segs + 1):
            a = math.radians(a0 + 90 * s / segs)
            pts.append((cx + r * math.cos(a), cy + r * math.sin(a)))
    return np.array(pts, np.float32)


def moulded_frame(outer_w, outer_h, t, depth, z0, corner=0.012, segs=3, profile=PROFILE):
    """Marco hueco: la moldura barrida alrededor de un rectángulo exterior outer_w x outer_h, de ancho t."""
    rings = []
    for d, z in profile:
        off = d * t
        ring = rounded_rect_ring(outer_w / 2 - off, outer_h / 2 - off, corner * (1 - d * 0.8), segs)
        rings.append(np.column_stack([ring, np.full(len(ring), z0 + z * depth, np.float32)]))
    rings = np.array(rings)
    nr, nk = rings.shape[:2]
    q = []
    for i in range(nr - 1):
        for k in range(nk):
            k2 = (k + 1) % nk
            q.append([i * nk + k, i * nk + k2, (i + 1) * nk + k2, (i + 1) * nk + k])
    return Mesh().add(rings.reshape(-1, 3), quads_to_tris(q))


def stud(center, r):
    return sphere(center, (r, r, r * 0.6), nu=8, nv=4)


def build_niche():
    # Nicho del pasillo: foto 0.43 x 0.53, marco de 0.05 (ver PW, PH y `frameGeo` en hall.js).
    m = moulded_frame(0.53, 0.63, 0.05, 0.034, -0.015, corner=0.01, segs=2)
    for sx in (-1, 1):
        for sy in (-1, 1):
            m.extend(stud((sx * 0.245, sy * 0.295, 0.0165), 0.0105))
    return m


def build_cell():
    # Cuadrito de las vitrinas: foto 0.494 x 0.458, marco de 0.0325.
    m = moulded_frame(0.559, 0.523, 0.0325, 0.026, -0.015, corner=0.008, segs=2)
    return m


def build_featured():
    # Marco del retrato de Luca: ventana de 1.24 x 1.56 (el paspartú), moldura de 0.16 y rosetones de cempasúchil.
    t = 0.16
    ow, oh = 1.24 + 2 * t, 1.56 + 2 * t
    m = moulded_frame(ow, oh, t, 0.13, -0.02, corner=0.05, segs=5)
    for sx in (-1, 1):
        for sy in (-1, 1):
            m.extend(rosette((sx * (ow / 2 - 0.02), sy * (oh / 2 - 0.02), 0.095), 0.12, petals=11, layers=2))
    # Corona: un rosetón grande y dos chicos, con hojitas a los costados.
    top = oh / 2
    m.extend(rosette((0, top + 0.1, 0.07), 0.19, petals=14, layers=3))
    for sx in (-1, 1):
        m.extend(rosette((sx * 0.36, top + 0.015, 0.075), 0.12, petals=11, layers=2))
        for i, (dx, dy) in enumerate(((0.2, 0.06), (0.52, -0.01), (0.66, -0.09))):
            m.extend(sphere((sx * dx, top + dy + 0.03, 0.06), (0.1, 0.028, 0.02), rot_z=sx * (0.5 + i * 0.1), nu=8, nv=5))
    # Perlas a lo largo de la moldura de arriba y de abajo.
    for sy in (-1, 1):
        for x in np.linspace(-ow / 2 + 0.3, ow / 2 - 0.3, 9):
            m.extend(stud((x, sy * (oh / 2 - 0.045), 0.098), 0.018))
    return m


# ---------- ofrenda ----------
STEPS = [(3.0, 0.35, 1.7, -0.15), (2.4, 0.7, 1.15, -0.42), (1.8, 1.05, 0.6, -0.7)]  # (ancho, alto, hondo, z): igual que en hall.js


def build_altar_cloth():
    m = Mesh()
    for i, (w, h, d, z) in enumerate(STEPS):
        m.extend(cloth_tier(w, h, d, z, r=0.035, seed=i * 0.37))
    return m


def build_altar_trim():
    """Cordón dorado en el borde de arriba de cada escalón y un ribete en el pie del primero."""
    m = Mesh()
    for (w, h, d, z) in STEPS:
        m.extend(tube(rect_path(w / 2 - 0.02, d / 2 - 0.02, h - 0.012, per_side=24, z0=z), 0.013, sides=8, closed=False))
    w, h, d, z = STEPS[0]
    path = rect_path(w / 2 + 0.004, d / 2 + 0.004, 0.05, per_side=24, z0=z)
    m.extend(tube(path, 0.016, sides=8, closed=False))
    return m


# ---------- el Puente del Arcoíris (river.js: BRIDGE en world.js) ----------
BRIDGE_HW, BRIDGE_HL, BRIDGE_ARCH = 1.05, 4.3, 1.0


def edge_coords(L, r, step):
    """Posiciones de -L/2 a L/2: más juntas en los extremos redondeados."""
    r = min(r, L / 2 - 1e-5)
    n = max(1, int(round((L - 2 * r) / step)))
    mid = np.linspace(r, L - r, n + 1)
    if r < 0.02:  # aristas finas: un chaflán alcanza
        pts = np.concatenate([[0], mid, [L]])
    else:
        pts = np.concatenate([[0, r * 0.3, r * 0.7], mid, [L - r * 0.7, L - r * 0.3, L]])
    return np.unique(np.round(pts, 6)) - L / 2


def rbox(sx, sy, sz, r, step=0.5, bottom=True):
    """Caja centrada con aristas redondeadas (sin la cara de abajo si bottom=False)."""
    half = np.array([sx, sy, sz], np.float32) / 2
    ax = [edge_coords(sx, r, step), edge_coords(sy, r, step), edge_coords(sz, r, step)]
    m = Mesh()
    for a, b, c in ((0, 1, 2), (1, 2, 0), (2, 0, 1)):
        for sgn in (-1, 1):
            if a == 1 and sgn == -1 and not bottom:
                continue
            A, B = np.meshgrid(ax[b], ax[c], indexing='ij')
            P = np.zeros(A.shape + (3,), np.float32)
            P[..., a] = sgn * half[a]
            P[..., b] = A
            P[..., c] = B
            P = rounded_project(P, half, r)
            g = grid_mesh(P)
            # Hacia afuera: la normal de cada triángulo tiene que apuntar lejos del centro.
            fn = face_normals(g)
            cen = g.v[g.f].mean(1)
            bad = (fn * cen).sum(1) < 0
            g.f[bad] = g.f[bad][:, ::-1]
            m.extend(g)
    return m


def place(m, ang=0.0, at=(0, 0, 0)):
    """Gira alrededor de X (igual que rotateX de three) y mueve."""
    c, s_ = math.cos(ang), math.sin(ang)
    return m.transformed(lambda v: np.stack([v[:, 0], v[:, 1] * c - v[:, 2] * s_, v[:, 1] * s_ + v[:, 2] * c], 1) + np.asarray(at, np.float32))


def build_bridge_wood():
    """Tablas con huecos entre sí, vigas, postes y pasamanos (un tubo y otro más fino abajo). Cada tabla lleva
    un tono propio (se multiplica con la oclusión), así la madera no queda pareja."""
    rng = np.random.default_rng(7)
    L = BRIDGE_HL * 2
    slope = math.atan(BRIDGE_ARCH * math.pi / L)
    m = Mesh()
    n = 44
    for i in range(n):
        t = (i + 0.5) / n
        ang = -math.cos(t * math.pi) * slope
        ln = (L / n) / math.cos(ang) - 0.014
        pl = rbox(BRIDGE_HW * 2 + 0.06, 0.07, ln, 0.012, step=0.7, bottom=False)
        m.extend(place(pl, ang, (0, math.sin(t * math.pi) * BRIDGE_ARCH + 0.1, (t - 0.5) * L)), shade=float(rng.uniform(0.82, 1.0)))
    for sx in (-1, 1):
        for i in range(23):
            t = i / 22
            ang = -math.cos(t * math.pi) * slope
            bm = rbox(0.12, 0.16, L / 22 / math.cos(ang) + 0.04, 0.014, step=0.6, bottom=False)
            m.extend(place(bm, ang, (sx * (BRIDGE_HW - 0.08), math.sin(t * math.pi) * BRIDGE_ARCH - 0.02, (t - 0.5) * L)), shade=float(rng.uniform(0.86, 1.0)))
        for i in range(11):
            t = i / 10
            po = rbox(0.08, 0.75, 0.08, 0.012, step=0.4)
            m.extend(place(po, 0, (sx * BRIDGE_HW, math.sin(t * math.pi) * BRIDGE_ARCH + 0.48, (t - 0.5) * L)), shade=float(rng.uniform(0.88, 1.0)))
        for dy, rad in ((0.86, 0.045), (0.5, 0.022)):
            pts = [(sx * BRIDGE_HW, math.sin(k / 40 * math.pi) * BRIDGE_ARCH + dy, (k / 40 - 0.5) * L) for k in range(41)]
            m.extend(tube(pts, rad, sides=8, closed=False))
    return m


def build_bridge_stone():
    """Las dos bases de piedra de las puntas, con aristas gastadas."""
    m = Mesh()
    for e in (-1, 1):
        m.extend(place(rbox(BRIDGE_HW * 2 + 0.6, 0.35, 0.8, 0.05, step=0.4), 0, (0, 0.12, e * (BRIDGE_HL - 0.25))))
    return m


# ---------- el arco de entrada (river.js, bloque "arco de entrada") ----------
GATE_PH = 3.6  # alto del pilar: igual que PH en river.js


def build_gate_pillar():
    """Un pilar: primero el fuste (se pinta de rosa en la app), después zócalo, molduras y capitel (piedra). El
    primer tramo de triángulos es el fuste: `split` se guarda en la cabecera y la app arma dos grupos de materiales."""
    m = Mesh()
    m.extend(place(rbox(0.6, GATE_PH, 0.6, 0.03, step=1.2, bottom=False), 0, (0, GATE_PH / 2, 0)))
    m.split = len(m.f)
    for (w, h, y, r) in ((0.84, 0.22, 0.11, 0.03), (0.72, 0.14, 0.29, 0.025), (0.68, 0.06, 1.08, 0.015), (0.68, 0.06, GATE_PH - 0.38, 0.015),
                         (0.8, 0.14, GATE_PH - 0.07, 0.03), (0.7, 0.1, GATE_PH - 0.19, 0.02)):
        m.extend(place(rbox(w, h, w, r, step=0.5), 0, (0, y, 0)))
    return m


# ---------- los ascensores (elevator.js; medidas iguales a las de allá, en el espacio de cada ascensor) ----------
LW = 6.161136911779044 + 0.06  # LIFT_WIDTH + 0.06 (ancho de la pared)
LT, LDW, LDH, LCW, LCD, LCH, LWALL = 0.4, 1.44, 2.36, 1.9, 2.0, 2.55, 4.6
LCZ0 = -LT / 2


def rot_y(m, ang):
    c, s_ = math.cos(ang), math.sin(ang)
    return m.transformed(lambda v: np.stack([v[:, 0] * c + v[:, 2] * s_, v[:, 1], -v[:, 0] * s_ + v[:, 2] * c], 1))


def move(m, at):
    return m.transformed(lambda v: v + np.asarray(at, np.float32))


def raised_panel(w, h, t=0.075, depth=0.04):
    """Tablero con marco moldurado y campo hundido, mirando a +z, centrado, con su fondo en z=0."""
    m = moulded_frame(w, h, t, depth, 0.0, corner=0.01, segs=2)
    m.extend(move(rbox(w - 2 * t + 0.02, h - 2 * t + 0.02, 0.018, 0.006, step=0.5), (0, 0, 0.009)))
    return m


def build_lift_front():
    """Pared del ascensor del lado del salón: tableros tallados (madera) y cornisa escalonada (revoque)."""
    m = Mesh()
    side_w = (LW - LDW) / 2
    for sx in (-1, 1):
        cx = sx * (LDW / 2 + side_w / 2)
        for (h, y) in ((1.1, 0.75), (1.55, 2.35), (0.9, 3.75)):
            m.extend(move(raised_panel(side_w - 0.3, h), (cx, y, LT / 2)))
    m.split = len(m.f)
    for (w, h, y, d) in ((LW + 0.1, 0.1, 4.55, LT + 0.3), (LW + 0.18, 0.06, 4.63, LT + 0.36), (LW + 0.1, 0.04, 4.68, LT + 0.3)):
        m.extend(rbox(w, h, d, 0.012, step=0.8).transformed(lambda v, y=y: v + np.array([0, y, 0], np.float32)))
    return m


def build_lift_brass():
    """Todo el bronce: marco de la puerta, umbral, marco del indicador, placa de llamada, y adentro los pasamanos
    con sus soportes y la placa de la botonera."""
    m = Mesh()
    fh = LDH + 0.2
    m.extend(move(moulded_frame(LDW + 0.2, fh, 0.1, 0.07, 0.0, corner=0.012, segs=2), (0, (LDH + 0.1) / 2 - 0.05, LT / 2)))
    m.extend(move(rbox(LDW, 0.02, LT + 0.1, 0.006, step=0.5), (0, 0.165, 0.05)))
    m.extend(move(moulded_frame(0.78, 0.4, 0.05, 0.05, 0.0, corner=0.01, segs=2), (0, LDH + 0.42, LT / 2)))
    m.extend(move(rbox(0.2, 0.4, 0.03, 0.01, step=0.4), (LDW / 2 + 0.36, 1.2, LT / 2 + 0.015)))
    for dy in (0.08, -0.08):  # aro de los botones
        ring = tube([(LDW / 2 + 0.36 + 0.06 * math.cos(a), 1.2 + dy + 0.06 * math.sin(a), LT / 2 + 0.034) for a in np.linspace(0, 2 * math.pi, 17)[:-1]], 0.006, sides=6, closed=True)
        m.extend(ring)
    czc = LCZ0 - LCD / 2
    for (a, b) in (((-LCW / 2 + 0.08, 1.08, czc - 0.1 - (LCD - 0.6) / 2), (-LCW / 2 + 0.08, 1.08, czc - 0.1 + (LCD - 0.6) / 2)),
                   ((LCW / 2 - 0.08, 1.08, czc - 0.1 - (LCD - 0.6) / 2), (LCW / 2 - 0.08, 1.08, czc - 0.1 + (LCD - 0.6) / 2)),
                   ((-(LCW - 0.4) / 2, 1.08, LCZ0 - LCD + 0.08), ((LCW - 0.4) / 2, 1.08, LCZ0 - LCD + 0.08))):
        path = [np.array(a) + (np.array(b) - np.array(a)) * k / 12 for k in range(13)]
        m.extend(tube(path, 0.025, sides=10, closed=False))
        for e in (a, b, tuple((np.array(a) + np.array(b)) / 2)):  # soportes a la pared
            wall = np.array(e, np.float32)
            if abs(e[0]) > 0.5 and abs(a[0] - b[0]) < 1e-6:
                wall[0] = math.copysign(LCW / 2, e[0])
            else:
                wall[2] = LCZ0 - LCD
            m.extend(rbox(0.04, 0.04, 0.04, 0.008, step=0.5).transformed(lambda v, w_=(wall + np.array(e)) / 2: v + w_))
    m.extend(move(rbox(0.02, 0.62, 0.26, 0.006, step=0.4), (LCW / 2 - 0.02, 1.25, LCZ0 - 0.34)))
    return m


def build_lift_door():
    """Una hoja de la puerta (se usa para las dos): chapa con un tablero hundido por cada cara."""
    w, h = LDW / 2 + 0.03, LDH - 0.02
    m = rbox(w, h, 0.04, 0.008, step=0.6)
    for sz in (1, -1):
        fr = moulded_frame(w - 0.16, h - 0.2, 0.03, 0.012, 0.0, corner=0.01, segs=2)
        if sz < 0:
            fr = rot_y(fr, math.pi)
        m.extend(move(fr, (0, 0, sz * 0.02)))
    return m


def build_lift_cabin():
    """Adentro: zócalo y tableros de madera en las tres paredes y, en el segundo tramo, las molduras doradas."""
    m = Mesh()
    z_back = LCZ0 - LCD
    for ang, at, span, n in ((0.0, (0, 0, z_back), LCW - 0.1, 2), (math.pi / 2, (-LCW / 2, 0, LCZ0 - LCD / 2), LCD - 0.3, 3), (-math.pi / 2, (LCW / 2, 0, LCZ0 - LCD / 2), LCD - 0.3, 3)):
        wall = Mesh()
        wall.extend(move(rbox(span, 1.0, 0.03, 0.006, step=0.6), (0, 0.7, 0.015)))
        pw = span / n
        for i in range(n):
            wall.extend(move(raised_panel(pw - 0.06, 0.8, t=0.06, depth=0.03), ((i + 0.5 - n / 2) * pw, 0.7, 0.03)))
        m.extend(move(rot_y(wall, ang), at))
    m.split = len(m.f)
    # Molduras doradas: guardasilla arriba de los tableros y cornisa en el techo, siguiendo las tres paredes.
    for y, sz, dp in ((1.22, 0.05, 0.05), (LCH - 0.05, 0.1, 0.07)):
        for ang, at, span in ((0.0, (0, y, z_back), LCW), (math.pi / 2, (-LCW / 2, y, LCZ0 - LCD / 2), LCD), (-math.pi / 2, (LCW / 2, y, LCZ0 - LCD / 2), LCD)):
            m.extend(move(rot_y(move(rbox(span, sz, dp, 0.008, step=0.7), (0, 0, dp / 2)), ang), at))
    return m


# ---------- faroles y bancos del jardín (world.js) ----------
def lathe(profile, sides=12, rot=0.0):
    """Pieza torneada: `profile` = [(radio, altura), ...] de abajo hacia arriba (empezar y terminar en radio 0 la cierra)."""
    prof = np.asarray(profile, np.float32)
    ang = np.linspace(0, 2 * math.pi, sides, endpoint=False) + rot
    P = np.stack([np.cos(ang)[None, :] * prof[:, 0:1], np.broadcast_to(prof[:, 1:2], (len(prof), sides)), np.sin(ang)[None, :] * prof[:, 0:1]], -1)
    q = []
    for i in range(len(prof) - 1):
        for k in range(sides):
            k2 = (k + 1) % sides
            q.append([i * sides + k, i * sides + k2, (i + 1) * sides + k2, (i + 1) * sides + k])
    m = Mesh().add(P.reshape(-1, 3), quads_to_tris(q))
    a, b, c = (m.v[m.f[:, i]] for i in range(3))
    if (a * np.cross(b, c)).sum() < 0:  # volumen con signo: si es negativo, las caras miran hacia adentro
        m.f = m.f[:, ::-1].copy()
    return m


def smooth_path(pts, per=6):
    """Catmull-Rom por los puntos (suaviza una poligonal)."""
    pts = np.asarray(pts, np.float32)
    ext = np.vstack([2 * pts[0] - pts[1], pts, 2 * pts[-1] - pts[-2]])
    out = []
    for i in range(1, len(ext) - 2):
        p0, p1, p2, p3 = ext[i - 1], ext[i], ext[i + 1], ext[i + 2]
        for t in np.linspace(0, 1, per, endpoint=False):
            out.append(0.5 * ((2 * p1) + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (-p0 + 3 * p1 - 3 * p2 + p3) * t ** 3))
    out.append(pts[-1])
    return np.array(out, np.float32)


def build_street_lamp():
    """Farol de hierro: pie escalonado, fuste con anillos, linterna con marco (el vidrio luminoso lo pone la app, en
    y=3.27) y techo de pagoda con remate. Centrado en el origen, apoyado en y=0."""
    m = Mesh()
    post = [(0, 0), (0.22, 0), (0.22, 0.05), (0.19, 0.09), (0.19, 0.2), (0.15, 0.26), (0.17, 0.3), (0.11, 0.36), (0.07, 0.42), (0.06, 0.6),
            (0.075, 0.64), (0.075, 0.7), (0.055, 0.74), (0.05, 1.5), (0.065, 1.54), (0.065, 1.6), (0.048, 1.64), (0.045, 2.9), (0.055, 2.96),
            (0.1, 3.0), (0.13, 3.04), (0.14, 3.08), (0.12, 3.1), (0, 3.1)]
    m.extend(lathe(post, sides=14))
    for sx in (-1, 1):
        for sz in (-1, 1):
            m.extend(rbox(0.026, 0.34, 0.026, 0.006, step=0.5).transformed(lambda v, sx=sx, sz=sz: v + np.array([sx * 0.138, 3.27, sz * 0.138], np.float32)))
    m.extend(rbox(0.32, 0.03, 0.32, 0.008, step=0.5).transformed(lambda v: v + np.array([0, 3.455, 0], np.float32)))
    m.extend(lathe([(0, 3.47), (0.29, 3.47), (0.3, 3.5), (0.26, 3.53), (0.2, 3.58), (0.13, 3.64), (0.06, 3.7), (0.035, 3.74), (0.05, 3.76), (0, 3.82)], sides=4, rot=math.pi / 4))
    return m


def build_bench():
    """Banco de plaza: tablas redondeadas y estructura de hierro con patas curvas, apoyabrazos y volutas. Mira hacia +z
    (el respaldo atrás); los primeros triángulos son la madera y el resto el hierro (`split`)."""
    m = Mesh()
    for s_ in range(4):
        m.extend(rbox(1.8, 0.04, 0.1, 0.012, step=0.6).transformed(lambda v, s_=s_: v + np.array([0, 0.48, -0.18 + s_ * 0.12], np.float32)))
    for s_ in range(3):
        b = place(rbox(1.8, 0.09, 0.03, 0.01, step=0.6), -0.15, (0, 0.66 + s_ * 0.13, -0.27 - s_ * 0.02))
        m.extend(b)
    m.split = len(m.f)
    for sx in (-1, 1):
        x = sx * 0.8
        front = smooth_path([(x, 0.0, 0.24), (x, 0.06, 0.22), (x, 0.3, 0.18), (x, 0.455, 0.15)], 5)
        back = smooth_path([(x, 0.0, -0.3), (x, 0.08, -0.27), (x, 0.4, -0.25), (x, 0.7, -0.29), (x, 0.96, -0.36)], 5)
        arm = smooth_path([(x, 0.455, 0.2), (x, 0.62, 0.21), (x, 0.665, 0.17), (x, 0.665, 0.0), (x, 0.66, -0.29)], 5)
        for path, rad in ((front, 0.022), (back, 0.022), (arm, 0.02)):
            m.extend(tube(path, rad, sides=8, closed=False))
        m.extend(tube([(x, 0.4 + 0.07 * math.sin(a), 0.0 + 0.07 * math.cos(a)) for a in np.linspace(0, 2 * math.pi, 14)[:-1]], 0.012, sides=6, closed=True))
        m.extend(rbox(0.05, 0.02, 0.14, 0.006, step=0.5).transformed(lambda v, x=x: v + np.array([x, 0.01, 0.19], np.float32)))
        m.extend(rbox(0.05, 0.02, 0.14, 0.006, step=0.5).transformed(lambda v, x=x: v + np.array([x, 0.01, -0.28], np.float32)))
        m.extend(rbox(0.06, 0.05, 0.62, 0.012, step=0.6).transformed(lambda v, x=x: v + np.array([x, 0.44, -0.07], np.float32)))
    return m


# ---------- vitrinas y sillones del salón (hall.js) ----------
def at(m, x=0.0, y=0.0, z=0.0):
    return m.transformed(lambda v: v + np.array([x, y, z], np.float32))


def build_vitrine():
    """Mueble de las vitrinas (3 columnas x 4 filas de cuadritos): cuerpo, zócalo y cornisa escalonados, divisores y
    estantes. Mismas medidas que `makeWallVitrine(deg, 3.24, 3.44)`; el frente mira a +z."""
    w, h, D = 3.24, 3.44, 0.34
    inner_w, inner_h = w - 0.24, h - 0.28
    cell_w, cell_h = inner_w / 3, inner_h / 4
    m = Mesh()
    m.extend(at(rbox(w + 0.08, h + 0.06, 0.48, 0.015, step=1.0), 0, h / 2, -D / 2 - 0.22))
    for (ww, hh, dd, y, z) in ((w + 0.14, 0.10, D + 0.10, 0.05, 0.02), (w + 0.08, 0.04, D + 0.06, 0.12, 0.02),
                               (w + 0.14, 0.05, D + 0.10, h + 0.01, 0.03), (w + 0.22, 0.06, D + 0.16, h + 0.065, 0.03),
                               (w + 0.30, 0.04, D + 0.20, h + 0.115, 0.03)):
        m.extend(at(rbox(ww, hh, dd, 0.012, step=1.2), 0, y, z))
    for c in range(4):
        m.extend(at(rbox(0.085, h, D, 0.012, step=1.2), -inner_w / 2 + c * cell_w, h / 2, 0))
    for r_ in range(5):
        m.extend(at(rbox(w, 0.075, D, 0.012, step=1.2), 0, 0.14 + r_ * cell_h, 0))
    return m


def build_sofa():
    """Sillón de dos cuerpos (ancho 2.2; la app lo estira en x para los otros anchos): estructura, brazos con
    rollo, almohadones de asiento y respaldo con botones, y dos almohadoncitos. Primero la tela (estructura) y
    después los almohadones (`split`). Apoyado en y=0 del grupo del sillón (que ya está a 0.16 del piso)."""
    w = 2.2
    m = Mesh()
    m.extend(at(rbox(w, 0.34, 0.88, 0.07, step=0.7), 0, 0.2, 0))
    m.extend(place(rbox(w, 0.56, 0.24, 0.07, step=0.7), -0.08, (0, 0.56, -0.32)))
    for sd in (-1, 1):
        m.extend(at(rbox(0.24, 0.52, 0.92, 0.07, step=0.7), sd * (w / 2 - 0.1), 0.34, 0.02))
    for fx in (-1, 1):  # patitas torneadas
        for fz in (-1, 1):
            m.extend(at(lathe([(0, 0), (0.03, 0), (0.035, 0.05), (0.025, 0.1), (0.04, 0.14), (0, 0.14)], sides=8), fx * (w / 2 - 0.12), 0.0, fz * 0.36))
    m.split = len(m.f)
    for sd in (-1, 1):
        roll = lathe([(0, -0.46), (0.1, -0.46), (0.12, -0.42), (0.12, 0.42), (0.1, 0.46), (0, 0.46)], sides=14)
        roll = roll.transformed(lambda v: np.stack([v[:, 0], v[:, 2], v[:, 1]], 1))  # el eje pasa de y a z
        roll.f = roll.f[:, ::-1].copy()  # (el cambio de ejes invierte el sentido de las caras)
        m.extend(at(roll, sd * (w / 2 - 0.1), 0.6, 0.02))
    cw = (w - 0.48) / 2 - 0.03
    for sd in (-0.5, 0.5):
        m.extend(at(rbox(cw, 0.14, 0.68, 0.05, step=0.5), sd * (cw + 0.04), 0.41, 0.06))
        back = place(rbox(cw, 0.42, 0.16, 0.05, step=0.5), -0.1, (sd * (cw + 0.04), 0.62, -0.2))
        m.extend(back)
        for bx in (-0.25, 0.25):  # botones
            for by in (-0.08, 0.1):
                m.extend(place(sphere((0, 0, 0), (0.016, 0.016, 0.012), nu=8, nv=5), 0, (sd * (cw + 0.04) + bx * cw, 0.62 + by, -0.11)))
    for sd, ry in ((-1, 0.35), (1, -0.4)):
        p_ = rbox(0.3, 0.3, 0.1, 0.04, step=0.5)
        p_ = rot_y(place(p_, -0.35, (0, 0, 0)), ry)
        m.extend(at(p_, sd * (w / 2 - 0.42), 0.62, -0.05))
    return m


HALL_POST_H = 7.4  # POST_H en hall.js


def build_hall_post():
    """Pilar de la pérgola del salón: fuste (pintado) y, aparte, zócalo, anillos y ménsula (piedra). `split` separa los dos."""
    m = Mesh()
    m.extend(at(rbox(0.26, HALL_POST_H, 0.26, 0.018, step=2.5, bottom=False), 0, HALL_POST_H / 2, 0))
    m.split = len(m.f)
    for (w, h, y, r) in ((0.42, 0.26, 0.13, 0.018), (0.34, 0.10, 0.31, 0.018), (0.31, 0.06, 1.25, 0.012), (0.31, 0.06, HALL_POST_H - 0.55, 0.012),
                         (0.36, 0.14, HALL_POST_H - 0.42, 0.018), (0.42, 0.10, HALL_POST_H - 0.30, 0.018), (0.30, 0.04, HALL_POST_H - 0.23, 0.01)):
        m.extend(at(rbox(w, h, w, r, step=0.6), 0, y, 0))
    return m


def build_planter():
    """Cantero redondo de la plazoleta (world.js, PLAZA.bedR = 2.05): zócalo de piedra con tableros en relieve y, aparte
    (`split`), la moldura clara de arriba con su filete. Centrado en el origen, apoyado en y=0; la tierra la pone la app."""
    bed = 2.05
    m = Mesh()
    m.extend(lathe([(bed + 0.22, 0.0), (bed + 0.22, 0.03), (bed + 0.19, 0.06), (bed + 0.17, 0.17), (bed + 0.2, 0.19), (bed + 0.2, 0.215), (bed - 0.1, 0.22)], sides=64))
    for k in range(16):
        a = (k + 0.5) / 16 * 2 * math.pi
        panel = move(rbox(0.52, 0.11, 0.05, 0.012, step=0.6), (0, 0.105, 0.0))
        panel = move(panel, (0, 0, bed + 0.2))
        m.extend(move(rot_y(panel, math.pi / 2 - a), (0, 0, 0)))
    m.split = len(m.f)
    ring = [(math.cos(a) * (bed + 0.06), 0.26, math.sin(a) * (bed + 0.06)) for a in np.linspace(0, 2 * math.pi, 72, endpoint=False)]
    m.extend(tube(ring, 0.12, sides=10, closed=True))
    fil = [(math.cos(a) * (bed + 0.17), 0.18, math.sin(a) * (bed + 0.17)) for a in np.linspace(0, 2 * math.pi, 72, endpoint=False)]
    m.extend(tube(fil, 0.028, sides=6, closed=True))
    return m


def build_hall_beam():
    """Viga de la pérgola, de largo 1 en x (la app la estira al largo de cada tramo): viga con filos redondeados, tapa
    arriba y costilla abajo. Centrada en el origen; en JS la viga mide 0,2 de alto por 0,18 de ancho."""
    m = Mesh()
    m.extend(rbox(1.0, 0.2, 0.18, 0.02, step=0.5))
    m.extend(at(rbox(1.0, 0.04, 0.25, 0.012, step=0.5), 0, 0.12, 0))
    m.extend(at(rbox(1.0, 0.05, 0.1, 0.012, step=0.5), 0, -0.125, 0))
    return m


def build_hall_pole():
    """Mástil central del salón (POLE_H = 11.5): fuste torneado con anillos y un pie. Apoyado en y=0."""
    prof = [(0, 0), (0.2, 0), (0.2, 0.06), (0.16, 0.1), (0.16, 0.2), (0.12, 0.26), (0.1, 0.32), (0.1, 1.0)]
    y = 1.0
    while y < 11.0:
        r = 0.1 - 0.03 * (y / 11.5)
        prof += [(r, y - 0.02), (r + 0.025, y), (r + 0.025, y + 0.05), (r, y + 0.07)]
        y += 1.8
    prof += [(0.07, 11.2), (0.1, 11.25), (0.11, 11.32), (0.08, 11.4), (0.05, 11.5), (0, 11.5)]
    return lathe(prof, sides=16)


def rot_x(m, ang):
    c, s_ = math.cos(ang), math.sin(ang)
    return m.transformed(lambda v: np.stack([v[:, 0], v[:, 1] * c - v[:, 2] * s_, v[:, 1] * s_ + v[:, 2] * c], 1))


def build_easel_legs():
    """Patas y travesaño del atril de pie (hall.js, `makeStandingEasel`), en el sistema del atril (y=0 es el piso del atril)."""
    m = Mesh()
    for x in (-0.42, 0.42):
        m.extend(rot_x(at(rbox(0.06, 1.85, 0.06, 0.012, step=0.7), x, 0.9, 0.02), -0.08))
    m.extend(rot_x(at(rbox(0.06, 1.75, 0.06, 0.012, step=0.7), 0, 0.84, -0.36), 0.24))
    m.extend(at(rbox(1.18, 0.07, 0.12, 0.014, step=0.6), 0, 0.72, 0.1))
    m.extend(at(rbox(1.2, 0.03, 0.05, 0.01, step=0.6), 0, 0.775, 0.17))
    return m


def build_easel_gold():
    """Marco dorado del atril (moldura + fondo + arquito de arriba, ya inclinado -0,06) y, tras el `split`, la maceta blanca."""
    fw, fh, dp = 1.08, 1.34, 0.055
    m = Mesh()
    fr = moulded_frame(fw, fh, 0.055, dp, -dp / 2, corner=0.02, segs=3)
    fr.extend(at(rbox(fw - 0.06, fh - 0.06, dp * 0.4, 0.006, step=0.7), 0, 0, -dp * 0.3))
    m.extend(at(rot_x(fr, -0.06), 0, 1.42, 0.08))
    arc = [(0.14 * math.cos(a), 0.14 * math.sin(a), 0.0) for a in np.linspace(0, math.pi, 14)]
    m.extend(at(rot_x(tube(arc, 0.028, sides=8, closed=False), -0.06), 0, 2.1, 0.04))
    m.split = len(m.f)
    pot = [(0, 0), (0.15, 0), (0.155, 0.02), (0.185, 0.28), (0.2, 0.3), (0.215, 0.305), (0.215, 0.345), (0.19, 0.345), (0.19, 0.32), (0, 0.32)]
    m.extend(at(lathe(pot, sides=24), -0.78, 0, -0.08))
    return m


def build_hall_cornice():
    """Cornisa del muro del salón, de largo 1 en x (la app la estira): losa, moldura y cavetto escalonados. Centrada en
    y=0 y z=0 (el plano del muro), 0,7 de fondo como la caja de hall.js (T + 0,3)."""
    m = Mesh()
    for (h, d, y) in ((0.06, 0.70, 0.07), (0.07, 0.62, 0.015), (0.05, 0.52, -0.045), (0.035, 0.44, -0.088)):
        m.extend(at(rbox(1.0, h, d, 0.012, step=0.5), 0, y, 0))
    return m


def build_hall_trim():
    """Zócalo y barandas de la cara interior del muro del salón (de largo 1 en x; la cara mira a +z y está en z=0,2):
    zócalo con tapa, baranda a 1,10 y listón a 1,40."""
    m = Mesh()
    m.extend(at(rbox(1.0, 0.18, 0.07, 0.012, step=0.5), 0, 0.09, 0.235))
    m.extend(at(rbox(1.0, 0.03, 0.095, 0.01, step=0.5), 0, 0.195, 0.24))
    m.extend(at(rbox(1.0, 0.07, 0.1, 0.014, step=0.5), 0, 1.1, 0.24))
    m.extend(at(rbox(1.0, 0.03, 0.12, 0.01, step=0.5), 0, 1.14, 0.245))
    m.extend(at(rbox(1.0, 0.05, 0.05, 0.01, step=0.5), 0, 1.4, 0.225))
    return m


def build_fountain():
    """Fuente de los pisos altos (hall.js, `fountain`): pared de piedra con zócalo, labio redondeado ancho, fondo y 16 tableros
    en relieve. El agua (y=0,34, radio 1,95) la pone la app. Centrada en el origen, apoyada en y=0."""
    m = Mesh()
    prof = [(0.0, 0.0), (2.1, 0.0), (2.1, 0.04), (2.06, 0.08), (2.05, 0.12), (2.0, 0.16), (2.0, 0.34), (2.06, 0.37), (2.15, 0.41), (2.17, 0.46), (2.12, 0.53),
            (2.02, 0.57), (1.92, 0.55), (1.86, 0.49), (1.84, 0.4), (1.84, 0.3), (1.0, 0.28), (0.0, 0.28)]
    m.extend(lathe(prof, sides=64))
    for k in range(16):
        a = (k + 0.5) / 16 * 2 * math.pi
        panel = move(rbox(0.5, 0.15, 0.05, 0.012, step=0.6), (0, 0.24, 2.02))
        m.extend(rot_y(panel, math.pi / 2 - a))
    return m


def build_lounge_table():
    """Mesa baja entre los sillones del salón (hall.js, `lowTable`): tapa con borde redondeado y pie torneado. Eje en el
    origen, del piso del salón (y=0,16) a 0,42."""
    prof = [(0.0, 0.16), (0.46, 0.16), (0.5, 0.17), (0.5, 0.2), (0.3, 0.23), (0.26, 0.26), (0.26, 0.32), (0.5, 0.35), (0.62, 0.37), (0.66, 0.39),
            (0.66, 0.405), (0.62, 0.42), (0.0, 0.42)]
    return lathe(prof, sides=48)


def build_pot():
    """Maceta de talavera de los pasillos (hall.js, `potParts`): base, panza suave, labio ancho y tierra. Radio de arriba
    0,3, de abajo 0,21, alto 0,55; centrada en el origen, apoyada en y=0."""
    prof = [(0.0, 0.0), (0.19, 0.0), (0.21, 0.02), (0.215, 0.05), (0.24, 0.2), (0.275, 0.38), (0.285, 0.46), (0.31, 0.49), (0.32, 0.52),
            (0.3, 0.55), (0.26, 0.545), (0.255, 0.5), (0.0, 0.5)]
    return lathe(prof, sides=24)


def build_batten():
    """Listón vertical del muro exterior del salón (de 0,1 de ancho, 4,15 de alto, desde y=0,35; hall.js, `ROOM_WALL_H` = 4,6):
    lleva el frente a +z; la app lo repite cada 0,4 m a lo largo de cada tramo."""
    return at(rbox(0.1, 4.15, 0.035, 0.01, step=0.8), 0, 0.35 + 4.15 / 2, 0)


def build_plinth():
    """Zócalo de piedra del muro exterior, de largo 1 en x (la app lo estira): 0,35 de alto, sobresale 0,1; el frente es +z
    y el plano del muro queda en z=0."""
    m = Mesh()
    m.extend(at(rbox(1.0, 0.3, 0.1, 0.014, step=0.5), 0, 0.15, 0.0))
    m.extend(at(rbox(1.0, 0.05, 0.13, 0.012, step=0.5), 0, 0.325, 0.0))
    return m


def build_candle_glass():
    """Vaso acanalado de la veladora (hall.js, `velaParts`): tubo de altura 1 (la app lo estira a la del vaso), radio de 0,036
    arriba a 0,032 abajo, con 14 canaladuras verticales. Abierto arriba y abajo; se ve de los dos lados."""
    nu, ribs = 56, 14
    ang = np.linspace(0, 2 * math.pi, nu, endpoint=False)
    rows = []
    for y, r0 in ((0.0, 0.032), (1.0, 0.036)):
        rr = r0 * (1 + 0.055 * np.cos(ang * ribs)) * (1 + 0.0 * y)
        rows.append(np.stack([np.cos(ang) * rr, np.full(nu, y), np.sin(ang) * rr], -1))
    P = np.stack(rows, 0)
    q = []
    for k in range(nu):
        k2 = (k + 1) % nu
        q.append([k, k2, nu + k2, nu + k])
    return Mesh().add(P.reshape(-1, 3), quads_to_tris(q))


def build_char_leg():
    """Pierna del personaje (character.js, `G.leg`): pantalón que se afina hacia la rodilla y termina en un dobladillo; el eje de
    la cadera está en y=0 y baja hasta -0,372. Sin UV: lleva el color del material."""
    prof = [(0.0, -0.372), (0.068, -0.372), (0.074, -0.36), (0.077, -0.335), (0.068, -0.31), (0.065, -0.22), (0.068, -0.12), (0.067, -0.02), (0.06, 0.014), (0.0, 0.014)]
    return lathe(prof, sides=20)


def build_char_shoe():
    """Zapato del personaje (character.js, `G.shoe`): cuerpo redondeado, suela más ancha y puntera, punta hacia +z. Centrado
    cerca de (0, -0,36, 0,035) como el original."""
    m = Mesh()
    m.extend(at(rbox(0.13, 0.07, 0.21, 0.03, step=0.5), 0.0, -0.352, 0.035))
    m.extend(at(rbox(0.14, 0.024, 0.228, 0.011, step=0.5), 0.0, -0.389, 0.036))
    m.extend(at(rbox(0.12, 0.05, 0.07, 0.022, step=0.5), 0.0, -0.345, 0.115))
    return m


def build_char_hand():
    """Manito del personaje (character.js, `G.hand`): palma redonda y un pulgarcito hacia adelante; centrada en y=-0,35."""
    m = Mesh()
    prof = [(0.0, -0.41), (0.036, -0.406), (0.056, -0.385), (0.06, -0.35), (0.052, -0.316), (0.03, -0.298), (0.0, -0.296)]
    m.extend(lathe(prof, sides=18))
    m.extend(sphere((0.0, -0.345, 0.052), (0.021, 0.021, 0.03), nu=10, nv=7))
    return m


def build_char_torso():
    """Torso del personaje (character.js, `G.torso`): sarape que se ensancha en el dobladillo y redondea en los hombros. Eje en el
    origen y alto de -0,24 a 0,245 (el cilindro original: 0,19 arriba, 0,27 abajo, 0,48 de alto). La app le calcula el UV."""
    prof = [(0.0, -0.24), (0.27, -0.24), (0.272, -0.226), (0.262, -0.19), (0.238, -0.1), (0.218, 0.0), (0.207, 0.1), (0.2, 0.16), (0.193, 0.205),
            (0.17, 0.236), (0.1, 0.246), (0.0, 0.246)]
    return lathe(prof, sides=32)


def build_char_arm():
    """Brazo del personaje (character.js, `G.arm`): manga con hombro redondo y un puño un poco más ancho; baja de y=+0,012 a -0,34
    (la manito se encaja abajo). La app le calcula el UV como al torso."""
    prof = [(0.0, -0.335), (0.05, -0.335), (0.058, -0.318), (0.057, -0.29), (0.05, -0.27), (0.049, -0.2), (0.052, -0.1), (0.055, -0.02), (0.05, 0.01), (0.03, 0.02), (0.0, 0.022)]
    return lathe(prof, sides=18)


PIECES = {
    'char_arm': build_char_arm,
    'char_torso': build_char_torso,
    'char_leg': build_char_leg,
    'char_shoe': build_char_shoe,
    'char_hand': build_char_hand,
    'candle_glass': build_candle_glass,
    'batten': build_batten,
    'plinth': build_plinth,
    'pot': build_pot,
    'fountain': build_fountain,
    'lounge_table': build_lounge_table,
    'hall_cornice': build_hall_cornice,
    'hall_trim': build_hall_trim,
    'easel_legs': build_easel_legs,
    'easel_gold': build_easel_gold,
    'hall_beam': build_hall_beam,
    'hall_pole': build_hall_pole,
    'planter': build_planter,
    'hall_post': build_hall_post,
    'vitrine': build_vitrine,
    'sofa': build_sofa,
    'street_lamp': build_street_lamp,
    'bench': build_bench,
    'lift_front': build_lift_front,
    'lift_brass': build_lift_brass,
    'lift_door': build_lift_door,
    'lift_cabin': build_lift_cabin,
    'gate_pillar': build_gate_pillar,
    'bridge_wood': build_bridge_wood,
    'bridge_stone': build_bridge_stone,
    'niche': build_niche,
    'cell': build_cell,
    'featured': build_featured,
    'altar_cloth': build_altar_cloth,
    'altar_trim': build_altar_trim,
}


# ---------- oclusión en Blender ----------
def bake_ao(name, mesh, samples=48, distance=0.6):
    """Hornea oclusión ambiental (Cycles) en los vértices de la malla y la devuelve como (N,) en 0..1."""
    sc = C.reset(64, samples=samples)
    sc.cycles.max_bounces = 0
    me = bpy.data.meshes.new(name)
    me.from_pydata(mesh.v.tolist(), [], mesh.f.tolist())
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
    bpy.context.view_layer.objects.active = ob
    ob.select_set(True)
    sc.cycles.bake_type = 'AO'
    bpy.ops.object.bake(type='AO', target='VERTEX_COLORS')
    arr = np.zeros(len(me.vertices) * 4, np.float32)
    attr.data.foreach_get('color', arr)
    return arr.reshape(-1, 4)[:, 0]


def finish(name, mesh):
    """AO por vértice + normales con filos duros, listo para exportar."""
    ao = bake_ao(name, mesh)
    nrm = loop_normals(mesh)
    pos = mesh.v[mesh.f].reshape(-1, 3)
    col = (ao * mesh.shade)[mesh.f].reshape(-1)
    nor = nrm.reshape(-1, 3)
    # Se juntan los vértices iguales (misma posición, normal y oclusión).
    key = np.concatenate([np.round(pos / 1e-5), np.round(nor * 100), np.round(col[:, None] * 255)], axis=1)
    _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True)
    inv = inv.reshape(-1)
    return pos[first], nor[first], np.clip(col[first], 0, 1), inv.reshape(-1, 3).astype(np.uint32)


def main():
    args = [a for a in sys.argv[1:] if not a.startswith('--')]
    names = args or list(PIECES)
    # Lo que ya estaba horneado se conserva si sólo se rehacen algunas piezas.
    old = read_bin(OUT) if os.path.exists(OUT) else {}
    if os.path.exists(OUT):
        EXTRA.update(read_extras(OUT))
    parts = dict(old)
    for n in names:
        mesh = PIECES[n]()
        pos, nor, ao, idx = finish(n, mesh)
        parts[n] = (pos.astype(np.float32), nor.astype(np.float32), (ao * 255 + 0.5).astype(np.uint8), idx)
        if hasattr(mesh, 'split'):
            EXTRA[n] = {'split': int(mesh.split)}
        else:
            EXTRA.pop(n, None)
        print(f'{n}: {len(pos)} vértices, {len(idx)} triángulos, AO {ao.min():.2f}–{ao.mean():.2f}', flush=True)
    write_bin(OUT, parts)
    print('models.bin:', os.path.getsize(OUT) // 1024, 'KB')
    if '--preview' in sys.argv:
        preview(parts)


# ---------- archivo ----------
EXTRA = {}  # datos sueltos por pieza que van en la cabecera (p. ej. `split`: dónde empieza el segundo material)
STD = {'vertices', 'triangles', 'pos', 'nor', 'ao', 'idx'}


def read_extras(path):
    data = open(path, 'rb').read()
    hl = struct.unpack('<I', data[:4])[0]
    return {n: {k: v for k, v in e.items() if k not in STD} for n, e in json.loads(data[4:4 + hl]).items() if set(e) - STD}

def write_bin(path, parts):
    head = {}
    blob = bytearray()
    for n, (pos, nor, ao, idx) in parts.items():
        entry = {'vertices': len(pos), 'triangles': len(idx), **EXTRA.get(n, {})}
        for key, arr in (('pos', pos.astype('<f4')), ('nor', nor.astype('<f4')), ('ao', ao.astype('u1')), ('idx', idx.astype('<u4'))):
            while len(blob) % 4:
                blob.append(0)
            entry[key] = len(blob)
            blob += arr.tobytes()
        head[n] = entry
    hb = json.dumps(head, sort_keys=True).encode()
    while len(hb) % 4:
        hb += b' '
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, 'wb') as f:
        f.write(struct.pack('<I', len(hb)))
        f.write(hb)
        f.write(blob)


def read_bin(path):
    data = open(path, 'rb').read()
    hl = struct.unpack('<I', data[:4])[0]
    head = json.loads(data[4:4 + hl])
    base = 4 + hl
    out = {}
    for n, e in head.items():
        v, t = e['vertices'], e['triangles']
        out[n] = (
            np.frombuffer(data, '<f4', v * 3, base + e['pos']).reshape(-1, 3).copy(),
            np.frombuffer(data, '<f4', v * 3, base + e['nor']).reshape(-1, 3).copy(),
            np.frombuffer(data, 'u1', v, base + e['ao']).copy(),
            np.frombuffer(data, '<u4', t * 3, base + e['idx']).reshape(-1, 3).copy(),
        )
    return out


def preview(parts):
    """Una imagen de cada pieza de frente, con la oclusión como color (para revisar a ojo)."""
    outdir = os.path.join(C.TMP, 'preview')
    os.makedirs(outdir, exist_ok=True)
    for n, (pos, nor, ao, idx) in parts.items():
        sc = C.reset(768, samples=24)
        me = bpy.data.meshes.new(n)
        me.from_pydata(pos.tolist(), [], idx.tolist())
        me.update()
        for p in me.polygons:
            p.use_smooth = True
        attr = me.color_attributes.new('AO', 'FLOAT_COLOR', 'POINT')
        col = np.repeat((ao / 255.0)[:, None], 4, axis=1).astype(np.float32)
        attr.data.foreach_set('color', col.reshape(-1))
        ob = bpy.data.objects.new(n, me)
        sc.collection.objects.link(ob)
        mat = bpy.data.materials.new('p')
        mat.use_nodes = True
        nt = mat.node_tree
        bsdf = nt.nodes['Principled BSDF']
        a = nt.nodes.new('ShaderNodeAttribute')
        a.attribute_name = 'AO'
        mix = nt.nodes.new('ShaderNodeMix')
        mix.data_type = 'RGBA'
        mix.blend_type = 'MULTIPLY'
        mix.inputs[0].default_value = 1.0
        mix.inputs[6].default_value = (0.85, 0.62, 0.2, 1)
        nt.links.new(a.outputs['Color'], mix.inputs[7])
        nt.links.new(mix.outputs[2], bsdf.inputs['Base Color'])
        bsdf.inputs['Roughness'].default_value = 0.45
        ob.data.materials.append(mat)
        lo, hi = pos.min(0), pos.max(0)
        c = (lo + hi) / 2
        size = float(max(hi - lo)) * 1.15
        cam = sc.camera
        cam.data.ortho_scale = size
        if n.startswith(('lift', 'bench', 'sofa', 'vitrine')):
            from mathutils import Matrix, Vector
            eye = Vector((c[0] + size * 0.55, c[1] + size * 0.2, c[2] + size * 1.1))
            f = (Vector(c.tolist()) - eye).normalized()
            right = f.cross(Vector((0, 1, 0))).normalized()
            up = right.cross(f)
            cam.location = eye
            cam.rotation_euler = Matrix(((right.x, up.x, -f.x), (right.y, up.y, -f.y), (right.z, up.z, -f.z))).to_euler()
        elif n.startswith(('altar', 'bridge')):
            from mathutils import Vector
            eye = Vector((c[0] + size * 0.6, c[1] - size * 0.9, c[2] + size * 0.8))
            cam.location = eye
            cam.rotation_euler = (Vector(c.tolist()) - eye).to_track_quat('-Z', 'Y').to_euler()
        else:
            cam.location = (c[0], c[1], 3)
            cam.rotation_euler = (0, 0, 0)
        bpy.ops.object.light_add(type='SUN', location=(2, 3, 4))
        bpy.context.object.data.energy = 3.0
        bpy.context.object.rotation_euler = (math.radians(50), 0, math.radians(35))
        C.set_world((0.25, 0.25, 0.3), 1.0)
        sc.cycles.max_bounces = 2
        sc.view_settings.view_transform = 'Standard'
        sc.render.image_settings.file_format = 'PNG'
        sc.render.filepath = os.path.join(outdir, n + '.png')
        bpy.ops.render.render(write_still=True)
    print('previews en', outdir)


if __name__ == '__main__':
    main()
