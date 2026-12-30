// ErgoKeeb Firmware Studio - AI Quick Setup Guide Generator
// Zero-dependency Node.js module supporting:
//   - auto   (configured Gemini or OpenAI-compatible/Ollama LLM, with Smart Local fallback)
//   - gemini (Google Gemini REST API)
//   - openai (OpenAI, OpenRouter, Groq, DeepSeek, or local Ollama /chat/completions)
//   - local  (offline deterministic spec-to-guide builder in en, zh-TW, zh-CN, ja)

const fs = require('fs');
const path = require('path');
const { resolveKeyboardPaths, loadOrSynthesizeSettings, readJsonc } = require('./keyboard-manager');
const { readKeyboardLayoutAndKeymap } = require('./layout-manager');
const { readDisplayConfig } = require('./display-manager');
const { detectPointingMode } = require('./config-generator');

const AI_CONFIG_PATH = path.join(__dirname, 'ai-config.json');
const LOGO_PATH = path.join(__dirname, 'public', 'logo.png');

const DEFAULT_AI_CONFIG = {
    provider: 'auto', // auto | gemini | openai | local
    model: '',
    baseUrl: '',
    apiKey: '',
    defaultLanguage: 'en',
    defaultStyle: 'customer_card',
    defaultInterconnect: 'usbc', // usbc | trrs | none
    configuratorUrl: 'https://config.ergokeeb.com/',
    storeUrl: '',
    supportEmail: '',
};

const DEFAULT_GEMINI_MODEL = 'gemini-2.5-flash';
const DEFAULT_OPENAI_MODEL = 'gpt-4o-mini';
const DEFAULT_OPENAI_BASE = 'https://api.openai.com/v1';

const MODE_LABELS = {
    cursor: { en: 'Cursor Only', 'zh-TW': '僅游標', 'zh-CN': '仅光标', ja: 'カーソルのみ' },
    scroll: { en: 'Scroll Only', 'zh-TW': '僅捲動', 'zh-CN': '仅滚动', ja: 'スクロールのみ' },
    both: { en: 'Cursor + Scroll', 'zh-TW': '游標 + 捲動', 'zh-CN': '光标 + 滚动', ja: 'カーソル + スクロール' },
    disabled: { en: 'Disabled', 'zh-TW': '停用', 'zh-CN': '停用', ja: '無効' },
};

function getLogoDataUri() {
    try {
        if (fs.existsSync(LOGO_PATH)) {
            return `data:image/png;base64,${fs.readFileSync(LOGO_PATH).toString('base64')}`;
        }
    } catch {
        // ignore logo read error
    }
    return '';
}

function loadAiConfig() {
    try {
        if (fs.existsSync(AI_CONFIG_PATH)) {
            const parsed = JSON.parse(fs.readFileSync(AI_CONFIG_PATH, 'utf8'));
            return { ...DEFAULT_AI_CONFIG, ...parsed };
        }
    } catch {
        // fallback to defaults
    }
    return { ...DEFAULT_AI_CONFIG };
}

function saveAiConfig(patch = {}) {
    const current = loadAiConfig();
    const provider = ['auto', 'gemini', 'openai', 'local'].includes(patch.provider)
        ? patch.provider
        : current.provider;
    const next = {
        ...current,
        provider,
        model: patch.model !== undefined ? String(patch.model).trim() : current.model,
        baseUrl: patch.baseUrl !== undefined ? String(patch.baseUrl).trim().replace(/\/+$/, '') : current.baseUrl,
        defaultLanguage: ['en', 'zh-TW', 'zh-CN', 'ja'].includes(patch.defaultLanguage)
            ? patch.defaultLanguage
            : current.defaultLanguage,
        defaultStyle: ['customer_card', 'detailed_manual', 'listing_overview'].includes(patch.defaultStyle)
            ? patch.defaultStyle
            : current.defaultStyle,
        defaultInterconnect: ['usbc', 'trrs', 'none'].includes(patch.defaultInterconnect)
            ? patch.defaultInterconnect
            : (current.defaultInterconnect || 'usbc'),
        configuratorUrl: patch.configuratorUrl !== undefined ? String(patch.configuratorUrl).trim() : current.configuratorUrl,
        storeUrl: patch.storeUrl !== undefined ? String(patch.storeUrl).trim() : current.storeUrl,
        supportEmail: patch.supportEmail !== undefined ? String(patch.supportEmail).trim() : current.supportEmail,
    };
    if (patch.clearApiKey === true) {
        next.apiKey = '';
    } else if (typeof patch.apiKey === 'string' && patch.apiKey.trim()) {
        next.apiKey = patch.apiKey.trim();
    }
    fs.writeFileSync(AI_CONFIG_PATH, JSON.stringify(next, null, 2) + '\n', 'utf8');
    return getPublicAiConfig();
}

function getPublicAiConfig() {
    const cfg = loadAiConfig();
    const rawKey = cfg.apiKey || '';
    return {
        provider: cfg.provider,
        model: cfg.model,
        baseUrl: cfg.baseUrl,
        hasApiKey: rawKey.length > 0,
        apiKeyHint: rawKey.length >= 4 ? `••••${rawKey.slice(-4)}` : rawKey ? '••••' : '',
        envGeminiAvailable: Boolean(process.env.GEMINI_API_KEY),
        envOpenAiAvailable: Boolean(process.env.OPENAI_API_KEY),
        defaultLanguage: cfg.defaultLanguage,
        defaultStyle: cfg.defaultStyle,
        defaultInterconnect: ['usbc', 'trrs', 'none'].includes(cfg.defaultInterconnect) ? cfg.defaultInterconnect : 'usbc',
        configuratorUrl: cfg.configuratorUrl,
        storeUrl: cfg.storeUrl,
        supportEmail: cfg.supportEmail,
    };
}

function friendlyKeycode(rawCode, aliases = {}) {
    if (!rawCode) return '—';
    let code = String(rawCode).trim();
    if (aliases[code]) {
        const expanded = aliases[code].trim();
        code = `${code} (${expanded})`;
    }
    const clean = String(rawCode).trim();
    const target = aliases[clean] || clean;
    if (/^(KC_NO|XXXXXXX)$/.test(target)) return '·';
    if (/^(KC_TRNS|_______)$/.test(target)) return '▽';
    if (target === 'QK_BOOT') return 'BOOT';
    if (target === 'KC_SPC' || target === 'KC_SPACE') return 'SPC';
    if (target === 'KC_ENT' || target === 'KC_ENTER') return 'ENT';
    if (target === 'KC_BSPC') return 'BSPC';
    if (target === 'KC_ESC') return 'ESC';
    if (target === 'KC_TAB') return 'TAB';
    if (target === 'KC_DEL') return 'DEL';
    if (target === 'KC_SLSH') return '/';
    if (target === 'KC_COMM') return ',';
    if (target === 'KC_DOT') return '.';
    if (target === 'KC_SCLN') return ';';
    if (/^KC_([A-Z0-9])$/.test(target)) return target.slice(3);
    if (/^KC_F(\d+)$/.test(target)) return target.slice(3);
    const lt = target.match(/^LT\(\s*([^,]+)\s*,\s*([^)]+)\s*\)$/);
    if (lt) return `${friendlyKeycode(lt[2])}/${lt[1].replace(/^_/, '')}`;
    const mt = target.match(/^([LR](?:GUI|ALT|CTL|SFT))_T\(\s*([^)]+)\s*\)$/);
    if (mt) {
        const mod = mt[1].slice(1);
        return `${friendlyKeycode(mt[2])}/${mod}`;
    }
    if (target.startsWith('KC_MS_BTN')) return `MBTN${target.slice(9)}`;
    if (target === 'KC_MS_WH_UP') return 'WhUp';
    if (target === 'KC_MS_WH_DOWN') return 'WhDn';
    if (target === 'KC_MS_UP') return 'Ms↑';
    if (target === 'KC_MS_DOWN') return 'Ms↓';
    if (target === 'KC_MS_LEFT') return 'Ms←';
    if (target === 'KC_MS_RIGHT') return 'Ms→';
    if (target === 'KC_PGUP') return 'PgUp';
    if (target === 'KC_PGDN') return 'PgDn';
    if (target === 'KC_VOLU') return 'Vol+';
    if (target === 'KC_VOLD') return 'Vol-';
    if (target === 'KC_MUTE') return 'Mute';
    if (target === 'KC_MPLY') return 'Play';
    if (target === 'KC_MNXT') return 'Next';
    if (target === 'KC_MPRV') return 'Prev';
    if (target.startsWith('KC_')) return target.slice(3);
    return target.length > 14 ? target.slice(0, 12) + '…' : target;
}

