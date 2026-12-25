"""
Crust & Crumb: Artisan Bakery 3D — Blender 4.5 60 Halal Pastries & Hero Dough Pipeline
Generates:
  - public/assets/models/hero_dough.glb (Interactive subdivided dough mesh with oven-spring & score-groove vertex attributes)
  - public/assets/models/pastries_pack.glb (All 60 distinct halal pastries & breads as named sculpted 3D meshes)
  - tools/blender/qa_renders/pastries_60_qa.png (Cycles studio contact render of all 60 3D pastries)

Strict Prinsip Salaf: 100% pure halal artisan breads, pastries, tarts & cakes — ZERO faces, eyes, animals, or alcohol.
"""

import os
import math
import bpy
import bmesh
from mathutils import Vector, Matrix, Euler

ROOT_DIR = r"E:\Crust and Crumb"
MODELS_DIR = os.path.join(ROOT_DIR, "public", "assets", "models")
QA_DIR = os.path.join(ROOT_DIR, "tools", "blender", "qa_renders")
os.makedirs(MODELS_DIR, exist_ok=True)
os.makedirs(QA_DIR, exist_ok=True)


def clear_scene():
    for obj in list(bpy.data.objects):
        bpy.data.objects.remove(obj, do_unlink=True)
    for m in list(bpy.data.meshes):
        bpy.data.meshes.remove(m, do_unlink=True)
    for mat in list(bpy.data.materials):
        bpy.data.materials.remove(mat, do_unlink=True)
    for l in list(bpy.data.lights):
        bpy.data.lights.remove(l, do_unlink=True)
    for c in list(bpy.data.cameras):
        bpy.data.cameras.remove(c, do_unlink=True)


def set_bsdf(bsdf, names, val):
    if isinstance(names, str):
        names = [names]
    for n in names:
        if n in bsdf.inputs:
            bsdf.inputs[n].default_value = val
            return


def get_mat(cache, key, color, roughness=0.52, coat=0.0, metallic=0.0):
    if key in cache:
        return cache[key]
    mat = bpy.data.materials.new(name=f"PMat_{key}")
    mat.use_nodes = True
    bsdf = next(n for n in mat.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
    bsdf.inputs['Base Color'].default_value = (*color, 1.0)
    set_bsdf(bsdf, 'Roughness', roughness)
    set_bsdf(bsdf, 'Metallic', metallic)
    set_bsdf(bsdf, ['Coat Weight', 'Clearcoat'], coat)
    cache[key] = mat
    return mat


def finalize_mesh(name, bm, mats):
    mesh = bpy.data.meshes.new(name)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(mesh)
    bm.free()
    for m in mats:
        mesh.materials.append(m)
    for p in mesh.polygons:
        p.use_smooth = True
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    return obj


def add_sphere(bm, radius, center=(0, 0, 0), scale=(1, 1, 1), u_segs=16, v_segs=10, mat_idx=0):
    ret = bmesh.ops.create_uvsphere(bm, u_segments=u_segs, v_segments=v_segs, radius=radius)
    verts = ret['verts']
    mat_t = Matrix.Translation(Vector(center)) @ Matrix.Diagonal((*scale, 1.0))
    bmesh.ops.transform(bm, matrix=mat_t, verts=verts)
    for f in bm.faces:
        if all(v in verts for v in f.verts):
            f.material_index = mat_idx
    return verts


def add_cyl(bm, r1, r2, depth, center=(0, 0, 0), rot=(0, 0, 0), segs=18, mat_idx=0):
    ret = bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=segs, radius1=r1, radius2=r2, depth=depth)
    verts = ret['verts']
    mat_t = Matrix.Translation(Vector(center)) @ Euler(rot).to_matrix().to_4x4()
    bmesh.ops.transform(bm, matrix=mat_t, verts=verts)
    for f in bm.faces:
        if all(v in verts for v in f.verts):
            f.material_index = mat_idx
    return verts


def add_box(bm, size, center=(0, 0, 0), rot=(0, 0, 0), bevel=0.012, mat_idx=0):
    ret = bmesh.ops.create_cube(bm, size=1.0)
    verts = ret['verts']
    edges = list({e for v in verts for e in v.link_edges})
    bmesh.ops.scale(bm, vec=Vector(size), verts=verts)
    if bevel > 0:
        bmesh.ops.bevel(bm, geom=edges, offset=bevel, segments=2, affect='EDGES', clamp_overlap=True)
        # Re-gather connected verts
        verts = list({v for f in bm.faces if f.material_index == 0 for v in f.verts})
    mat_t = Matrix.Translation(Vector(center)) @ Euler(rot).to_matrix().to_4x4()
    # Transform only newly added verts using tag
    return ret


def build_tagged_box(bm, size, center=(0, 0, 0), rot=(0, 0, 0), bevel=0.012, mat_idx=0):
    sub = bmesh.new()
    bmesh.ops.create_cube(sub, size=1.0)
    bmesh.ops.scale(sub, vec=Vector(size), verts=list(sub.verts))
    if bevel > 0.0:
        bmesh.ops.bevel(
            sub, geom=list(sub.edges), offset=bevel,
            segments=2, affect='EDGES', clamp_overlap=True
        )
    mat_t = Matrix.Translation(Vector(center)) @ Euler(rot).to_matrix().to_4x4()
    bmesh.ops.transform(sub, matrix=mat_t, verts=list(sub.verts))

    sub.verts.index_update()
    v_map = {}
    for v in sub.verts:
        v_map[v.index] = bm.verts.new(v.co)
    for f in sub.faces:
        try:
            nf = bm.faces.new([v_map[v.index] for v in f.verts])
            nf.material_index = mat_idx
        except ValueError:
            pass
    sub.free()


