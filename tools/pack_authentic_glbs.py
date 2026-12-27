import copy
import io
import json
import math
import os
import struct
import numpy as np
from PIL import Image, ImageDraw, ImageEnhance

BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
MODELS_DIR = os.path.join(BASE_DIR, "public/models")
UNITS_DIR = os.path.join(MODELS_DIR, "units")
RAW_DIR = "/tmp/parvaaz_raw"
os.makedirs(MODELS_DIR, exist_ok=True)
os.makedirs(UNITS_DIR, exist_ok=True)


def write_glb_chunks(filepath, gltf_dict, bin_bytes):
    pad_b = (4 - (len(bin_bytes) % 4)) % 4
    if pad_b:
        bin_bytes = bin_bytes + (b"\x00" * pad_b)
    gltf_dict["buffers"] = [{"byteLength": len(bin_bytes)}]

    json_bytes = json.dumps(gltf_dict, separators=(",", ":")).encode("utf-8")
    pad_j = (4 - (len(json_bytes) % 4)) % 4
    if pad_j:
        json_bytes = json_bytes + (b" " * pad_j)

    total = 12 + 8 + len(json_bytes) + 8 + len(bin_bytes)
    with open(filepath, "wb") as f:
        f.write(struct.pack("<III", 0x46546C67, 2, total))
        f.write(struct.pack("<II", len(json_bytes), 0x4E4F534A))
        f.write(json_bytes)
        f.write(struct.pack("<II", len(bin_bytes), 0x004E4942))
        f.write(bin_bytes)
    print(f"  -> Wrote {os.path.relpath(filepath, BASE_DIR)} ({total / 1024 / 1024:.2f} MB)")


def read_glb_chunks(filepath):
    raw = open(filepath, "rb").read()
    clen, _ = struct.unpack_from("<II", raw, 12)
    gltf = json.loads(raw[20:20 + clen])
    blen, _ = struct.unpack_from("<II", raw, 20 + clen)
    b = raw[28 + clen:28 + clen + blen]
    return gltf, b


def resize_png_bytes(img_path, max_dim=1024, flip_green=False):
    img = Image.open(img_path)
    if flip_green:
        # DirectX (MSFS ASOBO_normal_map_convention) -> OpenGL (Three.js) Y-up normal map!
        img = img.convert("RGBA") if img.mode == "RGBA" else img.convert("RGB")
        arr = np.array(img)
        arr[:, :, 1] = 255 - arr[:, :, 1]
        img = Image.fromarray(arr)
    if max(img.size) > max_dim:
        w, h = img.size
        scale = max_dim / float(max(w, h))
        img = img.resize((max(1, int(w * scale)), max(1, int(h * scale))), Image.Resampling.LANCZOS)
    buf = io.BytesIO()
    img.save(buf, format="PNG", optimize=True)
    return buf.getvalue()


