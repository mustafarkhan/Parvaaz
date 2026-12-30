// Makes the models in dist/ small: node tools/pack-models.mjs [dist]. Part of `npm run build`.
//
// The originals in public/models stay as they are. Shapes are stored compressed (EXT_meshopt_compression) and pictures as
// WebP (EXT_texture_webp), which the game unpacks while loading. Finished files are kept in node_modules/.cache, so only
// models that changed are packed again.
import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { cpus } from 'node:os';
import { join } from 'node:path';
import { MeshoptEncoder } from 'meshoptimizer';
import sharp from 'sharp';

const VERSION = '2';
const dist = process.argv[2] ?? 'dist';
const cache = 'node_modules/.cache/models';
const SIZES = { 5120: 1, 5121: 1, 5122: 2, 5123: 2, 5125: 4, 5126: 4 };
const PARTS = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 };

/** Longest side of a picture. Jets fill the screen, and so do ships and big aircraft on a runway. Other vehicles never do. */
function pictureLimit(name, gltf) {
  if (!name.includes('/')) return 2048;
  const span = Math.max(0, ...gltf.accessors.filter((a) => a.type === 'VEC3' && a.max && a.componentType === 5126).map((a) => Math.max(...a.max.map((v, i) => v - a.min[i]))));
  return span > 40 ? 2048 : 1024;
}

function read(bytes) {
  if (bytes.readUInt32LE(0) !== 0x46546c67) throw new Error('not a GLB file');
  const n = bytes.readUInt32LE(12);
  return { gltf: JSON.parse(bytes.subarray(20, 20 + n).toString()), bin: bytes.subarray(28 + n) };
}

