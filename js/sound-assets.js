/* Sound recordings: a passport of each (source, license, what can replace it) and the preparation for the game. The recordings are in js/samples.js, js/samples-move.js and js/samples-around.js, tools/samples.js builds them.
   status: authentic: a padel recording; mixed: some of the recordings are from padel, some are substitutes; substitute: a temporary similar sound from another place; synthetic: calculated in js/sound.js.
   The numbers ms, peak and ms20 are measured from the file, tests/sound-mixer.test.js checks them. The surroundings (pack) do not have them: these are long even recordings. */
(function (root) {
  'use strict';
  const FS = (who, n) => `https://freesound.org/people/${who}/sounds/${n}/`, CC0 = { license: 'CC0 1.0', attribution: false };
  const SOURCES = {
    790875: { title: 'padel practice on an outdoor court', author: 'MAPASONORALCOVER', url: FS('MAPASONORALCOVER', 790875), ...CC0 },
    788264: { title: 'ball on a tennis court', author: 'amsaenz03', url: FS('amsaenz03', 788264), ...CC0 },
    533410: { title: 'ball on the ground', author: 'drivr3joe', url: FS('drivr3joe', 533410), ...CC0 },
    376607: { title: 'window glass', author: 'Soundkrampf', url: FS('Soundkrampf', 376607), ...CC0 },
    396289: { title: 'window glass', author: 'felix.blume', url: FS('felix.blume', 396289), ...CC0 },
    662261: { title: 'tennis ball against a metal fence', author: 'jamesdrake89', url: FS('jamesdrake89', 662261), ...CC0 },
    705748: { title: 'sneakers on sand and gravel', author: 'felix.blume', url: FS('felix.blume', 705748), ...CC0 },
    479289: { title: 'tennis match on clay', author: 'itsadrizzit', url: FS('itsadrizzit', 479289), ...CC0 },
    651857: { title: 'badminton racket', author: 'Blodeson', url: FS('Blodeson', 651857), ...CC0 },
    512741: { title: 'a man breathes, slow and fast', author: 'exe2be', url: FS('exe2be', 512741), ...CC0 },
    384550: { title: 'wind in palm trees', author: 'felix.blume', url: FS('felix.blume', 384550), ...CC0 },
    529796: { title: 'restaurant terrace', author: 'bruno.auzet', url: FS('bruno.auzet', 529796), ...CC0 },
    163696: { title: 'calm Mediterranean sea', author: 'Znalac', url: FS('Znalac', 163696), ...CC0 },
    371250: { title: 'far town traffic from a balcony', author: 'risto_alcinov', url: FS('risto_alcinov', 371250), ...CC0 },
    861413: { title: 'crickets in Puglia', author: 'bassimat', url: FS('bassimat', 861413), ...CC0 },
    855953: { title: 'birds in the Swiss Alps', author: 'Nordliecht', url: FS('Nordliecht', 855953), ...CC0 },
    266898: { title: 'scops owl', author: 'darthbaul', url: FS('darthbaul', 266898), ...CC0 },
    788265: { title: 'ball into a tennis net', author: 'amsaenz03', url: FS('amsaenz03', 788265), ...CC0 },
  };
  // sampleRate and channels are the same for all recordings except those with the field rate; intensity: the hit force in the recordings is unknown, the racket goes from dull to bright
  const FORMAT = { sampleRate: 44100, channels: 1, bits: 16, intensity: 'unknown' };
  const T = (src, ms, peak, ms20) => ({ src, ms, peak, ms20 });
  const ASSETS = {
    hit: { category: 'racket', use: 'racket hit', status: 'authentic', need: 'hits with a known shot and force, and hits off the center and on the frame', takes: [
      T([790875], 88, 630, 13), T([790875], 88, 630, 8), T([790875], 88, 800, 58), T([790875], 88, 630, 11), T([790875], 88, 630, 13), T([790875], 88, 500, 11), T([790875], 88, 400, 58), T([790875], 88, 500, 12), T([790875], 88, 1000, 9), T([790875], 88, 315, 27)] },
    floor: { category: 'turf', use: 'floor bounce', status: 'mixed', need: 'more bounces of a padel ball on turf with sand, at three strengths', takes: [
      T([790875], 88, 125, 7), T([790875], 88, 200, 12), T([790875], 88, 200, 10), T([788264], 150, 200, 8), T([533410], 150, 200, 8), T([533410], 150, 200, 22), T([533410], 150, 200, 22)] },
    glass: { category: 'glass', use: 'ball on a glass wall', status: 'substitute', need: 'a ball on 10-12 mm padel glass: center, edge and corner', takes: [
      T([788264, 376607], 340, 160, 84), T([533410, 376607], 340, 160, 62), T([788264, 396289], 340, 315, 63), T([533410, 376607], 340, 160, 79)] },
    mesh: { category: 'fence', use: 'ball on the wire mesh', status: 'substitute', need: 'a ball on the mesh and the posts of a padel court', takes: [
      T([662261], 360, 400, 10), T([662261], 360, 200, 17), T([662261], 360, 500, 20), T([662261], 360, 500, 11), T([662261], 360, 500, 35), T([662261], 360, 400, 17)] },
    net: { category: 'net', use: 'ball into the net', status: 'substitute', need: 'a ball into the net of a padel court', takes: [
      T([788265], 88, 1600, 31), T([788265], 95, 250, 39)] },
    cord: { category: 'net', use: 'ball on the upper tape', status: 'synthetic', need: 'a ball that clips the tape of a padel net' },
    brush: { category: 'racket', use: 'friction of a slice', status: 'synthetic', need: 'a slice on a rough padel racket' },
    skid: { category: 'turf', use: 'ball that slides on sand', status: 'synthetic', need: 'a low slice on turf with sand' },
    step: { category: 'steps', use: 'foot lands on the floor', status: 'substitute', need: 'padel shoes on turf with sand: a walk, a run and a stop', takes: [
      T([705748], 170, 200, 32), T([705748], 170, 200, 88), T([705748], 170, 315, 73), T([705748], 170, 200, 60), T([705748], 170, 315, 66), T([705748], 170, 250, 85), T([705748], 170, 400, 37), T([705748], 170, 200, 43), T([705748], 170, 125, 65), T([705748], 170, 500, 39), T([705748], 170, 160, 24), T([705748], 170, 160, 56), T([705748], 170, 400, 44)] },
    scuff: { category: 'steps', use: 'shoe slides on the floor', status: 'substitute', need: 'padel shoes that slide on turf with sand', takes: [
      T([479289], 400, 2000, 98), T([479289], 320, 1600, 26), T([479289], 420, 2000, 254), T([479289], 400, 1600, 189), T([479289], 360, 3150, 101), T([479289], 420, 1250, 120), T([479289], 420, 1600, 147)] },
    pass: { category: 'ball', use: 'fast ball near the head', status: 'substitute', need: 'a fast padel ball that goes near a microphone', rate: 22050, takes: [
      T([651857], 260, 250, 51), T([651857], 260, 315, 64), T([651857], 260, 315, 53), T([651857], 260, 250, 87), T([651857], 260, 315, 59), T([651857], 260, 315, 71), T([651857], 260, 400, 50), T([651857], 260, 200, 75)] },
    inhale: { category: 'people', use: 'slow breath in', status: 'substitute', need: 'breath of different persons after a rally', rate: 22050, takes: [
      T([512741], 860, 400, 434), T([512741], 900, 400, 577), T([512741], 880, 400, 475)] },
    exhale: { category: 'people', use: 'slow breath out', status: 'substitute', need: 'breath of different persons after a rally', rate: 22050, takes: [
      T([512741], 850, 630, 516), T([512741], 850, 1250, 500), T([512741], 850, 630, 418)] },
    pantIn: { category: 'people', use: 'fast breath in', status: 'substitute', need: 'breath of different persons after a rally', rate: 22050, takes: [
      T([512741], 250, 500, 106), T([512741], 250, 500, 149), T([512741], 250, 500, 127), T([512741], 250, 500, 102)] },
    pantOut: { category: 'people', use: 'fast breath out, and the breath of a strong hit', status: 'substitute', need: 'breath of different persons after a rally', rate: 22050, takes: [
      T([512741], 260, 500, 99), T([512741], 260, 500, 105), T([512741], 260, 1250, 99), T([512741], 260, 500, 97), T([512741], 260, 500, 103), T([512741], 260, 500, 91)] },
    wind: { category: 'around', use: 'light wind', status: 'substitute', need: 'a padel club with neighbour courts after sunset', rate: 22050, pack: true, takes: Array.from({ length: 1 }, () => ({ src: [384550] })) },
    terrace: { category: 'around', use: 'people and dishes at the clubhouse', status: 'substitute', need: 'a padel club with neighbour courts after sunset', rate: 22050, pack: true, takes: Array.from({ length: 1 }, () => ({ src: [529796] })) },
    sea: { category: 'around', use: 'small waves', status: 'substitute', need: 'a padel club with neighbour courts after sunset', rate: 22050, pack: true, takes: Array.from({ length: 1 }, () => ({ src: [163696] })) },
    town: { category: 'around', use: 'far town', status: 'substitute', need: 'a padel club with neighbour courts after sunset', rate: 11025, pack: true, takes: Array.from({ length: 1 }, () => ({ src: [371250] })) },
    crickets: { category: 'around', use: 'crickets at night', status: 'substitute', need: 'a padel club with neighbour courts after sunset', rate: 22050, pack: true, takes: Array.from({ length: 1 }, () => ({ src: [861413] })) },
    birds: { category: 'around', use: 'birds by day', status: 'substitute', need: 'a padel club with neighbour courts after sunset', rate: 22050, pack: true, takes: Array.from({ length: 6 }, () => ({ src: [855953] })) },
    owl: { category: 'around', use: 'one owl call at night', status: 'substitute', need: 'a padel club with neighbour courts after sunset', rate: 22050, pack: true, takes: Array.from({ length: 3 }, () => ({ src: [266898] })) },
  };

  /* The surroundings are long, so they are packed into 4 bits per sample (IMA ADPCM): four times less data, and you cannot hear the packing noise at such a low volume. */
  const STEP = [7, 8, 9, 10, 11, 12, 13, 14, 16, 17, 19, 21, 23, 25, 28, 31, 34, 37, 41, 45, 50, 55, 60, 66, 73, 80, 88, 97, 107, 118, 130, 143, 157, 173, 190, 209, 230, 253, 279, 307, 337, 371, 408, 449, 494, 544, 598, 658, 724, 796, 876, 963, 1060, 1166, 1282, 1411, 1552, 1707, 1878, 2066, 2272, 2499, 2749, 3024, 3327, 3660, 4026, 4428, 4871, 5358, 5894, 6484, 7132, 7845, 8630, 9493, 10442, 11487, 12635, 13899, 15289, 16818, 18500, 20350, 22385, 24623, 27086, 29794, 32767], MOVE = [-1, -1, -1, -1, 2, 4, 6, 8];
  class Adpcm {
    constructor() { this.p = 0; this.i = 0; }
    next(c) { const s = STEP[this.i], d = (s >> 3) + (c & 4 ? s : 0) + (c & 2 ? s >> 1 : 0) + (c & 1 ? s >> 2 : 0); this.p = Math.max(-32768, Math.min(32767, this.p + (c & 8 ? -d : d))); this.i = Math.max(0, Math.min(88, this.i + MOVE[c & 7])); return this.p; }
    code(v) { const s = STEP[this.i]; let d = v - this.p, c = 0; if (d < 0) { c = 8; d = -d; } if (d >= s) { c |= 4; d -= s; } if (d >= s >> 1) { c |= 2; d -= s >> 1; } if (d >= s >> 2) c |= 1; this.next(c); return c; }
  }
  const unpack = (byte, n, a) => { const q = new Adpcm(); for (let i = 0; i < n; i++) { const b = byte(i); a[2 * i] = q.next(b & 15) / 32000; a[2 * i + 1] = q.next(b >> 4) / 32000; } };

  /* Decoding: a little at a time, so that it does not delay a frame. Ready buffers are kept and not calculated again. */
  class Bank {
    constructor(ctx) { this.ctx = ctx; this.ready = {}; this.busy = false; this.next = []; }
    decode(S) {
      if (!S) return; if (this.busy) { if (!this.next.includes(S)) this.next.push(S); return; } const L = [], part = {}; for (const k in S) if (!this.ready[k]) S[k].forEach(s => L.push([k, s])); if (!L.length) { if (this.next.length) this.decode(this.next.shift()); return; } this.busy = true;
      const one = ([k, x]) => {
        const s = atob(x), pack = ASSETS[k] && ASSETS[k].pack, n = pack ? s.length * 2 : s.length >> 1, b = this.ctx.createBuffer(1, n, (ASSETS[k] && ASSETS[k].rate) || FORMAT.sampleRate), a = b.getChannelData(0); if (pack) unpack(i => s.charCodeAt(i), s.length, a); else for (let i = 0; i < n; i++) { const v = s.charCodeAt(2 * i) | s.charCodeAt(2 * i + 1) << 8; a[i] = (v > 32767 ? v - 65536 : v) / 32000; }
        (part[k] = part[k] || []).push(b); if (part[k].length === S[k].length) this.ready[k] = part[k];
      };
      const step = () => { for (let i = 0; i < 3 && L.length; i++) one(L.shift()); if (L.length) setTimeout(step); else { this.busy = false; if (this.next.length) this.decode(this.next.shift()); } }; step();
    }
  }

  const api = { SOURCES, FORMAT, ASSETS, Bank, Adpcm, unpack };
  root.SoundAssets = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof self !== 'undefined' ? self : globalThis);
