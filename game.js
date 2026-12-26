{
const $ = id => document.getElementById(id);
// Pixel art, one string per picture, rows split by spaces.
const px = art => {
  const rows = art.split(' ');
  const d = rows.map((r, y) => [...r].map((c, x) => c === '#' ? `M${x} ${y}h1v1h-1z` : '').join('')).join('');
  return cls => `<svg class="${cls || ''}" viewBox="0 0 ${rows[0].length} ${rows.length}"><path d="${d}"/></svg>`;
};
const PIPS = [ // spades, hearts, clubs, diamonds
  '....#.... ...###... ..#####.. .#######. ######### ######### ###.#.### ....#.... ..#####..',
  '.##...##. ####.#### ######### ######### ######### .#######. ..#####.. ...###... ....#....',
  '...###... ..#####.. ..#####.. .#.###.#. ######### ######### .##.#.##. ....#.... ..#####..',
  '....#.... ...###... ..#####.. .#######. ######### .#######. ..#####.. ...###... ....#....'].map(px);
const COURT = { // sword, mirror, crown
  11: px('........### .......###. ......###.. .....###... #...###.... ##.###..... .####...... ..###...... .##.##..... ##...#..... #..........'),
  12: px('...#####... ..#.....#.. .#..##...#. .#.##....#. .#.#.....#. ..#.....#.. ...#####... .....#..... ....###.... .....#..... ....###....'),
  13: px('.....#..... ....###.... #....#....# ##..###..## ##.#####.## ########### ##.##.##.## ########### ........... ########### ###########') };
const DROP = px('....#.... ....#.... ...###... ..#####.. .#######. .#######. ###.##### ###..#### .#######. ..#####..');
const SUITS = ['spades', 'hearts', 'clubs', 'diamonds'];
const rank = r => ({ 1: 'A', 11: 'J', 12: 'Q', 13: 'K' }[r] || String(r));
const SPEED = { Easy: 2600, Medium: 1700, Hard: 950 };

let tide = 0; // how far the table has shifted, from -1 to 1
let G = null, opt = { speed: 'Easy', layout: '1-1-6-1-1', length: 'full', shuffle: '', mode: 'bot' };
let net = null; // the online match, or null against the bot
let sel = null, drag = null, hinted = null, msg = '';

// Slots stay on the page for the whole game; only what is inside them changes.
const slotHTML = (t, i) => `<button class="slot" data-t="${t}" data-i="${i}"></button>`;
$('merow').innerHTML = [0, 1, 2, 3, 4].map(i => slotHTML('stock', i)).join('') + slotHTML('spit', 0);
$('botrow').innerHTML = '<div class="slot" data-t="botspit" data-i="0"></div>' + [0, 1, 2, 3, 4].map(i => `<div class="slot" data-t="bot" data-i="${i}"></div>`).join('');
const slot = (t, i) => document.querySelector(`.slot[data-t=${t}][data-i="${i}"]`);

const face = (c, k = 0) => c.up
  ? `<div class="card grp${c.s % 2 ? ' hot' : ''}" style="--k:${k};--dl:-${c.r * .7}s"><div class="f"><b>${rank(c.r)}</b>${COURT[c.r] ? PIPS[c.s]('pip') + COURT[c.r]() : PIPS[c.s]()}</div></div>`
  : `<div class="card back"><div class="f">${DROP()}</div></div>`;
// Matching cards are fanned out so you can see how many will be played.
const fan = (pile, dir) => { const n = Spit.run(pile), g = pile.slice(-n); return g.map((c, j) => face(c, dir > 0 ? j : j - n + 1)).join(''); };
const edge = n => { // the thickness of a pile, drawn as stacked card edges
  const k = Math.min(17, Math.ceil((n - 1) / 2)), out = [];
  for (let i = 1; i <= k; i++) out.push(`0 ${i}px 0 ${i % 2 ? '#8d84a3' : '#fbf6e6'}`);
  return k > 0 ? `<div class="edge" style="box-shadow:${out}"></div>` : '';
};
// Picking time: each shared pile stands up as a tower with one edge per card, both at the same
// scale, with its count on top, so nobody has to count. It grows into the winner's empty side.
const oneRound = () => (net ? net.length : G.length || opt.length) === 'one' && !G.stale;
const picking = () => G.phase === 'pick' && !oneRound();
const jog = [0, 1, -1, 0, 2, -1, 1, 0, -2, 1, 0, -1];
function tower(n, most) {
  const u = Math.max(2, Math.min(7, Math.floor((slot('shared', 0).offsetHeight + 8) / most)));
  return { tall: n * u, html: `<div class="tower" style="--u:${u}px">${Array.from({ length: n }, (_, k) => `<i style="transform:translateX(${jog[k % 12]}px);animation-delay:${k * 14}ms"></i>`).join('')}</div>` };
}
function fill(el, pile, count, label, dir) {
  const c = Spit.top(pile);
  const many = c && dir ? Spit.run(pile) : 1, under = c && pile[pile.length - many - 1];
  const tw = c && el.dataset.t === 'shared' && picking() ? tower(pile.length, Math.max(...G.shared.map(p => p.length))) : null;
  const up = tw && G.winner === 1; // the bot won, so its side is the empty one
  el.style.setProperty('--tall', tw ? tw.tall + 'px' : '0px');
  el.classList.toggle('up', !!up);
  el.style.zIndex = tw ? 6 : '';
  const html = c ? '<div class="stk">' + (tw ? tw.html : edge(pile.length)) + (many > 1 ? (under ? face({ ...under, up: false }) : '') + fan(pile, dir) : face(c)) + (tw ? `<div class="count">${pile.length}</div>` : '') + '</div>' + (count ? `<i class="n" style="font-style:normal">${pile.length}</i>` : '') : '';
  if (el._h !== html) { el.innerHTML = html; el._h = html; el.style.setProperty('--s', dir > 0 ? many - 1 : 0); }
  el.setAttribute('aria-label', `${label}: ${c ? (c.up ? rank(c.r) + ' of ' + SUITS[c.s] + (many > 1 ? ', ' + many + ' matching cards' : '') : 'face down') : 'empty'}`);
}

const foe = bot => net ? 'Opponent' : bot; // what to call the other player
function render() {
  if (!G) return;
  const from = drag && drag.moved ? drag.from : sel;
  const goes = from === null ? [] : Spit.targets(G, 0, from);
  const isGo = (t, i) => goes.some(g => g.t === t && g.i === i);
  for (let i = 0; i < 5; i++) {
    const el = slot('stock', i);
    fill(el, G.stock[0][i], G.stock[0][i].length > 1, 'Your pile ' + (i + 1), 1);
    el.classList.toggle('sel', sel === i);
    el.classList.toggle('go', isGo('stock', i));
    el.classList.toggle('hint', hinted === i);
    el.classList.toggle('lifted', !!(drag && drag.moved && drag.from === i));
    fill(slot('bot', i), G.stock[1][i], G.stock[1][i].length > 1, foe('Bot') + ' pile ' + (i + 1), -1);
  }
  fill(slot('spit', 0), G.spit[0], G.spit[0].length > 0, 'Your spit pile');
  fill(slot('botspit', 0), G.spit[1], G.spit[1].length > 0, foe('Bot') + ' spit pile');
  for (const i of [0, 1]) {
    const el = slot('shared', i); el.hidden = i >= G.shared.length;
    fill(el, G.shared[i] || [], false, 'Shared pile ' + (i + 1));
    el.classList.toggle('go', isGo('shared', i) || (picking() && G.winner === 0));
  }
  $('mt').textContent = Spit.total(G, 0); $('bt').textContent = Spit.total(G, 1);
  $('rd').textContent = G.round; $('sp').textContent = net ? net.code : G.speed || opt.speed;
  $('btl').textContent = net ? 'Opponent' : 'Bot cards'; $('spl').textContent = net ? 'Room' : 'Bot speed';
  $('hint').hidden = !!net;
  const b = $('spitbtn'); b.hidden = !net || G.phase !== 'play';
  if (net) { b.classList.toggle('on', net.called[0]); b.textContent = net.called[0] ? 'Called. Tap to undo' : 'Spit'; }
  Sound.heat(G.phase === 'play' && Math.min(Spit.left(G, 0), Spit.left(G, 1)) <= 4);
  if ($('say')._m !== msg) { $('say')._m = msg; $('say').innerHTML = msg ? '<span></span>' : ''; if (msg) $('say').firstChild.textContent = msg; }
  tide = (Spit.total(G, 1) - Spit.total(G, 0)) / 52;
}

const calm = matchMedia('(prefers-reduced-motion:reduce)');
function fly(a, el, ms = 170, cards = []) { // slide the new top card in from rectangle a
  const c = [...el.querySelectorAll('.card')].pop(), n = cards.length; if (!c || !a || calm.matches) return;
  const b = el.getBoundingClientRect();
  el.style.zIndex = 5;
  const steps = [{ transform: `translate(${a.left - b.left}px,${a.top - b.top}px) rotate(${(a.left - b.left) / 14}deg) scale(1.1)` }, { transform: 'scale(1.1)', offset: .8 }, { transform: 'none' }];
  const time = k => ({ duration: ms, delay: k * 80, fill: 'backwards', easing: 'cubic-bezier(.2,.8,.3,1)' });
  cards.slice(0, -1).forEach((card, k) => { // matching cards slam down one after another
    const g = document.createElement('div');
    g.className = 'fly'; g.innerHTML = face(card); g.style.left = b.left + 'px'; g.style.top = b.top + 'px'; g.style.zIndex = 4 + k;
    document.body.append(g);
    g.animate(steps, time(k)); setTimeout(() => g.remove(), n * 80 + ms);
  });
  c.animate(steps, time(Math.max(0, n - 1))).onfinish = () => el.style.zIndex = '';
}
const NAMES = [, , 'Double!', 'Triple!', 'Quads!'];
function combo(el, n) { // a multi-card play gets a name and a bump
  if (n < 2) return Sound.play('place', 0, .09);
  Sound.play('combo', n, .07);
  const r = rect(el), p = document.createElement('div');
  p.className = 'pop p' + n; p.textContent = NAMES[n]; p.style.left = Math.max(100, r.left + r.width / 2) + 'px'; p.style.top = r.top + 'px';
  document.body.append(p); setTimeout(() => p.remove(), 800);
  const t = $('game'); t.classList.remove('shake', 'quake'); void t.offsetWidth; t.classList.add(n > 2 ? 'quake' : 'shake');
}
const rect = el => el.getBoundingClientRect();
function call(t) { $('call').innerHTML = t ? `<span>${t}</span>` : ''; }

// Game clock. It stops while a menu is open or the tab is hidden, so the bot never plays behind your back.
let now = 0, last = performance.now(), jobs = [];
const paused = () => document.hidden || !!document.querySelector('dialog[open]');
const later = (ms, f) => jobs.push({ at: now + ms, f });
setInterval(() => {
  const t = performance.now(), d = Math.min(100, t - last); last = t;
  if (paused() && !net) return;
  now += d;
  const due = jobs.filter(j => j.at <= now); jobs = jobs.filter(j => j.at > now);
  due.forEach(j => j.f());
}, 30);

// ---- Win and loss record. It is saved in this browser only, so there is no server or account behind it ----
const LOG = 'spit-history', KEEP = 1000;
let beganAt = 0, logged = true;
function readLog() {
  try { const a = JSON.parse(localStorage.getItem(LOG)); return Array.isArray(a) ? a.filter(x => x && typeof x.who === 'string') : []; } catch { return []; }
}
function record() { // call once a whole game is over
  if (logged) return; logged = true;
  const g = { who: net ? 'Online player' : (G.speed || opt.speed) + ' bot', result: G.winner === null ? 'none' : G.winner === 0 ? 'won' : 'lost', secs: Math.round((now - beganAt) / 1000), rounds: G.round, at: Date.now() };
  if (net && net.quit) g.early = net.why;
  try { localStorage.setItem(LOG, JSON.stringify([...readLog(), g].slice(-KEEP))); } catch {}
}
const count = (n, one, many) => n + ' ' + (n === 1 ? one : many || one + 's');
function showLog() {
  const all = readLog(), el = (tag, text, cls) => { const e = document.createElement(tag); if (text !== undefined) e.textContent = text; if (cls) e.className = cls; return e; };
  const tally = a => [a.filter(g => g.result === 'won').length, a.filter(g => g.result === 'lost').length];
  const [w, l] = tally(all);
  $('hsum').textContent = all.length ? `${count(w, 'win')} and ${count(l, 'loss', 'losses')}. Saved in this browser.` : 'No finished games yet. Play one to the end and it shows up here.';
  const order = ['Easy bot', 'Medium bot', 'Hard bot', 'Online player'];
  $('hwho').replaceChildren(...order.filter(o => all.some(g => g.who === o)).map(o => {
    const [a, b] = tally(all.filter(g => g.who === o)), row = el('div'), bar = el('div', undefined, 'rate'), fill = el('i');
    fill.style.width = (a + b ? a / (a + b) * 100 : 0) + '%'; bar.append(fill);
    if (!(a + b)) bar.style.background = '#474163';
    row.append(el('span', o), el('span', `${count(a, 'win')}, ${count(b, 'loss', 'losses')}`), bar);
    return row;
  }));
  $('hlist').replaceChildren(...all.slice(-100).reverse().map(g => {
    const li = el('li'), s = Math.max(0, +g.secs || 0), d = new Date(g.at);
    const why = { left: g.result === 'won' ? ', they left' : ', you left', still: ', ran out of time' }[g.early] || '';
    li.append(el('b', { won: 'Win', lost: 'Loss' }[g.result] || 'Even', { won: 'won', lost: 'lost' }[g.result] || 'none'), el('span', g.who),
      el('span', `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`),
      el('small', `${count(+g.rounds || 1, 'round')}${why}, ${d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })} at ${d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}`));
    return li;
  }));
  $('hclear').hidden = !all.length; $('hclear').textContent = 'Clear history';
}
$('hist').onclick = () => { showLog(); $('dhist').showModal(); $('dhist').scrollTop = 0; };
$('hclose').onclick = () => $('dhist').close();
$('hclear').onclick = e => { // asks once before erasing
  if (e.target.textContent === 'Clear history') return e.target.textContent = 'Erase every game? Tap again to confirm';
  try { localStorage.removeItem(LOG); } catch {}
  showLog();
};

function begin() {
  G = Spit.newGame({ layout: opt.layout, shuffle: opt.shuffle });
  G.speed = opt.speed; G.length = opt.length; // kept with the game, so changing the menu later can't change it
  beganAt = now; logged = false;
  startRound();
}
function startRound() {
  jobs = []; stuck = false; sel = null; drop(); hinted = null;
  msg = G.low === 0 ? 'No spit pile. Clear your cards first and you win the game.'
    : G.low === 1 ? `${foe('The bot')} has no spit pile. Clear your cards first or you lose the game.` : 'Get ready';
  render();
  dealOut();
  const beat = (ms, t) => later(ms, () => { call(t); Sound.play('count', t === '1'); });
  beat(750, '3'); beat(1400, '2'); beat(2050, '1');
  if (!net) later(2700, flip);
}
function dealOut() { // the starting hands fly out from both spit piles
  call('');
  for (let i = 0; i < 5; i++) for (const p of [0, 1]) {
    const el = slot(p ? 'bot' : 'stock', i), from = rect(slot(p ? 'botspit' : 'spit', 0)), b = rect(el), c = [...el.querySelectorAll('.card')].pop();
    if (!c) continue;
    const wait = (i * 2 + p) * 60;
    Sound.play('deal', 0, wait / 1000);
    if (!calm.matches) c.animate([{ transform: `translate(${from.left - b.left}px,${from.top - b.top}px) rotate(-25deg)`, opacity: 0 }, { opacity: 1, offset: .15 }, { transform: 'none' }], { duration: 240, delay: wait, fill: 'backwards', easing: 'cubic-bezier(.2,.8,.3,1)' });
  }
}
function flip() {
  stuck = false;
  const from = [rect(slot('spit', 0)), rect(slot('botspit', 0))];
  const who = Spit.spit(G);
  sel = null;
  if (G.phase !== 'play') { call(''); return settle(); }
  msg = '';
  showSpit(who, from);
  later(botWait(), botTurn);
  settle();
}

function showSpit(who, from) {
  call('Spit!'); later(550, () => call('')); Sound.play('spit');
  render();
  who.forEach(p => fly(from[p], slot('shared', G.shared.length === 1 ? 0 : p), 220));
}

const botWait = () => SPEED[G.speed || opt.speed] * (.7 + Math.random() * .6);
function botTurn() {
  if (G.phase !== 'play') return;
  const m = Spit.findMove(G, 1);
  if (m) {
    const a = rect(slot('bot', m.from)), src = G.stock[1][m.from], cards = src.slice(-Spit.run(src));
    Spit.move(G, 1, m.from, m.to);
    render();
    showFoe(a, m.to, cards);
    settle();
  }
  if (G.phase === 'play' && !stuck) later(botWait(), botTurn);
}

function showFoe(a, to, cards) {
  const el = slot(to.t === 'shared' ? 'shared' : 'bot', to.i);
  if (to.t === 'shared') { fly(a, el, 220, cards); combo(el, cards.length); } else { fly(a, el, 220); Sound.play('stack', 0, .1); }
}

let stuck = false;
// Work out what happens after any change to the table.
function settle() {
  const already = stuck; // the flip is already on its way, so moving cards around must not delay it
  stuck = false;
  if (G.phase === 'play') {
    const me = Spit.findMove(G, 0), bot = Spit.findMove(G, 1);
    if (!me && !bot) {
      stuck = true;
      if (already) return render();
      sel = null; jobs = [];
      msg = G.spit[0].length || G.spit[1].length ? 'Nobody can move. Flipping new cards.' : 'Nobody can move and the spit piles are empty.';
      later(1300, flip);
    } else msg = !me ? 'You have no moves. Waiting for the bot.' : !bot ? 'The bot is stuck. You still have a move.' : '';
  } else {
    jobs = []; sel = null; drop(); call('');
    if (G.phase === 'pick') {
      if (!oneRound()) Sound.play('tower', Math.max(...G.shared.map(p => p.length)));
      if (G.winner === 0) msg = (G.stale ? 'Stalemate. You have fewer cards left. ' : 'You cleared your piles. ') + 'Tap the smaller stack to take it.';
      else {
        msg = G.stale ? 'Stalemate. The bot has fewer cards left, so it picks.' : 'The bot cleared its piles and picks first.';
        later(2000, () => { Spit.pick(G, 1, G.shared[0].length <= G.shared[1].length ? 0 : 1); Sound.play('scoop'); settle(); });
      }
      if (oneRound()) { msg = ''; later(700, showEnd); jobs = jobs.slice(-1); }
    } else { msg = ''; later(500, showEnd); }
  }
  render();
}

function showEnd() {
  const won = G.winner === 0, over = G.phase === 'over' || oneRound();
  Sound.play(won ? 'win' : 'lose');
  if (over) record();
  $('et').textContent = over ? (won ? 'You win' : foe('The bot') + ' wins') : G.stale ? 'Stalemate' : won ? 'Your round' : foe('Bot') + "'s round";
  const cards = n => n === 0 ? 'no cards' : n === 1 ? '1 card' : n + ' cards';
  $('ep').textContent = over
    ? `${won ? 'You' : foe('The bot')} cleared all five piles first in round ${G.round}.`
    : `You picked up ${cards(G.took[0])} and ${net ? 'your opponent' : 'the bot'} picked up ${cards(G.took[1])}. You now have ${G.decks[0].length} and ${net ? 'they have' : 'the bot has'} ${G.decks[1].length}.`;
  $('next').textContent = over ? 'Play again' : 'Next round';
  $('next').disabled = false;
  $('next').onclick = () => { if (net) return ready(); $('dend').close(); if (over) begin(); else { Spit.deal(G); startRound(); } };
  if (!$('dend').open) $('dend').showModal();
}

// ---- The painted table: slow swirls drawn at low resolution, plum for the bot and teal for you ----
{
  const cv = $('paint'), gl = cv.getContext('webgl', { antialias: false });
  if (gl) {
    const sh = (t, src) => { const s = gl.createShader(t); gl.shaderSource(s, src); gl.compileShader(s); return s; };
    const pr = gl.createProgram();
    gl.attachShader(pr, sh(gl.VERTEX_SHADER, 'attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}'));
    gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, `precision highp float;uniform vec2 r;uniform float t,e;
      vec3 mix3(float k,vec3 a,vec3 b,vec3 c){return k<.34?a:k<.72?b:c;}
      void main(){vec2 u=gl_FragCoord.xy/r;vec2 q=(u-.5)*vec2(r.x/r.y,1.)*4.2;
        for(int i=1;i<6;i++){float f=float(i);q.x+=.55*sin(q.y*1.25+t*.22+f*1.9);q.y+=.5*cos(q.x*1.15-t*.17+f*2.3);}
        float v=.5+.5*sin(q.x*1.6+q.y*1.2);float d=u.y-e+.045*sin(q.x*1.7)+.02*sin(q.y*3.);
        vec3 bot=mix3(v,vec3(.35,.09,.26),vec3(.46,.12,.32),vec3(.60,.17,.37));
        vec3 you=mix3(v,vec3(.03,.24,.30),vec3(.05,.33,.38),vec3(.07,.44,.46));
        vec3 c=d>0.?bot:you;if(abs(d)<.012)c=vec3(.98,.62,.28);
        gl_FragColor=vec4(c,1.);}`));
    gl.linkProgram(pr);
    if (gl.getProgramParameter(pr, gl.LINK_STATUS)) {
      gl.useProgram(pr);
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
      gl.enableVertexAttribArray(0); gl.bindAttribLocation(pr, 0, 'a'); gl.linkProgram(pr); gl.useProgram(pr);
      gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
      const U = n => gl.getUniformLocation(pr, n), ur = U('r'), ut = U('t'), ue = U('e');
      let edgeAt = .5, prev = 0;
      const paint = ms => {
        if (ms - prev < 40) return; prev = ms;
        const w = Math.ceil(innerWidth / 4), h = Math.ceil(innerHeight / 4);
        if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; gl.viewport(0, 0, w, h); }
        edgeAt += (.5 + tide * .3 - edgeAt) * .04; // your colour climbs as you get ahead
        gl.uniform2f(ur, w, h); gl.uniform1f(ut, calm.matches ? 3 : ms / 1000); gl.uniform1f(ue, edgeAt);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
      };
      const loop = ms => { paint(ms); requestAnimationFrame(loop); };
      requestAnimationFrame(loop);
    } else cv.remove();
  } else cv.remove();
}

