import * as THREE from 'three';

export interface ProceduralTextures {
  arenaFloor: THREE.CanvasTexture;
  metalCrate: THREE.CanvasTexture;
  rockCliff: THREE.CanvasTexture;
  voxelWeaponPattern: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
}

export function createProceduralTextures(maxAnisotropy: number): ProceduralTextures {
  // 1. Tactical Arena Floor (crisp grid + subtle brushed concrete grain)
  const floorCanvas = document.createElement('canvas');
  floorCanvas.width = 512;
  floorCanvas.height = 512;
  const fCtx = floorCanvas.getContext('2d')!;
  fCtx.fillStyle = '#1b2230';
  fCtx.fillRect(0, 0, 512, 512);

  // Subtle tile noise
  for (let i = 0; i < 2400; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const v = 22 + Math.floor(Math.random() * 18);
    fCtx.fillStyle = `rgb(${v}, ${v + 6}, ${v + 16})`;
    fCtx.fillRect(x, y, 3, 3);
  }

  // Secondary sub-grid
  fCtx.strokeStyle = 'rgba(148, 163, 184, 0.12)';
  fCtx.lineWidth = 2;
  for (let i = 0; i <= 512; i += 128) {
    fCtx.beginPath();
    fCtx.moveTo(i, 0);
    fCtx.lineTo(i, 512);
    fCtx.stroke();
    fCtx.beginPath();
    fCtx.moveTo(0, i);
    fCtx.lineTo(512, i);
    fCtx.stroke();
  }

  // Outer panel seam
  fCtx.strokeStyle = 'rgba(56, 189, 248, 0.24)';
  fCtx.lineWidth = 4;
  fCtx.strokeRect(2, 2, 508, 508);

  // Corner tactical ticks
  fCtx.fillStyle = 'rgba(56, 189, 248, 0.45)';
  fCtx.fillRect(8, 8, 16, 4);
  fCtx.fillRect(8, 8, 4, 16);

  const arenaFloor = new THREE.CanvasTexture(floorCanvas);
  arenaFloor.wrapS = THREE.RepeatWrapping;
  arenaFloor.wrapT = THREE.RepeatWrapping;
  arenaFloor.repeat.set(34, 34);
  arenaFloor.colorSpace = THREE.SRGBColorSpace;
  arenaFloor.anisotropy = maxAnisotropy;

  // 2. Industrial Metal Crate / Cover Texture
  const crateCanvas = document.createElement('canvas');
  crateCanvas.width = 256;
  crateCanvas.height = 256;
  const cCtx = crateCanvas.getContext('2d')!;
  cCtx.fillStyle = '#2d3748';
  cCtx.fillRect(0, 0, 256, 256);
  cCtx.strokeStyle = '#1a202c';
  cCtx.lineWidth = 14;
  cCtx.strokeRect(7, 7, 242, 242);

  // Diagonal bracing
  cCtx.strokeStyle = '#3b485e';
  cCtx.lineWidth = 8;
  cCtx.beginPath();
  cCtx.moveTo(22, 22);
  cCtx.lineTo(234, 234);
  cCtx.moveTo(234, 22);
  cCtx.lineTo(22, 234);
  cCtx.stroke();

  // Hazard stripe band at bottom
  cCtx.fillStyle = '#d97706';
  cCtx.fillRect(14, 212, 228, 22);
  cCtx.fillStyle = '#111827';
  for (let x = 14; x < 242; x += 24) {
    cCtx.beginPath();
    cCtx.moveTo(x, 212);
    cCtx.lineTo(x + 12, 212);
    cCtx.lineTo(x + 2, 234);
    cCtx.lineTo(x - 10, 234);
    cCtx.closePath();
    cCtx.fill();
  }

  const metalCrate = new THREE.CanvasTexture(crateCanvas);
  metalCrate.colorSpace = THREE.SRGBColorSpace;
  metalCrate.anisotropy = maxAnisotropy;

  // 3. Rock / Canyon Ridge Texture
  const rockCanvas = document.createElement('canvas');
  rockCanvas.width = 256;
  rockCanvas.height = 256;
  const rCtx = rockCanvas.getContext('2d')!;
  rCtx.fillStyle = '#242936';
  rCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 650; i++) {
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    const w = 4 + Math.random() * 18;
    const h = 3 + Math.random() * 10;
    const shade = 26 + Math.floor(Math.random() * 26);
    rCtx.fillStyle = `rgb(${shade}, ${shade + 4}, ${shade + 12})`;
    rCtx.fillRect(x, y, w, h);
  }
  const rockCliff = new THREE.CanvasTexture(rockCanvas);
  rockCliff.wrapS = THREE.RepeatWrapping;
  rockCliff.wrapT = THREE.RepeatWrapping;
  rockCliff.repeat.set(4, 2);
  rockCliff.colorSpace = THREE.SRGBColorSpace;
  rockCliff.anisotropy = maxAnisotropy;

  // 4. Crisp Pixel-Voxel Weapon Detail Pattern (NearestFilter for sharp dot aesthetic)
  const voxCanvas = document.createElement('canvas');
  voxCanvas.width = 32;
  voxCanvas.height = 32;
  const vCtx = voxCanvas.getContext('2d')!;
  vCtx.fillStyle = '#cbd5e1';
  vCtx.fillRect(0, 0, 32, 32);
  for (let y = 0; y < 32; y += 2) {
    for (let x = 0; x < 32; x += 2) {
      const n = ((x * 7 + y * 13) % 11) / 11;
      const shade = Math.floor(175 + n * 55);
      vCtx.fillStyle = `rgb(${shade}, ${shade + 4}, ${shade + 10})`;
      vCtx.fillRect(x, y, 2, 2);
    }
  }
  // Pixel vents
  vCtx.fillStyle = '#475569';
  for (let x = 4; x < 28; x += 4) {
    vCtx.fillRect(x, 12, 2, 6);
  }
  const voxelWeaponPattern = new THREE.CanvasTexture(voxCanvas);
  voxelWeaponPattern.colorSpace = THREE.SRGBColorSpace;
  voxelWeaponPattern.magFilter = THREE.NearestFilter;
  voxelWeaponPattern.minFilter = THREE.NearestFilter;

  // 5. Soft Radial Contact Shadow
  const shadowCanvas = document.createElement('canvas');
  shadowCanvas.width = 128;
  shadowCanvas.height = 128;
  const sCtx = shadowCanvas.getContext('2d')!;
  const grad = sCtx.createRadialGradient(64, 64, 6, 64, 64, 60);
  grad.addColorStop(0, 'rgba(0, 0, 0, 0.72)');
  grad.addColorStop(0.55, 'rgba(0, 0, 0, 0.28)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  sCtx.fillStyle = grad;
  sCtx.fillRect(0, 0, 128, 128);
  const contactShadow = new THREE.CanvasTexture(shadowCanvas);
  contactShadow.colorSpace = THREE.SRGBColorSpace;

  return {
    arenaFloor,
    metalCrate,
    rockCliff,
    voxelWeaponPattern,
    contactShadow,
  };
}
