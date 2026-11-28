// The walker on the isle: a slim first-person body with its own gravity, per-axis voxel collision and
// the look angles the camera reads. Nothing here touches three.js; it is plain arithmetic on a grid,
// and it reports the two moments main.js wants a sound for: taking off and coming down.
import { PLAYER } from './config.js';

const EPS = 1e-4;

/** Does the body box at this position overlap any solid block? */
function hitsWorld(world, x, y, z) {
  const minX = Math.floor(x - PLAYER.halfWidth + EPS);
  const maxX = Math.floor(x + PLAYER.halfWidth - EPS);
  const minY = Math.floor(y + EPS);
  const maxY = Math.floor(y + PLAYER.height - EPS);
  const minZ = Math.floor(z - PLAYER.halfWidth + EPS);
  const maxZ = Math.floor(z + PLAYER.halfWidth - EPS);
  for (let by = minY; by <= maxY; by += 1) {
    for (let bz = minZ; bz <= maxZ; bz += 1) {
      for (let bx = minX; bx <= maxX; bx += 1) {
        if (world.isSolid(bx, by, bz)) return true;
      }
    }
  }
  return false;
}

/** Create the walker. Call `reset` with the world's spawn before the first update. */
export function createPlayer() {
  const player = {
    pos: { x: 0, y: 6, z: 0 },
    vel: { x: 0, y: 0, z: 0 },
    yaw: 0,
    pitch: -0.12,
    onGround: false,
    coyote: 0,
    jumpLock: false,
    bob: 0,
    groundSpeed: 0,

    /** Drop the walker at a spawn point with a chosen facing. */
    reset(spawn, yaw = 0) {
      player.pos.x = spawn.x;
      player.pos.y = spawn.y;
      player.pos.z = spawn.z;
      player.vel.x = 0;
      player.vel.y = 0;
      player.vel.z = 0;
      player.yaw = yaw;
      player.pitch = -0.12;
      player.onGround = false;
      player.coyote = 0;
      player.jumpLock = false;
      player.bob = 0;
    },


    /** The eye's position, a hair above the body's feet. */
    eye() {
      return { x: player.pos.x, y: player.pos.y + PLAYER.eye, z: player.pos.z };
    },

    /** Where the eye looks: a unit vector matching the camera's YXZ rotation. */
    forward() {
      const cosPitch = Math.cos(player.pitch);
      return {
        x: -Math.sin(player.yaw) * cosPitch,
        y: Math.sin(player.pitch),
        z: -Math.cos(player.yaw) * cosPitch,
      };
    },
  };

  /**
   * Advance one fixed step. `move` is {forward, right, sprint}; `jumpHeld` is Space. Returns what
   * happened, for sound and camera work: {jumped, landed, impact, moved}.
   */
  player.update = (dt, world, move, jumpHeld) => {
    const events = { jumped: false, landed: false, impact: 0, moved: false };
    const speed = move.sprint ? PLAYER.sprint : PLAYER.speed;
    const sin = Math.sin(player.yaw);
    const cos = Math.cos(player.yaw);

    let wishX = -sin * move.forward + cos * move.right;
    let wishZ = -cos * move.forward - sin * move.right;
    const wishLength = Math.hypot(wishX, wishZ);
    if (wishLength > 1) {
      wishX /= wishLength;
      wishZ /= wishLength;
    }
    const grip = player.onGround ? 16 : 5;
    player.vel.x += (wishX * speed - player.vel.x) * Math.min(1, dt * grip);
    player.vel.z += (wishZ * speed - player.vel.z) * Math.min(1, dt * grip);

    if (jumpHeld && !player.jumpLock && (player.onGround || player.coyote > 0)) {
      player.vel.y = PLAYER.jump;
      player.jumpLock = true;
      player.coyote = 0;
      player.onGround = false;
      events.jumped = true;
    }
    if (!jumpHeld) player.jumpLock = false;

    player.vel.y = Math.max(-42, player.vel.y - PLAYER.gravity * dt);

    // X, then Z, then Y: a small body moving 0.14 blocks a step cannot tunnel through a block.
    player.pos.x += player.vel.x * dt;
    if (hitsWorld(world, player.pos.x, player.pos.y, player.pos.z)) {
      player.pos.x = player.vel.x > 0 ? Math.floor(player.pos.x + PLAYER.halfWidth) - PLAYER.halfWidth - EPS
        : Math.ceil(player.pos.x - PLAYER.halfWidth) + PLAYER.halfWidth + EPS;
      player.vel.x = 0;
    }

    player.pos.z += player.vel.z * dt;
    if (hitsWorld(world, player.pos.x, player.pos.y, player.pos.z)) {
      player.pos.z = player.vel.z > 0 ? Math.floor(player.pos.z + PLAYER.halfWidth) - PLAYER.halfWidth - EPS
        : Math.ceil(player.pos.z - PLAYER.halfWidth) + PLAYER.halfWidth + EPS;
      player.vel.z = 0;
    }

    const fallSpeed = player.vel.y;
    const wasGround = player.onGround;
    player.onGround = false;
    player.pos.y += player.vel.y * dt;
    if (hitsWorld(world, player.pos.x, player.pos.y, player.pos.z)) {
      if (player.vel.y <= 0) {
        player.pos.y = Math.floor(player.pos.y + EPS) + 1;
        player.onGround = true;
      } else {
        player.pos.y = Math.floor(player.pos.y + PLAYER.height) - PLAYER.height - EPS;
      }
      player.vel.y = 0;
    }

    if (player.onGround) {
      player.coyote = 0.1;
      if (!wasGround && fallSpeed < -4) {
        events.landed = true;
        events.impact = Math.min(1, -fallSpeed / 22);
      }
    } else {
      player.coyote = Math.max(0, player.coyote - dt);
    }

    const horizontal = Math.hypot(player.vel.x, player.vel.z);
    player.groundSpeed = horizontal;
    events.moved = horizontal > 0.4 && player.onGround;
    if (player.onGround && horizontal > 0.4) player.bob += dt * (move.sprint ? 12 : 9);
    else player.bob += dt * 1.2;
    return events;
  };

  return player;
}
