// Regras do gestor, sem nada de ecrã. Os valores são sempre cêntimos inteiros.
//
// Um movimento leva dinheiro de um sítio para outro:
//   { kind: 'move', from, to, cents, note, date: 'AAAA-MM-DD', at: ms }
// 'ext' é o mundo lá fora, 'main' é o dinheiro livre, o resto são ids de cofres.
// Um cofre: { kind: 'pot', name, goal, color, at, gone? }
// Um valor mensal: { kind: 'plan', name, from, to, cents, day: 1 a 31, next: 'AAAA-MM-DD', at }
// 'next' é a próxima vez que tem de ser registado; avança um mês de cada vez.
(function (root, make) {
  if (typeof module === 'object') module.exports = make();
  else root.Core = make();
})(typeof self === 'undefined' ? this : self, function () {
  const EXT = 'ext', MAIN = 'main', COLORS = 8;
  const MAX = 1e11; // mil milhões de euros

  // "1.234,56", "1 234,56 €", "12.5" e "1.500" são todos aceites. Devolve cêntimos ou null.
  function parseMoney(text) {
    let s = String(text).replace(/[\s€]/g, '');
    if (s.includes(',')) {
      if (!/^(\d+|\d{1,3}(\.\d{3})+)?,\d{0,2}$/.test(s) || s === ',') return null;
      s = s.replace(/\./g, '').replace(',', '.');
    } else if (/^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, '');
    const m = /^(\d*)(?:\.(\d{0,2}))?$/.exec(s);
    if (!m || !(m[1] || m[2])) return null;
    const cents = Number(m[1] || 0) * 100 + Number((m[2] || '').padEnd(2, '0'));
    return cents <= MAX ? cents : null;
  }

  function day(d) {
    const p = n => String(n).padStart(2, '0');
    return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
  }

  // Lê um registo vindo de fora (base de dados, cópia de segurança). Devolve null se não servir.
  function clean(d) {
    if (!d || typeof d !== 'object') return null;
    const int = n => Number.isSafeInteger(n) && n >= 0 && n <= MAX;
    const at = Number.isFinite(d.at) ? d.at : 0;
    if (d.kind === 'pot') {
      if (typeof d.name !== 'string' || !d.name.trim()) return null;
      const pot = {
        kind: 'pot', name: d.name.trim().slice(0, 40), goal: int(d.goal) ? d.goal : 0,
        color: Number.isInteger(d.color) && d.color >= 0 && d.color < COLORS ? d.color : 0, at,
      };
      if (d.gone === true) pot.gone = true;
      return pot;
    }
    const place = p => typeof p === 'string' && p !== '';
    const flows = () => int(d.cents) && d.cents > 0 && place(d.from) && place(d.to) && d.from !== d.to;
    const date = s => /^\d{4}-\d{2}-\d{2}$/.test(s) && !isNaN(new Date(s + 'T12:00'));
    if (d.kind === 'plan') {
      if (!flows() || !date(d.next) || typeof d.name !== 'string' || !d.name.trim()) return null;
      const day = Number.isInteger(d.day) && d.day >= 1 && d.day <= 31 ? d.day : Number(d.next.slice(8));
      return { kind: 'plan', name: d.name.trim().slice(0, 40), from: d.from, to: d.to, cents: d.cents, day, next: d.next, at };
    }
    if (d.kind === 'move') {
      if (!flows() || !date(d.date)) return null;
      return {
        kind: 'move', from: d.from, to: d.to, cents: d.cents,
        note: typeof d.note === 'string' ? d.note.trim().slice(0, 80) : '', date: d.date, at,
      };
    }
    return null;
  }

  const entries = (docs, kind) => [...docs].filter(e => e[1].kind === kind).map(([id, d]) => ({ id, ...d }));
  const pots = docs => entries(docs, 'pot').filter(p => !p.gone).sort((a, b) => a.at - b.at);
  const moves = docs => entries(docs, 'move')
    .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : b.at - a.at));

  const plans = docs => entries(docs, 'plan').sort((a, b) => (a.next < b.next ? -1 : a.next > b.next ? 1 : a.at - b.at));

  // O mesmo dia no mês seguinte, ou o último dia se o mês for mais curto.
  function nextMonth(date, dayOfMonth) {
    const [y, m] = date.split('-').map(Number);
    return day(new Date(y, m, Math.min(dayOfMonth, new Date(y, m + 1, 0).getDate())));
  }

  // Quanto entra, sai e vai para cofres por mês.
  function monthly(docs) {
    const s = { entered: 0, left: 0, saved: 0 };
    for (const p of plans(docs)) s[p.from === EXT ? 'entered' : p.to === EXT ? 'left' : 'saved'] += p.cents;
    return s;
  }

  // Os valores mensais que já deviam estar registados até hoje, por ordem de data e com as
  // entradas primeiro. O que não tem dinheiro que chegue fica em 'blocked' e não avança.
  // O id de cada movimento depende só do valor e do mês: dois aparelhos nunca registam a dobrar.
  function due(docs, today) {
    const ops = [], blocked = new Set();
    let count = 0;
    for (;;) {
      const p = plans(docs).filter(p => p.next <= today && !blocked.has(p.id))
        .sort((a, b) => (a.next < b.next ? -1 : a.next > b.next ? 1 : (b.from === EXT) - (a.from === EXT)))[0];
      if (!p) return { ops, blocked, count };
      const { id, ...plan } = p, moveId = `r-${id}-${p.next.slice(0, 7)}`, step = [];
      if (!docs.has(moveId)) step.push({ id: moveId, doc: { kind: 'move', from: p.from, to: p.to, cents: p.cents, note: p.name, date: p.next, at: p.at } });
      step.push({ id, doc: { ...plan, next: nextMonth(p.next, p.day) } });
      const r = apply(docs, step);
      if (step.length > 1 && problem(r.docs)) { blocked.add(id); continue; }
      docs = r.docs; ops.push(...step); count += step.length - 1;
    }
  }

  function balances(docs) {
    const b = new Map([[MAIN, 0]]);
    const add = (k, n) => { if (k !== EXT) b.set(k, (b.get(k) || 0) + n); };
    for (const d of docs.values()) if (d.kind === 'move') { add(d.from, -d.cents); add(d.to, d.cents); }
    return b;
  }

  const total = docs => [...balances(docs).values()].reduce((a, n) => a + n, 0);

  // Diz se as contas batem certo: null, ou o primeiro problema { why, place, cents }.
  function problem(docs) {
    for (const [place, cents] of balances(docs)) {
      if (cents < 0) return { why: 'short', place, cents };
      const pot = docs.get(place);
      if (place !== MAIN && cents > 0 && (!pot || pot.gone)) return { why: 'gone', place, cents };
    }
    return null;
  }

  // Aplica [{ id, doc }] (doc null apaga) e devolve o novo mapa e o que é preciso para anular.
  function apply(docs, ops) {
    const next = new Map(docs), undo = [];
    for (const { id, doc } of ops) {
      undo.unshift({ id, doc: next.get(id) || null });
      if (doc) next.set(id, doc); else next.delete(id);
    }
    return { docs: next, undo };
  }

  // Total no fim de cada um dos últimos n dias, e o que entrou e saiu nesse período.
  function history(docs, n, now) {
    const days = [], change = new Map();
    for (let i = n - 1; i >= 0; i--) days.push(day(new Date(now.getFullYear(), now.getMonth(), now.getDate() - i)));
    let sum = 0, entered = 0, left = 0;
    for (const d of docs.values()) {
      if (d.kind !== 'move' || (d.from !== EXT && d.to !== EXT)) continue;
      const n = d.to === EXT ? -d.cents : d.cents;
      if (d.date < days[0]) { sum += n; continue; }
      change.set(d.date, (change.get(d.date) || 0) + n);
      if (d.date <= days[days.length - 1]) n > 0 ? entered += n : left -= n;
    }
    return { entered, left, points: days.map(date => ({ date, cents: sum += change.get(date) || 0 })) };
  }

  return { EXT, MAIN, COLORS, parseMoney, day, clean, pots, moves, plans, nextMonth, monthly, due, balances, total, problem, apply, history };
});
