// ErgoKeeb Firmware Studio - Latest & Historical Firmware Publisher for config.ergokeeb.com
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { execFile } = require('child_process');
const { discoverAllKeyboards } = require('./keyboard-manager');
const { getSavedGuide, saveGuideToKeyboard, extractKeyboardGuideSpec, renderPrintableGuideHtml } = require('./guide-manager');

const FIRMWARE_REL_DIR = 'public-configurator/firmware';
const MANIFEST_REL_PATH = 'public-configurator/firmware/manifest.json';
const CONFIGURATOR_URL = 'https://config.ergokeeb.com/';
const DEFAULT_MAX_HISTORY = 10;

function runGit(args, cwd, timeout = 30000) {
    return new Promise((resolve) => {
        execFile('git', args, { cwd, timeout, maxBuffer: 4 * 1024 * 1024, windowsHide: true }, (err, stdout, stderr) => {
            resolve({
                ok: !err,
                code: err && typeof err.code === 'number' ? err.code : err ? 1 : 0,
                stdout: String(stdout || '').trimEnd(),
                stderr: String(stderr || '').trimEnd(),
                error: err ? err.message : null,
            });
        });
    });
}

function getFirmwareDir(repoRoot) {
    return path.join(repoRoot, 'public-configurator', 'firmware');
}

function getManifestPath(repoRoot) {
    return path.join(repoRoot, 'public-configurator', 'firmware', 'manifest.json');
}

function toPosix(p) {
    return String(p || '').replace(/\\/g, '/').replace(/^\/+/, '');
}

function fileRelPath(fileEntry) {
    return toPosix(fileEntry?.relPath || fileEntry?.filename || '');
}

function buildFirmwareUrl(relPath) {
    return `./firmware/${toPosix(relPath)
        .split('/')
        .map((seg) => encodeURIComponent(seg))
        .join('/')}`;
}

function slugifySegment(value, fallback = 'prev') {
    const s = String(value || '')
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9._-]+/g, '-')
        .replace(/^-+|-+$/g, '');
    return s || fallback;
}

function readRawManifest(repoRoot) {
    const manifestPath = getManifestPath(repoRoot);
    try {
        if (fs.existsSync(manifestPath)) {
            const parsed = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
            if (parsed && Array.isArray(parsed.releases)) {
                return {
                    schemaVersion: 2,
                    updatedAt: parsed.updatedAt || null,
                    releases: parsed.releases.map((rel) => ({
                        ...rel,
                        history: Array.isArray(rel.history) ? rel.history : [],
                    })),
                };
            }
        }
    } catch {
        // Fallback to empty manifest if file is corrupt
    }
    return {
        schemaVersion: 2,
        updatedAt: null,
        releases: [],
    };
}

function writeRawManifest(repoRoot, manifest) {
    const fwDir = getFirmwareDir(repoRoot);
    fs.mkdirSync(fwDir, { recursive: true });
    fs.writeFileSync(getManifestPath(repoRoot), JSON.stringify(manifest, null, 2) + '\n', 'utf8');
}

function pruneDirRecursive(rootDir, currentDir, keepSet) {
    if (!fs.existsSync(currentDir)) return;
    for (const entry of fs.readdirSync(currentDir, { withFileTypes: true })) {
        const full = path.join(currentDir, entry.name);
        const rel = toPosix(path.relative(rootDir, full));
        if (entry.isDirectory()) {
            pruneDirRecursive(rootDir, full, keepSet);
            try {
                if (fs.readdirSync(full).length === 0) {
                    fs.rmdirSync(full);
                }
            } catch {
                // Ignore cleanup errors
            }
            continue;
        }
        if (keepSet.has(rel)) continue;
        const lower = entry.name.toLowerCase();
        if (!lower.endsWith('.uf2') && !lower.endsWith('.html') && !lower.endsWith('.md')) continue;
        try {
            fs.unlinkSync(full);
        } catch {
            // Ignore cleanup errors
        }
    }
}

function pruneUnreferencedFiles(repoRoot, manifest) {
    const fwDir = getFirmwareDir(repoRoot);
    if (!fs.existsSync(fwDir)) return;
    const keep = new Set(['manifest.json']);
    for (const rel of manifest.releases || []) {
        for (const f of rel.files || []) {
            const rp = fileRelPath(f);
            if (rp) keep.add(rp);
        }
        for (const h of rel.history || []) {
            for (const f of h.files || []) {
                const rp = fileRelPath(f);
                if (rp) keep.add(rp);
            }
        }
        if (rel.manual?.htmlRelPath) keep.add(toPosix(rel.manual.htmlRelPath));
        if (rel.manual?.mdRelPath) keep.add(toPosix(rel.manual.mdRelPath));
    }
    pruneDirRecursive(fwDir, fwDir, keep);
}

function defaultVersionTag() {
    const now = new Date();
    const pad = (n) => String(n).padStart(2, '0');
    return `v${now.getFullYear()}.${pad(now.getMonth() + 1)}.${pad(now.getDate())}`;
}

function sanitizeUf2Filename(filename) {
    const name = String(filename || '').trim();
    if (!/^[a-zA-Z0-9._ -]+\.uf2$/i.test(name) || name.includes('..') || name.includes('/') || name.includes('\\')) {
        throw new Error(`Invalid UF2 filename: "${name}"`);
    }
    return name;
}

