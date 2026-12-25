"""
Crust & Crumb: Artisan Bakery 3D — Blender 4.5 Procedural Diorama & Cycles GI/AO Bake Pipeline
Generates:
  - public/assets/models/bakery_diorama.glb (optimized WebGL2 diorama with named stations + baked textures)
  - public/assets/textures/bakery_lightmap.png (Cycles Soft GI + AO lightmap on UVLightmap)
  - tools/blender/qa_renders/bakery_cycles_qa.png (9:16 portrait Cycles visual QA render)

Strict Prinsip Salaf: 100% pure architecture, oven, tools, furniture, delivery van — ZERO humans, animals, eyes, or faces.
"""

import os
import math
import bpy
import bmesh
from mathutils import Vector, Matrix, Euler

ROOT_DIR = r"E:\Crust and Crumb"
MODELS_DIR = os.path.join(ROOT_DIR, "public", "assets", "models")
TEX_DIR = os.path.join(ROOT_DIR, "public", "assets", "textures")
QA_DIR = os.path.join(ROOT_DIR, "tools", "blender", "qa_renders")
os.makedirs(MODELS_DIR, exist_ok=True)
os.makedirs(TEX_DIR, exist_ok=True)
os.makedirs(QA_DIR, exist_ok=True)


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def setup_cycles(samples=32):
    scene = bpy.context.scene
    scene.render.engine = 'CYCLES'
    scene.cycles.samples = samples
    scene.cycles.use_denoising = True
    try:
        prefs = bpy.context.preferences.addons['cycles'].preferences
        prefs.compute_device_type = 'CUDA'
        prefs.get_devices()
        gpu_found = False
        for d in prefs.devices:
            if d.type in ('CUDA', 'OPTIX'):
                d.use = True
                gpu_found = True
            else:
                d.use = False
        scene.cycles.device = 'GPU' if gpu_found else 'CPU'
        print(f"[Cycles] Using device: {scene.cycles.device}")
    except Exception as e:
        scene.cycles.device = 'CPU'
        print(f"[Cycles] Fallback to CPU: {e}")

    scene.view_settings.view_transform = 'AgX'
    try:
        scene.view_settings.look = 'AgX - Punchy'
    except Exception:
        pass
    scene.view_settings.exposure = 0.0


def set_bsdf_input(bsdf, names, value):
    if isinstance(names, str):
        names = [names]
    for name in names:
        if name in bsdf.inputs:
            bsdf.inputs[name].default_value = value
            return


def make_procedural_material(name, base_color, roughness=0.55, metallic=0.0,
                             noise_scale=12.0, color_var=0.08, bump_strength=0.12,
                             wood_stretch=None, emission_color=None, emission_strength=0.0,
                             transmission=0.0, alpha=1.0, coat=0.0):
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    nt = mat.node_tree
    nodes = nt.nodes
    links = nt.links
    nodes.clear()

    out = nodes.new('ShaderNodeOutputMaterial')
    out.location = (600, 0)
    bsdf = nodes.new('ShaderNodeBsdfPrincipled')
    bsdf.location = (250, 0)
    links.new(bsdf.outputs['BSDF'], out.inputs['Surface'])

    set_bsdf_input(bsdf, 'Metallic', metallic)
    set_bsdf_input(bsdf, 'Roughness', roughness)
    set_bsdf_input(bsdf, ['Coat Weight', 'Clearcoat'], coat)
    if transmission > 0.0:
        set_bsdf_input(bsdf, ['Transmission Weight', 'Transmission'], transmission)
        set_bsdf_input(bsdf, 'IOR', 1.48)
    if alpha < 1.0:
        set_bsdf_input(bsdf, 'Alpha', alpha)
        if hasattr(mat, 'blend_method'):
            mat.blend_method = 'BLEND'
    if emission_color and emission_strength > 0.0:
        set_bsdf_input(bsdf, ['Emission Color', 'Emission'], (*emission_color, 1.0))
        set_bsdf_input(bsdf, 'Emission Strength', emission_strength)

    tex_coord = nodes.new('ShaderNodeTexCoord')
    tex_coord.location = (-700, 0)
    mapping = nodes.new('ShaderNodeMapping')
    mapping.location = (-500, 0)
    if wood_stretch:
        mapping.inputs['Scale'].default_value = wood_stretch
    links.new(tex_coord.outputs['Object'], mapping.inputs['Vector'])

    noise = nodes.new('ShaderNodeTexNoise')
    noise.location = (-280, 120)
    noise.inputs['Scale'].default_value = noise_scale
    noise.inputs['Detail'].default_value = 6.0
    noise.inputs['Roughness'].default_value = 0.62
    links.new(mapping.outputs['Vector'], noise.inputs['Vector'])

    # Subtle rich color variation via Mix
    c_dark = tuple(max(0.0, c * (1.0 - color_var)) for c in base_color) + (1.0,)
    c_light = tuple(min(1.0, c * (1.0 + color_var)) for c in base_color) + (1.0,)

    ramp = nodes.new('ShaderNodeValToRGB')
    ramp.location = (-40, 180)
    ramp.color_ramp.elements[0].position = 0.25
    ramp.color_ramp.elements[0].color = c_dark
    ramp.color_ramp.elements[1].position = 0.78
    ramp.color_ramp.elements[1].color = c_light
    links.new(noise.outputs['Fac'], ramp.inputs['Fac'])
    links.new(ramp.outputs['Color'], bsdf.inputs['Base Color'])

    # Roughness variation
    if transmission == 0.0:
        r_map = nodes.new('ShaderNodeMapRange')
        r_map.location = (-40, -60)
        r_map.inputs['To Min'].default_value = max(0.05, roughness - 0.12)
        r_map.inputs['To Max'].default_value = min(0.95, roughness + 0.10)
        links.new(noise.outputs['Fac'], r_map.inputs['Value'])
        links.new(r_map.outputs['Result'], bsdf.inputs['Roughness'])

    # Subtle surface bump
    if bump_strength > 0.0:
        bump = nodes.new('ShaderNodeBump')
        bump.location = (20, -240)
        bump.inputs['Strength'].default_value = bump_strength
        bump.inputs['Distance'].default_value = 0.008
        links.new(noise.outputs['Fac'], bump.inputs['Height'])
        links.new(bump.outputs['Normal'], bsdf.inputs['Normal'])

    return mat


def make_marble_flour_material():
    """Carrara marble pastry slab with organic flour dusting patches."""
    mat = bpy.data.materials.new(name="Mat_Marble_Flour")
    mat.use_nodes = True
    nt = mat.node_tree
    nodes = nt.nodes
    links = nt.links
    nodes.clear()

    out = nodes.new('ShaderNodeOutputMaterial')
    bsdf = nodes.new('ShaderNodeBsdfPrincipled')
    links.new(bsdf.outputs['BSDF'], out.inputs['Surface'])

    tc = nodes.new('ShaderNodeTexCoord')
    wave = nodes.new('ShaderNodeTexWave')
    wave.wave_type = 'BANDS'
    wave.bands_direction = 'DIAGONAL'
    wave.inputs['Scale'].default_value = 3.2
    wave.inputs['Distortion'].default_value = 7.5
    wave.inputs['Detail'].default_value = 5.0
    links.new(tc.outputs['Object'], wave.inputs['Vector'])

    vein_ramp = nodes.new('ShaderNodeValToRGB')
    vein_ramp.color_ramp.elements[0].position = 0.0
    vein_ramp.color_ramp.elements[0].color = (0.76, 0.72, 0.67, 1.0)
    vein_ramp.color_ramp.elements[1].position = 0.35
    vein_ramp.color_ramp.elements[1].color = (0.96, 0.94, 0.90, 1.0)
    links.new(wave.outputs['Fac'], vein_ramp.inputs['Fac'])

    # Soft flour dusting noise
    flour_noise = nodes.new('ShaderNodeTexNoise')
    flour_noise.inputs['Scale'].default_value = 4.5
    flour_noise.inputs['Detail'].default_value = 8.0
    links.new(tc.outputs['Object'], flour_noise.inputs['Vector'])

    flour_mask = nodes.new('ShaderNodeValToRGB')
    flour_mask.color_ramp.elements[0].position = 0.52
    flour_mask.color_ramp.elements[0].color = (0.0, 0.0, 0.0, 1.0)
    flour_mask.color_ramp.elements[1].position = 0.74
    flour_mask.color_ramp.elements[1].color = (0.85, 0.85, 0.85, 1.0)
    links.new(flour_noise.outputs['Fac'], flour_mask.inputs['Fac'])

    mix_col = nodes.new('ShaderNodeMix')
    mix_col.data_type = 'RGBA'
    links.new(flour_mask.outputs['Color'], mix_col.inputs['Factor'])
    links.new(vein_ramp.outputs['Color'], mix_col.inputs['A'])
    mix_col.inputs['B'].default_value = (0.99, 0.97, 0.92, 1.0)
    links.new(mix_col.outputs['Result'], bsdf.inputs['Base Color'])

    # Glossy marble (0.16) vs matte flour (0.86)
    mix_rough = nodes.new('ShaderNodeMix')
    mix_rough.data_type = 'FLOAT'
    links.new(flour_mask.outputs['Color'], mix_rough.inputs['Factor'])
    mix_rough.inputs['A'].default_value = 0.18
    mix_rough.inputs['B'].default_value = 0.88
    links.new(mix_rough.outputs['Result'], bsdf.inputs['Roughness'])
    set_bsdf_input(bsdf, ['Coat Weight', 'Clearcoat'], 0.25)
    return mat


