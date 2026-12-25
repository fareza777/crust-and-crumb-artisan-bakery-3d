"""
Crust & Crumb: Artisan Bakery 3D — Blender 4.5 Five Recipe-Specific Raw Dough Shapes
Exports public/assets/models/raw_dough_shapes.glb containing 5 sculpted meshes with
UVMap + FLOAT_COLOR ('Col') vertex attributes for the real-time Three.js OvenBakeShader:
  - dough_boule     (Rustic round sourdough dome with 3 diagonal score-slash tracks)
  - dough_baguette  (Slender tapered artisan loaf with 5 diagonal razor-ear tracks)
  - dough_croissant (7-segment laminated curved crescent with fold seams)
  - dough_tart      (18-flute crisp sablé tart shell with recessed center cream well)
  - dough_cake      (Tall bevel-crowned sponge/brioche dome with decorative radial seams)
"""

import os
import math
import bpy
import bmesh
from mathutils import Vector, Matrix

ROOT_DIR = r"E:\Crust and Crumb"
MODELS_DIR = os.path.join(ROOT_DIR, "public", "assets", "models")
os.makedirs(MODELS_DIR, exist_ok=True)


def clear_scene():
    for o in list(bpy.data.objects):
        bpy.data.objects.remove(o, do_unlink=True)
    for m in list(bpy.data.meshes):
        bpy.data.meshes.remove(m, do_unlink=True)
    for mat in list(bpy.data.materials):
        bpy.data.materials.remove(mat, do_unlink=True)


def make_dough_mat():
    mat = bpy.data.materials.new("Mat_Raw_Dough_Shared")
    mat.use_nodes = True
    nt = mat.node_tree
    bsdf = next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED')
    vcol = nt.nodes.new('ShaderNodeVertexColor')
    vcol.layer_name = "Col"
    nt.links.new(vcol.outputs['Color'], bsdf.inputs['Base Color'])
    if 'Roughness' in bsdf.inputs:
        bsdf.inputs['Roughness'].default_value = 0.78
    return mat


def attach_attributes_and_link(name, bm, slash_fn, mat):
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()

    uv_layer = mesh.uv_layers.new(name="UVMap")
    color_attr = mesh.color_attributes.new(name="Col", type='FLOAT_COLOR', domain='CORNER')

    max_z = max((v.co.z for v in mesh.vertices), default=0.16) or 0.16
    for poly in mesh.polygons:
        poly.use_smooth = True
        for loop_idx in poly.loop_indices:
            v = mesh.vertices[mesh.loops[loop_idx].vertex_index]
            x, y, z = v.co.x, v.co.y, v.co.z
            uv_layer.data[loop_idx].uv = ((x / 0.45) + 0.5, (y / 0.45) + 0.5)
            h = max(0.0, min(1.0, z / max_z))
            slash = max(0.0, min(1.0, slash_fn(x, y, z, h)))
            flour = max(0.0, min(1.0, math.sin(h * math.pi) * (1.0 - slash * 0.8)))
            color_attr.data[loop_idx].color = (h, slash, flour, 1.0)

    mesh.validate(verbose=False)
    mesh.materials.append(mat)
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    return obj


def build_dough_boule(mat):
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=36, v_segments=22, radius=0.175)
    for v in bm.verts:
        if v.co.z < -0.02:
            v.co.z = -0.02 + (v.co.z + 0.02) * 0.25
        v.co.x *= 1.12
        v.co.y *= 1.02
        v.co.z = max(0.0, (v.co.z + 0.068) * 0.88)

    def slash_fn(x, y, z, h):
        if h < 0.42:
            return 0.0
        s = 0.0
        for off in (-0.065, 0.0, 0.065):
            d = abs((x * 0.78 + y * 0.62) - off)
            along = abs(-x * 0.62 + y * 0.78)
            if along < 0.115:
                t = max(0.0, 1.0 - d / 0.022)
                taper = max(0.0, 1.0 - (along / 0.115) ** 2)
                s = max(s, t * t * taper)
        return s

    return attach_attributes_and_link("dough_boule", bm, slash_fn, mat)


def build_dough_baguette(mat):
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=42, v_segments=20, radius=0.095)
    for v in bm.verts:
        if v.co.z < -0.01:
            v.co.z = -0.01 + (v.co.z + 0.01) * 0.22
        v.co.x *= 2.85
        v.co.y *= 1.05
        v.co.z = max(0.0, (v.co.z + 0.032) * 1.15)

    def slash_fn(x, y, z, h):
        if h < 0.45:
            return 0.0
        s = 0.0
        for off in (-0.15, -0.075, 0.0, 0.075, 0.15):
            d = abs((x - off) * 0.68 + y * 0.73)
            along = abs(-(x - off) * 0.73 + y * 0.68)
            if along < 0.068:
                t = max(0.0, 1.0 - d / 0.018)
                taper = max(0.0, 1.0 - (along / 0.068) ** 2)
                s = max(s, t * t * taper)
        return s

    return attach_attributes_and_link("dough_baguette", bm, slash_fn, mat)


