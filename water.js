// Água a sério: cada tanque é uma fila de molas que passam a onda umas às outras.
// As moedas caem, furam a superfície e levantam salpicos.
(function () {
  // Parada quando o sistema pede menos movimento, a não ser que a pessoa ligue as animações no painel.
  const system = matchMedia('(prefers-reduced-motion: reduce)');
  const still = { get matches() { return system.matches && document.documentElement.dataset.motion !== 'on'; } };
  const tanks = new Set();
  const COLS = 48;
  let raf = 0, last = 0;

  const seen = new IntersectionObserver(list => {
    for (const e of list) if (e.target.tank) e.target.tank.on = e.isIntersecting;
    wake();
  });
  const sized = new ResizeObserver(list => { for (const e of list) e.target.tank?.fit(); });

  class Tank {
    // shape: 'sea' enche a caixa toda, 'jar' desenha um frasco de vidro.
    constructor(canvas, shape) {
      Object.assign(this, { canvas, shape, ctx: canvas.getContext('2d'), h: new Float32Array(COLS), v: new Float32Array(COLS) });
      this.level = 0; this.goal = 0; this.coins = []; this.drops = []; this.bubbles = [];
      this.stars = Array.from({ length: 46 }, () => [Math.random(), Math.random() * .8, .6 + Math.random() * 1.3, Math.random() * 7]); this.timers = new Set();
      this.t = Math.random() * 9; this.on = true;
      canvas.tank = this;
      tanks.add(this); seen.observe(canvas); sized.observe(canvas);
      canvas.addEventListener('pointermove', e => {
        const r = canvas.getBoundingClientRect(), y = e.clientY - r.top;
        const reach = Math.max(0, 1 - Math.abs(y - this.surface()) / 90);
        this.push(e.clientX - r.left, Math.max(-14, Math.min(14, e.movementY || e.movementX * .5)) * reach * 5);
      });
      this.paint();
    }
    remove() {
      for (const t of this.timers) clearTimeout(t);
      tanks.delete(this); seen.unobserve(this.canvas); sized.unobserve(this.canvas);
    }
    // As cores vêm do CSS, por isso seguem o tema.
    paint() {
      const s = getComputedStyle(this.canvas);
      this.color = s.color; this.glass = s.getPropertyValue('border-top-color'); this.coin = s.getPropertyValue('outline-color');
      this.night = this.shape === 'sea' && (s.colorScheme === 'dark' || (s.colorScheme !== 'light' && matchMedia('(prefers-color-scheme: dark)').matches));
      this.draw();
    }
    fit() {
      const r = Math.min(2, devicePixelRatio || 1), c = this.canvas;
      this.w = c.clientWidth; this.H = c.clientHeight;
      c.width = Math.round(this.w * r); c.height = Math.round(this.H * r);
      this.ctx.setTransform(r, 0, 0, r, 0, 0);
      this.draw(); wake();
    }
    box() {
      if (this.shape === 'sea') return { x: 0, y: 0, w: this.w, h: this.H };
      const w = Math.min(this.w - 16, 190);
      return { x: (this.w - w) / 2, y: 52, w, h: this.H - 58 };
    }
    surface() { const b = this.box(); return b.y + b.h * (1 - this.level); }
    set(level, now) {
      this.goal = level;
      if (now || still.matches) { this.level = level; this.draw(); }
      wake();
    }
    push(x, force) {
      if (still.matches || !this.w) return;
      const b = this.box(), c = (x - b.x) / b.w * (COLS - 1);
      for (let i = 0; i < COLS; i++) this.v[i] += force * Math.exp(-((i - c) ** 2) / 8);
      wake();
    }
    // Larga n moedas e só depois deixa o nível subir.
    pour(n, level) {
      if (still.matches) return this.set(level);
      const b = this.box();
      const later = (ms, f) => { const t = setTimeout(() => { this.timers.delete(t); f(); wake(); }, ms); this.timers.add(t); };
      for (let i = 0; i < n; i++) later(i * 70, () => this.coins.push({
        x: b.x + b.w * (this.shape === 'sea' ? .1 + Math.random() * .8 : .28 + Math.random() * .44),
        y: -14, vy: 80 + Math.random() * 120, r: this.shape === 'sea' ? 11 : 9, spin: Math.random() * 6, wet: 0,
      }));
      later(330, () => { this.goal = level; });
      wake();
    }
    drain(level) {
      this.set(level);
      const b = this.box();
      this.push(b.x + b.w / 2, 110);
    }
    step(dt) {
      const { h, v } = this, b = this.box();
      this.t += dt;
      this.level += (this.goal - this.level) * Math.min(1, dt * 3.2);
      for (let k = 0; k < 2; k++) {
        const d = dt / 2;
        for (let i = 0; i < COLS; i++) {
          const l = h[i ? i - 1 : 0], r = h[i < COLS - 1 ? i + 1 : i];
          v[i] += ((l + r - 2 * h[i]) * 900 - h[i] * 26) * d;
          v[i] *= Math.exp(-1.9 * d);
        }
        for (let i = 0; i < COLS; i++) h[i] = Math.max(-34, Math.min(34, h[i] + v[i] * d));
      }
      const top = this.surface();
      for (const c of this.coins) {
        c.spin += dt * (c.wet ? 3 : 9);
        if (!c.wet) {
          c.vy += 1300 * dt; c.y += c.vy * dt;
          if (c.y > Math.min(top, b.y + b.h - 6)) {
            c.wet = .001; this.push(c.x, c.vy * .3);
            for (let i = 0; i < 6; i++) this.drops.push({ x: c.x, y: top, vx: (Math.random() - .5) * 170, vy: -90 - Math.random() * 190, r: 1.5 + Math.random() * 2.5 });
            c.vy *= .16;
          }
        } else { c.wet += dt; c.vy += (46 - c.vy) * dt * 3; c.y = Math.min(b.y + b.h - c.r, c.y + c.vy * dt); }
      }
      this.coins = this.coins.filter(c => c.wet < 1.5);
      // Bolhas de vez em quando, só onde há água para subirem.
      const deep = b.y + b.h - top, sea = this.shape === 'sea';
      if (deep > 24 && this.bubbles.length < (sea ? 22 : 7) && Math.random() < dt * (sea ? 6 : 1.4)) {
        this.bubbles.push({ x: b.x + b.w * (.1 + Math.random() * .8), y: b.y + b.h - 8, r: 1.5 + Math.random() * (sea ? 4 : 2.5), k: Math.random() * 7 });
      }
      for (const u of this.bubbles) { u.y -= (18 + u.r * 9) * dt; u.x += Math.sin(this.t * 2.4 + u.k) * 10 * dt; }
      this.bubbles = this.bubbles.filter(u => u.y > top + u.r + 6);
      for (const d of this.drops) { d.vy += 900 * dt; d.x += d.vx * dt; d.y += d.vy * dt; }
      this.drops = this.drops.filter(d => d.y < top + 8);
    }
    wave(x, k) {
      const b = this.box(), p = Math.max(0, Math.min(COLS - 1.001, (x - b.x) / b.w * (COLS - 1))), i = p | 0;
      const amp = this.shape === 'sea' ? 6 : 2.6, len = this.shape === 'sea' ? 150 : 34;
      const calm = still.matches ? 0 : amp * (Math.sin(x / len + this.t * 1.5 + k * 2) + .5 * Math.sin(x / len * 1.9 - this.t * 1.1 + k));
      return this.surface() + (this.h[i] + (this.h[i + 1] - this.h[i]) * (p - i)) * (k ? .55 : 1) + calm - k * (this.shape === 'sea' ? 12 : 5);
    }
    body(k) {
      const g = this.ctx, b = this.box(), step = this.shape === 'sea' ? 8 : 4;
      g.beginPath(); g.moveTo(b.x, b.y + b.h);
      for (let x = b.x; x < b.x + b.w + step; x += step) g.lineTo(x, this.wave(x, k));
      g.lineTo(b.x + b.w + step, b.y + b.h); g.closePath();
    }
    jar() {
      const { x, y, w, h } = this.box(), g = this.ctx, n = 16; // n: quanto o gargalo aperta
      g.beginPath();
      g.moveTo(x + n, y - 14); g.lineTo(x + n, y - 4);
      g.bezierCurveTo(x + n, y + 12, x, y + 10, x, y + 34);
      g.lineTo(x, y + h - 30); g.quadraticCurveTo(x, y + h, x + 30, y + h);
      g.lineTo(x + w - 30, y + h); g.quadraticCurveTo(x + w, y + h, x + w, y + h - 30);
      g.lineTo(x + w, y + 34); g.bezierCurveTo(x + w, y + 10, x + w - n, y + 12, x + w - n, y - 4);
      g.lineTo(x + w - n, y - 14);
    }
    draw() {
      if (!this.w) return;
      const g = this.ctx, b = this.box(), jar = this.shape === 'jar';
      g.clearRect(0, 0, this.w, this.H);
      g.save();
      if (jar) { this.jar(); g.globalAlpha = .1; g.fillStyle = this.glass; g.fill(); g.globalAlpha = 1; g.clip(); }
      if (!jar && this.night) {
        g.fillStyle = '#fff';
        for (const [x, y, r, k] of this.stars) { g.globalAlpha = .3 + .5 * Math.abs(Math.sin(this.t * .8 + k)); g.beginPath(); g.arc(x * this.w, y * this.H, r, 0, 7); g.fill(); }
        g.globalAlpha = 1;
      }
      if (this.level > .002 || this.goal > .002) {
        g.fillStyle = this.color;
        g.globalAlpha = .4; this.body(1); g.fill();
        g.globalAlpha = 1; this.body(0); g.fill();
        const top = this.surface(), shade = g.createLinearGradient(0, top, 0, b.y + b.h);
        shade.addColorStop(0, jar ? 'rgba(255,255,255,.2)' : 'rgba(110,130,255,.22)'); shade.addColorStop(.35, jar ? 'rgba(255,255,255,0)' : 'rgba(110,130,255,0)'); shade.addColorStop(1, 'rgba(0,0,30,.22)');
        g.fillStyle = shade; g.fill();
        g.strokeStyle = 'rgba(255,255,255,.5)'; g.lineWidth = 1.2;
        for (const u of this.bubbles) { g.beginPath(); g.arc(u.x, u.y, u.r, 0, 7); g.stroke(); }
        // Linha de néon à superfície.
        const step = jar ? 4 : 8;
        g.beginPath();
        for (let x = b.x; x < b.x + b.w + step; x += step) g.lineTo(x, this.wave(x, 0));
        g.lineCap = g.lineJoin = 'round';
        g.strokeStyle = this.color; g.globalAlpha = .35; g.lineWidth = 9; g.stroke();
        g.strokeStyle = jar ? 'rgba(255,255,255,.85)' : '#19e3ff'; g.globalAlpha = 1; g.lineWidth = 2; g.stroke();
      }
      g.restore();
      for (const c of this.coins) {
        g.save(); g.globalAlpha = c.wet ? Math.max(0, 1 - c.wet / 1.5) : 1;
        g.translate(c.x, c.y); g.rotate(c.spin * .25); g.scale(.35 + .65 * Math.abs(Math.cos(c.spin)), 1);
        g.fillStyle = this.coin; g.beginPath(); g.arc(0, 0, c.r, 0, 7); g.fill();
        g.strokeStyle = 'rgba(90,50,0,.45)'; g.lineWidth = 1.5; g.beginPath(); g.arc(0, 0, c.r * .66, 0, 7); g.stroke();
        g.restore();
      }
      g.fillStyle = this.color;
      for (const d of this.drops) { g.beginPath(); g.arc(d.x, d.y, d.r, 0, 7); g.fill(); }
      if (jar) {
        g.strokeStyle = this.glass; g.lineWidth = 2.5; g.lineCap = g.lineJoin = 'round'; this.jar(); g.stroke();
        g.lineWidth = 6; g.beginPath(); g.moveTo(b.x + 11, b.y - 16); g.lineTo(b.x + 21, b.y - 16);
        g.moveTo(b.x + b.w - 21, b.y - 16); g.lineTo(b.x + b.w - 11, b.y - 16); g.stroke();
        g.strokeStyle = 'rgba(255,255,255,.5)'; g.lineWidth = 5; g.beginPath(); g.moveTo(b.x + 14, b.y + 44); g.lineTo(b.x + 14, b.y + b.h * .62); g.stroke();
      }
    }
  }

  function frame(now) {
    raf = 0;
    const dt = Math.min(.033, (now - last) / 1000 || .016);
    last = now;
    let any = false;
    for (const t of tanks) if (t.on) { t.step(dt); t.draw(); any = true; }
    if (any) wake();
  }
  function wake() { if (!raf && !still.matches && !document.hidden) raf = requestAnimationFrame(frame); }
  document.addEventListener('visibilitychange', wake);
  const settle = () => { for (const t of tanks) t.set(t.goal, true); wake(); };
  system.addEventListener('change', settle);

  self.Water = { Tank, repaint() { for (const t of tanks) t.paint(); }, still, system, settle };
})();