// ---- Your moves ----
function play(from, to, a) {
  a = a || rect(slot('stock', from));
  const src = G.stock[0][from], cards = src.slice(-Spit.run(src));
  if (net ? !netMove(from, to) : !Spit.move(G, 0, from, to)) return no(slot(to.t, to.i));
  sel = null; hinted = null;
  render();
  const el = slot(to.t, to.i);
  if (to.t === 'shared') { fly(a, el, 170, cards); combo(el, cards.length); } else { fly(a, el); Sound.play('stack', 0, .07); }
  if (!net) settle();
  return true;
}
function no(el) { Sound.play('no'); el.classList.remove('no'); void el.offsetWidth; el.classList.add('no'); return false; }
function pickPile(i) {
  if (!picking()) return;
  if (net) { Sound.play('scoop'); return send({ t: 'pick', i }); }
  if (Spit.pick(G, 0, i)) { Sound.play('scoop'); settle(); }
}
function select(i) { sel = G.stock[0][i].length ? i : null; if (sel !== null) Sound.play('pickup'); hinted = null; }
function twice(i) { // second tap on the same card
  const t = Spit.targets(G, 0, i).find(t => t.t === 'shared');
  if (t) play(i, t); else { sel = null; render(); }
}

const at = (x, y) => { const e = document.elementFromPoint(x, y); return e && e.closest('.slot'); };
function down(el, again) {
  const t = el.dataset.t, i = +el.dataset.i;
  if (t === 'shared' && G.phase === 'pick' && G.winner === 0) { pickPile(i); return null; }
  if (G.phase !== 'play') return null;
  if (sel !== null && (t === 'shared' || t === 'stock') && Spit.legal(G, 0, sel, { t, i })) { play(sel, { t, i }); return null; }
  if (t === 'stock') {
    const same = sel === i;
    if (!same) select(i);
    render();
    return sel === i ? { from: i, same } : null;
  }
  if (t === 'shared' && sel !== null) no(el);
  return null;
}
$('game').addEventListener('pointerdown', e => {
  const el = e.target.closest('.slot'); if (!el || !G || e.button) return;
  const d = down(el);
  if (d) { drag = { ...d, id: e.pointerId, x: e.clientX, y: e.clientY, moved: false }; }
});
addEventListener('pointermove', e => {
  if (!drag || e.pointerId !== drag.id) return;
  const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
  if (!drag.moved) {
    if (Math.hypot(dx, dy) < 7) return;
    const src = slot('stock', drag.from), r = rect(src), g = document.createElement('div');
    g.className = 'fly'; g.innerHTML = fan(G.stock[0][drag.from], 1);
    g.style.left = r.left + 'px'; g.style.top = r.top + 'px';
    document.body.append(g);
    drag.el = g; drag.moved = true; render();
  }
  drag.el.style.transform = `translate(${dx}px,${dy}px) rotate(${Math.max(-14, Math.min(14, e.movementX || 0))}deg)`; // the card leans as you swing it
  if (Math.hypot(e.movementX || 0, e.movementY || 0) > 14 && e.timeStamp - (drag.air || 0) > 160) { drag.air = e.timeStamp; Sound.play('swish'); }
});
function drop() { if (drag && drag.el) drag.el.remove(); drag = null; }
addEventListener('pointerup', e => {
  if (!drag || e.pointerId !== drag.id) return;
  const d = drag, a = d.el && rect(d.el), r = d.el && rect(d.el);
  drop();
  if (!d.moved) { if (d.same) twice(d.from); return; }
  sel = null;
  // Use the pointer first, then the middle of the card, so a near miss still lands.
  const spots = [at(e.clientX, e.clientY), at(r.left + r.width / 2, r.top + r.height / 2)].filter(s => s && /shared|stock/.test(s.dataset.t) && !(s.dataset.t === 'stock' && +s.dataset.i === d.from));
  const s = spots.find(s => Spit.legal(G, 0, d.from, { t: s.dataset.t, i: +s.dataset.i }));
  if (s) play(d.from, { t: s.dataset.t, i: +s.dataset.i }, a);
  else { render(); if (spots[0]) no(spots[0]); else no(slot('stock', d.from)); }
});
addEventListener('pointercancel', () => { if (drag) { drop(); sel = null; render(); } });
// Enter and Space on a focused pile arrive as clicks with no pointer.
$('game').addEventListener('click', e => {
  const el = e.target.closest('.slot'); if (!el || !G || e.detail) return;
  const d = down(el); if (d && d.same) twice(d.from);
});
addEventListener('keydown', e => {
  if (!G || paused() || e.repeat || e.ctrlKey || e.metaKey) return;
  if (/^[1-5]$/.test(e.key)) { const d = down(slot('stock', e.key - 1)); if (d && d.same) twice(d.from); }
  else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
    e.preventDefault();
    const i = e.key === 'ArrowLeft' ? 0 : G.shared.length - 1;
    if (G.phase === 'pick' && G.winner === 0) pickPile(i);
    else if (sel !== null) play(sel, { t: 'shared', i });
  } else if (e.key === ' ' && net) { e.preventDefault(); callSpit(); }
  else if (e.key === 'Escape') { sel = null; render(); }
});

