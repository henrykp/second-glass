// Номера мест рисуются точно на своих местах кружками радиусом 0,6 м, поэтому сами места не должны быть ближе 1,2 м.
const test = require('node:test'), assert = require('node:assert'), D = require('../js/drills.js');
test('во всех упражнениях номера не перекрываются без выносок', () => {
  let n = 0; for (const k of Object.keys(D.DRILLS)) for (const side of ['left', 'right']) for (let s = 1; s <= 25; s++) {
    const S = D.spots(D.makeRally(k, { seed: s * 37, side, hand: s % 2 ? 'left' : 'right' })); n++;
    S.forEach((p, i) => { assert.ok(p.z > 0 && p.z < 10 && Math.abs(p.x) < 5); for (let j = 0; j < i; j++) assert.ok(Math.hypot(p.x - S[j].x, p.z - S[j].z) >= 1.195, `${k} ${s}`); });
  } assert.equal(n, 250);
});
