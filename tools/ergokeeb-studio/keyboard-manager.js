// ErgoKeeb Firmware Studio - Multi-Keyboard Discovery, Settings Synthesis & Cloning
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const DEFAULT_KEYBOARD = 'ergokeeb/rev4_1_trackball_dual';
const DEFAULT_KEYMAP = 'default';

/**
 * Strip single-line // and block /* * / comments from QMK JSONC files safely
 * without breaking URLs like "https://..." inside quoted strings.
 */
function stripJsonComments(raw) {
    let out = '';
    let inStr = false;
    let escaped = false;
    let i = 0;
    while (i < raw.length) {
        const ch = raw[i];
        const next = raw[i + 1];
        if (inStr) {
            out += ch;
            if (escaped) {
                escaped = false;
            } else if (ch === '\\') {
                escaped = true;
            } else if (ch === '"') {
                inStr = false;
            }
            i++;
            continue;
        }
        if (ch === '"') {
            inStr = true;
            out += ch;
            i++;
            continue;
        }
        if (ch === '/' && next === '/') {
            i += 2;
            while (i < raw.length && raw[i] !== '\n') i++;
            continue;
        }
        if (ch === '/' && next === '*') {
            i += 2;
            while (i < raw.length && !(raw[i] === '*' && raw[i + 1] === '/')) i++;
            i += 2;
            continue;
        }
        out += ch;
        i++;
    }
    // Also clean trailing commas before } or ]
    return out.replace(/,\s*([}\]])/g, '$1');
}

function readJsonc(filePath) {
    if (!fs.existsSync(filePath)) return null;
    const raw = fs.readFileSync(filePath, 'utf8');
    return JSON.parse(stripJsonComments(raw));
}

function deepMerge(target, source) {
    if (!source || typeof source !== 'object') return target;
    const out = Array.isArray(target) ? [...target] : { ...target };
    for (const [k, v] of Object.entries(source)) {
        if (v && typeof v === 'object' && !Array.isArray(v) && out[k] && typeof out[k] === 'object' && !Array.isArray(out[k])) {
            out[k] = deepMerge(out[k], v);
        } else {
            out[k] = v;
        }
    }
    return out;
}

/**
 * Resolve all relevant files across QMK keyboard hierarchy for a target like
 * "ergokeeb/rev4_1_trackball_dual" or "ergokeeb/ekgo/standard".
 */
function resolveKeyboardPaths(repoRoot, keyboard, keymap = DEFAULT_KEYMAP) {
    const parts = keyboard.split('/').filter(Boolean);
    const kbRoot = path.join(repoRoot, 'keyboards');
    const chain = [];
    let cur = kbRoot;
    for (const p of parts) {
        cur = path.join(cur, p);
        chain.push(cur);
    }
    const leafDir = chain[chain.length - 1];
    if (!fs.existsSync(leafDir)) {
        throw new Error(`Keyboard directory not found: ${keyboard}`);
    }

    // Merge info.json / keyboard.json top-down
    let mergedJson = {};
    let editableKeyboardJsonPath = null;
    for (const dir of chain) {
        const infoP = path.join(dir, 'info.json');
        const kbP = path.join(dir, 'keyboard.json');
        if (fs.existsSync(infoP)) {
            const parsed = readJsonc(infoP);
            if (parsed) {
                mergedJson = deepMerge(mergedJson, parsed);
                editableKeyboardJsonPath = infoP;
            }
        }
        if (fs.existsSync(kbP)) {
            const parsed = readJsonc(kbP);
            if (parsed) {
                mergedJson = deepMerge(mergedJson, parsed);
                editableKeyboardJsonPath = kbP;
            }
        }
    }

    // Nearest config.h, rules.mk, display.c from leaf upward (excluding keyboards/ergokeeb root)
    const findNearest = (filename) => {
        for (let i = chain.length - 1; i >= 1; i--) {
            const candidate = path.join(chain[i], filename);
            if (fs.existsSync(candidate)) return candidate;
        }
        return null;
    };

    const configHPath = findNearest('config.h') || path.join(leafDir, 'config.h');
    const rulesMkPath = findNearest('rules.mk') || path.join(leafDir, 'rules.mk');
    const displayCPath = findNearest('display.c');
    const settingsDir = path.dirname(configHPath);
    const settingsPath = path.join(settingsDir, 'ergokeeb_settings.json');

    // Collect available keymaps (local first, then ancestor keymaps/)
    const keymapMap = new Map();
    for (let i = chain.length - 1; i >= 0; i--) {
        const kmParent = path.join(chain[i], 'keymaps');
        if (!fs.existsSync(kmParent)) continue;
        for (const entry of fs.readdirSync(kmParent, { withFileTypes: true })) {
            if (!entry.isDirectory()) continue;
            if (!keymapMap.has(entry.name)) {
                keymapMap.set(entry.name, path.join(kmParent, entry.name));
            }
        }
    }

    const availableKeymaps = Array.from(keymapMap.keys());
    const resolvedKeymap = keymapMap.has(keymap)
        ? keymap
        : keymapMap.has('default')
        ? 'default'
        : availableKeymaps[0] || 'default';
    const keymapDir = keymapMap.get(resolvedKeymap) || path.join(leafDir, 'keymaps', resolvedKeymap);

    return {
        keyboard,
        keymap: resolvedKeymap,
        availableKeymaps,
        leafDir,
        settingsDir,
        settingsPath,
        mergedJson,
        editableKeyboardJsonPath: editableKeyboardJsonPath || path.join(leafDir, 'keyboard.json'),
        configHPath,
        rulesMkPath,
        displayCPath,
        keymapDir,
        vialJsonPath: path.join(keymapDir, 'vial.json'),
        keymapCPath: path.join(keymapDir, 'keymap.c'),
        keymapConfigHPath: path.join(keymapDir, 'config.h'),
        keymapRulesMkPath: path.join(keymapDir, 'rules.mk'),
    };
}

function readAllConfigText(paths) {
    let text = '';
    const files = [
        paths.configHPath,
        path.join(paths.settingsDir, 'ergokeeb_generated_config.h'),
        paths.keymapConfigHPath,
    ];
    for (const f of files) {
        if (f && fs.existsSync(f)) {
            text += '\n' + fs.readFileSync(f, 'utf8');
        }
    }
    return text;
}

function readAllRulesText(paths) {
    let text = '';
    const files = [
        paths.rulesMkPath,
        path.join(paths.settingsDir, 'ergokeeb_generated_rules.mk'),
        paths.keymapRulesMkPath,
    ];
    for (const f of files) {
        if (f && fs.existsSync(f)) {
            text += '\n' + fs.readFileSync(f, 'utf8');
        }
    }
    return text;
}

function parseActiveDefine(text, macro) {
    const lines = text.split(/\r?\n/);
    let found = null;
    for (const rawLine of lines) {
        const line = rawLine.replace(/\/\/.*$/, '').trim();
        const m = line.match(new RegExp(`^#define\\s+${macro}(?:\\s+(.+))?$`));
        if (m) {
            found = m[1] !== undefined ? m[1].trim() : true;
        }
    }
    return found;
}

