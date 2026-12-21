/* Padel Teams: the sign-in page. Put a name in, it goes on the list.
   The list is kept in this browser (localStorage). List rules live in list.js. */
(() => {
  'use strict';

  const P = window.PadelList;
  const STORE_KEY = 'padel-teams/players/v1';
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
  const pad = (n) => String(n).padStart(2, '0');
  const X_ICON = '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/></svg>';

  const ERRORS = {
    empty: () => 'Type your name first.',
    duplicate: (name) => `${name} is already on the list.`,
    full: () => `The list is full (${P.LIST_MAX} names).`,
  };

  /* ---------- storage ---------- */
  let players = load();

  function load() {
    try { return P.readList(JSON.parse(localStorage.getItem(STORE_KEY))); }
    catch { return []; }
  }
  function save() {
    try { localStorage.setItem(STORE_KEY, JSON.stringify(players)); }
    catch { /* private mode or storage full: the list still works until the page closes */ }
  }
  function newId() {
    let id = '';
    while (!id || players.some((p) => p.id === id)) id = Math.random().toString(36).slice(2, 10);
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
    li.append(el('span', 'idx', pad(index + 1)), name, time, remove);
    return li;
  }

  function render(newId) {
    listEl.replaceChildren(...players.map((p, i) => row(p, i, p.id === newId)));
    const n = players.length;
    countEl.textContent = `${pad(n)} in`;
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
    players = result.list;
    save();
    render(result.player.id);
    input.value = '';
    input.removeAttribute('aria-invalid');
    say(`You’re in, ${result.player.name}.`);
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
    players = result.list;
    save();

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
      players = P.insertPlayer(players, result.player, result.index);
      save();
      render(result.player.id);
    });
  }

  clearBtn.addEventListener('click', () => {
    if (!players.length) return;
    const before = players;
    players = [];
    save();
    render();
    input.focus({ preventScroll: true });
    toast(`List cleared (${before.length})`, 'Undo', () => {
      // bring the old names back first; names added since stay at the end
      players = P.readList(before.concat(players));
      save();
      render();
    });
  });

  // Another tab of the same browser changed the list: show it here too.
  window.addEventListener('storage', (event) => {
    if (event.key === STORE_KEY) { players = load(); render(); }
  });

  // Lets :active press styles show on iPhone.
  document.addEventListener('touchstart', () => {}, { passive: true });

  $('#today').textContent = dayFmt.format(new Date());
  window.PadelUI = { toast, buzz, el };
  render();
})();
