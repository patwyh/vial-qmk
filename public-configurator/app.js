// ErgoKeeb Public Live WebHID & Vial Configurator (Main Coordinator + Trackball Module)
(function () {
  const $ = (id) => document.getElementById(id);

  const MODE_META = {
    cursor: { label: 'CURSOR ONLY', short: 'CURSOR', pill: 'pill-emerald' },
    scroll: { label: 'SCROLL ONLY', short: 'SCROLL', pill: 'pill-cyan' },
    both: { label: 'BOTH (C+S)', short: 'BOTH', pill: 'pill-violet' },
    disabled: { label: 'DISABLED', short: 'OFF', pill: 'pill-rose' },
  };

  const LAYER_NAMES = ['BASE', 'NAV', 'NUM', 'SYM', 'MOUSE', 'EXTRA'];

  const DEFAULT_CONFIG = {
    leftDefaultMode: 'scroll',
    leftLayerOverridesEnable: false,
    leftLayerModes: {},
    rightDefaultMode: 'cursor',
    rightLayerOverridesEnable: false,
    rightLayerModes: {},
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
  };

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
    dirtyEeprom: false,
    syncTimer: null,
    testV: 0,
    testH: 0,
    trail: [],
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
    $('trackballUnsupportedBanner').classList.toggle('hidden', !connected || state.hasTrackballHid);

    const showLeft = !tbConnected || state.hasLeftTrackball;
    const showRight = !tbConnected || state.hasRightTrackball;
    const isSingleSide = showLeft !== showRight;

    $('visLeftBox').classList.toggle('hidden', !showLeft);
    $('leftTrackballCard').classList.toggle('hidden', !showLeft);
    $('visRightBox').classList.toggle('hidden', !showRight);
    $('rightTrackballCard').classList.toggle('hidden', !showRight);
    $('tbSplitBar').classList.toggle('single-side', isSingleSide);
    $('tbGrid').classList.toggle('single-side', isSingleSide);

    const capPill = $('tbCapabilityPill');
    const devLabel = state.hasTrackpad ? 'TRACKPAD' : 'TRACKBALL';
    if (showLeft && showRight) {
      capPill.textContent = `DUAL ${devLabel} (L + R)`;
      capPill.className = 'pill pill-cyan';
    } else if (showRight) {
      capPill.textContent = `RIGHT ${devLabel} ONLY`;
      capPill.className = 'pill pill-emerald';
    } else if (showLeft) {
      capPill.textContent = `LEFT ${devLabel} ONLY`;
      capPill.className = 'pill pill-cyan';
    }
    if ($('trackpadGesturesCard')) {
      $('trackpadGesturesCard').classList.toggle('hidden', !(tbConnected && state.hasTrackpad));
    }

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

    $('visLeftRole').textContent = `LEFT · ${MODE_META[lEff].short} (L${state.previewLayer})`;
    $('visLeftRole').className = `pill ${MODE_META[lEff].pill}`;
    $('visLeftCpi').textContent = `${c.leftCpi} CPI`;
    $('visLeftDiv').textContent = `Div V:${c.scrollDivisorV} / H:${c.scrollDivisorH}`;

    $('visRightRole').textContent = `RIGHT · ${MODE_META[rEff].short} (L${state.previewLayer})`;
    $('visRightRole').className = `pill ${MODE_META[rEff].pill}`;
    $('visRightCpi').textContent = `${c.rightCpi} CPI`;
    $('visRightMeta').textContent = `Snipe ${c.snipeCpi} · AM ${c.autoMouseEnabled ? 'L' + c.autoMouseLayer : 'OFF'}`;

    // Left controls
    renderModeSelector('leftDefaultModeSelector', c.leftDefaultMode);
    $('leftModeBadge').textContent = MODE_META[c.leftDefaultMode].label;
    $('leftModeBadge').className = `pill ${MODE_META[c.leftDefaultMode].pill}`;
    $('tbLeftLayerOverridesEnable').checked = Boolean(c.leftLayerOverridesEnable);
    renderLayerGrid('leftLayerGrid', 'left');
    $('tbLeftCpi').value = c.leftCpi;
    $('valLeftCpi').textContent = c.leftCpi;
    $('tbScrollDivisorV').value = c.scrollDivisorV;
    $('valScrollDivisorV').textContent = c.scrollDivisorV;
    $('tbScrollDivisorH').value = c.scrollDivisorH;
    $('valScrollDivisorH').textContent = c.scrollDivisorH;
    $('tbScrollInvertV').checked = Boolean(c.scrollInvertV);
    $('tbScrollInvertH').checked = Boolean(c.scrollInvertH);
    $('tbScrollHorizontalEnable').checked = Boolean(c.scrollHorizontalEnable);
    $('tbScrollAxisLock').checked = Boolean(c.scrollAxisLock);

    // Right controls
    renderModeSelector('rightDefaultModeSelector', c.rightDefaultMode);
    $('rightModeBadge').textContent = MODE_META[c.rightDefaultMode].label;
    $('rightModeBadge').className = `pill ${MODE_META[c.rightDefaultMode].pill}`;
    $('tbRightLayerOverridesEnable').checked = Boolean(c.rightLayerOverridesEnable);
    renderLayerGrid('rightLayerGrid', 'right');
    $('tbRightCpi').value = c.rightCpi;
    $('valRightCpi').textContent = c.rightCpi;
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

    updateConnectionUi();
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
      }

      render();

      // Load full Vial state (Keymap, Combos, Tap Dance, Macros, Key Overrides, RGB, QMK Settings)
      if (window.ErgoKeebVialUI) {
        await window.ErgoKeebVialUI.onConnect({ deviceName, hasTrackballHid, info });
      }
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
    bind('tbLeftCpi', (el) => (state.config.leftCpi = Number(el.value)));
    bind('tbScrollDivisorV', (el) => (state.config.scrollDivisorV = Number(el.value)));
    bind('tbScrollDivisorH', (el) => (state.config.scrollDivisorH = Number(el.value)));
    bind('tbScrollInvertV', (el) => (state.config.scrollInvertV = el.checked));
    bind('tbScrollInvertH', (el) => (state.config.scrollInvertH = el.checked));
    bind('tbScrollHorizontalEnable', (el) => (state.config.scrollHorizontalEnable = el.checked));
    bind('tbScrollAxisLock', (el) => (state.config.scrollAxisLock = el.checked));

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

  window.addEventListener('DOMContentLoaded', () => {
    initTheme();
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
    switchTab(openedShareCfg ? 'trackball' : 'keymap');
  });
})();
