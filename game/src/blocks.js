// The isle's five materials, plus air, as original pixel art drawn into canvas textures at boot. Each
// block kind carries the handful of facts the rest of the game asks about it: whether it is solid,
// whether it is an anchor that never crumbles, and the colour the pack and hotbar show.
//
// Nothing here is a downloaded texture: every tile is speckled procedurally from its own palette, so
// the island looks the same for a seed without a single asset file.
import * as THREE from 'three';

/** Air is id 0; solid kinds follow. `anchor` kinds survive every rim wave. */
export const BLOCKS = [
  { id: 0, key: 'air', name: 'Air', solid: false, anchor: false, swatch: 'transparent' },
  {
    id: 1, key: 'skyrock', name: 'Skyrock', solid: true, anchor: false, swatch: '#8aa694',
    base: '#7f9c8c', dark: '#5d7a6b', light: '#a9c4b1', fleck: '#4f9a8c',
  },
  {
    id: 2, key: 'moss', name: 'Moss', solid: true, anchor: false, swatch: '#7fb877',
    base: '#74aa6c', dark: '#527f50', light: '#a6cf8d', fleck: '#3f8f74',
  },
  {
    id: 3, key: 'pitchstone', name: 'Pitchstone', solid: true, anchor: false, swatch: '#4a465e',
    base: '#413e52', dark: '#2c2a3a', light: '#59556f', fleck: '#7a6a8c',
  },
  {
    id: 4, key: 'amber', name: 'Amber crystal', solid: true, anchor: true, swatch: '#ffb45e',
    base: '#e89a45', dark: '#b96e2a', light: '#ffd18a', fleck: '#fff0c4',
  },
  {
    id: 5, key: 'emberglass', name: 'Emberglass', solid: true, anchor: true, swatch: '#ffd9a2',
    base: '#f3c583', dark: '#c28b4d', light: '#fff1cf', fleck: '#ffe1a3',
  },
];

/** key → block definition. */
export const BY_KEY = Object.fromEntries(BLOCKS.map((b) => [b.key, b]));
/** id → block definition, indexed so `BY_ID[id]` is the block itself. */
export const BY_ID = BLOCKS;
/** Every solid block's definition, in id order (air skipped). */
export const SOLID_BLOCKS = BLOCKS.filter((b) => b.solid);
/** Every anchor block's definition: crystal and emberglass. */
export const ANCHOR_KEYS = SOLID_BLOCKS.filter((b) => b.anchor).map((b) => b.key);

/** A tiny deterministic generator for the tile speckles, so a tile is the same on every load. */
function speckleRandom(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Paint one 32×32 block tile: bedrock of colour, grit, a lit top edge and a shadowed bottom edge. */
function paintTile(block) {
  const size = 32;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const rand = speckleRandom(block.id * 977 + 31);

  ctx.fillStyle = block.base;
  ctx.fillRect(0, 0, size, size);

  // Broad tonal patches first, so the tile is not one flat colour.
  for (let i = 0; i < 26; i += 1) {
    ctx.globalAlpha = 0.16 + rand() * 0.14;
    ctx.fillStyle = rand() > 0.5 ? block.dark : block.light;
    const w = 3 + Math.floor(rand() * 6);
    ctx.fillRect(Math.floor(rand() * size), Math.floor(rand() * size), w, w);
  }
  ctx.globalAlpha = 1;

  // Grit.
  for (let i = 0; i < 150; i += 1) {
    const shade = rand();
    ctx.fillStyle = shade > 0.78 ? block.light : shade > 0.42 ? block.dark : block.fleck;
    ctx.globalAlpha = 0.35 + rand() * 0.45;
    ctx.fillRect(Math.floor(rand() * size), Math.floor(rand() * size), 1 + (rand() > 0.85 ? 1 : 0), 1);
  }
  ctx.globalAlpha = 1;

  if (block.key === 'amber' || block.key === 'emberglass') {
    // Cut facets: soft diagonal panes and one bright edge, so crystal reads as crystal.
    for (let i = 0; i < 5; i += 1) {
      const y = Math.floor(rand() * size);
      ctx.globalAlpha = 0.22 + rand() * 0.18;
      ctx.fillStyle = i % 2 === 0 ? block.light : block.dark;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(size, y - 8 - Math.floor(rand() * 8));
      ctx.lineTo(size, y + 2);
      ctx.lineTo(0, y + 10);
      ctx.closePath();
      ctx.fill();
    }
    ctx.globalAlpha = 0.8;
    ctx.fillStyle = block.light;
    ctx.fillRect(5, 4, 1, 10);
    ctx.fillRect(6, 4, 3, 1);
    ctx.globalAlpha = 1;
  }

  // Bevel: the museum-voxel read of a lit cube.
  ctx.globalAlpha = 0.34;
  ctx.fillStyle = block.light;
  ctx.fillRect(0, 0, size, 2);
  ctx.fillRect(0, 0, 2, size);
  ctx.fillStyle = block.dark;
  ctx.fillRect(0, size - 3, size, 3);
  ctx.fillRect(size - 3, 0, 3, size);
  ctx.globalAlpha = 1;

  return canvas;
}

/** The single cube geometry every block is drawn with, and one material per kind. */
export function createBlockAssets() {
  const geometry = new THREE.BoxGeometry(1, 1, 1);
  const materials = {};
  for (const block of SOLID_BLOCKS) {
    const texture = new THREE.CanvasTexture(paintTile(block));
    texture.magFilter = THREE.NearestFilter;
    texture.minFilter = THREE.NearestFilter;
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 1;
    materials[block.key] = new THREE.MeshLambertMaterial({
      map: texture,
      color: 0xffffff,
      transparent: block.key === 'emberglass',
      opacity: block.key === 'emberglass' ? 0.72 : 1,
      emissive: new THREE.Color(block.key === 'amber' ? 0x6b3a10 : block.key === 'emberglass' ? 0x8a5c22 : 0x000000),
      emissiveIntensity: 1,
    });
  }
  return { geometry, materials };
}
