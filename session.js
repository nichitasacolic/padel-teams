/* Padel Teams: game rules for one session of 8 players on 2 courts.
   Pure functions, no page code, so they run in the browser and in Node tests.

   Formats
   - hybrid:    rounds 1-7 Americano at 16 points, then rounds 8-9 finals at 20 points.
                After round 7 the top 4 play on court 1 (places 1-4), the bottom 4 on court 2 (places 5-8).
   - americano: rounds 1-7 Americano at 24 points, nothing after.

   In rounds 1-7 every player partners each other player once and faces each other player twice.
   A match is played to a fixed number of points; the two teams' scores add up to it. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.PadelSession = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const PLAYERS = 8;

  const FORMATS = {
    hybrid: { key: 'hybrid', label: 'Americano + finals', rounds: 9, points: 16, finalPoints: 20, finals: true },
    americano: { key: 'americano', label: 'Americano', rounds: 7, points: 24, finalPoints: 0, finals: false },
  };

  // Slots 0-7. Each round: [court 1 match, court 2 match], each match: [team A, team B].
  const SCHEDULE = [
    [[[0, 1], [2, 3]], [[4, 5], [6, 7]]],
    [[[0, 2], [4, 6]], [[1, 3], [5, 7]]],
    [[[0, 3], [4, 7]], [[1, 2], [5, 6]]],
    [[[0, 4], [1, 5]], [[2, 6], [3, 7]]],
    [[[0, 5], [2, 7]], [[1, 4], [3, 6]]],
    [[[0, 6], [3, 5]], [[1, 7], [2, 4]]],
    [[[0, 7], [1, 6]], [[2, 5], [3, 4]]],
  ];

  const ID_RE = /^[a-z0-9]{1,16}$/;

  function shuffle(list, rand) {
    const out = list.slice();
    for (let i = out.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      [out[i], out[j]] = [out[j], out[i]];
    }
    return out;
  }

  /* Start a session. players: 8 {id, name}. The draw order is random. */
  function createSession(players, formatKey, opts = {}) {
    const format = FORMATS[formatKey];
    if (!format) return { error: 'format' };
    if (!Array.isArray(players) || players.length !== PLAYERS) return { error: 'count' };
    const drawn = shuffle(players.map((p) => ({ id: p.id, name: p.name })), opts.rand || Math.random);
    const id = (slot) => drawn[slot].id;
    const rounds = SCHEDULE.map((round, r) => ({
      n: r + 1,
      phase: 1,
      points: format.points,
      matches: round.map(([a, b], m) => ({ court: m + 1, a: a.map(id), b: b.map(id), sa: null })),
    }));
    return {
      session: {
        v: 1,
        format: format.key,
        players: drawn,
        rounds,
        current: 0,
        brackets: null,
        startedAt: opts.now || Date.now(),
      },
    };
  }

  const fmt = (s) => FORMATS[s.format];
  const scoreB = (match, points) => (match.sa == null ? null : points - match.sa);
  const roundDone = (round) => round.matches.every((m) => m.sa != null);

  /* Set team A's score (team B gets the rest). null clears it. Returns a new session. */
  function setScore(session, roundIndex, matchIndex, sa) {
    const round = session.rounds[roundIndex];
    if (!round || !round.matches[matchIndex]) return session;
    let value = null;
    if (sa != null && sa !== '') {
      const n = Math.round(Number(sa));
      if (!Number.isFinite(n)) return session;
      value = Math.min(round.points, Math.max(0, n));
    }
    const rounds = session.rounds.map((r, i) => (i !== roundIndex ? r : {
      ...r,
      matches: r.matches.map((m, j) => (j !== matchIndex ? m : { ...m, sa: value })),
    }));
    return { ...session, rounds };
  }

  /* Points, wins and games for each player over the given rounds (default: all). */
  function tally(session, roundCount = session.rounds.length) {
    const t = new Map(session.players.map((p, seed) => [p.id, { id: p.id, name: p.name, seed, points: 0, wins: 0, played: 0 }]));
    session.rounds.slice(0, roundCount).forEach((round) => {
      round.matches.forEach((m) => {
        if (m.sa == null) return;
        const sb = scoreB(m, round.points);
        const add = (ids, mine, theirs) => ids.forEach((id) => {
          const row = t.get(id);
          row.points += mine;
          row.played += 1;
          if (mine > theirs) row.wins += 1;
        });
        add(m.a, m.sa, sb);
        add(m.b, sb, m.sa);
      });
    });
    return t;
  }

  const byStanding = (x, y) => y.points - x.points || y.wins - x.wins || x.seed - y.seed;

  /* Everyone, best first. */
  function standings(session, roundCount) {
    return Array.from(tally(session, roundCount).values()).sort(byStanding);
  }

  const samePair = (p, q) => (p[0] === q[0] && p[1] === q[1]) || (p[0] === q[1] && p[1] === q[0]);

  /* The next round's match for 4 players ranked best first: 1+4 vs 2+3,
     or 1+3 vs 2+4 when that would repeat a team from the round before. */
  function bracketMatch(ranked, court, previous) {
    let a = [ranked[0], ranked[3]];
    let b = [ranked[1], ranked[2]];
    if (previous && (samePair(a, previous.a) || samePair(a, previous.b))) {
      a = [ranked[0], ranked[2]];
      b = [ranked[1], ranked[3]];
    }
    return { court, a, b, sa: null };
  }

  const isLast = (s) => s.current >= fmt(s).rounds - 1;

  /* Can the group move on from the round they are looking at? */
  function canAdvance(session) {
    return !isLast(session) && roundDone(session.rounds[session.current]);
  }

  /* Go to the next round, making the finals rounds when they are first needed. */
  function advance(session) {
    if (!canAdvance(session)) return session;
    const next = session.current + 1;
    if (session.rounds[next]) return { ...session, current: next };

    const format = fmt(session);
    const prev = session.rounds[session.current];
    let brackets = session.brackets;
    let matches;
    if (!brackets) {
      // Lock the two groups from the standings after round 7.
      const ids = standings(session, SCHEDULE.length).map((p) => p.id);
      brackets = { 1: ids.slice(0, 4), 2: ids.slice(4) };
      matches = [bracketMatch(brackets[1], 1, null), bracketMatch(brackets[2], 2, null)];
    } else {
      const t = tally(session);
      matches = [1, 2].map((court) => {
        const ranked = brackets[court].slice().sort((x, y) => byStanding(t.get(x), t.get(y)));
        return bracketMatch(ranked, court, prev.matches.find((m) => m.court === court));
      });
    }
    const round = { n: next + 1, phase: 2, points: format.finalPoints, matches };
    return { ...session, brackets, rounds: session.rounds.concat([round]), current: next };
  }

  /* Look at a round that already exists (to check or fix a score). */
  function goTo(session, index) {
    if (index < 0 || index >= session.rounds.length || index === session.current) return session;
    return { ...session, current: index };
  }

  function finished(session) {
    return session.rounds.length === fmt(session).rounds && session.rounds.every(roundDone);
  }

  /* Final places 1-8. With finals, court 1 players take places 1-4, court 2 players 5-8,
     each group ordered by all their points. */
  function finalRanking(session) {
    const all = standings(session);
    if (!session.brackets) return all.map((p, i) => ({ ...p, place: i + 1 }));
    const top = all.filter((p) => session.brackets[1].includes(p.id));
    const rest = all.filter((p) => session.brackets[2].includes(p.id));
    return top.concat(rest).map((p, i) => ({ ...p, place: i + 1 }));
  }

  /* Check a stored session; anything broken gives null. */
  function readSession(raw) {
    try {
      if (!raw || raw.v !== 1 || !FORMATS[raw.format]) return null;
      const format = FORMATS[raw.format];
      if (!Array.isArray(raw.players) || raw.players.length !== PLAYERS) return null;
      const players = raw.players.map((p) => ({ id: String(p.id), name: String(p.name).slice(0, 40) }));
      const ids = new Set(players.map((p) => p.id));
      if (ids.size !== PLAYERS || players.some((p) => !ID_RE.test(p.id) || !p.name)) return null;
      if (!Array.isArray(raw.rounds) || raw.rounds.length < SCHEDULE.length || raw.rounds.length > format.rounds) return null;
      const rounds = raw.rounds.map((r, i) => {
        const phase = i < SCHEDULE.length ? 1 : 2;
        const points = phase === 1 ? format.points : format.finalPoints;
        if (!Array.isArray(r.matches) || r.matches.length !== 2) throw new Error('round');
        const matches = r.matches.map((m, j) => {
          const team = (x) => {
            if (!Array.isArray(x) || x.length !== 2 || !x.every((id) => ids.has(id))) throw new Error('team');
            return x.slice();
          };
          const sa = m.sa == null ? null : Math.min(points, Math.max(0, Math.round(Number(m.sa))));
          if (sa != null && !Number.isFinite(sa)) throw new Error('score');
          return { court: j + 1, a: team(m.a), b: team(m.b), sa };
        });
        return { n: i + 1, phase, points, matches };
      });
      let brackets = null;
      if (raw.brackets) {
        const g = (x) => {
          if (!Array.isArray(x) || x.length !== 4 || !x.every((id) => ids.has(id))) throw new Error('bracket');
          return x.slice();
        };
        brackets = { 1: g(raw.brackets[1]), 2: g(raw.brackets[2]) };
      }
      if (rounds.length > SCHEDULE.length && !brackets) return null;
      const current = Math.min(rounds.length - 1, Math.max(0, Number(raw.current) | 0));
      return { v: 1, format: format.key, players, rounds, current, brackets, startedAt: Number(raw.startedAt) || 0 };
    } catch {
      return null;
    }
  }

  return {
    PLAYERS, FORMATS, SCHEDULE,
    createSession, setScore, scoreB, roundDone, standings, canAdvance, advance, goTo,
    finished, finalRanking, readSession,
  };
});
