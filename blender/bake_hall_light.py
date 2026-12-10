"""Luz horneada del piso del salón (nivel Ultra).

Arma con Cycles una versión simplificada del salón (piso, muro con sus bocas, pilares, los tres escalones de
la ofrenda) y renderiza el piso desde arriba dos veces:

  * `hall_ao`: oclusión del cielo abierto (blanco = parejo, oscuro = rincones junto al muro, pilares y ofrenda).
    En la app se MULTIPLICA sobre el piso.
  * `hall_gi`: sólo el rebote de las velas y los faroles contra el muro y el mantel (un rebote, calculado con numpy:
    el compositor de Blender no anda sin GPU). En la app se SUMA como un resplandor cálido. La luz directa no se
    hornea: ya la ponen las luces reales.

Salida: `public/ultra/hall_ao.webp` y `hall_gi.webp` (cuadrado de 2·(ROOM_R+0.5) m, el origen es el centro del
salón; la fila de arriba de la imagen mira hacia -Z de la app) y `hall_light.json` con la escala del rebote.

Uso: `python blender/bake_hall_light.py`. Los números tienen que calzar con `world.js` (ROOM_R, ROOM_ARCS, CORRIDOR)
y `hall.js` (EASEL_POS, ALTAR_SCALE, steps).
"""
import json
import math
import os

import bpy
import numpy as np
from PIL import Image

from common import TMP, reset, set_world

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'public', 'ultra')
RES = 1024
ROOM_R = 15.2
WALL_H = 4.6
POST_H = 7.4
FLOOR_Y = 0.16
HALF = ROOM_R + 0.5
CORR_HW, CORR_WALL = 2.3, 0.55
CORRIDOR_DEG = [180, 135, 225, 90, 270]
ENTRY_DEG = 15
EASEL = (0.0, 6.8)  # (x, z) de la app respecto del centro del salón
ALTAR_SCALE = 2.2
STEPS = [(3.0, 0.35, 1.7, -0.15), (2.4, 0.7, 1.15, -0.42), (1.8, 1.05, 0.6, -0.7)]
HALL_LAMPS = [(-4.8, 6.4), (4.8, 6.4), (-4.6, -2.6), (4.6, -2.6)]
LAMP_Y = 3.2


def room_arcs():
    mouth = math.degrees(math.asin((CORR_HW + CORR_WALL) / ROOM_R))
    gaps = sorted([[-ENTRY_DEG, ENTRY_DEG]] + [[a - mouth, a + mouth] for a in CORRIDOR_DEG], key=lambda g: g[0])
    arcs = []
    for i, g in enumerate(gaps):
        arcs.append((g[1], gaps[i + 1][0] if i + 1 < len(gaps) else 360 - ENTRY_DEG))
    return arcs


# La app usa (X, Y arriba, Z); Blender (x, y, z arriba). Para que la fila de arriba de la imagen mire a -Z de
# la app: bx = X, by = -Z, bz = Y.
def P(x, y, z):
    return (x, -z, y)


def material(name, color, emit=0.0, emit_color=None):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    out = nt.nodes.new('ShaderNodeOutputMaterial')
    if emit > 0:
        e = nt.nodes.new('ShaderNodeEmission')
        e.inputs['Color'].default_value = (*(emit_color or color), 1)
        e.inputs['Strength'].default_value = emit
        nt.links.new(e.outputs[0], out.inputs['Surface'])
    else:
        d = nt.nodes.new('ShaderNodeBsdfDiffuse')
        d.inputs['Color'].default_value = (*color, 1)
        nt.links.new(d.outputs[0], out.inputs['Surface'])
    return m


def add_box(name, size, loc, mat, rot_z=0.0):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc)
    o = bpy.context.active_object
    o.name = name
    o.scale = size
    o.rotation_euler = (0, 0, rot_z)
    o.data.materials.append(mat)
    return o


