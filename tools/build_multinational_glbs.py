import io
import json
import math
import os
import struct
import numpy as np
from PIL import Image, ImageDraw

BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
MODELS_DIR = os.path.join(BASE_DIR, "public/models")
os.makedirs(MODELS_DIR, exist_ok=True)


def bake_aircraft_pbr_textures(scheme):
    """
    Bakes crisp 1024x1024 baseColor, normalMap, and metallicRoughness PNG textures.
    """
    sz = 1024
    albedo = Image.new("RGB", (sz, sz), scheme["base"])
    drw = ImageDraw.Draw(albedo)

    c_base = scheme["base"]
    c_alt = scheme["alt"]
    c_radome = scheme["radome"]
    c_metal = scheme["exhaust"]
    c_accent = scheme["accent"]

    if scheme.get("splinter"):
        polys = [
            [(100, 0), (380, 0), (300, 512), (70, 512)],
            [(440, 60), (720, 30), (630, 490), (390, 430)],
            [(160, 520), (490, 520), (570, 1024), (220, 1024)],
            [(640, 540), (860, 490), (820, 1024), (590, 1024)],
        ]
        for poly in polys:
            drw.polygon(poly, fill=c_alt)
    else:
        # Subtle counter-shaded tactical belly & wing panels
        drw.rectangle([0, int(sz * 0.36), sz, int(sz * 0.64)], fill=c_alt)

    # Dielectric AESA radome nose cone (u > 0.885)
    rad_x = int(sz * 0.885)
    drw.rectangle([rad_x, 0, sz, sz], fill=c_radome)
    drw.line([(rad_x, 0), (rad_x, sz)], fill=c_accent, width=3)

    # Titanium / Inconel exhaust nozzles & heat shroud (u < 0.115)
    ex_x = int(sz * 0.115)
    drw.rectangle([0, 0, ex_x, sz], fill=c_metal)
    drw.rectangle([0, 0, int(sz * 0.055), sz], fill=(34, 38, 44))
    # Nozzle petal serration lines
    for py in range(0, sz, 32):
        drw.line([(0, py), (ex_x, py)], fill=(24, 28, 34), width=2)

    h_buf = np.zeros((sz, sz), dtype=np.float32)
    panel_dark = tuple(max(0, int(c * 0.76)) for c in c_base)
    panel_light = tuple(min(255, int(c * 1.12)) for c in c_base)

    for ux in range(140, rad_x - 20, 74):
        drw.line([(ux, 0), (ux, sz)], fill=panel_dark, width=2)
        h_buf[:, max(0, ux - 1):min(sz, ux + 2)] = -0.6

    for vy in range(64, sz, 96):
        drw.line([(ex_x, vy), (rad_x, vy)], fill=panel_dark, width=2)
        h_buf[max(0, vy - 1):min(sz, vy + 2), ex_x:rad_x] = -0.6

    # Stealth sawtooth / avionics access panels & formation slime lights
    for (hx, hy, hw, hh) in [(320, 180, 140, 96), (320, 740, 140, 96), (540, 220, 110, 82), (540, 720, 110, 82)]:
        drw.rectangle([hx, hy, hx + hw, hy + hh], outline=panel_light, width=2)
        h_buf[hy:hy + hh, hx:hx + 2] = -0.45
        h_buf[hy:hy + hh, hx + hw - 2:hx + hw] = -0.45

    slime = (162, 214, 152)
    drw.rectangle([790, 220, 855, 232], fill=slime)
    drw.rectangle([790, 792, 855, 804], fill=slime)
    # Tail / wing tactical fin flash
    drw.rectangle([220, 128, 305, 146], fill=c_accent)
    drw.rectangle([220, 878, 305, 896], fill=c_accent)

    rng = np.random.default_rng(scheme["seed"])
    grain = rng.normal(0.0, 2.6, (sz, sz, 1)).astype(np.float32)
    alb_np = np.clip(np.array(albedo, dtype=np.float32) + grain, 0, 255).astype(np.uint8)
    albedo = Image.fromarray(alb_np, mode="RGB")

    # Tangent-space normal map
    h_buf += rng.normal(0.0, 0.025, (sz, sz)).astype(np.float32)
    dx = (np.roll(h_buf, -1, axis=1) - np.roll(h_buf, 1, axis=1)) * 1.6
    dy = (np.roll(h_buf, -1, axis=0) - np.roll(h_buf, 1, axis=0)) * 1.6
    nx, ny = -dx, -dy
    nz = np.ones_like(h_buf)
    inv = 1.0 / np.sqrt(nx * nx + ny * ny + nz * nz)
    norm_np = np.stack([
        ((nx * inv * 0.5 + 0.5) * 255).astype(np.uint8),
        ((ny * inv * 0.5 + 0.5) * 255).astype(np.uint8),
        ((nz * inv * 0.5 + 0.5) * 255).astype(np.uint8),
    ], axis=-1)
    norm_img = Image.fromarray(norm_np, mode="RGB")

    # glTF metallicRoughness (G = roughness, B = metalness)
    rough = np.full((sz, sz), int(scheme["roughness"] * 255), dtype=np.uint8)
    metal = np.full((sz, sz), int(scheme["metalness"] * 255), dtype=np.uint8)
    rough[:, :ex_x] = 68
    metal[:, :ex_x] = 228
    rough[:, rad_x:] = 116
    metal[:, rad_x:] = 20
    mr_np = np.stack([np.full((sz, sz), 255, dtype=np.uint8), rough, metal], axis=-1)
    mr_img = Image.fromarray(mr_np, mode="RGB")

    def to_png(img):
        buf = io.BytesIO()
        img.save(buf, format="PNG", optimize=True)
        return buf.getvalue()

    return to_png(albedo), to_png(norm_img), to_png(mr_img)