async function pack(name, bytes) {
  const { gltf, bin } = read(bytes);
  const chunks = [];
  let size = 0;
  let unpacked = 0;
  const views = [];
  const store = (data) => {
    while (size % 4) {
      chunks.push(Buffer.alloc(1));
      size++;
    }
    const at = size;
    chunks.push(Buffer.from(data.buffer, data.byteOffset, data.byteLength));
    size += data.byteLength;
    return at;
  };
  const viewOf = (i) => {
    const v = gltf.bufferViews[i];
    return { data: bin.subarray(v.byteOffset ?? 0, (v.byteOffset ?? 0) + v.byteLength), stride: v.byteStride, target: v.target };
  };
  /** The numbers of an accessor without gaps other than those that round each item up to four bytes. */
  const numbers = (a) => {
    const item = SIZES[a.componentType] * PARTS[a.type];
    const { data, stride = item } = viewOf(a.bufferView);
    const wide = Math.ceil(item / 4) * 4;
    const out = new Uint8Array(a.count * wide);
    for (let i = 0; i < a.count; i++) out.set(data.subarray((a.byteOffset ?? 0) + i * stride, (a.byteOffset ?? 0) + i * stride + item), i * wide);
    return { out, wide };
  };

  // Which numbers belong to corners, and which lists say how corners make triangles.
  const corners = new Map();
  const lists = new Map();
  for (const mesh of gltf.meshes ?? []) {
    for (const p of mesh.primitives) {
      for (const set of [p.attributes, ...(p.targets ?? [])]) for (const [kind, i] of Object.entries(set)) corners.set(i, kind);
      if (p.indices !== undefined) lists.set(p.indices, (p.mode ?? 4) === 4 && (lists.get(p.indices) ?? true));
    }
  }

  // Triangles and corners in the order the graphics card works through them. It draws faster, and neighbours compress well.
  const uses = new Map();
  const each = (p) => [p.indices, ...Object.values(p.attributes), ...(p.targets ?? []).flatMap((t) => Object.values(t))];
  for (const p of (gltf.meshes ?? []).flatMap((m) => m.primitives)) for (const i of each(p)) uses.set(i, (uses.get(i) ?? 0) + 1);
  const sorted = new Map();
  for (const p of (gltf.meshes ?? []).flatMap((m) => m.primitives)) {
    if (p.indices === undefined || !lists.get(p.indices) || each(p).some((i) => uses.get(i) > 1)) continue;
    const list = gltf.accessors[p.indices];
    if (list.count % 3 || list.componentType === 5121) continue;
    const { out, wide } = numbers(list);
    const order = Uint32Array.from({ length: list.count }, (_, k) => (list.componentType === 5125 ? new DataView(out.buffer).getUint32(k * wide, true) : new DataView(out.buffer).getUint16(k * wide, true)));
    const [to, count] = MeshoptEncoder.reorderMesh(order, true, true);
    for (const i of each(p).slice(1)) {
      const a = gltf.accessors[i];
      const old = numbers(a);
      const moved = new Uint8Array(count * old.wide);
      for (let k = 0; k < a.count; k++) if (to[k] !== 0xffffffff) moved.set(old.out.subarray(k * old.wide, (k + 1) * old.wide), to[k] * old.wide);
      a.count = count;
      sorted.set(i, { out: moved, wide: old.wide });
    }
    list.componentType = count > 65535 ? 5125 : 5123;
    const back = new Uint8Array(order.length * 4);
    const small = new DataView(back.buffer);
    order.forEach((v, k) => small.setUint32(k * 4, v, true));
    sorted.set(p.indices, { out: back, wide: 4 });
  }

  const compressed = (data, count, stride, mode, target) => {
    views.push({
      buffer: 1,
      byteOffset: unpacked,
      byteLength: count * stride,
      ...(mode === 'ATTRIBUTES' ? { byteStride: stride } : {}),
      ...(target ? { target } : {}),
      extensions: { EXT_meshopt_compression: { buffer: 0, byteOffset: store(data), byteLength: data.byteLength, byteStride: stride, count, mode } },
    });
    unpacked += Math.ceil((count * stride) / 4) * 4;
    return views.length - 1;
  };
  const plain = (data, stride, target) => {
    views.push({ buffer: 0, byteOffset: store(data), byteLength: data.byteLength, ...(stride ? { byteStride: stride } : {}), ...(target ? { target } : {}) });
    return views.length - 1;
  };

  gltf.accessors.forEach((a, i) => {
    if (a.sparse || a.bufferView === undefined) throw new Error('sparse accessors are not supported');
    const { out, wide } = sorted.get(i) ?? numbers(a);
    delete a.byteOffset;
    if (lists.get(i) && a.count % 3 === 0 && a.componentType !== 5121) {
      const item = SIZES[a.componentType];
      const tight = new Uint8Array(a.count * item);
      for (let k = 0; k < a.count; k++) tight.set(out.subarray(k * wide, k * wide + item), k * item);
      a.bufferView = compressed(MeshoptEncoder.encodeGltfBuffer(tight, a.count, item, 'TRIANGLES'), a.count, item, 'TRIANGLES', 34963);
      return;
    }
    const kind = corners.get(i);
    if (!kind) {
      const item = SIZES[a.componentType] * PARTS[a.type];
      const tight = new Uint8Array(a.count * item);
      for (let k = 0; k < a.count; k++) tight.set(out.subarray(k * wide, k * wide + item), k * item);
      a.bufferView = plain(tight, undefined, lists.has(i) ? 34963 : undefined);
      return;
    }
    let data = out;
    if (a.componentType === 5126) {
      // Digits beyond what can be seen are dropped: under a millimetre for a jet. The numbers stay ordinary floats.
      const f = new Float32Array(out.buffer);
      const [bits, how] = kind === 'POSITION' ? [16, 'SharedVector'] : /^TEXCOORD/.test(kind) ? [13, 'Separate'] : [11, 'SharedVector'];
      data = MeshoptEncoder.encodeFilterExp(f, a.count, wide, bits, how);
      const v = MeshoptEncoder.encodeGltfBuffer(data, a.count, wide, 'ATTRIBUTES');
      a.bufferView = compressed(v, a.count, wide, 'ATTRIBUTES', 34962);
      views.at(-1).extensions.EXT_meshopt_compression.filter = 'EXPONENTIAL';
      return;
    }
    a.bufferView = compressed(MeshoptEncoder.encodeGltfBuffer(data, a.count, wide, 'ATTRIBUTES'), a.count, wide, 'ATTRIBUTES', 34962);
  });

  const slopes = new Set((gltf.materials ?? []).flatMap((m) => [m.normalTexture, m.extensions?.KHR_materials_clearcoat?.clearcoatNormalTexture]).filter(Boolean).map((t) => gltf.textures[t.index].source));
  const limit = pictureLimit(name, gltf);
  const webp = new Set();
  for (const [i, image] of (gltf.images ?? []).entries()) {
    if (image.bufferView === undefined) throw new Error('pictures outside the file are not supported');
    const { data } = viewOf(image.bufferView);
    const source = sharp(data);
    const { width, height } = await source.metadata();
    const small = await source
      .resize({ width: limit, height: limit, fit: 'inside', withoutEnlargement: true })
      .webp({ quality: slopes.has(i) ? 90 : 84, alphaQuality: 100, smartSubsample: true, effort: 4 })
      .toBuffer();
    if (small.length < data.length || Math.max(width, height) > limit) {
      image.bufferView = plain(small);
      image.mimeType = 'image/webp';
      webp.add(i);
    } else image.bufferView = plain(data);
  }
  for (const t of gltf.textures ?? []) {
    if (!webp.has(t.source)) continue;
    t.extensions = { ...t.extensions, EXT_texture_webp: { source: t.source } };
    delete t.source;
  }

  const needs = ['EXT_meshopt_compression', ...(webp.size ? ['EXT_texture_webp'] : [])];
  gltf.extensionsUsed = [...new Set([...(gltf.extensionsUsed ?? []), ...needs])];
  gltf.extensionsRequired = [...new Set([...(gltf.extensionsRequired ?? []), ...needs])];
  gltf.bufferViews = views;
  while (size % 4) {
    chunks.push(Buffer.alloc(1));
    size++;
  }
  gltf.buffers = [{ byteLength: size }, { byteLength: unpacked, extensions: { EXT_meshopt_compression: { fallback: true } } }];
  let json = Buffer.from(JSON.stringify(gltf));
  json = Buffer.concat([json, Buffer.alloc((4 - (json.length % 4)) % 4, 32)]);
  const head = Buffer.alloc(20);
  head.writeUInt32LE(0x46546c67, 0);
  head.writeUInt32LE(2, 4);
  head.writeUInt32LE(28 + json.length + size, 8);
  head.writeUInt32LE(json.length, 12);
  head.writeUInt32LE(0x4e4f534a, 16);
  const mid = Buffer.alloc(8);
  mid.writeUInt32LE(size, 0);
  mid.writeUInt32LE(0x004e4942, 4);
  return Buffer.concat([head, json, mid, ...chunks]);
}

