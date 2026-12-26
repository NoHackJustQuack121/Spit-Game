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
const SUITS = ['spades', 'hearts', 'clubs', 'diamonds'];
const rank = r => ({ 1: 'A', 11: 'J', 12: 'Q', 13: 'K' }[r] || String(r));
// The bots. ms is the average time between plays. A bot that saves puts matching piles together to go for Triples.
const BOTS = { Easy: { ms: 2600 }, Medium: { ms: 1700 }, Hard: { ms: 950, save: true } };
// The ladder, from the bottom up. burst is the chance of a very quick second play, gift is how many power cards it starts with.
const LADDER = [
  { name: 'Drip', table: 'paint', ms: 2900, about: 'Slow and sleepy' },
  { name: 'Sandy', table: 'bay', ms: 2300, about: 'Steady, never in a rush' },
  { name: 'Petal', table: 'blossom', ms: 1950, save: true, about: 'Saves up for Triples' },
  { name: 'Frost', table: 'aurora', ms: 1700, gift: ['freeze', 'freeze'], about: 'Starts with two Freezes' },
  { name: 'Volt', table: 'city', ms: 1650, burst: .4, about: 'Plays in quick bursts' },
  { name: 'Orbit', table: 'moon', ms: 1250, save: true, gift: ['shove', 'shove'], about: 'Throws cards back at you' },
  { name: 'The Furnace', table: 'furnace', ms: 950, save: true, burst: .15, gift: ['freeze', 'wild', 'shove'], about: 'The boss. Starts with three power cards' },
];
const POWER = {
  freeze: { name: 'Freeze', text: "Your opponent can't play for 2.5 seconds.", art: px('....#.... .#..#..#. ..#.#.#.. ...###... ######### ...###... ..#.#.#.. .#..#..#. ....#....')() },
  wild: { name: 'Wild', text: 'Your next card goes on any shared pile.', art: px('....#.... ....#.... ...###... ######### .#######. ..#####.. ..##.##.. .##...##. .#.....#.')() },
  shove: { name: 'Shove', text: 'The top card of your biggest pile lands on theirs.', art: px('....#.... ...###... ..#####.. .#######. #########  ...###... ...###... ...###... ...###...'.replace('  ', ' '))() },
  fresh: { name: 'Fresh', text: 'A new card from your spit pile covers your shared pile.', art: px('..#####.. .##...##. ##.....#. ##....... ##...#### ##....### .##...### ..#####.# .........')() },
};

let G = null, opt = { speed: 'Easy', layout: '1-1-6-1-1', length: 'full', shuffle: '', power: '1', table: '', mode: 'bot' };
let ice = [0, 0]; // when each player thaws out
let tip = '', tipEnd = 0; // a short notice that covers the usual message
let net = null; // the online match, or null against the bot
let sel = null, drag = null, hinted = null, msg = '';

// Slots stay on the page for the whole game; only what is inside them changes.
const slotHTML = (t, i) => `<button class="slot" data-t="${t}" data-i="${i}"></button>`;
$('merow').innerHTML = [0, 1, 2, 3, 4].map(i => slotHTML('stock', i)).join('') + slotHTML('spit', 0);
$('botrow').innerHTML = '<div class="slot" data-t="botspit" data-i="0"></div>' + [0, 1, 2, 3, 4].map(i => `<div class="slot" data-t="bot" data-i="${i}"></div>`).join('');
const slot = (t, i) => document.querySelector(`.slot[data-t=${t}][data-i="${i}"]`);