$('hint').onclick = () => {
  if (!G || net) return;
  const m = Spit.findMove(G, 0);
  if (!m) return;
  sel = m.from; hinted = m.from; render();
  later(1600, () => { hinted = null; render(); });
};
$('help').onclick = () => $('dhelp').showModal();
$('closehelp').onclick = () => $('dhelp').close();
const form = $('opts'); // use namedItem: form.elements.length is the number of fields, not the Length option
function openMenu() {
  for (const k in opt) form.elements.namedItem(k).value = opt[k];
  $('vfx').value = Sound.vol.fx; $('vmusic').value = Sound.vol.music;
  netError(''); modeUI();
  $('dmenu').showModal();
}
function modeUI() {
  const on = form.elements.namedItem('mode').value === 'online';
  $('speedbox').hidden = on; $('joinbox').hidden = $('orhost').hidden = !on;
  $('start').textContent = on ? 'Make a room' : G ? 'Start new game' : 'Start game';
  $('resume').hidden = !G; $('resume').textContent = net ? 'Back to the match' : 'Back to this game';
}
form.addEventListener('change', e => { if (e.target.name === 'mode') { netError(''); modeUI(); } });
$('vfx').oninput = e => Sound.set('fx', +e.target.value);
$('vfx').onchange = () => Sound.play('place');
$('vmusic').oninput = e => Sound.set('music', +e.target.value);
document.addEventListener('click', e => { if (e.target.closest('.btn,.main,.ghost') && e.target.id !== 'spitbtn') Sound.play('click'); });
$('menu').onclick = openMenu;
$('resume').onclick = () => $('dmenu').close();
$('dmenu').addEventListener('cancel', e => { if (!G) e.preventDefault(); });
$('dend').addEventListener('cancel', e => e.preventDefault());
form.onsubmit = e => {
  e.preventDefault();
  for (const k in opt) opt[k] = form.elements.namedItem(k).value;
  try { localStorage.setItem('spit-options', JSON.stringify(opt)); } catch {}
  if (opt.mode === 'online') return connect({ t: 'create', layout: opt.layout, length: opt.length, shuffle: opt.shuffle });
  hangUp();
  $('dmenu').close(); begin();
};

