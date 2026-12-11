import * as THREE from 'three';

export interface ProceduralTextureSet {
  travertineMap: THREE.CanvasTexture;
  travertineRoughnessMap: THREE.CanvasTexture;
  podiumStoneMap: THREE.CanvasTexture;
  windowGlowMap: THREE.CanvasTexture;
  contactShadowMap: THREE.CanvasTexture;
  waterNormalMap: THREE.DataTexture;
  dispose: () => void;
}

export function createProceduralTextures(maxAnisotropy: number): ProceduralTextureSet {
  // 1. Honed Travertine Limestone Albedo (sRGB)
  const travCanvas = document.createElement('canvas');
  travCanvas.width = 512;
  travCanvas.height = 512;
  const tCtx = travCanvas.getContext('2d')!;
  tCtx.fillStyle = '#E5DEC9';
  tCtx.fillRect(0, 0, 512, 512);

  for (let y = 0; y < 512; y += 2) {
    const wave = Math.sin(y * 0.045) * 6 + Math.cos(y * 0.13) * 3;
    const tone = 222 + Math.round(wave + (Math.random() - 0.5) * 8);
    tCtx.fillStyle = `rgb(${tone}, ${tone - 8}, ${tone - 22})`;
    tCtx.fillRect(0, y, 512, 2);
  }
  // Subtle horizontal stone block seams
  tCtx.strokeStyle = 'rgba(130, 118, 96, 0.22)';
  tCtx.lineWidth = 1;
  for (let y = 64; y < 512; y += 64) {
    tCtx.beginPath();
    tCtx.moveTo(0, y);
    tCtx.lineTo(512, y);
    tCtx.stroke();
  }
  const travertineMap = new THREE.CanvasTexture(travCanvas);
  travertineMap.colorSpace = THREE.SRGBColorSpace;
  travertineMap.wrapS = THREE.RepeatWrapping;
  travertineMap.wrapT = THREE.RepeatWrapping;
  travertineMap.repeat.set(3, 3);
  travertineMap.anisotropy = maxAnisotropy;

  // 2. Travertine Roughness Map (linear)
  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = 256;
  roughCanvas.height = 256;
  const rCtx = roughCanvas.getContext('2d')!;
  rCtx.fillStyle = '#B8B8B8';
  rCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 900; i++) {
    const v = 150 + Math.floor(Math.random() * 65);
    rCtx.fillStyle = `rgb(${v},${v},${v})`;
    rCtx.fillRect(Math.random() * 256, Math.random() * 256, 8 + Math.random() * 24, 2);
  }
  const travertineRoughnessMap = new THREE.CanvasTexture(roughCanvas);
  travertineRoughnessMap.wrapS = THREE.RepeatWrapping;
  travertineRoughnessMap.wrapT = THREE.RepeatWrapping;
  travertineRoughnessMap.repeat.set(3, 3);

  // 3. Granite Promenade Paver Map (sRGB)
  const podCanvas = document.createElement('canvas');
  podCanvas.width = 512;
  podCanvas.height = 512;
  const pCtx = podCanvas.getContext('2d')!;
  pCtx.fillStyle = '#C6BFB3';
  pCtx.fillRect(0, 0, 512, 512);
  const tile = 64;
  for (let gx = 0; gx < 512; gx += tile) {
    for (let gy = 0; gy < 512; gy += tile) {
      const shade = 186 + Math.floor((Math.random() - 0.5) * 16);
      pCtx.fillStyle = `rgb(${shade}, ${shade - 5}, ${shade - 12})`;
      pCtx.fillRect(gx + 1, gy + 1, tile - 2, tile - 2);
    }
  }
  const podiumStoneMap = new THREE.CanvasTexture(podCanvas);
  podiumStoneMap.colorSpace = THREE.SRGBColorSpace;
  podiumStoneMap.wrapS = THREE.RepeatWrapping;
  podiumStoneMap.wrapT = THREE.RepeatWrapping;
  podiumStoneMap.repeat.set(14, 10);
  podiumStoneMap.anisotropy = maxAnisotropy;

  // 4. Architectural Warm Interior Window Glow Grid (sRGB)
  const winCanvas = document.createElement('canvas');
  winCanvas.width = 512;
  winCanvas.height = 512;
  const wCtx = winCanvas.getContext('2d')!;
  wCtx.fillStyle = '#090D12';
  wCtx.fillRect(0, 0, 512, 512);

  const cols = 16;
  const rows = 8;
  const cellW = 512 / cols;
  const cellH = 512 / rows;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const lit = Math.random() > 0.34;
      if (lit) {
        const warmth = Math.random();
        const grad = wCtx.createLinearGradient(0, r * cellH, 0, (r + 1) * cellH);
        if (warmth > 0.5) {
          grad.addColorStop(0, '#FFDCA8');
          grad.addColorStop(0.65, '#D49B5E');
          grad.addColorStop(1, '#583E26');
        } else {
          grad.addColorStop(0, '#FFF1D6');
          grad.addColorStop(0.6, '#B88D5E');
          grad.addColorStop(1, '#3D3125');
        }
        wCtx.fillStyle = grad;
        wCtx.fillRect(c * cellW + 3, r * cellH + 5, cellW - 6, cellH - 10);
      } else {
        wCtx.fillStyle = '#141B24';
        wCtx.fillRect(c * cellW + 3, r * cellH + 5, cellW - 6, cellH - 10);
      }
    }
  }
  const windowGlowMap = new THREE.CanvasTexture(winCanvas);
  windowGlowMap.colorSpace = THREE.SRGBColorSpace;
  windowGlowMap.wrapS = THREE.RepeatWrapping;
  windowGlowMap.wrapT = THREE.RepeatWrapping;
  windowGlowMap.anisotropy = maxAnisotropy;

  // 5. Soft Radial Contact Shadow Map
  const shadowCanvas = document.createElement('canvas');
  shadowCanvas.width = 256;
  shadowCanvas.height = 256;
  const sCtx = shadowCanvas.getContext('2d')!;
  const radial = sCtx.createRadialGradient(128, 128, 12, 128, 128, 128);
  radial.addColorStop(0, 'rgba(6, 8, 12, 0.72)');
  radial.addColorStop(0.55, 'rgba(6, 8, 12, 0.28)');
  radial.addColorStop(1, 'rgba(6, 8, 12, 0)');
  sCtx.fillStyle = radial;
  sCtx.fillRect(0, 0, 256, 256);
  const contactShadowMap = new THREE.CanvasTexture(shadowCanvas);

  // 6. Water Normal Map (DataTexture, linear)
  const wSize = 128;
  const wData = new Uint8Array(wSize * wSize * 4);
  for (let y = 0; y < wSize; y++) {
    for (let x = 0; x < wSize; x++) {
      const idx = (y * wSize + x) * 4;
      const nx = Math.sin((x / wSize) * Math.PI * 6 + Math.cos((y / wSize) * Math.PI * 4)) * 0.22;
      const ny = Math.cos((y / wSize) * Math.PI * 6 - Math.sin((x / wSize) * Math.PI * 4)) * 0.22;
      wData[idx] = Math.round((nx * 0.5 + 0.5) * 255);
      wData[idx + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      wData[idx + 2] = 255;
      wData[idx + 3] = 255;
    }
  }
  const waterNormalMap = new THREE.DataTexture(wData, wSize, wSize, THREE.RGBAFormat);
  waterNormalMap.wrapS = THREE.RepeatWrapping;
  waterNormalMap.wrapT = THREE.RepeatWrapping;
  waterNormalMap.repeat.set(16, 16);
  waterNormalMap.needsUpdate = true;

  return {
    travertineMap,
    travertineRoughnessMap,
    podiumStoneMap,
    windowGlowMap,
    contactShadowMap,
    waterNormalMap,
    dispose: () => {
      travertineMap.dispose();
      travertineRoughnessMap.dispose();
      podiumStoneMap.dispose();
      windowGlowMap.dispose();
      contactShadowMap.dispose();
      waterNormalMap.dispose();
    },
  };
}