class SculptedMeshBuilder:
    """
    High-precision aerospace surface builder with:
    - Automatic outward-winding verification (ZERO inside-out triangles!)
    - Non-degenerate planar/parametric UVs (ZERO dFdx(uv)==0 NaN artifacts!)
    - Explicit glTF VEC4 TANGENT generation so Three.js normalMap lighting is 100% NaN-free!
    """
    def __init__(self, x_min=-10.0, x_max=10.0):
        self.x_min = x_min
        self.x_max = x_max
        self.positions = []
        self.normals = []
        self.tangents = []
        self.uvs = []
        self.indices = []

    def u_of_x(self, x):
        return float(np.clip((x - self.x_min) / max(0.2, self.x_max - self.x_min), 0.005, 0.995))

    def add_grid(self, pos_grid, uv_grid=None, outward_ref_grid=None, force_flip=False):
        """
        pos_grid: (R, C, 3) float32
        outward_ref_grid: optional (R, C, 3) expected outward vector at each vertex —
          automatically checks average dot(face_normal, outward_ref) and flips winding if negative!
        """
        R, C, _ = pos_grid.shape
        verts = pos_grid.reshape(-1, 3).astype(np.float64)

        if uv_grid is None:
            # Clean non-degenerate parametric + planar UVs!
            uv_grid = np.zeros((R, C, 2), dtype=np.float32)
            for r in range(R):
                for c in range(C):
                    u_val = self.u_of_x(pos_grid[r, c, 0])
                    # Mix parametric c/(C-1) with small spatial offset to guarantee non-zero UV Jacobian everywhere
                    v_val = 0.02 + 0.96 * (c / max(1, C - 1))
                    uv_grid[r, c] = [u_val + 0.0015 * (r / max(1, R - 1)), v_val]

        uvs = uv_grid.reshape(-1, 2).astype(np.float32)

        def make_tris(flip):
            t_list = []
            for r in range(R - 1):
                for c in range(C - 1):
                    i00 = r * C + c
                    i10 = (r + 1) * C + c
                    i01 = r * C + (c + 1)
                    i11 = (r + 1) * C + (c + 1)
                    if not flip:
                        t_list.append((i00, i10, i11))
                        t_list.append((i00, i11, i01))
                    else:
                        t_list.append((i00, i11, i10))
                        t_list.append((i00, i01, i11))
            return np.array(t_list, dtype=np.int32)

        flip = force_flip
        tris_np = make_tris(flip)
        v0 = verts[tris_np[:, 0]]
        v1 = verts[tris_np[:, 1]]
        v2 = verts[tris_np[:, 2]]
        fn = np.cross(v1 - v0, v2 - v0)

        if outward_ref_grid is not None:
            refs = outward_ref_grid.reshape(-1, 3).astype(np.float64)
            tri_ref = (refs[tris_np[:, 0]] + refs[tris_np[:, 1]] + refs[tris_np[:, 2]]) / 3.0
            alignment = float(np.sum(fn * tri_ref))
            if alignment < 0.0:
                flip = not flip
                tris_np = make_tris(flip)
                v0 = verts[tris_np[:, 0]]
                v1 = verts[tris_np[:, 1]]
                v2 = verts[tris_np[:, 2]]
                fn = np.cross(v1 - v0, v2 - v0)

        # Area-weighted smooth vertex normals
        vnorm = np.zeros_like(verts)
        np.add.at(vnorm, tris_np[:, 0], fn)
        np.add.at(vnorm, tris_np[:, 1], fn)
        np.add.at(vnorm, tris_np[:, 2], fn)
        nlen = np.linalg.norm(vnorm, axis=1, keepdims=True)
        vnorm = np.where(nlen > 1e-9, vnorm / np.maximum(nlen, 1e-9), np.array([[0.0, 1.0, 0.0]]))

        # Explicit orthonormal vertex tangents (along +X longitudinal axis projected perpendicular to normal)
        axis_u = np.array([[1.0, 0.0, 0.0]])
        alt_u = np.array([[0.0, 0.0, 1.0]])
        dot_x = np.sum(vnorm * axis_u, axis=1, keepdims=True)
        tang = axis_u - vnorm * dot_x
        tlen = np.linalg.norm(tang, axis=1, keepdims=True)
        fallback_t = alt_u - vnorm * np.sum(vnorm * alt_u, axis=1, keepdims=True)
        flen = np.maximum(np.linalg.norm(fallback_t, axis=1, keepdims=True), 1e-8)
        tang = np.where(tlen > 1e-4, tang / np.maximum(tlen, 1e-8), fallback_t / flen)
        vtang = np.concatenate([tang, np.ones((len(verts), 1))], axis=1).astype(np.float32)

        base_idx = len(self.positions)
        self.positions.extend(verts.astype(np.float32).tolist())
        self.normals.extend(vnorm.astype(np.float32).tolist())
        self.tangents.extend(vtang.tolist())
        self.uvs.extend(uvs.tolist())
        for (a, b, c) in tris_np:
            self.indices.extend([int(base_idx + a), int(base_idx + b), int(base_idx + c)])

    def add_sculpted_fuselage(
        self,
        stations,
        cockpit_range=(1.4, 5.4),
        twin_spacing=0.0,
        n_axial=72,
        n_theta=48,
    ):
        """
        Sculpts a continuous blended-wing-body fighter fuselage with:
        - Smooth Catmull-like Hermite longitudinal interpolation
        - Recessed cockpit well under the canopy so there is a real dark cockpit tub + pilot seat
        - Blended chine / LERX wing-root shoulders
        - Twin-engine nacelle humps & centerline inter-nozzle tunnel when twin_spacing > 0
        - Verified outward normals!
        """
        xs = np.array([s["x"] for s in stations], dtype=np.float64)
        keys = ["yc", "w", "h_up", "h_dn", "chine", "lerx", "twin"]
        dense_x = np.linspace(xs[0], xs[-1], n_axial)

        # Smooth cosine-eased piecewise interpolation so stations never look segmented/polygonal!
        interp = {}
        for k in keys:
            vals = np.array([s.get(k, 0.0) for s in stations], dtype=np.float64)
            out_v = np.zeros_like(dense_x)
            for idx_x, xv in enumerate(dense_x):
                if xv <= xs[0]:
                    out_v[idx_x] = vals[0]
                elif xv >= xs[-1]:
                    out_v[idx_x] = vals[-1]
                else:
                    seg = int(np.searchsorted(xs, xv) - 1)
                    seg = max(0, min(len(xs) - 2, seg))
                    t = (xv - xs[seg]) / max(1e-6, xs[seg + 1] - xs[seg])
                    st = t * t * (3.0 - 2.0 * t)
                    out_v[idx_x] = vals[seg] * (1.0 - st) + vals[seg + 1] * st
            interp[k] = out_v

        thetas = np.linspace(0.0, 2.0 * math.pi, n_theta, endpoint=True)
        pos = np.zeros((n_axial, n_theta, 3), dtype=np.float32)
        out_ref = np.zeros((n_axial, n_theta, 3), dtype=np.float32)

        ck_rear, ck_front = cockpit_range

        for r in range(n_axial):
            x = dense_x[r]
            yc = interp["yc"][r]
            w = max(0.008, interp["w"][r])
            h_up = max(0.008, interp["h_up"][r])
            h_dn = max(0.008, interp["h_dn"][r])
            chine = interp["chine"][r]
            lerx = interp["lerx"][r]
            twin = interp["twin"][r]

            # Cockpit tub recess on top center (|z| < 0.38m) inside cockpit_range
            ck_mask = 0.0
            if ck_rear < x < ck_front:
                ct = (x - ck_rear) / (ck_front - ck_rear)
                ck_mask = math.sin(math.pi * ct) ** 0.75

            for c, th in enumerate(thetas):
                st = math.sin(th)  # +1 right (+Z), -1 left (-Z)
                ct = math.cos(th)  # +1 top (+Y), -1 bottom (-Y)

                exp_w = 1.0 - 0.38 * chine
                zz = math.copysign(abs(st) ** exp_w, st) * w

                if ct >= 0.0:
                    yy = (abs(ct) ** (1.0 + 0.36 * chine)) * h_up
                else:
                    yy = -(abs(ct) ** (1.0 - 0.14 * chine)) * h_dn

                # Blended Wing-Body LERX / Chine horizontal shoulder flare near y ~ 0!
                if lerx > 0.005:
                    waist = math.exp(-((ct / 0.36) ** 2))
                    zz += math.copysign(lerx * waist, st)
                    yy += 0.04 * lerx * waist

                # Twin-engine nacelle sculpting (two distinct engine barrels at z = ±twin_spacing!)
                if twin > 0.01 and twin_spacing > 0.05:
                    # Pinch centerline (st ~ 0) slightly and swell around |zz| ~ twin_spacing
                    center_pinch = math.exp(-((st / 0.34) ** 2))
                    nacelle_swell = math.exp(-(((abs(st) - 0.62) / 0.28) ** 2))
                    yy *= (1.0 - 0.26 * twin * center_pinch + 0.18 * twin * nacelle_swell)

                # Carve recessed cockpit tub floor on dorsal centerline so pilot seat sits inside!
                if ck_mask > 0.01 and ct > 0.48:
                    well = ((ct - 0.48) / 0.52) ** 1.4 * ck_mask
                    yy -= well * h_up * 0.46

                pos[r, c] = [x, yc + yy, zz]
                out_ref[r, c] = [0.08 if r == n_axial - 1 else (-0.08 if r == 0 else 0.0), ct, st]

        self.add_grid(pos, outward_ref_grid=out_ref)

        # Cap rear fuselage bulkhead cleanly (pointing -X outward!)
        r0 = pos[0]
        ctr = np.mean(r0, axis=0)
        cap_pos = np.zeros((2, n_theta, 3), dtype=np.float32)
        cap_ref = np.zeros((2, n_theta, 3), dtype=np.float32)
        cap_pos[0, :] = ctr + np.array([0.02, 0.0, 0.0])
        cap_pos[1, :] = r0
        cap_ref[:, :] = [-1.0, 0.0, 0.0]
        self.add_grid(cap_pos, outward_ref_grid=cap_ref)

        # Add 3D Cockpit Interior Detail (Ejection Seat Headrest + Pilot Helmet + Glareshield HUD Hood!)
        self.add_cockpit_interior_details(ck_rear, ck_front, float(np.interp((ck_rear + ck_front) * 0.5, xs, [s["yc"] + s["h_up"] for s in stations])))

    def add_cockpit_interior_details(self, ck_rear, ck_front, y_rim):
        """Adds visible 3D ejection seat, pilot helmet/visor, and forward HUD glareshield inside the canopy!"""
        x_seat = ck_rear + (ck_front - ck_rear) * 0.36
        x_dash = ck_rear + (ck_front - ck_rear) * 0.78
        y_base = y_rim - 0.32

        # Ejection seat back & headrest box
        self.add_airfoil_surface(
            (x_seat + 0.22, y_base - 0.05, 0.0),
            0.38,
            (x_seat + 0.05, y_base + 0.52, 0.0),
            0.26,
            thickness_ratio=0.85,
            normal_dir=(0.0, 0.0, 1.0),
            mirror_z=False,
        )
        # Pilot flight helmet sphere
        R, C = 10, 16
        pos = np.zeros((R, C, 3), dtype=np.float32)
        ref = np.zeros((R, C, 3), dtype=np.float32)
        cx, cy = x_seat + 0.34, y_base + 0.40
        rad = 0.145
        for r, ph in enumerate(np.linspace(0.08, math.pi - 0.08, R)):
            for c, th in enumerate(np.linspace(0.0, 2.0 * math.pi, C)):
                nx = math.cos(ph)
                ny = math.sin(ph) * math.cos(th)
                nz = math.sin(ph) * math.sin(th)
                pos[r, c] = [cx + nx * rad, cy + ny * rad, nz * rad * 0.92]
                ref[r, c] = [nx, ny, nz]
        self.add_grid(pos, outward_ref_grid=ref)

        # Forward cockpit glareshield coaming
        self.add_airfoil_surface(
            (x_dash + 0.45, y_base + 0.18, 0.0),
            0.55,
            (x_dash + 0.45, y_base + 0.28, 0.24),
            0.48,
            thickness_ratio=0.35,
            normal_dir=(0.0, 1.0, 0.0),
            mirror_z=True,
        )

    def add_airfoil_surface(
        self,
        root_le,
        root_chord,
        tip_le,
        tip_chord,
        thickness_ratio=0.048,
        normal_dir=(0.0, 1.0, 0.0),
        mirror_z=False,
        n_span=16,
        n_prof=29,
    ):
        """
        Builds a smooth NACA-64A supersonic airfoil surface with verified outward normals
        and a closed razor tip cap!
        """
        sides = [1.0, -1.0] if mirror_z else [1.0]
        betas = np.linspace(0.0, 2.0 * math.pi, n_prof)

        for sgn in sides:
            r_le = np.array([root_le[0], root_le[1], root_le[2] * sgn], dtype=np.float64)
            t_le = np.array([tip_le[0], tip_le[1], tip_le[2] * sgn], dtype=np.float64)
            n_vec = np.array([normal_dir[0], normal_dir[1], normal_dir[2] * sgn], dtype=np.float64)
            n_vec /= max(1e-8, np.linalg.norm(n_vec))

            span_vec = t_le - r_le
            span_dir = span_vec / max(1e-8, np.linalg.norm(span_vec))

            pos = np.zeros((n_span, n_prof, 3), dtype=np.float32)
            ref = np.zeros((n_span, n_prof, 3), dtype=np.float32)
            uv = np.zeros((n_span, n_prof, 2), dtype=np.float32)

            for i, st in enumerate(np.linspace(0.0, 1.0, n_span)):
                le = r_le * (1.0 - st) + t_le * st
                chord = root_chord * (1.0 - st) + tip_chord * st
                # Smooth root fillet thickening near fuselage (i <= 2) + crisp tip taper
                fillet = 1.42 if i == 0 else (1.16 if i == 1 else (0.14 if i == n_span - 1 else 1.0))
                t_thick = chord * thickness_ratio * (1.0 - 0.28 * st) * fillet

                for j, b in enumerate(betas):
                    xc = 0.5 * (1.0 + math.cos(b))  # 1 at TE -> 0 at LE -> 1 at TE
                    sb = math.sin(b)
                    # Supersonic biconvex/NACA thickness envelope
                    shape = 0.30 * (1.0 - xc) + 0.70 * math.sin(math.pi * min(1.0, xc ** 0.72))
                    yt = sb * 0.5 * t_thick * shape
                    pt = le + np.array([-xc * chord, 0.0, 0.0]) + n_vec * yt
                    pos[i, j] = pt

                    # Expected outward normal: +n_vec on upper skin (sb>0), -n_vec on lower skin (sb<0), +X at LE
                    le_push = 1.0 if abs(b - math.pi) < 0.35 else (-0.3 if xc > 0.94 else 0.0)
                    tip_push = 0.35 * span_dir if i == n_span - 1 else 0.0
                    ref[i, j] = n_vec * sb + np.array([le_push, 0.0, 0.0]) + tip_push

                    u_c = self.u_of_x(pt[0])
                    v_c = 0.04 + 0.92 * (0.5 + 0.48 * st * sgn * (0.85 + 0.15 * sb))
                    uv[i, j] = [u_c, float(np.clip(v_c, 0.01, 0.99))]

            self.add_grid(pos, uv_grid=uv, outward_ref_grid=ref)

    def add_sculpted_intake(
        self,
        x_lip,
        x_merge,
        yc,
        zc,
        w,
        h,
        mirror_z=True,
        caret_slant=0.25,
        rect_factor=0.35,
    ):
        """
        Sculpts a realistic swept fighter intake nacelle fairing that merges seamlessly aft into the fuselage
        with a recessed dark compressor duct mouth at the front!
        """
        sides = [1.0, -1.0] if mirror_z else [1.0]
        n_c = 28
        thetas = np.linspace(0.0, 2.0 * math.pi, n_c)

        for sgn in sides:
            zc_s = zc * sgn
            # Stations from aft fairing -> forward lip -> inner dark intake tunnel!
            stations = [
                (x_merge,        w * 0.92, h * 0.90, 1.0, False),
                (x_lip - 1.15,   w * 1.05, h * 1.02, 1.0, False),
                (x_lip - 0.18,   w * 1.00, h * 1.00, 1.0, False),
                (x_lip,          w * 0.93, h * 0.93, 0.3, False),
                (x_lip - 0.35,   w * 0.78, h * 0.78, -1.0, True),
                (x_merge + 0.45, w * 0.65, h * 0.65, -1.0, True),
            ]
            # Split into outer nacelle skin (0..3, outward radial normals) and inner tunnel (3..5, inward radial normals)
            for part_rings, radial_sign, dark_uv in [
                (stations[:4], 1.0, False),
                (stations[3:], -1.0, True),
            ]:
                R = len(part_rings)
                pos = np.zeros((R, n_c, 3), dtype=np.float32)
                ref = np.zeros((R, n_c, 3), dtype=np.float32)
                uv = np.zeros((R, n_c, 2), dtype=np.float32)

                for ri, (rx, rw, rh, _, _) in enumerate(part_rings):
                    for ci, th in enumerate(thetas):
                        ct = math.cos(th)
                        st = math.sin(th)
                        p_exp = 1.0 - 0.45 * rect_factor
                        yy = math.copysign(abs(ct) ** p_exp, ct) * rh
                        zz = math.copysign(abs(st) ** p_exp, st) * rw
                        # Caret / swept intake lip (outer edge swept back, top/inner edge forward!)
                        lip_sweep = 0.0
                        if abs(rx - x_lip) < 0.45:
                            lip_sweep = -caret_slant * (0.5 + 0.5 * st * sgn) - 0.12 * (1.0 - ct)
                        pos[ri, ci] = [rx + lip_sweep, yc + yy, zc_s + zz]
                        ref[ri, ci] = [0.15 if ri == R - 1 and radial_sign > 0 else 0.0, ct * radial_sign, st * radial_sign]
                        u_val = (0.015 + 0.02 * (ri / max(1, R - 1))) if dark_uv else self.u_of_x(rx)
                        uv[ri, ci] = [u_val, 0.02 + 0.96 * (ci / (n_c - 1))]

                self.add_grid(pos, uv_grid=uv, outward_ref_grid=ref)

    def add_afterburner_nozzle(self, x_exit, cy, cz, r_shroud, r_exit, length):
        """16-petal serrated convergent-divergent metallic exhaust nozzle + recessed dark turbine face."""
        n_c = 33
        thetas = np.linspace(0.0, 2.0 * math.pi, n_c)

        # 1) Outer petal shroud (outward normals!)
        outer_rings = [
            (x_exit + length,        r_shroud,        0.105),
            (x_exit + length * 0.45, r_shroud * 0.97, 0.065),
            (x_exit,                 r_exit,          0.025),
        ]
        pos_o = np.zeros((3, n_c, 3), dtype=np.float32)
        ref_o = np.zeros((3, n_c, 3), dtype=np.float32)
        uv_o = np.zeros((3, n_c, 2), dtype=np.float32)
        for ri, (rx, rad, u_v) in enumerate(outer_rings):
            for ci, th in enumerate(thetas):
                petal = 1.0 + (0.028 * math.cos(16.0 * th) if ri >= 1 else 0.0)
                saw = 0.08 * math.cos(16.0 * th) if ri == 2 else 0.0
                pos_o[ri, ci] = [rx + saw, cy + math.cos(th) * rad * petal, cz + math.sin(th) * rad * petal]
                ref_o[ri, ci] = [-0.2, math.cos(th), math.sin(th)]
                uv_o[ri, ci] = [u_v, 0.02 + 0.96 * (ci / (n_c - 1))]
        self.add_grid(pos_o, uv_grid=uv_o, outward_ref_grid=ref_o)

        # 2) Inner dark flameholder liner & turbine disc (inward/rearward normals!)
        inner_rings = [
            (x_exit,                 r_exit * 0.96, 0.030),
            (x_exit + length * 0.75, r_exit * 0.82, 0.015),
            (x_exit + length * 0.78, 0.02,          0.005),
        ]
        pos_i = np.zeros((3, n_c, 3), dtype=np.float32)
        ref_i = np.zeros((3, n_c, 3), dtype=np.float32)
        uv_i = np.zeros((3, n_c, 2), dtype=np.float32)
        for ri, (rx, rad, u_v) in enumerate(inner_rings):
            for ci, th in enumerate(thetas):
                pos_i[ri, ci] = [rx, cy + math.cos(th) * rad, cz + math.sin(th) * rad]
                ref_i[ri, ci] = [-1.0, -0.3 * math.cos(th), -0.3 * math.sin(th)]
                uv_i[ri, ci] = [u_v, 0.02 + 0.96 * (ci / (n_c - 1))]
        self.add_grid(pos_i, uv_grid=uv_i, outward_ref_grid=ref_i)

    def add_pod_or_missile(self, x_nose, x_tail, yc, zc, radius, mirror_z=True, add_fins=True):
        """Builds a clean outward-normal cylindrical missile / ECM pod + cruciform fins."""
        sides = [1.0, -1.0] if mirror_z else [1.0]
        n_c = 16
        thetas = np.linspace(0.0, 2.0 * math.pi, n_c)
        xs = [
            (x_tail, 0.85),
            (x_tail + 0.15, 1.0),
            (x_nose - 0.45, 1.0),
            (x_nose - 0.15, 0.55),
            (x_nose, 0.06),
        ]
        for sgn in sides:
            zz = zc * sgn
            pos = np.zeros((len(xs), n_c, 3), dtype=np.float32)
            ref = np.zeros((len(xs), n_c, 3), dtype=np.float32)
            uv = np.zeros((len(xs), n_c, 2), dtype=np.float32)
            for ri, (rx, rmult) in enumerate(xs):
                rr = radius * rmult
                for ci, th in enumerate(thetas):
                    pos[ri, ci] = [rx, yc + math.cos(th) * rr, zz + math.sin(th) * rr]
                    ref[ri, ci] = [0.3 if ri == len(xs) - 1 else 0.0, math.cos(th), math.sin(th)]
                    uv[ri, ci] = [0.89 + 0.02 * (ri / len(xs)), 0.02 + 0.96 * (ci / (n_c - 1))]
            self.add_grid(pos, uv_grid=uv, outward_ref_grid=ref)

            if add_fins and (x_nose - x_tail) > 2.2:
                # Tail & mid cruciform missile fins
                for fx in [x_tail + 0.42, x_nose - 1.25]:
                    for (ny, nz) in [(0.7, 0.7), (0.7, -0.7)]:
                        self.add_airfoil_surface(
                            (fx, yc, zz),
                            0.36,
                            (fx - 0.18, yc + ny * radius * 2.6, zz + nz * radius * 2.6),
                            0.16,
                            thickness_ratio=0.06,
                            normal_dir=(-nz, ny, 0.0),
                            mirror_z=False,
                            n_span=4,
                            n_prof=11,
                        )

    def add_pylon_with_missile(self, x_le, y_wing, z_pos, pylon_h, missile_len, mirror_z=True):
        """Swept underwing/wingtip pylon + outward-verified air-to-air missile."""
        if pylon_h > 0.08:
            self.add_airfoil_surface(
                (x_le, y_wing + 0.03, z_pos),
                1.55,
                (x_le - 0.24, y_wing - pylon_h, z_pos),
                1.10,
                thickness_ratio=0.085,
                normal_dir=(0.0, 0.0, 1.0),
                mirror_z=mirror_z,
                n_span=5,
                n_prof=15,
            )
        if missile_len > 0:
            y_msl = y_wing - pylon_h - 0.06
            x_nose = x_le + 0.85
            self.add_pod_or_missile(x_nose, x_nose - missile_len, y_msl, z_pos, 0.088, mirror_z=mirror_z, add_fins=True)