def pack_external_gltf_to_glb(gltf_path, bin_path, out_glb_path, tex_dir=None, max_tex=1024, is_msfs_j20=False):
    """
    Packs external .gltf + .bin + PNG textures into a single self-contained binary .glb,
    downsampling 4K textures to crisp 1024x1024 for fast GPU upload & <6MB Git-safe file sizes!
    """
    gltf = json.load(open(gltf_path))
    raw_bin = bytearray(open(bin_path, "rb").read())

    # Strip non-standard MSFS ASOBO extensions so Three.js GLTFLoader parses cleanly without warnings
    gltf.pop("extensionsUsed", None)
    gltf.pop("extensionsRequired", None)
    gltf.pop("extensions", None)
    for m in gltf.get("materials", []):
        m.pop("extensions", None)
        mname = (m.get("name") or "").lower()
        if is_msfs_j20 and ("$regno" in mname or "canopy.environment" in mname):
            # Make MSFS dynamic tail-number placeholder quad invisible
            m["alphaMode"] = "BLEND"
            m.setdefault("pbrMetallicRoughness", {})["baseColorFactor"] = [1.0, 1.0, 1.0, 0.0]

    if is_msfs_j20:
        # Tag J-20 gear & wheel-blur nodes for retractable gear [G] and collapse MSFS helper boxes (Canopy_Env, REGNO)!
        for nd in gltf.get("nodes", []):
            nd.pop("extensions", None)
            nm = (nd.get("name") or "")
            nml = nm.lower()
            if any(k in nml for k in ["wheel_blur", "regno", "canopy_env", "fx_"]):
                nd["scale"] = [0.0, 0.0, 0.0]
            elif any(k in nml for k in ["gear_", "taxi_lamp"]):
                nd["name"] = nm + "_landingOn"
            elif "canopy_ext" in nml or "canopy_int" in nml or nm == "Canopy":
                nd["name"] = nm + "_canopy"

        # Wrap existing scene root nodes in a +90° Y rotation wrapper so +Z MSFS nose -> +X (matching bohmerang convention!)
        sc_idx = gltf.get("scene", 0)
        old_roots = gltf["scenes"][sc_idx]["nodes"]
        wrap_idx = len(gltf["nodes"])
        s45 = math.sin(math.pi / 4.0)
        c45 = math.cos(math.pi / 4.0)

        # Transplant UV-textured 3D cockpit interior (`cockpit_2`) inside J-20's teardrop canopy (+X nose space: x=+6.05m, y=+0.74m, z=0)
        ck_pos, ck_nrm, ck_uv, ck_inds, ck_png = extract_f16_cockpit_primitives()
        ck_ctr = 0.5 * (ck_pos.min(axis=0) + ck_pos.max(axis=0))
        ck_pos = (ck_pos - ck_ctr) * 0.96 + np.array([6.05, 0.74, 0.0], dtype=np.float32)

        def append_raw_bv(data_bytes, target=None):
            pad = (4 - (len(raw_bin) % 4)) % 4
            if pad:
                raw_bin.extend(b"\x00" * pad)
            off = len(raw_bin)
            raw_bin.extend(data_bytes)
            d = {"buffer": 0, "byteOffset": off, "byteLength": len(data_bytes)}
            if target:
                d["target"] = target
            gltf["bufferViews"].append(d)
            return len(gltf["bufferViews"]) - 1

        bvp = append_raw_bv(ck_pos.astype(np.float32).tobytes(), 34962)
        bvn = append_raw_bv(ck_nrm.astype(np.float32).tobytes(), 34962)
        bvu = append_raw_bv(ck_uv.astype(np.float32).tobytes(), 34962)
        bvi = append_raw_bv(ck_inds.astype(np.uint32).tobytes(), 34963)
        bv_ck_img = append_raw_bv(ck_png)

        ap = len(gltf["accessors"])
        gltf["accessors"].append({
            "bufferView": bvp, "componentType": 5126, "count": len(ck_pos), "type": "VEC3",
            "min": ck_pos.min(0).tolist(), "max": ck_pos.max(0).tolist(),
        })
        an = len(gltf["accessors"])
        gltf["accessors"].append({"bufferView": bvn, "componentType": 5126, "count": len(ck_nrm), "type": "VEC3"})
        au = len(gltf["accessors"])
        gltf["accessors"].append({"bufferView": bvu, "componentType": 5126, "count": len(ck_uv), "type": "VEC2"})
        ai = len(gltf["accessors"])
        gltf["accessors"].append({"bufferView": bvi, "componentType": 5125, "count": len(ck_inds), "type": "SCALAR"})

        ck_img_idx = len(gltf["images"])
        gltf["images"].append({"bufferView": bv_ck_img, "mimeType": "image/png"})
        ck_tex_idx = len(gltf["textures"])
        gltf["textures"].append({"source": ck_img_idx})
        ck_mat_idx = len(gltf["materials"])
        gltf["materials"].append({
            "name": "J20_Cockpit_PBR",
            "doubleSided": True,
            "pbrMetallicRoughness": {
                "baseColorTexture": {"index": ck_tex_idx},
                "metallicFactor": 0.25,
                "roughnessFactor": 0.65,
            },
        })
        ck_mesh_idx = len(gltf["meshes"])
        gltf["meshes"].append({
            "name": "cockpit_2",
            "primitives": [{"attributes": {"POSITION": ap, "NORMAL": an, "TEXCOORD_0": au}, "indices": ai, "material": ck_mat_idx}],
        })
        ck_node_idx = len(gltf["nodes"])
        gltf["nodes"].append({"name": "J20_cockpit_2", "mesh": ck_mesh_idx})

        wrap_idx = len(gltf["nodes"])
        gltf["nodes"].append({
            "name": "J20_OrientationRoot",
            "rotation": [0.0, s45, 0.0, c45],
            "children": old_roots,
        })
        gltf["scenes"][sc_idx]["nodes"] = [wrap_idx, ck_node_idx]

    base_folder = os.path.dirname(gltf_path)
    img_cache = {}
    for im in gltf.get("images", []):
        im.pop("extensions", None)
        uri = im.pop("uri", None)
        if not uri:
            continue
        cand1 = os.path.join(base_folder, uri)
        cand2 = os.path.join(tex_dir or base_folder, os.path.basename(uri))
        src_img = cand1 if os.path.exists(cand1) else cand2
        if not os.path.exists(src_img):
            # Case-insensitive fallback
            bn = os.path.basename(uri).lower()
            for fn in os.listdir(tex_dir or base_folder):
                if fn.lower() == bn:
                    src_img = os.path.join(tex_dir or base_folder, fn)
                    break

        is_norm = "norm" in os.path.basename(src_img).lower() and is_msfs_j20
        cache_key = (src_img, is_norm)
        if cache_key not in img_cache:
            png_bytes = resize_png_bytes(src_img, max_dim=max_tex, flip_green=is_norm)
            pad = (4 - (len(raw_bin) % 4)) % 4
            if pad:
                raw_bin.extend(b"\x00" * pad)
            offset = len(raw_bin)
            raw_bin.extend(png_bytes)
            bv_idx = len(gltf["bufferViews"])
            gltf["bufferViews"].append({
                "buffer": 0,
                "byteOffset": offset,
                "byteLength": len(png_bytes),
            })
            img_cache[cache_key] = bv_idx

        im["bufferView"] = img_cache[cache_key]
        im["mimeType"] = "image/png"

    for b in gltf.get("buffers", []):
        b.pop("uri", None)

    write_glb_chunks(out_glb_path, gltf, bytes(raw_bin))


