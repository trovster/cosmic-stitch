"""The logo: stuffed felt letters sewn to a cream backing, with Thimble's window for an O and a zigzag through Stitch.
blender -b --factory-startup --python-exit-code 1 -P scripts/logo.py -- <Grandstander 700 as a .ttf> [width] -> brand/logo.png
docs/artwork.md says how to make the .ttf from the npm package."""
import math
import sys
from pathlib import Path

import bpy
from mathutils import Matrix, Vector

ROOT = Path(__file__).resolve().parent.parent
args = sys.argv[sys.argv.index('--') + 1:]
WIDTH = int(args[1]) if len(args) > 1 else 1200
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
font = bpy.data.fonts.load(args[0])


def rgb(h):
    return [((c / 12.92) if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4) for c in (int(h[i:i + 2], 16) / 255 for i in (1, 3, 5))]


def felt(color, tile=0.55, kind='felt', bump=1.0):
    m = bpy.data.materials.new(kind + color)
    m.use_nodes = True
    n, l = m.node_tree.nodes, m.node_tree.links
    b = n['Principled BSDF']
    b.inputs['Roughness'].default_value = 1
    b.inputs['Sheen Weight'].default_value = 0.35
    b.inputs['Sheen Roughness'].default_value = 0.5
    b.inputs['Specular IOR Level'].default_value = 0.1
    at, scale = n.new('ShaderNodeTexCoord'), n.new('ShaderNodeMapping')
    scale.inputs['Scale'].default_value = (tile,) * 3
    l.new(at.outputs['Object'], scale.inputs['Vector'])

    def image(suffix):
        i = n.new('ShaderNodeTexImage')
        i.image = bpy.data.images.load(str(ROOT / f'public/assets/textures/{kind}{suffix}.webp'), check_existing=True)
        if suffix:
            i.image.colorspace_settings.name = 'Non-Color'
        i.projection, i.projection_blend = 'BOX', 0.3
        l.new(scale.outputs['Vector'], i.inputs['Vector'])
        return i
    mix = n.new('ShaderNodeMix'); mix.data_type, mix.blend_type = 'RGBA', 'MULTIPLY'
    mix.inputs[0].default_value = 1
    mix.inputs[6].default_value = (*rgb(color), 1)
    l.new(image('').outputs['Color'], mix.inputs[7]); l.new(mix.outputs[2], b.inputs['Base Color'])
    fuzz, rough = n.new('ShaderNodeTexNoise'), n.new('ShaderNodeBump')
    fuzz.inputs['Scale'].default_value, fuzz.inputs['Detail'].default_value = 38, 6
    rough.inputs['Strength'].default_value, rough.inputs['Distance'].default_value = 0.35 * bump, 0.03
    l.new(at.outputs['Object'], fuzz.inputs['Vector']); l.new(fuzz.outputs['Fac'], rough.inputs['Height']); l.new(rough.outputs['Normal'], b.inputs['Normal'])
    return m


def shiny(color, rough=0.25):
    m = bpy.data.materials.new('shiny' + color); m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value = (*rgb(color), 1); b.inputs['Roughness'].default_value = rough
    return m


def text(body, size, offset=0.0, depth=0.0, bevel=0.0, spin=0.0, at=(0, 0, 0), material=None, spacing=1.0):
    d = bpy.data.curves.new(body, 'FONT')
    d.body, d.font, d.size, d.align_x, d.space_character = body, font, size, 'CENTER', spacing
    d.offset, d.extrude, d.bevel_depth, d.bevel_resolution, d.resolution_u = offset, depth, bevel, 6, 24
    o = bpy.data.objects.new(body, d); scene.collection.objects.link(o)
    o.matrix_world = Matrix.Translation(at) @ Matrix.Rotation(spin, 4, 'Z')
    if material:
        d.materials.append(material)
    return o


thread = None
bpy.ops.mesh.primitive_uv_sphere_add(segments=48, ring_count=24, radius=1)
BALL = bpy.context.object.data
BALL.shade_smooth()
bpy.data.objects.remove(bpy.context.object)


def ball(at, scale, material, turn=0.0):
    o = bpy.data.objects.new('ball', BALL)
    o.location, o.scale, o.rotation_euler = at, scale, (0, 0, turn)
    scene.collection.objects.link(o)
    if not BALL.materials:
        BALL.materials.append(None)
    o.material_slots[0].link = 'OBJECT'; o.material_slots[0].material = material


def stitches(points, z, long, gap, thick, closed=True):
    """Running stitches along a line of points."""
    pts = points + ([points[0]] if closed else [])
    lengths = [(b - a).length for a, b in zip(pts, pts[1:])]
    total = sum(lengths); count = max(3, round(total / (long + gap)))
    for s in ((i + 0.5) * total / count for i in range(count)):
        for (a, b), k in zip(zip(pts, pts[1:]), lengths):
            if s <= k:
                break
            s -= k
        p, way = a.lerp(b, s / max(k, 1e-6)), (b - a)
        ball((p.x, p.y, z), (long / 2, thick, thick * 0.9), thread, math.atan2(way.y, way.x))


