// ErgoKeeb Firmware Studio — Visit & Usage Analytics Manager
// Supports both local dev tracking (analytics-local.json) and live Cloudflare Worker + D1 proxy.

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const STUDIO_DIR = __dirname;
const CONFIG_FILE = path.join(STUDIO_DIR, 'analytics-config.json');
const LOCAL_EVENTS_FILE = path.join(STUDIO_DIR, 'analytics-local.json');
const MAX_LOCAL_EVENTS = 10000;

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

function safeStr(val, maxLen) {
  if (val === undefined || val === null) return '';
  return String(val).trim().slice(0, maxLen);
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
  if (/Mobi|iPhone|iPod|Android/i.test(ua)) return 'mobile';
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

function csvEscape(val) {
  const s = val === undefined || val === null ? '' : String(val);
  if (/[",\r\n]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

function atomicWriteJson(filePath, data) {
  const tmp = `${filePath}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2), 'utf8');
  fs.renameSync(tmp, filePath);
}

function readConfig() {
  const defaults = {
    remoteUrl: 'https://config.ergokeeb.com',
    statsKey: '',
    defaultSource: 'prod',
  };
  try {
    if (!fs.existsSync(CONFIG_FILE)) return defaults;
    const raw = JSON.parse(fs.readFileSync(CONFIG_FILE, 'utf8'));
    return {
      remoteUrl: String(raw.remoteUrl || defaults.remoteUrl).trim().replace(/\/+$/, '') || defaults.remoteUrl,
      statsKey: String(raw.statsKey || ''),
      defaultSource: raw.defaultSource === 'local' ? 'local' : 'prod',
    };
  } catch {
    return defaults;
  }
}

function getPublicConfig() {
  const cfg = readConfig();
  const key = cfg.statsKey || '';
  const localEvents = readLocalEvents();
  return {
    remoteUrl: cfg.remoteUrl,
    hasStatsKey: Boolean(key),
    statsKeyHint: key.length >= 6 ? `${key.slice(0, 2)}••••${key.slice(-2)}` : key ? '••••' : '',
    defaultSource: cfg.defaultSource,
    localEventCount: localEvents.length,
  };
}

function saveConfig(patch = {}) {
  const current = readConfig();
  const next = { ...current };
  if (patch.remoteUrl !== undefined) {
    const cleaned = String(patch.remoteUrl || '').trim().replace(/\/+$/, '');
    if (!cleaned || !/^https?:\/\//i.test(cleaned)) {
      throw new Error('Remote URL must start with https:// or http://');
    }
    next.remoteUrl = cleaned;
  }
  if (patch.statsKey !== undefined && patch.statsKey !== '__KEEP__') {
    next.statsKey = String(patch.statsKey || '').trim();
  }
  if (patch.defaultSource === 'local' || patch.defaultSource === 'prod') {
    next.defaultSource = patch.defaultSource;
  }
  atomicWriteJson(CONFIG_FILE, next);
  return getPublicConfig();
}

function readLocalEvents() {
  try {
    if (!fs.existsSync(LOCAL_EVENTS_FILE)) return [];
    const parsed = JSON.parse(fs.readFileSync(LOCAL_EVENTS_FILE, 'utf8'));
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveLocalEvents(events) {
  const trimmed = events.length > MAX_LOCAL_EVENTS ? events.slice(events.length - MAX_LOCAL_EVENTS) : events;
  atomicWriteJson(LOCAL_EVENTS_FILE, trimmed);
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

function recordLocalEvent(req, body) {
  const ua = String(req.headers['user-agent'] || '');
  if (BOT_UA_RE.test(ua)) {
    return { ok: true, stored: false, ignored: 'bot' };
  }

  const eventType = safeStr(body?.event_type ?? body?.eventType, 32);
  if (!ALLOWED_EVENTS.has(eventType)) {
    const err = new Error(`Invalid event_type: ${eventType || '(empty)'}`);
    err.statusCode = 400;
    throw err;
  }

  const now = Date.now();
  const day = new Date(now).toISOString().slice(0, 10);
  const ip = String(req.socket?.remoteAddress || '127.0.0.1');
  const visitorHash = crypto
    .createHash('sha256')
    .update(`${day}|${ip}|${ua}|ergokeeb-local-v1`)
    .digest('hex')
    .slice(0, 16);

  const sessionId = safeStr(body.session_id ?? body.sessionId, 64) || visitorHash;
  const page = safeStr(body.page || '/', 120) || '/';
  const tab = safeStr(body.tab || '', 40);
  const target = safeStr(body.target || '', 120);

  let meta = {};
  if (body.meta && typeof body.meta === 'object') {
    meta = body.meta;
  } else if (typeof body.meta_json === 'string' && body.meta_json) {
    try {
      const parsed = JSON.parse(body.meta_json);
      if (parsed && typeof parsed === 'object') meta = parsed;
    } catch {
      meta = {};
    }
  }
  const metaJson = JSON.stringify(meta).slice(0, 512);
  const reqHost = String(req.headers.host || '127.0.0.1').split(':')[0];
  const rawRef = body.referrer || meta.referrer || req.headers.referer || '';

  const entry = {
    ts: now,
    day,
    visitor_hash: visitorHash,
    session_id: sessionId,
    event_type: eventType,
    page,
    tab,
    target,
    meta_json: metaJson,
    country: safeStr(body.country || req.headers['cf-ipcountry'] || 'LO', 8).toUpperCase() || 'LO',
    referrer: cleanReferrer(rawRef, reqHost),
    browser: parseBrowser(ua),
    os: parseOs(ua),
    device_type: parseDeviceType(ua),
    webhid: body.webhid ? 1 : meta.webhid ? 1 : 0,
    theme: safeStr(body.theme || meta.theme || 'dark', 16) === 'light' ? 'light' : 'dark',
    is_connected: body.is_connected || body.isConnected ? 1 : 0,
  };

  const events = readLocalEvents();
  events.push(entry);
  saveLocalEvents(events);

  return { ok: true, stored: true, local: true };
}

function safeParseJson(str) {
  if (!str) return {};
  try {
    const p = JSON.parse(str);
    return p && typeof p === 'object' ? p : {};
  } catch {
    return {};
  }
}

function computeLocalSummary(rawRange) {
  const { range, sinceTs } = parseRange(rawRange);
  const events = readLocalEvents().filter((e) => Number(e.ts) >= sinceTs);

  let pageViews = 0;
  let hidConnects = 0;
  let fwDownloads = 0;
  let manualViews = 0;
  let manualDownloads = 0;
  let featureActions = 0;

  const uniqueVisitors = new Set();
  const sessions = new Set();
  const uniqueConnectedVisitors = new Set();
  const webhidSupportedSessions = new Set();

  const dailyMap = new Map();
  const kbMap = new Map();
  const tabMap = new Map();
  const featMap = new Map();
  const dlMap = new Map();
  const countryMap = new Map();
  const refMap = new Map();
  const browserMap = new Map();
  const osMap = new Map();
  const themeMap = new Map();

  const incMap = (map, key, val = 1) => {
    const k = key || 'Other';
    map.set(k, (map.get(k) || 0) + val);
  };

  for (const e of events) {
    const type = e.event_type;
    const vh = e.visitor_hash || '';
    const sid = e.session_id || vh;
    const day = e.day || new Date(Number(e.ts) || 0).toISOString().slice(0, 10);
    const meta = safeParseJson(e.meta_json);

    sessions.add(sid);
    if (e.webhid) webhidSupportedSessions.add(sid);

    if (!dailyMap.has(day)) {
      dailyMap.set(day, { day, visits: 0, visitors: new Set(), connects: 0, downloads: 0 });
    }
    const dBucket = dailyMap.get(day);

    if (type === 'page_view') {
      pageViews++;
      uniqueVisitors.add(vh);
      dBucket.visits++;
      dBucket.visitors.add(vh);
      incMap(countryMap, e.country || 'LO');
      incMap(refMap, e.referrer || 'direct');
      incMap(browserMap, e.browser || 'Other');
      incMap(osMap, e.os || 'Other');
      incMap(themeMap, e.theme || 'dark');
    } else if (type === 'hid_connect') {
      hidConnects++;
      uniqueConnectedVisitors.add(vh);
      dBucket.connects++;
      if (e.target) {
        if (!kbMap.has(e.target)) {
          kbMap.set(e.target, { name: e.target, count: 0, visitors: new Set(), meta: {} });
        }
        const kb = kbMap.get(e.target);
        kb.count++;
        kb.visitors.add(vh);
        if (meta && Object.keys(meta).length) kb.meta = meta;
      }
    } else if (type === 'tab_view') {
      if (e.tab) incMap(tabMap, e.tab);
    } else if (type === 'feature_action') {
      featureActions++;
      if (e.target) incMap(featMap, e.target);
    } else if (type === 'fw_download' || type === 'manual_download' || type === 'manual_view') {
      if (type === 'fw_download') {
        fwDownloads++;
        dBucket.downloads++;
      } else if (type === 'manual_download') {
        manualDownloads++;
        dBucket.downloads++;
      } else {
        manualViews++;
      }
      const dlKey = `${type}|${e.target || '(unknown)'}`;
      if (!dlMap.has(dlKey)) {
        dlMap.set(dlKey, { type, target: e.target || '(unknown)', count: 0, meta: {} });
      }
      const dl = dlMap.get(dlKey);
      dl.count++;
      if (meta && Object.keys(meta).length) dl.meta = meta;
    }
  }

  const sortCount = (map, limit = 30) =>
    Array.from(map.entries())
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, limit);

  const recent = events
    .slice()
    .sort((a, b) => Number(b.ts) - Number(a.ts))
    .slice(0, 50)
    .map((e) => ({
      ts: Number(e.ts) || 0,
      eventType: e.event_type,
      page: e.page || '/',
      tab: e.tab || '',
      target: e.target || '',
      country: e.country || 'LO',
      browser: e.browser || 'Other',
      os: e.os || 'Other',
      referrer: e.referrer || 'direct',
      isConnected: Boolean(e.is_connected),
      meta: safeParseJson(e.meta_json),
    }));

  return {
    ok: true,
    engine: 'local-studio',
    range,
    sinceTs,
    generatedAt: new Date().toISOString(),
    totals: {
      pageViews,
      uniqueVisitors: uniqueVisitors.size,
      sessions: sessions.size,
      hidConnects,
      uniqueConnectedVisitors: uniqueConnectedVisitors.size,
      webhidSupportedSessions: webhidSupportedSessions.size,
      fwDownloads,
      manualViews,
      manualDownloads,
      featureActions,
    },
    daily: Array.from(dailyMap.values())
      .sort((a, b) => a.day.localeCompare(b.day))
      .map((d) => ({
        day: d.day,
        visits: d.visits,
        uniqueVisitors: d.visitors.size,
        connects: d.connects,
        downloads: d.downloads,
      })),
    keyboards: Array.from(kbMap.values())
      .map((k) => ({ name: k.name, count: k.count, uniqueVisitors: k.visitors.size, meta: k.meta }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 30),
    tabs: sortCount(tabMap, 30),
    features: sortCount(featMap, 30),
    downloads: Array.from(dlMap.values()).sort((a, b) => b.count - a.count).slice(0, 50),
    countries: sortCount(countryMap, 20),
    referrers: sortCount(refMap, 20),
    browsers: sortCount(browserMap, 15),
    oses: sortCount(osMap, 15),
    themes: sortCount(themeMap, 10),
    recent,
  };
}

function exportLocalCsv(rawRange) {
  const { range, sinceTs } = parseRange(rawRange);
  const events = readLocalEvents()
    .filter((e) => Number(e.ts) >= sinceTs)
    .sort((a, b) => Number(b.ts) - Number(a.ts))
    .slice(0, 10000);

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
  for (const r of events) {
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
  return { range, csv: lines.join('\r\n') };
}

function resetLocalStats(olderThanDays) {
  const events = readLocalEvents();
  if (olderThanDays !== undefined && olderThanDays !== null && olderThanDays !== '') {
    const days = Number(olderThanDays);
    if (!Number.isFinite(days) || days < 0) {
      const err = new Error('Invalid olderThanDays value');
      err.statusCode = 400;
      throw err;
    }
    const cutoff = Date.now() - days * 24 * 60 * 60 * 1000;
    const kept = events.filter((e) => Number(e.ts) >= cutoff);
    const deleted = events.length - kept.length;
    saveLocalEvents(kept);
    return { ok: true, deleted, local: true };
  }
  const deleted = events.length;
  if (fs.existsSync(LOCAL_EVENTS_FILE)) {
    saveLocalEvents([]);
  }
  return { ok: true, deleted, local: true };
}

function buildRemoteUrl(pathname, params = {}) {
  const cfg = readConfig();
  const url = new URL(pathname, `${cfg.remoteUrl}/`);
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== null && v !== '') url.searchParams.set(k, String(v));
  }
  return { url: url.toString(), cfg };
}

function formatRemoteError(status, payload, cfg) {
  const msg = payload?.error || `HTTP ${status}`;
  if (status === 401) {
    return `Unauthorized from ${cfg.remoteUrl}: verify your STATS_KEY matches the secret set in Cloudflare Workers Settings.`;
  }
  if (status === 503) {
    if (/STATS_DB/i.test(msg)) {
      return `Cloudflare D1 database is not bound yet on ${cfg.remoteUrl}. Complete the 3-step D1 setup below.`;
    }
    if (/STATS_KEY/i.test(msg)) {
      return `STATS_KEY secret is not configured in Cloudflare Workers Settings for ${cfg.remoteUrl}.`;
    }
    return msg;
  }
  return `${msg} (${cfg.remoteUrl})`;
}

async function checkRemoteHealth() {
  const { url, cfg } = buildRemoteUrl('/api/stats/health');
  try {
    const resp = await fetch(url, { signal: AbortSignal.timeout(8000) });
    const data = await resp.json().catch(() => ({}));
    if (!resp.ok) {
      return {
        ok: false,
        engine: 'cloudflare-d1',
        remoteUrl: cfg.remoteUrl,
        dbBound: false,
        keyConfigured: false,
        error: `Remote returned HTTP ${resp.status}. Deploy the latest worker.js to Cloudflare first.`,
      };
    }
    return {
      ...data,
      remoteUrl: cfg.remoteUrl,
      hasLocalKey: Boolean(cfg.statsKey),
    };
  } catch (err) {
    return {
      ok: false,
      engine: 'cloudflare-d1',
      remoteUrl: cfg.remoteUrl,
      dbBound: false,
      keyConfigured: false,
      error: `Could not reach ${cfg.remoteUrl}: ${err.message}`,
    };
  }
}

async function fetchRemoteSummary(rawRange) {
  const { range } = parseRange(rawRange);
  const { url, cfg } = buildRemoteUrl('/api/stats/summary', { range });
  if (!cfg.statsKey) {
    const err = new Error('Enter your STATS_KEY under Connection & Setup first to load live production statistics.');
    err.statusCode = 400;
    throw err;
  }
  const resp = await fetch(url, {
    headers: { Authorization: `Bearer ${cfg.statsKey}` },
    signal: AbortSignal.timeout(12000),
  });
  const data = await resp.json().catch(() => ({}));
  if (!resp.ok) {
    const err = new Error(formatRemoteError(resp.status, data, cfg));
    err.statusCode = resp.status;
    throw err;
  }
  return data;
}

async function fetchRemoteCsv(rawRange) {
  const { range } = parseRange(rawRange);
  const { url, cfg } = buildRemoteUrl('/api/stats/export.csv', { range });
  if (!cfg.statsKey) {
    const err = new Error('Enter your STATS_KEY under Connection & Setup first to export CSV.');
    err.statusCode = 400;
    throw err;
  }
  const resp = await fetch(url, {
    headers: { Authorization: `Bearer ${cfg.statsKey}` },
    signal: AbortSignal.timeout(15000),
  });
  if (!resp.ok) {
    const data = await resp.json().catch(() => ({}));
    const err = new Error(formatRemoteError(resp.status, data, cfg));
    err.statusCode = resp.status;
    throw err;
  }
  return { range, csv: await resp.text() };
}

async function resetRemoteStats(olderThanDays) {
  const { url, cfg } = buildRemoteUrl('/api/stats/reset');
  if (!cfg.statsKey) {
    const err = new Error('Enter your STATS_KEY under Connection & Setup first.');
    err.statusCode = 400;
    throw err;
  }
  const resp = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${cfg.statsKey}`,
    },
    body: JSON.stringify({ confirm: true, olderThanDays }),
    signal: AbortSignal.timeout(12000),
  });
  const data = await resp.json().catch(() => ({}));
  if (!resp.ok) {
    const err = new Error(formatRemoteError(resp.status, data, cfg));
    err.statusCode = resp.status;
    throw err;
  }
  return data;
}

module.exports = {
  getPublicConfig,
  saveConfig,
  recordLocalEvent,
  computeLocalSummary,
  exportLocalCsv,
  resetLocalStats,
  checkRemoteHealth,
  fetchRemoteSummary,
  fetchRemoteCsv,
  resetRemoteStats,
};