def make_checker_tile_material():
    """Warm artisan bakery checkerboard cream limestone & terracotta tiles."""
    mat = bpy.data.materials.new(name="Mat_Floor_Tiles")
    mat.use_nodes = True
    nt = mat.node_tree
    nodes = nt.nodes
    links = nt.links
    nodes.clear()

    out = nodes.new('ShaderNodeOutputMaterial')
    bsdf = nodes.new('ShaderNodeBsdfPrincipled')
    links.new(bsdf.outputs['BSDF'], out.inputs['Surface'])

    tc = nodes.new('ShaderNodeTexCoord')
    checker = nodes.new('ShaderNodeTexChecker')
    checker.inputs['Scale'].default_value = 11.0
    checker.inputs['Color1'].default_value = (0.86, 0.77, 0.64, 1.0)  # Warm limestone cream
    checker.inputs['Color2'].default_value = (0.64, 0.34, 0.20, 1.0)  # Sunlit terracotta
    links.new(tc.outputs['Object'], checker.inputs['Vector'])

    noise = nodes.new('ShaderNodeTexNoise')
    noise.inputs['Scale'].default_value = 18.0
    noise.inputs['Detail'].default_value = 5.0
    links.new(tc.outputs['Object'], noise.inputs['Vector'])

    mix = nodes.new('ShaderNodeMix')
    mix.data_type = 'RGBA'
    mix.blend_type = 'MULTIPLY'
    mix.inputs['Factor'].default_value = 0.14
    links.new(checker.outputs['Color'], mix.inputs['A'])
    links.new(noise.outputs['Color'], mix.inputs['B'])
    links.new(mix.outputs['Result'], bsdf.inputs['Base Color'])

    set_bsdf_input(bsdf, 'Roughness', 0.42)
    set_bsdf_input(bsdf, ['Coat Weight', 'Clearcoat'], 0.12)
    return mat


def make_brick_material():
    """Warm firebrick oven masonry with cream mortar."""
    mat = bpy.data.materials.new(name="Mat_Oven_Brick")
    mat.use_nodes = True
    nt = mat.node_tree
    nodes = nt.nodes
    links = nt.links
    nodes.clear()

    out = nodes.new('ShaderNodeOutputMaterial')
    bsdf = nodes.new('ShaderNodeBsdfPrincipled')
    links.new(bsdf.outputs['BSDF'], out.inputs['Surface'])

    tc = nodes.new('ShaderNodeTexCoord')
    mapping = nodes.new('ShaderNodeMapping')
    # Map world X & Z onto brick X & Y so mortar courses run horizontally on vertical oven walls!
    mapping.inputs['Rotation'].default_value = (math.pi / 2.0, 0.0, 0.0)
    links.new(tc.outputs['Object'], mapping.inputs['Vector'])
    brick = nodes.new('ShaderNodeTexBrick')
    brick.inputs['Scale'].default_value = 6.5
    brick.inputs['Brick Width'].default_value = 0.55
    brick.inputs['Row Height'].default_value = 0.24
    brick.inputs['Mortar Size'].default_value = 0.025
    brick.inputs['Mortar Smooth'].default_value = 0.15
    brick.inputs['Color1'].default_value = (0.60, 0.25, 0.14, 1.0)
    brick.inputs['Color2'].default_value = (0.44, 0.18, 0.10, 1.0)
    brick.inputs['Mortar'].default_value = (0.80, 0.74, 0.64, 1.0)
    links.new(mapping.outputs['Vector'], brick.inputs['Vector'])
    links.new(brick.outputs['Color'], bsdf.inputs['Base Color'])

    bump = nodes.new('ShaderNodeBump')
    bump.inputs['Strength'].default_value = 0.25
    links.new(brick.outputs['Fac'], bump.inputs['Height'])
    links.new(bump.outputs['Normal'], bsdf.inputs['Normal'])
    set_bsdf_input(bsdf, 'Roughness', 0.80)
    return mat


def create_box(name, size, loc, rot=(0, 0, 0), mat=None, bevel_width=0.015, segments=2, parent=None):
    mesh = bpy.data.meshes.new(name)
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)

    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=Vector(size), verts=bm.verts)
    if bevel_width > 0.0:
        bmesh.ops.bevel(
            bm, geom=list(bm.edges), offset=bevel_width,
            segments=segments, affect='EDGES', clamp_overlap=True
        )
    bm.to_mesh(mesh)
    bm.free()

    obj.location = Vector(loc)
    obj.rotation_euler = Euler(rot)
    if mat:
        obj.data.materials.append(mat)
    if parent:
        obj.parent = parent
    for p in obj.data.polygons:
        p.use_smooth = True
    return obj


def create_cyl(name, radius, depth, loc, rot=(0, 0, 0), mat=None, segs=24, bevel_width=0.008, parent=None):
    mesh = bpy.data.meshes.new(name)
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)

    bm = bmesh.new()
    bmesh.ops.create_cone(
        bm, cap_ends=True, cap_tris=False, segments=segs,
        radius1=radius, radius2=radius, depth=depth
    )
    if bevel_width > 0.0:
        bmesh.ops.bevel(
            bm, geom=list(bm.edges), offset=bevel_width,
            segments=2, affect='EDGES', clamp_overlap=True
        )
    bm.to_mesh(mesh)
    bm.free()

    obj.location = Vector(loc)
    obj.rotation_euler = Euler(rot)
    if mat:
        obj.data.materials.append(mat)
    if parent:
        obj.parent = parent
    for p in obj.data.polygons:
        p.use_smooth = True
    return obj


