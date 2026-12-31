"""Parts for building vehicles, missiles and aircraft in Blender without its window.

Everything is given in the game's axes and in metres: x to the right, y up from the ground, the nose towards -z.
A finished model is one mesh with one small texture. Its paint, shade in the corners and worn edges are baked in,
so it costs the game one draw call.
"""
import math, os, random
import bpy, bmesh
from mathutils import Vector, Matrix

# name: (colour, roughness, metal, camouflage or not)
PAINTS = {
    'body': ((0.16, 0.18, 0.10), 0.78, 0.0, True),
    'dark': ((0.035, 0.037, 0.034), 0.7, 0.1, False),
    'frame': ((0.075, 0.08, 0.062), 0.75, 0.1, False),
    'rubber': ((0.028, 0.028, 0.03), 0.92, 0.0, False),
    'glass': ((0.012, 0.018, 0.022), 0.12, 0.0, False),
    'steel': ((0.2, 0.2, 0.19), 0.45, 0.6, False),
    'white': ((0.72, 0.72, 0.69), 0.5, 0.0, False),
    'grey': ((0.33, 0.35, 0.36), 0.6, 0.0, False),
    'red': ((0.42, 0.03, 0.02), 0.55, 0.0, False),
    'yellow': ((0.6, 0.38, 0.03), 0.6, 0.0, False),
    'lamp': ((0.75, 0.72, 0.6), 0.25, 0.0, False),
    'olive': ((0.13, 0.15, 0.075), 0.75, 0.0, False),
    'sand': ((0.47, 0.37, 0.22), 0.8, 0.0, False),
    'deck': ((0.11, 0.125, 0.13), 0.85, 0.0, False),
    'bronze': ((0.3, 0.19, 0.07), 0.45, 0.6, False),
    'wood': ((0.22, 0.13, 0.06), 0.85, 0.0, False),
}


SPIN = {}


def spinning(name, pivot, fn):
    """Parts that turn in the game. name: rotor_main... turns about the upright, rotor_tail... about the crossways axis, rotor_prop... about the lengthways one."""
    n = len(PARTS)
    fn()
    for ob in PARTS[n:]:
        ob.vertex_groups.new(name=name).add(range(len(ob.data.vertices)), 1.0, 'REPLACE')
    SPIN[name] = B(pivot)


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    PARTS.clear()
    SPIN.clear()
    MIRROR[0] = False


PARTS = []
MIRROR = [False]


def B(p):
    """Game axes to Blender's."""
    return Vector((p[0], -p[2], p[1]))


def mesh(name, verts, faces, mat, bevel=0.0, smooth=True, seg=1, angle=35):
    me = bpy.data.meshes.new(name)
    me.from_pydata([B(v) for v in verts], [], faces)
    bm = bmesh.new()
    bm.from_mesh(me)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    if bevel:
        edges = [e for e in bm.edges if len(e.link_faces) == 2 and e.calc_face_angle(0) > math.radians(angle)]
        bmesh.ops.bevel(bm, geom=edges, offset=bevel, segments=seg, profile=0.6, affect='EDGES', clamp_overlap=True)
    bm.to_mesh(me)
    bm.free()
    me['paint'] = mat
    for p in me.polygons:
        p.use_smooth = smooth
    ob = bpy.data.objects.new(name, me)
    bpy.context.collection.objects.link(ob)
    ob['paint'] = mat
    PARTS.append(ob)
    return ob


def turn(ob, axis, deg, at):
    """Turn a part about a point. axis: 'x', 'y' or 'z' in the game's axes."""
    a = {'x': Vector((1, 0, 0)), 'y': Vector((0, 0, 1)), 'z': Vector((0, -1, 0))}[axis]
    c = B(at)
    ob.data.transform(Matrix.Translation(c) @ Matrix.Rotation(math.radians(deg), 4, a) @ Matrix.Translation(-c))
    return ob


def group(fn, *ops):
    """Build parts with fn and turn them together. ops: (axis, degrees, point)."""
    n = len(PARTS)
    fn()
    for ob in PARTS[n:]:
        for o in ops:
            turn(ob, *o)
    return PARTS[n:]


