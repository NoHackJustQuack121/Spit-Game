// All the game's sound, made in code with Web Audio. There are no audio files and nothing to license.
// Sound.play('place') plays an effect. The list of effects is in makeKit.
const makeKit = ctx => {
  const master = ctx.createDynamicsCompressor();
  master.threshold.value = -14; master.ratio.value = 5; master.attack.value = .003; master.release.value = .18;
  master.connect(ctx.destination);
  const fx = ctx.createGain(), mus = ctx.createGain();
  fx.connect(master); mus.connect(master);

  const hiss = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate), h = hiss.getChannelData(0);
  for (let i = 0; i < h.length; i++) h[i] = Math.random() * 2 - 1;
  const hz = m => 440 * 2 ** ((m - 69) / 12);

  function env(t, dur, vol, attack = .002) {
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol, t + attack);
    g.gain.exponentialRampToValueAtTime(.0001, t + Math.max(dur, attack + .01));
    return g;
  }
  function tone(t, f, dur, vol, o = {}) {
    const s = ctx.createOscillator(), g = env(t, dur, vol, o.attack);
    s.type = o.type || 'sine'; s.frequency.setValueAtTime(f, t);
    if (o.to) s.frequency.exponentialRampToValueAtTime(o.to, t + dur);
    if (o.detune) s.detune.value = o.detune;
    let n = s;
    if (o.cut) { const q = ctx.createBiquadFilter(); q.type = 'lowpass'; q.frequency.value = o.cut; q.Q.value = o.q || .7; n.connect(q); n = q; }
    n.connect(g); g.connect(o.out || fx);
    s.start(t); s.stop(t + dur + .05);
  }
  function noise(t, dur, vol, f, o = {}) {
    const s = ctx.createBufferSource(), q = ctx.createBiquadFilter(), g = env(t, dur, vol, o.attack);
    s.buffer = hiss; s.loop = true;
    q.type = o.type || 'bandpass'; q.Q.value = o.q || 1; q.frequency.setValueAtTime(f, t);
    if (o.to) q.frequency.exponentialRampToValueAtTime(o.to, t + dur);
    s.connect(q); q.connect(g); g.connect(o.out || fx);
    s.start(t, Math.random() * .5); s.stop(t + dur + .05);
  }
  const vary = (x, by = .08) => x * (1 + (Math.random() * 2 - 1) * by);
  const snap = (t, v = 1, up = 1) => { // a card hitting the table
    noise(t, .045, .5 * v, vary(2600) * up, { q: .8 });
    noise(t, .02, .35 * v, 6500, { type: 'highpass' });
    tone(t, vary(190) * up, .08, .55 * v, { to: 80 });
  };

  const kit = {
    pickup: t => { noise(t, .05, .5, 2200, { to: 5200, q: 1.2 }); tone(t, vary(520), .05, .2, { type: 'triangle', to: 760 }); },
    swish: t => noise(t, .13, .4, vary(900), { to: 2400, q: 1.4, attack: .04 }),
    place: t => snap(t),
    stack: t => { snap(t, .7, 1.15); tone(t + .02, hz(74), .12, .13, { type: 'triangle' }); },
    // Doubles, triples and quads: one slam per card, each a step higher, then a chord that grows.
    combo: (t, n) => {
      const notes = [62, 69, 74, 81];
      for (let k = 0; k < n; k++) {
        snap(t + k * .08, 1 + k * .12, 1 + k * .12);
        tone(t + k * .08, hz(notes[k]), .22, .22, { type: 'square', cut: 2600 });
      }
      const e = t + n * .08;
      [62, 66, 69, 73].slice(0, n).forEach((m, i) => tone(e, hz(m + 12), .35 + n * .12, .13, { type: 'triangle', detune: i * 4, attack: .008 }));
      if (n > 2) tone(e, 110, .4, .5, { to: 38 });
      if (n > 3) { noise(e, .7, .22, 5000, { type: 'highpass' }); [86, 90, 93, 98].forEach((m, i) => tone(e + .06 * i, hz(m), .25, .1, { type: 'square', cut: 5000 })); }
    },
    deal: t => { noise(t, .06, .3, vary(3000, .15), { to: 1500, q: 1 }); tone(t, vary(240, .12), .04, .2, { to: 140 }); },
    count: (t, last) => { tone(t, hz(last ? 74 : 69), .13, .24, { type: 'square', cut: 1800 }); tone(t, hz(last ? 62 : 57), .13, .2, { type: 'triangle' }); },
    // "Ptoo": a short burst of air, then the cards hit.
    spit: t => {
      noise(t, .03, .5, 900, { q: 3 });
      noise(t + .025, .16, .55, 3800, { to: 700, q: 1.6 });
      tone(t + .02, 420, .14, .3, { type: 'sawtooth', to: 130, cut: 1500 });
      snap(t + .16, .9, .9); tone(t + .16, 120, .35, .45, { to: 40 });
      [50, 57, 62].forEach(m => tone(t + .16, hz(m), .3, .12, { type: 'sawtooth', cut: 1600 }));
    },
    callspit: t => { tone(t, hz(62), .09, .2, { type: 'square', cut: 2000 }); tone(t + .08, hz(67), .14, .2, { type: 'square', cut: 2000 }); },
    no: t => { tone(t, 150, .12, .28, { type: 'square', to: 105, cut: 900 }); },
    tower: (t, n) => { for (let k = 0; k < n; k++) tone(t + k * .014, 260 + k * 26, .03, .18, { type: 'square', cut: 2600 }); },
    scoop: t => { for (let k = 0; k < 9; k++) noise(t + k * .028, .04, .26, 1700 + k * 260, { q: 1.2 }); snap(t + .28, .9); },
    win: t => [62, 66, 69, 74, 78, 81].forEach((m, i) => { tone(t + i * .085, hz(m), .32, .2, { type: 'square', cut: 2800 }); tone(t + i * .085, hz(m - 12), .32, .18, { type: 'triangle' }); }),
    lose: t => [65, 64, 60, 57].forEach((m, i) => tone(t + i * .16, hz(m), .34, .2, { type: 'triangle', to: hz(m) * .97 })),
    curse: (t, key) => {
      tone(t, 98, .45, .3, { type: 'sawtooth', to: 65, cut: 900 }); tone(t, 104, .45, .2, { type: 'sawtooth', to: 69, cut: 900 });
      if (key === 'paint') { noise(t, .18, .5, 700, { to: 260, q: 1.4 }); snap(t + .05, .8, .6); }
      if (key === 'bay') noise(t, .6, .4, 500, { to: 1800, q: .8, attack: .25 });
      if (key === 'blossom') [86, 81, 84, 79].forEach((m, i) => tone(t + i * .06, hz(m), .2, .12, { type: 'triangle' }));
      if (key === 'aurora') [95, 91, 86].forEach((m, i) => tone(t + i * .05, hz(m), .35, .12, { type: 'triangle' }));
      if (key === 'city') { noise(t, .06, .4, 5000, { type: 'highpass' }); tone(t + .05, 900, .3, .15, { type: 'square', to: 60, cut: 3000 }); }
      if (key === 'furnace') noise(t, .7, .5, 380, { to: 1300, q: .7, attack: .12 });
    },
    unlock: t => [57, 62, 66, 69, 74, 78, 81, 86].forEach((m, i) => { tone(t + i * .07, hz(m), .5, .17, { type: 'square', cut: 3200 }); tone(t + i * .07, hz(m - 12), .5, .12, { type: 'triangle' }); }),
    earn: t => [74, 78, 81, 86].forEach((m, i) => { tone(t + .3 + i * .06, hz(m), .22, .17, { type: 'square', cut: 4200 }); tone(t + .3 + i * .06, hz(m + 12), .3, .07, { type: 'triangle' }); }),
    freeze: t => { noise(t, .5, .3, 7000, { to: 2500, q: 2 }); [98, 95, 91, 86, 83].forEach((m, i) => tone(t + i * .05, hz(m), .4, .1, { type: 'triangle', detune: i * 9 })); tone(t, 90, .3, .4, { to: 45 }); },
    wild: t => [62, 65, 69, 72, 76, 79, 83].forEach((m, i) => tone(t + i * .035, hz(m), .2, .15, { type: 'sawtooth', cut: 2600 })),
    shove: t => { noise(t, .2, .45, 500, { to: 2600, q: 1.1, attack: .08 }); snap(t + .2, 1.2, .8); tone(t + .2, 140, .22, .45, { to: 50 }); },
    fresh: t => { kit.deal(t); snap(t + .17, 1); tone(t + .17, hz(74), .16, .14, { type: 'triangle' }); },
    click: t => { tone(t, 680, .04, .14, { type: 'square', to: 480, cut: 2400 }); },
  };

  // ---- Music: an original eight-bar loop, slow and woozy, that adds parts as a round gets close ----
  const wob = ctx.createOscillator(), wobAmt = ctx.createGain(); // tape wobble on the chords
  wob.frequency.value = .55; wobAmt.gain.value = 9; wob.connect(wobAmt); wob.start();
  const pad = ctx.createBiquadFilter(); pad.type = 'lowpass'; pad.frequency.value = 850; pad.Q.value = 1.5; pad.connect(mus);
  const echo = ctx.createDelay(1), back = ctx.createGain(); echo.delayTime.value = .52; back.gain.value = .36;
  echo.connect(back); back.connect(echo); echo.connect(mus);
  // Each table sets a mood: speed, key, lead sound and melody.
  let mood = { bpm: 86, shift: 0, lead: 'square', tune: 0 }, STEP = 60 / 86 / 4;
  function setMood(x) { mood = x; STEP = 60 / x.bpm / 4; echo.delayTime.value = STEP * 3; }
  const CHORDS = [[38, 53, 57, 60, 64], [38, 53, 57, 60, 64], [43, 53, 58, 62, 69], [45, 55, 58, 61, 64], [38, 53, 57, 60, 64], [34, 53, 57, 62, 65], [40, 55, 58, 62, 64], [45, 55, 58, 61, 67]];
  const TUNES = [[{ 0: 69, 3: 72, 6: 76, 11: 74 }, { 2: 69, 8: 65, 10: 67 }, { 0: 70, 5: 74, 8: 77, 14: 76 }, { 4: 73, 7: 70, 12: 69 }, { 0: 69, 3: 72, 6: 77, 10: 76, 13: 72 }, { 4: 74, 11: 69 }, { 0: 67, 3: 70, 6: 74, 12: 70 }, { 2: 73, 6: 69, 10: 64 }],
    [{ 0: 76, 8: 72 }, { 0: 69, 12: 72 }, { 0: 74, 8: 70 }, { 0: 73, 6: 76, 12: 69 }, { 0: 77, 8: 76 }, { 0: 74, 10: 77 }, { 0: 70, 8: 74 }, { 0: 73, 8: 69 }],
    [{ 0: 69, 2: 69, 6: 72, 10: 69, 14: 67 }, { 4: 65, 6: 67, 10: 69 }, { 0: 70, 2: 70, 6: 74, 10: 70, 14: 69 }, { 4: 67, 8: 70, 12: 73 }, { 0: 76, 2: 74, 6: 72, 10: 69 }, { 2: 65, 6: 69, 10: 74 }, { 0: 74, 4: 70, 8: 67, 12: 70 }, { 0: 73, 4: 76, 8: 79, 12: 76 }],
    [{ 0: 69, 4: 72, 6: 74, 8: 77 }, { 0: 74, 6: 72, 10: 69 }, { 0: 67, 4: 70, 6: 74, 8: 77, 14: 74 }, { 0: 76, 8: 73 }, { 0: 77, 3: 76, 6: 74, 9: 72, 12: 69 }, { 0: 65, 6: 69, 10: 72 }, { 2: 70, 6: 74, 10: 76 }, { 0: 73, 6: 70, 12: 69 }],
    [{ 0: 62, 3: 62, 6: 65, 8: 62, 11: 68, 14: 67 }, { 0: 62, 3: 62, 6: 60, 10: 61 }, { 0: 67, 3: 67, 6: 70, 8: 67, 11: 73, 14: 72 }, { 0: 69, 4: 70, 8: 73, 12: 76 }, { 0: 74, 3: 74, 6: 77, 8: 74, 11: 68, 14: 67 }, { 0: 65, 6: 62, 10: 61 }, { 0: 64, 3: 67, 6: 70, 9: 74 }, { 0: 73, 2: 70, 4: 69, 6: 67, 8: 64, 10: 61 }]];
  function step(n, t, heat = 0) {
    const hz = m => 440 * 2 ** ((m + mood.shift - 69) / 12), TUNE = TUNES[mood.tune];
    if (mood.hard) heat = 1;
    const s = n % 16, bar = Math.floor(n / 16) % 8, pass = Math.floor(n / 128) % 4, c = CHORDS[bar];
    if (s % 2) t += STEP * .22; // swing
    if (s === 0) c.slice(1).forEach((m, i) => [-7, 7].forEach(d => {
      const o = ctx.createOscillator(), g = ctx.createGain(), len = STEP * 16;
      o.type = 'sawtooth'; o.frequency.value = hz(m); o.detune.value = d; wobAmt.connect(o.detune);
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.05, t + .25); g.gain.setValueAtTime(.05, t + len - .3); g.gain.linearRampToValueAtTime(0, t + len + .15);
      o.connect(g); g.connect(pad); o.start(t); o.stop(t + len + .2);
    }));
    const bass = { 0: 0, 6: 0, 10: 12, 13: 7 }[s];
    if (bass !== undefined) tone(t, hz(c[0] + bass), STEP * 2.6, .34, { type: 'triangle', cut: 520, out: mus, attack: .008 });
    if (mood.hard ? s % 4 === 0 || s === 14 : s === 0 || s === 7 || s === 10) tone(t, 115, .16, .5, { to: 42, out: mus });
    if (s === 4 || s === 12) { noise(t, .11, .13, 1900, { q: .7, out: mus }); tone(t, 200, .07, .12, { to: 130, out: mus }); }
    if (s % 4 === 2 || (heat && s % 2 === 0)) noise(t, .035, .06, 8000, { type: 'highpass', out: mus });
    const note = TUNE[bar][s];
    if (note && pass !== 0) [mus, echo].forEach((out, i) => tone(t, hz(note + (pass === 3 ? 12 : 0)), .3, i ? .05 : .085, { type: mood.lead, cut: mood.lead === 'triangle' ? 3200 : 1700, out }));
    if (heat && s % 2 === 0) tone(t, hz(c[1 + (s / 2) % 4] + 12), .09, .06, { type: 'square', cut: 2200, out: mus });
  }
  return { kit, step, setMood, get STEP() { return STEP; }, fx, mus };
};

