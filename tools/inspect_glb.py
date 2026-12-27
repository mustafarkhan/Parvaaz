import json
import struct
import os
import sys

MODELS_DIR = os.path.join(os.path.dirname(__file__), "../public/models")

def inspect_glb(filename):
    path = os.path.join(MODELS_DIR, filename)
    if not os.path.exists(path):
        print(f"Missing: {filename}")
        return
    with open(path, "rb") as f:
        magic, version, length = struct.unpack("<4sII", f.read(12))
        chunk_len, chunk_type = struct.unpack("<II", f.read(8))
        gltf = json.loads(f.read(chunk_len).decode("utf-8"))

    print(f"\n=== {filename} ({length / 1024 / 1024:.2f} MB) ===")
    nodes = gltf.get("nodes", [])
    meshes = gltf.get("meshes", [])
    materials = gltf.get("materials", [])
    accessors = gltf.get("accessors", [])

    print(f"Nodes: {len(nodes)}, Meshes: {len(meshes)}, Materials: {len(materials)}")
    print("Material names:", [m.get("name") for m in materials])
    print("Node names:", [n.get("name") for n in nodes[:40]])

    # Compute overall min/max from POSITION accessors
    mins = [1e9, 1e9, 1e9]
    maxs = [-1e9, -1e9, -1e9]
    for m in meshes:
        for p in m.get("primitives", []):
            pos_idx = p.get("attributes", {}).get("POSITION")
            if pos_idx is not None:
                acc = accessors[pos_idx]
                if "min" in acc and "max" in acc:
                    for k in range(3):
                        mins[k] = min(mins[k], acc["min"][k])
                        maxs[k] = max(maxs[k], acc["max"][k])
    print(f"Accessor AABB min={[round(v, 3) for v in mins]} max={[round(v, 3) for v in maxs]}")
    for idx, n in enumerate(nodes):
        if "matrix" in n or "rotation" in n or "scale" in n or "translation" in n:
            print(f"  Node[{idx}] '{n.get('name')}': rot={n.get('rotation')} scale={n.get('scale')} trans={n.get('translation')}")

for fname in ["f-22.glb", "su-57.glb", "su-35.glb", "f-16.glb"]:
    inspect_glb(fname)