// ---- Online matches. The server decides everything; this side shows it and guesses ahead so your cards feel instant ----
// Leave this empty when the game server also serves this page. If the page lives somewhere else,
// such as GitHub Pages, put the server's address here, like 'wss://spit-game.onrender.com'.
const SERVER = '';
let ws = null, lastSeen = null;
const send = m => { if (ws && ws.readyState === 1) ws.send(JSON.stringify(m)); };
const netError = t => { $('neterr').textContent = t; $('neterr').hidden = !t; };
const busy = on => { $('start').disabled = $('join').disabled = on; };

function connect(hello, retry = 0) {
  if (ws) { ws.onclose = null; if (hello.t !== 'back') send({ t: 'leave' }); ws.close(); ws = null; }
  if (hello.t !== 'back') { busy(true); netError(''); if (net) { net = null; G = null; jobs = []; } }
  let opened = false, sock;
  const failed = () => {
    ws = null; busy(false);
    if (net && !net.quit) { // dropped mid-match: keep trying to get the seat back
      if (retry > 20) return lost();
      msg = 'Connection lost. Reconnecting.'; render();
      return setTimeout(() => net && connect({ t: 'back', code: net.code, token: net.token }, retry + 1), 1500);
    }
    if ($('dlobby').open && seat && retry < 200) return setTimeout(() => $('dlobby').open && connect({ t: 'back', code: seat.code, token: seat.token }, retry + 1), 1500); // a phone can drop the connection while you text the code
    if (!opened) netError("Can't reach the game server. Online play only works from the link where the server is running.");
    else if ($('dlobby').open) { $('dlobby').close(); openMenu(); netError('The room closed because the connection dropped. Make a new one.'); }
  };
  try { sock = ws = new WebSocket(SERVER || location.origin.replace(/^http/, 'ws')); } catch { return failed(); }
  sock.onopen = () => { opened = true; retry = 0; sock.send(JSON.stringify(hello)); };
  sock.onclose = () => { if (ws === sock) failed(); };
  sock.onmessage = e => { if (ws === sock) hear(JSON.parse(e.data)); };
}
function hangUp() { if (ws) { ws.onclose = null; send({ t: 'leave' }); ws.close(); ws = null; } if (net) { net = null; G = null; } }
addEventListener('pagehide', () => { if (net) { send({ t: 'leave' }); } }); // closing the page ends the match right away
function lost() { hangUp(); jobs = []; msg = ''; $('dend').close(); $('dlobby').close(); if (!$('dmenu').open) openMenu(); netError('The match ended because the connection was lost.'); }

