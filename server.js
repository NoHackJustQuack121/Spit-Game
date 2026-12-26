// Spit game server. It serves the game page and runs every online match.
// The server holds the real cards. Players only send what they want to do, and only see what they should.
const http = require('http'), fs = require('fs'), path = require('path'), crypto = require('crypto');
const { WebSocketServer } = require('ws');
const Spit = require('./engine.js'), Curse = require('./curses.js');

const TIME = { deal: 2700, flip: 700, idle: 10000, pick: 10000, next: 20000, away: 10000, lobby: 300000, still: 15000, warn: 5000 }; // milliseconds
if (process.env.SPIT_FAST) for (const k in TIME) TIME[k] = Math.ceil(TIME[k] / 20); // for tests
TIME.freeze = process.env.SPIT_FAST ? 125 : Spit.FREEZE;

const BUDGET = process.env.SPIT_FAST ? 1e5 : 60; // messages one player may send per second

const FILES = { '/': 'index.html', '/index.html': 'index.html', '/engine.js': 'engine.js', '/sounds.js': 'sounds.js', '/tables.js': 'tables.js', '/curses.js': 'curses.js', '/game.js': 'game.js' };
const server = http.createServer((req, res) => {
  const file = FILES[req.url.split('?')[0]];
  if (!file) { res.writeHead(404); return res.end('Not found'); }
  res.writeHead(200, { 'Content-Type': file.endsWith('.js') ? 'text/javascript' : 'text/html; charset=utf-8', 'Cache-Control': 'no-cache' });
  fs.createReadStream(path.join(__dirname, file)).pipe(res);
});

const rooms = new Map();
const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ'; // no I or O, which look like numbers
function newCode() {
  let c;
  do c = Array.from({ length: 4 }, () => LETTERS[crypto.randomInt(LETTERS.length)]).join(''); while (rooms.has(c));
  return c;
}

// ---- What one player is allowed to see, with them always as player 0 ----
function view(G, seat) {
  const hide = c => c.up ? { r: c.r, s: c.s, up: true } : { up: false };
  const who = p => p === null ? null : p === seat ? 0 : 1;
  const both = a => seat ? [a[1], a[0]] : a;
  const shared = G.shared.map(p => p.map((c, i) => i === p.length - 1 ? hide(c) : { up: false }));
  return {
    tables: both(G.tables), fx: both(G.fx || [Curse.clean(), Curse.clean()]).map(f => Curse.shift(f, -Date.now(), i => flipPile(G, seat, i))),
    power: G.power, powers: [G.powers[seat], G.powers[1 - seat].map(() => null)], wild: both(G.wild), // you see how many cards they hold, not which
    layout: G.layout, round: G.round, phase: G.phase, stale: G.stale, winner: who(G.winner), low: who(G.low),
    stock: both(G.stock).map(cols => cols.map(c => c.map(hide))),
    spit: both(G.spit).map(p => p.map(() => ({ up: false }))),
    shared: shared.length === 2 ? both(shared) : shared,
    decks: G.decks && both(G.decks).map(d => d.map(() => ({ up: false }))), took: G.took && both(G.took),
  };
}
const flipPile = (G, seat, i) => seat && G.shared.length === 2 ? 1 - i : i; // each player sees their own shared pile on the left

function tell(room, ev, rejected) {
  room.seats.forEach((s, seat) => {
    if (!s || !s.ws || s.ws.readyState !== 1) return;
    const o = room.seats[1 - seat];
    s.ws.send(JSON.stringify({
      t: 'state', G: view(room.G, seat), ack: s.ack, bad: rejected && rejected.seat === seat ? rejected.id : null,
      ev: ev ? ev(seat) : null, called: [room.called[seat], room.called[1 - seat]], ready: [room.ready[seat], room.ready[1 - seat]],
      away: !o || !o.ws, done: room.done, quit: room.quit, why: room.why, finished: room.finished,
      ice: [seat, 1 - seat].map(p => Math.max(0, room.ice[p] - Date.now())),
      warn: [seat, 1 - seat].map(p => warning(room, p)), flipping: room.flipping, length: room.opts.length, table: room.table,
    }));
  });
}