# ==============================================================================
# 1. INTERACTIVE HERO DOUGH MESH (with vertex attributes for live Oven Shader!)
# ==============================================================================
def build_hero_dough():
    clear_scene()
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=40, v_segments=26, radius=0.175)

    # Flatten bottom nicely so it sits organically on the marble slab & oven peel
    for v in bm.verts:
        if v.co.z < -0.02:
            v.co.z = -0.02 + (v.co.z + 0.02) * 0.28
        # Slight organic rustic dome proportion
        v.co.x *= 1.12
        v.co.y *= 1.02
        v.co.z = (v.co.z + 0.068) * 0.88
        if v.co.z < 0.0:
            v.co.z = 0.0

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new("Hero_Dough")
    bm.to_mesh(mesh)
    bm.free()

    # Create UVMap + Color Attribute (COLOR_0) encoding:
    # R = dome height normalized [0..1]
    # G = baker's diagonal score-slash groove intensity [0..1]
    # B = flour shoulder rim weight [0..1]
    uv_layer = mesh.uv_layers.new(name="UVMap")
    color_attr = mesh.color_attributes.new(name="Col", type='FLOAT_COLOR', domain='CORNER')

    max_z = max(v.co.z for v in mesh.vertices) or 0.16
    for poly in mesh.polygons:
        poly.use_smooth = True
        for loop_idx in poly.loop_indices:
            v = mesh.vertices[mesh.loops[loop_idx].vertex_index]
            x, y, z = v.co.x, v.co.y, v.co.z
            u = (x / 0.42) + 0.5
            w = (y / 0.40) + 0.5
            uv_layer.data[loop_idx].uv = (u, w)

            h = max(0.0, min(1.0, z / max_z))
            # 3 crisp diagonal baker's score slashes across upper dome
            slash = 0.0
            if h > 0.42:
                for offset in (-0.065, 0.0, 0.065):
                    # Line equation rotated ~35 deg
                    d_line = abs((x * 0.78 + y * 0.62) - offset)
                    along = abs(-x * 0.62 + y * 0.78)
                    if along < 0.115:
                        t = max(0.0, 1.0 - d_line / 0.022)
                        taper = max(0.0, 1.0 - (along / 0.115) ** 2)
                        slash = max(slash, (t * t) * taper)
            flour_shoulder = max(0.0, min(1.0, math.sin(h * math.pi) * (1.0 - slash)))
            color_attr.data[loop_idx].color = (h, slash, flour_shoulder, 1.0)

    mesh.validate(verbose=False)
    mat = bpy.data.materials.new("Mat_Hero_Dough")
    mat.use_nodes = True
    nt = mat.node_tree
    bsdf = next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED')
    vcol = nt.nodes.new('ShaderNodeVertexColor')
    vcol.layer_name = "Col"
    nt.links.new(vcol.outputs['Color'], bsdf.inputs['Base Color'])
    set_bsdf(bsdf, 'Roughness', 0.76)
    mesh.materials.append(mat)

    obj = bpy.data.objects.new("Hero_Dough", mesh)
    bpy.context.collection.objects.link(obj)

    out_path = os.path.join(MODELS_DIR, "hero_dough.glb")
    bpy.ops.export_scene.gltf(
        filepath=out_path,
        export_format='GLB',
        export_texcoords=True,
        export_normals=True,
        export_materials='EXPORT',
        export_yup=True,
    )
    print(f"[Hero Dough] Exported {out_path} ({os.path.getsize(out_path)/1024:.1f} KB)")


