// The three still scenes behind ?shot=start|play|end&seed=N. Each one grows a real island from the
// seed and plays the real rules forward, so the same seed always frames the same moment: a title
// orbit, a crystal bridge holding a cracked rim, and the view from the void a moment after a fall.
import { BY_KEY } from './blocks.js';

const AMBER = BY_KEY.amber.id;
const EMBERGLASS = BY_KEY.emberglass.id;

/** The last solid column along +x at `z`, with its top: the rim the bridge leaves from. */
function findRim(world, z) {
  let rim = { x: 4, y: 2 };
  for (let x = 2; x <= 18; x += 1) {
    const top = world.topAt(x, z);
    if (top !== null) rim = { x, y: top };
  }
  return rim;
}

/** Place a block as the player would (non-natural) and report whether it went down. */
function lay(world, x, y, z, id) {
  return world.set(x, y, z, id, false);
}

/**
 * Set up a mid-run scene: two rim waves already gone, a crystal bridge reaching off the newest
 * rim, an amber outpost and a fresh crack spreading around the edge.
 */
function stagePlay(ctx) {
  const { world, player, state, inventory, stats } = ctx;

  // Let two rings fall, so the island has visibly shrunk and the integrity bar is not full.
  for (let i = 0; i < 2; i += 1) {
    world.beginWave();
    world.updateCrumble(4);
  }

  // A little mining history: a stepped pit dug near the beacon.
  const pitY = world.topAt(2, 5);
  if (pitY !== null) {
    world.breakBlock(2, pitY, 5);
    world.breakBlock(3, pitY, 5);
    inventory.moss += 2;
  }

  const rim = findRim(world, 3);
  let placed = 0;
  let amberSpent = 0;
  let emberSpent = 0;

  // The bridge: amber crystal, the one ground a wave will not take.
  for (let i = 1; i <= 4; i += 1) {
    if (lay(world, rim.x + i, rim.y, 3, AMBER)) {
      placed += 1;
      amberSpent += 1;
    }
  }
  if (lay(world, rim.x + 5, rim.y, 3, EMBERGLASS)) {
    placed += 1;
    emberSpent += 1;
  }

  // A short amber rail and a marker post: a build that reads as deliberate.
  if (lay(world, rim.x + 2, rim.y + 1, 4, AMBER)) {
    placed += 1;
    amberSpent += 1;
  }
  if (lay(world, rim.x + 3, rim.y + 1, 4, AMBER)) {
    placed += 1;
    amberSpent += 1;
  }
  const postX = rim.x - 2;
  const postTop = world.topAt(postX, 6);
  if (postTop !== null) {
    if (lay(world, postX, postTop + 1, 6, AMBER)) {
      placed += 1;
      amberSpent += 1;
    }
    if (lay(world, postX, postTop + 2, 6, AMBER)) {
      placed += 1;
      amberSpent += 1;
    }
  }

  inventory.amber = Math.max(0, inventory.amber - amberSpent);
  inventory.emberglass = Math.max(0, inventory.emberglass - emberSpent);
  stats.placed = placed;

  // Stand on the bridge's third block, facing back across the cracked rim toward the beacon.
  player.pos.x = rim.x + 2.5;
  player.pos.z = 3.5;
  player.pos.y = rim.y + 1.02;
  player.yaw = Math.PI / 2;
  player.pitch = -0.18;
  player.onGround = true;

  // A third wave begins and hangs mid-crack for the shot.
  world.beginWave();
  world.updateCrumble(0.6);

  state.time = 13.4;
  state.shake = 0.22;
  state.target = null;
  stats.reach = Math.max(1, Math.floor(world.distance(player.pos.x, player.pos.z)));
  ctx.setMode('play');
}

/** The view from under the isle: the rim already gone, the walker dropping into the cloud sea. */
function stageEnd(ctx) {
  stagePlay(ctx);
  const { player, state, stats, world } = ctx;

  // Slide the camera down and tip it up at the island's keel, as a falling body would see it.
  player.pos.y = -12.5;
  player.pitch = 0.62;
  player.yaw = Math.PI / 2;
  player.onGround = false;
  state.shake = 0;
  state.target = null;
  state.time = 17.2;

  ctx.setMode('lose', {
    score: stats.reach + stats.placed,
    reach: stats.reach,
    placed: stats.placed,
    waves: world.wave,
  });
}

/**
 * Stage a named shot on the current world. `start` keeps the intact island and the title screen;
 * `play` and `end` build the same mid-run scene. Any other name falls back to the title.
 */
export function stageShot(name, ctx) {
  if (name === 'play') {
    stagePlay(ctx);
    return;
  }
  if (name === 'end') {
    stageEnd(ctx);
    return;
  }
  ctx.state.time = 6.2;
  ctx.setMode('title');
}