def build_j35_from_sculpted_f35():
    """
    Adapts bohmerang's 22,778-triangle artist-sculpted F-35 PBR model into the twin-engine
    Shenyang J-35A Gyrfalcon:
      - Keeps full 5,710-vertex 3D cockpit, DSI caret intakes, panel rivets, and landing gear
      - Elongates airframe fineness ratio (+7.5% sleek 17.3m profile) & smooths dorsal spine behind canopy
      - Re-sculpts single aft exhaust tailcone into twin WS-19 lateral engine nacelles
      - Re-grades airframe PBR baseColor texture into PLAAF low-observable silver-slate RAM livery
    """
    src_path = os.path.join(MODELS_DIR, "f-35.glb")
    gltf, raw_b = read_glb_chunks(src_path)
    buf = bytearray(raw_b)

    accs = gltf["accessors"]
    bvs = gltf["bufferViews"]

    # 1. Re-sculpt airframe mesh[0] vertices (in local mesh coords: X=-56.8..+100.5 nose, Y=-65.8..+65.8 span, Z=-26.7 top..+13.3 belly)
    airframe_mesh = gltf["meshes"][0]
    for prim in airframe_mesh["primitives"]:
        pa = accs[prim["attributes"]["POSITION"]]
        pbv = bvs[pa["bufferView"]]
        poff = pbv.get("byteOffset", 0) + pa.get("byteOffset", 0)
        pstride = pbv.get("byteStride", 12)
        cnt = pa["count"]

        vmin = np.array([1e9, 1e9, 1e9], dtype=np.float64)
        vmax = np.array([-1e9, -1e9, -1e9], dtype=np.float64)

        for i in range(cnt):
            vx, vy, vz = struct.unpack_from("<fff", buf, poff + i * pstride)
            # Sleeker 17.3m J-35 fineness ratio along X
            vx_new = vx * 1.075
            vy_new = vy
            vz_new = vz

            # Smooth humpbacked J-35 dorsal spine behind canopy (X in [0..52], |Y| < 10, dorsal Z < -6)
            if -5.0 < vx < 54.0 and abs(vy) < 10.5 and vz < -5.5:
                spine_t = math.sin(math.pi * ((vx + 5.0) / 59.0))
                lat_t = math.cos(0.5 * math.pi * (abs(vy) / 10.5))
                vz_new -= 1.85 * spine_t * lat_t  # Lift dorsal spine slightly (-Z is UP!)

            # Re-sculpt aft single central nozzle (X < -32, |Y| < 14) into twin WS-19 lateral engine nacelles!
            if vx < -28.0 and abs(vy) < 15.5 and vz > -11.0:
                aft_t = min(1.0, (-28.0 - vx) / 24.0)
                # Twin nacelle centers at Y = ±5.6 (0.58m in world scale), pinch centerline Y ~ 0
                center_pinch = math.exp(-((vy / 3.2) ** 2))
                lobe_swell = math.exp(-(((abs(vy) - 5.8) / 3.8) ** 2))
                vy_new = vy * (1.0 + 0.24 * aft_t)
                # Pinch centerline tunnel between twin WS-19 nozzles
                vz_new = vz * (1.0 - 0.34 * aft_t * center_pinch + 0.14 * aft_t * lobe_swell)

            struct.pack_into("<fff", buf, poff + i * pstride, vx_new, vy_new, vz_new)
            vmin = np.minimum(vmin, [vx_new, vy_new, vz_new])
            vmax = np.maximum(vmax, [vx_new, vy_new, vz_new])

        pa["min"] = vmin.tolist()
        pa["max"] = vmax.tolist()

    # Also match X-scale 1.075 on canopy, cockpit, and gear so canopy & cockpit fit seamlessly!
    for mi in range(1, len(gltf["meshes"])):
        for prim in gltf["meshes"][mi]["primitives"]:
            pa = accs[prim["attributes"]["POSITION"]]
            pbv = bvs[pa["bufferView"]]
            poff = pbv.get("byteOffset", 0) + pa.get("byteOffset", 0)
            pstride = pbv.get("byteStride", 12)
            vmin = np.array([1e9, 1e9, 1e9], dtype=np.float64)
            vmax = np.array([-1e9, -1e9, -1e9], dtype=np.float64)
            for i in range(pa["count"]):
                vx, vy, vz = struct.unpack_from("<fff", buf, poff + i * pstride)
                vx *= 1.075
                struct.pack_into("<fff", buf, poff + i * pstride, vx, vy, vz)
                vmin = np.minimum(vmin, [vx, vy, vz])
                vmax = np.maximum(vmax, [vx, vy, vz])
            pa["min"] = vmin.tolist()
            pa["max"] = vmax.tolist()

    # 2. Re-grade embedded baseColor PNG texture to Shenyang J-35A cool silver-graphite PLAAF RAM finish!
    mat0 = gltf["materials"][0]
    bc_tex_idx = mat0["pbrMetallicRoughness"]["baseColorTexture"]["index"]
    img_idx = gltf["textures"][bc_tex_idx]["source"]
    im_def = gltf["images"][img_idx]
    ibv = bvs[im_def["bufferView"]]
    img_bytes = bytes(buf[ibv["byteOffset"]:ibv["byteOffset"] + ibv["byteLength"]])
    pil_im = Image.open(io.BytesIO(img_bytes)).convert("RGBA")
    arr = np.array(pil_im, dtype=np.float32)
    # Shift warm US gunship grey toward cool metallic PLAAF J-35A silver-slate RAM coat while preserving 100% of rivets & panel detail
    lum = 0.299 * arr[:, :, 0] + 0.587 * arr[:, :, 1] + 0.114 * arr[:, :, 2]
    arr[:, :, 0] = np.clip(lum * 1.04 + 6.0, 0, 255)
    arr[:, :, 1] = np.clip(lum * 1.09 + 10.0, 0, 255)
    arr[:, :, 2] = np.clip(lum * 1.17 + 16.0, 0, 255)
    out_io = io.BytesIO()
    Image.fromarray(arr.astype(np.uint8), mode="RGBA").save(out_io, format="PNG", optimize=True)
    new_png = out_io.getvalue()

    pad = (4 - (len(buf) % 4)) % 4
    if pad:
        buf.extend(b"\x00" * pad)
    new_off = len(buf)
    buf.extend(new_png)
    new_bv_idx = len(bvs)
    bvs.append({"buffer": 0, "byteOffset": new_off, "byteLength": len(new_png)})
    im_def["bufferView"] = new_bv_idx
    im_def["mimeType"] = "image/png"

    write_glb_chunks(os.path.join(MODELS_DIR, "j-35.glb"), gltf, bytes(buf))