def both(fn):
    """fn(side) for the left and the right."""
    for s in (-1, 1):
        fn(s)


def box(c, size, mat='body', bevel=0.03, top=None, shift=0.0):
    """c: middle of the bottom. size: width, height, length. top: width and length of the upper face. shift: its move along z."""
    w, h, l = (s / 2 for s in size)
    h *= 2
    tw, tl = (top[0] / 2, top[1] / 2) if top else (w, l)
    x, y, z = c
    v = [(x - w, y, z - l), (x + w, y, z - l), (x + w, y, z + l), (x - w, y, z + l),
         (x - tw, y + h, z - tl + shift), (x + tw, y + h, z - tl + shift), (x + tw, y + h, z + tl + shift), (x - tw, y + h, z + tl + shift)]
    f = [(0, 1, 2, 3), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)]
    return mesh('box', v, f, mat, min(bevel, min(size) * 0.3))


def prism(pts, x0, x1, mat='body', bevel=0.03, inset=None):
    """A side outline [(z, y), ...] made as wide as x0 to x1. inset: how far each point's sides lean in."""
    n = len(pts)
    ins = inset or [0] * n
    v = [(x0 + i, y, z) for (z, y), i in zip(pts, ins)] + [(x1 - i, y, z) for (z, y), i in zip(pts, ins)]
    f = [tuple(range(n)), tuple(range(2 * n - 1, n - 1, -1))] + [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)]
    return mesh('prism', v, f, mat, bevel)


def plan(pts, y0, y1, mat='body', bevel=0.03, top=None):
    """An outline from above [(x, z), ...] made as high as y0 to y1. top: the outline of the upper face."""
    n = len(pts)
    t = top or pts
    v = [(x, y0, z) for x, z in pts] + [(x, y1, z) for x, z in t]
    f = [tuple(range(n)), tuple(range(2 * n - 1, n - 1, -1))] + [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)]
    return mesh('plan', v, f, mat, bevel)


def lathe(a, b, prof, mat='body', seg=20, bevel=0.0):
    """Turned on a lathe about the line from a to b. prof: [(share of the way or metres if > 1 length, radius), ...] in metres along it."""
    a, b = Vector(a), Vector(b)
    d = (b - a).normalized()
    u = d.cross(Vector((0, 1, 0)))
    if u.length < 0.01:
        u = d.cross(Vector((1, 0, 0)))
    u.normalize()
    w = d.cross(u)
    v, f = [], []
    rings = []
    for s, r in prof:
        p = a + d * s
        if r < 1e-4:
            rings.append([len(v)])
            v.append(tuple(p))
        else:
            rings.append(list(range(len(v), len(v) + seg)))
            for k in range(seg):
                t = 2 * math.pi * k / seg
                v.append(tuple(p + (u * math.cos(t) + w * math.sin(t)) * r))
    for r0, r1 in zip(rings, rings[1:]):
        for k in range(seg):
            j = (k + 1) % seg
            if len(r0) == 1 and len(r1) == 1:
                continue
            if len(r0) == 1:
                f.append((r0[0], r1[k], r1[j]))
            elif len(r1) == 1:
                f.append((r0[k], r0[j], r1[0]))
            else:
                f.append((r0[k], r0[j], r1[j], r1[k]))
    for r in (rings[0], rings[-1]):
        if len(r) > 1:
            f.append(tuple(r))
    return mesh('lathe', v, f, mat, bevel)


def cyl(a, b, r, mat='body', seg=16, r2=None, bevel=0.0):
    n = (Vector(b) - Vector(a)).length
    return lathe(a, b, [(0, r), (n, r if r2 is None else r2)], mat, seg, bevel)


def rod(a, b, r=0.03, mat='dark', seg=6):
    return cyl(a, b, r, mat, seg)


def tube(a, b, r, mat='body', seg=20, wall=0.02, depth=0.35, inside='dark'):
    """An open launch tube."""
    n = (Vector(b) - Vector(a)).length
    lathe(a, b, [(0, r), (n, r), (n, r - wall), (n - depth, r - wall)], mat, seg)
    d = (Vector(b) - Vector(a)).normalized()
    e = Vector(b) - d * depth
    return cyl(e, e + d * 0.01, r - wall * 0.5, inside, seg)