let backOf = 0; // whose card backs to draw: 0 yours, 1 theirs
const face = (c, k = 0) => c.up
  ? `<div class="card grp${c.s % 2 ? ' hot' : ''}" style="--k:${k};--dl:-${c.r * .7}s"><div class="f"><b>${rank(c.r)}</b>${COURT[c.r] ? PIPS[c.s]('pip') + COURT[c.r]() : PIPS[c.s]()}</div></div>`
  : `<div class="card back"><div class="f">${Table.back(backOf)}</div></div>`;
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
  const c = Spit.top(pile); backOf = +el.dataset.t.startsWith('bot');
  const many = c && dir ? Spit.run(pile) : 1, under = c && pile[pile.length - many - 1];
  const tw = c && el.dataset.t === 'shared' && picking() ? tower(pile.length, Math.max(...G.shared.map(p => p.length))) : null;
  const up = tw && G.winner === 1; // the bot won, so its side is the empty one
  el.style.setProperty('--tall', tw ? tw.tall + 'px' : '0px');
  el.classList.toggle('up', !!up);
  el.style.zIndex = tw ? 6 : '';
  const html = c ? '<div class="stk">' + (tw ? tw.html : edge(pile.length)) + (many > 1 ? (under ? face({ ...under, up: false }) : '') + fan(pile, dir) : face(c)) + (tw ? `<div class="count">${pile.length}</div>` : '') + '</div>' + (count ? `<i class="n" style="font-style:normal">${pile.length}</i>` : '') : '';
  if (el._h !== html) { el.innerHTML = html; el._h = html; const f = Math.min(.25, .5 / Math.max(1, many - 1)); el.style.setProperty('--f', f * 100 + '%'); el.style.setProperty('--s', dir > 0 ? (many - 1) * f * 4 : 0); }
  el.setAttribute('aria-label', `${label}: ${c ? (c.up ? rank(c.r) + ' of ' + SUITS[c.s] + (many > 1 ? ', ' + many + ' matching cards' : '') : 'face down') : 'empty'}`);
}