function modeLabel(mode, lang = 'en') {
    const m = MODE_LABELS[mode] || MODE_LABELS.cursor;
    return m[lang] || m.en;
}

function resolveKeyLabelByMatrix(layoutData, row, col) {
    if (!layoutData?.physicalKeys?.length || !layoutData?.layers?.length) return null;
    const keys = layoutData.physicalKeys;
    const idx = keys.findIndex(
        (k) => Array.isArray(k.matrix) && Number(k.matrix[0]) === Number(row) && Number(k.matrix[1]) === Number(col)
    );
    if (idx < 0) return null;
    const layer0 = layoutData.layers[0];
    const raw = layer0?.keys?.[idx];
    if (!raw) return null;
    return friendlyKeycode(raw, layoutData.aliases || {});
}

function buildUsbSideSummary(mode, pin) {
    switch (mode) {
        case 'ee_hands':
            return 'Either Left or Right half (EE_HANDS — plug USB-C into whichever side you prefer)';
        case 'master_left':
            return 'Left half only (MASTER_LEFT — plug USB-C into the Left half)';
        case 'master_right':
            return 'Right half only (MASTER_RIGHT — plug USB-C into the Right half)';
        case 'pin':
            return `Either Left or Right half (hardware handedness pin ${pin || 'GP21'})`;
        default:
            return 'Standard USB-C connection';
    }
}

