/**
 * Gedeelde hulp voor elke opdracht. Importeer vanuit een module:
 *   import { checkCode, unveil, progress, markSolved, clearSolved, whoami } from '/opdrachten/assets/opdracht.js';
 *
 * De repository is publiek: codes staan er nooit leesbaar in. Een spelpagina
 * controleert met een SHA-256-hash (tools/opdracht-hash.py) en toont een
 * beloning uit base64. Dat houdt "bron bekijken" tegen, geen vastberaden team.
 */
export async function hashCode(id, code) {
  const data = new TextEncoder().encode(`ctrl-alt-find/${id}/${String(code).trim().toUpperCase()}`);
  const buf = await crypto.subtle.digest('SHA-256', data);
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export async function checkCode(id, code, hash) {
  return (await hashCode(id, code)) === hash;
}

/** base64 (UTF-8) → tekst */
export const unveil = (s) => new TextDecoder().decode(Uint8Array.from(atob(s), (c) => c.charCodeAt(0)));

const KEY = 'ctrl-alt-find.opdrachten';
export function progress() {
  try { return JSON.parse(localStorage.getItem(KEY) ?? '{}'); } catch { return {}; }
}
export function markSolved(id) {
  const p = progress();
  p[id] = { solvedAt: new Date().toISOString() };
  try { localStorage.setItem(KEY, JSON.stringify(p)); } catch { /* privémodus */ }
}
export function clearSolved(id) {
  const p = progress();
  delete p[id];
  try { localStorage.setItem(KEY, JSON.stringify(p)); } catch { /* idem */ }
}

/** Wie is aangemeld? Achter de Howest-login geeft oauth2-proxy dit door; lokaal: null. */
export async function whoami() {
  try {
    const r = await fetch('/oauth2/userinfo', { credentials: 'same-origin' });
    return r.ok ? (await r.json()).email ?? null : null;
  } catch { return null; }
}

/** Laadt opdracht.json van de opdracht waarin deze pagina staat. */
export async function manifest(base = '') {
  return (await fetch(`${base}opdracht.json`, { cache: 'no-store' })).json();
}
