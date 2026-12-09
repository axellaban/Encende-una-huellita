"""Ayudas para armar escenas de Blender (Cycles, por CPU) y leer los resultados con numpy.

Se corre con el Python que trae el módulo `bpy` (ver requirements.txt). Nada de esto va a producción:
sólo genera los archivos de `public/ultra/`.
"""
import os
import tempfile

import bpy
import numpy as np

TMP = tempfile.mkdtemp(prefix='huellita-blender-')


# ---------- escena ----------
def reset(res, samples=16, ortho=1.0):
    """Escena vacía con cámara ortográfica mirando hacia abajo, que ve un cuadrado de `ortho` metros."""
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'
    sc.cycles.device = 'CPU'
    sc.cycles.samples = samples
    sc.cycles.use_denoising = False
    sc.cycles.max_bounces = 0
    sc.render.resolution_x = sc.render.resolution_y = res
    sc.render.resolution_percentage = 100
    sc.render.film_transparent = False
    sc.render.image_settings.file_format = 'OPEN_EXR'
    sc.render.image_settings.color_depth = '32'
    sc.render.image_settings.color_mode = 'RGB'
    sc.view_settings.view_transform = 'Raw'
    sc.view_settings.look = 'None'
    cam = bpy.data.cameras.new('cam')
    cam.type = 'ORTHO'
    cam.ortho_scale = ortho
    co = bpy.data.objects.new('cam', cam)
    sc.collection.objects.link(co)
    co.location = (0, 0, 3)
    sc.camera = co
    set_world((0, 0, 0), 0.0)
    return sc


def set_world(color, strength):
    w = bpy.data.worlds.new('w')
    w.use_nodes = True
    bg = w.node_tree.nodes['Background']
    bg.inputs['Color'].default_value = (*color, 1)
    bg.inputs['Strength'].default_value = strength
    bpy.context.scene.world = w


def render_exr(name):
    """Renderiza y devuelve la imagen como arreglo float32 (alto, ancho, 3), con la fila 0 arriba."""
    path = os.path.join(TMP, name + '.exr')
    bpy.context.scene.render.filepath = path
    bpy.ops.render.render(write_still=True)
    img = bpy.data.images.load(path)
    w, h = img.size
    px = np.array(img.pixels[:], dtype=np.float32).reshape(h, w, 4)[:, :, :3]
    bpy.data.images.remove(img)
    return np.flipud(px).copy()  # Blender guarda de abajo hacia arriba


# ---------- nodos ----------
class Nodes:
    """Mini-ayuda para armar grafos de materiales que sólo calculan escalares."""

    def __init__(self, mat):
        mat.use_nodes = True
        self.t = mat.node_tree
        self.t.nodes.clear()
        self.out = self.t.nodes.new('ShaderNodeOutputMaterial')

    def n(self, kind, **props):
        node = self.t.nodes.new(kind)
        for k, v in props.items():
            setattr(node, k, v)
        return node

    def put(self, sock, value):
        if isinstance(value, (int, float)):
            sock.default_value = value
        elif isinstance(value, (tuple, list)):
            sock.default_value = value
        else:
            self.t.links.new(value, sock)

    def math(self, op, a, b=None, c=None, clamp=False):
        m = self.n('ShaderNodeMath', operation=op, use_clamp=clamp)
        self.put(m.inputs[0], a)
        if b is not None:
            self.put(m.inputs[1], b)
        if c is not None:
            self.put(m.inputs[2], c)
        return m.outputs[0]

    def vmath(self, op, a, b):
        m = self.n('ShaderNodeVectorMath', operation=op)
        self.put(m.inputs[0], a)
        self.put(m.inputs[1], b)
        return m.outputs[0]

    def combine(self, x, y, z):
        m = self.n('ShaderNodeCombineXYZ')
        self.put(m.inputs[0], x)
        self.put(m.inputs[1], y)
        self.put(m.inputs[2], z)
        return m.outputs[0]

    def separate(self, vec):
        m = self.n('ShaderNodeSeparateXYZ')
        self.put(m.inputs[0], vec)
        return m.outputs[0], m.outputs[1], m.outputs[2]

    def obj_coord(self):
        return self.n('ShaderNodeTexCoord').outputs['Object']

    def position(self):
        return self.n('ShaderNodeNewGeometry').outputs['Position']

    def attr(self, name):
        return self.n('ShaderNodeAttribute', attribute_type='OBJECT', attribute_name=f'["{name}"]').outputs['Fac']

    def noise(self, vec, scale, detail=4.0, roughness=0.55, distortion=0.0):
        m = self.n('ShaderNodeTexNoise', noise_dimensions='3D')
        self.put(m.inputs['Vector'], vec)
        m.inputs['Scale'].default_value = scale
        m.inputs['Detail'].default_value = detail
        m.inputs['Roughness'].default_value = roughness
        if 'Distortion' in m.inputs:
            m.inputs['Distortion'].default_value = distortion
        return m.outputs['Fac']

    def wave(self, vec, scale, direction='X', distortion=2.0, detail=2.0, dscale=1.0):
        m = self.n('ShaderNodeTexWave', wave_type='BANDS', bands_direction=direction, wave_profile='SIN')
        self.put(m.inputs['Vector'], vec)
        m.inputs['Scale'].default_value = scale
        m.inputs['Distortion'].default_value = distortion
        m.inputs['Detail'].default_value = detail
        m.inputs['Detail Scale'].default_value = dscale
        return m.outputs['Fac']

    def voronoi(self, vec, scale, out='Distance'):
        m = self.n('ShaderNodeTexVoronoi', voronoi_dimensions='3D', feature='F1')
        self.put(m.inputs['Vector'], vec)
        m.inputs['Scale'].default_value = scale
        return m.outputs[out]

    def lerp(self, a, b, t):
        """a + (b - a) * t"""
        return self.math('ADD', a, self.math('MULTIPLY', self.math('SUBTRACT', b, a), t))

    def emit(self, value):
        e = self.n('ShaderNodeEmission')
        self.put(e.inputs['Color'], self.combine(value, value, value))
        e.inputs['Strength'].default_value = 1.0
        self.t.links.new(e.outputs[0], self.out.inputs['Surface'])