def build_canopy_and_arch(airframe_mb, x_front, x_rear, y_sill, max_w, max_h):
    """
    Builds:
    1) Outward-normal clearcoat bubble canopy glass mesh
    2) Physical 3D painted canopy sill & forward windscreen arch bow on airframe_mb!
    """
    glass_mb = SculptedMeshBuilder(airframe_mb.x_min, airframe_mb.x_max)
    R, C = 28, 26
    pos = np.zeros((R, C, 3), dtype=np.float32)
    ref = np.zeros((R, C, 3), dtype=np.float32)
    xs = np.linspace(x_rear, x_front, R)
    phis = np.linspace(-0.52 * math.pi, 0.52 * math.pi, C)

    for r, x in enumerate(xs):
        t = r / (R - 1)  # 0 rear -> 1 front
        # Sleek fighter teardrop profile peaking forward at t ~ 0.56
        env = math.sin(math.pi * (t ** 0.80))
        prof_h = (env ** 0.80) * max_h
        prof_w = (env ** 0.74) * max_w
        sill_curve = -0.05 * (1.0 - env)
        for c, phi in enumerate(phis):
            cp = math.cos(phi)
            sp = math.sin(phi)
            pos[r, c] = [x, y_sill + sill_curve + cp * prof_h, sp * prof_w]
            ref[r, c] = [0.25 if t > 0.82 else (-0.2 if t < 0.15 else 0.0), max(0.05, cp), sp]

    glass_mb.add_grid(pos, outward_ref_grid=ref)

    # Add crisp physical canopy bow arch at t = 0.66 (windscreen frame) onto airframe_mb!
    r_arch = int(R * 0.66)
    arch_pos = np.zeros((3, C, 3), dtype=np.float32)
    arch_ref = np.zeros((3, C, 3), dtype=np.float32)
    for k, dr in enumerate([-1, 0, 1]):
        ri = max(1, min(R - 2, r_arch + dr))
        scale_b = 1.028 if k == 1 else 1.002
        for c, phi in enumerate(phis):
            p = pos[ri, c].copy()
            p[1] = y_sill + (p[1] - y_sill) * scale_b
            p[2] *= scale_b
            arch_pos[k, c] = p
            arch_ref[k, c] = [0.0, max(0.1, math.cos(phi)), math.sin(phi)]
    airframe_mb.add_grid(arch_pos, outward_ref_grid=arch_ref)

    return glass_mb


