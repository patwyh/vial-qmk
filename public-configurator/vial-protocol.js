// ErgoKeeb Configurator — Full VIA + Vial v6 + VialRGB + QMK Settings WebHID Client
// Verified directly against quantum/via.c, quantum/vial.c, quantum/vialrgb.c, quantum/qmk_settings.c

(function (global) {
  const VIA = {
    GET_PROTOCOL_VERSION: 0x01,
    GET_KEYBOARD_VALUE: 0x02,
    SET_KEYBOARD_VALUE: 0x03,
    GET_KEYCODE: 0x04,
    SET_KEYCODE: 0x05,
    RESET_KEYMAP: 0x06,
    LIGHTING_SET: 0x07,
    LIGHTING_GET: 0x08,
    LIGHTING_SAVE: 0x09,
    MACRO_GET_COUNT: 0x0C,
    MACRO_GET_BUFFER_SIZE: 0x0D,
    MACRO_GET_BUFFER: 0x0E,
    MACRO_SET_BUFFER: 0x0F,
    MACRO_RESET: 0x10,
    GET_LAYER_COUNT: 0x11,
    GET_KEYMAP_BUFFER: 0x12,
    SET_KEYMAP_BUFFER: 0x13,
    VIAL_PREFIX: 0xFE,
  };

  const VIAL = {
    GET_KEYBOARD_ID: 0x00,
    GET_SIZE: 0x01,
    GET_DEF: 0x02,
    GET_ENCODER: 0x03,
    SET_ENCODER: 0x04,
    GET_UNLOCK_STATUS: 0x05,
    UNLOCK_START: 0x06,
    UNLOCK_POLL: 0x07,
    LOCK: 0x08,
    QMK_SETTINGS_QUERY: 0x09,
    QMK_SETTINGS_GET: 0x0A,
    QMK_SETTINGS_SET: 0x0B,
    QMK_SETTINGS_RESET: 0x0C,
    DYNAMIC_ENTRY_OP: 0x0D,
  };

  const DYN = {
    GET_COUNTS: 0x00,
    TD_GET: 0x01,
    TD_SET: 0x02,
    COMBO_GET: 0x03,
    COMBO_SET: 0x04,
    KO_GET: 0x05,
    KO_SET: 0x06,
  };

  const VIALRGB = {
    GET_INFO: 0x40,
    GET_MODE: 0x41,
    SET_MODE: 0x41,
    GET_SUPPORTED: 0x42,
  };

  // Vial macro bytecodes (quantum/dynamic_keymap.c & send_string_keycodes.h)
  const SS_PREFIX = 1;
  const SS_TAP = 1;
  const SS_DOWN = 2;
  const SS_UP = 3;
  const SS_DELAY = 4;
  const VIAL_EXT_TAP = 5;
  const VIAL_EXT_DOWN = 6;
  const VIAL_EXT_UP = 7;

  const u16LE = (b, o) => b[o] | (b[o + 1] << 8);
  const w16LE = (b, o, v) => { b[o] = v & 0xFF; b[o + 1] = (v >> 8) & 0xFF; };
  const u16BE = (b, o) => (b[o] << 8) | b[o + 1];
  const w16BE = (b, o, v) => { b[o] = (v >> 8) & 0xFF; b[o + 1] = v & 0xFF; };

  function encodeMacroKeycode(kc) {
    // Vial avoids 0x00 bytes inside macro buffer: 0x0100 -> 0xFF01
    if ((kc & 0xFF) === 0 && kc >= 0x0100) {
      return 0xFF00 | ((kc >> 8) & 0xFF);
    }
    return kc;
  }

  function decodeMacroKeycode(kc) {
    if (kc > 0xFF00) return (kc & 0xFF) << 8;
    return kc;
  }

  function parseMacroBytes(bytes) {
    // bytes is a single null-stripped macro Uint8Array -> array of actions
    const actions = [];
    let textBuf = '';
    const flushText = () => {
      if (textBuf.length) {
        actions.push({ type: 'text', value: textBuf });
        textBuf = '';
      }
    };
    let i = 0;
    while (i < bytes.length) {
      const b = bytes[i++];
      if (b === 0) break;
      if (b === SS_PREFIX && i < bytes.length) {
        flushText();
        const op = bytes[i++];
        if (op === SS_TAP || op === SS_DOWN || op === SS_UP) {
          const kc = bytes[i++] || 0;
          const map = { [SS_TAP]: 'tap', [SS_DOWN]: 'down', [SS_UP]: 'up' };
          actions.push({ type: map[op], keycode: kc });
        } else if (op === VIAL_EXT_TAP || op === VIAL_EXT_DOWN || op === VIAL_EXT_UP) {
          const lo = bytes[i++] || 0;
          const hi = bytes[i++] || 0;
          const kc = decodeMacroKeycode(lo | (hi << 8));
          const map = { [VIAL_EXT_TAP]: 'tap', [VIAL_EXT_DOWN]: 'down', [VIAL_EXT_UP]: 'up' };
          actions.push({ type: map[op], keycode: kc });
        } else if (op === SS_DELAY) {
          const d0 = bytes[i++] || 1;
          const d1 = bytes[i++] || 1;
          const ms = (d0 - 1) + (d1 - 1) * 255;
          actions.push({ type: 'delay', ms });
        }
      } else {
        textBuf += String.fromCharCode(b);
      }
    }
    flushText();
    return actions;
  }

  function serializeMacroActions(actions) {
    const out = [];
    for (const act of actions || []) {
      if (act.type === 'text' && act.value) {
        for (let i = 0; i < act.value.length; i++) {
          const code = act.value.charCodeAt(i);
          if (code >= 0x20 && code <= 0x7E) out.push(code);
        }
      } else if (act.type === 'delay') {
        const ms = Math.max(0, Math.min(64000, Math.round(Number(act.ms) || 0)));
        const d0 = (ms % 255) + 1;
        const d1 = Math.floor(ms / 255) + 1;
        out.push(SS_PREFIX, SS_DELAY, d0, d1);
      } else if (['tap', 'down', 'up'].includes(act.type)) {
        const kc = Number(act.keycode) & 0xFFFF;
        if (kc === 0) continue;
        if (kc <= 0xFF) {
          const op = act.type === 'tap' ? SS_TAP : act.type === 'down' ? SS_DOWN : SS_UP;
          out.push(SS_PREFIX, op, kc);
        } else {
          const enc = encodeMacroKeycode(kc);
          const op = act.type === 'tap' ? VIAL_EXT_TAP : act.type === 'down' ? VIAL_EXT_DOWN : VIAL_EXT_UP;
          out.push(SS_PREFIX, op, enc & 0xFF, (enc >> 8) & 0xFF);
        }
      }
    }
    return out;
  }

  class VialClient {
    constructor(hidTransport) {
      this.hid = hidTransport;
    }

    async send(bytes) {
      return this.hid.sendRawPacket(bytes);
    }

    async getProtocolVersion() {
      const r = await this.send([VIA.GET_PROTOCOL_VERSION]);
      return u16BE(r, 1);
    }

    async getVialId() {
      const r = await this.send([VIA.VIAL_PREFIX, VIAL.GET_KEYBOARD_ID]);
      const vialProtocol = (r[0] | (r[1] << 8) | (r[2] << 16) | (r[3] << 24)) >>> 0;
      const uid = Array.from(r.slice(4, 12)).map((x) => x.toString(16).toUpperCase().padStart(2, '0')).join('');
      const vialRgb = r[12] === 1;
      return { vialProtocol, uid, vialRgb };
    }

    async getKeyboardDefinition() {
      const sizeRes = await this.send([VIA.VIAL_PREFIX, VIAL.GET_SIZE]);
      const size = (sizeRes[0] | (sizeRes[1] << 8) | (sizeRes[2] << 16) | (sizeRes[3] << 24)) >>> 0;
      if (!size || size > 524288) {
        throw new Error(`Invalid Vial definition size (${size} bytes).`);
      }

      const compressed = new Uint8Array(size);
      const totalPages = Math.ceil(size / 32);
      for (let page = 0; page < totalPages; page++) {
        const r = await this.send([
          VIA.VIAL_PREFIX,
          VIAL.GET_DEF,
          page & 0xFF,
          (page >> 8) & 0xFF,
        ]);
        const offset = page * 32;
        const copyLen = Math.min(32, size - offset);
        compressed.set(r.slice(0, copyLen), offset);
      }

      const rawJsonBytes = global.ErgoKeebXZ.decompressVialDef(compressed);
      const jsonStr = new TextDecoder('utf-8').decode(rawJsonBytes);
      return JSON.parse(jsonStr);
    }

    async getLayoutOptions() {
      const r = await this.send([VIA.GET_KEYBOARD_VALUE, 0x02]);
      return (((r[2] << 24) | (r[3] << 16) | (r[4] << 8) | r[5]) >>> 0);
    }

    async setLayoutOptions(val) {
      const v = val >>> 0;
      await this.send([
        VIA.SET_KEYBOARD_VALUE,
        0x02,
        (v >>> 24) & 0xFF,
        (v >>> 16) & 0xFF,
        (v >>> 8) & 0xFF,
        v & 0xFF,
      ]);
    }

    async getEncoderPair(layer, idx) {
      const r = await this.send([VIA.VIAL_PREFIX, VIAL.GET_ENCODER, layer & 0xFF, idx & 0xFF]);
      return [u16BE(r, 0), u16BE(r, 2)];
    }

    async setEncoder(layer, idx, dir, keycode) {
      await this.send([
        VIA.VIAL_PREFIX,
        VIAL.SET_ENCODER,
        layer & 0xFF,
        idx & 0xFF,
        dir & 0xFF,
        (keycode >> 8) & 0xFF,
        keycode & 0xFF,
      ]);
    }

    async getAllEncoders(layerCount, encoderCount) {
      const map = [];
      for (let l = 0; l < layerCount; l++) {
        const encs = [];
        for (let e = 0; e < encoderCount; e++) {
          encs.push(await this.getEncoderPair(l, e));
        }
        map.push(encs);
      }
      return map;
    }

    async getLayerCount() {
      const r = await this.send([VIA.GET_LAYER_COUNT]);
      return r[1] || 4;
    }

    async getEntryCounts() {
      const r = await this.send([VIA.VIAL_PREFIX, VIAL.DYNAMIC_ENTRY_OP, DYN.GET_COUNTS]);
      return {
        tapDance: r[0],
        combo: r[1],
        keyOverride: r[2],
        altRepeat: r[3],
        capsWord: (r[31] & 1) !== 0,
      };
    }

    // ---- Keymap ----
    async getKeymap(layerCount, rows, cols) {
      const totalBytes = layerCount * rows * cols * 2;
      const flat = new Uint8Array(totalBytes);
      let offset = 0;
      while (offset < totalBytes) {
        const size = Math.min(28, totalBytes - offset);
        const pkt = [VIA.GET_KEYMAP_BUFFER, (offset >> 8) & 0xFF, offset & 0xFF, size];
        const r = await this.send(pkt);
        flat.set(r.slice(4, 4 + size), offset);
        offset += size;
      }

      const layers = [];
      let p = 0;
      for (let l = 0; l < layerCount; l++) {
        const mat = [];
        for (let r = 0; r < rows; r++) {
          const row = [];
          for (let c = 0; c < cols; c++) {
            row.push(u16BE(flat, p));
            p += 2;
          }
          mat.push(row);
        }
        layers.push(mat);
      }
      return layers;
    }

    async setKeycode(layer, row, col, keycode) {
      await this.send([
        VIA.SET_KEYCODE,
        layer & 0xFF,
        row & 0xFF,
        col & 0xFF,
        (keycode >> 8) & 0xFF,
        keycode & 0xFF,
      ]);
    }

    // ---- Combos ----
    async getAllCombos(count) {
      const list = [];
      for (let i = 0; i < count; i++) {
        const r = await this.send([VIA.VIAL_PREFIX, VIAL.DYNAMIC_ENTRY_OP, DYN.COMBO_GET, i]);
        list.push({
          index: i,
          input: [u16LE(r, 1), u16LE(r, 3), u16LE(r, 5), u16LE(r, 7)],
          output: u16LE(r, 9),
        });
      }
      return list;
    }

    async setCombo(index, entry) {
      const pkt = new Uint8Array(32);
      pkt[0] = VIA.VIAL_PREFIX;
      pkt[1] = VIAL.DYNAMIC_ENTRY_OP;
      pkt[2] = DYN.COMBO_SET;
      pkt[3] = index;
      w16LE(pkt, 4, entry.input[0] || 0);
      w16LE(pkt, 6, entry.input[1] || 0);
      w16LE(pkt, 8, entry.input[2] || 0);
      w16LE(pkt, 10, entry.input[3] || 0);
      w16LE(pkt, 12, entry.output || 0);
      await this.send(pkt);
    }

    // ---- Tap Dance ----
    async getAllTapDances(count) {
      const list = [];
      for (let i = 0; i < count; i++) {
        const r = await this.send([VIA.VIAL_PREFIX, VIAL.DYNAMIC_ENTRY_OP, DYN.TD_GET, i]);
        list.push({
          index: i,
          onTap: u16LE(r, 1),
          onHold: u16LE(r, 3),
          onDoubleTap: u16LE(r, 5),
          onTapHold: u16LE(r, 7),
          tappingTerm: u16LE(r, 9) || 200,
        });
      }
      return list;
    }

    async setTapDance(index, entry) {
      const pkt = new Uint8Array(32);
      pkt[0] = VIA.VIAL_PREFIX;
      pkt[1] = VIAL.DYNAMIC_ENTRY_OP;
      pkt[2] = DYN.TD_SET;
      pkt[3] = index;
      w16LE(pkt, 4, entry.onTap || 0);
      w16LE(pkt, 6, entry.onHold || 0);
      w16LE(pkt, 8, entry.onDoubleTap || 0);
      w16LE(pkt, 10, entry.onTapHold || 0);
      w16LE(pkt, 12, entry.tappingTerm || 200);
      await this.send(pkt);
    }

    // ---- Key Overrides ----
    async getAllKeyOverrides(count) {
      const list = [];
      for (let i = 0; i < count; i++) {
        const r = await this.send([VIA.VIAL_PREFIX, VIAL.DYNAMIC_ENTRY_OP, DYN.KO_GET, i]);
        list.push({
          index: i,
          trigger: u16LE(r, 1),
          replacement: u16LE(r, 3),
          layers: u16LE(r, 5),
          triggerMods: r[7],
          negativeMods: r[8],
          suppressedMods: r[9],
          options: r[10],
        });
      }
      return list;
    }

    async setKeyOverride(index, entry) {
      const pkt = new Uint8Array(32);
      pkt[0] = VIA.VIAL_PREFIX;
      pkt[1] = VIAL.DYNAMIC_ENTRY_OP;
      pkt[2] = DYN.KO_SET;
      pkt[3] = index;
      w16LE(pkt, 4, entry.trigger || 0);
      w16LE(pkt, 6, entry.replacement || 0);
      w16LE(pkt, 8, entry.layers ?? 0xFFFF);
      pkt[10] = entry.triggerMods || 0;
      pkt[11] = entry.negativeMods || 0;
      pkt[12] = entry.suppressedMods || 0;
      pkt[13] = entry.options || 0;
      await this.send(pkt);
    }

    // ---- Macros ----
    async getMacrosInfo() {
      const cRes = await this.send([VIA.MACRO_GET_COUNT]);
      const count = cRes[1] || 0;
      const sRes = await this.send([VIA.MACRO_GET_BUFFER_SIZE]);
      const bufferSize = u16BE(sRes, 1);

      const raw = new Uint8Array(bufferSize);
      let offset = 0;
      while (offset < bufferSize) {
        const size = Math.min(28, bufferSize - offset);
        const r = await this.send([VIA.MACRO_GET_BUFFER, (offset >> 8) & 0xFF, offset & 0xFF, size]);
        raw.set(r.slice(4, 4 + size), offset);
        offset += size;
      }

      const macros = [];
      let pos = 0;
      for (let i = 0; i < count; i++) {
        const start = pos;
        while (pos < raw.length && raw[pos] !== 0) pos++;
        macros.push(parseMacroBytes(raw.slice(start, pos)));
        if (pos < raw.length) pos++; // skip NUL terminator
      }
      return { count, bufferSize, macros, usedBytes: pos };
    }

    async saveAllMacros(macros, bufferSize) {
      const out = [];
      for (const m of macros) {
        out.push(...serializeMacroActions(m), 0);
      }
      if (out.length > bufferSize) {
        throw new Error(`Macros exceed keyboard buffer (${out.length} / ${bufferSize} bytes).`);
      }
      const buf = new Uint8Array(bufferSize);
      buf.set(out, 0);

      let offset = 0;
      while (offset < bufferSize) {
        const size = Math.min(28, bufferSize - offset);
        const pkt = new Uint8Array(32);
        pkt[0] = VIA.MACRO_SET_BUFFER;
        pkt[1] = (offset >> 8) & 0xFF;
        pkt[2] = offset & 0xFF;
        pkt[3] = size;
        pkt.set(buf.slice(offset, offset + size), 4);
        await this.send(pkt);
        offset += size;
      }
      return out.length;
    }

    // ---- VialRGB Lighting ----
    async getVialRgb() {
      const info = await this.send([VIA.LIGHTING_GET, VIALRGB.GET_INFO]);
      const version = u16LE(info, 2);
      const maxBrightness = info[4] || 255;

      const modeRes = await this.send([VIA.LIGHTING_GET, VIALRGB.GET_MODE]);
      const effect = u16LE(modeRes, 2);
      const speed = modeRes[4];
      const hue = modeRes[5];
      const sat = modeRes[6];
      const val = modeRes[7];

      // Query supported effect IDs (starting gt = 0xFFFF? No, uint16 gt starting from 0, always include 0=Off)
      const supported = [0];
      let gt = 0;
      for (let guard = 0; guard < 10; guard++) {
        const pkt = new Uint8Array(32);
        pkt[0] = VIA.LIGHTING_GET;
        pkt[1] = VIALRGB.GET_SUPPORTED;
        w16LE(pkt, 2, gt);
        const r = await this.send(pkt);
        let added = 0;
        for (let o = 2; o + 1 < 32; o += 2) {
          const id = u16LE(r, o);
          if (id === 0xFFFF) break;
          supported.push(id);
          gt = id;
          added++;
        }
        if (added < 15) break;
      }

      return { version, maxBrightness, effect, speed, hue, sat, val, supported };
    }

    async setVialRgbMode({ effect, speed, hue, sat, val }) {
      const pkt = new Uint8Array(32);
      pkt[0] = VIA.LIGHTING_SET;
      pkt[1] = VIALRGB.SET_MODE;
      w16LE(pkt, 2, effect);
      pkt[4] = speed & 0xFF;
      pkt[5] = hue & 0xFF;
      pkt[6] = sat & 0xFF;
      pkt[7] = val & 0xFF;
      await this.send(pkt);
    }

    async saveVialRgb() {
      await this.send([VIA.LIGHTING_SAVE]);
    }

    // ---- QMK Settings ----
    async getSupportedQsids() {
      const qsids = [];
      let gt = 0;
      for (let guard = 0; guard < 10; guard++) {
        const pkt = new Uint8Array(32);
        pkt[0] = VIA.VIAL_PREFIX;
        pkt[1] = VIAL.QMK_SETTINGS_QUERY;
        w16LE(pkt, 2, gt);
        const r = await this.send(pkt);
        let added = 0;
        for (let o = 0; o + 1 < 32; o += 2) {
          const id = u16LE(r, o);
          if (id === 0xFFFF) break;
          qsids.push(id);
          gt = id;
          added++;
        }
        if (added < 16) break;
      }
      return new Set(qsids);
    }

    async getQmkSetting(qsid, type) {
      const pkt = new Uint8Array(32);
      pkt[0] = VIA.VIAL_PREFIX;
      pkt[1] = VIAL.QMK_SETTINGS_GET;
      w16LE(pkt, 2, qsid);
      const r = await this.send(pkt);
      if (r[0] !== 0) return null;
      if (type === 'u16') return u16LE(r, 1);
      if (type === 'bool') return r[1] !== 0;
      return r[1];
    }

    async setQmkSetting(qsid, type, value) {
      const pkt = new Uint8Array(32);
      pkt[0] = VIA.VIAL_PREFIX;
      pkt[1] = VIAL.QMK_SETTINGS_SET;
      w16LE(pkt, 2, qsid);
      if (type === 'u16') w16LE(pkt, 4, Number(value) || 0);
      else pkt[4] = type === 'bool' ? (value ? 1 : 0) : (Number(value) & 0xFF);
      await this.send(pkt);
    }

    async resetQmkSettings() {
      await this.send([VIA.VIAL_PREFIX, VIAL.QMK_SETTINGS_RESET]);
    }

    // ---- Security Unlock / Lock ----
    async getUnlockStatus() {
      const r = await this.send([VIA.VIAL_PREFIX, VIAL.GET_UNLOCK_STATUS]);
      const unlocked = r[0] === 1;
      const inProgress = r[1] === 1;
      const keys = [];
      for (let i = 2; i + 1 < 32; i += 2) {
        if (r[i] === 0xFF && r[i + 1] === 0xFF) break;
        keys.push([r[i], r[i + 1]]);
      }
      return { unlocked, inProgress, keys };
    }

    async unlockStart() {
      await this.send([VIA.VIAL_PREFIX, VIAL.UNLOCK_START]);
    }

    async unlockPoll() {
      const r = await this.send([VIA.VIAL_PREFIX, VIAL.UNLOCK_POLL]);
      return { unlocked: r[0] === 1, inProgress: r[1] === 1, counter: r[2] };
    }

    async lock() {
      await this.send([VIA.VIAL_PREFIX, VIAL.LOCK]);
    }

    // ---- Live Matrix State (requires unlocked) ----
    async getMatrixState(rows, cols) {
      const r = await this.send([VIA.GET_KEYBOARD_VALUE, 0x03]);
      const bytesPerRow = Math.ceil(cols / 8);
      const pressed = [];
      let offset = 2;
      for (let row = 0; row < rows; row++) {
        let bits = 0;
        for (let b = 0; b < bytesPerRow; b++) {
          bits = (bits << 8) | (r[offset++] || 0);
        }
        for (let col = 0; col < cols; col++) {
          if (bits & (1 << col)) pressed.push(`${row},${col}`);
        }
      }
      return pressed;
    }
  }

  global.VialClient = VialClient;
  global.VialMacroCodec = { parseMacroBytes, serializeMacroActions };
})(window);
