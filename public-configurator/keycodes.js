// ErgoKeeb Configurator — QMK / Vial v6 16-bit Keycode Tables & Full KLE Layout Parser
(function (global) {
  // Basic 8-bit keycodes (0x0000 - 0x00FF) verified against quantum/keycodes.h
  const BASIC_KEYCODES = [
    [0x0000, 'KC_NO', ''],
    [0x0001, 'KC_TRNS', '▽'],
    [0x0004, 'KC_A', 'A'], [0x0005, 'KC_B', 'B'], [0x0006, 'KC_C', 'C'], [0x0007, 'KC_D', 'D'],
    [0x0008, 'KC_E', 'E'], [0x0009, 'KC_F', 'F'], [0x000A, 'KC_G', 'G'], [0x000B, 'KC_H', 'H'],
    [0x000C, 'KC_I', 'I'], [0x000D, 'KC_J', 'J'], [0x000E, 'KC_K', 'K'], [0x000F, 'KC_L', 'L'],
    [0x0010, 'KC_M', 'M'], [0x0011, 'KC_N', 'N'], [0x0012, 'KC_O', 'O'], [0x0013, 'KC_P', 'P'],
    [0x0014, 'KC_Q', 'Q'], [0x0015, 'KC_R', 'R'], [0x0016, 'KC_S', 'S'], [0x0017, 'KC_T', 'T'],
    [0x0018, 'KC_U', 'U'], [0x0019, 'KC_V', 'V'], [0x001A, 'KC_W', 'W'], [0x001B, 'KC_X', 'X'],
    [0x001C, 'KC_Y', 'Y'], [0x001D, 'KC_Z', 'Z'],
    [0x001E, 'KC_1', '1'], [0x001F, 'KC_2', '2'], [0x0020, 'KC_3', '3'], [0x0021, 'KC_4', '4'],
    [0x0022, 'KC_5', '5'], [0x0023, 'KC_6', '6'], [0x0024, 'KC_7', '7'], [0x0025, 'KC_8', '8'],
    [0x0026, 'KC_9', '9'], [0x0027, 'KC_0', '0'],
    [0x0028, 'KC_ENT', 'Enter'], [0x0029, 'KC_ESC', 'Esc'], [0x002A, 'KC_BSPC', 'Bksp'],
    [0x002B, 'KC_TAB', 'Tab'], [0x002C, 'KC_SPC', 'Space'], [0x002D, 'KC_MINS', '-'],
    [0x002E, 'KC_EQL', '='], [0x002F, 'KC_LBRC', '['], [0x0030, 'KC_RBRC', ']'],
    [0x0031, 'KC_BSLS', '\\'], [0x0033, 'KC_SCLN', ';'], [0x0034, 'KC_QUOT', "'"],
    [0x0035, 'KC_GRV', '`'], [0x0036, 'KC_COMM', ','], [0x0037, 'KC_DOT', '.'],
    [0x0038, 'KC_SLSH', '/'], [0x0039, 'KC_CAPS', 'Caps'],
    [0x003A, 'KC_F1', 'F1'], [0x003B, 'KC_F2', 'F2'], [0x003C, 'KC_F3', 'F3'], [0x003D, 'KC_F4', 'F4'],
    [0x003E, 'KC_F5', 'F5'], [0x003F, 'KC_F6', 'F6'], [0x0040, 'KC_F7', 'F7'], [0x0041, 'KC_F8', 'F8'],
    [0x0042, 'KC_F9', 'F9'], [0x0043, 'KC_F10', 'F10'], [0x0044, 'KC_F11', 'F11'], [0x0045, 'KC_F12', 'F12'],
    [0x0046, 'KC_PSCR', 'PrtSc'], [0x0047, 'KC_SCRL', 'ScrLk'], [0x0048, 'KC_PAUS', 'Pause'],
    [0x0049, 'KC_INS', 'Ins'], [0x004A, 'KC_HOME', 'Home'], [0x004B, 'KC_PGUP', 'PgUp'],
    [0x004C, 'KC_DEL', 'Del'], [0x004D, 'KC_END', 'End'], [0x004E, 'KC_PGDN', 'PgDn'],
    [0x004F, 'KC_RGHT', '→'], [0x0050, 'KC_LEFT', '←'], [0x0051, 'KC_DOWN', '↓'], [0x0052, 'KC_UP', '↑'],
    [0x0053, 'KC_NUM', 'NumLk'], [0x0054, 'KC_PSLS', 'KP /'], [0x0055, 'KC_PAST', 'KP *'],
    [0x0056, 'KC_PMNS', 'KP -'], [0x0057, 'KC_PPLS', 'KP +'], [0x0058, 'KC_PENT', 'KP Ent'],
    [0x0059, 'KC_P1', 'KP 1'], [0x005A, 'KC_P2', 'KP 2'], [0x005B, 'KC_P3', 'KP 3'],
    [0x005C, 'KC_P4', 'KP 4'], [0x005D, 'KC_P5', 'KP 5'], [0x005E, 'KC_P6', 'KP 6'],
    [0x005F, 'KC_P7', 'KP 7'], [0x0060, 'KC_P8', 'KP 8'], [0x0061, 'KC_P9', 'KP 9'],
    [0x0062, 'KC_P0', 'KP 0'], [0x0063, 'KC_PDOT', 'KP .'], [0x0065, 'KC_APP', 'Menu'],
    // Media
    [0x00A8, 'KC_MUTE', 'Mute'], [0x00A9, 'KC_VOLU', 'Vol+'], [0x00AA, 'KC_VOLD', 'Vol-'],
    [0x00AB, 'KC_MNXT', 'Next'], [0x00AC, 'KC_MPRV', 'Prev'], [0x00AD, 'KC_MSTP', 'Stop'],
    [0x00AE, 'KC_MPLY', 'Play'], [0x00BD, 'KC_BRIU', 'Bri+'], [0x00BE, 'KC_BRID', 'Bri-'],
    // Mouse (QMK 0.22+)
    [0x00CD, 'KC_MS_U', 'Ms ↑'], [0x00CE, 'KC_MS_D', 'Ms ↓'], [0x00CF, 'KC_MS_L', 'Ms ←'], [0x00D0, 'KC_MS_R', 'Ms →'],
    [0x00D1, 'KC_BTN1', 'MB1'], [0x00D2, 'KC_BTN2', 'MB2'], [0x00D3, 'KC_BTN3', 'MB3'],
    [0x00D4, 'KC_BTN4', 'MB4'], [0x00D5, 'KC_BTN5', 'MB5'],
    [0x00D9, 'KC_WH_U', 'Wh ↑'], [0x00DA, 'KC_WH_D', 'Wh ↓'], [0x00DB, 'KC_WH_L', 'Wh ←'], [0x00DC, 'KC_WH_R', 'Wh →'],
    // Modifiers
    [0x00E0, 'KC_LCTL', 'LCtl'], [0x00E1, 'KC_LSFT', 'LSft'], [0x00E2, 'KC_LALT', 'LAlt'], [0x00E3, 'KC_LGUI', 'LGui'],
    [0x00E4, 'KC_RCTL', 'RCtl'], [0x00E5, 'KC_RSFT', 'RSft'], [0x00E6, 'KC_RALT', 'RAlt'], [0x00E7, 'KC_RGUI', 'RGui'],
  ];

  // Shifted symbol shortcuts & Special Quantum Keycodes
  const EXTRA_KEYCODES = [
    [0x021E, 'KC_EXLM', '!'], [0x021F, 'KC_AT', '@'], [0x0220, 'KC_HASH', '#'],
    [0x0221, 'KC_DLR', '$'], [0x0222, 'KC_PERC', '%'], [0x0223, 'KC_CIRC', '^'],
    [0x0224, 'KC_AMPR', '&'], [0x0225, 'KC_ASTR', '*'], [0x0226, 'KC_LPRN', '('],
    [0x0227, 'KC_RPRN', ')'], [0x022D, 'KC_UNDS', '_'], [0x022E, 'KC_PLUS', '+'],
    [0x022F, 'KC_LCBR', '{'], [0x0230, 'KC_RCBR', '}'], [0x0231, 'KC_PIPE', '|'],
    [0x0233, 'KC_COLN', ':'], [0x0234, 'KC_DQUO', '"'], [0x0235, 'KC_TILD', '~'],
    [0x0236, 'KC_LT', '<'], [0x0237, 'KC_GT', '>'], [0x0238, 'KC_QUES', '?'],
    // Common Ctrl shortcuts
    [0x011D, 'LCTL(KC_Z)', 'Undo'], [0x011B, 'LCTL(KC_X)', 'Cut'],
    [0x0106, 'LCTL(KC_C)', 'Copy'], [0x0119, 'LCTL(KC_V)', 'Paste'],
    [0x0104, 'LCTL(KC_A)', 'SelAll'], [0x0116, 'LCTL(KC_S)', 'Save'],
    // RGB Matrix & System
    [0x7842, 'RM_TOGG', 'RGB Tog'], [0x7843, 'RM_NEXT', 'RGB Next'], [0x7844, 'RM_PREV', 'RGB Prev'],
    [0x7845, 'RM_HUEU', 'Hue+'], [0x7846, 'RM_HUED', 'Hue-'], [0x7847, 'RM_SATU', 'Sat+'],
    [0x7848, 'RM_SATD', 'Sat-'], [0x7849, 'RM_VALU', 'Bri+'], [0x784A, 'RM_VALD', 'Bri-'],
    [0x784B, 'RM_SPDU', 'Spd+'], [0x784C, 'RM_SPDD', 'Spd-'],
    [0x7C00, 'QK_BOOT', 'BOOT'], [0x7C03, 'EE_CLR', 'EE Clr'], [0x7C73, 'CW_TOGG', 'CapsWd'],
    // Tri-Layer & Layer Lock (https://docs.qmk.fm/feature_layers)
    [0x7C77, 'TL_LOWR', 'Lower'], [0x7C78, 'TL_UPPR', 'Upper'], [0x7C7B, 'QK_LLCK', 'LyrLock'],
  ];

  // Default ErgoKeeb Dual Trackball Custom Vial Keycodes (0x7E00+)
  const DEFAULT_CUSTOM_KEYCODES = [
    { code: 0x7E00, name: 'AM_TOGGLE', shortName: 'AM TGL', title: 'Toggle Auto-Mouse Layer' },
    { code: 0x7E01, name: 'SCROLL_TOGGLE', shortName: 'SCRL L', title: 'Toggle Left Trackball Scroll / Cursor' },
    { code: 0x7E02, name: 'SNIPE_MODE', shortName: 'SNIPE', title: 'Hold for Precision Snipe CPI' },
    { code: 0x7E03, name: 'CPI_UP', shortName: 'CPI+', title: 'Increase Right Trackball CPI' },
    { code: 0x7E04, name: 'CPI_DOWN', shortName: 'CPI-', title: 'Decrease Right Trackball CPI' },
    { code: 0x7E05, name: 'SCROLL_TOGGLE_R', shortName: 'SCRL R', title: 'Toggle Right Trackball Scroll / Cursor' },
  ];

  const CODE_TO_INFO = new Map();
  const NAME_TO_CODE = new Map();

  for (const [code, name, label] of [...BASIC_KEYCODES, ...EXTRA_KEYCODES]) {
    CODE_TO_INFO.set(code, { code, name, label });
    NAME_TO_CODE.set(name.toUpperCase(), code);
  }
  for (const ck of DEFAULT_CUSTOM_KEYCODES) {
    NAME_TO_CODE.set(ck.name.toUpperCase(), ck.code);
  }
  NAME_TO_CODE.set('QK_TRI_LAYER_LOWER', 0x7C77);
  NAME_TO_CODE.set('QK_TRI_LAYER_UPPER', 0x7C78);
  NAME_TO_CODE.set('QK_LAYER_LOCK', 0x7C7B);

  const MOD5_NAME_TO_MASK = {
    LCTL: 0x01, MOD_LCTL: 0x01,
    LSFT: 0x02, MOD_LSFT: 0x02,
    LALT: 0x04, MOD_LALT: 0x04,
    LGUI: 0x08, MOD_LGUI: 0x08,
    RCTL: 0x11, MOD_RCTL: 0x11,
    RSFT: 0x12, MOD_RSFT: 0x12,
    RALT: 0x14, MOD_RALT: 0x14,
    RGUI: 0x18, MOD_RGUI: 0x18,
  };

  function modBitsToMacro(mods5) {
    const isRight = (mods5 & 0x10) !== 0;
    const prefix = isRight ? 'MOD_R' : 'MOD_L';
    const parts = [];
    if (mods5 & 0x01) parts.push(`${prefix}CTL`);
    if (mods5 & 0x02) parts.push(`${prefix}SFT`);
    if (mods5 & 0x04) parts.push(`${prefix}ALT`);
    if (mods5 & 0x08) parts.push(`${prefix}GUI`);
    return parts.length ? parts.join(' | ') : `0x${(mods5 & 0x1F).toString(16).toUpperCase()}`;
  }

  function parseMod5Token(token) {
    const t = String(token || '').trim().toUpperCase();
    if (!t) return null;
    if (/^0X[0-9A-F]+$/.test(t)) return parseInt(t, 16) & 0x1F;
    if (/^\d+$/.test(t)) return parseInt(t, 10) & 0x1F;
    let mask = 0;
    for (const part of t.split('|')) {
      const p = part.trim();
      if (!(p in MOD5_NAME_TO_MASK)) return null;
      mask |= MOD5_NAME_TO_MASK[p];
    }
    return mask & 0x1F;
  }

  function modBitsToShort(mods5) {
    const isRight = (mods5 & 0x10) !== 0;
    const prefix = isRight ? 'R' : 'L';
    const parts = [];
    if (mods5 & 0x01) parts.push(`${prefix}Ctl`);
    if (mods5 & 0x02) parts.push(`${prefix}Sft`);
    if (mods5 & 0x04) parts.push(`${prefix}Alt`);
    if (mods5 & 0x08) parts.push(`${prefix}Gui`);
    return parts.join('+');
  }

  function keycodeToDisplay(code, customKeycodes = DEFAULT_CUSTOM_KEYCODES) {
    const c = Number(code) & 0xFFFF;
    if (CODE_TO_INFO.has(c)) {
      const info = CODE_TO_INFO.get(c);
      const kind = c <= 1 ? 'empty' : (c === 0x7C77 || c === 0x7C78 || c === 0x7C7B) ? 'layer' : 'basic';
      return { label: info.label, qmk: info.name, sub: kind === 'layer' ? 'Layer' : '', kind };
    }

    // Custom Vial keycodes (QK_KB_0 .. QK_KB_31)
    if (c >= 0x7E00 && c <= 0x7E1F) {
      const idx = c - 0x7E00;
      const ck = Array.isArray(customKeycodes) ? customKeycodes[idx] : null;
      const rawLbl = ck ? (ck.short || ck.shortName || ck.name) : `KB${idx}`;
      return {
        label: String(rawLbl).replace(/\n/g, ' '),
        qmk: ck ? ck.name : `QK_KB_${idx}`,
        sub: 'USER',
        kind: 'custom',
      };
    }

    // Tap Dance (0x5700 - 0x57FF)
    if (c >= 0x5700 && c <= 0x57FF) {
      const idx = c - 0x5700;
      return { label: `TD(${idx})`, qmk: `TD(${idx})`, sub: 'TapD', kind: 'td' };
    }

    // Macros (0x7700 - 0x77FF)
    if (c >= 0x7700 && c <= 0x77FF) {
      const idx = c - 0x7700;
      return { label: `M${idx}`, qmk: `M${idx}`, sub: 'Macro', kind: 'macro' };
    }

    // Layer keys (quantum/keycodes.h & quantum/quantum_keycodes.h)
    if (c >= 0x5000 && c <= 0x51FF) {
      const layer = (c >> 5) & 0x0F;
      const mod5 = c & 0x1F;
      return {
        label: `LM${layer}`,
        qmk: `LM(${layer}, ${modBitsToMacro(mod5)})`,
        sub: modBitsToShort(mod5),
        kind: 'layer',
      };
    }
    if (c >= 0x5200 && c <= 0x521F) return { label: `TO(${c - 0x5200})`, qmk: `TO(${c - 0x5200})`, sub: 'Layer', kind: 'layer' };
    if (c >= 0x5220 && c <= 0x523F) return { label: `MO(${c - 0x5220})`, qmk: `MO(${c - 0x5220})`, sub: 'Layer', kind: 'layer' };
    if (c >= 0x5240 && c <= 0x525F) return { label: `DF(${c - 0x5240})`, qmk: `DF(${c - 0x5240})`, sub: 'Layer', kind: 'layer' };
    if (c >= 0x5260 && c <= 0x527F) return { label: `TG(${c - 0x5260})`, qmk: `TG(${c - 0x5260})`, sub: 'Layer', kind: 'layer' };
    if (c >= 0x5280 && c <= 0x529F) return { label: `OSL(${c - 0x5280})`, qmk: `OSL(${c - 0x5280})`, sub: 'Layer', kind: 'layer' };
    if (c >= 0x52A0 && c <= 0x52BF) {
      const mod5 = c & 0x1F;
      return { label: `OSM ${modBitsToShort(mod5)}`, qmk: `OSM(${modBitsToMacro(mod5)})`, sub: 'OneShot', kind: 'modtap' };
    }
    if (c >= 0x52C0 && c <= 0x52DF) return { label: `TT(${c - 0x52C0})`, qmk: `TT(${c - 0x52C0})`, sub: 'TapTog', kind: 'layer' };
    if (c >= 0x52E0 && c <= 0x52FF) return { label: `PDF(${c - 0x52E0})`, qmk: `PDF(${c - 0x52E0})`, sub: 'PermDF', kind: 'layer' };

    // Layer-Tap LT(layer, kc): 0x4000 - 0x4FFF
    if (c >= 0x4000 && c <= 0x4FFF) {
      const layer = (c >> 8) & 0x0F;
      const kc = c & 0xFF;
      const base = CODE_TO_INFO.get(kc);
      const bLbl = base ? base.label : `0x${kc.toString(16)}`;
      const bName = base ? base.name : `0x${kc.toString(16)}`;
      return { label: bLbl, qmk: `LT(${layer}, ${bName})`, sub: `L${layer}`, kind: 'layer' };
    }

    // Mod-Tap MT(mod, kc): 0x2000 - 0x3FFF
    if (c >= 0x2000 && c <= 0x3FFF) {
      const mods5 = (c >> 8) & 0x1F;
      const kc = c & 0xFF;
      const base = CODE_TO_INFO.get(kc);
      const bLbl = base ? base.label : `0x${kc.toString(16)}`;
      const bName = base ? base.name : `0x${kc.toString(16)}`;
      const mShort = modBitsToShort(mods5);
      return { label: bLbl, qmk: `MT(${mShort}, ${bName})`, sub: mShort, kind: 'modtap' };
    }

    // Modified basic key (0x0100 - 0x1FFF)
    if (c >= 0x0100 && c <= 0x1FFF) {
      const mods5 = (c >> 8) & 0x1F;
      const kc = c & 0xFF;
      const base = CODE_TO_INFO.get(kc);
      const bLbl = base ? base.label : `0x${kc.toString(16)}`;
      const mShort = modBitsToShort(mods5);
      return { label: `${mShort}+${bLbl}`, qmk: `${mShort}(${base ? base.name : kc})`, sub: 'Mod', kind: 'basic' };
    }

    const hex = `0x${c.toString(16).toUpperCase().padStart(4, '0')}`;
    return { label: hex, qmk: hex, sub: 'Raw', kind: 'basic' };
  }

  function parseKeycodeString(str, customKeycodes = DEFAULT_CUSTOM_KEYCODES) {
    const s = String(str || '').trim().toUpperCase();
    if (!s) return 0;
    if (/^0X[0-9A-F]{1,4}$/.test(s)) return parseInt(s, 16) & 0xFFFF;
    if (Array.isArray(customKeycodes)) {
      const idx = customKeycodes.findIndex((ck) => ck && String(ck.name).toUpperCase() === s);
      if (idx >= 0) return 0x7E00 + idx;
    }
    if (NAME_TO_CODE.has(s)) return NAME_TO_CODE.get(s);

    let m;
    if ((m = s.match(/^QK_KB_(\d+)$/))) return 0x7E00 + (parseInt(m[1], 10) & 0x1F);
    if ((m = s.match(/^TD\((\d+)\)$/))) return 0x5700 + (parseInt(m[1], 10) & 0xFF);
    if ((m = s.match(/^M(\d+)$/))) return 0x7700 + (parseInt(m[1], 10) & 0xFF);
    if ((m = s.match(/^MO\((\d+)\)$/))) return 0x5220 + (parseInt(m[1], 10) & 0x1F);
    if ((m = s.match(/^TG\((\d+)\)$/))) return 0x5260 + (parseInt(m[1], 10) & 0x1F);
    if ((m = s.match(/^TO\((\d+)\)$/))) return 0x5200 + (parseInt(m[1], 10) & 0x1F);
    if ((m = s.match(/^DF\((\d+)\)$/))) return 0x5240 + (parseInt(m[1], 10) & 0x1F);
    if ((m = s.match(/^OSL\((\d+)\)$/))) return 0x5280 + (parseInt(m[1], 10) & 0x1F);
    if ((m = s.match(/^TT\((\d+)\)$/))) return 0x52C0 + (parseInt(m[1], 10) & 0x1F);
    if ((m = s.match(/^PDF\((\d+)\)$/))) return 0x52E0 + (parseInt(m[1], 10) & 0x1F);
    if ((m = s.match(/^OSM\(([^)]+)\)$/))) {
      const mod5 = parseMod5Token(m[1]);
      if (mod5 === null) return null;
      return 0x52A0 | mod5;
    }
    if ((m = s.match(/^LM\((\d+)\s*,\s*([^)]+)\)$/))) {
      const l = parseInt(m[1], 10) & 0x0F;
      const mod5 = parseMod5Token(m[2]);
      if (mod5 === null) return null;
      return 0x5000 | (l << 5) | mod5;
    }
    if ((m = s.match(/^LT\((\d+)\s*,\s*([A-Z0-9_]+)\)$/))) {
      const l = parseInt(m[1], 10) & 0x0F;
      const b = NAME_TO_CODE.get(m[2]) ?? 0;
      return 0x4000 | (l << 8) | (b & 0xFF);
    }
    if ((m = s.match(/^MT\(([^,]+)\s*,\s*([A-Z0-9_]+)\)$/))) {
      const mod5 = parseMod5Token(m[1]);
      if (mod5 === null) return null;
      const b = NAME_TO_CODE.get(m[2]) ?? 0;
      return 0x2000 | (mod5 << 8) | (b & 0xFF);
    }
    if ((m = s.match(/^(LCTL|LSFT|LALT|LGUI|RCTL|RSFT|RALT|RGUI)_T\(([A-Z0-9_]+)\)$/))) {
      const modMap = { LCTL: 0x01, LSFT: 0x02, LALT: 0x04, LGUI: 0x08, RCTL: 0x11, RSFT: 0x12, RALT: 0x14, RGUI: 0x18 };
      const b = NAME_TO_CODE.get(m[2]) ?? 0;
      return 0x2000 | (modMap[m[1]] << 8) | (b & 0xFF);
    }
    if ((m = s.match(/^(LCTL|LSFT|LALT|LGUI|RCTL|RSFT|RALT|RGUI)\(([A-Z0-9_]+)\)$/))) {
      const modMap = { LCTL: 0x01, LSFT: 0x02, LALT: 0x04, LGUI: 0x08, RCTL: 0x11, RSFT: 0x12, RALT: 0x14, RGUI: 0x18 };
      const b = NAME_TO_CODE.get(m[2]) ?? 0;
      return (modMap[m[1]] << 8) | (b & 0xFF);
    }
    return null;
  }

  // ==================== FULL KLE / VIAL.JSON LAYOUT PARSER ====================
  function rotatePoint(px, py, rx, ry, deg) {
    if (!deg) return [px, py];
    const rad = (deg * Math.PI) / 180;
    const cos = Math.cos(rad);
    const sin = Math.sin(rad);
    const dx = px - rx;
    const dy = py - ry;
    return [rx + dx * cos - dy * sin, ry + dx * sin + dy * cos];
  }

  function parseVialLayout(vialDef) {
    const keymap = vialDef?.layouts?.keymap;
    const labels = Array.isArray(vialDef?.layouts?.labels) ? vialDef.layouts.labels : [];
    const rows = Number(vialDef?.matrix?.rows) || 8;
    const cols = Number(vialDef?.matrix?.cols) || 7;
    const customKeycodes = Array.isArray(vialDef?.customKeycodes)
      ? vialDef.customKeycodes.map((ck, idx) => ({
          code: 0x7E00 + idx,
          name: ck.name || `QK_KB_${idx}`,
          shortName: ck.shortName || ck.short || ck.name || `KB${idx}`,
          title: ck.title || ck.name || '',
        }))
      : [];

    const keys = [];
    const cur = { x: 0, y: 0, w: 1, h: 1, r: 0, rx: 0, ry: 0, d: false };

    if (Array.isArray(keymap)) {
      for (const row of keymap) {
        if (!Array.isArray(row)) continue;
        for (const item of row) {
          if (item && typeof item === 'object') {
            if (item.rx !== undefined || item.ry !== undefined) {
              if (item.rx !== undefined) cur.rx = Number(item.rx) || 0;
              if (item.ry !== undefined) cur.ry = Number(item.ry) || 0;
              cur.x = cur.rx;
              cur.y = cur.ry;
            }
            if (item.r !== undefined) cur.r = Number(item.r) || 0;
            if (item.x !== undefined) cur.x += Number(item.x) || 0;
            if (item.y !== undefined) cur.y += Number(item.y) || 0;
            if (item.w !== undefined) cur.w = Number(item.w) || 1;
            if (item.h !== undefined) cur.h = Number(item.h) || 1;
            if (item.d !== undefined) cur.d = Boolean(item.d);
          } else if (typeof item === 'string') {
            if (!cur.d) {
              const parts = item.split('\n');
              const coordMatch = (parts[0] || '').trim().match(/^(\d+)\s*,\s*(\d+)$/);
              const optMatch = (parts[3] || '').trim().match(/^(\d+)\s*,\s*(\d+)$/);
              const isEncoder = (parts[9] || '').trim().toLowerCase() === 'e';

              if (coordMatch) {
                const a = parseInt(coordMatch[1], 10);
                const b = parseInt(coordMatch[2], 10);
                keys.push({
                  r: isEncoder ? -1 : a,
                  c: isEncoder ? -1 : b,
                  isEncoder,
                  encIdx: isEncoder ? a : -1,
                  encDir: isEncoder ? b : -1,
                  x: cur.x,
                  y: cur.y,
                  w: cur.w,
                  h: cur.h,
                  rot: cur.r,
                  rx: cur.rx,
                  ry: cur.ry,
                  optIdx: optMatch ? parseInt(optMatch[1], 10) : -1,
                  optVal: optMatch ? parseInt(optMatch[2], 10) : -1,
                });
              }
            }
            cur.x += cur.w;
            cur.w = 1;
            cur.h = 1;
            cur.d = false;
          }
        }
        cur.y += 1;
        cur.x = cur.rx;
      }
    }

    // Compute accurate rotated bounding box across all keys
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const k of keys) {
      const corners = [
        [k.x, k.y],
        [k.x + k.w, k.y],
        [k.x, k.y + k.h],
        [k.x + k.w, k.y + k.h],
      ];
      for (const [cx, cy] of corners) {
        const [rx, ry] = rotatePoint(cx, cy, k.rx, k.ry, k.rot);
        if (rx < minX) minX = rx;
        if (ry < minY) minY = ry;
        if (rx > maxX) maxX = rx;
        if (ry > maxY) maxY = ry;
      }
    }
    if (!keys.length) {
      minX = 0; minY = 0; maxX = 14; maxY = 4;
    }

    const encoderCount = keys.reduce((acc, k) => (k.isEncoder ? Math.max(acc, k.encIdx + 1) : acc), 0);

    return {
      name: vialDef?.name || 'Vial Keyboard',
      rows,
      cols,
      lighting: vialDef?.lighting || 'none',
      labels,
      customKeycodes,
      encoderCount,
      keys,
      bounds: {
        minX,
        minY,
        maxX,
        maxY,
        width: Math.max(1, maxX - minX),
        height: Math.max(1, maxY - minY),
      },
    };
  }

  // VIA / Vial layout options bitfield codec
  function labelBitWidth(lbl) {
    if (Array.isArray(lbl)) {
      const choices = Math.max(1, lbl.length - 1);
      return choices <= 1 ? 1 : Math.ceil(Math.log2(choices));
    }
    return 1;
  }

  function decodeLayoutOptions(rawVal, labels) {
    if (!Array.isArray(labels) || !labels.length) return [];
    const totalBits = labels.reduce((s, l) => s + labelBitWidth(l), 0);
    let shift = totalBits;
    return labels.map((lbl) => {
      const w = labelBitWidth(lbl);
      shift -= w;
      return (rawVal >>> shift) & ((1 << w) - 1);
    });
  }

  function encodeLayoutOptions(values, labels) {
    if (!Array.isArray(labels) || !labels.length) return 0;
    let out = 0;
    for (let i = 0; i < labels.length; i++) {
      const w = labelBitWidth(labels[i]);
      const mask = (1 << w) - 1;
      out = ((out << w) | ((Number(values[i]) || 0) & mask)) >>> 0;
    }
    return out;
  }

  // Built-in Demo Board Vial Definitions (matches real ErgoKeeb keyboards)
  const DEMO_BOARDS = {
    ekcorne_tb: {
      name: 'EKCorne TB (Dual Trackball)',
      matrix: { rows: 8, cols: 7 },
      lighting: 'vialrgb',
      pointing: { left: true, right: true, isTrackpad: false },
      customKeycodes: DEFAULT_CUSTOM_KEYCODES,
      layouts: {
        keymap: [
          [{ y: 1, x: 3.5 }, '0,3', { x: 7.5 }, '4,3'],
          [{ y: -0.875, x: 2.5 }, '0,2', { x: 1 }, '0,4', { x: 5.5 }, '4,4', { x: 1 }, '4,2'],
          [{ y: -0.875, x: 5.5 }, '0,5', { x: 3.5 }, '4,5'],
          [{ y: -0.875, x: 0.5 }, '0,0', '0,1', { x: 11.5 }, '4,1', '4,0'],
          [{ y: -0.375, x: 3.5 }, '1,3', { x: 7.5 }, '5,3'],
          [{ y: -0.875, x: 2.5 }, '1,2', { x: 1 }, '1,4', { x: 5.5 }, '5,4', { x: 1 }, '5,2'],
          [{ y: -0.875, x: 5.5 }, '1,5', { x: 3.5 }, '5,5'],
          [{ y: -0.875, x: 0.5 }, '1,0', '1,1', { x: 11.5 }, '5,1', '5,0'],
          [{ y: -0.375, x: 3.5 }, '2,3', { x: 7.5 }, '6,3'],
          [{ y: -0.875, x: 2.5 }, '2,2', { x: 1 }, '2,4', { x: 5.5 }, '6,4', { x: 1 }, '6,2'],
          [{ y: -0.875, x: 5.5 }, '2,5', { x: 3.5 }, '6,5'],
          [{ y: -0.875, x: 0.5 }, '2,0', '2,1', { x: 11.5 }, '6,1', '6,0'],
          [{ y: -0.125, x: 4 }, '3,3', { x: 6.5 }, '7,3'],
          [{ r: 15, rx: 4.5, ry: 9.1, y: -4.85, x: -0.5 }, '3,4'],
          [{ r: 30, rx: 5.4, ry: 9.3, y: -4.85, x: -1.4, h: 1.5 }, '3,5'],
          [{ r: -30, rx: 11.1, y: -5.05, x: 0.4, h: 1.5 }, '7,5'],
          [{ r: -15, rx: 12, ry: 9.1, y: -4.85, x: -0.5 }, '7,4'],
        ],
      },
    },
    corne_right_tb: {
      name: 'Corne v4 (Right Trackball · 44-Key)',
      matrix: { rows: 8, cols: 7 },
      lighting: 'vialrgb',
      pointing: { left: false, right: true, isTrackpad: false },
      customKeycodes: [],
      layouts: {
        keymap: [
          [{ y: 1, x: 3.5 }, '0,3', { x: 7.5 }, '4,3'],
          [{ y: -0.875, x: 2.5 }, '0,2', { x: 1 }, '0,4', { x: 5.5 }, '4,4', { x: 1 }, '4,2'],
          [{ y: -0.875, x: 5.5 }, '0,5', { x: 3.5 }, '4,5'],
          [{ y: -0.875, x: 0.5 }, '0,0', '0,1', { x: 11.5 }, '4,1', '4,0'],
          [{ y: -0.675, x: 6.5 }, '0,6'],
          [{ y: -0.7, x: 3.5 }, '1,3', { x: 7.5 }, '5,3'],
          [{ y: -0.875, x: 2.5 }, '1,2', { x: 1 }, '1,4', { x: 5.5 }, '5,4', { x: 1 }, '5,2'],
          [{ y: -0.875, x: 5.5 }, '1,5', { x: 3.5 }, '5,5'],
          [{ y: -0.875, x: 0.5 }, '1,0', '1,1', { x: 11.5 }, '5,1', '5,0'],
          [{ y: -0.625, x: 6.5 }, '1,6'],
          [{ y: -0.75, x: 3.5 }, '2,3', { x: 7.5 }, '6,3'],
          [{ y: -0.875, x: 2.5 }, '2,2', { x: 1 }, '2,4', { x: 5.5 }, '6,4', { x: 1 }, '6,2'],
          [{ y: -0.875, x: 5.5 }, '2,5', { x: 3.5 }, '6,5'],
          [{ y: -0.875, x: 0.5 }, '2,0', '2,1', { x: 11.5 }, '6,1', '6,0'],
          [{ y: -0.125, x: 4 }, '3,3', { x: 6.5 }, '7,3'],
          [{ r: 15, rx: 4.5, ry: 9.1, y: -4.85, x: -0.5 }, '3,4'],
          [{ r: 30, rx: 5.4, ry: 9.3, y: -4.85, x: -1.4, h: 1.5 }, '3,5'],
          [{ r: -30, rx: 11.1, y: -5.05, x: 0.4, h: 1.5 }, '7,5'],
          [{ r: -15, rx: 12, ry: 9.1, y: -4.85, x: -0.5 }, '7,4'],
        ],
      },
    },
    ekbox_3x5: {
      name: 'EKBOX (3x5+3 Split)',
      matrix: { rows: 8, cols: 5 },
      lighting: 'none',
      pointing: { left: false, right: true, isTrackpad: false },
      customKeycodes: [],
      layouts: {
        keymap: [
          [{ y: 1, x: 3.5 }, '0,3', { x: 7.5 }, '4,3'],
          [{ y: -0.875, x: 2.5 }, '0,2', { x: 1 }, '0,4', { x: 5.5 }, '4,4', { x: 1 }, '4,2'],
          [{ y: -0.75, x: 0.5 }, '0,0', '0,1', { x: 11.5 }, '4,1', '4,0'],
          [{ y: -0.375, x: 3.5 }, '1,3', { x: 7.5 }, '5,3'],
          [{ y: -0.875, x: 2.5 }, '1,2', { x: 1 }, '1,4', { x: 5.5 }, '5,4', { x: 1 }, '5,2'],
          [{ y: -0.75, x: 0.5 }, '1,0', '1,1', { x: 11.5 }, '5,1', '5,0'],
          [{ y: -0.375, x: 3.5 }, '2,3', { x: 7.5 }, '6,3'],
          [{ y: -0.875, x: 2.5 }, '2,2', { x: 1 }, '2,4', { x: 5.5 }, '6,4', { x: 1 }, '6,2'],
          [{ y: -0.75, x: 0.5 }, '2,0', '2,1', { x: 11.5 }, '6,1', '6,0'],
          [{ y: -0.125, x: 4 }, '3,2', { x: 6.5 }, '7,2'],
          [{ r: 15, rx: 4.5, ry: 9.1, y: -4.85, x: -0.5 }, '3,3'],
          [{ r: 30, rx: 5.4, ry: 9.3, y: -4.85, x: -1.4, h: 1.5 }, '3,4'],
          [{ r: -30, rx: 11.1, y: -5.05, x: 0.4, h: 1.5 }, '7,4'],
          [{ r: -15, rx: 12, ry: 9.1, y: -4.85, x: -0.5 }, '7,3'],
        ],
      },
    },
    corne_dual_tp: {
      name: 'Corne v4 (Dual Trackpad)',
      matrix: { rows: 8, cols: 7 },
      lighting: 'vialrgb',
      pointing: { left: true, right: true, isTrackpad: true },
      customKeycodes: DEFAULT_CUSTOM_KEYCODES,
      layouts: {
        keymap: [
          [{ y: 1, x: 3.5 }, '0,3', { x: 7.5 }, '4,3'],
          [{ y: -0.875, x: 2.5 }, '0,2', { x: 1 }, '0,4', { x: 5.5 }, '4,4', { x: 1 }, '4,2'],
          [{ y: -0.875, x: 5.5 }, '0,5', { x: 3.5 }, '4,5'],
          [{ y: -0.875, x: 0.5 }, '0,0', '0,1', { x: 11.5 }, '4,1', '4,0'],
          [{ y: -0.375, x: 3.5 }, '1,3', { x: 7.5 }, '5,3'],
          [{ y: -0.875, x: 2.5 }, '1,2', { x: 1 }, '1,4', { x: 5.5 }, '5,4', { x: 1 }, '5,2'],
          [{ y: -0.875, x: 5.5 }, '1,5', { x: 3.5 }, '5,5'],
          [{ y: -0.875, x: 0.5 }, '1,0', '1,1', { x: 11.5 }, '5,1', '5,0'],
          [{ y: -0.375, x: 3.5 }, '2,3', { x: 7.5 }, '6,3'],
          [{ y: -0.875, x: 2.5 }, '2,2', { x: 1 }, '2,4', { x: 5.5 }, '6,4', { x: 1 }, '6,2'],
          [{ y: -0.875, x: 5.5 }, '2,5', { x: 3.5 }, '6,5'],
          [{ y: -0.875, x: 0.5 }, '2,0', '2,1', { x: 11.5 }, '6,1', '6,0'],
          [{ y: -0.125, x: 4 }, '3,3', { x: 6.5 }, '7,3'],
          [{ r: 15, rx: 4.5, ry: 9.1, y: -4.85, x: -0.5 }, '3,4'],
          [{ r: 30, rx: 5.4, ry: 9.3, y: -4.85, x: -1.4, h: 1.5 }, '3,5'],
          [{ r: -30, rx: 11.1, y: -5.05, x: 0.4, h: 1.5 }, '7,5'],
          [{ r: -15, rx: 12, ry: 9.1, y: -4.85, x: -0.5 }, '7,4'],
        ],
      },
    },
  };

  const EKCORNE_TB_LAYOUT = parseVialLayout(DEMO_BOARDS.ekcorne_tb);

  // Demo default keymap (supports 8x7 and 8x5 cleanly)
  function buildDemoKeymap(rows = 8, cols = 7) {
    const layers = Array.from({ length: 6 }, () =>
      Array.from({ length: rows }, () => Array(cols).fill(0))
    );
    const setRow = (l, r, arr) => {
      if (r >= rows) return;
      arr.forEach((v, c) => { if (c < cols) layers[l][r][c] = v; });
    };
    // Layer 0 BASE
    setRow(0, 0, [0x39, 0x14, 0x1A, 0x08, 0x15, 0x17, 0xD2]);
    setRow(0, 1, [0xE0, 0x2804, 0x2416, 0x2107, 0x2209, 0x0A, 0xD1]);
    setRow(0, 2, [0xE1, 0x011D, 0x011B, 0x0106, 0x0119, 0x05, 0]);
    setRow(0, 3, [0, 0, 0xE4, 0xE4, 0x442B, 0x412C, 0]);
    setRow(0, 4, [0x46, 0x13, 0x12, 0x0C, 0x18, 0x1C, 0]);
    setRow(0, 5, [0x4C, 0x3833, 0x340F, 0x310E, 0x320D, 0x0B, 0]);
    setRow(0, 6, [0x29, 0x38, 0x37, 0x36, 0x10, 0x11, 0]);
    setRow(0, 7, [0, 0, 0x4529, 0x4529, 0x432A, 0x4228, 0]);
    // Layer 4 MOUSE
    setRow(4, 0, [0, 0, 0x7E02, 0x7E01, 0x7E00, 0xD9, 0]);
    setRow(4, 1, [0, 0xD4, 0xD3, 0xD2, 0xD1, 0xDA, 0]);
    setRow(4, 2, [0, 0xE1, 0xE0, 0xE2, 0xE3, 0, 0]);
    setRow(4, 3, [0, 0, 1, 1, 1, 1, 0]);
    setRow(4, 4, [0, 0x7E03, 0xDA, 0xCD, 0xD9, 0x7E05, 0]);
    setRow(4, 5, [0, 0x7E04, 0xD0, 0xCE, 0xCF, 0, 0]);
    setRow(4, 7, [0, 0, 1, 1, 1, 1, 0]);
    return layers;
  }

  // VialRGB Effect Names (exact match to quantum/vialrgb_effects.inc)
  const VIALRGB_EFFECTS = {
    0: 'Off', 1: 'Direct', 2: 'Solid Color', 3: 'Alphas Mods', 4: 'Gradient Up Down',
    5: 'Gradient Left Right', 6: 'Breathing', 7: 'Band Sat', 8: 'Band Val',
    9: 'Band Pinwheel Sat', 10: 'Band Pinwheel Val', 11: 'Band Spiral Sat', 12: 'Band Spiral Val',
    13: 'Cycle All', 14: 'Cycle Left Right', 15: 'Cycle Up Down', 16: 'Rainbow Moving Chevron',
    17: 'Cycle Out In', 18: 'Cycle Out In Dual', 19: 'Cycle Pinwheel', 20: 'Cycle Spiral',
    21: 'Dual Beacon', 22: 'Rainbow Beacon', 23: 'Rainbow Pinwheels', 24: 'Raindrops',
    25: 'Jellybean Raindrops', 26: 'Hue Breathing', 27: 'Hue Pendulum', 28: 'Hue Wave',
    29: 'Typing Heatmap', 30: 'Digital Rain', 31: 'Solid Reactive Simple', 32: 'Solid Reactive',
    33: 'Solid Reactive Wide', 34: 'Solid Reactive Multiwide', 35: 'Solid Reactive Cross',
    36: 'Solid Reactive Multicross', 37: 'Solid Reactive Nexus', 38: 'Solid Reactive Multinexus',
    39: 'Splash', 40: 'Multisplash', 41: 'Solid Splash', 42: 'Solid Multisplash',
    43: 'Pixel Rain', 44: 'Pixel Fractal',
  };

  // QMK Settings Definitions (exact QSIDs from quantum/qmk_settings.c)
  const QMK_SETTINGS_DEFS = [
    { qsid: 7,  title: 'Tapping Term (ms)', group: 'Tap-Hold', type: 'u16', min: 50, max: 1000, desc: 'Duration before a Mod-Tap or Layer-Tap counts as a Hold.' },
    { qsid: 22, title: 'Permissive Hold', group: 'Tap-Hold', type: 'bool', desc: 'Trigger Hold immediately if another key is tapped and released while holding.' },
    { qsid: 23, title: 'Hold On Other Key Press', group: 'Tap-Hold', type: 'bool', desc: 'Immediately trigger Hold when another key is pressed.' },
    { qsid: 24, title: 'Retro Tapping', group: 'Tap-Hold', type: 'bool', desc: 'Send the tap keycode if a dual-role key is released with no other key pressed.' },
    { qsid: 25, title: 'Quick Tap Term (ms)', group: 'Tap-Hold', type: 'u16', min: 0, max: 500, desc: 'Double-tap window to repeat the tap key instead of holding.' },
    { qsid: 26, title: 'Chordal Hold', group: 'Tap-Hold', type: 'bool', desc: 'Settle opposite-hand chords as Hold and same-hand rolls as Tap.' },
    { qsid: 27, title: 'Flow Tap Term (ms)', group: 'Tap-Hold', type: 'u16', min: 0, max: 500, desc: 'Disable hold during fast typing streaks within this interval.' },
    { qsid: 2,  title: 'Combo Term (ms)', group: 'Combos', type: 'u16', min: 10, max: 500, desc: 'Time window for pressing combo keys together.' },
    { qsid: 6,  title: 'One-Shot Timeout (ms)', group: 'One-Shot', type: 'u16', min: 0, max: 5000, desc: 'Timeout before a one-shot modifier or layer cancels.' },
    { qsid: 5,  title: 'One-Shot Tap Toggle', group: 'One-Shot', type: 'u8', min: 1, max: 10, desc: 'Taps needed to lock a one-shot key.' },
    { qsid: 18, title: 'Tap Code Delay (ms)', group: 'General', type: 'u16', min: 0, max: 100, desc: 'Delay between key down and key up on tapped macros.' },
    { qsid: 20, title: 'Tapping Toggle (TT)', group: 'General', type: 'u8', min: 1, max: 10, desc: 'Taps required to toggle TT(layer).' },
    { qsid: 4,  title: 'Auto-Shift Timeout (ms)', group: 'Auto-Shift', type: 'u16', min: 50, max: 500, desc: 'Hold duration to emit shifted character if Auto-Shift is enabled.' },
  ];

  // Keycode Picker Tabs (User/Custom tab is dynamically built per connected keyboard)
  function getPickerTabs(customKeycodes = [], layerCount = 8) {
    const customCodes = Array.isArray(customKeycodes) && customKeycodes.length
      ? customKeycodes.map((_, i) => 0x7E00 + i)
      : [];
    const nLayers = Math.max(6, Math.min(16, Number(layerCount) || 8));
    const layerRange = (base) => Array.from({ length: nLayers }, (_, i) => base + i);

    const tabs = {
      'Basic': [
        0x0001, 0x0000, 0x0029, 0x002B, 0x0039, 0x002C, 0x0028, 0x002A, 0x004C,
        0x0014, 0x001A, 0x0008, 0x0015, 0x0017, 0x001C, 0x0018, 0x000C, 0x0012, 0x0013,
        0x0004, 0x0016, 0x0007, 0x0009, 0x000A, 0x000B, 0x000D, 0x000E, 0x000F, 0x0033,
        0x001D, 0x001B, 0x0006, 0x0019, 0x0005, 0x0011, 0x0010, 0x0036, 0x0037, 0x0038,
        0x001E, 0x001F, 0x0020, 0x0021, 0x0022, 0x0023, 0x0024, 0x0025, 0x0026, 0x0027,
        0x002D, 0x002E, 0x002F, 0x0030, 0x0031, 0x0034, 0x0035,
      ],
      'Layers': [
        ...layerRange(0x5220), // MO(n) — Momentary
        ...layerRange(0x5260), // TG(n) — Toggle
        ...layerRange(0x52C0), // TT(n) — Tap-Toggle
        ...layerRange(0x5200), // TO(n) — Turn On exclusively
        ...layerRange(0x5280), // OSL(n) — One-Shot Layer
        ...layerRange(0x5240), // DF(n) — Default Layer
        ...layerRange(0x52E0), // PDF(n) — Persistent Default Layer
        0x7C77, 0x7C78, 0x7C7B, // TL_LOWR, TL_UPPR, QK_LLCK
      ],
      'Symbols & Nav': [
        0x021E, 0x021F, 0x0220, 0x0221, 0x0222, 0x0223, 0x0224, 0x0225, 0x0226, 0x0227,
        0x022D, 0x022E, 0x022F, 0x0230, 0x0231, 0x0233, 0x0234, 0x0235, 0x0236, 0x0237, 0x0238,
        0x0052, 0x0051, 0x0050, 0x004F, 0x004A, 0x004D, 0x004B, 0x004E, 0x0049, 0x0046,
        0x003A, 0x003B, 0x003C, 0x003D, 0x003E, 0x003F, 0x0040, 0x0041, 0x0042, 0x0043, 0x0044, 0x0045,
      ],
      'Mods & One-Shot': [
        0x00E0, 0x00E1, 0x00E2, 0x00E3, 0x00E4, 0x00E5, 0x00E6, 0x00E7,
        0x011D, 0x011B, 0x0106, 0x0119, 0x0104, 0x0116,
        0x52A1, 0x52A2, 0x52A4, 0x52A8, 0x52B1, 0x52B2, 0x52B4, 0x52B8,
      ],
      'Mouse & Trackball': [
        ...customCodes,
        0x00D1, 0x00D2, 0x00D3, 0x00D4, 0x00D5,
        0x00D9, 0x00DA, 0x00DB, 0x00DC,
        0x00CD, 0x00CE, 0x00CF, 0x00D0,
      ],
      'Macros & TD': [
        ...Array.from({ length: 16 }, (_, i) => 0x7700 + i),
        ...Array.from({ length: 16 }, (_, i) => 0x5700 + i),
      ],
      'Media & RGB': [
        0x00A9, 0x00AA, 0x00A8, 0x00AE, 0x00AB, 0x00AC, 0x00AD, 0x00BD, 0x00BE,
        0x7842, 0x7843, 0x7844, 0x7845, 0x7846, 0x7847, 0x7848, 0x7849, 0x784A, 0x784B, 0x784C,
        0x7C73, 0x7C00, 0x7C03,
      ],
    };
    if (customCodes.length) {
      tabs['Board Custom'] = customCodes;
    }
    return tabs;
  }

  const PICKER_TABS = getPickerTabs(DEFAULT_CUSTOM_KEYCODES);

  global.ErgoKeebKeycodes = {
    BASIC_KEYCODES,
    DEFAULT_CUSTOM_KEYCODES,
    DEMO_BOARDS,
    EKCORNE_TB_LAYOUT,
    VIALRGB_EFFECTS,
    QMK_SETTINGS_DEFS,
    PICKER_TABS,
    getPickerTabs,
    parseVialLayout,
    decodeLayoutOptions,
    encodeLayoutOptions,
    keycodeToDisplay,
    parseKeycodeString,
    buildDemoKeymap,
  };
})(window);
