/* Padel Teams: where the list and the game live.

   Local (no ?game= in the link): kept in this browser only (localStorage).
   Live (?game=<code>): the phone that tapped "Play together" is the host. Friends' phones
   connect straight to it (WebRTC through PeerJS: free, no account, no keys). Every change
   is a small op (sync.js). The host keeps the one ordered list of ops and passes each new
   op to every phone, so all phones replay the same ops and show the same list and game.

   The host phone has to keep the page open. If it drops, friends see "Offline" and
   reconnect by themselves when it is back. Anyone with the link can see and change the game. */
(() => {
  'use strict';

  const L = window.PadelList;
  const S = window.PadelSession;
  const Y = window.PadelSync;
  const PLAYERS_KEY = 'padel-teams/players/v1';
  const SESSION_KEY = 'padel-teams/session/v1';
  const CACHE_KEY = (code) => `padel-teams/live/${code}`;
  const HOST_KEY = (code) => `padel-teams/host/${code}`; // only on the host phone: { log }
  const CODE_RE = /^[a-z0-9]{10}$/;
  const RETRY = 3000;

  const urlCode = new URLSearchParams(location.search).get('game');
  let code = CODE_RE.test(urlCode || '') ? urlCode : null;
  let mode = code ? 'live' : 'local';
  let isHost = !!code && !!readJSON(HOST_KEY(code));
  let net = code ? 'connecting' : 'off'; // connecting | live | offline
  let state = mode === 'local' ? readLocal() : Y.EMPTY;

  let log = []; // the host's ordered ops (a friend keeps a copy)
  let pending = []; // a friend's ops not yet back from the host: { k, op }
  const subs = new Set();

  /* ---------- helpers ---------- */
  function readJSON(key) {
    try { return JSON.parse(localStorage.getItem(key)); } catch { return null; }
  }
  function writeJSON(key, value) {
    try {
      if (value == null) localStorage.removeItem(key);
      else localStorage.setItem(key, JSON.stringify(value));
    } catch { /* storage full or private mode: it still works until the page closes */ }
  }
  function readLocal() {
    return { players: L.readList(readJSON(PLAYERS_KEY)), session: S.readSession(readJSON(SESSION_KEY)) };
  }
  function randomCode(length) {
    const chars = 'abcdefghijklmnopqrstuvwxyz0123456789';
    return Array.from(crypto.getRandomValues(new Uint8Array(length)), (b) => chars[b % 36]).join('');
  }
  const hostId = () => `padelvineri-${code}`;
  const plain = (x) => (x == null ? null : JSON.parse(JSON.stringify(x)));
  const isOp = (op) => op && typeof op === 'object' && typeof op.t === 'string';

  function emit(source) { subs.forEach((fn) => { try { fn(source); } catch (e) { console.error(e); } }); }
  function setNet(next) { if (net !== next) { net = next; emit('status'); } }

  function recompute() {
    state = pending.reduce((s, p) => Y.apply(s, p.op), Y.replay(log));
    if (isHost) writeJSON(HOST_KEY(code), { log });
    else writeJSON(CACHE_KEY(code), { players: state.players, session: state.session });
  }

  /* ---------- host: keeps the order, passes every op on ---------- */
  const friends = new Set();
  let peer = null;
  let retryTimer = 0;
  const retry = (fn) => { clearTimeout(retryTimer); retryTimer = setTimeout(fn, RETRY); };

  function commit(op) {
    log.push(op);
    friends.forEach((c) => { if (c.open) c.send({ type: 'op', op }); });
  }

  function startHost() {
    if (!window.Peer) { setNet('offline'); retry(startHost); return; }
    if (peer) peer.destroy();
    setNet('connecting');
    peer = new window.Peer(hostId());
    peer.on('open', () => setNet('live'));
    peer.on('connection', (c) => {
      c.on('open', () => { friends.add(c); c.send({ type: 'log', ops: log }); });
      c.on('data', (d) => {
        if (d && d.type === 'ping') { c.send({ type: 'pong' }); return; }
        if (!d || d.type !== 'op' || !isOp(d.op)) return;
        commit(d.op);
        recompute();
        emit('remote');
      });
      c.on('close', () => friends.delete(c));
      c.on('error', () => friends.delete(c));
    });
    peer.on('disconnected', () => { setNet('offline'); if (!peer.destroyed) peer.reconnect(); });
    // the name is still held for a moment after a reload, or the network dropped: try again
    peer.on('error', () => { setNet('offline'); retry(startHost); });
  }

  /* ---------- friend: sends ops to the host, takes the host's order ---------- */
  let link = null;
  let heardAt = 0; // last time the host answered

  // A dead connection is not always reported (host phone reloaded or slept), so ask
  // every few seconds; with no answer for 10 s, connect again and resend what is unsent.
  setInterval(() => {
    if (mode !== 'live' || isHost || !link) return;
    if (link.open) { try { link.send({ type: 'ping' }); } catch { /* reconnect below */ } }
    if (Date.now() - heardAt > 10000 && net !== 'connecting') { setNet('offline'); startFriend(); }
  }, 4000);

  function startFriend() {
    if (!window.Peer) { setNet('offline'); retry(startFriend); return; }
    if (peer && !peer.destroyed && !peer.disconnected) { connectHost(); return; }
    if (peer) peer.destroy();
    setNet('connecting');
    peer = new window.Peer();
    peer.on('open', connectHost);
    peer.on('disconnected', () => { if (!peer.destroyed) peer.reconnect(); });
    // 'peer-unavailable': the host phone is not online right now
    peer.on('error', () => { setNet('offline'); retry(startFriend); });
  }

  function connectHost() {
    const old = link;
    const c = peer.connect(hostId(), { reliable: true });
    link = c;
    if (old) old.close(); // its handlers below ignore it from now on
    heardAt = Date.now();
    c.on('open', () => {
      if (c !== link) return;
      heardAt = Date.now();
      setNet('live');
      pending.forEach((p) => c.send({ type: 'op', op: p.op }));
    });
    c.on('data', (d) => {
      if (c !== link || !d) return;
      heardAt = Date.now();
      setNet('live');
      if (d.type === 'log' && Array.isArray(d.ops)) log = d.ops.filter(isOp);
      else if (d.type === 'op' && isOp(d.op)) log.push(d.op);
      else return;
      const done = new Set(log.map((op) => op.k));
      pending = pending.filter((p) => !done.has(p.k));
      recompute();
      emit('remote');
    });
    const lost = () => { if (c === link) { setNet('offline'); retry(startFriend); } };
    c.on('close', lost);
    c.on('error', lost);
  }

  /* ---------- public ---------- */
  function apply(op) {
    if (mode === 'local') {
      state = Y.apply(state, op);
      writeJSON(PLAYERS_KEY, state.players);
      writeJSON(SESSION_KEY, state.session);
    } else {
      const sent = { ...(op.t === 'sess' ? { ...op, s: plain(op.s) } : op), k: randomCode(8) };
      if (isHost) {
        commit(sent);
      } else {
        pending.push({ k: sent.k, op: sent });
        if (link && link.open) link.send({ type: 'op', op: sent });
      }
      recompute();
    }
    emit('self');
  }

  // Turn this browser's list and game into a live game hosted here, and return its link.
  function goLive() {
    if (mode === 'live') return shareUrl();
    const from = state;
    code = randomCode(10);
    mode = 'live';
    isHost = true;
    history.replaceState(null, '', `${location.pathname}?game=${code}`);
    if (from.players.length) commit({ t: 'restore', list: plain(from.players), k: randomCode(8) });
    if (from.session) commit({ t: 'sess', s: plain(from.session), k: randomCode(8) });
    recompute();
    startHost();
    return shareUrl();
  }

  function shareUrl() {
    return code ? `${location.origin}${location.pathname}?game=${code}` : `${location.origin}${location.pathname}`;
  }

  // Local mode: another tab of this browser changed something.
  window.addEventListener('storage', (event) => {
    if (mode !== 'local' || (event.key !== PLAYERS_KEY && event.key !== SESSION_KEY)) return;
    state = readLocal();
    emit('remote');
  });

  window.PadelStore = {
    players: () => state.players,
    session: () => state.session,
    status: () => ({ mode, code, net, host: isHost }),
    apply,
    goLive,
    shareUrl,
    subscribe: (fn) => { subs.add(fn); return () => subs.delete(fn); },
  };

  if (mode === 'live') {
    // show what this phone last saw while it connects
    if (isHost) {
      const saved = readJSON(HOST_KEY(code));
      log = Array.isArray(saved && saved.log) ? saved.log.filter(isOp) : [];
      recompute();
    } else {
      const cached = readJSON(CACHE_KEY(code));
      if (cached) state = { players: L.readList(cached.players), session: S.readSession(cached.session) };
    }
    // connect after the page scripts have subscribed
    setTimeout(isHost ? startHost : startFriend, 0);
  }
})();
