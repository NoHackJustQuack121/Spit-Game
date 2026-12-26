const S = require('./engine.js'), assert = require('assert');
const all = G => (G.decks ? G.decks.flat() : [...G.stock.flat(2), ...G.spit.flat(), ...G.shared.flat()]);
const check = G => { const a = all(G); assert.equal(a.length, 52); assert.equal(new Set(a.map(c => c.s * 13 + c.r)).size, 52); };
// first deal
let g = S.newGame({ layout: '1-1-6-1-1' });
assert.deepEqual(g.stock[0].map(c => c.length), [1, 1, 6, 1, 1]); assert.equal(g.spit[0].length, 16);
S.spit(g); assert.equal(g.spit[0].length, 15); assert.equal(g.shared[0].length, 1);
g.stock[0][0] = [{ r: 1, s: 0, up: true }]; g.shared[0] = [{ r: 13, s: 1, up: true }]; assert(S.legal(g, 0, 0, { t: 'shared', i: 0 }));
g.shared[0] = [{ r: 3, s: 1, up: true }]; assert(!S.legal(g, 0, 0, { t: 'shared', i: 0 }));
// matching cards play together, and the card under them turns over
const c = (r, s, up = true) => ({ r, s, up });
g.stock[0] = [[c(9, 0, false), c(7, 0), c(7, 1), c(7, 2)], [], [c(7, 3)], [c(2, 0)], [c(7, 0, false), c(7, 1)]]; g.shared = [[c(6, 0)], [c(12, 0)]];
assert.equal(S.run(g.stock[0][0]), 3); assert.equal(S.run(g.stock[0][4]), 1); assert(!S.legal(g, 0, 2, { t: 'stock', i: 1 }));
assert(S.move(g, 0, 0, { t: 'shared', i: 0 })); assert.equal(g.shared[0].length, 4); assert.equal(g.stock[0][0].length, 1); assert(g.stock[0][0][0].up);
for (const layout of Object.keys(S.LAYOUTS)) for (const shuffle of [false, true]) {
  const N = +process.argv[2] || 100, rounds = [], wins = [0, 0]; let stale = 0, capped = 0, moves = 0;
  for (let n = 0; n < N; n++) {
    const G = S.newGame({ layout, shuffle }); let steps = 0;
    while (G.phase !== 'over' && G.round < 300) {
      assert(++steps < 200000); check(G);
      if (G.phase === 'ready') S.spit(G);
      else if (G.phase === 'play') {
        if (S.bothStuck(G)) { S.spit(G); continue; }
        const p = Math.random() < .5 ? 0 : 1, m = S.findMove(G, p);
        if (m) { assert(S.move(G, p, m.from, m.to)); moves++; }
      } else if (G.phase === 'pick') S.pick(G, G.winner, G.shared[0].length <= G.shared[1].length ? 0 : 1);
      else if (G.phase === 'dealt') { if (G.stale) stale++; S.deal(G); }
    }
    if (G.phase === 'over') wins[G.winner]++; else capped++;
    rounds.push(G.round);
  }
  rounds.sort((a, b) => a - b);
  console.log(layout, 'shuffle', shuffle, { games: N, unfinished: capped, wins, medianRounds: rounds[N / 2], p95: rounds[N * .95], max: rounds[N - 1], stale, moves });
}