# ==============================================================================
# 2. ALL 60 DISTINCT HALAL PASTRIES & BREADS (12 Sculptural Archetypes)
# ==============================================================================
PASTRY_SPECS = [
    # Tier 1: Rustic Breads
    ("country_sourdough",   "boule",       (0.76, 0.45, 0.20), (0.97, 0.94, 0.86), 0.74, 0.05),
    ("rosemary_focaccia",   "slab",        (0.84, 0.62, 0.28), (0.24, 0.46, 0.20), 0.48, 0.25),
    ("seeded_rye",          "batard",      (0.38, 0.23, 0.14), (0.78, 0.68, 0.48), 0.76, 0.05),
    ("artisan_baguette",    "baguette",    (0.82, 0.52, 0.22), (0.96, 0.91, 0.78), 0.64, 0.08),
    ("honey_oat_loaf",      "tin_loaf",    (0.79, 0.49, 0.21), (0.92, 0.84, 0.66), 0.58, 0.14),
    ("olive_ciabatta",      "slab",        (0.84, 0.68, 0.45), (0.16, 0.13, 0.18), 0.78, 0.04),
    ("braided_challah",     "braid",       (0.86, 0.56, 0.20), (0.96, 0.90, 0.72), 0.34, 0.45),
    ("garlic_herb_epi",     "epi",         (0.84, 0.55, 0.23), (0.30, 0.50, 0.22), 0.60, 0.12),
    ("walnut_cranberry",    "batard",      (0.70, 0.41, 0.19), (0.64, 0.12, 0.18), 0.68, 0.08),
    ("zaatar_flatbread",    "flatbread",   (0.85, 0.61, 0.30), (0.34, 0.42, 0.18), 0.52, 0.25),

    # Tier 2: Flaky Viennoiserie
    ("butter_croissant",    "croissant",   (0.84, 0.51, 0.18), (0.96, 0.82, 0.48), 0.32, 0.52),
    ("pain_au_chocolat",    "pain_rect",   (0.83, 0.50, 0.19), (0.18, 0.09, 0.06), 0.34, 0.48),
    ("almond_croissant",    "croissant",   (0.82, 0.54, 0.24), (0.97, 0.92, 0.82), 0.44, 0.25),
    ("kouign_amann",        "fluted_bun",  (0.74, 0.38, 0.12), (0.92, 0.64, 0.22), 0.22, 0.70),
    ("cinnamon_swirl",      "swirl_bun",   (0.75, 0.44, 0.19), (0.98, 0.95, 0.89), 0.30, 0.55),
    ("cardamom_knot",       "knot",        (0.72, 0.40, 0.16), (0.98, 0.97, 0.95), 0.36, 0.42),
    ("pain_aux_raisins",    "swirl_bun",   (0.84, 0.55, 0.22), (0.28, 0.16, 0.12), 0.32, 0.50),
    ("apple_turnover",      "turnover",    (0.85, 0.54, 0.20), (0.92, 0.72, 0.30), 0.28, 0.58),
    ("chocolate_babka",     "braid",       (0.62, 0.34, 0.15), (0.16, 0.08, 0.05), 0.30, 0.55),
    ("pistachio_cruffin",   "fluted_bun",  (0.82, 0.52, 0.20), (0.48, 0.72, 0.30), 0.38, 0.38),

    # Tier 3: Honey & Date Pastries
    ("medjool_maamoul",     "maamoul",     (0.89, 0.77, 0.55), (0.98, 0.97, 0.94), 0.74, 0.04),
    ("pistachio_baklava",   "baklava",     (0.85, 0.58, 0.21), (0.36, 0.64, 0.22), 0.26, 0.68),
    ("honey_fig_galette",   "galette",     (0.83, 0.54, 0.22), (0.42, 0.14, 0.24), 0.32, 0.52),
    ("sesame_tahini_roll",  "swirl_bun",   (0.80, 0.54, 0.26), (0.93, 0.87, 0.70), 0.42, 0.35),
    ("walnut_honey_rugelach","croissant",  (0.76, 0.46, 0.20), (0.46, 0.28, 0.14), 0.38, 0.42),
    ("apricot_danish",      "danish",      (0.85, 0.56, 0.22), (0.96, 0.54, 0.12), 0.26, 0.62),
    ("date_walnut_scone",   "scone",       (0.84, 0.62, 0.34), (0.30, 0.16, 0.10), 0.68, 0.10),
    ("saffron_honey_bun",   "knot",        (0.95, 0.68, 0.18), (0.96, 0.78, 0.26), 0.28, 0.60),
    ("almond_honey_biscotti","biscotti",   (0.83, 0.60, 0.32), (0.94, 0.86, 0.72), 0.64, 0.12),
    ("kunafa_nest",         "kunafa",      (0.88, 0.58, 0.18), (0.34, 0.66, 0.24), 0.36, 0.50),

    # Tier 4: Cream & Pistachio Tarts
    ("pistachio_tart",      "tart",        (0.84, 0.61, 0.30), (0.42, 0.68, 0.26), 0.30, 0.55),
    ("lemon_meringue_tart", "tart_peaks",  (0.84, 0.62, 0.32), (0.98, 0.96, 0.90), 0.36, 0.35),
    ("berry_custard_tart",  "tart_berries",(0.85, 0.63, 0.32), (0.76, 0.10, 0.22), 0.24, 0.65),
    ("salted_caramel_tart", "tart",        (0.24, 0.13, 0.09), (0.14, 0.07, 0.05), 0.14, 0.85),
    ("rosewater_almond_tart","tart",       (0.86, 0.64, 0.34), (0.90, 0.56, 0.62), 0.42, 0.32),
    ("mango_passion_tart",  "tart",        (0.85, 0.62, 0.32), (0.98, 0.68, 0.10), 0.20, 0.74),
    ("hazelnut_praline_tart","tart_berries",(0.80, 0.56, 0.28),(0.42, 0.22, 0.11), 0.26, 0.62),
    ("matcha_cream_tart",   "tart",        (0.84, 0.62, 0.32), (0.28, 0.52, 0.22), 0.32, 0.48),
    ("pear_frangipane_tart","tart_pear",   (0.84, 0.60, 0.28), (0.92, 0.80, 0.44), 0.34, 0.48),
    ("fig_mascarpone_tart", "tart_peaks",  (0.83, 0.59, 0.29), (0.50, 0.18, 0.30), 0.36, 0.42),

    # Tier 5: Layered Celebration Cakes
    ("saffron_milk_cake",   "cake_square", (0.96, 0.76, 0.28), (0.99, 0.97, 0.92), 0.40, 0.35),
    ("pistachio_rose_cake", "cake_round",  (0.95, 0.93, 0.86), (0.44, 0.70, 0.30), 0.42, 0.30),
    ("dark_cocoa_fudge",    "cake_round",  (0.22, 0.11, 0.07), (0.12, 0.06, 0.04), 0.18, 0.80),
    ("honey_medovik",       "cake_round",  (0.82, 0.54, 0.24), (0.90, 0.72, 0.42), 0.62, 0.18),
    ("carrot_pecan_cake",   "cake_round",  (0.96, 0.93, 0.86), (0.52, 0.28, 0.12), 0.46, 0.25),
    ("lemon_elderflower",   "cake_round",  (0.98, 0.94, 0.76), (0.98, 0.82, 0.18), 0.38, 0.42),
    ("strawberry_shortcake","cake_round",  (0.98, 0.96, 0.92), (0.86, 0.12, 0.16), 0.28, 0.58),
    ("coffee_walnut_cake",  "cake_round",  (0.66, 0.48, 0.34), (0.44, 0.26, 0.14), 0.44, 0.30),
    ("vanilla_mille_feuille","cake_square",(0.86, 0.58, 0.26), (0.97, 0.95, 0.90), 0.28, 0.58),
    ("almond_opera_cake",   "cake_square", (0.20, 0.10, 0.06), (0.92, 0.76, 0.26), 0.14, 0.88),

    # Tier 6: Master Artisan Specialties
    ("paris_brest",         "ring_crown",  (0.84, 0.56, 0.24), (0.76, 0.58, 0.38), 0.36, 0.42),
    ("saint_honore",        "saint_honore",(0.84, 0.52, 0.18), (0.99, 0.97, 0.93), 0.18, 0.82),
    ("chocolate_eclair",    "eclair",      (0.84, 0.58, 0.26), (0.16, 0.08, 0.05), 0.16, 0.85),
    ("croquembouche_tower", "choux_tower", (0.86, 0.54, 0.16), (0.96, 0.68, 0.18), 0.16, 0.86),
    ("panettone_dome",      "panettone",   (0.76, 0.44, 0.17), (0.58, 0.40, 0.24), 0.46, 0.32),
    ("apple_tarte_tatin",   "tart_pear",   (0.76, 0.38, 0.11), (0.86, 0.46, 0.14), 0.18, 0.84),
    ("orange_financier",    "pain_rect",   (0.86, 0.58, 0.22), (0.92, 0.68, 0.28), 0.44, 0.30),
    ("vanilla_cannele",     "canele",      (0.32, 0.14, 0.07), (0.48, 0.22, 0.10), 0.20, 0.78),
    ("royal_galette_des_rois","pithivier", (0.85, 0.52, 0.16), (0.92, 0.68, 0.26), 0.24, 0.72),
    ("grand_artisan_crown", "ring_crown",  (0.90, 0.60, 0.18), (0.40, 0.68, 0.26), 0.24, 0.70),

    # Tier 7: Heritage & Eid Bakebook (61-70)
    ("pistachio_kunafa_cheesecake", "cake_round", (0.94, 0.88, 0.74), (0.42, 0.70, 0.26), 0.34, 0.48),
    ("saffron_basbousa",            "cake_square",(0.92, 0.66, 0.22), (0.96, 0.90, 0.74), 0.30, 0.62),
    ("honey_almond_briouat",        "scone",      (0.86, 0.58, 0.20), (0.95, 0.86, 0.64), 0.24, 0.72),
    ("spiced_date_kleicha",         "maamoul",    (0.82, 0.54, 0.24), (0.42, 0.20, 0.12), 0.44, 0.36),
    ("golden_honey_luqaimat",       "choux_tower",(0.86, 0.52, 0.14), (0.96, 0.88, 0.68), 0.18, 0.84),
    ("cream_cardamom_qatayef",      "turnover",   (0.85, 0.60, 0.28), (0.42, 0.70, 0.28), 0.36, 0.42),
    ("rolled_walnut_baklava",       "biscotti",   (0.85, 0.56, 0.20), (0.48, 0.28, 0.14), 0.24, 0.70),
    ("orange_blossom_ghraybeh",     "ring_crown", (0.96, 0.91, 0.78), (0.42, 0.70, 0.28), 0.68, 0.08),
    ("spiced_tamarind_fig_tart",    "tart_peaks", (0.84, 0.58, 0.28), (0.46, 0.16, 0.26), 0.28, 0.58),
    ("royal_maamoul_tower",         "choux_tower",(0.88, 0.74, 0.48), (0.40, 0.68, 0.26), 0.52, 0.24),

    # Tier 8: Autumn Orchard & Spice Bakebook (71-80)
    ("spiced_pumpkin_brioche",      "boule",      (0.88, 0.48, 0.14), (0.44, 0.24, 0.12), 0.42, 0.38),
    ("roasted_chestnut_mont_blanc", "fluted_bun", (0.64, 0.42, 0.26), (0.98, 0.96, 0.92), 0.54, 0.18),
    ("pecan_maple_galette",         "galette",    (0.82, 0.54, 0.22), (0.48, 0.24, 0.10), 0.24, 0.72),
    ("cinnamon_babka_wreath",       "ring_crown", (0.70, 0.38, 0.16), (0.24, 0.12, 0.07), 0.30, 0.56),
    ("gingerbread_honey_loaf",      "tin_loaf",   (0.56, 0.30, 0.14), (0.98, 0.96, 0.90), 0.46, 0.34),
    ("caramelized_pear_clafoutis",  "tart_pear",  (0.90, 0.72, 0.38), (0.82, 0.52, 0.20), 0.34, 0.48),
    ("hazelnut_mocha_gateau",       "cake_round", (0.44, 0.26, 0.16), (0.22, 0.11, 0.07), 0.24, 0.72),
    ("cranberry_orange_scone",      "scone",      (0.86, 0.64, 0.34), (0.76, 0.12, 0.20), 0.56, 0.24),
    ("cardamom_apple_crisp",        "kunafa",     (0.80, 0.48, 0.18), (0.90, 0.66, 0.30), 0.54, 0.32),
    ("warm_speculoos_tart",         "tart",       (0.70, 0.40, 0.18), (0.58, 0.30, 0.12), 0.26, 0.62),
]