function parseRuleYesNo(text, key, fallback = false) {
    const lines = text.split(/\r?\n/);
    let val = fallback;
    for (const rawLine of lines) {
        const line = rawLine.replace(/#.*$/, '').trim();
        const m = line.match(new RegExp(`^${key}\\s*[:+?]?=\\s*(.+)$`));
        if (m) {
            val = m[1].trim().toLowerCase() === 'yes';
        }
    }
    return val;
}

function detectDisplayType(paths, rulesText) {
    if (paths.displayCPath || parseRuleYesNo(rulesText, 'QUANTUM_PAINTER_ENABLE', false)) {
        return 'tft_lvgl';
    }
    if (paths.mergedJson?.features?.oled || parseRuleYesNo(rulesText, 'OLED_ENABLE', false)) {
        return 'oled';
    }
    return 'none';
}

function detectPointingType(configText, rulesText) {
    const enabled = parseRuleYesNo(rulesText, 'POINTING_DEVICE_ENABLE', false);
    if (!enabled) return 'none';
    const mDriver = rulesText.match(/POINTING_DEVICE_DRIVER\s*=\s*(\S+)/);
    const driver = mDriver ? mDriver[1].trim() : 'unknown';
    if (parseActiveDefine(configText, 'POINTING_DEVICE_COMBINED')) {
        return driver.includes('cirque') ? 'dual_trackpad' : 'dual_trackball';
    }
    if (driver.includes('cirque')) return 'trackpad';
    return 'single_trackball';
}

function discoverAllKeyboards(repoRoot) {
    const ergokeebDir = path.join(repoRoot, 'keyboards', 'ergokeeb');
    const results = [];
    if (!fs.existsSync(ergokeebDir)) return results;

    function inspectTarget(relKeyboard) {
        try {
            const paths = resolveKeyboardPaths(repoRoot, relKeyboard);
            const configText = readAllConfigText(paths);
            const rulesText = readAllRulesText(paths);
            const j = paths.mergedJson || {};
            const matrixType = j.matrix_pins?.direct ? 'direct' : j.matrix_pins?.rows ? 'row_col' : 'unknown';
            const displayType = detectDisplayType(paths, rulesText);
            const pointingType = detectPointingType(configText, rulesText);

            const cfgKmText = fs.existsSync(paths.keymapConfigHPath) ? fs.readFileSync(paths.keymapConfigHPath, 'utf8') : '';
            const uidMatch = cfgKmText.match(/#define\s+VIAL_KEYBOARD_UID\s+(\{[^}]+\})/);

            results.push({
                keyboard: relKeyboard,
                slug: relKeyboard.replace(/^ergokeeb\//, ''),
                displayName: j.keyboard_name || relKeyboard.replace(/^ergokeeb\//, ''),
                managed: fs.existsSync(paths.settingsPath),
                hasScrollHeader: fs.existsSync(path.join(paths.settingsDir, 'trackball_scroll.h')),
                hasTests: fs.existsSync(path.join(paths.settingsDir, 'tests', 'test_trackball_scroll.c')),
                keymaps: paths.availableKeymaps,
                defaultKeymap: paths.keymap,
                matrixType,
                displayType,
                pointingType,
                processor: j.processor || 'RP2040',
                vid: j.usb?.vid || '0x4653',
                pid: j.usb?.pid || '0x0004',
                vialUid: uidMatch ? uidMatch[1] : null,
            });
        } catch {
            // Skip malformed directories
        }
    }

    for (const entry of fs.readdirSync(ergokeebDir, { withFileTypes: true })) {
        if (!entry.isDirectory()) continue;
        if (entry.name === 'keymaps' || entry.name === 'lib') continue;

        const fullDir = path.join(ergokeebDir, entry.name);
        const subDirs = fs
            .readdirSync(fullDir, { withFileTypes: true })
            .filter((d) => d.isDirectory() && !['keymaps', 'tests', 'lib'].includes(d.name))
            .filter((d) => fs.existsSync(path.join(fullDir, d.name, 'keyboard.json')) || fs.existsSync(path.join(fullDir, d.name, 'info.json')));

        if (subDirs.length > 0) {
            for (const sub of subDirs) {
                inspectTarget(`ergokeeb/${entry.name}/${sub.name}`);
            }
        } else if (
            fs.existsSync(path.join(fullDir, 'keyboard.json')) ||
            fs.existsSync(path.join(fullDir, 'info.json')) ||
            fs.existsSync(path.join(fullDir, 'config.h'))
        ) {
            inspectTarget(`ergokeeb/${entry.name}`);
        }
    }

    results.sort((a, b) => {
        if (a.keyboard === DEFAULT_KEYBOARD) return -1;
        if (b.keyboard === DEFAULT_KEYBOARD) return 1;
        if (a.managed !== b.managed) return a.managed ? -1 : 1;
        return a.slug.localeCompare(b.slug);
    });

    return results;
}

function defaultDisplaySettings(displayType, keyboardName) {
    return {
        enabled: displayType !== 'none',
        type: displayType,
        managedOled: false,
        masterRotation: 0,
        slaveRotation: 180,
        timeoutMs: 30000,
        brightness: 255,
        brandTitle: 'ERGOKEEB',
        customSubtitle: keyboardName || 'EKCorne TB',
        slaveCustomText: 'Dual Trackball',
        layerNames: ['BASE', 'NAV', 'NUM', 'SYM', 'MOUSE', 'EXTRA'],
        widgets: {
            showBrand: true,
            showLayer: true,
            showTrackballMode: true,
            showCpi: true,
            showAutoMouse: true,
            showMods: true,
            showWpm: false,
            showKeylog: true,
            showLogoOnSlave: true,
        },
        tft: {
            width: 172,
            height: 320,
            offsetX: 34,
            offsetY: 0,
            timeoutMs: 0,
            backlightLevel: 3,
            wpmMax: 140,
            trackballIdleMs: 200,
        },
    };
}

/**
 * Load ergokeeb_settings.json if present, otherwise synthesize structured settings
 * from the keyboard's existing QMK files so ANY board under ergokeeb/ can be configured.
 */
function loadOrSynthesizeSettings(repoRoot, keyboard, keymap) {
    const paths = resolveKeyboardPaths(repoRoot, keyboard, keymap);
    const configText = readAllConfigText(paths);
    const rulesText = readAllRulesText(paths);
    const displayType = detectDisplayType(paths, rulesText);
    const j = paths.mergedJson || {};

    let settings;
    if (fs.existsSync(paths.settingsPath)) {
        settings = JSON.parse(fs.readFileSync(paths.settingsPath, 'utf8'));
    } else {
        const handednessPin = j.split?.handedness?.pin || 'GP21';
        let handednessMode = 'pin';
        if (parseActiveDefine(configText, 'MASTER_LEFT')) handednessMode = 'master_left';
        else if (parseActiveDefine(configText, 'MASTER_RIGHT')) handednessMode = 'master_right';
        else if (parseActiveDefine(configText, 'EE_HANDS')) handednessMode = 'ee_hands';

        const isRightOnly =
            Boolean(parseActiveDefine(configText, 'POINTING_DEVICE_RIGHT')) &&
            !Boolean(parseActiveDefine(configText, 'POINTING_DEVICE_COMBINED'));

        const unsuffixedRot = parseActiveDefine(configText, 'POINTING_DEVICE_ROTATION_90')
            ? 90
            : parseActiveDefine(configText, 'POINTING_DEVICE_ROTATION_180')
            ? 180
            : parseActiveDefine(configText, 'POINTING_DEVICE_ROTATION_270')
            ? 270
            : 0;
        const leftRot = isRightOnly ? 0 : unsuffixedRot;
        const rightRot = isRightOnly
            ? unsuffixedRot
            : parseActiveDefine(configText, 'POINTING_DEVICE_ROTATION_90_RIGHT')
            ? 90
            : parseActiveDefine(configText, 'POINTING_DEVICE_ROTATION_180_RIGHT')
            ? 180
            : parseActiveDefine(configText, 'POINTING_DEVICE_ROTATION_270_RIGHT')
            ? 270
            : 0;

        const parseNum = (macro, fb) => {
            const v = parseActiveDefine(configText, macro);
            if (typeof v !== 'string') return fb;
            const n = parseFloat(v);
            return Number.isFinite(n) ? n : fb;
        };

        const parseUnlock = (macro, fb) => {
            const v = parseActiveDefine(configText, macro);
            if (typeof v !== 'string') return fb;
            const m = v.match(/\{\s*(\d+)\s*,\s*(\d+)\s*\}/);
            return m ? [Number(m[1]), Number(m[2])] : fb;
        };

        settings = {
            schemaVersion: 1,
            keyboard: paths.keyboard,
            keymap: paths.keymap,
            activePreset: 'Imported from QMK Files',
            metadata: {
                keyboardName: j.keyboard_name || paths.keyboard.replace(/^ergokeeb\//, ''),
                manufacturer: j.manufacturer || 'ergokeeb',
                maintainer: j.maintainer || 'ergokeeb',
                vid: j.usb?.vid || '0x4653',
                pid: j.usb?.pid || '0x0004',
                deviceVersion: j.usb?.device_version || '1.0.0',
                layerCount: j.dynamic_keymap?.layer_count || 6,
                rgbMaxBrightness: j.rgb_matrix?.max_brightness || 50,
                handednessMode,
                handednessPin,
                vialUnlockRows: parseUnlock('VIAL_UNLOCK_COMBO_ROWS', [0, 0]),
                vialUnlockCols: parseUnlock('VIAL_UNLOCK_COMBO_COLS', [0, 1]),
            },
            trackball: {
                leftScrollDefault: parseNum('ERGOKEEB_LEFT_SCROLL_DEFAULT', 1) !== 0,
                leftCpi: parseNum('ERGOKEEB_LEFT_CPI', parseNum('PMW3389_CPI', 800)),
                rightCpi: parseNum('ERGOKEEB_RIGHT_CPI', parseNum('PMW3389_CPI', 1000)),
                snipeCpi: parseNum('ERGOKEEB_SNIPE_CPI', 400),
                cpiStep: parseNum('ERGOKEEB_CPI_STEP', 200),
                scrollDivisorV: parseNum('ERGOKEEB_SCROLL_DIVISOR_V', 24),
                scrollDivisorH: parseNum('ERGOKEEB_SCROLL_DIVISOR_H', 24),
                scrollInvertV: parseNum('ERGOKEEB_SCROLL_INVERT_V', 1) !== 0,
                scrollInvertH: parseNum('ERGOKEEB_SCROLL_INVERT_H', 0) !== 0,
                scrollHorizontalEnable: parseNum('ERGOKEEB_SCROLL_HORIZONTAL_ENABLE', 1) !== 0,
                scrollAxisLock: parseNum('ERGOKEEB_SCROLL_AXIS_LOCK', 0) !== 0,
                leftRotation: leftRot,
                leftInvertX: isRightOnly ? false : Boolean(parseActiveDefine(configText, 'POINTING_DEVICE_INVERT_X')),
                leftInvertY: isRightOnly ? false : Boolean(parseActiveDefine(configText, 'POINTING_DEVICE_INVERT_Y')),
                rightRotation: rightRot,
                rightInvertX: isRightOnly
                    ? Boolean(parseActiveDefine(configText, 'POINTING_DEVICE_INVERT_X'))
                    : Boolean(parseActiveDefine(configText, 'POINTING_DEVICE_INVERT_X_RIGHT')),
                rightInvertY: isRightOnly
                    ? Boolean(parseActiveDefine(configText, 'POINTING_DEVICE_INVERT_Y'))
                    : Boolean(parseActiveDefine(configText, 'POINTING_DEVICE_INVERT_Y_RIGHT')),
                hiresScrollEnable: Boolean(parseActiveDefine(configText, 'POINTING_DEVICE_HIRES_SCROLL_ENABLE')),
            },
            autoMouse: {
                enabled: Boolean(parseActiveDefine(configText, 'POINTING_DEVICE_AUTO_MOUSE_ENABLE')),
                defaultLayer: parseNum('AUTO_MOUSE_DEFAULT_LAYER', 4),
                timeoutMs: parseNum('AUTO_MOUSE_TIME', 650),
                threshold: parseNum('AUTO_MOUSE_THRESHOLD', 10),
                scrollTriggersAutoMouse: parseNum('ERGOKEEB_SCROLL_TRIGGERS_AUTO_MOUSE', 0) !== 0,
                toggleComboEnabled: parseNum('ERGOKEEB_AM_TOGGLE_COMBO_ENABLE', 0) !== 0,
                toggleKey1Row: parseNum('ERGOKEEB_AM_TOGGLE_KEY1_ROW', 4),
                toggleKey1Col: parseNum('ERGOKEEB_AM_TOGGLE_KEY1_COL', 6),
                toggleKey2Row: parseNum('ERGOKEEB_AM_TOGGLE_KEY2_ROW', 4),
                toggleKey2Col: parseNum('ERGOKEEB_AM_TOGGLE_KEY2_COL', 4),
            },
            trackpad: {
                diameterMm: parseNum('CIRQUE_PINNACLE_DIAMETER_MM', 23),
                tapEnable: Boolean(parseActiveDefine(configText, 'CIRQUE_PINNACLE_TAP_ENABLE')),
                secondaryTapEnable: Boolean(parseActiveDefine(configText, 'CIRQUE_PINNACLE_SECONDARY_TAP_ENABLE')),
                circularScrollEnable: Boolean(parseActiveDefine(configText, 'POINTING_DEVICE_GESTURES_SCROLL_ENABLE')),
                cursorGlideEnable: Boolean(parseActiveDefine(configText, 'POINTING_DEVICE_GESTURES_CURSOR_GLIDE_ENABLE')),
                attenuation: (() => {
                    const m = String(parseActiveDefine(configText, 'CIRQUE_PINNACLE_ATTENUATION') || '').match(/ADC_ATTENUATE_([1-4]X)/);
                    if (m) return m[1];
                    return parseActiveDefine(configText, 'CIRQUE_PINNACLE_CURVED_OVERLAY') ? '2X' : '4X';
                })(),
                tappingTerm: parseNum('CIRQUE_PINNACLE_TAPPING_TERM', 200),
            },
            features: {
                vial: parseRuleYesNo(rulesText, 'VIAL_ENABLE', true),
                via: parseRuleYesNo(rulesText, 'VIA_ENABLE', true),
                vialRgb: parseRuleYesNo(rulesText, 'VIALRGB_ENABLE', Boolean(j.features?.rgb_matrix)),
                rgbMatrix: Boolean(j.features?.rgb_matrix),
                oled: Boolean(j.features?.oled) || parseRuleYesNo(rulesText, 'OLED_ENABLE', false),
                combo: parseRuleYesNo(rulesText, 'COMBO_ENABLE', true),
                tapDance: parseRuleYesNo(rulesText, 'TAP_DANCE_ENABLE', true),
                keyOverride: parseRuleYesNo(rulesText, 'KEY_OVERRIDE_ENABLE', false),
                capsWord: parseRuleYesNo(rulesText, 'CAPS_WORD_ENABLE', false),
                mousekey: j.features?.mousekey !== false,
                nkro: j.features?.nkro !== false,
                bootmagic: j.features?.bootmagic !== false,
                extrakey: j.features?.extrakey !== false,
                console: parseRuleYesNo(rulesText, 'CONSOLE_ENABLE', false),
            },
            customFeatures: [],
            presets: [],
        };
    }

    // Ensure trackball 4-mode & per-layer fields always exist (auto-migrating legacy booleans)
    const rawTb = settings.trackball || {};
    const leftDefaultMode = rawTb.leftDefaultMode || (rawTb.leftScrollDefault === false ? 'cursor' : 'scroll');
    const rightDefaultMode = rawTb.rightDefaultMode || (rawTb.rightScrollDefault ? 'scroll' : 'cursor');
    const leftLayerModes = rawTb.leftLayerModes && typeof rawTb.leftLayerModes === 'object' ? { ...rawTb.leftLayerModes } : {};
    const rightLayerModes = rawTb.rightLayerModes && typeof rawTb.rightLayerModes === 'object' ? { ...rawTb.rightLayerModes } : {};

    if (!rawTb.leftLayerModes && Array.isArray(rawTb.leftScrollLayers) && rawTb.leftScrollLayerEnable) {
        const act = rawTb.leftScrollLayerAction === 'cursor' ? 'cursor' : 'scroll';
        for (const l of rawTb.leftScrollLayers) leftLayerModes[String(l)] = act;
    }
    if (!rawTb.rightLayerModes && Array.isArray(rawTb.rightScrollLayers) && rawTb.rightScrollLayerEnable) {
        const act = rawTb.rightScrollLayerAction === 'cursor' ? 'cursor' : 'scroll';
        for (const l of rawTb.rightScrollLayers) rightLayerModes[String(l)] = act;
    }

    const parseCpiArray = (macro) => {
        const raw = parseActiveDefine(configText, macro);
        const out = {};
        if (typeof raw === 'string') {
            const nums = [...raw.matchAll(/\d+/g)].map((m) => Number(m[0]));
            nums.slice(0, 8).forEach((v, idx) => {
                if (v >= 100) out[String(idx)] = Math.min(4000, Math.round(v / 50) * 50);
            });
        }
        return out;
    };
    const leftLayerCpis = rawTb.leftLayerCpis && typeof rawTb.leftLayerCpis === 'object' ? { ...rawTb.leftLayerCpis } : parseCpiArray('ERGOKEEB_LEFT_LAYER_CPIS');
    const rightLayerCpis = rawTb.rightLayerCpis && typeof rawTb.rightLayerCpis === 'object' ? { ...rawTb.rightLayerCpis } : parseCpiArray('ERGOKEEB_RIGHT_LAYER_CPIS');

    settings.trackball = {
        ...rawTb,
        leftDefaultMode,
        leftLayerOverridesEnable: Boolean(rawTb.leftLayerOverridesEnable ?? rawTb.leftScrollLayerEnable),
        leftLayerModes,
        leftLayerCpiEnable: Boolean(rawTb.leftLayerCpiEnable ?? Number(parseActiveDefine(configText, 'ERGOKEEB_LEFT_LAYER_CPI_ENABLE')) === 1),
        leftLayerCpis,
        rightDefaultMode,
        rightLayerOverridesEnable: Boolean(rawTb.rightLayerOverridesEnable ?? rawTb.rightScrollLayerEnable),
        rightLayerModes,
        rightLayerCpiEnable: Boolean(rawTb.rightLayerCpiEnable ?? Number(parseActiveDefine(configText, 'ERGOKEEB_RIGHT_LAYER_CPI_ENABLE')) === 1),
        rightLayerCpis,
        rightScrollDivisorV: rawTb.rightScrollDivisorV ?? rawTb.scrollDivisorV ?? 24,
        rightScrollDivisorH: rawTb.rightScrollDivisorH ?? rawTb.scrollDivisorH ?? 24,
        rightScrollInvertV: rawTb.rightScrollInvertV !== undefined ? Boolean(rawTb.rightScrollInvertV) : rawTb.scrollInvertV !== false,
        rightScrollInvertH: rawTb.rightScrollInvertH !== undefined ? Boolean(rawTb.rightScrollInvertH) : Boolean(rawTb.scrollInvertH),
        rightScrollHorizontalEnable: rawTb.rightScrollHorizontalEnable !== undefined ? Boolean(rawTb.rightScrollHorizontalEnable) : rawTb.scrollHorizontalEnable !== false,
        rightScrollAxisLock: rawTb.rightScrollAxisLock !== undefined ? Boolean(rawTb.rightScrollAxisLock) : Boolean(rawTb.scrollAxisLock),
    };

    // Normalize independent hardware pointing state (syncing from rules.mk & config.h)
    const detectedPointingEnabled = parseRuleYesNo(rulesText, 'POINTING_DEVICE_ENABLE', false);
    const mDrv = rulesText.match(/POINTING_DEVICE_DRIVER\s*=\s*(\S+)/);
    const detectedDriver = !detectedPointingEnabled
        ? 'none'
        : mDrv && mDrv[1].trim().includes('cirque')
          ? 'cirque_pinnacle_spi'
          : mDrv
            ? mDrv[1].trim()
            : 'pmw3389';
    const detectedSide = parseActiveDefine(configText, 'POINTING_DEVICE_COMBINED')
        ? 'combined'
        : parseActiveDefine(configText, 'POINTING_DEVICE_LEFT')
          ? 'left'
          : 'right';
    const detectedIsCirque = detectedDriver.includes('cirque');
    const detectedIsTb = detectedDriver !== 'none' && !detectedIsCirque;
    const rawPt = settings.pointing && typeof settings.pointing === 'object' ? settings.pointing : {};
    settings.pointing = {
        driver: detectedDriver,
        side: ['combined', 'left', 'right'].includes(rawPt.side) ? (detectedDriver !== 'none' ? detectedSide : rawPt.side) : detectedSide,
        trackballEnabled: detectedIsTb,
        trackpadEnabled: detectedIsCirque,
    };

    // Ensure trackpad ALWAYS has its own independent mode/CPI/scroll/orientation fields
    // (on legacy Cirque boards before decoupling, seed once from settings.trackball)
    const rawTp = settings.trackpad && typeof settings.trackpad === 'object' ? { ...settings.trackpad } : {};
    const tpSeed = detectedIsCirque && rawTp.leftDefaultMode === undefined && rawTp.rightDefaultMode === undefined ? settings.trackball : {};
    const tpIsRightOnly = detectedSide === 'right';
    settings.trackpad = {
        diameterMm: Number(rawTp.diameterMm) || parseNum('CIRQUE_PINNACLE_DIAMETER_MM', 23),
        tapEnable: rawTp.tapEnable !== undefined ? Boolean(rawTp.tapEnable) : Boolean(parseActiveDefine(configText, 'CIRQUE_PINNACLE_TAP_ENABLE')),
        secondaryTapEnable: rawTp.secondaryTapEnable !== undefined ? Boolean(rawTp.secondaryTapEnable) : Boolean(parseActiveDefine(configText, 'CIRQUE_PINNACLE_SECONDARY_TAP_ENABLE')),
        circularScrollEnable: rawTp.circularScrollEnable !== undefined ? Boolean(rawTp.circularScrollEnable) : Boolean(parseActiveDefine(configText, 'POINTING_DEVICE_GESTURES_SCROLL_ENABLE')),
        cursorGlideEnable: rawTp.cursorGlideEnable !== undefined ? Boolean(rawTp.cursorGlideEnable) : Boolean(parseActiveDefine(configText, 'POINTING_DEVICE_GESTURES_CURSOR_GLIDE_ENABLE')),
        attenuation: rawTp.attenuation || (() => {
            const m = String(parseActiveDefine(configText, 'CIRQUE_PINNACLE_ATTENUATION') || '').match(/ADC_ATTENUATE_([1-4]X)/);
            if (m) return m[1];
            return parseActiveDefine(configText, 'CIRQUE_PINNACLE_CURVED_OVERLAY') ? '2X' : '4X';
        })(),
        tappingTerm: Number(rawTp.tappingTerm) || parseNum('CIRQUE_PINNACLE_TAPPING_TERM', 200),
        leftDefaultMode: rawTp.leftDefaultMode || tpSeed.leftDefaultMode || (tpIsRightOnly ? 'disabled' : 'scroll'),
        leftLayerOverridesEnable: Boolean(rawTp.leftLayerOverridesEnable ?? tpSeed.leftLayerOverridesEnable ?? false),
        leftLayerModes: rawTp.leftLayerModes && typeof rawTp.leftLayerModes === 'object' ? { ...rawTp.leftLayerModes } : { ...(tpSeed.leftLayerModes || {}) },
        leftCpi: rawTp.leftCpi ?? tpSeed.leftCpi ?? 800,
        leftLayerCpiEnable: Boolean(rawTp.leftLayerCpiEnable ?? tpSeed.leftLayerCpiEnable ?? false),
        leftLayerCpis: rawTp.leftLayerCpis && typeof rawTp.leftLayerCpis === 'object' ? { ...rawTp.leftLayerCpis } : { ...(tpSeed.leftLayerCpis || {}) },
        rightDefaultMode: rawTp.rightDefaultMode || tpSeed.rightDefaultMode || 'cursor',
        rightLayerOverridesEnable: Boolean(rawTp.rightLayerOverridesEnable ?? tpSeed.rightLayerOverridesEnable ?? false),
        rightLayerModes: rawTp.rightLayerModes && typeof rawTp.rightLayerModes === 'object' ? { ...rawTp.rightLayerModes } : { ...(tpSeed.rightLayerModes || {}) },
        rightCpi: rawTp.rightCpi ?? tpSeed.rightCpi ?? 1000,
        rightLayerCpiEnable: Boolean(rawTp.rightLayerCpiEnable ?? tpSeed.rightLayerCpiEnable ?? false),
        rightLayerCpis: rawTp.rightLayerCpis && typeof rawTp.rightLayerCpis === 'object' ? { ...rawTp.rightLayerCpis } : { ...(tpSeed.rightLayerCpis || {}) },
        snipeCpi: rawTp.snipeCpi ?? tpSeed.snipeCpi ?? 400,
        cpiStep: rawTp.cpiStep ?? tpSeed.cpiStep ?? 200,
        scrollDivisorV: rawTp.scrollDivisorV ?? tpSeed.scrollDivisorV ?? 24,
        scrollDivisorH: rawTp.scrollDivisorH ?? tpSeed.scrollDivisorH ?? 24,
        scrollInvertV: rawTp.scrollInvertV !== undefined ? Boolean(rawTp.scrollInvertV) : (tpSeed.scrollInvertV !== undefined ? Boolean(tpSeed.scrollInvertV) : true),
        scrollInvertH: rawTp.scrollInvertH !== undefined ? Boolean(rawTp.scrollInvertH) : Boolean(tpSeed.scrollInvertH ?? false),
        scrollHorizontalEnable: rawTp.scrollHorizontalEnable !== undefined ? Boolean(rawTp.scrollHorizontalEnable) : (tpSeed.scrollHorizontalEnable !== undefined ? Boolean(tpSeed.scrollHorizontalEnable) : true),
        scrollAxisLock: rawTp.scrollAxisLock !== undefined ? Boolean(rawTp.scrollAxisLock) : Boolean(tpSeed.scrollAxisLock ?? false),
        rightScrollDivisorV: rawTp.rightScrollDivisorV ?? tpSeed.rightScrollDivisorV ?? 24,
        rightScrollDivisorH: rawTp.rightScrollDivisorH ?? tpSeed.rightScrollDivisorH ?? 24,
        rightScrollInvertV: rawTp.rightScrollInvertV !== undefined ? Boolean(rawTp.rightScrollInvertV) : (tpSeed.rightScrollInvertV !== undefined ? Boolean(tpSeed.rightScrollInvertV) : true),
        rightScrollInvertH: rawTp.rightScrollInvertH !== undefined ? Boolean(rawTp.rightScrollInvertH) : Boolean(tpSeed.rightScrollInvertH ?? false),
        rightScrollHorizontalEnable: rawTp.rightScrollHorizontalEnable !== undefined ? Boolean(rawTp.rightScrollHorizontalEnable) : (tpSeed.rightScrollHorizontalEnable !== undefined ? Boolean(tpSeed.rightScrollHorizontalEnable) : true),
        rightScrollAxisLock: rawTp.rightScrollAxisLock !== undefined ? Boolean(rawTp.rightScrollAxisLock) : Boolean(tpSeed.rightScrollAxisLock ?? false),
        leftRotation: rawTp.leftRotation !== undefined ? Number(rawTp.leftRotation) : (tpSeed.leftRotation !== undefined ? Number(tpSeed.leftRotation) : 0),
        leftInvertX: rawTp.leftInvertX !== undefined ? Boolean(rawTp.leftInvertX) : Boolean(tpSeed.leftInvertX ?? false),
        leftInvertY: rawTp.leftInvertY !== undefined ? Boolean(rawTp.leftInvertY) : Boolean(tpSeed.leftInvertY ?? false),
        rightRotation: rawTp.rightRotation !== undefined ? Number(rawTp.rightRotation) : (tpSeed.rightRotation !== undefined ? Number(tpSeed.rightRotation) : 180),
        rightInvertX: rawTp.rightInvertX !== undefined ? Boolean(rawTp.rightInvertX) : Boolean(tpSeed.rightInvertX ?? false),
        rightInvertY: rawTp.rightInvertY !== undefined ? Boolean(rawTp.rightInvertY) : Boolean(tpSeed.rightInvertY ?? false),
    };

    // Ensure display section always exists and matches detected hardware
    if (!settings.display) {
        settings.display = defaultDisplaySettings(displayType, settings.metadata?.keyboardName);
    } else {
        settings.display.type = settings.display.type || displayType;
        if (!settings.display.tft) {
            settings.display.tft = defaultDisplaySettings(displayType, settings.metadata?.keyboardName).tft;
        }
        if (!settings.display.widgets) {
            settings.display.widgets = defaultDisplaySettings(displayType, settings.metadata?.keyboardName).widgets;
        }
    }

    // Ensure CAD 3D Navigation settings always exist (hydrating from QMK defines if present)
    if (!settings.cad || typeof settings.cad !== 'object') {
        const cadProfile = Number(parseActiveDefine(configText, 'ERGOKEEB_CAD_PROFILE'));
        const cadRel = Number(parseActiveDefine(configText, 'ERGOKEEB_CAD_RELEASE_MS'));
        const cadFlags = Number(parseActiveDefine(configText, 'ERGOKEEB_CAD_FLAGS')) || 0;
        settings.cad = {
            profile: Number.isFinite(cadProfile) ? Math.max(0, Math.min(6, cadProfile)) : 0,
            releaseMs: Number.isFinite(cadRel) && cadRel >= 40 ? Math.min(1000, cadRel) : 140,
            invertOrbitY: (cadFlags & 1) !== 0,
            invertOrbitX: (cadFlags & 2) !== 0,
            invertPan: (cadFlags & 4) !== 0,
        };
    } else {
        settings.cad = {
            profile: Math.max(0, Math.min(6, Math.round(Number(settings.cad.profile) || 0))),
            releaseMs: Math.max(40, Math.min(1000, Math.round(Number(settings.cad.releaseMs) || 140))),
            invertOrbitY: Boolean(settings.cad.invertOrbitY),
            invertOrbitX: Boolean(settings.cad.invertOrbitX),
            invertPan: Boolean(settings.cad.invertPan),
        };
    }

    // Ensure layerRgb section always exists (hydrating from QMK defines if present)
    const defaultLayerRgbPalette = {
        '0': { enabled: false, h: 128, s: 255, v: 180 },
        '1': { enabled: true,  h: 128, s: 255, v: 180 },
        '2': { enabled: true,  h: 28,  s: 255, v: 180 },
        '3': { enabled: true,  h: 192, s: 255, v: 180 },
        '4': { enabled: true,  h: 85,  s: 255, v: 180 },
        '5': { enabled: true,  h: 240, s: 255, v: 180 },
        '6': { enabled: true,  h: 160, s: 255, v: 180 },
        '7': { enabled: true,  h: 0,   s: 0,   v: 180 },
    };
    if (!settings.layerRgb || typeof settings.layerRgb !== 'object') {
        const lrgbEn = parseActiveDefine(configText, 'ERGOKEEB_LAYER_RGB_ENABLE');
        const lrgbTint = parseActiveDefine(configText, 'ERGOKEEB_LAYER_RGB_TINT_ONLY');
        const lrgbGlob = parseActiveDefine(configText, 'ERGOKEEB_LAYER_RGB_USE_GLOBAL_VAL');
        const lrgbMaskRaw = parseActiveDefine(configText, 'ERGOKEEB_LAYER_RGB_ACTIVE_MASK');
        const lrgbMask = lrgbMaskRaw !== null && lrgbMaskRaw !== undefined ? Number(lrgbMaskRaw) : 0x3E;
        const parsedLayers = JSON.parse(JSON.stringify(defaultLayerRgbPalette));
        for (let i = 0; i < 8; i++) {
            if (Number.isFinite(lrgbMask)) {
                parsedLayers[String(i)].enabled = (lrgbMask & (1 << i)) !== 0;
            }
        }
        const hsvInitRaw = parseActiveDefine(configText, 'ERGOKEEB_LAYER_RGB_HSV_INIT');
        if (typeof hsvInitRaw === 'string') {
            const tuples = [...hsvInitRaw.matchAll(/\{\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*\}/g)];
            tuples.slice(0, 8).forEach((m, idx) => {
                parsedLayers[String(idx)].h = Math.max(0, Math.min(255, Number(m[1])));
                parsedLayers[String(idx)].s = Math.max(0, Math.min(255, Number(m[2])));
                parsedLayers[String(idx)].v = Math.max(0, Math.min(255, Number(m[3])));
            });
        }
        settings.layerRgb = {
            enabled: Number(lrgbEn) === 1,
            tintOnly: Number(lrgbTint) === 1,
            useGlobalBrightness: lrgbGlob === null || lrgbGlob === undefined ? true : Number(lrgbGlob) !== 0,
            layers: parsedLayers,
        };
    } else {
        settings.layerRgb.enabled = Boolean(settings.layerRgb.enabled);
        settings.layerRgb.tintOnly = Boolean(settings.layerRgb.tintOnly);
        settings.layerRgb.useGlobalBrightness = settings.layerRgb.useGlobalBrightness !== false;
        settings.layerRgb.layers = settings.layerRgb.layers && typeof settings.layerRgb.layers === 'object' ? settings.layerRgb.layers : {};
        for (let i = 0; i < 8; i++) {
            const k = String(i);
            const cur = settings.layerRgb.layers[k] || {};
            const fb = defaultLayerRgbPalette[k];
            settings.layerRgb.layers[k] = {
                enabled: cur.enabled !== undefined ? Boolean(cur.enabled) : fb.enabled,
                h: Number.isFinite(Number(cur.h)) ? Math.max(0, Math.min(255, Math.round(Number(cur.h)))) : fb.h,
                s: Number.isFinite(Number(cur.s)) ? Math.max(0, Math.min(255, Math.round(Number(cur.s)))) : fb.s,
                v: Number.isFinite(Number(cur.v)) ? Math.max(0, Math.min(255, Math.round(Number(cur.v)))) : fb.v,
            };
        }
    }

    // Hydrate TFT parameters from config.h if TFT board
    if (displayType === 'tft_lvgl') {
        const parseNum = (macro, fb) => {
            const v = parseActiveDefine(configText, macro);
            if (typeof v !== 'string') return fb;
            const n = parseInt(v, 10);
            return Number.isFinite(n) ? n : fb;
        };
        settings.display.tft = {
            width: parseNum('LCD_WIDTH', settings.display.tft.width || 172),
            height: parseNum('LCD_HEIGHT', settings.display.tft.height || 320),
            offsetX: parseNum('LCD_OFFSETX', settings.display.tft.offsetX ?? 34),
            offsetY: parseNum('LCD_OFFSETY', settings.display.tft.offsetY ?? 0),
            timeoutMs: parseNum('QUANTUM_PAINTER_DISPLAY_TIMEOUT', settings.display.tft.timeoutMs ?? 0),
            backlightLevel: parseNum('BACKLIGHT_DEFAULT_LEVEL', settings.display.tft.backlightLevel ?? 3),
            wpmMax: settings.display.tft.wpmMax || 140,
            trackballIdleMs: settings.display.tft.trackballIdleMs || 200,
        };
    }

    settings.keyboard = paths.keyboard;
    settings.keymap = paths.keymap;
    return { paths, settings };
}

function escapeRegExp(str) {
    return String(str || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function copyDirRecursiveFiltered(src, dest, skipNames = new Set()) {
    fs.mkdirSync(dest, { recursive: true });
    for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
        if (skipNames.has(entry.name)) continue;
        const srcPath = path.join(src, entry.name);
        const destPath = path.join(dest, entry.name);
        if (entry.isDirectory()) {
            copyDirRecursiveFiltered(srcPath, destPath, skipNames);
        } else {
            fs.copyFileSync(srcPath, destPath);
        }
    }
}

function copyDirRecursive(src, dest) {
    copyDirRecursiveFiltered(src, dest, new Set());
}

function generateRandomVialUid() {
    const bytes = crypto.randomBytes(8);
    const hex = Array.from(bytes).map((b) => `0x${b.toString(16).toUpperCase().padStart(2, '0')}`);
    return `{${hex.join(', ')}}`;
}

function normalizeUidKey(uidStr) {
    return String(uidStr || '').replace(/\s+/g, '').toUpperCase();
}

function collectExistingUidsAndPids(repoRoot) {
    const ergokeebDir = path.join(repoRoot, 'keyboards', 'ergokeeb');
    const usedUids = new Set();
    const usedPids = new Set();

    function walk(dir) {
        if (!fs.existsSync(dir)) return;
        for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
            const full = path.join(dir, e.name);
            if (e.isDirectory()) {
                walk(full);
            } else if (e.name === 'config.h') {
                const txt = fs.readFileSync(full, 'utf8');
                const m = txt.match(/#define\s+VIAL_KEYBOARD_UID\s+(\{[^}]+\})/);
                if (m) usedUids.add(normalizeUidKey(m[1]));
            } else if (e.name === 'keyboard.json' || e.name === 'info.json') {
                try {
                    const j = readJsonc(full);
                    if (j?.usb?.pid) usedPids.add(`${String(j.usb.vid || '0x4653').toUpperCase()}:${String(j.usb.pid).toUpperCase()}`);
                } catch {
                    // ignore malformed json
                }
            }
        }
    }
    walk(ergokeebDir);
    return { usedUids, usedPids };
}

function generateUniqueVialUid(usedUids) {
    for (let guard = 0; guard < 100; guard++) {
        const uid = generateRandomVialUid();
        const key = normalizeUidKey(uid);
        if (!usedUids.has(key)) {
            usedUids.add(key);
            return uid;
        }
    }
    return generateRandomVialUid();
}

function pickNextUniquePid(usedPids, vid = '0x4653') {
    const vKey = String(vid || '0x4653').toUpperCase();
    for (let num = 0x0004; num <= 0x0FFF; num++) {
        const pid = `0x${num.toString(16).toUpperCase().padStart(4, '0')}`;
        const key = `${vKey}:${pid.toUpperCase()}`;
        if (!usedPids.has(key)) {
            usedPids.add(key);
            return pid;
        }
    }
    return '0x00FF';
}

/**
 * Audit every keyboard and keymap under keyboards/ergokeeb/ and auto-assign
 * guaranteed-unique USB PIDs (per VID) and 8-byte VIAL_KEYBOARD_UIDs.
 */
function autoAssignUniqueIds(repoRoot) {
    const ergokeebDir = path.join(repoRoot, 'keyboards', 'ergokeeb');
    const boards = discoverAllKeyboards(repoRoot);
    const seenPids = new Set();
    const updatedBoards = [];

    // 1. Ensure every discovered keyboard has a unique (VID, PID) pair
    for (const b of boards) {
        const paths = resolveKeyboardPaths(repoRoot, b.keyboard, b.defaultKeymap);
        const vid = String(paths.mergedJson?.usb?.vid || '0x4653').toUpperCase();
        const rawPid = String(paths.mergedJson?.usb?.pid || '0x0004').toUpperCase();
        const pairKey = `${vid}:${rawPid}`;

        let finalPid = rawPid;
        let changed = false;
        if (seenPids.has(pairKey)) {
            finalPid = pickNextUniquePid(seenPids, vid);
            changed = true;
            // Update leaf keyboard.json / info.json (preserves comments if only replacing "pid" value)
            const targetJsonPath = paths.editableKeyboardJsonPath;
            if (targetJsonPath && fs.existsSync(targetJsonPath)) {
                let rawText = fs.readFileSync(targetJsonPath, 'utf8');
                if (/"pid"\s*:\s*"0x[0-9a-fA-F]{4}"/.test(rawText)) {
                    rawText = rawText.replace(/"pid"\s*:\s*"0x[0-9a-fA-F]{4}"/, `"pid": "${finalPid}"`);
                    fs.writeFileSync(targetJsonPath, rawText, 'utf8');
                } else {
                    try {
                        const obj = readJsonc(targetJsonPath) || {};
                        obj.usb = { ...(obj.usb || { vid }), pid: finalPid };
                        fs.writeFileSync(targetJsonPath, JSON.stringify(obj, null, 4) + '\n', 'utf8');
                    } catch {
                        // ignore
                    }
                }
            }
            if (fs.existsSync(paths.settingsPath)) {
                try {
                    const sObj = JSON.parse(fs.readFileSync(paths.settingsPath, 'utf8'));
                    if (sObj.metadata) {
                        sObj.metadata.pid = finalPid;
                        fs.writeFileSync(paths.settingsPath, JSON.stringify(sObj, null, 2) + '\n', 'utf8');
                    }
                } catch {
                    // ignore
                }
            }
            // Update local board keymap vial.json productId if local
            const localKmDir = path.join(paths.leafDir, 'keymaps');
            if (fs.existsSync(localKmDir)) {
                for (const kmE of fs.readdirSync(localKmDir, { withFileTypes: true })) {
                    if (!kmE.isDirectory()) continue;
                    const vjPath = path.join(localKmDir, kmE.name, 'vial.json');
                    if (fs.existsSync(vjPath)) {
                        let vjText = fs.readFileSync(vjPath, 'utf8');
                        if (/"productId"\s*:\s*"0x[0-9a-fA-F]{4}"/.test(vjText)) {
                            vjText = vjText.replace(/"productId"\s*:\s*"0x[0-9a-fA-F]{4}"/, `"productId": "${finalPid}"`);
                            fs.writeFileSync(vjPath, vjText, 'utf8');
                        }
                    }
                }
            }
        } else {
            seenPids.add(pairKey);
        }
        updatedBoards.push({ keyboard: b.keyboard, vid, oldPid: rawPid, pid: finalPid, changed });
    }

    // 2. Ensure every keymap config.h under keyboards/ergokeeb/ has a unique 8-byte VIAL_KEYBOARD_UID
    const kmConfigs = [];
    function findKmConfigs(dir) {
        if (!fs.existsSync(dir)) return;
        for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
            const full = path.join(dir, e.name);
            if (e.isDirectory()) {
                findKmConfigs(full);
            } else if (e.name === 'config.h' && full.includes(`${path.sep}keymaps${path.sep}`)) {
                kmConfigs.push(full);
            }
        }
    }
    findKmConfigs(ergokeebDir);
    // Keep rev4_1_trackball_dual/keymaps/default first so its existing UID stays unchanged
    kmConfigs.sort((a, b) => {
        const aDual = a.includes('rev4_1_trackball_dual') ? 0 : 1;
        const bDual = b.includes('rev4_1_trackball_dual') ? 0 : 1;
        return aDual - bDual || a.localeCompare(b);
    });

    const seenUids = new Set();
    const updatedKeymaps = [];
    for (const cfgPath of kmConfigs) {
        let text = fs.readFileSync(cfgPath, 'utf8');
        const m = text.match(/#define\s+VIAL_KEYBOARD_UID\s+(\{[^}]+\})/);
        const oldUid = m ? m[1] : null;
        let newUid = oldUid;
        let changed = false;

        if (!oldUid || seenUids.has(normalizeUidKey(oldUid))) {
            newUid = generateUniqueVialUid(seenUids);
            changed = true;
            if (oldUid) {
                text = text.replace(/#define\s+VIAL_KEYBOARD_UID\s+\{[^}]+\}/, `#define VIAL_KEYBOARD_UID ${newUid}`);
            } else {
                text += `\n#define VIAL_KEYBOARD_UID ${newUid}\n`;
            }
            fs.writeFileSync(cfgPath, text, 'utf8');
        } else {
            seenUids.add(normalizeUidKey(oldUid));
        }

        updatedKeymaps.push({
            file: path.relative(repoRoot, cfgPath).replace(/\\/g, '/'),
            oldUid,
            vialUid: newUid,
            changed,
        });
    }

    return {
        updatedBoards,
        updatedKeymaps,
        boardsChanged: updatedBoards.filter((b) => b.changed).length,
        keymapsChanged: updatedKeymaps.filter((k) => k.changed).length,
    };
}

/**
 * Clone an existing keyboard under keyboards/ergokeeb/ into a new standalone keyboard folder.
 */
function cloneKeyboard(repoRoot, options) {
    const { usedUids, usedPids } = collectExistingUidsAndPids(repoRoot);
    const sourceKeyboard = String(options.sourceKeyboard || DEFAULT_KEYBOARD).trim();
    const rawSlug = String(options.newSlug || '').trim().toLowerCase();
    const keyboardName = String(options.keyboardName || rawSlug).trim();
    const manufacturer = String(options.manufacturer || 'ergokeeb').trim();
    const vid = /^0x[0-9a-fA-F]{4}$/.test(String(options.vid || '').trim()) ? String(options.vid).trim() : '0x4653';
    const requestedPid = /^0x[0-9a-fA-F]{4}$/.test(String(options.pid || '').trim()) ? String(options.pid).trim() : null;
    const pid = requestedPid && !usedPids.has(`${vid.toUpperCase()}:${requestedPid.toUpperCase()}`)
        ? `0x${requestedPid.slice(2).toUpperCase()}`
        : pickNextUniquePid(usedPids, vid);
    const newUid = options.generateNewUid !== false;

    if (!/^[a-z0-9][a-z0-9_-]{1,40}$/.test(rawSlug)) {
        throw new Error('New keyboard folder slug must be 2–41 lowercase letters, digits, "_" or "-".');
    }
    if (['keymaps', 'lib'].includes(rawSlug)) {
        throw new Error(`Reserved folder name: ${rawSlug}`);
    }

    const destDir = path.join(repoRoot, 'keyboards', 'ergokeeb', rawSlug);
    if (fs.existsSync(destDir)) {
        throw new Error(`Keyboard folder already exists: keyboards/ergokeeb/${rawSlug}`);
    }

    const srcPaths = resolveKeyboardPaths(repoRoot, sourceKeyboard, options.sourceKeymap || DEFAULT_KEYMAP);
    const { settings: srcSettings } = loadOrSynthesizeSettings(repoRoot, sourceKeyboard, srcPaths.keymap);

    fs.mkdirSync(destDir, { recursive: true });

    const cloneSkip = new Set(['keymaps', 'QUICK_SETUP_GUIDE.md', 'QUICK_SETUP_GUIDE.html']);

    // If cloning a subvariant (e.g. ergokeeb/ekgo/standard), copy parent files first, then overlay merged keyboard.json
    const srcParts = sourceKeyboard.split('/');
    if (srcParts.length > 2) {
        const parentDir = path.join(repoRoot, 'keyboards', srcParts[0], srcParts[1]);
        for (const entry of fs.readdirSync(parentDir, { withFileTypes: true })) {
            if (cloneSkip.has(entry.name)) continue;
            if (entry.isDirectory()) {
                if (entry.name === 'tests') {
                    copyDirRecursiveFiltered(path.join(parentDir, entry.name), path.join(destDir, entry.name));
                }
            } else if (entry.name !== 'info.json' && entry.name !== 'keyboard.json') {
                fs.copyFileSync(path.join(parentDir, entry.name), path.join(destDir, entry.name));
            }
        }
        // Write flattened merged keyboard.json
        const merged = deepMerge({}, srcPaths.mergedJson);
        merged.keyboard_name = keyboardName;
        merged.manufacturer = manufacturer;
        merged.usb = { ...(merged.usb || {}), vid, pid };
        fs.writeFileSync(path.join(destDir, 'keyboard.json'), JSON.stringify(merged, null, 4) + '\n', 'utf8');
    } else {
        copyDirRecursiveFiltered(srcPaths.leafDir, destDir, cloneSkip);
        const kbJsonPath = path.join(destDir, 'keyboard.json');
        const merged = deepMerge({}, srcPaths.mergedJson);
        merged.keyboard_name = keyboardName;
        merged.manufacturer = manufacturer;
        merged.usb = { ...(merged.usb || {}), vid, pid };
        fs.writeFileSync(kbJsonPath, JSON.stringify(merged, null, 4) + '\n', 'utf8');
    }

    // Rename source <oldLeaf>.c / <oldLeaf>.h -> <rawSlug>.c / <rawSlug>.h so QMK links keyboard-level hooks
    const oldLeafName = srcParts.length > 2 ? srcParts[1] : srcParts[srcParts.length - 1];
    if (oldLeafName && oldLeafName !== rawSlug) {
        const oldC = path.join(destDir, `${oldLeafName}.c`);
        const newC = path.join(destDir, `${rawSlug}.c`);
        const oldH = path.join(destDir, `${oldLeafName}.h`);
        const newH = path.join(destDir, `${rawSlug}.h`);
        if (fs.existsSync(oldC) && !fs.existsSync(newC)) fs.renameSync(oldC, newC);
        if (fs.existsSync(oldH) && !fs.existsSync(newH)) fs.renameSync(oldH, newH);
        const incRe = new RegExp(`#include\\s+"${escapeRegExp(oldLeafName)}\\.h"`, 'g');
        for (const entry of fs.readdirSync(destDir, { withFileTypes: true })) {
            if (!entry.isFile() || !/\.(c|h)$/i.test(entry.name)) continue;
            const fp = path.join(destDir, entry.name);
            const txt = fs.readFileSync(fp, 'utf8');
            if (incRe.test(txt)) {
                fs.writeFileSync(fp, txt.replace(incRe, `#include "${rawSlug}.h"`), 'utf8');
            }
        }
    }

    // ALWAYS copy the selected keymap (whether local or shared under ergokeeb/keymaps/) as local keymaps/default
    const destDefaultKm = path.join(destDir, 'keymaps', 'default');
    if (fs.existsSync(srcPaths.keymapDir)) {
        copyDirRecursiveFiltered(srcPaths.keymapDir, destDefaultKm);
    } else {
        fs.mkdirSync(destDefaultKm, { recursive: true });
    }

    // Rewrite any hardcoded keyboards/ergokeeb/<oldLeafName>/ paths in rules.mk files
    if (oldLeafName && oldLeafName !== rawSlug) {
        const oldRulesPrefix = `keyboards/ergokeeb/${oldLeafName}/`;
        const newRulesPrefix = `keyboards/ergokeeb/${rawSlug}/`;
        for (const mkPath of [path.join(destDir, 'rules.mk'), path.join(destDefaultKm, 'rules.mk')]) {
            if (!fs.existsSync(mkPath)) continue;
            const txt = fs.readFileSync(mkPath, 'utf8');
            if (txt.includes(oldRulesPrefix)) {
                fs.writeFileSync(mkPath, txt.split(oldRulesPrefix).join(newRulesPrefix), 'utf8');
            }
        }
    }

    // Update vial.json name, VID, PID and generate fresh VIAL_KEYBOARD_UID in local keymaps/default
    let generatedUidStr = null;
    const vjPath = path.join(destDefaultKm, 'vial.json');
    if (fs.existsSync(vjPath)) {
        try {
            const vj = readJsonc(vjPath);
            vj.name = keyboardName;
            vj.vendorId = vid;
            vj.productId = pid;
            fs.writeFileSync(vjPath, JSON.stringify(vj, null, 4) + '\n', 'utf8');
        } catch {
            // keep original if unreadable
        }
    }
    const kmCfgPath = path.join(destDefaultKm, 'config.h');
    if (newUid) {
        generatedUidStr = generateUniqueVialUid(usedUids);
        let cfg = fs.existsSync(kmCfgPath) ? fs.readFileSync(kmCfgPath, 'utf8') : '#pragma once\n';
        if (/#define\s+VIAL_KEYBOARD_UID\s+\{[^}]+\}/.test(cfg)) {
            cfg = cfg.replace(
                /#define\s+VIAL_KEYBOARD_UID\s+\{[^}]+\}/,
                `#define VIAL_KEYBOARD_UID ${generatedUidStr}`
            );
        } else {
            cfg = cfg.replace(/\s*$/, '\n') + `\n#define VIAL_KEYBOARD_UID ${generatedUidStr}\n`;
        }
        fs.writeFileSync(kmCfgPath, cfg, 'utf8');
    }

    // Write fresh ergokeeb_settings.json for the cloned keyboard
    const newKeyboard = `ergokeeb/${rawSlug}`;
    const clonedSettings = deepMerge({}, srcSettings);
    clonedSettings.keyboard = newKeyboard;
    clonedSettings.keymap = 'default';
    clonedSettings.metadata = {
        ...clonedSettings.metadata,
        keyboardName,
        manufacturer,
        vid,
        pid,
    };
    fs.writeFileSync(
        path.join(destDir, 'ergokeeb_settings.json'),
        JSON.stringify(clonedSettings, null, 2) + '\n',
        'utf8'
    );

    return {
        keyboard: newKeyboard,
        keymap: 'default',
        copiedFromKeymap: srcPaths.keymap,
        slug: rawSlug,
        keyboardName,
        vid,
        pid,
        vialUid: generatedUidStr,
        destDir,
    };
}

/**
 * Rename an existing keyboard folder under keyboards/ergokeeb/, auto-updating
 * board-named C/H files, internal references, settings, published releases, manuals, and root UF2s.
 */
function renameKeyboard(repoRoot, options = {}) {
    const sourceKeyboard = String(options.sourceKeyboard || '').trim();
    const newSlug = String(options.newSlug || '').trim().toLowerCase();
    const newDisplayName = String(options.displayName || '').trim();
    const updatePublished = options.updatePublished !== false;
    const updateArtifacts = options.updateArtifacts !== false;

    if (!/^ergokeeb\/[a-zA-Z0-9_/-]+$/.test(sourceKeyboard) || sourceKeyboard.includes('..')) {
        throw new Error(`Invalid source keyboard identifier: "${sourceKeyboard}"`);
    }
    if (!/^[a-z0-9][a-z0-9_-]{1,40}$/.test(newSlug)) {
        throw new Error('New keyboard folder slug must be 2–41 lowercase letters, digits, "_" or "-".');
    }
    if (['keymaps', 'lib'].includes(newSlug)) {
        throw new Error(`Reserved folder name: ${newSlug}`);
    }

    const parts = sourceKeyboard.split('/');
    const oldTopSlug = parts[1];
    const variantRest = parts.slice(2);
    if (!oldTopSlug || ['keymaps', 'lib'].includes(oldTopSlug)) {
        throw new Error(`Cannot rename protected folder: ${oldTopSlug || sourceKeyboard}`);
    }
    if (newSlug === oldTopSlug) {
        throw new Error('New folder slug is the same as the current folder name.');
    }

    const ergokeebDir = path.resolve(repoRoot, 'keyboards', 'ergokeeb');
    const oldTopDir = path.resolve(ergokeebDir, oldTopSlug);
    const newTopDir = path.resolve(ergokeebDir, newSlug);

    if (!oldTopDir.startsWith(ergokeebDir + path.sep) || !newTopDir.startsWith(ergokeebDir + path.sep)) {
        throw new Error('Invalid path boundary for rename operation.');
    }
    if (!fs.existsSync(oldTopDir)) {
        throw new Error(`Keyboard folder not found: keyboards/ergokeeb/${oldTopSlug}`);
    }
    if (fs.existsSync(newTopDir)) {
        throw new Error(`Target keyboard folder already exists: keyboards/ergokeeb/${newSlug}`);
    }

    fs.renameSync(oldTopDir, newTopDir);

    const renamedFiles = [];
    // Rename top-level <oldTopSlug>.c / <oldTopSlug>.h
    for (const ext of ['.c', '.h']) {
        const oldFile = path.join(newTopDir, `${oldTopSlug}${ext}`);
        const newFile = path.join(newTopDir, `${newSlug}${ext}`);
        if (fs.existsSync(oldFile) && !fs.existsSync(newFile)) {
            fs.renameSync(oldFile, newFile);
            renamedFiles.push(`${oldTopSlug}${ext} -> ${newSlug}${ext}`);
        }
    }

    // Walk text files inside newTopDir and update internal references
    const incRe = new RegExp(`#include\\s+"${escapeRegExp(oldTopSlug)}\\.h"`, 'g');
    const kbPathRe = new RegExp(`keyboards/ergokeeb/${escapeRegExp(oldTopSlug)}/`, 'g');
    const kbRefRe = new RegExp(`ergokeeb/${escapeRegExp(oldTopSlug)}(?=[/:\\s"'` + '`' + `<)]|$)`, 'g');
    const filePrefixRe = new RegExp(`ergokeeb_${escapeRegExp(oldTopSlug)}_`, 'g');

    function walkAndUpdate(dir) {
        for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
            const full = path.join(dir, entry.name);
            if (entry.isDirectory()) {
                walkAndUpdate(full);
                continue;
            }
            if (!/\.(c|h|mk|json|md|html)$/i.test(entry.name)) continue;
            let text = fs.readFileSync(full, 'utf8');
            const orig = text;
            text = text
                .replace(incRe, `#include "${newSlug}.h"`)
                .replace(kbPathRe, `keyboards/ergokeeb/${newSlug}/`)
                .replace(kbRefRe, `ergokeeb/${newSlug}`)
                .replace(filePrefixRe, `ergokeeb_${newSlug}_`);

            if (entry.name === 'ergokeeb_settings.json') {
                try {
                    const obj = JSON.parse(text);
                    if (typeof obj.keyboard === 'string') {
                        obj.keyboard = obj.keyboard.replace(/^ergokeeb\/[^/]+/, `ergokeeb/${newSlug}`);
                    }
                    if (newDisplayName && obj.metadata) {
                        obj.metadata.keyboardName = newDisplayName;
                    }
                    text = JSON.stringify(obj, null, 2) + '\n';
                } catch {
                    // keep text replacement
                }
            }

            if (text !== orig) {
                fs.writeFileSync(full, text, 'utf8');
            }
        }
    }
    walkAndUpdate(newTopDir);

    const newKeyboard = ['ergokeeb', newSlug, ...variantRest].join('/');

    // Update display name in keyboard.json/info.json and local keymaps/*/vial.json if requested
    if (newDisplayName) {
        try {
            const paths = resolveKeyboardPaths(repoRoot, newKeyboard);
            const kbJsonPath = paths.editableKeyboardJsonPath;
            if (kbJsonPath && fs.existsSync(kbJsonPath)) {
                let raw = fs.readFileSync(kbJsonPath, 'utf8');
                if (/"keyboard_name"\s*:\s*"[^"]*"/.test(raw)) {
                    raw = raw.replace(/"keyboard_name"\s*:\s*"[^"]*"/, `"keyboard_name": ${JSON.stringify(newDisplayName)}`);
                    fs.writeFileSync(kbJsonPath, raw, 'utf8');
                } else {
                    const obj = readJsonc(kbJsonPath) || {};
                    obj.keyboard_name = newDisplayName;
                    fs.writeFileSync(kbJsonPath, JSON.stringify(obj, null, 4) + '\n', 'utf8');
                }
            }
        } catch {
            // Non-fatal
        }

        const kmDirs = [];
        const walkVial = (dir) => {
            for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
                const full = path.join(dir, e.name);
                if (e.isDirectory()) walkVial(full);
                else if (e.name === 'vial.json') kmDirs.push(full);
            }
        };
        walkVial(newTopDir);
        for (const vjPath of kmDirs) {
            try {
                let raw = fs.readFileSync(vjPath, 'utf8');
                if (/"name"\s*:\s*"[^"]*"/.test(raw)) {
                    raw = raw.replace(/"name"\s*:\s*"[^"]*"/, `"name": ${JSON.stringify(newDisplayName)}`);
                    fs.writeFileSync(vjPath, raw, 'utf8');
                }
            } catch {
                // Non-fatal
            }
        }
    }

    let publishedUpdated = { updatedCount: 0, renamedFiles: [] };
    if (updatePublished) {
        const { renamePublishedReleases } = require('./firmware-publisher');
        publishedUpdated = renamePublishedReleases(repoRoot, oldTopSlug, newSlug, newDisplayName);
    }

    const renamedArtifacts = [];
    if (updateArtifacts) {
        const oldArtPrefix = `ergokeeb_${oldTopSlug}_`;
        const newArtPrefix = `ergokeeb_${newSlug}_`;
        for (const entry of fs.readdirSync(repoRoot, { withFileTypes: true })) {
            if (!entry.isFile() || !entry.name.toLowerCase().endsWith('.uf2')) continue;
            if (!entry.name.startsWith(oldArtPrefix)) continue;
            const nextName = newArtPrefix + entry.name.slice(oldArtPrefix.length);
            const src = path.join(repoRoot, entry.name);
            const dst = path.join(repoRoot, nextName);
            if (!fs.existsSync(dst)) {
                fs.renameSync(src, dst);
                renamedArtifacts.push(`${entry.name} -> ${nextName}`);
            }
        }
    }

    return {
        oldKeyboard: sourceKeyboard,
        newKeyboard,
        oldSlug: oldTopSlug,
        newSlug,
        displayName: newDisplayName || null,
        renamedFiles,
        publishedUpdated,
        renamedArtifacts,
    };
}

/**
 * Safely delete a keyboard folder under keyboards/ergokeeb/, optionally removing
 * its published releases/manuals and root compiled .uf2 artifacts.
 */
function deleteKeyboard(repoRoot, options = {}) {
    const keyboard = String(options.keyboard || '').trim();
    const removePublished = options.removePublished !== false;
    const removeArtifacts = options.removeArtifacts !== false;

    if (!/^ergokeeb\/[a-zA-Z0-9_/-]+$/.test(keyboard) || keyboard.includes('..')) {
        throw new Error(`Invalid keyboard identifier: "${keyboard}"`);
    }

    const parts = keyboard.split('/');
    const topSlug = parts[1];
    if (!topSlug || ['keymaps', 'lib'].includes(topSlug)) {
        throw new Error(`Refusing to delete protected folder: ${topSlug || keyboard}`);
    }

    const allBoards = discoverAllKeyboards(repoRoot);
    if (allBoards.length <= 1 && allBoards.some((b) => b.keyboard === keyboard)) {
        throw new Error('Cannot delete the last remaining keyboard under keyboards/ergokeeb/.');
    }

    const ergokeebDir = path.resolve(repoRoot, 'keyboards', 'ergokeeb');
    const topDir = path.resolve(ergokeebDir, topSlug);
    let targetDir = topDir;
    let removePrefix = `ergokeeb/${topSlug}`;

    if (parts.length >= 3) {
        const variantSubdirs = fs.existsSync(topDir)
            ? fs.readdirSync(topDir, { withFileTypes: true })
                .filter((d) => d.isDirectory() && !['keymaps', 'tests', 'lib'].includes(d.name))
                .filter((d) => fs.existsSync(path.join(topDir, d.name, 'keyboard.json')) || fs.existsSync(path.join(topDir, d.name, 'info.json')))
            : [];
        if (variantSubdirs.length > 1) {
            targetDir = path.resolve(repoRoot, 'keyboards', ...parts);
            removePrefix = keyboard;
        }
    }

    if (!targetDir.startsWith(ergokeebDir + path.sep) || targetDir === ergokeebDir) {
        throw new Error('Safety block: Target directory is outside keyboards/ergokeeb/.');
    }
    const baseName = path.basename(targetDir);
    if (['lib', 'keymaps'].includes(baseName) && path.dirname(targetDir) === ergokeebDir) {
        throw new Error(`Safety block: Refusing to delete ${baseName}.`);
    }
    if (!fs.existsSync(targetDir)) {
        throw new Error(`Keyboard directory not found: ${path.relative(repoRoot, targetDir).replace(/\\/g, '/')}`);
    }

    fs.rmSync(targetDir, { recursive: true, force: true });

    let removedReleases = { removedIds: [] };
    if (removePublished) {
        const { removePublishedReleasesByKeyboard } = require('./firmware-publisher');
        removedReleases = removePublishedReleasesByKeyboard(repoRoot, removePrefix);
    }

    const removedArtifacts = [];
    if (removeArtifacts) {
        const artPrefix = `${removePrefix.replace(/\//g, '_')}_`;
        for (const entry of fs.readdirSync(repoRoot, { withFileTypes: true })) {
            if (!entry.isFile() || !entry.name.toLowerCase().endsWith('.uf2')) continue;
            if (!entry.name.startsWith(artPrefix)) continue;
            try {
                fs.unlinkSync(path.join(repoRoot, entry.name));
                removedArtifacts.push(entry.name);
            } catch {
                // Ignore unlink errors
            }
        }
    }

    return {
        deletedKeyboard: keyboard,
        deletedDir: path.relative(repoRoot, targetDir).replace(/\\/g, '/'),
        removedReleases,
        removedArtifacts,
    };
}

module.exports = {
    DEFAULT_KEYBOARD,
    DEFAULT_KEYMAP,
    stripJsonComments,
    readJsonc,
    deepMerge,
    resolveKeyboardPaths,
    readAllConfigText,
    readAllRulesText,
    parseActiveDefine,
    parseRuleYesNo,
    detectDisplayType,
    discoverAllKeyboards,
    defaultDisplaySettings,
    loadOrSynthesizeSettings,
    autoAssignUniqueIds,
    cloneKeyboard,
    renameKeyboard,
    deleteKeyboard,
};