def outline(o):
    """The outside line of a letter, as points in the scene. The holes are left plain."""
    bpy.context.view_layer.update()
    mesh = o.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh()
    edges = {}
    for poly in mesh.polygons:
        for k in poly.edge_keys:
            edges[k] = edges.get(k, 0) + 1
    near = {}
    for a, b in (k for k, n in edges.items() if n == 1):
        near.setdefault(a, []).append(b); near.setdefault(b, []).append(a)
    loops, seen = [], set()
    for start in near:
        if start in seen:
            continue
        loop, at = [], start
        while at is not None and at not in seen:
            seen.add(at); loop.append(o.matrix_world @ mesh.vertices[at].co)
            at = next((v for v in near[at] if v not in seen), None)
        loops.append(loop)
    size = lambda loop: (max(p.x for p in loop) - min(p.x for p in loop)) * (max(p.y for p in loop) - min(p.y for p in loop))
    return max(loops, key=size)


PINK, CREAM, GOLD, TEAL, ORANGE, GREEN, NAVY = '#f0316f', '#fff0d2', '#ffb81c', '#2fa9bd', '#ff7d2e', '#6cc648', '#141c3c'
thread = felt('#fffaf0', 2, bump=0.4)
backing, ring, dark, white = felt('#fffaf0', 0.5, bump=0.6), felt(GOLD, 0.8), felt(NAVY, 0.8), felt('#ffffff', 2, bump=0.4)


def flat(points, z, depth, soft, material):
    d = bpy.data.curves.new('strip', 'CURVE'); d.dimensions, d.fill_mode = '2D', 'BOTH'
    s = d.splines.new('POLY'); s.points.add(len(points) - 1); s.use_cyclic_u = True
    for p, (x, y) in zip(s.points, points):
        p.co = (x, y, 0, 1)
    d.extrude, d.bevel_depth, d.bevel_resolution = depth, soft, 5
    d.materials.append(material)
    o = bpy.data.objects.new('strip', d); o.location.z = z; scene.collection.objects.link(o)


def letter(char, size, x, y, spin, color):
    at = Vector((x, y, 0))
    if char == 'M':  # its corners are too sharp to grow, so its backing is cut by hand
        w, h = width(char, size) / 2 + 0.17, size * 0.57 + 0.17
        flat([(at + Matrix.Rotation(spin, 3, 'Z') @ Vector((x, y, 0)))[:2] for x, y in ((-w, -0.2), (w, -0.2), (w * 0.97, h), (-w * 0.97, h))], -0.16, 0.05, 0.07, backing)
    else:
        text(char, size, 0.14, 0.05, 0.07, spin, at + Vector((0, 0, -0.16)), backing)
    text(char, size, -0.045, 0.07, 0.1, spin, at + Vector((0, 0, 0.12)), felt(color))
    line = text(char, size, -0.05, 0, 0, spin, at)
    points = outline(line); bpy.data.objects.remove(line)
    stitches(points, 0.3, 0.14, 0.1, 0.024)


def width(char, size):
    o = text(char, size); bpy.context.view_layer.update(); w = o.dimensions.x; bpy.data.objects.remove(o)
    return w


def row(name, size, y, colors, gap, bend):
    """Sets a word, middle at x = 0, along a gentle arch. An O is left out: that's the window. Returns where each letter went."""
    wide = [2.35 if c == 'O' else width(c, size) for c in name]
    x, out = -(sum(wide) + gap * (len(name) - 1)) / 2, []
    for i, (c, w) in enumerate(zip(name, wide)):
        at = x + w / 2; up = y - bend * at * at
        if c != 'O':
            letter(c, size, at, up, -2 * bend * at + (0.03 if i % 2 else -0.03), colors[i])
        out.append((at, up)); x += w + gap
    return out


def torus(r, thick, z, material, x=0.0, y=0.0):
    bpy.ops.mesh.primitive_torus_add(major_radius=r, minor_radius=thick, major_segments=96, minor_segments=28, location=(x, y, z))
    bpy.context.object.data.materials.append(material); bpy.ops.object.shade_smooth()


def disc(r, z, deep, material, x=0.0, y=0.0, sx=1.0, sy=1.0):
    ball((x, y, z), (r * sx, r * sy, deep), material)


top = row('COSMIC', 2.8, 0.98, [TEAL, None, GOLD, GREEN, ORANGE, TEAL], 0.34, 0.012)
row('STITCH', 3.8, -1.92, [PINK] * 6, 0.36, 0.006)

