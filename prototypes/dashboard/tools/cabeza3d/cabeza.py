"""Cabeza dorada de Janus en 3D (la única figura aprobada por el Founder, 26-12-2026).

Reconstruye en volumen la imagen aprobada y la renderiza con Cycles girando 360 grados. La cara NO va en la imagen:
el visor sale apagado y lego/janus-activity dibuja encima los ojos y la boca, proyectados con la misma geometría.
Las medidas A, B, C, P, VIDRIO e INCLINA se repiten en janus-activity.js: si cambian aquí, cambian allí.

  python3 -m venv v && v/bin/pip install bpy
  v/bin/python cabeza.py --out carpeta [--px 512] [--samples 96] [--yaw 0,1,2 | todos]
"""
import argparse, math
import bpy, numpy as np
from mathutils import Vector

ap = argparse.ArgumentParser()
ap.add_argument('--out', required=True); ap.add_argument('--px', type=int, default=512)
ap.add_argument('--samples', type=int, default=96); ap.add_argument('--yaw', default='todos')
a = ap.parse_args()

A, B, C, P = 1.0, .93, .925, 2.3          # semiejes del casco (ancho, fondo, alto) y exponente: algo más lleno que un óvalo
VIDRIO, INCLINA = .968, 12                 # hundimiento del cristal y grados que la cámara mira desde arriba
VISOR = dict(w=.885, h=.60, z=-.035, n=2.9) # boca del visor vista de frente
TAU = math.tau

bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
root = bpy.data.objects.new('cabeza', None); sc.collection.objects.link(root)


def mat(name, **kw):
    m = bpy.data.materials.new(name); m.use_nodes = True
    p = next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
    for k, v in kw.items(): p.inputs[k.replace('_', ' ')].default_value = v
    return m

ORO = mat('oro', Base_Color=(.86, .55, .17, 1), Metallic=1, Roughness=.09)
ORO2 = mat('oro pulido', Base_Color=(.86, .57, .205, 1), Metallic=1, Roughness=.075)
NEGRO = mat('visor', Base_Color=(.0035, .0028, .0022, 1), Metallic=0, Roughness=.05, IOR=1.32)
JUNTA = mat('junta', Base_Color=(.012, .007, .003, 1), Metallic=.4, Roughness=.35)


def mesh(name, rings, m, closed=True, mats=None, cap=False):
    """Une anillos de puntos. mats: material de cada banda entre dos anillos."""
    n = len(rings[0]); vs = [p for r in rings for p in r]; fs, idx = [], []
    for i in range(len(rings) - 1):
        for j in range(n if closed else n - 1):
            k = (j + 1) % n; fs.append((i * n + j, i * n + k, (i + 1) * n + k, (i + 1) * n + j)); idx.append(mats[i] if mats else 0)
    me = bpy.data.meshes.new(name); me.from_pydata(vs, [], fs); me.validate()
    for x in (m if isinstance(m, list) else [m]): me.materials.append(x)
    for f, k in zip(me.polygons, idx): f.use_smooth = True; f.material_index = k
    import bmesh
    bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-6); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(me); bm.free()
    o = bpy.data.objects.new(name, me); sc.collection.objects.link(o); o.parent = root; return o


def casco(d, k=1.0):
    r = (abs(d.x / A) ** P + abs(d.y / B) ** P + abs(d.z / C) ** P) ** (-1 / P)
    return d * (r * k)


def frente(x, z, k=1.0):
    q = max(0, 1 - abs(x / (k * A)) ** P - abs(z / (k * C)) ** P)
    return Vector((x, -k * B * q ** (1 / P), z))


def smooth(t): t = min(1, max(0, t)); return t * t * (3 - 2 * t)

# ---- casco + visor, con todos los anillos siguiendo la boca del visor (el borde queda limpio a cualquier tamaño) ----
N = 512; borde = []
for j in range(N):
    t = TAU * j / N; c, s = math.cos(t), math.sin(t); n = VISOR['n']
    x = VISOR['w'] * math.copysign(abs(c) ** (2 / n), c); z = VISOR['h'] * math.copysign(abs(s) ** (2 / n), s)
    if z < 0: x *= 1 - .05 * (z / VISOR['h']) ** 2   # abajo se cierra un poco, como en la imagen
    borde.append(frente(x, VISOR['z'] + z).normalized())
# reparto uniforme de los puntos del borde
L = [0]
for j in range(N): L.append(L[-1] + (borde[(j + 1) % N] - borde[j]).length)
uni, j = [], 0
for i in range(N):
    q = L[-1] * i / N
    while L[j + 1] < q: j += 1
    uni.append(borde[j].lerp(borde[(j + 1) % N], (q - L[j]) / (L[j + 1] - L[j])).normalized())
