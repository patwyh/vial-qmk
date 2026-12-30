// ErgoKeeb Configurator — Cloudflare Worker + D1 Analytics Backend
// Serves static assets via env.ASSETS and handles privacy-friendly visit & usage analytics under /api/stats/*.

const ALLOWED_EVENTS = new Set([
  'page_view',
  'tab_view',
  'hid_connect',
  'hid_disconnect',
  'fw_download',
  'manual_view',
  'manual_download',
  'feature_action',
]);

const BOT_UA_RE = /bot|crawler|spider|headless|curl|wget|python-requests|go-http-client|uptime|pingdom/i;
const MAX_BODY_BYTES = 2048;

const SCHEMA_STATEMENTS = [
  `CREATE TABLE IF NOT EXISTS events (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    ts INTEGER NOT NULL,
    day TEXT NOT NULL,
    visitor_hash TEXT NOT NULL,
    session_id TEXT NOT NULL,
    event_type TEXT NOT NULL,
    page TEXT NOT NULL DEFAULT '/',
    tab TEXT DEFAULT '',
    target TEXT DEFAULT '',
    meta_json TEXT DEFAULT '',
    country TEXT DEFAULT 'XX',
    referrer TEXT DEFAULT '',
    browser TEXT DEFAULT 'Other',
    os TEXT DEFAULT 'Other',
    device_type TEXT DEFAULT 'desktop',
    webhid INTEGER DEFAULT 0,
    theme TEXT DEFAULT 'dark',
    is_connected INTEGER DEFAULT 0
  )`,
  `CREATE INDEX IF NOT EXISTS idx_events_ts ON events(ts)`,
  `CREATE INDEX IF NOT EXISTS idx_events_day_type ON events(day, event_type)`,
  `CREATE INDEX IF NOT EXISTS idx_events_type_ts ON events(event_type, ts)`,
];

let schemaInitPromise = null;

function corsHeaders() {
  return {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Stats-Key',
    'Access-Control-Max-Age': '86400',
  };
}

function jsonResponse(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      ...corsHeaders(),
    },
  });
}

function safeStr(val, maxLen) {
  if (val === undefined || val === null) return '';
  return String(val).trim().slice(0, maxLen);
}