# Thimble's window is the O.
CX, CY = top[1][0], top[1][1] + 0.96
bpy.ops.mesh.primitive_cylinder_add(vertices=128, radius=1.3, depth=0.18, location=(CX, CY, -0.14))
o = bpy.context.object; o.data.materials.append(backing)
b = o.modifiers.new('soft', 'BEVEL'); b.width, b.segments = 0.08, 6; bpy.ops.object.shade_smooth()
disc(1.0, 0.0, 0.16, dark, CX, CY)
torus(0.93, 0.23, 0.13, ring, CX, CY)
for i in range(20):
    a = i / 20 * math.tau
    ball((CX + math.cos(a) * 0.93, CY + math.sin(a) * 0.93, 0.355), (0.11, 0.025, 0.023), thread, a)
for s in (-1, 1):
    disc(0.225, 0.16, 0.12, white, CX + s * 0.3, CY + 0.02, 0.86, 1.3)
    disc(0.105, 0.26, 0.05, shiny('#0a0f22'), CX + s * 0.27, CY - 0.02, 1, 1.25)
    disc(0.03, 0.305, 0.02, shiny('#ffffff'), CX + s * 0.27 + 0.04, CY + 0.05)


def wire(points, r, material):
    d = bpy.data.curves.new('wire', 'CURVE'); d.dimensions, d.bevel_depth, d.bevel_resolution, d.use_fill_caps = '3D', r, 8, True
    s = d.splines.new('POLY'); s.points.add(len(points) - 1)
    for p, at in zip(s.points, points):
        p.co = (*at, 1)
    d.materials.append(material); scene.collection.objects.link(bpy.data.objects.new('wire', d))


# The Cosmic Stitch, right through the name.
glow = bpy.data.materials.new('glow'); glow.use_nodes = True
b = glow.node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value = (*rgb('#c9f8ff'), 1); b.inputs['Emission Color'].default_value = (*rgb('#8feaff'), 1); b.inputs['Emission Strength'].default_value = 0.45; b.inputs['Roughness'].default_value = 0.5
N, END = 14, 5.42
zig = [(-END + 2 * END * i / (N - 1), -0.62 + (0.42 if i % 2 else -0.42), 0.42) for i in range(N)]
wire([(x, y, z - 0.03) for x, y, z in zig], 0.15, felt(NAVY, 0.8)); wire([(x, y, z + 0.08) for x, y, z in zig], 0.1, glow)
for at in zig:
    ball((at[0], at[1], at[2] - 0.03), (0.15,) * 3, dark); ball((at[0], at[1], at[2] + 0.08), (0.101,) * 3, glow)

# The rest of the name, on a strip of felt.
strip = [(-5.2, -2.2), (5.2, -2.2), (4.84, -2.67), (5.2, -3.14), (-5.2, -3.14), (-4.84, -2.67)]
flat(strip, 0.5, 0.03, 0.05, felt('#17556b'))
for y in (-2.3, -3.04):
    stitches([Vector((-4.8, y, 0)), Vector((4.8, y, 0))], 0.58, 0.15, 0.1, 0.022, False)
text('THE LITTLE LANDER STRIKES BACK', 0.63, 0.0, 0.02, 0.013, 0, (0, -2.88, 0.62), felt('#fff6e4', 2, bump=0.4), 1.04)

# One warm lamp, up and to the left, and a cool one to fill the shadows.
for kind, place, size, power, color in (('AREA', (-7, 9, 13), 5, 4300, '#ffe9c8'), ('AREA', (9, -3, 12), 9, 900, '#a9c4ff'), ('AREA', (0, -10, 7), 8, 380, '#ffc0d0')):
    light = bpy.data.lights.new('lamp', kind); light.size, light.energy, light.color = size, power, rgb(color)
    o = bpy.data.objects.new('lamp', light); o.location = place; scene.collection.objects.link(o)
    o.rotation_euler = (Vector((0, -0.4, 0)) - o.location).to_track_quat('-Z', 'Y').to_euler()
scene.world = bpy.data.worlds.new('room'); scene.world.use_nodes = True
scene.world.node_tree.nodes['Background'].inputs[0].default_value = (0.32, 0.34, 0.45, 1); scene.world.node_tree.nodes['Background'].inputs[1].default_value = 0.6
cam = bpy.data.cameras.new('camera'); cam.type, cam.ortho_scale = 'ORTHO', 11.3
o = bpy.data.objects.new('camera', cam); o.location = (0, 0.1, 20); scene.collection.objects.link(o); scene.camera = o

scene.render.engine = 'CYCLES'
prefs = bpy.context.preferences.addons['cycles'].preferences
prefs.compute_device_type = 'METAL'; prefs.get_devices()
for d in prefs.devices:
    d.use = d.type == 'METAL'
scene.cycles.device, scene.cycles.samples, scene.cycles.use_denoising = 'GPU', 128 if WIDTH > 800 else 24, True
scene.render.film_transparent = True
scene.view_settings.view_transform = 'Standard'
scene.render.resolution_x, scene.render.resolution_y = WIDTH, WIDTH * 3 // 5
scene.render.image_settings.file_format, scene.render.image_settings.color_mode = 'PNG', 'RGBA'
scene.render.filepath = str(ROOT / 'brand/logo.png')
bpy.ops.render.render(write_still=True)
