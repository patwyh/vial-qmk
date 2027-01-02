// ErgoKeeb Firmware Studio - Firmware Config & Code Generator (Multi-Keyboard)
const fs = require('fs');
const path = require('path');
const { resolveKeyboardPaths, readJsonc } = require('./keyboard-manager');
const { generateOledDisplayHeader } = require('./display-manager');

function clampInt(val, min, max, fallback) {
    const n = Number(val);
    if (!Number.isFinite(n)) return fallback;
    return Math.max(min, Math.min(max, Math.round(n)));
}

function sanitizeHex4(val, fallback) {
    if (typeof val !== 'string') return fallback;
    const trimmed = val.trim();
    if (/^0x[0-9a-fA-F]{4}$/.test(trimmed)) return trimmed;
    return fallback;
}

function sanitizePin(val, fallback) {
    if (typeof val !== 'string') return fallback;
    const trimmed = val.trim().toUpperCase();
    if (/^GP([0-9]|[12][0-9])$/.test(trimmed)) return trimmed;
    return fallback;
}

function modeToMacro(mode, fallback = 'ERGOKEEB_TB_MODE_CURSOR') {
    switch (String(mode || '').toLowerCase()) {
        case 'cursor':
            return 'ERGOKEEB_TB_MODE_CURSOR';
        case 'scroll':
            return 'ERGOKEEB_TB_MODE_SCROLL';
        case 'both':
            return 'ERGOKEEB_TB_MODE_BOTH';
        case 'disabled':
            return 'ERGOKEEB_TB_MODE_DISABLED';
        case 'arrows':
            return 'ERGOKEEB_TB_MODE_ARROWS';
        case 'cad_orbit':
            return 'ERGOKEEB_TB_MODE_CAD_ORBIT';
        case 'cad_pan':
            return 'ERGOKEEB_TB_MODE_CAD_PAN';
        case 'cad_orbit_only':
            return 'ERGOKEEB_TB_MODE_CAD_ORBIT_ONLY';
        case 'inherit':
            return 'ERGOKEEB_TB_MODE_INHERIT';
        default:
            return fallback;
    }
}

function layerModesArrayLiteral(layerModesObj) {
    const entries = [];
    const map = layerModesObj && typeof layerModesObj === 'object' ? layerModesObj : {};
    for (let i = 0; i < 16; i++) {
        const val = map[String(i)] ?? map[i];
        entries.push(val && val !== 'inherit' ? modeToMacro(val, 'ERGOKEEB_TB_MODE_INHERIT') : 'ERGOKEEB_TB_MODE_INHERIT');
    }
    return `{ ${entries.join(', ')} }`;
}

function detectPointingMode(configText) {
    const text = String(configText || '');
    const hasDefine = (name) => new RegExp(`^\\s*#define\\s+${name}\\b`, 'm').test(text);
    if (hasDefine('POINTING_DEVICE_COMBINED')) return 'combined';
    if (hasDefine('POINTING_DEVICE_RIGHT')) return 'right_only';
    if (hasDefine('POINTING_DEVICE_LEFT')) return 'left_only';
    return 'none';
}

function buildOrientationLines(tb, pointingMode = 'combined') {
    const isTrue = (v, fb = false) => (v === undefined ? fb : Boolean(v));
    const lines = [];

    if (pointingMode === 'right_only') {
        lines.push('/* Right Trackball Orientation (QMK single-side uses unsuffixed defines) */');
        if ([90, 180, 270].includes(Number(tb.rightRotation))) {
            lines.push(`#define POINTING_DEVICE_ROTATION_${Number(tb.rightRotation)}`);
        }
        if (isTrue(tb.rightInvertX, false)) lines.push('#define POINTING_DEVICE_INVERT_X');
        if (isTrue(tb.rightInvertY, false)) lines.push('#define POINTING_DEVICE_INVERT_Y');
        return lines;
    }

    if (pointingMode === 'left_only') {
        lines.push('/* Left Trackball Orientation */');
        if ([90, 180, 270].includes(Number(tb.leftRotation))) {
            lines.push(`#define POINTING_DEVICE_ROTATION_${Number(tb.leftRotation)}`);
        }
        if (isTrue(tb.leftInvertX, false)) lines.push('#define POINTING_DEVICE_INVERT_X');
        if (isTrue(tb.leftInvertY, false)) lines.push('#define POINTING_DEVICE_INVERT_Y');
        return lines;
    }

    lines.push('/* Left Trackball Orientation */');
    if ([90, 180, 270].includes(Number(tb.leftRotation))) {
        lines.push(`#define POINTING_DEVICE_ROTATION_${Number(tb.leftRotation)}`);
    }
    if (isTrue(tb.leftInvertX, false)) lines.push('#define POINTING_DEVICE_INVERT_X');
    if (isTrue(tb.leftInvertY, true)) lines.push('#define POINTING_DEVICE_INVERT_Y');

    lines.push('', '/* Right Trackball Orientation */');
    if ([90, 180, 270].includes(Number(tb.rightRotation))) {
        lines.push(`#define POINTING_DEVICE_ROTATION_${Number(tb.rightRotation)}_RIGHT`);
    }
    if (isTrue(tb.rightInvertX, false)) lines.push('#define POINTING_DEVICE_INVERT_X_RIGHT');
    if (isTrue(tb.rightInvertY, true)) lines.push('#define POINTING_DEVICE_INVERT_Y_RIGHT');
    return lines;
}

function buildCadDefines(settings) {
    const cad = settings?.cad || {};
    const profile = clampInt(cad.profile, 0, 6, 0);
    const releaseMs = clampInt(cad.releaseMs, 40, 1000, 140);
    const flags =
        (cad.invertOrbitY ? 1 : 0) |
        (cad.invertOrbitX ? 2 : 0) |
        (cad.invertPan ? 4 : 0);
    return [
        `#define ERGOKEEB_CAD_PROFILE ${profile}`,
        `#define ERGOKEEB_CAD_RELEASE_MS ${releaseMs}`,
        `#define ERGOKEEB_CAD_FLAGS 0x${flags.toString(16).toUpperCase().padStart(2, '0')}`,
    ];
}

function getActivePointingSource(settings, rulesText = '') {
    const pt = settings?.pointing || {};
    const useTrackpad =
        pt.trackpadEnabled === true ||
        String(pt.driver || '').includes('cirque') ||
        (pt.trackpadEnabled === undefined && pt.trackballEnabled === undefined && /cirque_pinnacle/i.test(String(rulesText || '')));
    if (useTrackpad && settings?.trackpad) {
        return { kind: 'trackpad', cfg: settings.trackpad };
    }
    return { kind: 'trackball', cfg: settings?.trackball || {} };
}

function buildLayerCpiDefines(settings, rulesText = '') {
    const { cfg: tb } = getActivePointingSource(settings, rulesText);
    const fmtArr = (map) => {
        const vals = [];
        for (let i = 0; i < 8; i++) {
            const raw = Number(map?.[String(i)] ?? map?.[i] ?? 0);
            vals.push(Number.isFinite(raw) && raw >= 100 ? clampInt(Math.round(raw / 50) * 50, 100, 12750, 0) : 0);
        }
        return `{ ${vals.join(', ')} }`;
    };
    return [
        `#define ERGOKEEB_LEFT_LAYER_CPI_ENABLE ${tb.leftLayerCpiEnable ? 1 : 0}`,
        `#define ERGOKEEB_LEFT_LAYER_CPIS ${fmtArr(tb.leftLayerCpis)}`,
        `#define ERGOKEEB_RIGHT_LAYER_CPI_ENABLE ${tb.rightLayerCpiEnable ? 1 : 0}`,
        `#define ERGOKEEB_RIGHT_LAYER_CPIS ${fmtArr(tb.rightLayerCpis)}`,
    ];
}