function extractKeyboardGuideSpec(repoRoot, keyboard, keymap) {
    const { paths, settings } = loadOrSynthesizeSettings(repoRoot, keyboard, keymap);
    const mergedJson = paths.mergedJson || readJsonc(paths.editableKeyboardJsonPath) || {};
    const configText = fs.existsSync(paths.configHPath) ? fs.readFileSync(paths.configHPath, 'utf8') : '';
    const rulesText = fs.existsSync(paths.rulesMkPath) ? fs.readFileSync(paths.rulesMkPath, 'utf8') : '';
    const kmRulesText = fs.existsSync(paths.keymapRulesMkPath) ? fs.readFileSync(paths.keymapRulesMkPath, 'utf8') : '';
    const kbCText = fs.existsSync(path.join(paths.leafDir, `${path.basename(paths.leafDir)}.c`))
        ? fs.readFileSync(path.join(paths.leafDir, `${path.basename(paths.leafDir)}.c`), 'utf8')
        : '';

    let layoutData = null;
    try {
        layoutData = readKeyboardLayoutAndKeymap(repoRoot, paths.keyboard, paths.keymap);
    } catch {
        layoutData = null;
    }

    let displayData = null;
    try {
        displayData = readDisplayConfig(repoRoot, paths.keyboard, paths.keymap);
    } catch {
        displayData = null;
    }

    const md = settings.metadata || {};
    const tb = settings.trackball || {};
    const am = settings.autoMouse || {};
    const feat = settings.features || {};

    const pointingMode = detectPointingMode(configText);
    const allBuildText = `${rulesText}\n${kmRulesText}\n${configText}\n${kbCText}`;

    let sensor = 'None';
    if (pointingMode !== 'none') {
        if (/pmw3389/i.test(allBuildText)) sensor = 'PMW3389';
        else if (/pmw3360/i.test(allBuildText)) sensor = 'PMW3360';
        else if (/cirque|pinnacle/i.test(allBuildText)) sensor = 'Cirque Pinnacle Trackpad';
        else if (/pimoroni/i.test(allBuildText)) sensor = 'Pimoroni Trackball';
        else sensor = 'Optical Pointing Sensor';
    }

    const hasLiveWebHid = /ergokeeb_trackball_runtime|ergokeeb_webhid\.h/.test(allBuildText);
    const doubleTapReset = /^\s*#define\s+RP2040_BOOTLOADER_DOUBLE_TAP_RESET\b/m.test(configText);
    const hasVbusPin = /^\s*#define\s+USB_VBUS_PIN\b/m.test(configText);

    const isSplit = Boolean(mergedJson.split?.enabled);
    const rows = Number(
        mergedJson.matrix_pins?.rows?.length
            ? mergedJson.matrix_pins.rows.length * (isSplit ? 2 : 1)
            : (configText.match(/^\s*#define\s+MATRIX_ROWS\s+(\d+)/m)?.[1] || 8)
    );
    const cols = Number(
        mergedJson.matrix_pins?.cols?.length ||
            configText.match(/^\s*#define\s+MATRIX_COLS\s+(\d+)/m)?.[1] ||
            6
    );
    const layoutKeys = layoutData?.physicalKeys || [];
    const totalKeys = layoutKeys.length || (isSplit ? rows * cols : 0);

    // Vial unlock combo keys
    const unlockR = Array.isArray(md.vialUnlockRows) ? md.vialUnlockRows : [0, 0];
    const unlockC = Array.isArray(md.vialUnlockCols) ? md.vialUnlockCols : [0, 1];
    const vialUnlockKeys = [0, 1].map((i) => ({
        row: Number(unlockR[i] ?? 0),
        col: Number(unlockC[i] ?? i),
        label: resolveKeyLabelByMatrix(layoutData, unlockR[i] ?? 0, unlockC[i] ?? i),
    }));

    // Bootmagic keys
    const bmLeft = mergedJson.bootmagic?.matrix || null;
    const bmRight = mergedJson.split?.bootmagic?.matrix || null;
    const bootmagicKeys = {
        left: bmLeft ? { row: bmLeft[0], col: bmLeft[1], label: resolveKeyLabelByMatrix(layoutData, bmLeft[0], bmLeft[1]) } : null,
        right: bmRight ? { row: bmRight[0], col: bmRight[1], label: resolveKeyLabelByMatrix(layoutData, bmRight[0], bmRight[1]) } : null,
    };

    // Build readable layers summary & locate QK_BOOT / special trackball keys
    const qkBootLocations = [];
    const specialKeys = [];
    const layers = [];
    const aliases = layoutData?.aliases || {};
    const parsedLayers = layoutData?.layers || [];
    const configuredLayerNames = settings.display?.layerNames || [];

    for (let i = 0; i < parsedLayers.length; i++) {
        const l = parsedLayers[i];
        const lKeys = l.keys || [];
        const lName = l.name || configuredLayerNames[i] || `Layer ${i}`;
        const highlights = [];
        let nonEmptyCount = 0;

        for (let k = 0; k < lKeys.length; k++) {
            const raw = String(lKeys[k] || '').trim();
            const expanded = aliases[raw] || raw;
            if (!/^(KC_NO|XXXXXXX|KC_TRNS|_______)$/.test(expanded)) {
                nonEmptyCount++;
            }
            if (expanded === 'QK_BOOT') {
                const mat = layoutKeys[k]?.matrix;
                qkBootLocations.push({
                    layer: i,
                    layerName: lName,
                    matrix: mat ? `(${mat[0]}, ${mat[1]})` : `key #${k + 1}`,
                });
            }
            if (/^(AM_TOGGLE|SCROLL_TOGGLE|SCROLL_TOGGLE_R|SNIPE_MODE|CPI_UP|CPI_DOWN)$/.test(raw)) {
                specialKeys.push({ layer: i, layerName: lName, key: raw });
            }
            if (i > 0 && !/^(KC_NO|XXXXXXX|KC_TRNS|_______)$/.test(expanded) && highlights.length < 10) {
                const lbl = friendlyKeycode(raw, aliases);
                if (!highlights.includes(lbl)) highlights.push(lbl);
            }
        }

        // Group into compact row previews using physical coordinates if available
        const rowMap = new Map();
        for (let k = 0; k < lKeys.length; k++) {
            const pk = layoutKeys[k];
            const yKey = pk ? Math.round(Number(pk.y || 0)) : Math.floor(k / 10);
            if (!rowMap.has(yKey)) rowMap.set(yKey, []);
            rowMap.get(yKey).push({
                x: pk ? Number(pk.x || 0) : k,
                label: friendlyKeycode(lKeys[k], aliases),
            });
        }
        const previewRows = Array.from(rowMap.entries())
            .sort((a, b) => a[0] - b[0])
            .map(([, items]) => items.sort((a, b) => a.x - b.x).map((it) => it.label));

        layers.push({
            index: i,
            name: lName,
            nonEmptyCount,
            highlights,
            previewRows,
        });
    }

    // Per-layer trackball overrides summary
    const formatOverrides = (enabled, map) => {
        if (!enabled || !map || typeof map !== 'object') return [];
        return Object.entries(map)
            .filter(([, m]) => m && m !== 'inherit')
            .sort((a, b) => Number(a[0]) - Number(b[0]))
            .map(([layerIdx, mode]) => ({
                layer: Number(layerIdx),
                layerName: layers[Number(layerIdx)]?.name || `Layer ${layerIdx}`,
                mode,
            }));
    };

    const handednessMode = md.handednessMode || 'pin';
    const handednessPin = md.handednessPin || mergedJson.split?.handedness?.pin || 'GP21';
    const displayType = displayData?.type || settings.display?.type || (feat.oled ? 'oled' : 'none');

    const toggleKey1 = {
        row: Number(am.toggleKey1Row ?? 4),
        col: Number(am.toggleKey1Col ?? 6),
        label: resolveKeyLabelByMatrix(layoutData, am.toggleKey1Row ?? 4, am.toggleKey1Col ?? 6),
    };
    const toggleKey2 = {
        row: Number(am.toggleKey2Row ?? 4),
        col: Number(am.toggleKey2Col ?? 4),
        label: resolveKeyLabelByMatrix(layoutData, am.toggleKey2Row ?? 4, am.toggleKey2Col ?? 4),
    };

    return {
        keyboard: paths.keyboard,
        keymap: paths.keymap,
        leafDir: paths.leafDir,
        keyboardName: md.keyboardName || mergedJson.keyboard_name || paths.keyboard,
        manufacturer: md.manufacturer || mergedJson.manufacturer || 'ErgoKeeb',
        vid: md.vid || mergedJson.usb?.vid || '0x4653',
        pid: md.pid || mergedJson.usb?.pid || '0x0004',
        deviceVersion: md.deviceVersion || mergedJson.usb?.device_version || '1.0.0',
        processor: mergedJson.processor || 'RP2040',
        bootloader: mergedJson.bootloader || 'rp2040',
        isSplit,
        rows,
        cols,
        totalKeys,
        layerCount: Number(md.layerCount || parsedLayers.length || 6),
        layoutMacro: layoutData?.layoutMacro || 'LAYOUT',
        handednessMode,
        handednessPin,
        hasVbusPin,
        usbSideSummary: buildUsbSideSummary(handednessMode, handednessPin),
        pointingMode,
        sensor,
        hasLiveWebHid,
        trackpad: /cirque/i.test(sensor) ? {
            diameterMm: Number(settings.trackpad?.diameterMm ?? (configText.match(/^\s*#define\s+CIRQUE_PINNACLE_DIAMETER_MM\s+(\d+)/m)?.[1] || 23)),
            tapEnable: settings.trackpad?.tapEnable ?? /^\s*#define\s+CIRQUE_PINNACLE_TAP_ENABLE\b/m.test(configText),
            secondaryTapEnable: settings.trackpad?.secondaryTapEnable ?? /^\s*#define\s+CIRQUE_PINNACLE_SECONDARY_TAP_ENABLE\b/m.test(configText),
            circularScrollEnable: settings.trackpad?.circularScrollEnable ?? /^\s*#define\s+POINTING_DEVICE_GESTURES_SCROLL_ENABLE\b/m.test(configText),
            cursorGlideEnable: settings.trackpad?.cursorGlideEnable ?? /^\s*#define\s+POINTING_DEVICE_GESTURES_CURSOR_GLIDE_ENABLE\b/m.test(configText),
        } : null,
        trackball: {
            leftEnabled: pointingMode === 'combined' || pointingMode === 'left_only',
            rightEnabled: pointingMode === 'combined' || pointingMode === 'right_only',
            leftDefaultMode: tb.leftDefaultMode || 'scroll',
            rightDefaultMode: tb.rightDefaultMode || 'cursor',
            leftCpi: Number(tb.leftCpi ?? 800),
            rightCpi: Number(tb.rightCpi ?? 1000),
            snipeCpi: Number(tb.snipeCpi ?? 400),
            leftOverrides: formatOverrides(tb.leftLayerOverridesEnable, tb.leftLayerModes),
            rightOverrides: formatOverrides(tb.rightLayerOverridesEnable, tb.rightLayerModes),
            rightRotation: Number(tb.rightRotation ?? 0),
            leftRotation: Number(tb.leftRotation ?? 0),
        },
        autoMouse: {
            enabled: am.enabled !== false,
            defaultLayer: Number(am.defaultLayer ?? 4),
            timeoutMs: Number(am.timeoutMs ?? 650),
            threshold: Number(am.threshold ?? 10),
            scrollTriggersAutoMouse: Boolean(am.scrollTriggersAutoMouse),
            toggleComboEnabled: Boolean(am.toggleComboEnabled),
            toggleKey1,
            toggleKey2,
        },
        features: {
            vial: feat.vial !== false,
            rgbMatrix: Boolean(feat.rgbMatrix),
            vialRgb: Boolean(feat.vialRgb && feat.rgbMatrix),
            oled: Boolean(feat.oled),
            combo: feat.combo !== false,
            tapDance: feat.tapDance !== false,
            keyOverride: Boolean(feat.keyOverride),
            capsWord: Boolean(feat.capsWord),
            backlight: Boolean(mergedJson.features?.backlight),
        },
        displayType,
        vialUnlockKeys,
        bootmagicKeys,
        qkBootLocations,
        doubleTapReset,
        specialKeys,
        layers,
    };
}

function buildAiPrompts(spec, options = {}) {
    const langNames = {
        en: 'English',
        'zh-TW': 'Traditional Chinese (繁體中文)',
        'zh-CN': 'Simplified Chinese (简体中文)',
        ja: 'Japanese (日本語)',
    };
    const styleDesc = {
        customer_card: 'concise 1–2 page Quick-Start Card shipped inside the box (scannable bullets, bold callouts, clear numbered steps)',
        detailed_manual: 'complete Customer User Manual with full sections, tables, trackball tuning tips, firmware update guide, and troubleshooting FAQ',
        listing_overview: 'Shopify / Etsy friendly product setup overview & FAQ highlighting plug-and-play ease, live browser customization, and key features',
    };

    const lang = langNames[options.language] || langNames.en;
    const style = styleDesc[options.style] || styleDesc.customer_card;

    const systemPrompt = [
        'You are the technical documentation writer for ErgoKeeb, a boutique custom split mechanical keyboard brand.',
        'Generate clean, customer-friendly Markdown documentation grounded strictly in the provided hardware specification JSON.',
        'CRITICAL RULES:',
        '- NEVER invent pins, USB side rules, key coordinates, trackball sensors, displays, or features not present in the JSON spec.',
        '- Output pure Markdown only (no wrapping ```markdown code fences around the entire document).',
        `- Write in ${lang}.`,
        `- Format style: ${style}.`,
    ].join('\n');

    const compactSpec = {
        ...spec,
        layers: options.includeKeymapTables !== false
            ? spec.layers
            : spec.layers.map((l) => ({ index: l.index, name: l.name, highlights: l.highlights })),
    };

    const interconnect = ['usbc', 'trrs', 'none'].includes(options.interconnect) ? options.interconnect : 'usbc';
    const interconnectDesc = interconnect === 'trrs'
        ? '3.5mm TRRS cable (must connect TRRS before USB-C)'
        : interconnect === 'none'
            ? 'None / Wireless'
            : 'USB-C to USB-C cable (connects left and right halves)';

    const userParts = [
        `Create a Quick Setup Guide for **${spec.keyboardName}** (\`${spec.keyboard}:${spec.keymap}\`).`,
        spec.isSplit ? `Split Interconnect Cable: ${interconnectDesc}` : '',
        options.configuratorUrl ? `Live WebHID Configurator URL: ${options.configuratorUrl} (button label is **Connect Keyboard**)` : '',
        options.storeUrl ? `Store / Support Page: ${options.storeUrl}` : '',
        options.supportEmail ? `Support Email: ${options.supportEmail}` : '',
        `Include keymap/layer reference tables: ${options.includeKeymapTables !== false ? 'YES' : 'NO'}`,
        `Include troubleshooting section: ${options.includeTroubleshooting !== false ? 'YES' : 'NO'}`,
        options.customNotes ? `Extra seller notes to include:\n${options.customNotes}` : '',
        '',
        'Authoritative hardware & firmware specification JSON:',
        JSON.stringify(compactSpec, null, 2),
    ].filter(Boolean);

    return { systemPrompt, userPrompt: userParts.join('\n') };
}

async function callGemini(aiCfg, systemPrompt, userPrompt) {
    const apiKey = aiCfg.apiKey || process.env.GEMINI_API_KEY || '';
    if (!apiKey) {
        throw new Error('Gemini API key is missing. Add it in AI Provider Settings or set GEMINI_API_KEY.');
    }
    const model = aiCfg.model || DEFAULT_GEMINI_MODEL;
    const base = (aiCfg.baseUrl || 'https://generativelanguage.googleapis.com/v1beta').replace(/\/+$/, '');
    const url = `${base}/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;

    const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: AbortSignal.timeout(45000),
        body: JSON.stringify({
            system_instruction: { parts: [{ text: systemPrompt }] },
            contents: [{ role: 'user', parts: [{ text: userPrompt }] }],
            generationConfig: { temperature: 0.35, maxOutputTokens: 4096 },
        }),
    });

    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
        throw new Error(`Gemini API error (${res.status}): ${data?.error?.message || res.statusText}`);
    }
    const text = (data?.candidates?.[0]?.content?.parts || []).map((p) => p.text || '').join('').trim();
    if (!text) throw new Error('Gemini API returned an empty response.');
    return { text: stripOuterFence(text), provider: 'gemini', model };
}

async function callOpenAiCompatible(aiCfg, systemPrompt, userPrompt) {
    const baseUrl = (aiCfg.baseUrl || DEFAULT_OPENAI_BASE).replace(/\/+$/, '');
    const isLocal = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?/i.test(baseUrl);
    const apiKey = aiCfg.apiKey || process.env.OPENAI_API_KEY || '';
    if (!apiKey && !isLocal) {
        throw new Error('OpenAI-compatible API key is missing. Add it in AI Provider Settings or point Base URL to local Ollama.');
    }
    const model = aiCfg.model || (isLocal ? 'llama3.1' : DEFAULT_OPENAI_MODEL);
    const headers = { 'Content-Type': 'application/json' };
    if (apiKey) headers.Authorization = `Bearer ${apiKey}`;

    const res = await fetch(`${baseUrl}/chat/completions`, {
        method: 'POST',
        headers,
        signal: AbortSignal.timeout(60000),
        body: JSON.stringify({
            model,
            temperature: 0.35,
            messages: [
                { role: 'system', content: systemPrompt },
                { role: 'user', content: userPrompt },
            ],
        }),
    });

    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
        throw new Error(`LLM API error (${res.status}): ${data?.error?.message || res.statusText}`);
    }
    const text = String(data?.choices?.[0]?.message?.content || '').trim();
    if (!text) throw new Error('LLM API returned an empty response.');
    return { text: stripOuterFence(text), provider: isLocal ? 'ollama/local-llm' : 'openai-compatible', model };
}

function stripOuterFence(md) {
    return String(md || '').replace(/^```(?:markdown|md)?\r?\n/i, '').replace(/\r?\n```\s*$/i, '').trim();
}

function generateLocalGuide(spec, options = {}) {
    const lang = ['en', 'zh-TW', 'zh-CN', 'ja'].includes(options.language) ? options.language : 'en';
    const style = ['customer_card', 'detailed_manual', 'listing_overview'].includes(options.style)
        ? options.style
        : 'customer_card';
    const interconnect = ['usbc', 'trrs', 'none'].includes(options.interconnect) ? options.interconnect : 'usbc';
    const cfgUrl = options.configuratorUrl || 'https://config.ergokeeb.com/';
    const includeKeymaps = options.includeKeymapTables !== false;
    const includeTroubleshooting = options.includeTroubleshooting !== false;

    const T = {
        en: {
            quickTitle: `${spec.keyboardName} — Quick Setup Guide`,
            manualTitle: `${spec.keyboardName} — Customer User Manual`,
            listingTitle: `${spec.keyboardName} — Easy Setup & Feature Guide`,
            welcome: `Thank you for choosing **${spec.manufacturer}**. This guide covers first-time connection, trackball controls, live customization, and firmware updates for your **${spec.keyboardName}**.`,
            atAGlance: 'Hardware at a Glance',
            colSpec: 'Specification',
            colDetails: 'Details',
            firstSetup: '1. First-Time Connection',
            interconnectWarn: interconnect === 'usbc'
                ? '> **Important Tip:** Use a **data-capable USB-C to USB-C cable** to link the left and right halves together (charge-only USB-C cables will not carry split data).'
                : interconnect === 'trrs'
                    ? '> **Important Safety Tip:** Always connect the **TRRS cable** between both halves **before** plugging in the **USB-C cable** (and unplug USB-C before unplugging TRRS) to protect the split link.'
                    : '',
            interconnectPhrase: interconnect === 'usbc'
                ? ' and link both halves with the **USB-C interconnect cable**'
                : interconnect === 'trrs'
                    ? ' and plug the **TRRS cable** firmly into both halves'
                    : '',
            interconnectLabel: interconnect === 'usbc'
                ? 'USB-C to USB-C Cable'
                : interconnect === 'trrs'
                    ? '3.5mm TRRS Cable'
                    : 'None / Wireless',
            noResponseTip: interconnect === 'usbc'
                ? '- **One half does not respond:** Unplug USB-C, reseat the **USB-C interconnect cable** firmly between both halves, and confirm it is a **data-capable** cable (not charge-only).'
                : interconnect === 'trrs'
                    ? '- **One half does not respond:** Unplug USB-C, reseat the TRRS cable completely until it clicks, then reconnect USB-C.'
                    : '- **One half does not respond:** Confirm both halves are powered on and paired properly.',
            usbRule: `**USB-C Connection:** ${spec.usbSideSummary}.`,
            waitPlug: 'Your OS recognizes the keyboard automatically as a standard USB HID device — **no drivers required**.',
            trackballSec: '2. Trackball & Scroll Controls',
            autoMouseSec: 'Auto-Mouse Layer',
            liveConfigSec: '3. Customize Live in Your Browser',
            vialUnlockSec: 'Vial Security Unlock',
            layersSec: '4. Default Layers Overview',
            fwSec: '5. Entering Bootloader / Updating Firmware',
            faqSec: '6. Troubleshooting & FAQ',
            notesSec: 'Additional Notes',
            supportSec: 'Need Help?',
            noneLabel: 'None',
        },
        'zh-TW': {
            quickTitle: `${spec.keyboardName} — 快速設定指南`,
            manualTitle: `${spec.keyboardName} — 完整使用手冊`,
            listingTitle: `${spec.keyboardName} — 快速上手與功能介紹`,
            welcome: `感謝您選擇 **${spec.manufacturer}**！本指南帶您快速完成 **${spec.keyboardName}** 的首次連線、軌跡球操作、網頁即時設定與韌體更新。`,
            atAGlance: '硬體規格總覽',
            colSpec: '項目',
            colDetails: '規格',
            firstSetup: '1. 首次連線步驟',
            interconnectWarn: interconnect === 'usbc'
                ? '> **重要提醒：** 請使用**支援資料傳輸的 USB-C 對 USB-C 連接線**連接左右半部（純充電線無法傳輸分離式鍵盤訊號）。'
                : interconnect === 'trrs'
                    ? '> **重要安全提醒：** 請務必**先插上左右半部之間的 TRRS 連接線**，再接上 **USB-C 傳輸線**；拔除時請先拔 USB-C，以保護分離式電路。'
                    : '',
            interconnectPhrase: interconnect === 'usbc'
                ? '，並使用 **USB-C 連接線** 連接左右半部'
                : interconnect === 'trrs'
                    ? '，並將 **TRRS 連接線** 牢固插入左右半部'
                    : '',
            interconnectLabel: interconnect === 'usbc'
                ? 'USB-C to USB-C Cable'
                : interconnect === 'trrs'
                    ? '3.5mm TRRS Cable'
                    : 'None / Wireless',
            noResponseTip: interconnect === 'usbc'
                ? '- **One half does not respond:** 請拔除電腦端 USB-C，重新確認左右半部之間的 **USB-C 連接線** 已插緊且支援資料傳輸（非純充電線）。'
                : interconnect === 'trrs'
                    ? '- **One half does not respond:** Unplug USB-C, reseat the TRRS cable completely until it clicks, then reconnect USB-C.'
                    : '- **One half does not respond:** Confirm both halves are powered on and paired properly.',
            usbRule: `**USB-C 連接方式：** ${spec.handednessMode === 'ee_hands' ? '左右任一側皆可插入 USB-C（EE_HANDS 雙向主控）' : spec.handednessMode === 'master_left' ? '請插入**左半部** USB-C（MASTER_LEFT）' : spec.handednessMode === 'master_right' ? '請插入**右半部** USB-C（MASTER_RIGHT）' : `左右任一側皆可（硬體腳位 ${spec.handednessPin}）`}。`,
            waitPlug: '作業系統會自動辨識為標準 USB 鍵盤滑鼠，**免安裝驅動程式**。',
            trackballSec: '2. 軌跡球與滾動設定',
            autoMouseSec: '自動滑鼠層（Auto-Mouse Layer）',
            liveConfigSec: '3. 透過瀏覽器即時自訂設定',
            vialUnlockSec: 'Vial 解鎖組合鍵',
            layersSec: '4. 預設圖層總覽',
            fwSec: '5. 進入 Bootloader / 更新韌體',
            faqSec: '6. 常見問題與排解',
            notesSec: '補充說明',
            supportSec: '需要協助嗎？',
            noneLabel: '無',
        },
        'zh-CN': {
            quickTitle: `${spec.keyboardName} — 快速设置指南`,
            manualTitle: `${spec.keyboardName} — 完整使用手册`,
            listingTitle: `${spec.keyboardName} — 快速上手与功能介绍`,
            welcome: `感谢您选择 **${spec.manufacturer}**！本指南帮助您快速完成 **${spec.keyboardName}** 的首次连接、轨迹球操作、网页实时配置与固件更新。`,
            atAGlance: '硬件规格总览',
            colSpec: '项目',
            colDetails: '规格',
            firstSetup: '1. 首次连接步骤',
            interconnectWarn: interconnect === 'usbc'
                ? '> **重要提示：** 请使用**支持数据传输的 USB-C 对 USB-C 连接线**连接左右半部（仅充电线无法传输分体键盘信号）。'
                : interconnect === 'trrs'
                    ? '> **重要安全提示：** 请务必**先连接左右半部之间的 TRRS 线**，再插入 **USB-C 线**；拔出时请先拔 USB-C，以保护分体电路。'
                    : '',
            interconnectPhrase: interconnect === 'usbc'
                ? '，并使用 **USB-C 连接线** 连接左右半部'
                : interconnect === 'trrs'
                    ? '，并将 **TRRS 线** 牢固插入左右半部'
                    : '',
            interconnectLabel: interconnect === 'usbc'
                ? 'USB-C to USB-C Cable'
                : interconnect === 'trrs'
                    ? '3.5mm TRRS Cable'
                    : 'None / Wireless',
            noResponseTip: interconnect === 'usbc'
                ? '- **One half does not respond:** 请拔掉电脑端 USB-C，重新插紧左右半部之间的 **USB-C 连接线**，并确认该线支持数据传输（非仅充电线）。'
                : interconnect === 'trrs'
                    ? '- **One half does not respond:** Unplug USB-C, reseat the TRRS cable completely until it clicks, then reconnect USB-C.'
                    : '- **One half does not respond:** Confirm both halves are powered on and paired properly.',
            usbRule: `**USB-C 连接方式：** ${spec.handednessMode === 'ee_hands' ? '左右任意一侧均可插入 USB-C（EE_HANDS）' : spec.handednessMode === 'master_left' ? '请插入**左半部** USB-C（MASTER_LEFT）' : spec.handednessMode === 'master_right' ? '请插入**右半部** USB-C（MASTER_RIGHT）' : `左右任意一侧均可（硬件引脚 ${spec.handednessPin}）`}。`,
            waitPlug: '系统会自动识别为标准 USB 键盘鼠标，**无需安装驱动**。',
            trackballSec: '2. 轨迹球与滚动设置',
            autoMouseSec: '自动鼠标层（Auto-Mouse Layer）',
            liveConfigSec: '3. 通过浏览器实时自定义',
            vialUnlockSec: 'Vial 解锁组合键',
            layersSec: '4. 默认图层总览',
            fwSec: '5. 进入 Bootloader / 更新固件',
            faqSec: '6. 常见问题与排查',
            notesSec: '补充说明',
            supportSec: '需要帮助？',
            noneLabel: '无',
        },
        ja: {
            quickTitle: `${spec.keyboardName} — クイックセットアップガイド`,
            manualTitle: `${spec.keyboardName} — ユーザーマニュアル`,
            listingTitle: `${spec.keyboardName} — セットアップ＆機能ガイド`,
            welcome: `**${spec.manufacturer}** をお選びいただきありがとうございます。このガイドでは **${spec.keyboardName}** の初回接続、トラックボール操作、ブラウザ設定、ファームウェア更新手順をまとめています。`,
            atAGlance: 'ハードウェア仕様',
            colSpec: '項目',
            colDetails: '内容',
            firstSetup: '1. 初回接続手順',
            interconnectWarn: interconnect === 'usbc'
                ? '> **重要なヒント：** 左右の接続には必ず**データ転送対応の USB-C to USB-C ケーブル**をご使用ください（充電専用ケーブルでは通信できません）。'
                : interconnect === 'trrs'
                    ? '> **安全上の注意：** 必ず左右をつなぐ **TRRS ケーブルを先に接続**してから **USB-C ケーブル**を接続してください（取り外す際は USB-C が先です）。'
                    : '',
            interconnectPhrase: interconnect === 'usbc'
                ? '、左右を **USB-C 接続ケーブル** でつなぎます'
                : interconnect === 'trrs'
                    ? '、左右に **TRRS ケーブル** をしっかり差し込みます'
                    : '',
            interconnectLabel: interconnect === 'usbc'
                ? 'USB-C to USB-C Cable'
                : interconnect === 'trrs'
                    ? '3.5mm TRRS Cable'
                    : 'None / Wireless',
            noResponseTip: interconnect === 'usbc'
                ? '- **One half does not respond:** USB-C を一度抜き、左右の **USB-C 接続ケーブル** をしっかり挿し直してください（データ転送対応ケーブルか確認してください）。'
                : interconnect === 'trrs'
                    ? '- **One half does not respond:** Unplug USB-C, reseat the TRRS cable completely until it clicks, then reconnect USB-C.'
                    : '- **One half does not respond:** Confirm both halves are powered on and paired properly.',
            usbRule: `**USB-C 接続：** ${spec.handednessMode === 'ee_hands' ? '左右どちら側でも USB-C 接続可能です（EE_HANDS）' : spec.handednessMode === 'master_left' ? '**左側**の USB-C に接続してください（MASTER_LEFT）' : spec.handednessMode === 'master_right' ? '**右側**の USB-C に接続してください（MASTER_RIGHT）' : `左右どちら側でも接続可能です（ピン ${spec.handednessPin}）`}。`,
            waitPlug: 'OS が標準 USB デバイスとして自動認識します。**ドライバ不要**です。',
            trackballSec: '2. トラックボール＆スクロール',
            autoMouseSec: 'オートマウスレイヤー',
            liveConfigSec: '3. ブラウザでライブ設定',
            vialUnlockSec: 'Vial ロック解除キー',
            layersSec: '4. デフォルトレイヤー構成',
            fwSec: '5. ブートローダー / ファームウェア更新',
            faqSec: '6. トラブルシューティング',
            notesSec: '補足事項',
            supportSec: 'サポート',
            noneLabel: 'なし',
        },
    }[lang];

    const title = style === 'detailed_manual' ? T.manualTitle : style === 'listing_overview' ? T.listingTitle : T.quickTitle;
    const displayLabel = spec.displayType === 'tft_lvgl' ? 'ST7789 TFT LCD (LVGL)' : spec.displayType === 'oled' ? 'OLED (I2C)' : T.noneLabel;
    const lightingParts = [];
    if (spec.features.vialRgb) lightingParts.push('VialRGB Matrix');
    else if (spec.features.rgbMatrix) lightingParts.push('RGB Matrix');
    if (spec.features.backlight) lightingParts.push('Backlight');
    const lightingLabel = lightingParts.length ? lightingParts.join(' + ') : T.noneLabel;

    const tbSideSummary = spec.pointingMode === 'combined'
        ? `Dual ${spec.sensor} (Left + Right)`
        : spec.pointingMode === 'right_only'
            ? `Right ${spec.sensor}`
            : spec.pointingMode === 'left_only'
                ? `Left ${spec.sensor}`
                : T.noneLabel;

    const lines = [
        `# ${title}`,
        '',
        T.welcome,
        '',
        `## ${T.atAGlance}`,
        '',
        `| ${T.colSpec} | ${T.colDetails} |`,
        '| --- | --- |',
        `| Model / Firmware | \`${spec.keyboard}:${spec.keymap}\` |`,
        `| USB ID | \`${spec.vid}:${spec.pid}\` (v${spec.deviceVersion}) |`,
        `| Controller | ${spec.processor} (\`${spec.bootloader}\` bootloader) |`,
        `| Layout | ${spec.isSplit ? 'Split ' : ''}${spec.totalKeys} keys (${spec.rows}×${spec.cols} matrix, ${spec.layerCount} layers) |`,
        `| USB-C Side | ${spec.handednessMode === 'ee_hands' ? 'Either Left or Right (EE_HANDS)' : spec.handednessMode === 'master_left' ? 'Left Half Only' : spec.handednessMode === 'master_right' ? 'Right Half Only' : `Either Side (Pin ${spec.handednessPin})`} |`,
        spec.isSplit ? `| Split Interconnect | ${T.interconnectLabel} |` : '',
        `| Pointing Device | ${tbSideSummary}${spec.hasLiveWebHid ? ' · Live WebHID' : ''} |`,
        `| Display | ${displayLabel} |`,
        `| Lighting | ${lightingLabel} |`,
        `| Vial Configurator | ${spec.features.vial ? 'Enabled (Live Remapping)' : 'Disabled'} |`,
        '',
        '---',
        '',
        `## ${T.firstSetup}`,
        '',
        spec.isSplit && T.interconnectWarn ? T.interconnectWarn : '',
        spec.isSplit && T.interconnectWarn ? '' : '',
        `1. Place both halves comfortably on your desk${spec.isSplit ? T.interconnectPhrase : ''}.`,
        `2. ${T.usbRule}`,
        `3. ${T.waitPlug}`,
        spec.displayType !== 'none'
            ? '4. Confirm the display powers on and shows the active layer indicator.'
            : '4. Press a few keys to confirm typing works cleanly.',
    ].filter((l, idx, arr) => !(l === '' && arr[idx - 1] === ''));

    // Trackball section
    if (spec.pointingMode !== 'none') {
        lines.push('', `## ${T.trackballSec}`, '');
        if (spec.trackball.leftEnabled) {
            lines.push(`- **Left Trackball:** ${modeLabel(spec.trackball.leftDefaultMode, lang)} · **${spec.trackball.leftCpi} CPI**`);
            if (spec.trackball.leftOverrides.length) {
                lines.push(`  - Layer overrides: ${spec.trackball.leftOverrides.map((o) => `L${o.layer} (${o.layerName}) → **${modeLabel(o.mode, lang)}**`).join(', ')}`);
            }
        }
        if (spec.trackball.rightEnabled) {
            lines.push(`- **Right Trackball:** ${modeLabel(spec.trackball.rightDefaultMode, lang)} · **${spec.trackball.rightCpi} CPI** (Snipe: **${spec.trackball.snipeCpi} CPI**)`);
            if (spec.trackball.rightOverrides.length) {
                lines.push(`  - Layer overrides: ${spec.trackball.rightOverrides.map((o) => `L${o.layer} (${o.layerName}) → **${modeLabel(o.mode, lang)}**`).join(', ')}`);
            }
        }

        if (spec.autoMouse.enabled) {
            lines.push(
                '',
                `### ${T.autoMouseSec}`,
                '',
                `- Moving the trackball automatically switches to **Layer ${spec.autoMouse.defaultLayer}** (timeout **${spec.autoMouse.timeoutMs} ms**, threshold **${spec.autoMouse.threshold}**) so mouse click keys are ready immediately.`,
                spec.autoMouse.scrollTriggersAutoMouse
                    ? '- Scroll wheel motion **also** activates the Auto-Mouse layer.'
                    : '- Scroll motion does **not** interrupt typing or active layers.',
            );
            if (spec.autoMouse.toggleComboEnabled) {
                const k1 = spec.autoMouse.toggleKey1;
                const k2 = spec.autoMouse.toggleKey2;
                const k1Txt = `(${k1.row}, ${k1.col})${k1.label ? ` [${k1.label}]` : ''}`;
                const k2Txt = `(${k2.row}, ${k2.col})${k2.label ? ` [${k2.label}]` : ''}`;
                lines.push(`- **Quick 2-Key Toggle:** Press matrix keys **${k1Txt}** + **${k2Txt}** together to toggle the Auto-Mouse layer **ON / OFF** at any time.`);
            }
        }

        if (spec.specialKeys.length) {
            const uniq = [...new Set(spec.specialKeys.map((sk) => `\`${sk.key}\` (L${sk.layer})`))];
            lines.push(`- **Built-in Trackball Keys:** ${uniq.join(', ')}`);
        }
        if (spec.trackpad) {
            lines.push(
                '',
                '### Cirque Pinnacle Trackpad Gestures',
                '',
                `- **Sensor Diameter:** ${spec.trackpad.diameterMm} mm`,
                `- **Tap-to-Click:** ${spec.trackpad.tapEnable ? 'Enabled (single tap = left click)' : 'Disabled'}`,
                `- **Secondary Tap:** ${spec.trackpad.secondaryTapEnable ? 'Enabled (corner tap = right click)' : 'Disabled'}`,
                `- **Circular Edge Scroll:** ${spec.trackpad.circularScrollEnable ? 'Enabled (slide along outer edge)' : 'Disabled'}`,
                `- **Inertial Cursor Glide:** ${spec.trackpad.cursorGlideEnable ? 'Enabled' : 'Disabled'}`
            );
        }
    }

    // Live browser configurator section
    lines.push('', `## ${T.liveConfigSec}`, '');
    lines.push(`1. Open **${cfgUrl}** in **Google Chrome**, **Microsoft Edge**, or **Brave** (WebHID required).`);
    lines.push('2. Click **Connect Keyboard** and select **' + spec.keyboardName + '** from the browser popup.');
    if (spec.hasLiveWebHid) {
        lines.push('3. Adjust **Trackball & Scroll** modes, CPI, scroll speed, Auto-Mouse layer, and **2-key Auto-Mouse toggle** live — then click **Save to Keyboard** to store in EEPROM permanently.');
    }
    lines.push(`${spec.hasLiveWebHid ? '4' : '3'}. Use the **Keymap**, **Combos**, **Tap Dance**, **Macros**, and **Key Overrides** tabs to customize your layout (no reflashing needed).`);

    if (spec.features.vial) {
        const uk = spec.vialUnlockKeys.map((k) => `(${k.row}, ${k.col})${k.label ? ` [${k.label}]` : ''}`).join(' + ');
        lines.push('', `### ${T.vialUnlockSec}`, '', `- When editing sensitive settings (Macros / Combos / Security), hold **${uk}** simultaneously for ~2 seconds until the progress bar fills.`);
    }

    // Layers section
    if (includeKeymaps && spec.layers.length) {
        lines.push('', `## ${T.layersSec}`, '', '| Layer | Name | Key Highlights |', '| --- | --- | --- |');
        for (const l of spec.layers) {
            const hl = l.index === 0
                ? 'Base typing layer (alphas, punctuation, home-row mods / thumb layer-taps)'
                : (l.highlights.length ? l.highlights.map((h) => `\`${h}\``).join(' · ') : `${l.nonEmptyCount} mapped keys`);
            lines.push(`| **L${l.index}** | ${l.name} | ${hl} |`);
        }

        if (style === 'detailed_manual' && spec.layers[0]?.previewRows?.length) {
            lines.push('', '### Layer 0 Quick Visual Reference', '', '```text');
            for (const row of spec.layers[0].previewRows) {
                lines.push(row.map((lbl) => lbl.padEnd(8, ' ')).join(' ').trimEnd());
            }
            lines.push('```');
        }
    }

    // Bootloader & firmware update section
    lines.push('', `## ${T.fwSec}`, '');
    lines.push('Only enter bootloader mode when updating `.uf2` firmware:');
    if (spec.doubleTapReset) {
        lines.push('- **Double-tap Reset:** Quickly double-tap the physical reset button on the half you want to update.');
    }
    if (spec.bootmagicKeys.left || spec.bootmagicKeys.right) {
        const parts = [];
        if (spec.bootmagicKeys.left) parts.push(`Left: hold **(${spec.bootmagicKeys.left.row},${spec.bootmagicKeys.left.col})${spec.bootmagicKeys.left.label ? ` [${spec.bootmagicKeys.left.label}]` : ''}**`);
        if (spec.bootmagicKeys.right) parts.push(`Right: hold **(${spec.bootmagicKeys.right.row},${spec.bootmagicKeys.right.col})${spec.bootmagicKeys.right.label ? ` [${spec.bootmagicKeys.right.label}]` : ''}**`);
        lines.push(`- **Bootmagic:** Unplug USB-C, then hold the corner key while plugging back in (${parts.join(' · ')}).`);
    }
    if (spec.qkBootLocations.length) {
        lines.push(`- **Keycode Reset:** Press \`QK_BOOT\` on ${spec.qkBootLocations.map((b) => `L${b.layer} ${b.matrix}`).join(', ')}.`);
    }
    lines.push('- Drag and drop the matching `.uf2` file onto the **`RPI-RP2`** drive. The half reboots automatically.');
    if (spec.handednessMode === 'ee_hands') {
        lines.push('- *Note for EE_HANDS boards:* Flash `*_left.uf2` to the **Left** half and `*_right.uf2` to the **Right** half once. After that, USB-C works on **either side**.');
    }

    // Troubleshooting
    if (includeTroubleshooting) {
        lines.push(
            '',
            `## ${T.faqSec}`,
            '',
            T.noResponseTip,
            spec.handednessMode === 'master_left'
                ? '- **Keys are mirrored / reversed:** Confirm the USB-C cable is plugged into the **Left** half (`MASTER_LEFT`).'
                : spec.handednessMode === 'master_right'
                    ? '- **Keys are mirrored / reversed:** Confirm the USB-C cable is plugged into the **Right** half (`MASTER_RIGHT`).'
                    : '- **Left/Right halves are swapped:** Reflash `*_left.uf2` to the Left half and `*_right.uf2` to the Right half so EEPROM handedness matches.',
            '- **Browser says WebHID unavailable:** Open the configurator in Chrome, Edge, or Brave (Firefox and Safari do not support WebHID yet).',
            '- **Trackball settings reset after power cycle:** Remember to click **Save to Keyboard** in the configurator so changes persist to EEPROM.',
        );
    }

    if (options.customNotes && options.customNotes.trim()) {
        lines.push('', `## ${T.notesSec}`, '', options.customNotes.trim());
    }

    if (options.storeUrl || options.supportEmail) {
        lines.push('', '---', '', `## ${T.supportSec}`, '');
        if (options.storeUrl) lines.push(`- Store & Docs: ${options.storeUrl}`);
        if (options.supportEmail) lines.push(`- Support Email: ${options.supportEmail}`);
    }

    return lines.join('\n').trim() + '\n';
}

function escapeHtml(s) {
    return String(s ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
}

function formatInlineMarkdown(text) {
    let out = escapeHtml(text);
    // Inline code first so markers inside backticks stay literal
    const codeTokens = [];
    out = out.replace(/`([^`]+)`/g, (_, code) => {
        const idx = codeTokens.length;
        codeTokens.push(`<code>${code}</code>`);
        return `\x00CODE${idx}\x00`;
    });
    // Links [label](url)
    out = out.replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>');
    // Bare URLs (not already in href)
    out = out.replace(/(^|[\s(])(https?:\/\/[^\s<)]+)/g, '$1<a href="$2" target="_blank" rel="noopener">$2</a>');
    // Bold & italic
    out = out.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
    out = out.replace(/\*([^*\n]+)\*/g, '<em>$1</em>');
    // Restore inline code
    out = out.replace(/\x00CODE(\d+)\x00/g, (_, i) => codeTokens[Number(i)]);
    return out;
}

function markdownToHtml(md) {
    const lines = String(md || '').replace(/\r\n/g, '\n').split('\n');
    const out = [];
    let i = 0;

    while (i < lines.length) {
        const line = lines[i];

        // Fenced code block
        if (/^```/.test(line.trim())) {
            const codeLines = [];
            i++;
            while (i < lines.length && !/^```/.test(lines[i].trim())) {
                codeLines.push(escapeHtml(lines[i]));
                i++;
            }
            i++;
            out.push(`<pre><code>${codeLines.join('\n')}</code></pre>`);
            continue;
        }

        // Blank line
        if (!line.trim()) {
            i++;
            continue;
        }

        // Horizontal rule
        if (/^---+$/.test(line.trim())) {
            out.push('<hr />');
            i++;
            continue;
        }

        // Headings
        const h = line.match(/^(#{1,4})\s+(.*)$/);
        if (h) {
            const lvl = h[1].length;
            out.push(`<h${lvl}>${formatInlineMarkdown(h[2])}</h${lvl}>`);
            i++;
            continue;
        }

        // Blockquote
        if (/^>\s?/.test(line)) {
            const qLines = [];
            while (i < lines.length && /^>\s?/.test(lines[i])) {
                qLines.push(formatInlineMarkdown(lines[i].replace(/^>\s?/, '')));
                i++;
            }
            out.push(`<blockquote>${qLines.join('<br />')}</blockquote>`);
            continue;
        }

        // Table
        if (line.includes('|') && i + 1 < lines.length && /^\s*\|?[\s:|-]+\|[\s:|-]*$/.test(lines[i + 1])) {
            const splitRow = (r) => r.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map((c) => c.trim());
            const headers = splitRow(line);
            i += 2;
            const rows = [];
            while (i < lines.length && lines[i].includes('|') && lines[i].trim()) {
                rows.push(splitRow(lines[i]));
                i++;
            }
            out.push('<table><thead><tr>' + headers.map((c) => `<th>${formatInlineMarkdown(c)}</th>`).join('') + '</tr></thead><tbody>');
            for (const r of rows) {
                out.push('<tr>' + r.map((c) => `<td>${formatInlineMarkdown(c)}</td>`).join('') + '</tr>');
            }
            out.push('</tbody></table>');
            continue;
        }

        // Unordered list
        if (/^\s*[-*]\s+/.test(line)) {
            const items = [];
            while (i < lines.length && /^\s*[-*]\s+/.test(lines[i])) {
                const indent = (lines[i].match(/^\s*/)?.[0] || '').length;
                const txt = formatInlineMarkdown(lines[i].replace(/^\s*[-*]\s+/, ''));
                items.push(`<li${indent >= 2 ? ' class="sub-item"' : ''}>${txt}</li>`);
                i++;
            }
            out.push(`<ul>${items.join('')}</ul>`);
            continue;
        }

        // Ordered list
        if (/^\s*\d+\.\s+/.test(line)) {
            const items = [];
            while (i < lines.length && /^\s*\d+\.\s+/.test(lines[i])) {
                items.push(`<li>${formatInlineMarkdown(lines[i].replace(/^\s*\d+\.\s+/, ''))}</li>`);
                i++;
            }
            out.push(`<ol>${items.join('')}</ol>`);
            continue;
        }

        // Paragraph
        const pLines = [];
        while (
            i < lines.length &&
            lines[i].trim() &&
            !/^(#{1,4}\s|>\s?|```|---+$|\s*[-*]\s+|\s*\d+\.\s+)/.test(lines[i])
        ) {
            pLines.push(formatInlineMarkdown(lines[i]));
            i++;
        }
        out.push(`<p>${pLines.join(' ')}</p>`);
    }

    return out.join('\n');
}

function renderPrintableGuideHtml(markdown, spec = {}, options = {}) {
    const logoUri = getLogoDataUri();
    const title = escapeHtml(spec.keyboardName || 'ErgoKeeb Keyboard') + ' — Quick Setup Guide';
    const bodyHtml = markdownToHtml(markdown);
    const dateStr = new Date().toISOString().slice(0, 10);
    const badgeText = escapeHtml(`${spec.keyboard || 'ergokeeb'} · ${spec.vid || '0x4653'}:${spec.pid || '0x0004'}`);
    const cfgUrl = options.configuratorUrl || 'https://config.ergokeeb.com/';

    return `<!DOCTYPE html>
<html lang="${escapeHtml(options.language || 'en')}">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>${title}</title>
<style>
  @page { margin: 14mm; size: A4; }
  * { box-sizing: border-box; }
  body {
    margin: 0;
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Noto Sans TC", "Noto Sans JP", sans-serif;
    background: #f4f6fa;
    color: #162032;
    line-height: 1.55;
    font-size: 13.5px;
  }
  .toolbar {
    position: sticky;
    top: 0;
    background: #004aad;
    color: #fff;
    padding: 10px 20px;
    display: flex;
    align-items: center;
    justify-content: space-between;
    font-size: 13px;
    z-index: 10;
  }
  .toolbar button {
    background: #ffc800;
    color: #0b1b3a;
    border: none;
    border-radius: 6px;
    padding: 6px 14px;
    font-weight: 700;
    cursor: pointer;
  }
  .page {
    max-width: 820px;
    margin: 20px auto;
    background: #fff;
    border-radius: 14px;
    box-shadow: 0 8px 30px rgba(0, 40, 100, 0.08);
    padding: 32px 38px;
    border-top: 6px solid #004aad;
  }
  .brand-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 16px;
    padding-bottom: 18px;
    margin-bottom: 20px;
    border-bottom: 2px solid #e6ecf5;
  }
  .brand-left { display: flex; align-items: center; gap: 14px; }
  .brand-left img { height: 46px; width: auto; }
  .brand-tag {
    display: inline-block;
    background: #e8f0fe;
    color: #004aad;
    font-size: 11px;
    font-weight: 700;
    padding: 3px 9px;
    border-radius: 999px;
    letter-spacing: 0.03em;
    font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  }
  h1 { font-size: 24px; color: #004aad; margin: 4px 0 12px; line-height: 1.25; }
  h2 {
    font-size: 16px;
    color: #0b2559;
    margin: 22px 0 10px;
    padding-bottom: 4px;
    border-bottom: 2px solid #ffc800;
    display: inline-block;
  }
  h3 { font-size: 14px; color: #1d3d7a; margin: 14px 0 6px; }
  p { margin: 6px 0 10px; }
  ul, ol { margin: 6px 0 12px; padding-left: 22px; }
  li { margin: 4px 0; }
  li.sub-item { margin-left: 18px; list-style-type: circle; }
  blockquote {
    margin: 12px 0;
    padding: 11px 15px;
    background: #fff9db;
    border-left: 4px solid #f59e0b;
    border-radius: 0 8px 8px 0;
    color: #4b3800;
  }
  table {
    width: 100%;
    border-collapse: collapse;
    margin: 10px 0 16px;
    font-size: 12.8px;
  }
  th {
    background: #004aad;
    color: #fff;
    text-align: left;
    padding: 7px 10px;
    font-weight: 600;
  }
  td {
    border: 1px solid #d9e2ef;
    padding: 6px 10px;
    vertical-align: top;
  }
  tr:nth-child(even) td { background: #f8fafd; }
  code {
    background: #eef3fb;
    color: #004aad;
    padding: 1px 5px;
    border-radius: 4px;
    font-size: 0.92em;
    font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  }
  pre {
    background: #0f172a;
    color: #e2e8f0;
    padding: 12px 14px;
    border-radius: 8px;
    overflow-x: auto;
    font-size: 11.5px;
    line-height: 1.45;
  }
  pre code { background: transparent; color: inherit; padding: 0; }
  hr { border: none; border-top: 1px solid #e2e8f0; margin: 18px 0; }
  a { color: #004aad; font-weight: 600; text-decoration: none; }
  a:hover { text-decoration: underline; }
  .footer {
    margin-top: 26px;
    padding-top: 12px;
    border-top: 1px solid #e2e8f0;
    display: flex;
    justify-content: space-between;
    font-size: 11px;
    color: #64748b;
  }
  @media print {
    body { background: #fff; }
    .toolbar { display: none !important; }
    .page { margin: 0; box-shadow: none; border-radius: 0; padding: 8px 6px; max-width: none; }
  }
</style>
</head>
<body>
  <div class="toolbar">
    <span><strong>ErgoKeeb Quick Setup Guide</strong> · Ready to print or save as PDF</span>
    <button onclick="window.print()">Print / Save PDF</button>
  </div>
  <article class="page">
    <div class="brand-header">
      <div class="brand-left">
        ${logoUri ? `<img src="${logoUri}" alt="ErgoKeeb" />` : '<strong style="font-size:20px;color:#004aad;">ERGOKEEB</strong>'}
        <div>
          <div style="font-weight:700;color:#004aad;font-size:15px;">ERGOKEEB</div>
          <div style="font-size:11.5px;color:#64748b;">Custom Split Ergonomic Keyboards</div>
        </div>
      </div>
      <div style="text-align:right;">
        <span class="brand-tag">${badgeText}</span>
        <div style="font-size:11px;color:#64748b;margin-top:4px;">Generated ${dateStr}</div>
      </div>
    </div>
    ${bodyHtml}
    <div class="footer">
      <span>Live Configurator: <a href="${escapeHtml(cfgUrl)}" target="_blank" rel="noopener">${escapeHtml(cfgUrl)}</a></span>
      <span>© ${new Date().getFullYear()} ${escapeHtml(spec.manufacturer || 'ErgoKeeb')}</span>
    </div>
  </article>
</body>
</html>`;
}

async function generateQuickSetupGuide(repoRoot, options = {}) {
    const keyboard = options.keyboard;
    const keymap = options.keymap || 'default';
    const spec = extractKeyboardGuideSpec(repoRoot, keyboard, keymap);
    const aiCfg = loadAiConfig();

    const genOpts = {
        language: options.language || aiCfg.defaultLanguage || 'en',
        style: options.style || aiCfg.defaultStyle || 'customer_card',
        interconnect: options.interconnect || aiCfg.defaultInterconnect || 'usbc',
        configuratorUrl: options.configuratorUrl !== undefined ? options.configuratorUrl : (aiCfg.configuratorUrl || 'https://config.ergokeeb.com/'),
        storeUrl: options.storeUrl !== undefined ? options.storeUrl : (aiCfg.storeUrl || ''),
        supportEmail: options.supportEmail !== undefined ? options.supportEmail : (aiCfg.supportEmail || ''),
        customNotes: options.customNotes || '',
        includeKeymapTables: options.includeKeymapTables !== false,
        includeTroubleshooting: options.includeTroubleshooting !== false,
    };

    const requestedProvider = ['auto', 'gemini', 'openai', 'local'].includes(options.provider)
        ? options.provider
        : aiCfg.provider || 'auto';

    let markdown = '';
    let engineUsed = 'local';
    let provider = 'local';
    let model = 'ergokeeb-smart-local-v1';
    let fallbackReason = null;

    const { systemPrompt, userPrompt } = buildAiPrompts(spec, genOpts);
    const hasGemini = Boolean(aiCfg.apiKey || process.env.GEMINI_API_KEY);
    const hasOpenAi = Boolean(aiCfg.apiKey || process.env.OPENAI_API_KEY || /^https?:\/\/(localhost|127\.0\.0\.1)/i.test(aiCfg.baseUrl || ''));

    try {
        if (requestedProvider === 'gemini') {
            const r = await callGemini(aiCfg, systemPrompt, userPrompt);
            markdown = r.text; provider = r.provider; model = r.model; engineUsed = 'ai';
        } else if (requestedProvider === 'openai') {
            const r = await callOpenAiCompatible(aiCfg, systemPrompt, userPrompt);
            markdown = r.text; provider = r.provider; model = r.model; engineUsed = 'ai';
        } else if (requestedProvider === 'auto') {
            const preferOpenAi = aiCfg.baseUrl && !/generativelanguage\.googleapis\.com/i.test(aiCfg.baseUrl);
            if (preferOpenAi && hasOpenAi) {
                const r = await callOpenAiCompatible(aiCfg, systemPrompt, userPrompt);
                markdown = r.text; provider = r.provider; model = r.model; engineUsed = 'ai';
            } else if (hasGemini) {
                const r = await callGemini(aiCfg, systemPrompt, userPrompt);
                markdown = r.text; provider = r.provider; model = r.model; engineUsed = 'ai';
            } else if (hasOpenAi && aiCfg.baseUrl) {
                const r = await callOpenAiCompatible(aiCfg, systemPrompt, userPrompt);
                markdown = r.text; provider = r.provider; model = r.model; engineUsed = 'ai';
            }
        }
    } catch (err) {
        if (requestedProvider === 'auto') {
            fallbackReason = err.message;
        } else {
            throw err;
        }
    }

    if (!markdown) {
        markdown = generateLocalGuide(spec, genOpts);
    }

    const html = renderPrintableGuideHtml(markdown, spec, genOpts);
    return {
        markdown,
        html,
        spec,
        engineUsed,
        provider,
        model,
        fallbackReason,
        generatedAt: new Date().toISOString(),
    };
}

function getSavedGuide(repoRoot, keyboard, keymap) {
    const paths = resolveKeyboardPaths(repoRoot, keyboard, keymap);
    const mdPath = path.join(paths.leafDir, 'QUICK_SETUP_GUIDE.md');
    const htmlPath = path.join(paths.leafDir, 'QUICK_SETUP_GUIDE.html');
    if (!fs.existsSync(mdPath)) {
        return { exists: false, mdPath, htmlPath, markdown: '', updatedAt: null };
    }
    const stat = fs.statSync(mdPath);
    return {
        exists: true,
        mdPath,
        htmlPath,
        markdown: fs.readFileSync(mdPath, 'utf8'),
        updatedAt: stat.mtime.toISOString(),
    };
}

function saveGuideToKeyboard(repoRoot, keyboard, keymap, markdown, html) {
    const paths = resolveKeyboardPaths(repoRoot, keyboard, keymap);
    const mdPath = path.join(paths.leafDir, 'QUICK_SETUP_GUIDE.md');
    const htmlPath = path.join(paths.leafDir, 'QUICK_SETUP_GUIDE.html');
    const cleanMd = String(markdown || '');
    const spec = extractKeyboardGuideSpec(repoRoot, paths.keyboard, paths.keymap);
    const cleanHtml = html && String(html).trim() ? String(html) : renderPrintableGuideHtml(cleanMd, spec);
    fs.writeFileSync(mdPath, cleanMd, 'utf8');
    fs.writeFileSync(htmlPath, cleanHtml, 'utf8');
    return {
        ok: true,
        mdPath,
        htmlPath,
        savedAt: new Date().toISOString(),
    };
}

module.exports = {
    loadAiConfig,
    saveAiConfig,
    getPublicAiConfig,
    extractKeyboardGuideSpec,
    generateLocalGuide,
    generateQuickSetupGuide,
    renderPrintableGuideHtml,
    getSavedGuide,
    saveGuideToKeyboard,
};
