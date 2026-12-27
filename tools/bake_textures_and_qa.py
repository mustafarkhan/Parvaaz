import json, struct, os, math, random
from PIL import Image, ImageDraw, ImageFilter

BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
MODELS_DIR = os.path.join(BASE_DIR, "public/models")
TEX_DIR = os.path.join(BASE_DIR, "public/textures")
os.makedirs(TEX_DIR, exist_ok=True)

# 1. Bake High-Speed Seamless Tileable PBR Detail & Normal Textures (Eliminates 279 per-pixel GPU sin() calls!)
def bake_tileable_noise_grid(grid_n, seed):
    rng = random.Random(seed)
    return [[rng.random() for _ in range(grid_n)] for _ in range(grid_n)]

def sample_periodic_fbm(px, py, size, grids):
    val = 0.0
    amp = 0.52
    norm = 0.0
    for g in grids:
        gn = len(g)
        gx = (px / size) * gn
        gy = (py / size) * gn
        ix = int(gx) % gn
        iy = int(gy) % gn
        ix1 = (ix + 1) % gn
        iy1 = (iy + 1) % gn
        fx = gx - int(gx)
        fy = gy - int(gy)
        ux = fx * fx * (3 - 2 * fx)
        uy = fy * fy * (3 - 2 * fy)
        a = g[iy][ix]
        b = g[iy][ix1]
        c = g[iy1][ix]
        d = g[iy1][ix1]
        v = a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy
        val += v * amp
        norm += amp
        amp *= 0.5
    return val / norm

def bake_terrain_textures():
    sz = 512
    print("Baking seamless 512x512 PBR rock/forest/snow/strata albedo & tangent-space normal maps...")
    g1 = [bake_tileable_noise_grid(n, 100 + n) for n in (8, 16, 32, 64, 128)]
    g2 = [bake_tileable_noise_grid(n, 300 + n) for n in (12, 24, 48, 96, 192)]

    rock_img = Image.new("RGB", (sz, sz))
    forest_img = Image.new("RGB", (sz, sz))
    sand_img = Image.new("RGB", (sz, sz))
    h_buf = [[0.0] * sz for _ in range(sz)]

    r_px = rock_img.load()
    f_px = forest_img.load()
    s_px = sand_img.load()

    for y in range(sz):
        for x in range(sz):
            f1 = sample_periodic_fbm(x, y, sz, g1)
            f2 = sample_periodic_fbm(x, y, sz, g2)
            ridge = 1.0 - abs(f1 * 2.0 - 1.0)
            strata = 0.5 + 0.5 * math.sin((y / sz) * math.pi * 16.0 + f2 * 5.5)
            crag = ridge * 0.65 + strata * 0.20 + f2 * 0.15
            h_buf[y][x] = crag

            # Rich photorealistic dark Alpine granite & scree detail
            rv = int(58 + crag * 95)
            r_px[x, y] = (int(rv * 0.96), int(rv * 0.98), min(255, int(rv * 1.05)))

            # Rich Alpine conifer canopy + meadow variation
            canopy = f2 * 0.6 + ridge * 0.4
            f_px[x, y] = (
                int(24 + canopy * 44),
                int(48 + canopy * 68),
                int(28 + canopy * 36),
            )

            # Stratified Navajo Red Rock sandstone detail
            s_px[x, y] = (
                min(255, int(118 + strata * 88 + f2 * 28)),
                int(52 + strata * 54 + f2 * 22),
                int(32 + strata * 32 + f2 * 14),
            )

    # Bake crisp tangent-space normal map from crag heightfield
    norm_img = Image.new("RGB", (sz, sz))
    n_px = norm_img.load()
    strength = 4.2
    for y in range(sz):
        for x in range(sz):
            dx = (h_buf[y][(x + 1) % sz] - h_buf[y][(x - 1) % sz]) * strength
            dy = (h_buf[(y + 1) % sz][x] - h_buf[(y - 1) % sz][x]) * strength
            nx, ny, nz = -dx, -dy, 1.0
            inv = 1.0 / math.sqrt(nx * nx + ny * ny + nz * nz)
            n_px[x, y] = (
                int((nx * inv * 0.5 + 0.5) * 255),
                int((ny * inv * 0.5 + 0.5) * 255),
                int((nz * inv * 0.5 + 0.5) * 255),
            )

    rock_img.save(os.path.join(TEX_DIR, "terrain_rock.png"))
    forest_img.save(os.path.join(TEX_DIR, "terrain_forest.png"))
    sand_img.save(os.path.join(TEX_DIR, "terrain_sandstone.png"))
    norm_img.save(os.path.join(TEX_DIR, "terrain_normal.png"))
    print("Saved 4 seamless PBR terrain detail maps to public/textures/!")

# 2. Measure & Visually Render All 7 Fleet GLBs to /tmp/fleet_7_qa.png
def q2m(q):
    x,y,z,w = q
    return [[1-2*(y*y+z*z),2*(x*y-z*w),2*(x*z+y*w),0],[2*(x*y+z*w),1-2*(x*x+z*z),2*(y*z-x*w),0],[2*(x*z-y*w),2*(y*z+x*w),1-2*(x*x+y*y),0],[0,0,0,1]]