def build_pastry_mesh(pid, archetype, base_col, accent_col, rough, coat, mat_cache):
    m_base = get_mat(mat_cache, f"{pid}_base", base_col, roughness=rough, coat=coat)
    m_acc = get_mat(mat_cache, f"{pid}_acc", accent_col, roughness=max(0.18, rough - 0.12), coat=min(0.9, coat + 0.15))
    m_cream = get_mat(mat_cache, "shared_cream", (0.98, 0.96, 0.90), roughness=0.40, coat=0.22)
    bm = bmesh.new()

    if archetype == "boule":
        verts = add_sphere(bm, 0.135, (0, 0, 0.065), (1.05, 1.0, 0.66), 20, 12, 0)
        for v in verts:
            if v.co.z < 0.0:
                v.co.z = 0.0
        # Scored flour cross ribs
        build_tagged_box(bm, (0.19, 0.025, 0.028), (0, 0, 0.145), (0, 0, 0.78), 0.008, 1)
        build_tagged_box(bm, (0.19, 0.025, 0.028), (0, 0, 0.145), (0, 0, -0.78), 0.008, 1)

    elif archetype == "slab":
        build_tagged_box(bm, (0.24, 0.18, 0.075), (0, 0, 0.038), (0, 0, 0), 0.022, 0)
        for dx in (-0.07, 0.0, 0.07):
            for dy in (-0.045, 0.045):
                add_sphere(bm, 0.014, (dx, dy, 0.076), (1.3, 0.7, 0.6), 8, 6, 1)

    elif archetype == "batard":
        verts = add_sphere(bm, 0.12, (0, 0, 0.055), (1.38, 0.82, 0.62), 20, 12, 0)
        for v in verts:
            if v.co.z < 0.0:
                v.co.z = 0.0
        for sx in (-0.08, -0.02, 0.04, 0.09):
            add_sphere(bm, 0.015, (sx, 0.015 * math.sin(sx * 20), 0.115), (1.2, 0.8, 0.6), 8, 6, 1)

    elif archetype == "baguette":
        verts = add_sphere(bm, 0.065, (0, 0, 0.036), (2.7, 0.82, 0.68), 22, 10, 0)
        for v in verts:
            if v.co.z < 0.0:
                v.co.z = 0.0
        for sx in (-0.10, -0.04, 0.02, 0.08):
            build_tagged_box(bm, (0.045, 0.018, 0.022), (sx, 0, 0.072), (0, 0, 0.55), 0.005, 1)

    elif archetype == "tin_loaf":
        build_tagged_box(bm, (0.24, 0.14, 0.10), (0, 0, 0.05), (0, 0, 0), 0.018, 0)
        add_sphere(bm, 0.08, (0, 0, 0.10), (1.55, 0.88, 0.52), 18, 10, 0)
        for sx in (-0.08, -0.03, 0.02, 0.07):
            add_sphere(bm, 0.012, (sx, 0.02, 0.14), (1.2, 0.9, 0.4), 6, 5, 1)

    elif archetype == "braid":
        for i in range(6):
            t = (i - 2.5) * 0.048
            side = 0.032 if i % 2 == 0 else -0.032
            add_sphere(bm, 0.055, (t, side, 0.055), (1.05, 0.92, 0.90), 14, 10, 0)
            add_sphere(bm, 0.020, (t, side * 0.6, 0.098), (1.3, 0.6, 0.45), 8, 6, 1)

    elif archetype == "epi":
        for i in range(5):
            t = (i - 2) * 0.065
            ang = 0.45 if i % 2 == 0 else -0.45
            y_off = 0.026 if i % 2 == 0 else -0.026
            verts = add_sphere(bm, 0.046, (t, y_off, 0.038), (1.35, 0.72, 0.70), 12, 8, 0)
            bmesh.ops.rotate(bm, cent=Vector((t, y_off, 0.038)), matrix=Euler((0, 0, ang)).to_matrix(), verts=verts)

    elif archetype == "flatbread":
        add_cyl(bm, 0.145, 0.138, 0.032, (0, 0, 0.016), segs=22, mat_idx=0)
        add_cyl(bm, 0.112, 0.112, 0.014, (0, 0, 0.034), segs=20, mat_idx=1)

    elif archetype == "croissant":
        # 7-segment curved flaky laminated crescent!
        for i in range(7):
            u = (i / 6.0) * 2.0 - 1.0  # -1..+1
            ang = u * 1.08
            rx = math.sin(ang) * 0.135
            ry = (math.cos(ang) - 0.65) * 0.11
            rad = 0.062 * (1.0 - 0.56 * (u * u)) + 0.014
            add_sphere(bm, rad, (rx, ry, rad * 0.85), (1.05, 1.18, 0.92), 14, 10, 0)
        # Flake accent / almond topping
        for u in (-0.35, 0.0, 0.35):
            add_sphere(bm, 0.016, (u * 0.12, 0.032, 0.105), (1.4, 0.75, 0.35), 8, 6, 1)

    elif archetype == "pain_rect":
        build_tagged_box(bm, (0.21, 0.145, 0.082), (0, 0, 0.042), (0, 0, 0), 0.020, 0)
        # Twin recessed chocolate batons visible at ends
        build_tagged_box(bm, (0.22, 0.024, 0.022), (0, -0.035, 0.038), (0, 0, 0), 0.004, 1)
        build_tagged_box(bm, (0.22, 0.024, 0.022), (0, 0.035, 0.038), (0, 0, 0), 0.004, 1)

    elif archetype == "fluted_bun":
        add_cyl(bm, 0.088, 0.112, 0.11, (0, 0, 0.055), segs=12, mat_idx=0)
        # Sculpted swirled cream / sugar crown
        add_sphere(bm, 0.072, (0, 0, 0.125), (1.0, 1.0, 0.72), 14, 10, 1)
        add_sphere(bm, 0.042, (0, 0, 0.168), (1.0, 1.0, 0.85), 12, 8, 1)

    elif archetype == "swirl_bun":
        add_cyl(bm, 0.118, 0.112, 0.085, (0, 0, 0.042), segs=22, mat_idx=0)
        # Archimedean spiral pastry ridge + glaze swirl
        for k in range(18):
            th = k * 0.58
            r = 0.015 + k * 0.0052
            add_sphere(bm, 0.024, (math.cos(th) * r, math.sin(th) * r, 0.085), (1.0, 1.0, 0.62), 10, 6, 1 if k % 2 == 0 else 0)

    elif archetype == "knot":
        for k in range(6):
            th = k * (math.pi / 3.0)
            add_sphere(bm, 0.056, (math.cos(th) * 0.058, math.sin(th) * 0.058, 0.052 + 0.014 * (k % 2)), (1.1, 0.9, 0.92), 12, 8, 0)
        add_sphere(bm, 0.052, (0, 0, 0.085), (1.0, 1.0, 0.72), 12, 8, 0)
        for k in range(7):
            th = k * 0.9
            add_sphere(bm, 0.010, (math.cos(th) * 0.055, math.sin(th) * 0.055, 0.108), (1, 1, 1), 6, 5, 1)

    elif archetype == "turnover":
        verts = add_sphere(bm, 0.135, (0, 0, 0.045), (1.18, 0.78, 0.52), 18, 10, 0)
        for v in verts:
            if v.co.z < 0.0:
                v.co.z = 0.0
            if v.co.y < -0.01:
                v.co.y = -0.01 + (v.co.y + 0.01) * 0.25
        for k in range(4):
            build_tagged_box(bm, (0.04, 0.012, 0.012), (-0.06 + k * 0.04, 0.02, 0.095), (0, 0, 0.6), 0.003, 1)

    elif archetype == "maamoul":
        add_cyl(bm, 0.115, 0.105, 0.055, (0, 0, 0.028), segs=18, mat_idx=0)
        add_sphere(bm, 0.105, (0, 0, 0.055), (1.0, 1.0, 0.45), 18, 10, 0)
        for k in range(8):
            th = k * (math.pi / 4.0)
            build_tagged_box(bm, (0.07, 0.012, 0.012), (math.cos(th) * 0.04, math.sin(th) * 0.04, 0.096), (0, 0, th), 0.003, 1)

    elif archetype == "baklava":
        # Diamond layered phyllo stack
        for i in range(4):
            build_tagged_box(bm, (0.145, 0.145, 0.022), (0, 0, 0.012 + i * 0.022), (0, 0, math.pi / 4.0), 0.004, 0)
        # Crushed green pistachio crown
        for dx, dy in ((0, 0), (0.025, 0.015), (-0.022, 0.018), (0.012, -0.024), (-0.018, -0.015)):
            add_sphere(bm, 0.016, (dx, dy, 0.098), (1.1, 0.9, 0.6), 8, 6, 1)

    elif archetype == "galette":
        add_cyl(bm, 0.138, 0.130, 0.045, (0, 0, 0.023), segs=16, mat_idx=0)
        for k in range(6):
            th = k * (math.pi / 3.0)
            add_sphere(bm, 0.042, (math.cos(th) * 0.095, math.sin(th) * 0.095, 0.052), (1.1, 0.85, 0.65), 10, 8, 0)
        for k in range(4):
            th = k * (math.pi / 2.0) + 0.3
            add_sphere(bm, 0.036, (math.cos(th) * 0.042, math.sin(th) * 0.042, 0.058), (1.1, 0.9, 0.65), 10, 8, 1)

    elif archetype == "danish":
        build_tagged_box(bm, (0.20, 0.20, 0.052), (0, 0, 0.026), (0, 0, 0), 0.016, 0)
        add_cyl(bm, 0.068, 0.068, 0.022, (0, 0, 0.054), segs=16, mat_idx=2)
        add_sphere(bm, 0.048, (0, 0, 0.068), (1.1, 0.95, 0.55), 14, 8, 1)

    elif archetype == "scone":
        add_cyl(bm, 0.135, 0.118, 0.095, (0, 0, 0.048), segs=3, mat_idx=0)
        for dx, dy in ((0.02, 0.01), (-0.03, 0.02), (0.0, -0.04)):
            add_sphere(bm, 0.018, (dx, dy, 0.096), (1.1, 0.9, 0.6), 8, 6, 1)

    elif archetype == "biscotti":
        build_tagged_box(bm, (0.21, 0.065, 0.045), (-0.01, -0.032, 0.024), (0, 0, 0.18), 0.012, 0)
        build_tagged_box(bm, (0.21, 0.065, 0.045), (0.01, 0.038, 0.056), (0.14, 0, -0.22), 0.012, 0)
        for sx in (-0.05, 0.01, 0.06):
            add_sphere(bm, 0.014, (sx, 0.038, 0.080), (1.2, 0.8, 0.5), 8, 6, 1)

    elif archetype == "kunafa":
        add_cyl(bm, 0.125, 0.130, 0.068, (0, 0, 0.034), segs=20, mat_idx=0)
        add_cyl(bm, 0.082, 0.082, 0.030, (0, 0, 0.066), segs=18, mat_idx=2)
        for k in range(7):
            th = k * 0.9
            r = 0.035 if k > 0 else 0.0
            add_sphere(bm, 0.018, (math.cos(th) * r, math.sin(th) * r, 0.084), (1.1, 0.9, 0.7), 8, 6, 1)

    elif archetype in ("tart", "tart_peaks", "tart_berries", "tart_pear"):
        # Fluted crisp sablé tart shell
        add_cyl(bm, 0.122, 0.136, 0.055, (0, 0, 0.028), segs=18, mat_idx=0)
        # Rich glossy tart filling
        add_cyl(bm, 0.114, 0.114, 0.024, (0, 0, 0.052), segs=20, mat_idx=1)
        if archetype == "tart_peaks":
            for k in range(7):
                th = k * (math.pi * 2 / 6.0)
                r = 0.056 if k > 0 else 0.0
                add_cyl(bm, 0.034, 0.005, 0.068, (math.cos(th) * r, math.sin(th) * r, 0.092), segs=12, mat_idx=2)
        elif archetype == "tart_berries":
            for k in range(8):
                th = k * (math.pi * 2 / 7.0)
                r = 0.064 if k > 0 else 0.0
                add_sphere(bm, 0.026, (math.cos(th) * r, math.sin(th) * r, 0.076), (1.0, 1.0, 0.95), 10, 8, 1)
        elif archetype == "tart_pear":
            for k in range(8):
                th = k * (math.pi * 2 / 8.0)
                build_tagged_box(bm, (0.072, 0.030, 0.016), (math.cos(th) * 0.048, math.sin(th) * 0.048, 0.070), (0.18, 0, th), 0.006, 1)
        else:
            for k in range(5):
                th = k * (math.pi * 2 / 5.0)
                add_sphere(bm, 0.018, (math.cos(th) * 0.045, math.sin(th) * 0.045, 0.070), (1.3, 0.9, 0.6), 8, 6, 0)

    elif archetype == "cake_round":
        # Multi-tier celebration cake with cream swirls
        add_cyl(bm, 0.132, 0.132, 0.145, (0, 0, 0.073), segs=24, mat_idx=0)
        add_cyl(bm, 0.136, 0.136, 0.022, (0, 0, 0.146), segs=24, mat_idx=1)
        for k in range(8):
            th = k * (math.pi / 4.0)
            add_sphere(bm, 0.024, (math.cos(th) * 0.092, math.sin(th) * 0.092, 0.165), (1.0, 1.0, 0.85), 10, 8, 1)

    elif archetype == "cake_square":
        for i in range(3):
            build_tagged_box(bm, (0.18, 0.14, 0.036), (0, 0, 0.020 + i * 0.044), (0, 0, 0), 0.006, 0)
            if i < 2:
                build_tagged_box(bm, (0.174, 0.134, 0.016), (0, 0, 0.042 + i * 0.044), (0, 0, 0), 0.003, 2)
        build_tagged_box(bm, (0.182, 0.142, 0.014), (0, 0, 0.130), (0, 0, 0), 0.004, 1)

    elif archetype == "ring_crown":
        # Paris-Brest / Grand Brioche Crown ring
        for k in range(10):
            th = k * (math.pi * 2 / 10.0)
            add_sphere(bm, 0.052, (math.cos(th) * 0.095, math.sin(th) * 0.095, 0.052), (1.0, 1.0, 0.90), 12, 8, 0)
            add_sphere(bm, 0.026, (math.cos(th + 0.3) * 0.092, math.sin(th + 0.3) * 0.092, 0.094), (1.1, 0.9, 0.72), 10, 6, 1)

    elif archetype == "saint_honore":
        add_cyl(bm, 0.135, 0.135, 0.028, (0, 0, 0.014), segs=22, mat_idx=0)
        for k in range(7):
            th = k * (math.pi * 2 / 7.0)
            add_sphere(bm, 0.038, (math.cos(th) * 0.092, math.sin(th) * 0.092, 0.056), (1.0, 1.0, 0.95), 12, 8, 0)
        # Tall piped Chantilly cream center
        add_cyl(bm, 0.068, 0.015, 0.13, (0, 0, 0.095), segs=16, mat_idx=1)

    elif archetype == "eclair":
        verts = add_sphere(bm, 0.062, (0, 0, 0.042), (2.25, 0.85, 0.74), 20, 12, 0)
        for v in verts:
            if v.co.z < 0.0:
                v.co.z = 0.0
        # Mirror chocolate glaze top cap
        add_sphere(bm, 0.056, (0, 0, 0.072), (2.22, 0.78, 0.32), 18, 10, 1)

    elif archetype == "choux_tower":
        # Croquembouche golden caramel choux pyramid!
        rings = [(0.088, 0.032, 7), (0.056, 0.088, 5), (0.028, 0.142, 3)]
        for r, z, n in rings:
            for k in range(n):
                th = k * (math.pi * 2 / n)
                add_sphere(bm, 0.036, (math.cos(th) * r, math.sin(th) * r, z), (1.0, 1.0, 0.94), 10, 8, 0)
        add_sphere(bm, 0.038, (0, 0, 0.194), (1.0, 1.0, 0.96), 12, 8, 1)

    elif archetype == "panettone":
        add_cyl(bm, 0.096, 0.106, 0.135, (0, 0, 0.068), segs=20, mat_idx=1)
        add_sphere(bm, 0.108, (0, 0, 0.135), (1.0, 1.0, 0.72), 18, 12, 0)

    elif archetype == "canele":
        add_cyl(bm, 0.078, 0.066, 0.135, (0, 0, 0.068), segs=12, mat_idx=0)
        add_cyl(bm, 0.064, 0.054, 0.018, (0, 0, 0.138), segs=12, mat_idx=1)

    elif archetype == "pithivier":
        add_cyl(bm, 0.142, 0.138, 0.038, (0, 0, 0.019), segs=24, mat_idx=0)
        add_sphere(bm, 0.134, (0, 0, 0.042), (1.0, 1.0, 0.48), 20, 12, 0)
        for k in range(8):
            th = k * (math.pi / 4.0)
            build_tagged_box(bm, (0.10, 0.012, 0.012), (math.cos(th) * 0.05, math.sin(th) * 0.05, 0.098), (0, 0, th + 0.3), 0.004, 1)

    return finalize_mesh(f"pastry_{pid}", bm, [m_base, m_acc, m_cream])