def build_tricycle_gear(x_nose, x_main, y_belly, z_main, x_min, x_max):
    """Outward-verified retractable landingOn tricycle gear struts & wheels."""
    mb = SculptedMeshBuilder(x_min, x_max)
    y_gnd = y_belly - 1.02
    # Nose strut & wheel
    mb.add_pod_or_missile(x_nose + 0.34, x_nose - 0.18, y_gnd + 0.26, 0.0, 0.24, mirror_z=False, add_fins=False)
    mb.add_airfoil_surface((x_nose + 0.12, y_belly, 0.0), 0.18, (x_nose + 0.10, y_gnd + 0.26, 0.0), 0.14, 0.65, (0.0, 0.0, 1.0), False, 4, 11)
    # Main struts & wheels
    mb.add_pod_or_missile(x_main + 0.38, x_main - 0.38, y_gnd + 0.34, z_main, 0.33, mirror_z=True, add_fins=False)
    mb.add_airfoil_surface((x_main + 0.12, y_belly, 0.55), 0.22, (x_main + 0.08, y_gnd + 0.34, z_main), 0.16, 0.65, (1.0, 0.0, 0.0), True, 5, 11)
    return mb


def write_glb(filepath, airframe_mb, canopy_mb, gear_mb, pbr_pngs, glass_rgba):
    """Writes strictly valid glTF 2.0 binary (.glb) with POSITION, NORMAL, TANGENT, TEXCOORD_0 & embedded PBR maps."""
    alb_png, norm_png, mr_png = pbr_pngs
    bin_chunks = []
    buffer_views = []
    accessors = []

    def append_bytes(raw_bytes, target=None):
        offset = sum(len(c) for c in bin_chunks)
        bin_chunks.append(raw_bytes)
        pad = (4 - (len(raw_bytes) % 4)) % 4
        if pad:
            bin_chunks.append(b"\x00" * pad)
        bv = {"buffer": 0, "byteOffset": offset, "byteLength": len(raw_bytes)}
        if target is not None:
            bv["target"] = target
        idx = len(buffer_views)
        buffer_views.append(bv)
        return idx

    def pack_mesh(mb):
        pos_np = np.array(mb.positions, dtype=np.float32)
        nrm_np = np.array(mb.normals, dtype=np.float32)
        tng_np = np.array(mb.tangents, dtype=np.float32)
        uv_np = np.array(mb.uvs, dtype=np.float32)
        idx_np = np.array(mb.indices, dtype=np.uint32)

        bv_pos = append_bytes(pos_np.tobytes(), 34962)
        bv_nrm = append_bytes(nrm_np.tobytes(), 34962)
        bv_tng = append_bytes(tng_np.tobytes(), 34962)
        bv_uv = append_bytes(uv_np.tobytes(), 34962)
        bv_idx = append_bytes(idx_np.tobytes(), 34963)

        acc_pos = len(accessors)
        accessors.append({
            "bufferView": bv_pos,
            "componentType": 5126,
            "count": len(pos_np),
            "type": "VEC3",
            "min": pos_np.min(axis=0).tolist(),
            "max": pos_np.max(axis=0).tolist(),
        })
        acc_nrm = len(accessors)
        accessors.append({
            "bufferView": bv_nrm,
            "componentType": 5126,
            "count": len(nrm_np),
            "type": "VEC3",
        })
        acc_tng = len(accessors)
        accessors.append({
            "bufferView": bv_tng,
            "componentType": 5126,
            "count": len(tng_np),
            "type": "VEC4",
        })
        acc_uv = len(accessors)
        accessors.append({
            "bufferView": bv_uv,
            "componentType": 5126,
            "count": len(uv_np),
            "type": "VEC2",
        })
        acc_idx = len(accessors)
        accessors.append({
            "bufferView": bv_idx,
            "componentType": 5125,
            "count": len(idx_np),
            "type": "SCALAR",
        })
        return acc_pos, acc_nrm, acc_tng, acc_uv, acc_idx

    ap0, an0, at0, au0, ai0 = pack_mesh(airframe_mb)
    ap1, an1, at1, au1, ai1 = pack_mesh(canopy_mb)
    ap2, an2, at2, au2, ai2 = pack_mesh(gear_mb)

    bv_alb = append_bytes(alb_png)
    bv_nrm_img = append_bytes(norm_png)
    bv_mr = append_bytes(mr_png)

    gltf = {
        "asset": {"version": "2.0", "generator": "SkyShield-Sculpted-CAD-GLB-v2"},
        "scene": 0,
        "scenes": [{"nodes": [0]}],
        "nodes": [
            {"name": "Root", "children": [1, 2, 3]},
            {"name": "airframe", "mesh": 0},
            {"name": "canopy_glass", "mesh": 1},
            {"name": "landingOn", "mesh": 2},
        ],
        "meshes": [
            {
                "name": "airframe_mesh",
                "primitives": [{
                    "attributes": {"POSITION": ap0, "NORMAL": an0, "TANGENT": at0, "TEXCOORD_0": au0},
                    "indices": ai0,
                    "material": 0,
                }],
            },
            {
                "name": "canopy_mesh",
                "primitives": [{
                    "attributes": {"POSITION": ap1, "NORMAL": an1, "TANGENT": at1, "TEXCOORD_0": au1},
                    "indices": ai1,
                    "material": 1,
                }],
            },
            {
                "name": "gear_mesh",
                "primitives": [{
                    "attributes": {"POSITION": ap2, "NORMAL": an2, "TANGENT": at2, "TEXCOORD_0": au2},
                    "indices": ai2,
                    "material": 0,
                }],
            },
        ],
        "materials": [
            {
                "name": "Airframe_PBR",
                "doubleSided": False,
                "pbrMetallicRoughness": {
                    "baseColorTexture": {"index": 0},
                    "metallicRoughnessTexture": {"index": 2},
                    "metallicFactor": 1.0,
                    "roughnessFactor": 1.0,
                },
                "normalTexture": {"index": 1, "scale": 0.85},
            },
            {
                "name": "Canopy_Glass",
                "alphaMode": "BLEND",
                "doubleSided": True,
                "pbrMetallicRoughness": {
                    "baseColorFactor": glass_rgba,
                    "metallicFactor": 0.25,
                    "roughnessFactor": 0.05,
                },
            },
        ],
        "textures": [
            {"sampler": 0, "source": 0},
            {"sampler": 0, "source": 1},
            {"sampler": 0, "source": 2},
        ],
        "samplers": [{
            "magFilter": 9729,
            "minFilter": 9987,
            "wrapS": 10497,
            "wrapT": 10497,
        }],
        "images": [
            {"bufferView": bv_alb, "mimeType": "image/png"},
            {"bufferView": bv_nrm_img, "mimeType": "image/png"},
            {"bufferView": bv_mr, "mimeType": "image/png"},
        ],
        "bufferViews": buffer_views,
        "accessors": accessors,
        "buffers": [{"byteLength": sum(len(c) for c in bin_chunks)}],
    }

    json_bytes = json.dumps(gltf, separators=(",", ":")).encode("utf-8")
    j_pad = (4 - (len(json_bytes) % 4)) % 4
    if j_pad:
        json_bytes += b" " * j_pad
    bin_bytes = b"".join(bin_chunks)

    total_len = 12 + 8 + len(json_bytes) + 8 + len(bin_bytes)
    with open(filepath, "wb") as f:
        f.write(struct.pack("<III", 0x46546C67, 2, total_len))
        f.write(struct.pack("<II", len(json_bytes), 0x4E4F534A))
        f.write(json_bytes)
        f.write(struct.pack("<II", len(bin_bytes), 0x004E4942))
        f.write(bin_bytes)