def create_arch_dome(name, radius, depth, loc, mat=None, parent=None):
    """Creates a thick vaulted stone oven arch shell with hollow glowing mouth."""
    mesh = bpy.data.meshes.new(name)
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)

    bm = bmesh.new()
    segs = 20
    inner_r = radius * 0.68
    outer_r = radius
    half_d = depth * 0.5

    # Build arch ring front and back
    front_in, front_out, back_in, back_out = [], [], [], []
    for i in range(segs + 1):
        ang = math.pi * (i / segs)
        ca, sa = math.cos(ang), math.sin(ang)
        front_in.append(bm.verts.new((ca * inner_r, -half_d, sa * inner_r)))
        front_out.append(bm.verts.new((ca * outer_r, -half_d, sa * outer_r)))
        back_in.append(bm.verts.new((ca * inner_r, half_d, sa * inner_r)))
        back_out.append(bm.verts.new((ca * outer_r, half_d, sa * outer_r)))

    # Base legs down to Z=-0.18
    fl_in = bm.verts.new((-inner_r, -half_d, -0.18))
    fl_out = bm.verts.new((-outer_r, -half_d, -0.18))
    fr_in = bm.verts.new((inner_r, -half_d, -0.18))
    fr_out = bm.verts.new((outer_r, -half_d, -0.18))
    bl_in = bm.verts.new((-inner_r, half_d, -0.18))
    bl_out = bm.verts.new((-outer_r, half_d, -0.18))
    br_in = bm.verts.new((inner_r, half_d, -0.18))
    br_out = bm.verts.new((outer_r, half_d, -0.18))

    for i in range(segs):
        # Front face
        bm.faces.new((front_in[i], front_out[i], front_out[i + 1], front_in[i + 1]))
        # Back face
        bm.faces.new((back_out[i], back_in[i], back_in[i + 1], back_out[i + 1]))
        # Outer barrel
        bm.faces.new((front_out[i], back_out[i], back_out[i + 1], front_out[i + 1]))
        # Inner tunnel
        bm.faces.new((back_in[i], front_in[i], front_in[i + 1], back_in[i + 1]))

    # Close legs
    bm.faces.new((fr_in, fr_out, front_out[0], front_in[0]))
    bm.faces.new((back_out[0], br_out, br_in, back_in[0]))
    bm.faces.new((fr_out, br_out, back_out[0], front_out[0]))
    bm.faces.new((back_in[0], br_in, fr_in, front_in[0]))

    bm.faces.new((front_out[segs], fl_out, fl_in, front_in[segs]))
    bm.faces.new((bl_in, bl_out, back_out[segs], back_in[segs]))
    bm.faces.new((front_out[segs], back_out[segs], bl_out, fl_out))
    bm.faces.new((fl_in, bl_in, back_in[segs], front_in[segs]))

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(mesh)
    bm.free()

    obj.location = Vector(loc)
    if mat:
        obj.data.materials.append(mat)
    if parent:
        obj.parent = parent
    for p in obj.data.polygons:
        p.use_smooth = True
    return obj


def create_empty(name, loc=(0, 0, 0), parent=None):
    emp = bpy.data.objects.new(name, None)
    bpy.context.collection.objects.link(emp)
    emp.location = Vector(loc)
    if parent:
        emp.parent = parent
    return emp


