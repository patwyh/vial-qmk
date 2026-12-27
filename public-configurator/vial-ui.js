// ErgoKeeb Configurator — Full Vial UI Controller
// Covers Keymap, Combos, Tap Dance, Macros, Key Overrides, VialRGB Lighting,
// QMK Settings, Security Unlock/Lock, and Live Matrix Tester (WebHID + Demo Mode).

(function (global) {
  const $ = (id) => document.getElementById(id);

  const LAYER_NAMES = ['BASE', 'NAV', 'NUM', 'SYM', 'MOUSE', 'EXTRA'];
  const MOD_BITS = [
    { bit: 1 << 0, label: 'LCtl' },
    { bit: 1 << 1, label: 'LSft' },
    { bit: 1 << 2, label: 'LAlt' },
    { bit: 1 << 3, label: 'LGui' },
    { bit: 1 << 4, label: 'RCtl' },
    { bit: 1 << 5, label: 'RSft' },
    { bit: 1 << 6, label: 'RAlt' },
    { bit: 1 << 7, label: 'RGui' },
  ];
  const KO_OPTION_BITS = [
    { bit: 1 << 7, label: 'Enabled' },
    { bit: 1 << 0, label: 'Activate on trigger down' },
    { bit: 1 << 1, label: 'Activate on modifier down' },
    { bit: 1 << 2, label: 'Activate on negative mod up' },
    { bit: 1 << 3, label: 'Activate on one modifier' },
    { bit: 1 << 4, label: 'Do not reregister trigger on deactivate' },
    { bit: 1 << 5, label: 'Do not unregister on other key down' },
  ];

  const KEY_CODE_TO_KC = {
    KeyA: 0x04, KeyB: 0x05, KeyC: 0x06, KeyD: 0x07, KeyE: 0x08, KeyF: 0x09, KeyG: 0x0A,
    KeyH: 0x0B, KeyI: 0x0C, KeyJ: 0x0D, KeyK: 0x0E, KeyL: 0x0F, KeyM: 0x10, KeyN: 0x11,
    KeyO: 0x12, KeyP: 0x13, KeyQ: 0x14, KeyR: 0x15, KeyS: 0x16, KeyT: 0x17, KeyU: 0x18,
    KeyV: 0x19, KeyW: 0x1A, KeyX: 0x1B, KeyY: 0x1C, KeyZ: 0x1D,
    Digit1: 0x1E, Digit2: 0x1F, Digit3: 0x20, Digit4: 0x21, Digit5: 0x22,
    Digit6: 0x23, Digit7: 0x24, Digit8: 0x25, Digit9: 0x26, Digit0: 0x27,
    Enter: 0x28, Escape: 0x29, Backspace: 0x2A, Tab: 0x2B, Space: 0x2C,
    Minus: 0x2D, Equal: 0x2E, BracketLeft: 0x2F, BracketRight: 0x30, Backslash: 0x31,
    Semicolon: 0x33, Quote: 0x34, Backquote: 0x35, Comma: 0x36, Period: 0x37, Slash: 0x38,
    CapsLock: 0x39, Delete: 0x4C, PrintScreen: 0x46,
    ArrowRight: 0x4F, ArrowLeft: 0x50, ArrowDown: 0x51, ArrowUp: 0x52,
    ControlLeft: 0xE0, ShiftLeft: 0xE1, AltLeft: 0xE2, MetaLeft: 0xE3,
    ControlRight: 0xE4, ShiftRight: 0xE5, AltRight: 0xE6, MetaRight: 0xE7,
  };

  function createDefaultState() {
    const KC = global.ErgoKeebKeycodes;
    return {
      connected: false,
      vialReady: false,
      vialProtocol: 6,
      uid: 'DEMO-EKCORNE',
      hasVialRgb: true,
      unlocked: true,
      unlockInProgress: false,
      unlockKeys: [[0, 0], [0, 1]],
      unlockPollTimer: null,

      // Layout & Keymap
      rows: KC.EKCORNE_TB_LAYOUT.rows,
      cols: KC.EKCORNE_TB_LAYOUT.cols,
      layerCount: 6,
      activeLayer: 0,
      viewMode: 'visual', // 'visual' | 'matrix'
      selectedKey: { r: 0, c: 1 },
      keymap: KC.buildDemoKeymap(),
      pickerTab: 'Basic',
      pickerSearch: '',

      // Dynamic Vial Entries
      counts: { tapDance: 16, combo: 16, keyOverride: 16, altRepeat: 0, capsWord: true },
      combos: Array.from({ length: 16 }, (_, i) => ({
        index: i,
        input: i === 0 ? [0x0014, 0x001A, 0, 0] : [0, 0, 0, 0],
        output: i === 0 ? 0x0029 : 0,
      })),
      selectedCombo: 0,

      tapDances: Array.from({ length: 16 }, (_, i) => ({
        index: i,
        onTap: i === 0 ? 0x002B : 0,
        onHold: i === 0 ? 0x00E0 : 0,
        onDoubleTap: i === 0 ? 0x0029 : 0,
        onTapHold: 0,
        tappingTerm: 200,
      })),
      selectedTapDance: 0,

      keyOverrides: Array.from({ length: 16 }, (_, i) => ({
        index: i,
        trigger: i === 0 ? 0x002A : 0,
        replacement: i === 0 ? 0x004C : 0,
        layers: 0xFFFF,
        triggerMods: i === 0 ? (1 << 1) : 0,
        negativeMods: 0,
        suppressedMods: i === 0 ? (1 << 1) : 0,
        options: i === 0 ? 0x8F : 0x0F,
      })),
      selectedKeyOverride: 0,

      // Macros
      macroCount: 16,
      macroBufferSize: 512,
      macros: Array.from({ length: 16 }, (_, i) =>
        i === 0 ? [{ type: 'text', value: 'support@ergokeeb.com' }] : []
      ),
      selectedMacro: 0,

      // Lighting (VialRGB)
      rgb: {
        version: 1,
        maxBrightness: 180,
        effect: 14,
        speed: 128,
        hue: 132,
        sat: 230,
        val: 140,
        supported: [0, 2, 3, 4, 5, 6, 13, 14, 15, 16, 20, 24, 26, 28, 29, 30, 31, 32, 39, 43],
      },
      rgbSyncTimer: null,

      // QMK Settings
      supportedQsids: new Set(KC.QMK_SETTINGS_DEFS.map((d) => d.qsid)),
      qmkSettings: {
        7: 200, 22: false, 23: false, 24: false, 25: 200, 26: false, 27: 0,
        2: 50, 6: 5000, 5: 5, 18: 0, 20: 5, 4: 175,
      },

      // Matrix Tester
      matrixPolling: false,
      matrixTimer: null,
      pressedKeys: new Set(),
      testedKeys: new Set(),
    };
  }

  function hsv255ToRgbCss(h255, s255, v255) {
    const h = ((h255 & 0xFF) / 255) * 360;
    const s = (s255 & 0xFF) / 255;
    const v = Math.max(0.18, (v255 & 0xFF) / 255);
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
    return `rgb(${Math.round((r + m) * 255)}, ${Math.round((g + m) * 255)}, ${Math.round((b + m) * 255)})`;
  }

  function formatKcShort(code) {
    const d = global.ErgoKeebKeycodes.keycodeToDisplay(code);
    if (!code) return 'None';
    return d.sub ? `${d.sub}:${d.label}` : (d.label || d.qmk);
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  class ErgoKeebVialUI {
    constructor() {
      this.hid = null;
      this.vial = null;
      this.toast = () => {};
      this.state = createDefaultState();
      this.modalPickerCallback = null;
      this.modalPickerTab = 'Basic';
      this.modalPickerSearch = '';
      this.bound = false;
    }

    init({ hid, showToast }) {
      this.hid = hid;
      this.vial = new global.VialClient(hid);
      this.toast = showToast || (() => {});
      if (!this.bound) {
        this._bindEvents();
        this.bound = true;
      }
      this.renderAll();
    }

    async onConnect({ deviceName }) {
      this.state.connected = true;
      this.state.vialReady = false;
      this._renderUnlockHeader();
      try {
        await this.loadAllVialData(deviceName);
      } catch (err) {
        this.toast(`Vial load warning: ${err.message}`, 'error');
      }
      this.renderAll();
    }

    onDisconnect() {
      this._stopUnlockPolling();
      this._stopMatrixPolling();
      this.state = createDefaultState();
      this.renderAll();
    }

    async loadAllVialData(deviceName = 'Keyboard') {
      const s = this.state;
      const KC = global.ErgoKeebKeycodes;

      const [vialId, layerCount, counts, unlockStatus] = await Promise.all([
        this.vial.getVialId(),
        this.vial.getLayerCount(),
        this.vial.getEntryCounts(),
        this.vial.getUnlockStatus(),
      ]);

      s.vialReady = true;
      s.vialProtocol = vialId.vialProtocol;
      s.uid = vialId.uid;
      s.hasVialRgb = vialId.vialRgb;
      s.layerCount = Math.max(1, Math.min(16, layerCount || 6));
      if (s.activeLayer >= s.layerCount) s.activeLayer = 0;
      s.counts = counts;
      s.unlocked = unlockStatus.unlocked;
      s.unlockInProgress = unlockStatus.inProgress;
      if (unlockStatus.keys.length) s.unlockKeys = unlockStatus.keys;

      // Keymap (8x7 for EKCorne TB)
      s.keymap = await this.vial.getKeymap(s.layerCount, s.rows, s.cols);

      // Combos, Tap Dance, Key Overrides
      s.combos = counts.combo > 0 ? await this.vial.getAllCombos(counts.combo) : [];
      s.selectedCombo = 0;
      s.tapDances = counts.tapDance > 0 ? await this.vial.getAllTapDances(counts.tapDance) : [];
      s.selectedTapDance = 0;
      s.keyOverrides = counts.keyOverride > 0 ? await this.vial.getAllKeyOverrides(counts.keyOverride) : [];
      s.selectedKeyOverride = 0;

      // Macros
      try {
        const macroInfo = await this.vial.getMacrosInfo();
        s.macroCount = macroInfo.count;
        s.macroBufferSize = macroInfo.bufferSize;
        s.macros = macroInfo.macros;
        s.selectedMacro = 0;
      } catch {
        s.macroCount = 0;
        s.macroBufferSize = 0;
        s.macros = [];
      }

      // VialRGB
      if (s.hasVialRgb) {
        try {
          s.rgb = await this.vial.getVialRgb();
        } catch {
          s.hasVialRgb = false;
        }
      }

      // QMK Settings
      try {
        const supported = await this.vial.getSupportedQsids();
        s.supportedQsids = supported;
        const nextVals = {};
        for (const def of KC.QMK_SETTINGS_DEFS) {
          if (supported.has(def.qsid)) {
            const val = await this.vial.getQmkSetting(def.qsid, def.type);
            if (val !== null) nextVals[def.qsid] = val;
          }
        }
        s.qmkSettings = nextVals;
      } catch {
        s.supportedQsids = new Set();
      }

      this.toast(`Loaded full Vial profile from ${deviceName} (${s.layerCount} layers, ${counts.combo} combos, ${counts.tapDance} TD, ${s.macroCount} macros).`, 'success');
    }

    renderAll() {
      this._renderUnlockHeader();
      this.renderKeymapTab();
      this.renderCombosTab();
      this.renderTapDanceTab();
      this.renderMacrosTab();
      this.renderKeyOverridesTab();
      this.renderLightingTab();
      this.renderQmkSettingsTab();
      this.renderMatrixTester();
    }

    // ==================== UNLOCK / LOCK ====================
    _renderUnlockHeader() {
      const s = this.state;
      const pill = $('unlockPill');
      const btn = $('btnUnlockToggle');
      if (!pill || !btn) return;

      if (!s.connected || !s.vialReady) {
        pill.classList.add('hidden');
        btn.classList.add('hidden');
        return;
      }
      pill.classList.remove('hidden');
      btn.classList.remove('hidden');
      if (s.unlocked) {
        pill.textContent = 'VIAL UNLOCKED';
        pill.className = 'pill pill-emerald';
        btn.textContent = 'Lock Keyboard';
        btn.className = 'btn btn-ghost btn-sm';
      } else {
        pill.textContent = 'VIAL LOCKED';
        pill.className = 'pill pill-rose';
        btn.textContent = 'Unlock Keyboard';
        btn.className = 'btn btn-secondary btn-sm';
      }
    }

    ensureUnlocked(actionLabel = 'this operation') {
      if (!this.state.connected || !this.state.vialReady || this.state.unlocked) return true;
      this.toast(`Keyboard is locked. Hold the unlock keys to enable ${actionLabel}.`, 'info');
      this.startUnlockFlow();
      return false;
    }

    async startUnlockFlow() {
      if (!this.state.connected || !this.state.vialReady) return;
      try {
        const status = await this.vial.getUnlockStatus();
        if (status.unlocked) {
          this.state.unlocked = true;
          this._renderUnlockHeader();
          this.toast('Keyboard is already unlocked!', 'success');
          return;
        }
        if (status.keys.length) this.state.unlockKeys = status.keys;
        await this.vial.unlockStart();
        this.state.unlockInProgress = true;
        this._openUnlockModal();
        this._startUnlockPolling();
      } catch (err) {
        this.toast(`Unlock failed: ${err.message}`, 'error');
      }
    }

    _openUnlockModal() {
      const modal = $('unlockModal');
      if (!modal) return;
      modal.classList.remove('hidden');
      const keysText = this.state.unlockKeys.map(([r, c]) => `Row ${r}, Col ${c}`).join(' + ');
      $('unlockKeysHint').textContent = `Hold these highlighted keys together: ${keysText || 'Top-left two keys'}`;
      $('unlockProgressBar').style.width = '0%';
      $('unlockCounterText').textContent = 'Waiting for you to hold the unlock keys…';
      this._renderMiniKeyboard($('unlockMiniKeyboard'), {
        highlightSet: new Set(this.state.unlockKeys.map(([r, c]) => `${r},${c}`)),
      });
    }

    _startUnlockPolling() {
      this._stopUnlockPolling();
      let maxCounter = 0;
      this.state.unlockPollTimer = setInterval(async () => {
        if (!this.state.connected) {
          this._stopUnlockPolling();
          return;
        }
        try {
          const r = await this.vial.unlockPoll();
          if (r.counter > maxCounter) maxCounter = r.counter;
          if (r.unlocked) {
            this.state.unlocked = true;
            this.state.unlockInProgress = false;
            this._stopUnlockPolling();
            $('unlockProgressBar').style.width = '100%';
            $('unlockCounterText').textContent = 'Unlocked!';
            this._renderUnlockHeader();
            setTimeout(() => $('unlockModal').classList.add('hidden'), 350);
            this.toast('Keyboard unlocked! Macros, matrix tester, and BOOT key are now enabled.', 'success');
          } else if (!r.inProgress) {
            this._stopUnlockPolling();
            $('unlockModal').classList.add('hidden');
          } else {
            const pct = maxCounter > 0 ? Math.min(100, Math.round(((maxCounter - r.counter) / maxCounter) * 100)) : 5;
            $('unlockProgressBar').style.width = `${pct}%`;
            $('unlockCounterText').textContent = r.counter > 0
              ? `Keep holding… (${Math.max(1, Math.ceil(r.counter / 10))}s remaining)`
              : 'Hold both highlighted keys together…';
          }
        } catch {
          this._stopUnlockPolling();
        }
      }, 150);
    }

    _stopUnlockPolling() {
      if (this.state.unlockPollTimer) {
        clearInterval(this.state.unlockPollTimer);
        this.state.unlockPollTimer = null;
      }
    }

    async lockKeyboard() {
      if (!this.state.connected || !this.state.vialReady) return;
      try {
        this._stopMatrixPolling();
        await this.vial.lock();
        this.state.unlocked = false;
        this._renderUnlockHeader();
        this.toast('Keyboard locked.', 'info');
      } catch (err) {
        this.toast(`Lock failed: ${err.message}`, 'error');
      }
    }

    // ==================== MINI / SPLIT KEYBOARD RENDERER ====================
    _renderMiniKeyboard(container, { highlightSet = new Set(), pressedSet = new Set(), testedSet = new Set(), onClick = null, layerData = null, selectedKey = null } = {}) {
      if (!container) return;
      const layout = global.ErgoKeebKeycodes.EKCORNE_TB_LAYOUT;
      const KC = global.ErgoKeebKeycodes;
      container.innerHTML = '';

      const stage = document.createElement('div');
      stage.className = 'kb-stage';
      // 15 units wide, 4.75 units tall
      const unitPx = container.dataset.mini === '1' ? 30 : 54;
      const gap = container.dataset.mini === '1' ? 3 : 5;
      stage.style.width = `${15 * unitPx}px`;
      stage.style.height = `${4.85 * unitPx}px`;

      for (const k of layout.keys) {
        const w = (k.w || 1) * unitPx - gap;
        const h = (k.h || 1) * unitPx - gap;
        const keyId = `${k.r},${k.c}`;
        const code = layerData?.[k.r]?.[k.c] ?? 0;
        const disp = KC.keycodeToDisplay(code);

        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `kb-key kind-${disp.kind}`;
        if (selectedKey && selectedKey.r === k.r && selectedKey.c === k.c) btn.classList.add('selected');
        if (highlightSet.has(keyId)) btn.classList.add('unlock-target');
        if (testedSet.has(keyId)) btn.classList.add('tested');
        if (pressedSet.has(keyId)) btn.classList.add('pressed');

        btn.style.left = `${k.x * unitPx}px`;
        btn.style.top = `${k.y * unitPx}px`;
        btn.style.width = `${w}px`;
        btn.style.height = `${h}px`;
        btn.title = layerData ? `(${k.r},${k.c}) ${disp.qmk} [0x${code.toString(16).toUpperCase().padStart(4, '0')}]` : `Row ${k.r}, Col ${k.c}`;

        if (container.dataset.mini === '1') {
          btn.innerHTML = highlightSet.has(keyId) ? `<span class="kb-lbl">HOLD</span>` : `<span class="kb-sub">${k.r},${k.c}</span>`;
        } else {
          btn.innerHTML = `${disp.sub ? `<span class="kb-sub">${escapeHtml(disp.sub)}</span>` : ''}<span class="kb-lbl">${escapeHtml(disp.label || (code === 0 ? '·' : disp.qmk))}</span>`;
        }

        if (onClick) {
          btn.addEventListener('click', () => onClick(k.r, k.c));
        }
        stage.appendChild(btn);
      }
      container.appendChild(stage);
    }

    // ==================== KEYMAP TAB ====================
    renderKeymapTab() {
      const s = this.state;
      const KC = global.ErgoKeebKeycodes;

      // Layer tabs
      const layerBar = $('kmLayerTabs');
      if (layerBar) {
        layerBar.innerHTML = '';
        for (let l = 0; l < s.layerCount; l++) {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = `layer-tab-btn ${s.activeLayer === l ? 'active' : ''}`;
          btn.textContent = LAYER_NAMES[l] ? `L${l} · ${LAYER_NAMES[l]}` : `Layer ${l}`;
          btn.addEventListener('click', () => {
            s.activeLayer = l;
            this.renderKeymapTab();
          });
          layerBar.appendChild(btn);
        }
      }

      // View mode buttons
      $('btnKmViewVisual')?.classList.toggle('active', s.viewMode === 'visual');
      $('btnKmViewMatrix')?.classList.toggle('active', s.viewMode === 'matrix');

      // Keyboard canvas or raw matrix grid
      const canvasEl = $('kmKeyboardCanvas');
      const layerData = s.keymap[s.activeLayer] || [];
      if (canvasEl) {
        if (s.viewMode === 'visual') {
          this._renderMiniKeyboard(canvasEl, {
            layerData,
            selectedKey: s.selectedKey,
            onClick: (r, c) => {
              s.selectedKey = { r, c };
              this.renderKeymapTab();
            },
          });
        } else {
          canvasEl.innerHTML = '';
          const grid = document.createElement('div');
          grid.className = 'matrix-grid';
          grid.style.gridTemplateColumns = `44px repeat(${s.cols}, minmax(64px, 1fr))`;

          grid.appendChild(document.createElement('div'));
          for (let c = 0; c < s.cols; c++) {
            const hdr = document.createElement('div');
            hdr.className = 'matrix-hdr';
            hdr.textContent = `C${c}`;
            grid.appendChild(hdr);
          }
          for (let r = 0; r < s.rows; r++) {
            const rh = document.createElement('div');
            rh.className = 'matrix-hdr';
            rh.textContent = `R${r}`;
            grid.appendChild(rh);
            for (let c = 0; c < s.cols; c++) {
              const code = layerData?.[r]?.[c] ?? 0;
              const disp = KC.keycodeToDisplay(code);
              const cell = document.createElement('button');
              cell.type = 'button';
              cell.className = `matrix-cell kind-${disp.kind} ${s.selectedKey.r === r && s.selectedKey.c === c ? 'selected' : ''}`;
              cell.innerHTML = `${disp.sub ? `<span class="kb-sub">${escapeHtml(disp.sub)}</span>` : ''}<span class="kb-lbl">${escapeHtml(disp.label || '·')}</span>`;
              cell.title = `(${r},${c}) ${disp.qmk}`;
              cell.addEventListener('click', () => {
                s.selectedKey = { r, c };
                this.renderKeymapTab();
              });
              grid.appendChild(cell);
            }
          }
          canvasEl.appendChild(grid);
        }
      }

      // Selected key inspector
      const selCode = layerData?.[s.selectedKey.r]?.[s.selectedKey.c] ?? 0;
      const selDisp = KC.keycodeToDisplay(selCode);
      if ($('kmSelectedPos')) $('kmSelectedPos').textContent = `L${s.activeLayer} · Row ${s.selectedKey.r}, Col ${s.selectedKey.c}`;
      if ($('kmSelectedCode')) $('kmSelectedCode').textContent = `${selDisp.qmk} (0x${selCode.toString(16).toUpperCase().padStart(4, '0')})`;
      if ($('kmRawInput')) $('kmRawInput').value = selDisp.qmk;

      // Keycode picker
      this._renderInlineKeycodePicker($('kmPickerTabs'), $('kmPickerGrid'), s.pickerTab, s.pickerSearch,
        (tab) => { s.pickerTab = tab; this.renderKeymapTab(); },
        (code) => this.assignSelectedKey(code)
      );
    }

    async assignSelectedKey(code) {
      const s = this.state;
      const { r, c } = s.selectedKey;
      const kc = Number(code) & 0xFFFF;
      if (kc === 0x7C00 && !this.ensureUnlocked('assigning QK_BOOT')) return;

      if (!s.keymap[s.activeLayer]) return;
      s.keymap[s.activeLayer][r][c] = kc;
      this.renderKeymapTab();

      if (s.connected && s.vialReady) {
        try {
          await this.vial.setKeycode(s.activeLayer, r, c, kc);
          const disp = global.ErgoKeebKeycodes.keycodeToDisplay(kc);
          this.toast(`Updated L${s.activeLayer} (${r},${c}) → ${disp.qmk}`, 'success');
        } catch (err) {
          this.toast(`Failed to write keycode: ${err.message}`, 'error');
        }
      }
    }

    _renderInlineKeycodePicker(tabsEl, gridEl, activeTab, searchQuery, onTabChange, onPick) {
      const KC = global.ErgoKeebKeycodes;
      if (!tabsEl || !gridEl) return;

      const tabNames = Object.keys(KC.PICKER_TABS);
      tabsEl.innerHTML = '';
      for (const name of tabNames) {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = `kc-tab-btn ${!searchQuery && activeTab === name ? 'active' : ''}`;
        b.textContent = name;
        b.addEventListener('click', () => onTabChange(name));
        tabsEl.appendChild(b);
      }

      let codes = [];
      const q = String(searchQuery || '').trim().toLowerCase();
      if (q) {
        const seen = new Set();
        for (const list of Object.values(KC.PICKER_TABS)) {
          for (const code of list) {
            if (seen.has(code)) continue;
            seen.add(code);
            const d = KC.keycodeToDisplay(code);
            if (d.label.toLowerCase().includes(q) || d.qmk.toLowerCase().includes(q) || d.sub.toLowerCase().includes(q)) {
              codes.push(code);
            }
          }
        }
      } else {
        codes = KC.PICKER_TABS[activeTab] || [];
      }

      gridEl.innerHTML = '';
      for (const code of codes) {
        const d = KC.keycodeToDisplay(code);
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `kc-btn kind-${d.kind}`;
        btn.title = `${d.qmk} (0x${code.toString(16).toUpperCase().padStart(4, '0')})`;
        btn.innerHTML = `${d.sub ? `<span class="kb-sub">${escapeHtml(d.sub)}</span>` : ''}<span>${escapeHtml(d.label || d.qmk)}</span>`;
        btn.addEventListener('click', () => onPick(code));
        gridEl.appendChild(btn);
      }
    }

    // ==================== KEYCODE PICKER MODAL ====================
    openKeycodePicker({ title = 'Pick Keycode', currentCode = 0, onSelect }) {
      this.modalPickerCallback = onSelect;
      this.modalPickerSearch = '';
      $('kcModalTitle').textContent = title;
      $('kcModalSearch').value = '';
      $('kcModalRaw').value = currentCode ? global.ErgoKeebKeycodes.keycodeToDisplay(currentCode).qmk : '';
      $('kcPickerModal').classList.remove('hidden');
      this._renderModalPicker();
    }

    _renderModalPicker() {
      this._renderInlineKeycodePicker(
        $('kcModalTabs'),
        $('kcModalGrid'),
        this.modalPickerTab,
        this.modalPickerSearch,
        (tab) => { this.modalPickerTab = tab; this._renderModalPicker(); },
        (code) => {
          $('kcPickerModal').classList.add('hidden');
          if (this.modalPickerCallback) this.modalPickerCallback(code);
        }
      );
    }

    // ==================== COMBOS TAB ====================
    renderCombosTab() {
      const s = this.state;
      const listEl = $('comboSlotList');
      const editorEl = $('comboEditorBody');
      if (!listEl || !editorEl) return;

      $('comboCountBadge').textContent = `${s.combos.filter((c) => c.output && c.input.some(Boolean)).length} / ${s.combos.length} ACTIVE`;
      listEl.innerHTML = '';
      if (!s.combos.length) {
        listEl.innerHTML = '<div class="empty-note">Combos are disabled in this keyboard firmware.</div>';
        editorEl.innerHTML = '<div class="empty-note">No combo slots available.</div>';
        return;
      }

      s.combos.forEach((c, idx) => {
        const keys = c.input.filter(Boolean).map(formatKcShort);
        const active = keys.length > 0 && c.output;
        const item = document.createElement('button');
        item.type = 'button';
        item.className = `slot-item ${s.selectedCombo === idx ? 'active' : ''}`;
        item.innerHTML = `
          <span class="mono">Combo #${idx}</span>
          <span class="slot-summary ${active ? 'is-set' : ''}">${active ? `${escapeHtml(keys.join(' + '))} → ${escapeHtml(formatKcShort(c.output))}` : 'Empty'}</span>
        `;
        item.addEventListener('click', () => {
          s.selectedCombo = idx;
          this.renderCombosTab();
        });
        listEl.appendChild(item);
      });

      const cur = s.combos[s.selectedCombo] || s.combos[0];
      editorEl.innerHTML = `
        <div class="card-header">
          <div>
            <h3>Combo #${cur.index}</h3>
            <p class="card-desc" style="margin-bottom:0;">Press 2 to 4 trigger keys simultaneously to emit the output keycode.</p>
          </div>
          <div style="display:flex;gap:8px;">
            <button type="button" class="btn btn-sm btn-danger" id="btnComboClear">Clear Slot</button>
            <button type="button" class="btn btn-sm btn-emerald" id="btnComboSave">Save Combo</button>
          </div>
        </div>
        <div class="kc-field-grid">
          ${[0, 1, 2, 3].map((kIdx) => `
            <div class="kc-field">
              <label>Trigger Key ${kIdx + 1}</label>
              <div class="kc-pick-row">
                <button type="button" class="kc-pick-btn" data-combo-in="${kIdx}">${escapeHtml(formatKcShort(cur.input[kIdx]))}</button>
                <button type="button" class="btn btn-xs btn-ghost" data-combo-clear-in="${kIdx}" title="Clear">×</button>
              </div>
            </div>
          `).join('')}
        </div>
        <div class="divider"></div>
        <div class="kc-field" style="max-width:300px;">
          <label>Output Keycode</label>
          <div class="kc-pick-row">
            <button type="button" class="kc-pick-btn is-output" id="btnComboOut">${escapeHtml(formatKcShort(cur.output))}</button>
            <button type="button" class="btn btn-xs btn-ghost" id="btnComboClearOut" title="Clear">×</button>
          </div>
        </div>
      `;

      editorEl.querySelectorAll('[data-combo-in]').forEach((btn) => {
        const kIdx = Number(btn.dataset.comboIn);
        btn.addEventListener('click', () => {
          this.openKeycodePicker({
            title: `Combo #${cur.index} — Trigger Key ${kIdx + 1}`,
            currentCode: cur.input[kIdx],
            onSelect: (code) => { cur.input[kIdx] = code; this.renderCombosTab(); },
          });
        });
      });
      editorEl.querySelectorAll('[data-combo-clear-in]').forEach((btn) => {
        const kIdx = Number(btn.dataset.comboClearIn);
        btn.addEventListener('click', () => { cur.input[kIdx] = 0; this.renderCombosTab(); });
      });
      $('btnComboOut').addEventListener('click', () => {
        this.openKeycodePicker({
          title: `Combo #${cur.index} — Output Key`,
          currentCode: cur.output,
          onSelect: (code) => { cur.output = code; this.renderCombosTab(); },
        });
      });
      $('btnComboClearOut').addEventListener('click', () => { cur.output = 0; this.renderCombosTab(); });

      const saveCombo = async () => {
        if (cur.output === 0x7C00 && !this.ensureUnlocked('assigning QK_BOOT')) return;
        if (s.connected && s.vialReady) {
          try {
            await this.vial.setCombo(cur.index, cur);
            this.toast(`Saved Combo #${cur.index} to keyboard!`, 'success');
          } catch (err) {
            this.toast(`Save combo failed: ${err.message}`, 'error');
          }
        } else {
          this.toast(`Updated Combo #${cur.index} (Demo Mode).`, 'info');
        }
        this.renderCombosTab();
      };
      $('btnComboSave').addEventListener('click', saveCombo);
      $('btnComboClear').addEventListener('click', () => {
        cur.input = [0, 0, 0, 0];
        cur.output = 0;
        saveCombo();
      });
    }

    // ==================== TAP DANCE TAB ====================
    renderTapDanceTab() {
      const s = this.state;
      const listEl = $('tdSlotList');
      const editorEl = $('tdEditorBody');
      if (!listEl || !editorEl) return;

      $('tdCountBadge').textContent = `${s.tapDances.filter((t) => t.onTap || t.onHold || t.onDoubleTap || t.onTapHold).length} / ${s.tapDances.length} ACTIVE`;
      listEl.innerHTML = '';
      if (!s.tapDances.length) {
        listEl.innerHTML = '<div class="empty-note">Tap Dance is disabled in this firmware.</div>';
        editorEl.innerHTML = '<div class="empty-note">No Tap Dance slots available.</div>';
        return;
      }

      s.tapDances.forEach((td, idx) => {
        const active = td.onTap || td.onHold || td.onDoubleTap || td.onTapHold;
        const item = document.createElement('button');
        item.type = 'button';
        item.className = `slot-item ${s.selectedTapDance === idx ? 'active' : ''}`;
        item.innerHTML = `
          <span class="mono">TD(${idx})</span>
          <span class="slot-summary ${active ? 'is-set' : ''}">${active ? `${escapeHtml(formatKcShort(td.onTap))} / ${escapeHtml(formatKcShort(td.onHold))}` : 'Empty'}</span>
        `;
        item.addEventListener('click', () => {
          s.selectedTapDance = idx;
          this.renderTapDanceTab();
        });
        listEl.appendChild(item);
      });

      const cur = s.tapDances[s.selectedTapDance] || s.tapDances[0];
      const fields = [
        ['onTap', 'On Tap'],
        ['onHold', 'On Hold'],
        ['onDoubleTap', 'On Double Tap'],
        ['onTapHold', 'On Tap + Hold'],
      ];
      editorEl.innerHTML = `
        <div class="card-header">
          <div>
            <h3>Tap Dance TD(${cur.index})</h3>
            <p class="card-desc" style="margin-bottom:0;">Assign <code>TD(${cur.index})</code> to any key in the <strong>Keymap</strong> tab (under Macros &amp; TD).</p>
          </div>
          <div style="display:flex;gap:8px;">
            <button type="button" class="btn btn-sm btn-danger" id="btnTdClear">Clear</button>
            <button type="button" class="btn btn-sm btn-emerald" id="btnTdSave">Save Tap Dance</button>
          </div>
        </div>
        <div class="kc-field-grid">
          ${fields.map(([key, label]) => `
            <div class="kc-field">
              <label>${label}</label>
              <div class="kc-pick-row">
                <button type="button" class="kc-pick-btn" data-td-field="${key}">${escapeHtml(formatKcShort(cur[key]))}</button>
                <button type="button" class="btn btn-xs btn-ghost" data-td-clear="${key}" title="Clear">×</button>
              </div>
            </div>
          `).join('')}
        </div>
        <div class="divider"></div>
        <div class="form-group" style="max-width:240px;">
          <label for="tdTappingTerm">Tapping Term (ms)</label>
          <input type="number" id="tdTappingTerm" min="50" max="1000" step="10" value="${cur.tappingTerm || 200}" />
        </div>
      `;

      editorEl.querySelectorAll('[data-td-field]').forEach((btn) => {
        const field = btn.dataset.tdField;
        btn.addEventListener('click', () => {
          this.openKeycodePicker({
            title: `TD(${cur.index}) — ${field}`,
            currentCode: cur[field],
            onSelect: (code) => { cur[field] = code; this.renderTapDanceTab(); },
          });
        });
      });
      editorEl.querySelectorAll('[data-td-clear]').forEach((btn) => {
        const field = btn.dataset.tdClear;
        btn.addEventListener('click', () => { cur[field] = 0; this.renderTapDanceTab(); });
      });
      $('tdTappingTerm').addEventListener('change', (e) => {
        cur.tappingTerm = Math.max(50, Math.min(1000, Number(e.target.value) || 200));
      });

      const saveTd = async () => {
        cur.tappingTerm = Math.max(50, Math.min(1000, Number($('tdTappingTerm').value) || 200));
        if ([cur.onTap, cur.onHold, cur.onDoubleTap, cur.onTapHold].includes(0x7C00) && !this.ensureUnlocked('assigning QK_BOOT')) return;
        if (s.connected && s.vialReady) {
          try {
            await this.vial.setTapDance(cur.index, cur);
            this.toast(`Saved TD(${cur.index}) to keyboard!`, 'success');
          } catch (err) {
            this.toast(`Save Tap Dance failed: ${err.message}`, 'error');
          }
        } else {
          this.toast(`Updated TD(${cur.index}) (Demo Mode).`, 'info');
        }
        this.renderTapDanceTab();
      };
      $('btnTdSave').addEventListener('click', saveTd);
      $('btnTdClear').addEventListener('click', () => {
        cur.onTap = 0; cur.onHold = 0; cur.onDoubleTap = 0; cur.onTapHold = 0; cur.tappingTerm = 200;
        saveTd();
      });
    }

    // ==================== MACROS TAB ====================
    _calcMacroBytes() {
      const { serializeMacroActions } = global.VialMacroCodec;
      let total = 0;
      for (const m of this.state.macros) {
        total += serializeMacroActions(m).length + 1;
      }
      return total;
    }

    renderMacrosTab() {
      const s = this.state;
      const listEl = $('macroSlotList');
      const editorEl = $('macroEditorBody');
      if (!listEl || !editorEl) return;

      const used = this._calcMacroBytes();
      const max = Math.max(1, s.macroBufferSize || 512);
      const pct = Math.min(100, Math.round((used / max) * 100));
      $('macroMemoryText').textContent = `${used} / ${s.macroBufferSize} bytes (${pct}%)`;
      $('macroMemoryBar').style.width = `${pct}%`;
      $('macroMemoryBar').classList.toggle('over', used > s.macroBufferSize);

      listEl.innerHTML = '';
      if (!s.macros.length) {
        listEl.innerHTML = '<div class="empty-note">Macros unavailable on this keyboard.</div>';
        editorEl.innerHTML = '';
        return;
      }

      s.macros.forEach((actions, idx) => {
        const item = document.createElement('button');
        item.type = 'button';
        item.className = `slot-item ${s.selectedMacro === idx ? 'active' : ''}`;
        const summary = actions.length
          ? actions.map((a) => (a.type === 'text' ? `"${a.value.slice(0, 14)}"` : a.type === 'delay' ? `${a.ms}ms` : `${a.type}:${formatKcShort(a.keycode)}`)).join(' · ')
          : 'Empty';
        item.innerHTML = `
          <span class="mono">M${idx}</span>
          <span class="slot-summary ${actions.length ? 'is-set' : ''}">${escapeHtml(summary)}</span>
        `;
        item.addEventListener('click', () => {
          s.selectedMacro = idx;
          this.renderMacrosTab();
        });
        listEl.appendChild(item);
      });

      const cur = s.macros[s.selectedMacro] || [];
      editorEl.innerHTML = `
        <div class="card-header">
          <div>
            <h3>Macro M${s.selectedMacro}</h3>
            <p class="card-desc" style="margin-bottom:0;">Assign <code>M${s.selectedMacro}</code> in the <strong>Keymap</strong> tab. Saving macros requires the keyboard to be unlocked.</p>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <button type="button" class="btn btn-sm btn-danger" id="btnMacroClear">Clear M${s.selectedMacro}</button>
            <button type="button" class="btn btn-sm btn-emerald" id="btnMacroSaveAll">Save All Macros</button>
          </div>
        </div>

        <div class="macro-add-bar">
          <button type="button" class="btn btn-xs btn-secondary" data-madd="text">+ Type Text</button>
          <button type="button" class="btn btn-xs btn-secondary" data-madd="tap">+ Tap Key</button>
          <button type="button" class="btn btn-xs btn-secondary" data-madd="down">+ Key Down</button>
          <button type="button" class="btn btn-xs btn-secondary" data-madd="up">+ Key Up</button>
          <button type="button" class="btn btn-xs btn-secondary" data-madd="delay">+ Delay (ms)</button>
        </div>

        <div id="macroActionList" class="macro-action-list"></div>
      `;

      const actList = $('macroActionList');
      if (!cur.length) {
        actList.innerHTML = '<div class="empty-note">No actions yet. Click "+ Type Text" or "+ Tap Key" above to build this macro.</div>';
      } else {
        cur.forEach((act, aIdx) => {
          const row = document.createElement('div');
          row.className = 'macro-row';
          const badge = { text: 'TEXT', tap: 'TAP', down: 'DOWN', up: 'UP', delay: 'DELAY' }[act.type] || act.type;
          let controlHtml = '';
          if (act.type === 'text') {
            controlHtml = `<input type="text" class="macro-text-input" value="${escapeHtml(act.value || '')}" placeholder="ASCII text to type…" />`;
          } else if (act.type === 'delay') {
            controlHtml = `<input type="number" class="macro-delay-input" min="0" max="64000" step="10" value="${Number(act.ms) || 50}" /> <span class="half-meta">ms</span>`;
          } else {
            controlHtml = `<button type="button" class="kc-pick-btn macro-kc-btn">${escapeHtml(formatKcShort(act.keycode))}</button>`;
          }

          row.innerHTML = `
            <span class="pill pill-cyan">${badge}</span>
            <div class="macro-ctrl">${controlHtml}</div>
            <div class="macro-row-btns">
              <button type="button" class="btn btn-xs btn-ghost m-up" ${aIdx === 0 ? 'disabled' : ''}>↑</button>
              <button type="button" class="btn btn-xs btn-ghost m-dn" ${aIdx === cur.length - 1 ? 'disabled' : ''}>↓</button>
              <button type="button" class="btn btn-xs btn-danger m-del">×</button>
            </div>
          `;

          const txt = row.querySelector('.macro-text-input');
          if (txt) {
            txt.addEventListener('input', (e) => {
              act.value = e.target.value;
              const u = this._calcMacroBytes();
              $('macroMemoryText').textContent = `${u} / ${s.macroBufferSize} bytes (${Math.min(100, Math.round((u / max) * 100))}%)`;
            });
          }
          const delIn = row.querySelector('.macro-delay-input');
          if (delIn) delIn.addEventListener('change', (e) => { act.ms = Number(e.target.value) || 0; });
          const kcBtn = row.querySelector('.macro-kc-btn');
          if (kcBtn) {
            kcBtn.addEventListener('click', () => {
              this.openKeycodePicker({
                title: `Macro M${s.selectedMacro} — Action #${aIdx + 1} (${badge})`,
                currentCode: act.keycode,
                onSelect: (code) => { act.keycode = code; this.renderMacrosTab(); },
              });
            });
          }
          row.querySelector('.m-up').addEventListener('click', () => {
            [cur[aIdx - 1], cur[aIdx]] = [cur[aIdx], cur[aIdx - 1]];
            this.renderMacrosTab();
          });
          row.querySelector('.m-dn').addEventListener('click', () => {
            [cur[aIdx + 1], cur[aIdx]] = [cur[aIdx], cur[aIdx + 1]];
            this.renderMacrosTab();
          });
          row.querySelector('.m-del').addEventListener('click', () => {
            cur.splice(aIdx, 1);
            this.renderMacrosTab();
          });
          actList.appendChild(row);
        });
      }

      editorEl.querySelectorAll('[data-madd]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const t = btn.dataset.madd;
          if (t === 'text') cur.push({ type: 'text', value: '' });
          else if (t === 'delay') cur.push({ type: 'delay', ms: 50 });
          else cur.push({ type: t, keycode: 0x0028 });
          this.renderMacrosTab();
        });
      });

      $('btnMacroClear').addEventListener('click', () => {
        s.macros[s.selectedMacro] = [];
        this.renderMacrosTab();
      });

      $('btnMacroSaveAll').addEventListener('click', async () => {
        if (!this.ensureUnlocked('saving macros')) return;
        const usedNow = this._calcMacroBytes();
        if (usedNow > s.macroBufferSize) {
          this.toast(`Macros exceed ${s.macroBufferSize} byte buffer (${usedNow} bytes).`, 'error');
          return;
        }
        if (s.connected && s.vialReady) {
          try {
            await this.vial.saveAllMacros(s.macros, s.macroBufferSize);
            this.toast(`Saved all macros to keyboard (${usedNow} / ${s.macroBufferSize} bytes)!`, 'success');
          } catch (err) {
            this.toast(`Save macros failed: ${err.message}`, 'error');
          }
        } else {
          this.toast(`Macros validated (${usedNow} / ${s.macroBufferSize} bytes, Demo Mode).`, 'info');
        }
        this.renderMacrosTab();
      });
    }

    // ==================== KEY OVERRIDES TAB ====================
    renderKeyOverridesTab() {
      const s = this.state;
      const listEl = $('koSlotList');
      const editorEl = $('koEditorBody');
      if (!listEl || !editorEl) return;

      $('koCountBadge').textContent = `${s.keyOverrides.filter((k) => (k.options & 0x80) && k.trigger && k.replacement).length} / ${s.keyOverrides.length} ENABLED`;
      listEl.innerHTML = '';
      if (!s.keyOverrides.length) {
        listEl.innerHTML = '<div class="empty-note">Key Overrides disabled in firmware.</div>';
        editorEl.innerHTML = '<div class="empty-note">No Key Override slots available.</div>';
        return;
      }

      s.keyOverrides.forEach((ko, idx) => {
        const enabled = (ko.options & 0x80) !== 0 && ko.trigger && ko.replacement;
        const item = document.createElement('button');
        item.type = 'button';
        item.className = `slot-item ${s.selectedKeyOverride === idx ? 'active' : ''}`;
        item.innerHTML = `
          <span class="mono">Override #${idx}</span>
          <span class="slot-summary ${enabled ? 'is-set' : ''}">${ko.trigger && ko.replacement ? `${enabled ? '● ' : '○ '}${escapeHtml(formatKcShort(ko.trigger))} → ${escapeHtml(formatKcShort(ko.replacement))}` : 'Empty'}</span>
        `;
        item.addEventListener('click', () => {
          s.selectedKeyOverride = idx;
          this.renderKeyOverridesTab();
        });
        listEl.appendChild(item);
      });

      const cur = s.keyOverrides[s.selectedKeyOverride] || s.keyOverrides[0];
      const modChecks = (field, title) => `
        <div class="ko-group">
          <div class="ko-group-title">${title}</div>
          <div class="bit-grid">
            ${MOD_BITS.map((m) => `
              <label class="bit-chip">
                <input type="checkbox" data-ko-mod="${field}" data-bit="${m.bit}" ${(cur[field] & m.bit) ? 'checked' : ''} />
                <span>${m.label}</span>
              </label>
            `).join('')}
          </div>
        </div>
      `;

      editorEl.innerHTML = `
        <div class="card-header">
          <div>
            <h3>Key Override #${cur.index}</h3>
            <p class="card-desc" style="margin-bottom:0;">Remap a key when specific modifiers are held (e.g. Shift + Backspace → Delete).</p>
          </div>
          <div style="display:flex;gap:8px;">
            <button type="button" class="btn btn-sm btn-danger" id="btnKoClear">Clear</button>
            <button type="button" class="btn btn-sm btn-emerald" id="btnKoSave">Save Override</button>
          </div>
        </div>

        <div class="kc-field-grid" style="grid-template-columns:repeat(2,minmax(0,1fr));">
          <div class="kc-field">
            <label>Trigger Key</label>
            <div class="kc-pick-row">
              <button type="button" class="kc-pick-btn" id="btnKoTrigger">${escapeHtml(formatKcShort(cur.trigger))}</button>
              <button type="button" class="btn btn-xs btn-ghost" id="btnKoClearTrigger">×</button>
            </div>
          </div>
          <div class="kc-field">
            <label>Replacement Key</label>
            <div class="kc-pick-row">
              <button type="button" class="kc-pick-btn is-output" id="btnKoRepl">${escapeHtml(formatKcShort(cur.replacement))}</button>
              <button type="button" class="btn btn-xs btn-ghost" id="btnKoClearRepl">×</button>
            </div>
          </div>
        </div>

        <div class="ko-group">
          <div class="ko-group-title">Active Layers</div>
          <div class="bit-grid">
            ${Array.from({ length: s.layerCount }, (_, l) => `
              <label class="bit-chip">
                <input type="checkbox" data-ko-layer="${l}" ${(cur.layers & (1 << l)) ? 'checked' : ''} />
                <span>L${l}</span>
              </label>
            `).join('')}
          </div>
        </div>

        ${modChecks('triggerMods', 'Trigger Modifiers (must be held)')}
        ${modChecks('negativeMods', 'Negative Modifiers (must NOT be held)')}
        ${modChecks('suppressedMods', 'Suppressed Modifiers (stripped from output)')}

        <div class="ko-group">
          <div class="ko-group-title">Options</div>
          <div class="toggle-grid">
            ${KO_OPTION_BITS.map((o) => `
              <label class="toggle-row">
                <span>${o.label}</span>
                <input type="checkbox" data-ko-opt="${o.bit}" ${(cur.options & o.bit) ? 'checked' : ''} />
              </label>
            `).join('')}
          </div>
        </div>
      `;

      $('btnKoTrigger').addEventListener('click', () => {
        this.openKeycodePicker({
          title: `Key Override #${cur.index} — Trigger Key`,
          currentCode: cur.trigger,
          onSelect: (code) => { cur.trigger = code; this.renderKeyOverridesTab(); },
        });
      });
      $('btnKoRepl').addEventListener('click', () => {
        this.openKeycodePicker({
          title: `Key Override #${cur.index} — Replacement Key`,
          currentCode: cur.replacement,
          onSelect: (code) => { cur.replacement = code; this.renderKeyOverridesTab(); },
        });
      });
      $('btnKoClearTrigger').addEventListener('click', () => { cur.trigger = 0; this.renderKeyOverridesTab(); });
      $('btnKoClearRepl').addEventListener('click', () => { cur.replacement = 0; this.renderKeyOverridesTab(); });

      editorEl.querySelectorAll('[data-ko-layer]').forEach((cb) => {
        cb.addEventListener('change', () => {
          const bit = 1 << Number(cb.dataset.koLayer);
          cur.layers = cb.checked ? (cur.layers | bit) : (cur.layers & ~bit);
        });
      });
      editorEl.querySelectorAll('[data-ko-mod]').forEach((cb) => {
        cb.addEventListener('change', () => {
          const f = cb.dataset.koMod;
          const bit = Number(cb.dataset.bit);
          cur[f] = cb.checked ? (cur[f] | bit) : (cur[f] & ~bit);
        });
      });
      editorEl.querySelectorAll('[data-ko-opt]').forEach((cb) => {
        cb.addEventListener('change', () => {
          const bit = Number(cb.dataset.koOpt);
          cur.options = cb.checked ? (cur.options | bit) : (cur.options & ~bit);
        });
      });

      const saveKo = async () => {
        if (cur.replacement === 0x7C00 && !this.ensureUnlocked('assigning QK_BOOT')) return;
        if (s.connected && s.vialReady) {
          try {
            await this.vial.setKeyOverride(cur.index, cur);
            this.toast(`Saved Key Override #${cur.index} to keyboard!`, 'success');
          } catch (err) {
            this.toast(`Save override failed: ${err.message}`, 'error');
          }
        } else {
          this.toast(`Updated Key Override #${cur.index} (Demo Mode).`, 'info');
        }
        this.renderKeyOverridesTab();
      };
      $('btnKoSave').addEventListener('click', saveKo);
      $('btnKoClear').addEventListener('click', () => {
        cur.trigger = 0; cur.replacement = 0; cur.layers = 0xFFFF;
        cur.triggerMods = 0; cur.negativeMods = 0; cur.suppressedMods = 0; cur.options = 0;
        saveKo();
      });
    }

    // ==================== LIGHTING (VIALRGB) TAB ====================
    renderLightingTab() {
      const s = this.state;
      const effSelect = $('rgbEffectSelect');
      if (!effSelect) return;

      $('rgbUnsupportedNote').classList.toggle('hidden', s.hasVialRgb);
      $('rgbControlsWrap').classList.toggle('hidden', !s.hasVialRgb);
      if (!s.hasVialRgb) return;

      const effects = global.ErgoKeebKeycodes.VIALRGB_EFFECTS;
      const list = s.rgb.supported && s.rgb.supported.length ? s.rgb.supported : Object.keys(effects).map(Number);
      effSelect.innerHTML = list.map((id) =>
        `<option value="${id}" ${id === s.rgb.effect ? 'selected' : ''}>${id}: ${effects[id] || 'Effect #' + id}</option>`
      ).join('');

      $('rgbBrightness').max = String(s.rgb.maxBrightness || 255);
      $('rgbBrightness').value = String(Math.min(s.rgb.val, s.rgb.maxBrightness || 255));
      $('valRgbBrightness').textContent = `${s.rgb.val} / ${s.rgb.maxBrightness || 255}`;

      $('rgbSpeed').value = String(s.rgb.speed);
      $('valRgbSpeed').textContent = String(s.rgb.speed);

      $('rgbHue').value = String(s.rgb.hue);
      $('valRgbHue').textContent = String(s.rgb.hue);

      $('rgbSat').value = String(s.rgb.sat);
      $('valRgbSat').textContent = String(s.rgb.sat);

      const cssColor = hsv255ToRgbCss(s.rgb.hue, s.rgb.sat, s.rgb.val);
      $('rgbColorSwatch').style.background = cssColor;
      $('rgbColorSwatch').style.boxShadow = `0 0 24px ${cssColor}`;
      $('btnRgbSave').disabled = !(s.connected && s.vialReady);
    }

    _scheduleRgbSync() {
      const s = this.state;
      this.renderLightingTab();
      if (!s.connected || !s.vialReady || !s.hasVialRgb) return;
      clearTimeout(s.rgbSyncTimer);
      s.rgbSyncTimer = setTimeout(async () => {
        try {
          await this.vial.setVialRgbMode(s.rgb);
        } catch (err) {
          this.toast(`RGB update failed: ${err.message}`, 'error');
        }
      }, 50);
    }

    // ==================== QMK SETTINGS TAB ====================
    renderQmkSettingsTab() {
      const s = this.state;
      const container = $('qmkSettingsContainer');
      if (!container) return;

      const defs = global.ErgoKeebKeycodes.QMK_SETTINGS_DEFS.filter((d) => s.supportedQsids.has(d.qsid));
      $('btnQmkReset').disabled = !(s.connected && s.vialReady);

      if (!defs.length) {
        container.innerHTML = '<div class="card"><div class="empty-note">QMK Settings are not enabled in this keyboard firmware.</div></div>';
        return;
      }

      const groups = new Map();
      for (const d of defs) {
        if (!groups.has(d.group)) groups.set(d.group, []);
        groups.get(d.group).push(d);
      }

      container.innerHTML = '';
      for (const [groupName, items] of groups.entries()) {
        const card = document.createElement('div');
        card.className = 'card';
        card.innerHTML = `<div class="card-header"><h2>${escapeHtml(groupName)}</h2></div><div class="qmk-list"></div>`;
        const list = card.querySelector('.qmk-list');

        for (const def of items) {
          const val = s.qmkSettings[def.qsid];
          const row = document.createElement('div');
          row.className = 'qmk-row';
          if (def.type === 'bool') {
            row.innerHTML = `
              <div>
                <div class="qmk-title">${escapeHtml(def.title)}</div>
                <div class="qmk-desc">${escapeHtml(def.desc)}</div>
              </div>
              <input type="checkbox" ${val ? 'checked' : ''} />
            `;
            row.querySelector('input').addEventListener('change', (e) => {
              this._updateQmkSetting(def, e.target.checked);
            });
          } else {
            row.innerHTML = `
              <div>
                <div class="qmk-title">${escapeHtml(def.title)}</div>
                <div class="qmk-desc">${escapeHtml(def.desc)}</div>
              </div>
              <input type="number" min="${def.min ?? 0}" max="${def.max ?? 65535}" value="${val ?? 0}" style="width:96px;" />
            `;
            row.querySelector('input').addEventListener('change', (e) => {
              this._updateQmkSetting(def, Number(e.target.value) || 0);
            });
          }
          list.appendChild(row);
        }
        container.appendChild(card);
      }
    }

    async _updateQmkSetting(def, value) {
      const s = this.state;
      s.qmkSettings[def.qsid] = value;
      if (s.connected && s.vialReady) {
        try {
          await this.vial.setQmkSetting(def.qsid, def.type, value);
          this.toast(`Updated ${def.title} → ${value}`, 'success');
        } catch (err) {
          this.toast(`QMK setting failed: ${err.message}`, 'error');
        }
      }
    }

    // ==================== LIVE MATRIX TESTER ====================
    renderMatrixTester() {
      const s = this.state;
      const el = $('matrixTesterCanvas');
      if (!el) return;

      const btn = $('btnMatrixToggle');
      if (btn) {
        btn.textContent = s.matrixPolling ? 'Stop Live Matrix Poll' : 'Start Live Matrix Poll (WebHID)';
        btn.className = `btn btn-sm ${s.matrixPolling ? 'btn-danger' : 'btn-primary'}`;
      }
      if ($('matrixTestedCount')) {
        $('matrixTestedCount').textContent = `${s.testedKeys.size} / ${global.ErgoKeebKeycodes.EKCORNE_TB_LAYOUT.keys.length} keys verified`;
      }

      this._renderMiniKeyboard(el, {
        layerData: s.keymap[0],
        pressedSet: s.pressedKeys,
        testedSet: s.testedKeys,
      });
    }

    toggleMatrixPolling() {
      if (this.state.matrixPolling) {
        this._stopMatrixPolling();
        return;
      }
      if (this.state.connected && this.state.vialReady) {
        if (!this.ensureUnlocked('the hardware switch matrix tester')) return;
        this.state.matrixPolling = true;
        this.renderMatrixTester();
        this.state.matrixTimer = setInterval(async () => {
          if (!this.state.connected || !this.state.matrixPolling) {
            this._stopMatrixPolling();
            return;
          }
          try {
            const pressed = await this.vial.getMatrixState(this.state.rows, this.state.cols);
            this.state.pressedKeys = new Set(pressed);
            pressed.forEach((k) => this.state.testedKeys.add(k));
            this.renderMatrixTester();
          } catch {
            this._stopMatrixPolling();
          }
        }, 65);
      } else {
        this.toast('Demo mode: type on your keyboard to test keys locally, or connect via WebHID for raw switch matrix polling.', 'info');
      }
    }

    _stopMatrixPolling() {
      this.state.matrixPolling = false;
      if (this.state.matrixTimer) {
        clearInterval(this.state.matrixTimer);
        this.state.matrixTimer = null;
      }
      this.state.pressedKeys.clear();
      this.renderMatrixTester();
    }

    // ==================== EXPORT / IMPORT VIAL BACKUP ====================
    exportVialBackup() {
      const s = this.state;
      const payload = {
        format: 'ergokeeb-vial-backup-v1',
        exportedAt: new Date().toISOString(),
        uid: s.uid,
        rows: s.rows,
        cols: s.cols,
        layerCount: s.layerCount,
        keymap: s.keymap,
        combos: s.combos,
        tapDances: s.tapDances,
        keyOverrides: s.keyOverrides,
        macros: s.macros,
        rgb: s.rgb,
        qmkSettings: s.qmkSettings,
      };
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'ergokeeb-vial-layout.json';
      a.click();
      URL.revokeObjectURL(a.href);
      this.toast('Exported full Vial layout backup JSON!', 'success');
    }

    async importVialBackup(file) {
      const s = this.state;
      try {
        const data = JSON.parse(await file.text());
        if (!Array.isArray(data.keymap)) throw new Error('Missing keymap array in backup file.');

        if (s.connected && s.vialReady) {
          if (!confirm('Restore this Vial backup onto your connected keyboard? This will overwrite keymap, combos, tap dance, and key overrides.')) return;
          for (let l = 0; l < Math.min(s.layerCount, data.keymap.length); l++) {
            for (let r = 0; r < Math.min(s.rows, data.keymap[l].length); r++) {
              for (let c = 0; c < Math.min(s.cols, data.keymap[l][r].length); c++) {
                const newKc = data.keymap[l][r][c] & 0xFFFF;
                if (s.keymap[l][r][c] !== newKc) {
                  await this.vial.setKeycode(l, r, c, newKc);
                  s.keymap[l][r][c] = newKc;
                }
              }
            }
          }
          if (Array.isArray(data.combos)) {
            for (let i = 0; i < Math.min(s.combos.length, data.combos.length); i++) {
              await this.vial.setCombo(i, data.combos[i]);
              s.combos[i] = { ...data.combos[i], index: i };
            }
          }
          if (Array.isArray(data.tapDances)) {
            for (let i = 0; i < Math.min(s.tapDances.length, data.tapDances.length); i++) {
              await this.vial.setTapDance(i, data.tapDances[i]);
              s.tapDances[i] = { ...data.tapDances[i], index: i };
            }
          }
          if (Array.isArray(data.keyOverrides)) {
            for (let i = 0; i < Math.min(s.keyOverrides.length, data.keyOverrides.length); i++) {
              await this.vial.setKeyOverride(i, data.keyOverrides[i]);
              s.keyOverrides[i] = { ...data.keyOverrides[i], index: i };
            }
          }
          if (Array.isArray(data.macros) && s.unlocked && s.macroBufferSize > 0) {
            s.macros = data.macros.slice(0, s.macroCount);
            await this.vial.saveAllMacros(s.macros, s.macroBufferSize);
          }
          this.toast('Restored Vial backup to keyboard!', 'success');
        } else {
          s.keymap = data.keymap;
          if (Array.isArray(data.combos)) s.combos = data.combos;
          if (Array.isArray(data.tapDances)) s.tapDances = data.tapDances;
          if (Array.isArray(data.keyOverrides)) s.keyOverrides = data.keyOverrides;
          if (Array.isArray(data.macros)) s.macros = data.macros;
          this.toast('Loaded Vial backup into Demo Mode preview!', 'success');
        }
        this.renderAll();
      } catch (err) {
        this.toast(`Import failed: ${err.message}`, 'error');
      }
    }

    // ==================== EVENT BINDING ====================
    _bindEvents() {
      // Unlock / Lock header toggle
      $('btnUnlockToggle')?.addEventListener('click', () => {
        if (this.state.unlocked) this.lockKeyboard();
        else this.startUnlockFlow();
      });
      $('btnCloseUnlockModal')?.addEventListener('click', () => {
        this._stopUnlockPolling();
        $('unlockModal').classList.add('hidden');
      });

      // Keymap view toggle & reload
      $('btnKmViewVisual')?.addEventListener('click', () => { this.state.viewMode = 'visual'; this.renderKeymapTab(); });
      $('btnKmViewMatrix')?.addEventListener('click', () => { this.state.viewMode = 'matrix'; this.renderKeymapTab(); });
      $('btnKmReload')?.addEventListener('click', async () => {
        if (!this.state.connected) return this.toast('Connect a keyboard first.', 'info');
        await this.loadAllVialData();
        this.renderAll();
      });
      $('btnKmExportBackup')?.addEventListener('click', () => this.exportVialBackup());
      $('btnKmImportBackup')?.addEventListener('click', () => $('kmImportInput').click());
      $('kmImportInput')?.addEventListener('change', (e) => {
        const f = e.target.files?.[0];
        if (f) this.importVialBackup(f);
        e.target.value = '';
      });

      // Keymap quick actions & builders
      $('btnKmClearNo')?.addEventListener('click', () => this.assignSelectedKey(0x0000));
      $('btnKmSetTrns')?.addEventListener('click', () => this.assignSelectedKey(0x0001));
      $('btnKmApplyRaw')?.addEventListener('click', () => {
        const parsed = global.ErgoKeebKeycodes.parseKeycodeString($('kmRawInput').value);
        if (parsed === null) return this.toast('Unrecognized QMK keycode or hex (try KC_A, LT(1,KC_SPC), 0x0004).', 'error');
        this.assignSelectedKey(parsed);
      });
      $('kmRawInput')?.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') $('btnKmApplyRaw').click();
      });
      $('kmPickerSearch')?.addEventListener('input', (e) => {
        this.state.pickerSearch = e.target.value;
        this.renderKeymapTab();
      });

      // LT & MT quick builders
      $('btnApplyLT')?.addEventListener('click', () => {
        const layer = Number($('kmLtLayer').value) & 0x0F;
        const base = global.ErgoKeebKeycodes.parseKeycodeString($('kmLtKey').value);
        if (base === null || base > 0xFF) return this.toast('Choose a basic keycode for Layer-Tap (e.g. KC_SPC, KC_ENT, KC_TAB).', 'error');
        this.assignSelectedKey(0x4000 | (layer << 8) | (base & 0xFF));
      });
      $('btnApplyMT')?.addEventListener('click', () => {
        const mod5 = Number($('kmMtMod').value) & 0x1F;
        const base = global.ErgoKeebKeycodes.parseKeycodeString($('kmMtKey').value);
        if (base === null || base > 0xFF) return this.toast('Choose a basic keycode for Mod-Tap (e.g. KC_A, KC_F, KC_J).', 'error');
        this.assignSelectedKey(0x2000 | (mod5 << 8) | (base & 0xFF));
      });

      // Keycode Picker Modal events
      $('btnCloseKcModal')?.addEventListener('click', () => $('kcPickerModal').classList.add('hidden'));
      $('kcPickerModal')?.addEventListener('click', (e) => {
        if (e.target === $('kcPickerModal')) $('kcPickerModal').classList.add('hidden');
      });
      $('kcModalSearch')?.addEventListener('input', (e) => {
        this.modalPickerSearch = e.target.value;
        this._renderModalPicker();
      });
      $('btnKcModalApplyRaw')?.addEventListener('click', () => {
        const parsed = global.ErgoKeebKeycodes.parseKeycodeString($('kcModalRaw').value);
        if (parsed === null) return this.toast('Invalid QMK keycode or hex.', 'error');
        $('kcPickerModal').classList.add('hidden');
        if (this.modalPickerCallback) this.modalPickerCallback(parsed);
      });

      // Lighting controls
      $('rgbEffectSelect')?.addEventListener('change', (e) => {
        this.state.rgb.effect = Number(e.target.value);
        this._scheduleRgbSync();
      });
      $('rgbBrightness')?.addEventListener('input', (e) => {
        this.state.rgb.val = Number(e.target.value);
        this._scheduleRgbSync();
      });
      $('rgbSpeed')?.addEventListener('input', (e) => {
        this.state.rgb.speed = Number(e.target.value);
        this._scheduleRgbSync();
      });
      $('rgbHue')?.addEventListener('input', (e) => {
        this.state.rgb.hue = Number(e.target.value);
        this._scheduleRgbSync();
      });
      $('rgbSat')?.addEventListener('input', (e) => {
        this.state.rgb.sat = Number(e.target.value);
        this._scheduleRgbSync();
      });
      $('btnRgbSave')?.addEventListener('click', async () => {
        if (!this.state.connected || !this.state.vialReady) return;
        try {
          await this.vial.saveVialRgb();
          this.toast('Lighting settings saved to keyboard EEPROM!', 'success');
        } catch (err) {
          this.toast(`Save lighting failed: ${err.message}`, 'error');
        }
      });

      // QMK Settings reset
      $('btnQmkReset')?.addEventListener('click', async () => {
        if (!this.state.connected || !this.state.vialReady) return;
        if (!confirm('Reset all QMK Settings (Tapping Term, Combo Term, etc.) back to defaults?')) return;
        try {
          await this.vial.resetQmkSettings();
          await this.loadAllVialData();
          this.renderAll();
          this.toast('QMK Settings reset to factory defaults!', 'success');
        } catch (err) {
          this.toast(`Reset QMK settings failed: ${err.message}`, 'error');
        }
      });

      // Matrix tester controls & local keyboard fallback
      $('btnMatrixToggle')?.addEventListener('click', () => this.toggleMatrixPolling());
      $('btnMatrixReset')?.addEventListener('click', () => {
        this.state.testedKeys.clear();
        this.state.pressedKeys.clear();
        this.renderMatrixTester();
      });

      const matchBrowserKey = (codeStr, down) => {
        const testerTab = $('tab-tester');
        if (!testerTab || testerTab.classList.contains('hidden') || this.state.matrixPolling) return;
        const kc = KEY_CODE_TO_KC[codeStr];
        if (!kc) return;
        const l0 = this.state.keymap[0];
        if (!l0) return;
        for (let r = 0; r < l0.length; r++) {
          for (let c = 0; c < l0[r].length; c++) {
            if ((l0[r][c] & 0xFF) === kc) {
              const id = `${r},${c}`;
              if (down) {
                this.state.pressedKeys.add(id);
                this.state.testedKeys.add(id);
              } else {
                this.state.pressedKeys.delete(id);
              }
            }
          }
        }
        this.renderMatrixTester();
      };
      window.addEventListener('keydown', (e) => matchBrowserKey(e.code, true));
      window.addEventListener('keyup', (e) => matchBrowserKey(e.code, false));
    }
  }

  global.ErgoKeebVialUI = new ErgoKeebVialUI();
})(window);
