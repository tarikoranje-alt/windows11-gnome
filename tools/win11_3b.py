"""Windows 11 tarzı duvar kağıdı: ipek kurdele kıvrımlarından çiçek (kendi 3B modelimiz, Microsoft'un resmi değil).

    blender -b --factory-startup -P tools/win11_3b.py -- ÇIKIŞ.png koyu|acik GENİŞLİK YÜKSEKLİK ÖRNEK
"""
import math, random, sys
import bpy
from mathutils import Matrix, Vector
cik, tema, W, H, N = sys.argv[sys.argv.index('--') + 1:]
koyu = tema == 'koyu'
bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
rng = random.Random(4)


def karis(a, b, t):
    return [x + (y - x) * t for x, y in zip(a, b)]


def lin(h):
    v = [int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    return [c / 12.92 if c < .04045 else ((c + .055) / 1.055) ** 2.4 for c in v]


DERIN, ORTA, PARLAK = (lin('#000f5c'), lin('#0046d8'), lin('#2f9bff')) if koyu else (lin('#0024a0'), lin('#0a5ce6'), lin('#4aabff'))


def yaprak(aci, yuk, L, Hh, G, don, kup, ton):
    """merkezden çıkıp geri kıvrılan kurdele ilmeği"""
    ns, nv = 120, 28
    vs, fs, renk = [], [], []
    for i in range(ns + 1):
        s = i / ns
        x = L * math.sin(math.pi * s) ** .85 if 0 < s < 1 else 0
        h = -Hh * math.sin(2 * math.pi * s) * math.sin(math.pi * s) ** .5 if 0 < s < 1 else 0
        w = G * (.22 + .78 * math.sin(math.pi * min(max(s, 0), 1)) ** .75)
        for j in range(nv + 1):
            v = j / nv * 2 - 1
            # uç yuvarlak: kenarlar geride kalır
            xx = x * (1 - .20 * abs(v) ** 2.6)
            y = v * w
            hh = h + kup * (v * v - .3) * (x / L) * .5 + .05 * math.sin(3 * v + 5 * s + aci) * x
            a = don * xx / L
            p = Vector((xx * math.cos(a) - y * math.sin(a), xx * math.sin(a) + y * math.cos(a), hh))
            p = Matrix.Rotation(-yuk, 3, 'Y') @ p
            p = Matrix.Rotation(aci, 3, 'Z') @ p
            vs.append(p)
            t = (x / L) ** 1.5 * .8 + .2 * (v * .5 + .5) + ton
            t = min(max(t, 0), 1)
            renk.append(karis(DERIN, ORTA, t * 2) if t < .5 else karis(ORTA, PARLAK, t * 2 - 1))
    for i in range(ns):
        for j in range(nv):
            a = i * (nv + 1) + j
            fs.append((a, a + 1, a + nv + 2, a + nv + 1))
    m = bpy.data.meshes.new('y')
    m.from_pydata(vs, [], fs)
    at = m.color_attributes.new('renk', 'FLOAT_COLOR', 'POINT')
    for k, c in enumerate(renk):
        at.data[k].color = (*c, 1)
    m.shade_smooth()
    o = bpy.data.objects.new('y', m)
    sc.collection.objects.link(o)
    o.data.materials.append(ipek)
    k = o.modifiers.new('k', 'SOLIDIFY'); k.thickness = .018; k.offset = 0
    b = o.modifiers.new('b', 'SUBSURF'); b.levels = b.render_levels = 1


ipek = bpy.data.materials.new('ipek')
ipek.use_nodes = True
nt = ipek.node_tree
p = next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED')
at = nt.nodes.new('ShaderNodeVertexColor'); at.layer_name = 'renk'
nt.links.new(at.outputs['Color'], p.inputs['Base Color'])
for ad, v in (('Roughness', .5), ('Specular IOR Level', .28), ('Sheen Weight', .0), ('Coat Weight', .10), ('Coat Roughness', .35)):
    if ad in p.inputs:
        p.inputs[ad].default_value = v
if 'Sheen Tint' in p.inputs:
    p.inputs['Sheen Tint'].default_value = (.45, .75, 1, 1)

# dıştan içe halkalar; her yaprak iç içe geçmiş birkaç ilmek
HALKA = ((7, 4, 2.9, .62, 1.12, 0, -.10), (6, 24, 2.35, .56, .92, .5, 0), (5, 47, 1.72, .44, .68, .15, .07), (4, 68, 1.12, .31, .46, .7, .14))
for adet, yuk, L, Hh, G, kay, ton in HALKA:
    for i in range(adet):
        j = lambda g: rng.uniform(-g, g)
        a, y, l, hh, gg, d, c, tt = 2 * math.pi * i / adet + kay + j(.10), math.radians(yuk + j(5)), L * (1 + j(.09)), Hh * (1 + j(.2)), G * (1 + j(.1)), .55 + j(.12), .34 + j(.1), ton + j(.05)
        for k in range(3):
            yaprak(a + .035 * k, y, l * (1 - .075 * k), hh * (1 - .30 * k), gg * (1 - .02 * k), d, c, tt - .13 * k)

# ışıklar
def isik(yer, guc, boy, renk):
    d = bpy.data.lights.new('i', 'AREA'); d.energy = guc; d.size = boy; d.color = renk
    o = bpy.data.objects.new('i', d); o.location = yer
    o.rotation_euler = (-Vector(yer)).to_track_quat('-Z', 'Y').to_euler(); sc.collection.objects.link(o)
g = 1.12 if koyu else 1.0
isik((-6, -2, 6.5), 760 * g, 2.6, (.80, .93, 1))
isik((7, 2, 3), 330 * g, 3, (.25, .70, 1))
isik((0, 8, 3), 420 * g, 4, (.30, .68, 1))
dn = bpy.data.worlds.new('d'); sc.world = dn; dn.use_nodes = True
bgn = next(n for n in dn.node_tree.nodes if n.type == 'BACKGROUND')
bgn.inputs[0].default_value = (*(lin('#0a2a6e') if koyu else lin('#cfe2f7')), 1)
bgn.inputs[1].default_value = .22 if koyu else .6

cam = bpy.data.cameras.new('c'); cam.lens = 60; cam.shift_y = -.02
co = bpy.data.objects.new('c', cam); sc.collection.objects.link(co); sc.camera = co
co.location = (0, -8.8, 6.6)
co.rotation_euler = (Vector((0, .1, .55)) - co.location).to_track_quat('-Z', 'Y').to_euler()

r = sc.render
r.engine = 'CYCLES'; sc.cycles.samples = int(N); sc.cycles.use_denoising = False; sc.cycles.seed = 3
sc.cycles.max_bounces = 5; sc.cycles.use_adaptive_sampling = True
r.resolution_x, r.resolution_y = int(W), int(H); r.film_transparent = True
r.threads_mode = 'FIXED'; r.threads = 6
sc.view_settings.view_transform = 'Standard'
r.image_settings.file_format = 'PNG'; r.image_settings.color_mode = 'RGBA'; r.filepath = cik
bpy.ops.render.render(write_still=True)
