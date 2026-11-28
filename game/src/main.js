// Boot and the one loop: a fresh seeded island, a first-person walker, the crumble clock and the
// mode switch between title, play, pause and the fall. Input is read every frame; the simulation
// advances in fixed 1/60 s steps; the renderer paints whatever the world now holds.
//
// ?seed=N fixes the island. ?shot=start|play|end (with &seed=N) stages that scene instead of running
// the loop, paints it twice and sets window.__shotReady for a screenshot.
import { BY_ID, BY_KEY } from './blocks.js';
import { HOTBAR, MINE_COOLDOWN, PLACE_COOLDOWN, PLAYER, START_PACK, STEP, WORLD } from './config.js';
import { createInput } from './input.js';
import { createPlayer } from './player.js';
import { createRenderer } from './render.js';
import { stageShot } from './shots.js';
import { createSound } from './sound.js';
import { createUI } from './ui.js';
import { createWorld } from './world.js';

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('world');
const renderer = createRenderer(canvas);
const player = createPlayer();
const input = createInput(canvas);
const sound = createSound();

const state = {
  mode: 'title',
  time: 0,
  shake: 0,
  slot: 0,
  target: null,
};

let world;
let inventory;
let stats;
let mineTimer = 0;
let placeTimer = 0;
let warned = false;
let hasLocked = false;

/** Fresh island, fresh pack, fresh receipts. Called on boot, on start and on every restart. */
function resetRun() {
  world = createWorld(seed);
  player.reset(world.spawn, Math.PI * 0.25);
  inventory = { ...START_PACK };
  stats = { reach: 0, placed: 0 };
  mineTimer = 0;
  placeTimer = 0;
  warned = false;
  state.shake = 0;
  state.target = null;
  state.slot = 0;
}

const ui = createUI({
  onStart: () => startRun(),
  onRestart: () => startRun(),
  onResume: () => resume(),
});

/** Switch the visible screen and keep the state machine in step with it. */
function applyMode(mode, data = null) {
  state.mode = mode;
  ui.setMode(mode, data);
}

/** Begin (or restart) a run: new island, pack, score, and the mouse captured. */
function startRun() {
  sound.ensure();
  resetRun();
  applyMode('play');
  hasLocked = false;
  sound.start();
  input.requestLock();
  window.setTimeout(() => {
    if (state.mode === 'play' && !input.state.locked && !shot) ui.toast('Click the isle to capture the mouse', 2600);
  }, 500);
}

/** Come back from a pause: reselect the window and keep the same island. */
function resume() {
  sound.ensure();
  applyMode('play');
  input.requestLock();
}

/** The run is over: the walker is below the lowest block, in the void. */
function lose() {
  if (state.mode !== 'play') return;
  applyMode('lose', {
    score: stats.reach + stats.placed,
    reach: stats.reach,
    placed: stats.placed,
    waves: world.wave,
  });
  sound.lose();
  input.releaseLock();
}

/** What the eye is on, within arm's length. */
function aimed() {
  return world.raycast(player.eye(), player.forward(), PLAYER.reach);
}

/** Does the block cell (x, y, z) overlap the walker's body? Placing there is refused. */
function overlapsPlayer(x, y, z) {
  const p = player.pos;
  const half = PLAYER.halfWidth;
  return (
    x + 1 > p.x - half && x < p.x + half &&
    y + 1 > p.y && y < p.y + PLAYER.height &&
    z + 1 > p.z - half && z < p.z + half
  );
}

/** Break the aimed block and pocket it. Returns whether a block came loose. */
function mine(hit) {
  if (!hit) return false;
  const id = world.get(hit.x, hit.y, hit.z);
  if (id === 0) return false;
  const key = BY_ID[id].key;
  if (!world.breakBlock(hit.x, hit.y, hit.z)) return false;
  inventory[key] = Math.min(99, (inventory[key] ?? 0) + 1);
  sound.mine(key);
  state.shake = Math.min(0.3, state.shake + 0.06);
  return true;
}

/** Set the selected block against the aimed face, if the pack holds one and the body is clear. */
function place(hit) {
  if (!hit) return false;
  const key = HOTBAR[state.slot];
  if ((inventory[key] ?? 0) <= 0) return false;
  const block = BY_KEY[key];
  const x = hit.x + hit.normal.x;
  const y = hit.y + hit.normal.y;
  const z = hit.z + hit.normal.z;
  if (x < WORLD.xMin || x > WORLD.xMax || y < WORLD.yMin || y > WORLD.yMax || z < WORLD.zMin || z > WORLD.zMax) return false;
  if (world.isSolid(x, y, z)) return false;
  if (overlapsPlayer(x, y, z)) return false;
  if (!world.set(x, y, z, block.id, false)) return false;
  inventory[key] -= 1;
  stats.placed += 1;
  sound.place();
  return true;
}