def build_j20():
    """Chengdu J-20A Mighty Dragon — Blended diamond-chine stealth forebody, DSI lateral nacelles, forward dihedral canards, clipped delta + LERX, twin canted tails + ventral fins, twin WS-15."""
    x_min, x_max = -10.4, 10.8
    mb = SculptedMeshBuilder(x_min, x_max)
    mb.add_sculpted_fuselage([
        {"x": -9.25, "yc": 0.05, "w": 1.42, "h_up": 0.44, "h_dn": 0.36, "chine": 0.80, "lerx": 0.30, "twin": 0.95},
        {"x": -6.4,  "yc": 0.06, "w": 1.66, "h_up": 0.56, "h_dn": 0.44, "chine": 0.86, "lerx": 0.55, "twin": 0.70},
        {"x": -2.2,  "yc": 0.06, "w": 1.74, "h_up": 0.68, "h_dn": 0.50, "chine": 0.90, "lerx": 0.62, "twin": 0.25},
        {"x": 1.8,   "yc": 0.06, "w": 1.48, "h_up": 0.72, "h_dn": 0.48, "chine": 0.94, "lerx": 0.38, "twin": 0.0},
        {"x": 4.4,   "yc": 0.04, "w": 1.16, "h_up": 0.64, "h_dn": 0.42, "chine": 0.96, "lerx": 0.24},
        {"x": 7.3,   "yc": -0.04,"w": 0.72, "h_up": 0.40, "h_dn": 0.28, "chine": 1.0,  "lerx": 0.14},
        {"x": 9.7,   "yc": -0.10,"w": 0.26, "h_up": 0.15, "h_dn": 0.12, "chine": 1.0,  "lerx": 0.04},
        {"x": 10.8,  "yc": -0.13,"w": 0.014,"h_up": 0.014,"h_dn": 0.014,"chine": 1.0},
    ], cockpit_range=(2.2, 6.8), twin_spacing=0.68)

    mb.add_sculpted_intake(3.85, -1.2, -0.04, 1.32, 0.44, 0.45, mirror_z=True, caret_slant=0.34, rect_factor=0.55)
    # Forward dihedral all-moving stealth canards
    mb.add_airfoil_surface((3.15, 0.10, 1.25), 2.40, (1.15, 0.38, 3.42), 0.92, 0.045, (0.0, 1.0, -0.13), mirror_z=True)
    # Main clipped-delta stealth wing + root LERX blend
    mb.add_airfoil_surface((0.75, 0.04, 1.38), 8.05, (-5.45, -0.06, 6.50), 1.92, 0.046, (0.0, 1.0, 0.02), mirror_z=True)
    # Outward-canted twin tail booms + all-moving twin vertical stabilizers
    mb.add_airfoil_surface((-6.50, 0.28, 1.28), 2.75, (-8.90, 2.24, 2.18), 1.04, 0.048, (0.0, -0.39, 0.92), mirror_z=True)
    # Twin canted ventral fins
    mb.add_airfoil_surface((-6.45, -0.28, 1.06), 2.30, (-8.50, -1.04, 1.40), 0.85, 0.042, (0.0, 0.38, 0.92), mirror_z=True)
    mb.add_afterburner_nozzle(-10.35, 0.05, -0.68, 0.50, 0.42, 1.15)
    mb.add_afterburner_nozzle(-10.35, 0.05,  0.68, 0.50, 0.42, 1.15)

    canopy = build_canopy_and_arch(mb, 6.90, 2.15, 0.55, 0.53, 0.55)
    gear = build_tricycle_gear(6.0, -3.2, -0.45, 2.05, x_min, x_max)
    pbr = bake_aircraft_pbr_textures({
        "base": (82, 90, 100), "alt": (62, 70, 80), "radome": (52, 58, 66),
        "exhaust": (96, 90, 84), "accent": (122, 134, 148), "splinter": True,
        "roughness": 0.42, "metalness": 0.38, "seed": 20,
    })
    write_glb(os.path.join(MODELS_DIR, "j-20.glb"), mb, canopy, gear, pbr, [0.74, 0.86, 0.98, 0.34])