let seat = null;
function hear(m) {
  if (m.t === 'error') { busy(false); ws.onclose = null; ws.close(); ws = null; netError(m.text); }
  else if (m.t === 'gone') lost();
  else if (m.t === 'seat') {
    busy(false); seat = { code: m.code, token: m.token };
    if (m.waiting) { net = null; G = null; jobs = []; $('dmenu').close(); $('bigcode').textContent = m.code; $('copy').textContent = 'Copy invite link'; if (!$('dlobby').open) $('dlobby').showModal(); }
  } else if (m.t === 'state') {
    const fresh = !net;
    const old = net || { pending: [], id: 0 };
    // If the opponent moved, remember where that card was before the table changes.
    const a = m.ev && m.ev.t === 'move' && m.ev.p === 1 ? rect(slot('bot', m.ev.from)) : null;
    const from = [rect(slot('spit', 0)), rect(slot('botspit', 0))], was = G && !fresh ? G.phase : '';
    m.warnAt = m.warn.map(ms => ms ? performance.now() + ms : 0);
    net = { ...seat, ...m, id: old.id, pending: old.pending.filter(p => p.id > m.ack) };
    G = m.G; delete net.G;
    if (fresh) { for (const d of ['dmenu', 'dlobby', 'dend']) $(d).close(); }
    net.pending.forEach(guess);
    if (m.bad !== null) { sel = null; drop(); no($('merow')); }
    netSettle(m.ev, a, from, was, m.bad !== null);
  }
}
function guess(p) { // play your own move right away, before the server answers
  return Spit.move(G, 0, p.from, p.to, true); // only the server ends a round
}
function netMove(from, to) {
  if (net.flipping || net.away) return false;
  const p = { id: net.id + 1, from, to };
  if (!guess(p)) return false;
  net.id++; net.pending.push(p); net.called[0] = false;
  send({ t: 'move', ...p });
  return true;
}
function callSpit() { if (net && G.phase === 'play' && !net.flipping && !net.away) { Sound.play('callspit'); send({ t: 'spit' }); } }
$('spitbtn').onclick = e => { callSpit(); e.currentTarget.blur(); };

