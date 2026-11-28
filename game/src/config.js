// Every number Crumble Isle is tuned by, in one place: the island's size and strata, the player's
// body, the crumble clock, the hotbar and the starting pack. Lengths are in blocks, time in seconds.
// The palette is fixed here so the sky, the blocks and the interface share one dusk.

/** The fixed simulation step: physics and crumble advance in these slices, never by the frame time. */
export const STEP = 1 / 60;

/** The world volume, in blocks. The island sits around the origin and the voids fall outside it. */
export const WORLD = { xMin: -24, xMax: 24, yMin: -26, yMax: 24, zMin: -24, zMax: 24 };

/** Island generation. `radius` is the sea-level-ish footprint before the edge wobble. */
export const ISLAND = {
  seed: 7,
  radius: 9.4,
  edgeWobble: 1.5,
  crown: 2,          // the central plateau's height above the datum
  underside: 8,      // how deep the keel reaches under the crown
  crystalVeins: 9,   // amber pockets seeded through the rock
  emberPockets: 4,   // emberglass geodes, rarer and lower
  boulders: 5,       // pitchstone outcrops on the surface
};

/** First-person body: a slim 0.6-wide voxel walker with a generous reach for building bridges. */
export const PLAYER = {
  halfWidth: 0.3,
  height: 1.72,
  eye: 1.58,
  speed: 5.4,
  sprint: 7.4,
  jump: 8.6,
  gravity: 26,
  reach: 5.2,
  spawnLift: 1.4,
};

/** The twist's clock: a grace period, then waves that each bite a ring off the rim. */
export const CRUMBLE = {
  grace: 10,        // seconds before the first wave
  interval: 7.2,    // seconds between waves
  shrink: 0.55,     // how much the safe radius loses per wave
  minRadius: 1.2,   // the core the waves will never chew through
  crackTime: 1.55,  // a cracked block hangs this long before it falls
  crackSpread: 0.45,// random extra hang time per block, so a rim falls in pieces
  tremor: 1.2,      // seconds of screen shake after a ring falls
  maxWaves: 99,
};

/** The five blocks the pack holds, in hotbar order, with the block key each places. */
export const HOTBAR = ['skyrock', 'moss', 'pitchstone', 'amber', 'emberglass'];

/** Starting pack: enough to try a bridge, never enough to coast. */
export const START_PACK = { skyrock: 14, moss: 6, pitchstone: 8, amber: 7, emberglass: 3 };

/** Camera and framing. */
export const VIEW = { fov: 74, near: 0.08, far: 640, sensitivity: 0.0023, maxPitch: 1.45 };

/** The title screen's slow orbit: radius, height, and how long one turn takes. */
export const TITLE_CAM = { radius: 23, height: 11, lookHeight: 2, turn: 46 };

/** Bumps and clicks. */
export const MINE_COOLDOWN = 0.22;
export const PLACE_COOLDOWN = 0.16;

/** The dust hanging over the void: how many specks and how far they drift. */
export const MOTES = 420;

/** Palette shared by sky, fog, blocks and HUD. */
export const PALETTE = {
  skyTop: '#0a2833',
  skyMid: '#1f5b63',
  horizon: '#e8a86a',
  fog: '#2c6670',
  sun: '#ffc27a',
  landmark: '#ffb45e',
  void: '#071219',
};