function safeParseJson(str) {
  if (!str) return {};
  try {
    const parsed = JSON.parse(str);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function parseBrowser(ua) {
  if (!ua) return 'Other';
  if (/Edg\//i.test(ua)) return 'Edge';
  if (/Brave/i.test(ua)) return 'Brave';
  if (/OPR\/|Opera/i.test(ua)) return 'Opera';
  if (/Chrome\/|CriOS\//i.test(ua) && !/Chromium\//i.test(ua)) return 'Chrome';
  if (/Firefox\/|FxiOS\//i.test(ua)) return 'Firefox';
  if (/Safari\//i.test(ua) && !/Chrome\//i.test(ua)) return 'Safari';
  return 'Other';
}

function parseOs(ua) {
  if (!ua) return 'Other';
  if (/Windows NT|Win64|Win32/i.test(ua)) return 'Windows';
  if (/iPhone|iPad|iPod/i.test(ua)) return 'iOS';
  if (/Android/i.test(ua)) return 'Android';
  if (/CrOS/i.test(ua)) return 'ChromeOS';
  if (/Macintosh|Mac OS X/i.test(ua)) return 'macOS';
  if (/Linux/i.test(ua)) return 'Linux';
  return 'Other';
}

function parseDeviceType(ua) {
  if (!ua) return 'desktop';
  if (/iPad|Tablet|PlayBook|Silk/i.test(ua) || (/Android/i.test(ua) && !/Mobile/i.test(ua))) {
    return 'tablet';
  }
  if (/Mobi|iPhone|iPod|Android/i.test(ua)) {
    return 'mobile';
  }
  return 'desktop';
}

function cleanReferrer(rawRef, reqHost) {
  const s = safeStr(rawRef, 300);
  if (!s) return 'direct';
  try {
    const u = new URL(s);
    const host = u.hostname.toLowerCase().replace(/^www\./, '');
    const selfHost = String(reqHost || '').toLowerCase().replace(/^www\./, '');
    if (!host || host === 'config.ergokeeb.com' || (selfHost && host === selfHost)) {
      return 'direct';
    }
    return host.slice(0, 100);
  } catch {
    return 'direct';
  }
}

async function computeVisitorHash(day, ip, ua, salt) {
  const input = `${day}|${ip || 'unknown'}|${ua || ''}|${salt || 'ergokeeb-v1'}`;
  const data = new TextEncoder().encode(input);
  const digest = await crypto.subtle.digest('SHA-256', data);
  const bytes = new Uint8Array(digest);
  let hex = '';
  for (let i = 0; i < 8; i++) {
    hex += bytes[i].toString(16).padStart(2, '0');
  }
  return hex;
}

function constantTimeEqual(a, b) {
  const s1 = String(a || '');
  const s2 = String(b || '');
  const maxLen = Math.max(s1.length, s2.length);
  let diff = s1.length ^ s2.length;
  for (let i = 0; i < maxLen; i++) {
    diff |= (s1.charCodeAt(i) || 0) ^ (s2.charCodeAt(i) || 0);
  }
  return diff === 0;
}

function extractAuthKey(request) {
  const auth = request.headers.get('Authorization') || '';
  if (auth.toLowerCase().startsWith('bearer ')) {
    return auth.slice(7).trim();
  }
  return (request.headers.get('X-Stats-Key') || '').trim();
}

function checkAdminAuth(request, env) {
  if (!env.STATS_KEY) {
    return jsonResponse(
      { error: 'STATS_KEY secret is not configured in Cloudflare Workers Settings.' },
      503
    );
  }
  const provided = extractAuthKey(request);
  if (!provided || !constantTimeEqual(provided, env.STATS_KEY)) {
    return jsonResponse({ error: 'Unauthorized: invalid or missing STATS_KEY.' }, 401);
  }
  if (!env.STATS_DB) {
    return jsonResponse({ error: 'STATS_DB D1 database is not bound yet.' }, 503);
  }
  return null;
}

async function ensureSchema(db) {
  if (!schemaInitPromise) {
    schemaInitPromise = db
      .batch(SCHEMA_STATEMENTS.map((sql) => db.prepare(sql)))
      .catch((err) => {
        schemaInitPromise = null;
        throw err;
      });
  }
  return schemaInitPromise;
}

function parseRange(raw) {
  const r = String(raw || '30d').toLowerCase();
  const now = Date.now();
  if (r === '24h') return { range: '24h', sinceTs: now - 24 * 60 * 60 * 1000 };
  if (r === '7d') return { range: '7d', sinceTs: now - 7 * 24 * 60 * 60 * 1000 };
  if (r === '90d') return { range: '90d', sinceTs: now - 90 * 24 * 60 * 60 * 1000 };
  if (r === 'all') return { range: 'all', sinceTs: 0 };
  return { range: '30d', sinceTs: now - 30 * 24 * 60 * 60 * 1000 };
}

function csvEscape(val) {
  const s = val === undefined || val === null ? '' : String(val);
  if (/[",\r\n]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

async function handleRecordEvent(request, env, url) {
  const ua = request.headers.get('User-Agent') || '';
  if (BOT_UA_RE.test(ua)) {
    return new Response(null, { status: 204, headers: corsHeaders() });
  }

  let rawText = '';
  try {
    rawText = await request.text();
  } catch {
    return jsonResponse({ error: 'Failed to read request body.' }, 400);
  }
  const byteLen = new TextEncoder().encode(rawText).length;
  if (byteLen > MAX_BODY_BYTES) {
    return jsonResponse({ error: 'Payload too large (max 2048 bytes).' }, 400);
  }

  let body = null;
  try {
    body = JSON.parse(rawText || '{}');
  } catch {
    return jsonResponse({ error: 'Invalid JSON payload.' }, 400);
  }

  const eventType = safeStr(body?.event_type ?? body?.eventType, 32);
  if (!ALLOWED_EVENTS.has(eventType)) {
    return jsonResponse({ error: `Invalid event_type: ${eventType || '(empty)'}` }, 400);
  }

  if (!env.STATS_DB) {
    return jsonResponse({ ok: true, stored: false, reason: 'STATS_DB_NOT_BOUND' }, 202);
  }

  await ensureSchema(env.STATS_DB);

  const now = Date.now();
  const day = new Date(now).toISOString().slice(0, 10);
  const ip = request.headers.get('CF-Connecting-IP') || '';
  const visitorHash = await computeVisitorHash(day, ip, ua, env.STATS_SALT);
  const sessionId = safeStr(body.session_id ?? body.sessionId, 64) || visitorHash;
  const page = safeStr(body.page || '/', 120) || '/';
  const tab = safeStr(body.tab || '', 40);
  const target = safeStr(body.target || '', 120);

  let metaObj = {};
  if (body.meta && typeof body.meta === 'object') {
    metaObj = body.meta;
  } else if (typeof body.meta_json === 'string' && body.meta_json) {
    metaObj = safeParseJson(body.meta_json);
  }
  const metaJson = JSON.stringify(metaObj).slice(0, 512);

  const country = safeStr(request.cf?.country || 'XX', 8).toUpperCase() || 'XX';
  const rawRef = body.referrer || metaObj.referrer || request.headers.get('Referer') || '';
  const referrer = cleanReferrer(rawRef, url.hostname);
  const browser = parseBrowser(ua);
  const os = parseOs(ua);
  const deviceType = parseDeviceType(ua);
  const webhid = body.webhid ? 1 : (metaObj.webhid ? 1 : 0);
  const theme = safeStr(body.theme || metaObj.theme || 'dark', 16) === 'light' ? 'light' : 'dark';
  const isConnected = body.is_connected || body.isConnected ? 1 : 0;

  await env.STATS_DB.prepare(
    `INSERT INTO events (
      ts, day, visitor_hash, session_id, event_type, page, tab, target, meta_json,
      country, referrer, browser, os, device_type, webhid, theme, is_connected
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  )
    .bind(
      now,
      day,
      visitorHash,
      sessionId,
      eventType,
      page,
      tab,
      target,
      metaJson,
      country,
      referrer,
      browser,
      os,
      deviceType,
      webhid,
      theme,
      isConnected
    )
    .run();

  return jsonResponse({ ok: true, stored: true }, 202);
}

async function handleSummary(env, url) {
  const { range, sinceTs } = parseRange(url.searchParams.get('range'));
  const db = env.STATS_DB;

  const results = await db.batch([
    db.prepare(
      `SELECT
        SUM(CASE WHEN event_type = 'page_view' THEN 1 ELSE 0 END) AS pageViews,
        COUNT(DISTINCT CASE WHEN event_type = 'page_view' THEN visitor_hash END) AS uniqueVisitors,
        COUNT(DISTINCT session_id) AS sessions,
        SUM(CASE WHEN event_type = 'hid_connect' THEN 1 ELSE 0 END) AS hidConnects,
        COUNT(DISTINCT CASE WHEN event_type = 'hid_connect' THEN visitor_hash END) AS uniqueConnectedVisitors,
        COUNT(DISTINCT CASE WHEN webhid = 1 THEN session_id END) AS webhidSupportedSessions,
        SUM(CASE WHEN event_type = 'fw_download' THEN 1 ELSE 0 END) AS fwDownloads,
        SUM(CASE WHEN event_type = 'manual_view' THEN 1 ELSE 0 END) AS manualViews,
        SUM(CASE WHEN event_type = 'manual_download' THEN 1 ELSE 0 END) AS manualDownloads,
        SUM(CASE WHEN event_type = 'feature_action' THEN 1 ELSE 0 END) AS featureActions
      FROM events WHERE ts >= ?`
    ).bind(sinceTs),
    db.prepare(
      `SELECT
        day,
        SUM(CASE WHEN event_type = 'page_view' THEN 1 ELSE 0 END) AS visits,
        COUNT(DISTINCT CASE WHEN event_type = 'page_view' THEN visitor_hash END) AS uniqueVisitors,
        SUM(CASE WHEN event_type = 'hid_connect' THEN 1 ELSE 0 END) AS connects,
        SUM(CASE WHEN event_type IN ('fw_download', 'manual_download') THEN 1 ELSE 0 END) AS downloads
      FROM events WHERE ts >= ?
      GROUP BY day ORDER BY day ASC`
    ).bind(sinceTs),
    db.prepare(
      `SELECT
        target AS name,
        COUNT(*) AS count,
        COUNT(DISTINCT visitor_hash) AS uniqueVisitors,
        MAX(meta_json) AS metaJson
      FROM events
      WHERE ts >= ? AND event_type = 'hid_connect' AND target != ''
      GROUP BY target ORDER BY count DESC LIMIT 30`
    ).bind(sinceTs),
    db.prepare(
      `SELECT tab AS name, COUNT(*) AS count
      FROM events
      WHERE ts >= ? AND event_type = 'tab_view' AND tab != ''
      GROUP BY tab ORDER BY count DESC LIMIT 30`
    ).bind(sinceTs),
    db.prepare(
      `SELECT target AS name, COUNT(*) AS count
      FROM events
      WHERE ts >= ? AND event_type = 'feature_action' AND target != ''
      GROUP BY target ORDER BY count DESC LIMIT 30`
    ).bind(sinceTs),
    db.prepare(
      `SELECT
        event_type AS type,
        target,
        COUNT(*) AS count,
        MAX(meta_json) AS metaJson
      FROM events
      WHERE ts >= ? AND event_type IN ('fw_download', 'manual_download', 'manual_view')
      GROUP BY event_type, target ORDER BY count DESC LIMIT 50`
    ).bind(sinceTs),
    db.prepare(
      `SELECT country AS name, COUNT(*) AS count
      FROM events
      WHERE ts >= ? AND event_type = 'page_view'
      GROUP BY country ORDER BY count DESC LIMIT 20`
    ).bind(sinceTs),
    db.prepare(
      `SELECT referrer AS name, COUNT(*) AS count
      FROM events
      WHERE ts >= ? AND event_type = 'page_view'
      GROUP BY referrer ORDER BY count DESC LIMIT 20`
    ).bind(sinceTs),
    db.prepare(
      `SELECT browser AS name, COUNT(*) AS count
      FROM events
      WHERE ts >= ? AND event_type = 'page_view'
      GROUP BY browser ORDER BY count DESC LIMIT 15`
    ).bind(sinceTs),
    db.prepare(
      `SELECT os AS name, COUNT(*) AS count
      FROM events
      WHERE ts >= ? AND event_type = 'page_view'
      GROUP BY os ORDER BY count DESC LIMIT 15`
    ).bind(sinceTs),
    db.prepare(
      `SELECT theme AS name, COUNT(*) AS count
      FROM events
      WHERE ts >= ? AND event_type = 'page_view'
      GROUP BY theme ORDER BY count DESC`
    ).bind(sinceTs),
    db.prepare(
      `SELECT
        ts, event_type AS eventType, page, tab, target, country, browser, os,
        referrer, is_connected AS isConnected, meta_json AS metaJson
      FROM events
      WHERE ts >= ?
      ORDER BY ts DESC LIMIT 50`
    ).bind(sinceTs),
  ]);

  const totalsRow = (results[0]?.results && results[0].results[0]) || {};
  const toNum = (v) => Number(v) || 0;

  return jsonResponse({
    ok: true,
    engine: 'cloudflare-d1',
    range,
    sinceTs,
    generatedAt: new Date().toISOString(),
    totals: {
      pageViews: toNum(totalsRow.pageViews),
      uniqueVisitors: toNum(totalsRow.uniqueVisitors),
      sessions: toNum(totalsRow.sessions),
      hidConnects: toNum(totalsRow.hidConnects),
      uniqueConnectedVisitors: toNum(totalsRow.uniqueConnectedVisitors),
      webhidSupportedSessions: toNum(totalsRow.webhidSupportedSessions),
      fwDownloads: toNum(totalsRow.fwDownloads),
      manualViews: toNum(totalsRow.manualViews),
      manualDownloads: toNum(totalsRow.manualDownloads),
      featureActions: toNum(totalsRow.featureActions),
    },
    daily: (results[1]?.results || []).map((r) => ({
      day: r.day,
      visits: toNum(r.visits),
      uniqueVisitors: toNum(r.uniqueVisitors),
      connects: toNum(r.connects),
      downloads: toNum(r.downloads),
    })),
    keyboards: (results[2]?.results || []).map((r) => ({
      name: r.name,
      count: toNum(r.count),
      uniqueVisitors: toNum(r.uniqueVisitors),
      meta: safeParseJson(r.metaJson),
    })),
    tabs: (results[3]?.results || []).map((r) => ({ name: r.name, count: toNum(r.count) })),
    features: (results[4]?.results || []).map((r) => ({ name: r.name, count: toNum(r.count) })),
    downloads: (results[5]?.results || []).map((r) => ({
      type: r.type,
      target: r.target || '(unknown)',
      count: toNum(r.count),
      meta: safeParseJson(r.metaJson),
    })),
    countries: (results[6]?.results || []).map((r) => ({ name: r.name || 'XX', count: toNum(r.count) })),
    referrers: (results[7]?.results || []).map((r) => ({ name: r.name || 'direct', count: toNum(r.count) })),
    browsers: (results[8]?.results || []).map((r) => ({ name: r.name || 'Other', count: toNum(r.count) })),
    oses: (results[9]?.results || []).map((r) => ({ name: r.name || 'Other', count: toNum(r.count) })),
    themes: (results[10]?.results || []).map((r) => ({ name: r.name || 'dark', count: toNum(r.count) })),
    recent: (results[11]?.results || []).map((r) => ({
      ts: toNum(r.ts),
      eventType: r.eventType,
      page: r.page || '/',
      tab: r.tab || '',
      target: r.target || '',
      country: r.country || 'XX',
      browser: r.browser || 'Other',
      os: r.os || 'Other',
      referrer: r.referrer || 'direct',
      isConnected: Boolean(r.isConnected),
      meta: safeParseJson(r.metaJson),
    })),
  });
}

async function handleExportCsv(env, url) {
  const { range, sinceTs } = parseRange(url.searchParams.get('range'));
  const { results } = await env.STATS_DB.prepare(
    `SELECT ts, day, visitor_hash, session_id, event_type, page, tab, target, meta_json,
      country, referrer, browser, os, device_type, webhid, theme, is_connected
    FROM events WHERE ts >= ? ORDER BY ts DESC LIMIT 10000`
  )
    .bind(sinceTs)
    .all();

  const headers = [
    'ts',
    'iso_time',
    'day',
    'visitor_hash',
    'session_id',
    'event_type',
    'page',
    'tab',
    'target',
    'country',
    'referrer',
    'browser',
    'os',
    'device_type',
    'webhid',
    'theme',
    'is_connected',
    'meta_json',
  ];
  const lines = [headers.join(',')];
  for (const r of results || []) {
    lines.push(
      [
        r.ts,
        new Date(Number(r.ts) || 0).toISOString(),
        r.day,
        r.visitor_hash,
        r.session_id,
        r.event_type,
        r.page,
        r.tab,
        r.target,
        r.country,
        r.referrer,
        r.browser,
        r.os,
        r.device_type,
        r.webhid,
        r.theme,
        r.is_connected,
        r.meta_json,
      ]
        .map(csvEscape)
        .join(',')
    );
  }

  return new Response(lines.join('\r\n'), {
    status: 200,
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="ergokeeb-analytics-${range}.csv"`,
      'Cache-Control': 'no-store',
      ...corsHeaders(),
    },
  });
}

async function handleReset(request, env) {
  let body = {};
  try {
    body = await request.json();
  } catch {
    return jsonResponse({ error: 'Invalid JSON body.' }, 400);
  }
  if (!body || body.confirm !== true) {
    return jsonResponse({ error: 'Confirmation required: pass { "confirm": true }.' }, 400);
  }

  let result;
  if (body.olderThanDays !== undefined && body.olderThanDays !== null && body.olderThanDays !== '') {
    const days = Number(body.olderThanDays);
    if (!Number.isFinite(days) || days < 0) {
      return jsonResponse({ error: 'Invalid olderThanDays value.' }, 400);
    }
    const cutoffTs = Date.now() - days * 24 * 60 * 60 * 1000;
    result = await env.STATS_DB.prepare(`DELETE FROM events WHERE ts < ?`).bind(cutoffTs).run();
  } else {
    result = await env.STATS_DB.prepare(`DELETE FROM events`).run();
  }

  return jsonResponse({ ok: true, deleted: Number(result?.meta?.changes) || 0 });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (!url.pathname.startsWith('/api/stats')) {
      return env.ASSETS.fetch(request);
    }

    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: corsHeaders() });
    }

    try {
      if (request.method === 'GET' && url.pathname === '/api/stats/health') {
        return jsonResponse({
          ok: true,
          engine: 'cloudflare-d1',
          dbBound: Boolean(env.STATS_DB),
          keyConfigured: Boolean(env.STATS_KEY),
          now: new Date().toISOString(),
        });
      }

      if (request.method === 'POST' && url.pathname === '/api/stats/event') {
        return await handleRecordEvent(request, env, url);
      }

      if (request.method === 'GET' && url.pathname === '/api/stats/summary') {
        const authErr = checkAdminAuth(request, env);
        if (authErr) return authErr;
        await ensureSchema(env.STATS_DB);
        return await handleSummary(env, url);
      }

      if (request.method === 'GET' && url.pathname === '/api/stats/export.csv') {
        const authErr = checkAdminAuth(request, env);
        if (authErr) return authErr;
        await ensureSchema(env.STATS_DB);
        return await handleExportCsv(env, url);
      }

      if (request.method === 'POST' && url.pathname === '/api/stats/reset') {
        const authErr = checkAdminAuth(request, env);
        if (authErr) return authErr;
        await ensureSchema(env.STATS_DB);
        return await handleReset(request, env);
      }

      return jsonResponse({ error: `Not found: ${request.method} ${url.pathname}` }, 404);
    } catch (err) {
      return jsonResponse({ error: err?.message || 'Internal analytics error.' }, 500);
    }
  },
};
