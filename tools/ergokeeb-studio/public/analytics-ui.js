// ErgoKeeb Firmware Studio — Visit & Usage Analytics Dashboard Controller
(function () {
  const state = {
    source: 'prod',
    range: '30d',
    config: null,
    summary: null,
    recentFilter: 'all',
    loaded: false,
    setupExpanded: false,
  };

  function el(id) {
    return document.getElementById(id);
  }

  function esc(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function countryFlag(code) {
    const c = String(code || '').toUpperCase();
    if (c === 'LO') return '💻';
    if (!/^[A-Z]{2}$/.test(c) || c === 'XX') return '🌐';
    const A = 0x1f1e6;
    return String.fromCodePoint(A + c.charCodeAt(0) - 65, A + c.charCodeAt(1) - 65);
  }

  function hex4(n) {
    const v = Number(n);
    if (!Number.isFinite(v)) return '';
    return `0x${v.toString(16).toUpperCase().padStart(4, '0')}`;
  }

  function formatRelativeTime(ts) {
    const d = Date.now() - Number(ts || 0);
    if (d < 60_000) return `${Math.max(1, Math.floor(d / 1000))}s ago`;
    if (d < 3_600_000) return `${Math.floor(d / 60_000)}m ago`;
    if (d < 86_400_000) return `${Math.floor(d / 3_600_000)}h ago`;
    return new Date(Number(ts)).toLocaleDateString();
  }

  function prettyEventType(t) {
    const map = {
      page_view: { label: 'VISIT', pill: 'pill-cyan' },
      tab_view: { label: 'TAB', pill: 'pill-indigo' },
      hid_connect: { label: 'CONNECT', pill: 'pill-emerald' },
      hid_disconnect: { label: 'DISCONN', pill: 'pill-slate' },
      fw_download: { label: 'FW DL', pill: 'pill-amber' },
      manual_download: { label: 'MAN DL', pill: 'pill-violet' },
      manual_view: { label: 'MANUAL', pill: 'pill-violet' },
      feature_action: { label: 'ACTION', pill: 'pill-rose' },
    };
    return map[t] || { label: String(t || 'EVENT').toUpperCase(), pill: 'pill-cyan' };
  }

  function prettyFeatureName(name) {
    const map = {
      save_eeprom: 'Save to EEPROM',
      reset_defaults: 'Reset Defaults',
      save_layer_rgb: 'Save Per-Layer RGB',
      copy_share_link: 'Copy Share Link',
      export_config: 'Export Trackball JSON',
      import_config: 'Import Trackball JSON',
      cad_profile: 'Switch CAD Profile',
      apply_preset: 'Apply Preset',
      display_live_push: 'Live OLED Push',
      display_clear_live: 'Clear Live OLED',
      display_export_header: 'Export OLED Header (.h)',
    };
    return map[name] || name;
  }

  function prettyTabName(tab) {
    const map = {
      keymap: 'Keymap',
      trackball: 'Trackball',
      trackpad: 'Trackpad',
      combos: 'Combos',
      tapdance: 'Tap Dance',
      macros: 'Macros',
      keyoverrides: 'Key Overrides',
      lighting: 'Lighting (RGB)',
      display: 'Display',
      qmksettings: 'QMK Settings',
      tester: 'Matrix & Tester',
      firmware: 'Firmware Downloads',
    };
    return map[tab] || tab;
  }

  function renderHealthBanner(health, errMsg) {
    const banner = el('analyticsHealthBanner');
    if (!banner) return;

    if (state.source === 'local') {
      const cnt = state.config?.localEventCount ?? 0;
      banner.className = 'analytics-health ok';
      banner.innerHTML = `<strong>Local Dev Mode Active</strong> — Tracking visits &amp; actions from <code>http://127.0.0.1:4173/configurator/</code> in <code>analytics-local.json</code> (${cnt} stored event${cnt === 1 ? '' : 's'}).`;
      return;
    }

    if (errMsg) {
      banner.className = 'analytics-health warn';
      banner.innerHTML = `<strong>Production Stats Unavailable:</strong> ${esc(errMsg)}`;
      return;
    }

    if (!health) {
      banner.className = 'analytics-health info';
      banner.innerHTML = 'Checking Cloudflare Worker analytics status…';
      return;
    }

    if (health.ok && health.dbBound && health.keyConfigured && health.hasLocalKey) {
      banner.className = 'analytics-health ok';
      banner.innerHTML = `<strong>Live Production Connected</strong> — Reading Cloudflare D1 analytics from <code>${esc(health.remoteUrl)}</code>.`;
    } else if (!health.ok) {
      banner.className = 'analytics-health warn';
      banner.innerHTML = `<strong>Not Ready:</strong> ${esc(health.error || 'Could not reach worker health endpoint.')}`;
    } else {
      const missing = [];
      if (!health.dbBound) missing.push('D1 database binding (<code>STATS_DB</code>)');
      if (!health.keyConfigured) missing.push('Worker secret (<code>STATS_KEY</code>)');
      if (!health.hasLocalKey) missing.push('Studio API key below');
      banner.className = 'analytics-health warn';
      banner.innerHTML = `<strong>Setup Required:</strong> Worker is online at <code>${esc(health.remoteUrl)}</code>, missing ${missing.join(' &amp; ')}. Follow the 3-step checklist below to enable live production tracking.`;
    }
  }

  function renderKpis(summary) {
    const grid = el('analyticsKpiGrid');
    if (!grid) return;
    const t = summary?.totals || {};
    const visits = Number(t.pageViews) || 0;
    const uniq = Number(t.uniqueVisitors) || 0;
    const sessions = Number(t.sessions) || 0;
    const connects = Number(t.hidConnects) || 0;
    const uniqConn = Number(t.uniqueConnectedVisitors) || 0;
    const webhidSess = Number(t.webhidSupportedSessions) || 0;
    const fwDl = Number(t.fwDownloads) || 0;
    const manViews = Number(t.manualViews) || 0;
    const manDl = Number(t.manualDownloads) || 0;

    const convPct = uniq > 0 ? Math.round((uniqConn / uniq) * 100) : 0;
    const webhidPct = sessions > 0 ? Math.round((webhidSess / sessions) * 100) : 0;

    const cards = [
      { label: 'Page Visits', val: visits.toLocaleString(), sub: `${sessions.toLocaleString()} sessions`, cls: 'accent-cyan' },
      { label: 'Unique Visitors', val: uniq.toLocaleString(), sub: `${webhidPct}% WebHID browsers`, cls: 'accent-indigo' },
      { label: 'WebHID Connects', val: connects.toLocaleString(), sub: `${uniqConn.toLocaleString()} unique · ${convPct}% connect rate`, cls: 'accent-emerald' },
      { label: 'Firmware Downloads', val: fwDl.toLocaleString(), sub: '.uf2 downloads across all boards', cls: 'accent-amber' },
      { label: 'Manuals Opened / DL', val: (manViews + manDl).toLocaleString(), sub: `${manViews} viewed · ${manDl} downloaded`, cls: 'accent-violet' },
    ];

    grid.innerHTML = cards
      .map(
        (c) => `
      <div class="analytics-kpi ${c.cls}">
        <div class="analytics-kpi-label">${esc(c.label)}</div>
        <div class="analytics-kpi-val">${esc(c.val)}</div>
        <div class="analytics-kpi-sub">${esc(c.sub)}</div>
      </div>`
      )
      .join('');

    const badge = el('analyticsNavBadge');
    if (badge) {
      badge.textContent = visits > 999 ? `${(visits / 1000).toFixed(1)}k` : String(visits);
    }
  }

  function renderTrendChart(summary) {
    const wrap = el('analyticsTrendChart');
    if (!wrap) return;
    const daily = Array.isArray(summary?.daily) ? summary.daily : [];
    if (!daily.length) {
      wrap.innerHTML = '<div class="empty-note" style="padding:28px 0;text-align:center;">No daily activity recorded in this time range yet.</div>';
      return;
    }

    const W = 760;
    const H = 220;
    const pad = { top: 18, right: 16, bottom: 32, left: 42 };
    const plotW = W - pad.left - pad.right;
    const plotH = H - pad.top - pad.bottom;

    const maxVal = Math.max(
      4,
      ...daily.map((d) => Math.max(d.visits || 0, d.uniqueVisitors || 0, d.connects || 0, d.downloads || 0))
    );
    const yTicks = [0, 0.25, 0.5, 0.75, 1].map((f) => Math.round(maxVal * f));
    const xStep = daily.length > 1 ? plotW / daily.length : plotW;
    const barW = Math.max(6, Math.min(34, xStep * 0.55));
    const xCenter = (i) => pad.left + (i + 0.5) * xStep;
    const yPos = (v) => pad.top + plotH - (Math.max(0, v) / maxVal) * plotH;

    const gridLines = yTicks
      .map((tick) => {
        const y = yPos(tick);
        return `
          <line x1="${pad.left}" y1="${y}" x2="${W - pad.right}" y2="${y}" stroke="var(--border)" stroke-dasharray="3 3" opacity="0.6" />
          <text x="${pad.left - 8}" y="${y + 4}" text-anchor="end" font-size="10" fill="var(--text-muted)">${tick}</text>`;
      })
      .join('');

    const bars = daily
      .map((d, i) => {
        const cx = xCenter(i);
        const h = Math.max(0, pad.top + plotH - yPos(d.visits || 0));
        return `<rect x="${cx - barW / 2}" y="${yPos(d.visits || 0)}" width="${barW}" height="${h}" rx="3" fill="rgba(34,211,238,0.38)" stroke="#22d3ee" stroke-width="1">
          <title>${esc(d.day)}: ${d.visits} visits, ${d.uniqueVisitors} unique, ${d.connects} connects, ${d.downloads} downloads</title>
        </rect>`;
      })
      .join('');

    const uniqPts = daily.map((d, i) => `${xCenter(i)},${yPos(d.uniqueVisitors || 0)}`).join(' ');
    const uniqLine =
      daily.length > 1
        ? `<polyline points="${uniqPts}" fill="none" stroke="#818cf8" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round" />`
        : '';
    const uniqDots = daily
      .map((d, i) => `<circle cx="${xCenter(i)}" cy="${yPos(d.uniqueVisitors || 0)}" r="3.2" fill="#818cf8"><title>${esc(d.day)}: ${d.uniqueVisitors} unique visitors</title></circle>`)
      .join('');

    const connDots = daily
      .filter((d) => (d.connects || 0) > 0)
      .map((d) => {
        const i = daily.indexOf(d);
        return `<circle cx="${xCenter(i)}" cy="${yPos(d.connects)}" r="3.6" fill="#10b981"><title>${esc(d.day)}: ${d.connects} WebHID connects</title></circle>`;
      })
      .join('');

    const dlDots = daily
      .filter((d) => (d.downloads || 0) > 0)
      .map((d) => {
        const i = daily.indexOf(d);
        return `<circle cx="${xCenter(i)}" cy="${yPos(d.downloads)}" r="3.4" fill="#f59e0b"><title>${esc(d.day)}: ${d.downloads} downloads</title></circle>`;
      })
      .join('');

    const labelStep = Math.max(1, Math.ceil(daily.length / 8));
    const xLabels = daily
      .map((d, i) => {
        if (i % labelStep !== 0 && i !== daily.length - 1) return '';
        const lbl = String(d.day || '').slice(5);
        return `<text x="${xCenter(i)}" y="${H - 10}" text-anchor="middle" font-size="10" fill="var(--text-muted)">${esc(lbl)}</text>`;
      })
      .join('');

    wrap.innerHTML = `
      <svg viewBox="0 0 ${W} ${H}" class="analytics-svg-chart" role="img" aria-label="Daily visits, unique visitors, connects, and downloads chart">
        ${gridLines}
        ${bars}
        ${uniqLine}
        ${uniqDots}
        ${connDots}
        ${dlDots}
        ${xLabels}
      </svg>
    `;
  }

  function renderBarList(containerId, items, opts = {}) {
    const container = el(containerId);
    if (!container) return;
    const list = Array.isArray(items) ? items : [];
    if (!list.length) {
      container.innerHTML = `<div class="empty-note">${esc(opts.empty || 'No data yet.')}</div>`;
      return;
    }

    const total = list.reduce((sum, x) => sum + (Number(x.count) || 0), 0) || 1;
    const max = Math.max(1, ...list.map((x) => Number(x.count) || 0));
    const colorClass = opts.color || 'cyan';

    container.innerHTML = list
      .map((item) => {
        const count = Number(item.count) || 0;
        const widthPct = Math.max(3, Math.round((count / max) * 100));
        const sharePct = Math.round((count / total) * 100);
        const labelHtml = opts.renderLabel ? opts.renderLabel(item) : esc(item.name);
        const subHtml = opts.renderSub ? opts.renderSub(item) : '';
        return `
          <div class="analytics-bar-row">
            <div class="analytics-bar-top">
              <div class="analytics-bar-label">${labelHtml}${subHtml ? `<div class="analytics-bar-sub">${subHtml}</div>` : ''}</div>
              <div class="analytics-bar-stat"><span class="mono">${count.toLocaleString()}</span> <span class="analytics-bar-pct">(${sharePct}%)</span></div>
            </div>
            <div class="analytics-bar-track">
              <div class="analytics-bar-fill fill-${colorClass}" style="width:${widthPct}%;"></div>
            </div>
          </div>`;
      })
      .join('');
  }

  function renderRecentTable(summary) {
    const wrap = el('analyticsRecentTable');
    if (!wrap) return;
    const filter = state.recentFilter || 'all';
    let rows = Array.isArray(summary?.recent) ? summary.recent : [];
    if (filter !== 'all') {
      rows = rows.filter((r) => r.eventType === filter);
    }
    if (!rows.length) {
      wrap.innerHTML = '<div class="empty-note">No matching recent events.</div>';
      return;
    }

    wrap.innerHTML = `
      <table class="analytics-recent-tbl">
        <thead>
          <tr>
            <th>Time</th>
            <th>Event</th>
            <th>Target / Tab</th>
            <th>Country</th>
            <th>Browser / OS</th>
            <th>Referrer</th>
          </tr>
        </thead>
        <tbody>
          ${rows
            .map((r) => {
              const p = prettyEventType(r.eventType);
              let detail = r.target || r.tab || r.page || '/';
              if (r.eventType === 'tab_view') detail = prettyTabName(r.tab || r.target);
              if (r.eventType === 'feature_action') detail = prettyFeatureName(r.target);
              const metaBits = [];
              if (r.meta?.version) metaBits.push(esc(r.meta.version));
              if (r.meta?.format) metaBits.push(esc(String(r.meta.format).toUpperCase()));
              if (r.meta?.role && r.meta.role !== 'single') metaBits.push(esc(r.meta.role));
              if (r.meta?.vendorId !== undefined && r.meta?.productId !== undefined) {
                metaBits.push(`${hex4(r.meta.vendorId)}:${hex4(r.meta.productId)}`);
              }
              return `
                <tr>
                  <td class="mono" title="${esc(new Date(r.ts).toLocaleString())}">${esc(formatRelativeTime(r.ts))}</td>
                  <td><span class="pill ${p.pill}">${esc(p.label)}</span></td>
                  <td>
                    <span class="analytics-evt-target">${esc(detail)}</span>
                    ${metaBits.length ? `<span class="analytics-evt-meta mono">${metaBits.join(' · ')}</span>` : ''}
                  </td>
                  <td>${countryFlag(r.country)} <span class="mono">${esc(r.country || 'XX')}</span></td>
                  <td>${esc(r.browser || 'Other')} · <span style="color:var(--text-muted);">${esc(r.os || 'Other')}</span></td>
                  <td class="mono" style="color:var(--text-muted);">${esc(r.referrer || 'direct')}</td>
                </tr>`;
            })
            .join('')}
        </tbody>
      </table>
    `;
  }

  function renderSummary(summary) {
    renderKpis(summary);
    renderTrendChart(summary);

    renderBarList('analyticsKeyboardsList', summary?.keyboards, {
      color: 'emerald',
      empty: 'No keyboards connected via WebHID in this range.',
      renderLabel: (item) => {
        const m = item.meta || {};
        const badges = [];
        if (m.hasTrackpad) badges.push('<span class="pill pill-cyan">Trackpad</span>');
        else if (m.hasTrackballHid) badges.push('<span class="pill pill-emerald">ErgoKeeb HID</span>');
        if (m.hasLiveOled) badges.push('<span class="pill pill-violet">Live OLED</span>');
        if (m.hasLayerRgb) badges.push('<span class="pill pill-amber">Layer RGB</span>');
        return `<span>${esc(item.name)}</span> ${badges.join(' ')}`;
      },
      renderSub: (item) => {
        const m = item.meta || {};
        const parts = [`${item.uniqueVisitors || 0} unique visitor${item.uniqueVisitors === 1 ? '' : 's'}`];
        if (m.vendorId !== undefined && m.productId !== undefined) {
          parts.push(`${hex4(m.vendorId)}:${hex4(m.productId)}`);
        }
        return parts.join(' · ');
      },
    });

    renderBarList('analyticsDownloadsList', summary?.downloads, {
      color: 'amber',
      empty: 'No firmware or manual downloads recorded yet.',
      renderLabel: (item) => {
        const pill =
          item.type === 'fw_download'
            ? '<span class="pill pill-amber">UF2</span>'
            : item.type === 'manual_download'
              ? '<span class="pill pill-violet">MAN DL</span>'
              : '<span class="pill pill-cyan">VIEW</span>';
        return `${pill} <span>${esc(item.target)}</span>`;
      },
      renderSub: (item) => {
        const m = item.meta || {};
        const parts = [];
        if (m.version) parts.push(esc(m.version));
        if (m.role && m.role !== 'single') parts.push(esc(m.role));
        if (m.format) parts.push(esc(String(m.format).toUpperCase()));
        if (m.filename) parts.push(esc(m.filename));
        return parts.join(' · ');
      },
    });

    renderBarList('analyticsTabsList', summary?.tabs, {
      color: 'indigo',
      empty: 'No tab switches recorded yet.',
      renderLabel: (item) => esc(prettyTabName(item.name)),
    });

    renderBarList('analyticsFeaturesList', summary?.features, {
      color: 'rose',
      empty: 'No feature actions recorded yet.',
      renderLabel: (item) => esc(prettyFeatureName(item.name)),
    });

    renderBarList('analyticsCountriesList', summary?.countries, {
      color: 'cyan',
      empty: 'No country data yet.',
      renderLabel: (item) => `${countryFlag(item.name)} <span class="mono">${esc(item.name)}</span>`,
    });

    renderBarList('analyticsReferrersList', summary?.referrers, {
      color: 'violet',
      empty: 'No referrer data yet.',
    });

    renderBarList('analyticsBrowsersList', summary?.browsers, {
      color: 'emerald',
      empty: 'No browser data yet.',
    });

    // Combine OS list + Theme mini-pills
    renderBarList('analyticsOsList', summary?.oses, {
      color: 'indigo',
      empty: 'No OS data yet.',
    });
    const themeWrap = el('analyticsThemeSummary');
    if (themeWrap) {
      const themes = Array.isArray(summary?.themes) ? summary.themes : [];
      themeWrap.innerHTML = themes.length
        ? themes.map((t) => `<span class="pill ${t.name === 'light' ? 'pill-amber' : 'pill-cyan'}">${esc(t.name.toUpperCase())}: ${t.count}</span>`).join(' ')
        : '<span class="half-meta">—</span>';
    }

    renderRecentTable(summary);
  }

  function syncSourceButtons() {
    el('btnAnalyticsSrcProd')?.classList.toggle('active', state.source === 'prod');
    el('btnAnalyticsSrcLocal')?.classList.toggle('active', state.source === 'local');
  }

  async function loadConfig() {
    const cfg = await window.api('/api/analytics/config');
    state.config = cfg;
    if (!state.loaded && cfg.defaultSource) {
      state.source = cfg.defaultSource;
      syncSourceButtons();
    }
    const urlInput = el('analyticsRemoteUrl');
    const keyInput = el('analyticsStatsKey');
    if (urlInput) urlInput.value = cfg.remoteUrl || 'https://config.ergokeeb.com';
    if (keyInput) {
      keyInput.value = '';
      keyInput.placeholder = cfg.hasStatsKey
        ? `Saved (${cfg.statsKeyHint}) — enter new key to replace`
        : 'Paste your Cloudflare STATS_KEY secret';
    }
    return cfg;
  }

  async function loadAnalytics(force = false) {
    try {
      await loadConfig();
      syncSourceButtons();

      const healthResp = await window.api(`/api/analytics/health?source=${encodeURIComponent(state.source)}`).catch(() => null);
      renderHealthBanner(healthResp);

      // If production isn't configured yet, expand setup card automatically on first open
      const setupCard = el('analyticsSetupCard');
      if (state.source === 'prod' && healthResp && (!healthResp.dbBound || !healthResp.keyConfigured || !healthResp.hasLocalKey)) {
        if (setupCard && !state.loaded) {
          state.setupExpanded = true;
          setupCard.classList.remove('hidden');
        }
      }

      const summary = await window.api(
        `/api/analytics/summary?source=${encodeURIComponent(state.source)}&range=${encodeURIComponent(state.range)}`
      );
      state.summary = summary;
      renderSummary(summary);
      renderHealthBanner(healthResp);
      if (force) window.showToast('Analytics refreshed.', 'info');
    } catch (err) {
      state.summary = null;
      renderSummary({ totals: {}, daily: [], keyboards: [], downloads: [], tabs: [], features: [], countries: [], referrers: [], browsers: [], oses: [], themes: [], recent: [] });
      renderHealthBanner(null, err.message);
      if (force) window.showToast(err.message, 'error');
    } finally {
      state.loaded = true;
    }
  }

  async function saveAnalyticsConfig() {
    const remoteUrl = el('analyticsRemoteUrl')?.value.trim() || 'https://config.ergokeeb.com';
    const keyVal = el('analyticsStatsKey')?.value.trim();
    const payload = { remoteUrl, defaultSource: state.source };
    if (keyVal) payload.statsKey = keyVal;
    try {
      await window.api('/api/analytics/config', {
        method: 'PUT',
        body: JSON.stringify(payload),
      });
      window.showToast('Saved analytics settings. Testing connection…', 'success');
      await loadAnalytics(false);
    } catch (err) {
      window.showToast(err.message, 'error');
    }
  }

  async function exportCsv() {
    try {
      const resp = await fetch(
        `/api/analytics/export.csv?source=${encodeURIComponent(state.source)}&range=${encodeURIComponent(state.range)}`,
        { cache: 'no-store' }
      );
      if (!resp.ok) {
        const j = await resp.json().catch(() => ({}));
        throw new Error(j.error || `Export failed (HTTP ${resp.status})`);
      }
      const csvText = await resp.text();
      const blob = new Blob([csvText], { type: 'text/csv;charset=utf-8' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `ergokeeb-analytics-${state.source}-${state.range}.csv`;
      a.click();
      URL.revokeObjectURL(a.href);
      window.showToast('Exported analytics CSV!', 'success');
    } catch (err) {
      window.showToast(err.message, 'error');
    }
  }

  async function resetStats() {
    const label = state.source === 'prod' ? 'PRODUCTION (Cloudflare D1)' : 'LOCAL DEV (analytics-local.json)';
    const ok = await window.studioConfirm(
      `Clear ALL stored analytics events from ${label}?\n\nThis cannot be undone. Export CSV first if you want a backup.`,
      { title: 'Clear Analytics Data', confirmLabel: 'Clear Events', danger: true }
    );
    if (!ok) return;
    try {
      const res = await window.api('/api/analytics/reset', {
        method: 'POST',
        body: JSON.stringify({ source: state.source, confirm: true }),
      });
      window.showToast(`Cleared ${res.deleted || 0} event(s).`, 'success');
      await loadAnalytics(false);
    } catch (err) {
      window.showToast(err.message, 'error');
    }
  }

  function bindEvents() {
    el('btnAnalyticsSrcProd')?.addEventListener('click', () => {
      state.source = 'prod';
      syncSourceButtons();
      loadAnalytics(false);
    });
    el('btnAnalyticsSrcLocal')?.addEventListener('click', () => {
      state.source = 'local';
      syncSourceButtons();
      loadAnalytics(false);
    });
    el('analyticsRangeSelect')?.addEventListener('change', (e) => {
      state.range = e.target.value;
      loadAnalytics(false);
    });
    el('btnAnalyticsRefresh')?.addEventListener('click', () => loadAnalytics(true));
    el('btnAnalyticsExportCsv')?.addEventListener('click', exportCsv);
    el('btnAnalyticsReset')?.addEventListener('click', resetStats);
    el('btnAnalyticsToggleSetup')?.addEventListener('click', () => {
      const card = el('analyticsSetupCard');
      if (!card) return;
      state.setupExpanded = card.classList.contains('hidden');
      card.classList.toggle('hidden', !state.setupExpanded);
    });
    el('btnAnalyticsSaveConfig')?.addEventListener('click', saveAnalyticsConfig);
    el('btnAnalyticsCopySnippet')?.addEventListener('click', async () => {
      const snippet = el('analyticsWranglerSnippet')?.textContent || '';
      try {
        await navigator.clipboard.writeText(snippet);
        window.showToast('Copied D1 wrangler.jsonc snippet!', 'success');
      } catch {
        window.showToast('Select and copy the snippet manually.', 'info');
      }
    });
    el('analyticsRecentFilter')?.addEventListener('change', (e) => {
      state.recentFilter = e.target.value;
      renderRecentTable(state.summary);
    });
  }

  window.addEventListener('DOMContentLoaded', () => {
    bindEvents();
    if (window.Studio && window.Studio.hooks) {
      window.Studio.hooks.loadAnalytics = () => loadAnalytics(false);
    }
  });
})();