// One pending action per room. It stops while a player is disconnected and starts over when they return.
function wait(room, ms, f) {
  clearTimeout(room.timer);
  room.next = f && { ms, f };
  if (f && !gone(room)) room.timer = setTimeout(() => { room.next = null; f(); }, ms);
}
// Players must keep playing. Anyone who does nothing for 15 seconds loses the match, with a warning 5 seconds before.
// A player who has called Spit is waiting for the other one, so their clock doesn't run.
const running = room => room.G && room.G.phase === 'play' && !room.flipping && !room.done && !gone(room);
const warning = (room, p) => { // milliseconds left once a player is being warned, otherwise 0
  const left = running(room) && !room.called[p] ? TIME.still - (Date.now() - room.last[p]) : TIME.still;
  return left <= TIME.warn ? Math.max(1, left) : 0;
};
setInterval(() => rooms.forEach(room => {
  if (!running(room)) return;
  const t = Date.now();
  room.called.forEach((c, p) => { if (c) room.last[p] = t; });
  const out = [0, 1].filter(p => t - room.last[p] >= TIME.still);
  if (out.length) return finish(room, out.length === 2 ? null : 1 - out[0], 'still');
  const w = [0, 1].map(p => warning(room, p) > 0);
  if (w.some((x, p) => x && !room.warned[p])) { room.warned = w; tell(room); }
  room.warned = w;
  for (const c of Curse.tick(room.G, t)) tell(room, seat => ({ ...c, t: 'curse', p: c.p === seat ? 0 : 1, i: c.key === 'furnace' ? flipPile(room.G, seat, c.i) : c.i }));
}), TIME.still / 60);
// End the whole match early.
function finish(room, winner, why) {
  room.finished = room.done; // true if the match was already over and they just skipped the rematch
  if (!room.done) { room.G.phase = 'over'; room.G.winner = winner; }
  Object.assign(room, { done: true, quit: true, why, next: null });
  clearTimeout(room.timer); clearTimeout(room.awayTimer);
  tell(room); rooms.delete(room.code);
}
const gone = room => room.seats.some(s => !s || !s.ws);

function start(room, fresh) {
  if (fresh) { // a new table each game, never the same twice in a row
    room.table = room.table === undefined ? crypto.randomInt(6e6) : room.table + 1 + crypto.randomInt(5);
    room.G = Spit.newGame(room.opts);
    room.G.tables = room.seats.map(s => room.opts.power ? s.table : null);
  } else Spit.deal(room.G);
  Object.assign(room, { called: [false, false], ready: [false, false], done: false, quit: false, flipping: false, warned: [false, false], ice: [0, 0] });
  wait(room, TIME.deal, () => flip(room));
  tell(room, () => ({ t: 'deal' }));
}
function flip(room) {
  const t = Date.now(), first = room.G.phase === 'ready';
  room.last = [0, 1].map(p => first || room.called[p] ? t : room.last[p]); // a player who isn't there gets no extra time
  if (first) Curse.start(room.G, t);
  const who = Spit.spit(room.G);
  room.called = [false, false]; room.flipping = false;
  if (room.G.phase === 'play') { wait(room, 0, null); tell(room, seat => ({ t: 'spit', who: who.map(p => p === seat ? 0 : 1) })); }
  else ended(room);
}
function ended(room, ev) {
  const G = room.G;
  room.called = [false, false]; room.flipping = false;
  if (G.phase === 'over' || (G.phase === 'pick' && room.opts.length === 'one' && !G.stale)) { room.done = true; wait(room, 0, null); }
  else if (G.phase === 'pick') wait(room, TIME.pick, () => take(room, G.winner, G.shared[0].length <= G.shared[1].length ? 0 : 1));
  else wait(room, TIME.next, () => start(room, false));
  tell(room, ev);
}
function take(room, p, i) { if (Spit.pick(room.G, p, i)) ended(room, seat => ({ t: 'pick', p: p === seat ? 0 : 1 })); }

