// Keyboard, mouse and pointer lock. The game polls one small state object each frame; the only
// queued inputs are the hotbar keys, restart and confirm, so a tap is never lost between frames.
import { VIEW } from './config.js';

/** Attach listeners once. Pointer lock keeps the mouse inside the game and hides the cursor. */
export function createInput(canvas) {
  const keys = new Set();
  const state = {
    digHeld: false,
    placeHeld: false,
    locked: false,
    lookX: 0,
    lookY: 0,
    slot: -1,
    restart: false,
    confirm: false,
    onLockChange: null,
  };

  const isPlayingPointer = () => document.pointerLockElement === canvas || state.locked;

  window.addEventListener('keydown', (event) => {
    if (event.repeat) {
      if (event.code === 'Space') event.preventDefault();
      return;
    }
    keys.add(event.code);
    if (event.code === 'Space') event.preventDefault();
    if (event.code === 'KeyR') state.restart = true;
    if (event.code === 'Enter') state.confirm = true;
    const match = /^Digit([1-5])$/.exec(event.code);
    if (match) state.slot = Number(match[1]) - 1;
  });

  window.addEventListener('keyup', (event) => {
    keys.delete(event.code);
  });

  window.addEventListener('blur', () => {
    keys.clear();
    state.digHeld = false;
    state.placeHeld = false;
  });

  canvas.addEventListener('contextmenu', (event) => event.preventDefault());

  canvas.addEventListener('mousedown', (event) => {
    if (!isPlayingPointer()) return;
    if (event.button === 0) state.digHeld = true;
    if (event.button === 2) state.placeHeld = true;
  });

  window.addEventListener('mouseup', (event) => {
    if (event.button === 0) state.digHeld = false;
    if (event.button === 2) state.placeHeld = false;
  });

  window.addEventListener('mousemove', (event) => {
    if (!isPlayingPointer()) return;
    state.lookX += event.movementX || 0;
    state.lookY += event.movementY || 0;
  });

  document.addEventListener('pointerlockchange', () => {
    state.locked = document.pointerLockElement === canvas;
    if (!state.locked) {
      state.digHeld = false;
      state.placeHeld = false;
      keys.clear();
    }
    if (state.onLockChange) state.onLockChange(state.locked);
  });

  return {
    state,

    /** Ask the browser to capture the mouse. A refusal is harmless: the game stays paused. */
    requestLock() {
      if (document.pointerLockElement === canvas) return;
      const request = canvas.requestPointerLock?.({ unadjustedMovement: true });
      if (request && typeof request.catch === 'function') {
        request.catch(() => {
          try {
            canvas.requestPointerLock?.();
          } catch {
            // Some browsers refuse without a user gesture; the pause screen explains what to click.
          }
        });
      }
    },

    releaseLock() {
      if (document.pointerLockElement === canvas) document.exitPointerLock?.();
    },

    /** WASD (and arrows) as a movement vector, plus Shift for a short sprint. */
    move() {
      const forward = (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0) - (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0);
      const right = (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0) - (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0);
      const sprint = keys.has('ShiftLeft') || keys.has('ShiftRight');
      return { forward, right, sprint };
    },

    jump() {
      return keys.has('Space');
    },

    /** Take this frame's accumulated mouse travel. */
    takeLook() {
      const look = { x: state.lookX, y: state.lookY };
      state.lookX = 0;
      state.lookY = 0;
      return look;
    },

    takeSlot() {
      const slot = state.slot;
      state.slot = -1;
      return slot;
    },

    takeRestart() {
      const value = state.restart;
      state.restart = false;
      return value;
    },

    takeConfirm() {
      const value = state.confirm;
      state.confirm = false;
      return value;
    },

    /** Apply mouse travel to a player's yaw and pitch with the configured sensitivity. */
    applyLook(player, look) {
      player.yaw -= look.x * VIEW.sensitivity;
      player.pitch -= look.y * VIEW.sensitivity;
      player.pitch = Math.max(-VIEW.maxPitch, Math.min(VIEW.maxPitch, player.pitch));
    },
  };
}
