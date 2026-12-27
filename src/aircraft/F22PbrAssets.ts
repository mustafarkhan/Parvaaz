import * as THREE from 'three';

export interface RaptorPbrMaps {
  albedoMap: THREE.CanvasTexture;
  normalMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  metalnessMap: THREE.CanvasTexture;
}

/**
 * Synthesizes 2048x2048 PBR texture maps for the F-22A Raptor:
 * - Two-tone USAF Mod-Eagle Metallic RAM Stealth Camouflage (FS 36251 / FS 36176)
 * - Sawtooth RAM tape seams, weapon bay seams, flush rivet lines, and access hatches
 * - Tangent-space normal map etched from height relief
 * - Roughness & metallic sheen variation maps (F-22 has a distinct metallic-graphite sheen!)
 */
export function generateRaptorPbrMaps(): RaptorPbrMaps {
  const size = 1024;

  const albedoCanvas = document.createElement('canvas');
  albedoCanvas.width = size;
  albedoCanvas.height = size;
  const aCtx = albedoCanvas.getContext('2d')!;

  const heightCanvas = document.createElement('canvas');
  heightCanvas.width = size;
  heightCanvas.height = size;
  const hCtx = heightCanvas.getContext('2d')!;

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rCtx = roughCanvas.getContext('2d')!;

  const metalCanvas = document.createElement('canvas');
  metalCanvas.width = size;
  metalCanvas.height = size;
  const mCtx = metalCanvas.getContext('2d')!;

  // 1. Base USAF Raptor Metallic Silver-Gray (FS 36251)
  aCtx.fillStyle = '#8b95a1';
  aCtx.fillRect(0, 0, size, size);

  hCtx.fillStyle = '#808080';
  hCtx.fillRect(0, 0, size, size);

  rCtx.fillStyle = '#626262'; // ~0.38 roughness for satin stealth metallic sheen
  rCtx.fillRect(0, 0, size, size);

  mCtx.fillStyle = '#8c8c8c'; // ~0.55 metallic graphite/titanium sheen
  mCtx.fillRect(0, 0, size, size);

  // 2. Soft Organic Two-Tone Raptor Darker Ghost Gray Blobs (FS 36176)
  const camoBlobs = [
    [0.25, 0.30, 0.24],
    [0.72, 0.28, 0.22],
    [0.50, 0.55, 0.28],
    [0.20, 0.72, 0.20],
    [0.78, 0.74, 0.21],
    [0.50, 0.18, 0.16],
  ];
  for (const [cx, cy, rad] of camoBlobs) {
    const grad = aCtx.createRadialGradient(
      cx * size,
      cy * size,
      rad * size * 0.15,
      cx * size,
      cy * size,
      rad * size
    );
    grad.addColorStop(0, 'rgba(92, 102, 115, 0.88)');
    grad.addColorStop(0.65, 'rgba(98, 108, 121, 0.55)');
    grad.addColorStop(1, 'rgba(139, 149, 161, 0.0)');
    aCtx.fillStyle = grad;
    aCtx.fillRect(0, 0, size, size);

    // Slightly different metallic flake in darker RAM patches
    const mGrad = mCtx.createRadialGradient(
      cx * size,
      cy * size,
      rad * size * 0.1,
      cx * size,
      cy * size,
      rad * size
    );
    mGrad.addColorStop(0, 'rgba(168, 168, 168, 0.65)');
    mGrad.addColorStop(1, 'rgba(140, 140, 140, 0)');
    mCtx.fillStyle = mGrad;
    mCtx.fillRect(0, 0, size, size);
  }

  // 3. Weathering & Airflow Streak Micro-Grain
  for (let i = 0; i < 4200; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const len = 8 + Math.random() * 38;
    const dark = Math.random() > 0.45;
    aCtx.strokeStyle = dark ? 'rgba(65, 72, 82, 0.07)' : 'rgba(175, 184, 196, 0.06)';
    aCtx.lineWidth = 1 + Math.random() * 1.8;
    aCtx.beginPath();
    aCtx.moveTo(x, y);
    aCtx.lineTo(x, y + len);
    aCtx.stroke();
  }

  // 4. Stealth Sawtooth RAM Tape Borders & Diamond Access Panels
  const drawSawtoothSeam = (yNorm: number, ampPx: number, teeth: number) => {
    const y0 = yNorm * size;
    aCtx.strokeStyle = 'rgba(164, 173, 184, 0.52)';
    aCtx.lineWidth = 3.2;
    rCtx.strokeStyle = '#888888'; // matte RAM tape is rougher than metallic skin
    rCtx.lineWidth = 4.5;
    hCtx.strokeStyle = '#626262'; // recessed panel groove
    hCtx.lineWidth = 2.0;

    for (const ctx of [aCtx, rCtx, hCtx]) {
      ctx.beginPath();
      for (let i = 0; i <= teeth; i++) {
        const px = (i / teeth) * size;
        const py = y0 + (i % 2 === 0 ? -ampPx : ampPx);
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
    }
  };

  for (const ySeam of [0.14, 0.28, 0.44, 0.60, 0.76, 0.89]) {
    drawSawtoothSeam(ySeam, 9, 36);
  }

  // Longitudinal stealth panel grooves & flush rivets
  hCtx.strokeStyle = '#5c5c5c';
  hCtx.lineWidth = 1.6;
  aCtx.strokeStyle = 'rgba(72, 80, 90, 0.36)';
  aCtx.lineWidth = 1.2;
  for (let col = 1; col < 12; col++) {
    const px = (col / 12) * size;
    aCtx.beginPath();
    aCtx.moveTo(px, 0);
    aCtx.lineTo(px, size);
    aCtx.stroke();

    hCtx.beginPath();
    hCtx.moveTo(px, 0);
    hCtx.lineTo(px, size);
    hCtx.stroke();

    // Flush fastener dots along seam
    hCtx.fillStyle = '#525252';
    for (let ry = 8; ry < size; ry += 18) {
      hCtx.fillRect(px - 4, ry, 2, 2);
      hCtx.fillRect(px + 3, ry, 2, 2);
    }
  }

  // 5. Convert Height Map -> Tangent-Space RGB Normal Map
  const normalCanvas = document.createElement('canvas');
  normalCanvas.width = size;
  normalCanvas.height = size;
  const nCtx = normalCanvas.getContext('2d')!;
  const hData = hCtx.getImageData(0, 0, size, size).data;
  const nImg = nCtx.createImageData(size, size);
  const nData = nImg.data;
  const strength = 2.6;

  const sampleH = (x: number, y: number): number => {
    const wx = ((x % size) + size) % size;
    const wy = ((y % size) + size) % size;
    return hData[(wy * size + wx) * 4] / 255;
  };

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dX = (sampleH(x + 1, y) - sampleH(x - 1, y)) * strength;
      const dY = (sampleH(x, y + 1) - sampleH(x, y - 1)) * strength;
      const nx = -dX;
      const ny = -dY;
      const nz = 1.0;
      const invLen = 1.0 / Math.hypot(nx, ny, nz);
      const idx = (y * size + x) * 4;
      nData[idx] = Math.round((nx * invLen * 0.5 + 0.5) * 255);
      nData[idx + 1] = Math.round((ny * invLen * 0.5 + 0.5) * 255);
      nData[idx + 2] = Math.round((nz * invLen * 0.5 + 0.5) * 255);
      nData[idx + 3] = 255;
    }
  }
  nCtx.putImageData(nImg, 0, 0);

  const wrapTex = (canvas: HTMLCanvasElement, srgb = false): THREE.CanvasTexture => {
    const t = new THREE.CanvasTexture(canvas);
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = 8;
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    t.needsUpdate = true;
    return t;
  };

  return {
    albedoMap: wrapTex(albedoCanvas, true),
    normalMap: wrapTex(normalCanvas, false),
    roughnessMap: wrapTex(roughCanvas, false),
    metalnessMap: wrapTex(metalCanvas, false),
  };
}