const AWAY = 'Your opponent lost connection. The match ends in a few seconds if they stay gone.';
// What to say during play. No help here: spotting your own moves is the game.
function netMsg(rejected) {
  if (net.away) return AWAY;
  const secs = net.warnAt.map(t => t && !net.pending.length ? Math.max(1, Math.ceil((t - performance.now()) / 1000)) : 0);
  if (secs[0]) return `Play a card or press Spit. You lose in ${secs[0]}.`;
  if (rejected) return 'Too slow!';
  if (net.flipping) return '';
  if (net.called[1]) return 'Your opponent called Spit.';
  return secs[1] ? `Your opponent has ${secs[1]} to play or they lose.` : '';
}
setInterval(() => { // keep the countdown moving
  if (!net || !G || G.phase !== 'play' || !net.warnAt.some(Boolean)) return;
  const m = netMsg(); if (m === msg) return;
  msg = m; if (msg.startsWith('Play a card')) Sound.play('count'); render();
}, 100);

function netSettle(ev, a, from, was, rejected) {
  if (ev && ev.t === 'deal' && G.round === 1) { beganAt = now; logged = false; }
  if (ev && ev.t === 'deal') { $('dend').close(); return startRound(); }
  if (G.phase === 'play') {
    msg = netMsg(rejected);
    if (ev && ev.t === 'spit') { sel = null; drop(); jobs = []; showSpit(ev.who, from); }
    else render();
    if (ev && ev.t === 'move' && ev.p === 1) showFoe(a, ev.to, ev.cards);
    if (ev && ev.t === 'call' && ev.p === 1 && ev.on) Sound.play('callspit');
    return;
  }
  if (G.phase === 'ready') { if (net.away) msg = AWAY; else if (msg.startsWith('Your opponent lost')) msg = 'Get ready'; return render(); }
  if (was !== G.phase) { sel = null; drop(); jobs = []; call(''); }
  if (net.quit) { jobs = []; msg = ''; render(); netEnd(); return; }
  if (picking()) {
    msg = (G.stale ? 'Stalemate. ' : '') + (G.winner === 0 ? 'Tap the smaller stack to take it.' : 'Your opponent picks a stack.');
    render();
    if (was !== 'pick') Sound.play('tower', Math.max(...G.shared.map(p => p.length)));
  } else {
    msg = ''; render();
    if (ev && ev.t === 'pick' && ev.p === 1) Sound.play('scoop');
    if (was !== G.phase) later(600, netEnd); else if ($('dend').open) readyUI();
  }
  if (ev && ev.t === 'move' && ev.p === 1) showFoe(a, ev.to, ev.cards);
}
function netEnd() {
  if (!net) return;
  if (net.quit) {
    const w = $('dend').open, still = net.why === 'still';
    if (!net.finished) $('et').textContent = G.winner === null ? 'Match over' : G.winner === 0 ? 'You win' : 'You lose';
    else if (!w) $('et').textContent = 'Match over';
    $('ep').textContent = !still ? 'Your opponent left the match.' : G.winner === null ? 'Nobody played for 15 seconds.'
      : G.winner === 0 ? "Your opponent didn't play for 15 seconds." : "You didn't play for 15 seconds.";
    $('next').textContent = 'Back to menu'; $('next').disabled = false;
    $('next').onclick = () => { $('dend').close(); hangUp(); openMenu(); };
    if (!net.finished) record();
    for (const d of ['dmenu', 'dhelp', 'dhist']) $(d).close();
    if (!w) { Sound.play(G.winner === 0 ? 'win' : 'lose'); $('dend').showModal(); }
    return;
  }
  showEnd(); readyUI();
}
function readyUI() {
  const word = net.done ? 'Rematch' : 'Next round';
  $('next').disabled = net.ready[0]; $('next').textContent = net.ready[0] ? 'Waiting for your opponent' : net.ready[1] ? word + ' (they are ready)' : word;
}
function ready() { send({ t: 'next' }); }