def build_bakery_scene():
    clear_scene()
    setup_cycles(samples=32)

    # === MATERIALS PALETTE (Sunlit Morning Artisan Patisserie) ===
    mats = {
        'plaster': make_procedural_material('Mat_Wall_Plaster', (0.94, 0.88, 0.78), roughness=0.84, noise_scale=16.0, color_var=0.05, bump_strength=0.10),
        'oak': make_procedural_material('Mat_Honey_Oak', (0.62, 0.39, 0.21), roughness=0.48, noise_scale=9.0, color_var=0.12, bump_strength=0.08, wood_stretch=(1.0, 6.0, 1.0)),
        'walnut': make_procedural_material('Mat_Dark_Walnut', (0.31, 0.18, 0.10), roughness=0.42, noise_scale=10.0, color_var=0.10, bump_strength=0.07, wood_stretch=(1.0, 7.0, 1.0)),
        'ash_wood': make_procedural_material('Mat_Peel_Ash', (0.76, 0.58, 0.36), roughness=0.45, noise_scale=12.0, color_var=0.08, wood_stretch=(1.0, 8.0, 1.0)),
        'brass': make_procedural_material('Mat_Antique_Brass', (0.83, 0.64, 0.28), roughness=0.26, metallic=0.88, noise_scale=22.0, color_var=0.06, bump_strength=0.03),
        'copper': make_procedural_material('Mat_Burnished_Copper', (0.80, 0.42, 0.24), roughness=0.24, metallic=0.90, noise_scale=24.0, color_var=0.06, bump_strength=0.03),
        'iron': make_procedural_material('Mat_Cast_Iron', (0.14, 0.13, 0.13), roughness=0.58, metallic=0.72, noise_scale=30.0, color_var=0.08, bump_strength=0.08),
        'steel': make_procedural_material('Mat_Brushed_Steel', (0.82, 0.83, 0.85), roughness=0.22, metallic=0.92, noise_scale=28.0, color_var=0.04, bump_strength=0.02),
        'enamel_cream': make_procedural_material('Mat_Cream_Enamel', (0.95, 0.90, 0.79), roughness=0.22, coat=0.45, noise_scale=8.0, color_var=0.03, bump_strength=0.01),
        'marble': make_marble_flour_material(),
        'floor': make_checker_tile_material(),
        'brick': make_brick_material(),
        'ember': make_procedural_material('Mat_Oven_Embers', (0.95, 0.32, 0.04), roughness=0.75, emission_color=(1.0, 0.38, 0.05), emission_strength=8.5, noise_scale=18.0, color_var=0.25),
        'hearth_stone': make_procedural_material('Mat_Hearth_Stone', (0.34, 0.27, 0.22), roughness=0.86, noise_scale=14.0, color_var=0.14, bump_strength=0.16),
        'glass': make_procedural_material('Mat_Showcase_Glass', (0.94, 0.98, 0.99), roughness=0.06, transmission=0.72, alpha=0.28, bump_strength=0.0),
        'linen': make_procedural_material('Mat_Flour_Linen', (0.88, 0.81, 0.69), roughness=0.88, noise_scale=35.0, color_var=0.07, bump_strength=0.12),
        'awning_stripe': make_procedural_material('Mat_Terracotta_Awning', (0.76, 0.31, 0.19), roughness=0.78, noise_scale=20.0, color_var=0.06, bump_strength=0.08),
        'van_body': make_procedural_material('Mat_Van_Cream', (0.94, 0.87, 0.74), roughness=0.28, coat=0.5, noise_scale=8.0, color_var=0.02, bump_strength=0.01),
        'van_trim': make_procedural_material('Mat_Van_Sage', (0.38, 0.52, 0.41), roughness=0.32, coat=0.4, noise_scale=10.0, color_var=0.04, bump_strength=0.01),
        'rubber': make_procedural_material('Mat_Tire_Rubber', (0.11, 0.11, 0.12), roughness=0.82, noise_scale=25.0, color_var=0.05),
        'lantern_glow': make_procedural_material('Mat_Lantern_Glow', (1.0, 0.86, 0.56), roughness=0.25, emission_color=(1.0, 0.76, 0.35), emission_strength=4.0),
        'herb_green': make_procedural_material('Mat_Rosemary_Herb', (0.24, 0.44, 0.21), roughness=0.72, noise_scale=24.0, color_var=0.16, bump_strength=0.14),
        'ribbon_gold': make_procedural_material('Mat_Gold_Ribbon', (0.92, 0.72, 0.22), roughness=0.30, metallic=0.35, coat=0.3),
        'box_cream': make_procedural_material('Mat_Pastry_Box', (0.97, 0.93, 0.85), roughness=0.68, noise_scale=14.0, color_var=0.03),
        'cobble': make_procedural_material('Mat_Street_Cobble', (0.58, 0.53, 0.47), roughness=0.84, noise_scale=16.0, color_var=0.15, bump_strength=0.20),
    }

    root = create_empty("Bakery_Diorama_Root")

    # ==========================================================
    # 1. FLOOR & ARCHITECTURAL SHELL (Sunlit Diorama Cutaway)
    # ==========================================================
    arch = create_empty("Bakery_Architecture", parent=root)
    # Main bakery floor
    create_box("Bakery_Floor", (4.8, 4.6, 0.14), (0.0, 0.1, -0.07), mat=mats['floor'], bevel_width=0.01, parent=arch)
    # Outside cobblestone lane on the right (for delivery van)
    create_box("Delivery_Lane_Street", (2.2, 4.6, 0.10), (3.4, 0.1, -0.09), mat=mats['cobble'], bevel_width=0.015, parent=arch)
    # Wooden plinth skirt beneath diorama
    create_box("Diorama_Plinth", (7.1, 4.8, 0.18), (1.05, 0.1, -0.22), mat=mats['walnut'], bevel_width=0.025, parent=arch)

    # Back wall (Y = +2.35)
    create_box("Bakery_Wall_Back", (4.8, 0.18, 3.4), (0.0, 2.35, 1.7), mat=mats['plaster'], bevel_width=0.012, parent=arch)
    # Wainscoting on back wall
    create_box("Wainscot_Back", (4.76, 0.06, 1.05), (0.0, 2.23, 0.525), mat=mats['oak'], bevel_width=0.01, parent=arch)
    create_box("Wainscot_Rail_Back", (4.78, 0.09, 0.06), (0.0, 2.22, 1.06), mat=mats['walnut'], bevel_width=0.01, parent=arch)

    # Left wall with arched window cutout (composed of left, right, sill, and top arch lintel blocks)
    create_box("Bakery_Wall_Left_Back", (0.18, 1.25, 3.4), (-2.35, 1.72, 1.7), mat=mats['plaster'], bevel_width=0.01, parent=arch)
    create_box("Bakery_Wall_Left_Front", (0.18, 1.15, 3.4), (-2.35, -1.58, 1.7), mat=mats['plaster'], bevel_width=0.01, parent=arch)
    create_box("Bakery_Wall_Left_Bottom", (0.18, 2.15, 1.05), (-2.35, 0.05, 0.525), mat=mats['plaster'], bevel_width=0.01, parent=arch)
    create_box("Bakery_Wall_Left_Top", (0.18, 2.15, 0.55), (-2.35, 0.05, 3.12), mat=mats['plaster'], bevel_width=0.01, parent=arch)
    # Left wall wainscoting
    create_box("Wainscot_Left", (0.06, 4.5, 1.02), (-2.23, 0.1, 0.51), mat=mats['oak'], bevel_width=0.01, parent=arch)

    # Arched Wooden Bakery Window Frame (Left Wall X = -2.35, Y = +0.05)
    win = create_empty("Bakery_ArchedWindow", (-2.30, 0.05, 1.05), parent=arch)
    create_box("Window_Sill", (0.34, 2.15, 0.08), (0.04, 0.0, 0.02), mat=mats['oak'], bevel_width=0.014, parent=win)
    create_box("Window_Post_L", (0.14, 0.10, 1.80), (0.0, 1.00, 0.90), mat=mats['walnut'], bevel_width=0.01, parent=win)
    create_box("Window_Post_R", (0.14, 0.10, 1.80), (0.0, -1.00, 0.90), mat=mats['walnut'], bevel_width=0.01, parent=win)
    create_box("Window_Top_Beam", (0.16, 2.12, 0.12), (0.0, 0.0, 1.78), mat=mats['walnut'], bevel_width=0.012, parent=win)
    # Slender wooden window mullions (grid bars)
    for my in (-0.33, 0.33):
        create_box(f"Window_Mullion_V_{my:.1f}", (0.06, 0.04, 1.72), (0.0, my, 0.90), mat=mats['walnut'], bevel_width=0.005, parent=win)
    for mz in (0.62, 1.22):
        create_box(f"Window_Mullion_H_{mz:.1f}", (0.06, 1.98, 0.04), (0.0, 0.0, mz), mat=mats['walnut'], bevel_width=0.005, parent=win)
    # Potted rosemary herb box on window sill
    create_box("Herb_Planter", (0.18, 0.62, 0.14), (0.08, -0.32, 0.12), mat=mats['awning_stripe'], bevel_width=0.012, parent=win)
    for hx in (-0.18, 0.0, 0.18):
        create_cyl(f"Herb_Bush_{hx:.1f}", 0.09, 0.16, (0.08, -0.32 + hx, 0.24), mat=mats['herb_green'], segs=10, bevel_width=0.02, parent=win)

    # Right Wall — Express Drive-Thru Delivery Pass-Through Window (X = +2.35)
    create_box("Bakery_Wall_Right_Back", (0.18, 1.55, 3.4), (2.35, 1.58, 1.7), mat=mats['plaster'], bevel_width=0.01, parent=arch)
    create_box("Bakery_Wall_Right_Bottom", (0.18, 2.95, 1.02), (2.35, -0.65, 0.51), mat=mats['plaster'], bevel_width=0.01, parent=arch)
    create_box("Bakery_Wall_Right_Top", (0.18, 2.95, 0.92), (2.35, -0.65, 2.94), mat=mats['plaster'], bevel_width=0.01, parent=arch)
    create_box("Delivery_Window_Ledge", (0.48, 2.40, 0.07), (2.35, -0.58, 1.04), mat=mats['oak'], bevel_width=0.014, parent=arch)
    create_box("Delivery_Window_Frame_T", (0.24, 2.45, 0.10), (2.35, -0.58, 2.46), mat=mats['walnut'], bevel_width=0.01, parent=arch)

    # Striped terracotta & cream exterior awning over delivery window
    awning = create_empty("Delivery_Awning", (2.52, -0.58, 2.48), parent=arch)
    for i in range(7):
        s_mat = mats['awning_stripe'] if i % 2 == 0 else mats['box_cream']
        create_box(f"Awning_Stripe_{i}", (0.72, 0.34, 0.05), (0.34, -1.02 + i * 0.34, -0.14),
                   rot=(0, 0.38, 0), mat=s_mat, bevel_width=0.008, parent=awning)

    # Exposed timber ceiling beams across back/mid top (clear of portrait camera frustum!)
    for by in (0.65, 1.85):
        create_box(f"Ceiling_Beam_{by:.1f}", (4.85, 0.18, 0.20), (0.0, by, 3.30), mat=mats['walnut'], bevel_width=0.014, parent=arch)

    # Back Wall Artisan Shelf with Copper Molds & Flour Jars
    create_box("Back_Wall_Shelf", (1.65, 0.28, 0.05), (1.18, 2.12, 2.02), mat=mats['oak'], bevel_width=0.008, parent=arch)
    for sx in (0.58, 1.78):
        create_box(f"Shelf_Bracket_{sx:.1f}", (0.06, 0.24, 0.22), (sx, 2.15, 1.89), mat=mats['iron'], bevel_width=0.005, parent=arch)
    for cx, r in ((0.65, 0.11), (0.96, 0.13), (1.28, 0.10), (1.62, 0.12)):
        create_cyl(f"Copper_Pan_{cx:.2f}", r, 0.09, (cx, 2.12, 2.095), mat=mats['copper'], segs=20, bevel_width=0.01, parent=arch)

    # ==========================================================
    # 2. HERO FOREGROUND WORK COUNTER + MARBLE PASTRY SLAB
    # ==========================================================
    counter = create_empty("Work_Counter", (0.0, -1.18, 0.0), parent=root)
    # Honey-oak butcher-block cabinet body
    create_box("Counter_Cabinet", (1.88, 0.94, 0.86), (0.0, 0.0, 0.43), mat=mats['oak'], bevel_width=0.018, parent=counter)
    # Dark walnut kick-base & corner trim columns
    create_box("Counter_Base", (1.92, 0.98, 0.10), (0.0, 0.0, 0.05), mat=mats['walnut'], bevel_width=0.01, parent=counter)
    # Front decorative drawers with antique brass handles
    for dx in (-0.54, 0.0, 0.54):
        create_box(f"Counter_Drawer_{dx:.1f}", (0.48, 0.04, 0.22), (dx, -0.47, 0.68), mat=mats['walnut'], bevel_width=0.008, parent=counter)
        create_cyl(f"Counter_Pull_{dx:.1f}", 0.016, 0.14, (dx, -0.505, 0.68), rot=(0, math.pi / 2, 0), mat=mats['brass'], segs=12, bevel_width=0.004, parent=counter)
        create_box(f"Counter_Door_{dx:.1f}", (0.48, 0.04, 0.36), (dx, -0.47, 0.34), mat=mats['walnut'], bevel_width=0.008, parent=counter)
    # Chamfered thick wooden butcher rim
    create_box("Counter_Top_Trim", (1.96, 1.02, 0.055), (0.0, 0.0, 0.885), mat=mats['walnut'], bevel_width=0.012, parent=counter)
    # HERO MARBLE PASTRY SLAB (Interactive 1-finger dough shaping/scoring surface!)
    create_box("Marble_Pastry_Slab", (1.56, 0.86, 0.05), (0.0, 0.0, 0.935), mat=mats['marble'], bevel_width=0.012, parent=counter)
    # Props on counter corners: wooden rolling pin + brass dough scraper
    create_cyl("Counter_RollingPin_Body", 0.036, 0.34, (-0.78, -0.18, 0.995), rot=(math.pi / 2, 0, 0.22), mat=mats['ash_wood'], segs=16, bevel_width=0.01, parent=counter)
    create_cyl("Counter_RollingPin_Handles", 0.018, 0.52, (-0.78, -0.18, 0.995), rot=(math.pi / 2, 0, 0.22), mat=mats['walnut'], segs=12, bevel_width=0.005, parent=counter)
    create_box("Brass_Dough_Scraper", (0.14, 0.09, 0.012), (0.76, -0.25, 0.966), rot=(0, 0, -0.35), mat=mats['brass'], bevel_width=0.003, parent=counter)
    create_cyl("Brass_Scraper_Grip", 0.016, 0.14, (0.76, -0.29, 0.976), rot=(0, math.pi / 2, -0.35), mat=mats['walnut'], segs=12, bevel_width=0.004, parent=counter)

    # Plump burlap flour sacks tucked left of counter
    sacks = create_empty("Flour_Sacks", (-1.35, -1.25, 0.0), parent=root)
    create_cyl("Flour_Sack_1", 0.24, 0.54, (0.0, 0.0, 0.27), mat=mats['linen'], segs=16, bevel_width=0.08, parent=sacks)
    create_cyl("Flour_Sack_2", 0.21, 0.44, (0.28, -0.15, 0.22), rot=(0.12, -0.15, 0), mat=mats['linen'], segs=16, bevel_width=0.07, parent=sacks)

    # ==========================================================
    # 3. HERO BRICK DECK STONE OVEN (Center-Back X = -0.45, Y = +1.42)
    # ==========================================================
    oven = create_empty("Brick_Stone_Oven", (-0.42, 1.42, 0.0), parent=root)
    # Heavy stone & brick pedestal base
    create_box("Oven_Pedestal", (1.72, 1.24, 0.88), (0.0, 0.0, 0.44), mat=mats['brick'], bevel_width=0.02, parent=oven)
    # Firewood storage alcove in base
    create_box("Oven_Wood_Alcove", (0.98, 0.28, 0.56), (0.0, -0.52, 0.34), mat=mats['hearth_stone'], bevel_width=0.015, parent=oven)
    for lx, lz in ((-0.30, 0.16), (-0.12, 0.16), (0.08, 0.16), (0.26, 0.16), (-0.20, 0.28), (0.0, 0.28), (0.20, 0.28)):
        create_cyl(f"Firewood_{lx:.2f}_{lz:.2f}", 0.055, 0.36, (lx, -0.54, lz), rot=(math.pi / 2, 0, 0.04), mat=mats['walnut'], segs=10, bevel_width=0.008, parent=oven)

    # Thick stone hearth slab
    create_box("Oven_Hearth_Slab", (1.84, 1.38, 0.10), (0.0, -0.05, 0.93), mat=mats['hearth_stone'], bevel_width=0.016, parent=oven)
    # Main Vaulted Brick Oven Arch Shell (Deck 1 — always present!)
    create_arch_dome("Oven_Vault_Deck1", 0.82, 1.12, (0.0, 0.02, 1.16), mat=mats['brick'], parent=oven)
    # Solid brick back closure of oven chamber
    create_box("Oven_Back_Wall", (1.64, 0.16, 1.05), (0.0, 0.54, 1.48), mat=mats['brick'], bevel_width=0.015, parent=oven)
    # Glowing amber ember hearth bed inside the brick vault
    create_box("Oven_Ember_Bed", (1.02, 0.82, 0.06), (0.0, 0.08, 1.00), mat=mats['ember'], bevel_width=0.01, parent=oven)
    # Iron arch rim around oven mouth
    create_arch_dome("Oven_Iron_Rim", 0.62, 0.08, (0.0, -0.53, 1.15), mat=mats['iron'], parent=oven)
    # Analog brass oven thermometer mounted on arch crown
    create_cyl("Oven_Thermometer_Body", 0.095, 0.05, (0.0, -0.56, 1.88), rot=(math.pi / 2, 0, 0), mat=mats['brass'], segs=20, bevel_width=0.008, parent=oven)
    create_cyl("Oven_Thermometer_Face", 0.078, 0.02, (0.0, -0.585, 1.88), rot=(math.pi / 2, 0, 0), mat=mats['enamel_cream'], segs=20, bevel_width=0.002, parent=oven)

    # Tapered Plaster & Brass Chimney Hood
    create_box("Oven_Chimney_Base", (1.15, 0.85, 0.42), (0.0, 0.18, 2.15), mat=mats['plaster'], bevel_width=0.02, parent=oven)
    create_box("Oven_Chimney_Flue", (0.68, 0.56, 1.05), (0.0, 0.22, 2.84), mat=mats['plaster'], bevel_width=0.02, parent=oven)
    create_box("Oven_Chimney_Band1", (1.19, 0.89, 0.06), (0.0, 0.18, 2.02), mat=mats['brass'], bevel_width=0.008, parent=oven)
    create_box("Oven_Chimney_Band2", (0.72, 0.60, 0.06), (0.0, 0.22, 2.42), mat=mats['brass'], bevel_width=0.008, parent=oven)

    # Upgradeable Multi-Deck Oven Racks & Side Hearth Extensions (revealed as Multi-Deck Oven upgrades!)
    deck2 = create_empty("Oven_Deck_2", (0.0, 0.0, 0.0), parent=oven)
    create_box("Oven_Deck2_Stone", (0.92, 0.72, 0.04), (0.0, 0.05, 1.38), mat=mats['hearth_stone'], bevel_width=0.008, parent=deck2)
    create_box("Oven_Deck2_BrassLip", (0.96, 0.05, 0.05), (0.0, -0.32, 1.38), mat=mats['brass'], bevel_width=0.005, parent=deck2)

    deck3 = create_empty("Oven_Deck_3", (-1.12, 0.06, 0.0), parent=oven)
    create_box("Oven_Deck3_Pod", (0.62, 0.86, 0.78), (0.0, 0.0, 1.32), mat=mats['brick'], bevel_width=0.02, parent=deck3)
    create_box("Oven_Deck3_Glow", (0.44, 0.12, 0.36), (0.0, -0.40, 1.32), mat=mats['ember'], bevel_width=0.01, parent=deck3)

    deck4 = create_empty("Oven_Deck_4", (1.12, 0.06, 0.0), parent=oven)
    create_box("Oven_Deck4_Pod", (0.62, 0.86, 0.78), (0.0, 0.0, 1.32), mat=mats['brick'], bevel_width=0.02, parent=deck4)
    create_box("Oven_Deck4_Glow", (0.44, 0.12, 0.36), (0.0, -0.40, 1.32), mat=mats['ember'], bevel_width=0.01, parent=deck4)

    # HERO WOODEN BAKER'S PEEL PADDLE (Animated node in Three.js!)
    peel = create_empty("Wooden_Peel", (-0.42, 0.18, 0.98), parent=root)
    create_box("Peel_Blade", (0.42, 0.46, 0.018), (0.0, 0.16, 0.0), mat=mats['ash_wood'], bevel_width=0.006, parent=peel)
    create_cyl("Peel_Handle", 0.022, 0.78, (0.0, -0.42, 0.005), rot=(math.pi / 2, 0, 0), mat=mats['ash_wood'], segs=12, bevel_width=0.004, parent=peel)
    create_cyl("Peel_Brass_Collar", 0.028, 0.05, (0.0, -0.06, 0.005), rot=(math.pi / 2, 0, 0), mat=mats['brass'], segs=14, bevel_width=0.003, parent=peel)

    # ==========================================================
    # 4. SPIRAL PLANETARY DOUGH MIXER (Left Station X = -1.68, Y = -0.25)
    # ==========================================================
    mixer = create_empty("Dough_Mixer", (-1.68, -0.25, 0.0), parent=root)
    create_box("Mixer_Table", (0.76, 0.76, 0.82), (0.0, 0.0, 0.41), mat=mats['oak'], bevel_width=0.016, parent=mixer)
    create_box("Mixer_Base", (0.42, 0.50, 0.10), (0.0, 0.0, 0.87), mat=mats['enamel_cream'], bevel_width=0.016, parent=mixer)
    create_box("Mixer_Column", (0.20, 0.22, 0.56), (0.0, 0.14, 1.18), mat=mats['enamel_cream'], bevel_width=0.02, parent=mixer)
    create_box("Mixer_Head", (0.26, 0.48, 0.18), (0.0, 0.0, 1.44), mat=mats['enamel_cream'], bevel_width=0.024, parent=mixer)
    create_cyl("Mixer_Brass_Badge", 0.055, 0.03, (0.0, -0.25, 1.44), rot=(math.pi / 2, 0, 0), mat=mats['brass'], segs=16, bevel_width=0.005, parent=mixer)
    # Gleaming stainless mixing bowl
    create_cyl("Mixer_Bowl", 0.20, 0.28, (0.0, -0.06, 1.06), mat=mats['steel'], segs=24, bevel_width=0.016, parent=mixer)
    # Rotating spiral dough hook node
    hook = create_empty("Dough_Mixer_Hook", (0.0, -0.06, 1.32), parent=mixer)
    create_cyl("Mixer_Hook_Shaft", 0.018, 0.24, (0.0, 0.0, -0.10), mat=mats['steel'], segs=12, bevel_width=0.003, parent=hook)
    create_box("Mixer_Hook_Spiral", (0.11, 0.03, 0.12), (0.04, 0.0, -0.18), rot=(0.2, 0.45, 0), mat=mats['steel'], bevel_width=0.008, parent=hook)

    # ==========================================================
    # 5. WARM PROOFING CABINET (Left-Back X = -1.78, Y = +1.30)
    # ==========================================================
    proofer = create_empty("Proofing_Cabinet", (-1.78, 1.30, 0.0), parent=root)
    create_box("Proofer_Body", (0.78, 0.76, 1.72), (0.0, 0.0, 0.86), mat=mats['oak'], bevel_width=0.018, parent=proofer)
    create_box("Proofer_Warm_Back", (0.62, 0.06, 1.44), (0.0, 0.28, 0.88), mat=mats['lantern_glow'], bevel_width=0.005, parent=proofer)
    create_box("Proofer_Glass_Door", (0.64, 0.04, 1.46), (0.0, -0.37, 0.88), mat=mats['glass'], bevel_width=0.004, parent=proofer)
    create_box("Proofer_Brass_Frame", (0.70, 0.06, 0.05), (0.0, -0.38, 1.62), mat=mats['brass'], bevel_width=0.005, parent=proofer)
    create_box("Proofer_Brass_Handle", (0.04, 0.05, 0.24), (0.28, -0.41, 0.96), mat=mats['brass'], bevel_width=0.005, parent=proofer)
    for rz in (0.42, 0.74, 1.06, 1.38):
        create_box(f"Proofer_Rack_{rz:.2f}", (0.62, 0.56, 0.022), (0.0, 0.0, rz), mat=mats['brass'], bevel_width=0.004, parent=proofer)

    # ==========================================================
    # 6. BRASS COOLING RACK & BUTTER-GLAZE SPRAYER (Center-Right X = +1.15, Y = +1.28)
    # ==========================================================
    rack = create_empty("Cooling_Rack", (1.15, 1.28, 0.0), parent=root)
    for px in (-0.42, 0.42):
        for py in (-0.28, 0.28):
            create_cyl(f"Rack_Post_{px:.1f}_{py:.1f}", 0.022, 1.56, (px, py, 0.78), mat=mats['walnut'], segs=12, bevel_width=0.004, parent=rack)
    for rz in (0.34, 0.72, 1.10, 1.48):
        create_box(f"Rack_Shelf_{rz:.2f}", (0.88, 0.60, 0.026), (0.0, 0.0, rz), mat=mats['brass'], bevel_width=0.006, parent=rack)

    # Butter-Glaze Sprayer Arch (mounted right next to cooling rack / counter)
    sprayer = create_empty("Glaze_Sprayer", (0.58, 0.26, 0.0), parent=root)
    create_cyl("Sprayer_Stand", 0.045, 0.96, (0.0, 0.0, 0.48), mat=mats['brass'], segs=16, bevel_width=0.006, parent=sprayer)
    create_cyl("Sprayer_Tank", 0.14, 0.34, (0.0, 0.0, 1.05), mat=mats['copper'], segs=20, bevel_width=0.015, parent=sprayer)
    create_box("Sprayer_Arm", (0.36, 0.04, 0.04), (-0.16, -0.14, 1.30), rot=(0, 0, 0.42), mat=mats['brass'], bevel_width=0.006, parent=sprayer)
    create_cyl("Sprayer_Nozzle", 0.032, 0.08, (-0.30, -0.24, 1.24), rot=(0.3, 0, 0), mat=mats['brass'], segs=14, bevel_width=0.005, parent=sprayer)

    # ==========================================================
    # 7. GLEAMING CURVED-GLASS PASTRY SHOWCASE (Right-Foreground X = +1.42, Y = -0.35)
    # ==========================================================
    showcase = create_empty("Pastry_Showcase", (1.42, -0.35, 0.0), parent=root)
    # Walnut & marble base plinth
    create_box("Showcase_Base", (1.16, 0.88, 0.68), (0.0, 0.0, 0.34), mat=mats['walnut'], bevel_width=0.016, parent=showcase)
    create_box("Showcase_Marble_Deck", (1.20, 0.92, 0.06), (0.0, 0.0, 0.71), mat=mats['marble'], bevel_width=0.012, parent=showcase)
    # Brass showcase corner rails & top frame
    for px in (-0.56, 0.56):
        for py in (-0.42, 0.42):
            create_cyl(f"Showcase_Rail_{px:.1f}_{py:.1f}", 0.018, 0.74, (px, py, 1.09), mat=mats['brass'], segs=12, bevel_width=0.003, parent=showcase)
    create_box("Showcase_Top_Rail", (1.16, 0.88, 0.04), (0.0, 0.0, 1.46), mat=mats['brass'], bevel_width=0.008, parent=showcase)
    # Transparent gleaming glass walls & top
    create_box("Showcase_Glass_Front", (1.12, 0.025, 0.70), (0.0, -0.42, 1.09), mat=mats['glass'], bevel_width=0.002, parent=showcase)
    create_box("Showcase_Glass_Top", (1.12, 0.84, 0.025), (0.0, 0.0, 1.45), mat=mats['glass'], bevel_width=0.002, parent=showcase)
    create_box("Showcase_Glass_Left", (0.025, 0.82, 0.70), (-0.56, 0.0, 1.09), mat=mats['glass'], bevel_width=0.002, parent=showcase)
    create_box("Showcase_Glass_Right", (0.025, 0.82, 0.70), (0.56, 0.0, 1.09), mat=mats['glass'], bevel_width=0.002, parent=showcase)
    # Two interior brass-trimmed pastry trays/shelves (plus marble deck = 3 tiers!)
    create_box("Showcase_Shelf_1", (1.04, 0.66, 0.03), (0.0, 0.04, 0.96), mat=mats['oak'], bevel_width=0.006, parent=showcase)
    create_box("Showcase_Shelf_2", (1.04, 0.52, 0.03), (0.0, 0.10, 1.22), mat=mats['oak'], bevel_width=0.006, parent=showcase)

    # ==========================================================
    # 8. AUTOMATED RIBBON-BOXING CHUTE & ORDER COUNTER (Right-Front X = +1.62, Y = -1.35)
    # ==========================================================
    chute = create_empty("Boxing_Chute", (1.62, -1.35, 0.0), parent=root)
    create_box("Chute_Cabinet", (0.94, 0.74, 0.84), (0.0, 0.0, 0.42), mat=mats['oak'], bevel_width=0.015, parent=chute)
    create_box("Chute_Top", (0.98, 0.78, 0.05), (0.0, 0.0, 0.865), mat=mats['walnut'], bevel_width=0.01, parent=chute)
    # Stacked cream bakery pastry boxes tied with golden ribbons
    for bi, (bx, by, bz) in enumerate(((-0.22, -0.05, 0.95), (-0.22, -0.05, 1.07), (0.18, 0.08, 0.95))):
        create_box(f"Pastry_Box_{bi}", (0.28, 0.28, 0.11), (bx, by, bz), rot=(0, 0, 0.08 * bi), mat=mats['box_cream'], bevel_width=0.008, parent=chute)
        create_box(f"Pastry_RibbonA_{bi}", (0.29, 0.04, 0.116), (bx, by, bz), rot=(0, 0, 0.08 * bi), mat=mats['ribbon_gold'], bevel_width=0.003, parent=chute)
        create_box(f"Pastry_RibbonB_{bi}", (0.04, 0.29, 0.116), (bx, by, bz), rot=(0, 0, 0.08 * bi), mat=mats['ribbon_gold'], bevel_width=0.003, parent=chute)
    # Brass service bell on counter
    create_cyl("Counter_Bell_Base", 0.068, 0.025, (0.34, -0.22, 0.90), mat=mats['walnut'], segs=18, bevel_width=0.004, parent=chute)
    create_cyl("Counter_Bell_Dome", 0.056, 0.048, (0.34, -0.22, 0.932), mat=mats['brass'], segs=18, bevel_width=0.022, parent=chute)

    # ==========================================================
    # 9. MINIATURE ARTISAN BAKERY DELIVERY VAN (Outside Drive-Thru X = +3.25, Y = -0.58)
    # ==========================================================
    van = create_empty("Delivery_Van", (3.25, -0.58, 0.0), parent=root)
    # Chunky vintage delivery van chassis (zero human driver; frosted tinted cab!)
    create_box("Van_Lower_Body", (1.02, 2.05, 0.56), (0.0, 0.0, 0.52), mat=mats['van_trim'], bevel_width=0.06, parent=van)
    create_box("Van_Upper_Cabin", (0.96, 1.72, 0.62), (0.0, 0.12, 1.02), mat=mats['van_body'], bevel_width=0.08, parent=van)
    create_box("Van_Roof_Rack", (0.82, 1.18, 0.06), (0.0, 0.26, 1.36), mat=mats['brass'], bevel_width=0.01, parent=van)
    # Roof bakery crate on rack
    create_box("Van_Roof_Crate", (0.58, 0.68, 0.22), (0.0, 0.30, 1.48), mat=mats['oak'], bevel_width=0.015, parent=van)
    # Frosted warm windshield & side windows (opaque warm cream-glass so cab is cozy & empty)
    create_box("Van_Windshield", (0.80, 0.06, 0.38), (0.0, -0.73, 1.00), rot=(0.18, 0, 0), mat=mats['enamel_cream'], bevel_width=0.015, parent=van)
    create_box("Van_Side_Window_L", (0.06, 0.52, 0.34), (-0.47, -0.36, 1.00), mat=mats['enamel_cream'], bevel_width=0.012, parent=van)
    # Brass front bumper, grille & round warm headlights
    create_box("Van_Bumper", (1.06, 0.12, 0.10), (0.0, -1.04, 0.32), mat=mats['brass'], bevel_width=0.02, parent=van)
    for hx in (-0.34, 0.34):
        create_cyl(f"Van_Headlight_{hx:.1f}", 0.085, 0.08, (hx, -1.02, 0.56), rot=(math.pi / 2, 0, 0), mat=mats['lantern_glow'], segs=16, bevel_width=0.012, parent=van)
    # 4 chunky tires with brass hubcaps
    for wx in (-0.50, 0.50):
        for wy in (-0.64, 0.64):
            create_cyl(f"Van_Wheel_{wx:.1f}_{wy:.1f}", 0.24, 0.16, (wx, wy, 0.24), rot=(0, math.pi / 2, 0), mat=mats['rubber'], segs=18, bevel_width=0.03, parent=van)
            create_cyl(f"Van_Hub_{wx:.1f}_{wy:.1f}", 0.11, 0.18, (wx, wy, 0.24), rot=(0, math.pi / 2, 0), mat=mats['brass'], segs=14, bevel_width=0.01, parent=van)

    # ==========================================================
    # 10. HANGING ANTIQUE BRASS LANTERNS (Cozy Twilight Dark Mode)
    # ==========================================================
    lanterns = create_empty("Brass_Lanterns", (0.0, 0.0, 0.0), parent=root)
    for idx, (lx, ly, lz) in enumerate(((-0.42, -0.55, 2.75), (1.30, -0.35, 2.72), (-1.45, 0.35, 2.78))):
        create_cyl(f"Lantern_Cord_{idx}", 0.012, 0.55, (lx, ly, lz + 0.30), mat=mats['iron'], segs=8, bevel_width=0.0, parent=lanterns)
        create_cyl(f"Lantern_Shade_{idx}", 0.22, 0.12, (lx, ly, lz), mat=mats['brass'], segs=20, bevel_width=0.02, parent=lanterns)
        create_cyl(f"Lantern_Bulb_{idx}", 0.095, 0.14, (lx, ly, lz - 0.08), mat=mats['lantern_glow'], segs=16, bevel_width=0.035, parent=lanterns)

    return root, mats


