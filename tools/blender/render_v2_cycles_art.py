"""
Blender 4.5 Cycles Studio Renderer for v2.0 Assets:
  1. Renders crisp transparent-background studio PNG icons (160x160) for the 12 Heritage/Eid
     & Autumn recipes straight from our sculpted 3D meshes in pastries_pack.glb with rich
     sRGB->Linear golden bakery materials and AgX Punchy sunlit studio lighting!
  2. Renders the 5th Architectural Postcard: "Grand Conservatory Flagship"
     (public/assets/postcards/grand_conservatory.jpg) — wrought-brass glasshouse conservatory
     filled with sunlit Carrara marble pillars, potted olive trees, and golden artisan pastries!
"""
import os
import math
import bpy
import bmesh
from mathutils import Vector, Euler

ROOT = r"E:\Crust and Crumb"
PASTRY_DIR = os.path.join(ROOT, "public", "assets", "icons", "pastries")
POSTCARDS_DIR = os.path.join(ROOT, "public", "assets", "postcards")
MODELS_DIR = os.path.join(ROOT, "public", "assets", "models")
os.makedirs(PASTRY_DIR, exist_ok=True)
os.makedirs(POSTCARDS_DIR, exist_ok=True)


def clear_scene():
    for o in list(bpy.data.objects):
        bpy.data.objects.remove(o, do_unlink=True)
    for m in list(bpy.data.meshes):
        bpy.data.meshes.remove(m, do_unlink=True)
    for mat in list(bpy.data.materials):
        bpy.data.materials.remove(mat, do_unlink=True)
    for l in list(bpy.data.lights):
        bpy.data.lights.remove(l, do_unlink=True)
    for c in list(bpy.data.cameras):
        bpy.data.cameras.remove(c, do_unlink=True)


def setup_cycles(samples=24, transparent=True):
    scene = bpy.context.scene
    scene.render.engine = 'CYCLES'
    scene.cycles.samples = samples
    scene.cycles.use_denoising = True
    try:
        prefs = bpy.context.preferences.addons['cycles'].preferences
        prefs.compute_device_type = 'CUDA'
        prefs.get_devices()
        gpu = False
        for d in prefs.devices:
            if d.type in ('CUDA', 'OPTIX'):
                d.use = True
                gpu = True
            else:
                d.use = False
        scene.cycles.device = 'GPU' if gpu else 'CPU'
    except Exception:
        scene.cycles.device = 'CPU'

    scene.render.film_transparent = transparent
    scene.view_settings.view_transform = 'AgX'
    try:
        scene.view_settings.look = 'AgX - Punchy'
    except Exception:
        pass
    scene.view_settings.exposure = 0.25


def srgb_to_lin(c):
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4


def render_12_heritage_icons():
    clear_scene()
    setup_cycles(samples=20, transparent=True)
    bpy.ops.import_scene.gltf(filepath=os.path.join(MODELS_DIR, "pastries_pack.glb"))

    # Warm sunlit studio lighting
    world = bpy.data.worlds.new("IconWorld")
    bpy.context.scene.world = world
    world.use_nodes = True
    bg = next(n for n in world.node_tree.nodes if n.type == 'BACKGROUND')
    bg.inputs['Color'].default_value = (1.0, 0.94, 0.84, 1.0)
    bg.inputs['Strength'].default_value = 0.95

    key = bpy.data.lights.new("KeySun", type='AREA')
    key.energy = 38.0
    key.color = (1.0, 0.92, 0.78)
    key.size = 1.2
    key_o = bpy.data.objects.new("KeySun", key)
    bpy.context.collection.objects.link(key_o)
    key_o.location = Vector((-1.1, -1.2, 1.8))
    key_o.rotation_euler = (Vector((0, 0, 0.06)) - key_o.location).to_track_quat('-Z', 'Y').to_euler()

    rim = bpy.data.lights.new("RimLight", type='AREA')
    rim.energy = 24.0
    rim.color = (1.0, 0.88, 0.68)
    rim.size = 1.0
    rim_o = bpy.data.objects.new("RimLight", rim)
    bpy.context.collection.objects.link(rim_o)
    rim_o.location = Vector((1.2, 1.0, 1.1))
    rim_o.rotation_euler = (Vector((0, 0, 0.06)) - rim_o.location).to_track_quat('-Z', 'Y').to_euler()

    cam_d = bpy.data.cameras.new("IconCam")
    cam_d.lens = 68.0
    cam_o = bpy.data.objects.new("IconCam", cam_d)
    bpy.context.collection.objects.link(cam_o)
    cam_o.location = Vector((0.36, -0.52, 0.44))
    cam_o.rotation_euler = (Vector((0, 0, 0.065)) - cam_o.location).to_track_quat('-Z', 'Y').to_euler()
    bpy.context.scene.camera = cam_o

    bpy.context.scene.render.resolution_x = 192
    bpy.context.scene.render.resolution_y = 192
    bpy.context.scene.render.image_settings.file_format = 'PNG'
    bpy.context.scene.render.image_settings.color_mode = 'RGBA'

    target_ids = [
        "pistachio_kunafa_cheesecake", "saffron_basbousa", "honey_almond_briouat", "spiced_date_kleicha",
        "golden_honey_luqaimat", "cream_cardamom_qatayef", "rolled_walnut_baklava", "orange_blossom_ghraybeh",
        "spiced_tamarind_fig_tart", "royal_maamoul_tower", "spiced_pumpkin_brioche", "roasted_chestnut_mont_blanc",
    ]

    # Convert imported material colors to richer appetizing culinary tones and hide all meshes first
    for mat in bpy.data.materials:
        if mat.use_nodes:
            bsdf = next((n for n in mat.node_tree.nodes if n.type == 'BSDF_PRINCIPLED'), None)
            if bsdf:
                r, g, b, a = bsdf.inputs['Base Color'].default_value
                bsdf.inputs['Base Color'].default_value = (srgb_to_lin(r), srgb_to_lin(g), srgb_to_lin(b), a)

    pastry_objs = {}
    for o in bpy.data.objects:
        if o.type == 'MESH' and o.name.startswith('pastry_'):
            o.hide_render = True
            pastry_objs[o.name.replace('pastry_', '')] = o

    for pid in target_ids:
        obj = pastry_objs.get(pid)
        if not obj:
            continue
        obj.hide_render = False
        out_path = os.path.join(PASTRY_DIR, f"{pid}.png")
        bpy.context.scene.render.filepath = out_path
        bpy.ops.render.render(write_still=True)
        obj.hide_render = True
    print(f"[Cycles Icons] Rendered {len(target_ids)} Heritage/Eid studio icons!")