def mm(A,B): return [[sum(A[i][k]*B[k][j] for k in range(4)) for j in range(4)] for i in range(4)]
def tp(M,p): return [M[0][0]*p[0]+M[0][1]*p[1]+M[0][2]*p[2]+M[0][3], M[1][0]*p[0]+M[1][1]*p[1]+M[1][2]*p[2]+M[1][3], M[2][0]*p[0]+M[2][1]*p[1]+M[2][2]*p[2]+M[2][3]]
def nmat(n):
    if "matrix" in n:
        m = n["matrix"]
        return [[m[0],m[4],m[8],m[12]],[m[1],m[5],m[9],m[13]],[m[2],m[6],m[10],m[14]],[m[3],m[7],m[11],m[15]]]
    M = [[1,0,0,0],[0,1,0,0],[0,0,1,0],[0,0,0,1]]
    if "translation" in n:
        t = n["translation"]; M = mm(M, [[1,0,0,t[0]],[0,1,0,t[1]],[0,0,1,t[2]],[0,0,0,1]])
    if "rotation" in n: M = mm(M, q2m(n["rotation"]))
    if "scale" in n:
        s = n["scale"]; M = mm(M, [[s[0],0,0,0],[0,s[1],0,0],[0,0,s[2],0],[0,0,0,1]])
    return M

def inspect_and_render_fleet():
    fleet = ["f-22.glb", "f-35.glb", "f-15.glb", "f-16.glb", "a-10.glb", "su-57.glb", "su-35.glb"]
    sheet = Image.new("RGB", (1400, 740), (12, 18, 26))
    drw = ImageDraw.Draw(sheet)

    for idx, fname in enumerate(fleet):
        path = os.path.join(MODELS_DIR, fname)
        if not os.path.exists(path):
            print("Missing", fname)
            continue
        raw = open(path, "rb").read()
        clen, _ = struct.unpack_from("<II", raw, 12)
        gltf = json.loads(raw[20:20+clen])
        blen, _ = struct.unpack_from("<II", raw, 20+clen)
        b = raw[28+clen:28+clen+blen]
        nodes, meshes, accs, bvs = gltf["nodes"], gltf["meshes"], gltf["accessors"], gltf["bufferViews"]

        tris = []
        def walk(ni, PM):
            n = nodes[ni]
            nm = (n.get("name") or "").lower()
            if "landingon" in nm: return
            WM = mm(PM, nmat(n))
            if "mesh" in n:
                for p in meshes[n["mesh"]]["primitives"]:
                    pacc = accs[p["attributes"]["POSITION"]]
                    pbv = bvs[pacc["bufferView"]]
                    poff = pbv.get("byteOffset",0) + pacc.get("byteOffset",0)
                    pst = pbv.get("byteStride", 12)
                    verts = []
                    for i in range(pacc["count"]):
                        vx,vy,vz = tp(WM, struct.unpack_from("<fff", b, poff + i*pst))
                        # Rotate +90 deg around Y so +X nose -> -Z forward, +Z right wing -> +X
                        verts.append([vz, vy, -vx])
                    if "indices" in p:
                        iacc = accs[p["indices"]]
                        ibv = bvs[iacc["bufferView"]]
                        ioff = ibv.get("byteOffset",0) + iacc.get("byteOffset",0)
                        fmt = "<H" if iacc["componentType"] == 5123 else "<I"
                        sz = 2 if fmt == "<H" else 4
                        idxs = [struct.unpack_from(fmt, b, ioff + k*sz)[0] for k in range(iacc["count"])]
                        for k in range(0, len(idxs)-2, 3):
                            tris.append((verts[idxs[k]], verts[idxs[k+1]], verts[idxs[k+2]]))
            for c in n.get("children", []): walk(c, WM)
        for r in gltf["scenes"][0]["nodes"]: walk(r, [[1,0,0,0],[0,1,0,0],[0,0,1,0],[0,0,0,1]])

        pts = [pt for t in tris for pt in t]
        mn = [round(min(p[k] for p in pts), 2) for k in range(3)]
        mx = [round(max(p[k] for p in pts), 2) for k in range(3)]
        cx, cy, cz = (mn[0]+mx[0])/2, (mn[1]+mx[1])/2, (mn[2]+mx[2])/2
        span = max(mx[k]-mn[k] for k in range(3))
        print(f"{fname:10s} (Ry+90): min={mn} max={mx} center={[round(cx,2),round(cy,2),round(cz,2)]} lenZ={round(mx[2]-mn[2],2)}")

        col_x = (idx % 4) * 350 + 175
        row_y = (idx // 4) * 360 + 190
        st = sorted(tris, key=lambda t: (t[0][2]+t[1][2]+t[2][2])/3)
        step = max(1, len(st)//4500)
        for a,b2,c in st[::step]:
            ux,uy,uz = b2[0]-a[0], b2[1]-a[1], b2[2]-a[2]
            vx,vy,vz = c[0]-a[0], c[1]-a[1], c[2]-a[2]
            nx,ny,nz = uy*vz-uz*vy, uz*vx-ux*vz, ux*vy-uy*vx
            nl = math.sqrt(nx*nx+ny*ny+nz*nz) or 1.0
            lit = max(0.25, min(1.0, 0.45 + 0.55*(nx*0.35+ny*0.8+nz*0.45)/nl))
            col = (int(150*lit), int(166*lit), int(185*lit))
            proj = lambda p: (col_x + ((p[0]-cx)*0.82 + (p[2]-cz)*0.36)/span*270, row_y - ((p[1]-cy)*0.82 - (p[2]-cz)*0.38)/span*270)
            drw.polygon([proj(a), proj(b2), proj(c)], fill=col)
        drw.text((col_x - 65, row_y - 155), f"{fname.upper()} ({len(tris)} tris)", fill=(80, 245, 175))

    sheet.save("/tmp/fleet_7_qa.png")
    print("Saved /tmp/fleet_7_qa.png")

bake_terrain_textures()
inspect_and_render_fleet()