def setup_sunlit_lighting_and_camera():
    scene = bpy.context.scene
    # Warm morning sky world
    world = bpy.data.worlds.new("Morning_Bakery_World")
    scene.world = world
    world.use_nodes = True
    nt = world.node_tree
    bg = next(n for n in nt.nodes if n.type == 'BACKGROUND')
    bg.inputs['Color'].default_value = (1.0, 0.90, 0.75, 1.0)
    bg.inputs['Strength'].default_value = 0.65

    # Diagonal golden morning sun streaming through the left arched bakery window
    sun_data = bpy.data.lights.new(name="Sun_Morning", type='SUN')
    sun_data.energy = 4.6
    sun_data.color = (1.0, 0.91, 0.74)
    sun_data.angle = math.radians(3.5)
    sun_obj = bpy.data.objects.new(name="Sun_Morning", object_data=sun_data)
    bpy.context.collection.objects.link(sun_obj)
    sun_obj.rotation_euler = Euler((math.radians(52), math.radians(-18), math.radians(-58)))

    # Warm oven hearth point light
    hearth_data = bpy.data.lights.new(name="Oven_Hearth_Light", type='POINT')
    hearth_data.energy = 95.0
    hearth_data.color = (1.0, 0.45, 0.12)
    hearth_data.shadow_soft_size = 0.35
    hearth_obj = bpy.data.objects.new(name="Oven_Hearth_Light", object_data=hearth_data)
    bpy.context.collection.objects.link(hearth_obj)
    hearth_obj.location = Vector((-0.42, 1.12, 1.25))

    # Soft sunlit window bounce area light
    win_data = bpy.data.lights.new(name="Window_Sun_Bounce", type='AREA')
    win_data.energy = 120.0
    win_data.color = (1.0, 0.92, 0.78)
    win_data.size = 1.6
    win_obj = bpy.data.objects.new(name="Window_Sun_Bounce", object_data=win_data)
    bpy.context.collection.objects.link(win_obj)
    win_obj.location = Vector((-2.05, 0.05, 1.95))
    win_obj.rotation_euler = Euler((math.radians(15), math.radians(-68), math.radians(-12)))

    # 9:16 Portrait Mobile Camera framed on the entire artisan bakery diorama
    cam_data = bpy.data.cameras.new("Portrait_Cam")
    cam_data.lens = 36.0
    cam_obj = bpy.data.objects.new("Portrait_Cam", cam_data)
    bpy.context.collection.objects.link(cam_obj)
    cam_obj.location = Vector((0.35, -5.85, 3.65))
    direction = Vector((0.25, 0.25, 1.05)) - cam_obj.location
    cam_obj.rotation_euler = direction.to_track_quat('-Z', 'Y').to_euler()
    scene.camera = cam_obj

    scene.render.resolution_x = 540
    scene.render.resolution_y = 960
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = 'PNG'


