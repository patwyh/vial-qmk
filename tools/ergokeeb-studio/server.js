// ErgoKeeb Firmware Studio - Local Backend Server
// Zero-dependency Node.js server for multi-keyboard config, cloning, MCU pinout,
// display management, layout editing, C testing, QMK Vial compilation, and RP2040 flashing.

const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { spawn, execFile } = require('child_process');

const {
    DEFAULT_KEYBOARD,
    DEFAULT_KEYMAP,
    discoverAllKeyboards,
    loadOrSynthesizeSettings,
    autoAssignUniqueIds,
    cloneKeyboard,
    renameKeyboard,
    deleteKeyboard,
    resolveKeyboardPaths,
} = require('./keyboard-manager');
const { previewGeneratedFiles, detectPointingMode, applySettingsToKeyboard } = require('./config-generator');
const { readPinConfiguration, savePinConfiguration } = require('./pins-manager');
const { readDisplayConfig, saveDisplayConfig, uploadDisplayMedia, updateDisplayMediaConfig, removeDisplayMedia } = require('./display-manager');
const { readKeyboardLayoutAndKeymap, saveKeyboardLayoutAndKeymap } = require('./layout-manager');
const {
    savePrefs: saveBackupPrefs,
    getBackupStatus,
    fetchFromRemote,
    runGitHubBackup,
    inspectCommit,
    restoreFromCommit,
} = require('./backup-manager');
const {
    saveAiConfig,
    getPublicAiConfig,
    extractKeyboardGuideSpec,
    generateQuickSetupGuide,
    renderPrintableGuideHtml,
    getSavedGuide,
    saveGuideToKeyboard,
} = require('./guide-manager');
const {
    getFirmwareManifest,
    markArtifactAsLatest,
    promoteHistoryToLatest,
    deleteHistoryEntry,
    publishManualForKeyboard,
    removeManualForKeyboard,
    removeLatestRelease,
    uploadLatestToConfigurator,
} = require('./firmware-publisher');
const {
    getPublicConfig: getAnalyticsConfig,
    saveConfig: saveAnalyticsConfig,
    recordLocalEvent: recordLocalAnalyticsEvent,
    computeLocalSummary: computeLocalAnalyticsSummary,
    exportLocalCsv: exportLocalAnalyticsCsv,
    resetLocalStats: resetLocalAnalyticsStats,
    checkRemoteHealth: checkRemoteAnalyticsHealth,
    fetchRemoteSummary: fetchRemoteAnalyticsSummary,
    fetchRemoteCsv: fetchRemoteAnalyticsCsv,
    resetRemoteStats: resetRemoteAnalyticsStats,
} = require('./analytics-manager');

const PORT = Number(process.env.PORT || 4173);
const REPO_ROOT = path.resolve(__dirname, '..', '..');
const PUBLIC_DIR = path.join(__dirname, 'public');
const CUSTOMER_WEBHID_DIR = path.join(REPO_ROOT, 'public-configurator');
const QMK_MSYS_BASH = 'C:\\QMK_MSYS\\usr\\bin\\bash.exe';
const MINGW_GCC = 'C:\\QMK_MSYS\\mingw64\\bin\\gcc.exe';

const MIME_TYPES = {
    '.html': 'text/html; charset=utf-8',
    '.md': 'text/markdown; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.js': 'application/javascript; charset=utf-8',
    '.json': 'application/json; charset=utf-8',
    '.svg': 'image/svg+xml',
    '.png': 'image/png',
    '.ico': 'image/x-icon',
};

const buildState = {
    running: false,
    id: 0,
    keyboard: DEFAULT_KEYBOARD,
    keymap: DEFAULT_KEYMAP,
    startedAt: null,
    finishedAt: null,
    exitCode: null,
    status: 'idle',
    logs: [],
    history: [],
    process: null,
};

const sseClients = new Set();