function sanitizeGitRef(name) {
    const s = String(name || '').trim();
    if (!s) return '';
    if (!/^[a-zA-Z0-9._/-]+$/.test(s) || s.includes('..') || s.startsWith('-')) {
        throw new Error(`Invalid git ref name: "${s}"`);
    }
    return s;
}

function parsePorcelainPaths(output) {
    if (!output) return [];
    const out = [];
    for (const line of output.split(/\r?\n/)) {
        if (!line || line.length < 4) continue;
        let p = line.slice(3).trim();
        if (p.includes(' -> ')) p = p.split(' -> ').pop().trim();
        p = p.replace(/^"|"$/g, '');
        if (p) out.push(p);
    }
    return out;
}

function roleLabelFor(role) {
    return role === 'left'
        ? 'Left Half (EE_HANDS)'
        : role === 'right'
          ? 'Right Half (EE_HANDS)'
          : 'Standard UF2';
}

function readAndDescribeUf2(repoRoot, filename, role = 'standard') {
    const safeName = sanitizeUf2Filename(filename);
    const srcPath = path.join(repoRoot, safeName);
    if (!fs.existsSync(srcPath)) {
        throw new Error(`Compiled UF2 file not found: ${safeName}`);
    }
    const buf = fs.readFileSync(srcPath);
    const magic0 = buf.length >= 8 ? buf.readUInt32LE(0) : 0;
    const magic1 = buf.length >= 8 ? buf.readUInt32LE(4) : 0;
    if (magic0 !== 0x0a324655 || magic1 !== 0x9e5d5157) {
        throw new Error(`Invalid UF2 magic header in "${safeName}".`);
    }
    const sha256 = crypto.createHash('sha256').update(buf).digest('hex');
    return {
        filename: safeName,
        relPath: safeName,
        role,
        label: roleLabelFor(role),
        url: buildFirmwareUrl(safeName),
        sizeBytes: buf.length,
        sha256,
        sha256Short: sha256.slice(0, 12),
        _buf: buf,
    };
}

function writePreparedUf2(repoRoot, item) {
    const fwDir = getFirmwareDir(repoRoot);
    fs.mkdirSync(fwDir, { recursive: true });
    const relPath = toPosix(item.relPath || item.filename);
    const destPath = path.join(fwDir, relPath);
    fs.mkdirSync(path.dirname(destPath), { recursive: true });
    fs.writeFileSync(destPath, item._buf);
    const { _buf, ...clean } = item;
    return {
        ...clean,
        relPath,
        url: buildFirmwareUrl(relPath),
    };
}

function archiveReleaseSnapshot(repoRoot, prev) {
    const fwDir = getFirmwareDir(repoRoot);
    const existingIds = new Set((prev.history || []).map((h) => h.historyId));
    const tsSec = Math.floor(new Date(prev.publishedAt || Date.now()).getTime() / 1000) || Math.floor(Date.now() / 1000);
    const baseId = `${slugifySegment(prev.version || 'prev', 'prev')}-${tsSec}`;
    let historyId = baseId;
    let counter = 2;
    while (existingIds.has(historyId)) {
        historyId = `${baseId}-${counter++}`;
    }

    const histRelDir = toPosix(path.join('history', prev.id, historyId));
    const histAbsDir = path.join(fwDir, histRelDir);
    const archivedFiles = [];

    for (const f of prev.files || []) {
        const srcRel = fileRelPath(f);
        if (!srcRel) continue;
        const srcAbs = path.join(fwDir, srcRel);
        if (!fs.existsSync(srcAbs)) continue;

        fs.mkdirSync(histAbsDir, { recursive: true });
        const destRel = `${histRelDir}/${f.filename}`;
        const destAbs = path.join(fwDir, destRel);
        fs.copyFileSync(srcAbs, destAbs);

        archivedFiles.push({
            filename: f.filename,
            relPath: destRel,
            role: f.role || 'standard',
            label: f.label || roleLabelFor(f.role || 'standard'),
            url: buildFirmwareUrl(destRel),
            sizeBytes: f.sizeBytes || fs.statSync(destAbs).size,
            sha256: f.sha256 || '',
            sha256Short: f.sha256Short || String(f.sha256 || '').slice(0, 12),
        });
    }

    if (!archivedFiles.length) return null;

    return {
        historyId,
        version: prev.version || 'prev',
        notes: prev.notes || '',
        keymap: prev.keymap || 'default',
        eeHands: Boolean(prev.eeHands),
        publishedAt: prev.publishedAt || new Date().toISOString(),
        archivedAt: new Date().toISOString(),
        files: archivedFiles,
    };
}

function filesSignature(files) {
    return (files || [])
        .map((f) => `${f.filename}:${f.role || 'standard'}:${f.sha256 || ''}`)
        .sort()
        .join('|');
}

function annotateFileList(fwDir, files) {
    return (files || []).map((f) => {
        const rp = fileRelPath(f);
        return {
            ...f,
            relPath: rp,
            url: f.url || buildFirmwareUrl(rp),
            existsOnDisk: Boolean(rp && fs.existsSync(path.join(fwDir, rp))),
        };
    });
}