$('join').onclick = () => {
  const code = $('code').value.trim().toUpperCase();
  if (code.length !== 4) return netError('Room codes have four letters.');
  connect({ t: 'join', code });
};
$('code').onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); $('join').click(); } };
$('unlobby').onclick = () => { hangUp(); $('dlobby').close(); openMenu(); };
$('dlobby').addEventListener('cancel', e => { e.preventDefault(); $('unlobby').click(); });
$('copy').onclick = () => {
  const link = location.origin + location.pathname + '#room-' + $('bigcode').textContent;
  navigator.clipboard.writeText(link).then(() => $('copy').textContent = 'Copied', () => $('copy').textContent = link);
};
function fromLink() { // an invite link opens the menu with the code filled in
  const m = /^#room-([A-Za-z]{4})$/.exec(location.hash); if (!m) return;
  form.elements.namedItem('mode').value = 'online'; $('code').value = m[1].toUpperCase(); modeUI();
}
try { Object.assign(opt, JSON.parse(localStorage.getItem('spit-options') || '{}')); } catch {}

// If the page updates while a game is on, carry the game over.
function boot(d) {
  if (d && d.G) {
    G = d.G; beganAt = now - (d.ms || 0); logged = !!d.logged;
    for (const k in opt) if (d.opt && typeof d.opt[k] === 'string') opt[k] = d.opt[k]; // a game from an older version may lack some options
    render();
    if (G.phase === 'ready') startRound();
    else { settle(); if (G.phase === 'play' && !stuck) later(1500, botTurn); }
    openMenu();
  } else openMenu();
  fromLink();
}
const hot = window.claude && window.claude.hot;
if (hot && hot.snapshot) hot.snapshot(() => ({ G: net ? null : G, opt, ms: now - beganAt, logged }));
if (hot && hot.ready) hot.ready(boot); else boot(hot && hot.data);
}