def extract_f16_cockpit_primitives():
    """Extracts the artist-modeled, UV-textured 3D cockpit interior + PBR textures from f-16.glb for transplanting into OBJ fighters!"""
    gltf, raw_b = read_glb_chunks(os.path.join(MODELS_DIR, "f-16.glb"))
    accs, bvs = gltf["accessors"], gltf["bufferViews"]
    # In f-16.glb, mesh[2] is F-16-cockpit_2 (5,781 textured vertices!)
    prim = gltf["meshes"][2]["primitives"][0]
    pa = accs[prim["attributes"]["POSITION"]]
    na = accs[prim["attributes"]["NORMAL"]]
    ua = accs[prim["attributes"]["TEXCOORD_0"]]
    ia = accs[prim["indices"]]

    def read_acc(acc, comps, dtype):
        bv = bvs[acc["bufferView"]]
        off = bv.get("byteOffset", 0) + acc.get("byteOffset", 0)
        stride = bv.get("byteStride", comps * np.dtype(dtype).itemsize)
        item_sz = comps * np.dtype(dtype).itemsize
        if stride == item_sz:
            return np.frombuffer(raw_b, dtype=dtype, count=acc["count"] * comps, offset=off).reshape(-1, comps).copy()
        out = np.zeros((acc["count"], comps), dtype=dtype)
        fmt = "<" + ("f" if dtype == np.float32 else ("H" if dtype == np.uint16 else "I")) * comps
        for i in range(acc["count"]):
            out[i] = struct.unpack_from(fmt, raw_b, off + i * stride)
        return out

    pos = read_acc(pa, 3, np.float32)
    nrm = read_acc(na, 3, np.float32)
    uv = read_acc(ua, 2, np.float32)
    idx_dtype = np.uint16 if ia["componentType"] == 5123 else np.uint32
    inds = read_acc(ia, 1, idx_dtype).reshape(-1).astype(np.uint32)

    # Transform F-16 cockpit from F-16 raw mesh coords (X=+39..+71 nose, Y=-5.8..+5.8 right/left, Z=-11.6..+1.9 negative-up)
    # into 1:1 meters (+X nose, +Y up, +Z right wing):
    # Recall F-16 node transform +90° X maps (x, y, z) -> (x, -z, y), times scale 0.105!
    pos_m = np.stack([pos[:, 0] * 0.105, -pos[:, 2] * 0.105, pos[:, 1] * 0.105], axis=-1)
    nrm_m = np.stack([nrm[:, 0], -nrm[:, 2], nrm[:, 1]], axis=-1)

    # Extract F-16 airframe baseColor PNG for cockpit instruments/seat UV texture!
    mat = gltf["materials"][prim["material"]]
    tex_src = gltf["textures"][mat["pbrMetallicRoughness"]["baseColorTexture"]["index"]]["source"]
    ibv = bvs[gltf["images"][tex_src]["bufferView"]]
    ck_png = raw_b[ibv["byteOffset"]:ibv["byteOffset"] + ibv["byteLength"]]
    return pos_m, nrm_m, uv, inds, ck_png


def parse_obj_with_crease_normals(obj_path, crease_deg=44.0, rotate_to_plus_x_nose=False, subdivide_passes=0):
    """
    Loads an artist-modeled Wavefront .obj mesh, optionally applies 1 pass of midpoint/PN smoothing
    for lower-poly meshes (like j10.obj), and computes sharp-edge-preserving crease-angle vertex normals!
    """
    raw_v = []
    faces = []
    for line in open(obj_path, errors="ignore"):
        if line.startswith("v "):
            p = line.split()
            x, y, z = float(p[1]), float(p[2]), float(p[3])
            if rotate_to_plus_x_nose:
                # Tacview OBJ has -Z nose, +Y up, +X right wing -> rotate -90° around Y so +X is nose, +Y is up, +Z is right wing!
                raw_v.append([-z, y, x])
            else:
                # Ground / support units keep Three.js native -Z forward, +Y up, +X right!
                raw_v.append([x, y, z])
        elif line.startswith("f "):
            toks = line.split()[1:]
            v_ids = [int(t.split("/")[0]) - 1 for t in toks]
            for k in range(1, len(v_ids) - 1):
                faces.append((v_ids[0], v_ids[k], v_ids[k + 1]))

    verts = np.array(raw_v, dtype=np.float64)
    tris = np.array(faces, dtype=np.int32)

    # Optional PN-Triangle / curved-surface subdivision for coarse meshes (turns 2.3k tris -> 9.4k silky-smooth tris!)
    for _ in range(subdivide_passes):
        # Compute smooth vertex normals first for PN-style curvature lift
        v0, v1, v2 = verts[tris[:, 0]], verts[tris[:, 1]], verts[tris[:, 2]]
        fn = np.cross(v1 - v0, v2 - v0)
        vn = np.zeros_like(verts)
        np.add.at(vn, tris[:, 0], fn)
        np.add.at(vn, tris[:, 1], fn)
        np.add.at(vn, tris[:, 2], fn)
        nl = np.maximum(np.linalg.norm(vn, axis=1, keepdims=True), 1e-9)
        vn /= nl

        edge_mid = {}
        verts_list = verts.tolist()

        def get_mid(a, b):
            key = (a, b) if a < b else (b, a)
            if key in edge_mid:
                return edge_mid[key]
            pa, pb = verts[a], verts[b]
            na, nb = vn[a], vn[b]
            mid = 0.5 * (pa + pb)
            # Gentle PN-curvature push only on smooth curved edges (cos > 0.72), keeping sharp wing edges razor-straight!
            if float(np.dot(na, nb)) > 0.72:
                edge_vec = pb - pa
                proj = (np.dot(edge_vec, na) * na - np.dot(edge_vec, nb) * nb) * 0.08
                mid = mid - proj
            idx = len(verts_list)
            verts_list.append(mid.tolist())
            edge_mid[key] = idx
            return idx

        new_tris = []
        for (a, b, c) in tris:
            ab = get_mid(int(a), int(b))
            bc = get_mid(int(b), int(c))
            ca = get_mid(int(c), int(a))
            new_tris.extend([
                (a, ab, ca),
                (b, bc, ab),
                (c, ca, bc),
                (ab, bc, ca),
            ])
        verts = np.array(verts_list, dtype=np.float64)
        tris = np.array(new_tris, dtype=np.int32)

    # Crease-angle smooth normal calculation
    cos_thresh = math.cos(math.radians(crease_deg))
    v0, v1, v2 = verts[tris[:, 0]], verts[tris[:, 1]], verts[tris[:, 2]]
    fn_raw = np.cross(v1 - v0, v2 - v0)
    fn_len = np.maximum(np.linalg.norm(fn_raw, axis=1, keepdims=True), 1e-12)
    fn_unit = fn_raw / fn_len

    # Weld coincident vertex positions (within 1mm) so adjacent OBJ groups share smooth normals across seams!
    quant = np.round(verts * 1000.0).astype(np.int64)
    pos_buckets = {}
    vert_to_faces = [[] for _ in range(len(verts))]
    pos_key_per_vert = []
    for vi in range(len(verts)):
        k = (int(quant[vi, 0]), int(quant[vi, 1]), int(quant[vi, 2]))
        pos_key_per_vert.append(k)
        pos_buckets.setdefault(k, [])

    for fi, (a, b, c) in enumerate(tris):
        pos_buckets[pos_key_per_vert[a]].append(fi)
        pos_buckets[pos_key_per_vert[b]].append(fi)
        pos_buckets[pos_key_per_vert[c]].append(fi)

    out_pos = []
    out_nrm = []
    out_uv = []
    out_idx = []

    xmin, xmax = float(verts[:, 0].min()), float(verts[:, 0].max())
    zmin, zmax = float(verts[:, 2].min()), float(verts[:, 2].max())

    for fi in range(len(tris)):
        f_n = fn_unit[fi]
        tri_verts = tris[fi]
        for local_k in range(3):
            vi = int(tri_verts[local_k])
            p = verts[vi]
            adj_faces = pos_buckets[pos_key_per_vert[vi]]
            acc_n = np.zeros(3, dtype=np.float64)
            for af in adj_faces:
                if float(np.dot(f_n, fn_unit[af])) >= cos_thresh:
                    acc_n += fn_raw[af]
            nl = np.linalg.norm(acc_n)
            n_final = (acc_n / nl) if nl > 1e-11 else f_n

            # Non-degenerate aerospace tri-planar UV mapping
            u_c = float(np.clip((p[0] - xmin) / max(0.2, xmax - xmin), 0.005, 0.995))
            v_c = float(np.clip((p[2] - zmin) / max(0.2, zmax - zmin) + p[1] * 0.035, 0.005, 0.995))
            out_idx.append(len(out_pos))
            out_pos.append(p.tolist())
            out_nrm.append(n_final.tolist())
            out_uv.append([u_c, v_c])

    return (
        np.array(out_pos, dtype=np.float32),
        np.array(out_nrm, dtype=np.float32),
        np.array(out_uv, dtype=np.float32),
        np.array(out_idx, dtype=np.uint32),
    )


