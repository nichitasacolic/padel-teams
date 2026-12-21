const test = require('node:test');
const assert = require('node:assert/strict');
const S = require('../session.js');

const names = ['Ana', 'Ben', 'Cleo', 'Dan', 'Eva', 'Finn', 'Gia', 'Hugo'];
const players = names.map((name, i) => ({ id: `p${i}`, name }));
const fixedRand = () => 0.5;

const key = (a, b) => [a, b].sort().join('+');

test('rounds 1-7: everyone partners each other player once and faces each twice', () => {
  const partners = new Map();
  const opponents = new Map();
  S.SCHEDULE.forEach((round) => {
    const seen = round.flat(2);
    assert.equal(new Set(seen).size, 8, 'all 8 play every round, nobody sits out');
    round.forEach(([a, b]) => {
      [a, b].forEach(([x, y]) => partners.set(key(x, y), (partners.get(key(x, y)) || 0) + 1));
      a.forEach((x) => b.forEach((y) => opponents.set(key(x, y), (opponents.get(key(x, y)) || 0) + 1)));
    });
  });
  assert.equal(partners.size, 28);
  assert.ok([...partners.values()].every((n) => n === 1));
  assert.equal(opponents.size, 28);
  assert.ok([...opponents.values()].every((n) => n === 2));
});

test('createSession needs 8 players and a known format', () => {
  assert.equal(S.createSession(players.slice(0, 7), 'hybrid').error, 'count');
  assert.equal(S.createSession(players, 'nope').error, 'format');
  const { session } = S.createSession(players, 'hybrid', { rand: fixedRand });
  assert.equal(session.rounds.length, 7);
  assert.equal(session.rounds[0].points, 16);
  assert.equal(S.createSession(players, 'americano').session.rounds[0].points, 24);
});

test('scores: team B gets the rest, values are kept in range', () => {
  let { session } = S.createSession(players, 'hybrid', { rand: fixedRand });
  session = S.setScore(session, 0, 0, 10);
  const m = session.rounds[0].matches[0];
  assert.equal(S.scoreB(m, 16), 6);
  assert.equal(S.setScore(session, 0, 0, 99).rounds[0].matches[0].sa, 16);
  assert.equal(S.setScore(session, 0, 0, -3).rounds[0].matches[0].sa, 0);
  assert.equal(S.setScore(session, 0, 0, null).rounds[0].matches[0].sa, null);
  assert.equal(S.canAdvance(session), false, 'court 2 not scored yet');
  session = S.setScore(session, 0, 1, 8);
  assert.equal(S.canAdvance(session), true);
});

function playAll(session, scoreFor) {
  let s = session;
  for (;;) {
    const r = s.current;
    s.rounds[r].matches.forEach((m, j) => { s = S.setScore(s, r, j, scoreFor(s, m, r)); });
    if (!S.canAdvance(s)) return s;
    s = S.advance(s);
  }
}

test('hybrid: finals split top 4 and bottom 4, places follow the courts', () => {
  const { session } = S.createSession(players, 'hybrid', { rand: fixedRand });
  // The team holding the lower-numbered player always wins 12-4 in rounds 1-7,
  // and in the finals team A always wins.
  const rank = (id) => Number(id.slice(1));
  const done = playAll(session, (s, m, r) => (r < 7 ? (Math.min(...m.a.map(rank)) < Math.min(...m.b.map(rank)) ? 12 : 4) : 15));
  assert.equal(done.rounds.length, 9);
  assert.ok(S.finished(done));
  assert.equal(done.rounds[7].points, 20);
  const after7 = S.standings(done, 7).map((p) => p.id);
  assert.deepEqual(done.brackets[1], after7.slice(0, 4));
  assert.deepEqual(done.brackets[2], after7.slice(4));
  // round 8: 1+4 vs 2+3 inside each group
  const top = done.brackets[1];
  assert.deepEqual(done.rounds[7].matches[0].a, [top[0], top[3]]);
  assert.deepEqual(done.rounds[7].matches[0].b, [top[1], top[2]]);
  // round 9 never repeats a team from round 8
  done.rounds[8].matches.forEach((m, i) => {
    const prev = done.rounds[7].matches[i];
    [m.a, m.b].forEach((t) => [prev.a, prev.b].forEach((p) => assert.notDeepEqual(t.slice().sort(), p.slice().sort())));
  });
  const final = S.finalRanking(done);
  assert.deepEqual(final.slice(0, 4).map((p) => p.id).sort(), top.slice().sort());
  assert.deepEqual(final.map((p) => p.place), [1, 2, 3, 4, 5, 6, 7, 8]);
  // finals do not change once made, even if an early score is fixed
  const fixed = S.setScore(done, 0, 0, 0);
  assert.deepEqual(fixed.brackets, done.brackets);
});

test('americano: 7 rounds and done', () => {
  const { session } = S.createSession(players, 'americano', { rand: fixedRand });
  const done = playAll(session, () => 12);
  assert.equal(done.rounds.length, 7);
  assert.ok(S.finished(done));
  assert.equal(done.brackets, null);
  assert.equal(S.standings(done)[0].points, 7 * 12);
});

test('goTo moves only between rounds that exist', () => {
  let { session } = S.createSession(players, 'hybrid', { rand: fixedRand });
  assert.equal(S.goTo(session, 3).current, 3);
  assert.equal(S.goTo(session, 8).current, 0);
});

test('readSession keeps a good session and drops broken ones', () => {
  const { session } = S.createSession(players, 'hybrid', { rand: fixedRand });
  const s = S.setScore(session, 0, 0, 9);
  assert.deepEqual(S.readSession(JSON.parse(JSON.stringify(s))), s);
  assert.equal(S.readSession(null), null);
  assert.equal(S.readSession({ ...s, v: 2 }), null);
  assert.equal(S.readSession({ ...s, players: s.players.slice(1) }), null);
  const bad = JSON.parse(JSON.stringify(s));
  bad.rounds[0].matches[0].a = ['p0', 'zz'];
  assert.equal(S.readSession(bad), null);
  const html = JSON.parse(JSON.stringify(s));
  html.players[0].id = '<img>';
  assert.equal(S.readSession(html), null);
});
