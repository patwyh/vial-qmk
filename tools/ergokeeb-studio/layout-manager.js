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

function round3(n) {
    return Math.round(Number(n) * 1000) / 1000;
}

function detectMatrixBounds(paths, physicalKeys = []) {
    const j = paths.mergedJson || {};
    const isSplit = Boolean(j.split?.enabled);
    let rows = 0;
    let cols = 0;

    if (Array.isArray(j.matrix_pins?.direct) && j.matrix_pins.direct.length > 0) {
        const rightDirect = Array.isArray(j.split?.matrix_pins?.right?.direct) ? j.split.matrix_pins.right.direct : [];
        const perHalfRows = Math.max(j.matrix_pins.direct.length, rightDirect.length);
        rows = isSplit ? perHalfRows * 2 : perHalfRows;
        cols = Math.max(
            ...j.matrix_pins.direct.map((r) => (Array.isArray(r) ? r.length : 0)),
            ...rightDirect.map((r) => (Array.isArray(r) ? r.length : 0))
        );
    } else if (Array.isArray(j.matrix_pins?.rows) && Array.isArray(j.matrix_pins?.cols)) {
        const rightRows = Array.isArray(j.split?.matrix_pins?.right?.rows) ? j.split.matrix_pins.right.rows : [];
        const rightCols = Array.isArray(j.split?.matrix_pins?.right?.cols) ? j.split.matrix_pins.right.cols : [];
        const perHalfRows = Math.max(j.matrix_pins.rows.length, rightRows.length);
        rows = isSplit ? perHalfRows * 2 : perHalfRows;
        cols = Math.max(j.matrix_pins.cols.length, rightCols.length);
    }

    if ((!rows || !cols) && fs.existsSync(paths.configHPath)) {
        const cfg = fs.readFileSync(paths.configHPath, 'utf8');
        if (!rows) {
            const mr = cfg.match(/^\s*#define\s+MATRIX_ROWS\s+(\d+)/m);
            if (mr) rows = Number(mr[1]);
        }
        if (!cols) {
            const mc = cfg.match(/^\s*#define\s+MATRIX_COLS\s+(\d+)/m);
            if (mc) cols = Number(mc[1]);
        }
    }

    if ((!rows || !cols) && fs.existsSync(paths.vialJsonPath)) {
        try {
            const vj = readJsonc(paths.vialJsonPath);
            if (!rows && Number(vj?.matrix?.rows)) rows = Number(vj.matrix.rows);
            if (!cols && Number(vj?.matrix?.cols)) cols = Number(vj.matrix.cols);
        } catch {
            // ignore
        }
    }

    for (const k of physicalKeys) {
        const r = Number(k.matrix?.[0] ?? 0);
        const c = Number(k.matrix?.[1] ?? 0);
        if (r + 1 > rows) rows = r + 1;
        if (c + 1 > cols) cols = c + 1;
    }

    return { matrixRows: rows || 4, matrixCols: cols || 6 };
}

/**
 * Convert studio physicalKeys array into valid KLE rows for vial.json layouts.keymap,
 * preserving any existing rotary encoder items.
 */
function buildVialKeymapFromPhysicalKeys(physicalKeys, existingKeymap = []) {
    const encoderItems = [];
    if (Array.isArray(existingKeymap)) {
        for (const row of existingKeymap) {
            if (!Array.isArray(row)) continue;
            for (let i = 0; i < row.length; i++) {
                const item = row[i];
                if (typeof item === 'string' && /\n+e\s*$/i.test(item)) {
                    const prev = i > 0 && typeof row[i - 1] === 'object' ? row[i - 1] : null;
                    encoderItems.push(prev ? [prev, item] : [item]);
                }
            }
        }
    }

    const straight = [];
    const rotated = [];
    for (const k of physicalKeys || []) {
        const entry = {
            matrix: [Number(k.matrix?.[0] ?? 0), Number(k.matrix?.[1] ?? 0)],
            x: round3(k.x ?? 0),
            y: round3(k.y ?? 0),
            w: round3(k.w || 1),
            h: round3(k.h || 1),
            r: round3(k.r || 0),
            rx: k.rx !== undefined && k.rx !== null && k.rx !== '' ? round3(k.rx) : undefined,
            ry: k.ry !== undefined && k.ry !== null && k.ry !== '' ? round3(k.ry) : undefined,
        };
        if (entry.r) rotated.push(entry);
        else straight.push(entry);
    }

    // Group non-rotated keys by y (within 0.001)
    const rowBuckets = [];
    const sortedStraight = [...straight].sort((a, b) => (a.y - b.y) || (a.x - b.x));
    for (const k of sortedStraight) {
        let bucket = rowBuckets.find((b) => Math.abs(b.y - k.y) < 0.001);
        if (!bucket) {
            bucket = { y: k.y, keys: [] };
            rowBuckets.push(bucket);
        }
        bucket.keys.push(k);
    }

    const kleRows = [];
    let expectedY = 0;
    for (const bucket of rowBuckets) {
        bucket.keys.sort((a, b) => a.x - b.x);
        const rowOut = [];
        let curX = 0;
        let firstInRow = true;

        for (const k of bucket.keys) {
            const props = {};
            if (firstInRow) {
                const dy = round3(k.y - expectedY);
                if (dy !== 0) props.y = dy;
                firstInRow = false;
            }
            const dx = round3(k.x - curX);
            if (dx !== 0) props.x = dx;
            if (k.w !== 1) props.w = k.w;
            if (k.h !== 1) props.h = k.h;
            if (Object.keys(props).length > 0) rowOut.push(props);
            rowOut.push(`${k.matrix[0]},${k.matrix[1]}`);
            curX = round3(k.x + k.w);
        }
        kleRows.push(rowOut);
        expectedY = round3(bucket.y + 1);
    }

    // Emit rotated keys cleanly in their own KLE rows
    for (const k of rotated) {
        const hasExplicitOrigin = k.rx !== undefined && k.ry !== undefined;
        const rx = hasExplicitOrigin ? k.rx : round3(k.x + k.w / 2);
        const ry = hasExplicitOrigin ? k.ry : round3(k.y + k.h / 2);
        const props = {
            r: k.r,
            rx,
            ry,
            x: round3(k.x - rx),
            y: round3(k.y - ry),
        };
        if (k.w !== 1) props.w = k.w;
        if (k.h !== 1) props.h = k.h;
        kleRows.push([props, `${k.matrix[0]},${k.matrix[1]}`]);
    }

    for (const encRow of encoderItems) {
        kleRows.push(encRow);
    }

    return kleRows;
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

    const { matrixRows, matrixCols } = detectMatrixBounds(paths, physicalKeys);

    return {
        keyboard: paths.keyboard,
        keymap: paths.keymap,
        keymapCPath: paths.keymapCPath,
        layoutName: activeLayoutName,
        layoutNames,
        matrixRows,
        matrixCols,
        hasVialJson: fs.existsSync(paths.vialJsonPath),
        physicalKeys,
        layers: parsedKm.layers,
        aliases: parsedKm.aliases,
        customKeycodes,
    };
}

function formatLayerBlock(layer, keyCount, physicalKeys) {
    const macro = layer.macro || 'LAYOUT';
    const codes = layer.keycodes || [];

    // Sequential line breaking strictly preserving 0..N-1 positional order!
    const lines = [];
    let currentLine = [];
    let prevBucket = null;
    for (let i = 0; i < codes.length; i++) {
        const bucket = physicalKeys && physicalKeys[i] ? Math.round(Number(physicalKeys[i].y || 0)) : Math.floor(i / 12);
        if (currentLine.length > 0 && (bucket !== prevBucket || currentLine.length >= 12)) {
            lines.push(currentLine);
            currentLine = [];
        }
        currentLine.push(codes[i]);
        prevBucket = bucket;
    }
    if (currentLine.length > 0) lines.push(currentLine);

    const rowLines = lines.map((rowCodes) =>
        '        ' + rowCodes.map((c) => c.padEnd(11, ' ')).join(', ').trimEnd()
    );

    const headerKey = layer.key ? `[${layer.key}] = ` : '';
    return `    /* ${layer.index} ${layer.label || ''} */\n    ${headerKey}${macro}(\n${rowLines.join(',\n')}\n    )`;
}

function saveKeyboardLayoutAndKeymap(repoRoot, keyboard, keymap, payload) {
    const paths = resolveKeyboardPaths(repoRoot, keyboard, keymap);

    const physKeys = Array.isArray(payload.physicalKeys) ? payload.physicalKeys : null;
    if (physKeys) {
        if (physKeys.length < 1) {
            throw new Error('Layout must contain at least 1 key.');
        }
        const seenMatrix = new Map();
        for (let i = 0; i < physKeys.length; i++) {
            const k = physKeys[i];
            const r = Number(k?.matrix?.[0]);
            const c = Number(k?.matrix?.[1]);
            if (!Number.isInteger(r) || r < 0 || !Number.isInteger(c) || c < 0) {
                throw new Error(`Invalid matrix position on Key #${i}: [${k?.matrix?.[0]}, ${k?.matrix?.[1]}] (must be non-negative integers).`);
            }
            const mKey = `${r},${c}`;
            if (seenMatrix.has(mKey)) {
                throw new Error(`Duplicate matrix position [${r}, ${c}] on Key #${seenMatrix.get(mKey)} and Key #${i}.`);
            }
            seenMatrix.set(mKey, i);
        }
    }

    // Normalize layer keycode counts to match physicalKeys.length exactly
    const targetCount = physKeys ? physKeys.length : null;
    const normalizedLayers = Array.isArray(payload.layers)
        ? payload.layers.map((layer, layerIdx) => {
            let codes = Array.isArray(layer.keycodes) ? [...layer.keycodes] : [];
            if (targetCount !== null) {
                if (codes.length < targetCount) {
                    const padToken = layerIdx === 0 ? 'KC_NO' : '_______';
                    codes = codes.concat(Array(targetCount - codes.length).fill(padToken));
                } else if (codes.length > targetCount) {
                    codes = codes.slice(0, targetCount);
                }
            }
            return { ...layer, keycodes: codes };
        })
        : null;

    // 1. Update physical layout in keyboard.json if provided
    if (physKeys && payload.layoutName && fs.existsSync(paths.editableKeyboardJsonPath)) {
        const kbJson = readJsonc(paths.editableKeyboardJsonPath) || {};
        kbJson.layouts = kbJson.layouts || {};
        kbJson.layouts[payload.layoutName] = kbJson.layouts[payload.layoutName] || {};
        kbJson.layouts[payload.layoutName].layout = physKeys.map((k) => {
            const entry = {
                matrix: [Number(k.matrix[0]), Number(k.matrix[1])],
                x: round3(k.x),
                y: round3(k.y),
            };
            if (k.w && Number(k.w) !== 1) entry.w = round3(k.w);
            if (k.h && Number(k.h) !== 1) entry.h = round3(k.h);
            if (k.r) entry.r = round3(k.r);
            if (k.rx !== undefined && k.rx !== null && k.rx !== '') entry.rx = round3(k.rx);
            if (k.ry !== undefined && k.ry !== null && k.ry !== '') entry.ry = round3(k.ry);
            return entry;
        });
        fs.writeFileSync(paths.editableKeyboardJsonPath, JSON.stringify(kbJson, null, 4) + '\n', 'utf8');
    }

    // 2. Update keymaps[][MATRIX_ROWS][MATRIX_COLS] in keymap.c cleanly
    if (normalizedLayers && fs.existsSync(paths.keymapCPath)) {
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
        for (const layer of normalizedLayers) {
            for (const kc of layer.keycodes || []) {
                if (!/^[A-Za-z0-9_(),\s|+-]+$/.test(kc)) {
                    throw new Error(`Invalid keycode token: "${kc}"`);
                }
            }
        }

        const formattedLayers = normalizedLayers.map((layer) =>
            formatLayerBlock(layer, (layer.keycodes || []).length, physKeys)
        );
        const newBlock = `{\n${formattedLayers.join(',\n\n')}\n}`;
        const updatedRaw = raw.slice(0, openBraceIdx) + newBlock + raw.slice(closeBraceIdx + 1);
        fs.writeFileSync(paths.keymapCPath, updatedRaw, 'utf8');
    }

    // 3. Optionally sync vial.json physical keymap & matrix bounds
    if (payload.syncVialJson && physKeys && fs.existsSync(paths.vialJsonPath)) {
        const vj = readJsonc(paths.vialJsonPath) || {};
        const existingKeymap = vj.layouts?.keymap || [];
        vj.layouts = vj.layouts || {};
        delete vj.layouts.labels;
        vj.layouts.keymap = buildVialKeymapFromPhysicalKeys(physKeys, existingKeymap);

        const { matrixRows, matrixCols } = detectMatrixBounds(paths, physKeys);
        let maxR = 0;
        let maxC = 0;
        for (const k of physKeys) {
            maxR = Math.max(maxR, Number(k.matrix[0]) + 1);
            maxC = Math.max(maxC, Number(k.matrix[1]) + 1);
        }
        vj.matrix = {
            rows: Math.max(Number(vj.matrix?.rows || 0), matrixRows, maxR),
            cols: Math.max(Number(vj.matrix?.cols || 0), matrixCols, maxC),
        };
        fs.writeFileSync(paths.vialJsonPath, JSON.stringify(vj, null, 4) + '\n', 'utf8');
    }

    return readKeyboardLayoutAndKeymap(repoRoot, keyboard, keymap);
}

module.exports = {
    parseKeymapC,
    buildVialKeymapFromPhysicalKeys,
    readKeyboardLayoutAndKeymap,
    saveKeyboardLayoutAndKeymap,
};