def make_mat(name, build):
    """`build(nodes)` debe terminar llamando a nodes.emit(valor_escalar)."""
    mat = bpy.data.materials.new(name)
    build(Nodes(mat))
    return mat


# ---------- geometría ----------
def add_box(x0, y0, x1, y1, z1, props, bevel=0.0, segments=3, z0=-0.05, name='box'):
    """Caja con la cara de arriba a altura z1 (m). Coordenadas en metros, con el origen en el centro del cuadro.
    El origen del objeto va en su centro: así las copias desplazadas (para que el cuadro encastre) se ven iguales."""
    cx, cy = (x0 + x1) / 2, (y0 + y1) / 2
    hx, hy = (x1 - x0) / 2, (y1 - y0) / 2
    verts = [(-hx, -hy, z0), (hx, -hy, z0), (hx, hy, z0), (-hx, hy, z0), (-hx, -hy, z1), (hx, -hy, z1), (hx, hy, z1), (-hx, hy, z1)]
    faces = [(0, 3, 2, 1), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)]
    me = bpy.data.meshes.new(name)
    me.from_pydata(verts, [], faces)
    me.update()
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    ob.location = (cx, cy, 0)
    for k, v in props.items():
        ob[k] = v
    if bevel > 0:
        m = ob.modifiers.new('bevel', 'BEVEL')
        m.width = bevel
        m.segments = segments
        m.limit_method = 'NONE'
        m.affect = 'EDGES'
    me.materials.append(None)
    return ob


# ---------- imágenes ----------
def seamless(img, axes=(0, 1)):
    """Hace que una imagen encastre consigo misma mezclándola con su versión corrida a la mitad.
    Sólo sirve para texturas de ruido (en las estructuradas se fantasmea): las estructuras se arman periódicas."""
    out = img
    for ax in axes:
        n = out.shape[ax]
        pos = (np.arange(n) + 0.5) / n
        w = 1.0 - np.abs(2 * pos - 1)  # 0 en los bordes, 1 en el centro
        w = w * w * (3 - 2 * w)
        shape = [1] * out.ndim
        shape[ax] = n
        w = w.reshape(shape)
        out = out * w + np.roll(out, n // 2, axis=ax) * (1 - w)
    return out


def normal_from_height(h_m, pixel_m, strength=1.0):
    """Mapa de normales (convención OpenGL: verde hacia arriba) desde alturas en metros. Encastra (np.roll)."""
    dx = (np.roll(h_m, -1, axis=1) - np.roll(h_m, 1, axis=1)) / (2 * pixel_m)
    dy_up = -(np.roll(h_m, -1, axis=0) - np.roll(h_m, 1, axis=0)) / (2 * pixel_m)
    n = np.stack([-dx * strength, -dy_up * strength, np.ones_like(h_m)], axis=-1)
    n /= np.linalg.norm(n, axis=-1, keepdims=True)
    return n * 0.5 + 0.5


def to_srgb(lin):
    lin = np.clip(lin, 0, 1)
    return np.where(lin <= 0.0031308, lin * 12.92, 1.055 * np.power(lin, 1 / 2.4) - 0.055)


def save_webp(arr01, path, quality=90):
    from PIL import Image
    a = (np.clip(arr01, 0, 1) * 255 + 0.5).astype(np.uint8)
    Image.fromarray(a).save(path, 'WEBP', quality=quality, method=6)
    return os.path.getsize(path)
