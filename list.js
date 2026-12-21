/* Padel Teams: the players list, without any page code.
   Runs in the browser as window.PadelList and in Node (require) for the tests. */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.PadelList = api;
})(typeof self !== 'undefined' ? self : globalThis, function () {
  'use strict';

  const NAME_MAX = 24; // characters kept from a name
  const LIST_MAX = 64; // names on one list
  const ID_RE = /^[a-z0-9]{1,16}$/;
  // control characters, zero-width and text-direction characters
  const HIDDEN = /[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2066-\u2069\ufeff]/g;

  /** Tidy a typed name: no hidden characters, single spaces, at most NAME_MAX characters. */
  function cleanName(text) {
    const flat = String(text == null ? '' : text).replace(HIDDEN, '').replace(/\s+/g, ' ').trim();
    return Array.from(flat).slice(0, NAME_MAX).join('').trim();
  }

  /** Two names count as the same person when they differ only in case or accents. */
  function sameName(a, b) {
    return a.localeCompare(b, undefined, { sensitivity: 'base' }) === 0;
  }

  /**
   * Add a name to the end of the list.
   * Returns { list, player } on success or { list, error, name } with error 'empty', 'duplicate' or 'full'.
   * The list passed in is never changed.
   */
  function addPlayer(list, text, { id, now }) {
    const name = cleanName(text);
    if (!name) return { list, error: 'empty' };
    const twin = list.find((p) => sameName(p.name, name));
    if (twin) return { list, error: 'duplicate', name: twin.name };
    if (list.length >= LIST_MAX) return { list, error: 'full' };
    const player = { id, name, at: now };
    return { list: list.concat(player), player };
  }

  /** Take a player off the list. Returns { list, player, index } (player null when not found). */
  function removePlayer(list, id) {
    const index = list.findIndex((p) => p.id === id);
    if (index < 0) return { list, player: null, index: -1 };
    return { list: list.filter((p) => p.id !== id), player: list[index], index };
  }

  /** Put a removed player back at their old place (for undo). Skips them if they are already back. */
  function insertPlayer(list, player, index) {
    if (list.some((p) => p.id === player.id || sameName(p.name, player.name))) return list;
    const copy = list.slice();
    copy.splice(Math.max(0, Math.min(index, copy.length)), 0, player);
    return copy;
  }

  /** Read a stored list and keep only well-formed entries. Anything else is dropped. */
  function readList(raw) {
    if (!Array.isArray(raw)) return [];
    const out = [];
    for (const p of raw) {
      if (out.length >= LIST_MAX) break;
      if (!p || typeof p !== 'object' || typeof p.id !== 'string' || !ID_RE.test(p.id)) continue;
      const name = cleanName(p.name);
      if (!name || out.some((q) => q.id === p.id || sameName(q.name, name))) continue;
      out.push({ id: p.id, name, at: Number.isFinite(p.at) ? p.at : null });
    }
    return out;
  }

  return { NAME_MAX, LIST_MAX, cleanName, sameName, addPlayer, removePlayer, insertPlayer, readList };
});
