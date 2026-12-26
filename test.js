const S = require('./engine.js'), assert = require('assert');
const all = G => (G.decks ? G.decks.flat() : [...G.stock.flat(2), ...G.spit.flat(), ...G.shared.flat()]);
const check = G => { const a = all(G); assert.equal(a.length, 52); assert.equal(new Set(a.map(c => c.s * 13 + c.r)).size, 52); };
// put matching piles together first, the way a player saving up for a Triple would
const merge = (G, p) => { for (let i = 0; i < 5; i++) for (let j = 0; j < 5; j++) if (i !== j && G.stock[p][j].length && S.legal(G, p, i, { t: 'stock', i: j })) return { from: i, to: { t: 'stock', i: j } }; };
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
// power cards
const h = S.newGame({ layout: '1-1-6-1-1', power: true }); S.spit(h);
h.stock[0] = [[c(9, 0, false), c(7, 0), c(7, 1), c(7, 2)], [c(4, 0)], [], [], []]; h.stock[1] = [[c(2, 0)], [c(3, 0), c(5, 0)], [], [], []]; h.shared = [[c(6, 0)], [c(12, 0)]];
S.move(h, 0, 0, { t: 'shared', i: 0 }); assert.equal(h.powers[0].length, 1); assert.equal(h.got.length, 1);
h.powers[0] = ['wild', 'shove', 'fresh']; assert(!S.legal(h, 0, 1, { t: 'shared', i: 1 })); assert(S.usePower(h, 0, 0)); assert(S.legal(h, 0, 1, { t: 'shared', i: 1 }));
S.move(h, 0, 1, { t: 'shared', i: 1 }); assert.equal(h.wild[0], false);
const spitLeft = h.spit[0].length; assert.equal(S.usePower(h, 0, 1).type, 'fresh'); assert.equal(h.spit[0].length, spitLeft - 1);
assert.deepEqual(S.usePower(h, 0, 0), { type: 'shove', from: 0, to: 1 }); assert.equal(h.stock[1][1].length, 3); assert.equal(h.phase, 'pick'); assert.equal(S.usePower(h, 0, 0), null);
for (const power of [false, true]) for (const layout of Object.keys(S.LAYOUTS)) for (const shuffle of [false, true]) {
  const N = +process.argv[2] || 100, rounds = [], wins = [0, 0]; let used = 0, stale = 0, capped = 0, moves = 0;
  for (let n = 0; n < N; n++) {
    const G = S.newGame({ layout, shuffle, power }); let steps = 0;
    while (G.phase !== 'over' && G.round < 300) {
      assert(++steps < 200000); check(G);
      if (G.phase === 'ready') S.spit(G);
      else if (G.phase === 'play') {
        if (S.bothStuck(G)) { S.spit(G); continue; }
        const p = Math.random() < .5 ? 0 : 1, m = merge(G, p) || S.findMove(G, p);
        if (G.powers[p].length && Math.random() < .3 && S.usePower(G, p, Math.floor(Math.random() * G.powers[p].length))) { used++; continue; }
        if (m) { assert(S.move(G, p, m.from, m.to)); moves++; }
      } else if (G.phase === 'pick') S.pick(G, G.winner, G.shared[0].length <= G.shared[1].length ? 0 : 1);
      else if (G.phase === 'dealt') { if (G.stale) stale++; S.deal(G); }
    }
    if (G.phase === 'over') wins[G.winner]++; else capped++;
    rounds.push(G.round);
  }
  rounds.sort((a, b) => a - b);
  console.log(layout, 'shuffle', shuffle, 'power', power, { powersPerRound: +(used / rounds.reduce((a, b) => a + b, 0)).toFixed(2), games: N, unfinished: capped, wins, medianRounds: rounds[N / 2], p95: rounds[N * .95], max: rounds[N - 1], stale, moves });
}
// curses: 52 cards always, blocked moves stay blocked, and the curse only hits the other player
const Curse = require('./curses.js');
for (const key of Curse.KEYS) for (const victim of [0, 1]) {
  let hits = 0, blocked = 0;
  for (let n = 0; n < 30; n++) {
    const G = S.newGame({ layout: '1-1-6-1-1', power: true }); G.tables = victim ? [key, null] : [null, key]; let t = 0;
    S.spit(G); Curse.start(G, t);
    while (G.phase === 'play' && t < 9e5) {
      t += 400; for (const e of Curse.tick(G, t)) { assert.equal(e.p, victim); hits++; } check(G);
      assert(G.stock.every(cols => cols.every(c => !c.length || c[c.length - 1].up)));
      if (S.bothStuck(G)) { S.spit(G); continue; }
      const p = Math.random() < .5 ? 0 : 1, m = S.findMove(G, p); if (!m) continue;
      if (!Curse.allows(G, p, m.from, m.to, t)) { assert.equal(p, victim); blocked++; continue; }
      S.move(G, p, m.from, m.to); Curse.played(G, p, m.to, t);
    }
    assert.notEqual(G.phase, 'play');
  }
  if (key !== 'moon') assert(hits); if (['aurora', 'moon', 'furnace'].includes(key)) assert(blocked);
}
console.log('curses ok');