def join_children_to_single_mesh(parent_empty, merged_name):
    """Joins all mesh descendants of a station Empty into one draw-call-optimized mesh!"""
    meshes = [o for o in bpy.data.objects if o.type == 'MESH' and o.parent == parent_empty]
    if not meshes:
        return None
    bpy.ops.object.select_all(action='DESELECT')
    for o in meshes:
        o.select_set(True)
    bpy.context.view_layer.objects.active = meshes[0]
    if len(meshes) > 1:
        bpy.ops.object.join()
    joined = bpy.context.view_layer.objects.active
    joined.name = merged_name
    return joined


def optimize_and_bake_lightmap():
    """
    Merges static bakery stations into draw-call-optimized meshes (~14 total draw calls for locked 60 FPS on Android!),
    creates UVMap + UVLightmap, and bakes Cycles Soft GI Lightmap + Ambient Occlusion in one fast pass!
    """
    # Join static child meshes per logical station so interactive/upgradeable nodes remain cleanly controllable in Three.js
    station_groups = [
        ("Bakery_Architecture", "Station_Architecture"),
        ("Work_Counter", "Station_Work_Counter"),
        ("Flour_Sacks", "Station_Flour_Sacks"),
        ("Oven_Deck_2", "Station_Oven_Deck_2"),
        ("Oven_Deck_3", "Station_Oven_Deck_3"),
        ("Oven_Deck_4", "Station_Oven_Deck_4"),
        ("Wooden_Peel", "Station_Wooden_Peel"),
        ("Dough_Mixer_Hook", "Station_Mixer_Hook"),
        ("Cooling_Rack", "Station_Cooling_Rack"),
        ("Glaze_Sprayer", "Station_Glaze_Sprayer"),
        ("Boxing_Chute", "Station_Boxing_Chute"),
        ("Delivery_Van", "Station_Delivery_Van"),
        ("Brass_Lanterns", "Station_Brass_Lanterns"),
    ]
    for emp_name, target_name in station_groups:
        emp = bpy.data.objects.get(emp_name)
        if emp:
            join_children_to_single_mesh(emp, target_name)

    # Also join non-glass meshes of Oven, Mixer, Proofing Cabinet, Showcase
    for emp_name, target_name in [
        ("Brick_Stone_Oven", "Station_Brick_Oven"),
        ("Dough_Mixer", "Station_Dough_Mixer"),
        ("Proofing_Cabinet", "Station_Proofing_Cabinet"),
        ("Pastry_Showcase", "Station_Pastry_Showcase"),
    ]:
        emp = bpy.data.objects.get(emp_name)
        if not emp:
            continue
        opaque_kids = [
            o for o in bpy.data.objects
            if o.type == 'MESH' and o.parent == emp and 'Glass' not in o.name and 'Ember' not in o.name
        ]
        if opaque_kids:
            bpy.ops.object.select_all(action='DESELECT')
            for o in opaque_kids:
                o.select_set(True)
            bpy.context.view_layer.objects.active = opaque_kids[0]
            if len(opaque_kids) > 1:
                bpy.ops.object.join()
            bpy.context.view_layer.objects.active.name = target_name

    # Merge the 4 primary static baked interior meshes' lightmap UVs cleanly into ONE shared 1024x1024 Cycles GI + AO atlas!
    bake_targets = [
        o for o in bpy.data.objects
        if o.type == 'MESH' and o.name in (
            "Station_Architecture", "Station_Work_Counter", "Station_Brick_Oven", "Station_Pastry_Showcase"
        )
    ]

    # Generate UVMap on all meshes
    bpy.ops.object.select_all(action='DESELECT')
    all_meshes = [o for o in bpy.data.objects if o.type == 'MESH']
    for obj in all_meshes:
        if not obj.data.uv_layers:
            obj.data.uv_layers.new(name='UVMap')
        obj.data.uv_layers.active = obj.data.uv_layers[0]
        obj.select_set(True)
    bpy.context.view_layer.objects.active = all_meshes[0]
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=math.radians(66.0), island_margin=0.015)
    bpy.ops.object.mode_set(mode='OBJECT')

    # Add UVLightmap (TEXCOORD_1) on the 4 hero architectural/furniture meshes and pack into 1 shared atlas
    bpy.ops.object.select_all(action='DESELECT')
    for obj in bake_targets:
        lm_uv = obj.data.uv_layers.new(name='UVLightmap')
        obj.data.uv_layers.active = lm_uv
        obj.select_set(True)
    bpy.context.view_layer.objects.active = bake_targets[0]
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.lightmap_pack(PREF_CONTEXT='SEL_FACES', PREF_PACK_IN_ONE=True, PREF_NEW_UVLAYER=False, PREF_BOX_DIV=12, PREF_MARGIN_DIV=0.16)
    bpy.ops.object.mode_set(mode='OBJECT')

    lm_img = bpy.data.images.new("Bakery_Lightmap", width=1024, height=1024, alpha=False)
    ao_img = bpy.data.images.new("Bakery_AO", width=1024, height=1024, alpha=False)

    bake_nodes = []
    for mat in bpy.data.materials:
        if not mat.use_nodes:
            continue
        nt = mat.node_tree
        img_node = nt.nodes.new('ShaderNodeTexImage')
        img_node.image = lm_img
        img_node.select = True
        nt.nodes.active = img_node
        bake_nodes.append((nt, img_node))

    scene = bpy.context.scene
    scene.cycles.samples = 24
    scene.render.bake.margin = 4
    scene.render.bake.use_clear = True
    scene.render.bake.use_pass_direct = True
    scene.render.bake.use_pass_indirect = True
    scene.render.bake.use_pass_color = False

    print(f"[Bake] Baking Cycles Soft GI Lightmap across {len(bake_targets)} merged hero stations...")
    bpy.ops.object.bake(type='DIFFUSE')
    lm_path = os.path.join(TEX_DIR, "bakery_lightmap.png")
    lm_img.filepath_raw = lm_path
    lm_img.file_format = 'PNG'
    lm_img.save()
    print(f"[Bake] Saved GI lightmap -> {lm_path}")

    for nt, img_node in bake_nodes:
        img_node.image = ao_img
        nt.nodes.active = img_node
    print("[Bake] Baking Cycles Ambient Occlusion (1024x1024)...")
    bpy.ops.object.bake(type='AO')
    ao_path = os.path.join(TEX_DIR, "bakery_ao.png")
    ao_img.filepath_raw = ao_path
    ao_img.file_format = 'PNG'
    ao_img.save()
    print(f"[Bake] Saved AO map -> {ao_path}")

    for nt, img_node in bake_nodes:
        nt.nodes.remove(img_node)
    for obj in bake_targets:
        obj.data.uv_layers.active = obj.data.uv_layers['UVMap']
        obj.data.uv_layers['UVMap'].active_render = True
    print(f"[Optimize] Total exported mesh nodes: {len(all_meshes)}")


