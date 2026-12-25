const test = require('node:test');
const assert = require('node:assert/strict');
const C = require('../core.js');

const move = (from, to, cents, date = '2026-01-10') => ({ kind: 'move', from, to, cents, note: '', date, at: 1 });
const pot = (name, more) => ({ kind: 'pot', name, goal: 0, color: 0, at: 1, ...more });

test('lê valores escritos à portuguesa', () => {
  const ok = { '12': 1200, '12,5': 1250, '12.50': 1250, '1.234,56': 123456, '1 234,56 €': 123456, '1.500': 150000, ',5': 50, '0,07': 7, '1234,56': 123456 };
  for (const [t, c] of Object.entries(ok)) assert.equal(C.parseMoney(t), c, t);
  for (const t of ['', ',', '.', 'abc', '-5', '1,234', '1,2,3', '12.3.4', '1e5', '99999999999999']) assert.equal(C.parseMoney(t), null, t);
});

test('o dinheiro passa entre sítios sem se perder', () => {
  const docs = new Map([['p', pot('Férias')], ['a', move('ext', 'main', 1000)], ['b', move('main', 'p', 400)], ['c', move('p', 'ext', 100)]]);
  assert.deepEqual([...C.balances(docs)], [['main', 600], ['p', 300]]);
  assert.equal(C.total(docs), 900);
  assert.equal(C.problem(docs), null);
});

test('recusa saldos negativos e dinheiro em cofres apagados', () => {
  const docs = new Map([['p', pot('Férias')], ['a', move('ext', 'main', 100)], ['b', move('main', 'p', 100)]]);
  assert.equal(C.problem(C.apply(docs, [{ id: 'a', doc: null }]).docs).why, 'short');
  assert.equal(C.problem(C.apply(docs, [{ id: 'p', doc: pot('Férias', { gone: true }) }]).docs).why, 'gone');
});

test('anular repõe tudo como estava', () => {
  const docs = new Map([['a', move('ext', 'main', 100)]]);
  const r = C.apply(docs, [{ id: 'a', doc: move('ext', 'main', 5) }, { id: 'b', doc: pot('X') }, { id: 'a', doc: null }]);
  assert.deepEqual([...r.docs.keys()], ['b']);
  assert.deepEqual(C.apply(r.docs, r.undo).docs, docs);
});

test('o histórico conta entradas e saídas, não trocas entre cofres', () => {
  const docs = new Map([['p', pot('X')], ['old', move('ext', 'main', 1000, '2025-12-01')], ['in', move('ext', 'main', 500, '2026-01-09')],
    ['mv', move('main', 'p', 300, '2026-01-09')], ['out', move('p', 'ext', 200, '2026-01-10')]]);
  const h = C.history(docs, 3, new Date(2026, 0, 10, 23, 30));
  assert.deepEqual(h, { entered: 500, left: 200, points: [{ date: '2026-01-08', cents: 1000 }, { date: '2026-01-09', cents: 1500 }, { date: '2026-01-10', cents: 1300 }] });
});

test('limpa registos estragados', () => {
  assert.equal(C.clean({ kind: 'move', from: 'main', to: 'main', cents: 1, date: '2026-01-01' }), null);
  assert.equal(C.clean({ kind: 'move', from: 'ext', to: 'main', cents: 1.5, date: '2026-01-01' }), null);
  assert.equal(C.clean({ kind: 'move', from: 'ext', to: 'main', cents: 1, date: 'ontem' }), null);
  assert.equal(C.clean({ kind: 'pot', name: '  ' }), null);
  assert.deepEqual(C.clean({ kind: 'pot', name: ' X ', goal: -1, color: 99, extra: 1 }), { kind: 'pot', name: 'X', goal: 0, color: 0, at: 0 });
});
