{
  const { EXT, MAIN } = Core;
  const $ = id => document.getElementById(id);
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const nf = new Intl.NumberFormat('pt-PT', { style: 'currency', currency: 'EUR', useGrouping: 'always' });
  const euro = c => nf.format(c / 100);
  const short = c => new Intl.NumberFormat('pt-PT', { notation: 'compact', maximumFractionDigits: 1 }).format(c / 100) + ' €';
  const typed = c => (c / 100).toFixed(2).replace('.', ',').replace(',00', '');
  const longDate = (s, o) => new Date(s + 'T12:00').toLocaleDateString('pt-PT', o || { day: 'numeric', month: 'short', year: s.slice(0, 4) === Core.day(new Date()).slice(0, 4) ? undefined : 'numeric' });
  const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  const remember = (k, v) => { try { if (v === undefined) return localStorage.getItem('gestor.' + k); localStorage.setItem('gestor.' + k, v); } catch { return null; } };

  let docs = new Map(), store = null, ready = false;
  let fresh = null;      // movimento acabado de criar, para o destacar na lista
  let shown = 40;
  let blocked = new Set(); // valores mensais à espera de dinheiro
  let range = Number(remember('range')) || 30;
  const jars = new Map(); // id do cofre -> os seus elementos e o seu tanque
  function showMotion() {
    $('motion').hidden = !Water.system.matches;
    $('motion').textContent = Water.still.matches ? 'Ligar animações' : 'Desligar animações';
  }
  /* ---------- Efeitos ---------- */

  const calm = () => Water.still.matches;

  // Faz um valor contar até ao novo número e dar um salto quando muda.
  const rolling = new Map();
  function roll(out, cents, plus) {
    const show = v => { out.textContent = (plus && v > 0 ? '+' : '') + euro(v); };
    const r = rolling.get(out), from = r ? r.now : 0;
    if (r) { if (r.to === cents) return; cancelAnimationFrame(r.raf); }
    const s = { now: from, to: cents, raf: 0 }, start = performance.now();
    rolling.set(out, s);
    if (calm() || document.hidden) { s.now = cents; return show(cents); }
    if (r) { out.classList.remove('bump'); void out.offsetWidth; out.classList.add('bump'); }
    const tick = now => {
      const k = Math.max(0, Math.min(1, (now - start) / 900));
      s.now = Math.round(from + (cents - from) * (1 - (1 - k) ** 4));
      show(s.now);
      if (k < 1) s.raf = requestAnimationFrame(tick);
    };
    tick(start);
  }

  function bit(cls, frames, options) {
    const b = el('i', 'bit ' + cls);
    document.body.append(b);
    b.animate(frames, { fill: 'both', ...options }).finished.then(() => b.remove(), () => b.remove());
    return b;
  }
  // Moedas a saltar de um ponto do ecrã.
  function burst(x, y, n) {
    if (calm()) return;
    for (let i = 0; i < n; i++) {
      const a = -Math.PI * (.15 + Math.random() * .7), d = 60 + Math.random() * 110, dx = Math.cos(a) * d, dy = Math.sin(a) * d, at = (u, v, s, r) => `translate(${x + u - 10}px, ${y + v - 10}px) scale(${s}) rotateY(${r}deg)`;
      bit('money', [{ transform: at(0, 0, .3, 0) }, { transform: at(dx, dy, 1, 360), easing: 'ease-in', offset: .4 }, { transform: at(dx * 1.5, 260, .7, 900), opacity: 0 }], { duration: 900 + Math.random() * 400, easing: 'cubic-bezier(.1,.7,.4,1)' });
    }
  }
  const burstFrom = (e, n) => { const r = e.getBoundingClientRect(); burst(r.x + r.width / 2, r.y + r.height / 2, n); };
  // Papelinhos quando um cofre chega ao objetivo.
  function party() {
    if (calm()) return;
    for (let i = 0; i < 80; i++) {
      const x = Math.random() * innerWidth, w = 6 + Math.random() * 7, turn = 400 + Math.random() * 900, b = bit('', [
        { transform: `translate(${x}px, -30px) rotate(0) rotateX(0)` },
        { transform: `translate(${x + (Math.random() - .5) * 260}px, ${innerHeight + 30}px) rotate(${turn}deg) rotateX(${turn * 2}deg)` },
      ], { duration: 1900 + Math.random() * 1800, delay: Math.random() * 700, easing: 'cubic-bezier(.3,.2,.7,1)' });
      b.style.cssText = `width:${w}px;height:${w * 1.7}px;border-radius:2px;background:${i % 3 ? `var(--c${i % 8})` : 'var(--gold)'}`;
    }
  }

  // Onda em qualquer botão, a partir de onde se carrega.
  document.addEventListener('pointerdown', e => {
    const b = e.target.closest('button');
    if (!b || b.disabled || calm() || b.id === 'coin') return;
    const r = b.getBoundingClientRect(), size = Math.hypot(r.width, r.height) * 2, s = el('span', 'ripple');
    s.style.cssText = `width:${size}px;height:${size}px;left:${e.clientX - r.left}px;top:${e.clientY - r.top}px`;
    s.addEventListener('animationend', () => s.remove());
    b.append(s);
  });

  // O frasco inclina-se para o rato.
  function tilt(canvas) {
    canvas.addEventListener('pointermove', e => {
      if (calm() || e.pointerType === 'touch') return;
      const r = canvas.getBoundingClientRect();
      canvas.style.setProperty('--ry', ((e.clientX - r.left) / r.width - .5) * 22 + 'deg');
      canvas.style.setProperty('--rx', (.5 - (e.clientY - r.top) / r.height) * 14 + 'deg');
      canvas.style.setProperty('--s', 1.04);
    });
    canvas.addEventListener('pointerleave', () => { for (const p of ['--rx', '--ry', '--s']) canvas.style.removeProperty(p); });
  }

  // Quando um cofre entra ou sai, os outros deslizam para o novo lugar.
  function glide(change) {
    const was = new Map([...$('pots').children].map(b => [b, b.getBoundingClientRect()]));
    change();
    if (calm()) return;
    for (const [b, a] of was) {
      if (!b.isConnected) continue;
      const z = b.getBoundingClientRect(), dx = a.x - z.x, dy = a.y - z.y;
      if (dx || dy) b.animate([{ transform: `translate(${dx}px, ${dy}px)` }, { transform: 'none' }], { duration: 550, easing: 'cubic-bezier(.2,.8,.2,1)' });
    }
  }

  /* ---------- Modo escuro ---------- */

  const isDark = () => getComputedStyle(document.documentElement).colorScheme === 'dark' || (getComputedStyle(document.documentElement).colorScheme !== 'light' && matchMedia('(prefers-color-scheme: dark)').matches);
  const showMode = () => $('mode').setAttribute('aria-pressed', isDark());
  $('mode').onclick = () => {
    const next = isDark() ? 'light' : 'dark';
    const change = () => { document.documentElement.dataset.mode = next; remember('mode', next); showMode(); Water.repaint(); };
    if (calm() || !document.startViewTransition) return change();
    const r = $('mode').getBoundingClientRect(), x = r.x + r.width / 2, y = r.y + r.height / 2, far = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
    document.startViewTransition(change).ready.then(() => document.documentElement.animate(
      { clipPath: [`circle(0 at ${x}px ${y}px)`, `circle(${far}px at ${x}px ${y}px)`] },
      { duration: 650, easing: 'cubic-bezier(.4,0,.2,1)', pseudoElement: '::view-transition-new(root)' })).catch(() => {});
  };
  showMode();

  if (remember('motion') === 'on') document.documentElement.dataset.motion = 'on';
  $('motion').onclick = () => {
    const on = Water.still.matches;
    document.documentElement.dataset.motion = on ? 'on' : 'off';
    remember('motion', on ? 'on' : 'off');
    Water.settle();
    showMotion();
    if (on) sea.pour(12, sea.goal);
  };
  Water.system.addEventListener('change', showMotion);
  showMotion();

  const sea = new Water.Tank($('sea'), 'sea');
  $('coin').onclick = () => { burstFrom($('coin'), 7); sea.pour(5, sea.goal); };
  const ghost = new Water.Tank($('ghost'), 'jar');
  ghost.set(.3, true);

  const placeName = id => id === MAIN ? 'Dinheiro livre' : id === EXT ? 'Fora' : (docs.get(id)?.name || 'Cofre') + (docs.get(id)?.gone ? ' (eliminado)' : '');

  /* ---------- Alterações ---------- */

  function complain(p) {
    if (p.why === 'gone') return `Isto deixava dinheiro num cofre eliminado: ${placeName(p.place)}.`;
    return `Não há dinheiro que chegue em “${placeName(p.place)}”. Faltam ${euro(-p.cents)}.`;
  }

  // Todas as mudanças passam por aqui. Devolve a mensagem de erro, ou null se correu bem.
  function commit(ops, message) {
    const r = Core.apply(docs, ops), bad = Core.problem(r.docs);
    if (bad) return complain(bad);
    const before = docs;
    docs = r.docs;
    store.write(ops);
    if (message) toast(message, () => { const e = commit(r.undo); toast(e || 'Anulado'); });
    render(before);
    return null;
  }

  let toastTimer;
  function toast(text, undo) {
    const t = $('toast'), b = t.lastElementChild;
    if (t.matches(':popover-open')) t.hidePopover();
    t.firstElementChild.textContent = text;
    b.hidden = !undo;
    b.onclick = () => { t.hidePopover(); undo(); };
    t.style.setProperty('--life', undo ? '8s' : '3.5s');
    t.showPopover();
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.matches(':popover-open') && t.hidePopover(), undo ? 8000 : 3500);
  }

  /* ---------- Desenho ---------- */

  const coinsFor = cents => Math.max(3, Math.min(16, Math.round(Math.log10(cents / 100 + 1) * 5)));
  function flow(tank, level, diff, live) {
    if (live && diff > 0) tank.pour(coinsFor(diff), level);
    else if (live && diff < 0) tank.drain(level);
    else tank.set(level);
  }

  // before: o estado anterior, quando a mudança foi feita agora por quem está a ver.
  function render(before) {
    const bal = Core.balances(docs), old = before && Core.balances(before);
    const all = Core.total(docs), free = bal.get(MAIN), pots = Core.pots(docs);

    $('total').classList.toggle('long', euro(all).length > 12);
    roll($('total'), all);
    $('split').textContent = !ready ? '' : !all ? 'Começa por adicionar o dinheiro que tens agora.' : pots.length ? `${euro(free)} livres e ${euro(all - free)} em cofres` : 'Tudo livre. Cria um cofre para começares a separar.';
    flow(sea, all ? .1 + .62 * free / all : .06, old ? free - old.get(MAIN) : 0, !!old);

    glide(() => {
      for (const [id, j] of jars) if (!pots.some(p => p.id === id)) { rolling.delete(j.have); j.tank.remove(); j.box.remove(); jars.delete(id); }
      pots.forEach((p, i) => {
        const j = jars.get(p.id) || makeJar(p.id), have = bal.get(p.id) || 0, was = old?.get(p.id) || 0;
        if ($('pots').children[i] !== j.box) $('pots').insertBefore(j.box, $('pots').children[i] || null);
        if (j.color !== p.color) { j.color = p.color; j.box.style.setProperty('--c', `var(--c${p.color})`); j.tank.paint(); }
        j.name.textContent = p.name;
        j.name.setAttribute('aria-label', 'Editar cofre ' + p.name);
        j.edit.setAttribute('aria-label', 'Editar ' + p.name);
        j.del.setAttribute('aria-label', 'Eliminar ' + p.name);
        roll(j.have, have);
        const pct = p.goal ? Math.floor(have / p.goal * 100) : 0;
        j.goal.textContent = !p.goal ? (all ? `${Math.round(have / all * 100)}% do teu dinheiro` : 'Sem objetivo') : pct >= 100 ? `Cheio. Objetivo de ${euro(p.goal)}` : `${pct}% de ${euro(p.goal)}`;
        j.take.disabled = !have;
        const level = p.goal ? Math.min(1, have / p.goal) * .93 : all ? have / all * .93 : 0;
        flow(j.tank, have ? Math.max(.03, level) : 0, have - was, !!old);
        if (old && p.goal && was < p.goal && have >= p.goal) { j.tank.pour(26, .93); toastFull = p.name; party(); }
      });
    });
    $('pots').hidden = !pots.length;
    $('nopots').hidden = !ready || !!pots.length;

    renderPlans();
    renderFilter(pots);
    renderMoves();
    renderChart();
    if (toastFull) { $('toast').firstElementChild.textContent = `Cofre cheio: ${toastFull}. Conseguiste!`; toastFull = null; }
  }
  let toastFull = null;

  function makeJar(id) {
    const box = el('article', 'pot'), canvas = el('canvas'), name = el('button', 'name'), have = el('p', 'have'), goal = el('p', 'goal');
    const duo = el('div', 'duo'), put = el('button', '', 'Meter'), take = el('button', '', 'Tirar'), edit = el('button', 'quiet', 'Editar'), del = el('button', 'quiet danger', 'Eliminar');
    for (const b of [name, put, take, edit, del]) b.type = 'button';
    canvas.setAttribute('aria-hidden', 'true');
    name.onclick = edit.onclick = () => openPot(id);
    del.onclick = () => askDelete(id);
    put.onclick = () => openMove({ mode: 'shift', from: MAIN, to: id });
    take.onclick = () => openMove({ mode: 'shift', from: id, to: MAIN });
    duo.append(put, take, edit, del); box.append(canvas, name, have, goal, duo);
    $('pots').append(box);
    tilt(canvas);
    const j = { box, name, have, goal, take, edit, del, tank: new Water.Tank(canvas, 'jar') };
    jars.set(id, j);
    return j;
  }

  function fillSelect(sel, list, value) {
    sel.replaceChildren(...list.map(([v, t]) => { const o = el('option', '', t); o.value = v; return o; }));
    if (list.some(o => o[0] === value)) sel.value = value;
  }

  function renderFilter(pots) {
    fillSelect($('only'), [['', 'Tudo'], [MAIN, 'Dinheiro livre'], ...pots.map(p => [p.id, p.name])], $('only').value);
  }

  const moveTitle = m => m.note || (m.from === EXT ? 'Entrada' : m.to === EXT ? 'Gasto' : m.to === MAIN ? 'Tirado do cofre' : 'Metido no cofre');
  const movePath = m => m.from === EXT ? placeName(m.to) : m.to === EXT ? placeName(m.from) : `de ${placeName(m.from)} para ${placeName(m.to)}`;

  function renderMoves() {
    const plain = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
    const q = plain($('search').value.trim()), only = $('only').value, every = Core.moves(docs);
    const list = every.filter(m => (!only || m.from === only || m.to === only) && (!q || plain(`${moveTitle(m)} ${movePath(m)} ${euro(m.cents)} ${typed(m.cents)}`).includes(q)));
    $('moves').replaceChildren(...list.slice(0, shown).map(m => {
      const li = el('li', m.id === fresh ? 'new' : ''), b = el('button');
      b.type = 'button';
      b.append(el('b', '', moveTitle(m)), el('small', '', `${longDate(m.date)}, ${movePath(m)}`),
        el('strong', m.from === EXT ? 'plus' : '', (m.from === EXT ? '+' : m.to === EXT ? '−' : '') + euro(m.cents)));
      b.onclick = () => openMove({ id: m.id });
      li.append(b);
      return li;
    }));
    fresh = null;
    $('more').hidden = list.length <= shown;
    $('nomoves').hidden = !ready || !!list.length;
    $('nomoves').textContent = every.length ? 'Nenhum movimento corresponde à procura.' : 'Ainda não há movimentos. O que adicionares ou gastares aparece aqui.';
  }

  function renderPlans() {
    const plans = Core.plans(docs), s = Core.monthly(docs), today = Core.day(new Date());
    $('msum').hidden = !plans.length;
    $('noplans').hidden = !ready || !!plans.length;
    roll($('min'), s.entered); roll($('mout'), s.left);
    roll($('msave'), s.saved); roll($('mrest'), s.entered - s.left - s.saved);
    $('plans').replaceChildren(...plans.map(p => {
      const late = blocked.has(p.id) && p.next <= today, li = el('li', late ? 'late' : ''), b = el('button');
      b.type = 'button';
      b.append(el('b', '', p.name), el('small', '', late ? `Falta registar o de ${longDate(p.next)}: não há dinheiro que chegue` : `Dia ${p.day}, próximo a ${longDate(p.next)}, ${movePath(p)}`),
        el('strong', p.from === EXT ? 'plus' : '', (p.from === EXT ? '+' : p.to === EXT ? '−' : '') + euro(p.cents)));
      b.onclick = () => openPlan(p.id);
      li.append(b);
      if (late) {
        const go = el('button', '', 'Registar agora');
        go.type = 'button';
        go.onclick = () => { if (!postDue()) toast(`Ainda não há dinheiro que chegue para “${p.name}”.`); };
        li.append(go);
      }
      return li;
    }));
  }

  // Regista os valores mensais que já chegaram ao seu dia. Devolve quantos registou.
  function postDue() {
    if (!store) return 0;
    const d = Core.due(docs, Core.day(new Date()));
    blocked = d.blocked;
    if (d.ops.length && !commit(d.ops) && d.count) toast(d.count === 1 ? 'Registei 1 valor mensal' : `Registei ${d.count} valores mensais`);
    else renderPlans();
    return d.count;
  }

  /* ---------- Gráfico ---------- */

  let plot = null;
  function renderChart() {
    const svg = $('chart'), h = Core.history(docs, range, new Date());
    roll($('entered'), h.entered);
    roll($('left'), h.left);
    roll($('net'), h.entered - h.left, true);
    for (const b of $('range').children) b.setAttribute('aria-pressed', Number(b.dataset.n) === range);
    const W = svg.clientWidth, H = svg.clientHeight;
    if (!W) return;
    const top = Math.max(...h.points.map(p => p.cents), 1000);
    const pow = 10 ** Math.floor(Math.log10(top / 2)), step = [1, 2, 2.5, 5, 10].map(k => k * pow).find(k => k * 2 >= top);
    const L = 64, R = W - 8, T = 12, B = H - 28, n = h.points.length;
    const x = i => L + (R - L) * i / (n - 1), y = c => B - (B - T) * c / (step * 2);
    const line = h.points.map((p, i) => (i ? 'L' : 'M') + x(i).toFixed(1) + ' ' + y(p.cents).toFixed(1)).join('');
    const tag = (i, a) => `<text x="${x(i)}" y="${H - 6}" text-anchor="${a}">${longDate(h.points[i].date, { day: 'numeric', month: 'short' })}</text>`;
    // Só entram aqui números e datas já validados, nunca texto escrito por alguém.
    svg.innerHTML = '<defs><linearGradient id="fade" x2="0" y2="1"><stop stop-opacity=".34"/><stop offset="1" stop-opacity=".04"/></linearGradient></defs>' + [0, 1, 2].map(k => `<line class="grid" x1="${L}" x2="${R}" y1="${y(k * step)}" y2="${y(k * step)}"/><text x="${L - 10}" y="${y(k * step) + 4}" text-anchor="end">${short(k * step)}</text>`).join('')
      + tag(0, 'start') + tag(n >> 1, 'middle') + tag(n - 1, 'end')
      + `<path class="area" d="${line}L${R} ${B}L${L} ${B}Z"/><path class="curve" pathLength="1" d="${line}"/><circle class="pulse" cx="${R}" cy="${y(h.points[n - 1].cents)}" r="5"/><circle class="dot" cx="${R}" cy="${y(h.points[n - 1].cents)}" r="5"/><g hidden><line class="cross" y1="${T}" y2="${B}"/><circle class="dot" r="5"/></g>`;
    svg.setAttribute('aria-label', `Total nos últimos ${n} dias: de ${euro(h.points[0].cents)} para ${euro(h.points[n - 1].cents)}. Usa as setas para ver cada dia.`);
    plot = { h, x, y, L, R, n, W, i: n - 1 };
    $('tip').hidden = true;
  }
  function point(i) {
    if (!plot) return;
    plot.i = i = Math.max(0, Math.min(plot.n - 1, i));
    const p = plot.h.points[i], g = $('chart').lastElementChild, tip = $('tip'), px = plot.x(i), py = plot.y(p.cents);
    g.removeAttribute('hidden');
    g.firstChild.setAttribute('x1', px); g.firstChild.setAttribute('x2', px);
    g.lastChild.setAttribute('cx', px); g.lastChild.setAttribute('cy', py);
    tip.firstElementChild.textContent = euro(p.cents);
    tip.lastElementChild.textContent = longDate(p.date);
    tip.hidden = false;
    const w = tip.offsetWidth, left = px + 14 + w > plot.W ? px - 14 - w : px + 14;
    tip.style.transform = `translate(${Math.max(0, left)}px, ${Math.max(0, py - 60)}px)`;
  }
  const unpoint = () => { $('tip').hidden = true; $('chart').lastElementChild?.setAttribute('hidden', ''); };
  const aim = e => plot && point(Math.round((e.clientX - $('chart').getBoundingClientRect().left - plot.L) / (plot.R - plot.L) * (plot.n - 1)));
  $('chart').addEventListener('pointermove', aim);
  $('chart').addEventListener('pointerdown', aim);
  $('chart').addEventListener('pointerleave', unpoint);
  $('chart').addEventListener('focus', e => e.target.matches(':focus-visible') && point(plot?.n - 1));
  $('chart').addEventListener('blur', unpoint);
  $('chart').addEventListener('keydown', e => {
    const d = { ArrowLeft: -1, ArrowRight: 1, Home: -999, End: 999 }[e.key];
    if (d) { e.preventDefault(); point(plot.i + d); }
  });
  let chartW = 0;
  const chartSize = new ResizeObserver(() => { const w = $('chart').clientWidth; if (w !== chartW) { chartW = w; renderChart(); } });
  chartSize.observe($('chart'));

  /* ---------- Janela de movimento ---------- */

  let editing = null; // { type: 'move', mode, id? }, { type: 'pot', id? } ou { type: 'plan', id? }
  let dateTouched = false;

  function openMove(o) {
    const m = o.id && docs.get(o.id);
    if (o.id && !m) return;
    const mode = m ? (m.from === EXT ? 'add' : m.to === EXT ? 'spend' : 'shift') : o.mode;
    editing = { type: 'move', mode, id: o.id };
    const from = m ? m.from : o.from, to = m ? m.to : o.to, bal = Core.balances(docs);
    const places = [[MAIN, `Dinheiro livre (${euro(bal.get(MAIN))})`], ...Core.pots(docs).map(p => [p.id, `${p.name} (${euro(bal.get(p.id) || 0)})`])];
    for (const g of [from, to]) if (docs.get(g)?.gone) places.push([g, placeName(g)]);
    fillSelect($('mfrom'), places, from || MAIN);
    fillSelect($('mto'), places, to || (mode === 'shift' && places[1] ? places[1][0] : MAIN));
    $('lfrom').hidden = mode === 'add'; $('lto').hidden = mode === 'spend';
    const pot = !m && mode === 'shift' && (to && to !== MAIN ? 'Meter em ' + placeName(to) : from && from !== MAIN ? 'Tirar de ' + placeName(from) : '');
    $('mtitle').textContent = m ? 'Editar movimento' : pot || { add: 'Adicionar dinheiro', spend: 'Registar gasto', shift: 'Mover dinheiro' }[mode];
    $('mok').textContent = m ? 'Guardar' : { add: 'Adicionar', spend: 'Gastar', shift: 'Mover' }[mode];
    $('mcents').value = m ? typed(m.cents) : '';
    $('mnote').value = m ? m.note : '';
    $('mdate').value = m ? m.date : Core.day(new Date());
    dateTouched = !!m;
    $('mdel').hidden = !m; $('merr').textContent = '';
    quick();
    $('mdlg').showModal();
    $('mcents').focus();
  }

  function quick() {
    const mode = editing.mode, chips = [10, 20, 50, 100].map(n => ['+' + n + ' €', () => $('mcents').value = typed((Core.parseMoney($('mcents').value) || 0) + n * 100)]);
    if (mode !== 'add' && !editing.id) chips.push(['Tudo', () => $('mcents').value = typed(Core.balances(docs).get($('mfrom').value) || 0)]);
    $('quick').replaceChildren(...chips.map(([t, f]) => { const b = el('button', '', t); b.type = 'button'; b.onclick = () => { f(); $('merr').textContent = ''; }; return b; }));
  }

  $('mdate').addEventListener('input', () => { dateTouched = true; });
  $('mform').addEventListener('submit', e => {
    e.preventDefault();
    if (!editing) return;
    const { mode, id } = editing, prev = id && docs.get(id), today = Core.day(new Date());
    const fail = (t, f) => { $('merr').textContent = t; f?.focus(); };
    const cents = Core.parseMoney($('mcents').value);
    if (!cents) return fail('Escreve um valor maior do que zero, por exemplo 25,50.', $('mcents'));
    const doc = Core.clean({
      kind: 'move', cents, note: $('mnote').value, at: prev ? prev.at : Date.now(),
      from: mode === 'add' ? EXT : $('mfrom').value, to: mode === 'spend' ? EXT : $('mto').value,
      date: dateTouched ? $('mdate').value : today,
    });
    if (!doc) return $('mfrom').value === $('mto').value && mode === 'shift' ? fail('Escolhe dois sítios diferentes.', $('mto')) : fail('Escolhe uma data.', $('mdate'));
    if (doc.date > today) return fail('A data não pode ser no futuro.', $('mdate'));
    fresh = id || newId();
    const err = commit([{ id: fresh, doc }], id ? 'Movimento alterado' : { add: `Adicionaste ${euro(cents)}`, spend: `Gastaste ${euro(cents)}`, shift: `Moveste ${euro(cents)}` }[mode]);
    if (err) { fresh = null; return fail(err, $('mcents')); }
    burstFrom($('mok'), mode === 'spend' ? 5 : 14);
    close($('mdlg'));
  });
  $('mdel').onclick = () => {
    const err = commit([{ id: editing.id, doc: null }], 'Movimento apagado');
    if (err) $('merr').textContent = 'Não dá para apagar. ' + err; else close($('mdlg'));
  };

  /* ---------- Janela de cofre ---------- */

  $('pcolors').append(...['Azul', 'Laranja', 'Turquesa', 'Amarelo', 'Rosa', 'Verde', 'Violeta', 'Vermelho'].map((n, i) => {
    const l = el('label'), r = el('input');
    Object.assign(r, { type: 'radio', name: 'color', id: 'color' + i, value: i, title: n, ariaLabel: n });
    r.style.setProperty('--c', `var(--c${i})`);
    l.append(r);
    return l;
  }));

  function openPot(id, name) {
    const p = id && docs.get(id), pots = Core.pots(docs);
    if (id && !p) return;
    editing = { type: 'pot', id };
    $('ptitle').textContent = p ? 'Editar cofre' : 'Criar cofre';
    $('pok').textContent = p ? 'Guardar' : 'Criar cofre';
    $('pname').value = p ? p.name : name || '';
    $('pgoal').value = p?.goal ? typed(p.goal) : '';
    const used = pots.map(q => q.color), open = [...Array(Core.COLORS).keys()].find(c => !used.includes(c));
    $('color' + (p ? p.color : open ?? pots.length % Core.COLORS)).checked = true;
    $('pdel').hidden = !p; $('perr').textContent = '';
    $('pdlg').showModal();
    $(name ? 'pgoal' : 'pname').focus();
  }
  $('pform').addEventListener('submit', e => {
    e.preventDefault();
    if (!editing) return;
    const id = editing.id, prev = id && docs.get(id), raw = $('pgoal').value.trim(), goal = raw ? Core.parseMoney(raw) : 0;
    const fail = (t, f) => { $('perr').textContent = t; f.focus(); };
    if (!$('pname').value.trim()) return fail('Dá um nome ao cofre.', $('pname'));
    if (goal === null) return fail('Escreve o objetivo em euros, por exemplo 1500.', $('pgoal'));
    const doc = Core.clean({ kind: 'pot', name: $('pname').value, goal, color: Number($('pform').elements.color.value), at: prev ? prev.at : Date.now() });
    const err = commit([{ id: id || newId(), doc }], id ? 'Cofre alterado' : `Cofre criado: ${doc.name}`);
    if (err) return fail(err, $('pname'));
    close($('pdlg'));
  });
  $('pdel').onclick = () => { const id = editing.id; close($('pdlg')); askDelete(id); };

  /* ---------- Eliminar cofre ---------- */

  // O que lá está volta ao dinheiro livre. O nome fica guardado, para o histórico continuar a fazer sentido.
  let doomed = null;
  const plansOf = id => Core.plans(docs).filter(p => p.from === id || p.to === id);
  function askDelete(id) {
    const pot = docs.get(id), have = Core.balances(docs).get(id) || 0, n = plansOf(id).length;
    if (!pot || pot.gone) return;
    doomed = id;
    $('dtitle').textContent = `Eliminar “${pot.name}”?`;
    $('dtext').textContent = (have ? `Não perdes dinheiro: ${euro(have)} voltam ao dinheiro livre.` : 'Este cofre está vazio.')
      + (n ? ` ${n === 1 ? 'O valor mensal ligado a este cofre também é eliminado' : `Os ${n} valores mensais ligados a este cofre também são eliminados`}.` : '');
    $('derr').textContent = '';
    $('ddlg').showModal();
  }
  $('dform').addEventListener('submit', e => {
    e.preventDefault();
    const id = doomed, pot = docs.get(id), have = Core.balances(docs).get(id) || 0, ops = [];
    if (!pot || pot.gone) return close($('ddlg'));
    if (have) ops.push({ id: newId(), doc: { kind: 'move', from: id, to: MAIN, cents: have, note: 'Cofre eliminado', date: Core.day(new Date()), at: Date.now() } });
    ops.push({ id, doc: { ...pot, gone: true } }, ...plansOf(id).map(p => ({ id: p.id, doc: null })));
    const err = commit(ops, have ? `Cofre eliminado. ${euro(have)} voltaram ao dinheiro livre` : 'Cofre eliminado');
    if (err) $('derr').textContent = err; else close($('ddlg'));
  });

  /* ---------- Janela de valor mensal ---------- */

  const planMode = () => $('rform').elements.mode.value;
  function openPlan(id) {
    const p = id && docs.get(id), pots = Core.pots(docs);
    if (id && !p) return;
    editing = { type: 'plan', id };
    const places = [[MAIN, 'Dinheiro livre'], ...pots.map(q => [q.id, q.name])];
    fillSelect($('rfrom'), places, p && p.from !== EXT ? p.from : MAIN);
    fillSelect($('rto'), places, p && p.to !== EXT ? p.to : MAIN);
    for (const r of $('rform').elements.mode) {
      r.checked = r.value === (!p || p.from === EXT ? 'add' : p.to === EXT ? 'spend' : 'shift');
      r.disabled = r.value === 'shift' && !pots.length;
    }
    $('rtitle').textContent = p ? 'Editar valor mensal' : 'Criar valor mensal';
    $('rok').textContent = p ? 'Guardar' : 'Criar';
    $('rcents').value = p ? typed(p.cents) : '';
    $('rname').value = p ? p.name : '';
    $('rdate').value = p ? p.next : Core.day(new Date());
    $('rdlabel').textContent = p ? 'Próxima vez' : 'Primeira vez';
    $('rdel').hidden = !p; $('rerr').textContent = '';
    planFields();
    $('rdlg').showModal();
    $('rcents').focus();
  }
  function planFields() {
    const mode = planMode(), date = $('rdate').value;
    $('lrfrom').hidden = mode === 'add'; $('lrto').hidden = mode === 'spend';
    $('rname').placeholder = { add: 'Ordenado', spend: 'Renda, telemóvel, ginásio', shift: 'Poupança' }[mode];
    $('rhint').textContent = date ? `Repete-se todos os meses no dia ${planDay(date)}.` : '';
  }
  // Mantém o dia 31 de um valor que em fevereiro calhou a 28, se a data não foi mexida.
  function planDay(date) { const p = docs.get(editing?.id); return p && p.next === date ? p.day : Number(date.slice(8)); }
  $('rform').addEventListener('change', e => {
    if (e.target.name === 'mode' && planMode() === 'shift' && $('rfrom').value === $('rto').value) { $('rfrom').value = MAIN; $('rto').value = Core.pots(docs)[0].id; }
    planFields();
  });
  $('rform').addEventListener('submit', e => {
    e.preventDefault();
    if (!editing) return;
    const id = editing.id || newId(), prev = docs.get(id), mode = planMode(), today = Core.day(new Date()), next = $('rdate').value;
    const fail = (t, f) => { $('rerr').textContent = t; f.focus(); };
    const cents = Core.parseMoney($('rcents').value), from = mode === 'add' ? EXT : $('rfrom').value, to = mode === 'spend' ? EXT : $('rto').value;
    if (!cents) return fail('Escreve um valor maior do que zero, por exemplo 25,50.', $('rcents'));
    if (!$('rname').value.trim()) return fail('Dá um nome a este valor.', $('rname'));
    if (from === to) return fail('Escolhe dois sítios diferentes.', $('rto'));
    if (!next) return fail('Escolhe uma data.', $('rdate'));
    if (next < today && next !== prev?.next) return fail('Escolhe hoje ou uma data futura.', $('rdate'));
    const doc = Core.clean({ kind: 'plan', name: $('rname').value, from, to, cents, day: planDay(next), next, at: prev ? prev.at : Date.now() });
    if (!doc) return fail('Escolhe uma data válida.', $('rdate'));
    const plan = [{ id, doc }], d = Core.due(Core.apply(docs, plan).docs, today);
    blocked = d.blocked;
    const err = commit([...plan, ...d.ops], (prev ? 'Valor mensal alterado' : 'Valor mensal criado') + (d.count ? ' e registado' : ''));
    if (err) return fail(err, $('rcents'));
    close($('rdlg'));
  });
  $('rdel').onclick = () => {
    commit([{ id: editing.id, doc: null }], 'Valor mensal apagado. O que já foi registado fica');
    close($('rdlg'));
  };

  /* ---------- Botões ---------- */

  function close(d) { d.close(); }
  for (const d of [$('mdlg'), $('pdlg'), $('rdlg'), $('ddlg'), $('ldlg')]) {
    d.addEventListener('close', () => { editing = null; });
    d.addEventListener('pointerdown', e => { if (e.target === d) close(d); });
    d.querySelector('[data-close]').onclick = () => close(d);
  }
  $('add').onclick = () => openMove({ mode: 'add' });
  $('spend').onclick = () => openMove({ mode: 'spend' });
  $('shift').onclick = () => Core.pots(docs).length ? openMove({ mode: 'shift' }) : openPot();
  $('newpot').onclick = () => openPot();
  $('newplan').onclick = () => openPlan();
  $('ideas').append(...['Férias', 'Emergência', 'Carro', 'Casa', 'Prendas'].map(n => { const b = el('button', '', n); b.type = 'button'; b.onclick = () => ready && openPot(null, n); return b; }));
  $('range').onclick = e => { const n = Number(e.target.dataset.n); if (n) { range = n; remember('range', n); renderChart(); } };
  $('search').oninput = $('only').onchange = () => { shown = 40; renderMoves(); };
  $('more').onclick = () => { shown += 100; renderMoves(); };
  $('status').onclick = () => store?.retry();

  $('save').onclick = async () => {
    const data = JSON.stringify({ gestor: 1, docs: Object.fromEntries(docs) }, null, 1), filename = `gestor-${Core.day(new Date())}.json`;
    if (self.claude?.use) {
      const d = await claude.use('downloads');
      if (!d) return toast('Não dá para guardar cópias aqui.');
      try { await d.save({ filename, data }); toast('Cópia guardada'); } catch (e) { if (e?.code !== 'declined') toast('A cópia não foi guardada.'); }
      return;
    }
    const a = el('a'); a.href = URL.createObjectURL(new Blob([data], { type: 'application/json' })); a.download = filename; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };
  $('load').onclick = () => $('file').click();
  $('file').onchange = async e => {
    const f = e.target.files[0];
    e.target.value = '';
    if (!f) return;
    let next;
    try {
      const j = JSON.parse(await f.text());
      if (j.gestor !== 1) throw 0;
      next = Object.entries(j.docs).filter(([id]) => /^[\w-]{1,60}$/.test(id)).map(([id, d]) => ({ id, doc: Core.clean(d) })).filter(o => o.doc);
    } catch { return toast('Esse ficheiro não é uma cópia do gestor.'); }
    const keep = new Set(next.map(o => o.id));
    const err = commit([...[...docs.keys()].filter(id => !keep.has(id)).map(id => ({ id, doc: null })), ...next], 'Cópia reposta');
    if (err) toast('A cópia não bate certo. ' + err);
  };

  const repaint = () => requestAnimationFrame(() => { Water.repaint(); showMode(); });
  new MutationObserver(repaint).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', repaint);

  /* ---------- Arranque ---------- */

  // Se a página for atualizada com uma janela aberta, volta a abri-la com o que estava escrito.
  const FIELDS = { move: ['mcents', 'mfrom', 'mto', 'mnote', 'mdate'], pot: ['pname', 'pgoal'], plan: ['rcents', 'rname', 'rfrom', 'rto', 'rdate'] };
  let restore = null;
  self.claude?.hot?.snapshot?.(() => editing ? { editing, dateTouched, color: $('pform').elements.color.value, planMode: planMode(), v: FIELDS[editing.type].map(i => $(i).value) } : {});
  self.claude?.hot?.ready?.(d => { restore = d?.editing ? d : null; if (ready) reopen(); });
  function reopen() {
    const d = restore;
    restore = null;
    if (!d || editing) return;
    if (d.editing.type === 'move') openMove(d.editing); else if (d.editing.type === 'plan') openPlan(d.editing.id); else openPot(d.editing.id);
    if (!editing) return;
    FIELDS[d.editing.type].forEach((i, k) => { $(i).value = d.v[k]; });
    if (d.editing.type === 'pot') $('color' + d.color).checked = true;
    if (d.editing.type === 'plan') { $('rform').elements.mode.value = d.planMode; planFields(); }
    dateTouched = d.dateTouched;
  }

  const enable = () => { for (const i of ['add', 'spend', 'shift', 'newpot', 'newplan', 'load']) $(i).disabled = !store; };
  let sure = false;
  function start() {
    enable();
    if (!store) return;
    if (sure) postDue();
    reopen();
  }
  // Uma página deixada aberta de um dia para o outro também regista o que chegou.
  document.addEventListener('visibilitychange', () => { if (!document.hidden && ready && sure && !editing) postDue(); });

  function onData(raw, certain) {
    const first = certain && !sure;
    sure = certain;
    const next = new Map();
    for (const [id, d] of raw) { const c = Core.clean(d); if (c) next.set(id, c); }
    // O eco do que acabámos de gravar não traz nada de novo: redesenhar cortava a animação.
    const same = ready && next.size === docs.size && [...next].every(([id, d]) => JSON.stringify(d) === JSON.stringify(Core.clean(docs.get(id))));
    if (same) { if (first) start(); return; }
    const opening = !ready;
    docs = next; ready = true;
    render();
    if (opening || first) start();
  }
  function onStatus(kind, text) { $('status').textContent = kind === 'retry' ? text + '. Tentar de novo' : text; $('status').disabled = kind !== 'retry'; }

  /* ---------- Conta ---------- */

  // Pergunta com duas respostas. Fechar a janela conta como a segunda, que tem de ser a que não estraga nada.
  function ask(title, text, yes, no) {
    return new Promise(done => {
      const d = $('adlg');
      let answer = false;
      $('atitle').textContent = title; $('atext').textContent = text; $('ayes').textContent = yes; $('ano').textContent = no;
      $('ano').onclick = () => d.close();
      $('aform').onsubmit = e => { e.preventDefault(); answer = true; d.close(); };
      d.addEventListener('close', () => done(answer), { once: true });
      d.showModal();
    });
  }
  const account = {
    askJoin: n => ask('Juntar os dados deste browser?', `A tua conta já tem dados, e neste browser há mais ${n === 1 ? '1 registo' : n + ' registos'} que lá não estão.\n\nSe não juntares, ficam só neste browser e voltas a vê-los quando saíres da conta.`, 'Juntar à conta', 'Não juntar'),
    onMoved: () => toast('O que tinhas neste browser já está na tua conta'),
  };
  function showAccount() {
    const b = $('account');
    b.hidden = !Cloud.on;
    if (b.hidden) return;
    if (store?.signOut) {
      b.textContent = 'Conta';
      b.onclick = async () => {
        if (await ask('A tua conta', `Entraste como ${store.email}.\n\nOs teus dados estão online. Para os veres noutro aparelho, abre lá este site e entra com a mesma conta.`, 'Sair da conta', 'Fechar')) leave();
      };
      return;
    }
    b.onclick = () => {
      Cloud.load().catch(() => {}); // adianta o carregamento enquanto a pessoa escreve
      $('lpass').value = $('lerr').textContent = '';
      loginMode();
      $('ldlg').showModal();
    };
  }
  const creating = () => $('lform').elements.mode.value === 'new';
  function loginMode() {
    const c = creating();
    $('lok').textContent = c ? 'Criar conta' : 'Entrar';
    $('lpass').autocomplete = c ? 'new-password' : 'current-password';
    $('lhint').textContent = c ? 'Pelo menos 8 caracteres. Usa um e-mail teu, porque é por lá que recuperas a palavra-passe.' : '';
    $('lforgot').hidden = c;
    $('lerr').textContent = '';
  }
  for (const r of $('lform').elements.mode) r.onchange = loginMode;
  const loginBusy = on => { for (const i of ['lok', 'lforgot']) $(i).disabled = on; };
  const loginMail = () => { const m = $('lmail').value.trim(); return /^\S+@\S+\.\S+$/.test(m) ? m : ''; };
  $('lform').onsubmit = async e => {
    e.preventDefault();
    const mail = loginMail(), pass = $('lpass').value;
    if (!mail) { $('lerr').textContent = 'Escreve o teu e-mail.'; return $('lmail').focus(); }
    if (!pass || (creating() && pass.length < 8)) { $('lerr').textContent = pass ? 'A palavra-passe precisa de pelo menos 8 caracteres.' : 'Escreve a palavra-passe.'; return $('lpass').focus(); }
    $('lerr').textContent = '';
    loginBusy(true);
    const err = await Cloud.signIn(mail, pass, creating());
    if (err) { loginBusy(false); $('lerr').textContent = err; }
  };
  $('lforgot').onclick = async () => {
    const mail = loginMail();
    if (!mail) { $('lerr').textContent = 'Escreve primeiro o teu e-mail.'; return $('lmail').focus(); }
    loginBusy(true);
    const err = await Cloud.forgot(mail);
    loginBusy(false);
    $('lerr').textContent = err || '';
    if (!err) $('lhint').textContent = `Se houver uma conta com ${mail}, vais receber um e-mail para escolher outra palavra-passe. Vê também o spam.`;
  };
  async function leave() {
    onStatus('busy', 'A sair');
    if (await store.signOut()) return;
    if (!await ask('Sair sem guardar?', 'Há mudanças que ainda não chegaram à tua conta porque estás sem internet. Se saíres agora, perdem-se.', 'Sair e perder', 'Ficar')) return onStatus('ok', 'Sem internet. Segue para a conta quando voltar');
    store.signOut(true);
  }

  render();
  openStore(onData, onStatus, account).then(s => {
    store = s;
    showAccount();
    if (ready) start();
  });
}