def render_qa_preview():
    scene = bpy.context.scene
    scene.cycles.samples = 28
    qa_path = os.path.join(QA_DIR, "bakery_cycles_qa.png")
    scene.render.filepath = qa_path
    print(f"[QA] Rendering Cycles 9:16 preview -> {qa_path}")
    bpy.ops.render.render(write_still=True)


def export_glb():
    # Remove lights & camera from GLB export (Three.js owns dynamic Light/Dark mode lighting!)
    bpy.ops.object.select_all(action='DESELECT')
    for obj in bpy.data.objects:
        if obj.type in ('MESH', 'EMPTY'):
            obj.select_set(True)

    glb_path = os.path.join(MODELS_DIR, "bakery_diorama.glb")
    print(f"[Export] Exporting GLB -> {glb_path}")
    bpy.ops.export_scene.gltf(
        filepath=glb_path,
        export_format='GLB',
        use_selection=True,
        export_apply=True,
        export_texcoords=True,
        export_normals=True,
        export_materials='EXPORT',
        export_lights=False,
        export_cameras=False,
        export_yup=True,
    )
    print(f"[Export] Done! Size: {os.path.getsize(glb_path) / 1024:.1f} KB")


if __name__ == "__main__":
    build_bakery_scene()
    setup_sunlit_lighting_and_camera()
    render_qa_preview()
    optimize_and_bake_lightmap()
    export_glb()
    print("[Pipeline] Bakery Diorama Blender 4.5 build + Cycles bake COMPLETE!")