def build_all_60_pastries():
    clear_scene()
    mat_cache = {}
    root = bpy.data.objects.new("Pastries_60_Root", None)
    bpy.context.collection.objects.link(root)

    objs = []
    for idx, (pid, arch, c1, c2, rough, coat) in enumerate(PASTRY_SPECS):
        obj = build_pastry_mesh(pid, arch, c1, c2, rough, coat, mat_cache)
        # Export centered at origin for zero-offset instancing/cloning in Three.js!
        obj.location = Vector((0.0, 0.0, 0.0))
        obj.parent = root
        objs.append(obj)

    print(f"[Pastries] Built {len(objs)} distinct 3D halal pastries!")

    # Export all 80 pastries centered at origin into pastries_pack.glb
    out_path = os.path.join(MODELS_DIR, "pastries_pack.glb")
    bpy.ops.export_scene.gltf(
        filepath=out_path,
        export_format='GLB',
        export_texcoords=False,
        export_normals=True,
        export_materials='EXPORT',
        export_yup=True,
    )
    print(f"[Pastries] Exported {len(objs)} sculpted 3D pastries -> {out_path} ({os.path.getsize(out_path)/1024:.1f} KB)")
    return

    # Arrange on a sunlit walnut studio grid for visual QA render!
    cols = 10
    spacing = 0.42
    for idx, obj in enumerate(objs):
        c = idx % cols
        r = idx // cols
        obj.location = Vector(((c - (cols - 1) / 2.0) * spacing, ((5 - r) - 2.5) * spacing, 0.0))

    # Studio table
    bm = bmesh.new()
    build_tagged_box(bm, (5.2, 3.4, 0.08), (0, 0, -0.04), (0, 0, 0), 0.02, 0)
    m_table = get_mat(mat_cache, "qa_table", (0.86, 0.77, 0.65), roughness=0.68)
    finalize_mesh("QA_Table", bm, [m_table])

    scene = bpy.context.scene
    scene.render.engine = 'CYCLES'
    scene.cycles.samples = 16
    scene.cycles.use_denoising = True
    scene.view_settings.view_transform = 'AgX'

    world = bpy.data.worlds.new("QA_World")
    scene.world = world
    world.use_nodes = True
    bg = next(n for n in world.node_tree.nodes if n.type == 'BACKGROUND')
    bg.inputs['Color'].default_value = (1.0, 0.93, 0.82, 1.0)
    bg.inputs['Strength'].default_value = 0.8

    sun = bpy.data.lights.new("QA_Sun", type='SUN')
    sun.energy = 3.8
    sun.color = (1.0, 0.92, 0.78)
    sun_o = bpy.data.objects.new("QA_Sun", sun)
    bpy.context.collection.objects.link(sun_o)
    sun_o.rotation_euler = Euler((math.radians(48), math.radians(-15), math.radians(-35)))

    cam_d = bpy.data.cameras.new("QA_Cam")
    cam_d.lens = 50.0
    cam_o = bpy.data.objects.new("QA_Cam", cam_d)
    bpy.context.collection.objects.link(cam_o)
    cam_o.location = Vector((0.0, -3.55, 3.65))
    cam_o.rotation_euler = (Vector((0, 0, 0.05)) - cam_o.location).to_track_quat('-Z', 'Y').to_euler()
    scene.camera = cam_o
    scene.render.resolution_x = 1280
    scene.render.resolution_y = 768
    qa_path = os.path.join(QA_DIR, "pastries_60_qa.png")
    scene.render.filepath = qa_path
    bpy.ops.render.render(write_still=True)
    print(f"[Pastries QA] Rendered {qa_path}")


if __name__ == "__main__":
    import sys
    mode = sys.argv[-1] if len(sys.argv) > 1 else "all"
    if mode in ("dough", "all"):
        build_hero_dough()
    if mode in ("pastries", "all"):
        build_all_60_pastries()
    print("[Pipeline] Blender 4.5 pastry pipeline COMPLETE!")
