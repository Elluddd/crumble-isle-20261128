// Every sound in Crumble Isle is synthesised in the browser with WebAudio: no audio file ships with
// the game. A filtered wind bed and a low drone sit under short kit-built cues — a chipped thud for
// mining, a warm bell for crystal, a crackle and a long rumble when a rim wave lets go.
export function createSound() {
  let ctx = null;
  let master = null;
  let noise = null;

  /** Build the shared two-second noise buffer the percussive cues slice up. */
  function makeNoise() {
    const buffer = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < data.length; i += 1) {
      const white = Math.random() * 2 - 1;
      last = (last + 0.02 * white) / 1.02;
      data[i] = last * 3.2;
    }
    return buffer;
  }

  /** A pitched blip with an exponential fade. */
  function tone(freq, type, duration, volume, delay = 0, slideTo = null) {
    if (!ctx) return;
    const start = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, start);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), start + duration);
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(volume, start + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    osc.connect(gain).connect(master);
    osc.start(start);
    osc.stop(start + duration + 0.03);
  }

  /** A filtered noise burst: the body of thuds, crumbles and wind. */
  function burst(duration, volume, cutoff, delay = 0, filterType = 'lowpass') {
    if (!ctx) return;
    const start = ctx.currentTime + delay;
    const source = ctx.createBufferSource();
    source.buffer = noise;
    const filter = ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.setValueAtTime(cutoff, start);
    filter.frequency.exponentialRampToValueAtTime(Math.max(60, cutoff * 0.35), start + duration);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(volume, start);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    source.connect(filter).connect(gain).connect(master);
    source.start(start);
    source.stop(start + duration + 0.02);
  }

  function startAmbience() {
    const bed = ctx.createBufferSource();
    bed.buffer = noise;
    bed.loop = true;
    const windFilter = ctx.createBiquadFilter();
    windFilter.type = 'lowpass';
    windFilter.frequency.value = 340;
    const windGain = ctx.createGain();
    windGain.gain.value = 0.05;
    bed.connect(windFilter).connect(windGain).connect(master);
    bed.start();

    // A slow swell makes the wind breathe rather than hiss.
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.055;
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = 0.022;
    lfo.connect(lfoGain).connect(windGain.gain);
    lfo.start();

    // The void below has a pitch of its own, very quiet.
    for (const freq of [55, 82.5]) tone(freq, 'sine', 900, 0.02);
  }

  return {
    /** Create or resume the audio context. Called from the first real user gesture. */
    ensure() {
      if (ctx) {
        if (ctx.state === 'suspended') ctx.resume();
        return;
      }
      const AudioCtor = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtor) return;
      ctx = new AudioCtor();
      master = ctx.createGain();
      master.gain.value = 0.55;
      master.connect(ctx.destination);
      noise = makeNoise();
      startAmbience();
    },

    /** The title screen's warm rising chime, and the sound of the run beginning. */
    start() {
      if (!ctx) return;
      [392, 523.25, 659.25, 783.99].forEach((freq, i) => tone(freq, 'sine', 0.55, 0.1, i * 0.07));
      burst(0.5, 0.08, 1600, 0, 'highpass');
    },

    /** Mining: rock is a chipped thud; crystal rings; moss is a soft, damp thump. */
    mine(key) {
      if (!ctx) return;
      if (key === 'amber' || key === 'emberglass') {
        tone(1046.5, 'sine', 0.42, 0.13);
        tone(1568, 'sine', 0.3, 0.05, 0.01);
        burst(0.1, 0.1, 3800, 0, 'highpass');
      } else if (key === 'moss') {
        burst(0.14, 0.16, 700);
        tone(150, 'triangle', 0.1, 0.06, 0, 90);
      } else {
        burst(0.1, 0.2, 1100);
        tone(120, 'square', 0.07, 0.05, 0, 64);
      }
    },

    /** A block set down with a hand: a soft wooden clack. */
    place() {
      if (!ctx) return;
      burst(0.07, 0.14, 1500);
      tone(240, 'triangle', 0.07, 0.05, 0, 170);
    },

    /** A rim cracking: a scatter of dry ticks. */
    crack() {
      if (!ctx) return;
      for (let i = 0; i < 5; i += 1) {
        burst(0.05 + Math.random() * 0.05, 0.1 + Math.random() * 0.08, 2600 + Math.random() * 1800, i * 0.06 + Math.random() * 0.03, 'highpass');
      }
      tone(72, 'sine', 0.5, 0.08);
    },

    /** The ring lets go: a long low rumble and a handful of falling debris taps. */
    rumble(fell = 1) {
      if (!ctx) return;
      burst(1.5, Math.min(0.5, 0.24 + fell * 0.01), 520);
      tone(46, 'sine', 1.1, 0.16, 0, 28);
      for (let i = 0; i < 5; i += 1) burst(0.18, 0.06, 900, 0.25 + Math.random() * 0.9);
    },

    jump() {
      if (!ctx) return;
      tone(250, 'sine', 0.13, 0.055, 0, 430);
    },

    /** A landing; `impact` is 0 to 1 from the fall speed. */
    land(impact = 0.4) {
      if (!ctx) return;
      burst(0.12, 0.09 + impact * 0.12, 620);
      tone(92, 'sine', 0.1, 0.05 + impact * 0.05, 0, 60);
    },

    /** The void takes the walker. */
    lose() {
      if (!ctx) return;
      [329.6, 261.6, 196, 130.8].forEach((freq, i) => tone(freq, 'triangle', 0.7, 0.12, i * 0.16, freq * 0.94));
      burst(1.8, 0.26, 420);
      tone(48, 'sine', 1.6, 0.12, 0.1, 24);
    },

    /** A short two-note warning as a rim wave gathers. */
    warn() {
      if (!ctx) return;
      tone(196, 'triangle', 0.22, 0.07);
      tone(146.8, 'triangle', 0.3, 0.07, 0.24);
    },
  };
}
