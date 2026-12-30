// ErgoKeeb Live Configurator — Privacy-Friendly Visit & Usage Analytics Tracker
// Sends anonymous usage events to /api/stats/event (Cloudflare Worker + D1 in prod, local Studio in dev).
// Zero third-party cookies, no raw IP/UA storage, silently swallows errors so WebHID is never affected.

(function (global) {
  const ENDPOINT = '/api/stats/event';
  const SESSION_KEY = 'ergokeeb_sid_v1';
  const THEME_KEY = 'ergokeeb_config_theme';

  let connectedState = false;
  let lastTab = '';
  let lastTabAt = 0;
  const lastFeatureAt = {};
  let pageViewSent = false;

  function getSessionId() {
    try {
      let sid = sessionStorage.getItem(SESSION_KEY);
      if (sid && sid.length >= 8) return sid;
      const bytes = new Uint8Array(12);
      if (global.crypto && global.crypto.getRandomValues) {
        global.crypto.getRandomValues(bytes);
        sid = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
      } else {
        sid = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
      }
      sessionStorage.setItem(SESSION_KEY, sid);
      return sid;
    } catch {
      return `mem-${Date.now().toString(36)}`;
    }
  }

  function getTheme() {
    try {
      const attr = document.documentElement?.dataset?.theme;
      if (attr === 'light' || attr === 'dark') return attr;
      return localStorage.getItem(THEME_KEY) === 'light' ? 'light' : 'dark';
    } catch {
      return 'dark';
    }
  }

  function getPagePath() {
    try {
      return String(location.pathname || '/').slice(0, 120);
    } catch {
      return '/';
    }
  }

  function isWebHidSupported() {
    try {
      return Boolean(navigator && navigator.hid);
    } catch {
      return false;
    }
  }

  function sendPayload(payload) {
    try {
      const json = JSON.stringify(payload);
      if (navigator.sendBeacon) {
        try {
          const blob = new Blob([json], { type: 'application/json' });
          if (navigator.sendBeacon(ENDPOINT, blob)) return;
        } catch {
          // fall through to fetch
        }
      }
      if (global.fetch) {
        global
          .fetch(ENDPOINT, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: json,
            keepalive: true,
          })
          .catch(() => {});
      }
    } catch {
      // never interrupt user workflows
    }
  }

  function track(eventType, opts = {}) {
    try {
      const type = String(eventType || '').trim();
      if (!type) return;
      const meta = opts.meta && typeof opts.meta === 'object' ? { ...opts.meta } : {};
      const payload = {
        event_type: type,
        session_id: getSessionId(),
        page: String(opts.page || getPagePath()).slice(0, 120),
        tab: String(opts.tab || '').slice(0, 40),
        target: String(opts.target || '').slice(0, 120),
        referrer: String(opts.referrer !== undefined ? opts.referrer : document.referrer || '').slice(0, 300),
        webhid: isWebHidSupported(),
        theme: getTheme(),
        is_connected: opts.isConnected !== undefined ? Boolean(opts.isConnected) : connectedState,
        meta,
      };
      sendPayload(payload);
    } catch {
      // ignore
    }
  }

  function trackPageView(extraMeta = {}) {
    if (pageViewSent) return;
    pageViewSent = true;
    let hasShareCfg = false;
    try {
      hasShareCfg = new URLSearchParams(location.search).has('cfg');
    } catch {
      hasShareCfg = false;
    }
    const page = getPagePath();
    const isManual = /manual\.html$/i.test(page);
    track('page_view', {
      page,
      target: isManual ? 'manual.html' : 'configurator',
      meta: {
        hasShareCfg,
        isManual,
        ...extraMeta,
      },
    });
    if (isManual) {
      track('manual_view', {
        page,
        target: 'Configurator User Manual',
        meta: { format: 'html' },
      });
    }
  }

  function trackTab(tabName) {
    const tab = String(tabName || '').trim().slice(0, 40);
    if (!tab) return;
    const now = Date.now();
    if (tab === lastTab && now - lastTabAt < 1500) return;
    lastTab = tab;
    lastTabAt = now;
    track('tab_view', { tab, target: tab });
  }

  function trackConnect(info = {}) {
    connectedState = true;
    const name = String(info.deviceName || 'Vial Keyboard').trim().slice(0, 120);
    const meta = {};
    if (info.vendorId !== undefined && info.vendorId !== null) meta.vendorId = Number(info.vendorId);
    if (info.productId !== undefined && info.productId !== null) meta.productId = Number(info.productId);
    if (info.hasTrackballHid !== undefined) meta.hasTrackballHid = Boolean(info.hasTrackballHid);
    if (info.hasTrackpad !== undefined) meta.hasTrackpad = Boolean(info.hasTrackpad);
    if (info.hasLeft !== undefined) meta.hasLeft = Boolean(info.hasLeft);
    if (info.hasRight !== undefined) meta.hasRight = Boolean(info.hasRight);
    if (info.hasLayerRgb !== undefined) meta.hasLayerRgb = Boolean(info.hasLayerRgb);
    if (info.hasLiveOled !== undefined) meta.hasLiveOled = Boolean(info.hasLiveOled);
    track('hid_connect', {
      target: name,
      isConnected: true,
      meta,
    });
  }

  function trackDisconnect(deviceName) {
    const name = String(deviceName || '').trim().slice(0, 120);
    connectedState = false;
    track('hid_disconnect', {
      target: name || 'Vial Keyboard',
      isConnected: false,
    });
  }

  function trackDownload(kind, target, meta = {}) {
    const allowed = kind === 'fw_download' || kind === 'manual_download' || kind === 'manual_view'
      ? kind
      : 'fw_download';
    track(allowed, {
      target: String(target || 'unknown').slice(0, 120),
      meta: meta && typeof meta === 'object' ? meta : {},
    });
  }

  function trackFeature(actionName, meta = {}) {
    const action = String(actionName || '').trim().slice(0, 80);
    if (!action) return;
    const now = Date.now();
    if (lastFeatureAt[action] && now - lastFeatureAt[action] < 1000) return;
    lastFeatureAt[action] = now;
    track('feature_action', {
      target: action,
      meta: meta && typeof meta === 'object' ? meta : {},
    });
  }

  function setConnected(flag) {
    connectedState = Boolean(flag);
  }

  global.ErgoKeebAnalytics = {
    track,
    trackPageView,
    trackTab,
    trackConnect,
    trackDisconnect,
    trackDownload,
    trackFeature,
    setConnected,
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => trackPageView(), { once: true });
  } else {
    trackPageView();
  }
})(window);