function buildLayerRgbDefines(settings) {
    const lrgb = settings?.layerRgb || {};
    const layers = lrgb.layers && typeof lrgb.layers === 'object' ? lrgb.layers : {};
    const defaults = [
        [128, 255, 180],
        [128, 255, 180],
        [28, 255, 180],
        [192, 255, 180],
        [85, 255, 180],
        [240, 255, 180],
        [160, 255, 180],
        [0, 0, 180],
    ];
    let mask = 0;
    const tuples = [];
    for (let i = 0; i < 8; i++) {
        const entry = layers[String(i)] || layers[i];
        const enabled = entry ? Boolean(entry.enabled) : i >= 1 && i <= 5;
        if (enabled) mask |= 1 << i;
        const h = clampInt(entry?.h, 0, 255, defaults[i][0]);
        const s = clampInt(entry?.s, 0, 255, defaults[i][1]);
        const v = clampInt(entry?.v, 0, 255, defaults[i][2]);
        tuples.push(`{ ${h}, ${s}, ${v} }`);
    }
    const maskHex = `0x${mask.toString(16).toUpperCase().padStart(2, '0')}`;
    return [
        `#define ERGOKEEB_LAYER_RGB_ENABLE ${lrgb.enabled ? 1 : 0}`,
        `#define ERGOKEEB_LAYER_RGB_TINT_ONLY ${lrgb.tintOnly ? 1 : 0}`,
        `#define ERGOKEEB_LAYER_RGB_USE_GLOBAL_VAL ${lrgb.useGlobalBrightness !== false ? 1 : 0}`,
        `#define ERGOKEEB_LAYER_RGB_ACTIVE_MASK ${maskHex}`,
        `#define ERGOKEEB_LAYER_RGB_HSV_INIT { ${tuples.join(', ')} }`,
    ];
}

function generateConfigHeader(settings, pointingMode = 'combined') {
    const { kind: pointingKind, cfg: tb } = getActivePointingSource(settings);
    const am = settings.autoMouse || {};
    const md = settings.metadata || {};
    const disp = settings.display || {};
    const customFeatures = Array.isArray(settings.customFeatures) ? settings.customFeatures : [];

    const leftCpi = clampInt(tb.leftCpi, 100, 16000, 800);
    const rightCpi = clampInt(tb.rightCpi, 100, 16000, 1000);
    const snipeCpi = clampInt(tb.snipeCpi, 100, 4000, 400);
    const cpiStep = clampInt(tb.cpiStep, 50, 1000, 200);
    const divV = clampInt(tb.scrollDivisorV, 1, 128, 24);
    const divH = clampInt(tb.scrollDivisorH, 1, 128, 24);
    const rDivV = clampInt(tb.rightScrollDivisorV, 1, 128, divV);
    const rDivH = clampInt(tb.rightScrollDivisorH, 1, 128, divH);

    const leftDefaultMode = tb.leftDefaultMode || (tb.leftScrollDefault !== false ? 'scroll' : 'cursor');
    const rightDefaultMode = tb.rightDefaultMode || (tb.rightScrollDefault ? 'scroll' : 'cursor');

    const lines = [
        '// Auto-generated by ErgoKeeb Firmware Studio from ergokeeb_settings.json',
        '// You may edit via the Studio UI or directly here.',
        '#pragma once',
        '',
        `/* ${pointingKind === 'trackpad' ? 'Trackpad' : 'Trackball'} CPI & Mode Configuration */`,
        ...(pointingKind === 'trackball' ? [`#define PMW3389_CPI ${rightCpi}`] : []),
        `#define ERGOKEEB_LEFT_DEFAULT_MODE ${modeToMacro(leftDefaultMode, 'ERGOKEEB_TB_MODE_SCROLL')}`,
        `#define ERGOKEEB_LEFT_LAYER_OVERRIDES_ENABLE ${tb.leftLayerOverridesEnable ? 1 : 0}`,
        `#define ERGOKEEB_LEFT_LAYER_MODES ${layerModesArrayLiteral(tb.leftLayerModes)}`,
        `#define ERGOKEEB_RIGHT_DEFAULT_MODE ${modeToMacro(rightDefaultMode, 'ERGOKEEB_TB_MODE_CURSOR')}`,
        `#define ERGOKEEB_RIGHT_LAYER_OVERRIDES_ENABLE ${tb.rightLayerOverridesEnable ? 1 : 0}`,
        `#define ERGOKEEB_RIGHT_LAYER_MODES ${layerModesArrayLiteral(tb.rightLayerModes)}`,
        `#define ERGOKEEB_LEFT_CPI ${leftCpi}`,
        `#define ERGOKEEB_RIGHT_CPI ${rightCpi}`,
        `#define ERGOKEEB_SNIPE_CPI ${snipeCpi}`,
        `#define ERGOKEEB_CPI_STEP ${cpiStep}`,
        '',
        '/* Left Trackball Scroll Tuning */',
        `#define ERGOKEEB_SCROLL_DIVISOR_V ${divV}.0f`,
        `#define ERGOKEEB_SCROLL_DIVISOR_H ${divH}.0f`,
        `#define ERGOKEEB_SCROLL_INVERT_V ${tb.scrollInvertV !== false ? 1 : 0}`,
        `#define ERGOKEEB_SCROLL_INVERT_H ${tb.scrollInvertH ? 1 : 0}`,
        `#define ERGOKEEB_SCROLL_HORIZONTAL_ENABLE ${tb.scrollHorizontalEnable !== false ? 1 : 0}`,
        `#define ERGOKEEB_SCROLL_AXIS_LOCK ${tb.scrollAxisLock ? 1 : 0}`,
        '',
        '/* Right Trackball Scroll Tuning */',
        `#define ERGOKEEB_RIGHT_SCROLL_DIVISOR_V ${rDivV}.0f`,
        `#define ERGOKEEB_RIGHT_SCROLL_DIVISOR_H ${rDivH}.0f`,
        `#define ERGOKEEB_RIGHT_SCROLL_INVERT_V ${tb.rightScrollInvertV !== false ? 1 : 0}`,
        `#define ERGOKEEB_RIGHT_SCROLL_INVERT_H ${tb.rightScrollInvertH ? 1 : 0}`,
        `#define ERGOKEEB_RIGHT_SCROLL_HORIZONTAL_ENABLE ${tb.rightScrollHorizontalEnable !== false ? 1 : 0}`,
        `#define ERGOKEEB_RIGHT_SCROLL_AXIS_LOCK ${tb.rightScrollAxisLock ? 1 : 0}`,
    ];

    if (tb.hiresScrollEnable) {
        lines.push('#define POINTING_DEVICE_HIRES_SCROLL_ENABLE');
    }

    const effectiveMode = pointingMode === 'none' ? 'combined' : pointingMode;
    lines.push('', ...buildOrientationLines(tb, effectiveMode));

    lines.push('', '/* Auto-Mouse Layer */');
    if (am.enabled !== false) {
        lines.push('#define POINTING_DEVICE_AUTO_MOUSE_ENABLE');
    }
    lines.push(`#define AUTO_MOUSE_DEFAULT_LAYER ${clampInt(am.defaultLayer, 0, 15, 4)}`);
    lines.push(`#define AUTO_MOUSE_TIME ${clampInt(am.timeoutMs, 100, 5000, 650)}`);
    lines.push(`#define AUTO_MOUSE_THRESHOLD ${clampInt(am.threshold, 1, 100, 10)}`);
    lines.push(`#define ERGOKEEB_SCROLL_TRIGGERS_AUTO_MOUSE ${am.scrollTriggersAutoMouse ? 1 : 0}`);
    lines.push(`#define ERGOKEEB_AM_TOGGLE_COMBO_ENABLE ${am.toggleComboEnabled ? 1 : 0}`);
    lines.push(`#define ERGOKEEB_AM_TOGGLE_KEY1_ROW ${clampInt(am.toggleKey1Row, 0, 15, 4)}`);
    lines.push(`#define ERGOKEEB_AM_TOGGLE_KEY1_COL ${clampInt(am.toggleKey1Col, 0, 15, 6)}`);
    lines.push(`#define ERGOKEEB_AM_TOGGLE_KEY2_ROW ${clampInt(am.toggleKey2Row, 0, 15, 4)}`);
    lines.push(`#define ERGOKEEB_AM_TOGGLE_KEY2_COL ${clampInt(am.toggleKey2Col, 0, 15, 4)}`);

    lines.push('', '/* Per-Layer RGB Configuration */', ...buildLayerRgbDefines(settings));
    lines.push('', '/* Per-Layer CPI Configuration */', ...buildLayerCpiDefines(settings));
    lines.push('', '/* CAD 3D Navigation (Auto-Hold Orbit & Pan) */', ...buildCadDefines(settings));

    if (md.handednessMode === 'master_left') {
        lines.push('', '/* Split Handedness Override */', '#define MASTER_LEFT');
    } else if (md.handednessMode === 'master_right') {
        lines.push('', '/* Split Handedness Override */', '#define MASTER_RIGHT');
    } else if (md.handednessMode === 'ee_hands') {
        lines.push('', '/* Split Handedness Override */', '#define EE_HANDS');
    }

    if (disp && disp.type === 'oled') {
        lines.push('', '/* Managed Display Settings */');
        if (disp.enabled && disp.managedOled) {
            lines.push('#define ERGOKEEB_MANAGED_OLED');
        } else {
            lines.push('// #define ERGOKEEB_MANAGED_OLED');
        }
        lines.push(`#define OLED_TIMEOUT ${clampInt(disp.timeoutMs, 0, 600000, 30000)}`);
        lines.push(`#define OLED_BRIGHTNESS ${clampInt(disp.brightness, 1, 255, 255)}`);
    }

    for (const feat of customFeatures) {
        if (feat && feat.enabled && feat.configDefines && feat.configDefines.trim()) {
            lines.push('', `/* Custom Feature: ${feat.name || feat.id} */`);
            lines.push(feat.configDefines.trim());
        }
    }

    lines.push('');
    return lines.join('\n');
}

