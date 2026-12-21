const test = require('node:test');
const assert = require('node:assert/strict');
const P = require('../list.js');

const add = (list, text, id) => P.addPlayer(list, text, { id, now: 1000 });

test('cleanName trims, joins spaces, drops hidden characters and caps the length', () => {
  assert.equal(P.cleanName('  Ana   Ruiz \n'), 'Ana Ruiz');
  assert.equal(P.cleanName('Ma\u200bx\u202e'), 'Max');
  assert.equal(P.cleanName('x'.repeat(40)).length, P.NAME_MAX);
  assert.equal(P.cleanName(null), '');
});

test('addPlayer puts the name at the end and leaves the old list alone', () => {
  const a = add([], 'Ana', 'a1');
  const b = add(a.list, 'Tom', 'b2');
  assert.deepEqual(b.list.map((p) => p.name), ['Ana', 'Tom']);
  assert.equal(a.list.length, 1);
  assert.deepEqual(b.player, { id: 'b2', name: 'Tom', at: 1000 });
});

test('addPlayer refuses empty names and the same name twice (case and accents ignored)', () => {
  const { list } = add([], 'José', 'a1');
  assert.equal(add(list, '   ', 'x1').error, 'empty');
  const dup = add(list, 'jose', 'x2');
  assert.equal(dup.error, 'duplicate');
  assert.equal(dup.name, 'José');
  assert.equal(dup.list, list);
});

test('addPlayer stops at the list limit', () => {
  let list = [];
  for (let i = 0; i < P.LIST_MAX; i++) list = add(list, `Player ${i}`, `p${i}`).list;
  assert.equal(add(list, 'One more', 'z9').error, 'full');
});

test('removePlayer and insertPlayer undo each other', () => {
  let list = [];
  for (const [name, id] of [['Ana', 'a'], ['Tom', 't'], ['Lea', 'l']]) list = add(list, name, id).list;
  const gone = P.removePlayer(list, 't');
  assert.deepEqual(gone.list.map((p) => p.name), ['Ana', 'Lea']);
  assert.equal(gone.index, 1);
  assert.deepEqual(P.insertPlayer(gone.list, gone.player, gone.index), list);
  // undo twice does not duplicate
  const back = P.insertPlayer(list, gone.player, gone.index);
  assert.equal(back.length, 3);
  assert.equal(P.removePlayer(list, 'nobody').player, null);
});

test('readList keeps good entries and drops broken or hostile ones', () => {
  const raw = [
    { id: 'a1', name: 'Ana', at: 5 },
    { id: 'a1', name: 'Copy of Ana id' },
    { id: 'BAD ID', name: 'Tom' },
    { id: 'b2', name: '<img src=x onerror=alert(1)>' },
    { id: 'c3', name: 'ana' },
    { id: 'd4', name: '' },
    null,
    'text',
    { id: 'e5', name: 'Lea', at: 'yesterday' },
  ];
  const list = P.readList(raw);
  assert.deepEqual(list.map((p) => p.id), ['a1', 'b2', 'e5']);
  assert.equal(list[2].at, null);
  // markup stays plain text: the page only ever writes names with textContent
  assert.equal(list[1].name, '<img src=x onerror=alert(1)>'.slice(0, P.NAME_MAX));
  assert.deepEqual(P.readList('not a list'), []);
});