def build_dough_croissant(mat):
    bm = bmesh.new()
    # 7 overlapping curved laminated butter dough segments
    for i in range(7):
        u = (i / 6.0) * 2.0 - 1.0
        ang = u * 1.08
        rx = math.sin(ang) * 0.19
        ry = (math.cos(ang) - 0.62) * 0.14
        rad = 0.088 * (1.0 - 0.56 * (u * u)) + 0.020
        ret = bmesh.ops.create_uvsphere(bm, u_segments=18, v_segments=12, radius=rad)
        verts = ret['verts']
        bmesh.ops.transform(
            bm,
            matrix=Matrix.Translation(Vector((rx, ry, rad * 0.76))) @ Matrix.Diagonal((1.05, 1.15, 0.88, 1.0)),
            verts=verts,
        )
        for v in verts:
            if v.co.z < 0.0:
                v.co.z = 0.0

    def slash_fn(x, y, z, h):
        # Laminated fold seams along the crescent ridges
        seam = abs(math.sin(x * 34.0))
        return max(0.0, (1.0 - seam) * 0.85) if h > 0.35 else 0.0

    return attach_attributes_and_link("dough_croissant", bm, slash_fn, mat)


def build_dough_tart(mat):
    bm = bmesh.new()
    # Fluted crisp sablé tart shell with recessed creamy cavity
    segs = 36
    rings = 10
    outer_r = 0.185
    inner_r = 0.150
    wall_h = 0.082

    ring_verts = []
    # Build bottom center -> outer rim -> fluted top wall -> inner cavity
    profiles = [
        (0.02, 0.002, 0.0),
        (0.10, 0.002, 0.0),
        (outer_r * 0.90, 0.004, 0.006),
        (outer_r, wall_h * 0.55, 0.012),
        (outer_r * 1.04, wall_h, 0.014),
        (inner_r, wall_h * 0.96, 0.008),
        (inner_r * 0.94, wall_h * 0.48, 0.0),
        (inner_r * 0.62, wall_h * 0.50, 0.0),
        (inner_r * 0.25, wall_h * 0.54, 0.0),
    ]
    for r_base, z_val, flute_amp in profiles:
        row = []
        for s in range(segs):
            th = (s / segs) * math.pi * 2.0
            flute = math.cos(th * 18.0) * flute_amp
            r = r_base + flute
            row.append(bm.verts.new((math.cos(th) * r, math.sin(th) * r, z_val)))
        ring_verts.append(row)

    for ri in range(len(ring_verts) - 1):
        a = ring_verts[ri]
        b = ring_verts[ri + 1]
        for s in range(segs):
            sn = (s + 1) % segs
            bm.faces.new((a[s], a[sn], b[sn], b[s]))
    # Cap center cavity & bottom
    bm.faces.new(ring_verts[-1])
    bm.faces.new(list(reversed(ring_verts[0])))

    def slash_fn(x, y, z, h):
        r = math.hypot(x, y)
        # Inner cream swirl area lights up as player pipes circular swirl!
        if r < 0.138 and z > 0.025:
            th = math.atan2(y, x)
            swirl = 0.5 + 0.5 * math.sin(r * 75.0 - th * 3.0)
            return swirl * 0.92
        return 0.0

    return attach_attributes_and_link("dough_tart", bm, slash_fn, mat)


def build_dough_cake(mat):
    bm = bmesh.new()
    # Plump celebration sponge & piped rosette crown
    bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=32, radius1=0.175, radius2=0.170, depth=0.135)
    bmesh.ops.transform(bm, matrix=Matrix.Translation(Vector((0, 0, 0.068))), verts=list(bm.verts))
    ret = bmesh.ops.create_uvsphere(bm, u_segments=28, v_segments=14, radius=0.168)
    bmesh.ops.transform(
        bm,
        matrix=Matrix.Translation(Vector((0, 0, 0.135))) @ Matrix.Diagonal((1.0, 1.0, 0.36, 1.0)),
        verts=ret['verts'],
    )

    def slash_fn(x, y, z, h):
        r = math.hypot(x, y)
        if h > 0.68:
            th = math.atan2(y, x)
            rosette = 0.5 + 0.5 * math.cos(th * 8.0) * math.sin(r * 35.0)
            return max(0.0, rosette * 0.85)
        return 0.0

    return attach_attributes_and_link("dough_cake", bm, slash_fn, mat)


if __name__ == "__main__":
    clear_scene()
    mat = make_dough_mat()
    root = bpy.data.objects.new("Raw_Dough_Shapes_Root", None)
    bpy.context.collection.objects.link(root)

    for builder in (build_dough_boule, build_dough_baguette, build_dough_croissant, build_dough_tart, build_dough_cake):
        obj = builder(mat)
        obj.parent = root

    out_path = os.path.join(MODELS_DIR, "raw_dough_shapes.glb")
    bpy.ops.export_scene.gltf(
        filepath=out_path,
        export_format='GLB',
        export_texcoords=True,
        export_normals=True,
        export_materials='EXPORT',
        export_yup=True,
    )
    print(f"[Raw Dough Shapes] Exported 5 sculpted dough meshes -> {out_path} ({os.path.getsize(out_path)/1024:.1f} KB)")
