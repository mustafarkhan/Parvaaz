import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const outDir = path.resolve(__dirname, '../public/models');
fs.mkdirSync(outDir, { recursive: true });

// Remove broken wireframe f22_hd directory that consumed 550MB VRAM
const brokenHd = path.join(outDir, 'f22_hd');
if (fs.existsSync(brokenHd)) {
  fs.rmSync(brokenHd, { recursive: true, force: true });
  console.log('Removed broken f22_hd skeleton asset.');
}

const HF_BASE = 'https://huggingface.co/spaces/cutechicken/3D-Airforce-Simulator/resolve/main/models';

const MODELS = [
  { file: 'f-22.glb', url: `${HF_BASE}/f-22.glb` },
  { file: 'f-35.glb', url: `${HF_BASE}/f-35.glb` },
  { file: 'f-15.glb', url: `${HF_BASE}/f-15.glb` },
  { file: 'f-16.glb', url: `${HF_BASE}/f-16.glb` },
  { file: 'a-10.glb', url: `${HF_BASE}/a-10.glb` },
  { file: 'su-57.glb', url: `${HF_BASE}/su-57.glb` },
  { file: 'su-35.glb', url: `${HF_BASE}/su-35.glb` },
];

async function downloadFile(url, destPath) {
  const res = await fetch(url, { redirect: 'follow' });
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
  const buf = Buffer.from(await res.arrayBuffer());
  if (buf.length < 20 || buf.toString('ascii', 0, 4) !== 'glTF') {
    throw new Error(`Invalid GLB header for ${url}`);
  }
  fs.writeFileSync(destPath, buf);
  return buf.length;
}

for (const m of MODELS) {
  const dest = path.join(outDir, m.file);
  if (fs.existsSync(dest) && fs.statSync(dest).size > 10000) {
    console.log(`[OK] ${m.file} cached (${(fs.statSync(dest).size / 1024 / 1024).toFixed(2)} MB)`);
    continue;
  }
  process.stdout.write(`Downloading ${m.file} ... `);
  const bytes = await downloadFile(m.url, dest);
  console.log(`OK (${(bytes / 1024 / 1024).toFixed(2)} MB)`);
}
