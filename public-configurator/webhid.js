// ErgoKeeb Live WebHID Protocol Client (v2 — Universal QMK/Vial + ErgoKeeb 0xE0)
// Connects to any QMK/Vial Raw HID keyboard (usagePage 0xFF60, usage 0x61),
// automatically probes ErgoKeeb 0xE0 trackball HID without delay, and shares a
// serialized packet queue with VialClient.

(function (global) {
  const CMD_ID = 0xE0;
  const VIA_UNHANDLED = 0xFF;
  const SUBCMD = {
    GET_INFO: 0x01,
    GET_CORE_CONFIG: 0x02,
    SET_CORE_CONFIG: 0x03,
    GET_LAYER_MODES: 0x04,
    SET_LAYER_MODES: 0x05,
    SAVE_EEPROM: 0x06,
    RESET_DEFAULTS: 0x07,
    GET_LAYER_RGB: 0x08,
    SET_LAYER_RGB: 0x09,
    GET_LAYER_CPI: 0x0A,
    SET_LAYER_CPI: 0x0B,
    GET_CAD_CONFIG: 0x0C,
    SET_CAD_CONFIG: 0x0D,
    GET_ORIENT: 0x0E,
    SET_ORIENT: 0x0F,
    SET_DISPLAY_CFG: 0x10,
    WRITE_DISPLAY_CHUNK: 0x11,
    CLEAR_DISPLAY_MEDIA: 0x12,
  };

  const MODE_TO_NUM = { cursor: 0, scroll: 1, both: 2, disabled: 3, arrows: 4, cad_orbit: 5, cad_pan: 6, cad_orbit_only: 7, inherit: 0xFF };
  const NUM_TO_MODE = { 0: 'cursor', 1: 'scroll', 2: 'both', 3: 'disabled', 4: 'arrows', 5: 'cad_orbit', 6: 'cad_pan', 7: 'cad_orbit_only', 0xFF: 'inherit' };

  const SFLAG_INVERT_V = 1 << 0;
  const SFLAG_INVERT_H = 1 << 1;
  const SFLAG_HORIZ_ENABLE = 1 << 2;
  const SFLAG_AXIS_LOCK = 1 << 3;

  const AMFLAG_ENABLED = 1 << 0;
  const AMFLAG_SCROLL_TRIG = 1 << 1;
  const AMFLAG_TOGGLE_COMBO = 1 << 2;

  const CAP_TRACKPAD = 1 << 7;
  const TPFLAG_TAP = 1 << 0;
  const TPFLAG_CIRCULAR_SCROLL = 1 << 1;
  const TPFLAG_CURSOR_GLIDE = 1 << 2;
  const TPFLAG_VALID = 1 << 7;

  const CAP2_LAYER_RGB = 1 << 0;
  const CAP2_LAYER_CPI = 1 << 1;
  const CAP2_ARROW_MODE = 1 << 2;
  const CAP2_CAD_MODE = 1 << 3;
  const CAP2_SENSOR_ORIENT = 1 << 4;
  const CAP2_LIVE_OLED = 1 << 5;
  const LIVE_OLED_MAX_FRAMES = 8;
  const LIVE_OLED_FRAME_BYTES = 512;
  const LIVE_OLED_MAX_ITEMS = 8;
  const LIVE_OLED_CHUNK_BYTES = 24;
  const ORIENT_ROT_MASK = 0x03;
  const ORIENT_INV_X = 1 << 2;
  const ORIENT_INV_Y = 1 << 3;
  const ORIENT_VALID = 1 << 7;
  const CADFLAG_INVERT_ORBIT_Y = 1 << 0;
  const CADFLAG_INVERT_ORBIT_X = 1 << 1;
  const CADFLAG_INVERT_PAN = 1 << 2;
  const CADFLAG_VALID = 1 << 7;
  const LRGB_ENABLED = 1 << 0;
  const LRGB_TINT_ONLY = 1 << 1;
  const LRGB_USE_GLOBAL_VAL = 1 << 2;
  const LRGB_VALID = 1 << 7;
  const LCPI_LEFT_ENABLE = 1 << 0;
  const LCPI_RIGHT_ENABLE = 1 << 1;
  const LCPI_VALID = 1 << 7;

  // Universal VIA / Vial Raw HID interface filter:
  // matches all ErgoKeeb VIDs (0x4653, 0x4622, etc.) AND any other Vial/QMK keyboard.
  const UNIVERSAL_VIAL_FILTERS = [
    { usagePage: 0xFF60, usage: 0x61 },
  ];

  function readU16LE(view, offset) {
    return view[offset] | (view[offset + 1] << 8);
  }

  function writeU16LE(arr, offset, val) {
    const v = Math.max(0, Math.min(65535, Math.round(Number(val) || 0)));
    arr[offset] = v & 0xFF;
    arr[offset + 1] = (v >> 8) & 0xFF;
  }

  class ErgoKeebWebHID {
    constructor() {
      this.device = null;
      this.pending = null;
      this.queue = Promise.resolve();
      this.onDisconnectCallback = null;
      this._onInputReport = this._handleInputReport.bind(this);
      this._onHidDisconnect = (e) => {
        if (this.device && e.device === this.device) {
          this.disconnect();
        }
      };
      if (navigator.hid) {
        navigator.hid.addEventListener('disconnect', this._onHidDisconnect);
      }
    }

    static isSupported() {
      return Boolean(navigator.hid && typeof navigator.hid.requestDevice === 'function');
    }

    get connected() {
      return Boolean(this.device && this.device.opened);
    }

    async connect() {
      if (!ErgoKeebWebHID.isSupported()) {
        throw new Error('WebHID is not supported in this browser. Please use Google Chrome, Microsoft Edge, Brave, or Opera.');
      }
      const devices = await navigator.hid.requestDevice({ filters: UNIVERSAL_VIAL_FILTERS });
      if (!devices || !devices.length) {
        throw new Error('No keyboard selected.');
      }

      const dev = devices[0];
      if (this.device && this.device !== dev) {
        await this.disconnect();
      }
      if (!dev.opened) {
        await dev.open();
      }
      this.device = dev;
      this.device.addEventListener('inputreport', this._onInputReport);

      // Fast probe for ErgoKeeb 0xE0 trackball HID; standard Vial boards reply
      // 0xFF (id_unhandled) in <5ms and stay connected for full Vial configuration.
      let info = null;
      let hasTrackballHid = false;
      try {
        info = await this.getInfo(500);
        hasTrackballHid = true;
      } catch {
        hasTrackballHid = false;
      }

      return {
        deviceName: dev.productName || info?.modelName || 'Vial Keyboard',
        vendorId: dev.vendorId,
        productId: dev.productId,
        hasTrackballHid,
        info,
      };
    }

    async disconnect() {
      if (this.device) {
        try {
          this.device.removeEventListener('inputreport', this._onInputReport);
          if (this.device.opened) await this.device.close();
        } catch {
          // ignore close errors
        }
      }
      this.device = null;
      if (this.pending) {
        clearTimeout(this.pending.timer);
        this.pending.reject(new Error('Device disconnected'));
        this.pending = null;
      }
      if (this.onDisconnectCallback) this.onDisconnectCallback();
    }

    _handleInputReport(event) {
      const bytes = new Uint8Array(event.data.buffer, event.data.byteOffset, event.data.byteLength);
      if (!this.pending) return;

      if (this.pending.expectCmd !== null) {
        // Fast-fail if keyboard immediately returns VIA id_unhandled (0xFF)
        if (bytes.length >= 1 && bytes[0] === VIA_UNHANDLED) {
          const { reject, timer } = this.pending;
          clearTimeout(timer);
          this.pending = null;
          reject(new Error('Command not supported by keyboard firmware (0xFF unhandled).'));
          return;
        }
        if (bytes.length < 3 || bytes[0] !== this.pending.expectCmd || bytes[1] !== this.pending.subcmd) {
          return;
        }
      }

      const { resolve, timer } = this.pending;
      clearTimeout(timer);
      this.pending = null;
      resolve(bytes);
    }

    sendRawPacket(rawBytes, timeoutMs = 1500) {
      const task = this.queue.then(() => this._sendRawNow(rawBytes, null, null, timeoutMs));
      this.queue = task.catch(() => {});
      return task;
    }

    _sendPacket(subcmd, payloadSetter, timeoutMs = 1500) {
      const pkt = new Uint8Array(32);
      pkt[0] = CMD_ID;
      pkt[1] = subcmd;
      if (payloadSetter) payloadSetter(pkt);
      const task = this.queue.then(() => this._sendRawNow(pkt, CMD_ID, subcmd, timeoutMs));
      this.queue = task.catch(() => {});
      return task;
    }

    _sendRawNow(rawBytes, expectCmd, subcmd, timeoutMs) {
      return new Promise(async (resolve, reject) => {
        if (!this.connected) return reject(new Error('Keyboard is not connected.'));

        const pkt = new Uint8Array(32);
        pkt.set(rawBytes.slice(0, 32));

        const timer = setTimeout(() => {
          this.pending = null;
          reject(new Error(`Timed out waiting for keyboard response (cmd 0x${pkt[0].toString(16)}).`));
        }, timeoutMs);

        this.pending = { expectCmd, subcmd, resolve, reject, timer };
        try {
          await this.device.sendReport(0, pkt);
        } catch (err) {
          clearTimeout(timer);
          this.pending = null;
          reject(err);
        }
      });
    }

    async getInfo(timeoutMs = 1500) {
      const res = await this._sendPacket(SUBCMD.GET_INFO, null, timeoutMs);
      if (res[0] !== CMD_ID || res[2] !== 0 || res[3] === 0) {
        throw new Error(`ErgoKeeb 0xE0 HID not supported (status=${res[2]}, ver=${res[3]})`);
      }

      let modelName = '';
      for (let i = 15; i < 31 && res[i] !== 0; i++) {
        modelName += String.fromCharCode(res[i]);
      }

      const caps = res[4];
      const hasExplicitSides = (caps & 0x30) !== 0;
      const hasLeftTrackball = hasExplicitSides ? (caps & 0x10) !== 0 : (caps & 0x01) !== 0;
      const hasRightTrackball = hasExplicitSides ? (caps & 0x20) !== 0 : true;

      return {
        protocolVersion: res[3],
        capabilities: caps,
        hasLeftTrackball,
        hasRightTrackball,
        layerCount: res[5] || 6,
        activeLayer: res[6],
        leftEffectiveMode: NUM_TO_MODE[res[7]] || 'scroll',
        rightEffectiveMode: NUM_TO_MODE[res[8]] || 'cursor',
        snipeActive: res[9] !== 0,
        autoMouseEnabled: (res[10] !== 0),
        hasAmToggleCombo: (caps & 0x40) !== 0,
        hasTrackpad: (caps & CAP_TRACKPAD) !== 0,
        hasLayerRgb: (res[31] & CAP2_LAYER_RGB) !== 0,
        hasLayerCpi: (res[31] & CAP2_LAYER_CPI) !== 0,
        hasArrowMode: (res[31] & CAP2_ARROW_MODE) !== 0,
        hasCadMode: (res[31] & CAP2_CAD_MODE) !== 0,
        hasSensorOrient: (res[31] & CAP2_SENSOR_ORIENT) !== 0,
        hasLiveOled: (res[31] & CAP2_LIVE_OLED) !== 0,
        leftCpi: readU16LE(res, 11),
        rightCpi: readU16LE(res, 13),
        modelName: modelName || 'EKCorne TB',
      };
    }

    async getCoreConfig() {
      const r = await this._sendPacket(SUBCMD.GET_CORE_CONFIG);
      if (r[2] !== 0) throw new Error(`GET_CORE_CONFIG error status ${r[2]}`);

      const lf = r[17];
      const rf = r[20];
      const amf = r[21];

      return {
        leftDefaultMode: NUM_TO_MODE[r[3]] || 'scroll',
        leftLayerOverridesEnable: r[4] !== 0,
        rightDefaultMode: NUM_TO_MODE[r[5]] || 'cursor',
        rightLayerOverridesEnable: r[6] !== 0,
        leftCpi: readU16LE(r, 7),
        rightCpi: readU16LE(r, 9),
        snipeCpi: readU16LE(r, 11),
        cpiStep: readU16LE(r, 13),
        scrollDivisorV: r[15] || 24,
        scrollDivisorH: r[16] || 24,
        scrollInvertV: (lf & SFLAG_INVERT_V) !== 0,
        scrollInvertH: (lf & SFLAG_INVERT_H) !== 0,
        scrollHorizontalEnable: (lf & SFLAG_HORIZ_ENABLE) !== 0,
        scrollAxisLock: (lf & SFLAG_AXIS_LOCK) !== 0,
        rightScrollDivisorV: r[18] || 24,
        rightScrollDivisorH: r[19] || 24,
        rightScrollInvertV: (rf & SFLAG_INVERT_V) !== 0,
        rightScrollInvertH: (rf & SFLAG_INVERT_H) !== 0,
        rightScrollHorizontalEnable: (rf & SFLAG_HORIZ_ENABLE) !== 0,
        rightScrollAxisLock: (rf & SFLAG_AXIS_LOCK) !== 0,
        autoMouseEnabled: (amf & AMFLAG_ENABLED) !== 0,
        scrollTriggersAutoMouse: (amf & AMFLAG_SCROLL_TRIG) !== 0,
        amToggleComboEnabled: (amf & AMFLAG_TOGGLE_COMBO) !== 0,
        amToggleKey1Row: (r[27] === 0 && r[28] === 0 && (amf & AMFLAG_TOGGLE_COMBO) === 0) ? 4 : (r[27] >> 4) & 0x0F,
        amToggleKey1Col: (r[27] === 0 && r[28] === 0 && (amf & AMFLAG_TOGGLE_COMBO) === 0) ? 6 : r[27] & 0x0F,
        amToggleKey2Row: (r[27] === 0 && r[28] === 0 && (amf & AMFLAG_TOGGLE_COMBO) === 0) ? 4 : (r[28] >> 4) & 0x0F,
        amToggleKey2Col: (r[27] === 0 && r[28] === 0 && (amf & AMFLAG_TOGGLE_COMBO) === 0) ? 4 : r[28] & 0x0F,
        trackpadTapEnable: (r[29] & TPFLAG_VALID) !== 0 ? (r[29] & TPFLAG_TAP) !== 0 : true,
        trackpadCircularScroll: (r[29] & TPFLAG_VALID) !== 0 ? (r[29] & TPFLAG_CIRCULAR_SCROLL) !== 0 : true,
        trackpadCursorGlide: (r[29] & TPFLAG_VALID) !== 0 ? (r[29] & TPFLAG_CURSOR_GLIDE) !== 0 : false,
        autoMouseLayer: r[22],
        autoMouseTimeoutMs: readU16LE(r, 23),
        autoMouseThreshold: r[25] || 10,
      };
    }

    async setCoreConfig(cfg, saveToEeprom = false) {
      const res = await this._sendPacket(SUBCMD.SET_CORE_CONFIG, (p) => {
        p[3] = MODE_TO_NUM[cfg.leftDefaultMode] ?? 1;
        p[4] = cfg.leftLayerOverridesEnable ? 1 : 0;
        p[5] = MODE_TO_NUM[cfg.rightDefaultMode] ?? 0;
        p[6] = cfg.rightLayerOverridesEnable ? 1 : 0;
        writeU16LE(p, 7, cfg.leftCpi);
        writeU16LE(p, 9, cfg.rightCpi);
        writeU16LE(p, 11, cfg.snipeCpi);
        writeU16LE(p, 13, cfg.cpiStep);
        p[15] = Math.max(1, Math.min(128, Math.round(cfg.scrollDivisorV || 24)));
        p[16] = Math.max(1, Math.min(128, Math.round(cfg.scrollDivisorH || 24)));
        p[17] =
          (cfg.scrollInvertV ? SFLAG_INVERT_V : 0) |
          (cfg.scrollInvertH ? SFLAG_INVERT_H : 0) |
          (cfg.scrollHorizontalEnable ? SFLAG_HORIZ_ENABLE : 0) |
          (cfg.scrollAxisLock ? SFLAG_AXIS_LOCK : 0);
        p[18] = Math.max(1, Math.min(128, Math.round(cfg.rightScrollDivisorV || 24)));
        p[19] = Math.max(1, Math.min(128, Math.round(cfg.rightScrollDivisorH || 24)));
        p[20] =
          (cfg.rightScrollInvertV ? SFLAG_INVERT_V : 0) |
          (cfg.rightScrollInvertH ? SFLAG_INVERT_H : 0) |
          (cfg.rightScrollHorizontalEnable ? SFLAG_HORIZ_ENABLE : 0) |
          (cfg.rightScrollAxisLock ? SFLAG_AXIS_LOCK : 0);
        p[21] =
          (cfg.autoMouseEnabled ? AMFLAG_ENABLED : 0) |
          (cfg.scrollTriggersAutoMouse ? AMFLAG_SCROLL_TRIG : 0) |
          (cfg.amToggleComboEnabled ? AMFLAG_TOGGLE_COMBO : 0);
        p[22] = Math.max(0, Math.min(15, Math.round(cfg.autoMouseLayer || 0)));
        writeU16LE(p, 23, cfg.autoMouseTimeoutMs || 650);
        p[25] = Math.max(1, Math.min(100, Math.round(cfg.autoMouseThreshold || 10)));
        p[26] = saveToEeprom ? 1 : 0;
        p[27] = (((Math.max(0, Math.min(15, Math.round(cfg.amToggleKey1Row ?? 4))) & 0x0F) << 4) |
                 (Math.max(0, Math.min(15, Math.round(cfg.amToggleKey1Col ?? 6))) & 0x0F));
        p[28] = (((Math.max(0, Math.min(15, Math.round(cfg.amToggleKey2Row ?? 4))) & 0x0F) << 4) |
                 (Math.max(0, Math.min(15, Math.round(cfg.amToggleKey2Col ?? 4))) & 0x0F));
        p[29] =
          TPFLAG_VALID |
          (cfg.trackpadTapEnable !== false ? TPFLAG_TAP : 0) |
          (cfg.trackpadCircularScroll !== false ? TPFLAG_CIRCULAR_SCROLL : 0) |
          (cfg.trackpadCursorGlide ? TPFLAG_CURSOR_GLIDE : 0);
      });
      if (res[2] !== 0) throw new Error(`SET_CORE_CONFIG failed (status ${res[2]})`);
      return true;
    }

    async getLayerModes(side) {
      const sideNum = side === 'right' ? 1 : 0;
      const res = await this._sendPacket(SUBCMD.GET_LAYER_MODES, (p) => {
        p[2] = sideNum;
      });
      if (res[2] !== 0) throw new Error(`GET_LAYER_MODES failed (status ${res[2]})`);
      const map = {};
      for (let i = 0; i < 16; i++) {
        const mode = NUM_TO_MODE[res[4 + i]];
        if (mode && mode !== 'inherit') map[String(i)] = mode;
      }
      return map;
    }

    async setLayerModes(side, layerMap, saveToEeprom = false) {
      const sideNum = side === 'right' ? 1 : 0;
      const res = await this._sendPacket(SUBCMD.SET_LAYER_MODES, (p) => {
        p[2] = sideNum;
        p[3] = saveToEeprom ? 1 : 0;
        for (let i = 0; i < 16; i++) {
          const val = layerMap?.[String(i)];
          p[4 + i] = val && MODE_TO_NUM[val] !== undefined ? MODE_TO_NUM[val] : 0xFF;
        }
      });
      if (res[2] !== 0) throw new Error(`SET_LAYER_MODES failed (status ${res[2]})`);
      return true;
    }

    async readFullConfig() {
      const [info, core, leftLayerModes, rightLayerModes] = await Promise.all([
        this.getInfo(),
        this.getCoreConfig(),
        this.getLayerModes('left'),
        this.getLayerModes('right'),
      ]);
      let layerCpi = {
        leftLayerCpiEnable: false,
        leftLayerCpis: {},
        rightLayerCpiEnable: false,
        rightLayerCpis: {},
      };
      if (info.hasLayerCpi) {
        try {
          layerCpi = await this.getLayerCpi();
        } catch {
          // Older firmware fallback
        }
      }
      let cadCfg = {
        cadProfile: 0,
        cadReleaseMs: 140,
        cadInvertOrbitY: false,
        cadInvertOrbitX: false,
        cadInvertPan: false,
      };
      if (info.hasCadMode) {
        try {
          cadCfg = await this.getCadConfig();
        } catch {
          // Older firmware fallback
        }
      }
      let orientCfg = {};
      if (info.hasSensorOrient) {
        try {
          orientCfg = await this.getOrientConfig();
        } catch {
          // Older firmware fallback
        }
      }
      return {
        info,
        config: {
          ...core,
          leftLayerModes,
          rightLayerModes,
          ...layerCpi,
          ...cadCfg,
          ...orientCfg,
        },
      };
    }

    async writeFullConfig(config, saveToEeprom = false) {
      await this.setCoreConfig(config, false);
      await this.setLayerModes('left', config.leftLayerModes || {}, false);
      await this.setLayerModes('right', config.rightLayerModes || {}, false);
      try {
        await this.setLayerCpi(config, false);
      } catch {
        // Older firmware without GET/SET_LAYER_CPI
      }
      try {
        await this.setCadConfig(config, false);
      } catch {
        // Older firmware without GET/SET_CAD_CONFIG
      }
      try {
        await this.setOrientConfig(config, false);
      } catch {
        // Older firmware without GET/SET_ORIENT
      }
      if (saveToEeprom) await this.saveEeprom();
      return true;
    }

    async getOrientConfig() {
      const res = await this._sendPacket(SUBCMD.GET_ORIENT);
      if (res[2] !== 0) throw new Error(`GET_ORIENT failed (status ${res[2]})`);
      const lb = res[3];
      const rb = res[4];
      return {
        leftRotation: (lb & ORIENT_ROT_MASK) * 90,
        leftInvertX: (lb & ORIENT_INV_X) !== 0,
        leftInvertY: (lb & ORIENT_INV_Y) !== 0,
        rightRotation: (rb & ORIENT_ROT_MASK) * 90,
        rightInvertX: (rb & ORIENT_INV_X) !== 0,
        rightInvertY: (rb & ORIENT_INV_Y) !== 0,
      };
    }

    async setOrientConfig(cfg, saveToEeprom = false) {
      const pack = (deg, invX, invY) => {
        const q = Math.round((((Number(deg) || 0) % 360) + 360) % 360 / 90) & ORIENT_ROT_MASK;
        return ORIENT_VALID | q | (invX ? ORIENT_INV_X : 0) | (invY ? ORIENT_INV_Y : 0);
      };
      const res = await this._sendPacket(SUBCMD.SET_ORIENT, (p) => {
        p[2] = saveToEeprom ? 1 : 0;
        p[3] = pack(cfg.leftRotation, cfg.leftInvertX, cfg.leftInvertY);
        p[4] = pack(cfg.rightRotation, cfg.rightInvertX, cfg.rightInvertY);
      });
      if (res[2] !== 0) throw new Error(`SET_ORIENT failed (status ${res[2]})`);
      return true;
    }

    async getCadConfig() {
      const res = await this._sendPacket(SUBCMD.GET_CAD_CONFIG);
      if (res[2] !== 0) throw new Error(`GET_CAD_CONFIG failed (status ${res[2]})`);
      const flags = res[4];
      return {
        cadProfile: Math.max(0, Math.min(6, res[3] || 0)),
        cadInvertOrbitY: (flags & CADFLAG_INVERT_ORBIT_Y) !== 0,
        cadInvertOrbitX: (flags & CADFLAG_INVERT_ORBIT_X) !== 0,
        cadInvertPan: (flags & CADFLAG_INVERT_PAN) !== 0,
        cadReleaseMs: Math.max(40, Math.min(1000, readU16LE(res, 5) || 140)),
      };
    }

    async setCadConfig(cfg, saveToEeprom = false) {
      const res = await this._sendPacket(SUBCMD.SET_CAD_CONFIG, (p) => {
        p[2] = saveToEeprom ? 1 : 0;
        p[3] = Math.max(0, Math.min(6, Math.round(Number(cfg.cadProfile) || 0)));
        p[4] =
          CADFLAG_VALID |
          (cfg.cadInvertOrbitY ? CADFLAG_INVERT_ORBIT_Y : 0) |
          (cfg.cadInvertOrbitX ? CADFLAG_INVERT_ORBIT_X : 0) |
          (cfg.cadInvertPan ? CADFLAG_INVERT_PAN : 0);
        writeU16LE(p, 5, Math.max(40, Math.min(1000, Math.round(Number(cfg.cadReleaseMs) || 140))));
      });
      if (res[2] !== 0) throw new Error(`SET_CAD_CONFIG failed (status ${res[2]})`);
      return true;
    }

    async getLayerCpi() {
      const res = await this._sendPacket(SUBCMD.GET_LAYER_CPI);
      if (res[2] !== 0) throw new Error(`GET_LAYER_CPI failed (status ${res[2]})`);
      const flags = res[3];
      const leftLayerCpis = {};
      const rightLayerCpis = {};
      for (let i = 0; i < 8; i++) {
        if (res[4 + i] > 0) leftLayerCpis[String(i)] = res[4 + i] * 50;
        if (res[12 + i] > 0) rightLayerCpis[String(i)] = res[12 + i] * 50;
      }
      return {
        leftLayerCpiEnable: (flags & LCPI_LEFT_ENABLE) !== 0,
        rightLayerCpiEnable: (flags & LCPI_RIGHT_ENABLE) !== 0,
        leftLayerCpis,
        rightLayerCpis,
      };
    }

    async setLayerCpi(cfg, saveToEeprom = false) {
      const res = await this._sendPacket(SUBCMD.SET_LAYER_CPI, (p) => {
        p[2] = saveToEeprom ? 1 : 0;
        p[3] =
          LCPI_VALID |
          (cfg.leftLayerCpiEnable ? LCPI_LEFT_ENABLE : 0) |
          (cfg.rightLayerCpiEnable ? LCPI_RIGHT_ENABLE : 0);
        for (let i = 0; i < 8; i++) {
          const lv = Number(cfg.leftLayerCpis?.[String(i)] || 0);
          const rv = Number(cfg.rightLayerCpis?.[String(i)] || 0);
          p[4 + i] = lv >= 100 ? Math.max(2, Math.min(255, Math.round(lv / 50))) : 0;
          p[12 + i] = rv >= 100 ? Math.max(2, Math.min(255, Math.round(rv / 50))) : 0;
        }
      });
      if (res[2] !== 0) throw new Error(`SET_LAYER_CPI failed (status ${res[2]})`);
      return true;
    }

    async saveEeprom() {
      const res = await this._sendPacket(SUBCMD.SAVE_EEPROM);
      if (res[2] !== 0) throw new Error(`SAVE_EEPROM failed (status ${res[2]})`);
      return true;
    }

    async resetDefaults() {
      const res = await this._sendPacket(SUBCMD.RESET_DEFAULTS);
      if (res[2] !== 0) throw new Error(`RESET_DEFAULTS failed (status ${res[2]})`);
      return this.readFullConfig();
    }

    async getLayerRgb() {
      const res = await this._sendPacket(SUBCMD.GET_LAYER_RGB);
      if (res[2] !== 0) throw new Error(`GET_LAYER_RGB failed (status ${res[2]})`);
      const flags = res[3];
      const mask = res[4];
      const layers = {};
      for (let i = 0; i < 8; i++) {
        layers[String(i)] = {
          enabled: (mask & (1 << i)) !== 0,
          h: res[5 + i * 3 + 0],
          s: res[5 + i * 3 + 1],
          v: res[5 + i * 3 + 2],
        };
      }
      return {
        enabled: (flags & LRGB_ENABLED) !== 0,
        tintOnly: (flags & LRGB_TINT_ONLY) !== 0,
        useGlobalBrightness: (flags & LRGB_VALID) !== 0 ? (flags & LRGB_USE_GLOBAL_VAL) !== 0 : true,
        layers,
      };
    }

    async setLayerRgb(cfg, saveToEeprom = false) {
      const res = await this._sendPacket(SUBCMD.SET_LAYER_RGB, (p) => {
        p[2] = saveToEeprom ? 1 : 0;
        p[3] =
          LRGB_VALID |
          (cfg.enabled ? LRGB_ENABLED : 0) |
          (cfg.tintOnly ? LRGB_TINT_ONLY : 0) |
          (cfg.useGlobalBrightness !== false ? LRGB_USE_GLOBAL_VAL : 0);
        let mask = 0;
        for (let i = 0; i < 8; i++) {
          const entry = cfg.layers?.[String(i)];
          if (entry?.enabled) mask |= 1 << i;
          p[5 + i * 3 + 0] = Math.max(0, Math.min(255, Math.round(entry?.h ?? 128)));
          p[5 + i * 3 + 1] = Math.max(0, Math.min(255, Math.round(entry?.s ?? 255)));
          p[5 + i * 3 + 2] = Math.max(0, Math.min(255, Math.round(entry?.v ?? 180)));
        }
        p[4] = mask;
      });
      if (res[2] !== 0) throw new Error(`SET_LAYER_RGB failed (status ${res[2]})`);
      return true;
    }

    async sendLiveOledMedia(payload, onProgress) {
      const frames = Array.isArray(payload.frames) ? payload.frames.slice(0, LIVE_OLED_MAX_FRAMES) : [];
      const delays = Array.isArray(payload.delays) ? payload.delays : [];
      const chunksPerFrame = Math.ceil(LIVE_OLED_FRAME_BYTES / LIVE_OLED_CHUNK_BYTES); // 22
      const totalChunks = frames.length * chunksPerFrame;
      let done = 0;

      for (let f = 0; f < frames.length; f++) {
        const buf = frames[f];
        const delayMs = Math.max(30, Math.min(5000, Math.round(Number(delays[f] || 100))));
        for (let c = 0; c < chunksPerFrame; c++) {
          const offset = c * LIVE_OLED_CHUNK_BYTES;
          const copyLen = Math.min(LIVE_OLED_CHUNK_BYTES, LIVE_OLED_FRAME_BYTES - offset);
          const res = await this._sendPacket(SUBCMD.WRITE_DISPLAY_CHUNK, (p) => {
            p[2] = f;
            p[3] = c;
            writeU16LE(p, 4, delayMs);
            for (let j = 0; j < copyLen; j++) {
              p[6 + j] = buf[offset + j] || 0;
            }
          });
          if (res[2] !== 0) throw new Error(`WRITE_DISPLAY_CHUNK failed (frame ${f}, chunk ${c}, status ${res[2]})`);
          done++;
          if (onProgress && (done % 4 === 0 || done === totalChunks)) {
            onProgress(done, totalChunks);
          }
        }
      }

      const modeNum = payload.playMode === 'slideshow' ? 1 : (payload.playMode === 'per_layer' ? 2 : 0);
      const sideNum = payload.side === 'master' ? 1 : (payload.side === 'both' ? 2 : 0);
      const itemCount = Math.min(LIVE_OLED_MAX_ITEMS, Number(payload.itemCount || 0));
      const res = await this._sendPacket(SUBCMD.SET_DISPLAY_CFG, (p) => {
        p[2] = (payload.enabled && itemCount > 0 ? 1 : 0) | ((modeNum & 0x03) << 1) | ((sideNum & 0x03) << 3);
        p[3] = itemCount;
        p[4] = Math.max(0, Math.min(Math.max(0, itemCount - 1), Number(payload.activeItemIdx || 0)));
        const fb = Number(payload.fallbackItemIdx);
        p[5] = fb >= 0 && fb < itemCount ? fb : 0xFF;
        writeU16LE(p, 6, Math.max(500, Math.min(60000, Number(payload.slideIntervalMs || 5000))));
        for (let i = 0; i < 8; i++) {
          const mv = Number(payload.layerMap?.[i] ?? -1);
          p[8 + i] = mv >= 0 && mv < itemCount ? mv : 0xFF;
        }
        for (let i = 0; i < LIVE_OLED_MAX_ITEMS; i++) {
          p[16 + i] = Math.max(0, Math.min(LIVE_OLED_MAX_FRAMES - 1, Number(payload.itemStart?.[i] || 0)));
          p[24 + i] = Math.max(1, Math.min(LIVE_OLED_MAX_FRAMES, Number(payload.itemFrames?.[i] || 1)));
        }
      });
      if (res[2] !== 0) throw new Error(`SET_DISPLAY_CFG failed (status ${res[2]})`);
      return true;
    }

    async clearLiveOledMedia() {
      const res = await this._sendPacket(SUBCMD.CLEAR_DISPLAY_MEDIA);
      if (res[2] !== 0) throw new Error(`CLEAR_DISPLAY_MEDIA failed (status ${res[2]})`);
      return true;
    }
  }

  global.ErgoKeebWebHID = ErgoKeebWebHID;
})(window);