const foe = bot => net ? 'Opponent' : G && G.rung !== undefined ? G.bot.name : bot;
const them = () => net ? 'your opponent' : G && G.rung !== undefined ? G.bot.name : 'the bot';
const cap = s => s[0].toUpperCase() + s.slice(1);
const clock = () => net ? performance.now() : now;
const frozen = p => ice[p] > clock();
function notice(text, ms = 3200) { tip = text; tipEnd = performance.now() + ms; } // what to call the other player
function render() {
  if (!G) return;
  const from = drag && drag.moved ? drag.from : sel;
  const goes = from === null ? [] : Spit.targets(G, 0, from).filter(to => Curse.allows(G, 0, from, to, clock(), true));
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
  $('rd').textContent = G.round; const rung = G.rung !== undefined;
  $('sp').textContent = net ? net.code : rung ? `${G.rung + 1} of ${LADDER.length}` : G.speed || opt.speed;
  $('btl').textContent = net ? 'Opponent' : rung ? G.bot.name : 'Bot cards'; $('spl').textContent = net ? 'Room' : rung ? 'Ladder' : 'Bot speed';
  renderPowers();
  $('hint').hidden = !!net;
  const b = $('spitbtn'); b.hidden = !net || G.phase !== 'play';
  if (net) { b.classList.toggle('on', net.called[0]); b.textContent = net.called[0] ? 'Called. Tap to undo' : 'Spit'; }
  Sound.heat(G.phase === 'play' && Math.min(Spit.left(G, 0), Spit.left(G, 1)) <= 4);
  const line = tip || msg;
  if ($('say')._m !== line) { $('say')._m = line; $('say').innerHTML = line ? '<span></span>' : ''; if (line) $('say').firstChild.textContent = line; }
  const row = $('botrow').getBoundingClientRect(), bar = $('menu').getBoundingClientRect();
  Table.lean((Spit.total(G, 1) - Spit.total(G, 0)) / 52, 1 - (row.top + bar.bottom) / 2 / innerHeight);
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
// ---- Table curses ----
let fxSig = '';
function fxShow() { // show which piles are cursed right now
  if (!G || !G.fx) return;
  const t = clock(), on = x => x && x.until > t ? x : null;
  const now2 = G.fx.map(f => ({ blind: on(f.blind), block: on(f.block), dark: f.dark > t, heavy: f.cool > t }));
  const sig = G.phase !== 'play' ? '-' : JSON.stringify(now2); if (sig === fxSig) return; fxSig = sig;
  now2.forEach((f, p) => {
    if (G.phase !== 'play') f.blind = f.block = f.dark = f.heavy = null;
    for (let i = 0; i < 5; i++) { const c = slot(p ? 'bot' : 'stock', i).classList; c.toggle('blind', !!f.blind && f.blind.i === i); c.toggle('icy', !!f.block && f.block.t === 'stock' && f.block.i === i); }
    if (!p) for (const i of [0, 1]) slot('shared', i).classList.toggle('burn', !!f.block && f.block.t === 'shared' && f.block.i === i);
    const row = $(p ? 'botrow' : 'merow').classList; row.toggle('dark', !!f.dark); row.toggle('heavy', !!f.heavy);
  });
}
function struck(c) { // a curse just hit player c.p
  Sound.play('curse', c.key);
  if (!c.p) {
    notice(Curse.CURSES[c.key].hit, 2200);
    if (c.key === 'blossom') { const mv = i => i === c.a ? c.b : i === c.b ? c.a : i; if (sel !== null) sel = mv(sel); if (drag) drag.from = mv(drag.from); }
  }
  render(); fxShow();
  const side = c.p ? 'bot' : 'stock';
  if (c.key === 'blossom') { fly(rect(slot(side, c.a)), slot(side, c.b), 380); fly(rect(slot(side, c.b)), slot(side, c.a), 380); }
  if (c.key === 'bay') fly(rect(slot(c.p ? 'botspit' : 'spit', 0)), slot(side, c.i), 420);
}

// ---- Power cards ----
const KEYS = 'QWE';
function chill() { $('merow').classList.toggle('iced', !!G && frozen(0)); $('botrow').classList.toggle('iced', !!G && frozen(1)); }
function renderPowers() {
  const mine = G.power ? G.powers[0] : [], sig = G.power ? mine.join() + '|' : '';
  if ($('powers')._s !== sig) {
    const had = $('powers')._n || 0; $('powers')._s = sig; $('powers')._n = mine.length;
    $('powers').innerHTML = G.power ? [0, 1, 2].map(k => mine[k] ? `<button class="pw has ${mine[k]}${k >= had ? ' new' : ''}" data-k="${k}" title="${POWER[mine[k]].text}">${POWER[mine[k]].art}${POWER[mine[k]].name}</button>` : '<div class="pw"></div>').join('') : '';
  }
  const n = G.power ? G.powers[1].length : 0;
  if ($('foepow').childElementCount !== n) $('foepow').innerHTML = '<i></i>'.repeat(n);
  $('merow').classList.toggle('wildon', !!G.wild[0]);
  chill();
}
function power(k) {
  const type = G && G.powers[0][k];
  if (!type || G.phase !== 'play' || (net && (net.flipping || net.away))) return;
  if (frozen(0) || !Spit.usable(G, 0, type)) { no($('powers')); notice(frozen(0) ? "You're frozen." : type === 'fresh' ? 'Your spit pile is empty.' : 'Your next card is already wild.', 1500); return render(); }
  sel = null; drop();
  if (net) return send({ t: 'power', k, type });
  const did = Spit.usePower(G, 0, k); if (did) { showPower(0, did); settle(); }
}
$('powers').onclick = e => { const b = e.target.closest('.has'); if (b) { power(+b.dataset.k); b.blur(); } };
function showPower(p, did) { // p used a power card
  Sound.play(did.type);
  if (did.type === 'freeze') { ice[1 - p] = clock() + Spit.FREEZE; if (p) { sel = null; drop(); call('Frozen!'); setTimeout(() => { if ($('call').textContent === 'Frozen!') call(''); }, 900); } }
  if (p) notice(cap(them()) + ({ freeze: ' froze you.', wild: ' played Wild. Their next card goes anywhere.', shove: ' shoved a card onto your pile.', fresh: ' played Fresh.' }[did.type]), 2200);
  else if (did.type === 'wild') notice('Wild: play any card on a shared pile.');
  else tip = '';
  render();
  if (did.type === 'shove') fly(rect(slot(p ? 'bot' : 'stock', did.from)), slot(p ? 'stock' : 'bot', did.to), 300);
  if (did.type === 'fresh') fly(rect(slot(p ? 'botspit' : 'spit', 0)), slot('shared', did.to), 240);
}
function earned(p, got) {
  if (!got || !got.length) return;
  Sound.play('earn');
  notice(p ? `${cap(them())} earned ${count(got.length, 'power card')}.` : got.length > 1 ? `You earned ${got.map(x => POWER[x].name).join(' and ')}!` : `${POWER[got[0]].name}! ${POWER[got[0]].text}`, p ? 1800 : 3500);
}
$('plist').innerHTML = Object.values(POWER).map(x => `<li>${x.name}: ${x.text}</li>`).join('');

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
let wasIced = false;
setInterval(() => {
  const t = performance.now(), d = Math.min(100, t - last); last = t;
  if (tip && t > tipEnd) { tip = ''; render(); }
  fxShow();
  if (G && !net && !paused() && G.phase === 'play') Curse.tick(G, now).forEach(struck);
  const iced = !!G && (frozen(0) || frozen(1)); if (iced || wasIced) chill(); wasIced = iced;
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
  const g = { who: net ? 'Online player' : G.rung !== undefined ? 'Ladder' : (G.speed || opt.speed) + ' bot', result: G.winner === null ? 'none' : G.winner === 0 ? 'won' : 'lost', secs: Math.round((now - beganAt) / 1000), rounds: G.round, at: Date.now() };
  if (net && net.quit) g.early = net.why;
  if (G.rung !== undefined) Object.assign(g, { rounds: G.rung + 1, secs: g.secs + run.secs, bot: G.bot.name });
  try { localStorage.setItem(LOG, JSON.stringify([...readLog(), g].slice(-KEEP))); } catch {}
}
const count = (n, one, many) => n + ' ' + (n === 1 ? one : many || one + 's');
function showLog() {
  const all = readLog(), el = (tag, text, cls) => { const e = document.createElement(tag); if (text !== undefined) e.textContent = text; if (cls) e.className = cls; return e; };
  const tally = a => [a.filter(g => g.result === 'won').length, a.filter(g => g.result === 'lost').length];
  const [w, l] = tally(all);
  $('hsum').textContent = all.length ? `${count(w, 'win')} and ${count(l, 'loss', 'losses')}. Saved in this browser.` : 'No finished games yet. Play one to the end and it shows up here.';
  const order = ['Easy bot', 'Medium bot', 'Hard bot', 'Ladder', 'Online player'];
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
      el('small', `${g.bot ? (g.result === 'won' ? 'beat every bot' : 'lost to ' + g.bot) : count(+g.rounds || 1, 'round')}${why}, ${d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })} at ${d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}`));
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
  G = Spit.newGame({ layout: opt.layout, shuffle: opt.shuffle, power: opt.power });
  G.table = Table.draw(opt.speed);
  G.tables = [opt.power ? myTable() : null, null];
  Table.set(G.table, G.tables[0] || G.table);
  G.bot = BOTS[opt.speed]; G.speed = opt.speed; G.length = opt.length; // kept with the game, so changing the menu later can't change it
  beganAt = now; logged = false;
  startRound();
}
// ---- The ladder: one round against each bot. Lose once and the run is over ----
let run = { rung: 0, powers: [], secs: 0, best: 0, own: [] }, aim = 0; // own: tables you have won. aim: the bot picked on the ladder screen
try { const r = JSON.parse(localStorage.getItem('spit-ladder')); if (r && Number.isInteger(r.rung) && LADDER[r.rung]) run = { rung: r.rung, powers: (r.powers || []).filter(x => POWER[x]).slice(0, 3), secs: +r.secs || 0, best: +r.best || 0, own: (r.own || []).filter(Table.has) }; } catch {}
const myTable = () => run.own.includes(opt.table) ? opt.table : null;
const saveRun = () => { try { localStorage.setItem('spit-ladder', JSON.stringify(run)); } catch {} };
const swatch = key => { const t = Table.TABLES[key]; return `<span class="sw" style="background:${t.css.b2};color:${t.css.b4};box-shadow:inset 0 0 0 3px ${t.css.b1}">${t.back}</span>`; };
function openLadder(pick = run.rung) {
  aim = pick;
  $('lsum').textContent = (run.rung ? `You've beaten ${count(run.rung, 'bot')} this run. ` : 'One round against each bot. Lose once and you start over. ') + 'Each win gets you a power card and the bot\'s table. Tap any bot to practice against it.' + (run.best ? ` Best run: ${run.best} of ${LADDER.length}.` : '');
  $('rungs').innerHTML = LADDER.map((b, i) => `<li><button type="button" data-i="${i}" aria-pressed="${i === aim}" class="${i === aim ? 'on' : ''}">${swatch(b.table)}<span>${b.name}<small>${b.about}. ${Curse.rule(b.table, true)}</small></span><span>${i < run.rung ? 'Beaten' : i === run.rung ? 'Next' : ''}</span></button></li>`).reverse().join('');
  $('fight').textContent = (aim === run.rung ? 'Fight ' : 'Practice against ') + LADDER[aim].name;
  if (!$('dladder').open) { $('dladder').showModal(); const on = $('rungs').querySelector('.on'); if (on) on.scrollIntoView({ block: 'center' }); }
}
$('rungs').onclick = e => { const b = e.target.closest('button'); if (b) { Sound.play('pickup'); openLadder(+b.dataset.i); } };
function beginRung() { // practice is a fight with any bot that isn't next. It never changes your run.
  const bot = LADDER[aim], practice = aim !== run.rung;
  G = Spit.newGame({ layout: opt.layout, shuffle: false, power: true });
  Object.assign(G, { bot, rung: aim, practice, table: bot.table, length: 'one', powers: [practice ? [] : run.powers.slice(), (bot.gift || []).slice()] });
  G.tables = [myTable(), bot.table];
  Table.set(bot.table, G.tables[0] || bot.table); beganAt = now; logged = true;
  startRound();
}
// Your table: pick one you have won
function tableUI() {
  const key = myTable(), b = $('pickt');
  b.querySelector('.sw').outerHTML = key ? swatch(key) : '<span class="sw" style="background:#474163">?</span>';
  b.querySelector('small').textContent = key ? `${Table.TABLES[key].name}. ${Curse.rule(key, false)}` : run.own.length ? 'Random, with no curse. Tap to bring one of yours.' : 'Random. Beat bots on the ladder to win tables.';
  b.hidden = !form.elements.namedItem('power').value && form.elements.namedItem('mode').value !== 'ladder';
}
function openTables() {
  const row = (key, name, text, cls) => `<li><button type="button" data-k="${key}" class="${cls}" aria-pressed="${cls === 'on'}">${key ? swatch(key) : '<span class="sw" style="background:#474163">?</span>'}<span>${name}<small>${text}</small></span><span>${cls === 'locked' ? 'Locked' : cls === 'on' ? 'Yours' : ''}</span></button></li>`;
  const mine = myTable();
  $('tlist').innerHTML = row('', 'Random', 'A different table each game, with no curse.', mine ? '' : 'on') + LADDER.map(b => run.own.includes(b.table) ? row(b.table, Table.TABLES[b.table].name, Curse.rule(b.table, false), mine === b.table ? 'on' : '') : row(b.table, Table.TABLES[b.table].name, `Beat ${b.name} on the ladder. ${Curse.rule(b.table, false)}`, 'locked')).join('');
  if (!$('dtable').open) $('dtable').showModal();
}
$('pickt').onclick = openTables;
$('tlist').onclick = e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.classList.contains('locked')) return no(b);
  opt.table = form.elements.namedItem('table').value = b.dataset.k; Sound.play('pickup');
  try { localStorage.setItem('spit-options', JSON.stringify(opt)); } catch {}
  openTables(); tableUI();
};
$('tclose').onclick = () => $('dtable').close();
// For testing: type "unlock" on the table screen to win every table. Remove this before a real launch.
let typed = '';
$('dtable').addEventListener('keydown', e => { typed = (typed + e.key).slice(-6).toLowerCase(); if (typed === 'unlock') { run.own = LADDER.map(b => b.table); saveRun(); Sound.play('unlock'); openTables(); tableUI(); } });
function endRung() { // called once the round is won or lost
  const won = G.winner === 0, boss = G.rung === LADDER.length - 1, bot = G.bot.name;
  if (G.practice) {
    $('et').textContent = won ? `You beat ${bot}` : `${bot} wins`; $('ep').textContent = won ? "That was practice, so it doesn't count for your ladder run." : 'Just practice. Your ladder run is safe.';
    $('next').disabled = false; $('next').textContent = 'Practice again'; const i = G.rung;
    $('next').onclick = () => { $('dend').close(); openLadder(i); };
    return;
  }
  const prizeTable = won && !run.own.includes(G.bot.table) ? G.bot.table : null;
  if (prizeTable) { run.own.push(prizeTable); Sound.play('unlock', 0, .5); }
  run.best = Math.max(run.best, G.rung + (won ? 1 : 0));
  if (!won || boss) { logged = false; record(); }
  $('et').textContent = won ? (boss ? 'You beat the ladder!' : `${bot} is out`) : `${bot} wins`;
  if (won && !boss) {
    const prize = Object.keys(POWER)[Math.floor(Math.random() * 4)], keep = G.powers[0].slice(), room = keep.length < 3;
    if (room) keep.push(prize);
    Object.assign(run, { rung: G.rung + 1, powers: keep, secs: run.secs + Math.round((now - beganAt) / 1000) });
    $('ep').textContent = (room ? `You earned ${POWER[prize].name}. ` : 'You already hold three power cards, so no new one this time. ') + `Next up is ${LADDER[run.rung].name}, bot ${run.rung + 1} of ${LADDER.length}.`;
  } else {
    $('ep').textContent = won ? `All ${LADDER.length} bots, not one loss.` : `Your run ends at bot ${G.rung + 1} of ${LADDER.length}. Best run: ${run.best} beaten.`;
    Object.assign(run, { rung: 0, powers: [], secs: 0 });
  }
  if (prizeTable) $('ep').textContent = `You won the ${Table.TABLES[prizeTable].name} table! ` + $('ep').textContent;
  saveRun();
  $('next').disabled = false; $('next').textContent = won && !boss ? 'Keep climbing' : 'Back to the ladder';
  $('next').onclick = () => { $('dend').close(); openLadder(); };
}
$('fight').onclick = () => { hangUp(); for (const d of ['dladder', 'dmenu']) $(d).close(); beginRung(); };
$('lback').onclick = () => { $('dladder').close(); if (!$('dmenu').open) openMenu(); };
$('dladder').addEventListener('cancel', e => { e.preventDefault(); $('lback').click(); });

