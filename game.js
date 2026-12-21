/* Padel Teams: the game. Make teams from the list of 8, enter each round's scores,
   follow the standings, then the finals and the results.
   The game is kept by live.js (this browser, or shared live). Game rules live in session.js.
   Which round you are looking at is yours alone; scores and new rounds are shared. */
(() => {
  'use strict';

  const S = window.PadelSession;
  const store = window.PadelStore;
  const { toast, buzz, el } = window.PadelUI;
  const $ = (sel) => document.querySelector(sel);
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const MINUS = '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M6 12h12"/></svg>';
  const PLUS = '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M6 12h12M12 6v12"/></svg>';
  // Top-down padel court, 20 m x 10 m: glass walls, service lines 3 m from the back walls,
  // centre service line, and the net with its two posts.
  const COURT = '<svg viewBox="0 0 200 100" preserveAspectRatio="none" aria-hidden="true" focusable="false">'
    + '<rect class="wall" x="1" y="1" width="198" height="98"/>'
    + '<path class="line" d="M30.5 1V99M169.5 1V99M30.5 50H169.5"/>'
    + '<path class="net" d="M100 0V100"/>'
    + '<rect class="post" x="98.5" y="0" width="3" height="3"/><rect class="post" x="98.5" y="97" width="3" height="3"/>'
    + '</svg>';

  const views = { signin: $('#signin'), game: $('#game'), results: $('#results') };
  const startBtn = $('#startBtn');
  const startMsg = $('#startMsg');
  const courtsEl = $('#courts');
  const tableEl = $('#table');
  const nextBtn = $('#nextBtn');
  const nextLabel = $('#nextLabel');
  const nextMsg = $('#nextMsg');

  let players = store.players();
  let session = store.session();
  let view = session ? session.current : 0; // the round on screen, on this phone only
  let showResults = !!session && S.finished(session);
  let rendered = ''; // which round and teams are drawn, to update in place when a friend scores

  function setSession(next) {
    session = next;
    store.apply({ t: 'sess', s: next });
  }

  const nameOf = (id) => (session.players.find((p) => p.id === id) || {}).name || '?';
  const format = () => S.FORMATS[session.format];

  /* ---------- which screen ---------- */
  function show(name, focus) {
    Object.entries(views).forEach(([key, node]) => { node.hidden = key !== name; });
    if (focus) {
      window.scrollTo({ top: 0, behavior: reducedMotion.matches ? 'auto' : 'smooth' });
      const title = views[name].querySelector('h1');
      if (title) title.focus({ preventScroll: true });
    }
  }

  function renderAll(focus) {
    if (!session) { renderStart(); show('signin', focus); return; }
    if (showResults && S.finished(session)) { renderResults(); show('results', focus); return; }
    showResults = false;
    renderRound();
    show('game', focus);
  }

  /* ---------- start box on the sign-in screen ---------- */
  function renderStart() {
    const n = players.length;
    const need = S.PLAYERS - n;
    startBtn.disabled = need !== 0;
    if (need > 0) startMsg.textContent = `8 players needed · ${need} more to go`;
    else if (need < 0) startMsg.textContent = `Exactly 8 players needed · remove ${-need}`;
    else startMsg.textContent = 'Teams are drawn at random, everyone plays every round';
  }

  startBtn.addEventListener('click', () => {
    const fmtKey = (document.querySelector('input[name="format"]:checked') || {}).value || 'hybrid';
    const result = S.createSession(players, fmtKey);
    if (result.error) { renderStart(); return; }
    setSession(result.session);
    view = 0;
    showResults = false;
    buzz(10);
    renderAll(true);
  });

  /* ---------- a round ---------- */
  function roundLabel(round) {
    return round.phase === 2 ? `Final ${round.n - S.SCHEDULE.length}` : `Round ${round.n}`;
  }

  function renderRound() {
    view = Math.min(view, session.rounds.length - 1);
    const round = session.rounds[view];
    const f = format();
    rendered = roundKey();
    $('#roundMeta').textContent = `${round.phase === 2 ? 'Finals' : f.label} · ${round.points} points`;
    $('#roundTitle').textContent = roundLabel(round);
    renderStrip();
    courtsEl.replaceChildren(...round.matches.map((m, i) => court(round, m, i)));
    renderTable();
    renderNext();
  }

  function renderStrip() {
    const strip = $('#roundStrip');
    const items = [];
    for (let i = 0; i < format().rounds; i++) {
      const round = session.rounds[i];
      const li = el('li', i === S.SCHEDULE.length ? 'finals-start' : null);
      const b = el('button', null, i < S.SCHEDULE.length ? String(i + 1) : `F${i - S.SCHEDULE.length + 1}`);
      b.type = 'button';
      b.disabled = !round || i > session.current;
      if (round && S.roundDone(round)) b.classList.add('done');
      if (i === view) b.setAttribute('aria-current', 'step');
      b.setAttribute('aria-label', round ? `${roundLabel(round)}${S.roundDone(round) ? ', scored' : ''}` : `Round ${i + 1}, not yet`);
      b.addEventListener('click', () => {
        view = i;
        renderRound();
      });
      li.append(b);
      items.push(li);
    }
    strip.replaceChildren(...items);
  }

  function court(round, match, index) {
    const box = el('article', 'panel court');
    box.dataset.match = index;
    const head = el('header', 'court-head');
    head.append(el('span', 'court-no', `Court ${match.court}`));
    if (round.phase === 2) head.append(el('span', 'court-tag', match.court === 1 ? 'Places 1–4' : 'Places 5–8'));
    head.append(el('span', 'court-pts', `to ${round.points}`));
    const scores = el('div', 'scores');
    scores.append(side(round, match, index, 'a'), side(round, match, index, 'b'));
    box.append(head, pitch(match), scores);
    paintWin(box, round, match);
    return box;
  }

  // The court with team A on the left half and team B on the right, one player per service box.
  function pitch(match) {
    const box = el('div', 'pitch');
    box.setAttribute('role', 'img');
    box.setAttribute('aria-label', `${match.a.map(nameOf).join(' and ')} against ${match.b.map(nameOf).join(' and ')}`);
    box.innerHTML = COURT;
    match.a.concat(match.b).forEach((id, i) => {
      const p = el('span', `player q${i + 1}`);
      p.setAttribute('aria-hidden', 'true');
      const n = el('span', 'pn', nameOf(id));
      p.title = nameOf(id);
      p.append(n);
      box.append(p);
    });
    return box;
  }

  function side(round, match, index, which) {
    const wrap = el('div', 'side');
    wrap.dataset.side = which;
    const teamName = match[which].map(nameOf).join(' and ');

    const score = el('div', 'score');
    const minus = el('button', 'step');
    minus.type = 'button';
    minus.innerHTML = MINUS;
    minus.setAttribute('aria-label', `One point less for ${teamName}`);
    const plus = el('button', 'step');
    plus.type = 'button';
    plus.innerHTML = PLUS;
    plus.setAttribute('aria-label', `One point more for ${teamName}`);
    const input = el('input');
    input.type = 'text';
    input.inputMode = 'numeric';
    input.pattern = '[0-9]*';
    input.maxLength = 2;
    input.autocomplete = 'off';
    input.placeholder = '–';
    input.setAttribute('aria-label', `Points for ${teamName}`);
    input.value = valueFor(round, match, which);

    const roundIndex = view;
    // typing: the field being typed in, left alone so the cursor does not jump
    const put = (v, typing) => {
      const sa = v == null ? null : which === 'a' ? v : round.points - v;
      store.apply({ t: 'score', r: roundIndex, m: index, sa }, `score:${roundIndex}:${index}`);
      session = store.session();
      refreshCourt(roundIndex, index, typing);
    };
    input.addEventListener('input', () => {
      const digits = input.value.replace(/\D/g, '');
      if (digits !== input.value) input.value = digits;
      put(digits === '' ? null : Math.min(round.points, Number(digits)), input);
    });
    input.addEventListener('focus', () => input.select());
    input.addEventListener('blur', () => { input.value = valueFor(session.rounds[roundIndex], session.rounds[roundIndex].matches[index], which); });
    const stepBy = (d) => {
      const m = session.rounds[roundIndex].matches[index];
      const cur = m.sa == null ? null : which === 'a' ? m.sa : S.scoreB(m, round.points);
      const v = cur == null ? Math.floor(round.points / 2) : Math.min(round.points, Math.max(0, cur + d));
      put(v, null);
      buzz(4);
    };
    minus.addEventListener('click', () => stepBy(-1));
    plus.addEventListener('click', () => stepBy(1));

    score.append(minus, input, plus);
    wrap.append(score);
    return wrap;
  }

  function valueFor(round, match, which) {
    if (match.sa == null) return '';
    return String(which === 'a' ? match.sa : S.scoreB(match, round.points));
  }

  // After a score change: update the other side, the winner mark, the table and the button.
  // The field being typed in is left alone so the cursor does not jump.
  function refreshCourt(roundIndex, index, typing) {
    const round = session.rounds[roundIndex];
    const match = round.matches[index];
    const box = courtsEl.querySelector(`[data-match="${index}"]`);
    if (!box) return;
    box.querySelectorAll('.side').forEach((s) => {
      const input = s.querySelector('input');
      if (input !== typing) input.value = valueFor(round, match, s.dataset.side);
    });
    paintWin(box, round, match);
    renderStrip();
    renderTable();
    renderNext();
  }

  function paintWin(box, round, match) {
    const sb = S.scoreB(match, round.points);
    box.querySelector('[data-side="a"]').classList.toggle('win', match.sa != null && match.sa > sb);
    box.querySelector('[data-side="b"]').classList.toggle('win', match.sa != null && sb > match.sa);
    box.classList.toggle('scored', match.sa != null);
  }

  /* ---------- standings ---------- */
  function renderTable() {
    const groups = session.brackets
      ? (() => {
        const ranked = S.finalRanking(session);
        return [['Court 1 · places 1–4', ranked.slice(0, 4)], ['Court 2 · places 5–8', ranked.slice(4)]];
      })()
      : [[null, S.standings(session).map((p, i) => ({ ...p, place: i + 1 }))]];
    const nodes = [];
    groups.forEach(([label, rows]) => {
      if (label) nodes.push(el('p', 'group', label));
      const ol = el('ol', 'standings');
      rows.forEach((p) => {
        const li = el('li');
        const name = el('span', 'name', p.name);
        name.title = p.name;
        li.append(el('span', 'idx', String(p.place)), name, el('span', 'w', `${p.wins}W`), el('span', 'pts', String(p.points)));
        ol.append(li);
      });
      nodes.push(ol);
    });
    tableEl.replaceChildren(...nodes);
  }

  /* ---------- next button ---------- */
  function renderNext() {
    const f = format();
    const round = session.rounds[view];
    const last = view >= f.rounds - 1;
    const behind = view < session.current; // looking back at a played round
    const done = S.roundDone(round);
    let label = 'Next round';
    if (last) label = 'See results';
    else if (!behind && f.finals && view === S.SCHEDULE.length - 1) label = 'Start finals';
    nextLabel.textContent = label;
    nextBtn.disabled = last ? !S.finished(session) : !behind && !done;
    if (!behind && !done) nextMsg.textContent = 'Enter both scores to go on';
    else if (last && !S.finished(session)) nextMsg.textContent = 'Some rounds still have no score';
    else if (label === 'Start finals') nextMsg.textContent = 'Top 4 go to court 1, bottom 4 to court 2';
    else nextMsg.textContent = '';
  }

  nextBtn.addEventListener('click', () => {
    if (view >= format().rounds - 1) {
      if (!S.finished(session)) return;
      showResults = true;
      buzz([10, 40, 10]);
      renderAll(true);
      return;
    }
    if (view < session.current) {
      view += 1;
    } else {
      if (!S.canAdvance(session)) return;
      setSession(S.advance(session));
      view = session.current;
    }
    buzz(8);
    renderRound();
    window.scrollTo({ top: 0, behavior: reducedMotion.matches ? 'auto' : 'smooth' });
    $('#roundTitle').focus({ preventScroll: true });
  });

  /* ---------- results ---------- */
  function renderResults() {
    const ranked = S.finalRanking(session);
    $('#resultsMeta').textContent = `${format().label} · ${session.rounds.length} rounds`;
    const rows = [];
    ranked.forEach((p) => {
      // with finals, court 1 decides places 1-4 and court 2 places 5-8, whatever the points
      if (session.brackets && (p.place === 1 || p.place === 5)) {
        const label = el('li', 'group', p.place === 1 ? 'Court 1 final · places 1–4' : 'Court 2 final · places 5–8');
        label.setAttribute('aria-hidden', 'true');
        rows.push(label);
      }
      const li = el('li', p.place <= 3 ? `top top${p.place}` : null);
      const name = el('span', 'name', p.name);
      name.title = p.name;
      li.append(el('span', 'place', String(p.place)), name, el('span', 'w', `${p.wins}W`), el('span', 'pts', `${p.points} pts`));
      rows.push(li);
    });
    $('#podium').replaceChildren(...rows);
  }

  $('#backBtn').addEventListener('click', () => { showResults = false; renderAll(true); });

  /* ---------- end / new game (undo instead of a confirm) ---------- */
  function endGame(text) {
    const before = session;
    const beforeView = view;
    setSession(null);
    showResults = false;
    renderAll(true);
    toast(text, 'Undo', () => {
      setSession(before);
      view = beforeView;
      showResults = S.finished(before);
      renderAll(true);
    });
  }
  $('#endBtn').addEventListener('click', () => endGame('Game ended'));
  $('#newBtn').addEventListener('click', () => endGame('Back to the list'));

  /* ---------- keep in step with friends' phones ---------- */
  function roundKey() {
    if (!session) return '';
    const round = session.rounds[view];
    return `${session.startedAt}:${view}:${JSON.stringify(round.matches.map((m) => [m.a, m.b]))}`;
  }

  // A friend scored: change the numbers in place, leave the field being typed in alone.
  function softRefresh() {
    const round = session.rounds[view];
    round.matches.forEach((match, i) => {
      const box = courtsEl.querySelector(`[data-match="${i}"]`);
      if (!box) return;
      box.querySelectorAll('.side').forEach((s) => {
        const input = s.querySelector('input');
        if (input !== document.activeElement) input.value = valueFor(round, match, s.dataset.side);
      });
      paintWin(box, round, match);
    });
    renderStrip();
    renderTable();
    renderNext();
  }

  store.subscribe((source) => {
    if (source === 'status') return;
    players = store.players();
    const prev = session;
    session = store.session();
    if (source === 'self') { if (!session) renderStart(); return; }

    if (!session) {
      if (prev) { showResults = false; renderAll(false); } else renderStart();
      return;
    }
    if (!prev || prev.startedAt !== session.startedAt) {
      // a friend started a game: everyone goes to it
      view = session.current;
      showResults = false;
      renderAll(!prev);
      return;
    }
    if (session.current > prev.current && view === prev.current) view = session.current; // follow the group
    if (showResults) { if (S.finished(session)) renderResults(); else renderAll(false); return; }
    if (views.game.hidden) { renderAll(false); return; }
    if (roundKey() === rendered) softRefresh(); else renderRound();
  });

  renderAll(false);
})();
