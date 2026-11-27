const POLICY = 'firstle-analytics-1';
const DAY = 86_400_000;
const URL_EVENT = '/api/analytics/event';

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
        await send({ op: 'start', sessionId: s.sessionId, token: s.token, playerId, consent: POLICY }, s.keepalive);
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
  const accept = document.querySelector('#privacy-accept');
  const reject = document.querySelector('#privacy-reject');
  const description = document.querySelector('#privacy-description');
  let config = null;
  let choice = null;
  let tracker = null;
  let interval = null;
  let currentPhase = 'title';
  let expired = false;
  function read() { try { return JSON.parse(localStorage.getItem('firstle.analytics')); } catch { return null; } }
  function show() { panel.hidden = false; document.querySelector('#viewport').inert = true; onChange(); reject.focus(); }
  function hide() {
    panel.hidden = true; document.querySelector('#viewport').inert = false; onChange();
    const action = document.querySelector('#again');
    (action.hidden ? document.querySelector('#game') : action).focus({ preventScroll: true });
  }
  function remember(enabled) {
    tracker?.end();
    tracker = null;
    if (interval) clearInterval(interval);
    interval = null;
    choice = { enabled, expires: Date.now() + 30 * DAY, policy: config.policy, ipMode: config.ipMode,
      playerId: enabled ? crypto.randomUUID() : null };
    try { localStorage.setItem('firstle.analytics', JSON.stringify(choice)); } catch { /* Per-tab choice still works. */ }
    enable();
    hide();
  }
  function enable() {
    if (!choice?.enabled) return;
    tracker = createPlayTracker({ playerId: choice.playerId, send: async (data, keepalive) => {
      const response = await fetch(URL_EVENT, { method: 'POST', credentials: 'omit', keepalive,
        headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data),
        ...(globalThis.AbortSignal?.timeout ? { signal: AbortSignal.timeout(8000) } : {}) });
      if (!response.ok) throw new Error('Statistics unavailable');
    } });
    interval = setInterval(() => {
      if (choice.expires < Date.now()) {
        tracker.end(); tracker = null; clearInterval(interval); interval = null;
        expired = true; choice = null;
        if (currentPhase !== 'playing') show();
      } else tracker.flush();
    }, 15000);
  }
  link.addEventListener('click', show);
  accept.addEventListener('click', () => remember(true));
  reject.addEventListener('click', () => remember(false));
  panel.addEventListener('keydown', event => {
    if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); if (choice) hide(); else remember(false); }
    if (event.key === 'Tab') {
      if (event.shiftKey && document.activeElement === reject) { event.preventDefault(); accept.focus(); }
      if (!event.shiftKey && document.activeElement === accept) { event.preventDefault(); reject.focus(); }
    }
  });
  fetch('/api/analytics/config', { credentials: 'omit', cache: 'no-store',
    ...(globalThis.AbortSignal?.timeout ? { signal: AbortSignal.timeout(5000) } : {}) })
    .then(response => response.ok ? response.json() : null)
    .then(value => {
      if (!value?.enabled || value.policy !== POLICY) return;
      config = value;
      const address = value.ipMode === 'none' ? '' : value.ipMode === 'network' ? ' einen gekürzten Netzbereich,' : ' die vollständige IP-Adresse,';
      description.textContent = `Mit deiner Erlaubnis sieht der Spielbetreiber${address} eine zufällige Browser-Nummer, Spielstarts und aktive Spielzeit. Nur er hat Zugriff. Aufbewahrung: 30 Tage. Ohne Statistik kannst du genauso spielen. Wenn du ein Kind bist, frage bitte einen Erwachsenen. Du kannst deine Wahl hier jederzeit ändern.`;
      link.hidden = false;
      choice = read();
      if (!choice || choice.expires <= Date.now() || choice.policy !== value.policy || choice.ipMode !== value.ipMode || (choice.enabled && typeof choice.playerId !== 'string')) { choice = null; show(); }
      else { enable(); onChange(); }
    }).catch(() => {});
  return {
    get blocked() { return !panel.hidden; },
    start() { if (tracker) tracker.start(); },
    sync(phase, active) {
      currentPhase = phase;
      link.hidden = !config || phase === 'playing';
      if (expired && phase !== 'playing') { expired = false; show(); }
      if (tracker && !tracker.active && phase === 'playing') tracker.start();
      tracker?.setPlaying(active && phase === 'playing');
      if (phase === 'win' || phase === 'gameover') tracker?.end();
    },
    flush(keepalive = false) { tracker?.flush(keepalive); },
  };
}
