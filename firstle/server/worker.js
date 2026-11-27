// Hosted behind Sites dispatch: it authenticates and replaces the oai identity
// headers. Do not expose this handler directly on an untrusted origin.
const DAY = 86_400_000;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const TOKEN = /^[0-9a-f]{64}$/;
const LEGACY_POLICY = 'firstle-analytics-1';

function reply(body, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'private, no-store', 'Vary': 'Cookie',
    'X-Content-Type-Options': 'nosniff',
  } });
}

export function clientIP(request, mode = 'full') {
  if (mode === 'none') return null;
  // Never trust a client-supplied JSON value or X-Forwarded-For. The latter can
  // contain spoofed entries. Cloudflare's cross-zone placeholder is not a user.
  const raw = request.headers.get('cf-connecting-ip')?.trim().toLowerCase();
  if (!raw || raw === '2a06:98c0:3600::103') return null;
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(raw) && raw.split('.').every(p => Number(p) <= 255)) {
    const parts = raw.split('.').map(Number);
    return mode === 'network' ? `${parts.slice(0, 3).join('.')}.0/24` : parts.join('.');
  }
  try {
    const canonical = new URL(`http://[${raw}]/`).hostname.slice(1, -1);
    if (!canonical.includes(':')) return null;
    if (mode !== 'network') return canonical;
    const sides = canonical.split('::');
    const left = sides[0] ? sides[0].split(':') : [];
    const right = sides[1] ? sides[1].split(':') : [];
    const full = sides.length === 2 ? [...left, ...Array(8 - left.length - right.length).fill('0'), ...right] : left;
    return `${full.slice(0, 3).map(p => Number.parseInt(p, 16).toString(16)).join(':')}::/48`;
  } catch { return null; }
}

async function digest(token) {
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token));
  return [...new Uint8Array(bytes)].map(b => b.toString(16).padStart(2, '0')).join('');
}

export function clientCountry(request) {
  // Prefer Cloudflare's request metadata over any forwarded header. The body,
  // browser language and the edge data-center location are not geo evidence.
  const raw = request.cf?.country ?? request.headers.get('cf-ipcountry');
  if (typeof raw !== 'string') return null;
  const code = raw.trim().toUpperCase();
  if (code === 'T1') return code; // Cloudflare's Tor marker, not a country.
  return /^[A-Z]{2}$/.test(code) && !['XX', 'ZZ', 'EU', 'UN'].includes(code) ? code : null;
}

async function owner(request, env) {
  const id = request.headers.get('oai-authenticated-user-id');
  const email = request.headers.get('oai-authenticated-user-email');
  if (!id || !email) return false;
  const pinned = await env.DB.prepare("SELECT value FROM analytics_settings WHERE key = 'owner_id'").first();
  if (pinned) return pinned.value === id;
  if (!env.STATS_OWNER_EMAIL || email.toLowerCase() !== env.STATS_OWNER_EMAIL.toLowerCase()) return false;
  // Bootstrap only from the explicitly configured owner's verified identity;
  // subsequent requests are authorized by the stable Site-scoped user ID.
  await env.DB.prepare("INSERT OR IGNORE INTO analytics_settings (key, value) VALUES ('owner_id', ?)").bind(id).run();
  const row = await env.DB.prepare("SELECT value FROM analytics_settings WHERE key = 'owner_id'").first();
  return row?.value === id;
}

function staticResponse(asset, request, protectedPage = false) {
  const headers = {
    'Content-Type': asset.type, 'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'same-origin',
    'Cache-Control': protectedPage ? 'private, no-store' : 'public, max-age=0, must-revalidate',
  };
  if (protectedPage) {
    headers['Vary'] = 'Cookie';
    headers['X-Frame-Options'] = 'DENY';
    headers['Content-Security-Policy'] = "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; object-src 'none'; base-uri 'none'; frame-ancestors 'none'";
  }
  return new Response(request.method === 'HEAD' ? null : asset.body, { headers });
}