def build_fighter_from_authentic_obj(obj_path, out_glb_path, canopy_box, ck_target_center, pbr_scheme, subdivide=0):
    """
    Packs an authentic artist-sculpted fighter OBJ (JF-17 Thunder or Chengdu J-10C) into a studio PBR .glb:
      - Separates canopy faces into a clearcoat tinted `canopy_glass` mesh
      - Transplants a real 5,781-vertex UV-textured 3D cockpit interior (`cockpit_2`) inside the canopy!
      - Applies 1024x1024 weathered aerospace PBR Albedo + Normal + MetallicRoughness maps
    """
    from build_multinational_glbs import bake_aircraft_pbr_textures

    pos, nrm, uv, idx = parse_obj_with_crease_normals(
        obj_path, crease_deg=44.0, rotate_to_plus_x_nose=True, subdivide_passes=subdivide
    )
    tris = idx.reshape(-1, 3)

    # Split triangles inside canopy_box (x_rear..x_front, y_min..y_max, |z| < z_half) into `canopy_glass`!
    xr, xf, ymin, ymax, zhalf = canopy_box
    air_tris = []
    can_tris = []
    for t in tris:
        c = (pos[t[0]] + pos[t[1]] + pos[t[2]]) / 3.0
        n_avg = (nrm[t[0]] + nrm[t[1]] + nrm[t[2]]) / 3.0
        if xr <= c[0] <= xf and ymin <= c[1] <= ymax and abs(c[2]) <= zhalf and n_avg[1] > 0.15:
            can_tris.append(t)
        else:
            air_tris.append(t)

    # Real 3D Cockpit Interior transplanted & scaled cleanly inside the canopy!
    ck_pos, ck_nrm, ck_uv, ck_inds, ck_png = extract_f16_cockpit_primitives()
    ck_center = 0.5 * (ck_pos.min(axis=0) + ck_pos.max(axis=0))
    ck_pos = (ck_pos - ck_center) * ck_target_center[3] + np.array(ck_target_center[:3], dtype=np.float32)

    alb_png, norm_png, mr_png = bake_aircraft_pbr_textures(pbr_scheme)

    bin_chunks = []
    bvs = []
    accs = []

    def add_buf(b_data, target=None):
        off = sum(len(c) for c in bin_chunks)
        bin_chunks.append(b_data)
        pad = (4 - (len(b_data) % 4)) % 4
        if pad:
            bin_chunks.append(b"\x00" * pad)
        d = {"buffer": 0, "byteOffset": off, "byteLength": len(b_data)}
        if target:
            d["target"] = target
        bvs.append(d)
        return len(bvs) - 1

    def pack_submesh(p_arr, n_arr, u_arr, i_arr):
        bv_p = add_buf(p_arr.astype(np.float32).tobytes(), 34962)
        bv_n = add_buf(n_arr.astype(np.float32).tobytes(), 34962)
        bv_u = add_buf(u_arr.astype(np.float32).tobytes(), 34962)
        bv_i = add_buf(i_arr.astype(np.uint32).tobytes(), 34963)
        ap = len(accs)
        accs.append({"bufferView": bv_p, "componentType": 5126, "count": len(p_arr), "type": "VEC3",
                     "min": p_arr.min(0).tolist(), "max": p_arr.max(0).tolist()})
        an = len(accs)
        accs.append({"bufferView": bv_n, "componentType": 5126, "count": len(n_arr), "type": "VEC3"})
        au = len(accs)
        accs.append({"bufferView": bv_u, "componentType": 5126, "count": len(u_arr), "type": "VEC2"})
        ai = len(accs)
        accs.append({"bufferView": bv_i, "componentType": 5125, "count": len(i_arr), "type": "SCALAR"})
        return ap, an, au, ai

    def compact_and_pack(p_arr, n_arr, u_arr, tri_list):
        flat = np.array(tri_list, dtype=np.uint32).reshape(-1)
        uniq, inv = np.unique(flat, return_inverse=True)
        return pack_submesh(p_arr[uniq], n_arr[uniq], u_arr[uniq], inv.astype(np.uint32))

    ap0, an0, au0, ai0 = compact_and_pack(pos, nrm, uv, air_tris)
    ap1, an1, au1, ai1 = compact_and_pack(pos, nrm, uv, can_tris if len(can_tris) > 4 else air_tris[:6])
    ap2, an2, au2, ai2 = pack_submesh(ck_pos, ck_nrm, ck_uv, ck_inds)

    bv_alb = add_buf(alb_png)
    bv_nrm = add_buf(norm_png)
    bv_mr = add_buf(mr_png)
    bv_ck = add_buf(ck_png)

    gltf = {
        "asset": {"version": "2.0", "generator": "Parvaaz-Authentic-Fighter-Packer"},
        "scene": 0,
        "scenes": [{"nodes": [0]}],
        "nodes": [
            {"name": "Root", "children": [1, 2, 3]},
            {"name": "airframe_0", "mesh": 0},
            {"name": "canopy_1", "mesh": 1},
            {"name": "cockpit_2", "mesh": 2},
        ],
        "meshes": [
            {"name": "airframe", "primitives": [{"attributes": {"POSITION": ap0, "NORMAL": an0, "TEXCOORD_0": au0}, "indices": ai0, "material": 0}]},
            {"name": "canopy", "primitives": [{"attributes": {"POSITION": ap1, "NORMAL": an1, "TEXCOORD_0": au1}, "indices": ai1, "material": 1}]},
            {"name": "cockpit", "primitives": [{"attributes": {"POSITION": ap2, "NORMAL": an2, "TEXCOORD_0": au2}, "indices": ai2, "material": 2}]},
        ],
        "materials": [
            {
                "name": "Airframe_PBR",
                "doubleSided": True,
                "pbrMetallicRoughness": {
                    "baseColorTexture": {"index": 0},
                    "metallicRoughnessTexture": {"index": 2},
                    "metallicFactor": 1.0,
                    "roughnessFactor": 1.0,
                },
                "normalTexture": {"index": 1, "scale": 0.75},
            },
            {
                "name": "Glass",
                "alphaMode": "BLEND",
                "doubleSided": True,
                "pbrMetallicRoughness": {
                    "baseColorFactor": [0.68, 0.85, 0.98, 0.32],
                    "metallicFactor": 0.22,
                    "roughnessFactor": 0.05,
                },
            },
            {
                "name": "Cockpit_PBR",
                "doubleSided": True,
                "pbrMetallicRoughness": {
                    "baseColorTexture": {"index": 3},
                    "metallicFactor": 0.25,
                    "roughnessFactor": 0.65,
                },
            },
        ],
        "textures": [
            {"sampler": 0, "source": 0},
            {"sampler": 0, "source": 1},
            {"sampler": 0, "source": 2},
            {"sampler": 0, "source": 3},
        ],
        "samplers": [{"magFilter": 9729, "minFilter": 9987, "wrapS": 10497, "wrapT": 10497}],
        "images": [
            {"bufferView": bv_alb, "mimeType": "image/png"},
            {"bufferView": bv_nrm, "mimeType": "image/png"},
            {"bufferView": bv_mr, "mimeType": "image/png"},
            {"bufferView": bv_ck, "mimeType": "image/png"},
        ],
        "bufferViews": bvs,
        "accessors": accs,
    }
    write_glb_chunks(out_glb_path, gltf, b"".join(bin_chunks))


