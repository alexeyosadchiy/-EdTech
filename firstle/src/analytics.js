const PROTOCOL = 2;
const DAY = 86_400_000;
const URL_EVENT = '/api/analytics/event';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function createPlayTracker({ playerId, send, uuid = () => crypto.randomUUID(),
  token = () => [...crypto.getRandomValues(new Uint8Array(32))].map(b => b.toString(16).padStart(2, '0')).join(''),
  now = () => performance.now() }) {
  let session = null;
  function settle(s) {
    if (s.since !== null) { s.total += Math.max(0, now() - s.since); s.since = now(); }
  }
  function start() {
    if (session) end();
    session = { sessionId: uuid(), token: token(), total: 0, since: null, ready: false, pending: false, dirty: false, keepalive: false, ended: false };
    transmit(session);
  }
  async function transmit(s, keepalive = false) {
    s.keepalive ||= keepalive;
    if (s.pending) { s.dirty = true; return; }
    s.pending = true;
    try {
      if (!s.ready) {
        await send({ op: 'start', sessionId: s.sessionId, token: s.token, playerId, version: PROTOCOL }, s.keepalive);
        s.ready = true;
      }
      settle(s);
      const total = Math.min(10_800_000, Math.floor(s.total));
      await send({ op: 'heartbeat', sessionId: s.sessionId, token: s.token, activeMs: total, ended: s.ended }, s.keepalive);
    } catch { /* Analytics must never prevent playing; next heartbeat retries. */ }
    finally {
      s.pending = false;
      if (s.dirty) { s.dirty = false; transmit(s, s.keepalive); }
      s.keepalive = false;
    }
  }
  function setPlaying(playing) {
    if (!session) return;
    settle(session);
    session.since = playing ? now() : null;
  }
  function flush(keepalive = false) { if (session) { settle(session); transmit(session, keepalive); } }
  function end() {
    if (!session) return;
    const ending = session;
    settle(ending);
    ending.since = null;
    ending.ended = true;
    session = null;
    transmit(ending, true);
  }
  return { start, setPlaying, flush, end, get active() { return !!session; } };
}

export function initAnalytics({ onChange, debug = false }) {
  const panel = document.querySelector('#privacy-panel');
  const link = document.querySelector('#privacy-button');
  const stub = { get blocked() { return false; }, sync() {}, start() {}, flush() {} };
  if (!panel || !link || debug || !globalThis.fetch || !globalThis.crypto?.randomUUID) return stub;
  const close = document.querySelector('#privacy-close');
  const description = document.querySelector('#privacy-description');
  let config = null;
  let identity = null;
  let tracker = null;
  let currentPhase = 'title';
  function readIdentity() {
    const now = Date.now();
    let saved;
    try {
      saved = JSON.parse(localStorage.getItem('firstle.analytics.player'));
      // Preserve an existing browser number when migrating from the old UI.
      if (!saved) saved = JSON.parse(localStorage.getItem('firstle.analytics'));
    } catch { /* Blocked storage uses a temporary in-memory number. */ }
    const valid = UUID.test(saved?.playerId ?? '') && Number.isFinite(saved?.expires) && saved.expires > now;
    const result = valid ? { playerId: saved.playerId, expires: saved.expires } : { playerId: crypto.randomUUID(), expires: now + 30 * DAY };
    try {
      localStorage.setItem('firstle.analytics.player', JSON.stringify(result));
      localStorage.removeItem('firstle.analytics');
    } catch { /* In-memory tracking remains available without localStorage. */ }
    return result;
  }
  function show() { panel.hidden = false; document.querySelector('#viewport').inert = true; onChange(); close.focus(); }
  function hide() {
    panel.hidden = true; document.querySelector('#viewport').inert = false; onChange();
    const action = document.querySelector('#again');
    (action.hidden ? document.querySelector('#game') : action).focus({ preventScroll: true });
  }
  function ensureTracker() {
    if (!config) return;
    if (tracker && identity.expires > Date.now()) return;
    tracker?.end();
    identity = readIdentity();
    tracker = createPlayTracker({ playerId: identity.playerId, send: async (data, keepalive) => {
      const response = await fetch(URL_EVENT, { method: 'POST', credentials: 'omit', keepalive,
        headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data),
        ...(globalThis.AbortSignal?.timeout ? { signal: AbortSignal.timeout(8000) } : {}) });
      if (!response.ok) throw new Error('Statistics unavailable');
    } });
  }
  link.addEventListener('click', show);
  close.addEventListener('click', hide);
  panel.addEventListener('keydown', event => {
    if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); hide(); }
    if (event.key === 'Tab') { event.preventDefault(); close.focus(); }
  });
  fetch('/api/analytics/config', { credentials: 'omit', cache: 'no-store',
    ...(globalThis.AbortSignal?.timeout ? { signal: AbortSignal.timeout(5000) } : {}) })
    .then(response => response.ok ? response.json() : null)
    .then(value => {
      if (!value?.enabled || value.protocol !== PROTOCOL) return;
      config = value;
      const address = value.ipMode === 'none' ? '' : value.ipMode === 'network' ? ' einen gekürzten Netzbereich,' : ' die vollständige IP-Adresse,';
      description.textContent = `Dieses Spiel erfasst automatisch${address} das ungefähre Land der Verbindung, eine zufällige Browser-Nummer, Spielstarts und aktive Spielzeit. Nur der Spielbetreiber kann die Statistik sehen. Aufbewahrung: 30 Tage. Pausen und Zeit in einem ausgeblendeten Tab zählen nicht als Spielzeit.`;
      link.hidden = currentPhase === 'playing';
      ensureTracker();
      setInterval(() => tracker?.flush(), 15000);
      onChange();
    }).catch(() => {});
  return {
    get blocked() { return !panel.hidden; },
    start() { ensureTracker(); tracker?.start(); },
    sync(phase, active) {
      currentPhase = phase;
      link.hidden = !config || phase === 'playing';
      if (config && !tracker?.active && phase === 'playing') { ensureTracker(); tracker.start(); }
      tracker?.setPlaying(active && phase === 'playing');
      if (phase === 'win' || phase === 'gameover') tracker?.end();
    },
    flush(keepalive = false) { tracker?.flush(keepalive); },
  };
}
