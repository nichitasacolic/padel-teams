const test = require('node:test');
const assert = require('node:assert/strict');
const Y = require('../sync.js');
const S = require('../session.js');

const p = (id, name, at) => ({ id, name, at });

test('adds from two phones at once both stay, in sign-in order', () => {
  const s = Y.replay([{ t: 'add', p: p('b1', 'Ben', 20) }, { t: 'add', p: p('a1', 'Ana', 10) }]);
  assert.deepEqual(s.players.map((x) => x.name), ['Ana', 'Ben']);
});

test('ops can be applied twice without harm', () => {
  const ops = [{ t: 'add', p: p('a1', 'Ana', 1) }, { t: 'add', p: p('a1', 'Ana', 1) }, { t: 'add', p: p('a2', 'ana', 2) }];
  assert.equal(Y.replay(ops).players.length, 1);
  const rm = [{ t: 'add', p: p('a1', 'Ana', 1) }, { t: 'rm', id: 'a1' }, { t: 'rm', id: 'a1' }];
  assert.equal(Y.replay(rm).players.length, 0);
});

test('undo puts a name back in its old place', () => {
  const ana = p('a1', 'Ana', 1);
  const ben = p('b1', 'Ben', 2);
  const cleo = p('c1', 'Cleo', 3);
  const s = Y.replay([{ t: 'restore', list: [ana, ben, cleo] }, { t: 'rm', id: 'b1' }, { t: 'restore', list: [ben] }]);
  assert.deepEqual(s.players.map((x) => x.name), ['Ana', 'Ben', 'Cleo']);
  assert.equal(Y.replay([{ t: 'restore', list: [ana] }, { t: 'clear' }]).players.length, 0);
});

test('a game, its scores and its end travel as ops', () => {
  const players = 'abcdefgh'.split('').map((c, i) => p(`p${c}`, c.toUpperCase(), i));
  const { session } = S.createSession(players, 'hybrid', { rand: () => 0.3 });
  let s = Y.replay([{ t: 'sess', s: JSON.parse(JSON.stringify(session)) }, { t: 'score', r: 0, m: 1, sa: 9 }]);
  assert.equal(s.session.rounds[0].matches[1].sa, 9);
  s = Y.apply(s, { t: 'score', r: 0, m: 1, sa: null });
  assert.equal(s.session.rounds[0].matches[1].sa, null);
  assert.equal(Y.apply(s, { t: 'score', r: 40, m: 0, sa: 3 }), s, 'unknown round is ignored');
  assert.equal(Y.apply(s, { t: 'sess', s: null }).session, null);
  assert.equal(Y.apply(s, { t: 'sess', s: { v: 9 } }).session, s.session, 'a broken game is ignored');
});

test('broken or hostile ops change nothing', () => {
  const s = Y.replay([{ t: 'add', p: p('a1', 'Ana', 1) }]);
  for (const op of [null, 'x', { t: 'nope' }, { t: 'add', p: { id: '<img>', name: 'X' } }, { t: 'restore', list: 'x' }, { t: 'score', r: 0, m: 0, sa: 4 }]) {
    assert.deepEqual(Y.apply(s, op), s);
  }
});