def pack_unit_obj_to_glb(obj_path, out_glb_path, rgba, metallic=0.35, roughness=0.62, target_len_m=None):
    """Packs authentic military ground/air support OBJ meshes (S-400, TEL, SHORAD, M1A2, T-90, AWACS, Reaper) into compact PBR .glb files!"""
    pos, nrm, uv, idx = parse_obj_with_crease_normals(
        obj_path, crease_deg=42.0, rotate_to_plus_x_nose=False, subdivide_passes=0
    )
    # Ground bottom to y = 0 for surface vehicles, or center for aircraft
    if target_len_m is not None:
        cur_len = float(pos[:, 2].max() - pos[:, 2].min())
        if cur_len > 0.1:
            pos *= (target_len_m / cur_len)

    bin_chunks = []
    bvs = []
    accs = []

    def add_b(data, target):
        off = sum(len(c) for c in bin_chunks)
        bin_chunks.append(data)
        pad = (4 - (len(data) % 4)) % 4
        if pad:
            bin_chunks.append(b"\x00" * pad)
        bvs.append({"buffer": 0, "byteOffset": off, "byteLength": len(data), "target": target})
        return len(bvs) - 1

    bp = add_b(pos.tobytes(), 34962)
    bn = add_b(nrm.tobytes(), 34962)
    bi = add_b(idx.tobytes(), 34963)
    accs.extend([
        {"bufferView": bp, "componentType": 5126, "count": len(pos), "type": "VEC3",
         "min": pos.min(0).tolist(), "max": pos.max(0).tolist()},
        {"bufferView": bn, "componentType": 5126, "count": len(nrm), "type": "VEC3"},
        {"bufferView": bi, "componentType": 5125, "count": len(idx), "type": "SCALAR"},
    ])
    gltf = {
        "asset": {"version": "2.0", "generator": "Parvaaz-Unit-GLB"},
        "scene": 0,
        "scenes": [{"nodes": [0]}],
        "nodes": [{"name": "UnitMesh", "mesh": 0}],
        "meshes": [{"name": "mesh", "primitives": [{"attributes": {"POSITION": 0, "NORMAL": 1}, "indices": 2, "material": 0}]}],
        "materials": [{
            "name": "Military_PBR",
            "doubleSided": True,
            "pbrMetallicRoughness": {
                "baseColorFactor": rgba,
                "metallicFactor": metallic,
                "roughnessFactor": roughness,
            },
        }],
        "bufferViews": bvs,
        "accessors": accs,
    }
    write_glb_chunks(out_glb_path, gltf, b"".join(bin_chunks))


