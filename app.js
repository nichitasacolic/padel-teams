/* Padel Teams: the sign-in page. Put a name in, it goes on the list.
   The list is kept by live.js (this browser, or shared live). List rules live in list.js. */
(() => {
  'use strict';

  const P = window.PadelList;
  const store = window.PadelStore;
  const $ = (sel) => document.querySelector(sel);
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const touchScreen = window.matchMedia('(pointer: coarse)');

  const form = $('#joinForm');
  const input = $('#nameInput');
  const msg = $('#joinMsg');
  const listEl = $('#list');
  const emptyEl = $('#empty');
  const countEl = $('#count');
  const clearBtn = $('#clearBtn');
  const toastHost = $('#toastHost');

  const timeFmt = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit' });
  const dayFmt = new Intl.DateTimeFormat('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
  const X_ICON = '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/></svg>';

  const ERRORS = {
    empty: () => 'Type your name first',
    duplicate: (name) => `${name} is already on the list`,
    full: () => `The list is full (${P.LIST_MAX} names)`,
  };

  /* ---------- state ---------- */
  let players = store.players();

  function newId() {
    const chars = 'abcdefghijklmnopqrstuvwxyz0123456789';
    let id = '';
    while (!id || players.some((p) => p.id === id)) {
      id = Array.from(crypto.getRandomValues(new Uint8Array(10)), (b) => chars[b % 36]).join('');
    }
    return id;
  }

  /* ---------- drawing (names always go in as text, never as markup) ---------- */
  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text != null) node.textContent = text;
    return node;
  }

  function row(player, index, isNew) {
    const li = el('li', isNew ? 'row new' : 'row');
    li.dataset.id = player.id;
    const name = el('span', 'name', player.name);
    name.title = player.name;
    const time = el('span', 'time', player.at ? timeFmt.format(player.at) : '');
    if (player.at) time.title = `Signed in at ${timeFmt.format(player.at)}`;
    const remove = el('button', 'x');
    remove.type = 'button';
    remove.setAttribute('aria-label', `Remove ${player.name}`);
    remove.innerHTML = X_ICON;
    remove.addEventListener('click', () => removePlayer(player.id));
    li.append(el('span', 'idx', String(index + 1)), name, time, remove);
    return li;
  }

  function render(newId) {
    listEl.replaceChildren(...players.map((p, i) => row(p, i, p.id === newId)));
    const n = players.length;
    countEl.textContent = `${n} in`;
    listEl.hidden = n === 0;
    emptyEl.hidden = n > 0;
    clearBtn.hidden = n === 0;
    // game.js listens to know who is on the list
    document.dispatchEvent(new CustomEvent('players:change', { detail: players.slice() }));
  }

  /* ---------- feedback ---------- */
  let msgTimer = 0;
  function say(text, bad = false) {
    clearTimeout(msgTimer);
    msg.textContent = text;
    msg.classList.toggle('bad', bad);
    if (text && !bad) msgTimer = setTimeout(() => { msg.textContent = ''; }, 3500);
  }

  function shake() {
    form.classList.remove('shake');
    void form.offsetWidth; // restart the animation
    form.classList.add('shake');
  }

  function buzz(ms) {
    try { if (navigator.vibrate) navigator.vibrate(ms); } catch { /* not supported */ }
  }

  let toastTimer = 0;
  function toast(text, actionLabel, onAction) {
    clearTimeout(toastTimer);
    const box = el('div', 'toast');
    box.setAttribute('role', 'status');
    box.append(el('span', null, text));
    const hide = () => {
      clearTimeout(toastTimer);
      if (!box.isConnected) return;
      if (reducedMotion.matches) { box.remove(); return; }
      box.animate([{ opacity: 1 }, { opacity: 0, transform: 'translateY(8px)' }], { duration: 180, fill: 'forwards' })
        .finished.then(() => box.remove());
    };
    if (actionLabel) {
      const button = el('button', null, actionLabel);
      button.type = 'button';
      button.addEventListener('click', () => { hide(); onAction(); });
      box.append(button);
    }
    toastHost.replaceChildren(box);
    if (!reducedMotion.matches) {
      box.animate(
        [{ opacity: 0, transform: 'translateY(12px) scale(0.98)' }, { opacity: 1, transform: 'none' }],
        { duration: 300, easing: 'cubic-bezier(0.2, 0.9, 0.3, 1)' },
      );
    }
    toastTimer = setTimeout(hide, 5000);
  }

  /* ---------- actions ---------- */
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const result = P.addPlayer(players, input.value, { id: newId(), now: Date.now() });
    if (result.error) {
      say(ERRORS[result.error](result.name), true);
      input.setAttribute('aria-invalid', 'true');
      shake();
      input.focus();
      return;
    }
    store.apply({ t: 'add', p: result.player });
    players = store.players();
    render(result.player.id);
    input.value = '';
    input.removeAttribute('aria-invalid');
    say(`You’re in, ${result.player.name}`);
    buzz(8);
    // On phones, drop the keyboard so the list is visible; on a computer keep typing.
    if (touchScreen.matches) input.blur();
  });

  input.addEventListener('input', () => {
    if (msg.classList.contains('bad')) { say(''); input.removeAttribute('aria-invalid'); }
  });

  function removePlayer(id) {
    const result = P.removePlayer(players, id);
    if (!result.player) return;
    const li = listEl.querySelector(`[data-id="${id}"]`);
    const hadFocus = li && li.contains(document.activeElement);
    store.apply({ t: 'rm', id });
    players = store.players();

    const done = () => {
      render();
      if (!hadFocus) return;
      // keep keyboard users in place: next row's remove button, else the name field
      const next = listEl.querySelectorAll('.x')[Math.min(result.index, players.length - 1)];
      (next || input).focus();
    };
    if (li && !reducedMotion.matches) {
      li.style.overflow = 'hidden';
      li.style.minHeight = '0';
      li.animate(
        [{ height: `${li.offsetHeight}px`, opacity: 1 }, { height: '0px', opacity: 0 }],
        { duration: 260, easing: 'cubic-bezier(0.3, 0, 0.2, 1)', fill: 'forwards' },
      ).finished.then(done);
    } else {
      done();
    }

    toast(`${result.player.name} removed`, 'Undo', () => {
      store.apply({ t: 'restore', list: [result.player] });
      players = store.players();
      render(result.player.id);
    });
  }

  clearBtn.addEventListener('click', () => {
    if (!players.length) return;
    const before = players;
    store.apply({ t: 'clear' });
    players = store.players();
    render();
    input.focus({ preventScroll: true });
    toast(`List cleared (${before.length})`, 'Undo', () => {
      // the old names come back in their places; names added since stay
      store.apply({ t: 'restore', list: before });
      players = store.players();
      render();
    });
  });

  // A friend's phone (or another tab) changed the list: show it here too.
  store.subscribe((source) => {
    if (source !== 'remote') return;
    const next = store.players();
    if (next === players) return;
    const fresh = next.find((p) => !players.some((q) => q.id === p.id));
    players = next;
    render(fresh && fresh.id);
  });

  /* ---------- play together: share the live link ---------- */
  const liveBtn = $('#liveBtn');
  const liveLabel = $('#liveLabel');
  function renderLive() {
    const { mode, net } = store.status();
    liveBtn.dataset.net = mode === 'local' ? 'off' : net;
    liveLabel.textContent = mode === 'local' ? 'Play together'
      : net === 'live' ? 'Live · share' : net === 'offline' ? 'Offline · retrying' : 'Connecting';
  }
  async function share(url) {
    if (navigator.share) {
      try { await navigator.share({ title: 'Padel Teams', text: 'Put your name on the padel list', url }); return; }
      catch (e) { if (e && e.name === 'AbortError') return; }
    }
    try { await navigator.clipboard.writeText(url); toast('Link copied, send it to your friends'); }
    catch { toast(url); }
  }
  liveBtn.addEventListener('click', () => {
    const first = store.status().mode === 'local';
    const url = store.goLive();
    renderLive();
    if (first) toast('This list is live now');
    share(url);
  });
  store.subscribe((source) => { if (source === 'status') renderLive(); });
  renderLive();

  // Lets :active press styles show on iPhone.
  document.addEventListener('touchstart', () => {}, { passive: true });

  $('#today').textContent = dayFmt.format(new Date());
  window.PadelUI = { toast, buzz, el };
  render();
})();