const table = m => Curse.KEYS.includes(m.table) ? m.table : null; // the page keeps track of which tables a player has won
const int = (x, max) => Number.isInteger(x) && x >= 0 && x <= max;
const DO = {
  move(room, seat, m) {
    const G = room.G, s = room.seats[seat];
    if (!Number.isInteger(m.id)) return;
    s.ack = m.id;
    const ok = !gone(room) && !room.flipping && Date.now() > room.ice[seat] - 80 && int(m.from, 4) && m.to && (m.to.t === 'shared' ? int(m.to.i, G.shared.length - 1) : m.to.t === 'stock' && int(m.to.i, 4));
    const to = ok && { t: m.to.t, i: m.to.t === 'shared' ? flipPile(G, seat, m.to.i) : m.to.i };
    if (ok && G.phase === 'play' && Spit.top(G.stock[seat][m.from])) room.last[seat] = Date.now(); // losing a race still counts as playing
    const card = ok && Spit.top(G.stock[seat][m.from]); // a curse may have moved the pile they grabbed
    if (!card || card.r !== m.r || card.s !== m.s || !Spit.legal(G, seat, m.from, to) || !Curse.allows(G, seat, m.from, to, Date.now() + 80)) return tell(room, null, { seat, id: m.id });
    const src = G.stock[seat][m.from], cards = src.slice(-Spit.run(src)).map(c => ({ r: c.r, s: c.s, up: true }));
    Spit.move(G, seat, m.from, to); Curse.played(G, seat, to, Date.now());
    const ev = to_ => ({ t: 'move', p: to_ === seat ? 0 : 1, from: m.from, to: { t: to.t, i: to.t === 'shared' ? flipPile(G, to_, to.i) : to.i }, cards, got: to_ === seat ? G.got : G.got.map(() => null) });
    if (G.phase !== 'play') return ended(room, ev);
    room.called[seat] = false; // playing a card takes back your Spit call
    if (to.t === 'shared' || !room.called[1 - seat]) idle(room); // shuffling your own piles doesn't hold up a Spit call
    tell(room, ev);
  },
  power(room, seat, m) {
    const G = room.G;
    if (!int(m.k, 2) || G.powers[seat][m.k] !== m.type || gone(room) || room.flipping || Date.now() < room.ice[seat]) return;
    const did = Spit.usePower(G, seat, m.k); if (!did) return;
    const ev = to => ({ t: 'power', p: to === seat ? 0 : 1, did: did.type === 'fresh' ? { ...did, to: flipPile(G, to, did.to) } : did });
    room.last[seat] = Date.now(); room.called[seat] = false;
    if (did.type === 'freeze') { room.ice[1 - seat] = Date.now() + TIME.freeze; room.last[1 - seat] += TIME.freeze; } // being frozen doesn't count as standing still
    if (G.phase !== 'play') return ended(room, ev);
    idle(room); tell(room, ev);
  },
  spit(room, seat) {
    if (room.G.phase !== 'play' || room.flipping || gone(room)) return;
    room.called[seat] = !room.called[seat]; room.last[seat] = Date.now();
    if (room.called[0] && room.called[1]) { room.flipping = true; wait(room, TIME.flip, () => flip(room)); }
    else idle(room);
    tell(room, to => ({ t: 'call', p: to === seat ? 0 : 1, on: room.called[seat] }));
  },
  pick(room, seat, m) { if (!gone(room) && !room.done && int(m.i, 1)) take(room, seat, flipPile(room.G, seat, m.i)); },
  next(room, seat) {
    if (!room.done && room.G.phase !== 'dealt') return;
    room.ready[seat] = true;
    if (room.ready[0] && room.ready[1] && !gone(room)) start(room, room.done); else tell(room);
  },
};
// If one player has called Spit and the other does nothing for a while, the cards flip anyway, so nobody can stall.
function idle(room) {
  if (room.called[0] || room.called[1]) wait(room, TIME.idle, () => { room.flipping = true; flip(room); });
  else wait(room, 0, null);
}