/** One fixed simulation step of play. */
function step(dt) {
  mineTimer -= dt;
  placeTimer -= dt;

  const events = player.update(dt, world, input.move(), input.jump());
  if (events.jumped) sound.jump();
  if (events.landed) sound.land(events.impact);

  const hit = aimed();
  state.target = hit;

  if (input.state.digHeld && mineTimer <= 0) {
    if (mine(hit)) mineTimer = MINE_COOLDOWN;
  }
  if (input.state.placeHeld && placeTimer <= 0) {
    if (place(hit)) placeTimer = PLACE_COOLDOWN;
  }

  const crumble = world.updateCrumble(dt);
  if (crumble.wave > 0) {
    sound.crack();
    state.shake = Math.max(state.shake, 0.5);
    ui.toast(`Rim wave ${world.wave} — the edge is cracking`);
  }
  if (crumble.fell >= 6) {
    sound.rumble(crumble.fell);
    state.shake = Math.max(state.shake, Math.min(0.9, 0.28 + crumble.fell / 140));
  }

  if (!warned && world.nextWaveIn <= 2 && world.nextWaveIn > 0) {
    warned = true;
    sound.warn();
  } else if (world.nextWaveIn > 2) {
    warned = false;
  }

  if (player.onGround) {
    const reach = Math.floor(world.distance(player.pos.x, player.pos.z));
    if (reach > stats.reach) stats.reach = reach;
  }

  if (player.pos.y < WORLD.yMin - 4) lose();

  state.shake = Math.max(0, state.shake - dt * 2.4);
  state.time += dt;
}

/** The numbers the HUD reads. */
function snapshot() {
  let pack = 0;
  for (const key of HOTBAR) pack += inventory[key] ?? 0;
  return {
    integrity: world.integrity(),
    score: stats.reach + stats.placed,
    reach: stats.reach,
    placed: stats.placed,
    pack,
    nextWave: world.nextWaveIn,
    cracking: world.cracks.size > 0,
    slot: state.slot,
    inventory,
  };
}

function renderFrame() {
  renderer.draw({
    world,
    player,
    mode: state.mode,
    target: state.mode === 'play' ? state.target : null,
    selectedKey: HOTBAR[state.slot],
    time: state.time,
    shake: state.shake,
  });
}

// ---- pointer lock: capture to look, release to pause ----
input.state.onLockChange = (locked) => {
  if (shot) return;
  if (locked) {
    hasLocked = true;
    if (state.mode === 'paused') applyMode('play');
  } else if (state.mode === 'play' && hasLocked) {
    applyMode('paused');
  }
};

canvas.addEventListener('click', () => {
  if (shot) return;
  if (state.mode === 'play' && !input.state.locked) input.requestLock();
});

document.addEventListener('visibilitychange', () => {
  if (shot) return;
  if (document.hidden && state.mode === 'play') {
    applyMode('paused');
    input.releaseLock();
  }
});

// ---- the loop ----
let accumulator = 0;
let last = performance.now();
let started = false;

function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.1, Math.max(0, (now - last) / 1000));
  last = now;

  if (state.mode === 'play') {
    input.applyLook(player, input.takeLook());
    const slot = input.takeSlot();
    if (slot >= 0) state.slot = slot;
    if (input.takeRestart()) {
      startRun();
      return;
    }
    accumulator += dt;
    let steps = 0;
    while (accumulator >= STEP && steps < 8 && state.mode === 'play') {
      step(STEP);
      accumulator -= STEP;
      steps += 1;
    }
    if (state.mode === 'play') ui.update(snapshot());
    if (input.takeConfirm()) {
      // Enter does nothing mid-run; swallow it so it cannot queue up.
    }
  } else {
    input.takeLook();
    input.takeSlot();
    if (state.mode === 'title' || state.mode === 'lose') {
      if (input.takeRestart() || input.takeConfirm()) {
        startRun();
        return;
      }
    } else if (state.mode === 'paused' && input.takeConfirm()) {
      resume();
      return;
    }
    accumulator = 0;
    state.time += dt;
  }

  renderFrame();
}

/** Paint one staged shot twice, then tell the screenshot harness the frame is ready. */
function runShot(name) {
  resetRun();
  stageShot(name, {
    world,
    player,
    state,
    inventory,
    stats,
    setMode: (mode, data) => applyMode(mode, data),
  });
  ui.update(snapshot());
  let painted = 0;
  function paint() {
    renderFrame();
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

resetRun();
ui.setMode('title');
if (shot) {
  window.__shotReady = false;
  runShot(shot);
} else {
  requestAnimationFrame((now) => {
    started = true;
    last = now;
    frame(now);
  });
}