export function createWorker(assets = {}, clock = Date.now) {
  return { async fetch(request, env) {
    try {
      const url = new URL(request.url);
      const path = url.pathname;
      const mode = ['full', 'network', 'none'].includes(env.ANALYTICS_IP_MODE) ? env.ANALYTICS_IP_MODE : 'full';
      const enabled = env.ANALYTICS_ENABLED === 'true' && !!env.DB && !!env.STATS_OWNER_EMAIL;
      if (path === '/api/analytics/config' && request.method === 'GET') {
        return reply({ enabled, ipMode: mode, retentionDays: 30, protocol: 2, collection: 'automatic' });
      }
      if (path === '/api/analytics/event') {
        if (request.method !== 'POST') return reply({ error: 'Method not allowed' }, 405);
        if (!enabled) return reply({ error: 'Statistics disabled' }, 503);
        if (request.headers.get('origin') !== url.origin || request.headers.get('sec-fetch-site') === 'cross-site') {
          return reply({ error: 'Origin rejected' }, 403);
        }
        if (Number(request.headers.get('content-length') || 0) > 2048) return reply({ error: 'Payload too large' }, 413);
        const raw = await request.text();
        if (raw.length > 2048) return reply({ error: 'Payload too large' }, 413);
        let data;
        try { data = JSON.parse(raw); } catch { return reply({ error: 'Invalid JSON' }, 400); }
        if (!data || !UUID.test(data.sessionId ?? '') || !TOKEN.test(data.token ?? '')) return reply({ error: 'Invalid session' }, 400);
        const now = clock();
        await env.DB.prepare('DELETE FROM analytics_sessions WHERE started_at < ?').bind(now - 30 * DAY).run();
        const tokenHash = await digest(data.token);
        if (data.op === 'start') {
          // Keep already-open older clients compatible. New clients describe the
          // protocol version, without claiming that a consent dialog was shown.
          if ((data.version !== 2 && data.consent !== LEGACY_POLICY) || !UUID.test(data.playerId ?? '')) return reply({ error: 'Invalid start event' }, 400);
          const previous = await env.DB.prepare('SELECT token_hash FROM analytics_sessions WHERE id = ?').bind(data.sessionId).first();
          if (previous) return previous.token_hash === tokenHash ? reply({ ok: true }) : reply({ error: 'Session conflict' }, 409);
          const ip = clientIP(request, mode);
          const country = clientCountry(request);
          const limit = await env.DB.prepare('SELECT COUNT(*) AS n FROM analytics_sessions WHERE started_at > ? AND (player_id = ? OR (? IS NOT NULL AND ip = ?))').bind(now - 60_000, data.playerId, ip, ip).first();
          if (limit.n >= 30) return reply({ error: 'Too many starts' }, 429);
          await env.DB.prepare('INSERT OR IGNORE INTO analytics_sessions (id, token_hash, player_id, ip, country, started_at, last_seen) VALUES (?, ?, ?, ?, ?, ?, ?)').bind(data.sessionId, tokenHash, data.playerId, ip, country, now, now).run();
          return reply({ ok: true });
        }
        if (data.op === 'discard') {
          const row = await env.DB.prepare('SELECT token_hash FROM analytics_sessions WHERE id = ?').bind(data.sessionId).first();
          if (row && row.token_hash !== tokenHash) return reply({ error: 'Invalid session' }, 403);
          await env.DB.prepare('DELETE FROM analytics_sessions WHERE id = ? AND token_hash = ?').bind(data.sessionId, tokenHash).run();
          return reply({ ok: true });
        }
        if (data.op !== 'heartbeat' || !Number.isSafeInteger(data.activeMs) || data.activeMs < 0 || data.activeMs > 10_800_000 || typeof data.ended !== 'boolean') {
          return reply({ error: 'Invalid event' }, 400);
        }
        const session = await env.DB.prepare('SELECT token_hash, started_at, ip FROM analytics_sessions WHERE id = ?').bind(data.sessionId).first();
        if (!session || session.token_hash !== tokenHash || now - session.started_at > DAY) return reply({ error: 'Session expired or invalid' }, 403);
        // Absolute cumulative time makes retry, beacon/fetch races and out-of-order
        // deliveries idempotent. It can never exceed server-observed wall time.
        // A session already open during deployment may gain its missing country,
        // but never attach a new connection's country to a different stored IP.
        const country = session.ip && session.ip === clientIP(request, mode) ? clientCountry(request) : null;
        await env.DB.prepare('UPDATE analytics_sessions SET active_ms = MAX(active_ms, MIN(?, MAX(0, ? - started_at))), last_seen = MAX(last_seen, ?), ended = MAX(ended, ?), country = COALESCE(country, ?) WHERE id = ? AND token_hash = ?').bind(data.activeMs, now, now, data.ended ? 1 : 0, country, data.sessionId, tokenHash).run();
        return reply({ ok: true });
      }
      if (path === '/api/stats' || path === '/stats' || path === '/stats/') {
        if (!['GET', 'HEAD'].includes(request.method)) return reply({ error: 'Method not allowed' }, 405);
        if (!env.DB) return reply({ error: 'Statistics unavailable' }, 503);
        if (!(await owner(request, env))) {
          const signedIn = !!request.headers.get('oai-authenticated-user-id');
          if (path === '/api/stats') return reply({ error: signedIn ? 'Owner access only' : 'Sign in required' }, signedIn ? 403 : 401);
          if (signedIn) return new Response('Статистика доступна только владельцу игры.', { status: 403, headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'private, no-store' } });
          return staticResponse(assets['/stats-login.html'], request, true);
        }
        if (path !== '/api/stats') return staticResponse(assets['/stats.html'], request, true);
        const now = clock();
        const days = [1, 7, 30].includes(Number(url.searchParams.get('days'))) ? Number(url.searchParams.get('days')) : 30;
        const offset = Math.min(50_000, Math.max(0, Number.parseInt(url.searchParams.get('offset') || '0', 10) || 0));
        const from = now - days * DAY;
        await env.DB.prepare('DELETE FROM analytics_sessions WHERE started_at < ?').bind(now - 30 * DAY).run();
        const results = await env.DB.batch([
          env.DB.prepare('SELECT COUNT(*) AS games, COUNT(DISTINCT player_id) AS players, COALESCE(SUM(active_ms), 0) AS active_ms FROM analytics_sessions WHERE started_at >= ?').bind(from),
          env.DB.prepare('SELECT COUNT(*) AS n FROM (SELECT player_id, ip FROM analytics_sessions WHERE started_at >= ? GROUP BY player_id, ip)').bind(from),
          env.DB.prepare(`SELECT grouped.*,
            CASE WHEN grouped.ip IS NOT NULL THEN
              (SELECT country FROM analytics_sessions known
               WHERE known.ip = grouped.ip AND known.country IS NOT NULL
               ORDER BY known.started_at DESC, known.id DESC LIMIT 1)
            ELSE
              (SELECT country FROM analytics_sessions known
               WHERE known.player_id = grouped.player_id AND known.ip IS NULL AND known.country IS NOT NULL
               ORDER BY known.started_at DESC, known.id DESC LIMIT 1)
            END AS country
            FROM (SELECT player_id, ip, COUNT(*) AS games, SUM(active_ms) AS active_ms,
              MIN(started_at) AS first_seen, MAX(last_seen) AS last_seen
              FROM analytics_sessions WHERE started_at >= ? GROUP BY player_id, ip
              ORDER BY last_seen DESC, player_id, ip LIMIT 100 OFFSET ?) grouped
            ORDER BY last_seen DESC, player_id, ip`).bind(from, offset),
        ]);
        return reply({ days, offset, pageSize: 100, totalRows: results[1].results[0].n, summary: results[0].results[0], rows: results[2].results, generatedAt: now, retentionDays: 30 });
      }
      // Internal HTML templates cannot bypass the protected /stats route.
      if (path === '/stats.html' || path === '/stats-login.html') return reply({ error: 'Not found' }, 404);
      if (!['GET', 'HEAD'].includes(request.method)) return reply({ error: 'Method not allowed' }, 405);
      const asset = assets[path === '/' ? '/index.html' : path];
      if (asset) return staticResponse(asset, request);
      return reply({ error: 'Not found' }, 404);
    } catch {
      // Do not log payloads, IP addresses, session capabilities or auth headers.
      return reply({ error: 'Statistics temporarily unavailable' }, 503);
    }
  } };
}

export default createWorker(typeof ASSETS === 'undefined' ? {} : ASSETS);