def build(mats):
    # piso (un disco un poco más grande que el salón: el rebote del muro llega parejo hasta el borde)
    bpy.ops.mesh.primitive_cylinder_add(radius=ROOM_R + 0.2, depth=0.1, vertices=96, location=P(0, FLOOR_Y - 0.05, 0))
    f = bpy.context.active_object
    f.data.materials.append(mats['floor'])
    # muro: un tramo recto por cada arco, apoyado en la circunferencia
    for a0, a1 in room_arcs():
        n = max(2, int((a1 - a0) / 6))
        for k in range(n):
            t0 = math.radians(a0 + (a1 - a0) * k / n)
            t1 = math.radians(a0 + (a1 - a0) * (k + 1) / n)
            ax, az = math.sin(t0) * ROOM_R, math.cos(t0) * ROOM_R
            bx, bz = math.sin(t1) * ROOM_R, math.cos(t1) * ROOM_R
            mx, mz = (ax + bx) / 2, (az + bz) / 2
            ln = math.hypot(bx - ax, bz - az) + 0.05
            ang = math.atan2(-(bz - az), bx - ax)  # ángulo del tramo en el plano de Blender
            add_box('wall', (ln, 0.5, WALL_H), P(mx, FLOOR_Y + WALL_H / 2, mz), mats['wall'], ang)
        # pilares de la pérgola en los bordes del tramo y en el medio de los largos
        degs = [a0, a1] + ([(a0 + a1) / 2] if a1 - a0 > 30 else [])
        for d in degs:
            r = ROOM_R - 0.38
            add_box('post', (0.26, 0.26, POST_H), P(math.sin(math.radians(d)) * r, FLOOR_Y + POST_H / 2, math.cos(math.radians(d)) * r), mats['wall'])
    # paredes de los pasillos (sólo el comienzo: lo que rebota hacia el salón)
    for deg in CORRIDOR_DEG:
        a = math.radians(deg)
        ux, uz = math.sin(a), math.cos(a)
        vx, vz = uz, -ux
        for side in (-1, 1):
            off = side * (CORR_HW + CORR_WALL / 2)
            cx = ux * (ROOM_R + 3.5) + vx * off
            cz = uz * (ROOM_R + 3.5) + vz * off
            add_box('corr', (CORR_WALL, 7.0, 3.8), P(cx, FLOOR_Y + 1.9, cz), mats['wall'], math.atan2(-uz, ux) + math.pi / 2 * 0)
    # ofrenda: tres escalones con mantel claro
    for w, h, d, z in STEPS:
        s = ALTAR_SCALE
        add_box('step', (w * s, d * s, h * s), P(EASEL[0], FLOOR_Y + h * s / 2, EASEL[1] + z * s), mats['cloth'])


def img_to_np(path):
    img = bpy.data.images.load(path)
    w, h = img.size
    px = np.array(img.pixels[:], dtype=np.float32).reshape(h, w, 4)
    bpy.data.images.remove(img)
    return np.flipud(px).copy()


def setup_scene():
    sc = reset(RES, samples=96, ortho=2 * HALF)
    sc.cycles.use_denoising = False
    sc.render.image_settings.color_mode = 'RGBA'
    sc.camera.location = (0, 0, 40)
    sc.camera.data.clip_end = 100
    mats = {
        'floor': material('floor', (0.34, 0.17, 0.09)),
        'wall': material('wall', (0.30, 0.10, 0.09)),
        'cloth': material('cloth', (0.9, 0.82, 0.7)),
    }
    build(mats)
    return sc


# ---------- rebote (un solo rebote, numpy) ----------
def sources():
    """(x, y, z, intensidad) en coordenadas de la app, relativas al centro del salón."""
    out = [(x, LAMP_Y, z, 1.0) for x, z in HALL_LAMPS]
    for w, h, d, z in STEPS:
        for k in range(7):
            out.append((EASEL[0] + (k - 3) * (w * ALTAR_SCALE / 7.4), FLOOR_Y + h * ALTAR_SCALE + 0.28, EASEL[1] + z * ALTAR_SCALE, 0.16))
    return np.array(out, dtype=np.float64)


def patches():
    """Parches que rebotan: muro (normal hacia adentro) y tapas del mantel. (pos, normal, área, albedo)."""
    P_, N_, A_, R_ = [], [], [], []
    for a0, a1 in room_arcs():
        n = max(2, int(math.radians(a1 - a0) * ROOM_R / 0.45))
        for k in range(n):
            t = math.radians(a0 + (a1 - a0) * (k + 0.5) / n)
            seg = math.radians(a1 - a0) * ROOM_R / n
            for y in np.arange(FLOOR_Y + 0.2, FLOOR_Y + WALL_H, 0.4):
                P_.append((math.sin(t) * ROOM_R, y, math.cos(t) * ROOM_R))
                N_.append((-math.sin(t), 0, -math.cos(t)))
                A_.append(seg * 0.4)
                R_.append(0.30)
    for w, h, d, z in STEPS:
        s = ALTAR_SCALE
        for x in np.arange(-w * s / 2 + 0.15, w * s / 2, 0.3):
            for zz in np.arange(EASEL[1] + z * s - d * s / 2 + 0.15, EASEL[1] + z * s + d * s / 2, 0.3):
                P_.append((x, FLOOR_Y + h * s, zz))
                N_.append((0, 1, 0))
                A_.append(0.09)
                R_.append(0.85)
    return np.array(P_), np.array(N_), np.array(A_), np.array(R_)


