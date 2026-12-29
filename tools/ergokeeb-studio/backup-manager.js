// ErgoKeeb Firmware Studio - GitHub Backup, Snapshot Tags, Releases & Restore Manager
const fs = require('fs');
const path = require('path');
const { execFile } = require('child_process');

const PREFS_FILE = path.join(__dirname, 'backup-config.json');

function defaultPrefs() {
    return {
        remote: 'origin',
        branch: '', // empty = current checked-out branch
        scope: 'ergokeeb_and_studio', // active_keyboard | ergokeeb_and_studio | all | custom
        createTag: false,
        createReleaseWithUf2: false,
        lastBackupAt: null,
        lastBackupCommit: null,
        lastBackupUrl: null,
    };
}

function loadPrefs() {
    try {
        if (fs.existsSync(PREFS_FILE)) {
            return { ...defaultPrefs(), ...JSON.parse(fs.readFileSync(PREFS_FILE, 'utf8')) };
        }
    } catch {
        // fallback to defaults
    }
    return defaultPrefs();
}

function savePrefs(patch) {
    const merged = { ...loadPrefs(), ...(patch || {}) };
    fs.writeFileSync(PREFS_FILE, JSON.stringify(merged, null, 2) + '\n', 'utf8');
    return merged;
}

function runCmd(cmd, args, cwd, timeout = 30000) {
    return new Promise((resolve) => {
        execFile(cmd, args, { cwd, timeout, maxBuffer: 4 * 1024 * 1024, windowsHide: true }, (err, stdout, stderr) => {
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

function parseGitHubWebUrl(remoteUrl) {
    if (!remoteUrl) return null;
    const trimmed = remoteUrl.trim();
    // https://github.com/user/repo.git -> https://github.com/user/repo
    let m = trimmed.match(/^https?:\/\/github\.com\/([^/]+)\/([^/]+?)(?:\.git)?$/i);
    if (m) return `https://github.com/${m[1]}/${m[2]}`;
    // git@github.com:user/repo.git -> https://github.com/user/repo
    m = trimmed.match(/^git@github\.com:([^/]+)\/([^/]+?)(?:\.git)?$/i);
    if (m) return `https://github.com/${m[1]}/${m[2]}`;
    return null;
}

function parseStatusPorcelain(output, activeKeyboard) {
    if (!output) return [];
    const activePrefix = activeKeyboard ? `keyboards/${activeKeyboard}/` : '';
    const files = [];

    for (const line of output.split(/\r?\n/)) {
        if (!line || line.length < 4) continue;
        const xy = line.slice(0, 2);
        let filePath = line.slice(3).trim();
        // Handle quoted paths or rename arrows
        if (filePath.includes(' -> ')) filePath = filePath.split(' -> ').pop().trim();
        filePath = filePath.replace(/^"|"$/g, '');

        let status = 'M';
        if (xy === '??') status = '??';
        else if (xy.includes('D')) status = 'D';
        else if (xy.includes('A')) status = 'A';
        else if (xy.includes('R')) status = 'R';

        let category = 'other';
        if (activePrefix && filePath.startsWith(activePrefix)) category = 'active_keyboard';
        else if (filePath.startsWith('keyboards/ergokeeb/')) category = 'ergokeeb';
        else if (filePath.startsWith('tools/ergokeeb-studio/')) category = 'studio';

        files.push({ status, xy, path: filePath, category });
    }
    return files;
}

async function getBackupStatus(repoRoot, activeKeyboard = 'ergokeeb/rev4_1_trackball_dual') {
    const prefs = loadPrefs();

    const [branchRes, remotesRes, statusRes, userRes, emailRes, logRes, tagsRes, ghRes] = await Promise.all([
        runCmd('git', ['branch', '--show-current'], repoRoot, 8000),
        runCmd('git', ['remote', '-v'], repoRoot, 8000),
        runCmd('git', ['status', '--porcelain', '-uall'], repoRoot, 10000),
        runCmd('git', ['config', 'user.name'], repoRoot, 5000),
        runCmd('git', ['config', 'user.email'], repoRoot, 5000),
        runCmd('git', ['log', '-n', '15', '--format=%H%x1f%h%x1f%s%x1f%an%x1f%ar%x1f%ci'], repoRoot, 8000),
        runCmd('git', ['tag', '-l', 'backup-*', '--sort=-creatordate'], repoRoot, 8000),
        runCmd('gh', ['auth', 'status'], repoRoot, 6000),
    ]);

    const currentBranch = branchRes.ok ? branchRes.stdout.trim() : 'main';

    // Parse remotes
    const remoteMap = new Map();
    for (const line of (remotesRes.stdout || '').split(/\r?\n/)) {
        const m = line.match(/^(\S+)\s+(\S+)\s+\((fetch|push)\)$/);
        if (!m) continue;
        if (!remoteMap.has(m[1])) {
            remoteMap.set(m[1], { name: m[1], url: m[2], webUrl: parseGitHubWebUrl(m[2]) });
        }
    }
    const remotes = Array.from(remoteMap.values());
    const activeRemoteName = remoteMap.has(prefs.remote) ? prefs.remote : remotes[0]?.name || 'origin';
    const activeRemote = remoteMap.get(activeRemoteName) || null;
    const webUrl = activeRemote?.webUrl || null;

    // Ahead / behind vs remote/currentBranch
    let ahead = 0;
    let behind = 0;
    const revRes = await runCmd(
        'git',
        ['rev-list', '--left-right', '--count', `${activeRemoteName}/${currentBranch}...HEAD`],
        repoRoot,
        6000
    );
    if (revRes.ok && revRes.stdout) {
        const parts = revRes.stdout.trim().split(/\s+/);
        behind = Number(parts[0]) || 0;
        ahead = Number(parts[1]) || 0;
    }

    // Changed files
    const changedFiles = parseStatusPorcelain(statusRes.stdout, activeKeyboard);

    // Recent commits
    const commits = [];
    for (const line of (logRes.stdout || '').split(/\r?\n/)) {
        if (!line.trim()) continue;
        const [hash, shortHash, subject, author, relDate, isoDate] = line.split('\x1f');
        commits.push({
            hash,
            shortHash,
            subject,
            author,
            relDate,
            isoDate,
            url: webUrl ? `${webUrl}/commit/${hash}` : null,
        });
    }

    // Backup tags
    const tags = (tagsRes.stdout || '')
        .split(/\r?\n/)
        .map((t) => t.trim())
        .filter(Boolean)
        .slice(0, 15)
        .map((name) => ({
            name,
            url: webUrl ? `${webUrl}/releases/tag/${encodeURIComponent(name)}` : null,
        }));

    // GitHub CLI status
    const ghCombined = `${ghRes.stdout}\n${ghRes.stderr}`;
    const ghMatch = ghCombined.match(/Logged in to github\.com account\s+(\S+)/i);
    const ghAuth = {
        installed: !ghCombined.includes('ENOENT'),
        loggedIn: ghRes.ok || Boolean(ghMatch),
        account: ghMatch ? ghMatch[1] : null,
    };

    return {
        currentBranch,
        remotes,
        activeRemote: activeRemoteName,
        webUrl,
        ahead,
        behind,
        gitUser: {
            name: userRes.stdout.trim(),
            email: emailRes.stdout.trim(),
        },
        ghAuth,
        changedFiles,
        commits,
        tags,
        prefs,
    };
}

function makeTimestampTag(slug) {
    const now = new Date();
    const pad = (n) => String(n).padStart(2, '0');
    const stamp = `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}-${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`;
    const cleanSlug = String(slug || 'ergokeeb')
        .replace(/^ergokeeb\//, '')
        .replace(/[^a-zA-Z0-9_-]+/g, '-')
        .replace(/^-|-$/g, '')
        .toLowerCase();
    return `backup-${cleanSlug}-${stamp}`;
}

function sanitizeGitRef(name) {
    const s = String(name || '').trim();
    if (!s) return '';
    if (!/^[a-zA-Z0-9._/-]+$/.test(s) || s.includes('..') || s.startsWith('-')) {
        throw new Error(`Invalid git ref name: "${s}"`);
    }
    return s;
}

async function fetchFromRemote(repoRoot, remote = 'origin') {
    const safeRemote = sanitizeGitRef(remote) || 'origin';
    const res = await runCmd('git', ['fetch', safeRemote, '--tags'], repoRoot, 30000);
    if (!res.ok) {
        throw new Error(`git fetch ${safeRemote} failed: ${res.stderr || res.error}`);
    }
    return { ok: true, remote: safeRemote, output: (res.stdout + '\n' + res.stderr).trim() };
}

async function runGitHubBackup(repoRoot, options = {}) {
    const logs = [];
    const log = (step, text, ok = true) => logs.push({ step, text, ok, ts: new Date().toISOString() });

    const remote = sanitizeGitRef(options.remote || 'origin') || 'origin';
    if (remote === 'upstream' && !options.allowUpstream) {
        throw new Error('Safety block: Refusing to push to "upstream" (vial-kb/vial-qmk). Use "origin" (your GitHub fork) instead.');
    }

    const activeKeyboard = String(options.keyboard || 'ergokeeb/rev4_1_trackball_dual').trim();
    const scope = String(options.scope || 'ergokeeb_and_studio').trim();
    const createTag = Boolean(options.createTag);
    const createReleaseWithUf2 = Boolean(options.createReleaseWithUf2);
    const uf2Filename = String(options.uf2Filename || '').trim();

    const branchRes = await runCmd('git', ['branch', '--show-current'], repoRoot, 8000);
    const currentBranch = branchRes.ok && branchRes.stdout.trim() ? branchRes.stdout.trim() : 'vial';
    const targetBranch = sanitizeGitRef(options.branch) || currentBranch;

    // 1. Stage selected files safely
    let stageArgs = [];
    if (scope === 'custom' && Array.isArray(options.files) && options.files.length > 0) {
        const safeFiles = options.files
            .map((f) => String(f).trim())
            .filter((f) => f && !f.startsWith('-') && !f.includes('..'));
        if (!safeFiles.length) throw new Error('No valid files selected to back up.');
        stageArgs = ['add', '-A', '--', ...safeFiles];
    } else if (scope === 'active_keyboard') {
        const kbRel = `keyboards/${activeKeyboard}`;
        stageArgs = ['add', '-A', '--', kbRel];
    } else if (scope === 'ergokeeb_and_studio') {
        const targets = [];
        if (fs.existsSync(path.join(repoRoot, 'keyboards', 'ergokeeb'))) targets.push('keyboards/ergokeeb');
        if (fs.existsSync(path.join(repoRoot, 'tools', 'ergokeeb-studio'))) targets.push('tools/ergokeeb-studio');
        stageArgs = ['add', '-A', '--', ...targets];
    } else if (scope === 'all') {
        stageArgs = ['add', '-A'];
    } else {
        throw new Error(`Unknown backup scope: ${scope}`);
    }

    log('stage', `$ git ${stageArgs.join(' ')}`);
    const addRes = await runCmd('git', stageArgs, repoRoot, 15000);
    if (!addRes.ok) {
        throw new Error(`Failed to stage files: ${addRes.stderr || addRes.error}`);
    }

    // 2. Check if there are staged changes to commit
    const diffCachedRes = await runCmd('git', ['diff', '--cached', '--stat'], repoRoot, 10000);
    const hasStaged = Boolean(diffCachedRes.stdout.trim());

    let committed = false;
    let commitHash = null;
    if (hasStaged) {
        const stamp = new Date().toISOString().replace('T', ' ').slice(0, 19);
        const msg =
            String(options.message || '').trim() ||
            `backup(ergokeeb): ${activeKeyboard.replace(/^ergokeeb\//, '')} (${stamp})`;

        log('commit', `$ git commit -m "${msg}"`);
        const commitRes = await runCmd('git', ['commit', '-m', msg], repoRoot, 15000);
        if (!commitRes.ok) {
            throw new Error(`git commit failed: ${commitRes.stderr || commitRes.stdout || commitRes.error}`);
        }
        committed = true;
        log('commit', commitRes.stdout.split(/\r?\n/)[0] || 'Committed staged changes.');
    } else {
        log('commit', 'No new staged changes to commit — checking remote sync / push.');
    }

    const headRes = await runCmd('git', ['rev-parse', 'HEAD'], repoRoot, 5000);
    commitHash = headRes.ok ? headRes.stdout.trim() : null;

    // 3. Push branch to GitHub remote
    const refspec = targetBranch === currentBranch ? currentBranch : `HEAD:refs/heads/${targetBranch}`;
    log('push', `$ git push ${remote} ${refspec}`);
    const pushRes = await runCmd('git', ['push', remote, refspec], repoRoot, 45000);
    if (!pushRes.ok) {
        throw new Error(`git push failed: ${pushRes.stderr || pushRes.stdout || pushRes.error}`);
    }
    log('push', (pushRes.stderr || pushRes.stdout || `Pushed to ${remote}/${targetBranch}`).trim());

    // 4. Optional backup snapshot tag
    let tagName = null;
    let releaseUrl = null;
    if (createTag || createReleaseWithUf2) {
        tagName = sanitizeGitRef(options.tagName) || makeTimestampTag(activeKeyboard);
        const tagMsg = `ErgoKeeb Firmware Studio backup for ${activeKeyboard}`;
        log('tag', `$ git tag -a ${tagName} -m "${tagMsg}"`);
        const tagRes = await runCmd('git', ['tag', '-a', tagName, '-m', tagMsg], repoRoot, 10000);
        if (!tagRes.ok) {
            throw new Error(`git tag failed: ${tagRes.stderr || tagRes.error}`);
        }
        log('tag', `$ git push ${remote} ${tagName}`);
        const pushTagRes = await runCmd('git', ['push', remote, tagName], repoRoot, 30000);
        if (!pushTagRes.ok) {
            throw new Error(`git push tag failed: ${pushTagRes.stderr || pushTagRes.error}`);
        }
        log('tag', `Pushed snapshot tag ${tagName} to ${remote}.`);
    }

    // 5. Optional GitHub Release with compiled .uf2 firmware attached
    if (createReleaseWithUf2 && tagName) {
        if (!/^[a-zA-Z0-9._ -]+\.uf2$/i.test(uf2Filename) || uf2Filename.includes('..')) {
            throw new Error('Select a valid .uf2 firmware artifact to attach to the GitHub Release.');
        }
        const uf2Path = path.join(repoRoot, uf2Filename);
        if (!fs.existsSync(uf2Path)) {
            throw new Error(`UF2 file not found: ${uf2Filename}`);
        }

        const remoteUrlRes = await runCmd('git', ['remote', 'get-url', remote], repoRoot, 5000);
        const webUrl = parseGitHubWebUrl(remoteUrlRes.stdout);
        const repoSlug = webUrl ? webUrl.replace('https://github.com/', '') : null;

        const ghArgs = [
            'release',
            'create',
            tagName,
            uf2Path,
            '--title',
            `ErgoKeeb Backup ${tagName}`,
            '--notes',
            `Automated firmware backup from ErgoKeeb Firmware Studio.\n\n- Keyboard: \`${activeKeyboard}\`\n- Firmware: \`${uf2Filename}\`\n- Commit: \`${commitHash ? commitHash.slice(0, 10) : 'HEAD'}\``,
        ];
        if (repoSlug) {
            ghArgs.push('--repo', repoSlug);
        }

        log('release', `$ gh release create ${tagName} ${uf2Filename}`);
        const relRes = await runCmd('gh', ghArgs, repoRoot, 45000);
        if (!relRes.ok) {
            throw new Error(`GitHub release upload failed: ${relRes.stderr || relRes.stdout || relRes.error}`);
        }
        releaseUrl = relRes.stdout.trim().split(/\r?\n/).pop();
        log('release', `Published GitHub Release: ${releaseUrl}`);
    }

    // Resolve GitHub commit URL & persist backup prefs
    const remoteUrlRes = await runCmd('git', ['remote', 'get-url', remote], repoRoot, 5000);
    const webUrl = parseGitHubWebUrl(remoteUrlRes.stdout);
    const commitUrl = webUrl && commitHash ? `${webUrl}/commit/${commitHash}` : null;

    savePrefs({
        remote,
        branch: options.branch || '',
        scope: scope === 'custom' ? loadPrefs().scope : scope,
        createTag,
        createReleaseWithUf2,
        lastBackupAt: new Date().toISOString(),
        lastBackupCommit: commitHash ? commitHash.slice(0, 10) : null,
        lastBackupUrl: releaseUrl || commitUrl || webUrl,
    });

    return {
        ok: true,
        committed,
        commitHash,
        shortHash: commitHash ? commitHash.slice(0, 10) : null,
        remote,
        branch: targetBranch,
        tagName,
        commitUrl,
        releaseUrl,
        logs,
    };
}

async function inspectCommit(repoRoot, hash) {
    const safeHash = String(hash || '').trim();
    if (!/^[a-fA-F0-9]{6,40}$/.test(safeHash)) {
        throw new Error('Invalid commit hash');
    }
    const res = await runCmd('git', ['show', '--stat', '--format=fuller', safeHash], repoRoot, 10000);
    if (!res.ok) throw new Error(res.stderr || 'Failed to inspect commit');
    return { ok: true, hash: safeHash, details: res.stdout };
}

async function restoreFromCommit(repoRoot, hash, targetPath) {
    const safeHash = String(hash || '').trim();
    if (!/^[a-fA-F0-9]{6,40}$/.test(safeHash)) {
        throw new Error('Invalid commit hash');
    }
    const cleanPath = String(targetPath || '').trim().replace(/\\/g, '/');
    if (!cleanPath || cleanPath.includes('..') || cleanPath.startsWith('/') || cleanPath.startsWith('-')) {
        throw new Error('Invalid restore path');
    }
    // Only allow restoring within keyboards/ergokeeb/ or tools/ergokeeb-studio/ for safety
    if (!cleanPath.startsWith('keyboards/ergokeeb/') && !cleanPath.startsWith('tools/ergokeeb-studio/')) {
        throw new Error('Restore is restricted to keyboards/ergokeeb/ or tools/ergokeeb-studio/ for safety.');
    }

    const res = await runCmd('git', ['checkout', safeHash, '--', cleanPath], repoRoot, 15000);
    if (!res.ok) {
        throw new Error(`Restore failed: ${res.stderr || res.error}`);
    }
    return {
        ok: true,
        hash: safeHash,
        restoredPath: cleanPath,
        message: `Restored ${cleanPath} from commit ${safeHash.slice(0, 8)} into your working directory.`,
    };
}

module.exports = {
    loadPrefs,
    savePrefs,
    getBackupStatus,
    fetchFromRemote,
    runGitHubBackup,
    inspectCommit,
    restoreFromCommit,
};
