// ErgoKeeb Public Live WebHID & Vial Configurator (Main Coordinator + Trackball Module)
(function () {
  const $ = (id) => document.getElementById(id);

  const CAD_PROFILES = [
    { id: 0, name: 'Fusion 360 / AutoCAD', orbit: 'Shift + MMB', pan: 'MMB' },
    { id: 1, name: 'Blender', orbit: 'MMB', pan: 'Shift + MMB' },
    { id: 2, name: 'SolidWorks', orbit: 'MMB', pan: 'Ctrl + MMB' },
    { id: 3, name: 'Onshape / Tinkercad', orbit: 'RMB', pan: 'MMB' },
    { id: 4, name: 'FreeCAD (CAD Style)', orbit: 'MMB + LMB', pan: 'MMB' },
    { id: 5, name: 'Rhino / KiCad 3D', orbit: 'RMB', pan: 'Shift + RMB' },
    { id: 6, name: 'Maya / Alias', orbit: 'Alt + LMB', pan: 'Alt + MMB' },
  ];

  const MODE_META = {
    cursor: { label: 'CURSOR ONLY', short: 'CURSOR', pill: 'pill-emerald', color: '#10b981' },
    scroll: { label: 'SCROLL ONLY', short: 'SCROLL', pill: 'pill-cyan', color: '#22d3ee' },
    both: { label: 'BOTH (C+S)', short: 'BOTH', pill: 'pill-violet', color: '#a78bfa' },
    arrows: { label: 'ARROW KEYS', short: 'ARROWS', pill: 'pill-amber', color: '#f59e0b' },
    cad_orbit: { label: 'CAD ORBIT+ZOOM', short: 'ORBIT+ZM', pill: 'pill-cyan', color: '#38bdf8' },
    cad_orbit_only: { label: 'CAD ORBIT ONLY', short: 'ORBIT', pill: 'pill-cyan', color: '#0ea5e9' },
    cad_pan: { label: 'CAD PAN', short: 'PAN', pill: 'pill-violet', color: '#c084fc' },
    disabled: { label: 'DISABLED', short: 'OFF', pill: 'pill-rose', color: '#f43f5e' },
  };

  const LAYER_NAMES = ['BASE', 'NAV', 'NUM', 'SYM', 'MOUSE', 'EXTRA'];

  const DEFAULT_CONFIG = {
    leftDefaultMode: 'scroll',
    leftLayerOverridesEnable: false,
    leftLayerModes: {},
    leftLayerCpiEnable: false,
    leftLayerCpis: {},
    rightDefaultMode: 'cursor',
    rightLayerOverridesEnable: true,
    rightLayerModes: { '1': 'arrows' },
    rightLayerCpiEnable: true,
    rightLayerCpis: { '4': 600 },
    leftCpi: 800,
    rightCpi: 1000,
    snipeCpi: 400,
    cpiStep: 200,
    scrollDivisorV: 24,
    scrollDivisorH: 24,
    scrollInvertV: true,
    scrollInvertH: false,
    scrollHorizontalEnable: true,
    scrollAxisLock: false,
    rightScrollDivisorV: 24,
    rightScrollDivisorH: 24,
    rightScrollInvertV: true,
    rightScrollInvertH: false,
    rightScrollHorizontalEnable: true,
    rightScrollAxisLock: false,
    autoMouseEnabled: true,
    autoMouseLayer: 4,
    autoMouseTimeoutMs: 650,
    autoMouseThreshold: 10,
    scrollTriggersAutoMouse: false,
    amToggleComboEnabled: false,
    amToggleKey1Row: 4,
    amToggleKey1Col: 6,
    amToggleKey2Row: 4,
    amToggleKey2Col: 4,
    trackpadTapEnable: true,
    trackpadCircularScroll: true,
    trackpadCursorGlide: false,
    cadProfile: 0,
    cadReleaseMs: 140,
    cadInvertOrbitX: false,
    cadInvertOrbitY: false,
    cadInvertPan: false,
    leftRotation: 90,
    leftInvertX: false,
    leftInvertY: true,
    rightRotation: 270,
    rightInvertX: false,
    rightInvertY: true,
  };

  const ERGOKEEB_LRGB_PALETTE = [
    { enabled: false, h: 128, s: 255, v: 180 },
    { enabled: true,  h: 128, s: 255, v: 180 },
    { enabled: true,  h: 28,  s: 255, v: 180 },
    { enabled: true,  h: 192, s: 255, v: 180 },
    { enabled: true,  h: 85,  s: 255, v: 180 },
    { enabled: true,  h: 240, s: 255, v: 180 },
    { enabled: true,  h: 160, s: 255, v: 180 },
    { enabled: true,  h: 0,   s: 0,   v: 180 },
  ];

  function createDefaultLayerRgb() {
    const layers = {};
    ERGOKEEB_LRGB_PALETTE.forEach((p, idx) => { layers[String(idx)] = { ...p }; });
    return { enabled: false, tintOnly: false, useGlobalBrightness: true, layers };
  }

  function hsv255ToHex(h255, s255, v255) {
    const h = ((h255 & 0xff) / 255) * 360;
    const s = (s255 & 0xff) / 255;
    const v = Math.max(0.15, (v255 & 0xff) / 255);
    const c = v * s;
    const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
    const m = v - c;
    let r = 0, g = 0, b = 0;
    if (h < 60) { r = c; g = x; }
    else if (h < 120) { r = x; g = c; }
    else if (h < 180) { g = c; b = x; }
    else if (h < 240) { g = x; b = c; }
    else if (h < 300) { r = x; b = c; }
    else { r = c; b = x; }
    const toHex = (n) => Math.max(0, Math.min(255, Math.round((n + m) * 255))).toString(16).padStart(2, '0');
    return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
  }

  function hexToHsv255(hex) {
    const m = String(hex || '').match(/^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i);
    if (!m) return { h: 128, s: 255, v: 180 };
    const r = parseInt(m[1], 16) / 255;
    const g = parseInt(m[2], 16) / 255;
    const b = parseInt(m[3], 16) / 255;
    const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min;
    let h = 0;
    if (d !== 0) {
      if (max === r) h = ((g - b) / d + (g < b ? 6 : 0)) / 6;
      else if (max === g) h = ((b - r) / d + 2) / 6;
      else h = ((r - g) / d + 4) / 6;
    }
    const s = max === 0 ? 0 : d / max;
    return { h: Math.round(h * 255), s: Math.round(s * 255), v: Math.round(max * 255) };
  }

  const PRESETS = {
    default: { ...DEFAULT_CONFIG },
    macos: {
      ...DEFAULT_CONFIG,
      scrollInvertV: false,
      scrollInvertH: true,
      scrollAxisLock: true,
      rightScrollInvertV: false,
      rightScrollInvertH: true,
      rightScrollAxisLock: true,
    },
    right_drag: {
      ...DEFAULT_CONFIG,
      leftDefaultMode: 'scroll',
      rightDefaultMode: 'cursor',
      rightLayerOverridesEnable: true,
      rightLayerModes: { '1': 'scroll' },
    },
    coding_arrows: {
      ...DEFAULT_CONFIG,
      leftDefaultMode: 'scroll',
      rightDefaultMode: 'cursor',
      rightLayerOverridesEnable: true,
      rightLayerModes: { '1': 'arrows' },
      rightLayerCpiEnable: true,
      rightLayerCpis: { '1': 600, '4': 500 },
    },
    cad_3d: {
      ...DEFAULT_CONFIG,
      leftDefaultMode: 'cad_orbit',
      leftLayerOverridesEnable: true,
      leftLayerModes: { '1': 'cad_pan', '2': 'scroll' },
      rightDefaultMode: 'cursor',
      rightLayerOverridesEnable: false,
      rightLayerModes: {},
      rightLayerCpiEnable: true,
      rightLayerCpis: { '4': 500 },
      cadProfile: 0,
      cadReleaseMs: 140,
    },
    left_handed: {
      ...DEFAULT_CONFIG,
      leftDefaultMode: 'cursor',
      rightDefaultMode: 'scroll',
      leftCpi: 1000,
      rightCpi: 800,
    },
    high_cpi: {
      ...DEFAULT_CONFIG,
      rightCpi: 1600,
      snipeCpi: 300,
      scrollDivisorV: 18,
      scrollAxisLock: true,
      autoMouseTimeoutMs: 500,
    },
  };

  const hid = new window.ErgoKeebWebHID();
  const state = {
    activeTab: 'keymap',
    config: structuredClone(DEFAULT_CONFIG),
    trackpadConfig: {
      ...structuredClone(DEFAULT_CONFIG),
      leftRotation: 0,
      leftInvertY: false,
      rightRotation: 180,
      rightInvertY: false,
    },
    layerCount: 6,
    previewLayer: 0,
    deviceName: '',
    hasTrackballHid: false,
    hasLeftTrackball: true,
    hasRightTrackball: true,
    hasTrackpad: false,
    hasLayerRgb: false,
    hasLiveOled: false,
    layerRgb: createDefaultLayerRgb(),
    lrgbSyncTimer: null,
    dirtyEeprom: false,
    syncTimer: null,
    testV: 0,
    testH: 0,
    trail: [],
    firmwareManifest: null,
    fwSearch: '',
    fwFilter: 'all',
  };

  function showToast(msg, type = 'info') {
    const c = $('toastContainer');
    const el = document.createElement('div');
    el.className = `toast ${type}`;
    el.textContent = msg;
    c.appendChild(el);
    setTimeout(() => {
      el.style.opacity = '0';
      el.style.transition = 'opacity 0.25s ease';
      setTimeout(() => el.remove(), 260);
    }, 3400);
  }

  function switchTab(tabName) {
    state.activeTab = tabName;
    document.querySelectorAll('#mainTabBar .main-tab').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.tab === tabName);
    });
    document.querySelectorAll('.tab-panel').forEach((panel) => {
      panel.classList.toggle('hidden', panel.id !== `tab-${tabName}`);
    });
    if (tabName === 'firmware') {
      if (!state.firmwareManifest) loadFirmwareCatalog();
      else renderFirmwareTab();
    }
    if (window.ErgoKeebDisplayUI) {
      if (tabName === 'display') window.ErgoKeebDisplayUI.onTabActivated();
      else window.ErgoKeebDisplayUI.onTabDeactivated();
    }
    window.ErgoKeebAnalytics?.trackTab(tabName);
  }

  function activePointingKind() {
    if (hid.connected && state.hasTrackballHid) {
      return state.hasTrackpad ? 'trackpad' : 'trackball';
    }
    return state.activeTab === 'trackpad' ? 'trackpad' : 'trackball';
  }

  function activePointingConfig(kind) {
    return (kind || activePointingKind()) === 'trackpad' ? state.trackpadConfig : state.config;
  }

  function effectiveMode(side, layerIdx, kind = 'trackball') {
    const c = activePointingConfig(kind);
    const isLeft = side === 'left';
    const base = isLeft ? c.leftDefaultMode : c.rightDefaultMode;
    const ovOn = isLeft ? c.leftLayerOverridesEnable : c.rightLayerOverridesEnable;
    const map = isLeft ? c.leftLayerModes : c.rightLayerModes;
    if (ovOn && map && map[String(layerIdx)] && MODE_META[map[String(layerIdx)]]) {
      return map[String(layerIdx)];
    }
    return MODE_META[base] ? base : isLeft ? 'scroll' : 'cursor';
  }

  function renderModeSelector(id, current) {
    const el = $(id);
    el.querySelectorAll('.mode-btn').forEach((btn) => {
      const m = btn.dataset.mode;
      btn.className = `mode-btn ${m === current ? 'active-' + m : ''}`;
    });
  }

  function effectiveCpi(side, layerIdx, kind = 'trackball') {
    const c = activePointingConfig(kind);
    const isLeft = side === 'left';
    const def = isLeft ? (c.leftCpi || 800) : (c.rightCpi || 1000);
    const en = isLeft ? Boolean(c.leftLayerCpiEnable) : Boolean(c.rightLayerCpiEnable);
    const map = isLeft ? (c.leftLayerCpis || {}) : (c.rightLayerCpis || {});
    const ov = Number(map[String(layerIdx)] || 0);
    if (en && ov >= 100) return { cpi: ov, isOverride: true };
    return { cpi: def, isOverride: false };
  }

  function renderLayerCpiGrid(id, side, kind = 'trackball') {
    const el = $(id);
    if (!el) return;
    const c = activePointingConfig(kind);
    const isLeft = side === 'left';
    const enabled = isLeft ? Boolean(c.leftLayerCpiEnable) : Boolean(c.rightLayerCpiEnable);
    const map = isLeft ? (c.leftLayerCpis || (c.leftLayerCpis = {})) : (c.rightLayerCpis || (c.rightLayerCpis = {}));
    const defaultCpi = isLeft ? (c.leftCpi || 800) : (c.rightCpi || 1000);

    el.classList.toggle('disabled', !enabled);
    el.innerHTML = '';
    const count = Math.max(6, Math.min(8, state.layerCount || 6));
    const choices = [200, 300, 400, 500, 600, 800, 1000, 1200, 1400, 1600, 2000, 2400, 3200, 4000];

    for (let i = 0; i < count; i++) {
      const rawVal = Number(map[String(i)] || 0);
      const hasOv = rawVal >= 100;
      const lbl = LAYER_NAMES[i] ? `L${i} ${LAYER_NAMES[i]}` : `L${i}`;
      const allOpts = hasOv && !choices.includes(rawVal) ? [...choices, rawVal].sort((a, b) => a - b) : choices;
      const row = document.createElement('div');
      row.className = `layer-row ${hasOv ? 'ov-cursor' : ''}`;
      row.innerHTML = `
        <span class="layer-lbl">${lbl}</span>
        <select>
          <option value="0" ${!hasOv ? 'selected' : ''}>Default (${defaultCpi})</option>
          ${allOpts.map((v) => `<option value="${v}" ${rawVal === v ? 'selected' : ''}>${v} CPI</option>`).join('')}
        </select>
      `;
      row.querySelector('select').addEventListener('change', (e) => {
        const val = Number(e.target.value) || 0;
        if (val >= 100) {
          map[String(i)] = val;
          if (isLeft) c.leftLayerCpiEnable = true;
          else c.rightLayerCpiEnable = true;
        } else {
          delete map[String(i)];
        }
        onConfigChanged();
      });
      el.appendChild(row);
    }
  }

  function renderLayerGrid(id, side, kind = 'trackball') {
    const el = $(id);
    const c = activePointingConfig(kind);
    const isLeft = side === 'left';
    const enabled = isLeft ? c.leftLayerOverridesEnable : c.rightLayerOverridesEnable;
    const map = isLeft ? c.leftLayerModes : c.rightLayerModes;

    el.classList.toggle('disabled', !enabled);
    el.innerHTML = '';
    const count = Math.max(6, Math.min(16, state.layerCount || 6));

    for (let i = 0; i < count; i++) {
      const cur = (map && map[String(i)]) || 'inherit';
      const lbl = LAYER_NAMES[i] ? `L${i} ${LAYER_NAMES[i]}` : `L${i}`;
      const row = document.createElement('div');
      row.className = `layer-row ${cur !== 'inherit' ? 'ov-' + cur : ''}`;
      row.innerHTML = `
        <span class="layer-lbl">${lbl}</span>
        <select>
          <option value="inherit" ${cur === 'inherit' ? 'selected' : ''}>Default</option>
          <option value="cursor" ${cur === 'cursor' ? 'selected' : ''}>Cursor Only</option>
          <option value="scroll" ${cur === 'scroll' ? 'selected' : ''}>Scroll Only</option>
          <option value="both" ${cur === 'both' ? 'selected' : ''}>Both (C+S)</option>
          <option value="arrows" ${cur === 'arrows' ? 'selected' : ''}>Arrow Keys (↑↓←→)</option>
          <option value="cad_orbit" ${cur === 'cad_orbit' ? 'selected' : ''}>CAD Orbit+Zoom (L/R Orbit, U/D Zoom)</option>
          <option value="cad_orbit_only" ${cur === 'cad_orbit_only' ? 'selected' : ''}>CAD Orbit Only (Full 2D)</option>
          <option value="cad_pan" ${cur === 'cad_pan' ? 'selected' : ''}>CAD Pan (Auto-Hold)</option>
          <option value="disabled" ${cur === 'disabled' ? 'selected' : ''}>Disabled</option>
        </select>
      `;
      row.querySelector('select').addEventListener('change', (e) => {
        const val = e.target.value;
        const target = isLeft ? c.leftLayerModes : c.rightLayerModes;
        if (val === 'inherit') {
          delete target[String(i)];
        } else {
          target[String(i)] = val;
          if (isLeft) c.leftLayerOverridesEnable = true;
          else c.rightLayerOverridesEnable = true;
        }
        onConfigChanged();
      });
      el.appendChild(row);
    }
  }

  function updateConnectionUi() {
    const connected = hid.connected;
    const tbConnected = connected && state.hasTrackballHid;

    $('btnConnect').classList.toggle('hidden', connected);
    $('btnDisconnect').classList.toggle('hidden', !connected);
    $('btnSaveEeprom').disabled = !tbConnected;
    $('btnResetDefaults').disabled = !tbConnected;
    if ($('btnTpSaveEeprom')) $('btnTpSaveEeprom').disabled = !tbConnected;
    if ($('btnTpResetDefaults')) $('btnTpResetDefaults').disabled = !tbConnected;
    $('trackballUnsupportedBanner').classList.toggle('hidden', !connected || state.hasTrackballHid);
    $('tbIsTrackpadBanner')?.classList.toggle('hidden', !(tbConnected && state.hasTrackpad));
    $('trackpadUnsupportedBanner')?.classList.toggle('hidden', !connected || state.hasTrackpad);

    const showLeft = !tbConnected || state.hasLeftTrackball;
    const showRight = !tbConnected || state.hasRightTrackball;
    const isSingleSide = showLeft !== showRight;

    $('visLeftBox').classList.toggle('hidden', !showLeft);
    $('leftTrackballCard').classList.toggle('hidden', !showLeft);
    $('visRightBox').classList.toggle('hidden', !showRight);
    $('rightTrackballCard').classList.toggle('hidden', !showRight);
    $('tbSplitBar').classList.toggle('single-side', isSingleSide);
    $('tbGrid').classList.toggle('single-side', isSingleSide);
    if ($('tbDemoLeft')) $('tbDemoLeft').classList.toggle('hidden', !showLeft);
    if ($('tbDemoRight')) $('tbDemoRight').classList.toggle('hidden', !showRight);
    if ($('tbVisualDemoGrid')) $('tbVisualDemoGrid').classList.toggle('single-side', isSingleSide);

    if ($('tpVisLeftBox')) $('tpVisLeftBox').classList.toggle('hidden', !showLeft);
    if ($('tpLeftSideSection')) $('tpLeftSideSection').classList.toggle('hidden', !showLeft);
    if ($('tpVisRightBox')) $('tpVisRightBox').classList.toggle('hidden', !showRight);
    if ($('tpRightSideSection')) $('tpRightSideSection').classList.toggle('hidden', !showRight);
    if ($('tpSideGrid')) $('tpSideGrid').classList.toggle('single-side', isSingleSide);
    if ($('tpSplitBar')) $('tpSplitBar').classList.toggle('single-side', isSingleSide);
    if ($('tpDemoLeft')) $('tpDemoLeft').classList.toggle('hidden', !showLeft);
    if ($('tpDemoRight')) $('tpDemoRight').classList.toggle('hidden', !showRight);
    if ($('tpVisualDemoGrid')) $('tpVisualDemoGrid').classList.toggle('single-side', isSingleSide);

    const capPill = $('tbCapabilityPill');
    if (showLeft && showRight) {
      capPill.textContent = 'DUAL TRACKBALL (L + R)';
      capPill.className = 'pill pill-cyan';
    } else if (showRight) {
      capPill.textContent = 'RIGHT TRACKBALL ONLY';
      capPill.className = 'pill pill-emerald';
    } else if (showLeft) {
      capPill.textContent = 'LEFT TRACKBALL ONLY';
      capPill.className = 'pill pill-cyan';
    }
    const tpCapPill = $('tpCapabilityPill');
    if (tpCapPill) {
      if (showLeft && showRight) {
        tpCapPill.textContent = 'DUAL TRACKPAD (L + R)';
        tpCapPill.className = 'pill pill-cyan';
      } else if (showRight) {
        tpCapPill.textContent = 'RIGHT TRACKPAD ONLY';
        tpCapPill.className = 'pill pill-emerald';
      } else if (showLeft) {
        tpCapPill.textContent = 'LEFT TRACKPAD ONLY';
        tpCapPill.className = 'pill pill-cyan';
      }
    }
    if ($('btnLrgbSave')) $('btnLrgbSave').disabled = !(connected && state.hasLayerRgb);
    if ($('lrgbUnsupportedNote')) $('lrgbUnsupportedNote').classList.toggle('hidden', !connected || state.hasLayerRgb);
    if (window.ErgoKeebDisplayUI) window.ErgoKeebDisplayUI.onConnectionChange();

    const pill = $('connPill');
    const banner = $('statusBanner');
    const bannerTxt = $('statusBannerText');

    if (connected) {
      pill.textContent = `CONNECTED · ${state.deviceName.toUpperCase()}`;
      pill.className = 'pill pill-emerald';
      banner.className = 'banner banner-ok';
      bannerTxt.innerHTML = state.dirtyEeprom && state.hasTrackballHid
        ? `Live changes applied to <strong>${state.deviceName}</strong> — click <strong>Save to Keyboard (EEPROM)</strong> on the Trackball tab to keep trackball edits after unplugging. Keymap/Vial edits save automatically.`
        : `Connected to <strong>${state.deviceName}</strong> via WebHID. Keymap, Combos, Tap Dance, Macros, RGB, QMK Settings${state.hasTrackballHid ? ' & Dual Trackballs' : ''} are live.`;
    } else {
      pill.textContent = 'DEMO MODE · NOT CONNECTED';
      pill.className = 'pill pill-amber';
      banner.className = 'banner banner-info';
      bannerTxt.innerHTML = 'Plug in your ErgoKeeb (or any Vial keyboard) via USB-C and click <strong>Connect Keyboard</strong> to configure everything live.';
    }
  }

  function render() {
    const c = state.config;

    // Preview Layer pills
    const pills = $('previewLayerPills');
    pills.innerHTML = '';
    const count = Math.max(6, Math.min(8, state.layerCount || 6));
    for (let i = 0; i < count; i++) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `sim-layer-pill ${state.previewLayer === i ? 'active' : ''}`;
      btn.textContent = `L${i}`;
      btn.addEventListener('click', () => {
        state.previewLayer = i;
        render();
      });
      pills.appendChild(btn);
    }

    const lEff = effectiveMode('left', state.previewLayer);
    const rEff = effectiveMode('right', state.previewLayer);

    const lCpiInfo = effectiveCpi('left', state.previewLayer);
    const rCpiInfo = effectiveCpi('right', state.previewLayer);

    $('visLeftRole').textContent = `LEFT · ${MODE_META[lEff].short} (L${state.previewLayer})`;
    $('visLeftRole').className = `pill ${MODE_META[lEff].pill}`;
    $('visLeftCpi').textContent = `${lCpiInfo.cpi} CPI${lCpiInfo.isOverride ? ' ★' : ''}`;
    $('visLeftDiv').textContent = `Div V:${c.scrollDivisorV} / H:${c.scrollDivisorH}`;

    $('visRightRole').textContent = `RIGHT · ${MODE_META[rEff].short} (L${state.previewLayer})`;
    $('visRightRole').className = `pill ${MODE_META[rEff].pill}`;
    $('visRightCpi').textContent = `${rCpiInfo.cpi} CPI${rCpiInfo.isOverride ? ' ★' : ''}`;
    $('visRightMeta').textContent = `Snipe ${c.snipeCpi} · AM ${c.autoMouseEnabled ? 'L' + c.autoMouseLayer : 'OFF'}`;

    // Left controls
    renderModeSelector('leftDefaultModeSelector', c.leftDefaultMode);
    $('leftModeBadge').textContent = MODE_META[c.leftDefaultMode].label;
    $('leftModeBadge').className = `pill ${MODE_META[c.leftDefaultMode].pill}`;
    $('tbLeftLayerOverridesEnable').checked = Boolean(c.leftLayerOverridesEnable);
    renderLayerGrid('leftLayerGrid', 'left');
    $('tbLeftCpi').value = c.leftCpi;
    $('valLeftCpi').textContent = c.leftCpi;
    if ($('tbLeftLayerCpiEnable')) $('tbLeftLayerCpiEnable').checked = Boolean(c.leftLayerCpiEnable);
    renderLayerCpiGrid('leftLayerCpiGrid', 'left');
    $('tbScrollDivisorV').value = c.scrollDivisorV;
    $('valScrollDivisorV').textContent = c.scrollDivisorV;
    $('tbScrollDivisorH').value = c.scrollDivisorH;
    $('valScrollDivisorH').textContent = c.scrollDivisorH;
    $('tbScrollInvertV').checked = Boolean(c.scrollInvertV);
    $('tbScrollInvertH').checked = Boolean(c.scrollInvertH);
    $('tbScrollHorizontalEnable').checked = Boolean(c.scrollHorizontalEnable);
    $('tbScrollAxisLock').checked = Boolean(c.scrollAxisLock);
    if ($('tbLeftRotation')) $('tbLeftRotation').value = String(c.leftRotation ?? 90);
    if ($('tbLeftInvertX')) $('tbLeftInvertX').checked = Boolean(c.leftInvertX);
    if ($('tbLeftInvertY')) $('tbLeftInvertY').checked = Boolean(c.leftInvertY);

    // Right controls
    renderModeSelector('rightDefaultModeSelector', c.rightDefaultMode);
    $('rightModeBadge').textContent = MODE_META[c.rightDefaultMode].label;
    $('rightModeBadge').className = `pill ${MODE_META[c.rightDefaultMode].pill}`;
    $('tbRightLayerOverridesEnable').checked = Boolean(c.rightLayerOverridesEnable);
    renderLayerGrid('rightLayerGrid', 'right');
    $('tbRightCpi').value = c.rightCpi;
    $('valRightCpi').textContent = c.rightCpi;
    if ($('tbRightLayerCpiEnable')) $('tbRightLayerCpiEnable').checked = Boolean(c.rightLayerCpiEnable);
    renderLayerCpiGrid('rightLayerCpiGrid', 'right');
    $('tbSnipeCpi').value = c.snipeCpi;
    $('valSnipeCpi').textContent = c.snipeCpi;
    $('tbCpiStep').value = c.cpiStep;
    $('valCpiStep').textContent = c.cpiStep;
    $('tbRightScrollDivisorV').value = c.rightScrollDivisorV;
    $('valRightScrollDivisorV').textContent = c.rightScrollDivisorV;
    $('tbRightScrollDivisorH').value = c.rightScrollDivisorH;
    $('valRightScrollDivisorH').textContent = c.rightScrollDivisorH;
    $('tbRightScrollInvertV').checked = Boolean(c.rightScrollInvertV);
    $('tbRightScrollInvertH').checked = Boolean(c.rightScrollInvertH);
    $('tbRightScrollHorizontalEnable').checked = Boolean(c.rightScrollHorizontalEnable);
    $('tbRightScrollAxisLock').checked = Boolean(c.rightScrollAxisLock);
    if ($('tbRightRotation')) $('tbRightRotation').value = String(c.rightRotation ?? 270);
    if ($('tbRightInvertX')) $('tbRightInvertX').checked = Boolean(c.rightInvertX);
    if ($('tbRightInvertY')) $('tbRightInvertY').checked = Boolean(c.rightInvertY);

    // Auto-Mouse
    $('amEnabled').checked = Boolean(c.autoMouseEnabled);
    $('amLayer').value = c.autoMouseLayer;
    $('amTimeout').value = c.autoMouseTimeoutMs;
    $('amThreshold').value = c.autoMouseThreshold;
    $('amScrollTriggers').checked = Boolean(c.scrollTriggersAutoMouse);
    if ($('amToggleComboEnabled')) $('amToggleComboEnabled').checked = Boolean(c.amToggleComboEnabled);
    if ($('amToggleKey1Row')) $('amToggleKey1Row').value = c.amToggleKey1Row ?? 4;
    if ($('amToggleKey1Col')) $('amToggleKey1Col').value = c.amToggleKey1Col ?? 6;
    if ($('amToggleKey2Row')) $('amToggleKey2Row').value = c.amToggleKey2Row ?? 4;
    if ($('amToggleKey2Col')) $('amToggleKey2Col').value = c.amToggleKey2Col ?? 4;
    if ($('amToggleComboFields')) {
      $('amToggleComboFields').style.opacity = c.amToggleComboEnabled ? '1' : '0.45';
    }
    if ($('tpTapEnable')) $('tpTapEnable').checked = c.trackpadTapEnable !== false;
    if ($('tpCircularScroll')) $('tpCircularScroll').checked = c.trackpadCircularScroll !== false;
    if ($('tpCursorGlide')) $('tpCursorGlide').checked = Boolean(c.trackpadCursorGlide);

    const cadProf = CAD_PROFILES[Number(c.cadProfile) || 0] || CAD_PROFILES[0];
    if ($('cadProfileSelect')) $('cadProfileSelect').value = String(cadProf.id);
    if ($('cadReleaseMs')) $('cadReleaseMs').value = String(c.cadReleaseMs ?? 140);
    if ($('valCadReleaseMs')) $('valCadReleaseMs').textContent = String(c.cadReleaseMs ?? 140);
    if ($('cadInvertOrbitX')) $('cadInvertOrbitX').checked = Boolean(c.cadInvertOrbitX);
    if ($('cadInvertOrbitY')) $('cadInvertOrbitY').checked = Boolean(c.cadInvertOrbitY);
    if ($('cadInvertPan')) $('cadInvertPan').checked = Boolean(c.cadInvertPan);
    if ($('cadChordHint')) $('cadChordHint').innerHTML = `Orbit: <code>${cadProf.orbit}</code> · Pan: <code>${cadProf.pan}</code>`;

    renderPointingDemoCard($('tbDemoLeft'), {
      uid: 'cfg-tb-l',
      kind: 'trackball',
      side: 'left',
      layer: state.previewLayer,
      mode: lEff,
      cpi: lCpiInfo.cpi,
      cpiOverride: lCpiInfo.isOverride,
      scrollInvertV: Boolean(c.scrollInvertV),
      scrollInvertH: Boolean(c.scrollInvertH),
      scrollHorizontal: Boolean(c.scrollHorizontalEnable),
      scrollAxisLock: Boolean(c.scrollAxisLock),
      rotation: Number(c.leftRotation ?? 90),
      invertX: Boolean(c.leftInvertX),
      invertY: Boolean(c.leftInvertY),
      cadProfileName: cadProf.name,
      cadOrbitChord: cadProf.orbit,
      cadPanChord: cadProf.pan,
      cadInvertOrbitX: Boolean(c.cadInvertOrbitX),
      cadInvertOrbitY: Boolean(c.cadInvertOrbitY),
      cadInvertPan: Boolean(c.cadInvertPan),
      autoMouseEnabled: Boolean(c.autoMouseEnabled),
      autoMouseLayer: Number(c.autoMouseLayer ?? 4),
    });
    renderPointingDemoCard($('tbDemoRight'), {
      uid: 'cfg-tb-r',
      kind: 'trackball',
      side: 'right',
      layer: state.previewLayer,
      mode: rEff,
      cpi: rCpiInfo.cpi,
      cpiOverride: rCpiInfo.isOverride,
      scrollInvertV: Boolean(c.rightScrollInvertV),
      scrollInvertH: Boolean(c.rightScrollInvertH),
      scrollHorizontal: Boolean(c.rightScrollHorizontalEnable),
      scrollAxisLock: Boolean(c.rightScrollAxisLock),
      rotation: Number(c.rightRotation ?? 270),
      invertX: Boolean(c.rightInvertX),
      invertY: Boolean(c.rightInvertY),
      cadProfileName: cadProf.name,
      cadOrbitChord: cadProf.orbit,
      cadPanChord: cadProf.pan,
      cadInvertOrbitX: Boolean(c.cadInvertOrbitX),
      cadInvertOrbitY: Boolean(c.cadInvertOrbitY),
      cadInvertPan: Boolean(c.cadInvertPan),
      autoMouseEnabled: Boolean(c.autoMouseEnabled),
      autoMouseLayer: Number(c.autoMouseLayer ?? 4),
    });

    renderTrackpadTab();
    renderLayerRgbCard();
    updateConnectionUi();
  }

  function renderPointingDemoCard(containerEl, opts) {
    if (!containerEl) return;
    const {
      uid = 'pv',
      kind = 'trackball',
      side = 'left',
      layer = 0,
      mode = 'cursor',
      cpi = 800,
      cpiOverride = false,
      scrollInvertV = false,
      scrollInvertH = false,
      scrollHorizontal = true,
      scrollAxisLock = false,
      rotation = 0,
      invertX = false,
      invertY = false,
      cadOrbitChord = 'Shift + MMB',
      cadPanChord = 'MMB',
      cadInvertOrbitX = false,
      cadInvertOrbitY = false,
      cadInvertPan = false,
      autoMouseEnabled = false,
      autoMouseLayer = 4,
      diameterMm = null,
      tapEnable = false,
      secondaryTapEnable = false,
      circularScroll = false,
      cursorGlide = false,
    } = opts;

    const isPad = kind === 'trackpad';
    const meta = MODE_META[mode] || MODE_META.cursor;
    const colorMap = {
      cursor: '#10b981',
      scroll: '#22d3ee',
      both: '#a78bfa',
      arrows: '#f59e0b',
      cad_orbit: '#06b6d4',
      cad_orbit_only: '#38bdf8',
      cad_pan: '#a78bfa',
      disabled: '#f43f5e',
    };
    const accent = colorMap[mode] || '#22d3ee';
    const badgeText = mode === 'cad_orbit' ? 'ORBIT+ZOOM' : mode === 'cad_orbit_only' ? 'ORBIT ONLY' : meta.short;
    const sideTitle = `${side === 'left' ? 'LEFT' : 'RIGHT'} ${isPad ? 'TRACKPAD' : 'TRACKBALL'} · L${layer}`;

    const defs = `
      <defs>
        <radialGradient id="${uid}-ball" cx="35%" cy="30%" r="72%">
          <stop offset="0%" stop-color="#f1f5f9" stop-opacity="0.92"/>
          <stop offset="22%" stop-color="${accent}" stop-opacity="0.68"/>
          <stop offset="68%" stop-color="#0f172a" stop-opacity="0.96"/>
          <stop offset="100%" stop-color="#020617" stop-opacity="1"/>
        </radialGradient>
        <radialGradient id="${uid}-pad" cx="50%" cy="45%" r="65%">
          <stop offset="0%" stop-color="var(--pv-pad-inner)"/>
          <stop offset="100%" stop-color="var(--pv-pad-bg)"/>
        </radialGradient>
        <marker id="${uid}-arr-em" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="5.5" markerHeight="5.5" orient="auto-start-reverse">
          <path d="M 0 1 L 8 5 L 0 9 z" fill="#10b981"/>
        </marker>
        <marker id="${uid}-arr-cy" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="5.5" markerHeight="5.5" orient="auto-start-reverse">
          <path d="M 0 1 L 8 5 L 0 9 z" fill="#22d3ee"/>
        </marker>
        <marker id="${uid}-arr-vi" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="5.5" markerHeight="5.5" orient="auto-start-reverse">
          <path d="M 0 1 L 8 5 L 0 9 z" fill="#a78bfa"/>
        </marker>
        <marker id="${uid}-arr-am" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="5.5" markerHeight="5.5" orient="auto-start-reverse">
          <path d="M 0 1 L 8 5 L 0 9 z" fill="#f59e0b"/>
        </marker>
      </defs>
    `;

    // Base housing & surface
    let baseSvg = '';
    if (isPad) {
      baseSvg = `
        <circle cx="120" cy="120" r="88" fill="var(--pv-housing)" stroke="var(--pv-bezel)" stroke-width="2.5"/>
        <circle cx="120" cy="120" r="76" fill="url(#${uid}-pad)" stroke="${accent}" stroke-opacity="0.35" stroke-width="1.5"/>
        <circle cx="120" cy="120" r="56" fill="none" stroke="var(--pv-bezel)" stroke-opacity="0.45" stroke-dasharray="3 4" stroke-width="1.2"/>
        ${diameterMm ? `<text x="120" y="218" text-anchor="middle" font-size="9.5" font-weight="700" font-family="var(--font-mono)" fill="var(--text-muted)">${escapeHtml(String(diameterMm))}mm CIRQUE PAD</text>` : ''}
      `;
    } else {
      baseSvg = `
        <circle cx="120" cy="120" r="80" fill="var(--pv-housing)" stroke="var(--pv-bezel)" stroke-width="2.5"/>
        <circle cx="120" cy="120" r="68" fill="none" stroke="${accent}" stroke-opacity="0.28" stroke-width="2"/>
        <circle cx="120" cy="54" r="3" fill="var(--pv-bezel)"/>
        <circle cx="63" cy="153" r="3" fill="var(--pv-bezel)"/>
        <circle cx="177" cy="153" r="3" fill="var(--pv-bezel)"/>
        <circle cx="120" cy="120" r="56" fill="url(#${uid}-ball)" opacity="${mode === 'disabled' ? '0.32' : '1'}" stroke="${accent}" stroke-opacity="0.55" stroke-width="1.5"/>
        <ellipse cx="99" cy="96" rx="15" ry="9" transform="rotate(-28 99 96)" fill="#ffffff" opacity="${mode === 'disabled' ? '0.08' : '0.32'}"/>
      `;
    }

    // Trackpad gesture overlays (shown live when enabled)
    let gestureSvg = '';
    if (isPad) {
      if (circularScroll) {
        gestureSvg += `
          <g class="pv-edge-scroll">
            <path d="M 192 86 A 78 78 0 0 1 134 197" fill="none" stroke="#22d3ee" stroke-width="5" stroke-linecap="round"
                  marker-start="url(#${uid}-arr-cy)" marker-end="url(#${uid}-arr-cy)" opacity="0.95"/>
            <path d="M 192 86 A 78 78 0 0 1 134 197" fill="none" stroke="#22d3ee" stroke-width="10" stroke-linecap="round" opacity="0.16"/>
            <rect x="148" y="170" width="76" height="17" rx="8.5" fill="var(--pv-label-bg)" stroke="#22d3ee" stroke-width="1"/>
            <text x="186" y="182" text-anchor="middle" font-size="8" font-weight="800" font-family="var(--font-mono)" fill="#22d3ee">EDGE SCROLL</text>
          </g>
        `;
      }
      if (tapEnable) {
        gestureSvg += `
          <circle cx="120" cy="120" r="18" fill="none" stroke="#10b981" stroke-opacity="0.4" stroke-dasharray="3 3" stroke-width="1.4"/>
          <circle cx="120" cy="120" r="28" fill="none" stroke="#10b981" stroke-opacity="0.22" stroke-width="1.2"/>
        `;
      }
      if (secondaryTapEnable) {
        gestureSvg += `
          <path d="M 148 56 A 70 70 0 0 1 186 92" fill="none" stroke="#f59e0b" stroke-width="4" stroke-linecap="round" opacity="0.88"/>
          <rect x="150" y="34" width="66" height="15" rx="7.5" fill="var(--pv-label-bg)" stroke="#f59e0b" stroke-width="1"/>
          <text x="183" y="44.5" text-anchor="middle" font-size="7.2" font-weight="800" font-family="var(--font-mono)" fill="#f59e0b">TAP = RMB</text>
        `;
      }
    }

    // Active mode overlay
    let modeSvg = '';
    const pillLabel = (x, y, text, stroke, w = 88) => `
      <rect x="${x - w / 2}" y="${y - 9}" width="${w}" height="18" rx="9" fill="var(--pv-label-bg)" stroke="${stroke}" stroke-width="1.2"/>
      <text x="${x}" y="${y + 3.5}" text-anchor="middle" font-size="8.2" font-weight="800" font-family="var(--font-mono)" fill="${stroke}">${escapeHtml(text)}</text>
    `;

    if (mode === 'cursor') {
      modeSvg = `
        <line x1="120" y1="88" x2="120" y2="30" stroke="#10b981" stroke-width="2.6" marker-end="url(#${uid}-arr-em)"/>
        <line x1="120" y1="152" x2="120" y2="210" stroke="#10b981" stroke-width="2.6" marker-end="url(#${uid}-arr-em)"/>
        <line x1="88" y1="120" x2="30" y2="120" stroke="#10b981" stroke-width="2.6" marker-end="url(#${uid}-arr-em)"/>
        <line x1="152" y1="120" x2="210" y2="120" stroke="#10b981" stroke-width="2.6" marker-end="url(#${uid}-arr-em)"/>
        <path d="M113 105 L113 134 L120 127 L126 138 L131 135 L125 125 L134 125 Z" fill="#ffffff" stroke="#0f172a" stroke-width="1.4" stroke-linejoin="round"/>
        ${pillLabel(120, 14, 'MOVE CURSOR', '#10b981', 90)}
      `;
    } else if (mode === 'scroll') {
      modeSvg = `
        <line x1="120" y1="90" x2="120" y2="28" stroke="#22d3ee" stroke-width="3" marker-end="url(#${uid}-arr-cy)"/>
        <line x1="120" y1="150" x2="120" y2="212" stroke="#22d3ee" stroke-width="3" marker-end="url(#${uid}-arr-cy)"/>
        ${scrollHorizontal ? `
          <line x1="86" y1="120" x2="28" y2="120" stroke="#22d3ee" stroke-width="2.4" stroke-dasharray="4 3" marker-end="url(#${uid}-arr-cy)"/>
          <line x1="154" y1="120" x2="212" y2="120" stroke="#22d3ee" stroke-width="2.4" stroke-dasharray="4 3" marker-end="url(#${uid}-arr-cy)"/>
        ` : ''}
        <rect x="111" y="102" width="18" height="36" rx="9" fill="var(--pv-label-bg)" stroke="#22d3ee" stroke-width="1.6"/>
        <line x1="120" y1="109" x2="120" y2="119" stroke="#22d3ee" stroke-width="2.4" stroke-linecap="round"/>
        ${pillLabel(120, 14, scrollInvertV ? 'NATURAL SCROLL' : 'SCROLL ▲▼', '#22d3ee', 102)}
      `;
    } else if (mode === 'both') {
      modeSvg = `
        <line x1="106" y1="88" x2="106" y2="32" stroke="#10b981" stroke-width="2.4" marker-end="url(#${uid}-arr-em)"/>
        <line x1="106" y1="152" x2="106" y2="208" stroke="#10b981" stroke-width="2.4" marker-end="url(#${uid}-arr-em)"/>
        <line x1="86" y1="120" x2="32" y2="120" stroke="#10b981" stroke-width="2.4" marker-end="url(#${uid}-arr-em)"/>
        <line x1="154" y1="120" x2="208" y2="120" stroke="#10b981" stroke-width="2.4" marker-end="url(#${uid}-arr-em)"/>
        <line x1="136" y1="88" x2="136" y2="32" stroke="#22d3ee" stroke-width="2.4" stroke-dasharray="4 3" marker-end="url(#${uid}-arr-cy)"/>
        <line x1="136" y1="152" x2="136" y2="208" stroke="#22d3ee" stroke-width="2.4" stroke-dasharray="4 3" marker-end="url(#${uid}-arr-cy)"/>
        ${pillLabel(120, 14, 'CURSOR + SCROLL', '#a78bfa', 108)}
      `;
    } else if (mode === 'arrows') {
      const cap = (cx, cy, glyph) => `
        <rect x="${cx - 13}" y="${cy - 13}" width="26" height="26" rx="6" fill="var(--pv-keycap-bg)" stroke="var(--pv-keycap-stroke)" stroke-width="1.6"/>
        <text x="${cx}" y="${cy + 5}" text-anchor="middle" font-size="14" font-weight="800" fill="#f59e0b">${glyph}</text>
      `;
      modeSvg = `
        <line x1="120" y1="86" x2="120" y2="54" stroke="#f59e0b" stroke-width="2" marker-end="url(#${uid}-arr-am)"/>
        <line x1="120" y1="154" x2="120" y2="186" stroke="#f59e0b" stroke-width="2" marker-end="url(#${uid}-arr-am)"/>
        <line x1="86" y1="120" x2="54" y2="120" stroke="#f59e0b" stroke-width="2" marker-end="url(#${uid}-arr-am)"/>
        <line x1="154" y1="120" x2="186" y2="120" stroke="#f59e0b" stroke-width="2" marker-end="url(#${uid}-arr-am)"/>
        ${cap(120, 34, '↑')}
        ${cap(120, 206, '↓')}
        ${cap(34, 120, '←')}
        ${cap(206, 120, '→')}
        ${pillLabel(120, 120, 'ARROW KEYS', '#f59e0b', 84)}
      `;
    } else if (mode === 'cad_orbit') {
      modeSvg = `
        <!-- Vertical Zoom Axis -->
        <line x1="120" y1="88" x2="120" y2="34" stroke="#22d3ee" stroke-width="2.6" marker-end="url(#${uid}-arr-cy)"/>
        <line x1="120" y1="152" x2="120" y2="206" stroke="#22d3ee" stroke-width="2.6" marker-end="url(#${uid}-arr-cy)"/>
        ${pillLabel(120, 14, cadInvertOrbitY ? '▲ ZOOM −' : '▲ ZOOM +', '#22d3ee', 72)}
        ${pillLabel(120, 224, cadInvertOrbitY ? '▼ ZOOM +' : '▼ ZOOM −', '#22d3ee', 72)}
        <!-- Horizontal Orbit Arc -->
        <path d="M 28 124 C 66 154, 174 154, 212 124" fill="none" stroke="#38bdf8" stroke-width="3.2"
              marker-start="url(#${uid}-arr-cy)" marker-end="url(#${uid}-arr-cy)"/>
        <path d="M 38 112 C 74 88, 166 88, 202 112" fill="none" stroke="#38bdf8" stroke-width="1.6" stroke-dasharray="4 4" opacity="0.55"/>
        ${pillLabel(120, 122, cadInvertOrbitX ? '◀ ORBIT (INV) ▶' : '◀ ORBIT ▶', '#38bdf8', 100)}
      `;
    } else if (mode === 'cad_orbit_only') {
      modeSvg = `
        <ellipse cx="120" cy="120" rx="88" ry="26" fill="none" stroke="#38bdf8" stroke-width="2.6" stroke-dasharray="195 45" stroke-dashoffset="10"
                 marker-start="url(#${uid}-arr-cy)" marker-end="url(#${uid}-arr-cy)"/>
        <ellipse cx="120" cy="120" rx="26" ry="88" fill="none" stroke="#38bdf8" stroke-width="2.6" stroke-dasharray="195 45" stroke-dashoffset="10"
                 marker-start="url(#${uid}-arr-cy)" marker-end="url(#${uid}-arr-cy)"/>
        ${pillLabel(120, 120, '360° ORBIT', '#38bdf8', 86)}
        ${pillLabel(120, 14, 'L/R/U/D = ORBIT', '#38bdf8', 104)}
      `;
    } else if (mode === 'cad_pan') {
      modeSvg = `
        <line x1="120" y1="88" x2="120" y2="30" stroke="#a78bfa" stroke-width="2.8" marker-end="url(#${uid}-arr-vi)"/>
        <line x1="120" y1="152" x2="120" y2="210" stroke="#a78bfa" stroke-width="2.8" marker-end="url(#${uid}-arr-vi)"/>
        <line x1="88" y1="120" x2="30" y2="120" stroke="#a78bfa" stroke-width="2.8" marker-end="url(#${uid}-arr-vi)"/>
        <line x1="152" y1="120" x2="210" y2="120" stroke="#a78bfa" stroke-width="2.8" marker-end="url(#${uid}-arr-vi)"/>
        ${pillLabel(120, 120, cadInvertPan ? 'PAN (INV)' : 'PAN VIEW', '#a78bfa', 82)}
        ${pillLabel(120, 14, cadPanChord, '#a78bfa', 92)}
      `;
    } else if (mode === 'disabled') {
      modeSvg = `
        <line x1="68" y1="68" x2="172" y2="172" stroke="#f43f5e" stroke-width="5" stroke-linecap="round" opacity="0.88"/>
        ${pillLabel(120, 120, 'DISABLED', '#f43f5e', 76)}
      `;
    }

    // Status chips below diagram
    const chips = [];
    if (mode === 'cad_orbit') chips.push(`<span class="pv-chip on-cyan">L/R Orbit · U/D Zoom</span>`, `<span class="pv-chip on-cyan">${escapeHtml(cadOrbitChord)}</span>`);
    else if (mode === 'cad_orbit_only') chips.push(`<span class="pv-chip on-cyan">Full 2D Orbit</span>`, `<span class="pv-chip on-cyan">${escapeHtml(cadOrbitChord)}</span>`);
    else if (mode === 'cad_pan') chips.push(`<span class="pv-chip on-violet">Drag Pan (${escapeHtml(cadPanChord)})</span>`);
    else if (mode === 'arrows') chips.push(`<span class="pv-chip on-amber">4-Way Key Press</span>`);
    else if (mode === 'scroll' || mode === 'both') {
      if (scrollHorizontal) chips.push(`<span class="pv-chip on-cyan">H-Scroll ON</span>`);
      if (scrollAxisLock) chips.push(`<span class="pv-chip on-cyan">Axis Lock</span>`);
      if (scrollInvertV) chips.push(`<span class="pv-chip">Inv V</span>`);
      if (scrollInvertH) chips.push(`<span class="pv-chip">Inv H</span>`);
    }
    if (isPad) {
      chips.push(circularScroll ? `<span class="pv-chip on-cyan">Edge Scroll ON</span>` : `<span class="pv-chip">Edge Scroll OFF</span>`);
      if (tapEnable) chips.push(`<span class="pv-chip on-emerald">Tap = LMB</span>`);
      if (cursorGlide) chips.push(`<span class="pv-chip on-violet">Glide ON</span>`);
    }
    chips.push(`<span class="pv-chip">↻ ${rotation}°</span>`);
    if (invertX) chips.push(`<span class="pv-chip on-amber">⇄ Inv X</span>`);
    if (invertY) chips.push(`<span class="pv-chip on-amber">⇅ Inv Y</span>`);
    if (autoMouseEnabled && (mode === 'cursor' || mode === 'both')) {
      chips.push(`<span class="pv-chip on-emerald">AM L${autoMouseLayer}</span>`);
    }

    containerEl.innerHTML = `
      <div class="pv-head">
        <span class="pv-title">${escapeHtml(sideTitle)}</span>
        <span class="pv-head-meta">
          <span class="pill ${cpiOverride ? 'pill-amber' : 'pill-cyan'}" style="font-size:10px;padding:2px 7px;">${cpi} CPI${cpiOverride ? ' ★' : ''}</span>
          <span class="pill ${meta.pill}" style="font-size:10px;padding:2px 7px;">${escapeHtml(badgeText)}</span>
        </span>
      </div>
      <div class="pv-svg-wrap">
        <svg class="pv-svg" viewBox="0 0 240 240" role="img" aria-label="${escapeHtml(sideTitle)} visual demo for ${escapeHtml(badgeText)}">
          ${defs}
          ${baseSvg}
          ${gestureSvg}
          ${modeSvg}
        </svg>
      </div>
      <div class="pv-chips">${chips.join('')}</div>
    `;
  }

  function renderTrackpadTab() {
    const c = state.trackpadConfig;
    const lEff = effectiveMode('left', state.previewLayer, 'trackpad');
    const rEff = effectiveMode('right', state.previewLayer, 'trackpad');
    const tpPills = $('tpPreviewLayerPills');
    if (tpPills) {
      tpPills.innerHTML = '';
      const count = Math.max(6, Math.min(8, state.layerCount || 6));
      for (let i = 0; i < count; i++) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `sim-layer-pill ${state.previewLayer === i ? 'active' : ''}`;
        btn.textContent = `L${i}`;
        btn.addEventListener('click', () => { state.previewLayer = i; render(); });
        tpPills.appendChild(btn);
      }
    }
    if ($('tpVisLeftRole')) {
      $('tpVisLeftRole').textContent = `LEFT · ${MODE_META[lEff].short} (L${state.previewLayer})`;
      $('tpVisLeftRole').className = `pill ${MODE_META[lEff].pill}`;
    }
    if ($('tpVisLeftCpi')) $('tpVisLeftCpi').textContent = `${effectiveCpi('left', state.previewLayer, 'trackpad').cpi} CPI${effectiveCpi('left', state.previewLayer, 'trackpad').isOverride ? ' ★' : ''}`;
    if ($('tpVisLeftDiv')) $('tpVisLeftDiv').textContent = `Div V:${c.scrollDivisorV} / H:${c.scrollDivisorH}`;
    if ($('tpVisRightRole')) {
      $('tpVisRightRole').textContent = `RIGHT · ${MODE_META[rEff].short} (L${state.previewLayer})`;
      $('tpVisRightRole').className = `pill ${MODE_META[rEff].pill}`;
    }
    if ($('tpVisRightCpi')) $('tpVisRightCpi').textContent = `${effectiveCpi('right', state.previewLayer, 'trackpad').cpi} CPI${effectiveCpi('right', state.previewLayer, 'trackpad').isOverride ? ' ★' : ''}`;
    if ($('tpVisRightMeta')) $('tpVisRightMeta').textContent = `Snipe ${c.snipeCpi} · AM ${c.autoMouseEnabled ? 'L' + c.autoMouseLayer : 'OFF'}`;

    if ($('tpLeftDefaultModeSelector')) renderModeSelector('tpLeftDefaultModeSelector', c.leftDefaultMode);
    if ($('tpLeftModeBadge')) {
      $('tpLeftModeBadge').textContent = MODE_META[c.leftDefaultMode].label;
      $('tpLeftModeBadge').className = `pill ${MODE_META[c.leftDefaultMode].pill}`;
    }
    if ($('tpLeftLayerOverridesEnable')) $('tpLeftLayerOverridesEnable').checked = Boolean(c.leftLayerOverridesEnable);
    if ($('tpLeftLayerGrid')) renderLayerGrid('tpLeftLayerGrid', 'left', 'trackpad');
    if ($('tpLeftCpi')) $('tpLeftCpi').value = c.leftCpi;
    if ($('valTpLeftCpi')) $('valTpLeftCpi').textContent = c.leftCpi;
    if ($('tpLeftLayerCpiEnable')) $('tpLeftLayerCpiEnable').checked = Boolean(c.leftLayerCpiEnable);
    renderLayerCpiGrid('tpLeftLayerCpiGrid', 'left', 'trackpad');
    if ($('tpScrollDivisorV')) $('tpScrollDivisorV').value = c.scrollDivisorV;
    if ($('valTpScrollDivisorV')) $('valTpScrollDivisorV').textContent = c.scrollDivisorV;
    if ($('tpScrollDivisorH')) $('tpScrollDivisorH').value = c.scrollDivisorH;
    if ($('valTpScrollDivisorH')) $('valTpScrollDivisorH').textContent = c.scrollDivisorH;
    if ($('tpScrollInvertV')) $('tpScrollInvertV').checked = Boolean(c.scrollInvertV);
    if ($('tpScrollInvertH')) $('tpScrollInvertH').checked = Boolean(c.scrollInvertH);
    if ($('tpScrollHorizontalEnable')) $('tpScrollHorizontalEnable').checked = Boolean(c.scrollHorizontalEnable);
    if ($('tpScrollAxisLock')) $('tpScrollAxisLock').checked = Boolean(c.scrollAxisLock);
    if ($('tpLeftRotation')) $('tpLeftRotation').value = String(c.leftRotation ?? 0);
    if ($('tpLeftInvertX')) $('tpLeftInvertX').checked = Boolean(c.leftInvertX);
    if ($('tpLeftInvertY')) $('tpLeftInvertY').checked = Boolean(c.leftInvertY);

    if ($('tpRightDefaultModeSelector')) renderModeSelector('tpRightDefaultModeSelector', c.rightDefaultMode);
    if ($('tpRightModeBadge')) {
      $('tpRightModeBadge').textContent = MODE_META[c.rightDefaultMode].label;
      $('tpRightModeBadge').className = `pill ${MODE_META[c.rightDefaultMode].pill}`;
    }
    if ($('tpRightLayerOverridesEnable')) $('tpRightLayerOverridesEnable').checked = Boolean(c.rightLayerOverridesEnable);
    if ($('tpRightLayerGrid')) renderLayerGrid('tpRightLayerGrid', 'right', 'trackpad');
    if ($('tpRightCpi')) $('tpRightCpi').value = c.rightCpi;
    if ($('valTpRightCpi')) $('valTpRightCpi').textContent = c.rightCpi;
    if ($('tpRightLayerCpiEnable')) $('tpRightLayerCpiEnable').checked = Boolean(c.rightLayerCpiEnable);
    renderLayerCpiGrid('tpRightLayerCpiGrid', 'right', 'trackpad');
    if ($('tpRightScrollDivisorV')) $('tpRightScrollDivisorV').value = c.rightScrollDivisorV;
    if ($('valTpRightScrollDivisorV')) $('valTpRightScrollDivisorV').textContent = c.rightScrollDivisorV;
    if ($('tpRightScrollDivisorH')) $('tpRightScrollDivisorH').value = c.rightScrollDivisorH;
    if ($('valTpRightScrollDivisorH')) $('valTpRightScrollDivisorH').textContent = c.rightScrollDivisorH;
    if ($('tpRightScrollInvertV')) $('tpRightScrollInvertV').checked = Boolean(c.rightScrollInvertV);
    if ($('tpRightScrollInvertH')) $('tpRightScrollInvertH').checked = Boolean(c.rightScrollInvertH);
    if ($('tpRightScrollHorizontalEnable')) $('tpRightScrollHorizontalEnable').checked = Boolean(c.rightScrollHorizontalEnable);
    if ($('tpRightScrollAxisLock')) $('tpRightScrollAxisLock').checked = Boolean(c.rightScrollAxisLock);
    if ($('tpRightRotation')) $('tpRightRotation').value = String(c.rightRotation ?? 180);
    if ($('tpRightInvertX')) $('tpRightInvertX').checked = Boolean(c.rightInvertX);
    if ($('tpRightInvertY')) $('tpRightInvertY').checked = Boolean(c.rightInvertY);

    const tpCadProf = CAD_PROFILES[Number(c.cadProfile) || 0] || CAD_PROFILES[0];
    if ($('tpCadProfileSelect')) $('tpCadProfileSelect').value = String(tpCadProf.id);
    if ($('tpCadReleaseMs')) $('tpCadReleaseMs').value = String(c.cadReleaseMs ?? 140);
    if ($('valTpCadReleaseMs')) $('valTpCadReleaseMs').textContent = String(c.cadReleaseMs ?? 140);
    if ($('tpCadInvertOrbitX')) $('tpCadInvertOrbitX').checked = Boolean(c.cadInvertOrbitX);
    if ($('tpCadInvertOrbitY')) $('tpCadInvertOrbitY').checked = Boolean(c.cadInvertOrbitY);
    if ($('tpCadInvertPan')) $('tpCadInvertPan').checked = Boolean(c.cadInvertPan);
    if ($('tpCadChordHint')) $('tpCadChordHint').innerHTML = `Orbit: <code>${tpCadProf.orbit}</code> · Pan: <code>${tpCadProf.pan}</code>`;

    if ($('tpAmEnabled')) $('tpAmEnabled').checked = Boolean(c.autoMouseEnabled);
    if ($('tpAmLayer')) $('tpAmLayer').value = c.autoMouseLayer;
    if ($('tpAmTimeout')) $('tpAmTimeout').value = c.autoMouseTimeoutMs;
    if ($('tpAmThreshold')) $('tpAmThreshold').value = c.autoMouseThreshold;
    if ($('tpAmScrollTriggers')) $('tpAmScrollTriggers').checked = Boolean(c.scrollTriggersAutoMouse);
    if ($('tpSnipeCpi')) $('tpSnipeCpi').value = c.snipeCpi;
    if ($('valTpSnipeCpi')) $('valTpSnipeCpi').textContent = c.snipeCpi;
    if ($('tpCpiStep')) $('tpCpiStep').value = c.cpiStep;
    if ($('valTpCpiStep')) $('valTpCpiStep').textContent = c.cpiStep;

    const tpLeftCpi = effectiveCpi('left', state.previewLayer, 'trackpad');
    const tpRightCpi = effectiveCpi('right', state.previewLayer, 'trackpad');
    renderPointingDemoCard($('tpDemoLeft'), {
      uid: 'cfg-tp-l',
      kind: 'trackpad',
      side: 'left',
      layer: state.previewLayer,
      mode: lEff,
      cpi: tpLeftCpi.cpi,
      cpiOverride: tpLeftCpi.isOverride,
      scrollInvertV: Boolean(c.scrollInvertV),
      scrollInvertH: Boolean(c.scrollInvertH),
      scrollHorizontal: Boolean(c.scrollHorizontalEnable),
      scrollAxisLock: Boolean(c.scrollAxisLock),
      rotation: Number(c.leftRotation ?? 0),
      invertX: Boolean(c.leftInvertX),
      invertY: Boolean(c.leftInvertY),
      cadOrbitChord: tpCadProf.orbit,
      cadPanChord: tpCadProf.pan,
      cadInvertOrbitX: Boolean(c.cadInvertOrbitX),
      cadInvertOrbitY: Boolean(c.cadInvertOrbitY),
      cadInvertPan: Boolean(c.cadInvertPan),
      autoMouseEnabled: Boolean(c.autoMouseEnabled),
      autoMouseLayer: Number(c.autoMouseLayer ?? 4),
      tapEnable: c.trackpadTapEnable !== false,
      secondaryTapEnable: false,
      circularScroll: c.trackpadCircularScroll !== false,
      cursorGlide: Boolean(c.trackpadCursorGlide),
    });
    renderPointingDemoCard($('tpDemoRight'), {
      uid: 'cfg-tp-r',
      kind: 'trackpad',
      side: 'right',
      layer: state.previewLayer,
      mode: rEff,
      cpi: tpRightCpi.cpi,
      cpiOverride: tpRightCpi.isOverride,
      scrollInvertV: Boolean(c.rightScrollInvertV),
      scrollInvertH: Boolean(c.rightScrollInvertH),
      scrollHorizontal: Boolean(c.rightScrollHorizontalEnable),
      scrollAxisLock: Boolean(c.rightScrollAxisLock),
      rotation: Number(c.rightRotation ?? 180),
      invertX: Boolean(c.rightInvertX),
      invertY: Boolean(c.rightInvertY),
      cadOrbitChord: tpCadProf.orbit,
      cadPanChord: tpCadProf.pan,
      cadInvertOrbitX: Boolean(c.cadInvertOrbitX),
      cadInvertOrbitY: Boolean(c.cadInvertOrbitY),
      cadInvertPan: Boolean(c.cadInvertPan),
      autoMouseEnabled: Boolean(c.autoMouseEnabled),
      autoMouseLayer: Number(c.autoMouseLayer ?? 4),
      tapEnable: c.trackpadTapEnable !== false,
      secondaryTapEnable: false,
      circularScroll: c.trackpadCircularScroll !== false,
      cursorGlide: Boolean(c.trackpadCursorGlide),
    });
    if ($('tpAmToggleComboEnabled')) $('tpAmToggleComboEnabled').checked = Boolean(c.amToggleComboEnabled);
    if ($('tpAmToggleKey1Row')) $('tpAmToggleKey1Row').value = c.amToggleKey1Row ?? 4;
    if ($('tpAmToggleKey1Col')) $('tpAmToggleKey1Col').value = c.amToggleKey1Col ?? 6;
    if ($('tpAmToggleKey2Row')) $('tpAmToggleKey2Row').value = c.amToggleKey2Row ?? 4;
    if ($('tpAmToggleKey2Col')) $('tpAmToggleKey2Col').value = c.amToggleKey2Col ?? 4;
    if ($('tpAmToggleComboFields')) {
      $('tpAmToggleComboFields').style.opacity = c.amToggleComboEnabled ? '1' : '0.45';
    }
  }

  function scheduleLayerRgbSync() {
    renderLayerRgbCard();
    if (!hid.connected || !state.hasLayerRgb || !$('chkLiveSync').checked) return;
    clearTimeout(state.lrgbSyncTimer);
    state.lrgbSyncTimer = setTimeout(async () => {
      try {
        await hid.setLayerRgb(state.layerRgb, false);
      } catch (err) {
        showToast(`Live Layer RGB sync failed: ${err.message}`, 'error');
      }
    }, 80);
  }

  function renderLayerRgbCard() {
    const lrgb = state.layerRgb || createDefaultLayerRgb();
    if ($('lrgbEnabled')) $('lrgbEnabled').checked = Boolean(lrgb.enabled);
    if ($('lrgbModeSelect')) $('lrgbModeSelect').value = lrgb.tintOnly ? 'tint' : 'solid';
    if ($('lrgbUseGlobalVal')) $('lrgbUseGlobalVal').checked = lrgb.useGlobalBrightness !== false;

    const grid = $('lrgbLayerGrid');
    if (!grid) return;
    grid.classList.toggle('disabled', !lrgb.enabled);
    grid.innerHTML = '';
    const count = Math.max(6, Math.min(8, state.layerCount || 6));

    for (let i = 0; i < count; i++) {
      const k = String(i);
      lrgb.layers[k] = lrgb.layers[k] || { ...ERGOKEEB_LRGB_PALETTE[i] };
      const entry = lrgb.layers[k];
      const hex = hsv255ToHex(entry.h, entry.s, lrgb.useGlobalBrightness !== false ? 210 : entry.v);
      const label = LAYER_NAMES[i] ? `L${i} · ${LAYER_NAMES[i]}` : `Layer ${i}`;

      const row = document.createElement('div');
      row.className = `layer-rgb-row ${entry.enabled ? 'active' : ''}`;
      row.innerHTML = `
        <label class="toggle-chip" style="min-width:130px;font-weight:600;">
          <input type="checkbox" ${entry.enabled ? 'checked' : ''} />
          <span>${label}</span>
        </label>
        <div class="lrgb-swatch" style="background:${hex};box-shadow:0 0 12px ${entry.enabled ? hex : 'transparent'};"></div>
        <input type="color" class="lrgb-color-input" value="${hex}" title="Pick RGB color for ${label}" />
        <span class="mono lrgb-hsv">H:${entry.h} S:${entry.s} V:${entry.v}</span>
        <div class="lrgb-val-wrap ${lrgb.useGlobalBrightness !== false ? 'hidden' : ''}">
          <input type="range" min="10" max="255" step="5" value="${entry.v}" title="Layer Brightness" />
        </div>
        <span class="pill ${entry.enabled ? 'pill-cyan' : 'pill-amber'}">${entry.enabled ? 'CUSTOM' : 'KEEP EFFECT'}</span>
      `;
      row.querySelector('input[type="checkbox"]').addEventListener('change', (e) => {
        entry.enabled = e.target.checked;
        scheduleLayerRgbSync();
      });
      row.querySelector('input[type="color"]').addEventListener('input', (e) => {
        const hsv = hexToHsv255(e.target.value);
        entry.h = hsv.h;
        entry.s = hsv.s;
        if (lrgb.useGlobalBrightness === false) entry.v = hsv.v;
        entry.enabled = true;
        scheduleLayerRgbSync();
      });
      row.querySelector('input[type="range"]')?.addEventListener('input', (e) => {
        entry.v = Number(e.target.value);
        scheduleLayerRgbSync();
      });
      grid.appendChild(row);
    }
  }

  function scheduleLiveSync() {
    if (!hid.connected || !state.hasTrackballHid || !$('chkLiveSync').checked) return;
    clearTimeout(state.syncTimer);
    state.syncTimer = setTimeout(async () => {
      try {
        await hid.writeFullConfig(activePointingConfig(), false);
      } catch (err) {
        showToast(`Live trackball sync failed: ${err.message}`, 'error');
      }
    }, 90);
  }

  function onConfigChanged() {
    state.dirtyEeprom = true;
    render();
    scheduleLiveSync();
    window.ErgoKeebVialUI?.renderKeymapTab();
  }

  async function connectKeyboard() {
    try {
      const { deviceName, vendorId, productId, hasTrackballHid, info } = await hid.connect();
      state.deviceName = deviceName;
      state.hasTrackballHid = Boolean(hasTrackballHid);

      if (hasTrackballHid && info) {
        state.layerCount = info.layerCount || 6;
        state.previewLayer = info.activeLayer || 0;
        state.hasLeftTrackball = info.hasLeftTrackball !== false;
        state.hasRightTrackball = info.hasRightTrackball !== false;
        state.hasTrackpad = Boolean(info.hasTrackpad);
        state.hasLayerRgb = Boolean(info.hasLayerRgb);
        state.hasLiveOled = Boolean(info.hasLiveOled);

        const targetKey = state.hasTrackpad ? 'trackpadConfig' : 'config';
        const hasUrlCfg = new URLSearchParams(window.location.search).has('cfg');
        if (hasUrlCfg && confirm(`Connected to ${deviceName}!\n\nApply the shared trackball link configuration to your keyboard now? (Cancel to load the keyboard's existing settings instead.)`)) {
          await hid.writeFullConfig(state[targetKey], false);
          state.dirtyEeprom = true;
          showToast('Shared trackball config applied live! Click Save to Keyboard to keep permanently.', 'success');
        } else {
          const full = await hid.readFullConfig();
          state[targetKey] = { ...DEFAULT_CONFIG, ...full.config };
          state.dirtyEeprom = false;
        }
        if (state.hasLayerRgb) {
          try {
            state.layerRgb = await hid.getLayerRgb();
          } catch {
            state.hasLayerRgb = false;
          }
        }
        if (state.hasTrackpad && state.activeTab === 'trackball') {
          switchTab('trackpad');
        }
      }

      render();

      // Load full Vial state (Keymap, Combos, Tap Dance, Macros, Key Overrides, RGB, QMK Settings)
      if (window.ErgoKeebVialUI) {
        await window.ErgoKeebVialUI.onConnect({ deviceName, hasTrackballHid, info });
      }
      window.ErgoKeebAnalytics?.trackConnect({
        deviceName,
        vendorId,
        productId,
        hasTrackballHid: state.hasTrackballHid,
        hasTrackpad: state.hasTrackpad,
        hasLeft: state.hasLeftTrackball,
        hasRight: state.hasRightTrackball,
        hasLayerRgb: state.hasLayerRgb,
        hasLiveOled: state.hasLiveOled,
      });
      renderFirmwareTab();
    } catch (err) {
      showToast(err.message, 'error');
    }
  }

  function loadShareLinkFromUrl() {
    const raw = new URLSearchParams(window.location.search).get('cfg');
    if (!raw) return false;
    try {
      const json = atob(raw.replace(/-/g, '+').replace(/_/g, '/'));
      const parsed = JSON.parse(json);
      state.config = {
        ...DEFAULT_CONFIG,
        ...parsed,
        leftLayerModes: parsed.leftLayerModes || {},
        rightLayerModes: parsed.rightLayerModes || {},
      };
      showToast('Loaded shared ErgoKeeb trackball preset from URL!', 'info');
      return true;
    } catch {
      return false;
    }
  }

  function bindControls() {
    // Main navigation tabs
    document.querySelectorAll('#mainTabBar .main-tab').forEach((btn) => {
      btn.addEventListener('click', () => switchTab(btn.dataset.tab));
    });

    const bind = (id, fn) => {
      const el = $(id);
      if (!el) return;
      const h = () => { fn(el); onConfigChanged(); };
      el.addEventListener('input', h);
      el.addEventListener('change', h);
    };

    $('leftDefaultModeSelector').querySelectorAll('.mode-btn').forEach((btn) => {
      btn.addEventListener('click', () => { state.config.leftDefaultMode = btn.dataset.mode; onConfigChanged(); });
    });
    $('rightDefaultModeSelector').querySelectorAll('.mode-btn').forEach((btn) => {
      btn.addEventListener('click', () => { state.config.rightDefaultMode = btn.dataset.mode; onConfigChanged(); });
    });
    $('btnResetLeftLayers').addEventListener('click', () => {
      state.config.leftLayerModes = {};
      state.config.leftLayerOverridesEnable = false;
      onConfigChanged();
    });
    $('btnResetRightLayers').addEventListener('click', () => {
      state.config.rightLayerModes = {};
      state.config.rightLayerOverridesEnable = false;
      onConfigChanged();
    });

    bind('tbLeftLayerOverridesEnable', (el) => (state.config.leftLayerOverridesEnable = el.checked));
    bind('tbLeftLayerCpiEnable', (el) => (state.config.leftLayerCpiEnable = el.checked));
    bind('tpLeftLayerCpiEnable', (el) => (state.trackpadConfig.leftLayerCpiEnable = el.checked));
    bind('tbRightLayerCpiEnable', (el) => (state.config.rightLayerCpiEnable = el.checked));
    bind('tpRightLayerCpiEnable', (el) => (state.trackpadConfig.rightLayerCpiEnable = el.checked));
    const resetLeftCpis = () => { state.config.leftLayerCpis = {}; state.config.leftLayerCpiEnable = false; onConfigChanged(); };
    const resetRightCpis = () => { state.config.rightLayerCpis = {}; state.config.rightLayerCpiEnable = false; onConfigChanged(); };
    const resetTpLeftCpis = () => { state.trackpadConfig.leftLayerCpis = {}; state.trackpadConfig.leftLayerCpiEnable = false; onConfigChanged(); };
    const resetTpRightCpis = () => { state.trackpadConfig.rightLayerCpis = {}; state.trackpadConfig.rightLayerCpiEnable = false; onConfigChanged(); };
    $('btnResetLeftLayerCpis')?.addEventListener('click', resetLeftCpis);
    $('btnTpResetLeftLayerCpis')?.addEventListener('click', resetTpLeftCpis);
    $('btnResetRightLayerCpis')?.addEventListener('click', resetRightCpis);
    $('btnTpResetRightLayerCpis')?.addEventListener('click', resetTpRightCpis);
    bind('tbLeftCpi', (el) => (state.config.leftCpi = Number(el.value)));
    bind('tbScrollDivisorV', (el) => (state.config.scrollDivisorV = Number(el.value)));
    bind('tbScrollDivisorH', (el) => (state.config.scrollDivisorH = Number(el.value)));
    bind('tbScrollInvertV', (el) => (state.config.scrollInvertV = el.checked));
    bind('tbScrollInvertH', (el) => (state.config.scrollInvertH = el.checked));
    bind('tbScrollHorizontalEnable', (el) => (state.config.scrollHorizontalEnable = el.checked));
    bind('tbScrollAxisLock', (el) => (state.config.scrollAxisLock = el.checked));
    bind('tbLeftRotation', (el) => (state.config.leftRotation = Number(el.value) || 0));
    bind('tbLeftInvertX', (el) => (state.config.leftInvertX = el.checked));
    bind('tbLeftInvertY', (el) => (state.config.leftInvertY = el.checked));

    bind('tbRightLayerOverridesEnable', (el) => (state.config.rightLayerOverridesEnable = el.checked));
    bind('tbRightCpi', (el) => (state.config.rightCpi = Number(el.value)));
    bind('tbSnipeCpi', (el) => (state.config.snipeCpi = Number(el.value)));
    bind('tbCpiStep', (el) => (state.config.cpiStep = Number(el.value)));
    bind('tbRightScrollDivisorV', (el) => (state.config.rightScrollDivisorV = Number(el.value)));
    bind('tbRightScrollDivisorH', (el) => (state.config.rightScrollDivisorH = Number(el.value)));
    bind('tbRightScrollInvertV', (el) => (state.config.rightScrollInvertV = el.checked));
    bind('tbRightScrollInvertH', (el) => (state.config.rightScrollInvertH = el.checked));
    bind('tbRightScrollHorizontalEnable', (el) => (state.config.rightScrollHorizontalEnable = el.checked));
    bind('tbRightScrollAxisLock', (el) => (state.config.rightScrollAxisLock = el.checked));
    bind('tbRightRotation', (el) => (state.config.rightRotation = Number(el.value) || 0));
    bind('tbRightInvertX', (el) => (state.config.rightInvertX = el.checked));
    bind('tbRightInvertY', (el) => (state.config.rightInvertY = el.checked));

    bind('amEnabled', (el) => (state.config.autoMouseEnabled = el.checked));
    bind('amLayer', (el) => (state.config.autoMouseLayer = Number(el.value)));
    bind('amTimeout', (el) => (state.config.autoMouseTimeoutMs = Number(el.value)));
    bind('amThreshold', (el) => (state.config.autoMouseThreshold = Number(el.value)));
    bind('amScrollTriggers', (el) => (state.config.scrollTriggersAutoMouse = el.checked));
    bind('amToggleComboEnabled', (el) => (state.config.amToggleComboEnabled = el.checked));
    bind('amToggleKey1Row', (el) => (state.config.amToggleKey1Row = Math.max(0, Math.min(15, Number(el.value) || 0))));
    bind('amToggleKey1Col', (el) => (state.config.amToggleKey1Col = Math.max(0, Math.min(15, Number(el.value) || 0))));
    bind('amToggleKey2Row', (el) => (state.config.amToggleKey2Row = Math.max(0, Math.min(15, Number(el.value) || 0))));
    bind('amToggleKey2Col', (el) => (state.config.amToggleKey2Col = Math.max(0, Math.min(15, Number(el.value) || 0))));
    bind('tpTapEnable', (el) => (state.config.trackpadTapEnable = el.checked));
    bind('tpCircularScroll', (el) => (state.config.trackpadCircularScroll = el.checked));
    bind('tpCursorGlide', (el) => (state.config.trackpadCursorGlide = el.checked));
    bind('cadProfileSelect', (el) => {
      state.config.cadProfile = Number(el.value) || 0;
      window.ErgoKeebAnalytics?.trackFeature('cad_profile', { profile: CAD_PROFILES[state.config.cadProfile]?.name || String(state.config.cadProfile) });
    });
    bind('cadReleaseMs', (el) => (state.config.cadReleaseMs = Number(el.value) || 140));
    bind('cadInvertOrbitX', (el) => (state.config.cadInvertOrbitX = el.checked));
    bind('cadInvertOrbitY', (el) => (state.config.cadInvertOrbitY = el.checked));
    bind('cadInvertPan', (el) => (state.config.cadInvertPan = el.checked));

    // Separate Trackpad Tab bindings (independent state.trackpadConfig)
    $('btnSwitchToTrackpadTab')?.addEventListener('click', () => switchTab('trackpad'));
    $('tpLeftDefaultModeSelector')?.querySelectorAll('.mode-btn').forEach((btn) => {
      btn.addEventListener('click', () => { state.trackpadConfig.leftDefaultMode = btn.dataset.mode; onConfigChanged(); });
    });
    $('tpRightDefaultModeSelector')?.querySelectorAll('.mode-btn').forEach((btn) => {
      btn.addEventListener('click', () => { state.trackpadConfig.rightDefaultMode = btn.dataset.mode; onConfigChanged(); });
    });
    $('btnTpResetLeftLayers')?.addEventListener('click', () => {
      state.trackpadConfig.leftLayerModes = {}; state.trackpadConfig.leftLayerOverridesEnable = false; onConfigChanged();
    });
    $('btnTpResetRightLayers')?.addEventListener('click', () => {
      state.trackpadConfig.rightLayerModes = {}; state.trackpadConfig.rightLayerOverridesEnable = false; onConfigChanged();
    });
    bind('tpLeftLayerOverridesEnable', (el) => (state.trackpadConfig.leftLayerOverridesEnable = el.checked));
    bind('tpLeftCpi', (el) => (state.trackpadConfig.leftCpi = Number(el.value)));
    bind('tpScrollDivisorV', (el) => (state.trackpadConfig.scrollDivisorV = Number(el.value)));
    bind('tpScrollDivisorH', (el) => (state.trackpadConfig.scrollDivisorH = Number(el.value)));
    bind('tpScrollInvertV', (el) => (state.trackpadConfig.scrollInvertV = el.checked));
    bind('tpScrollInvertH', (el) => (state.trackpadConfig.scrollInvertH = el.checked));
    bind('tpScrollHorizontalEnable', (el) => (state.trackpadConfig.scrollHorizontalEnable = el.checked));
    bind('tpScrollAxisLock', (el) => (state.trackpadConfig.scrollAxisLock = el.checked));
    bind('tpLeftRotation', (el) => (state.trackpadConfig.leftRotation = Number(el.value) || 0));
    bind('tpLeftInvertX', (el) => (state.trackpadConfig.leftInvertX = el.checked));
    bind('tpLeftInvertY', (el) => (state.trackpadConfig.leftInvertY = el.checked));
    bind('tpRightLayerOverridesEnable', (el) => (state.trackpadConfig.rightLayerOverridesEnable = el.checked));
    bind('tpRightCpi', (el) => (state.trackpadConfig.rightCpi = Number(el.value)));
    bind('tpRightScrollDivisorV', (el) => (state.trackpadConfig.rightScrollDivisorV = Number(el.value)));
    bind('tpRightScrollDivisorH', (el) => (state.trackpadConfig.rightScrollDivisorH = Number(el.value)));
    bind('tpRightScrollInvertV', (el) => (state.trackpadConfig.rightScrollInvertV = el.checked));
    bind('tpRightScrollInvertH', (el) => (state.trackpadConfig.rightScrollInvertH = el.checked));
    bind('tpRightScrollHorizontalEnable', (el) => (state.trackpadConfig.rightScrollHorizontalEnable = el.checked));
    bind('tpRightScrollAxisLock', (el) => (state.trackpadConfig.rightScrollAxisLock = el.checked));
    bind('tpRightRotation', (el) => (state.trackpadConfig.rightRotation = Number(el.value) || 0));
    bind('tpRightInvertX', (el) => (state.trackpadConfig.rightInvertX = el.checked));
    bind('tpRightInvertY', (el) => (state.trackpadConfig.rightInvertY = el.checked));
    bind('tpCadProfileSelect', (el) => {
      state.trackpadConfig.cadProfile = Number(el.value) || 0;
      window.ErgoKeebAnalytics?.trackFeature('cad_profile', { profile: CAD_PROFILES[state.trackpadConfig.cadProfile]?.name || String(state.trackpadConfig.cadProfile) });
    });
    bind('tpCadReleaseMs', (el) => (state.trackpadConfig.cadReleaseMs = Number(el.value) || 140));
    bind('tpCadInvertOrbitX', (el) => (state.trackpadConfig.cadInvertOrbitX = el.checked));
    bind('tpCadInvertOrbitY', (el) => (state.trackpadConfig.cadInvertOrbitY = el.checked));
    bind('tpCadInvertPan', (el) => (state.trackpadConfig.cadInvertPan = el.checked));
    bind('tpAmEnabled', (el) => (state.trackpadConfig.autoMouseEnabled = el.checked));
    bind('tpAmLayer', (el) => (state.trackpadConfig.autoMouseLayer = Number(el.value)));
    bind('tpAmTimeout', (el) => (state.trackpadConfig.autoMouseTimeoutMs = Number(el.value)));
    bind('tpAmThreshold', (el) => (state.trackpadConfig.autoMouseThreshold = Number(el.value)));
    bind('tpAmScrollTriggers', (el) => (state.trackpadConfig.scrollTriggersAutoMouse = el.checked));
    bind('tpSnipeCpi', (el) => (state.trackpadConfig.snipeCpi = Number(el.value)));
    bind('tpCpiStep', (el) => (state.trackpadConfig.cpiStep = Number(el.value)));
    bind('tpAmToggleComboEnabled', (el) => (state.trackpadConfig.amToggleComboEnabled = el.checked));
    bind('tpAmToggleKey1Row', (el) => (state.trackpadConfig.amToggleKey1Row = Math.max(0, Math.min(15, Number(el.value) || 0))));
    bind('tpAmToggleKey1Col', (el) => (state.trackpadConfig.amToggleKey1Col = Math.max(0, Math.min(15, Number(el.value) || 0))));
    bind('tpAmToggleKey2Row', (el) => (state.trackpadConfig.amToggleKey2Row = Math.max(0, Math.min(15, Number(el.value) || 0))));
    bind('tpAmToggleKey2Col', (el) => (state.trackpadConfig.amToggleKey2Col = Math.max(0, Math.min(15, Number(el.value) || 0))));
    $('btnTpCopyShareLink')?.addEventListener('click', () => $('btnCopyShareLink')?.click());
    $('btnTpExportJson')?.addEventListener('click', () => $('btnExportJson')?.click());
    $('btnTpImportJson')?.addEventListener('click', () => $('btnImportJson')?.click());
    $('btnTpSaveEeprom')?.addEventListener('click', () => $('btnSaveEeprom')?.click());
    $('btnTpResetDefaults')?.addEventListener('click', () => $('btnResetDefaults')?.click());

    // Per-Layer RGB bindings
    $('lrgbEnabled')?.addEventListener('change', (e) => { state.layerRgb.enabled = e.target.checked; scheduleLayerRgbSync(); });
    $('lrgbModeSelect')?.addEventListener('change', (e) => { state.layerRgb.tintOnly = e.target.value === 'tint'; scheduleLayerRgbSync(); });
    $('lrgbUseGlobalVal')?.addEventListener('change', (e) => { state.layerRgb.useGlobalBrightness = e.target.checked; scheduleLayerRgbSync(); });
    $('btnLrgbPreset')?.addEventListener('click', () => {
      state.layerRgb = createDefaultLayerRgb();
      state.layerRgb.enabled = true;
      scheduleLayerRgbSync();
      showToast('Applied ErgoKeeb layer RGB palette.', 'info');
    });
    $('btnLrgbSave')?.addEventListener('click', async () => {
      if (!hid.connected || !state.hasLayerRgb) return;
      try {
        await hid.setLayerRgb(state.layerRgb, true);
        showToast('Per-layer RGB settings saved permanently to EEPROM!', 'success');
        window.ErgoKeebAnalytics?.trackFeature('save_layer_rgb');
      } catch (err) {
        showToast(`Save Layer RGB failed: ${err.message}`, 'error');
      }
    });

    $('btnFwRefresh')?.addEventListener('click', () => loadFirmwareCatalog(true));
    $('btnFwToggleCollapseAll')?.addEventListener('click', () => {
      const cards = Array.from(document.querySelectorAll('#fwReleasesGrid .fw-card'));
      if (!cards.length) return;
      const anyExpanded = cards.some((c) => !c.classList.contains('collapsed'));
      const saved = loadFwCollapsedMap();
      cards.forEach((card) => {
        card.classList.toggle('collapsed', anyExpanded);
        const btn = card.querySelector('.fw-card-toggle');
        if (btn) btn.setAttribute('aria-expanded', String(!anyExpanded));
        const key = card.dataset.releaseId;
        if (key) {
          if (anyExpanded) saved[key] = true;
          else delete saved[key];
        }
      });
      saveFwCollapsedMap(saved);
      syncFwCollapseAllBtn();
    });
    $('fwSearchInput')?.addEventListener('input', (e) => {
      state.fwSearch = String(e.target.value || '').trim().toLowerCase();
      renderFirmwareTab();
    });
    $('fwFilterGroup')?.querySelectorAll('.seg-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.fwFilter = btn.dataset.filter || 'all';
        $('fwFilterGroup').querySelectorAll('.seg-btn').forEach((b) => b.classList.toggle('active', b === btn));
        renderFirmwareTab();
      });
    });

    // Presets
    document.querySelectorAll('.preset-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const p = PRESETS[btn.dataset.preset];
        if (!p) return;
        state.config = structuredClone(p);
        onConfigChanged();
        showToast(`Applied "${btn.textContent}" preset.`, 'info');
        window.ErgoKeebAnalytics?.trackFeature('apply_preset', { preset: btn.dataset.preset });
      });
    });

    $('btnUserManual')?.addEventListener('click', () => {
      window.ErgoKeebAnalytics?.trackDownload('manual_view', 'Configurator User Manual', { format: 'html' });
    });
    $('fwReleasesGrid')?.addEventListener('click', (e) => {
      const dl = e.target.closest('a.fw-download-btn');
      if (dl) {
        window.ErgoKeebAnalytics?.trackDownload('fw_download', dl.dataset.boardName || dl.dataset.filename || 'unknown', {
          releaseId: dl.dataset.releaseId || '',
          filename: dl.dataset.filename || '',
          version: dl.dataset.version || '',
          role: dl.dataset.role || 'single',
          isHistory: dl.dataset.history === '1',
        });
        return;
      }
      const man = e.target.closest('a.fw-manual-btn');
      if (man) {
        const kind = man.dataset.manualAction === 'download' ? 'manual_download' : 'manual_view';
        window.ErgoKeebAnalytics?.trackDownload(kind, man.dataset.boardName || 'Setup Manual', {
          releaseId: man.dataset.releaseId || '',
          format: man.dataset.format || 'html',
        });
      }
    });

    // Connection & EEPROM actions
    $('btnConnect').addEventListener('click', () => connectKeyboard());
    $('btnDisconnect').addEventListener('click', async () => {
      await hid.disconnect();
      showToast('Disconnected keyboard.', 'info');
    });
    hid.onDisconnectCallback = () => {
      const prevName = state.deviceName;
      state.hasTrackballHid = false;
      state.hasLeftTrackball = true;
      state.hasRightTrackball = true;
      state.hasTrackpad = false;
      state.hasLayerRgb = false;
      state.hasLiveOled = false;
      state.layerRgb = createDefaultLayerRgb();
      state.dirtyEeprom = false;
      updateConnectionUi();
      window.ErgoKeebAnalytics?.trackDisconnect(prevName);
      if (window.ErgoKeebVialUI) window.ErgoKeebVialUI.onDisconnect();
    };

    $('btnSaveEeprom').addEventListener('click', async () => {
      if (!hid.connected || !state.hasTrackballHid) return;
      try {
        await hid.writeFullConfig(activePointingConfig(), true);
        state.dirtyEeprom = false;
        updateConnectionUi();
        showToast('Saved pointing settings permanently to keyboard EEPROM!', 'success');
        window.ErgoKeebAnalytics?.trackFeature('save_eeprom');
      } catch (err) {
        showToast(`EEPROM save failed: ${err.message}`, 'error');
      }
    });

    $('btnResetDefaults').addEventListener('click', async () => {
      if (!hid.connected || !state.hasTrackballHid) return;
      if (!confirm('Reset all trackball/trackpad & auto-mouse settings on your keyboard back to factory defaults?')) return;
      try {
        const full = await hid.resetDefaults();
        const targetKey = state.hasTrackpad ? 'trackpadConfig' : 'config';
        state[targetKey] = { ...DEFAULT_CONFIG, ...full.config };
        state.dirtyEeprom = false;
        render();
        showToast('Settings reset to factory defaults!', 'success');
        window.ErgoKeebAnalytics?.trackFeature('reset_defaults');
      } catch (err) {
        showToast(err.message, 'error');
      }
    });

    // Share link & JSON Import/Export
    $('btnCopyShareLink').addEventListener('click', async () => {
      const cfg = activePointingConfig();
      const b64 = btoa(JSON.stringify(cfg)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
      const url = `${window.location.origin}${window.location.pathname}?cfg=${b64}`;
      try {
        await navigator.clipboard.writeText(url);
        showToast('Shareable config link copied to clipboard!', 'success');
      } catch {
        prompt('Copy your shareable ErgoKeeb configuration link:', url);
      }
      window.ErgoKeebAnalytics?.trackFeature('copy_share_link');
    });

    $('btnExportJson').addEventListener('click', () => {
      const kind = activePointingKind();
      const blob = new Blob([JSON.stringify(activePointingConfig(kind), null, 2)], { type: 'application/json' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = kind === 'trackpad' ? 'ergokeeb-trackpad-config.json' : 'ergokeeb-trackball-config.json';
      a.click();
      URL.revokeObjectURL(a.href);
      window.ErgoKeebAnalytics?.trackFeature('export_config');
    });

    $('btnImportJson').addEventListener('click', () => $('importFileInput').click());
    $('importFileInput').addEventListener('change', async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      try {
        const parsed = JSON.parse(await file.text());
        const targetKey = activePointingKind() === 'trackpad' ? 'trackpadConfig' : 'config';
        state[targetKey] = {
          ...DEFAULT_CONFIG,
          ...parsed,
          leftLayerModes: parsed.leftLayerModes || {},
          rightLayerModes: parsed.rightLayerModes || {},
        };
        onConfigChanged();
        showToast('Imported configuration JSON!', 'success');
        window.ErgoKeebAnalytics?.trackFeature('import_config');
      } catch {
        showToast('Invalid JSON config file.', 'error');
      }
      e.target.value = '';
    });
  }

  function initTestPad() {
    const zone = $('hwTestZone');
    const canvas = $('hwTestCanvas');
    const ctx = canvas.getContext('2d');

    const draw = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.strokeStyle = 'rgba(255,255,255,0.05)';
      ctx.lineWidth = 1;
      for (let x = 0; x < canvas.width; x += 32) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, canvas.height); ctx.stroke(); }
      for (let y = 0; y < canvas.height; y += 32) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(canvas.width, y); ctx.stroke(); }
      if (state.trail.length > 1) {
        ctx.beginPath();
        state.trail.forEach((pt, idx) => (idx === 0 ? ctx.moveTo(pt.x, pt.y) : ctx.lineTo(pt.x, pt.y)));
        ctx.strokeStyle = '#10b981';
        ctx.lineWidth = 2.5;
        ctx.stroke();
        const last = state.trail[state.trail.length - 1];
        ctx.fillStyle = '#22d3ee';
        ctx.beginPath();
        ctx.arc(last.x, last.y, 5, 0, Math.PI * 2);
        ctx.fill();
      }
    };

    zone.addEventListener('wheel', (e) => {
      e.preventDefault();
      const vDir = e.deltaY > 0 ? 'DOWN ↓' : e.deltaY < 0 ? 'UP ↑' : 'idle';
      const hDir = e.deltaX > 0 ? 'RIGHT →' : e.deltaX < 0 ? 'LEFT ←' : 'idle';
      if (e.deltaY !== 0) state.testV += e.deltaY > 0 ? -1 : 1;
      if (e.deltaX !== 0) state.testH += e.deltaX > 0 ? 1 : -1;
      $('testScrollV').textContent = `${state.testV} (${vDir})`;
      $('testScrollH').textContent = `${state.testH} (${hDir})`;
    }, { passive: false });

    zone.addEventListener('mousemove', (e) => {
      const rect = zone.getBoundingClientRect();
      const x = ((e.clientX - rect.left) / rect.width) * canvas.width;
      const y = ((e.clientY - rect.top) / rect.height) * canvas.height;
      state.trail.push({ x, y });
      if (state.trail.length > 70) state.trail.shift();
      $('testCursorDelta').textContent = `dx:${e.movementX} dy:${e.movementY}`;
      draw();
    });

    zone.addEventListener('contextmenu', (e) => e.preventDefault());
    zone.addEventListener('mousedown', (e) => {
      e.preventDefault();
      const el = document.querySelector(`.mbtn[data-btn="${e.button}"]`);
      if (el) el.classList.add('down', 'verified');
    });
    window.addEventListener('mouseup', (e) => {
      const el = document.querySelector(`.mbtn[data-btn="${e.button}"]`);
      if (el) el.classList.remove('down');
    });

    $('btnResetTestPad').addEventListener('click', () => {
      state.testV = 0;
      state.testH = 0;
      state.trail = [];
      $('testScrollV').textContent = '0 (idle)';
      $('testScrollH').textContent = '0 (idle)';
      $('testCursorDelta').textContent = 'dx:0 dy:0';
      document.querySelectorAll('.mbtn').forEach((el) => el.classList.remove('verified', 'down'));
      draw();
    });
    draw();
  }

  function escapeHtml(str) {
    return String(str ?? '').replace(/[&<>"']/g, (c) => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
    })[c]);
  }

  function classifyFirmwarePointing(pointingType) {
    const t = String(pointingType || '').toLowerCase();
    if (t.includes('trackpad')) return 'trackpad';
    if (t.includes('trackball')) return 'trackball';
    return 'standard';
  }

  function pointingBadgeMeta(pointingType) {
    const t = String(pointingType || '').toLowerCase();
    if (t === 'dual_trackball') return { label: 'DUAL TRACKBALL', pill: 'pill-cyan' };
    if (t === 'trackball' || t === 'single_trackball') return { label: 'RIGHT TRACKBALL', pill: 'pill-cyan' };
    if (t === 'dual_trackpad') return { label: 'DUAL TRACKPAD', pill: 'pill-violet' };
    if (t === 'trackpad' || t === 'single_trackpad') return { label: 'TRACKPAD', pill: 'pill-violet' };
    return { label: 'STANDARD', pill: 'pill-emerald' };
  }

  function isReleaseMatchingConnected(rel) {
    if (!hid.connected || !state.deviceName) return false;
    const dn = state.deviceName.toLowerCase();
    const rn = String(rel.displayName || '').toLowerCase();
    const rk = String(rel.keyboard || '').toLowerCase();
    return (rn && (dn.includes(rn) || rn.includes(dn))) || (rk && dn.includes(rk.split('/').pop()));
  }

  async function loadFirmwareCatalog(manual = false) {
    const metaEl = $('fwCatalogMeta');
    if (metaEl) metaEl.textContent = 'Loading latest firmware…';
    try {
      const resp = await fetch(`./firmware/manifest.json?t=${Date.now()}`, { cache: 'no-store' });
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      state.firmwareManifest = await resp.json();
      renderFirmwareTab();
      if (manual) showToast('Firmware catalog refreshed.', 'info');
    } catch {
      state.firmwareManifest = { schemaVersion: 1, updatedAt: null, releases: [] };
      renderFirmwareTab();
      if (manual) showToast('Could not load firmware manifest yet.', 'error');
    }
  }

  const FW_COLLAPSE_KEY = 'ergokeeb_fw_collapsed_boards';

  function loadFwCollapsedMap() {
    try { return JSON.parse(localStorage.getItem(FW_COLLAPSE_KEY) || '{}') || {}; } catch { return {}; }
  }

  function saveFwCollapsedMap(map) {
    try { localStorage.setItem(FW_COLLAPSE_KEY, JSON.stringify(map)); } catch {}
  }

  function syncFwCollapseAllBtn() {
    const btn = $('btnFwToggleCollapseAll');
    if (!btn) return;
    const cards = Array.from(document.querySelectorAll('#fwReleasesGrid .fw-card'));
    const anyExpanded = cards.some((c) => !c.classList.contains('collapsed'));
    btn.textContent = anyExpanded ? 'Collapse All' : 'Expand All';
  }

  function renderFwDownloadButton(file, isHistory = false, meta = {}) {
    const kbSize = ((Number(file.sizeBytes) || 0) / 1024).toFixed(1);
    const roleText = file.role === 'left'
      ? 'Download Left Half (EE_HANDS)'
      : file.role === 'right'
        ? 'Download Right Half (EE_HANDS)'
        : isHistory
          ? 'Download Archived (.uf2)'
          : 'Download Latest Firmware (.uf2)';
    const href = file.url || `./firmware/${encodeURIComponent(file.filename)}`;
    const boardName = meta.boardName || '';
    const releaseId = meta.releaseId || '';
    const version = meta.version || '';
    return `
      <a class="fw-download-btn" href="${escapeHtml(href)}" download="${escapeHtml(file.filename)}" data-release-id="${escapeHtml(releaseId)}" data-board-name="${escapeHtml(boardName)}" data-filename="${escapeHtml(file.filename)}" data-version="${escapeHtml(version)}" data-role="${escapeHtml(file.role || 'single')}" data-history="${isHistory ? '1' : '0'}">
        <div class="fw-dl-main">
          <span class="fw-dl-label">⬇ ${escapeHtml(roleText)}</span>
          <span class="fw-dl-sub">${escapeHtml(file.filename)} · ${kbSize} KB${file.sha256Short ? ` · sha256:${escapeHtml(file.sha256Short)}` : ''}</span>
        </div>
        <span class="pill ${isHistory ? 'pill-violet' : 'pill-cyan'}">UF2</span>
      </a>
    `;
  }

  function renderFirmwareTab() {
    const grid = $('fwReleasesGrid');
    const metaEl = $('fwCatalogMeta');
    if (!grid) return;

    const allReleases = Array.isArray(state.firmwareManifest?.releases) ? state.firmwareManifest.releases : [];
    const updatedAt = state.firmwareManifest?.updatedAt;
    if (metaEl) {
      metaEl.textContent = allReleases.length
        ? `${allReleases.length} keyboard${allReleases.length === 1 ? '' : 's'} · Updated ${updatedAt ? new Date(updatedAt).toLocaleDateString() : 'recently'}`
        : 'No published firmware releases yet';
    }

    const q = state.fwSearch || '';
    const f = state.fwFilter || 'all';

    let filtered = allReleases.filter((rel) => {
      if (f !== 'all' && classifyFirmwarePointing(rel.pointingType) !== f) return false;
      if (!q) return true;
      const hay = [
        rel.displayName,
        rel.keyboard,
        rel.keymap,
        rel.version,
        rel.notes,
        ...(rel.files || []).map((x) => x.filename),
        ...(rel.history || []).flatMap((h) => [h.version, h.notes, ...(h.files || []).map((x) => x.filename)]),
      ].join(' ').toLowerCase();
      return hay.includes(q);
    });

    filtered.sort((a, b) => {
      const am = isReleaseMatchingConnected(a) ? 1 : 0;
      const bm = isReleaseMatchingConnected(b) ? 1 : 0;
      if (am !== bm) return bm - am;
      return String(a.displayName || '').localeCompare(String(b.displayName || ''));
    });

    grid.innerHTML = '';
    if (!filtered.length) {
      grid.innerHTML = `<div class="card" style="grid-column:1 / -1;"><p class="empty-note" style="margin:0;">${allReleases.length ? 'No keyboards match your search or filter.' : 'No official firmware files have been published to config.ergokeeb.com yet. Publish a compiled .uf2 from ErgoKeeb Firmware Studio → Flash tab.'}</p></div>`;
      syncFwCollapseAllBtn();
      return;
    }

    const collapsedMap = loadFwCollapsedMap();

    for (const rel of filtered) {
      const matched = isReleaseMatchingConnected(rel);
      const pMeta = pointingBadgeMeta(rel.pointingType);
      const targetStr = `${rel.keyboard}:${rel.keymap || 'default'}`;
      const isCollapsed = Boolean(collapsedMap[rel.id]);
      const historyList = Array.isArray(rel.history) ? rel.history : [];

      const card = document.createElement('div');
      card.className = `card fw-card ${matched ? 'matched' : ''} ${isCollapsed ? 'collapsed' : ''}`;
      card.dataset.releaseId = rel.id;

      const files = Array.isArray(rel.files) ? rel.files : [];
      const boardName = rel.displayName || rel.keyboard;
      const dlButtons = files.map((file) => renderFwDownloadButton(file, false, { boardName, releaseId: rel.id, version: rel.version || 'latest' })).join('');
      const manual = rel.manual && (rel.manual.htmlUrl || rel.manual.mdUrl) ? rel.manual : null;
      const manualHtmlKb = manual?.htmlSizeBytes ? `${(manual.htmlSizeBytes / 1024).toFixed(1)} KB` : '';
      const manualMdKb = manual?.mdSizeBytes ? `${(manual.mdSizeBytes / 1024).toFixed(1)} KB` : '';
      const manualSectionHtml = manual ? `
        <div class="fw-manual-section">
          <div class="fw-manual-head">
            <span>📘 User Manual &amp; Quick Setup Guide</span>
            ${manual.updatedAt ? `<span class="half-meta" style="font-size:10.5px;">${escapeHtml(new Date(manual.updatedAt).toLocaleDateString())}</span>` : ''}
          </div>
          <div class="fw-manual-actions">
            ${manual.htmlUrl ? `<a class="fw-manual-btn primary" href="${escapeHtml(manual.htmlUrl)}" target="_blank" rel="noopener" data-manual-action="view" data-release-id="${escapeHtml(rel.id)}" data-board-name="${escapeHtml(boardName)}" data-format="html">View / Print</a>` : ''}
            ${manual.htmlUrl ? `<a class="fw-manual-btn" href="${escapeHtml(manual.htmlUrl)}" download="${escapeHtml(manual.htmlFilename || `${rel.id}_manual.html`)}" data-manual-action="download" data-release-id="${escapeHtml(rel.id)}" data-board-name="${escapeHtml(boardName)}" data-format="html">⬇ HTML${manualHtmlKb ? ` (${manualHtmlKb})` : ''}</a>` : ''}
            ${manual.mdUrl ? `<a class="fw-manual-btn" href="${escapeHtml(manual.mdUrl)}" download="${escapeHtml(manual.mdFilename || `${rel.id}_manual.md`)}" data-manual-action="download" data-release-id="${escapeHtml(rel.id)}" data-board-name="${escapeHtml(boardName)}" data-format="md">⬇ Markdown${manualMdKb ? ` (${manualMdKb})` : ''}</a>` : ''}
          </div>
        </div>
      ` : '';

      const historyHtml = historyList.length ? `
        <details class="fw-history-details">
          <summary><span>Previous Versions (${historyList.length})</span><span>▾</span></summary>
          <div class="fw-history-list">
            ${historyList.map((h) => `
              <div class="fw-history-item">
                <div class="fw-history-head">
                  <span class="pill pill-violet">${escapeHtml(h.version || 'prev')}</span>
                  <span class="half-meta" style="font-size:11px;">${h.publishedAt ? escapeHtml(new Date(h.publishedAt).toLocaleDateString()) : '—'}</span>
                </div>
                ${h.notes ? `<p class="fw-notes" style="font-size:11.5px;">${escapeHtml(h.notes)}</p>` : ''}
                <div class="fw-download-list" style="gap:6px;">
                  ${(h.files || []).map((file) => renderFwDownloadButton(file, true, { boardName, releaseId: rel.id, version: h.version || 'prev' })).join('')}
                </div>
              </div>
            `).join('')}
          </div>
        </details>
      ` : '';

      card.innerHTML = `
        <div class="fw-card-head">
          <div class="fw-card-head-left">
            <div class="fw-card-title">${escapeHtml(rel.displayName || rel.keyboard)}</div>
            <span class="fw-card-target" title="${escapeHtml(targetStr)}">${escapeHtml(targetStr)}</span>
            <div class="fw-card-meta">
              <span class="pill pill-amber">${escapeHtml(rel.version || 'latest')}</span>
              <span class="pill ${pMeta.pill}">${pMeta.label}</span>
              <span class="pill pill-cyan">${escapeHtml(rel.processor || 'RP2040')}</span>
              ${rel.eeHands ? '<span class="pill pill-violet">EE_HANDS L+R</span>' : ''}
              ${manual ? '<span class="pill pill-emerald">📘 MANUAL</span>' : ''}
              ${historyList.length ? `<span class="pill pill-violet">${historyList.length} OLD</span>` : ''}
              ${matched ? '<span class="pill pill-emerald">✓ CONNECTED</span>' : ''}
            </div>
          </div>
          <div class="fw-card-head-right">
            <span class="pill ${files.length ? 'pill-emerald' : 'pill-cyan'}">${files.length ? 'LATEST' : 'MANUAL'}</span>
            <button type="button" class="card-collapse-btn fw-card-toggle" aria-label="Toggle keyboard card" aria-expanded="${String(!isCollapsed)}">▾</button>
          </div>
        </div>
        <div class="fw-card-body">
          ${rel.notes ? `<p class="fw-notes">${escapeHtml(rel.notes)}</p>` : ''}
          ${files.length
            ? `<div class="fw-download-list">${dlButtons}</div>`
            : `<p class="fw-notes" style="font-style:italic;">No UF2 firmware published yet — setup manual available below.</p>`}
          ${manualSectionHtml}
          <div class="half-meta" style="font-size:11px;">Published ${rel.publishedAt ? escapeHtml(new Date(rel.publishedAt).toLocaleString()) : '—'}</div>
          ${historyHtml}
        </div>
      `;

      const toggleCard = () => {
        const nextCollapsed = !card.classList.contains('collapsed');
        card.classList.toggle('collapsed', nextCollapsed);
        const btn = card.querySelector('.fw-card-toggle');
        if (btn) btn.setAttribute('aria-expanded', String(!nextCollapsed));
        const map = loadFwCollapsedMap();
        if (nextCollapsed) map[rel.id] = true;
        else delete map[rel.id];
        saveFwCollapsedMap(map);
        syncFwCollapseAllBtn();
      };

      card.querySelector('.fw-card-toggle').addEventListener('click', (e) => {
        e.stopPropagation();
        toggleCard();
      });
      card.querySelector('.fw-card-head').addEventListener('click', (e) => {
        if (e.target.closest('button, a')) return;
        toggleCard();
      });

      grid.appendChild(card);
    }

    syncFwCollapseAllBtn();
  }

  function applyTheme(theme) {
    const t = theme === 'light' ? 'light' : 'dark';
    document.documentElement.dataset.theme = t;
    try { localStorage.setItem('ergokeeb_config_theme', t); } catch {}
    const btn = $('btnThemeToggle');
    if (btn) btn.textContent = t === 'light' ? '🌙 Dark' : '☀️ Light';
  }

  function initTheme() {
    let saved = 'dark';
    try { saved = localStorage.getItem('ergokeeb_config_theme') || 'dark'; } catch {}
    applyTheme(saved);
    $('btnThemeToggle')?.addEventListener('click', () => {
      const next = document.documentElement.dataset.theme === 'light' ? 'dark' : 'light';
      applyTheme(next);
    });
  }

  window.ErgoKeebApp = {
    switchTab,
    showToast,
    hid,
    getPointingVisualState(layerIdx = 0) {
      const connected = hid.connected;
      const tbConnected = connected && state.hasTrackballHid;
      const lMode = effectiveMode('left', layerIdx);
      const rMode = effectiveMode('right', layerIdx);
      const lCpi = effectiveCpi('left', layerIdx);
      const rCpi = effectiveCpi('right', layerIdx);
      return {
        connected,
        tbConnected,
        hasLeft: tbConnected ? state.hasLeftTrackball : null,
        hasRight: tbConnected ? state.hasRightTrackball : null,
        isTrackpad: tbConnected ? state.hasTrackpad : null,
        left: { mode: lMode, meta: MODE_META[lMode], cpi: lCpi.cpi, cpiOverride: lCpi.isOverride },
        right: { mode: rMode, meta: MODE_META[rMode], cpi: rCpi.cpi, cpiOverride: rCpi.isOverride },
      };
    },
  };

  function initCollapsibleCards() {
    const STORAGE_KEY = 'ergokeeb_collapsed_cards';
    let saved = {};
    try { saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}') || {}; } catch {}

    const saveState = () => {
      try { localStorage.setItem(STORAGE_KEY, JSON.stringify(saved)); } catch {}
    };

    const syncToggleAllBtn = (tabId, btnId) => {
      const btn = $(btnId);
      if (!btn) return;
      const cards = Array.from(document.querySelectorAll(`#${tabId} .collapsible-card`));
      const anyExpanded = cards.some((c) => !c.classList.contains('collapsed'));
      btn.textContent = anyExpanded ? 'Collapse All' : 'Expand All';
    };

    const setCardCollapsed = (card, collapsed) => {
      card.classList.toggle('collapsed', collapsed);
      const btn = card.querySelector(':scope > .card-header .card-collapse-btn');
      if (btn) btn.setAttribute('aria-expanded', String(!collapsed));
      const key = card.dataset.collapseKey;
      if (key) {
        if (collapsed) saved[key] = true;
        else delete saved[key];
        saveState();
      }
      syncToggleAllBtn('tab-trackball', 'btnTbToggleCollapseAll');
      syncToggleAllBtn('tab-trackpad', 'btnTpToggleCollapseAll');
    };

    document.querySelectorAll('.collapsible-card').forEach((card) => {
      const header = card.querySelector(':scope > .card-header');
      if (!header || header.querySelector('.card-collapse-btn')) return;

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'card-collapse-btn';
      btn.setAttribute('aria-label', 'Toggle section');
      btn.textContent = '▾';

      let rightWrap = header.querySelector(':scope > .header-right');
      if (!rightWrap) {
        rightWrap = document.createElement('div');
        rightWrap.className = 'header-right';
        if (header.children.length >= 2) {
          rightWrap.appendChild(header.lastElementChild);
        }
        header.appendChild(rightWrap);
      }
      rightWrap.appendChild(btn);

      const initialCollapsed = Boolean(card.dataset.collapseKey && saved[card.dataset.collapseKey]);
      card.classList.toggle('collapsed', initialCollapsed);
      btn.setAttribute('aria-expanded', String(!initialCollapsed));

      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        setCardCollapsed(card, !card.classList.contains('collapsed'));
      });
      header.addEventListener('click', (e) => {
        if (e.target.closest('button, input, select, label, a, textarea')) return;
        setCardCollapsed(card, !card.classList.contains('collapsed'));
      });
    });

    const wireToggleAll = (tabId, btnId) => {
      const btn = $(btnId);
      if (!btn) return;
      btn.addEventListener('click', () => {
        const cards = Array.from(document.querySelectorAll(`#${tabId} .collapsible-card`));
        const anyExpanded = cards.some((c) => !c.classList.contains('collapsed'));
        cards.forEach((c) => setCardCollapsed(c, anyExpanded));
      });
      syncToggleAllBtn(tabId, btnId);
    };

    wireToggleAll('tab-trackball', 'btnTbToggleCollapseAll');
    wireToggleAll('tab-trackpad', 'btnTpToggleCollapseAll');
  }

  window.addEventListener('DOMContentLoaded', () => {
    initTheme();
    initCollapsibleCards();
    if (!window.ErgoKeebWebHID.isSupported()) {
      $('browserWarnBanner').classList.remove('hidden');
      $('btnConnect').disabled = true;
    }
    const openedShareCfg = loadShareLinkFromUrl();
    bindControls();
    initTestPad();
    if (window.ErgoKeebVialUI) {
      window.ErgoKeebVialUI.init({ hid, showToast });
    }
    if (window.ErgoKeebDisplayUI) {
      window.ErgoKeebDisplayUI.init({ hid, showToast, getState: () => state });
    }
    render();
    loadFirmwareCatalog();
    switchTab(openedShareCfg ? 'trackball' : 'keymap');
  });
})();