def loft(sections, mat='body', bevel=0.0, cap=True):
    """sections: rings of the same number of points, each a list of (x, y, z)."""
    n = len(sections[0])
    v = [p for s in sections for p in s]
    f = []
    for i in range(len(sections) - 1):
        for k in range(n):
            j = (k + 1) % n
            f.append((i * n + k, i * n + j, (i + 1) * n + j, (i + 1) * n + k))
    if cap:
        f += [tuple(range(n)), tuple(range((len(sections) - 1) * n, len(sections) * n))]
    return mesh('loft', v, f, mat, bevel)


def oval(z, y, w, h, seg=20, x=0.0, power=2.0):
    """A ring for loft: w and h are the half width and half height."""
    out = []
    for k in range(seg):
        t = 2 * math.pi * k / seg
        c, s = math.cos(t), math.sin(t)
        e = 2 / power
        out.append((x + w * math.copysign(abs(c) ** e, c), y + h * math.copysign(abs(s) ** e, s), z))
    return out


def foil(root, tip, mat='body', thick=0.1):
    """A wing or fin. root and tip: (x, y, z of the leading edge, chord). Its thickness is a share of the chord."""
    (x0, y0, z0, c0), (x1, y1, z1, c1) = root, tip
    d = Vector((x1 - x0, y1 - y0, 0)).normalized()
    nx, ny = -d.y, d.x
    shape = [(0, 0), (0.12, 0.42), (0.35, 0.5), (0.7, 0.3), (1, 0.03), (1, -0.03), (0.7, -0.3), (0.35, -0.5), (0.12, -0.42)]
    rings = []
    for x, y, z, c in ((x0, y0, z0, c0), (x1, y1, z1, c1)):
        rings.append([(x + nx * t * thick * c, y + ny * t * thick * c, z + s * c) for s, t in shape])
    return loft(rings, mat)


def wheel(x, z, r=0.62, w=0.42, y=None, hub='body', seg=26, out=None):
    """A lorry wheel. x is its middle."""
    y = r if y is None else y
    s = out or (1 if x > 0 else -1)
    a, b = (x - s * w / 2, y, z), (x + s * w / 2, y, z)
    lathe(a, b, [(0, r * 0.62), (0.03, r * 0.93), (w * 0.2, r), (w * 0.8, r), (w - 0.03, r * 0.93), (w, r * 0.62), (w - 0.05, r * 0.6), (w - 0.09, 0.0)], 'rubber', seg)
    # Tread blocks
    n = 18
    for k in range(n):
        t = 2 * math.pi * (k + 0.5) / n
        c, sn = math.cos(t), math.sin(t)
        for side in (0.27, 0.73):
            px = x - s * w / 2 + s * w * side
            v = []
            for dx in (-0.2 * w, 0.2 * w):
                for q in (-0.07, 0.07):
                    for rr in (r - 0.01, r + 0.018):
                        tt = t + q * 0.8 + (0.05 if side > 0.5 else -0.05)
                        v.append((px + dx, y + rr * math.sin(tt), z + rr * math.cos(tt)))
            mesh('tread', v, [(0, 1, 3, 2), (4, 5, 7, 6), (1, 3, 7, 5), (0, 1, 5, 4), (2, 3, 7, 6)], 'rubber', smooth=False)
    lathe(a, b, [(w * 0.55, r * 0.58), (w * 0.74, r * 0.58), (w * 0.72, r * 0.5), (w * 0.6, r * 0.42), (w * 0.62, r * 0.3), (w * 0.95, r * 0.24), (w * 1.0, r * 0.14), (w * 1.0, 0)], hub, 18)