function generateRulesMk(settings) {
    const f = settings.features || {};
    const customFeatures = Array.isArray(settings.customFeatures) ? settings.customFeatures : [];

    const yn = (v) => (v ? 'yes' : 'no');
    const lines = [
        '# Auto-generated by ErgoKeeb Firmware Studio from ergokeeb_settings.json',
        `COMBO_ENABLE = ${yn(f.combo !== false)}`,
        `TAP_DANCE_ENABLE = ${yn(f.tapDance !== false)}`,
        `KEY_OVERRIDE_ENABLE = ${yn(f.keyOverride !== false)}`,
        `CAPS_WORD_ENABLE = ${yn(Boolean(f.capsWord))}`,
        `CONSOLE_ENABLE = ${yn(Boolean(f.console))}`,
    ];

    if (settings.display?.enabled && settings.display?.widgets?.showWpm) {
        lines.push('WPM_ENABLE = yes');
    }

    for (const feat of customFeatures) {
        if (feat && feat.enabled && feat.rulesFlags && feat.rulesFlags.trim()) {
            lines.push('', `# Custom Feature: ${feat.name || feat.id}`);
            lines.push(feat.rulesFlags.trim());
        }
    }

    lines.push('');
    return lines.join('\n');
}

function generateKeymapRulesMk(settings, existingText = '') {
    const f = settings.features || {};
    const yn = (v) => (v ? 'yes' : 'no');
    const managedKeys = new Set(['VIA_ENABLE', 'VIAL_ENABLE', 'VIALRGB_ENABLE', 'COMBO_ENABLE']);
    const lines = [
        `VIA_ENABLE         = ${yn(f.via !== false)}`,
        `VIAL_ENABLE        = ${yn(f.vial !== false)}`,
        `VIALRGB_ENABLE     = ${yn(f.vialRgb !== false && f.rgbMatrix !== false)}`,
        `COMBO_ENABLE       = ${yn(f.combo !== false)}`,
    ];

    let hasEncoderMap = false;
    const preserved = [];
    if (existingText && typeof existingText === 'string') {
        for (const rawLine of existingText.split(/\r?\n/)) {
            const trimmed = rawLine.trim();
            if (!trimmed) continue;
            const m = trimmed.match(/^([A-Z0-9_]+)\s*[:+?]?=/);
            if (m && managedKeys.has(m[1])) continue;
            if (m && m[1] === 'ENCODER_MAP_ENABLE') hasEncoderMap = true;
            preserved.push(rawLine);
        }
    }
    if (!hasEncoderMap) {
        lines.splice(3, 0, 'ENCODER_MAP_ENABLE = no');
    }
    if (preserved.length) {
        lines.push('', ...preserved);
    }
    lines.push('');
    return lines.join('\n');
}

function generateCustomFeaturesHeader(settings) {
    const customFeatures = Array.isArray(settings.customFeatures) ? settings.customFeatures : [];
    const lines = [
        '// Auto-generated by ErgoKeeb Firmware Studio from ergokeeb_settings.json',
        '// Custom C feature hooks/snippets are placed here and included by keymap.c.',
        '#pragma once',
    ];

    for (const feat of customFeatures) {
        if (feat && feat.enabled && feat.cCode && feat.cCode.trim()) {
            lines.push('', `/* Custom Feature: ${feat.name || feat.id} */`);
            lines.push(feat.cCode.trim());
        }
    }

    lines.push('');
    return lines.join('\n');
}

function previewGeneratedFiles(settings, pointingMode = 'combined') {
    const result = {
        'ergokeeb_generated_config.h': generateConfigHeader(settings, pointingMode),
        'ergokeeb_generated_rules.mk': generateRulesMk(settings),
        'ergokeeb_custom_features.h': generateCustomFeaturesHeader(settings),
        'keymap/rules.mk': generateKeymapRulesMk(settings),
    };
    if (settings.display && settings.display.type === 'oled') {
        result['ergokeeb_display_generated.h'] = generateOledDisplayHeader(settings.display);
    }
    return result;
}