def bounce(res=256):
    src = sources()
    pp, nn, aa, rr = patches()
    # luz que le llega a cada parche desde las fuentes puntuales
    d = src[None, :, :3] - pp[:, None, :]
    dist2 = np.maximum((d ** 2).sum(axis=2), 0.04)
    dist = np.sqrt(dist2)
    cos = np.clip((d * nn[:, None, :]).sum(axis=2) / dist, 0, None)
    E = (src[None, :, 3] * cos / dist2).sum(axis=1)
    B = rr / math.pi * E  # radiancia de cada parche
    # luz que le llega a cada pixel del piso
    step = 2 * HALF / res
    xs = -HALF + (np.arange(res) + 0.5) * step
    gx, gz = np.meshgrid(xs, xs)
    fl = np.stack([gx.ravel(), np.full(gx.size, FLOOR_Y), gz.ravel()], axis=1)
    out = np.zeros(fl.shape[0])
    for i in range(0, fl.shape[0], 2048):
        f = fl[i:i + 2048]
        v = pp[None, :, :] - f[:, None, :]
        d2 = np.maximum((v ** 2).sum(axis=2), 0.06)
        dd = np.sqrt(d2)
        cf = np.clip(v[:, :, 1] / dd, 0, None)
        cw = np.clip(-(v * nn[None, :, :]).sum(axis=2) / dd, 0, None)
        out[i:i + 2048] = (B[None, :] * aa[None, :] * cf * cw / d2).sum(axis=1)
    return out.reshape(res, res)


def mask():
    ys, xs = np.mgrid[0:RES, 0:RES]
    x = (xs + 0.5) / RES * 2 * HALF - HALF
    z = (ys + 0.5) / RES * 2 * HALF - HALF
    return np.hypot(x, z) <= ROOM_R + 0.1


def main():
    from PIL import ImageFilter
    # 1) oclusión del cielo (mundo blanco, sin emisores)
    sc = setup_scene()
    set_world((1, 1, 1), 1.0)
    sc.cycles.max_bounces = 1
    sc.cycles.diffuse_bounces = 1
    path = os.path.join(TMP, 'ao.exr')
    sc.render.filepath = path
    bpy.ops.render.render(write_still=True)
    ao_img = img_to_np(path)[:, :, :3]
    m = mask()
    lum = ao_img.mean(axis=2)
    ref = np.percentile(lum[m], 90)
    occ = np.clip(lum / max(ref, 1e-4), 0, 1)
    occ_img = Image.fromarray((occ * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(3))
    occ_img.save(os.path.join(OUT, 'hall_ao.webp'), quality=88)

    # 2) rebote cálido
    g = bounce(256)
    g = np.asarray(Image.fromarray(g.astype(np.float32), mode='F').resize((RES, RES), Image.BICUBIC))
    g = np.clip(g, 0, None)
    scale = float(max(np.percentile(g[m], 99.5), 1e-6))
    enc = np.sqrt(np.clip(g / scale, 0, 1))
    enc_img = Image.fromarray((enc * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(3))
    enc_img.save(os.path.join(OUT, 'hall_gi.webp'), quality=88)
    with open(os.path.join(OUT, 'hall_light.json'), 'w') as fh:
        json.dump({'size': 2 * HALF, 'scale': scale}, fh)
    prev = np.concatenate([np.asarray(occ_img), np.asarray(enc_img)], axis=1)
    Image.fromarray(prev).save(os.path.join(TMP, 'hall_light_preview.png'))
    print('listo: hall_ao.webp, hall_gi.webp; escala', scale, 'preview', os.path.join(TMP, 'hall_light_preview.png'))


if __name__ == '__main__':
    main()
