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
    layerCount: 6,
    previewLayer: 0,
    deviceName: '',
    hasTrackballHid: false,
    hasLeftTrackball: true,
    hasRightTrackball: true,
    hasTrackpad: false,
    hasLayerRgb: false,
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
  }

  function effectiveMode(side, layerIdx) {
    const c = state.config;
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

  function effectiveCpi(side, layerIdx) {
    const c = state.config;
    const isLeft = side === 'left';
    const def = isLeft ? (c.leftCpi || 800) : (c.rightCpi || 1000);
    const en = isLeft ? Boolean(c.leftLayerCpiEnable) : Boolean(c.rightLayerCpiEnable);
    const map = isLeft ? (c.leftLayerCpis || {}) : (c.rightLayerCpis || {});
    const ov = Number(map[String(layerIdx)] || 0);
    if (en && ov >= 100) return { cpi: ov, isOverride: true };
    return { cpi: def, isOverride: false };
  }

  function renderLayerCpiGrid(id, side) {
    const el = $(id);
    if (!el) return;
    const c = state.config;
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

  function renderLayerGrid(id, side) {
    const el = $(id);
    const c = state.config;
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

    if ($('tpVisLeftBox')) $('tpVisLeftBox').classList.toggle('hidden', !showLeft);
    if ($('tpLeftSideSection')) $('tpLeftSideSection').classList.toggle('hidden', !showLeft);
    if ($('tpVisRightBox')) $('tpVisRightBox').classList.toggle('hidden', !showRight);
    if ($('tpRightSideSection')) $('tpRightSideSection').classList.toggle('hidden', !showRight);
    if ($('tpSideGrid')) $('tpSideGrid').classList.toggle('single-side', isSingleSide);
    if ($('tpSplitBar')) $('tpSplitBar').classList.toggle('single-side', isSingleSide);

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
      bannerTxt.innerHTML = 'Plug in your ErgoKeeb (or any Vial keyboard) via USB-C and click <strong>Connect ErgoKeeb</strong> to configure everything live.';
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

    renderTrackpadTab(lEff, rEff);
    renderLayerRgbCard();
    updateConnectionUi();
  }

  function renderTrackpadTab(lEff, rEff) {
    const c = state.config;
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
    if ($('tpVisLeftCpi')) $('tpVisLeftCpi').textContent = `${effectiveCpi('left', state.previewLayer).cpi} CPI${effectiveCpi('left', state.previewLayer).isOverride ? ' ★' : ''}`;
    if ($('tpVisLeftDiv')) $('tpVisLeftDiv').textContent = `Div V:${c.scrollDivisorV} / H:${c.scrollDivisorH}`;
    if ($('tpVisRightRole')) {
      $('tpVisRightRole').textContent = `RIGHT · ${MODE_META[rEff].short} (L${state.previewLayer})`;
      $('tpVisRightRole').className = `pill ${MODE_META[rEff].pill}`;
    }
    if ($('tpVisRightCpi')) $('tpVisRightCpi').textContent = `${effectiveCpi('right', state.previewLayer).cpi} CPI${effectiveCpi('right', state.previewLayer).isOverride ? ' ★' : ''}`;
    if ($('tpVisRightMeta')) $('tpVisRightMeta').textContent = `Snipe ${c.snipeCpi} · AM ${c.autoMouseEnabled ? 'L' + c.autoMouseLayer : 'OFF'}`;

    if ($('tpLeftDefaultModeSelector')) renderModeSelector('tpLeftDefaultModeSelector', c.leftDefaultMode);
    if ($('tpLeftModeBadge')) {
      $('tpLeftModeBadge').textContent = MODE_META[c.leftDefaultMode].label;
      $('tpLeftModeBadge').className = `pill ${MODE_META[c.leftDefaultMode].pill}`;
    }
    if ($('tpLeftLayerOverridesEnable')) $('tpLeftLayerOverridesEnable').checked = Boolean(c.leftLayerOverridesEnable);
    if ($('tpLeftLayerGrid')) renderLayerGrid('tpLeftLayerGrid', 'left');
    if ($('tpLeftCpi')) $('tpLeftCpi').value = c.leftCpi;
    if ($('valTpLeftCpi')) $('valTpLeftCpi').textContent = c.leftCpi;
    if ($('tpLeftLayerCpiEnable')) $('tpLeftLayerCpiEnable').checked = Boolean(c.leftLayerCpiEnable);
    renderLayerCpiGrid('tpLeftLayerCpiGrid', 'left');
    if ($('tpScrollDivisorV')) $('tpScrollDivisorV').value = c.scrollDivisorV;
    if ($('valTpScrollDivisorV')) $('valTpScrollDivisorV').textContent = c.scrollDivisorV;
    if ($('tpScrollDivisorH')) $('tpScrollDivisorH').value = c.scrollDivisorH;
    if ($('valTpScrollDivisorH')) $('valTpScrollDivisorH').textContent = c.scrollDivisorH;
    if ($('tpScrollInvertV')) $('tpScrollInvertV').checked = Boolean(c.scrollInvertV);
    if ($('tpScrollInvertH')) $('tpScrollInvertH').checked = Boolean(c.scrollInvertH);
    if ($('tpScrollHorizontalEnable')) $('tpScrollHorizontalEnable').checked = Boolean(c.scrollHorizontalEnable);
    if ($('tpScrollAxisLock')) $('tpScrollAxisLock').checked = Boolean(c.scrollAxisLock);
    if ($('tpLeftRotation')) $('tpLeftRotation').value = String(c.leftRotation ?? 90);
    if ($('tpLeftInvertX')) $('tpLeftInvertX').checked = Boolean(c.leftInvertX);
    if ($('tpLeftInvertY')) $('tpLeftInvertY').checked = Boolean(c.leftInvertY);

    if ($('tpRightDefaultModeSelector')) renderModeSelector('tpRightDefaultModeSelector', c.rightDefaultMode);
    if ($('tpRightModeBadge')) {
      $('tpRightModeBadge').textContent = MODE_META[c.rightDefaultMode].label;
      $('tpRightModeBadge').className = `pill ${MODE_META[c.rightDefaultMode].pill}`;
    }
    if ($('tpRightLayerOverridesEnable')) $('tpRightLayerOverridesEnable').checked = Boolean(c.rightLayerOverridesEnable);
    if ($('tpRightLayerGrid')) renderLayerGrid('tpRightLayerGrid', 'right');
    if ($('tpRightCpi')) $('tpRightCpi').value = c.rightCpi;
    if ($('valTpRightCpi')) $('valTpRightCpi').textContent = c.rightCpi;
    if ($('tpRightLayerCpiEnable')) $('tpRightLayerCpiEnable').checked = Boolean(c.rightLayerCpiEnable);
    renderLayerCpiGrid('tpRightLayerCpiGrid', 'right');
    if ($('tpRightScrollDivisorV')) $('tpRightScrollDivisorV').value = c.rightScrollDivisorV;
    if ($('valTpRightScrollDivisorV')) $('valTpRightScrollDivisorV').textContent = c.rightScrollDivisorV;
    if ($('tpRightScrollDivisorH')) $('tpRightScrollDivisorH').value = c.rightScrollDivisorH;
    if ($('valTpRightScrollDivisorH')) $('valTpRightScrollDivisorH').textContent = c.rightScrollDivisorH;
    if ($('tpRightScrollInvertV')) $('tpRightScrollInvertV').checked = Boolean(c.rightScrollInvertV);
    if ($('tpRightScrollInvertH')) $('tpRightScrollInvertH').checked = Boolean(c.rightScrollInvertH);
    if ($('tpRightScrollHorizontalEnable')) $('tpRightScrollHorizontalEnable').checked = Boolean(c.rightScrollHorizontalEnable);
    if ($('tpRightScrollAxisLock')) $('tpRightScrollAxisLock').checked = Boolean(c.rightScrollAxisLock);
    if ($('tpRightRotation')) $('tpRightRotation').value = String(c.rightRotation ?? 270);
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
        await hid.writeFullConfig(state.config, false);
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
      const { deviceName, hasTrackballHid, info } = await hid.connect();
      state.deviceName = deviceName;
      state.hasTrackballHid = Boolean(hasTrackballHid);

      if (hasTrackballHid && info) {
        state.layerCount = info.layerCount || 6;
        state.previewLayer = info.activeLayer || 0;
        state.hasLeftTrackball = info.hasLeftTrackball !== false;
        state.hasRightTrackball = info.hasRightTrackball !== false;
        state.hasTrackpad = Boolean(info.hasTrackpad);
        state.hasLayerRgb = Boolean(info.hasLayerRgb);

        const hasUrlCfg = new URLSearchParams(window.location.search).has('cfg');
        if (hasUrlCfg && confirm(`Connected to ${deviceName}!\n\nApply the shared trackball link configuration to your keyboard now? (Cancel to load the keyboard's existing settings instead.)`)) {
          await hid.writeFullConfig(state.config, false);
          state.dirtyEeprom = true;
          showToast('Shared trackball config applied live! Click Save to Keyboard to keep permanently.', 'success');
        } else {
          const full = await hid.readFullConfig();
          state.config = { ...DEFAULT_CONFIG, ...full.config };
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
    bind('tpLeftLayerCpiEnable', (el) => (state.config.leftLayerCpiEnable = el.checked));
    bind('tbRightLayerCpiEnable', (el) => (state.config.rightLayerCpiEnable = el.checked));
    bind('tpRightLayerCpiEnable', (el) => (state.config.rightLayerCpiEnable = el.checked));
    const resetLeftCpis = () => { state.config.leftLayerCpis = {}; state.config.leftLayerCpiEnable = false; onConfigChanged(); };
    const resetRightCpis = () => { state.config.rightLayerCpis = {}; state.config.rightLayerCpiEnable = false; onConfigChanged(); };
    $('btnResetLeftLayerCpis')?.addEventListener('click', resetLeftCpis);
    $('btnTpResetLeftLayerCpis')?.addEventListener('click', resetLeftCpis);
    $('btnResetRightLayerCpis')?.addEventListener('click', resetRightCpis);
    $('btnTpResetRightLayerCpis')?.addEventListener('click', resetRightCpis);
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
    bind('cadProfileSelect', (el) => (state.config.cadProfile = Number(el.value) || 0));
    bind('cadReleaseMs', (el) => (state.config.cadReleaseMs = Number(el.value) || 140));
    bind('cadInvertOrbitX', (el) => (state.config.cadInvertOrbitX = el.checked));
    bind('cadInvertOrbitY', (el) => (state.config.cadInvertOrbitY = el.checked));
    bind('cadInvertPan', (el) => (state.config.cadInvertPan = el.checked));

    // Separate Trackpad Tab bindings (shared state.config)
    $('btnSwitchToTrackpadTab')?.addEventListener('click', () => switchTab('trackpad'));
    $('tpLeftDefaultModeSelector')?.querySelectorAll('.mode-btn').forEach((btn) => {
      btn.addEventListener('click', () => { state.config.leftDefaultMode = btn.dataset.mode; onConfigChanged(); });
    });
    $('tpRightDefaultModeSelector')?.querySelectorAll('.mode-btn').forEach((btn) => {
      btn.addEventListener('click', () => { state.config.rightDefaultMode = btn.dataset.mode; onConfigChanged(); });
    });
    $('btnTpResetLeftLayers')?.addEventListener('click', () => {
      state.config.leftLayerModes = {}; state.config.leftLayerOverridesEnable = false; onConfigChanged();
    });
    $('btnTpResetRightLayers')?.addEventListener('click', () => {
      state.config.rightLayerModes = {}; state.config.rightLayerOverridesEnable = false; onConfigChanged();
    });
    bind('tpLeftLayerOverridesEnable', (el) => (state.config.leftLayerOverridesEnable = el.checked));
    bind('tpLeftCpi', (el) => (state.config.leftCpi = Number(el.value)));
    bind('tpScrollDivisorV', (el) => (state.config.scrollDivisorV = Number(el.value)));
    bind('tpScrollDivisorH', (el) => (state.config.scrollDivisorH = Number(el.value)));
    bind('tpScrollInvertV', (el) => (state.config.scrollInvertV = el.checked));
    bind('tpScrollInvertH', (el) => (state.config.scrollInvertH = el.checked));
    bind('tpScrollHorizontalEnable', (el) => (state.config.scrollHorizontalEnable = el.checked));
    bind('tpScrollAxisLock', (el) => (state.config.scrollAxisLock = el.checked));
    bind('tpLeftRotation', (el) => (state.config.leftRotation = Number(el.value) || 0));
    bind('tpLeftInvertX', (el) => (state.config.leftInvertX = el.checked));
    bind('tpLeftInvertY', (el) => (state.config.leftInvertY = el.checked));
    bind('tpRightLayerOverridesEnable', (el) => (state.config.rightLayerOverridesEnable = el.checked));
    bind('tpRightCpi', (el) => (state.config.rightCpi = Number(el.value)));
    bind('tpRightScrollDivisorV', (el) => (state.config.rightScrollDivisorV = Number(el.value)));
    bind('tpRightScrollDivisorH', (el) => (state.config.rightScrollDivisorH = Number(el.value)));
    bind('tpRightScrollInvertV', (el) => (state.config.rightScrollInvertV = el.checked));
    bind('tpRightScrollInvertH', (el) => (state.config.rightScrollInvertH = el.checked));
    bind('tpRightScrollHorizontalEnable', (el) => (state.config.rightScrollHorizontalEnable = el.checked));
    bind('tpRightScrollAxisLock', (el) => (state.config.rightScrollAxisLock = el.checked));
    bind('tpRightRotation', (el) => (state.config.rightRotation = Number(el.value) || 0));
    bind('tpRightInvertX', (el) => (state.config.rightInvertX = el.checked));
    bind('tpRightInvertY', (el) => (state.config.rightInvertY = el.checked));
    bind('tpCadProfileSelect', (el) => (state.config.cadProfile = Number(el.value) || 0));
    bind('tpCadReleaseMs', (el) => (state.config.cadReleaseMs = Number(el.value) || 140));
    bind('tpCadInvertOrbitX', (el) => (state.config.cadInvertOrbitX = el.checked));
    bind('tpCadInvertOrbitY', (el) => (state.config.cadInvertOrbitY = el.checked));
    bind('tpCadInvertPan', (el) => (state.config.cadInvertPan = el.checked));
    bind('tpAmEnabled', (el) => (state.config.autoMouseEnabled = el.checked));
    bind('tpAmLayer', (el) => (state.config.autoMouseLayer = Number(el.value)));
    bind('tpAmTimeout', (el) => (state.config.autoMouseTimeoutMs = Number(el.value)));
    bind('tpAmThreshold', (el) => (state.config.autoMouseThreshold = Number(el.value)));
    bind('tpAmScrollTriggers', (el) => (state.config.scrollTriggersAutoMouse = el.checked));
    bind('tpSnipeCpi', (el) => (state.config.snipeCpi = Number(el.value)));
    bind('tpCpiStep', (el) => (state.config.cpiStep = Number(el.value)));
    bind('tpAmToggleComboEnabled', (el) => (state.config.amToggleComboEnabled = el.checked));
    bind('tpAmToggleKey1Row', (el) => (state.config.amToggleKey1Row = Math.max(0, Math.min(15, Number(el.value) || 0))));
    bind('tpAmToggleKey1Col', (el) => (state.config.amToggleKey1Col = Math.max(0, Math.min(15, Number(el.value) || 0))));
    bind('tpAmToggleKey2Row', (el) => (state.config.amToggleKey2Row = Math.max(0, Math.min(15, Number(el.value) || 0))));
    bind('tpAmToggleKey2Col', (el) => (state.config.amToggleKey2Col = Math.max(0, Math.min(15, Number(el.value) || 0))));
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
      });
    });

    // Connection & EEPROM actions
    $('btnConnect').addEventListener('click', () => connectKeyboard());
    $('btnDisconnect').addEventListener('click', async () => {
      await hid.disconnect();
      showToast('Disconnected keyboard.', 'info');
    });
    hid.onDisconnectCallback = () => {
      state.hasTrackballHid = false;
      state.hasLeftTrackball = true;
      state.hasRightTrackball = true;
      state.hasTrackpad = false;
      state.hasLayerRgb = false;
      state.layerRgb = createDefaultLayerRgb();
      state.dirtyEeprom = false;
      updateConnectionUi();
      if (window.ErgoKeebVialUI) window.ErgoKeebVialUI.onDisconnect();
    };

    $('btnSaveEeprom').addEventListener('click', async () => {
      if (!hid.connected || !state.hasTrackballHid) return;
      try {
        await hid.writeFullConfig(state.config, true);
        state.dirtyEeprom = false;
        updateConnectionUi();
        showToast('Saved trackball settings permanently to keyboard EEPROM!', 'success');
      } catch (err) {
        showToast(`EEPROM save failed: ${err.message}`, 'error');
      }
    });

    $('btnResetDefaults').addEventListener('click', async () => {
      if (!hid.connected || !state.hasTrackballHid) return;
      if (!confirm('Reset all trackball & auto-mouse settings on your keyboard back to factory defaults?')) return;
      try {
        const full = await hid.resetDefaults();
        state.config = { ...DEFAULT_CONFIG, ...full.config };
        state.dirtyEeprom = false;
        render();
        showToast('Trackball settings reset to factory defaults!', 'success');
      } catch (err) {
        showToast(err.message, 'error');
      }
    });

    // Share link & JSON Import/Export
    $('btnCopyShareLink').addEventListener('click', async () => {
      const b64 = btoa(JSON.stringify(state.config)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
      const url = `${window.location.origin}${window.location.pathname}?cfg=${b64}`;
      try {
        await navigator.clipboard.writeText(url);
        showToast('Shareable trackball config link copied to clipboard!', 'success');
      } catch {
        prompt('Copy your shareable ErgoKeeb configuration link:', url);
      }
    });

    $('btnExportJson').addEventListener('click', () => {
      const blob = new Blob([JSON.stringify(state.config, null, 2)], { type: 'application/json' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'ergokeeb-trackball-config.json';
      a.click();
      URL.revokeObjectURL(a.href);
    });

    $('btnImportJson').addEventListener('click', () => $('importFileInput').click());
    $('importFileInput').addEventListener('change', async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      try {
        const parsed = JSON.parse(await file.text());
        state.config = {
          ...DEFAULT_CONFIG,
          ...parsed,
          leftLayerModes: parsed.leftLayerModes || {},
          rightLayerModes: parsed.rightLayerModes || {},
        };
        onConfigChanged();
        showToast('Imported trackball configuration JSON!', 'success');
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

  function renderFwDownloadButton(file, isHistory = false) {
    const kbSize = ((Number(file.sizeBytes) || 0) / 1024).toFixed(1);
    const roleText = file.role === 'left'
      ? 'Download Left Half (EE_HANDS)'
      : file.role === 'right'
        ? 'Download Right Half (EE_HANDS)'
        : isHistory
          ? 'Download Archived (.uf2)'
          : 'Download Latest Firmware (.uf2)';
    const href = file.url || `./firmware/${encodeURIComponent(file.filename)}`;
    return `
      <a class="fw-download-btn" href="${escapeHtml(href)}" download="${escapeHtml(file.filename)}">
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
      const dlButtons = files.map((file) => renderFwDownloadButton(file, false)).join('');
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
            ${manual.htmlUrl ? `<a class="fw-manual-btn primary" href="${escapeHtml(manual.htmlUrl)}" target="_blank" rel="noopener">View / Print</a>` : ''}
            ${manual.htmlUrl ? `<a class="fw-manual-btn" href="${escapeHtml(manual.htmlUrl)}" download="${escapeHtml(manual.htmlFilename || `${rel.id}_manual.html`)}">⬇ HTML${manualHtmlKb ? ` (${manualHtmlKb})` : ''}</a>` : ''}
            ${manual.mdUrl ? `<a class="fw-manual-btn" href="${escapeHtml(manual.mdUrl)}" download="${escapeHtml(manual.mdFilename || `${rel.id}_manual.md`)}">⬇ Markdown${manualMdKb ? ` (${manualMdKb})` : ''}</a>` : ''}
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
                  ${(h.files || []).map((file) => renderFwDownloadButton(file, true)).join('')}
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
    render();
    loadFirmwareCatalog();
    switchTab(openedShareCfg ? 'trackball' : 'keymap');
  });
})();
