// ErgoKeeb Firmware Studio - Latest Firmware Publisher for config.ergokeeb.com
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { execFile } = require('child_process');
const { discoverAllKeyboards } = require('./keyboard-manager');

const FIRMWARE_REL_DIR = 'public-configurator/firmware';
const MANIFEST_REL_PATH = 'public-configurator/firmware/manifest.json';
const CONFIGURATOR_URL = 'https://config.ergokeeb.com/';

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

function readRawManifest(repoRoot) {
    const manifestPath = getManifestPath(repoRoot);
    try {
        if (fs.existsSync(manifestPath)) {
            const parsed = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
            if (parsed && Array.isArray(parsed.releases)) {
                return {
                    schemaVersion: 1,
                    updatedAt: parsed.updatedAt || null,
                    releases: parsed.releases,
                };
            }
        }
    } catch {
        // Fallback to empty manifest if file is corrupt
    }
    return {
        schemaVersion: 1,
        updatedAt: null,
        releases: [],
    };
}

function writeRawManifest(repoRoot, manifest) {
    const fwDir = getFirmwareDir(repoRoot);
    fs.mkdirSync(fwDir, { recursive: true });
    const manifestPath = getManifestPath(repoRoot);
    fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + '\n', 'utf8');
}

function pruneUnreferencedFiles(repoRoot, manifest) {
    const fwDir = getFirmwareDir(repoRoot);
    if (!fs.existsSync(fwDir)) return;
    const keep = new Set(['manifest.json']);
    for (const rel of manifest.releases || []) {
        for (const f of rel.files || []) {
            if (f && f.filename) keep.add(f.filename);
        }
    }
    for (const entry of fs.readdirSync(fwDir)) {
        if (keep.has(entry)) continue;
        if (!entry.toLowerCase().endsWith('.uf2')) continue;
        const full = path.join(fwDir, entry);
        try {
            if (fs.statSync(full).isFile()) {
                fs.unlinkSync(full);
            }
        } catch {
            // Ignore cleanup errors
        }
    }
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

function copyAndDescribeUf2(repoRoot, filename, role = 'standard') {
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

    const fwDir = getFirmwareDir(repoRoot);
    fs.mkdirSync(fwDir, { recursive: true });
    const destPath = path.join(fwDir, safeName);
    fs.writeFileSync(destPath, buf);

    const sha256 = crypto.createHash('sha256').update(buf).digest('hex');
    const roleLabel =
        role === 'left'
            ? 'Left Half (EE_HANDS)'
            : role === 'right'
              ? 'Right Half (EE_HANDS)'
              : 'Standard UF2';

    return {
        filename: safeName,
        role,
        label: roleLabel,
        url: `./firmware/${encodeURIComponent(safeName).replace(/%20/g, '%20')}`,
        sizeBytes: buf.length,
        sha256,
        sha256Short: sha256.slice(0, 12),
    };
}

async function getFirmwareManifest(repoRoot) {
    const manifest = readRawManifest(repoRoot);
    const fwDir = getFirmwareDir(repoRoot);

    const annotatedReleases = manifest.releases.map((rel) => ({
        ...rel,
        files: (rel.files || []).map((f) => ({
            ...f,
            existsOnDisk: Boolean(f && f.filename && fs.existsSync(path.join(fwDir, f.filename))),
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

    const files = [];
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
                files.push(copyAndDescribeUf2(repoRoot, safeFilename, 'standard'));
            }
            files.push(copyAndDescribeUf2(repoRoot, exactLeftName, 'left'));
            files.push(copyAndDescribeUf2(repoRoot, exactRightName, 'right'));
        } else {
            const primaryRole = matchesExactLeft ? 'left' : matchesExactRight ? 'right' : 'standard';
            files.push(copyAndDescribeUf2(repoRoot, safeFilename, primaryRole));
            if (includeEeHandsPair && (matchesExactLeft || matchesExactRight)) {
                const siblingName = matchesExactLeft ? exactRightName : exactLeftName;
                const siblingRole = matchesExactLeft ? 'right' : 'left';
                if (fs.existsSync(path.join(repoRoot, siblingName))) {
                    eeHands = true;
                    files.push(copyAndDescribeUf2(repoRoot, siblingName, siblingRole));
                }
            }
        }
    } else {
        // Fallback for non-standard filenames: only classify as EE_HANDS when both _left & _right exist on disk
        const baseName = safeFilename.replace(/_(left|right)\.uf2$/i, '').replace(/\.uf2$/i, '');
        const leftName = `${baseName}_left.uf2`;
        const rightName = `${baseName}_right.uf2`;
        const hasLeft = fs.existsSync(path.join(repoRoot, leftName));
        const hasRight = fs.existsSync(path.join(repoRoot, rightName));
        if (includeEeHandsPair && hasLeft && hasRight) {
            eeHands = true;
            if (!/_(left|right)\.uf2$/i.test(safeFilename) && fs.existsSync(path.join(repoRoot, safeFilename))) {
                files.push(copyAndDescribeUf2(repoRoot, safeFilename, 'standard'));
            }
            files.push(copyAndDescribeUf2(repoRoot, leftName, 'left'));
            files.push(copyAndDescribeUf2(repoRoot, rightName, 'right'));
        } else {
            files.push(copyAndDescribeUf2(repoRoot, safeFilename, 'standard'));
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
        files,
    };

    const manifest = readRawManifest(repoRoot);
    const existingIdx = manifest.releases.findIndex((r) => r.id === releaseId || r.keyboard === keyboard);
    if (existingIdx >= 0) {
        manifest.releases[existingIdx] = release;
    } else {
        manifest.releases.push(release);
    }
    manifest.releases.sort((a, b) => String(a.displayName || '').localeCompare(String(b.displayName || '')));
    manifest.updatedAt = new Date().toISOString();

    writeRawManifest(repoRoot, manifest);
    pruneUnreferencedFiles(repoRoot, manifest);

    const status = await getFirmwareManifest(repoRoot);
    return { ok: true, release, ...status };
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

    // Safety: never stage Studio local config files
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

module.exports = {
    FIRMWARE_REL_DIR,
    MANIFEST_REL_PATH,
    CONFIGURATOR_URL,
    getFirmwareManifest,
    markArtifactAsLatest,
    removeLatestRelease,
    uploadLatestToConfigurator,
};
