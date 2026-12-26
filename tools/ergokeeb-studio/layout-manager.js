// ErgoKeeb Firmware Studio - Keyboard Physical Layout & Keymap.c Editor
const fs = require('fs');
const { resolveKeyboardPaths, readJsonc } = require('./keyboard-manager');

/**
 * Strip C comments (// and /* * /) while preserving string literals.
 */
function stripCComments(src) {
    let out = '';
    let i = 0;
    let inStr = false;
    while (i < src.length) {
        const ch = src[i];
        const next = src[i + 1];
        if (inStr) {
            out += ch;
            if (ch === '\\' && i + 1 < src.length) {
                out += src[i + 1];
                i += 2;
                continue;
            }
            if (ch === '"') inStr = false;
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
            while (i < src.length && src[i] !== '\n') i++;
            continue;
        }
        if (ch === '/' && next === '*') {
            i += 2;
            while (i < src.length && !(src[i] === '*' && src[i + 1] === '/')) i++;
            i += 2;
            continue;
        }
        out += ch;
        i++;
    }
    return out;
}

/**
 * Split top-level comma-separated arguments inside a macro call like LAYOUT_split_3x6_3(...)
 * respecting nested parentheses (e.g. LT(_NAV, KC_SPC), LCTL(KC_Z)).
 */
function splitBalancedArgs(argStr) {
    const args = [];
    let cur = '';
    let depth = 0;
    for (let i = 0; i < argStr.length; i++) {
        const ch = argStr[i];
        if (ch === '(') {
            depth++;
            cur += ch;
        } else if (ch === ')') {
            depth = Math.max(0, depth - 1);
            cur += ch;
        } else if (ch === ',' && depth === 0) {
            const trimmed = cur.trim();
            if (trimmed) args.push(trimmed);
            cur = '';
        } else {
            cur += ch;
        }
    }
    const last = cur.trim();
    if (last) args.push(last);
    return args;
}

/**
 * Find matching closing brace/paren index starting from the opening char index.
 */
function findMatchingDelimiter(str, openIdx, openCh, closeCh) {
    let depth = 0;
    for (let i = openIdx; i < str.length; i++) {
        if (str[i] === openCh) depth++;
        else if (str[i] === closeCh) {
            depth--;
            if (depth === 0) return i;
        }
    }
    return -1;
}

/**
 * Parse keymaps[][MATRIX_ROWS][MATRIX_COLS] = { ... }; from keymap.c
 */