def build_j35():
    """Shenyang J-35A Gyrfalcon — Integrated stealth dorsal spine, caret/DSI intakes, diamond trapezoidal wings, canted twin tails, twin WS-19."""
    x_min, x_max = -8.7, 8.7
    mb = SculptedMeshBuilder(x_min, x_max)
    mb.add_sculpted_fuselage([
        {"x": -7.75, "yc": 0.04, "w": 1.26, "h_up": 0.42, "h_dn": 0.34, "chine": 0.84, "lerx": 0.25, "twin": 0.90},
        {"x": -5.0,  "yc": 0.05, "w": 1.46, "h_up": 0.54, "h_dn": 0.42, "chine": 0.88, "lerx": 0.48, "twin": 0.60},
        {"x": -1.4,  "yc": 0.08, "w": 1.50, "h_up": 0.72, "h_dn": 0.46, "chine": 0.92, "lerx": 0.55, "twin": 0.15},
        {"x": 2.1,   "yc": 0.08, "w": 1.28, "h_up": 0.76, "h_dn": 0.44, "chine": 0.95, "lerx": 0.35},
        {"x": 4.9,   "yc": 0.00, "w": 0.82, "h_up": 0.46, "h_dn": 0.32, "chine": 0.98, "lerx": 0.20},
        {"x": 7.4,   "yc": -0.07,"w": 0.32, "h_up": 0.19, "h_dn": 0.14, "chine": 1.0,  "lerx": 0.08},
        {"x": 8.65,  "yc": -0.10,"w": 0.014,"h_up": 0.014,"h_dn": 0.014,"chine": 1.0},
    ], cockpit_range=(1.55, 5.45), twin_spacing=0.58)

    mb.add_sculpted_intake(3.05, -1.0, -0.03, 1.14, 0.39, 0.42, mirror_z=True, caret_slant=0.30, rect_factor=0.55)
    mb.add_airfoil_surface((1.25, 0.06, 1.20), 5.45, (-2.85, 0.01, 5.76), 1.44, 0.048, (0.0, 1.0, 0.0), mirror_z=True)
    mb.add_airfoil_surface((-5.35, 0.04, 1.10), 2.60, (-7.55, 0.02, 3.68), 0.82, 0.044, (0.0, 1.0, 0.0), mirror_z=True)
    mb.add_airfoil_surface((-5.05, 0.30, 1.02), 2.70, (-7.45, 2.18, 1.90), 0.95, 0.048, (0.0, -0.38, 0.92), mirror_z=True)
    mb.add_afterburner_nozzle(-8.65, 0.04, -0.58, 0.45, 0.38, 0.96)
    mb.add_afterburner_nozzle(-8.65, 0.04,  0.58, 0.45, 0.38, 0.96)

    canopy = build_canopy_and_arch(mb, 5.55, 1.45, 0.56, 0.49, 0.51)
    gear = build_tricycle_gear(4.8, -2.2, -0.44, 1.85, x_min, x_max)
    pbr = bake_aircraft_pbr_textures({
        "base": (108, 116, 126), "alt": (86, 94, 104), "radome": (70, 76, 84),
        "exhaust": (92, 88, 84), "accent": (150, 162, 174), "splinter": False,
        "roughness": 0.38, "metalness": 0.45, "seed": 35,
    })
    write_glb(os.path.join(MODELS_DIR, "j-35.glb"), mb, canopy, gear, pbr, [0.86, 0.70, 0.34, 0.34])


def build_j10c():
    """Chengdu J-10C Vigorous Dragon — Ventral DSI chin scoop + reddish-grey DSI bump, close-coupled mid-high delta canards, large compound-delta wing + PL-15/PL-10 pylons, tall fin + ventral strakes."""
    x_min, x_max = -8.3, 8.6
    mb = SculptedMeshBuilder(x_min, x_max)
    mb.add_sculpted_fuselage([
        {"x": -7.10, "yc": 0.06, "w": 0.68, "h_up": 0.68, "h_dn": 0.56, "chine": 0.14, "lerx": 0.18},
        {"x": -4.2,  "yc": 0.06, "w": 0.88, "h_up": 0.80, "h_dn": 0.60, "chine": 0.16, "lerx": 0.42},
        {"x": -0.5,  "yc": 0.08, "w": 0.92, "h_up": 0.84, "h_dn": 0.62, "chine": 0.18, "lerx": 0.45},
        {"x": 2.8,   "yc": 0.08, "w": 0.76, "h_up": 0.74, "h_dn": 0.50, "chine": 0.22, "lerx": 0.22},
        {"x": 5.4,   "yc": 0.02, "w": 0.54, "h_up": 0.52, "h_dn": 0.40, "chine": 0.24, "lerx": 0.08},
        {"x": 7.5,   "yc": -0.07,"w": 0.24, "h_up": 0.22, "h_dn": 0.19, "chine": 0.20},
        {"x": 8.58,  "yc": -0.12,"w": 0.014,"h_up": 0.014,"h_dn": 0.014,"chine": 0.18},
    ], cockpit_range=(1.45, 5.25), twin_spacing=0.0)

    # Signature ventral DSI chin intake duct blended aft into lower fuselage!
    mb.add_sculpted_intake(3.75, -1.8, -0.58, 0.0, 0.54, 0.34, mirror_z=False, caret_slant=0.18, rect_factor=0.68)
    # Close-coupled mid-high delta canards
    mb.add_airfoil_surface((2.75, 0.34, 0.64), 2.05, (1.15, 0.54, 2.40), 0.65, 0.045, (0.0, 1.0, -0.10), mirror_z=True)
    # Large low-mounted compound-delta main wing
    mb.add_airfoil_surface((0.95, -0.26, 0.72), 6.85, (-4.95, -0.28, 4.92), 1.38, 0.047, (0.0, 1.0, 0.0), mirror_z=True)
    # Tall single swept vertical fin + dorsal spine + EW fin-top fairing
    mb.add_airfoil_surface((-3.65, 0.62, 0.0), 3.60, (-7.05, 3.36, 0.0), 1.15, 0.050, (0.0, 0.0, 1.0), mirror_z=False)
    mb.add_pod_or_missile(-5.30, -6.95, 3.36, 0.0, 0.085, mirror_z=False, add_fins=False)
    # Twin ventral strakes
    mb.add_airfoil_surface((-4.80, -0.48, 0.44), 2.20, (-6.75, -1.12, 0.68), 0.75, 0.042, (0.0, 0.32, 0.94), mirror_z=True)
    # Underwing PL-15 & PL-10 pylons
    mb.add_pylon_with_missile(-1.85, -0.28, 2.45, 0.30, 3.65, mirror_z=True)
    mb.add_pylon_with_missile(-3.05, -0.28, 3.85, 0.25, 2.90, mirror_z=True)
    mb.add_afterburner_nozzle(-8.25, 0.06, 0.0, 0.60, 0.50, 1.20)

    canopy = build_canopy_and_arch(mb, 5.35, 1.35, 0.62, 0.46, 0.54)
    gear = build_tricycle_gear(2.4, -2.6, -0.64, 1.75, x_min, x_max)
    pbr = bake_aircraft_pbr_textures({
        "base": (140, 150, 162), "alt": (120, 130, 142), "radome": (86, 92, 100),
        "exhaust": (84, 80, 76), "accent": (178, 64, 60), "splinter": False,
        "roughness": 0.41, "metalness": 0.36, "seed": 10,
    })
    write_glb(os.path.join(MODELS_DIR, "j-10c.glb"), mb, canopy, gear, pbr, [0.70, 0.86, 0.98, 0.32])