borde = uni; centro = Vector((0, -1, VISOR['z'])).normalized(); nuca = Vector((0, 1, .02)).normalized()

def anillo(t, k):   # t<0: del borde al centro del visor; t>0: del borde a la nuca
    out = []
    for b in borde:
        q = centro if t < 0 else nuca; ang = b.angle(q); f = abs(t) / ang if t > 0 else abs(t)
        s = math.sin(ang); v = (b * math.sin((1 - f) * ang) + q * math.sin(f * ang)) / s
        out.append(casco(v.normalized(), k))
    return out

vid = [anillo(-1 + 1e-4, VIDRIO)] + [anillo(-1 + i / 40, VIDRIO) for i in range(1, 40)] + [anillo(-.004, VIDRIO)]
mesh('visor', vid, NEGRO)
# canto: baja al cristal, junta oscura, bisel fino y brillante, labio y casco
perfil = [(.0, VIDRIO - .03), (.001, VIDRIO - .004), (.006, .972), (.010, .984), (.015, .9955), (.021, 1.0035), (.029, 1.0075), (.038, 1.0075), (.048, 1.004), (.060, 1.0008), (.075, 1.0)]
rings = [anillo(max(t, 1e-5), k) for t, k in perfil]
def lejos(f):
    out = []
    for b in borde:
        ang = b.angle(nuca); t = .075 + (ang - .075) * f; s = math.sin(ang)
        out.append(casco(((b * math.sin(ang - t) + nuca * math.sin(t)) / s).normalized()))
    return out
rings += [lejos(i / 150) for i in range(1, 150)] + [lejos(1 - 1e-4)]
mesh('casco', rings, [ORO, JUNTA], mats=[1, 1] + [0] * (len(rings) - 3))