function parseKeymapC(rawSource) {
    const clean = stripCComments(rawSource);

    // Extract custom macro aliases like #define GUI_A LGUI_T(KC_A)
    const aliases = {};
    for (const m of clean.matchAll(/^\s*#define\s+([A-Z0-9_]+)\s+([^\r\n]+)$/gm)) {
        const name = m[1];
        const val = m[2].trim();
        if (!name.startsWith('ERGOKEEB_') && !name.startsWith('VIAL_') && !name.startsWith('AUTO_MOUSE')) {
            aliases[name] = val;
        }
    }

    // Extract custom layer enum names if present
    const layerEnums = {};
    const enumMatch = clean.match(/enum\s+\w*layers\w*\s*\{([^}]+)\}/i);
    if (enumMatch) {
        let idx = 0;
        for (const item of enumMatch[1].split(',')) {
            const t = item.trim();
            if (!t) continue;
            const eq = t.split('=');
            const name = eq[0].trim();
            if (eq[1] !== undefined) idx = parseInt(eq[1].trim(), 10);
            if (Number.isFinite(idx)) {
                layerEnums[idx] = name;
                idx++;
            }
        }
    }

    // Locate keymaps array declaration
    const kmMatch = clean.match(/keymaps\s*\[\s*\]\s*\[\s*MATRIX_ROWS\s*\]\s*\[\s*MATRIX_COLS\s*\]\s*=\s*\{/);
    if (!kmMatch) {
        return { layoutMacro: null, layers: [], aliases, layerEnums };
    }

    const openBrace = kmMatch.index + kmMatch[0].length - 1;
    const closeBrace = findMatchingDelimiter(clean, openBrace, '{', '}');
    if (closeBrace === -1) {
        return { layoutMacro: null, layers: [], aliases, layerEnums };
    }

    const body = clean.slice(openBrace + 1, closeBrace);
    const layers = [];
    let detectedMacro = null;

    // Scan each layer entry: optional [LAYER_KEY] = LAYOUT_xxx(...)
    let pos = 0;
    let autoIndex = 0;
    while (pos < body.length) {
        const sub = body.slice(pos);
        const entryMatch = sub.match(/(?:\[\s*([^\]]+)\s*\]\s*=\s*)?([A-Z0-9_]*LAYOUT[A-Z0-9_]*)\s*\(/i);
        if (!entryMatch) break;

        const keyExpr = entryMatch[1] ? entryMatch[1].trim() : String(autoIndex);
        const macroName = entryMatch[2].trim();
        if (!detectedMacro) detectedMacro = macroName;

        const openParenIdx = pos + entryMatch.index + entryMatch[0].length - 1;
        const closeParenIdx = findMatchingDelimiter(body, openParenIdx, '(', ')');
        if (closeParenIdx === -1) break;

        const argsStr = body.slice(openParenIdx + 1, closeParenIdx);
        const keycodes = splitBalancedArgs(argsStr);

        layers.push({
            index: autoIndex,
            key: keyExpr,
            label: keyExpr.replace(/^_/, ''),
            macro: macroName,
            keycodes,
        });

        autoIndex++;
        pos = closeParenIdx + 1;
    }

    return { layoutMacro: detectedMacro, layers, aliases, layerEnums };
}

function readKeyboardLayoutAndKeymap(repoRoot, keyboard, keymap) {
    const paths = resolveKeyboardPaths(repoRoot, keyboard, keymap);
    const j = paths.mergedJson || {};
    const layoutsObj = j.layouts || {};
    const layoutNames = Object.keys(layoutsObj);

    const keymapRaw = fs.existsSync(paths.keymapCPath) ? fs.readFileSync(paths.keymapCPath, 'utf8') : '';
    const parsedKm = parseKeymapC(keymapRaw);

    // Pick layout matching keymap macro, or first available layout
    const activeLayoutName =
        (parsedKm.layoutMacro && layoutsObj[parsedKm.layoutMacro] && parsedKm.layoutMacro) ||
        layoutNames[0] ||
        'LAYOUT';

    const physicalKeys = (layoutsObj[activeLayoutName]?.layout || []).map((k, idx) => ({
        index: idx,
        matrix: k.matrix || [0, 0],
        x: Number(k.x ?? 0),
        y: Number(k.y ?? 0),
        w: Number(k.w ?? 1),
        h: Number(k.h ?? 1),
        r: k.r !== undefined ? Number(k.r) : 0,
        rx: k.rx !== undefined ? Number(k.rx) : undefined,
        ry: k.ry !== undefined ? Number(k.ry) : undefined,
    }));

    // Read vial custom keycodes if present
    let customKeycodes = [];
    if (fs.existsSync(paths.vialJsonPath)) {
        try {
            const vj = readJsonc(paths.vialJsonPath);
            if (Array.isArray(vj?.customKeycodes)) {
                customKeycodes = vj.customKeycodes;
            }
        } catch {
            // ignore
        }
    }

    return {
        keyboard: paths.keyboard,
        keymap: paths.keymap,
        keymapCPath: paths.keymapCPath,
        layoutName: activeLayoutName,
        layoutNames,
        physicalKeys,
        layers: parsedKm.layers,
        aliases: parsedKm.aliases,
        customKeycodes,
    };
}

function formatLayerBlock(layer, keyCount, physicalKeys) {
    const macro = layer.macro || 'LAYOUT';
    const codes = layer.keycodes || [];

    // Group visually by rounded physical row (y coordinate) for clean readable C formatting!
    const rows = new Map();
    for (let i = 0; i < codes.length; i++) {
        const yBucket = physicalKeys && physicalKeys[i] ? Math.round(physicalKeys[i].y) : Math.floor(i / 12);
        if (!rows.has(yBucket)) rows.set(yBucket, []);
        rows.get(yBucket).push(codes[i]);
    }

    const rowLines = Array.from(rows.values()).map((rowCodes) =>
        '        ' + rowCodes.map((c) => c.padEnd(11, ' ')).join(', ').trimEnd()
    );

    const headerKey = layer.key ? `[${layer.key}] = ` : '';
    return `    /* ${layer.index} ${layer.label || ''} */\n    ${headerKey}${macro}(\n${rowLines.join(',\n')}\n    )`;
}

function saveKeyboardLayoutAndKeymap(repoRoot, keyboard, keymap, payload) {
    const paths = resolveKeyboardPaths(repoRoot, keyboard, keymap);

    // 1. Update physical layout in keyboard.json if provided
    if (Array.isArray(payload.physicalKeys) && payload.layoutName && fs.existsSync(paths.editableKeyboardJsonPath)) {
        const kbJson = readJsonc(paths.editableKeyboardJsonPath) || {};
        if (kbJson.layouts && kbJson.layouts[payload.layoutName]) {
            kbJson.layouts[payload.layoutName].layout = payload.physicalKeys.map((k) => {
                const entry = {
                    matrix: [Number(k.matrix[0]), Number(k.matrix[1])],
                    x: Number(k.x),
                    y: Number(k.y),
                };
                if (k.w && Number(k.w) !== 1) entry.w = Number(k.w);
                if (k.h && Number(k.h) !== 1) entry.h = Number(k.h);
                if (k.r) entry.r = Number(k.r);
                if (k.rx !== undefined && k.rx !== null && k.rx !== '') entry.rx = Number(k.rx);
                if (k.ry !== undefined && k.ry !== null && k.ry !== '') entry.ry = Number(k.ry);
                return entry;
            });
            fs.writeFileSync(paths.editableKeyboardJsonPath, JSON.stringify(kbJson, null, 4) + '\n', 'utf8');
        }
    }

    // 2. Update keymaps[][MATRIX_ROWS][MATRIX_COLS] in keymap.c cleanly
    if (Array.isArray(payload.layers) && fs.existsSync(paths.keymapCPath)) {
        const raw = fs.readFileSync(paths.keymapCPath, 'utf8');
        const kmDeclMatch = raw.match(/const\s+uint16_t\s+PROGMEM\s+keymaps\s*\[\s*\]\s*\[\s*MATRIX_ROWS\s*\]\s*\[\s*MATRIX_COLS\s*\]\s*=\s*\{/);
        if (!kmDeclMatch) {
            throw new Error('Could not locate keymaps[][MATRIX_ROWS][MATRIX_COLS] declaration in keymap.c');
        }
        const openBraceIdx = kmDeclMatch.index + kmDeclMatch[0].length - 1;
        // Find matching closing brace accounting for C comments
        let depth = 0;
        let closeBraceIdx = -1;
        let i = openBraceIdx;
        while (i < raw.length) {
            if (raw[i] === '/' && raw[i + 1] === '/') {
                while (i < raw.length && raw[i] !== '\n') i++;
                continue;
            }
            if (raw[i] === '/' && raw[i + 1] === '*') {
                i += 2;
                while (i < raw.length && !(raw[i] === '*' && raw[i + 1] === '/')) i++;
                i += 2;
                continue;
            }
            if (raw[i] === '{') depth++;
            else if (raw[i] === '}') {
                depth--;
                if (depth === 0) {
                    closeBraceIdx = i;
                    break;
                }
            }
            i++;
        }
        if (closeBraceIdx === -1) {
            throw new Error('Unbalanced braces in keymap.c keymaps array');
        }

        // Validate keycodes aren't injecting dangerous syntax
        for (const layer of payload.layers) {
            for (const kc of layer.keycodes || []) {
                if (!/^[A-Za-z0-9_(),\s|+-]+$/.test(kc)) {
                    throw new Error(`Invalid keycode token: "${kc}"`);
                }
            }
        }

        const formattedLayers = payload.layers.map((layer) =>
            formatLayerBlock(layer, (layer.keycodes || []).length, payload.physicalKeys)
        );
        const newBlock = `{\n${formattedLayers.join(',\n\n')}\n}`;
        const updatedRaw = raw.slice(0, openBraceIdx) + newBlock + raw.slice(closeBraceIdx + 1);
        fs.writeFileSync(paths.keymapCPath, updatedRaw, 'utf8');
    }

    return readKeyboardLayoutAndKeymap(repoRoot, keyboard, keymap);
}

module.exports = {
    parseKeymapC,
    readKeyboardLayoutAndKeymap,
    saveKeyboardLayoutAndKeymap,
};