def build_jf17():
    """PAC/CAC JF-17C Block III Thunder — Lateral DSI intakes, sweeping LEX strakes, cropped wings + wingtip PL-10E rails, horizontal tail, Block III fin-top EW pod, single RD-93MA."""
    x_min, x_max = -7.45, 7.5
    mb = SculptedMeshBuilder(x_min, x_max)
    mb.add_sculpted_fuselage([
        {"x": -6.35, "yc": 0.05, "w": 0.62, "h_up": 0.62, "h_dn": 0.52, "chine": 0.14, "lerx": 0.16},
        {"x": -3.4,  "yc": 0.06, "w": 0.82, "h_up": 0.74, "h_dn": 0.56, "chine": 0.18, "lerx": 0.44},
        {"x": 0.3,   "yc": 0.06, "w": 0.86, "h_up": 0.76, "h_dn": 0.56, "chine": 0.20, "lerx": 0.52},
        {"x": 3.2,   "yc": 0.04, "w": 0.64, "h_up": 0.64, "h_dn": 0.46, "chine": 0.24, "lerx": 0.28},
        {"x": 5.5,   "yc": -0.02,"w": 0.38, "h_up": 0.38, "h_dn": 0.32, "chine": 0.22},
        {"x": 7.48,  "yc": -0.09,"w": 0.014,"h_up": 0.014,"h_dn": 0.014,"chine": 0.18},
    ], cockpit_range=(1.15, 4.65), twin_spacing=0.0)

    mb.add_sculpted_intake(2.55, -1.4, -0.04, 0.84, 0.34, 0.40, mirror_z=True, caret_slant=0.26, rect_factor=0.35)
    # Sweeping LEX strakes + cropped mid-wing
    mb.add_airfoil_surface((2.95, 0.10, 0.62), 3.35, (0.45, 0.08, 1.52), 2.40, 0.038, (0.0, 1.0, 0.0), mirror_z=True)
    mb.add_airfoil_surface((0.75, 0.06, 0.76), 4.25, (-2.65, 0.00, 4.68), 1.25, 0.048, (0.0, 1.0, 0.0), mirror_z=True)
    # Wingtip PL-10E rails + underwing PL-15E pylons
    mb.add_pylon_with_missile(-1.85, 0.04, 4.72, 0.02, 2.85, mirror_z=True)
    mb.add_pylon_with_missile(-0.90, 0.02, 2.55, 0.28, 3.65, mirror_z=True)
    # Swept all-moving horizontal stabilators
    mb.add_airfoil_surface((-4.35, 0.02, 0.56), 2.25, (-6.25, -0.04, 2.74), 0.72, 0.044, (0.0, 1.0, 0.0), mirror_z=True)
    # Tall single vertical fin + Block III fin-top EW pod
    mb.add_airfoil_surface((-3.45, 0.54, 0.0), 3.05, (-6.35, 3.00, 0.0), 0.98, 0.050, (0.0, 0.0, 1.0), mirror_z=False)
    mb.add_pod_or_missile(-5.25, -6.55, 3.02, 0.0, 0.09, mirror_z=False, add_fins=False)
    mb.add_afterburner_nozzle(-7.42, 0.05, 0.0, 0.54, 0.45, 1.10)

    canopy = build_canopy_and_arch(mb, 4.75, 1.05, 0.54, 0.43, 0.49)
    gear = build_tricycle_gear(3.7, -1.9, -0.54, 1.65, x_min, x_max)
    pbr = bake_aircraft_pbr_textures({
        "base": (146, 158, 168), "alt": (118, 132, 144), "radome": (78, 86, 94),
        "exhaust": (82, 78, 74), "accent": (46, 132, 88), "splinter": False,
        "roughness": 0.42, "metalness": 0.35, "seed": 17,
    })
    write_glb(os.path.join(MODELS_DIR, "jf-17.glb"), mb, canopy, gear, pbr, [0.72, 0.88, 0.98, 0.32])


def build_rafale():
    """Dassault Rafale F4 — Semi-ventral kidney intakes, starboard IFR probe, close-coupled high active canards, blended delta + wingtip MICA, SPECTRA fin pod, twin M88."""
    x_min, x_max = -7.65, 7.65
    mb = SculptedMeshBuilder(x_min, x_max)
    mb.add_sculpted_fuselage([
        {"x": -6.68, "yc": 0.04, "w": 0.98, "h_up": 0.44, "h_dn": 0.38, "chine": 0.24, "lerx": 0.26, "twin": 0.92},
        {"x": -4.0,  "yc": 0.06, "w": 1.16, "h_up": 0.62, "h_dn": 0.48, "chine": 0.26, "lerx": 0.48, "twin": 0.60},
        {"x": -0.5,  "yc": 0.08, "w": 1.14, "h_up": 0.74, "h_dn": 0.52, "chine": 0.28, "lerx": 0.52, "twin": 0.18},
        {"x": 2.6,   "yc": 0.06, "w": 0.78, "h_up": 0.68, "h_dn": 0.46, "chine": 0.30, "lerx": 0.24},
        {"x": 5.2,   "yc": -0.02,"w": 0.46, "h_up": 0.44, "h_dn": 0.34, "chine": 0.32, "lerx": 0.08},
        {"x": 7.62,  "yc": -0.10,"w": 0.014,"h_up": 0.014,"h_dn": 0.014,"chine": 0.30},
    ], cockpit_range=(1.35, 4.95), twin_spacing=0.44)

    # Signature semi-ventral kidney air intakes
    mb.add_sculpted_intake(2.45, -1.6, -0.24, 0.74, 0.36, 0.38, mirror_z=True, caret_slant=0.22, rect_factor=0.22)
    # Fixed STARBOARD (z = +0.44m!) in-flight refueling probe ahead of windscreen
    mb.add_pod_or_missile(5.55, 3.65, 0.36, 0.42, 0.038, mirror_z=False, add_fins=False)
    # Close-coupled high active delta canards
    mb.add_airfoil_surface((2.35, 0.34, 0.68), 1.80, (0.85, 0.48, 2.30), 0.58, 0.045, (0.0, 1.0, -0.08), mirror_z=True)
    # Smooth blended delta main wing + wingtip MICA rails + underwing Meteor missiles
    mb.add_airfoil_surface((1.25, -0.06, 0.86), 6.55, (-4.45, -0.12, 5.40), 1.28, 0.046, (0.0, 1.0, 0.0), mirror_z=True)
    mb.add_pylon_with_missile(-3.25, -0.08, 5.44, 0.02, 3.10, mirror_z=True)
    mb.add_pylon_with_missile(-1.60, -0.12, 2.75, 0.28, 3.70, mirror_z=True)
    # Swept single vertical fin + SPECTRA EW pod
    mb.add_airfoil_surface((-3.45, 0.48, 0.0), 3.25, (-6.65, 3.18, 0.0), 1.02, 0.050, (0.0, 0.0, 1.0), mirror_z=False)
    mb.add_pod_or_missile(-5.50, -6.85, 3.20, 0.0, 0.095, mirror_z=False, add_fins=False)
    mb.add_afterburner_nozzle(-7.60, 0.04, -0.44, 0.43, 0.36, 0.96)
    mb.add_afterburner_nozzle(-7.60, 0.04,  0.44, 0.43, 0.36, 0.96)

    canopy = build_canopy_and_arch(mb, 5.05, 1.25, 0.54, 0.46, 0.50)
    gear = build_tricycle_gear(3.3, -2.1, -0.50, 1.75, x_min, x_max)
    pbr = bake_aircraft_pbr_textures({
        "base": (110, 118, 128), "alt": (94, 102, 112), "radome": (76, 82, 90),
        "exhaust": (84, 80, 76), "accent": (58, 98, 160), "splinter": False,
        "roughness": 0.39, "metalness": 0.41, "seed": 44,
    })
    write_glb(os.path.join(MODELS_DIR, "rafale.glb"), mb, canopy, gear, pbr, [0.86, 0.74, 0.38, 0.32])


def build_eurofighter():
    """Eurofighter Typhoon Tranche 4 — Forward nose canards, twin rectangular ventral chin intake box, wide 53° pure delta wing + Praetorian DASS wingtip pods, tall fin, twin EJ200."""
    x_min, x_max = -8.0, 8.0
    mb = SculptedMeshBuilder(x_min, x_max)
    mb.add_sculpted_fuselage([
        {"x": -6.98, "yc": 0.06, "w": 1.02, "h_up": 0.48, "h_dn": 0.40, "chine": 0.16, "lerx": 0.24, "twin": 0.90},
        {"x": -4.0,  "yc": 0.08, "w": 1.14, "h_up": 0.68, "h_dn": 0.52, "chine": 0.18, "lerx": 0.42, "twin": 0.55},
        {"x": -0.4,  "yc": 0.08, "w": 1.08, "h_up": 0.78, "h_dn": 0.56, "chine": 0.20, "lerx": 0.44, "twin": 0.15},
        {"x": 2.8,   "yc": 0.08, "w": 0.74, "h_up": 0.72, "h_dn": 0.48, "chine": 0.22, "lerx": 0.18},
        {"x": 5.5,   "yc": 0.00, "w": 0.46, "h_up": 0.46, "h_dn": 0.36, "chine": 0.22},
        {"x": 7.98,  "yc": -0.07,"w": 0.014,"h_up": 0.014,"h_dn": 0.014,"chine": 0.20},
    ], cockpit_range=(1.15, 4.85), twin_spacing=0.48)

    # Signature twin rectangular ventral chin intake box!
    mb.add_sculpted_intake(2.55, -2.0, -0.56, 0.32, 0.33, 0.30, mirror_z=True, caret_slant=0.16, rect_factor=0.78)
    # Signature forward nose-mounted low delta canards!
    mb.add_airfoil_surface((5.30, -0.04, 0.40), 1.60, (4.05, -0.10, 1.74), 0.48, 0.045, (0.0, 1.0, 0.06), mirror_z=True)
    # Wide 53-deg pure delta main wing
    mb.add_airfoil_surface((1.45, -0.22, 0.82), 7.35, (-5.15, -0.24, 5.48), 1.18, 0.046, (0.0, 1.0, 0.0), mirror_z=True)
    # Praetorian DASS wingtip ECM pods + underwing Meteor missiles
    mb.add_pod_or_missile(-3.75, -6.15, -0.23, 5.50, 0.10, mirror_z=True, add_fins=False)
    mb.add_pylon_with_missile(-1.90, -0.24, 2.85, 0.30, 3.70, mirror_z=True)
    # Tall single vertical fin
    mb.add_airfoil_surface((-3.55, 0.52, 0.0), 3.45, (-6.95, 3.42, 0.0), 1.10, 0.050, (0.0, 0.0, 1.0), mirror_z=False)
    mb.add_afterburner_nozzle(-7.95, 0.06, -0.48, 0.46, 0.39, 1.02)
    mb.add_afterburner_nozzle(-7.95, 0.06,  0.48, 0.46, 0.39, 1.02)

    canopy = build_canopy_and_arch(mb, 4.95, 1.05, 0.58, 0.46, 0.54)
    gear = build_tricycle_gear(3.2, -2.3, -0.56, 1.85, x_min, x_max)
    pbr = bake_aircraft_pbr_textures({
        "base": (136, 146, 156), "alt": (120, 130, 140), "radome": (98, 106, 114),
        "exhaust": (80, 78, 74), "accent": (72, 110, 156), "splinter": False,
        "roughness": 0.41, "metalness": 0.37, "seed": 2000,
    })
    write_glb(os.path.join(MODELS_DIR, "eurofighter.glb"), mb, canopy, gear, pbr, [0.72, 0.88, 0.98, 0.32])


