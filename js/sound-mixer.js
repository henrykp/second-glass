/* The mixer: each type of sound has its own bus, each group of buses has its own slider in the settings, and there is a transparent limiter at the output.
   The buses of steps, people and surroundings are already here, their sounds come in later stages: docs/audio.md */
(function (root) {
  'use strict';
  const BUSES = { racketMe: 'racket', racketOther: 'racket', ball: 'ball', flight: 'ball', stepsMe: 'steps', stepsOther: 'steps', human: 'people', ambience: 'around', reflections: 'room', ui: 'ui', voice: 'voice' };
  const GROUPS = [...new Set(Object.values(BUSES))], BASE = 1.2;      // the volume is as in the previous version: one hit at full force comes out at about −3.5 dB, near the threshold of the limiter
  // A slider 0…100. Hearing is logarithmic, so half of the slider is −12 dB, and 100 is the natural balance.
  const gainOf = v => { const x = Math.max(0, Math.min(100, Number.isFinite(+v) ? +v : 100)) / 100; return x * x; };
  // The limiter: a straight line up to −1 dB, a smooth bend above it, and it never goes over 0.985.
  function guard(n = 2049) { const a = new Float32Array(n), k = 0.89, m = 0.095; for (let i = 0; i < n; i++) { const x = i / (n - 1) * 2 - 1, y = Math.abs(x); a[i] = y <= k ? x : Math.sign(x) * (k + m * Math.tanh((y - k) / m)); } return a; }
  // Volume settings from the storage: only known groups and only numbers 0…100.
  function read(o) { const r = {}; for (const k of ['master', ...GROUPS]) { const v = o && o[k]; r[k] = typeof v === 'number' && v >= 0 && v <= 100 ? v : 100; } return r; }

  /* Modes, dB. "Like on court" has no corrections. Focus: the surroundings and the echo are quieter, the ball and the opponents are easier to hear. Your own hits do not change, so you read the force and the distance in the same way. */
  const MODES = { court: {}, focus: { ambience: -14, reflections: -5, human: -8, stepsMe: -6, ball: 2, racketOther: 2, stepsOther: 6 } };

  class Mixer {
    constructor(ctx, vol, mode) {
      this.mode = MODES[mode] || MODES.court; this.ctx = ctx; this.vol = read(vol); this.on = true; this.bus = {}; this.muted = new Set(); this.solo = new Set();
      this.sum = ctx.createGain(); const lim = this.lim = ctx.createDynamicsCompressor(), sh = ctx.createWaveShaper(); lim.threshold.value = -3; lim.knee.value = 0; lim.ratio.value = 20; lim.attack.value = 0.001; lim.release.value = 0.06; sh.curve = guard();
      const back = ctx.createGain(); back.gain.value = 10 ** (-3 * (1 - 1 / 20) * 0.6 / 20);      // the node itself raises the volume by 0.6 of the maximum compression: we return it to what it was
      this.sum.gain.value = 0; this.sum.connect(lim).connect(back).connect(sh).connect(ctx.destination); this.out = sh; this.set(true, true);
    }
    to(name) { let b = this.bus[name]; if (!b) { b = this.bus[name] = this.ctx.createGain(); b.gain.value = this.level(name); b.connect(this.sum); } return b; }
    level(name) { return this.muted.has(name) || this.solo.size && !this.solo.has(name) ? 0 : gainOf(this.vol[BUSES[name]]) * 10 ** ((this.mode[name] || 0) / 20); }
    tune(mode) { this.mode = MODES[mode] || MODES.court; this.refresh(); }
    // the volume changes smoothly: no click
    glide(p, v, now) { p.cancelScheduledValues(0); if (now) p.value = v; else p.setTargetAtTime(v, this.ctx.currentTime, 0.02); }
    refresh(now) { this.glide(this.sum.gain, this.on ? BASE * gainOf(this.vol.master) : 0, now); for (const k in this.bus) this.glide(this.bus[k].gain, this.level(k), now); }
    set(on, now) { this.on = on; this.refresh(now); }
    volume(k, v) { this.vol = read({ ...this.vol, [k]: v }); this.refresh(); }
    // for debugging: mute a bus or listen to it alone
    flag(kind, name, v) { this[kind][v ? 'add' : 'delete'](name); this.refresh(); }
  }

  const api = { Mixer, MODES, BUSES, GROUPS, gainOf, guard, read };
  root.SoundMixer = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof self !== 'undefined' ? self : globalThis);