def tracks(x, w, pts, wheels, hub='body', sprocket=None, idler=None, returns=()):
    """A track on one side. pts: outline [(z, y), ...] of the belt. wheels: [(z, r), ...] standing on it."""
    n = len(pts)
    x0, x1 = x - w / 2, x + w / 2
    # Links along the outline
    P = [Vector((0, y, z)) for z, y in pts]
    L = sum((P[(i + 1) % n] - P[i]).length for i in range(n))
    step = 0.17
    d = 0.0
    k = int(L / step)
    for i in range(k):
        s = i * L / k
        for j in range(n):
            e = (P[(j + 1) % n] - P[j]).length
            if s <= e:
                break
            s -= e
        t = (P[(j + 1) % n] - P[j]).normalized()
        c = P[j] + t * s
        nrm = Vector((0, t.z, -t.y))
        h, q = 0.03, step * 0.42
        v = [(xx, *(c + t * a + nrm * b).yz) for xx in (x0, x1) for a in (-q, q) for b in (-h, h)]
        mesh('link', v, [(0, 1, 3, 2), (4, 5, 7, 6), (0, 1, 5, 4), (2, 3, 7, 6), (0, 2, 6, 4), (1, 3, 7, 5)], 'frame', smooth=False)
    o = 1 if x > 0 else -1
    yb = min(y for _, y in pts)
    for z, r in wheels:
        for dx in (-0.24 * w, 0.24 * w):
            lathe((x + dx - o * w * 0.17, yb + 0.05 + r, z), (x + dx + o * w * 0.17, yb + 0.05 + r, z), [(0, r * 0.8), (0, r), (w * 0.34, r), (w * 0.34, r * 0.82), (w * 0.27, r * 0.78), (w * 0.24, r * 0.35), (w * 0.4, r * 0.25), (w * 0.4, 0)], hub, 18)
    for spec, teeth in ((sprocket, True), (idler, False)):
        if spec:
            z, y, r = spec
            lathe((x - o * w * 0.35, y, z), (x + o * w * 0.35, y, z), [(0, r * 0.9), (0, r), (w * 0.7, r), (w * 0.7, r * 0.75), (w * 0.62, r * 0.7), (w * 0.62, r * 0.3), (w * 0.74, r * 0.25), (w * 0.74, 0)], hub, 11 if teeth else 18)
    for z, y in returns:
        cyl((x - o * w * 0.3, y, z), (x + o * w * 0.3, y, z), 0.12, 'frame', 10)


def lerp(a, b, t):
    return a + (b - a) * t


# ---------- finishing ----------

def _paint_material(name, camo):
    base, rough, metal, painted = PAINTS[name]
    m = bpy.data.materials.new('p_' + name)
    m.use_nodes = True
    t = m.node_tree
    N, L = t.nodes, t.links
    N.clear()
    out = N.new('ShaderNodeOutputMaterial')
    em = N.new('ShaderNodeEmission')
    L.new(em.outputs[0], out.inputs[0])
    geo = N.new('ShaderNodeNewGeometry')

    def noise(scale, detail=3.0, off=0.0):
        mp = N.new('ShaderNodeMapping')
        mp.inputs['Location'].default_value = (off, off * 0.7, off * 1.3)
        L.new(geo.outputs['Position'], mp.inputs[0])
        n = N.new('ShaderNodeTexNoise')
        n.inputs['Scale'].default_value = scale
        n.inputs['Detail'].default_value = detail
        L.new(mp.outputs[0], n.inputs['Vector'])
        return n.outputs[0]

    def mix(fac, a, b, mode='MIX'):
        x = N.new('ShaderNodeMix')
        x.data_type = 'RGBA'
        x.blend_type = mode
        for sock, v in ((0, fac), (6, a), (7, b)):
            if isinstance(v, bpy.types.NodeSocket):
                L.new(v, x.inputs[sock])
            else:
                x.inputs[sock].default_value = v if sock == 0 else (*v, 1) if len(v) == 3 else v
        return x.outputs[2]

    def ramp(v, a, b):
        r = N.new('ShaderNodeMapRange')
        r.inputs[1].default_value, r.inputs[2].default_value = a, b
        L.new(v, r.inputs[0])
        return r.outputs[0]

    col = base
    if painted and camo:
        col = camo['colors'][0]
        for i, c in enumerate(camo['colors'][1:]):
            edge = camo.get('edge', 0.012)
            at = camo.get('at', [0.53, 0.58, 0.6])[i]
            col = mix(ramp(noise(camo.get('scale', 0.55), camo.get('detail', 1.0), 7.3 + i * 11.1), at - edge, at + edge), col, c)
    # Uneven colour, dust low down, darker corners, worn edges
    col = mix(ramp(noise(2.2, 6, 3.1), 0.3, 0.7), col, mix(0.16, col, (0, 0, 0)))
    sep = N.new('ShaderNodeSeparateXYZ')
    L.new(geo.outputs['Position'], sep.inputs[0])
    dust = N.new('ShaderNodeMath')
    dust.operation = 'MULTIPLY'
    L.new(ramp(sep.outputs[2], camo.get('dust_to', 1.7), 0.0), dust.inputs[0])
    dust.inputs[1].default_value = camo.get('dust', 0.3) if name != 'glass' else 0
    col = mix(dust.outputs[0], col, camo.get('dust_color', (0.26, 0.21, 0.14)))
    if name not in ('glass', 'rubber', 'lamp'):
        point = N.new('ShaderNodeNewGeometry').outputs['Pointiness']
        worn = N.new('ShaderNodeMath')
        worn.operation = 'MULTIPLY'
        L.new(ramp(point, 0.53, 0.62), worn.inputs[0])
        worn.inputs[1].default_value = camo.get('wear', 0.22)
        col = mix(worn.outputs[0], col, (0.42, 0.41, 0.36))
    ao = N.new('ShaderNodeAmbientOcclusion')
    ao.samples = 8
    ao.inputs['Distance'].default_value = camo.get('ao', 0.9)
    shade = ramp(ao.outputs['AO'], -0.35, 1.0)
    g = N.new('ShaderNodeCombineColor')
    for i in range(3):
        L.new(shade, g.inputs[i])
    col = mix(1.0, col, g.outputs[0], 'MULTIPLY')
    if isinstance(col, bpy.types.NodeSocket):
        L.new(col, em.inputs[0])
    m['rough'], m['metal'] = rough, metal
    return m


