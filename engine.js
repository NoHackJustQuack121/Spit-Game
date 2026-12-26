// Spit rules engine. No drawing code in here, so a server can reuse it for multiplayer.
// Player 0 is you, player 1 is the opponent. The last card in any array is the top card.
const Spit = (() => {
  const LAYOUTS = { '1-1-6-1-1': [1, 1, 6, 1, 1], '1-2-3-4-5': [1, 2, 3, 4, 5] };

  // Power cards. A Triple earns one and Quads earn two, up to HAND at a time. They carry over between rounds.
  const POWERS = ['freeze', 'wild', 'shove', 'fresh'], HAND = 3, FREEZE = 2500; // the page and the server time the freeze

  function shuffle(a, rnd = Math.random) {
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(rnd() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  function newGame(opts, rnd = Math.random) {
    const deck = [];
    for (let s = 0; s < 4; s++) for (let r = 1; r <= 13; r++) deck.push({ r, s, up: false });
    shuffle(deck, rnd);
    const G = { layout: opts.layout, shuffle: !!opts.shuffle, round: 0, power: !!opts.power, powers: [[], []], decks: [deck.slice(0, 26), deck.slice(26)] };
    deal(G);
    return G;
  }

  // Build the five stock piles. What is left over is the spit pile.
  function deal(G) {
    const sizes = LAYOUTS[G.layout], need = sizes.reduce((a, b) => a + b);
    G.round++;
    G.stock = []; G.spit = [];
    G.low = null; // the player who had no cards left for a spit pile
    G.decks.forEach((deck, p) => {
      const cards = deck.map(c => ({ r: c.r, s: c.s, up: false }));
      const cols = [[], [], [], [], []];
      for (let row = 0; row < 6; row++)
        sizes.forEach((n, i) => { if (row < n && cards.length) cols[i].push(cards.shift()); });
      cols.forEach(c => c.length && (c[c.length - 1].up = true));
      G.stock.push(cols);
      G.spit.push(cards);
      if (deck.length <= need) G.low = p;
    });
    G.shared = G.low === null ? [[], []] : [[]];
    G.decks = null;
    G.phase = 'ready'; // ready, play, pick, dealt, over
    G.wild = [false, false]; // whose next card fits on any shared pile
    G.winner = null;   // who cleared their stock piles this round
    G.stale = false;
  }

  const top = a => a[a.length - 1];
  // Matching face-up cards on top of a pile travel together. This is how many there are.
  const run = col => {
    let n = 0;
    while (n < col.length && col[col.length - 1 - n].up && col[col.length - 1 - n].r === top(col).r) n++;
    return n;
  };
  const next = (a, b) => { const d = Math.abs(a.r - b.r); return d === 1 || d === 12; };
  const left = (G, p) => G.stock[p].reduce((n, c) => n + c.length, 0);

  // to is {t:'shared', i} or {t:'stock', i}
  function legal(G, p, from, to) {
    if (G.phase !== 'play') return false;
    const src = G.stock[p][from], card = src && top(src);
    if (!card || !card.up) return false;
    if (to.t === 'shared') { const pile = G.shared[to.i]; return !!pile && pile.length > 0 && (next(card, top(pile)) || (!!G.wild && G.wild[p])); }
    if (to.i === from || !G.stock[p][to.i]) return false;
    const dst = G.stock[p][to.i];
    return dst.length ? top(dst).r === card.r : src.length > run(src);
  }

  function targets(G, p, from) {
    const out = [];
    G.shared.forEach((_, i) => legal(G, p, from, { t: 'shared', i }) && out.push({ t: 'shared', i }));
    for (let i = 0; i < 5; i++) if (legal(G, p, from, { t: 'stock', i })) out.push({ t: 'stock', i });
    return out;
  }

  // guessing is for the online page: it moves the cards but leaves ending the round to the server.
  function move(G, p, from, to, guessing) {
    if (!legal(G, p, from, to)) return false;
    const src = G.stock[p][from];
    const cards = src.splice(src.length - run(src));
    (to.t === 'shared' ? G.shared : G.stock[p])[to.i].push(...cards);
    G.got = []; // power cards earned by this move
    if (to.t === 'shared') {
      if (G.wild) G.wild[p] = false;
      if (G.power && !guessing) for (let k = 2; k < cards.length && G.powers[p].length < HAND; k++) {
        const x = POWERS[Math.floor(Math.random() * POWERS.length)]; G.powers[p].push(x); G.got.push(x);
      }
    }
    if (src.length && top(src).r) top(src).up = true; // online, a hidden card has no rank until the server sends it
    if (!guessing && left(G, p) === 0) finishRound(G, p);
    return true;
  }

  // Two of your piles that match, to put together. Bots that save up for Triples look for this first.
  function findPair(G, p) {
    for (let i = 0; i < 5; i++) for (let j = 0; j < 5; j++)
      if (i !== j && G.stock[p][j].length && legal(G, p, i, { t: 'stock', i: j })) return { from: i, to: { t: 'stock', i: j } };
    return null;
  }
  const usable = (G, p, type) => G.phase === 'play' && (type === 'freeze' || (type === 'wild' && !G.wild[p]) || (type === 'shove' && left(G, p) > 0) || (type === 'fresh' && G.spit[p].length > 0));
  const biggest = cols => cols.reduce((b, c, i) => c.length > cols[b].length ? i : b, 0);
  // Play power card number k. Returns what happened, or null if it can't be used now.
  function usePower(G, p, k) {
    const type = G.powers[p][k];
    if (!type || !usable(G, p, type)) return null;
    G.powers[p].splice(k, 1);
    const did = { type };
    if (type === 'wild') G.wild[p] = true;
    if (type === 'shove') { // the top card of your biggest pile lands on their biggest pile
      did.from = biggest(G.stock[p]); did.to = biggest(G.stock[1 - p]);
      const src = G.stock[p][did.from];
      G.stock[1 - p][did.to].push(src.pop());
      if (src.length) top(src).up = true;
      if (left(G, p) === 0) finishRound(G, p);
    }
    if (type === 'fresh') { // a new card from your spit pile covers your shared pile
      const c = G.spit[p].shift(); c.up = true; did.to = G.shared.length === 1 ? 0 : p;
      G.shared[did.to].push(c);
    }
    return did;
  }

  // The next useful move for a player, or null if they are stuck.
  // Shuffling cards between stock piles only counts if it turns over a new card or
  // leads to a play. Otherwise two matching cards could be moved back and forth forever.
  function findMove(G, p) {
    if (G.phase !== 'play') return null;
    let best = null, depth = -1;
    for (let i = 0; i < 5; i++) for (let k = 0; k < G.shared.length; k++)
      if (legal(G, p, i, { t: 'shared', i: k }) && G.stock[p][i].length > depth) {
        depth = G.stock[p][i].length; best = { from: i, to: { t: 'shared', i: k } };
      }
    if (best) return best;
    const key = cols => cols.map(c => c.map(x => x.s * 13 + x.r).join()).join('|');
    const queue = [{ cols: G.stock[p], first: null }], seen = new Set([key(G.stock[p])]);
    for (let q = 0; q < queue.length && q < 3000; q++) {
      const { cols, first } = queue[q];
      if (first && cols.some(c => c.length && G.shared.some(s => next(top(c), top(s))))) return first;
      for (let i = 0; i < 5; i++) for (let j = 0; j < 5; j++) {
        if (i === j || !cols[i].length) continue;
        const ok = cols[j].length ? top(cols[j]).r === top(cols[i]).r : cols[i].length > run(cols[i]);
        if (!ok) continue;
        const f = first || { from: i, to: { t: 'stock', i: j } };
        const under = cols[i][cols[i].length - 1 - run(cols[i])];
        if (under && !under.up) return f;
        const n = cols.map(c => c.slice());
        n[j].push(...n[i].splice(n[i].length - run(n[i])));
        const id = key(n);
        if (!seen.has(id)) { seen.add(id); queue.push({ cols: n, first: f }); }
      }
    }
    return null;
  }

  const bothStuck = G => G.phase === 'play' && !findMove(G, 0) && !findMove(G, 1);

  // Each player turns one card from their spit pile onto their shared pile.
  // Returns who flipped. If nobody has a spit card left, the round is a stalemate.
  function spit(G) {
    const who = [0, 1].filter(p => G.spit[p].length);
    if (!who.length) { stalemate(G); return who; }
    who.forEach(p => {
      const c = G.spit[p].shift(); c.up = true;
      G.shared[G.shared.length === 1 ? 0 : p].push(c);
    });
    G.phase = 'play';
    return who;
  }

  function finishRound(G, p) {
    G.winner = p;
    if (G.low === p) { G.phase = 'over'; return; }
    if (G.shared.length === 1) collect(G, p, null); // one pile: the other player has to take it
    else G.phase = 'pick';
  }

  function stalemate(G) {
    G.stale = true;
    const a = left(G, 0), b = left(G, 1);
    G.winner = a === b ? null : a < b ? 0 : 1;
    if (G.shared.length === 1) collect(G, G.winner === null ? G.low : G.winner, null);
    else if (G.winner === null) collect(G, 0, 0);
    else G.phase = 'pick';
  }

  // Player p takes shared pile i, the other player takes the rest.
  function collect(G, p, i) {
    const take = [[], []];
    if (i === null) take[1 - p] = G.shared[0];
    else { take[p] = G.shared[i]; take[1 - p] = G.shared[1 - i]; }
    G.took = take.map(t => t.length);
    G.decks = [0, 1].map(q => [...G.stock[q].flat(), ...G.spit[q], ...take[q]]);
    if (G.shuffle || G.stale) G.decks.forEach(d => shuffle(d));
    G.phase = 'dealt';
    G.stock = G.stock.map(() => [[], [], [], [], []]); G.spit = [[], []]; G.shared = G.shared.map(() => []);
  }

  function pick(G, p, i) {
    if (G.phase !== 'pick' || G.winner !== p || !G.shared[i]) return false;
    collect(G, p, i);
    return true;
  }

  const total = (G, p) => G.decks ? G.decks[p].length : left(G, p) + G.spit[p].length;

  return { LAYOUTS, newGame, deal, legal, targets, move, findMove, bothStuck, spit, pick, left, total, top, run, findPair, usable, usePower, POWERS, FREEZE };
})();
if (typeof module !== 'undefined') module.exports = Spit;