def render_authentic_fleet_qa():
    """Renders shaded 3/4 inspection sheet of all 6 newly packed authentic fighters + ground/air units!"""
    targets = [
        (os.path.join(MODELS_DIR, "eurofighter.glb"), "EUROFIGHTER TYPHOON (bohmerang PBR)", 0.102, True),
        (os.path.join(MODELS_DIR, "rafale.glb"),      "DASSAULT RAFALE M (bohmerang PBR)",   0.102, True),
        (os.path.join(MODELS_DIR, "j-20.glb"),        "CHENGDU J-20 MIGHTY DRAGON (MSFS PBR)", 1.0, True),
        (os.path.join(MODELS_DIR, "j-35.glb"),        "SHENYANG J-35A GYRFALCON (Twin-WS19 PBR)", 0.102, True),
        (os.path.join(MODELS_DIR, "jf-17.glb"),       "PAC/CAC JF-17C BLOCK III (Authentic Mesh)", 1.0, True),
        (os.path.join(MODELS_DIR, "j-10c.glb"),       "CHENGDU J-10C VIGOROUS DRAGON (Authentic)", 1.0, True),
    ]
    W, H = 1560, 920
    sheet = Image.new("RGB", (W, H), (10, 15, 23))
    drw = ImageDraw.Draw(sheet)

    def q2m(q):
        x, y, z, w = q
        return np.array([
            [1 - 2*(y*y + z*z), 2*(x*y - z*w),     2*(x*z + y*w),     0],
            [2*(x*y + z*w),     1 - 2*(x*x + z*z), 2*(y*z - x*w),     0],
            [2*(x*z - y*w),     2*(y*z + x*w),     1 - 2*(x*x + y*y), 0],
            [0,                 0,                 0,                 1],
        ], dtype=np.float64)

    def nmat(n):
        if "matrix" in n:
            return np.array(n["matrix"], dtype=np.float64).reshape(4, 4).T
        M = np.eye(4)
        if "translation" in n:
            T = np.eye(4); T[:3, 3] = n["translation"]; M = M @ T
        if "rotation" in n:
            M = M @ q2m(n["rotation"])
        if "scale" in n:
            s = n["scale"]; M = M @ np.diag([s[0], s[1], s[2], 1.0])
        return M

    for idx, (path, title, sc, rot_y90) in enumerate(targets):
        ox = (idx % 3) * 520
        oy = (idx // 3) * 460
        drw.rectangle([ox + 8, oy + 8, ox + 512, oy + 452], outline=(56, 136, 178), width=1)

        gltf, b = read_glb_chunks(path)
        accs, bvs = gltf["accessors"], gltf["bufferViews"]
        tris = []
        tri_total = 0

        def walk(ni, PM):
            nonlocal tri_total
            nd = gltf["nodes"][ni]
            nm = (nd.get("name") or "").lower()
            if "landingon" in nm:
                return
            WM = PM @ nmat(nd)
            if np.linalg.norm(WM[:3, :3]) < 1e-5:
                return
            if "mesh" in nd:
                is_glass = "canopy" in nm
                for p in gltf["meshes"][nd["mesh"]]["primitives"]:
                    if "POSITION" not in p["attributes"]:
                        continue
                    pa = accs[p["attributes"]["POSITION"]]
                    pbv = bvs[pa["bufferView"]]
                    poff = pbv.get("byteOffset", 0) + pa.get("byteOffset", 0)
                    pstr = pbv.get("byteStride", 12)
                    if pstr == 12:
                        v = np.frombuffer(b, dtype=np.float32, count=pa["count"] * 3, offset=poff).reshape(-1, 3)
                    else:
                        v = np.array([struct.unpack_from("<fff", b, poff + i * pstr) for i in range(pa["count"])], dtype=np.float32)
                    vw = (np.hstack([v, np.ones((len(v), 1))]) @ WM.T)[:, :3] * sc
                    if rot_y90:
                        vw = np.stack([vw[:, 2], vw[:, 1], -vw[:, 0]], axis=-1)
                    if "indices" in p:
                        ia = accs[p["indices"]]
                        ibv = bvs[ia["bufferView"]]
                        ioff = ibv.get("byteOffset", 0) + ia.get("byteOffset", 0)
                        dtp = np.uint16 if ia["componentType"] == 5123 else (np.uint8 if ia["componentType"] == 5121 else np.uint32)
                        inds = np.frombuffer(b, dtype=dtp, count=ia["count"], offset=ioff).reshape(-1, 3)
                    else:
                        inds = np.arange(len(vw), dtype=np.uint32).reshape(-1, 3)
                    tri_total += len(inds)
                    step = max(1, len(inds) // 35000)
                    for (i0, i1, i2) in inds[::step]:
                        tris.append((vw[i0], vw[i1], vw[i2], is_glass))
            for ch in nd.get("children", []):
                walk(ch, WM)

        for r in gltf["scenes"][gltf.get("scene", 0)]["nodes"]:
            walk(r, np.eye(4))

        # Center model bbox for clean framing
        all_v = np.array([t[0] for t in tris])
        ctr = 0.5 * (all_v.min(0) + all_v.max(0))

        def render_angle(cx_px, cy_px, yaw_deg, pitch_deg, scale_px):
            yr, pr = math.radians(yaw_deg), math.radians(pitch_deg)
            cy_a, sy_a = math.cos(yr), math.sin(yr)
            cp_a, sp_a = math.cos(pr), math.sin(pr)
            dlist = []
            for (v0, v1, v2, is_glass) in tris:
                pts3 = []
                for vv in (v0 - ctr, v1 - ctr, v2 - ctr):
                    x1 = vv[0] * cy_a - vv[2] * sy_a
                    z1 = vv[0] * sy_a + vv[2] * cy_a
                    y2 = vv[1] * cp_a - z1 * sp_a
                    z2 = vv[1] * sp_a + z1 * cp_a
                    pts3.append((x1, y2, z2))
                r0, r1, r2 = pts3
                e1 = np.array([r1[0] - r0[0], r1[1] - r0[1], r1[2] - r0[2]])
                e2 = np.array([r2[0] - r0[0], r2[1] - r0[1], r2[2] - r0[2]])
                n = np.cross(e1, e2)
                nl = np.linalg.norm(n)
                if nl < 1e-9:
                    continue
                n /= nl
                if n[2] < 0:
                    n = -n
                ndotl = max(0.0, float(n[0] * 0.35 + n[1] * 0.78 + n[2] * 0.52))
                shade = 0.28 + 0.72 * ndotl
                col = (int(95 * shade + 55), int(165 * shade + 60), int(215 * shade + 35)) if is_glass else (int(142 * shade), int(154 * shade), int(170 * shade))
                dlist.append(((r0[2] + r1[2] + r2[2]) / 3.0, [
                    (cx_px + r0[0] * scale_px, cy_px - r0[1] * scale_px),
                    (cx_px + r1[0] * scale_px, cy_px - r1[1] * scale_px),
                    (cx_px + r2[0] * scale_px, cy_px - r2[1] * scale_px),
                ], col))
            dlist.sort(key=lambda it: it[0])
            for _, pts2, col in dlist:
                drw.polygon(pts2, fill=col)

        render_angle(ox + 175, oy + 175, 142, 22, 14.5)
        render_angle(ox + 385, oy + 325, 28, 20, 12.5)
        mb_sz = os.path.getsize(path) / 1024 / 1024
        drw.text((ox + 16, oy + 14), title, fill=(88, 235, 255))
        drw.text((ox + 16, oy + 32), f"{os.path.basename(path)} | {tri_total:,} tris | {mb_sz:.2f} MB PBR GLB", fill=(145, 220, 180))

    out_png = "/tmp/authentic_6_fighters_qa.png"
    sheet.save(out_png)
    print(f"Saved authentic 6-fighter QA sheet to {out_png}")


if __name__ == "__main__":
    print("1. Packing bohmerang Eurofighter Typhoon PBR .glb...")
    pack_external_gltf_to_glb(
        f"{RAW_DIR}/ef/scene.gltf",
        f"{RAW_DIR}/ef/scene.bin",
        os.path.join(MODELS_DIR, "eurofighter.glb"),
        tex_dir=f"{RAW_DIR}/ef",
        max_tex=1024,
    )

    print("2. Packing bohmerang Dassault Rafale M PBR .glb...")
    pack_external_gltf_to_glb(
        f"{RAW_DIR}/rafale/scene.gltf",
        f"{RAW_DIR}/rafale/scene.bin",
        os.path.join(MODELS_DIR, "rafale.glb"),
        tex_dir=f"{RAW_DIR}/rafale",
        max_tex=1024,
    )

    print("3. Packing MSFS 2020 Chengdu J-20B Mighty Dragon PBR .glb...")
    pack_external_gltf_to_glb(
        f"{RAW_DIR}/j20/J20B.gltf",
        f"{RAW_DIR}/j20/J20B.bin",
        os.path.join(MODELS_DIR, "j-20.glb"),
        tex_dir=f"{RAW_DIR}/j20",
        max_tex=1024,
        is_msfs_j20=True,
    )

    print("4. Sculpting twin-WS19 Shenyang J-35A Gyrfalcon PBR .glb from bohmerang 5th-gen mesh...")
    build_j35_from_sculpted_f35()

    print("5. Packing authentic artist-modeled JF-17C Block III Thunder PBR .glb + 3D Cockpit...")
    build_fighter_from_authentic_obj(
        f"{RAW_DIR}/obj/jf17.obj",
        os.path.join(MODELS_DIR, "jf-17.glb"),
        canopy_box=(2.35, 5.95, 0.42, 1.45, 0.65),
        ck_target_center=(4.15, 0.56, 0.0, 0.92),
        pbr_scheme={
            "base": (146, 158, 168), "alt": (118, 132, 144), "radome": (78, 86, 94),
            "exhaust": (82, 78, 74), "accent": (46, 132, 88), "splinter": False,
            "roughness": 0.42, "metalness": 0.35, "seed": 17,
        },
        subdivide=0,
    )

    print("6. Packing authentic artist-modeled Chengdu J-10C Vigorous Dragon PBR .glb + 3D Cockpit...")
    build_fighter_from_authentic_obj(
        f"{RAW_DIR}/obj/j10.obj",
        os.path.join(MODELS_DIR, "j-10c.glb"),
        canopy_box=(1.55, 5.05, 0.42, 1.45, 0.62),
        ck_target_center=(3.35, 0.55, 0.0, 0.92),
        pbr_scheme={
            "base": (138, 148, 160), "alt": (118, 128, 140), "radome": (84, 90, 98),
            "exhaust": (82, 78, 76), "accent": (176, 64, 60), "splinter": False,
            "roughness": 0.41, "metalness": 0.36, "seed": 10,
        },
        subdivide=1,
    )

    print("7. Packing 8 authentic 3D military ground ADS, armor, AWACS & Reaper UAV .glb models...")
    pack_unit_obj_to_glb(f"{RAW_DIR}/obj/awacs.obj",        os.path.join(UNITS_DIR, "awacs.glb"),        [0.76, 0.80, 0.85, 1.0], 0.45, 0.42, target_len_m=46.0)
    pack_unit_obj_to_glb(f"{RAW_DIR}/obj/reaper.obj",       os.path.join(UNITS_DIR, "reaper.glb"),       [0.52, 0.56, 0.60, 1.0], 0.35, 0.50, target_len_m=11.0)
    pack_unit_obj_to_glb(f"{RAW_DIR}/obj/sam_radar.obj",    os.path.join(UNITS_DIR, "sam_radar.glb"),    [0.30, 0.36, 0.27, 1.0], 0.42, 0.58, target_len_m=14.0)
    pack_unit_obj_to_glb(f"{RAW_DIR}/obj/sam_launcher.obj", os.path.join(UNITS_DIR, "sam_launcher.glb"), [0.28, 0.34, 0.25, 1.0], 0.36, 0.62, target_len_m=13.5)
    pack_unit_obj_to_glb(f"{RAW_DIR}/obj/tel_truck.obj",    os.path.join(UNITS_DIR, "tel_truck.glb"),    [0.27, 0.33, 0.25, 1.0], 0.38, 0.60, target_len_m=16.5)
    pack_unit_obj_to_glb(f"{RAW_DIR}/obj/shorad.obj",       os.path.join(UNITS_DIR, "shorad.glb"),       [0.31, 0.37, 0.28, 1.0], 0.38, 0.60, target_len_m=8.2)
    pack_unit_obj_to_glb(f"{RAW_DIR}/obj/tank_m1.obj",      os.path.join(UNITS_DIR, "tank_m1.glb"),      [0.62, 0.56, 0.42, 1.0], 0.32, 0.66, target_len_m=9.8)
    pack_unit_obj_to_glb(f"{RAW_DIR}/obj/tank_t90.obj",     os.path.join(UNITS_DIR, "tank_t90.glb"),     [0.26, 0.32, 0.24, 1.0], 0.35, 0.64, target_len_m=9.5)

    render_authentic_fleet_qa()
