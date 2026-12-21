/* Padel Teams: how changes from all phones are merged.
   Every change is a small "op". Each phone replays the same ops in the same order
   (the order the relay received them), so every phone ends up with the same list and game.
   Every op can be applied twice without harm.

   Ops
     { t: 'add', p: {id, name, at} }   a name joins the list
     { t: 'rm', id }                   a name leaves
     { t: 'clear' }                    the list is emptied
     { t: 'restore', list: [...] }     names come back (undo, or seeding a new live game)
     { t: 'sess', s: session|null }    a whole game: started, moved on, ended
     { t: 'score', r, m, sa }          team A's points in round r, match m */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./list.js'), require('./session.js'));
  else root.PadelSync = factory(root.PadelList, root.PadelSession);
})(typeof self !== 'undefined' ? self : this, function (L, S) {
  'use strict';

  const EMPTY = { players: [], session: null };

  // The list is always in sign-in order, so an undo puts a name back in its old place.
  const byTime = (a, b) => (a.at || 0) - (b.at || 0) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
  const tidy = (list) => L.readList(list.slice().sort(byTime));

  function apply(state, op) {
    if (!op || typeof op !== 'object') return state;
    switch (op.t) {
      case 'add': {
        const p = L.readList([op.p])[0];
        if (!p || state.players.length >= L.LIST_MAX) return state;
        if (state.players.some((q) => q.id === p.id || L.sameName(q.name, p.name))) return state;
        return { ...state, players: tidy(state.players.concat(p)) };
      }
      case 'rm':
        return { ...state, players: state.players.filter((p) => p.id !== op.id) };
      case 'clear':
        return { ...state, players: [] };
      case 'restore':
        return Array.isArray(op.list) ? { ...state, players: tidy(state.players.concat(op.list)) } : state;
      case 'sess': {
        if (op.s == null) return { ...state, session: null };
        const s = S.readSession(op.s);
        return s ? { ...state, session: s } : state;
      }
      case 'score': {
        const s = state.session;
        const r = Number(op.r);
        const m = Number(op.m);
        if (!s || !Number.isInteger(r) || !Number.isInteger(m) || !s.rounds[r] || !s.rounds[r].matches[m]) return state;
        return { ...state, session: S.setScore(s, r, m, op.sa == null ? null : op.sa) };
      }
      default:
        return state;
    }
  }

  const replay = (ops, start = EMPTY) => ops.reduce(apply, start);

  return { EMPTY, apply, replay };
});
