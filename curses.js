// Table curses. You bring a table you won, and its curse only hits the other player.
// Used by both the page and the server. Times are in milliseconds on whatever clock the caller uses.
// In rule texts, {x} becomes "your" or "their" and {y} becomes "you" or "they".
const Curse = (() => {
  
  const CURSES = {
    paint: { every: 12000, rule: 'Every 12 seconds, paint hides one of {x} piles for 4 seconds.', hit: 'Paint covers one of your piles!' },
    bay: { every: 15000, rule: 'Every 15 seconds, a wave moves a card from {x} spit pile to {x} biggest pile.', hit: 'A wave adds a card to your biggest pile!' },
    blossom: { every: 10000, rule: 'Every 10 seconds, two of {x} piles swap places.', hit: 'Two of your piles swapped!' },
    aurora: { every: 12000, rule: 'Every 12 seconds, one of {x} piles freezes for 4 seconds.', hit: 'One of your piles froze!' },
    city: { every: 12000, rule: 'Every 12 seconds, {x} cards go dark for 2 seconds.', hit: 'Blackout!' },
    moon: { every: 0, rule: 'Heavy cards: {y} have to wait 0.7 seconds after every play.' },
    furnace: { every: 14000, rule: "Every 14 seconds, a shared pile burns and {y} can't use it for 4 seconds.", hit: 'A shared pile is burning. Use the other one!' },
  };
  const rule = (key, victim) => CURSES[key].rule.replace(/\{x\}/g, victim ? 'your' : 'their').replace(/\{y\}/g, victim ? 'you' : 'they');
  const clean = () => ({ next: Infinity, block: null, blind: null, dark: 0, cool: 0 });
  const by = (G, p) => G.tables && G.tables[1 - p]; // the table that curses player p
  const any = a => a[Math.floor(Math.random() * a.length)];

  // Call when a round begins. The first curse comes a little early so it isn't forgotten.
  function start(G, t) {
    G.fx = [0, 1].map(p => { const f = clean(), k = by(G, p); if (k && CURSES[k].every) f.next = t + CURSES[k].every * .6; return f; });
  }
  // Call often during play. Returns the curses that just struck, as {p: who it hit, key, ...}.
  function tick(G, t) {
    const out = [];
    if (G.phase !== 'play' || !G.fx) return out;
    for (const p of [0, 1]) {
      const f = G.fx[p], key = by(G, p); if (t < f.next) continue;
      f.next = t + CURSES[key].every;
      const cols = G.stock[p], full = [0, 1, 2, 3, 4].filter(i => cols[i].length), ev = { p, key };
      if (key === 'paint') f.blind = { i: ev.i = any(full), until: t + 4000 };
      if (key === 'aurora') f.block = { t: 'stock', i: ev.i = any(full), until: t + 4000 };
      if (key === 'city') f.dark = t + 2000;
      if (key === 'furnace') { const one = G.shared.length === 1; f.block = { t: 'shared', i: ev.i = one ? 0 : any([0, 1]), until: t + (one ? 2000 : 4000) }; }
      if (key === 'blossom') { ev.a = any(full); ev.b = any([0, 1, 2, 3, 4].filter(i => i !== ev.a)); [cols[ev.a], cols[ev.b]] = [cols[ev.b], cols[ev.a]]; }
      if (key === 'bay') {
        if (!G.spit[p].length) continue;
        ev.i = full.reduce((b, i) => cols[i].length > cols[b].length ? i : b, full[0]);
        cols[ev.i].unshift(G.spit[p].pop()); // it slides in at the bottom, face down
      }
      out.push(ev);
    }
    return out;
  }
  // Does a curse stop this move? skipWait ignores the short Moon base wait, for showing where a card could go.
  function allows(G, p, from, to, t, skipWait) {
    const f = G.fx && G.fx[p]; if (!f) return true;
    if (!skipWait && to.t === 'shared' && f.cool > t) return false;
    const b = f.block; if (!b || b.until <= t) return true;
    return b.t === 'stock' ? from !== b.i : !(to.t === 'shared' && to.i === b.i);
  }
  const hidden = (G, p, i, t) => { const f = G.fx && G.fx[p]; return !!f && (f.dark > t || (!!f.blind && f.blind.i === i && f.blind.until > t)); };
  function played(G, p, to, t) { if (to.t === 'shared' && G.fx && by(G, p) === 'moon') G.fx[p].cool = t + 700; }
  // Turn times into "milliseconds from now" to send them, and back again.
  const shift = (f, d, side = i => i) => ({
    next: 0, dark: Math.max(0, f.dark + d), cool: Math.max(0, f.cool + d), blind: f.blind && { i: f.blind.i, until: f.blind.until + d },
    block: f.block && { t: f.block.t, i: f.block.t === 'shared' ? side(f.block.i) : f.block.i, until: f.block.until + d },
  });
  return { CURSES, KEYS: Object.keys(CURSES), rule, start, tick, allows, hidden, played, shift, clean };
})();
if (typeof module !== 'undefined') module.exports = Curse;
