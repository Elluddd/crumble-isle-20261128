// The isle itself: one seeded voxel volume, its generation, and the twist's clock. The world knows
// nothing about cameras or meshes; it is a grid, a list of cracking blocks and the safe radius the
// rim waves eat into. main.js asks it what is solid and steps its crumble clock; render.js reads it.
import { BLOCKS, BY_KEY } from './blocks.js';
import { CRUMBLE, ISLAND, WORLD } from './config.js';

/** A small deterministic generator: the same seed grows the same island, down to the last fleck. */
export function mulberry32(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const SX = WORLD.xMax - WORLD.xMin + 1;
const SY = WORLD.yMax - WORLD.yMin + 1;
const SZ = WORLD.zMax - WORLD.zMin + 1;
const STRIDE_Y = SX * SZ;
const STRIDE_Z = SX;

const AIR = 0;
const SKYROCK = BY_KEY.skyrock.id;
const MOSS = BY_KEY.moss.id;
const PITCHSTONE = BY_KEY.pitchstone.id;
const AMBER = BY_KEY.amber.id;
const EMBERGLASS = BY_KEY.emberglass.id;
const ANCHOR_IDS = new Set(BLOCKS.filter((b) => b.anchor).map((b) => b.id));

const insideX = (x) => x >= WORLD.xMin && x <= WORLD.xMax;
const insideY = (y) => y >= WORLD.yMin && y <= WORLD.yMax;
const insideZ = (z) => z >= WORLD.zMin && z <= WORLD.zMax;

/** A block's index in the flat grid, or -1 when the coordinate is outside the world. */
function indexOf(x, y, z) {
  if (!insideX(x) || !insideY(y) || !insideZ(z)) return -1;
  return (y - WORLD.yMin) * STRIDE_Y + (z - WORLD.zMin) * STRIDE_Z + (x - WORLD.xMin);
}

/** Width of the island at a given compass angle: three slow sines make a nibbled, hand-carved coast. */
function coastAt(angle, seed) {
  const wobble =
    Math.sin(angle * 3 + seed * 0.37) * 0.52 +
    Math.sin(angle * 7 + seed * 0.11 + 1.7) * 0.27 +
    Math.cos(angle * 11 - seed * 0.23) * 0.14;
  return ISLAND.radius + wobble * ISLAND.edgeWobble;
}

/** The surface's slow roll, so the island is a place rather than a disc. */
function surfaceAt(x, z, seed) {
  const roll =
    Math.sin(x * 0.6 + seed * 0.21) * 0.5 +
    Math.cos(z * 0.5 - seed * 0.17) * 0.5 +
    Math.sin((x + z) * 0.32 + seed * 0.09) * 0.4;
  return ISLAND.crown + Math.round(roll * 1.15);
}

/**
 * Grow one island into a fresh world. Returns the world handle every other module uses.
 */
export function createWorld(seed = ISLAND.seed) {
  const rng = mulberry32((seed * 2654435761) ^ 0x9e3779b9);
  const blocks = new Uint8Array(SX * SY * SZ);
  const natural = new Uint8Array(SX * SY * SZ);
  const cracks = new Map();

  const world = {
    seed,
    blocks,
    natural,
    cracks,
    rng,
    totalSolid: 0,
    naturalTotal: 0,
    naturalLeft: 0,
    revision: 0,
    currentRadius: ISLAND.radius,
    initialRadius: ISLAND.radius,
    wave: 0,
    nextWaveIn: CRUMBLE.grace,
    lastWaveCracked: 0,
    centerTop: 0,
    spawn: { x: 2.2, y: 4, z: 2.2 },

    /** Block id at a coordinate; outside the world and empty cells are both air. */
    get(x, y, z) {
      const i = indexOf(x, y, z);
      return i < 0 ? AIR : blocks[i];
    },

    /** Whether a coordinate holds a solid block. */
    isSolid(x, y, z) {
      const i = indexOf(x, y, z);
      return i >= 0 && blocks[i] !== AIR;
    },

    /** Horizontal distance from the isle's middle, in blocks. */
    distance(x, z) {
      return Math.hypot(x + 0.5, z + 0.5);
    },

    /** Put a block down. `natural` marks it as part of the original island for the integrity score. */
    set(x, y, z, id, isNatural = false) {
      const i = indexOf(x, y, z);
      if (i < 0) return false;
      const before = blocks[i];
      if (before === id) return false;
      if (before !== AIR && natural[i]) world.naturalLeft -= 1;
      blocks[i] = id;
      natural[i] = id !== AIR && isNatural ? 1 : 0;
      if (id !== AIR) world.totalSolid += 1;
      else world.totalSolid -= 1;
      if (id === AIR) cracks.delete(i);
      world.revision += 1;
      return true;
    },

    /** Break a block outright, cracking entry and all. Returns the id that was there. */
    breakBlock(x, y, z) {
      const i = indexOf(x, y, z);
      if (i < 0 || blocks[i] === AIR) return AIR;
      const id = blocks[i];
      world.set(x, y, z, AIR);
      return id;
    },

    /** Visit every solid block: (x, y, z, id, key). */
    forEachSolid(cb) {
      for (let y = WORLD.yMin; y <= WORLD.yMax; y += 1) {
        for (let z = WORLD.zMin; z <= WORLD.zMax; z += 1) {
          const base = (y - WORLD.yMin) * STRIDE_Y + (z - WORLD.zMin) * STRIDE_Z - WORLD.xMin;
          for (let x = WORLD.xMin; x <= WORLD.xMax; x += 1) {
            const id = blocks[base + x];
            if (id !== AIR) cb(x, y, z, id, BLOCKS[id].key);
          }
        }
      }
    },

    /** The top-most solid block's y in a column, or null for the void. */
    topAt(x, z) {
      for (let y = WORLD.yMax; y >= WORLD.yMin; y -= 1) if (world.isSolid(x, y, z)) return y;
      return null;
    },

    /** How much of the original island is still standing, 0 to 1. */
    integrity() {
      return world.naturalTotal === 0 ? 0 : world.naturalLeft / world.naturalTotal;
    },

    /** The crack state of a block (progress 0 to 1 and its total hang time), or null. */
    crackAt(x, y, z) {
      const i = indexOf(x, y, z);
      return i < 0 ? null : cracks.get(i) ?? null;
    },

    /**
     * Step the crumble clock. Cracks advance first; a wave starts when its interval is up. Returns
     * what happened this step so main.js can make a sound and show a message.
     */
    updateCrumble(dt) {
      const result = { wave: 0, cracked: 0, fell: 0, warn: false };
      world.nextWaveIn -= dt;
      if (world.nextWaveIn <= 0 && world.wave < CRUMBLE.maxWaves) {
        result.cracked = world.beginWave();
        result.wave = world.wave;
      }
      if (world.nextWaveIn < 2 && world.nextWaveIn > 0) result.warn = true;

      for (const [i, crack] of cracks) {
        crack.t -= dt;
        if (crack.t > 0) continue;
        world.breakBlock(crack.x, crack.y, crack.z);
        result.fell += 1;
      }
      return result;
    },

    /**
     * Peel one ring off the safe radius and mark every unprotected solid block outside it as
     * cracking. Anchors — amber and emberglass — are exempt: they are the ground that outlives waves.
     */
    beginWave() {
      world.wave += 1;
      world.nextWaveIn += CRUMBLE.interval;
      world.currentRadius = Math.max(CRUMBLE.minRadius, world.currentRadius - CRUMBLE.shrink);
      let cracked = 0;
      for (let y = WORLD.yMin; y <= WORLD.yMax; y += 1) {
        for (let z = WORLD.zMin; z <= WORLD.zMax; z += 1) {
          for (let x = WORLD.xMin; x <= WORLD.xMax; x += 1) {
            const i = indexOf(x, y, z);
            if (blocks[i] === AIR || ANCHOR_IDS.has(blocks[i]) || cracks.has(i)) continue;
            if (world.distance(x, z) <= world.currentRadius) continue;
            cracks.set(i, {
              x, y, z,
              total: CRUMBLE.crackTime + rng() * CRUMBLE.crackSpread,
              t: CRUMBLE.crackTime + rng() * CRUMBLE.crackSpread,
            });
            cracked += 1;
          }
        }
      }
      world.lastWaveCracked = cracked;
      world.revision += 1;
      return cracked;
    },

    /** A voxel walk along a ray (Amanatides–Woo): the first solid block hit within `maxDist`. */
    raycast(origin, direction, maxDist) {
      let x = Math.floor(origin.x);
      let y = Math.floor(origin.y);
      let z = Math.floor(origin.z);
      const stepX = direction.x > 0 ? 1 : -1;
      const stepY = direction.y > 0 ? 1 : -1;
      const stepZ = direction.z > 0 ? 1 : -1;
      const tDeltaX = Math.abs(1 / (direction.x || 1e-9));
      const tDeltaY = Math.abs(1 / (direction.y || 1e-9));
      const tDeltaZ = Math.abs(1 / (direction.z || 1e-9));
      let tMaxX = ((stepX > 0 ? x + 1 - origin.x : origin.x - x) || 1e-9) * tDeltaX;
      let tMaxY = ((stepY > 0 ? y + 1 - origin.y : origin.y - y) || 1e-9) * tDeltaY;
      let tMaxZ = ((stepZ > 0 ? z + 1 - origin.z : origin.z - z) || 1e-9) * tDeltaZ;
      let normal = { x: 0, y: 0, z: 0 };
      let travelled = 0;

      for (let guard = 0; guard < 96; guard += 1) {
        if (world.isSolid(x, y, z)) return { x, y, z, normal, distance: travelled };
        if (tMaxX < tMaxY && tMaxX < tMaxZ) {
          x += stepX;
          travelled = tMaxX;
          tMaxX += tDeltaX;
          normal = { x: -stepX, y: 0, z: 0 };
        } else if (tMaxY < tMaxZ) {
          y += stepY;
          travelled = tMaxY;
          tMaxY += tDeltaY;
          normal = { x: 0, y: -stepY, z: 0 };
        } else {
          z += stepZ;
          travelled = tMaxZ;
          tMaxZ += tDeltaZ;
          normal = { x: 0, y: 0, z: -stepZ };
        }
        if (travelled > maxDist) return null;
      }
      return null;
    },
  };

  // ---- generate ----
  const R = ISLAND.radius + ISLAND.edgeWobble + 2;
  for (let z = -Math.ceil(R); z <= Math.ceil(R); z += 1) {
    for (let x = -Math.ceil(R); x <= Math.ceil(R); x += 1) {
      const d = world.distance(x, z);
      const coast = coastAt(Math.atan2(z + 0.5, x + 0.5), seed);
      if (d > coast) continue;
      const top = surfaceAt(x, z, seed);
      const depth = Math.max(1, Math.round(Math.sqrt(Math.max(0, coast * coast - d * d)) * 0.9));
      const bottom = top - depth;
      for (let y = bottom; y <= top; y += 1) {
        let id = SKYROCK;
        if (y === top) id = MOSS;
        else if (y < bottom + Math.max(1, Math.round(depth * 0.42))) id = PITCHSTONE;
        world.set(x, y, z, id, true);
      }
      const columnTop = Math.max(top, world.topAt(x, z) ?? top);
      if (columnTop > world.centerTop) world.centerTop = columnTop;
    }
  }

  // ---- flourishes: crystal veins, ember geodes, pitchstone boulders, and the centre beacon ----
  const solidSpots = [];
  for (let y = WORLD.yMin; y <= WORLD.yMax; y += 1) {
    for (let z = WORLD.zMin; z <= WORLD.zMax; z += 1) {
      for (let x = WORLD.xMin; x <= WORLD.xMax; x += 1) {
        if (world.isSolid(x, y, z) && world.distance(x, z) < ISLAND.radius - 1) solidSpots.push([x, y, z]);
      }
    }
  }
  const pickSpot = () => solidSpots[Math.floor(rng() * solidSpots.length)] ?? [0, 1, 0];
  const growPocket = (id, count) => {
    let [x, y, z] = pickSpot();
    for (let i = 0; i < count; i += 1) {
      world.set(x, y, z, id, true);
      const dir = Math.floor(rng() * 6);
      x += dir === 0 ? 1 : dir === 1 ? -1 : 0;
      y += dir === 2 ? 1 : dir === 3 ? -1 : 0;
      z += dir === 4 ? 1 : dir === 5 ? -1 : 0;
    }
  };
  for (let i = 0; i < ISLAND.crystalVeins; i += 1) growPocket(AMBER, 3 + Math.floor(rng() * 3));
  for (let i = 0; i < ISLAND.emberPockets; i += 1) growPocket(EMBERGLASS, 2 + Math.floor(rng() * 3));

  // A few crystal spires break the surface, so amber is visible from the door.
  for (let i = 0; i < 4; i += 1) {
    const angle = rng() * Math.PI * 2;
    const d = 3 + rng() * 4.4;
    const x = Math.floor(Math.cos(angle) * d);
    const z = Math.floor(Math.sin(angle) * d);
    const top = world.topAt(x, z);
    if (top === null) continue;
    const height = 1 + Math.floor(rng() * 3);
    for (let h = 1; h <= height; h += 1) world.set(x, top + h, z, h === height ? EMBERGLASS : AMBER, true);
  }

  // Boulders: squat pitchstone outcrops to jump on.
  for (let i = 0; i < ISLAND.boulders; i += 1) {
    const angle = rng() * Math.PI * 2;
    const d = 2.6 + rng() * 4.8;
    const x = Math.floor(Math.cos(angle) * d);
    const z = Math.floor(Math.sin(angle) * d);
    const top = world.topAt(x, z);
    if (top === null) continue;
    const height = 1 + Math.floor(rng() * 2);
    for (let h = 1; h <= height; h += 1) world.set(x, top + h, z, PITCHSTONE, true);
  }

  // The beacon: a tall amber spar at the island's heart, the one thing every wave leaves alone.
  const centre = world.topAt(0, 0) ?? 1;
  const beaconHeight = 5;
  for (let h = 1; h <= beaconHeight; h += 1) {
    world.set(0, centre + h, 0, h === beaconHeight ? EMBERGLASS : AMBER, true);
  }
  world.centerTop = Math.max(world.centerTop, centre + beaconHeight);

  // Spawn on a neighbour column of the beacon, with a little air under the boots.
  let spawnTop = world.topAt(2, 2);
  if (spawnTop === null) spawnTop = centre;
  world.spawn = { x: 2.5, y: spawnTop + 1.02, z: 2.5 };

  world.currentRadius = world.initialRadius - 0.15;

  // The integrity denominator: every solid cell the island was born with (flourishes included).
  world.naturalTotal = 0;
  for (let i = 0; i < blocks.length; i += 1) if (blocks[i] !== AIR) world.naturalTotal += 1;
  world.naturalLeft = world.naturalTotal;
  world.totalSolid = world.naturalTotal;
  world.revision += 1;
  return world;
}