function syncHandednessInConfigH(configHPath, handednessMode, handednessPin, skipPinDefine = false) {
    if (!fs.existsSync(configHPath)) return;
    if (!['ee_hands', 'master_left', 'master_right', 'pin'].includes(handednessMode)) return;

    const raw = fs.readFileSync(configHPath, 'utf8');
    const eol = raw.includes('\r\n') ? '\r\n' : '\n';
    const lines = raw.split(/\r?\n/);

    const targetMacro =
        handednessMode === 'ee_hands'
            ? 'EE_HANDS'
            : handednessMode === 'master_left'
              ? 'MASTER_LEFT'
              : handednessMode === 'master_right'
                ? 'MASTER_RIGHT'
                : 'SPLIT_HAND_PIN';
    const targetLine =
        handednessMode === 'pin'
            ? `#define SPLIT_HAND_PIN ${sanitizePin(handednessPin, 'GP21')}`
            : `#define ${targetMacro}`;

    const matchAnyHandedness = /^(\s*)(?:\/\/\s*)?#define\s+(MASTER_LEFT|MASTER_RIGHT|EE_HANDS|SPLIT_HAND_PIN)\b(.*)$/;
    let placed = handednessMode === 'pin' && skipPinDefine;
    let firstHandIdx = -1;
    let vbusIdx = -1;
    let pragmaIdx = -1;

    const updated = lines.map((line, idx) => {
        if (/^\s*#pragma\s+once\b/.test(line) && pragmaIdx === -1) pragmaIdx = idx;
        if (/^\s*#define\s+USB_VBUS_PIN\b/.test(line) && vbusIdx === -1) vbusIdx = idx;

        const m = line.match(matchAnyHandedness);
        if (!m) return line;
        if (firstHandIdx === -1) firstHandIdx = idx;

        const [, indent, macro, rest] = m;
        if (!placed && macro === targetMacro) {
            placed = true;
            return `${indent}${targetLine}`;
        }
        // Comment out inactive handedness defines without double-commenting
        if (/^\s*#define\s+/.test(line)) {
            return `${indent}//#define ${macro}${rest}`;
        }
        return line;
    });

    if (!placed) {
        const insertAt =
            firstHandIdx >= 0
                ? firstHandIdx + 1
                : vbusIdx >= 0
                  ? vbusIdx + 1
                  : pragmaIdx >= 0
                    ? pragmaIdx + 1
                    : updated.length;
        updated.splice(insertAt, 0, targetLine);
    }

    const next = updated.join(eol);
    if (next !== raw) {
        fs.writeFileSync(configHPath, next, 'utf8');
    }
}

function syncTrackballOrientationInConfigH(configHPath, settings, rulesText = '') {
    if (!fs.existsSync(configHPath)) return;
    const raw = fs.readFileSync(configHPath, 'utf8');
    const pointingMode = detectPointingMode(raw);
    if (pointingMode === 'none') return;

    const eol = raw.includes('\r\n') ? '\r\n' : '\n';
    const startMarker = '/* ErgoKeeb Studio Trackball Orientation */';
    const endMarker = '/* End ErgoKeeb Studio Trackball Orientation */';

    // Strip any previously inserted managed block for idempotency
    const rawLines = raw.split(/\r?\n/);
    const strippedLines = [];
    let inManagedBlock = false;
    for (let i = 0; i < rawLines.length; i++) {
        const line = rawLines[i];
        if (line.trim() === startMarker) {
            inManagedBlock = true;
            // Remove a single extra blank separator line inserted immediately before the block
            if (strippedLines.length && strippedLines[strippedLines.length - 1].trim() === '') {
                strippedLines.pop();
            }
            continue;
        }
        if (inManagedBlock) {
            if (line.trim() === endMarker) {
                inManagedBlock = false;
            }
            continue;
        }
        strippedLines.push(line);
    }

    // Comment out active rotation/invert defines elsewhere in config.h (do not touch commented lines)
    const activeOrientRegex = /^(\s*)#define\s+(POINTING_DEVICE_(?:ROTATION_(?:90|180|270)|INVERT_[XY])(?:_RIGHT)?)\b(.*)$/;
    const cleanedLines = strippedLines.map((line) => {
        const m = line.match(activeOrientRegex);
        if (!m) return line;
        const [, indent, macro, rest] = m;
        return `${indent}//#define ${macro}${rest}`;
    });

    const { cfg: tb } = getActivePointingSource(settings, rulesText);
    const bodyLines = buildOrientationLines(tb, pointingMode).filter(
        (l) => l.trim().startsWith('#define ') || l.trim() === ''
    );
    const activeDefineLines = bodyLines.filter((l) => l.trim().startsWith('#define '));
    const blockLines = [startMarker, ...activeDefineLines, endMarker];

    const eeIdx = cleanedLines.findIndex((l) => /^\s*#define\s+EECONFIG_USER_DATA_SIZE\b/.test(l));
    if (eeIdx >= 0) {
        const needsLeadingBlank = eeIdx > 0 && cleanedLines[eeIdx - 1].trim() !== '';
        const toInsert = needsLeadingBlank ? ['', ...blockLines, ''] : [...blockLines, ''];
        cleanedLines.splice(eeIdx, 0, ...toInsert);
    } else {
        if (cleanedLines.length && cleanedLines[cleanedLines.length - 1].trim() !== '') {
            cleanedLines.push('');
        }
        cleanedLines.push(...blockLines);
    }

    const next = cleanedLines.join(eol);
    if (next !== raw) {
        fs.writeFileSync(configHPath, next, 'utf8');
    }
}

function syncAutoMouseToggleInConfigH(configHPath, settings) {
    if (!fs.existsSync(configHPath)) return;
    const raw = fs.readFileSync(configHPath, 'utf8');
    if (detectPointingMode(raw) === 'none') return;

    const eol = raw.includes('\r\n') ? '\r\n' : '\n';
    const startMarker = '/* ErgoKeeb Studio Auto-Mouse Toggle */';
    const endMarker = '/* End ErgoKeeb Studio Auto-Mouse Toggle */';

    const rawLines = raw.split(/\r?\n/);
    const strippedLines = [];
    let inManagedBlock = false;
    for (const line of rawLines) {
        if (line.trim() === startMarker) {
            inManagedBlock = true;
            if (strippedLines.length && strippedLines[strippedLines.length - 1].trim() === '') {
                strippedLines.pop();
            }
            continue;
        }
        if (inManagedBlock) {
            if (line.trim() === endMarker) inManagedBlock = false;
            continue;
        }
        strippedLines.push(line);
    }

    const activeRegex = /^(\s*)#define\s+(ERGOKEEB_AM_TOGGLE_(?:COMBO_ENABLE|KEY[12]_(?:ROW|COL)))\b(.*)$/;
    const cleanedLines = strippedLines.map((line) => {
        const m = line.match(activeRegex);
        if (!m) return line;
        return `${m[1]}//#define ${m[2]}${m[3]}`;
    });

    const am = settings?.autoMouse || {};
    const blockLines = [
        startMarker,
        `#define ERGOKEEB_AM_TOGGLE_COMBO_ENABLE ${am.toggleComboEnabled ? 1 : 0}`,
        `#define ERGOKEEB_AM_TOGGLE_KEY1_ROW ${clampInt(am.toggleKey1Row, 0, 15, 4)}`,
        `#define ERGOKEEB_AM_TOGGLE_KEY1_COL ${clampInt(am.toggleKey1Col, 0, 15, 6)}`,
        `#define ERGOKEEB_AM_TOGGLE_KEY2_ROW ${clampInt(am.toggleKey2Row, 0, 15, 4)}`,
        `#define ERGOKEEB_AM_TOGGLE_KEY2_COL ${clampInt(am.toggleKey2Col, 0, 15, 4)}`,
        endMarker,
    ];

    const eeIdx = cleanedLines.findIndex((l) => /^\s*#define\s+EECONFIG_USER_DATA_SIZE\b/.test(l));
    if (eeIdx >= 0) {
        const needsLeadingBlank = eeIdx > 0 && cleanedLines[eeIdx - 1].trim() !== '';
        const toInsert = needsLeadingBlank ? ['', ...blockLines, ''] : [...blockLines, ''];
        cleanedLines.splice(eeIdx, 0, ...toInsert);
    } else {
        if (cleanedLines.length && cleanedLines[cleanedLines.length - 1].trim() !== '') {
            cleanedLines.push('');
        }
        cleanedLines.push(...blockLines);
    }

    const next = cleanedLines.join(eol);
    if (next !== raw) {
        fs.writeFileSync(configHPath, next, 'utf8');
    }
}

function isCirqueConfig(configText, rulesText = '') {
    return /CIRQUE_PINNACLE_/i.test(String(configText || '')) || /cirque_pinnacle/i.test(String(rulesText || ''));
}

function syncTrackpadConfigInConfigH(configHPath, settings, rulesText = '') {
    if (!fs.existsSync(configHPath)) return;
    const raw = fs.readFileSync(configHPath, 'utf8');
    if (!isCirqueConfig(raw, rulesText)) return;

    const eol = raw.includes('\r\n') ? '\r\n' : '\n';
    const startMarker = '/* ErgoKeeb Studio Trackpad Config */';
    const endMarker = '/* End ErgoKeeb Studio Trackpad Config */';

    const rawLines = raw.split(/\r?\n/);
    const strippedLines = [];
    let inManagedBlock = false;
    for (const line of rawLines) {
        if (line.trim() === startMarker) {
            inManagedBlock = true;
            if (strippedLines.length && strippedLines[strippedLines.length - 1].trim() === '') {
                strippedLines.pop();
            }
            continue;
        }
        if (inManagedBlock) {
            if (line.trim() === endMarker) inManagedBlock = false;
            continue;
        }
        strippedLines.push(line);
    }

    const activeRegex = /^(\s*)#define\s+(CIRQUE_PINNACLE_(?:DIAMETER_MM|TAP_ENABLE|SECONDARY_TAP_ENABLE|ATTENUATION|TAPPING_TERM)|POINTING_DEVICE_GESTURES_(?:SCROLL_ENABLE|CURSOR_GLIDE_ENABLE)|ERGOKEEB_TP_CURSOR_GLIDE_DEFAULT)\b(.*)$/;
    const cleanedLines = strippedLines.map((line) => {
        const m = line.match(activeRegex);
        if (!m) return line;
        return `${m[1]}//#define ${m[2]}${m[3]}`;
    });

    const tp = settings?.trackpad || {};
    const diam = [23, 35, 40].includes(Number(tp.diameterMm)) ? Number(tp.diameterMm) : 23;
    const atten = ['1X', '2X', '3X', '4X'].includes(String(tp.attenuation || '').toUpperCase())
        ? String(tp.attenuation).toUpperCase()
        : '4X';
    const tapTerm = clampInt(tp.tappingTerm, 50, 500, 200);

    const blockLines = [
        startMarker,
        `#define CIRQUE_PINNACLE_DIAMETER_MM ${diam}`,
        `#define CIRQUE_PINNACLE_ATTENUATION EXTREG__TRACK_ADCCONFIG__ADC_ATTENUATE_${atten}`,
        `#define CIRQUE_PINNACLE_TAPPING_TERM ${tapTerm}`,
    ];
    if (tp.tapEnable !== false) blockLines.push('#define CIRQUE_PINNACLE_TAP_ENABLE');
    if (tp.secondaryTapEnable !== false) blockLines.push('#define CIRQUE_PINNACLE_SECONDARY_TAP_ENABLE');
    if (tp.circularScrollEnable !== false) blockLines.push('#define POINTING_DEVICE_GESTURES_SCROLL_ENABLE');
    if (tp.cursorGlideEnable) {
        blockLines.push('#define POINTING_DEVICE_GESTURES_CURSOR_GLIDE_ENABLE');
        blockLines.push('#define ERGOKEEB_TP_CURSOR_GLIDE_DEFAULT 1');
    } else {
        blockLines.push('#define ERGOKEEB_TP_CURSOR_GLIDE_DEFAULT 0');
    }
    blockLines.push(endMarker);

    const eeIdx = cleanedLines.findIndex((l) => /^\s*#define\s+EECONFIG_USER_DATA_SIZE\b/.test(l));
    if (eeIdx >= 0) {
        const needsLeadingBlank = eeIdx > 0 && cleanedLines[eeIdx - 1].trim() !== '';
        const toInsert = needsLeadingBlank ? ['', ...blockLines, ''] : [...blockLines, ''];
        cleanedLines.splice(eeIdx, 0, ...toInsert);
    } else {
        if (cleanedLines.length && cleanedLines[cleanedLines.length - 1].trim() !== '') {
            cleanedLines.push('');
        }
        cleanedLines.push(...blockLines);
    }

    const next = cleanedLines.join(eol);
    if (next !== raw) {
        fs.writeFileSync(configHPath, next, 'utf8');
    }
}

function syncLayerRgbInConfigH(configHPath, settings) {
    if (!fs.existsSync(configHPath)) return;
    const raw = fs.readFileSync(configHPath, 'utf8');
    const eol = raw.includes('\r\n') ? '\r\n' : '\n';
    const startMarker = '/* ErgoKeeb Studio Layer RGB */';
    const endMarker = '/* End ErgoKeeb Studio Layer RGB */';

    const rawLines = raw.split(/\r?\n/);
    const strippedLines = [];
    let inManagedBlock = false;
    for (const line of rawLines) {
        if (line.trim() === startMarker) {
            inManagedBlock = true;
            if (strippedLines.length && strippedLines[strippedLines.length - 1].trim() === '') {
                strippedLines.pop();
            }
            continue;
        }
        if (inManagedBlock) {
            if (line.trim() === endMarker) inManagedBlock = false;
            continue;
        }
        strippedLines.push(line);
    }

    const activeRegex = /^(\s*)#define\s+(ERGOKEEB_LAYER_RGB_(?:ENABLE|TINT_ONLY|USE_GLOBAL_VAL|ACTIVE_MASK|HSV_INIT))\b(.*)$/;
    const cleanedLines = strippedLines.map((line) => {
        const m = line.match(activeRegex);
        if (!m) return line;
        return `${m[1]}//#define ${m[2]}${m[3]}`;
    });

    const blockLines = [startMarker, ...buildLayerRgbDefines(settings), endMarker];
    const eeIdx = cleanedLines.findIndex((l) => /^\s*#define\s+EECONFIG_USER_DATA_SIZE\b/.test(l));
    if (eeIdx >= 0) {
        const needsLeadingBlank = eeIdx > 0 && cleanedLines[eeIdx - 1].trim() !== '';
        const toInsert = needsLeadingBlank ? ['', ...blockLines, ''] : [...blockLines, ''];
        cleanedLines.splice(eeIdx, 0, ...toInsert);
    } else {
        if (cleanedLines.length && cleanedLines[cleanedLines.length - 1].trim() !== '') {
            cleanedLines.push('');
        }
        cleanedLines.push(...blockLines);
    }

    const next = cleanedLines.join(eol);
    if (next !== raw) {
        fs.writeFileSync(configHPath, next, 'utf8');
    }
}

function stripManagedBlock(rawLines, startMarker, endMarker) {
    const out = [];
    let inBlock = false;
    for (const line of rawLines) {
        if (line.trim() === startMarker) {
            inBlock = true;
            if (out.length && out[out.length - 1].trim() === '') out.pop();
            continue;
        }
        if (inBlock) {
            if (line.trim() === endMarker) inBlock = false;
            continue;
        }
        out.push(line);
    }
    return out;
}

function syncPointingModesInConfigH(configHPath, settings, rulesText = '') {
    if (!fs.existsSync(configHPath)) return;
    const raw = fs.readFileSync(configHPath, 'utf8');
    if (detectPointingMode(raw) === 'none') return;

    const eol = raw.includes('\r\n') ? '\r\n' : '\n';
    const startMarker = '/* ErgoKeeb Studio Pointing Modes */';
    const endMarker = '/* End ErgoKeeb Studio Pointing Modes */';
    const strippedLines = stripManagedBlock(raw.split(/\r?\n/), startMarker, endMarker);

    const activeRegex = /^(\s*)#define\s+(ERGOKEEB_(?:LEFT|RIGHT)_(?:DEFAULT_MODE|LAYER_OVERRIDES_ENABLE|LAYER_MODES|CPI|SCROLL_DIVISOR_[VH]|SCROLL_INVERT_[VH]|SCROLL_HORIZONTAL_ENABLE|SCROLL_AXIS_LOCK)|ERGOKEEB_(?:SNIPE_CPI|CPI_STEP|SCROLL_DIVISOR_[VH]|SCROLL_INVERT_[VH]|SCROLL_HORIZONTAL_ENABLE|SCROLL_AXIS_LOCK))\b(.*)$/;
    const cleanedLines = strippedLines.map((line) => {
        const m = line.match(activeRegex);
        if (!m) return line;
        return `${m[1]}//#define ${m[2]}${m[3]}`;
    });

    const { cfg: tb } = getActivePointingSource(settings, rulesText);
    const leftCpi = clampInt(tb.leftCpi, 100, 16000, 800);
    const rightCpi = clampInt(tb.rightCpi, 100, 16000, 1000);
    const snipeCpi = clampInt(tb.snipeCpi, 100, 4000, 400);
    const cpiStep = clampInt(tb.cpiStep, 50, 1000, 200);
    const divV = clampInt(tb.scrollDivisorV, 1, 128, 24);
    const divH = clampInt(tb.scrollDivisorH, 1, 128, 24);
    const rDivV = clampInt(tb.rightScrollDivisorV, 1, 128, divV);
    const rDivH = clampInt(tb.rightScrollDivisorH, 1, 128, divH);
    const leftDefaultMode = tb.leftDefaultMode || (tb.leftScrollDefault === false ? 'cursor' : 'scroll');
    const rightDefaultMode = tb.rightDefaultMode || (tb.rightScrollDefault ? 'scroll' : 'cursor');

    const blockLines = [
        startMarker,
        `#define ERGOKEEB_LEFT_DEFAULT_MODE ${modeToMacro(leftDefaultMode, 'ERGOKEEB_TB_MODE_SCROLL')}`,
        `#define ERGOKEEB_LEFT_LAYER_OVERRIDES_ENABLE ${tb.leftLayerOverridesEnable ? 1 : 0}`,
        `#define ERGOKEEB_LEFT_LAYER_MODES ${layerModesArrayLiteral(tb.leftLayerModes)}`,
        `#define ERGOKEEB_RIGHT_DEFAULT_MODE ${modeToMacro(rightDefaultMode, 'ERGOKEEB_TB_MODE_CURSOR')}`,
        `#define ERGOKEEB_RIGHT_LAYER_OVERRIDES_ENABLE ${tb.rightLayerOverridesEnable ? 1 : 0}`,
        `#define ERGOKEEB_RIGHT_LAYER_MODES ${layerModesArrayLiteral(tb.rightLayerModes)}`,
        `#define ERGOKEEB_LEFT_CPI ${leftCpi}`,
        `#define ERGOKEEB_RIGHT_CPI ${rightCpi}`,
        `#define ERGOKEEB_SNIPE_CPI ${snipeCpi}`,
        `#define ERGOKEEB_CPI_STEP ${cpiStep}`,
        `#define ERGOKEEB_SCROLL_DIVISOR_V ${divV}.0f`,
        `#define ERGOKEEB_SCROLL_DIVISOR_H ${divH}.0f`,
        `#define ERGOKEEB_SCROLL_INVERT_V ${tb.scrollInvertV !== false ? 1 : 0}`,
        `#define ERGOKEEB_SCROLL_INVERT_H ${tb.scrollInvertH ? 1 : 0}`,
        `#define ERGOKEEB_SCROLL_HORIZONTAL_ENABLE ${tb.scrollHorizontalEnable !== false ? 1 : 0}`,
        `#define ERGOKEEB_SCROLL_AXIS_LOCK ${tb.scrollAxisLock ? 1 : 0}`,
        `#define ERGOKEEB_RIGHT_SCROLL_DIVISOR_V ${rDivV}.0f`,
        `#define ERGOKEEB_RIGHT_SCROLL_DIVISOR_H ${rDivH}.0f`,
        `#define ERGOKEEB_RIGHT_SCROLL_INVERT_V ${tb.rightScrollInvertV !== false ? 1 : 0}`,
        `#define ERGOKEEB_RIGHT_SCROLL_INVERT_H ${tb.rightScrollInvertH ? 1 : 0}`,
        `#define ERGOKEEB_RIGHT_SCROLL_HORIZONTAL_ENABLE ${tb.rightScrollHorizontalEnable !== false ? 1 : 0}`,
        `#define ERGOKEEB_RIGHT_SCROLL_AXIS_LOCK ${tb.rightScrollAxisLock ? 1 : 0}`,
        endMarker,
    ];

    const eeIdx = cleanedLines.findIndex((l) => /^\s*#define\s+EECONFIG_USER_DATA_SIZE\b/.test(l));
    if (eeIdx >= 0) {
        const needsLeadingBlank = eeIdx > 0 && cleanedLines[eeIdx - 1].trim() !== '';
        const toInsert = needsLeadingBlank ? ['', ...blockLines, ''] : [...blockLines, ''];
        cleanedLines.splice(eeIdx, 0, ...toInsert);
    } else {
        if (cleanedLines.length && cleanedLines[cleanedLines.length - 1].trim() !== '') {
            cleanedLines.push('');
        }
        cleanedLines.push(...blockLines);
    }

    const next = cleanedLines.join(eol);
    if (next !== raw) {
        fs.writeFileSync(configHPath, next, 'utf8');
    }
}

function syncPointingHardwareInBoardFiles(paths, settings) {
    const pt = settings?.pointing;
    if (!pt || typeof pt !== 'object') return;

    const tbOn = Boolean(pt.trackballEnabled);
    const tpOn = Boolean(pt.trackpadEnabled);
    const driver = tpOn ? 'cirque_pinnacle_spi' : tbOn ? 'pmw3389' : 'none';
    const side = ['combined', 'left', 'right'].includes(pt.side) ? pt.side : 'right';

    // Check if board uses managed headers or custom keymap pointing handlers
    const configRaw = fs.existsSync(paths.configHPath) ? fs.readFileSync(paths.configHPath, 'utf8') : '';
    const hasManagedInclude = configRaw.includes('ergokeeb_generated_config.h');

    // 1. Update rules.mk
    if (fs.existsSync(paths.rulesMkPath)) {
        const rawRules = fs.readFileSync(paths.rulesMkPath, 'utf8');
        const eol = rawRules.includes('\r\n') ? '\r\n' : '\n';
        const lines = rawRules.split(/\r?\n/);
        let sawEnable = false;
        let sawDriver = false;
        let sawSplit = false;
        let sawAutoMouse = false;
        let sawRuntimeSrc = false;

        const updated = lines.map((line) => {
            const t = line.trim();
            if (/^(?:#\s*)?POINTING_DEVICE_ENABLE\s*=/.test(t)) {
                sawEnable = true;
                return driver === 'none' ? 'POINTING_DEVICE_ENABLE = no' : 'POINTING_DEVICE_ENABLE = yes';
            }
            if (/^(?:#\s*)?POINTING_DEVICE_DRIVER\s*=/.test(t)) {
                sawDriver = true;
                return driver === 'none' ? '#POINTING_DEVICE_DRIVER = pmw3389' : `POINTING_DEVICE_DRIVER = ${driver}`;
            }
            if (/^(?:#\s*)?SPLIT_POINTING_ENABLE\s*=/.test(t)) {
                sawSplit = true;
                return driver === 'none' ? '#SPLIT_POINTING_ENABLE = yes' : 'SPLIT_POINTING_ENABLE = yes';
            }
            if (/^(?:#\s*)?AUTO_MOUSE_ENABLE\s*=/.test(t)) {
                sawAutoMouse = true;
                return driver === 'none' ? '#AUTO_MOUSE_ENABLE = yes' : 'AUTO_MOUSE_ENABLE = yes';
            }
            if (/^(?:#\s*)?SRC\s*\+=\s*keyboards\/ergokeeb\/lib\/ergokeeb_trackball_runtime\.c\b/.test(t)) {
                sawRuntimeSrc = true;
                return driver === 'none'
                    ? '#SRC += keyboards/ergokeeb/lib/ergokeeb_trackball_runtime.c'
                    : 'SRC += keyboards/ergokeeb/lib/ergokeeb_trackball_runtime.c';
            }
            return line;
        });

        if (!sawEnable) updated.push(driver === 'none' ? 'POINTING_DEVICE_ENABLE = no' : 'POINTING_DEVICE_ENABLE = yes');
        if (!sawDriver && driver !== 'none') updated.push(`POINTING_DEVICE_DRIVER = ${driver}`);
        if (!sawSplit && driver !== 'none') updated.push('SPLIT_POINTING_ENABLE = yes');
        if (!sawAutoMouse && driver !== 'none') updated.push('AUTO_MOUSE_ENABLE = yes');
        // Never inject shared runtime into managed boards that already compile their own trackball_scroll.h handler
        if (!sawRuntimeSrc && driver !== 'none' && !hasManagedInclude) {
            updated.push('SRC += keyboards/ergokeeb/lib/ergokeeb_trackball_runtime.c');
        }

        const nextRules = updated.join(eol);
        if (nextRules !== rawRules) {
            fs.writeFileSync(paths.rulesMkPath, nextRules, 'utf8');
        }
    }

    // 2. Update config.h placement and driver-specific pins/defines
    if (fs.existsSync(paths.configHPath)) {
        const raw = fs.readFileSync(paths.configHPath, 'utf8');
        const eol = raw.includes('\r\n') ? '\r\n' : '\n';
        let lines = raw.split(/\r?\n/);

        // If switching away from trackpad, strip managed Trackpad Config block
        if (driver !== 'cirque_pinnacle_spi') {
            lines = stripManagedBlock(lines, '/* ErgoKeeb Studio Trackpad Config */', '/* End ErgoKeeb Studio Trackpad Config */');
        }

        const targetPlacement =
            driver === 'none'
                ? null
                : side === 'combined'
                  ? 'POINTING_DEVICE_COMBINED'
                  : side === 'left'
                    ? 'POINTING_DEVICE_LEFT'
                    : 'POINTING_DEVICE_RIGHT';
        let placed = targetPlacement === null;
        let hasSplitPointing = false;
        let hasPmwCs = false;
        let hasPmwCsRight = false;
        let hasCirqueCs = false;
        let hasCirqueCsRight = false;

        lines = lines.map((line) => {
            const mPlace = line.match(/^(\s*)(?:\/\/\s*)?#define\s+(POINTING_DEVICE_(?:COMBINED|RIGHT|LEFT))\b(.*)$/);
            if (mPlace) {
                const [, indent, macro, rest] = mPlace;
                if (targetPlacement && macro === targetPlacement && !placed) {
                    placed = true;
                    return `${indent}#define ${macro}${rest}`;
                }
                if (/^\s*#define\s+/.test(line)) {
                    return `${indent}//#define ${macro}${rest}`;
                }
                return line;
            }
            const mSplit = line.match(/^(\s*)(?:\/\/\s*)?#define\s+(SPLIT_POINTING_ENABLE)\b(.*)$/);
            if (mSplit) {
                hasSplitPointing = true;
                return driver === 'none' ? `${mSplit[1]}//#define ${mSplit[2]}${mSplit[3]}` : `${mSplit[1]}#define ${mSplit[2]}${mSplit[3]}`;
            }

            if (driver === 'pmw3389') {
                const mCirque = line.match(/^(\s*)#define\s+(CIRQUE_PINNACLE_\w+|POINTING_DEVICE_GESTURES_\w+|ERGOKEEB_TP_CURSOR_GLIDE_DEFAULT)\b(.*)$/);
                if (mCirque) return `${mCirque[1]}//#define ${mCirque[2]}${mCirque[3]}`;

                const mPmwR = line.match(/^(\s*)(?:\/\/\s*)?#define\s+(PMW33XX_CS_PIN_RIGHT)\b(.*)$/);
                if (mPmwR) {
                    hasPmwCsRight = true;
                    return side === 'combined' ? `${mPmwR[1]}#define ${mPmwR[2]}${mPmwR[3]}` : `${mPmwR[1]}//#define ${mPmwR[2]}${mPmwR[3]}`;
                }
                const mPmw = line.match(/^(\s*)(?:\/\/\s*)?#define\s+(PMW33XX_CS_PIN)\b(.*)$/);
                if (mPmw) {
                    hasPmwCs = true;
                    return `${mPmw[1]}#define ${mPmw[2]}${mPmw[3]}`;
                }
            } else if (driver === 'cirque_pinnacle_spi') {
                const mPmwAny = line.match(/^(\s*)#define\s+(PMW33XX_CS_PIN(?:_RIGHT)?|PMW3389_CPI)\b(.*)$/);
                if (mPmwAny) return `${mPmwAny[1]}//#define ${mPmwAny[2]}${mPmwAny[3]}`;

                const mCqR = line.match(/^(\s*)(?:\/\/\s*)?#define\s+(CIRQUE_PINNACLE_SPI_CS_PIN_RIGHT)\b(.*)$/);
                if (mCqR) {
                    hasCirqueCsRight = true;
                    return side === 'combined' ? `${mCqR[1]}#define ${mCqR[2]}${mCqR[3]}` : `${mCqR[1]}//#define ${mCqR[2]}${mCqR[3]}`;
                }
                const mCq = line.match(/^(\s*)(?:\/\/\s*)?#define\s+(CIRQUE_PINNACLE_SPI_CS_PIN)\b(.*)$/);
                if (mCq) {
                    hasCirqueCs = true;
                    return `${mCq[1]}#define ${mCq[2]}${mCq[3]}`;
                }
            }
            return line;
        });

        const insertBeforeEe = (addLines) => {
            if (!addLines.length) return;
            const eeIdx = lines.findIndex((l) => /^\s*#define\s+EECONFIG_USER_DATA_SIZE\b/.test(l));
            if (eeIdx >= 0) {
                lines.splice(eeIdx, 0, ...addLines, '');
            } else {
                lines.push(...addLines);
            }
        };

        const toAdd = [];
        if (targetPlacement && !placed) toAdd.push(`#define ${targetPlacement}`);
        if (driver !== 'none' && !hasSplitPointing) toAdd.push('#define SPLIT_POINTING_ENABLE');
        if (driver === 'pmw3389' && !hasPmwCs) toAdd.push('#define PMW33XX_CS_PIN GP5');
        if (driver === 'pmw3389' && side === 'combined' && !hasPmwCsRight) toAdd.push('#define PMW33XX_CS_PIN_RIGHT GP5');
        if (driver === 'cirque_pinnacle_spi' && !hasCirqueCs) toAdd.push('#define CIRQUE_PINNACLE_SPI_CS_PIN GP5');
        if (driver === 'cirque_pinnacle_spi' && side === 'combined' && !hasCirqueCsRight) toAdd.push('#define CIRQUE_PINNACLE_SPI_CS_PIN_RIGHT GP5');
        insertBeforeEe(toAdd);

        const nextCfg = lines.join(eol);
        if (nextCfg !== raw) {
            fs.writeFileSync(paths.configHPath, nextCfg, 'utf8');
        }
    }
}

function syncLayerCpiInConfigH(configHPath, settings, rulesText = '') {
    if (!fs.existsSync(configHPath)) return;
    const raw = fs.readFileSync(configHPath, 'utf8');
    const eol = raw.includes('\r\n') ? '\r\n' : '\n';
    const startMarker = '/* ErgoKeeb Studio Layer CPI */';
    const endMarker = '/* End ErgoKeeb Studio Layer CPI */';

    const rawLines = raw.split(/\r?\n/);
    const strippedLines = stripManagedBlock(rawLines, startMarker, endMarker);

    const activeRegex = /^(\s*)#define\s+(ERGOKEEB_(?:LEFT|RIGHT)_LAYER_CPI(?:_ENABLE|S))\b(.*)$/;
    const cleanedLines = strippedLines.map((line) => {
        const m = line.match(activeRegex);
        if (!m) return line;
        return `${m[1]}//#define ${m[2]}${m[3]}`;
    });

    const blockLines = [startMarker, ...buildLayerCpiDefines(settings, rulesText), endMarker];
    const eeIdx = cleanedLines.findIndex((l) => /^\s*#define\s+EECONFIG_USER_DATA_SIZE\b/.test(l));
    if (eeIdx >= 0) {
        const needsLeadingBlank = eeIdx > 0 && cleanedLines[eeIdx - 1].trim() !== '';
        const toInsert = needsLeadingBlank ? ['', ...blockLines, ''] : [...blockLines, ''];
        cleanedLines.splice(eeIdx, 0, ...toInsert);
    } else {
        if (cleanedLines.length && cleanedLines[cleanedLines.length - 1].trim() !== '') {
            cleanedLines.push('');
        }
        cleanedLines.push(...blockLines);
    }

    const next = cleanedLines.join(eol);
    if (next !== raw) {
        fs.writeFileSync(configHPath, next, 'utf8');
    }
}

function syncCadConfigInConfigH(configHPath, settings) {
    if (!fs.existsSync(configHPath)) return;
    const raw = fs.readFileSync(configHPath, 'utf8');
    const eol = raw.includes('\r\n') ? '\r\n' : '\n';
    const startMarker = '/* ErgoKeeb Studio CAD Config */';
    const endMarker = '/* End ErgoKeeb Studio CAD Config */';

    const rawLines = raw.split(/\r?\n/);
    const strippedLines = [];
    let inManagedBlock = false;
    for (const line of rawLines) {
        if (line.trim() === startMarker) {
            inManagedBlock = true;
            if (strippedLines.length && strippedLines[strippedLines.length - 1].trim() === '') {
                strippedLines.pop();
            }
            continue;
        }
        if (inManagedBlock) {
            if (line.trim() === endMarker) inManagedBlock = false;
            continue;
        }
        strippedLines.push(line);
    }

    const activeRegex = /^(\s*)#define\s+(ERGOKEEB_CAD_(?:PROFILE|RELEASE_MS|FLAGS))\b(.*)$/;
    const cleanedLines = strippedLines.map((line) => {
        const m = line.match(activeRegex);
        if (!m) return line;
        return `${m[1]}//#define ${m[2]}${m[3]}`;
    });

    const blockLines = [startMarker, ...buildCadDefines(settings), endMarker];
    const eeIdx = cleanedLines.findIndex((l) => /^\s*#define\s+EECONFIG_USER_DATA_SIZE\b/.test(l));
    if (eeIdx >= 0) {
        const needsLeadingBlank = eeIdx > 0 && cleanedLines[eeIdx - 1].trim() !== '';
        const toInsert = needsLeadingBlank ? ['', ...blockLines, ''] : [...blockLines, ''];
        cleanedLines.splice(eeIdx, 0, ...toInsert);
    } else {
        if (cleanedLines.length && cleanedLines[cleanedLines.length - 1].trim() !== '') {
            cleanedLines.push('');
        }
        cleanedLines.push(...blockLines);
    }

    const next = cleanedLines.join(eol);
    if (next !== raw) {
        fs.writeFileSync(configHPath, next, 'utf8');
    }
}

function applySettingsToKeyboard(repoRoot, keyboard, keymap, settings) {
    const paths = resolveKeyboardPaths(repoRoot, keyboard, keymap);
    const targetDir = paths.settingsDir;

    // 1. Save ergokeeb_settings.json
    fs.writeFileSync(paths.settingsPath, JSON.stringify(settings, null, 2) + '\n', 'utf8');

    // 2. Write generated C header, rules.mk, custom features header, and display header
    const configText = fs.existsSync(paths.configHPath) ? fs.readFileSync(paths.configHPath, 'utf8') : '';
    const pointingMode = detectPointingMode(configText);
    const files = previewGeneratedFiles(settings, pointingMode);
    const hasManagedInclude = configText.includes('ergokeeb_generated_config.h');

    // Always write generated headers for managed boards (or if settingsDir already has them)
    if (hasManagedInclude || fs.existsSync(path.join(targetDir, 'ergokeeb_generated_config.h'))) {
        fs.writeFileSync(path.join(targetDir, 'ergokeeb_generated_config.h'), files['ergokeeb_generated_config.h'], 'utf8');
        fs.writeFileSync(path.join(targetDir, 'ergokeeb_generated_rules.mk'), files['ergokeeb_generated_rules.mk'], 'utf8');
        fs.writeFileSync(path.join(targetDir, 'ergokeeb_custom_features.h'), files['ergokeeb_custom_features.h'], 'utf8');
        if (files['ergokeeb_display_generated.h']) {
            fs.writeFileSync(path.join(targetDir, 'ergokeeb_display_generated.h'), files['ergokeeb_display_generated.h'], 'utf8');
        }
    }

    if (fs.existsSync(paths.keymapDir) && paths.keymapDir.startsWith(paths.leafDir)) {
        const existingKmRules = fs.existsSync(paths.keymapRulesMkPath)
            ? fs.readFileSync(paths.keymapRulesMkPath, 'utf8')
            : '';
        fs.writeFileSync(paths.keymapRulesMkPath, generateKeymapRulesMk(settings, existingKmRules), 'utf8');
    }

    // 3. Sync editable keyboard.json / info.json cleanly (preserving layout & matrix pins)
    if (fs.existsSync(paths.editableKeyboardJsonPath)) {
        const kbJson = readJsonc(paths.editableKeyboardJsonPath) || {};
        const md = settings.metadata || {};
        const f = settings.features || {};

        if (md.keyboardName) kbJson.keyboard_name = String(md.keyboardName).trim();
        if (md.manufacturer && kbJson.manufacturer !== undefined) kbJson.manufacturer = String(md.manufacturer).trim();
        if (md.maintainer && kbJson.maintainer !== undefined) kbJson.maintainer = String(md.maintainer).trim();

        kbJson.usb = kbJson.usb || {};
        if (kbJson.usb.vid !== undefined || paths.mergedJson?.usb?.vid) {
            kbJson.usb.vid = sanitizeHex4(md.vid, kbJson.usb.vid || '0x4653');
        }
        kbJson.usb.pid = sanitizeHex4(md.pid, kbJson.usb.pid || '0x0004');
        if (md.deviceVersion && kbJson.usb.device_version !== undefined) {
            kbJson.usb.device_version = String(md.deviceVersion).trim();
        }

        if (kbJson.features) {
            kbJson.features.bootmagic = f.bootmagic !== false;
            kbJson.features.extrakey = f.extrakey !== false;
            kbJson.features.nkro = f.nkro !== false;
            kbJson.features.oled = f.oled !== false;
            if (kbJson.features.rgb_matrix !== undefined || f.rgbMatrix) {
                kbJson.features.rgb_matrix = f.rgbMatrix !== false;
            }
            kbJson.features.mousekey = f.mousekey !== false;
        }

        if (kbJson.dynamic_keymap) {
            kbJson.dynamic_keymap.layer_count = clampInt(md.layerCount, 2, 16, 6);
        }

        if (kbJson.rgb_matrix) {
            kbJson.rgb_matrix.max_brightness = clampInt(md.rgbMaxBrightness, 10, 255, 50);
        }

        if (kbJson.split) {
            if (md.handednessMode === 'pin' || !md.handednessMode) {
                if (hasManagedInclude) {
                    kbJson.split.handedness = { pin: sanitizePin(md.handednessPin, 'GP21') };
                }
            } else {
                delete kbJson.split.handedness;
            }
        }

        fs.writeFileSync(paths.editableKeyboardJsonPath, JSON.stringify(kbJson, null, 4) + '\n', 'utf8');
    }

    // 3a. Sync independent Trackball vs Trackpad hardware driver & placement first
    if (settings.pointing) {
        syncPointingHardwareInBoardFiles(paths, settings);
    }

    // 3b. Sync split handedness & trackball/trackpad settings directly into config.h for non-managed boards (e.g. EKBOX family)
    const rulesTxtNow = fs.existsSync(paths.rulesMkPath) ? fs.readFileSync(paths.rulesMkPath, 'utf8') : '';
    if (!hasManagedInclude && settings.metadata?.handednessMode) {
        let hasKbJsonHandedness = false;
        if (fs.existsSync(paths.editableKeyboardJsonPath)) {
            const kbCheck = readJsonc(paths.editableKeyboardJsonPath) || {};
            hasKbJsonHandedness = Boolean(kbCheck.split?.handedness?.pin);
        }
        syncHandednessInConfigH(
            paths.configHPath,
            settings.metadata.handednessMode,
            settings.metadata.handednessPin,
            hasKbJsonHandedness
        );
    }
    if (!hasManagedInclude && (settings.trackball || settings.trackpad)) {
        syncTrackballOrientationInConfigH(paths.configHPath, settings, rulesTxtNow);
        syncPointingModesInConfigH(paths.configHPath, settings, rulesTxtNow);
    }
    if (!hasManagedInclude && settings.autoMouse) {
        syncAutoMouseToggleInConfigH(paths.configHPath, settings);
    }
    if (!hasManagedInclude && settings.trackpad && settings.pointing?.driver !== 'pmw3389' && settings.pointing?.driver !== 'none') {
        syncTrackpadConfigInConfigH(paths.configHPath, settings, rulesTxtNow);
    }
    if (!hasManagedInclude && settings.layerRgb) {
        syncLayerRgbInConfigH(paths.configHPath, settings);
    }
    if (!hasManagedInclude && (settings.trackball || settings.trackpad)) {
        syncLayerCpiInConfigH(paths.configHPath, settings, rulesTxtNow);
    }
    if (!hasManagedInclude && settings.cad) {
        syncCadConfigInConfigH(paths.configHPath, settings);
    }

    // 4. Sync keymap vial.json (name, VID, PID, lighting) when local to keyboard
    if (fs.existsSync(paths.vialJsonPath) && paths.keymapDir.startsWith(paths.leafDir)) {
        const vialJson = readJsonc(paths.vialJsonPath);
        if (vialJson) {
            const md = settings.metadata || {};
            const f = settings.features || {};
            if (md.keyboardName) vialJson.name = String(md.keyboardName).trim();
            vialJson.vendorId = sanitizeHex4(md.vid, vialJson.vendorId || '0x4653');
            vialJson.productId = sanitizeHex4(md.pid, vialJson.productId || '0x0004');
            vialJson.lighting = f.vialRgb !== false && f.rgbMatrix !== false ? 'vialrgb' : 'none';
            fs.writeFileSync(paths.vialJsonPath, JSON.stringify(vialJson, null, 4) + '\n', 'utf8');
        }
    }

    // 5. Sync keymap config.h unlock combo (preserving VIAL_KEYBOARD_UID)
    if (fs.existsSync(paths.keymapConfigHPath) && paths.keymapDir.startsWith(paths.leafDir)) {
        let kmConfig = fs.readFileSync(paths.keymapConfigHPath, 'utf8');
        const md = settings.metadata || {};
        if (Array.isArray(md.vialUnlockRows) && md.vialUnlockRows.length === 2) {
            const r0 = clampInt(md.vialUnlockRows[0], 0, 7, 0);
            const r1 = clampInt(md.vialUnlockRows[1], 0, 7, 0);
            kmConfig = kmConfig.replace(
                /#define\s+VIAL_UNLOCK_COMBO_ROWS\s+\{[^}]+\}/,
                `#define VIAL_UNLOCK_COMBO_ROWS {${r0}, ${r1}}`
            );
        }
        if (Array.isArray(md.vialUnlockCols) && md.vialUnlockCols.length === 2) {
            const c0 = clampInt(md.vialUnlockCols[0], 0, 6, 0);
            const c1 = clampInt(md.vialUnlockCols[1], 0, 6, 1);
            kmConfig = kmConfig.replace(
                /#define\s+VIAL_UNLOCK_COMBO_COLS\s+\{[^}]+\}/,
                `#define VIAL_UNLOCK_COMBO_COLS {${c0}, ${c1}}`
            );
        }
        fs.writeFileSync(paths.keymapConfigHPath, kmConfig, 'utf8');
    }

    return files;
}

module.exports = {
    generateConfigHeader,
    generateRulesMk,
    generateKeymapRulesMk,
    generateCustomFeaturesHeader,
    previewGeneratedFiles,
    detectPointingMode,
    syncHandednessInConfigH,
    syncTrackballOrientationInConfigH,
    syncAutoMouseToggleInConfigH,
    syncTrackpadConfigInConfigH,
    syncLayerRgbInConfigH,
    syncLayerCpiInConfigH,
    syncPointingModesInConfigH,
    syncPointingHardwareInBoardFiles,
    syncCadConfigInConfigH,
    applySettingsToKeyboard,
};