def torno(name, pts, m, eje, pos, n=160, sub=10):
    """Pieza torneada: pts = (avance, radio), suavizados con una curva que pasa por ellos."""
    q = []
    for i in range(len(pts) - 1):
        p0, p1, p2, p3 = pts[max(i - 1, 0)], pts[i], pts[i + 1], pts[min(i + 2, len(pts) - 1)]
        for s in range(sub):
            t = s / sub; q.append(tuple(.5 * (2 * p1[k] + (p2[k] - p0[k]) * t + (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * t * t + (3 * p1[k] - p0[k] - 3 * p2[k] + p3[k]) * t ** 3) for k in (0, 1)))
    q.append(pts[-1]); rs = []
    for h, r in q:
        r = max(r, 1e-5); ring = []
        for j in range(n):
            u, v = r * math.cos(TAU * j / n), r * math.sin(TAU * j / n)
            ring.append(Vector(pos) + (Vector((h, u, v)) if eje == 'x' else Vector((-h, u, v)) if eje == '-x' else Vector((u, v, h))))
        rs.append(ring)
    return mesh(name, rs, m)

for eje in ('x', '-x'):
    pos = (0, .02, -.03)
    torno('base oreja', [(.70, .455), (.86, .458), (.94, .455), (.965, .435), (.965, .40), (.94, .375), (.86, .37)], ORO, eje, pos)
    torno('junta oreja', [(.88, .41), (.94, .385), (.96, .37), (.97, .35)], JUNTA, eje, pos)
    torno('aro oreja', [(.88, .34), (.93, .372), (.985, .392), (1.05, .396), (1.11, .384), (1.155, .355), (1.172, .322), (1.165, .297), (1.142, .285), (1.10, .281)], ORO2, eje, pos)
    torno('tapa oreja', [(1.115, .284), (1.108, .25), (1.095, .16), (1.09, .08), (1.088, 0)], NEGRO, eje, pos)

torno('pie antena', [(.86, .15), (.893, .15), (.912, .142), (.925, .115), (.938, .085), (.96, .066), (1.0, .058)], ORO2, 'z', (0, 0, 0))
torno('varilla', [(.98, .056), (1.1, .054), (1.2, .054), (1.30, .056)], ORO2, 'z', (0, 0, 0))
torno('cuello bola', [(1.262, .056), (1.275, .078), (1.295, .092), (1.32, .096), (1.35, .09)], ORO2, 'z', (0, 0, 0))
R = .178; torno('bola', [(1.475 - R * math.cos(math.pi * i / 24), R * math.sin(math.pi * i / 24)) for i in range(25)], ORO2, 'z', (0, 0, 0), sub=4)

# ---- luz: simétrica, así el giro a un lado es el espejo del otro ----
w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True
bg = next(n for n in w.node_tree.nodes if n.type == 'BACKGROUND'); bg.inputs[0].default_value = (.030, .016, .007, 1); bg.inputs[1].default_value = 1

p = math.radians(INCLINA)

def estudio(W=1024, H=512):
    """La sala de luz, descrita por lo que se ve en el casco de la imagen aprobada: (nx, ny) es el punto del casco,
    de -1 a 1 en la pantalla, y se calcula qué dirección refleja. Brillo ancho en la frente, arco oscuro en la coronilla,
    barrido oscuro a los lados con su filo de luz, resplandor en las mejillas y huecos oscuros abajo."""
    u, v = np.meshgrid((np.arange(W) + .5) / W, (np.arange(H) + .5) / H)
    el, az = (v - .5) * math.pi, (u - .5) * TAU                               # Blender: el centro del mapa es +X, y la fila 0 es la de abajo
    r = np.stack([np.cos(az) * np.cos(el), -np.sin(az) * np.cos(el), np.sin(el)], -1)
    n = r - np.array([0, math.cos(p), -math.sin(p)]); n /= np.linalg.norm(n, axis=-1, keepdims=True) + 1e-9
    x = np.abs(n[..., 0]); y = n[..., 1] * math.sin(p) + n[..., 2] * math.cos(p); q = np.hypot(x, y)
    st = lambda lo, hi, t: (lambda k: k * k * (3 - 2 * k))(np.clip((t - lo) / (hi - lo), 0, 1))
    banda = lambda t, c, w, f: st(c - w - f, c - w, t) * (1 - st(c + w, c + w + f, t))
    g = lambda cx, cy, sx, sy: np.exp(-((x - cx) / sx) ** 2 - ((y - cy) / sy) ** 2)
    L = .15 + .22 * st(-.75, .55, y) + .10 * st(.55, .95, x)                                            # tono medio del oro
    frente_ = (1 - st(.42, .74, x + .25 * (y - .5))) * banda(y - .10 * x, .47, .15, .20)
    L += 1.25 * frente_ * (.35 + .65 * st(.28, .60, y))
    L += .62 * g(.52, -.50, .24, .20) + .20 * g(0, -.72, .5, .14)             # mejillas y barbilla
    L *= 1 - .96 * banda(q, .885, .045, .045) * st(.30, .55, y)               # arco de la coronilla
    L *= 1 - .93 * banda(x - .34 * (y - .35), .735, .055, .07) * st(-.02, .18, y) * (1 - st(.62, .80, y))   # barrido de los lados
    L *= 1 - .90 * banda(x - .55 * (y + .86), .36, .11, .05) * (1 - st(-.80, -.72, y))                       # huecos de abajo
    L *= 1 - .80 * banda(q, .90, .05, .05) * (1 - st(-.35, -.1, y))
    L += 1.05 * banda(q, .962, .012, .022) * st(-.55, .1, y)                  # filo de luz en el contorno
    k = st(.45, 1.6, L)[..., None]; col = np.array([1.0, .90, .70]) * (1 - k) + np.array([1.0, .97, .88]) * k
    out = np.ones((H, W, 4), 'f4'); out[..., :3] = np.maximum(L, .012)[..., None] * col
    im = bpy.data.images.new('estudio', W, H, float_buffer=True); im.colorspace_settings.name = 'Linear Rec.709'; im.pixels.foreach_set(out.ravel()); im.update(); return im

env = w.node_tree.nodes.new('ShaderNodeTexEnvironment'); env.image = estudio(); env.interpolation = 'Cubic'
w.node_tree.links.new(env.outputs[0], bg.inputs[0])

# ---- cámara sin perspectiva: así la cara se proyecta con dos líneas de cuentas ----
cam = bpy.data.cameras.new('c'); cam.type = 'ORTHO'; cam.ortho_scale = 2.72; co = bpy.data.objects.new('c', cam); sc.collection.objects.link(co); sc.camera = co
p = math.radians(INCLINA); mira = Vector((0, 0, .335)); co.location = mira + Vector((0, -10 * math.cos(p), 10 * math.sin(p)))
co.rotation_euler = (math.pi / 2 - p, 0, 0)

r = sc.render; r.engine = 'CYCLES'; r.resolution_x = r.resolution_y = a.px; r.film_transparent = True
sc.cycles.samples = a.samples; sc.cycles.use_denoising = True; sc.cycles.max_bounces = 8; sc.cycles.sample_clamp_indirect = 6
sc.view_settings.view_transform = 'Standard'; r.image_settings.file_format = 'PNG'; r.image_settings.color_mode = 'RGBA'; r.use_persistent_data = True
ANG = list(range(0, 31)) + list(range(33, 181, 3))
for g in (ANG if a.yaw == 'todos' else [float(v) for v in a.yaw.split(',')]):
    root.rotation_euler = (0, 0, math.radians(g)); r.filepath = f'{a.out}/g{int(g):03d}.png'; bpy.ops.render.render(write_still=True)