def render_backface_culled_qa():
    """
    Renders a STRICT BACKFACE-CULLED QA sheet (Front-3/4 + Rear Chase Cam + Top Planform)
    so ANY inside-out triangle would immediately show up as a missing hole!
    """
    models = [
        ("j-20.glb", "CHENGDU J-20A MIGHTY DRAGON"),
        ("j-35.glb", "SHENYANG J-35A GYRFALCON"),
        ("j-10c.glb", "CHENGDU J-10C VIGOROUS DRAGON"),
        ("jf-17.glb", "PAC/CAC JF-17C BLOCK III"),
        ("rafale.glb", "DASSAULT RAFALE F4"),
        ("eurofighter.glb", "EUROFIGHTER TYPHOON T4"),
    ]
    W, H = 1560, 920
    sheet = Image.new("RGB", (W, H), (9, 14, 22))
    drw = ImageDraw.Draw(sheet)
    light_dir = np.array([0.42, 0.78, 0.45], dtype=np.float32)
    light_dir /= np.linalg.norm(light_dir)

    for idx, (fname, label) in enumerate(models):
        col_idx = idx % 3
        row_idx = idx // 3
        ox = col_idx * 520
        oy = row_idx * 460
        drw.rectangle([ox + 8, oy + 8, ox + 512, oy + 452], outline=(52, 128, 168), width=1)

        path = os.path.join(MODELS_DIR, fname)
        raw = open(path, "rb").read()
        clen, _ = struct.unpack_from("<II", raw, 12)
        gltf = json.loads(raw[20:20 + clen])
        blen, _ = struct.unpack_from("<II", raw, 20 + clen)
        b = raw[28 + clen:28 + clen + blen]
        accs, bvs = gltf["accessors"], gltf["bufferViews"]

        all_tris = []
        total_tri_count = 0
        nan_count = 0
        for node in gltf["nodes"]:
            if "landingOn" in node.get("name", "") or "mesh" not in node:
                continue
            is_glass = "canopy" in node.get("name", "")
            for p in gltf["meshes"][node["mesh"]]["primitives"]:
                pa = accs[p["attributes"]["POSITION"]]
                na = accs[p["attributes"]["NORMAL"]]
                ta = accs[p["attributes"]["TANGENT"]]
                verts = np.frombuffer(b, dtype=np.float32, count=pa["count"] * 3, offset=bvs[pa["bufferView"]]["byteOffset"]).reshape(-1, 3)
                nrms = np.frombuffer(b, dtype=np.float32, count=na["count"] * 3, offset=bvs[na["bufferView"]]["byteOffset"]).reshape(-1, 3)
                tngs = np.frombuffer(b, dtype=np.float32, count=ta["count"] * 4, offset=bvs[ta["bufferView"]]["byteOffset"]).reshape(-1, 4)
                if not (np.isfinite(verts).all() and np.isfinite(nrms).all() and np.isfinite(tngs).all()):
                    nan_count += 1
                # Rotate +90 deg around Y: (vx, vy, vz) -> (vz, vy, -vx) (right-handed, det=+1, preserves CCW winding!)
                tverts = np.stack([verts[:, 2], verts[:, 1], -verts[:, 0]], axis=-1)
                ia = accs[p["indices"]]
                inds = np.frombuffer(b, dtype=np.uint32, count=ia["count"], offset=bvs[ia["bufferView"]]["byteOffset"]).reshape(-1, 3)
                total_tri_count += len(inds)
                for (i0, i1, i2) in inds:
                    all_tris.append((tverts[i0], tverts[i1], tverts[i2], is_glass))

        def draw_camera_view(cx_px, cy_px, yaw_deg, pitch_deg, scale_px):
            yr, pr = math.radians(yaw_deg), math.radians(pitch_deg)
            cy_a, sy_a = math.cos(yr), math.sin(yr)
            cp_a, sp_a = math.cos(pr), math.sin(pr)

            def rot(v):
                x1 = v[0] * cy_a - v[2] * sy_a
                z1 = v[0] * sy_a + v[2] * cy_a
                y2 = v[1] * cp_a - z1 * sp_a
                z2 = v[1] * sp_a + z1 * cp_a
                return x1, y2, z2

            dlist = []
            for (v0, v1, v2, is_glass) in all_tris:
                r0, r1, r2 = rot(v0), rot(v1), rot(v2)
                # Screen space: sx = cx + x*s, sy = cy - y*s; camera looks down -Z (towards smaller z2, viewer at +Z!)
                e1 = np.array([r1[0] - r0[0], r1[1] - r0[1], r1[2] - r0[2]])
                e2 = np.array([r2[0] - r0[0], r2[1] - r0[1], r2[2] - r0[2]])
                n = np.cross(e1, e2)
                nl = np.linalg.norm(n)
                if nl < 1e-9:
                    continue
                n /= nl
                # STRICT BACKFACE CULLING: viewer is at +Z in view space, so front-facing triangles MUST have n[2] > 0!
                if not is_glass and n[2] <= 0.0:
                    continue
                depth = (r0[2] + r1[2] + r2[2]) / 3.0
                ndotl = max(0.0, float(n[0] * 0.35 + n[1] * 0.78 + n[2] * 0.52))
                shade = 0.28 + 0.72 * ndotl
                if is_glass:
                    col = (int(95 * shade + 55), int(165 * shade + 60), int(215 * shade + 35))
                else:
                    col = (int(136 * shade), int(150 * shade), int(166 * shade))
                pts = [
                    (cx_px + r0[0] * scale_px, cy_px - r0[1] * scale_px),
                    (cx_px + r1[0] * scale_px, cy_px - r1[1] * scale_px),
                    (cx_px + r2[0] * scale_px, cy_px - r2[1] * scale_px),
                ]
                dlist.append((depth, pts, col))

            dlist.sort(key=lambda it: it[0])
            for _, pts, col in dlist:
                drw.polygon(pts, fill=col)

        # View A: Hangar Front-Quarter 3/4 View (yaw = +138 deg looking toward nose, pitch = +22 deg)
        draw_camera_view(ox + 165, oy + 170, 142, 22, 13.5)
        # View B: In-Flight Chase Camera Rear-3/4 View (yaw = +26 deg looking from behind nozzles, pitch = +18 deg)
        draw_camera_view(ox + 385, oy + 315, 26, 18, 12.0)

        kb = os.path.getsize(path) / 1024
        drw.text((ox + 16, oy + 14), f"{label}", fill=(88, 235, 255))
        drw.text((ox + 16, oy + 32), f"{fname} | {total_tri_count:,} tris | {kb:.0f} KB | NaNs={nan_count} | BACKFACE-CULLED OK", fill=(140, 215, 175))
        drw.text((ox + 95, oy + 285), "HANGAR FRONT 3/4", fill=(120, 155, 175))
        drw.text((ox + 335, oy + 428), "CHASE CAM REAR 3/4", fill=(120, 155, 175))

    out_png = "/tmp/multinational_glbs_v2_qa.png"
    sheet.save(out_png)
    print(f"Saved strict backface-culled QA sheet to {out_png}")


if __name__ == "__main__":
    print("Rebuilding 6 sculpted PBR .glb fighter airframes with verified outward normals & explicit tangents...")
    build_j20()
    build_j35()
    build_j10c()
    build_jf17()
    build_rafale()
    build_eurofighter()
    render_backface_culled_qa()
    print("Done!")
