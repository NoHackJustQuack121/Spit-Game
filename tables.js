// The tables you play on. Each one is a small pixel scene drawn by the graphics card, with its own card backs and music mood.
// Every scene has two sides, split at height e: the opponent's above and yours below. Your side grows as you get ahead.
// To add a table, copy an entry in TABLES and change it. It joins the random draw unless it has only: 'Hard'.
const Table = (() => {
  const HEAD = `precision highp float;uniform vec2 r;uniform float t,e,m,cover;
  float h(vec2 p){p=fract(p*vec2(.1031,.1030));p+=dot(p,p.yx+33.33);return fract((p.x+p.y)*p.x);}
  float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
  vec3 c3(float r,float g,float b){return vec3(r,g,b)/255.;}
  // small things that fall (or rise, with a negative speed): 1 where there is one
  float drift(vec2 q,float size,float speed,float sway,float amount){
    q.y+=t*speed;q.x+=sin(t*.7+floor(q.y/size)*2.1)*sway;vec2 c=floor(q/size),f=q-c*size;
    if(h(c+7.)>amount)return 0.;vec2 o=vec2(h(c+1.),h(c+2.))*(size-4.)+2.;return abs(f.x-o.x)+abs(f.y-o.y)<1.6?1.:0.;}
  `;
  const TAIL = `void main(){vec2 u=gl_FragCoord.xy/r,p=vec2((u.x-.5)*r.x/r.y,u.y),g=floor(gl_FragCoord.xy);
    vec3 c=scene(u,p,g);if(h(floor(g/3.))<cover)c=vec3(.05,.04,.09);gl_FragColor=vec4(c,1.);}`;

  const px = art => { // card back emblem from rows of # and .
    const rows = art.split(' ');
    return `<svg viewBox="0 0 ${rows[0].length} ${rows.length}"><path d="${rows.map((l, y) => [...l].map((c, x) => c === '#' ? `M${x} ${y}h1v1h-1z` : '').join('')).join('')}"/></svg>`;
  };

  const TABLES = {
    paint: {
      name: 'Wet paint', music: { bpm: 86, shift: 0, lead: 'square', tune: 0 },
      css: { plum: '#7d1f55', teal: '#0f5f68', foe: '#ff86bd', mine: '#5fe3dc', b1: '#ef7f3b', b2: '#c9502a', b3: '#b0401f', b4: '#ffd9a0' },
      back: px('....#.... ....#.... ...###... ..#####.. .#######. .#######. ###.##### ###..#### .#######. ..#####..'),
      scene: `vec3 k3(float k,vec3 a,vec3 b,vec3 c){return k<.34?a:k<.72?b:c;}
      vec3 scene(vec2 u,vec2 p,vec2 g){vec2 q=(u-.5)*vec2(r.x/r.y,1.)*4.2;
        for(int i=1;i<6;i++){float f=float(i);q.x+=.55*sin(q.y*1.25+t*.22+f*1.9);q.y+=.5*cos(q.x*1.15-t*.17+f*2.3);}
        float v=.5+.5*sin(q.x*1.6+q.y*1.2),d=u.y-e+.045*sin(q.x*1.7)+.02*sin(q.y*3.);
        if(abs(d)<.012)return vec3(.98,.62,.28);
        return d>0.?k3(v,vec3(.35,.09,.26),vec3(.46,.12,.32),vec3(.60,.17,.37)):k3(v,vec3(.03,.24,.30),vec3(.05,.33,.38),vec3(.07,.44,.46));}`,
    },
    bay: {
      name: 'Sunset bay', music: { bpm: 80, shift: 3, lead: 'triangle', tune: 1 },
      css: { plum: '#a8385c', teal: '#17406f', foe: '#ffab7a', mine: '#7fd0ff', b1: '#f4c25a', b2: '#1f5c8f', b3: '#184a78', b4: '#ffd98a' },
      back: px('....#.... .#..#..#. ..#...#.. ...###... ##.###.## ...###... ..#...#.. .#..#..#. ....#....'),
      scene: `vec3 scene(vec2 u,vec2 p,vec2 g){float y=u.y-e;
        if(y>0.){float k=y/(1.-e)+(mod(g.x+g.y,2.)-.5)*.05;
          vec3 c=k<.13?c3(238.,140.,82.):k<.3?c3(219.,96.,86.):k<.5?c3(172.,62.,98.):k<.74?c3(116.,42.,98.):c3(70.,30.,84.);
          float s=length(vec2(p.x,(y-.04)*1.));if(s<.33&&!(y<.24&&mod(y*r.y,9.)<2.+(.24-y)*14.))c=y>.2?c3(255.,214.,112.):c3(255.,178.,92.);
          float w=n(vec2(p.x*2.2-t*.03,floor(y*22.)*.9));if(w>.68&&y>.1)c=mix(c,c3(94.,34.,92.),.55);
          float b=abs(fract(p.x*1.3+t*.02)-.5);return c;}
        float d=-y/e;vec3 c=d<.16?c3(48.,92.,132.):d<.42?c3(32.,72.,118.):d<.72?c3(24.,56.,100.):c3(18.,42.,82.);
        float row=floor(sqrt(d)*24.),w=n(vec2(p.x*7./(d+.25)+sin(t*.5+row)*.8,row*3.7+t*.6));
        if(w>.74)c+=.09;if(w>.52&&abs(p.x)<.1+d*.24+.05*sin(row*2.+t))c=d<.4?c3(255.,184.,104.):c3(226.,122.,92.);
        return c;}`,
    },
    city: {
      name: 'Neon rain', music: { bpm: 92, shift: -2, lead: 'square', tune: 2 },
      css: { plum: '#2a1f4d', teal: '#13283f', foe: '#ff74d4', mine: '#66f0ff', b1: '#29e0e6', b2: '#2b2358', b3: '#211a46', b4: '#ff5fc4' },
      back: px('.....###. ....###.. ...###... ..###.... .#######. ....###.. ...###... ..###.... .##......'),
      scene: `vec3 city(vec2 q){vec3 c=q.y<.13?c3(188.,62.,132.):q.y<.24?c3(140.,50.,128.):q.y<.36?c3(96.,42.,116.):c3(62.,34.,98.);
        for(int l=0;l<2;l++){float f=float(l),w=l==0?.115:.17,x=q.x/w+f*3.3,b=floor(x),H=(l==0?.20:.07)+h(vec2(b,f+3.))*(l==0?.24:.17);
          if(q.y<H){c=l==0?c3(44.,32.,82.):c3(21.,17.,44.);vec2 k=vec2(floor(fract(x)*7.),floor(q.y*52.));
            float z=h(k+b*13.+f*7.);if(k.x>.5&&k.x<5.5&&mod(k.y,2.)<1.&&z>.66)c=z>.93?c3(255.,214.,130.):l==0?c3(86.,70.,130.):c3(196.,134.,92.);
            float s=h(vec2(b,9.+f));if(l==1&&s>.45&&k.x>2.5&&k.x<4.5&&q.y>.035&&q.y<H-.03){float on=h(vec2(b,floor(t*5.)))>.06?1.:.25;
              c=mix(c,(s>.8?c3(255.,70.,180.):s>.62?c3(50.,226.,236.):c3(255.,150.,60.))*(mod(floor(q.y*70.),4.)<3.?1.:.35),on);}}}
        return c;}
      vec3 scene(vec2 u,vec2 p,vec2 g){float y=u.y-e;vec3 c;
        if(y>0.)c=city(vec2(p.x,y));else{float d=-y;float row=floor(d*r.y/2.);
          c=city(vec2(p.x+(h(vec2(row,floor(t*6.)))-.5)*.03*(1.+d*5.),d*.8))*.62+c3(6.,20.,34.)*.8;if(d<.012)c=c3(120.,86.,170.);}
        float a=floor(g.x+g.y*.25),z=h(vec2(a,4.));if(z>.55&&fract(g.y*.012+t*(1.1+z)+z*17.)<.09)c+=vec3(.12,.16,.22);
        return c;}`,
    },
    blossom: {
      name: 'Blossom tide', music: { bpm: 76, shift: 5, lead: 'triangle', tune: 3 },
      css: { plum: '#a2476c', teal: '#263a78', foe: '#ffc0d6', mine: '#a9c4ff', b1: '#f6d9e2', b2: '#c4486f', b3: '#ad3a60', b4: '#ffe9f0' },
      back: px('...#.#... ..##.##.. ..#####.. ##.###.## ####.#### .###.###. ..#####.. .###.###. .##...##.'),
      scene: `vec3 scene(vec2 u,vec2 p,vec2 g){vec2 q=p*7.5;q.y+=.18*sin(q.x*.7+t*.6)+.1*sin(q.x*1.9-t*.4);float side=u.y-e+.02*sin(p.x*7.+t*.5),d=9.;
        float K=ceil((q.y-1.)*2.);for(int j=0;j<4;j++){float k=K+float(j),o=mod(k,2.),cx=2.*floor((q.x-o)*.5+.5)+o,l=length(q-vec2(cx,k*.5));if(l<1.&&d>1.)d=l;}
        float a=floor(d*5.);bool hot=mod(a,2.)<1.;vec3 c;
        if(abs(side)<.009)c=c3(255.,226.,170.);
        else if(side>0.)c=hot?c3(176.,74.,112.):a>3.5?c3(214.,122.,150.):c3(142.,54.,94.);
        else c=hot?c3(38.,58.,122.):a>3.5?c3(78.,112.,178.):c3(28.,42.,96.);
        if(drift(g,26.,11.,5.,.42)>0.)c=c3(255.,214.,226.);if(drift(g+90.,38.,17.,8.,.4)>0.)c=c3(255.,170.,196.);return c;}`,
    },
    aurora: {
      name: 'Northern lights', music: { bpm: 72, shift: -5, lead: 'triangle', tune: 1 },
      css: { plum: '#16284f', teal: '#3b6590', foe: '#8dffc2', mine: '#cfeaff', b1: '#d8f1ff', b2: '#2f6da0', b3: '#275c8a', b4: '#eafaff' },
      back: px('....#.... .#..#..#. ..#.#.#.. ...###... ######### ...###... ..#.#.#.. .#..#..#. ....#....'),
      scene: `vec3 scene(vec2 u,vec2 p,vec2 g){float hill=e+.03*sin(p.x*4.+1.)+.02*sin(p.x*9.),y=u.y-hill;vec3 c;
        if(y>0.){c=u.y>.8?c3(12.,18.,46.):c3(18.,30.,66.);if(h(g)>.996)c=c3(210.,225.,255.)*(.6+.4*sin(t*2.+h(g+3.)*30.));
          for(int i=0;i<2;i++){float f=float(i),b=hill+.16+f*.13+.07*sin(p.x*2.6+t*.25+f*2.)+.03*sin(p.x*7.-t*.4),k=(u.y-b)/(.30-f*.06);
            if(k>0.&&k<1.){float a=(1.-k)*(.45+.75*n(vec2(p.x*16.+sin(t*.3)*2.,t*.5+f*9.)));a=floor(a*5.)/5.;c=mix(c,k<.4?c3(74.,232.,150.):f<.5?c3(70.,150.,220.):c3(150.,88.,214.),a*.8);}}
          float x=p.x*13.,b=floor(x),H=.05+.06*h(vec2(b,5.));float w=abs(fract(x)-.5)*2.;if(y<H*(1.-w)&&h(vec2(b,8.))>.3)c=c3(12.,26.,48.);return c;}
        float d=-y;c=d<.012?c3(226.,242.,255.):c3(128.,170.,208.);
        float a=.13+.03*sin(p.x*5.+2.),b=.27+.035*sin(p.x*3.4+4.);if(d>a)c=c3(94.,138.,184.);if(d>b)c=c3(66.,106.,156.);if(abs(d-a)<.005||abs(d-b)<.005)c=c3(176.,208.,234.);
        if(drift(g,24.,14.,4.,.5)>0.)c=vec3(1);return c;}`,
    },
    moon: {
      name: 'Moon base', music: { bpm: 84, shift: 2, lead: 'square', tune: 2 },
      css: { plum: '#241a4a', teal: '#5b5f7d', foe: '#d3a4ff', mine: '#ffe08a', b1: '#e8e4f5', b2: '#4a3a86', b3: '#3d2f74', b4: '#ffe08a' },
      back: px('....#.... ....#.... ...###... ######### .#######. ..#####.. ..##.##.. .##...##. .#.....#.'),
      scene: `vec3 scene(vec2 u,vec2 p,vec2 g){float y=u.y-(e+.035-p.x*p.x*.09);vec3 c;
        if(y>0.){float a=n(p*2.4+vec2(t*.015,0.))+.5*n(p*5.-t*.02);c=a>.98?c3(74.,42.,116.):a>.78?c3(48.,30.,88.):c3(24.,17.,52.);
          float s=h(g);if(s>.994)c=c3(240.,235.,255.)*(.55+.45*sin(t*1.7+s*900.));
          vec2 o=p-vec2(min(.62,r.x/r.y*.5-.12),.80);float d=length(o),R=.135;
          float ring=length(vec2(o.x*.95+o.y*.35,(o.y-o.x*.28)*3.6));bool band=ring>.2&&ring<.27;
          if(d<R){float l=floor((o.y*.8-o.x*.45)*22.+n(o*18.)*1.4);c=mod(l,3.)<1.?c3(236.,142.,92.):mod(l,3.)<2.?c3(206.,98.,92.):c3(248.,186.,120.);if(o.x*.7-o.y*.7>.05)c*=.62;}
          if(band&&(d>R||o.y<o.x*.28))c=ring<.232?c3(255.,224.,150.):c3(196.,140.,176.);
          float q=fract(t*.07)*3.4-1.6;vec2 z=p-vec2(q,.93-q*.12);if(fract(t*.035)<.5&&abs(z.y+z.x*.12)<.004&&z.x<0.&&z.x>-.14)c=mix(c,vec3(1),1.+z.x*7.);
          return c;}
        float d=-y;c=d<.012?c3(214.,214.,232.):d<.17?c3(128.,130.,160.):c3(104.,106.,138.);
        for(int l=0;l<2;l++){float S=l==0?3.2:6.5;vec2 q=vec2(p.x,p.y*1.9)*S+float(l)*4.7,b=floor(q),f=fract(q)-.5;float z=h(b+2.);if(z>.42){float R=.16+.24*h(b+5.),k=length(f-(vec2(h(b),h(b+1.))-.5)*.3);
            if(k<R)c=f.y>.02?c3(70.,72.,104.):c3(88.,90.,122.);else if(k<R+.05)c=c3(160.,162.,190.);}}
        return c;}`,
    },
    furnace: {
      name: 'The Furnace', only: 'Hard', music: { bpm: 106, shift: -4, lead: 'sawtooth', tune: 4, hard: true },
      css: { plum: '#1c0a10', teal: '#6e1a0c', foe: '#ff5a3c', mine: '#ffd23c', b1: '#ff6a2a', b2: '#1f1014', b3: '#2c151a', b4: '#ffb52e' },
      back: px('....#.... ...##.... ...###... .#.####.. .#######. ###.##### ##..##.## ##...#.## .##...##. ..#####..'),
      scene: `vec3 scene(vec2 u,vec2 p,vec2 g){float y=u.y-e-.02*sin(p.x*6.+t*.8)-.01*sin(p.x*17.-t);vec3 c;
        if(y>0.){float a=n(p*vec2(3.,5.)+vec2(0.,-t*.08))+.4*n(p*11.),k=y+a*.16;
          c=k<.13?c3(142.,34.,14.):k<.24?c3(86.,18.,16.):k<.42?c3(48.,12.,18.):c3(24.,8.,14.);
          float roof=1.-.03-.075*pow(abs(fract(p.x*5.+.3*sin(floor(p.x*5.)*7.))-.5)*2.,2.)*(1.+h(vec2(floor(p.x*5.),2.)));if(u.y>roof+.03)c=c3(10.,4.,8.);
          // the Hard bot, watching you
          float s=min(1.,r.x/r.y/1.15),bl=fract(t/5.7)>.965||abs(fract(t/5.7)-.42)<.012?.08:1.;
          vec2 q=vec2(abs(p.x)-.185*s,u.y-m)/s;q.y-=q.x*.34;float w=.115,o=.05*bl*(1.-pow(abs(q.x)/w,2.));
          if(abs(q.x)<w+.02&&abs(q.y)<.05*bl*(1.-pow(abs(q.x)/(w+.02),2.))+.012)c=c3(120.,20.,12.);
          if(abs(q.x)<w&&abs(q.y)<o){c=abs(q.y)<o*.55?c3(255.,214.,70.):c3(255.,122.,32.);
            float look=floor(sin(t*.55)*1.6+.5)*.028*sign(p.x);if(abs(q.x-look)<.013+.006*sin(t*.9))c=c3(20.,4.,6.);}
          if(drift(g,20.,-22.,4.,.34)>0.)c=c3(255.,150.,50.);return c;}
        vec2 q=p*vec2(4.,5.2);q+=.5*vec2(n(q+t*.12),n(q*1.1-t*.1+7.));float d1=9.,d2=9.;
        for(int i=-1;i<2;i++)for(int j=-1;j<2;j++){vec2 b=floor(q)+vec2(i,j),o=b+.5+.36*sin(t*.22+6.28*vec2(h(b),h(b+4.)));float d=length(q-o);if(d<d1){d2=d1;d1=d;}else if(d<d2)d2=d;}
        float k=d2-d1;if(-y<.016)return c3(255.,222.,110.);
        c=k<.055?c3(255.,206.,84.):k<.12?c3(248.,118.,30.):k<.19?c3(176.,46.,16.):k<.42?c3(72.,20.,20.):c3(50.,15.,20.);
        if(drift(g+40.,30.,-14.,5.,.35)>0.)c=c3(255.,190.,80.);return c;}`,
    },
  };

  const cv = document.getElementById('paint'), calm = matchMedia('(prefers-reduced-motion:reduce)');
  const gl = cv.getContext('webgl', { antialias: false }), made = {};
  const api = {};
  let ids = ['paint', 'paint'], progs = [null, null], began = 0, edge = .5, want = .5, swap = null, eyes = .85; // [yours, theirs]

  function build(key) { // each scene is compiled the first time it is used
    if (made[key] || !gl) return made[key];
    const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) console.error('Table ' + key + ': ' + gl.getShaderInfoLog(s)); return s; };
    const pr = gl.createProgram();
    gl.attachShader(pr, sh(gl.VERTEX_SHADER, 'attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}'));
    gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, HEAD + TABLES[key].scene + TAIL));
    gl.bindAttribLocation(pr, 0, 'a'); gl.linkProgram(pr);
    if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) return null;
    const u = {}; for (const k of ['r', 't', 'e', 'm', 'cover']) u[k] = gl.getUniformLocation(pr, k);
    return made[key] = { pr, u };
  }
  function dress(next) { // colours outside the canvas, and the plain two-colour table if the graphics card can't draw
    ids = next; const [mine, theirs] = ids.map(k => TABLES[k].css), root = document.documentElement.style, top = document.querySelector('.half.bot').style;
    for (const k in mine) root.setProperty('--' + k, mine[k]);
    root.setProperty('--plum', theirs.plum); root.setProperty('--foe', theirs.foe);
    for (const k of ['b1', 'b2', 'b3', 'b4']) top.setProperty('--' + k, theirs[k]);
    if (gl) { progs = ids.map(build); cv.style.visibility = progs[0] && progs[1] ? '' : 'hidden'; began = performance.now(); }
    if (api.changed) api.changed(); // lets the page redraw card backs
  }
  if (gl) {
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    let prev = 0;
    const loop = ms => {
      requestAnimationFrame(loop);
      if (ms - prev < 40) return; prev = ms;
      let cover = 0;
      if (swap) { // the old table crumbles away, then the new one fills in
        const k = (ms - swap.at) / 260;
        if (k >= 1 && !swap.done) { swap.done = true; dress(swap.ids); }
        cover = k < 1 ? Math.max(0, k) : 2 - k; if (k >= 2) { swap = null; cover = 0; }
      }
      if (!progs[0] || !progs[1]) return;
      const w = Math.ceil(innerWidth / 4), hh = Math.ceil(innerHeight / 4);
      if (cv.width !== w || cv.height !== hh) { cv.width = w; cv.height = hh; gl.viewport(0, 0, w, hh); }
      edge += (want - edge) * .04;
      const draw = prog => {
        gl.useProgram(prog.pr);
        gl.uniform2f(prog.u.r, w, hh); gl.uniform1f(prog.u.t, calm.matches ? 3 : (ms - began) / 1000 + 3);
        gl.uniform1f(prog.u.e, edge); gl.uniform1f(prog.u.m, eyes); gl.uniform1f(prog.u.cover, cover);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
      };
      draw(progs[0]);
      if (ids[0] !== ids[1]) { // their table fills the top half, with a bright seam between the two
        const y = Math.round(edge * hh);
        gl.enable(gl.SCISSOR_TEST); gl.scissor(0, y, w, hh); draw(progs[1]);
        if (!cover) { gl.scissor(0, y - 1, w, 3); gl.clearColor(1, .88, .55, 1); gl.clear(gl.COLOR_BUFFER_BIT); }
        gl.disable(gl.SCISSOR_TEST);
      }
    };
    requestAnimationFrame(loop);
    cv.addEventListener('webglcontextlost', () => { progs = [null, null]; cv.style.visibility = 'hidden'; });
  }
  dress(['paint', 'paint']);

  const POOL = Object.keys(TABLES).filter(k => !TABLES[k].only);
  return Object.defineProperties(api, Object.getOwnPropertyDescriptors({
    TABLES, POOL,
    get ids() { return swap && !swap.done ? swap.ids : ids; }, // [yours, theirs]
    get name() { return TABLES[this.ids[1]].name; },
    back: side => TABLES[ids[side]].back,
    has: k => Object.hasOwn(TABLES, k),
    // A random table for a new game, never the same one twice in a row. The Hard bot always plays at home.
    draw(speed) {
      const home = Object.keys(TABLES).find(k => TABLES[k].only === speed); if (home) return home;
      const rest = POOL.filter(k => k !== this.last); return this.last = rest[Math.floor(Math.random() * rest.length)];
    },
    // Set the opponent's table, and yours if it is a different one.
    set(theirs, mine = theirs) {
      if (!TABLES[theirs] || !TABLES[mine]) return;
      const [a, b] = this.ids; if (a === mine && b === theirs) return;
      const next = [mine, theirs];
      if (!gl || calm.matches || document.hidden) { swap = null; dress(next); } else { next.forEach(build); swap = { ids: next, at: performance.now(), done: false }; }
      if (typeof Sound !== 'undefined') Sound.mood(TABLES[theirs].music);
    },
    // tide goes from -1 (losing) to 1 (winning); eyeline is where the Furnace's eyes sit, as a share of the screen height
    lean(tide, eyeline) { want = .5 + tide * .3; eyes = eyeline; },
  }));
})();