def render_grand_conservatory_postcard():
    clear_scene()
    setup_cycles(samples=28, transparent=False)

    def mk_mat(name, col, rough=0.45, metal=0.0, emit=0.0, alpha=1.0):
        m = bpy.data.materials.new(name)
        m.use_nodes = True
        bsdf = next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
        bsdf.inputs['Base Color'].default_value = (*col, 1.0)
        bsdf.inputs['Roughness'].default_value = rough
        bsdf.inputs['Metallic'].default_value = metal
        if emit > 0:
            bsdf.inputs['Emission Color'].default_value = (*col, 1.0)
            bsdf.inputs['Emission Strength'].default_value = emit
        if alpha < 1.0:
            bsdf.inputs['Alpha'].default_value = alpha
        return m

    m_marble = mk_mat("PC_Marble", (0.95, 0.91, 0.84), 0.25)
    m_brass = mk_mat("PC_Brass", (0.85, 0.64, 0.24), 0.28, 0.88)
    m_floor = mk_mat("PC_Floor", (0.24, 0.34, 0.29), 0.35)
    m_leaf = mk_mat("PC_Leaf", (0.18, 0.42, 0.16), 0.65)
    m_gold_bread = mk_mat("PC_Pastry", (0.68, 0.32, 0.08), 0.32)
    m_pistachio = mk_mat("PC_Pist", (0.28, 0.56, 0.14), 0.35)
    m_glow = mk_mat("PC_Glow", (1.0, 0.85, 0.52), 0.2, emit=6.0)
    m_urn = mk_mat("PC_Urn", (0.76, 0.38, 0.20), 0.72)

    def add_mesh(name, kind, loc, scale=(1, 1, 1), rot=(0, 0, 0), mat=None):
        if kind == 'cube':
            bpy.ops.mesh.primitive_cube_add(location=loc, rotation=rot)
        elif kind == 'cyl':
            bpy.ops.mesh.primitive_cylinder_add(vertices=24, location=loc, rotation=rot)
        elif kind == 'torus':
            bpy.ops.mesh.primitive_torus_add(major_radius=1.0, minor_radius=0.045, location=loc, rotation=rot)
        elif kind == 'sphere':
            bpy.ops.mesh.primitive_uv_sphere_add(segments=20, ring_count=12, location=loc)
        o = bpy.context.active_object
        o.name = name
        o.scale = scale
        if mat:
            o.data.materials.append(mat)
        for p in o.data.polygons:
            p.use_smooth = True
        return o

    # Sunlit conservatory marble & emerald floor + Carrara colonnade
    add_mesh("Floor", 'cube', (0, 0, -0.05), (4.5, 4.5, 0.05), mat=m_marble)
    for ix in range(-3, 4):
        for iy in range(-3, 4):
            if (ix + iy) % 2 == 0:
                add_mesh(f"Tile_{ix}_{iy}", 'cube', (ix * 0.6, iy * 0.6, 0.005), (0.28, 0.28, 0.01), mat=m_floor)

    # Ornate wrought-brass conservatory skylight arches
    for ay in (-1.4, -0.2, 1.0, 2.2):
        add_mesh(f"Arch_{ay}", 'torus', (0, ay, 1.9), (2.4, 2.4, 2.4), (math.pi / 2, 0, 0), mat=m_brass)

    # Carrara marble columns with brass capitals
    for cx in (-2.2, 2.2):
        for cy in (-1.4, 0.2, 1.8):
            add_mesh(f"Col_{cx}_{cy}", 'cyl', (cx, cy, 1.15), (0.14, 0.14, 1.15), mat=m_marble)
            add_mesh(f"Cap_{cx}_{cy}", 'cube', (cx, cy, 2.32), (0.20, 0.20, 0.08), mat=m_brass)

    # Centerpiece marble & brass tiered bakery table with sunlit golden pastries!
    add_mesh("HeroTable", 'cyl', (0, 0.2, 0.42), (0.95, 0.95, 0.42), mat=m_marble)
    add_mesh("HeroRim", 'torus', (0, 0.2, 0.84), (0.96, 0.96, 0.4), mat=m_brass)
    add_mesh("TierStand", 'cyl', (0, 0.2, 1.05), (0.46, 0.46, 0.04), mat=m_brass)
    add_mesh("TierStem", 'cyl', (0, 0.2, 0.94), (0.06, 0.06, 0.12), mat=m_brass)
    # Hero Brioche Crown & Pistachio Tarts
    add_mesh("CrownCenter", 'torus', (0, 0.2, 1.16), (0.24, 0.24, 1.2), mat=m_gold_bread)
    for k in range(6):
        th = k * (math.pi / 3.0)
        add_mesh(f"Tart_{k}", 'cyl', (math.cos(th) * 0.62, 0.2 + math.sin(th) * 0.62, 0.89), (0.14, 0.14, 0.05), mat=m_gold_bread)
        add_mesh(f"TartFill_{k}", 'cyl', (math.cos(th) * 0.62, 0.2 + math.sin(th) * 0.62, 0.94), (0.11, 0.11, 0.02), mat=m_pistachio)

    # Potted citrus/olive trees flanking conservatory
    for tx, ty in ((-1.65, 1.2), (1.65, 1.2), (-1.75, -0.6), (1.75, -0.6)):
        add_mesh(f"Urn_{tx}_{ty}", 'cyl', (tx, ty, 0.24), (0.20, 0.20, 0.24), mat=m_urn)
        add_mesh(f"Tree_{tx}_{ty}", 'sphere', (tx, ty, 0.95), (0.42, 0.42, 0.48), mat=m_leaf)

    # Hanging golden brass chandelier globes
    for lx in (-0.85, 0.0, 0.85):
        add_mesh(f"Globe_{lx}", 'sphere', (lx, 0.2, 2.35), (0.14, 0.14, 0.14), mat=m_glow)

    # Radiant morning sky dome + golden diagonal sun
    world = bpy.data.worlds.new("ConservatoryWorld")
    bpy.context.scene.world = world
    world.use_nodes = True
    bg = next(n for n in world.node_tree.nodes if n.type == 'BACKGROUND')
    bg.inputs['Color'].default_value = (1.0, 0.91, 0.74, 1.0)
    bg.inputs['Strength'].default_value = 1.15

    sun = bpy.data.lights.new("Sun", type='SUN')
    sun.energy = 5.0
    sun.color = (1.0, 0.90, 0.70)
    sun_o = bpy.data.objects.new("Sun", sun)
    bpy.context.collection.objects.link(sun_o)
    sun_o.rotation_euler = Euler((math.radians(46), math.radians(-18), math.radians(-42)))

    cam_d = bpy.data.cameras.new("PCCam")
    cam_d.lens = 32.0
    cam_o = bpy.data.objects.new("PCCam", cam_d)
    bpy.context.collection.objects.link(cam_o)
    cam_o.location = Vector((0.0, -3.55, 1.55))
    cam_o.rotation_euler = (Vector((0, 0.35, 1.05)) - cam_o.location).to_track_quat('-Z', 'Y').to_euler()
    bpy.context.scene.camera = cam_o

    bpy.context.scene.render.resolution_x = 640
    bpy.context.scene.render.resolution_y = 420
    bpy.context.scene.render.image_settings.file_format = 'JPEG'
    bpy.context.scene.render.image_settings.quality = 90
    out_path = os.path.join(POSTCARDS_DIR, "grand_conservatory.jpg")
    bpy.context.scene.render.filepath = out_path
    bpy.ops.render.render(write_still=True)
    print(f"[Cycles Postcard] Rendered {out_path}")


if __name__ == "__main__":
    render_12_heritage_icons()
    render_grand_conservatory_postcard()
    print("[Cycles v2 Art] COMPLETE!")