def fill_gaps(im):
    """The space between the pieces of a texture takes the colours around it. Left black, it runs into every edge from far away."""
    import numpy as np
    n = im.size[0]
    px = np.empty(n * n * 4, np.float32)
    im.pixels.foreach_get(px)
    px = px.reshape(n, n, 4)
    has = (px[..., :3].sum(-1) > 0).astype(np.float32)[..., None]
    levels = [(px[..., :3] * has, has)]
    while levels[-1][0].shape[0] > 1:
        c, w = (a.reshape(a.shape[0] // 2, 2, a.shape[0] // 2, 2, -1).sum((1, 3)) for a in levels[-1])
        k = np.maximum(w, 1e-6)
        levels.append((c / k * (w > 0), (w > 0).astype(np.float32)))
    out = levels[-1][0]
    for c, w in levels[-2::-1]:
        out = c * w + out.repeat(2, 0).repeat(2, 1) * (1 - w)
    px[..., :3] = out
    im.pixels.foreach_set(px.ravel())


def finish(path, camo=None, tex=1024, center=True, length=None, samples=6, middle=False, feet=None):
    """Join, unwrap, bake and write the model. length: overall length it is fitted to. middle: put the origin at half height, as aircraft need. feet: the height of the lowest point instead."""
    camo = camo or {}
    mats = {}
    for ob in PARTS:
        n = ob['paint']
        if n not in mats:
            mats[n] = _paint_material(n, camo)
        ob.data.materials.clear()
        ob.data.materials.append(mats[n])
    bpy.ops.object.select_all(action='DESELECT')
    for ob in PARTS:
        ob.select_set(True)
    bpy.context.view_layer.objects.active = PARTS[0]
    bpy.ops.object.join()
    ob = bpy.context.view_layer.objects.active
    lo = [min(v.co[i] for v in ob.data.vertices) for i in range(3)]
    hi = [max(v.co[i] for v in ob.data.vertices) for i in range(3)]
    if center:
        ob.data.transform(Matrix.Translation((0, -(lo[1] + hi[1]) / 2, 0)))
    lift = -(lo[2] + hi[2]) / 2 if middle else feet - lo[2] if feet is not None else 0
    ob.data.transform(Matrix.Translation((0, 0, lift)))
    if length:
        ob.data.transform(Matrix.Scale(length / (hi[1] - lo[1]), 4))
    # Flat faces stay flat, round ones round
    bpy.ops.object.shade_smooth_by_angle(angle=math.radians(38))
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=math.radians(60), island_margin=0.0015, scale_to_bounds=False)
    bpy.ops.object.mode_set(mode='OBJECT')
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'
    sc.cycles.device = 'CPU'
    sc.cycles.samples = samples
    sc.render.bake.margin = 3
    img = bpy.data.images.new('skin', tex, tex)
    orm = bpy.data.images.new('orm', tex // 2, tex // 2)
    orm.colorspace_settings.name = 'Non-Color'

    def bake(target):
        for m in ob.data.materials:
            nt = m.node_tree
            n = nt.nodes.get('target') or nt.nodes.new('ShaderNodeTexImage')
            n.name = 'target'
            n.image = target
            nt.nodes.active = n
        bpy.ops.object.bake(type='EMIT')
    bake(img)
    for m in ob.data.materials:
        nt = m.node_tree
        em = next(n for n in nt.nodes if n.type == 'EMISSION')
        for l in list(em.inputs[0].links):
            nt.links.remove(l)
        em.inputs[0].default_value = (1, m['rough'], m['metal'], 1)
    sc.cycles.samples = 1
    bake(orm)
    skin = bpy.data.materials.new('skin')
    skin.use_nodes = True
    nt = skin.node_tree
    bsdf = next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED')
    a = nt.nodes.new('ShaderNodeTexImage')
    a.image = img
    nt.links.new(a.outputs[0], bsdf.inputs['Base Color'])
    b = nt.nodes.new('ShaderNodeTexImage')
    b.image = orm
    s = nt.nodes.new('ShaderNodeSeparateColor')
    nt.links.new(b.outputs[0], s.inputs[0])
    nt.links.new(s.outputs[1], bsdf.inputs['Roughness'])
    nt.links.new(s.outputs[2], bsdf.inputs['Metallic'])
    ob.data.materials.clear()
    ob.data.materials.append(skin)
    for p in ob.data.polygons:
        p.material_index = 0
    for im in (img, orm):
        fill_gaps(im)
        im.pack()
    ob.name = ob.data.name = os.path.basename(path).split('.')[0]
    tri = sum(len(p.vertices) - 2 for p in ob.data.polygons)
    # Rotors become parts of their own, each about its hub
    at = Vector((0, -(lo[1] + hi[1]) / 2 if center else 0, lift))
    for name, pivot in SPIN.items():
        bpy.ops.object.select_all(action='DESELECT')
        ob.select_set(True)
        bpy.context.view_layer.objects.active = ob
        g = ob.vertex_groups[name].index
        for v in ob.data.vertices:
            v.select = any(q.group == g for q in v.groups)
        for e in ob.data.edges:
            e.select = all(ob.data.vertices[i].select for i in e.vertices)
        for p in ob.data.polygons:
            p.select = all(ob.data.vertices[i].select for i in p.vertices)
        bpy.ops.object.mode_set(mode='EDIT')
        bpy.ops.mesh.separate(type='SELECTED')
        bpy.ops.object.mode_set(mode='OBJECT')
        part = next(o for o in bpy.context.selected_objects if o != ob)
        part.name = part.data.name = name
        # A propeller's blades stand evenly round its hub, so their mean is its middle, wherever the engine was moved to
        hub = pivot + at if pivot else sum((v.co for v in part.data.vertices), Vector()) / len(part.data.vertices)
        part.data.transform(Matrix.Translation(-hub))
        part.location = hub
    for o in bpy.context.scene.objects:
        o.vertex_groups.clear()
        o.select_set(True)
    bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', use_selection=True, export_image_format='JPEG', export_jpeg_quality=88, export_tangents=False)
    print(f'{os.path.basename(path)}: {tri} triangles, {os.path.getsize(path) / 1e6:.2f} MB, {hi[0] - lo[0]:.2f} wide, {hi[2] - lo[2]:.2f} high, {hi[1] - lo[1]:.2f} long')
