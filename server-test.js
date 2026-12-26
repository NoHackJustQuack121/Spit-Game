// Runs real online matches against the server: node server-test.js
const { spawn } = require('child_process'), assert = require('assert'), WebSocket = require('ws'), Spit = require('./engine.js');
const PORT = 3123, sleep = ms => new Promise(r => setTimeout(r, ms));
class Player {
  constructor(auto = true) { this.auto = auto; this.id = 0; this.ends = 0; this.bad = 0; this.log = []; }
  async open() {
    this.ws = new WebSocket('ws://localhost:' + PORT); this.closed = false;
    this.ws.on('message', d => { const m = JSON.parse(d); this.log.push(m.t); this.last = m; if (m.t === 'seat') this.seat = m; if (m.t === 'error') this.error = m.text; if (m.t === 'state') this.state(m); });
    this.ws.on('close', () => this.closed = true);
    await new Promise(r => this.ws.on('open', r)); return this;
  }
  send(m) { this.ws.send(typeof m === 'string' ? m : JSON.stringify(m)); }
  state(m) {
    this.s = m; const G = m.G; if (m.bad !== null) this.bad++;
    const all = [...G.stock.flat(2), ...G.spit.flat(), ...G.shared.flat(), ...(G.decks || []).flat()];
    assert.equal(all.length, 52); assert(all.every(c => c.up || c.r === undefined), 'a hidden card was sent');
    if (this.auto) this.act();
  }
  act() {
    const m = this.s, G = m.G;
    if (m.quit || m.away) return;
    if (m.done || G.phase === 'dealt') { if (!m.ready[0]) { this.ends++; this.send({ t: 'next' }); } }
    else if (G.phase === 'pick' && G.winner === 0) this.send({ t: 'pick', i: 0 });
    else if (G.phase === 'play' && !m.flipping && m.ack === this.id) {
      const f = Spit.findMove(G, 0);
      if (f) { const c = Spit.top(G.stock[0][f.from]); this.send({ t: 'move', id: ++this.id, r: c.r, s: c.s, ...f }); } else if (!m.called[0]) this.send({ t: 'spit' });
    }
  }
}
const pair = async (o = {}, autoA = true, autoB = true) => {
  const a = await new Player(autoA).open(), b = await new Player(autoB).open();
  a.send({ t: 'create', ...o }); while (!a.seat) await sleep(5);
  b.send({ t: 'join', code: a.seat.code }); while (!b.s) await sleep(5);
  return [a, b];
};
const until = async (f, ms, what) => { const t = Date.now(); while (!f()) { if (Date.now() - t > ms) throw new Error('timed out: ' + what); await sleep(5); } };
(async () => {
  const srv = spawn('node', [__dirname + '/server.js'], { env: { ...process.env, PORT, SPIT_FAST: 1 }, stdio: ['ignore', 'pipe', 'inherit'] });
  let died = false; srv.on('exit', () => died = true); await new Promise(r => srv.stdout.once('data', r));
  try {
    const games = await Promise.all([...Array(12)].map((_, i) => pair({ power: i % 4 < 2, table: ['moon', 'blossom', 'bay'][i % 3], length: i % 2 ? 'one' : 'full', layout: i % 3 ? '1-2-3-4-5' : '1-1-6-1-1' })));
    await until(() => games.every(([a, b]) => a.ends > 5 && b.ends > 5), 60000, 'rounds');
    console.log('12 matches at once, rounds each:', games.map(g => g[0].ends).join(' '), 'plays that lost a race:', games.flat().reduce((n, p) => n + p.bad, 0));
    { const c = await new Player().open(); c.send({ t: 'join', code: games[0][0].seat.code }); await until(() => c.error, 1000, 'full room'); console.log('third player:', c.error); }
    games.flat().forEach(p => p.ws.close());

    { const [a, b] = await pair({}, false, false); await until(() => a.s.G.phase === 'play', 2000, 'play');
      const before = JSON.stringify(a.s.G);
      a.send({ t: 'move', id: 1, from: 9, to: { t: 'shared', i: 0 } }); a.send({ t: 'move', id: 2, from: 0, to: { t: 'spit', i: 0 } }); a.send({ t: 'move', id: 3, from: 0, to: { t: 'stock', i: 0 } });
      a.send({ t: 'move', id: 4 }); a.send({ t: 'pick', i: 0 }); a.send({ t: 'next' }); a.send({ t: 'constructor' }); a.send({ t: '__proto__' }); a.send('null'); a.send('[]'); a.send('{bad');
      await sleep(100); assert.equal(JSON.stringify(a.s.G), before); console.log('illegal and garbage messages: ignored');
    }
    const play = async () => { const [a, b] = await pair({}, false, false); await until(() => a.s.G.phase === 'play', 2000, 'play'); return [a, b]; };
    { const [a, b] = await play(), piles = a.s.G.spit[0].length;
      a.send({ t: 'spit' }); await until(() => a.s.called[0], 500, 'call'); assert.deepEqual(b.s.called, [false, true]);
      await until(() => a.s.G.spit[0].length < piles, 700, 'stall'); assert(!a.s.quit); console.log('one player calls Spit, the other stalls: cards flip anyway');
      await until(() => a.s.warn[1] > 0, 500, 'warning'); await until(() => a.s.quit, 500, 'still');
      assert.equal(a.s.why, 'still'); assert.equal(a.s.G.winner, 0); assert.equal(b.s.G.winner, 1); console.log('that player still does nothing: warned, then loses'); }
    { const [a] = await play(); await until(() => a.s.quit, 1500, 'both'); assert.equal(a.s.G.winner, null); console.log('nobody plays: match ends with no winner'); }
    { const [a, b] = await play(); const keep = setInterval(() => a.s.called[0] || a.send({ t: 'spit' }), 20), keepB = setInterval(() => b.s.called[0] || b.s.G.phase !== 'play' || b.ws.readyState !== 1 || b.send({ t: 'spit' }), 20);
      await sleep(1200); assert(!a.s.quit); clearInterval(keepB); console.log('players who press Spit are never timed out'); clearInterval(keep); }
    { const [a, b] = await play();
      b.ws.close(); await until(() => a.s.away, 500, 'away'); const back = await new Player(false).open(); back.send({ t: 'back', code: b.seat.code, token: b.seat.token });
      await until(() => !a.s.away && back.s, 400, 'back'); console.log('dropped player reconnects: match goes on');
      const thief = await new Player(false).open(); thief.send({ t: 'back', code: b.seat.code, token: 'nope' }); await until(() => thief.last && thief.last.t === 'gone', 400, 'thief');
      back.ws.close(); await until(() => a.s.quit, 1500, 'forfeit'); assert.equal(a.s.G.winner, 0); assert.equal(a.s.why, 'left'); console.log('dropped player never returns: the other wins'); }
    { const h = await new Player(false).open(); h.send({ t: 'create' }); await until(() => h.seat, 500, 'room'); h.ws.close(); await sleep(900);
      const back = await new Player(false).open(); back.send({ t: 'back', code: h.seat.code, token: h.seat.token }); await until(() => back.seat && back.seat.waiting, 500, 'lobby'); console.log('host drops while waiting: room is kept'); }
    { const [a, b] = await pair({}, false, false); b.send({ t: 'leave' }); await until(() => a.s.quit, 500, 'leave'); console.log('leaving on purpose: ends right away'); }
    { const big = await new Player(false).open(); big.send('x'.repeat(5000)); await until(() => big.closed, 1000, 'big'); console.log('oversized message: disconnected'); }
    assert(!died); console.log('all passed');
  } catch (e) { console.error('FAILED', e); process.exitCode = 1; } finally { srv.kill(); setTimeout(() => process.exit(), 100); }
})();