const Sound = (() => {
  let ctx = null, K = null, timer = 0, n = 0, at = 0, heat = 0, mood = null;
  const vol = { fx: 80, music: 45 };
  try { Object.assign(vol, JSON.parse(localStorage.getItem('spit-volume') || '{}')); } catch {}
  const level = () => { if (K) { K.fx.gain.value = (vol.fx / 100) ** 1.6; K.mus.gain.value = (vol.music / 100) ** 1.6; } };
  function wake() { // browsers only allow sound after a click or key press
    if (!ctx) {
      const A = window.AudioContext || window.webkitAudioContext; if (!A) return;
      ctx = new A(); K = makeKit(ctx); level(); if (mood) K.setMood(mood);
      at = ctx.currentTime + .1;
      timer = setInterval(() => {
        if (ctx.state !== 'running') return;
        if (at < ctx.currentTime) at = ctx.currentTime + .05;
        while (at < ctx.currentTime + .3) { if (vol.music > 0) K.step(n, at, heat); n++; at += K.STEP; }
      }, 60);
    }
    if (ctx.state !== 'running' && !document.hidden) ctx.resume().catch(() => {});
  }
  for (const e of ['pointerdown', 'keydown', 'pointerup']) addEventListener(e, wake, true);
  document.addEventListener('visibilitychange', () => { if (ctx) document.hidden ? ctx.suspend() : ctx.resume().catch(() => {}); });
  return {
    vol,
    play(name, arg, delay = 0) { if (ctx && ctx.state === 'running' && vol.fx > 0) K.kit[name](ctx.currentTime + delay, arg); },
    set(k, v) { vol[k] = v; level(); try { localStorage.setItem('spit-volume', JSON.stringify(vol)); } catch {} },
    mood(x) { mood = x; n = 0; if (K) K.setMood(x); }, // a new table starts the music from the top
    heat(on) { heat = on ? 1 : 0; },
  };
})();
