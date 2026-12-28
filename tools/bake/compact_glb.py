"""Shrinks a baked .glb without touching its shape: packs normals and texture coordinates, and merges equal corners.

    python3 -I tools/bake/compact_glb.py in.glb out.glb

Uses KHR_mesh_quantization, which three.js reads without a decoder. Positions stay as full floats.
"""
import json
import struct
import sys

import numpy as np

KIND = {5121: np.uint8, 5123: np.uint16, 5125: np.uint32, 5126: np.float32}
WIDTH = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3}

raw = open(sys.argv[1], 'rb').read()
size = struct.unpack('<I', raw[12:16])[0]
doc = json.loads(raw[20:20 + size])
body = raw[28 + size:]


def read(index):
    a = doc['accessors'][index]
    v = doc['bufferViews'][a['bufferView']]
    width, kind = WIDTH[a['type']], KIND[a['componentType']]
    tight = width * np.dtype(kind).itemsize
    assert v.get('byteStride', tight) == tight, 'interleaved data is not supported'
    at = v.get('byteOffset', 0) + a.get('byteOffset', 0)
    return np.frombuffer(body, kind, a['count'] * width, at).reshape(-1, width)


out, views, accessors = bytearray(), [], []


def put(data, **extra):
    out.extend(b'\0' * (-len(out) % 4))
    views.append({'buffer': 0, 'byteOffset': len(out), 'byteLength': data.nbytes, **extra})
    out.extend(data.tobytes())
    return len(views) - 1


def accessor(data, component, kind, target, **extra):
    stride = {'byteStride': data.dtype.itemsize * data.shape[1]} if target == 34962 else {}
    accessors.append({'bufferView': put(data, target=target, **stride), 'componentType': component,
                      'count': len(data), 'type': kind, **extra})
    return len(accessors) - 1


for image in doc.get('images', []):
    v = doc['bufferViews'][image['bufferView']]
    image['bufferView'] = put(np.frombuffer(body, np.uint8, v['byteLength'], v.get('byteOffset', 0)))

before = after = 0
for mesh in doc['meshes']:
    for p in mesh['primitives']:
        at = p['attributes']
        assert set(at) <= {'POSITION', 'NORMAL', 'TEXCOORD_0'}, sorted(at)
        pos = read(at['POSITION'])
        nrm = read(at['NORMAL'])
        nrm = np.round(nrm / np.maximum(np.linalg.norm(nrm, axis=1, keepdims=True), 1e-9) * 127).astype(np.int8)
        nrm = np.hstack([nrm, np.zeros((len(nrm), 1), np.int8)])
        parts = [pos, nrm]
        packed = False
        if 'TEXCOORD_0' in at:
            uv = read(at['TEXCOORD_0'])
            packed = uv.min() >= 0 and uv.max() <= 1
            parts.append(np.round(uv * 65535).astype(np.uint16) if packed else uv)
        rows = np.hstack([np.ascontiguousarray(x).view(np.uint8).reshape(len(pos), -1) for x in parts])
        keys = np.ascontiguousarray(rows).view(f'V{rows.shape[1]}').ravel()
        _, first, where = np.unique(keys, return_index=True, return_inverse=True)
        index = where[read(p['indices']).ravel()] if 'indices' in p else where
        before, after = before + len(pos), after + len(first)
        pos = pos[first]
        at['POSITION'] = accessor(pos, 5126, 'VEC3', 34962, min=pos.min(0).tolist(), max=pos.max(0).tolist())
        at['NORMAL'] = accessor(nrm[first], 5120, 'VEC3', 34962, normalized=True)
        if len(parts) == 3:
            uv = parts[2][first]
            at['TEXCOORD_0'] = (accessor(uv, 5123, 'VEC2', 34962, normalized=True) if packed
                                else accessor(uv, 5126, 'VEC2', 34962))
        small = len(first) < 65535
        p['indices'] = accessor(index.reshape(-1, 1).astype(np.uint16 if small else np.uint32),
                                5123 if small else 5125, 'SCALAR', 34963)

out.extend(b'\0' * (-len(out) % 4))
doc.update(bufferViews=views, accessors=accessors, buffers=[{'byteLength': len(out)}])
for key in ('extensionsUsed', 'extensionsRequired'):
    doc[key] = sorted({*doc.get(key, []), 'KHR_mesh_quantization'})
head = json.dumps(doc, separators=(',', ':')).encode()
head += b' ' * (-len(head) % 4)
with open(sys.argv[2], 'wb') as f:
    f.write(struct.pack('<4sII', b'glTF', 2, 28 + len(head) + len(out)))
    f.write(struct.pack('<I4s', len(head), b'JSON') + head + struct.pack('<I4s', len(out), b'BIN\0') + out)
print(f'{before} corners to {after}, {len(raw) / 1e6:.1f} MB to {(28 + len(head) + len(out)) / 1e6:.1f} MB')
