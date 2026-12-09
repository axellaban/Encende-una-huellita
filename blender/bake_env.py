"""Hornea el cielo del jardín como mapa de entorno (HDR equirectangular) para el nivel Ultra.

Es el ambiente que reflejan el oro, los azulejos y la madera con brillo: un crepúsculo violeta con un
resplandor cálido en el horizonte, suelo oscuro con rebote anaranjado (las velas).
Todo con nodos de mundo, sin imágenes de terceros. Salida: public/ultra/env.hdr (512x256).

Uso:  python blender/bake_env.py
"""
import os
import sys

import bpy

sys.path.insert(0, os.path.dirname(__file__))
import common as C  # noqa: E402

OUT = os.path.join(os.path.dirname(__file__), '..', 'public', 'ultra', 'env.hdr')


def main():
    sc = C.reset(256, samples=8)
    sc.render.resolution_x, sc.render.resolution_y = 512, 256
    sc.cycles.max_bounces = 0
    # Cámara panorámica equirectangular en el origen, mirando al horizonte.
    cam = sc.camera.data
    cam.type = 'PANO'
    if hasattr(cam, 'panorama_type'):
        cam.panorama_type = 'EQUIRECTANGULAR'
    else:  # versiones viejas
        cam.cycles.panorama_type = 'EQUIRECTANGULAR'
    sc.camera.location = (0, 0, 0)
    sc.camera.rotation_euler = (1.5707963, 0, 0)

    w = bpy.data.worlds.new('cielo')
    w.use_nodes = True
    t = w.node_tree
    t.nodes.clear()
    out = t.nodes.new('ShaderNodeOutputWorld')
    bg = t.nodes.new('ShaderNodeBackground')
    t.links.new(bg.outputs[0], out.inputs[0])
    coord = t.nodes.new('ShaderNodeTexCoord')
    sep = t.nodes.new('ShaderNodeSeparateXYZ')
    # En un mundo, 'Generated' del nodo Texture Coordinate es la dirección del rayo (de -1 a 1).
    d = coord.outputs['Generated']
    t.links.new(d, sep.inputs[0])

    def math(op, a, b=None, clamp=False):
        m = t.nodes.new('ShaderNodeMath')
        m.operation = op
        m.use_clamp = clamp
        for i, v in enumerate((a, b)):
            if v is None:
                continue
            if isinstance(v, (int, float)):
                m.inputs[i].default_value = v
            else:
                t.links.new(v, m.inputs[i])
        return m.outputs[0]

    z = sep.outputs[2]  # altura de la dirección (-1 abajo, 1 arriba)

    def ramp(fac, stops):
        r = t.nodes.new('ShaderNodeValToRGB')
        r.color_ramp.elements[0].position = stops[0][0]
        r.color_ramp.elements[0].color = stops[0][1]
        r.color_ramp.elements[1].position = stops[-1][0]
        r.color_ramp.elements[1].color = stops[-1][1]
        for pos, col in stops[1:-1]:
            e = r.color_ramp.elements.new(pos)
            e.color = col
        t.links.new(fac, r.inputs[0])
        return r.outputs[0]

    # 0 = abajo del todo, 0.5 = horizonte, 1 = cenit. Colores lineales (HDR): el horizonte brilla.
    fac = math('MULTIPLY', math('ADD', z, 1.0), 0.5)
    col = ramp(fac, [
        (0.00, (0.020, 0.012, 0.010, 1)),   # suelo oscuro
        (0.40, (0.060, 0.032, 0.020, 1)),   # suelo con rebote cálido de las velas
        (0.495, (0.55, 0.20, 0.05, 1)),     # resplandor naranja pegado al horizonte
        (0.54, (0.30, 0.10, 0.14, 1)),      # rosa de cempasúchil
        (0.68, (0.075, 0.045, 0.20, 1)),    # violeta
        (1.00, (0.012, 0.012, 0.075, 1)),   # índigo del cenit
    ])
    # Nubes de algodón teñidas de naranja cerca del horizonte.
    noise = t.nodes.new('ShaderNodeTexNoise')
    noise.inputs['Scale'].default_value = 3.0
    noise.inputs['Detail'].default_value = 5
    t.links.new(coord.outputs['Generated'], noise.inputs['Vector'])
    cloud = math('MULTIPLY', math('SUBTRACT', noise.outputs['Fac'], 0.45, clamp=True), 1.6)
    band = math('SUBTRACT', 1.0, math('MULTIPLY', math('ABSOLUTE', math('SUBTRACT', fac, 0.58)), 5.0), clamp=True)
    glow = t.nodes.new('ShaderNodeMix')
    glow.data_type = 'RGBA'
    glow.inputs[0].default_value = 0.0
    t.links.new(math('MULTIPLY', cloud, band, clamp=True), glow.inputs[0])
    t.links.new(col, glow.inputs[6])
    glow.inputs[7].default_value = (0.9, 0.34, 0.09, 1)
    t.links.new(glow.outputs[2], bg.inputs['Color'])
    bg.inputs['Strength'].default_value = 1.0
    sc.world = w

    bpy.context.scene.render.image_settings.file_format = 'HDR'
    bpy.context.scene.render.image_settings.color_mode = 'RGB'
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    sc.render.filepath = OUT
    bpy.ops.render.render(write_still=True)
    print('env:', os.path.getsize(OUT) // 1024, 'KB')


main()
