// ErgoKeeb Configurator — QMK / Vial v6 16-bit Keycode Tables & Split Layout Definitions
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
  ];

  // Default ErgoKeeb Dual Trackball Custom Vial Keycodes (0x7E00+)
  const DEFAULT_CUSTOM_KEYCODES = [
    { code: 0x7E00, name: 'AM_TOGGLE', short: 'AM TGL', title: 'Toggle Auto-Mouse Layer' },
    { code: 0x7E01, name: 'SCROLL_TOGGLE', short: 'SCRL L', title: 'Toggle Left Trackball Scroll / Cursor' },
    { code: 0x7E02, name: 'SNIPE_MODE', short: 'SNIPE', title: 'Hold for Precision Snipe CPI' },
    { code: 0x7E03, name: 'CPI_UP', short: 'CPI+', title: 'Increase Right Trackball CPI' },
    { code: 0x7E04, name: 'CPI_DOWN', short: 'CPI-', title: 'Decrease Right Trackball CPI' },
    { code: 0x7E05, name: 'SCROLL_TOGGLE_R', short: 'SCRL R', title: 'Toggle Right Trackball Scroll / Cursor' },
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
      return { label: info.label, qmk: info.name, sub: '', kind: c <= 1 ? 'empty' : 'basic' };
    }

    // Custom Vial keycodes (QK_KB_0 .. QK_KB_31)
    if (c >= 0x7E00 && c <= 0x7E1F) {
      const idx = c - 0x7E00;
      const ck = customKeycodes[idx];
      return {
        label: ck ? (ck.short || ck.shortName || ck.name) : `KB${idx}`,
        qmk: ck ? ck.name : `QK_KB_${idx}`,
        sub: 'EK',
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

    // Layer keys
    if (c >= 0x5200 && c <= 0x521F) return { label: `TO(${c - 0x5200})`, qmk: `TO(${c - 0x5200})`, sub: 'Layer', kind: 'layer' };
    if (c >= 0x5220 && c <= 0x523F) return { label: `MO(${c - 0x5220})`, qmk: `MO(${c - 0x5220})`, sub: 'Layer', kind: 'layer' };
    if (c >= 0x5240 && c <= 0x525F) return { label: `DF(${c - 0x5240})`, qmk: `DF(${c - 0x5240})`, sub: 'Layer', kind: 'layer' };
    if (c >= 0x5260 && c <= 0x527F) return { label: `TG(${c - 0x5260})`, qmk: `TG(${c - 0x5260})`, sub: 'Layer', kind: 'layer' };
    if (c >= 0x5280 && c <= 0x529F) return { label: `OSL(${c - 0x5280})`, qmk: `OSL(${c - 0x5280})`, sub: 'Layer', kind: 'layer' };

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

  function parseKeycodeString(str) {
    const s = String(str || '').trim().toUpperCase();
    if (!s) return 0;
    if (/^0X[0-9A-F]{1,4}$/.test(s)) return parseInt(s, 16) & 0xFFFF;
    if (NAME_TO_CODE.has(s)) return NAME_TO_CODE.get(s);

    let m;
    if ((m = s.match(/^TD\((\d+)\)$/))) return 0x5700 + (parseInt(m[1], 10) & 0xFF);
    if ((m = s.match(/^M(\d+)$/))) return 0x7700 + (parseInt(m[1], 10) & 0xFF);
    if ((m = s.match(/^MO\((\d+)\)$/))) return 0x5220 + (parseInt(m[1], 10) & 0x1F);
    if ((m = s.match(/^TG\((\d+)\)$/))) return 0x5260 + (parseInt(m[1], 10) & 0x1F);
    if ((m = s.match(/^TO\((\d+)\)$/))) return 0x5200 + (parseInt(m[1], 10) & 0x1F);
    if ((m = s.match(/^DF\((\d+)\)$/))) return 0x5240 + (parseInt(m[1], 10) & 0x1F);
    if ((m = s.match(/^OSL\((\d+)\)$/))) return 0x5280 + (parseInt(m[1], 10) & 0x1F);
    if ((m = s.match(/^LT\((\d+)\s*,\s*([A-Z0-9_]+)\)$/))) {
      const l = parseInt(m[1], 10) & 0x0F;
      const b = NAME_TO_CODE.get(m[2]) ?? 0;
      return 0x4000 | (l << 8) | (b & 0xFF);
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

  // Built-in EKCorne TB 42-key physical layout (matches rev4_1_trackball_dual/keyboard.json & vial.json)
  const EKCORNE_TB_LAYOUT = {
    name: 'EKCorne TB',
    rows: 8,
    cols: 7,
    keys: [
      // Row 0 Left + Right
      { r: 0, c: 0, x: 0, y: 0.3 }, { r: 0, c: 1, x: 1, y: 0.3 }, { r: 0, c: 2, x: 2, y: 0.1 },
      { r: 0, c: 3, x: 3, y: 0 },   { r: 0, c: 4, x: 4, y: 0.1 }, { r: 0, c: 5, x: 5, y: 0.2 },
      { r: 4, c: 5, x: 9, y: 0.2 }, { r: 4, c: 4, x: 10, y: 0.1 }, { r: 4, c: 3, x: 11, y: 0 },
      { r: 4, c: 2, x: 12, y: 0.1 }, { r: 4, c: 1, x: 13, y: 0.3 }, { r: 4, c: 0, x: 14, y: 0.3 },
      // Row 1 Left + Right
      { r: 1, c: 0, x: 0, y: 1.3 }, { r: 1, c: 1, x: 1, y: 1.3 }, { r: 1, c: 2, x: 2, y: 1.1 },
      { r: 1, c: 3, x: 3, y: 1 },   { r: 1, c: 4, x: 4, y: 1.1 }, { r: 1, c: 5, x: 5, y: 1.2 },
      { r: 5, c: 5, x: 9, y: 1.2 }, { r: 5, c: 4, x: 10, y: 1.1 }, { r: 5, c: 3, x: 11, y: 1 },
      { r: 5, c: 2, x: 12, y: 1.1 }, { r: 5, c: 1, x: 13, y: 1.3 }, { r: 5, c: 0, x: 14, y: 1.3 },
      // Row 2 Left + Right
      { r: 2, c: 0, x: 0, y: 2.3 }, { r: 2, c: 1, x: 1, y: 2.3 }, { r: 2, c: 2, x: 2, y: 2.1 },
      { r: 2, c: 3, x: 3, y: 2 },   { r: 2, c: 4, x: 4, y: 2.1 }, { r: 2, c: 5, x: 5, y: 2.2 },
      { r: 6, c: 5, x: 9, y: 2.2 }, { r: 6, c: 4, x: 10, y: 2.1 }, { r: 6, c: 3, x: 11, y: 2 },
      { r: 6, c: 2, x: 12, y: 2.1 }, { r: 6, c: 1, x: 13, y: 2.3 }, { r: 6, c: 0, x: 14, y: 2.3 },
      // Row 3 Thumbs
      { r: 3, c: 3, x: 4, y: 3.5 }, { r: 3, c: 4, x: 5, y: 3.5 }, { r: 3, c: 5, x: 6, y: 3.1, h: 1.5 },
      { r: 7, c: 5, x: 8, y: 3.1, h: 1.5 }, { r: 7, c: 4, x: 9, y: 3.5 }, { r: 7, c: 3, x: 10, y: 3.5 },
    ],
  };

  // Demo default keymap for EKCorne TB when unplugged
  function buildDemoKeymap() {
    const layers = Array.from({ length: 6 }, () =>
      Array.from({ length: 8 }, () => Array(7).fill(0))
    );
    const setRow = (l, r, arr) => arr.forEach((v, c) => (layers[l][r][c] = v));
    // Layer 0 BASE
    setRow(0, 0, [0x39, 0x14, 0x1A, 0x08, 0x15, 0x17, 0]);
    setRow(0, 1, [0xE0, 0x2804, 0x2416, 0x2107, 0x2209, 0x0A, 0]);
    setRow(0, 2, [0xE1, 0x011D, 0x011B, 0x0106, 0x0119, 0x05, 0]);
    setRow(0, 3, [0, 0, 0, 0xE4, 0x442B, 0x412C, 0]);
    setRow(0, 4, [0x46, 0x13, 0x12, 0x0C, 0x18, 0x1C, 0]);
    setRow(0, 5, [0x4C, 0x3833, 0x340F, 0x310E, 0x320D, 0x0B, 0]);
    setRow(0, 6, [0x29, 0x38, 0x37, 0x36, 0x10, 0x11, 0]);
    setRow(0, 7, [0, 0, 0, 0x4529, 0x432A, 0x4228, 0]);
    // Layer 4 MOUSE
    setRow(4, 0, [0, 0, 0x7E02, 0x7E01, 0x7E00, 0xD9, 0]);
    setRow(4, 1, [0, 0xD4, 0xD3, 0xD2, 0xD1, 0xDA, 0]);
    setRow(4, 2, [0, 0xE1, 0xE0, 0xE2, 0xE3, 0, 0]);
    setRow(4, 3, [0, 0, 0, 1, 1, 1, 0]);
    setRow(4, 4, [0, 0x7E03, 0xDA, 0xCD, 0xD9, 0x7E05, 0]);
    setRow(4, 5, [0, 0x7E04, 0xD0, 0xCE, 0xCF, 0, 0]);
    setRow(4, 7, [0, 0, 0, 1, 1, 1, 0]);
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

  // Keycode Picker Tabs
  const PICKER_TABS = {
    'Basic': [
      0x0001, 0x0000, 0x0029, 0x002B, 0x0039, 0x002C, 0x0028, 0x002A, 0x004C,
      0x0014, 0x001A, 0x0008, 0x0015, 0x0017, 0x001C, 0x0018, 0x000C, 0x0012, 0x0013,
      0x0004, 0x0016, 0x0007, 0x0009, 0x000A, 0x000B, 0x000D, 0x000E, 0x000F, 0x0033,
      0x001D, 0x001B, 0x0006, 0x0019, 0x0005, 0x0011, 0x0010, 0x0036, 0x0037, 0x0038,
      0x001E, 0x001F, 0x0020, 0x0021, 0x0022, 0x0023, 0x0024, 0x0025, 0x0026, 0x0027,
      0x002D, 0x002E, 0x002F, 0x0030, 0x0031, 0x0034, 0x0035,
    ],
    'Symbols & Nav': [
      0x021E, 0x021F, 0x0220, 0x0221, 0x0222, 0x0223, 0x0224, 0x0225, 0x0226, 0x0227,
      0x022D, 0x022E, 0x022F, 0x0230, 0x0231, 0x0233, 0x0234, 0x0235, 0x0236, 0x0237, 0x0238,
      0x0052, 0x0051, 0x0050, 0x004F, 0x004A, 0x004D, 0x004B, 0x004E, 0x0049, 0x0046,
      0x003A, 0x003B, 0x003C, 0x003D, 0x003E, 0x003F, 0x0040, 0x0041, 0x0042, 0x0043, 0x0044, 0x0045,
    ],
    'Mods & Layers': [
      0x00E0, 0x00E1, 0x00E2, 0x00E3, 0x00E4, 0x00E5, 0x00E6, 0x00E7,
      0x011D, 0x011B, 0x0106, 0x0119, 0x0104, 0x0116,
      0x5220, 0x5221, 0x5222, 0x5223, 0x5224, 0x5225,
      0x5260, 0x5261, 0x5262, 0x5263, 0x5264, 0x5265,
      0x5200, 0x5201, 0x5202, 0x5203, 0x5204, 0x5205,
      0x5280, 0x5281, 0x5282, 0x5283, 0x5284, 0x5285,
    ],
    'Trackball & Mouse': [
      0x7E00, 0x7E01, 0x7E05, 0x7E02, 0x7E03, 0x7E04,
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

  global.ErgoKeebKeycodes = {
    BASIC_KEYCODES,
    DEFAULT_CUSTOM_KEYCODES,
    EKCORNE_TB_LAYOUT,
    VIALRGB_EFFECTS,
    QMK_SETTINGS_DEFS,
    PICKER_TABS,
    keycodeToDisplay,
    parseKeycodeString,
    buildDemoKeymap,
  };
})(window);