await MeshoptEncoder.ready;
mkdirSync(cache, { recursive: true });
const root = join(dist, 'models');
const names = readdirSync(root, { recursive: true }).map(String).filter((f) => f.endsWith('.glb'));
let before = 0;
let after = 0;
let made = 0;
const todo = [...names];
await Promise.all(
  Array.from({ length: Math.max(1, Math.min(4, cpus().length - 2)) }, async () => {
    for (let name = todo.pop(); name; name = todo.pop()) {
      const from = join('public/models', name);
      const bytes = readFileSync(existsSync(from) ? from : join(root, name));
      const kept = join(cache, `${createHash('sha256').update(VERSION).update(name.replaceAll('\\', '/')).update(bytes).digest('hex').slice(0, 24)}.glb`);
      if (!existsSync(kept)) {
        try {
          writeFileSync(kept, await pack(name.replaceAll('\\', '/'), bytes));
        } catch (err) {
          console.warn(`${name} stays as it is: ${err.message}`);
          writeFileSync(kept, bytes);
        }
        made++;
      }
      before += bytes.length;
      const size = statSync(kept).size;
      after += Math.min(size, bytes.length);
      copyFileSync(size < bytes.length ? kept : from, join(root, name));
    }
  })
);
console.log(`Models: ${names.length} files, ${(before / 1e6).toFixed(0)} MB made ${(after / 1e6).toFixed(0)} MB (${made} packed now, the rest from the cache).`);
