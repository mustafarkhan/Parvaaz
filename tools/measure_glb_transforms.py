import json, struct, os, math

MODELS_DIR = os.path.join(os.path.dirname(__file__), "../public/models")

def quat_to_mat(q):
    x, y, z, w = q
    return [
        [1 - 2*(y*y + z*z), 2*(x*y - z*w),     2*(x*z + y*w),     0],
        [2*(x*y + z*w),     1 - 2*(x*x + z*z), 2*(y*z - x*w),     0],
        [2*(x*z - y*w),     2*(y*z + x*w),     1 - 2*(x*x + y*y), 0],
        [0, 0, 0, 1],
    ]

def mat_mul(A, B):
    return [[sum(A[i][k] * B[k][j] for k in range(4)) for j in range(4)] for i in range(4)]

def transform_pt(M, p):
    return [
        M[0][0]*p[0] + M[0][1]*p[1] + M[0][2]*p[2] + M[0][3],
        M[1][0]*p[0] + M[1][1]*p[1] + M[1][2]*p[2] + M[1][3],
        M[2][0]*p[0] + M[2][1]*p[1] + M[2][2]*p[2] + M[2][3],
    ]

def node_local_mat(node):
    if "matrix" in node:
        m = node["matrix"]
        # glTF column-major 4x4
        return [
            [m[0], m[4], m[8],  m[12]],
            [m[1], m[5], m[9],  m[13]],
            [m[2], m[6], m[10], m[14]],
            [m[3], m[7], m[11], m[15]],
        ]
    M = [[1,0,0,0],[0,1,0,0],[0,0,1,0],[0,0,0,1]]
    if "translation" in node:
        t = node["translation"]
        T = [[1,0,0,t[0]],[0,1,0,t[1]],[0,0,1,t[2]],[0,0,0,1]]
        M = mat_mul(M, T)
    if "rotation" in node:
        M = mat_mul(M, quat_to_mat(node["rotation"]))
    if "scale" in node:
        s = node["scale"]
        S = [[s[0],0,0,0],[0,s[1],0,0],[0,0,s[2],0],[0,0,0,1]]
        M = mat_mul(M, S)
    return M

def measure_glb(filename):
    path = os.path.join(MODELS_DIR, filename)
    with open(path, "rb") as f:
        f.read(12)
        clen, _ = struct.unpack("<II", f.read(8))
        gltf = json.loads(f.read(clen).decode("utf-8"))
        blen, _ = struct.unpack("<II", f.read(8))
        bin_data = f.read(blen)

    nodes = gltf["nodes"]
    meshes = gltf["meshes"]
    accessors = gltf["accessors"]
    buffer_views = gltf["bufferViews"]
    roots = gltf["scenes"][0]["nodes"]

    print(f"\n================ {filename} ================")
    def walk(n_idx, parent_mat):
        node = nodes[n_idx]
        world_mat = mat_mul(parent_mat, node_local_mat(node))
        if "mesh" in node:
            mesh = meshes[node["mesh"]]
            mins = [1e9, 1e9, 1e9]
            maxs = [-1e9, -1e9, -1e9]
            # Also find extremes along X and Z to tell which end is sharp nose vs wide wings/tail!
            sample_pts = []
            for prim in mesh["primitives"]:
                acc = accessors[prim["attributes"]["POSITION"]]
                bv = buffer_views[acc["bufferView"]]
                offset = bv.get("byteOffset", 0) + acc.get("byteOffset", 0)
                stride = bv.get("byteStride", 12)
                count = acc["count"]
                for i in range(0, count, max(1, count // 500)):
                    px, py, pz = struct.unpack_from("<fff", bin_data, offset + i * stride)
                    wp = transform_pt(world_mat, [px, py, pz])
                    sample_pts.append(wp)
                    for k in range(3):
                        mins[k] = min(mins[k], wp[k])
                        maxs[k] = max(maxs[k], wp[k])
            print(f"  Mesh '{node.get('name')}' -> world min={[round(v,2) for v in mins]} max={[round(v,2) for v in maxs]}")
            if "airframe" in (node.get("name") or "").lower() or node["mesh"] == 0:
                # Check width (Y or X or Z) near min vs max of longest axis
                spans = [maxs[k] - mins[k] for k in range(3)]
                print(f"    Spans XYZ = {[round(s,2) for s in spans]}")
                # Print X-span at front 10% vs back 10% of X and Z
                for axis, aname in [(0, 'X'), (2, 'Z')]:
                    lo = mins[axis] + 0.08 * spans[axis]
                    hi = maxs[axis] - 0.08 * spans[axis]
                    other = 2 if axis == 0 else 0
                    lo_pts = [abs(p[other]) for p in sample_pts if p[axis] < lo]
                    hi_pts = [abs(p[other]) for p in sample_pts if p[axis] > hi]
                    print(f"    Axis {aname}: near min({round(mins[axis],1)}) half-width={round(max(lo_pts or [0]),2)}, near max({round(maxs[axis],1)}) half-width={round(max(hi_pts or [0]),2)}")
        for c in node.get("children", []):
            walk(c, world_mat)

    I = [[1,0,0,0],[0,1,0,0],[0,0,1,0],[0,0,0,1]]
    for r in roots:
        walk(r, I)

for fn in ["f-22.glb", "su-57.glb", "su-35.glb", "f-16.glb"]:
    measure_glb(fn)
