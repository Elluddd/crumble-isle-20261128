// The interface layer: title, HUD, hotbar, toast and the fall screen. It owns every DOM node and
// nothing else; main.js hands it a fresh snapshot each frame and a mode change when the run turns.
import { BY_KEY } from './blocks.js';
import { HOTBAR } from './config.js';

/** Wire the static screens up and build the five hotbar slots from the block registry. */
export function createUI(hooks) {
  const el = (id) => document.getElementById(id);
  const title = el('title');
  const lose = el('lose');
  const paused = el('paused');
  const hud = el('hud');
  const crosshair = el('crosshair');
  const toast = el('toast');

  const integrityValue = el('integrity-value');
  const integritySub = el('integrity-sub');
  const integrityBar = el('integrity-bar');
  const scoreValue = el('score-value');
  const reachValue = el('reach-value');
  const placedValue = el('placed-value');
  const packValue = el('pack-value');
  const wave = el('wave');
  const waveValue = el('wave-value');

  const loseScore = el('lose-score');
  const loseReach = el('lose-reach');
  const losePlaced = el('lose-placed');
  const loseWaves = el('lose-waves');

  // Hotbar: one slot per placeable block, numbered 1 to 5.
  const hotbar = el('hotbar');
  const slots = HOTBAR.map((key, index) => {
    const block = BY_KEY[key];
    const slot = document.createElement('div');
    slot.className = 'slot';
    slot.title = `${block.name}${block.anchor ? ' — an anchor that never crumbles' : ''}`;
    slot.innerHTML = `<span class="key">${index + 1}</span><i class="swatch" style="background:${block.swatch}"></i><span class="count">0</span>`;
    hotbar.appendChild(slot);
    return { node: slot, count: slot.querySelector('.count'), key };
  });

  el('start-button').addEventListener('click', () => hooks.onStart());
  el('restart-button').addEventListener('click', () => hooks.onRestart());
  paused.addEventListener('click', () => hooks.onResume());

  let toastTimer = 0;
  let lastSelected = -1;
  let lastCounts = HOTBAR.map(() => -1);

  return {
    /** Show only the screens the mode calls for. */
    setMode(mode, stats = null) {
      title.classList.toggle('on', mode === 'title');
      lose.classList.toggle('on', mode === 'lose');
      paused.classList.toggle('on', mode === 'paused');
      hud.classList.toggle('on', mode === 'play' || mode === 'paused');
      crosshair.classList.toggle('on', mode === 'play');
      if (mode === 'lose' && stats) {
        loseScore.textContent = String(stats.score);
        loseReach.textContent = String(stats.reach);
        losePlaced.textContent = String(stats.placed);
        loseWaves.textContent = String(stats.waves);
      }
    },

    /** Refresh the HUD from a snapshot of the run. Cheap, idempotent, and safe every frame. */
    update(state) {
      const pct = Math.round(state.integrity * 100);
      integrityValue.textContent = `${pct}%`;
      integrityValue.classList.toggle('low', pct < 35);
      integrityBar.style.width = `${Math.max(0, Math.min(100, pct))}%`;
      if (state.cracking) integritySub.textContent = 'rim cracking';
      else if (pct > 78) integritySub.textContent = 'rim stable';
      else if (pct > 52) integritySub.textContent = 'edge giving way';
      else if (pct > 28) integritySub.textContent = 'isle shrinking';
      else integritySub.textContent = 'core only';

      scoreValue.textContent = String(state.score);
      reachValue.textContent = String(state.reach);
      placedValue.textContent = String(state.placed);
      packValue.textContent = String(state.pack);

      const soon = state.nextWave <= 2.2 || state.cracking;
      wave.classList.toggle('warn', soon);
      wave.classList.toggle('calm', !soon);
      waveValue.textContent = state.cracking ? 'CRACK' : Math.max(0, state.nextWave).toFixed(1);

      if (state.slot !== lastSelected) {
        slots.forEach((slot, index) => slot.node.classList.toggle('sel', index === state.slot));
        lastSelected = state.slot;
      }
      slots.forEach((slot, index) => {
        const count = state.inventory[slot.key] ?? 0;
        if (count !== lastCounts[index]) {
          slot.count.textContent = String(count);
          slot.node.classList.toggle('emptyof', count === 0);
          lastCounts[index] = count;
        }
      });
    },

    /** A short line of feedback under the wave pill. */
    toast(text, duration = 2400) {
      toast.textContent = text;
      toast.classList.add('on');
      window.clearTimeout(toastTimer);
      toastTimer = window.setTimeout(() => toast.classList.remove('on'), duration);
    },
  };
}