function leave(room, seat, forGood) {
  const s = room.seats[seat]; if (!s) return;
  s.ws = null; clearTimeout(room.timer); clearTimeout(room.awayTimer);
  if (!room.G || room.seats.every(x => !x || !x.ws)) { // nobody left, or the match never began
    const end = () => { clearTimeout(room.timer); rooms.delete(room.code); };
    if (!room.G && forGood) end(); else room.awayTimer = setTimeout(end, room.G ? TIME.away : TIME.lobby); // time to text a friend the code
    return;
  }
  const forfeit = () => finish(room, 1 - seat, 'left');
  if (forGood || room.done) forfeit(); else { room.awayTimer = setTimeout(forfeit, TIME.away); tell(room); }
}

const wss = new WebSocketServer({ server, maxPayload: 1024 });
wss.on('connection', ws => {
  let room = null, seat = -1, budget = BUDGET;
  ws.alive = true; ws.on('pong', () => ws.alive = true); ws.on('error', () => {});
  const refill = setInterval(() => budget = BUDGET, 1000);
  const say = o => ws.send(JSON.stringify(o));
  const sit = (r, i, token) => { room = r; seat = i; say({ t: 'seat', code: r.code, token, waiting: !r.G }); };
  ws.on('message', data => {
    if (--budget < 0) return;
    let m; try { m = JSON.parse(data); } catch { return; }
    if (!m || typeof m !== 'object') return;
    if (m.t === 'create' && !room) {
      if (rooms.size >= 1000) return say({ t: 'error', text: 'The server is full. Try again in a few minutes.' });
      const r = { code: newCode(), seats: [null, null], G: null, opts: { layout: Object.hasOwn(Spit.LAYOUTS, m.layout) ? m.layout : '1-1-6-1-1', length: m.length === 'one' ? 'one' : 'full', shuffle: !!m.shuffle, power: !!m.power } };
      const token = crypto.randomUUID();
      rooms.set(r.code, r); r.seats[0] = { ws, token, ack: 0, table: table(m) }; sit(r, 0, token);
    } else if (m.t === 'join' && !room) {
      const r = rooms.get(String(m.code || '').toUpperCase().slice(0, 4));
      if (!r) return say({ t: 'error', text: 'There is no room with that code. Check it with your friend.' });
      if (r.seats[1]) return say({ t: 'error', text: 'That room already has two players.' });
      if (!r.seats[0].ws) return say({ t: 'error', text: 'Your friend is not in that room right now.' });
      const token = crypto.randomUUID();
      r.seats[1] = { ws, token, ack: 0, table: table(m) }; sit(r, 1, token); start(r, true);
    } else if (m.t === 'back' && !room) { // reconnecting after a dropped connection
      const r = rooms.get(String(m.code || '')), i = r ? r.seats.findIndex(s => s && s.token === m.token) : -1;
      if (i < 0) return say({ t: 'gone' });
      if (r.seats[i].ws) r.seats[i].ws.close();
      r.seats[i].ws = ws; sit(r, i, m.token);
      if (r.G) { if (!gone(r)) { clearTimeout(r.awayTimer); r.last = [Date.now(), Date.now()]; if (r.next) wait(r, r.next.ms, r.next.f); } tell(r); } else clearTimeout(r.awayTimer);
    } else if (m.t === 'leave' && room) { const r = room; room = null; if (r.seats[seat].ws === ws) leave(r, seat, true); }
    else if (room && room.G && !room.quit && Object.hasOwn(DO, m.t)) DO[m.t](room, seat, m);
  });
  ws.on('close', () => { clearInterval(refill); if (room && room.seats[seat].ws === ws) leave(room, seat, false); });
});
setInterval(() => wss.clients.forEach(ws => { if (!ws.alive) return ws.terminate(); ws.alive = false; ws.ping(); }), 15000);

const port = process.env.PORT || 3000;
server.listen(port, () => console.log('Spit is running at http://localhost:' + port));