function writeManualFilesForRelease(repoRoot, releaseId, markdown, html) {
    const fwDir = getFirmwareDir(repoRoot);
    const manualsDir = path.join(fwDir, 'manuals');
    fs.mkdirSync(manualsDir, { recursive: true });

    const safeId = slugifySegment(releaseId, 'keyboard').replace(/\./g, '_');
    const htmlFilename = `${safeId}_manual.html`;
    const mdFilename = `${safeId}_manual.md`;
    const htmlRelPath = `manuals/${htmlFilename}`;
    const mdRelPath = `manuals/${mdFilename}`;

    const mdBuf = Buffer.from(String(markdown || ''), 'utf8');
    const htmlBuf = Buffer.from(String(html || ''), 'utf8');

    fs.writeFileSync(path.join(fwDir, htmlRelPath), htmlBuf);
    fs.writeFileSync(path.join(fwDir, mdRelPath), mdBuf);

    return {
        htmlFilename,
        htmlRelPath,
        htmlUrl: buildFirmwareUrl(htmlRelPath),
        htmlSizeBytes: htmlBuf.length,
        htmlSha256Short: crypto.createHash('sha256').update(htmlBuf).digest('hex').slice(0, 12),
        mdFilename,
        mdRelPath,
        mdUrl: buildFirmwareUrl(mdRelPath),
        mdSizeBytes: mdBuf.length,
        mdSha256Short: crypto.createHash('sha256').update(mdBuf).digest('hex').slice(0, 12),
    };
}

function annotateManual(fwDir, manual) {
    if (!manual || typeof manual !== 'object') return null;
    const htmlRel = toPosix(manual.htmlRelPath || '');
    const mdRel = toPosix(manual.mdRelPath || '');
    return {
        ...manual,
        htmlRelPath: htmlRel,
        mdRelPath: mdRel,
        htmlUrl: manual.htmlUrl || (htmlRel ? buildFirmwareUrl(htmlRel) : ''),
        mdUrl: manual.mdUrl || (mdRel ? buildFirmwareUrl(mdRel) : ''),
        htmlExistsOnDisk: Boolean(htmlRel && fs.existsSync(path.join(fwDir, htmlRel))),
        mdExistsOnDisk: Boolean(mdRel && fs.existsSync(path.join(fwDir, mdRel))),
    };
}

async function getFirmwareManifest(repoRoot) {
    const manifest = readRawManifest(repoRoot);
    const fwDir = getFirmwareDir(repoRoot);

    const annotatedReleases = manifest.releases.map((rel) => ({
        ...rel,
        files: annotateFileList(fwDir, rel.files),
        manual: annotateManual(fwDir, rel.manual),
        history: (rel.history || []).map((h) => ({
            ...h,
            files: annotateFileList(fwDir, h.files),
        })),
    }));

    const [fwStatusRes, uiStatusRes, branchRes] = await Promise.all([
        runGit(['status', '--porcelain', '-uall', '--', FIRMWARE_REL_DIR, 'public-configurator/.gitignore'], repoRoot, 8000),
        runGit(['status', '--porcelain', '-uall', '--', 'public-configurator'], repoRoot, 8000),
        runGit(['branch', '--show-current'], repoRoot, 6000),
    ]);

    const currentBranch = branchRes.ok && branchRes.stdout.trim() ? branchRes.stdout.trim() : 'vial';
    const pendingFirmwareFiles = parsePorcelainPaths(fwStatusRes.stdout);
    const allPubPending = parsePorcelainPaths(uiStatusRes.stdout);
    const fwSet = new Set(pendingFirmwareFiles);
    const pendingUiFiles = allPubPending.filter((p) => !fwSet.has(p));

    let aheadCommits = 0;
    const revRes = await runGit(['rev-list', '--count', `origin/${currentBranch}..HEAD`], repoRoot, 6000);
    if (revRes.ok && revRes.stdout.trim()) {
        aheadCommits = Number(revRes.stdout.trim()) || 0;
    }

    return {
        manifest: {
            ...manifest,
            releases: annotatedReleases,
        },
        pendingFirmwareFiles,
        pendingUiFiles,
        aheadCommits,
        currentBranch,
        remote: 'origin',
        configuratorUrl: CONFIGURATOR_URL,
    };
}