function broadcastEvent(event, data) {
    const payload = `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
    for (const res of sseClients) {
        try {
            res.write(payload);
        } catch {
            sseClients.delete(res);
        }
    }
}

function stripAnsi(str) {
    return str.replace(/\x1B\[[0-?]*[ -/]*[@-~]/g, '');
}

function sendJson(res, statusCode, obj) {
    const body = JSON.stringify(obj);
    res.writeHead(statusCode, {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
    });
    res.end(body);
}

function readJsonBody(req) {
    return new Promise((resolve, reject) => {
        let data = '';
        req.on('data', (chunk) => {
            data += chunk;
            if (data.length > 8 * 1024 * 1024) {
                reject(new Error('Request body too large'));
            }
        });
        req.on('end', () => {
            if (!data.trim()) return resolve({});
            try {
                resolve(JSON.parse(data));
            } catch {
                reject(new Error('Invalid JSON payload'));
            }
        });
        req.on('error', reject);
    });
}

function sanitizeTarget(keyboard, keymap) {
    const kb = String(keyboard || DEFAULT_KEYBOARD).trim();
    const km = String(keymap || DEFAULT_KEYMAP).trim();
    if (!/^[a-zA-Z0-9_/-]+$/.test(kb) || kb.includes('..') || !kb.startsWith('ergokeeb/')) {
        throw new Error('Invalid keyboard identifier (must start with ergokeeb/)');
    }
    if (!/^[a-zA-Z0-9_-]+$/.test(km) || km.includes('..')) {
        throw new Error('Invalid keymap identifier');
    }
    return { kb, km };
}

function listUf2Artifacts(activeKeyboard) {
    const safePrefix = String(activeKeyboard || DEFAULT_KEYBOARD).replace(/\//g, '_');
    const artifacts = [];
    for (const name of fs.readdirSync(REPO_ROOT)) {
        if (!name.toLowerCase().endsWith('.uf2')) continue;
        const fullPath = path.join(REPO_ROOT, name);
        const stat = fs.statSync(fullPath);
        if (!stat.isFile()) continue;

        const buf = fs.readFileSync(fullPath);
        const magic0 = buf.length >= 8 ? buf.readUInt32LE(0) : 0;
        const magic1 = buf.length >= 8 ? buf.readUInt32LE(4) : 0;
        const validUf2 = magic0 === 0x0a324655 && magic1 === 0x9e5d5157;
        const sha256 = crypto.createHash('sha256').update(buf).digest('hex');

        artifacts.push({
            filename: name,
            path: fullPath,
            sizeBytes: stat.size,
            modifiedAt: stat.mtime.toISOString(),
            validUf2,
            sha256Short: sha256.slice(0, 12),
            sha256,
            isTargetMatch: name.startsWith(safePrefix),
        });
    }

    artifacts.sort((a, b) => {
        if (a.isTargetMatch !== b.isTargetMatch) return a.isTargetMatch ? -1 : 1;
        return new Date(b.modifiedAt) - new Date(a.modifiedAt);
    });
    return artifacts;
}

function detectRp2040Drives() {
    return new Promise((resolve) => {
        if (process.platform !== 'win32') return resolve([]);

        // Fast native Windows scan (<5ms): check A:\ through Z:\ directly for INFO_UF2.TXT
        // Avoids slow PowerShell/WMI process spawning and detects hot-plugged RPI-RP2 drives immediately.
        const results = [];
        for (let code = 65; code <= 90; code++) {
            const letter = String.fromCharCode(code);
            // Skip A/B floppy letters to avoid legacy Windows delays
            if (letter === 'A' || letter === 'B') continue;
            const root = `${letter}:\\`;
            const infoPath = path.join(root, 'INFO_UF2.TXT');
            try {
                if (fs.existsSync(infoPath)) {
                    let infoText = '';
                    try {
                        infoText = fs.readFileSync(infoPath, 'utf8');
                    } catch {
                        // ignore read error
                    }
                    const boardMatch = infoText.match(/Board-ID:\s*([^\r\n]+)/i);
                    const modelMatch = infoText.match(/Model:\s*([^\r\n]+)/i);
                    results.push({
                        deviceId: `${letter}:`,
                        root,
                        volumeName: boardMatch ? boardMatch[1].trim() : 'RPI-RP2',
                        model: modelMatch ? modelMatch[1].trim() : 'RP2040 Bootloader',
                        hasInfoUf2: true,
                        infoUf2: infoText.trim(),
                    });
                }
            } catch {
                // Drive letter not mounted or unreadable
            }
        }
        resolve(results);
    });
}

function startFirmwareBuild(keyboard, keymap, clean, eeHandsSide = 'standard') {
    if (buildState.running) throw new Error('A firmware build is already in progress.');
    if (!fs.existsSync(QMK_MSYS_BASH)) throw new Error(`QMK MSYS bash not found at ${QMK_MSYS_BASH}`);

    const validSides = ['standard', 'left', 'right', 'both'];
    const sideMode = validSides.includes(eeHandsSide) ? eeHandsSide : 'standard';

    buildState.running = true;
    buildState.id += 1;
    buildState.keyboard = keyboard;
    buildState.keymap = keymap;
    buildState.eeHandsSide = sideMode;
    buildState.startedAt = new Date().toISOString();
    buildState.finishedAt = null;
    buildState.exitCode = null;
    buildState.status = 'running';
    buildState.logs = [];

    const safeName = keyboard.replace(/\//g, '_');
    const baseUf2 = `${safeName}_${keymap}.uf2`;
    const leftUf2 = `${safeName}_${keymap}_left.uf2`;
    const rightUf2 = `${safeName}_${keymap}_right.uf2`;
    const splitUtilObj = `.build/obj_${safeName}_${keymap}/quantum/split_common/split_util.o`;
    const splitUtilDep = `.build/obj_${safeName}_${keymap}/quantum/split_common/split_util.d`;
    const buildTargets = `.build/${safeName}_${keymap}.elf .build/${safeName}_${keymap}.bin .build/${safeName}_${keymap}.uf2`;
    const resetSplitObj = `rm -f "${splitUtilObj}" "${splitUtilDep}" ${buildTargets}`;

    const steps = [];
    if (clean) steps.push('qmk clean');
    if (sideMode === 'left') {
        steps.push(`${resetSplitObj} && qmk compile -j 0 -kb ${keyboard} -km ${keymap} -e EXTRAFLAGS=-DINIT_EE_HANDS_LEFT && cp -f "${baseUf2}" "${leftUf2}" && echo "EE_HANDS LEFT UF2 ready: ${leftUf2}"`);
    } else if (sideMode === 'right') {
        steps.push(`${resetSplitObj} && qmk compile -j 0 -kb ${keyboard} -km ${keymap} -e EXTRAFLAGS=-DINIT_EE_HANDS_RIGHT && cp -f "${baseUf2}" "${rightUf2}" && echo "EE_HANDS RIGHT UF2 ready: ${rightUf2}"`);
    } else if (sideMode === 'both') {
        steps.push(`echo "=== [1/2] Building EE_HANDS LEFT (${leftUf2}) ===" && ${resetSplitObj} && qmk compile -j 0 -kb ${keyboard} -km ${keymap} -e EXTRAFLAGS=-DINIT_EE_HANDS_LEFT && cp -f "${baseUf2}" "${leftUf2}"`);
        steps.push(`echo "=== [2/2] Building EE_HANDS RIGHT (${rightUf2}) ===" && ${resetSplitObj} && qmk compile -j 0 -kb ${keyboard} -km ${keymap} -e EXTRAFLAGS=-DINIT_EE_HANDS_RIGHT && cp -f "${baseUf2}" "${rightUf2}" && echo "EE_HANDS UF2s ready: ${leftUf2} and ${rightUf2}"`);
    } else {
        steps.push(`${resetSplitObj} && qmk compile -j 0 -kb ${keyboard} -km ${keymap}`);
    }
    const cmd = steps.join(' && ');

    const appendLog = (line, stream = 'stdout') => {
        const cleanLine = stripAnsi(line).replace(/\r/g, '');
        if (!cleanLine.trim()) return;
        const entry = { ts: new Date().toISOString(), stream, text: cleanLine };
        buildState.logs.push(entry);
        if (buildState.logs.length > 2000) buildState.logs.shift();
        broadcastEvent('log', entry);
    };

    broadcastEvent('status', {
        id: buildState.id,
        status: 'running',
        keyboard,
        keymap,
        eeHandsSide: sideMode,
        startedAt: buildState.startedAt,
        command: cmd,
    });
    appendLog(`$ ${cmd}`, 'meta');

    const child = spawn(QMK_MSYS_BASH, ['-lc', cmd], {
        cwd: REPO_ROOT,
        env: { ...process.env, MSYSTEM: 'MINGW64', CHERE_INVOKING: '1' },
        windowsHide: true,
    });
    buildState.process = child;

    const pipeLines = (streamObj, streamName) => {
        let buffer = '';
        streamObj.on('data', (chunk) => {
            buffer += chunk.toString('utf8');
            const parts = buffer.split('\n');
            buffer = parts.pop();
            for (const p of parts) appendLog(p, streamName);
        });
        streamObj.on('end', () => {
            if (buffer.trim()) appendLog(buffer, streamName);
        });
    };

    pipeLines(child.stdout, 'stdout');
    pipeLines(child.stderr, 'stderr');

    child.on('close', (code) => {
        buildState.running = false;
        buildState.process = null;
        buildState.exitCode = code;
        buildState.finishedAt = new Date().toISOString();
        buildState.status = code === 0 ? 'success' : 'error';

        const durationSec = Math.max(
            1,
            Math.round((new Date(buildState.finishedAt) - new Date(buildState.startedAt)) / 1000)
        );
        const record = {
            id: buildState.id,
            keyboard,
            keymap,
            clean: Boolean(clean),
            eeHandsSide: sideMode,
            status: buildState.status,
            exitCode: code,
            startedAt: buildState.startedAt,
            finishedAt: buildState.finishedAt,
            durationSec,
        };
        buildState.history.unshift(record);
        if (buildState.history.length > 20) buildState.history.pop();

        appendLog(
            code === 0 ? `Build succeeded in ${durationSec}s.` : `Build failed with exit code ${code} (${durationSec}s).`,
            code === 0 ? 'success' : 'error'
        );
        broadcastEvent('done', record);
    });

    child.on('error', (err) => {
        buildState.running = false;
        buildState.process = null;
        buildState.status = 'error';
        buildState.finishedAt = new Date().toISOString();
        appendLog(`Failed to spawn QMK MSYS: ${err.message}`, 'error');
        broadcastEvent('done', { id: buildState.id, status: 'error', error: err.message });
    });

    return { id: buildState.id, status: 'running', command: cmd };
}

function runScrollUnitTests(keyboard, keymap) {
    return new Promise((resolve) => {
        let testSrc;
        try {
            const paths = resolveKeyboardPaths(REPO_ROOT, keyboard, keymap);
            testSrc = path.join(paths.settingsDir, 'tests', 'test_trackball_scroll.c');
            if (!fs.existsSync(testSrc)) {
                // Fall back to canonical dual-trackball unit test suite (or any board with tests)
                testSrc = path.join(REPO_ROOT, 'keyboards', 'ergokeeb', 'rev4_1_trackball_dual', 'tests', 'test_trackball_scroll.c');
                if (!fs.existsSync(testSrc)) {
                    const ekDir = path.join(REPO_ROOT, 'keyboards', 'ergokeeb');
                    if (fs.existsSync(ekDir)) {
                        for (const entry of fs.readdirSync(ekDir, { withFileTypes: true })) {
                            if (!entry.isDirectory()) continue;
                            const candidate = path.join(ekDir, entry.name, 'tests', 'test_trackball_scroll.c');
                            if (fs.existsSync(candidate)) {
                                testSrc = candidate;
                                break;
                            }
                        }
                    }
                }
            }
        } catch (err) {
            return resolve({ ok: false, error: err.message, output: '', tests: [] });
        }

        const outExe = path.join(REPO_ROOT, '.build', 'test_trackball_scroll.exe');
        if (!fs.existsSync(testSrc)) {
            return resolve({ ok: false, error: `Unit test source not found: ${testSrc}`, output: '', tests: [] });
        }
        if (!fs.existsSync(MINGW_GCC)) {
            return resolve({ ok: false, error: `MinGW GCC not found at ${MINGW_GCC}`, output: '', tests: [] });
        }

        fs.mkdirSync(path.dirname(outExe), { recursive: true });
        const env = { ...process.env, PATH: `${path.dirname(MINGW_GCC)};${process.env.PATH || ''}` };

        execFile(
            MINGW_GCC,
            ['-Wall', '-Wextra', '-Werror', '-O2', testSrc, '-o', outExe, '-lm'],
            { cwd: REPO_ROOT, env, timeout: 15000, windowsHide: true },
            (compileErr, cStdout, cStderr) => {
                if (compileErr) {
                    return resolve({
                        ok: false,
                        phase: 'compile',
                        error: compileErr.message,
                        output: (cStdout + '\n' + cStderr).trim(),
                        tests: [],
                    });
                }

                execFile(outExe, [], { cwd: REPO_ROOT, env, timeout: 10000, windowsHide: true }, (runErr, rStdout, rStderr) => {
                    const combined = (rStdout + '\n' + rStderr).trim();
                    const tests = [];
                    for (const line of combined.split(/\r?\n/)) {
                        const m = line.match(/\[(PASS|FAIL)\]\s+(.+)/);
                        if (m) tests.push({ status: m[1], name: m[2].trim() });
                    }
                    resolve({
                        ok: !runErr,
                        phase: 'run',
                        error: runErr ? runErr.message : null,
                        output: combined,
                        tests,
                        ranAt: new Date().toISOString(),
                    });
                });
            }
        );
    });
}

async function handleApi(req, res, urlObj) {
    const pathname = urlObj.pathname;

    // GET /api/info
    if (req.method === 'GET' && pathname === '/api/info') {
        const boards = discoverAllKeyboards(REPO_ROOT);
        const resolvedDefault = boards.some((b) => b.keyboard === DEFAULT_KEYBOARD)
            ? DEFAULT_KEYBOARD
            : boards[0]?.keyboard || DEFAULT_KEYBOARD;
        return sendJson(res, 200, {
            brand: 'ErgoKeeb',
            appName: 'ErgoKeeb Firmware Studio',
            repoRoot: REPO_ROOT,
            defaultKeyboard: resolvedDefault,
            defaultKeymap: DEFAULT_KEYMAP,
            toolchain: {
                qmkMsysAvailable: fs.existsSync(QMK_MSYS_BASH),
                mingwGccAvailable: fs.existsSync(MINGW_GCC),
                qmkMsysPath: QMK_MSYS_BASH,
            },
            boards,
            build: {
                running: buildState.running,
                status: buildState.status,
                keyboard: buildState.keyboard,
                keymap: buildState.keymap,
                startedAt: buildState.startedAt,
                finishedAt: buildState.finishedAt,
                exitCode: buildState.exitCode,
                history: buildState.history,
            },
        });
    }

    // GET /api/boards
    if (req.method === 'GET' && pathname === '/api/boards') {
        return sendJson(res, 200, { boards: discoverAllKeyboards(REPO_ROOT) });
    }

    // POST /api/boards/assign-unique-ids
    if (req.method === 'POST' && pathname === '/api/boards/assign-unique-ids') {
        try {
            const result = autoAssignUniqueIds(REPO_ROOT);
            return sendJson(res, 200, {
                ok: true,
                ...result,
                boards: discoverAllKeyboards(REPO_ROOT),
            });
        } catch (err) {
            return sendJson(res, 500, { error: err.message });
        }
    }

    // POST /api/boards/clone
    if (req.method === 'POST' && pathname === '/api/boards/clone') {
        try {
            const body = await readJsonBody(req);
            const cloned = cloneKeyboard(REPO_ROOT, body);
            return sendJson(res, 201, {
                ok: true,
                cloned,
                boards: discoverAllKeyboards(REPO_ROOT),
            });
        } catch (err) {
            return sendJson(res, 400, { error: err.message });
        }
    }

    // POST /api/boards/rename
    if (req.method === 'POST' && pathname === '/api/boards/rename') {
        try {
            const body = await readJsonBody(req);
            const renamed = renameKeyboard(REPO_ROOT, body);
            return sendJson(res, 200, {
                ok: true,
                renamed,
                boards: discoverAllKeyboards(REPO_ROOT),
            });
        } catch (err) {
            return sendJson(res, 400, { error: err.message });
        }
    }

    // POST /api/boards/delete
    if (req.method === 'POST' && pathname === '/api/boards/delete') {
        try {
            const body = await readJsonBody(req);
            const deleted = deleteKeyboard(REPO_ROOT, body);
            return sendJson(res, 200, {
                ok: true,
                deleted,
                boards: discoverAllKeyboards(REPO_ROOT),
            });
        } catch (err) {
            return sendJson(res, 400, { error: err.message });
        }
    }

    // GET /api/settings
    if (req.method === 'GET' && pathname === '/api/settings') {
        try {
            const { kb, km } = sanitizeTarget(urlObj.searchParams.get('keyboard'), urlObj.searchParams.get('keymap'));
            const { paths, settings } = loadOrSynthesizeSettings(REPO_ROOT, kb, km);
            const configText = fs.existsSync(paths.configHPath) ? fs.readFileSync(paths.configHPath, 'utf8') : '';
            const previews = previewGeneratedFiles(settings, detectPointingMode(configText));
            return sendJson(res, 200, {
                keyboard: paths.keyboard,
                keymap: paths.keymap,
                availableKeymaps: paths.availableKeymaps,
                managed: fs.existsSync(paths.settingsPath),
                settings,
                previews,
            });
        } catch (err) {
            return sendJson(res, 404, { error: err.message });
        }
    }

    // PUT /api/settings
    if (req.method === 'PUT' && pathname === '/api/settings') {
        try {
            const body = await readJsonBody(req);
            const { kb, km } = sanitizeTarget(body.keyboard, body.keymap);
            if (!body.settings || typeof body.settings !== 'object') {
                return sendJson(res, 400, { error: 'Missing settings object' });
            }
            const previews = applySettingsToKeyboard(REPO_ROOT, kb, km, body.settings);
            const boards = discoverAllKeyboards(REPO_ROOT);
            return sendJson(res, 200, {
                ok: true,
                keyboard: kb,
                keymap: km,
                settings: body.settings,
                previews,
                boards,
                savedAt: new Date().toISOString(),
            });
        } catch (err) {
            return sendJson(res, 400, { error: err.message });
        }
    }

    // POST /api/preview
    if (req.method === 'POST' && pathname === '/api/preview') {
        try {
            const body = await readJsonBody(req);
            let pointingMode = 'combined';
            if (body.keyboard) {
                try {
                    const { kb, km } = sanitizeTarget(body.keyboard, body.keymap);
                    const p = resolveKeyboardPaths(REPO_ROOT, kb, km);
                    if (fs.existsSync(p.configHPath)) {
                        pointingMode = detectPointingMode(fs.readFileSync(p.configHPath, 'utf8'));
                    }
                } catch {
                    // keep default combined mode for preview
                }
            }
            const previews = previewGeneratedFiles(body.settings || {}, pointingMode);
            return sendJson(res, 200, { previews });
        } catch (err) {
            return sendJson(res, 400, { error: err.message });
        }
    }

    // GET /api/pins
    if (req.method === 'GET' && pathname === '/api/pins') {
        try {
            const { kb, km } = sanitizeTarget(urlObj.searchParams.get('keyboard'), urlObj.searchParams.get('keymap'));
            const pinConfig = readPinConfiguration(REPO_ROOT, kb, km);
            return sendJson(res, 200, pinConfig);
        } catch (err) {
            return sendJson(res, 400, { error: err.message });
        }
    }

    // PUT /api/pins
    if (req.method === 'PUT' && pathname === '/api/pins') {
        try {
            const body = await readJsonBody(req);
            const { kb, km } = sanitizeTarget(body.keyboard, body.keymap);
            const updated = savePinConfiguration(REPO_ROOT, kb, km, body);
            return sendJson(res, 200, { ok: true, ...updated, savedAt: new Date().toISOString() });
        } catch (err) {
            return sendJson(res, 400, { error: err.message });
        }
    }

    // GET /api/display
    if (req.method === 'GET' && pathname === '/api/display') {
        try {
            const { kb, km } = sanitizeTarget(urlObj.searchParams.get('keyboard'), urlObj.searchParams.get('keymap'));
            const dispConfig = readDisplayConfig(REPO_ROOT, kb, km);
            return sendJson(res, 200, dispConfig);
        } catch (err) {
            return sendJson(res, 400, { error: err.message });
        }
    }

    // PUT /api/display
    if (req.method === 'PUT' && pathname === '/api/display') {
        try {
            const body = await readJsonBody(req);
            const { kb, km } = sanitizeTarget(body.keyboard, body.keymap);
            const updated = saveDisplayConfig(REPO_ROOT, kb, km, body);
            return sendJson(res, 200, { ok: true, ...updated, savedAt: new Date().toISOString() });
        } catch (err) {
            return sendJson(res, 400, { error: err.message });
        }
    }

    // POST /api/display/media
    if (req.method === 'POST' && pathname === '/api/display/media') {
        try {
            const body = await readJsonBody(req);
            const { kb, km } = sanitizeTarget(body.keyboard, body.keymap);
            const updated = await uploadDisplayMedia(REPO_ROOT, kb, km, body);
            return sendJson(res, 200, { ok: true, ...updated, savedAt: new Date().toISOString() });
        } catch (err) {
            return sendJson(res, 400, { error: err.message });
        }
    }

    // PUT /api/display/media/config
    if (req.method === 'PUT' && pathname === '/api/display/media/config') {
        try {
            const body = await readJsonBody(req);
            const { kb, km } = sanitizeTarget(body.keyboard, body.keymap);
            const updated = updateDisplayMediaConfig(REPO_ROOT, kb, km, body);
            return sendJson(res, 200, { ok: true, ...updated, savedAt: new Date().toISOString() });
        } catch (err) {
            return sendJson(res, 400, { error: err.message });
        }
    }

    // DELETE /api/display/media
    if (req.method === 'DELETE' && pathname === '/api/display/media') {
        try {
            const { kb, km } = sanitizeTarget(urlObj.searchParams.get('keyboard'), urlObj.searchParams.get('keymap'));
            const itemId = urlObj.searchParams.get('id') || null;
            const updated = removeDisplayMedia(REPO_ROOT, kb, km, itemId);
            return sendJson(res, 200, { ok: true, ...updated, savedAt: new Date().toISOString() });
        } catch (err) {
            return sendJson(res, 400, { error: err.message });
        }
    }

    // GET /api/layout
    if (req.method === 'GET' && pathname === '/api/layout') {
        try {
            const { kb, km } = sanitizeTarget(urlObj.searchParams.get('keyboard'), urlObj.searchParams.get('keymap'));
            const layoutData = readKeyboardLayoutAndKeymap(REPO_ROOT, kb, km);
            return sendJson(res, 200, layoutData);
        } catch (err) {
            return sendJson(res, 400, { error: err.message });
        }
    }

    // PUT /api/layout
    if (req.method === 'PUT' && pathname === '/api/layout') {
        try {
            const body = await readJsonBody(req);
            const { kb, km } = sanitizeTarget(body.keyboard, body.keymap);
            const updated = saveKeyboardLayoutAndKeymap(REPO_ROOT, kb, km, body);
            return sendJson(res, 200, { ok: true, ...updated, savedAt: new Date().toISOString() });
        } catch (err) {
            return sendJson(res, 400, { error: err.message });
        }
    }

    // GET /api/backup/status
    if (req.method === 'GET' && pathname === '/api/backup/status') {
        try {
            const kb = urlObj.searchParams.get('keyboard') || DEFAULT_KEYBOARD;
            const status = await getBackupStatus(REPO_ROOT, kb);
            return sendJson(res, 200, status);
        } catch (err) {
            return sendJson(res, 500, { error: err.message });
        }
    }

    // PUT /api/backup/prefs
    if (req.method === 'PUT' && pathname === '/api/backup/prefs') {
        try {
            const body = await readJsonBody(req);
            const prefs = saveBackupPrefs(body.prefs || body);
            return sendJson(res, 200, { ok: true, prefs });
        } catch (err) {
            return sendJson(res, 400, { error: err.message });
        }
    }

    // POST /api/backup/fetch
    if (req.method === 'POST' && pathname === '/api/backup/fetch') {
        try {
            const body = await readJsonBody(req);
            const result = await fetchFromRemote(REPO_ROOT, body.remote || 'origin');
            const status = await getBackupStatus(REPO_ROOT, body.keyboard || DEFAULT_KEYBOARD);
            return sendJson(res, 200, { ...result, status });
        } catch (err) {
            return sendJson(res, 500, { error: err.message });
        }
    }

    // POST /api/backup/run
    if (req.method === 'POST' && pathname === '/api/backup/run') {
        try {
            const body = await readJsonBody(req);
            const result = await runGitHubBackup(REPO_ROOT, body);
            const status = await getBackupStatus(REPO_ROOT, body.keyboard || DEFAULT_KEYBOARD);
            return sendJson(res, 200, { ...result, status });
        } catch (err) {
            return sendJson(res, 400, { error: err.message });
        }
    }

    // GET /api/backup/commit
    if (req.method === 'GET' && pathname === '/api/backup/commit') {
        try {
            const hash = urlObj.searchParams.get('hash');
            const result = await inspectCommit(REPO_ROOT, hash);
            return sendJson(res, 200, result);
        } catch (err) {
            return sendJson(res, 400, { error: err.message });
        }
    }

    // POST /api/backup/restore
    if (req.method === 'POST' && pathname === '/api/backup/restore') {
        try {
            const body = await readJsonBody(req);
            const result = await restoreFromCommit(REPO_ROOT, body.hash, body.path);
            const status = await getBackupStatus(REPO_ROOT, body.keyboard || DEFAULT_KEYBOARD);
            return sendJson(res, 200, { ...result, status });
        } catch (err) {
            return sendJson(res, 400, { error: err.message });
        }
    }

    // POST /api/features
    if (req.method === 'POST' && pathname === '/api/features') {
        try {
            const body = await readJsonBody(req);
            const { kb, km } = sanitizeTarget(body.keyboard, body.keymap);
            const { settings } = loadOrSynthesizeSettings(REPO_ROOT, kb, km);
            settings.customFeatures = Array.isArray(settings.customFeatures) ? settings.customFeatures : [];

            const name = String(body.feature?.name || '').trim();
            if (!name) return sendJson(res, 400, { error: 'Feature name is required' });

            const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'custom-feature';
            let id = body.feature?.id ? String(body.feature.id).trim() : slug;
            if (settings.customFeatures.some((f) => f.id === id)) {
                id = `${id}-${Date.now().toString(36).slice(-4)}`;
            }

            const newFeat = {
                id,
                name,
                category: String(body.feature?.category || 'Custom').trim(),
                description: String(body.feature?.description || '').trim(),
                enabled: body.feature?.enabled !== false,
                configDefines: String(body.feature?.configDefines || ''),
                rulesFlags: String(body.feature?.rulesFlags || ''),
                cCode: String(body.feature?.cCode || ''),
            };

            settings.customFeatures.push(newFeat);
            const previews = applySettingsToKeyboard(REPO_ROOT, kb, km, settings);
            return sendJson(res, 201, { ok: true, feature: newFeat, settings, previews });
        } catch (err) {
            return sendJson(res, 400, { error: err.message });
        }
    }

    // PUT /api/features/:id
    if (req.method === 'PUT' && pathname.startsWith('/api/features/')) {
        try {
            const featId = decodeURIComponent(pathname.slice('/api/features/'.length));
            const body = await readJsonBody(req);
            const { kb, km } = sanitizeTarget(body.keyboard, body.keymap);
            const { settings } = loadOrSynthesizeSettings(REPO_ROOT, kb, km);
            settings.customFeatures = Array.isArray(settings.customFeatures) ? settings.customFeatures : [];

            const idx = settings.customFeatures.findIndex((f) => f.id === featId);
            if (idx === -1) return sendJson(res, 404, { error: `Feature '${featId}' not found` });

            const prev = settings.customFeatures[idx];
            const patch = body.feature || {};
            settings.customFeatures[idx] = {
                ...prev,
                name: patch.name !== undefined ? String(patch.name).trim() : prev.name,
                category: patch.category !== undefined ? String(patch.category).trim() : prev.category,
                description: patch.description !== undefined ? String(patch.description).trim() : prev.description,
                enabled: patch.enabled !== undefined ? Boolean(patch.enabled) : prev.enabled,
                configDefines: patch.configDefines !== undefined ? String(patch.configDefines) : prev.configDefines,
                rulesFlags: patch.rulesFlags !== undefined ? String(patch.rulesFlags) : prev.rulesFlags,
                cCode: patch.cCode !== undefined ? String(patch.cCode) : prev.cCode,
            };

            const previews = applySettingsToKeyboard(REPO_ROOT, kb, km, settings);
            return sendJson(res, 200, { ok: true, feature: settings.customFeatures[idx], settings, previews });
        } catch (err) {
            return sendJson(res, 400, { error: err.message });
        }
    }

    // DELETE /api/features/:id
    if (req.method === 'DELETE' && pathname.startsWith('/api/features/')) {
        try {
            const featId = decodeURIComponent(pathname.slice('/api/features/'.length));
            const { kb, km } = sanitizeTarget(urlObj.searchParams.get('keyboard'), urlObj.searchParams.get('keymap'));
            const { settings } = loadOrSynthesizeSettings(REPO_ROOT, kb, km);
            const before = (settings.customFeatures || []).length;
            settings.customFeatures = (settings.customFeatures || []).filter((f) => f.id !== featId);
            if (settings.customFeatures.length === before) {
                return sendJson(res, 404, { error: `Feature '${featId}' not found` });
            }
            const previews = applySettingsToKeyboard(REPO_ROOT, kb, km, settings);
            return sendJson(res, 200, { ok: true, settings, previews });
        } catch (err) {
            return sendJson(res, 400, { error: err.message });
        }
    }

    // POST /api/build
    if (req.method === 'POST' && pathname === '/api/build') {
        try {
            const body = await readJsonBody(req);
            const { kb, km } = sanitizeTarget(body.keyboard, body.keymap);
            if (body.settings) {
                applySettingsToKeyboard(REPO_ROOT, kb, km, body.settings);
            }
            const result = startFirmwareBuild(kb, km, Boolean(body.clean), body.eeHandsSide || 'standard');
            return sendJson(res, 202, { ok: true, ...result });
        } catch (err) {
            return sendJson(res, 409, { error: err.message });
        }
    }

    // GET /api/build/status
    if (req.method === 'GET' && pathname === '/api/build/status') {
        return sendJson(res, 200, {
            id: buildState.id,
            running: buildState.running,
            status: buildState.status,
            keyboard: buildState.keyboard,
            keymap: buildState.keymap,
            startedAt: buildState.startedAt,
            finishedAt: buildState.finishedAt,
            exitCode: buildState.exitCode,
            logs: buildState.logs.slice(-400),
            history: buildState.history,
        });
    }

    // GET /api/build/stream (SSE)
    if (req.method === 'GET' && pathname === '/api/build/stream') {
        res.writeHead(200, {
            'Content-Type': 'text/event-stream',
            'Cache-Control': 'no-cache',
            Connection: 'keep-alive',
        });
        res.write(`event: hello\ndata: ${JSON.stringify({ status: buildState.status, running: buildState.running })}\n\n`);
        sseClients.add(res);
        req.on('close', () => sseClients.delete(res));
        return;
    }

    // GET /api/guide/config
    if (req.method === 'GET' && pathname === '/api/guide/config') {
        return sendJson(res, 200, getPublicAiConfig());
    }

    // PUT /api/guide/config
    if (req.method === 'PUT' && pathname === '/api/guide/config') {
        try {
            const body = await readJsonBody(req);
            return sendJson(res, 200, { ok: true, config: saveAiConfig(body) });
        } catch (err) {
            return sendJson(res, 400, { error: err.message });
        }
    }

    // GET /api/guide/spec
    if (req.method === 'GET' && pathname === '/api/guide/spec') {
        try {
            const { kb, km } = sanitizeTarget(urlObj.searchParams.get('keyboard'), urlObj.searchParams.get('keymap'));
            const spec = extractKeyboardGuideSpec(REPO_ROOT, kb, km);
            const saved = getSavedGuide(REPO_ROOT, kb, km);
            return sendJson(res, 200, { spec, saved });
        } catch (err) {
            return sendJson(res, 400, { error: err.message });
        }
    }

    // POST /api/guide/generate
    if (req.method === 'POST' && pathname === '/api/guide/generate') {
        try {
            const body = await readJsonBody(req);
            const { kb, km } = sanitizeTarget(body.keyboard, body.keymap);
            const result = await generateQuickSetupGuide(REPO_ROOT, {
                ...body,
                keyboard: kb,
                keymap: km,
            });
            return sendJson(res, 200, { ok: true, ...result });
        } catch (err) {
            return sendJson(res, 400, { error: err.message });
        }
    }

    // POST /api/guide/render-html
    if (req.method === 'POST' && pathname === '/api/guide/render-html') {
        try {
            const body = await readJsonBody(req);
            const { kb, km } = sanitizeTarget(body.keyboard, body.keymap);
            const spec = extractKeyboardGuideSpec(REPO_ROOT, kb, km);
            const html = renderPrintableGuideHtml(body.markdown || '', spec, {
                language: body.language || 'en',
                configuratorUrl: body.configuratorUrl || 'https://config.ergokeeb.com/',
            });
            return sendJson(res, 200, { ok: true, html });
        } catch (err) {
            return sendJson(res, 400, { error: err.message });
        }
    }

    // POST /api/guide/save
    if (req.method === 'POST' && pathname === '/api/guide/save') {
        try {
            const body = await readJsonBody(req);
            const { kb, km } = sanitizeTarget(body.keyboard, body.keymap);
            if (!body.markdown || !String(body.markdown).trim()) {
                return sendJson(res, 400, { error: 'Guide markdown cannot be empty.' });
            }
            const saved = saveGuideToKeyboard(REPO_ROOT, kb, km, body.markdown, body.html);
            return sendJson(res, 200, saved);
        } catch (err) {
            return sendJson(res, 400, { error: err.message });
        }
    }

    // ---- Visit & Usage Analytics (Local Dev + Cloudflare D1 Proxy) ----
    if (req.method === 'GET' && pathname === '/api/stats/health') {
        return sendJson(res, 200, {
            ok: true,
            engine: 'local-studio',
            dbBound: true,
            keyConfigured: true,
            now: new Date().toISOString(),
        });
    }

    if (req.method === 'POST' && pathname === '/api/stats/event') {
        try {
            const body = await readJsonBody(req);
            const result = recordLocalAnalyticsEvent(req, body);
            return sendJson(res, 202, result);
        } catch (err) {
            return sendJson(res, err.statusCode || 400, { error: err.message });
        }
    }

    if (req.method === 'GET' && pathname === '/api/analytics/config') {
        return sendJson(res, 200, getAnalyticsConfig());
    }

    if (req.method === 'PUT' && pathname === '/api/analytics/config') {
        try {
            const body = await readJsonBody(req);
            return sendJson(res, 200, saveAnalyticsConfig(body));
        } catch (err) {
            return sendJson(res, 400, { error: err.message });
        }
    }

    if (req.method === 'GET' && pathname === '/api/analytics/health') {
        const src = urlObj.searchParams.get('source') || 'prod';
        if (src === 'local') {
            const cfg = getAnalyticsConfig();
            return sendJson(res, 200, {
                ok: true,
                engine: 'local-studio',
                dbBound: true,
                keyConfigured: true,
                localEventCount: cfg.localEventCount,
            });
        }
        const health = await checkRemoteAnalyticsHealth();
        return sendJson(res, 200, health);
    }

    if (req.method === 'GET' && pathname === '/api/analytics/summary') {
        const src = urlObj.searchParams.get('source') || 'prod';
        const range = urlObj.searchParams.get('range') || '30d';
        try {
            if (src === 'local') {
                return sendJson(res, 200, computeLocalAnalyticsSummary(range));
            }
            const summary = await fetchRemoteAnalyticsSummary(range);
            return sendJson(res, 200, summary);
        } catch (err) {
            return sendJson(res, err.statusCode || 502, { error: err.message });
        }
    }

    if (req.method === 'GET' && pathname === '/api/analytics/export.csv') {
        const src = urlObj.searchParams.get('source') || 'prod';
        const range = urlObj.searchParams.get('range') || '30d';
        try {
            const result = src === 'local'
                ? exportLocalAnalyticsCsv(range)
                : await fetchRemoteCsv(range);
            res.writeHead(200, {
                'Content-Type': 'text/csv; charset=utf-8',
                'Content-Disposition': `attachment; filename="ergokeeb-analytics-${src}-${result.range}.csv"`,
                'Cache-Control': 'no-store',
            });
            res.end(result.csv);
            return;
        } catch (err) {
            return sendJson(res, err.statusCode || 502, { error: err.message });
        }
    }

    if (req.method === 'POST' && pathname === '/api/analytics/reset') {
        try {
            const body = await readJsonBody(req);
            if (!body || body.confirm !== true) {
                return sendJson(res, 400, { error: 'Confirmation required: { confirm: true }' });
            }
            const src = body.source === 'local' ? 'local' : 'prod';
            const result = src === 'local'
                ? resetLocalAnalyticsStats(body.olderThanDays)
                : await resetRemoteStats(body.olderThanDays);
            return sendJson(res, 200, result);
        } catch (err) {
            return sendJson(res, err.statusCode || 502, { error: err.message });
        }
    }

    // POST /api/test
    if (req.method === 'POST' && pathname === '/api/test') {
        try {
            const body = await readJsonBody(req);
            const { kb, km } = sanitizeTarget(body.keyboard, body.keymap);
            const result = await runScrollUnitTests(kb, km);
            return sendJson(res, result.ok ? 200 : 500, result);
        } catch (err) {
            return sendJson(res, 400, { error: err.message });
        }
    }

    // GET /api/artifacts
    if (req.method === 'GET' && pathname === '/api/artifacts') {
        const kb = urlObj.searchParams.get('keyboard') || DEFAULT_KEYBOARD;
        return sendJson(res, 200, { artifacts: listUf2Artifacts(kb) });
    }

    // GET /api/releases
    if (req.method === 'GET' && pathname === '/api/releases') {
        try {
            const data = await getFirmwareManifest(REPO_ROOT);
            return sendJson(res, 200, data);
        } catch (err) {
            return sendJson(res, 500, { error: err.message });
        }
    }

    // POST /api/releases/mark-latest
    if (req.method === 'POST' && pathname === '/api/releases/mark-latest') {
        try {
            const body = await readJsonBody(req);
            const result = await markArtifactAsLatest(REPO_ROOT, body);
            return sendJson(res, 200, result);
        } catch (err) {
            return sendJson(res, 400, { error: err.message });
        }
    }

    // POST /api/releases/upload
    if (req.method === 'POST' && pathname === '/api/releases/upload') {
        try {
            const body = await readJsonBody(req);
            const result = await uploadLatestToConfigurator(REPO_ROOT, body);
            return sendJson(res, 200, result);
        } catch (err) {
            return sendJson(res, 500, { error: err.message });
        }
    }

    // POST /api/releases/:id/history/:historyId/promote
    const promoteMatch = req.method === 'POST' && pathname.match(/^\/api\/releases\/([^/]+)\/history\/([^/]+)\/promote$/);
    if (promoteMatch) {
        try {
            const releaseId = decodeURIComponent(promoteMatch[1]);
            const historyId = decodeURIComponent(promoteMatch[2]);
            const result = await promoteHistoryToLatest(REPO_ROOT, releaseId, historyId);
            return sendJson(res, 200, result);
        } catch (err) {
            return sendJson(res, 400, { error: err.message });
        }
    }

    // DELETE /api/releases/:id/history/:historyId
    const delHistMatch = req.method === 'DELETE' && pathname.match(/^\/api\/releases\/([^/]+)\/history\/([^/]+)$/);
    if (delHistMatch) {
        try {
            const releaseId = decodeURIComponent(delHistMatch[1]);
            const historyId = decodeURIComponent(delHistMatch[2]);
            const result = await deleteHistoryEntry(REPO_ROOT, releaseId, historyId);
            return sendJson(res, 200, result);
        } catch (err) {
            return sendJson(res, 404, { error: err.message });
        }
    }

    // POST /api/releases/publish-manual
    if (req.method === 'POST' && pathname === '/api/releases/publish-manual') {
        try {
            const body = await readJsonBody(req);
            const result = await publishManualForKeyboard(REPO_ROOT, body);
            if (body.uploadNow) {
                const displayName = result.release?.displayName || body.keyboard || 'keyboard';
                const uploadRes = await uploadLatestToConfigurator(REPO_ROOT, {
                    includeConfiguratorUi: Boolean(body.includeConfiguratorUi),
                    commitMessage: `docs(manual): publish AI setup guide for ${displayName}`,
                });
                return sendJson(res, 200, { ...uploadRes, release: result.release, manual: result.manual });
            }
            return sendJson(res, 200, result);
        } catch (err) {
            return sendJson(res, 400, { error: err.message });
        }
    }

    // DELETE /api/releases/:id/manual
    const delManualMatch = req.method === 'DELETE' && pathname.match(/^\/api\/releases\/([^/]+)\/manual$/);
    if (delManualMatch) {
        try {
            const releaseId = decodeURIComponent(delManualMatch[1]);
            const result = await removeManualForKeyboard(REPO_ROOT, releaseId);
            return sendJson(res, 200, result);
        } catch (err) {
            return sendJson(res, 404, { error: err.message });
        }
    }

    // DELETE /api/releases/:id
    if (req.method === 'DELETE' && pathname.startsWith('/api/releases/')) {
        try {
            const releaseId = decodeURIComponent(pathname.slice('/api/releases/'.length));
            const result = await removeLatestRelease(REPO_ROOT, releaseId);
            return sendJson(res, 200, result);
        } catch (err) {
            return sendJson(res, 404, { error: err.message });
        }
    }

    // GET /api/artifacts/:filename/download
    if (req.method === 'GET' && pathname.startsWith('/api/artifacts/') && pathname.endsWith('/download')) {
        const filename = decodeURIComponent(
            pathname.slice('/api/artifacts/'.length, pathname.length - '/download'.length)
        );
        if (!/^[a-zA-Z0-9._ -]+\.uf2$/i.test(filename) || filename.includes('..')) {
            return sendJson(res, 400, { error: 'Invalid artifact filename' });
        }
        const fullPath = path.join(REPO_ROOT, filename);
        if (!fs.existsSync(fullPath)) {
            return sendJson(res, 404, { error: 'Artifact not found' });
        }
        res.writeHead(200, {
            'Content-Type': 'application/octet-stream',
            'Content-Disposition': `attachment; filename="${filename}"`,
        });
        fs.createReadStream(fullPath).pipe(res);
        return;
    }

    // GET /api/drives
    if (req.method === 'GET' && pathname === '/api/drives') {
        const drives = await detectRp2040Drives();
        return sendJson(res, 200, { drives, checkedAt: new Date().toISOString() });
    }

    // POST /api/flash
    if (req.method === 'POST' && pathname === '/api/flash') {
        try {
            const body = await readJsonBody(req);
            const filename = String(body.filename || '').trim();
            const driveRoot = String(body.driveRoot || '').trim();

            if (!/^[a-zA-Z0-9._ -]+\.uf2$/i.test(filename) || filename.includes('..')) {
                return sendJson(res, 400, { error: 'Invalid UF2 filename' });
            }
            if (!/^[A-Z]:\\$/i.test(driveRoot)) {
                return sendJson(res, 400, { error: 'Invalid target drive root (expected e.g. E:\\)' });
            }

            const srcPath = path.join(REPO_ROOT, filename);
            if (!fs.existsSync(srcPath)) {
                return sendJson(res, 404, { error: `UF2 firmware file not found: ${filename}` });
            }

            const infoUf2Path = path.join(driveRoot, 'INFO_UF2.TXT');
            if (!fs.existsSync(infoUf2Path)) {
                return sendJson(res, 400, {
                    error: `Safety check failed: ${driveRoot} does not contain INFO_UF2.TXT. Put the keyboard half into RP2040 bootloader mode (RPI-RP2) first.`,
                });
            }

            const destPath = path.join(driveRoot, path.basename(srcPath));
            fs.copyFileSync(srcPath, destPath);
            return sendJson(res, 200, {
                ok: true,
                flashedFile: filename,
                driveRoot,
                side: body.side || 'unknown',
                flashedAt: new Date().toISOString(),
            });
        } catch (err) {
            return sendJson(res, 500, { error: `Flash failed: ${err.message}` });
        }
    }

    return sendJson(res, 404, { error: `Unknown API route: ${req.method} ${pathname}` });
}

function serveFromDir(res, rootDir, relPath) {
    const safePath = path.normalize(path.join(rootDir, relPath));
    if (!safePath.startsWith(rootDir)) {
        res.writeHead(403);
        res.end('Forbidden');
        return;
    }

    if (!fs.existsSync(safePath) || !fs.statSync(safePath).isFile()) {
        res.writeHead(404);
        res.end('Not Found');
        return;
    }

    const ext = path.extname(safePath).toLowerCase();
    res.writeHead(200, {
        'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
        'Cache-Control': 'no-cache',
    });
    fs.createReadStream(safePath).pipe(res);
}

function serveStatic(req, res, pathname) {
    if (pathname === '/configurator') {
        res.writeHead(302, { Location: '/configurator/' });
        res.end();
        return;
    }
    if (pathname.startsWith('/configurator/')) {
        const sub = pathname.slice('/configurator/'.length) || 'index.html';
        return serveFromDir(res, CUSTOMER_WEBHID_DIR, sub);
    }
    const relPath = pathname === '/' ? '/index.html' : pathname;
    return serveFromDir(res, PUBLIC_DIR, relPath);
}

const server = http.createServer(async (req, res) => {
    const urlObj = new URL(req.url, `http://127.0.0.1:${PORT}`);
    if (urlObj.pathname.startsWith('/api/')) {
        return handleApi(req, res, urlObj);
    }
    serveStatic(req, res, urlObj.pathname);
});

server.listen(PORT, '127.0.0.1', () => {
    console.log(`\n  ErgoKeeb Firmware Studio running at: http://localhost:${PORT}`);
    console.log(`  Repository root: ${REPO_ROOT}`);
    console.log(`  Target default:  ${DEFAULT_KEYBOARD}:${DEFAULT_KEYMAP}\n`);
});