function startRound() {
  ice = [0, 0]; tip = '';
  jobs = []; stuck = false; sel = null; drop(); hinted = null;
  msg = G.low === 0 ? 'No spit pile. Clear your cards first and you win the game.'
    : G.low === 1 ? `${foe('The bot')} has no spit pile. Clear your cards first or you lose the game.` : G.tables && G.tables[1] ? `${G.rung !== undefined ? G.bot.name : Table.name}: ${Curse.rule(G.tables[1], true)}` : Table.name + '. Get ready.';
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
  if (G.phase === 'ready') Curse.start(G, now);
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

const botWait = () => Math.random() < (G.bot.burst || 0) ? 260 : G.bot.ms * (.7 + Math.random() * .6);
function botTurn() {
  if (G.phase !== 'play') return;
  if (frozen(1)) return later(ice[1] - now + G.bot.ms * .4, botTurn);
  if (G.powers[1].length && Math.random() < .28) { // bots sit on their power cards for a bit
    const k = G.powers[1].findIndex(x => Spit.usable(G, 1, x) && !(x === 'freeze' && frozen(0)));
    if (k >= 0) { showPower(1, Spit.usePower(G, 1, k)); settle(); if (G.phase === 'play' && !stuck) later(botWait(), botTurn); return; }
  }
  // The bot plays by the same curses you do. It can't use cards it couldn't see.
  const can = x => x && Curse.allows(G, 1, x.from, x.to, now) && !Curse.hidden(G, 1, x.from, now), next = Spit.findMove(G, 1);
  let m = [G.bot.save && Spit.findPair(G, 1), next].find(can);
  if (!m && next) { // the best move is cursed, so look for another
    for (let i = 0; i < 5 && !m; i++) m = Spit.targets(G, 1, i).filter(to => to.t === 'shared').map(to => ({ from: i, to })).find(can);
    if (!m) return later(300, botTurn);
  }
  if (m) {
    const a = rect(slot('bot', m.from)), src = G.stock[1][m.from], cards = src.slice(-Spit.run(src));
    Spit.move(G, 1, m.from, m.to); Curse.played(G, 1, m.to, now);
    render();
    showFoe(a, m.to, cards);
    earned(1, G.got);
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
    } else msg = !me ? `You have no moves. Waiting for ${them()}.` : !bot ? `${cap(them())} is stuck. You still have a move.` : '';
  } else {
    jobs = []; sel = null; drop(); call('');
    if (G.phase === 'pick') {
      if (!oneRound()) Sound.play('tower', Math.max(...G.shared.map(p => p.length)));
      if (G.winner === 0) msg = (G.stale ? 'Stalemate. You have fewer cards left. ' : 'You cleared your piles. ') + 'Tap the smaller stack to take it.';
      else {
        msg = G.stale ? `Stalemate. ${cap(them())} has fewer cards left and picks.` : `${cap(them())} cleared their piles and picks first.`;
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
  if (over && G.rung !== undefined) { endRung(); if (!$('dend').open) $('dend').showModal(); return; }
  if (over) record();
  $('et').textContent = over ? (won ? 'You win' : foe('The bot') + ' wins') : G.stale ? 'Stalemate' : won ? 'Your round' : foe('Bot') + "'s round";
  const cards = n => n === 0 ? 'no cards' : n === 1 ? '1 card' : n + ' cards';
  $('ep').textContent = over
    ? `${won ? 'You' : foe('The bot')} cleared all five piles first in round ${G.round}.`
    : `You picked up ${cards(G.took[0])} and ${them()} picked up ${cards(G.took[1])}. You now have ${G.decks[0].length} and ${net ? 'they have' : them() + ' has'} ${G.decks[1].length}.`;
  $('next').textContent = over ? 'Play again' : 'Next round';
  $('next').disabled = false;
  $('next').onclick = () => { if (net) return ready(); $('dend').close(); if (over) begin(); else { Spit.deal(G); startRound(); } };
  if (!$('dend').open) $('dend').showModal();
}

// ---- Your moves ----
function play(from, to, a) {
  a = a || rect(slot('stock', from));
  const src = G.stock[0][from], cards = src.slice(-Spit.run(src));
  if (frozen(0) || !Curse.allows(G, 0, from, to, clock()) || (net ? !netMove(from, to) : !Spit.move(G, 0, from, to))) return no(slot(to.t, to.i));
  Curse.played(G, 0, to, clock());
  if (!net) earned(0, G.got); else if (G.power && to.t === 'shared' && tip.startsWith('Wild')) tip = '';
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
  } else if (KEYS.includes(e.key.toUpperCase())) power(KEYS.indexOf(e.key.toUpperCase()));
  else if (e.key === ' ' && net) { e.preventDefault(); callSpit(); }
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
Table.changed = () => render();
function openMenu() {
  for (const k in opt) form.elements.namedItem(k).value = opt[k];
  tableUI(); $('vfx').value = Sound.vol.fx; $('vmusic').value = Sound.vol.music;
  netError(''); modeUI();
  $('dmenu').showModal();
}
function modeUI() {
  const on = form.elements.namedItem('mode').value === 'online';
  const lad = form.elements.namedItem('mode').value === 'ladder';
  $('speedbox').hidden = on || lad; $('powbox').hidden = $('lenbox').hidden = $('shufbox').hidden = lad; $('ladinfo').hidden = !lad;
  tableUI();
  $('ladinfo').textContent = `Beat ${LADDER.length} bots in a row. The last one is the boss.` + (run.best ? ` Best run: ${run.best}.` : '');
  $('joinbox').hidden = $('orhost').hidden = !on;
  $('start').textContent = on ? 'Make a room' : lad ? (run.rung ? 'Continue the ladder' : 'Climb the ladder') : G ? 'Start new game' : 'Start game';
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
  if (opt.mode === 'ladder') { $('dmenu').close(); return openLadder(); }
  if (opt.mode === 'online') return connect({ power: opt.power, table: myTable(), t: 'create', layout: opt.layout, length: opt.length, shuffle: opt.shuffle });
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
    ice = m.ice.map(ms => ms ? performance.now() + ms : 0);
    m.warnAt = m.warn.map(ms => ms ? performance.now() + ms : 0);
    net = { ...seat, ...m, id: old.id, pending: old.pending.filter(p => p.id > m.ack) };
    G = m.G; delete net.G;
    if (fresh) { for (const d of ['dmenu', 'dlobby', 'dend']) $(d).close(); }
    G.fx = G.fx.map(f => Curse.shift(f, performance.now()));
    const base = Table.POOL[net.table % Table.POOL.length]; // the table for anyone who didn't bring one
    Table.set(G.tables[1] || base, G.tables[0] || base);
    net.pending.forEach(guess);
    if (m.bad !== null) { sel = null; drop(); no($('merow')); }
    netSettle(m.ev, a, from, was, m.bad !== null);
  }
}
function guess(p) { // play your own move right away, before the server answers
  const c = Spit.top(G.stock[0][p.from]); if (!c || c.r !== p.r || c.s !== p.s) return false; // a curse moved it
  return Spit.move(G, 0, p.from, p.to, true); // only the server ends a round
}
function netMove(from, to) {
  if (net.flipping || net.away) return false;
  const { r, s } = Spit.top(G.stock[0][from]), p = { id: net.id + 1, from, to, r, s };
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
  if (frozen(0)) return "You're frozen.";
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
    if (ev && ev.t === 'power') showPower(ev.p, ev.did);
    if (ev && ev.t === 'curse') struck(ev);
    if (ev && ev.t === 'move') earned(ev.p, ev.got);
    if (ev && ev.t === 'call' && ev.p === 1 && ev.on) Sound.play('callspit');
    return;
  }
  if (G.phase === 'ready') { if (net.away) msg = AWAY; else if (msg.startsWith('Your opponent lost')) msg = Table.name + '. Get ready.'; return render(); }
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
  if (ev && ev.t === 'power') showPower(ev.p, ev.did);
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
    for (const d of ['dmenu', 'dhelp', 'dhist', 'dladder', 'dtable']) $(d).close();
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
  connect({ t: 'join', code, table: myTable() });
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
    G = d.G; G.powers ||= [[], []]; G.wild ||= [false, false]; G.bot ||= BOTS[G.speed] || BOTS.Easy; // a game from an older version may lack these
    G.fx = null; Curse.start(G, 0); if (Table.has(G.table)) Table.set(G.table, G.tables && G.tables[0] || G.table); beganAt = now - (d.ms || 0); logged = !!d.logged;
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