async function markArtifactAsLatest(repoRoot, options = {}) {
    const safeFilename = sanitizeUf2Filename(options.filename);
    const keyboard = String(options.keyboard || '').trim();
    const keymap = String(options.keymap || 'default').trim();

    if (!/^ergokeeb\/[a-zA-Z0-9_/-]+$/.test(keyboard) || keyboard.includes('..')) {
        throw new Error(`Invalid keyboard identifier: "${keyboard}" (must start with ergokeeb/)`);
    }
    if (!/^[a-zA-Z0-9_-]+$/.test(keymap) || keymap.includes('..')) {
        throw new Error(`Invalid keymap identifier: "${keymap}"`);
    }

    const boards = discoverAllKeyboards(repoRoot);
    const boardMeta = boards.find((b) => b.keyboard === keyboard) || null;

    const releaseId = keyboard.replace(/\//g, '_');
    const displayName = String(options.displayName || boardMeta?.displayName || keyboard.replace(/^ergokeeb\//, '')).trim();
    const version = String(options.version || defaultVersionTag()).trim();
    const notes = String(options.notes || '').trim();
    const includeEeHandsPair = options.includeEeHandsPair !== false;
    const archivePrevious = options.archivePrevious !== false;
    const maxHistory = Math.max(1, Math.min(25, Number(options.maxHistory) || DEFAULT_MAX_HISTORY));

    // Read & validate new UF2(s) in memory first so we can archive previous Latest BEFORE overwriting!
    const preparedFiles = [];
    let eeHands = false;

    // Build exact QMK target base (<keyboard>_<keymap>) so keymaps ending in
    // "_right" / "_left" (e.g. vial_trackball_right) are never misclassified as EE_HANDS halves.
    const exactBase = `${keyboard.replace(/\//g, '_')}_${keymap}`;
    const safeLower = safeFilename.toLowerCase();
    const exactLeftName = `${exactBase}_left.uf2`;
    const exactRightName = `${exactBase}_right.uf2`;
    const matchesExactStandard = safeLower === `${exactBase}.uf2`.toLowerCase();
    const matchesExactLeft = safeLower === exactLeftName.toLowerCase();
    const matchesExactRight = safeLower === exactRightName.toLowerCase();

    if (matchesExactStandard || matchesExactLeft || matchesExactRight) {
        const hasLeft = fs.existsSync(path.join(repoRoot, exactLeftName));
        const hasRight = fs.existsSync(path.join(repoRoot, exactRightName));
        if (includeEeHandsPair && hasLeft && hasRight) {
            eeHands = true;
            if (matchesExactStandard && fs.existsSync(path.join(repoRoot, safeFilename))) {
                preparedFiles.push(readAndDescribeUf2(repoRoot, safeFilename, 'standard'));
            }
            preparedFiles.push(readAndDescribeUf2(repoRoot, exactLeftName, 'left'));
            preparedFiles.push(readAndDescribeUf2(repoRoot, exactRightName, 'right'));
        } else {
            const primaryRole = matchesExactLeft ? 'left' : matchesExactRight ? 'right' : 'standard';
            preparedFiles.push(readAndDescribeUf2(repoRoot, safeFilename, primaryRole));
            if (includeEeHandsPair && (matchesExactLeft || matchesExactRight)) {
                const siblingName = matchesExactLeft ? exactRightName : exactLeftName;
                const siblingRole = matchesExactLeft ? 'right' : 'left';
                if (fs.existsSync(path.join(repoRoot, siblingName))) {
                    eeHands = true;
                    preparedFiles.push(readAndDescribeUf2(repoRoot, siblingName, siblingRole));
                }
            }
        }
    } else {
        const baseName = safeFilename.replace(/_(left|right)\.uf2$/i, '').replace(/\.uf2$/i, '');
        const leftName = `${baseName}_left.uf2`;
        const rightName = `${baseName}_right.uf2`;
        const hasLeft = fs.existsSync(path.join(repoRoot, leftName));
        const hasRight = fs.existsSync(path.join(repoRoot, rightName));
        if (includeEeHandsPair && hasLeft && hasRight) {
            eeHands = true;
            if (!/_(left|right)\.uf2$/i.test(safeFilename) && fs.existsSync(path.join(repoRoot, safeFilename))) {
                preparedFiles.push(readAndDescribeUf2(repoRoot, safeFilename, 'standard'));
            }
            preparedFiles.push(readAndDescribeUf2(repoRoot, leftName, 'left'));
            preparedFiles.push(readAndDescribeUf2(repoRoot, rightName, 'right'));
        } else {
            preparedFiles.push(readAndDescribeUf2(repoRoot, safeFilename, 'standard'));
        }
    }

    const manifest = readRawManifest(repoRoot);
    const existingIdx = manifest.releases.findIndex((r) => r.id === releaseId || r.keyboard === keyboard);
    const prev = existingIdx >= 0 ? manifest.releases[existingIdx] : null;
    let history = Array.isArray(prev?.history) ? [...prev.history] : [];

    // Archive previous Latest into history BEFORE overwriting files on disk
    if (prev && archivePrevious) {
        const changed = filesSignature(prev.files) !== filesSignature(preparedFiles) || prev.version !== version;
        if (changed) {
            const snapshot = archiveReleaseSnapshot(repoRoot, prev);
            if (snapshot) {
                history = [snapshot, ...history].slice(0, maxHistory);
            }
        }
    }

    const writtenFiles = preparedFiles.map((item) => writePreparedUf2(repoRoot, item));

    // Preserve existing published manual, or auto-attach saved QUICK_SETUP_GUIDE.md if present
    let manual = prev?.manual || null;
    if (!manual) {
        try {
            const saved = getSavedGuide(repoRoot, keyboard, keymap);
            if (saved?.exists && saved.markdown.trim()) {
                let htmlContent = '';
                if (saved.htmlPath && fs.existsSync(saved.htmlPath)) {
                    htmlContent = fs.readFileSync(saved.htmlPath, 'utf8');
                }
                if (!htmlContent.trim()) {
                    const spec = extractKeyboardGuideSpec(repoRoot, keyboard, keymap);
                    htmlContent = renderPrintableGuideHtml(saved.markdown, spec);
                }
                const written = writeManualFilesForRelease(repoRoot, releaseId, saved.markdown, htmlContent);
                manual = {
                    title: `${displayName} — Quick Setup Guide`,
                    language: 'en',
                    engine: 'local',
                    updatedAt: saved.updatedAt || new Date().toISOString(),
                    ...written,
                };
            }
        } catch {
            // Non-fatal: manual can still be published later from the Guide tab
        }
    }

    const release = {
        id: releaseId,
        keyboard,
        keymap,
        displayName,
        version,
        notes,
        pointingType: String(options.pointingType || boardMeta?.pointingType || 'none'),
        processor: String(options.processor || boardMeta?.processor || 'RP2040'),
        eeHands,
        publishedAt: new Date().toISOString(),
        files: writtenFiles,
        manual,
        history,
    };

    if (existingIdx >= 0) {
        manifest.releases[existingIdx] = release;
    } else {
        manifest.releases.push(release);
    }
    manifest.releases.sort((a, b) => String(a.displayName || '').localeCompare(String(b.displayName || '')));
    manifest.schemaVersion = 2;
    manifest.updatedAt = new Date().toISOString();

    writeRawManifest(repoRoot, manifest);
    pruneUnreferencedFiles(repoRoot, manifest);

    const status = await getFirmwareManifest(repoRoot);
    return { ok: true, release, ...status };
}

async function promoteHistoryToLatest(repoRoot, releaseId, historyId, options = {}) {
    const targetRelease = String(releaseId || '').trim();
    const targetHistory = String(historyId || '').trim();
    if (!targetRelease || !targetHistory) {
        throw new Error('Release ID and History ID are required.');
    }

    const maxHistory = Math.max(1, Math.min(25, Number(options.maxHistory) || DEFAULT_MAX_HISTORY));
    const manifest = readRawManifest(repoRoot);
    const relIdx = manifest.releases.findIndex((r) => r.id === targetRelease || r.keyboard === targetRelease);
    if (relIdx < 0) {
        throw new Error(`Published release "${targetRelease}" not found.`);
    }
    const rel = manifest.releases[relIdx];
    const histList = Array.isArray(rel.history) ? rel.history : [];
    const histIdx = histList.findIndex((h) => h.historyId === targetHistory);
    if (histIdx < 0) {
        throw new Error(`Historical version "${targetHistory}" not found for "${rel.displayName}".`);
    }

    const fwDir = getFirmwareDir(repoRoot);
    const entry = histList[histIdx];
    const prepared = [];
    for (const f of entry.files || []) {
        const srcRel = fileRelPath(f);
        const srcAbs = path.join(fwDir, srcRel);
        if (!srcRel || !fs.existsSync(srcAbs)) {
            throw new Error(`Archived firmware file missing on disk: ${f.filename}`);
        }
        const buf = fs.readFileSync(srcAbs);
        const sha256 = crypto.createHash('sha256').update(buf).digest('hex');
        prepared.push({
            filename: f.filename,
            relPath: f.filename,
            role: f.role || 'standard',
            label: f.label || roleLabelFor(f.role || 'standard'),
            url: buildFirmwareUrl(f.filename),
            sizeBytes: buf.length,
            sha256,
            sha256Short: sha256.slice(0, 12),
            _buf: buf,
        });
    }

    // Archive current Latest first (non-destructive rollback)
    const remainingHistory = histList.filter((h) => h.historyId !== targetHistory);
    const archivedCurrent = archiveReleaseSnapshot(repoRoot, { ...rel, history: remainingHistory });
    const nextHistory = (archivedCurrent ? [archivedCurrent, ...remainingHistory] : remainingHistory).slice(0, maxHistory);

    const promotedFiles = prepared.map((item) => writePreparedUf2(repoRoot, item));
    const updatedRelease = {
        ...rel,
        version: entry.version || rel.version,
        notes: entry.notes || '',
        keymap: entry.keymap || rel.keymap,
        eeHands: Boolean(entry.eeHands),
        publishedAt: new Date().toISOString(),
        files: promotedFiles,
        history: nextHistory,
    };

    manifest.releases[relIdx] = updatedRelease;
    manifest.schemaVersion = 2;
    manifest.updatedAt = new Date().toISOString();

    writeRawManifest(repoRoot, manifest);
    pruneUnreferencedFiles(repoRoot, manifest);

    const status = await getFirmwareManifest(repoRoot);
    return { ok: true, release: updatedRelease, ...status };
}

async function deleteHistoryEntry(repoRoot, releaseId, historyId) {
    const targetRelease = String(releaseId || '').trim();
    const targetHistory = String(historyId || '').trim();
    if (!targetRelease || !targetHistory) {
        throw new Error('Release ID and History ID are required.');
    }

    const manifest = readRawManifest(repoRoot);
    const relIdx = manifest.releases.findIndex((r) => r.id === targetRelease || r.keyboard === targetRelease);
    if (relIdx < 0) {
        throw new Error(`Published release "${targetRelease}" not found.`);
    }
    const rel = manifest.releases[relIdx];
    const before = (rel.history || []).length;
    rel.history = (rel.history || []).filter((h) => h.historyId !== targetHistory);
    if (rel.history.length === before) {
        throw new Error(`Historical version "${targetHistory}" not found.`);
    }

    manifest.updatedAt = new Date().toISOString();
    writeRawManifest(repoRoot, manifest);
    pruneUnreferencedFiles(repoRoot, manifest);

    const status = await getFirmwareManifest(repoRoot);
    return { ok: true, removedHistoryId: targetHistory, ...status };
}

async function publishManualForKeyboard(repoRoot, options = {}) {
    const keyboard = String(options.keyboard || '').trim();
    const keymap = String(options.keymap || 'default').trim();
    const markdown = String(options.markdown || '');

    if (!/^ergokeeb\/[a-zA-Z0-9_/-]+$/.test(keyboard) || keyboard.includes('..')) {
        throw new Error(`Invalid keyboard identifier: "${keyboard}" (must start with ergokeeb/)`);
    }
    if (!/^[a-zA-Z0-9_-]+$/.test(keymap) || keymap.includes('..')) {
        throw new Error(`Invalid keymap identifier: "${keymap}"`);
    }
    if (!markdown.trim()) {
        throw new Error('Manual Markdown content is empty. Generate a guide first.');
    }

    const boards = discoverAllKeyboards(repoRoot);
    const boardMeta = boards.find((b) => b.keyboard === keyboard) || null;
    const releaseId = keyboard.replace(/\//g, '_');

    const language = String(options.language || 'en').trim();
    const style = String(options.style || 'customer_card').trim();
    const engine = String(options.engine || 'local').trim();
    const configuratorUrl = String(options.configuratorUrl || CONFIGURATOR_URL).trim();

    let html = String(options.html || '').trim();
    let spec = null;
    try {
        spec = extractKeyboardGuideSpec(repoRoot, keyboard, keymap);
    } catch {
        spec = { keyboard, keyboardName: boardMeta?.displayName || keyboard };
    }
    if (!html) {
        html = renderPrintableGuideHtml(markdown, spec, { language, configuratorUrl });
    }

    const displayName = String(
        options.displayName || boardMeta?.displayName || spec?.keyboardName || keyboard.replace(/^ergokeeb\//, '')
    ).trim();

    // Optionally persist QUICK_SETUP_GUIDE.{md,html} into the keyboard directory as well
    if (options.saveToBoard !== false) {
        try {
            saveGuideToKeyboard(repoRoot, keyboard, keymap, markdown, html);
        } catch {
            // Continue publishing even if board-folder copy cannot be written
        }
    }

    const written = writeManualFilesForRelease(repoRoot, releaseId, markdown, html);
    const manual = {
        title: String(options.title || `${displayName} — Quick Setup Guide`).trim(),
        language,
        style,
        engine,
        updatedAt: new Date().toISOString(),
        ...written,
    };

    const manifest = readRawManifest(repoRoot);
    const existingIdx = manifest.releases.findIndex((r) => r.id === releaseId || r.keyboard === keyboard);

    let release;
    if (existingIdx >= 0) {
        release = {
            ...manifest.releases[existingIdx],
            manual,
        };
        manifest.releases[existingIdx] = release;
    } else {
        release = {
            id: releaseId,
            keyboard,
            keymap,
            displayName,
            version: 'manual',
            notes: '',
            pointingType: String(boardMeta?.pointingType || 'none'),
            processor: String(boardMeta?.processor || 'RP2040'),
            eeHands: false,
            publishedAt: new Date().toISOString(),
            files: [],
            manual,
            history: [],
        };
        manifest.releases.push(release);
    }

    manifest.releases.sort((a, b) => String(a.displayName || '').localeCompare(String(b.displayName || '')));
    manifest.schemaVersion = 2;
    manifest.updatedAt = new Date().toISOString();

    writeRawManifest(repoRoot, manifest);
    pruneUnreferencedFiles(repoRoot, manifest);

    const status = await getFirmwareManifest(repoRoot);
    return { ok: true, release, manual, ...status };
}

async function removeManualForKeyboard(repoRoot, releaseId) {
    const target = String(releaseId || '').trim();
    if (!target) {
        throw new Error('Release ID is required.');
    }
    const manifest = readRawManifest(repoRoot);
    const relIdx = manifest.releases.findIndex((r) => r.id === target || r.keyboard === target);
    if (relIdx < 0) {
        throw new Error(`Published release "${target}" not found.`);
    }
    manifest.releases[relIdx] = {
        ...manifest.releases[relIdx],
        manual: null,
    };
    manifest.updatedAt = new Date().toISOString();
    writeRawManifest(repoRoot, manifest);
    pruneUnreferencedFiles(repoRoot, manifest);

    const status = await getFirmwareManifest(repoRoot);
    return { ok: true, removedReleaseId: target, ...status };
}

async function removeLatestRelease(repoRoot, releaseId) {
    const target = String(releaseId || '').trim();
    if (!target) {
        throw new Error('Release ID is required.');
    }
    const manifest = readRawManifest(repoRoot);
    const before = manifest.releases.length;
    manifest.releases = manifest.releases.filter((r) => r.id !== target && r.keyboard !== target);
    if (manifest.releases.length === before) {
        throw new Error(`Published release "${target}" not found.`);
    }
    manifest.updatedAt = new Date().toISOString();
    writeRawManifest(repoRoot, manifest);
    pruneUnreferencedFiles(repoRoot, manifest);

    const status = await getFirmwareManifest(repoRoot);
    return { ok: true, removedId: target, ...status };
}

async function uploadLatestToConfigurator(repoRoot, options = {}) {
    const remote = sanitizeGitRef(options.remote || 'origin') || 'origin';
    if (remote === 'upstream') {
        throw new Error('Safety block: Refusing to push to "upstream". Use "origin" instead.');
    }

    const includeConfiguratorUi = Boolean(options.includeConfiguratorUi);
    const logs = [];
    const log = (step, text, ok = true) => logs.push({ step, text, ok, ts: new Date().toISOString() });

    const branchRes = await runGit(['branch', '--show-current'], repoRoot, 8000);
    const branch = branchRes.ok && branchRes.stdout.trim() ? branchRes.stdout.trim() : 'vial';

    const stageTargets = includeConfiguratorUi
        ? ['public-configurator']
        : [FIRMWARE_REL_DIR, 'public-configurator/.gitignore'];

    const addRes = await runGit(['add', '-A', '--', ...stageTargets], repoRoot, 20000);
    if (!addRes.ok) {
        log('stage', addRes.stderr || addRes.error || 'git add failed', false);
        throw new Error(`Failed to stage firmware files: ${addRes.stderr || addRes.error}`);
    }
    log('stage', `Staged ${stageTargets.join(', ')}`);

    const cachedRes = await runGit(['diff', '--cached', '--name-only'], repoRoot, 10000);
    const committedFiles = (cachedRes.stdout || '')
        .split(/\r?\n/)
        .map((s) => s.trim())
        .filter(Boolean);

    let commitHash = null;
    if (committedFiles.length > 0) {
        const msg = String(options.commitMessage || '').trim() || 'firmware: publish latest ErgoKeeb firmware to config.ergokeeb.com';
        const commitRes = await runGit(['commit', '-m', msg], repoRoot, 20000);
        if (!commitRes.ok) {
            log('commit', commitRes.stderr || commitRes.stdout || commitRes.error || 'git commit failed', false);
            throw new Error(`Git commit failed: ${commitRes.stderr || commitRes.stdout || commitRes.error}`);
        }
        const hashRes = await runGit(['rev-parse', '--short', 'HEAD'], repoRoot, 6000);
        commitHash = hashRes.ok ? hashRes.stdout.trim() : null;
        log('commit', `Committed ${committedFiles.length} file(s)${commitHash ? ` (${commitHash})` : ''}`);
    } else {
        log('commit', 'No new staged changes — pushing any existing local commits.');
    }

    const pushRes = await runGit(['push', remote, branch], repoRoot, 60000);
    if (!pushRes.ok) {
        log('push', pushRes.stderr || pushRes.stdout || pushRes.error || 'git push failed', false);
        throw new Error(`Git push to ${remote}/${branch} failed: ${pushRes.stderr || pushRes.stdout || pushRes.error}`);
    }
    log('push', `Pushed to ${remote}/${branch}. Cloudflare / GitHub Pages will redeploy ${CONFIGURATOR_URL}.`);

    const status = await getFirmwareManifest(repoRoot);
    return {
        ok: true,
        logs,
        committedFiles,
        commitHash,
        branch,
        remote,
        configuratorUrl: CONFIGURATOR_URL,
        ...status,
    };
}

function escapeRegExp(str) {
    return String(str || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function renamePublishedReleases(repoRoot, oldTopSlug, newTopSlug, newDisplayName = '') {
    const manifest = readRawManifest(repoRoot);
    const fwDir = getFirmwareDir(repoRoot);
    const oldExact = `ergokeeb/${oldTopSlug}`;
    const oldPrefixPath = `ergokeeb/${oldTopSlug}/`;
    const oldFilePrefix = `ergokeeb_${oldTopSlug}_`;
    const newFilePrefix = `ergokeeb_${newTopSlug}_`;
    const renamedFiles = [];
    let updatedCount = 0;

    const kbRefRe = new RegExp(`ergokeeb/${escapeRegExp(oldTopSlug)}(?=[/:\\s"'` + '`' + `<)]|$)`, 'g');
    const fileRefRe = new RegExp(`ergokeeb_${escapeRegExp(oldTopSlug)}_`, 'g');

    function renameFileEntry(f, targetRelDir = '') {
        const oldRel = fileRelPath(f);
        if (!oldRel) return f;
        let nextFilename = f.filename;
        if (nextFilename.startsWith(oldFilePrefix)) {
            nextFilename = newFilePrefix + nextFilename.slice(oldFilePrefix.length);
        }
        const nextRel = targetRelDir ? toPosix(path.join(targetRelDir, nextFilename)) : nextFilename;
        if (nextRel !== oldRel) {
            const oldAbs = path.join(fwDir, oldRel);
            const newAbs = path.join(fwDir, nextRel);
            if (fs.existsSync(oldAbs) && !fs.existsSync(newAbs)) {
                fs.mkdirSync(path.dirname(newAbs), { recursive: true });
                fs.renameSync(oldAbs, newAbs);
                renamedFiles.push({ from: oldRel, to: nextRel });
            }
        }
        return {
            ...f,
            filename: nextFilename,
            relPath: nextRel,
            url: buildFirmwareUrl(nextRel),
        };
    }

    manifest.releases = manifest.releases.map((rel) => {
        if (rel.keyboard !== oldExact && !String(rel.keyboard || '').startsWith(oldPrefixPath)) {
            return rel;
        }
        updatedCount++;
        const oldId = rel.id;
        const newKeyboard = rel.keyboard.replace(/^ergokeeb\/[^/]+/, `ergokeeb/${newTopSlug}`);
        const newId = newKeyboard.replace(/\//g, '_');

        const nextFiles = (rel.files || []).map((f) => renameFileEntry(f, ''));

        // Rename history directory if present
        const oldHistDir = path.join(fwDir, 'history', oldId);
        const newHistDir = path.join(fwDir, 'history', newId);
        if (oldId !== newId && fs.existsSync(oldHistDir) && !fs.existsSync(newHistDir)) {
            fs.mkdirSync(path.dirname(newHistDir), { recursive: true });
            fs.renameSync(oldHistDir, newHistDir);
            renamedFiles.push({ from: `history/${oldId}`, to: `history/${newId}` });
        }

        const nextHistory = (rel.history || []).map((h) => {
            const histRelDir = toPosix(path.join('history', newId, h.historyId));
            return {
                ...h,
                files: (h.files || []).map((f) => {
                    const oldRel = fileRelPath(f);
                    const mappedOldRel = oldId !== newId && oldRel.startsWith(`history/${oldId}/`)
                        ? `history/${newId}/${oldRel.slice(`history/${oldId}/`.length)}`
                        : oldRel;
                    return renameFileEntry({ ...f, relPath: mappedOldRel }, histRelDir);
                }),
            };
        });

        let nextManual = rel.manual || null;
        if (nextManual && typeof nextManual === 'object') {
            const safeNewId = slugifySegment(newId, 'keyboard').replace(/\./g, '_');
            const oldHtmlRel = toPosix(nextManual.htmlRelPath || '');
            const oldMdRel = toPosix(nextManual.mdRelPath || '');
            const newHtmlFilename = `${safeNewId}_manual.html`;
            const newMdFilename = `${safeNewId}_manual.md`;
            const newHtmlRel = `manuals/${newHtmlFilename}`;
            const newMdRel = `manuals/${newMdFilename}`;

            const updateManualFile = (srcRel, dstRel) => {
                if (!srcRel) return;
                const srcAbs = path.join(fwDir, srcRel);
                const dstAbs = path.join(fwDir, dstRel);
                if (!fs.existsSync(srcAbs)) return;
                let txt = fs.readFileSync(srcAbs, 'utf8');
                txt = txt.replace(kbRefRe, `ergokeeb/${newTopSlug}`).replace(fileRefRe, newFilePrefix);
                if (dstRel !== srcRel && !fs.existsSync(dstAbs)) {
                    fs.mkdirSync(path.dirname(dstAbs), { recursive: true });
                    fs.writeFileSync(dstAbs, txt, 'utf8');
                    fs.unlinkSync(srcAbs);
                    renamedFiles.push({ from: srcRel, to: dstRel });
                } else {
                    fs.writeFileSync(srcAbs, txt, 'utf8');
                }
            };

            updateManualFile(oldHtmlRel, newHtmlRel);
            updateManualFile(oldMdRel, newMdRel);

            const htmlAbs = path.join(fwDir, newHtmlRel);
            const mdAbs = path.join(fwDir, newMdRel);
            nextManual = {
                ...nextManual,
                title: newDisplayName ? `${newDisplayName} — Quick Setup Guide` : nextManual.title,
                htmlFilename: newHtmlFilename,
                htmlRelPath: newHtmlRel,
                htmlUrl: buildFirmwareUrl(newHtmlRel),
                htmlSizeBytes: fs.existsSync(htmlAbs) ? fs.statSync(htmlAbs).size : nextManual.htmlSizeBytes,
                mdFilename: newMdFilename,
                mdRelPath: newMdRel,
                mdUrl: buildFirmwareUrl(newMdRel),
                mdSizeBytes: fs.existsSync(mdAbs) ? fs.statSync(mdAbs).size : nextManual.mdSizeBytes,
                updatedAt: new Date().toISOString(),
            };
        }

        return {
            ...rel,
            id: newId,
            keyboard: newKeyboard,
            displayName: newDisplayName || rel.displayName,
            files: nextFiles,
            history: nextHistory,
            manual: nextManual,
        };
    });

    if (updatedCount > 0) {
        manifest.releases.sort((a, b) => String(a.displayName || '').localeCompare(String(b.displayName || '')));
        manifest.updatedAt = new Date().toISOString();
        writeRawManifest(repoRoot, manifest);
        pruneUnreferencedFiles(repoRoot, manifest);
    }

    return { updatedCount, renamedFiles };
}

function removePublishedReleasesByKeyboard(repoRoot, keyboardPrefix) {
    const manifest = readRawManifest(repoRoot);
    const prefix = String(keyboardPrefix || '').replace(/\/+$/, '');
    const removedIds = [];
    manifest.releases = manifest.releases.filter((rel) => {
        const match = rel.keyboard === prefix || String(rel.keyboard || '').startsWith(`${prefix}/`);
        if (match) removedIds.push(rel.id);
        return !match;
    });

    if (removedIds.length > 0) {
        manifest.updatedAt = new Date().toISOString();
        writeRawManifest(repoRoot, manifest);
        pruneUnreferencedFiles(repoRoot, manifest);
    }

    return { removedIds };
}

module.exports = {
    FIRMWARE_REL_DIR,
    MANIFEST_REL_PATH,
    CONFIGURATOR_URL,
    getFirmwareManifest,
    markArtifactAsLatest,
    promoteHistoryToLatest,
    deleteHistoryEntry,
    publishManualForKeyboard,
    removeManualForKeyboard,
    removeLatestRelease,
    renamePublishedReleases,
    removePublishedReleasesByKeyboard,
    uploadLatestToConfigurator,
};
