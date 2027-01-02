// ErgoKeeb Firmware Studio v2 - Core Frontend Controller

const BUILTIN_FEATURES = [
  { key: 'vial', title: 'Vial Live Configurator', desc: 'Real-time keymap, macro, tap-dance, and custom keycode editing in Vial.' },
  { key: 'via', title: 'VIA Protocol Support', desc: 'Core dynamic keymap EEPROM protocol required by Vial.' },
  { key: 'vialRgb', title: 'VialRGB Lighting Control', desc: 'Configure RGB Matrix effects & brightness directly inside Vial.' },
  { key: 'rgbMatrix', title: 'RGB Matrix (WS2812)', desc: 'Per-key addressable RGB animations (23 LEDs per half).' },
  { key: 'oled', title: 'OLED Display Support', desc: 'I2C OLED layer/keylog status & ErgoKeeb logo rendering.' },
  { key: 'combo', title: 'Vial Combos', desc: 'Press multiple keys simultaneously to emit custom outputs.' },
  { key: 'tapDance', title: 'Vial Tap Dance', desc: 'Different actions on tap, hold, double-tap, and tap-hold.' },
  { key: 'keyOverride', title: 'Key Overrides', desc: 'Customize shifted or modified key behavior in Vial.' },
  { key: 'capsWord', title: 'Caps Word', desc: 'Automatically capitalizes a single identifier/word until space.' },
  { key: 'mousekey', title: 'Mouse Keys', desc: 'Keyboard mouse clicks (BTN1-BTN5) and wheel keys on mouse layer.' },
  { key: 'nkro', title: 'N-Key Rollover (NKRO)', desc: 'Full simultaneous multi-key rollover over USB.' },
  { key: 'bootmagic', title: 'Bootmagic Reset', desc: 'Hold corner key while plugging in to enter bootloader.' },
  { key: 'extrakey', title: 'Media & System Keys', desc: 'Volume, mute, playback, and system power controls.' },
  { key: 'console', title: 'HID Debug Console', desc: 'Enable QMK Toolbox / hid_listen print debugging.' },
];

const TAB_META = {
  trackball: { title: 'Trackball & Scroll', subtitle: 'Configure left scroll trackball, right cursor trackball, and auto-mouse behavior.' },
  trackpad: { title: 'Trackpad (Cirque Pinnacle)', subtitle: 'Configure Cirque trackpad diameter, touch sensitivity, gestures, orientation, and speed.' },
  pins: { title: 'RP2040 MCU Pinout', subtitle: 'Assign peripheral & matrix GPIO pins with live conflict detection.' },
  display: { title: 'Display Content Manager', subtitle: 'Configure OLED or TFT LVGL screen text, widgets, layer labels, and orientation.' },
  rgb: { title: 'RGB per Layer', subtitle: 'Automatically change RGB Matrix / RGBLight color when switching layers.' },
  layout: { title: 'Keyboard Layout & Keymap Editor', subtitle: 'Visually edit layers, QMK/Vial keycodes, macros, and physical switch geometry.' },
  features: { title: 'Features & Custom Modules', subtitle: 'Toggle built-in QMK/Vial features and add, edit, or manage custom firmware modules.' },
  board: { title: 'Board Identity & Presets', subtitle: 'Manage USB VID/PID, split handedness, Vial unlock combo, and customer build presets.' },
  build: { title: 'Build & Test Firmware', subtitle: 'Compile RP2040 Vial .uf2 firmware via QMK MSYS and run C unit tests.' },
  flash: { title: 'Flash RP2040 Firmware', subtitle: 'Detect RPI-RP2 bootloader drives and flash left & right halves safely.' },
  tester: { title: 'Typing & Hardware QC Test', subtitle: 'Test typing WPM/layers, verify every switch, and test live left-scroll & right-cursor trackballs.' },
  guide: { title: 'AI Quick Setup Guide Generator', subtitle: 'Generate branded, printable customer setup cards, manuals, and store guides directly from real QMK specs.' },
  analytics: { title: 'Visit & Usage Analytics', subtitle: 'Monitor config.ergokeeb.com visits, connected keyboards, popular features, and firmware/manual downloads.' },
  backup: { title: 'GitHub Backup & Restore', subtitle: 'Commit and push ErgoKeeb firmware, Studio configs, snapshot tags, and .uf2 releases to GitHub.' },
};

const Studio = {
  keyboard: 'ergokeeb/rev4_1_trackball_dual',
  keymap: 'default',
  boards: [],
  activeBoardInfo: null,
  settings: null,
  previews: {},
  activePreviewFile: 'ergokeeb_generated_config.h',
  dirty: false,
  buildRunning: false,
  artifacts: [],
  selectedArtifact: null,
  releasesData: null,
  drives: [],
  selectedDrive: null,
  driveTimer: null,
  activeTab: 'trackball',
  simLayer: 0,
  sim: { dragging: false, lastX: 0, lastY: 0, accumX: 0, accumY: 0, totalH: 0, totalV: 0 },
  hooks: {},
};
window.Studio = Studio;

const $ = (id) => document.getElementById(id);
window.$ = $;

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}
window.escapeHtml = escapeHtml;

function showToast(message, type = 'info') {
  const container = $('toastContainer');
  const el = document.createElement('div');
  el.className = `toast ${type}`;
  el.textContent = message;
  container.appendChild(el);
  setTimeout(() => {
    el.style.opacity = '0';
    el.style.transition = 'opacity 0.25s ease';
    setTimeout(() => el.remove(), 260);
  }, 3500);
}
window.showToast = showToast;

let _activeConfirmCleanup = null;
function studioConfirm(message, options = {}) {
  const modal = $('studioConfirmModal');
  if (!modal) {
    return Promise.resolve(true);
  }
  if (_activeConfirmCleanup) _activeConfirmCleanup(false);

  const titleEl = $('studioConfirmTitle');
  const msgEl = $('studioConfirmMessage');
  const okBtn = $('btnOkStudioConfirm');
  const cancelBtn = $('btnCancelStudioConfirm');
  const closeBtn = $('btnCloseStudioConfirm');

  if (titleEl) titleEl.textContent = options.title || 'Confirm Action';
  if (msgEl) msgEl.textContent = String(message || 'Are you sure?');
  if (okBtn) {
    okBtn.textContent = options.confirmLabel || 'Confirm';
    okBtn.className = options.danger === false ? 'btn btn-primary' : 'btn btn-danger';
  }

  modal.classList.remove('hidden');

  return new Promise((resolve) => {
    const finish = (accepted) => {
      modal.classList.add('hidden');
      okBtn?.removeEventListener('click', onOk);
      cancelBtn?.removeEventListener('click', onCancel);
      closeBtn?.removeEventListener('click', onCancel);
      modal.removeEventListener('click', onBackdrop);
      document.removeEventListener('keydown', onKey);
      _activeConfirmCleanup = null;
      resolve(Boolean(accepted));
    };
    const onOk = () => finish(true);
    const onCancel = () => finish(false);
    const onBackdrop = (e) => {
      if (e.target === modal) finish(false);
    };
    const onKey = (e) => {
      if (e.key === 'Escape') finish(false);
    };
    _activeConfirmCleanup = finish;
    okBtn?.addEventListener('click', onOk);
    cancelBtn?.addEventListener('click', onCancel);
    closeBtn?.addEventListener('click', onCancel);
    modal.addEventListener('click', onBackdrop);
    document.addEventListener('keydown', onKey);
    okBtn?.focus();
  });
}
window.studioConfirm = studioConfirm;

function setDirty(isDirty) {
  Studio.dirty = isDirty;
  $('unsavedBanner').classList.toggle('hidden', !isDirty);
}
window.setDirty = setDirty;

async function api(url, options = {}) {
  const res = await fetch(url, {
    cache: 'no-store',
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
    ...options,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
  return data;
}
window.api = api;

function switchTab(tabId) {
  Studio.activeTab = tabId;
  document.querySelectorAll('.nav-item').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.tab === tabId);
  });
  document.querySelectorAll('.tab-panel').forEach((panel) => {
    panel.classList.toggle('active', panel.id === `tab-${tabId}`);
  });
  const meta = TAB_META[tabId];
  if (meta) {
    $('pageTitle').textContent = meta.title;
    $('pageSubtitle').textContent = meta.subtitle;
  }
  if (tabId === 'build') refreshPreviewFromServer();
  if (tabId === 'flash') { loadArtifacts(); loadPublishedReleases(); scanDrives(); }
  if (tabId === 'pins' && Studio.hooks.loadPins) Studio.hooks.loadPins();
  if (tabId === 'display' && Studio.hooks.loadDisplay) Studio.hooks.loadDisplay();
  if (tabId === 'layout' && Studio.hooks.loadLayout) Studio.hooks.loadLayout();
  if (tabId === 'tester' && Studio.hooks.onOpenTester) Studio.hooks.onOpenTester();
  if (tabId === 'guide' && Studio.hooks.loadGuide) Studio.hooks.loadGuide();
  if (tabId === 'analytics' && Studio.hooks.loadAnalytics) Studio.hooks.loadAnalytics();
  if (tabId === 'backup' && Studio.hooks.loadBackup) Studio.hooks.loadBackup();
}
window.switchTab = switchTab;

// Multi-board selector & badges
function renderBoardSelectors() {
  const boardSel = $('boardSelect');
  boardSel.innerHTML = '';
  for (const b of Studio.boards) {
    const opt = document.createElement('option');
    opt.value = b.keyboard;
    const tag = b.pointingType === 'dual_trackball' ? ' [Dual TB]' : ['trackpad', 'dual_trackpad'].includes(b.pointingType) ? ' [Trackpad]' : b.displayType === 'tft_lvgl' ? ' [TFT]' : '';
    opt.textContent = `${b.slug}${tag}`;
    if (b.keyboard === Studio.keyboard) opt.selected = true;
    boardSel.appendChild(opt);
  }

  Studio.activeBoardInfo = Studio.boards.find((b) => b.keyboard === Studio.keyboard) || Studio.boards[0];
  const kmSel = $('keymapSelect');
  kmSel.innerHTML = '';
  const keymaps = Studio.activeBoardInfo?.keymaps || ['default'];
  if (!keymaps.includes(Studio.keymap)) Studio.keymap = Studio.activeBoardInfo?.defaultKeymap || keymaps[0] || 'default';
  for (const km of keymaps) {
    const opt = document.createElement('option');
    opt.value = km;
    opt.textContent = `km: ${km}`;
    if (km === Studio.keymap) opt.selected = true;
    kmSel.appendChild(opt);
  }

  // Badges
  const badges = $('targetMetaBadges');
  badges.innerHTML = '';
  if (Studio.activeBoardInfo) {
    const b = Studio.activeBoardInfo;
    badges.innerHTML = `
      <span class="pill pill-cyan">${b.matrixType.toUpperCase()}</span>
      <span class="pill pill-violet">${b.pointingType.replace(/_/g, ' ')}</span>
      <span class="pill pill-amber">${b.displayType.toUpperCase()}</span>
    `;
    $('displayTypeBadge').textContent = b.displayType === 'tft_lvgl' ? 'TFT' : b.displayType === 'oled' ? 'OLED' : 'NONE';
    const isTpBoard = ['trackpad', 'dual_trackpad'].includes(b.pointingType);
    const isTbBoard = ['single_trackball', 'dual_trackball'].includes(b.pointingType);
    if ($('trackballNavBadge')) {
      $('trackballNavBadge').textContent = isTbBoard ? 'PMW' : '—';
    }
    if ($('trackpadNavBadge')) {
      $('trackpadNavBadge').textContent = isTpBoard ? 'CIRQUE' : '—';
    }
  }

  const cmdEl = $('buildCmdPreview');
  if (cmdEl) {
    cmdEl.innerHTML = `Runs <code>qmk compile -j 0 -kb ${escapeHtml(Studio.keyboard)} -km ${escapeHtml(Studio.keymap)}</code> via QMK MSYS.`;
  }
}

async function selectBoardAndKeymap(keyboard, keymap) {
  Studio.keyboard = keyboard;
  if (keymap) Studio.keymap = keymap;
  renderBoardSelectors();

  try {
    const res = await api(
      `/api/settings?keyboard=${encodeURIComponent(Studio.keyboard)}&keymap=${encodeURIComponent(Studio.keymap)}`
    );
    Studio.keyboard = res.keyboard;
    Studio.keymap = res.keymap;
    Studio.settings = res.settings;
    Studio.previews = res.previews;
    if (Array.isArray(res.boards)) {
      Studio.boards = res.boards;
      renderBoardSelectors();
    }
    setDirty(false);
    renderBoardSelectors();
    const isTpBoard = ['trackpad', 'dual_trackpad'].includes(Studio.activeBoardInfo?.pointingType);
    if (Studio.activeTab === 'trackball' && isTpBoard) {
      switchTab('trackpad');
    } else if (Studio.activeTab === 'trackpad' && !isTpBoard) {
      switchTab('trackball');
    }
    renderAll();

    // Refresh sub-modules in background so badges and active tab stay fresh
    loadArtifacts();
    if (Studio.hooks.loadPins) Studio.hooks.loadPins(true);
    if (Studio.hooks.loadDisplay) Studio.hooks.loadDisplay(true);
    if (Studio.hooks.loadLayout) Studio.hooks.loadLayout(true);
    if (Studio.hooks.loadGuide) Studio.hooks.loadGuide(true);
    if (Studio.hooks.loadBackup) Studio.hooks.loadBackup(true);
  } catch (err) {
    showToast(`Failed loading ${keyboard}: ${err.message}`, 'error');
  }
}

// Clone Keyboard Modal
function populateCloneKeymaps(sourceKb) {
  const kmSel = $('cloneSourceKeymap');
  if (!kmSel) return;
  const info = Studio.boards.find((b) => b.keyboard === sourceKb);
  const keymaps = info?.keymaps || ['default'];
  kmSel.innerHTML = '';
  const preferred = sourceKb === Studio.keyboard && keymaps.includes(Studio.keymap)
    ? Studio.keymap
    : (info?.defaultKeymap || keymaps[0] || 'default');
  for (const km of keymaps) {
    const opt = document.createElement('option');
    opt.value = km;
    opt.textContent = km;
    if (km === preferred) opt.selected = true;
    kmSel.appendChild(opt);
  }
}

function openCloneModal() {
  const srcSel = $('cloneSourceSelect');
  srcSel.innerHTML = '';
  for (const b of Studio.boards) {
    const opt = document.createElement('option');
    opt.value = b.keyboard;
    opt.textContent = `${b.keyboard} (${b.displayName})`;
    if (b.keyboard === Studio.keyboard) opt.selected = true;
    srcSel.appendChild(opt);
  }
  populateCloneKeymaps(srcSel.value);
  const baseSlug = Studio.keyboard.replace(/^ergokeeb\//, '').replace(/\//g, '_');
  $('cloneNewSlug').value = `${baseSlug}_v2`;
  $('cloneKeyboardName').value = `${Studio.settings?.metadata?.keyboardName || 'EKBoard'} v2`;
  $('cloneManufacturer').value = Studio.settings?.metadata?.manufacturer || 'ergokeeb';
  $('cloneVid').value = Studio.settings?.metadata?.vid || '0x4653';
  // Suggest next PID
  const curPid = parseInt(Studio.settings?.metadata?.pid || '0x0004', 16);
  const nextPid = Number.isFinite(curPid) ? `0x${(curPid + 1).toString(16).toUpperCase().padStart(4, '0')}` : '0x0005';
  $('clonePid').value = nextPid;
  $('cloneNewUid').checked = true;
  $('cloneModal').classList.remove('hidden');
  $('cloneNewSlug').focus();
}

function closeCloneModal() {
  $('cloneModal').classList.add('hidden');
}

async function confirmCloneKeyboard() {
  const payload = {
    sourceKeyboard: $('cloneSourceSelect').value,
    sourceKeymap: $('cloneSourceKeymap')?.value || Studio.keymap,
    newSlug: $('cloneNewSlug').value.trim(),
    keyboardName: $('cloneKeyboardName').value.trim(),
    manufacturer: $('cloneManufacturer').value.trim() || 'ergokeeb',
    vid: $('cloneVid').value.trim(),
    pid: $('clonePid').value.trim(),
    generateNewUid: $('cloneNewUid').checked,
  };
  if (!payload.newSlug) return showToast('Enter a new folder slug.', 'error');

  $('btnConfirmClone').disabled = true;
  try {
    const res = await api('/api/boards/clone', { method: 'POST', body: JSON.stringify(payload) });
    Studio.boards = res.boards || Studio.boards;
    closeCloneModal();
    await selectBoardAndKeymap(res.cloned.keyboard, res.cloned.keymap);
    showToast(`Cloned into ${res.cloned.keyboard} (keymap "${res.cloned.copiedFromKeymap}" copied as local default)!`, 'success');
  } catch (err) {
    showToast(err.message, 'error');
  } finally {
    $('btnConfirmClone').disabled = false;
  }
}

// Rename Keyboard Modal
function updateRenamePreview() {
  const preview = $('renameTargetPreview');
  if (!preview) return;
  const parts = String(Studio.keyboard || '').split('/');
  const rest = parts.slice(2);
  const slug = ($('renameNewSlug')?.value || '').trim().toLowerCase() || '<new_slug>';
  preview.textContent = ['ergokeeb', slug, ...rest].join('/');
}

function openRenameModal() {
  const parts = String(Studio.keyboard || '').split('/');
  const topSlug = parts[1] || '';
  $('renameCurrentTarget').value = Studio.keyboard;
  $('renameCurrentFolder').value = `keyboards/ergokeeb/${topSlug}`;
  $('renameNewSlug').value = topSlug;
  $('renameDisplayName').value = Studio.settings?.metadata?.keyboardName || Studio.activeBoardInfo?.displayName || '';
  $('renameUpdatePublished').checked = true;
  $('renameUpdateArtifacts').checked = true;
  updateRenamePreview();
  $('renameModal').classList.remove('hidden');
  $('renameNewSlug').select();
}

function closeRenameModal() {
  $('renameModal').classList.add('hidden');
}

async function confirmRenameKeyboard() {
  const newSlug = $('renameNewSlug').value.trim().toLowerCase();
  if (!newSlug) return showToast('Enter a new folder slug.', 'error');

  $('btnConfirmRename').disabled = true;
  try {
    const res = await api('/api/boards/rename', {
      method: 'POST',
      body: JSON.stringify({
        sourceKeyboard: Studio.keyboard,
        newSlug,
        displayName: $('renameDisplayName').value.trim(),
        updatePublished: $('renameUpdatePublished').checked,
        updateArtifacts: $('renameUpdateArtifacts').checked,
      }),
    });
    Studio.boards = res.boards || Studio.boards;
    closeRenameModal();
    await selectBoardAndKeymap(res.renamed.newKeyboard, Studio.keymap);
    if (typeof loadPublishedReleases === 'function') await loadPublishedReleases();
    const pubNote = res.renamed.publishedUpdated?.updatedCount
      ? ` + updated ${res.renamed.publishedUpdated.updatedCount} published release(s)`
      : '';
    showToast(`Renamed to ${res.renamed.newKeyboard}${pubNote}!`, 'success');
  } catch (err) {
    showToast(`Rename failed: ${err.message}`, 'error');
  } finally {
    $('btnConfirmRename').disabled = false;
  }
}

// Delete Keyboard Modal
let _deleteConfirmExpectedSlug = '';

function openDeleteModal() {
  const parts = String(Studio.keyboard || '').split('/');
  const topSlug = parts[1] || '';
  _deleteConfirmExpectedSlug = topSlug;
  $('deleteTargetKeyboard').value = Studio.keyboard;
  $('deleteTargetFolder').value = `keyboards/ergokeeb/${topSlug}`;
  $('deleteConfirmSlugLabel').textContent = topSlug;
  $('deleteConfirmInput').value = '';
  $('deleteRemovePublished').checked = true;
  $('deleteRemoveArtifacts').checked = true;
  $('btnConfirmDelete').disabled = true;
  $('deleteModal').classList.remove('hidden');
  $('deleteConfirmInput').focus();
}

function closeDeleteModal() {
  $('deleteModal').classList.add('hidden');
}

async function confirmDeleteKeyboard() {
  if ($('deleteConfirmInput').value.trim() !== _deleteConfirmExpectedSlug) return;
  $('btnConfirmDelete').disabled = true;
  try {
    const res = await api('/api/boards/delete', {
      method: 'POST',
      body: JSON.stringify({
        keyboard: Studio.keyboard,
        removePublished: $('deleteRemovePublished').checked,
        removeArtifacts: $('deleteRemoveArtifacts').checked,
      }),
    });
    Studio.boards = res.boards || [];
    closeDeleteModal();
    const nextBoard = Studio.boards[0];
    if (nextBoard) {
      await selectBoardAndKeymap(nextBoard.keyboard, nextBoard.defaultKeymap);
    }
    if (typeof loadPublishedReleases === 'function') await loadPublishedReleases();
    showToast(`Deleted ${res.deleted.deletedKeyboard} (${res.deleted.deletedDir}).`, 'info');
  } catch (err) {
    showToast(`Delete failed: ${err.message}`, 'error');
  } finally {
    $('btnConfirmDelete').disabled = $('deleteConfirmInput').value.trim() !== _deleteConfirmExpectedSlug;
  }
}

const CAD_PROFILES = [
  { id: 0, name: 'Fusion 360 / AutoCAD', orbit: 'Shift + MMB', pan: 'MMB' },
  { id: 1, name: 'Blender', orbit: 'MMB', pan: 'Shift + MMB' },
  { id: 2, name: 'SolidWorks', orbit: 'MMB', pan: 'Ctrl + MMB' },
  { id: 3, name: 'Onshape / Tinkercad', orbit: 'RMB', pan: 'MMB' },
  { id: 4, name: 'FreeCAD (CAD Style)', orbit: 'MMB + LMB', pan: 'MMB' },
  { id: 5, name: 'Rhino / KiCad 3D', orbit: 'RMB', pan: 'Shift + RMB' },
  { id: 6, name: 'Maya / Alias', orbit: 'Alt + LMB', pan: 'Alt + MMB' },
];

const MODE_META = {
  cursor: { label: 'CURSOR ONLY', short: 'CURSOR', pill: 'pill-emerald' },
  scroll: { label: 'SCROLL ONLY', short: 'SCROLL', pill: 'pill-cyan' },
  both: { label: 'BOTH (C+S)', short: 'BOTH', pill: 'pill-violet' },
  arrows: { label: 'ARROW KEYS', short: 'ARROWS', pill: 'pill-amber' },
  cad_orbit: { label: 'CAD ORBIT+ZOOM', short: 'ORBIT+ZM', pill: 'pill-cyan' },
  cad_orbit_only: { label: 'CAD ORBIT ONLY', short: 'ORBIT', pill: 'pill-cyan' },
  cad_pan: { label: 'CAD PAN', short: 'PAN', pill: 'pill-violet' },
  disabled: { label: 'DISABLED', short: 'OFF', pill: 'pill-rose' },
};

function getSideEffectiveCpi(tb, side, layerIdx) {
  const isLeft = side === 'left';
  const baseCpi = Number(isLeft ? (tb.leftCpi ?? 800) : (tb.rightCpi ?? 1000)) || (isLeft ? 800 : 1000);
  const enabled = isLeft ? Boolean(tb.leftLayerCpiEnable) : Boolean(tb.rightLayerCpiEnable);
  const map = isLeft ? (tb.leftLayerCpis || {}) : (tb.rightLayerCpis || {});
  if (enabled) {
    const ov = Number(map[String(layerIdx)]);
    if (Number.isFinite(ov) && ov > 0) return { cpi: ov, isOverride: true };
  }
  return { cpi: baseCpi, isOverride: false };
}

function renderPointingDemoCard(containerEl, opts) {
  if (!containerEl) return;
  const {
    uid = 'pv',
    kind = 'trackball',
    side = 'left',
    layer = 0,
    mode = 'cursor',
    cpi = 800,
    cpiOverride = false,
    scrollInvertV = false,
    scrollInvertH = false,
    scrollHorizontal = true,
    scrollAxisLock = false,
    rotation = 0,
    invertX = false,
    invertY = false,
    cadOrbitChord = 'Shift + MMB',
    cadPanChord = 'MMB',
    cadInvertOrbitX = false,
    cadInvertOrbitY = false,
    cadInvertPan = false,
    autoMouseEnabled = false,
    autoMouseLayer = 4,
    diameterMm = null,
    tapEnable = false,
    secondaryTapEnable = false,
    circularScroll = false,
    cursorGlide = false,
  } = opts;

  const isPad = kind === 'trackpad';
  const meta = MODE_META[mode] || MODE_META.cursor;
  const colorMap = {
    cursor: '#10b981',
    scroll: '#22d3ee',
    both: '#a78bfa',
    arrows: '#f59e0b',
    cad_orbit: '#06b6d4',
    cad_orbit_only: '#38bdf8',
    cad_pan: '#a78bfa',
    disabled: '#f43f5e',
  };
  const accent = colorMap[mode] || '#22d3ee';
  const badgeText = mode === 'cad_orbit' ? 'ORBIT+ZOOM' : mode === 'cad_orbit_only' ? 'ORBIT ONLY' : meta.short;
  const sideTitle = `${side === 'left' ? 'LEFT' : 'RIGHT'} ${isPad ? 'TRACKPAD' : 'TRACKBALL'} · L${layer}`;

  const defs = `
    <defs>
      <radialGradient id="${uid}-ball" cx="35%" cy="30%" r="72%">
        <stop offset="0%" stop-color="#f1f5f9" stop-opacity="0.92"/>
        <stop offset="22%" stop-color="${accent}" stop-opacity="0.68"/>
        <stop offset="68%" stop-color="#0f172a" stop-opacity="0.96"/>
        <stop offset="100%" stop-color="#020617" stop-opacity="1"/>
      </radialGradient>
      <radialGradient id="${uid}-pad" cx="50%" cy="45%" r="65%">
        <stop offset="0%" stop-color="var(--pv-pad-inner)"/>
        <stop offset="100%" stop-color="var(--pv-pad-bg)"/>
      </radialGradient>
      <marker id="${uid}-arr-em" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="5.5" markerHeight="5.5" orient="auto-start-reverse">
        <path d="M 0 1 L 8 5 L 0 9 z" fill="#10b981"/>
      </marker>
      <marker id="${uid}-arr-cy" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="5.5" markerHeight="5.5" orient="auto-start-reverse">
        <path d="M 0 1 L 8 5 L 0 9 z" fill="#22d3ee"/>
      </marker>
      <marker id="${uid}-arr-vi" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="5.5" markerHeight="5.5" orient="auto-start-reverse">
        <path d="M 0 1 L 8 5 L 0 9 z" fill="#a78bfa"/>
      </marker>
      <marker id="${uid}-arr-am" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="5.5" markerHeight="5.5" orient="auto-start-reverse">
        <path d="M 0 1 L 8 5 L 0 9 z" fill="#f59e0b"/>
      </marker>
    </defs>
  `;

  let baseSvg = '';
  if (isPad) {
    baseSvg = `
      <circle cx="120" cy="120" r="88" fill="var(--pv-housing)" stroke="var(--pv-bezel)" stroke-width="2.5"/>
      <circle cx="120" cy="120" r="76" fill="url(#${uid}-pad)" stroke="${accent}" stroke-opacity="0.35" stroke-width="1.5"/>
      <circle cx="120" cy="120" r="56" fill="none" stroke="var(--pv-bezel)" stroke-opacity="0.45" stroke-dasharray="3 4" stroke-width="1.2"/>
      ${diameterMm ? `<text x="120" y="218" text-anchor="middle" font-size="9.5" font-weight="700" font-family="var(--font-mono)" fill="var(--text-muted)">${escapeHtml(String(diameterMm))}mm CIRQUE PAD</text>` : ''}
    `;
  } else {
    baseSvg = `
      <circle cx="120" cy="120" r="80" fill="var(--pv-housing)" stroke="var(--pv-bezel)" stroke-width="2.5"/>
      <circle cx="120" cy="120" r="68" fill="none" stroke="${accent}" stroke-opacity="0.28" stroke-width="2"/>
      <circle cx="120" cy="54" r="3" fill="var(--pv-bezel)"/>
      <circle cx="63" cy="153" r="3" fill="var(--pv-bezel)"/>
      <circle cx="177" cy="153" r="3" fill="var(--pv-bezel)"/>
      <circle cx="120" cy="120" r="56" fill="url(#${uid}-ball)" opacity="${mode === 'disabled' ? '0.32' : '1'}" stroke="${accent}" stroke-opacity="0.55" stroke-width="1.5"/>
      <ellipse cx="99" cy="96" rx="15" ry="9" transform="rotate(-28 99 96)" fill="#ffffff" opacity="${mode === 'disabled' ? '0.08' : '0.32'}"/>
    `;
  }

  let gestureSvg = '';
  if (isPad) {
    if (circularScroll) {
      gestureSvg += `
        <g class="pv-edge-scroll">
          <path d="M 192 86 A 78 78 0 0 1 134 197" fill="none" stroke="#22d3ee" stroke-width="5" stroke-linecap="round"
                marker-start="url(#${uid}-arr-cy)" marker-end="url(#${uid}-arr-cy)" opacity="0.95"/>
          <path d="M 192 86 A 78 78 0 0 1 134 197" fill="none" stroke="#22d3ee" stroke-width="10" stroke-linecap="round" opacity="0.16"/>
          <rect x="148" y="170" width="76" height="17" rx="8.5" fill="var(--pv-label-bg)" stroke="#22d3ee" stroke-width="1"/>
          <text x="186" y="182" text-anchor="middle" font-size="8" font-weight="800" font-family="var(--font-mono)" fill="#22d3ee">EDGE SCROLL</text>
        </g>
      `;
    }
    if (tapEnable) {
      gestureSvg += `
        <circle cx="120" cy="120" r="18" fill="none" stroke="#10b981" stroke-opacity="0.4" stroke-dasharray="3 3" stroke-width="1.4"/>
        <circle cx="120" cy="120" r="28" fill="none" stroke="#10b981" stroke-opacity="0.22" stroke-width="1.2"/>
      `;
    }
    if (secondaryTapEnable) {
      gestureSvg += `
        <path d="M 148 56 A 70 70 0 0 1 186 92" fill="none" stroke="#f59e0b" stroke-width="4" stroke-linecap="round" opacity="0.88"/>
        <rect x="150" y="34" width="66" height="15" rx="7.5" fill="var(--pv-label-bg)" stroke="#f59e0b" stroke-width="1"/>
        <text x="183" y="44.5" text-anchor="middle" font-size="7.2" font-weight="800" font-family="var(--font-mono)" fill="#f59e0b">TAP = RMB</text>
      `;
    }
  }

  let modeSvg = '';
  const pillLabel = (x, y, text, stroke, w = 88) => `
    <rect x="${x - w / 2}" y="${y - 9}" width="${w}" height="18" rx="9" fill="var(--pv-label-bg)" stroke="${stroke}" stroke-width="1.2"/>
    <text x="${x}" y="${y + 3.5}" text-anchor="middle" font-size="8.2" font-weight="800" font-family="var(--font-mono)" fill="${stroke}">${escapeHtml(text)}</text>
  `;

  if (mode === 'cursor') {
    modeSvg = `
      <line x1="120" y1="88" x2="120" y2="30" stroke="#10b981" stroke-width="2.6" marker-end="url(#${uid}-arr-em)"/>
      <line x1="120" y1="152" x2="120" y2="210" stroke="#10b981" stroke-width="2.6" marker-end="url(#${uid}-arr-em)"/>
      <line x1="88" y1="120" x2="30" y2="120" stroke="#10b981" stroke-width="2.6" marker-end="url(#${uid}-arr-em)"/>
      <line x1="152" y1="120" x2="210" y2="120" stroke="#10b981" stroke-width="2.6" marker-end="url(#${uid}-arr-em)"/>
      <path d="M113 105 L113 134 L120 127 L126 138 L131 135 L125 125 L134 125 Z" fill="#ffffff" stroke="#0f172a" stroke-width="1.4" stroke-linejoin="round"/>
      ${pillLabel(120, 14, 'MOVE CURSOR', '#10b981', 90)}
    `;
  } else if (mode === 'scroll') {
    modeSvg = `
      <line x1="120" y1="90" x2="120" y2="28" stroke="#22d3ee" stroke-width="3" marker-end="url(#${uid}-arr-cy)"/>
      <line x1="120" y1="150" x2="120" y2="212" stroke="#22d3ee" stroke-width="3" marker-end="url(#${uid}-arr-cy)"/>
      ${scrollHorizontal ? `
        <line x1="86" y1="120" x2="28" y2="120" stroke="#22d3ee" stroke-width="2.4" stroke-dasharray="4 3" marker-end="url(#${uid}-arr-cy)"/>
        <line x1="154" y1="120" x2="212" y2="120" stroke="#22d3ee" stroke-width="2.4" stroke-dasharray="4 3" marker-end="url(#${uid}-arr-cy)"/>
      ` : ''}
      <rect x="111" y="102" width="18" height="36" rx="9" fill="var(--pv-label-bg)" stroke="#22d3ee" stroke-width="1.6"/>
      <line x1="120" y1="109" x2="120" y2="119" stroke="#22d3ee" stroke-width="2.4" stroke-linecap="round"/>
      ${pillLabel(120, 14, scrollInvertV ? 'NATURAL SCROLL' : 'SCROLL ▲▼', '#22d3ee', 102)}
    `;
  } else if (mode === 'both') {
    modeSvg = `
      <line x1="106" y1="88" x2="106" y2="32" stroke="#10b981" stroke-width="2.4" marker-end="url(#${uid}-arr-em)"/>
      <line x1="106" y1="152" x2="106" y2="208" stroke="#10b981" stroke-width="2.4" marker-end="url(#${uid}-arr-em)"/>
      <line x1="86" y1="120" x2="32" y2="120" stroke="#10b981" stroke-width="2.4" marker-end="url(#${uid}-arr-em)"/>
      <line x1="154" y1="120" x2="208" y2="120" stroke="#10b981" stroke-width="2.4" marker-end="url(#${uid}-arr-em)"/>
      <line x1="136" y1="88" x2="136" y2="32" stroke="#22d3ee" stroke-width="2.4" stroke-dasharray="4 3" marker-end="url(#${uid}-arr-cy)"/>
      <line x1="136" y1="152" x2="136" y2="208" stroke="#22d3ee" stroke-width="2.4" stroke-dasharray="4 3" marker-end="url(#${uid}-arr-cy)"/>
      ${pillLabel(120, 14, 'CURSOR + SCROLL', '#a78bfa', 108)}
    `;
  } else if (mode === 'arrows') {
    const cap = (cx, cy, glyph) => `
      <rect x="${cx - 13}" y="${cy - 13}" width="26" height="26" rx="6" fill="var(--pv-keycap-bg)" stroke="var(--pv-keycap-stroke)" stroke-width="1.6"/>
      <text x="${cx}" y="${cy + 5}" text-anchor="middle" font-size="14" font-weight="800" fill="#f59e0b">${glyph}</text>
    `;
    modeSvg = `
      <line x1="120" y1="86" x2="120" y2="54" stroke="#f59e0b" stroke-width="2" marker-end="url(#${uid}-arr-am)"/>
      <line x1="120" y1="154" x2="120" y2="186" stroke="#f59e0b" stroke-width="2" marker-end="url(#${uid}-arr-am)"/>
      <line x1="86" y1="120" x2="54" y2="120" stroke="#f59e0b" stroke-width="2" marker-end="url(#${uid}-arr-am)"/>
      <line x1="154" y1="120" x2="186" y2="120" stroke="#f59e0b" stroke-width="2" marker-end="url(#${uid}-arr-am)"/>
      ${cap(120, 34, '↑')}
      ${cap(120, 206, '↓')}
      ${cap(34, 120, '←')}
      ${cap(206, 120, '→')}
      ${pillLabel(120, 120, 'ARROW KEYS', '#f59e0b', 84)}
    `;
  } else if (mode === 'cad_orbit') {
    modeSvg = `
      <line x1="120" y1="88" x2="120" y2="34" stroke="#22d3ee" stroke-width="2.6" marker-end="url(#${uid}-arr-cy)"/>
      <line x1="120" y1="152" x2="120" y2="206" stroke="#22d3ee" stroke-width="2.6" marker-end="url(#${uid}-arr-cy)"/>
      ${pillLabel(120, 14, cadInvertOrbitY ? '▲ ZOOM −' : '▲ ZOOM +', '#22d3ee', 72)}
      ${pillLabel(120, 224, cadInvertOrbitY ? '▼ ZOOM +' : '▼ ZOOM −', '#22d3ee', 72)}
      <path d="M 28 124 C 66 154, 174 154, 212 124" fill="none" stroke="#38bdf8" stroke-width="3.2"
            marker-start="url(#${uid}-arr-cy)" marker-end="url(#${uid}-arr-cy)"/>
      <path d="M 38 112 C 74 88, 166 88, 202 112" fill="none" stroke="#38bdf8" stroke-width="1.6" stroke-dasharray="4 4" opacity="0.55"/>
      ${pillLabel(120, 122, cadInvertOrbitX ? '◀ ORBIT (INV) ▶' : '◀ ORBIT ▶', '#38bdf8', 100)}
    `;
  } else if (mode === 'cad_orbit_only') {
    modeSvg = `
      <ellipse cx="120" cy="120" rx="88" ry="26" fill="none" stroke="#38bdf8" stroke-width="2.6" stroke-dasharray="195 45" stroke-dashoffset="10"
               marker-start="url(#${uid}-arr-cy)" marker-end="url(#${uid}-arr-cy)"/>
      <ellipse cx="120" cy="120" rx="26" ry="88" fill="none" stroke="#38bdf8" stroke-width="2.6" stroke-dasharray="195 45" stroke-dashoffset="10"
               marker-start="url(#${uid}-arr-cy)" marker-end="url(#${uid}-arr-cy)"/>
      ${pillLabel(120, 120, '360° ORBIT', '#38bdf8', 86)}
      ${pillLabel(120, 14, 'L/R/U/D = ORBIT', '#38bdf8', 104)}
    `;
  } else if (mode === 'cad_pan') {
    modeSvg = `
      <line x1="120" y1="88" x2="120" y2="30" stroke="#a78bfa" stroke-width="2.8" marker-end="url(#${uid}-arr-vi)"/>
      <line x1="120" y1="152" x2="120" y2="210" stroke="#a78bfa" stroke-width="2.8" marker-end="url(#${uid}-arr-vi)"/>
      <line x1="88" y1="120" x2="30" y2="120" stroke="#a78bfa" stroke-width="2.8" marker-end="url(#${uid}-arr-vi)"/>
      <line x1="152" y1="120" x2="210" y2="120" stroke="#a78bfa" stroke-width="2.8" marker-end="url(#${uid}-arr-vi)"/>
      ${pillLabel(120, 120, cadInvertPan ? 'PAN (INV)' : 'PAN VIEW', '#a78bfa', 82)}
      ${pillLabel(120, 14, cadPanChord, '#a78bfa', 92)}
    `;
  } else if (mode === 'disabled') {
    modeSvg = `
      <line x1="68" y1="68" x2="172" y2="172" stroke="#f43f5e" stroke-width="5" stroke-linecap="round" opacity="0.88"/>
      ${pillLabel(120, 120, 'DISABLED', '#f43f5e', 76)}
    `;
  }

  const chips = [];
  if (mode === 'cad_orbit') chips.push(`<span class="pv-chip on-cyan">L/R Orbit · U/D Zoom</span>`, `<span class="pv-chip on-cyan">${escapeHtml(cadOrbitChord)}</span>`);
  else if (mode === 'cad_orbit_only') chips.push(`<span class="pv-chip on-cyan">Full 2D Orbit</span>`, `<span class="pv-chip on-cyan">${escapeHtml(cadOrbitChord)}</span>`);
  else if (mode === 'cad_pan') chips.push(`<span class="pv-chip on-violet">Drag Pan (${escapeHtml(cadPanChord)})</span>`);
  else if (mode === 'arrows') chips.push(`<span class="pv-chip on-amber">4-Way Key Press</span>`);
  else if (mode === 'scroll' || mode === 'both') {
    if (scrollHorizontal) chips.push(`<span class="pv-chip on-cyan">H-Scroll ON</span>`);
    if (scrollAxisLock) chips.push(`<span class="pv-chip on-cyan">Axis Lock</span>`);
    if (scrollInvertV) chips.push(`<span class="pv-chip">Inv V</span>`);
    if (scrollInvertH) chips.push(`<span class="pv-chip">Inv H</span>`);
  }
  if (isPad) {
    chips.push(circularScroll ? `<span class="pv-chip on-cyan">Edge Scroll ON</span>` : `<span class="pv-chip">Edge Scroll OFF</span>`);
    if (tapEnable) chips.push(`<span class="pv-chip on-emerald">Tap = LMB</span>`);
    if (secondaryTapEnable) chips.push(`<span class="pv-chip on-amber">Corner = RMB</span>`);
    if (cursorGlide) chips.push(`<span class="pv-chip on-violet">Glide ON</span>`);
  }
  chips.push(`<span class="pv-chip">↻ ${rotation}°</span>`);
  if (invertX) chips.push(`<span class="pv-chip on-amber">⇄ Inv X</span>`);
  if (invertY) chips.push(`<span class="pv-chip on-amber">⇅ Inv Y</span>`);
  if (autoMouseEnabled && (mode === 'cursor' || mode === 'both')) {
    chips.push(`<span class="pv-chip on-emerald">AM L${autoMouseLayer}</span>`);
  }

  containerEl.innerHTML = `
    <div class="pv-head">
      <span class="pv-title">${escapeHtml(sideTitle)}</span>
      <span class="pv-head-meta">
        <span class="pill ${cpiOverride ? 'pill-amber' : 'pill-cyan'}" style="font-size:10px;padding:2px 7px;">${cpi} CPI${cpiOverride ? ' ★' : ''}</span>
        <span class="pill ${meta.pill}" style="font-size:10px;padding:2px 7px;">${escapeHtml(badgeText)}</span>
      </span>
    </div>
    <div class="pv-svg-wrap">
      <svg class="pv-svg" viewBox="0 0 240 240" role="img" aria-label="${escapeHtml(sideTitle)} visual demo for ${escapeHtml(badgeText)}">
        ${defs}
        ${baseSvg}
        ${gestureSvg}
        ${modeSvg}
      </svg>
    </div>
    <div class="pv-chips">${chips.join('')}</div>
  `;
}

function getSideEffectiveMode(tb, side, layerIdx) {
  const isLeft = side === 'left';
  const baseMode = isLeft
    ? (tb.leftDefaultMode || (tb.leftScrollDefault === false ? 'cursor' : 'scroll'))
    : (tb.rightDefaultMode || (tb.rightScrollDefault ? 'scroll' : 'cursor'));
  const ruleOn = isLeft ? Boolean(tb.leftLayerOverridesEnable) : Boolean(tb.rightLayerOverridesEnable);
  const map = isLeft ? (tb.leftLayerModes || {}) : (tb.rightLayerModes || {});
  if (ruleOn) {
    const ov = map[String(layerIdx)];
    if (ov && ov !== 'inherit' && MODE_META[ov]) return ov;
  }
  return MODE_META[baseMode] ? baseMode : (isLeft ? 'scroll' : 'cursor');
}

function renderModeSelector(containerId, side, currentMode) {
  const el = $(containerId);
  if (!el) return;
  el.querySelectorAll('.mode-btn').forEach((btn) => {
    const m = btn.dataset.mode;
    btn.className = `mode-btn ${m === currentMode ? 'active-' + m : ''}`;
  });
}

function renderLayerModeGrid(containerId, side, tb, layerCount, layerNames, targetKey = 'trackball') {
  const el = $(containerId);
  if (!el) return;
  const isLeft = side === 'left';
  const enabled = isLeft ? Boolean(tb.leftLayerOverridesEnable) : Boolean(tb.rightLayerOverridesEnable);
  const map = isLeft ? (tb.leftLayerModes || {}) : (tb.rightLayerModes || {});

  el.classList.toggle('disabled', !enabled);
  el.innerHTML = '';
  const total = Math.max(6, Math.min(16, Number(layerCount) || 6));

  for (let i = 0; i < total; i++) {
    const cur = map[String(i)] || 'inherit';
    const label = layerNames[i] ? `L${i} ${layerNames[i]}` : `L${i}`;
    const row = document.createElement('div');
    row.className = `layer-mode-row ${cur !== 'inherit' ? 'ov-' + cur : ''}`;
    row.innerHTML = `
      <span class="layer-mode-label">${escapeHtml(label)}</span>
      <select class="layer-mode-select">
        <option value="inherit" ${cur === 'inherit' ? 'selected' : ''}>Default</option>
        <option value="cursor" ${cur === 'cursor' ? 'selected' : ''}>Cursor Only</option>
        <option value="scroll" ${cur === 'scroll' ? 'selected' : ''}>Scroll Only</option>
        <option value="both" ${cur === 'both' ? 'selected' : ''}>Both (C+S)</option>
        <option value="arrows" ${cur === 'arrows' ? 'selected' : ''}>Arrow Keys (↑↓←→)</option>
        <option value="cad_orbit" ${cur === 'cad_orbit' ? 'selected' : ''}>CAD Orbit+Zoom (L/R Orbit, U/D Zoom)</option>
        <option value="cad_orbit_only" ${cur === 'cad_orbit_only' ? 'selected' : ''}>CAD Orbit Only (Full 2D)</option>
        <option value="cad_pan" ${cur === 'cad_pan' ? 'selected' : ''}>CAD Pan (Auto-Hold)</option>
        <option value="disabled" ${cur === 'disabled' ? 'selected' : ''}>Disabled</option>
      </select>
    `;
    row.querySelector('select').addEventListener('change', (e) => {
      const val = e.target.value;
      const modeKey = isLeft ? 'leftLayerModes' : 'rightLayerModes';
      const enableKey = isLeft ? 'leftLayerOverridesEnable' : 'rightLayerOverridesEnable';
      Studio.settings[targetKey] = Studio.settings[targetKey] || {};
      const store = Studio.settings[targetKey];
      store[modeKey] = store[modeKey] || {};
      if (val === 'inherit') {
        delete store[modeKey][String(i)];
      } else {
        store[modeKey][String(i)] = val;
        store[enableKey] = true;
      }
      renderAll();
      setDirty(true);
    });
    el.appendChild(row);
  }
}

function renderLayerCpiGrid(containerId, side, tb, layerCount, layerNames, targetKey = 'trackball') {
  const el = $(containerId);
  if (!el) return;
  const isLeft = side === 'left';
  const enabled = isLeft ? Boolean(tb.leftLayerCpiEnable) : Boolean(tb.rightLayerCpiEnable);
  const map = isLeft ? (tb.leftLayerCpis || {}) : (tb.rightLayerCpis || {});
  const defaultCpi = isLeft ? (tb.leftCpi ?? 800) : (tb.rightCpi ?? 1000);

  el.classList.toggle('disabled', !enabled);
  el.innerHTML = '';
  const total = Math.max(6, Math.min(8, Number(layerCount) || 6));
  const cpiChoices = [200, 300, 400, 500, 600, 800, 1000, 1200, 1400, 1600, 2000, 2400, 3200, 4000];

  for (let i = 0; i < total; i++) {
    const rawVal = Number(map[String(i)] || 0);
    const hasOv = rawVal >= 100;
    const label = layerNames[i] ? `L${i} ${layerNames[i]}` : `L${i}`;
    const opts = [`<option value="0" ${!hasOv ? 'selected' : ''}>Default (${defaultCpi})</option>`];
    const allOpts = hasOv && !cpiChoices.includes(rawVal) ? [...cpiChoices, rawVal].sort((a, b) => a - b) : cpiChoices;
    for (const v of allOpts) {
      opts.push(`<option value="${v}" ${rawVal === v ? 'selected' : ''}>${v} CPI</option>`);
    }
    const row = document.createElement('div');
    row.className = `layer-mode-row ${hasOv ? 'ov-cursor' : ''}`;
    row.innerHTML = `<span class="layer-mode-label">${escapeHtml(label)}</span><select class="layer-mode-select">${opts.join('')}</select>`;
    row.querySelector('select').addEventListener('change', (e) => {
      const val = Number(e.target.value) || 0;
      const cpiKey = isLeft ? 'leftLayerCpis' : 'rightLayerCpis';
      const enableKey = isLeft ? 'leftLayerCpiEnable' : 'rightLayerCpiEnable';
      Studio.settings[targetKey] = Studio.settings[targetKey] || {};
      const store = Studio.settings[targetKey];
      store[cpiKey] = store[cpiKey] || {};
      if (val >= 100) {
        store[cpiKey][String(i)] = val;
        store[enableKey] = true;
      } else {
        delete store[cpiKey][String(i)];
      }
      renderAll();
      setDirty(true);
    });
    el.appendChild(row);
  }
}

// Render Settings UI
function renderAll() {
  if (!Studio.settings) return;
  const s = Studio.settings;
  const tb = s.trackball || {};
  const am = s.autoMouse || {};
  const md = s.metadata || {};
  const layerNames = s.display?.layerNames || ['BASE', 'NAV', 'NUM', 'SYM', 'MOUSE', 'EXTRA'];
  const layerCount = md.layerCount ?? 6;

  const leftBase = tb.leftDefaultMode || (tb.leftScrollDefault === false ? 'cursor' : 'scroll');
  const rightBase = tb.rightDefaultMode || (tb.rightScrollDefault ? 'scroll' : 'cursor');

  renderModeSelector('leftDefaultModeSelector', 'left', leftBase);
  $('leftModeBadge').textContent = MODE_META[leftBase]?.label || 'SCROLL ONLY';
  $('leftModeBadge').className = `pill ${MODE_META[leftBase]?.pill || 'pill-cyan'}`;
  $('tbLeftLayerOverridesEnable').checked = Boolean(tb.leftLayerOverridesEnable);
  renderLayerModeGrid('leftLayerModeGrid', 'left', tb, layerCount, layerNames);

  $('tbLeftCpi').value = tb.leftCpi ?? 800;
  $('valLeftCpi').textContent = tb.leftCpi ?? 800;
  if ($('tbLeftLayerCpiEnable')) $('tbLeftLayerCpiEnable').checked = Boolean(tb.leftLayerCpiEnable);
  renderLayerCpiGrid('leftLayerCpiGrid', 'left', tb, layerCount, layerNames);
  $('tbScrollDivisorV').value = tb.scrollDivisorV ?? 24;
  $('valScrollDivisorV').textContent = tb.scrollDivisorV ?? 24;
  $('tbScrollDivisorH').value = tb.scrollDivisorH ?? 24;
  $('valScrollDivisorH').textContent = tb.scrollDivisorH ?? 24;
  $('tbScrollInvertV').checked = tb.scrollInvertV !== false;
  $('tbScrollInvertH').checked = Boolean(tb.scrollInvertH);
  $('tbScrollHorizontalEnable').checked = tb.scrollHorizontalEnable !== false;
  $('tbScrollAxisLock').checked = Boolean(tb.scrollAxisLock);
  $('tbHiresScrollEnable').checked = Boolean(tb.hiresScrollEnable);
  $('tbLeftRotation').value = String(tb.leftRotation ?? 90);
  $('tbLeftInvertX').checked = Boolean(tb.leftInvertX);
  $('tbLeftInvertY').checked = tb.leftInvertY !== false;

  renderModeSelector('rightDefaultModeSelector', 'right', rightBase);
  $('rightModeBadge').textContent = MODE_META[rightBase]?.label || 'CURSOR ONLY';
  $('rightModeBadge').className = `pill ${MODE_META[rightBase]?.pill || 'pill-emerald'}`;
  $('tbRightLayerOverridesEnable').checked = Boolean(tb.rightLayerOverridesEnable);
  renderLayerModeGrid('rightLayerModeGrid', 'right', tb, layerCount, layerNames);

  $('tbRightCpi').value = tb.rightCpi ?? 1000;
  $('valRightCpi').textContent = tb.rightCpi ?? 1000;
  if ($('tbRightLayerCpiEnable')) $('tbRightLayerCpiEnable').checked = Boolean(tb.rightLayerCpiEnable);
  renderLayerCpiGrid('rightLayerCpiGrid', 'right', tb, layerCount, layerNames);
  $('tbSnipeCpi').value = tb.snipeCpi ?? 400;
  $('valSnipeCpi').textContent = tb.snipeCpi ?? 400;
  $('tbCpiStep').value = tb.cpiStep ?? 200;
  $('valCpiStep').textContent = tb.cpiStep ?? 200;
  $('tbRightScrollDivisorV').value = tb.rightScrollDivisorV ?? tb.scrollDivisorV ?? 24;
  $('valRightScrollDivisorV').textContent = tb.rightScrollDivisorV ?? tb.scrollDivisorV ?? 24;
  $('tbRightScrollDivisorH').value = tb.rightScrollDivisorH ?? tb.scrollDivisorH ?? 24;
  $('valRightScrollDivisorH').textContent = tb.rightScrollDivisorH ?? tb.scrollDivisorH ?? 24;
  $('tbRightScrollInvertV').checked = tb.rightScrollInvertV !== false;
  $('tbRightScrollInvertH').checked = Boolean(tb.rightScrollInvertH);
  $('tbRightScrollHorizontalEnable').checked = tb.rightScrollHorizontalEnable !== false;
  $('tbRightScrollAxisLock').checked = Boolean(tb.rightScrollAxisLock);
  $('tbRightRotation').value = String(tb.rightRotation ?? 270);
  $('tbRightInvertX').checked = Boolean(tb.rightInvertX);
  $('tbRightInvertY').checked = tb.rightInvertY !== false;

  $('amEnabled').checked = am.enabled !== false;
  $('amDefaultLayer').value = am.defaultLayer ?? 4;
  $('amTimeoutMs').value = am.timeoutMs ?? 650;
  $('amThreshold').value = am.threshold ?? 10;
  $('amScrollTriggers').checked = Boolean(am.scrollTriggersAutoMouse);
  if ($('amToggleComboEnabled')) $('amToggleComboEnabled').checked = Boolean(am.toggleComboEnabled);
  if ($('amToggleKey1Row')) $('amToggleKey1Row').value = am.toggleKey1Row ?? 4;
  if ($('amToggleKey1Col')) $('amToggleKey1Col').value = am.toggleKey1Col ?? 6;
  if ($('amToggleKey2Row')) $('amToggleKey2Row').value = am.toggleKey2Row ?? 4;
  if ($('amToggleKey2Col')) $('amToggleKey2Col').value = am.toggleKey2Col ?? 4;
  if ($('amToggleComboFields')) {
    $('amToggleComboFields').style.opacity = am.toggleComboEnabled ? '1' : '0.45';
  }

  // CAD 3D Navigation settings
  Studio.settings.cad = Studio.settings.cad || { profile: 0, releaseMs: 140, invertOrbitX: false, invertOrbitY: false, invertPan: false };
  const cad = Studio.settings.cad;
  const cadProf = CAD_PROFILES[Number(cad.profile) || 0] || CAD_PROFILES[0];
  if ($('cadProfileSelect')) $('cadProfileSelect').value = String(cadProf.id);
  if ($('cadReleaseMs')) $('cadReleaseMs').value = String(cad.releaseMs ?? 140);
  if ($('valCadReleaseMs')) $('valCadReleaseMs').textContent = String(cad.releaseMs ?? 140);
  if ($('cadInvertOrbitX')) $('cadInvertOrbitX').checked = Boolean(cad.invertOrbitX);
  if ($('cadInvertOrbitY')) $('cadInvertOrbitY').checked = Boolean(cad.invertOrbitY);
  if ($('cadInvertPan')) $('cadInvertPan').checked = Boolean(cad.invertPan);
  if ($('cadChordHint')) $('cadChordHint').innerHTML = `Orbit: <code>${escapeHtml(cadProf.orbit)}</code> · Pan: <code>${escapeHtml(cadProf.pan)}</code>`;

const ERGOKEEB_LRGB_PALETTE = [
  { enabled: false, h: 128, s: 255, v: 180 },
  { enabled: true,  h: 128, s: 255, v: 180 },
  { enabled: true,  h: 28,  s: 255, v: 180 },
  { enabled: true,  h: 192, s: 255, v: 180 },
  { enabled: true,  h: 85,  s: 255, v: 180 },
  { enabled: true,  h: 240, s: 255, v: 180 },
  { enabled: true,  h: 160, s: 255, v: 180 },
  { enabled: true,  h: 0,   s: 0,   v: 180 },
];

function hsv255ToHex(h255, s255, v255) {
  const h = ((h255 & 0xff) / 255) * 360;
  const s = (s255 & 0xff) / 255;
  const v = Math.max(0.15, (v255 & 0xff) / 255);
  const c = v * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = v - c;
  let r = 0, g = 0, b = 0;
  if (h < 60) { r = c; g = x; }
  else if (h < 120) { r = x; g = c; }
  else if (h < 180) { g = c; b = x; }
  else if (h < 240) { g = x; b = c; }
  else if (h < 300) { r = x; b = c; }
  else { r = c; b = x; }
  const toHex = (n) => Math.max(0, Math.min(255, Math.round((n + m) * 255))).toString(16).padStart(2, '0');
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

function hexToHsv255(hex) {
  const m = String(hex || '').match(/^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i);
  if (!m) return { h: 128, s: 255, v: 180 };
  const r = parseInt(m[1], 16) / 255;
  const g = parseInt(m[2], 16) / 255;
  const b = parseInt(m[3], 16) / 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min;
  let h = 0;
  if (d !== 0) {
    if (max === r) h = ((g - b) / d + (g < b ? 6 : 0)) / 6;
    else if (max === g) h = ((b - r) / d + 2) / 6;
    else h = ((r - g) / d + 4) / 6;
  }
  const s = max === 0 ? 0 : d / max;
  return { h: Math.round(h * 255), s: Math.round(s * 255), v: Math.round(max * 255) };
}

function renderLayerRgbSection(layerNames, layerCount) {
  Studio.settings.layerRgb = Studio.settings.layerRgb || {
    enabled: false,
    tintOnly: false,
    useGlobalBrightness: true,
    layers: {},
  };
  const lrgb = Studio.settings.layerRgb;
  const hasRgbHw = Boolean(Studio.settings.features?.rgbMatrix || Studio.settings.features?.vialRgb);
  $('studioRgbNoHardwareBanner')?.classList.toggle('hidden', hasRgbHw);
  if ($('rgbLayerNavBadge')) {
    $('rgbLayerNavBadge').textContent = lrgb.enabled ? 'ON' : 'OFF';
  }
  if ($('lrgbEnabled')) $('lrgbEnabled').checked = Boolean(lrgb.enabled);
  if ($('lrgbModeSelect')) $('lrgbModeSelect').value = lrgb.tintOnly ? 'tint' : 'solid';
  if ($('lrgbUseGlobalVal')) $('lrgbUseGlobalVal').checked = lrgb.useGlobalBrightness !== false;

  const grid = $('studioLayerRgbGrid');
  if (!grid) return;
  grid.classList.toggle('disabled', !lrgb.enabled);
  grid.innerHTML = '';
  const total = Math.max(6, Math.min(8, Number(layerCount) || 6));

  for (let i = 0; i < total; i++) {
    const k = String(i);
    const fb = ERGOKEEB_LRGB_PALETTE[i] || ERGOKEEB_LRGB_PALETTE[0];
    lrgb.layers[k] = lrgb.layers[k] || { ...fb };
    const entry = lrgb.layers[k];
    const hex = hsv255ToHex(entry.h, entry.s, lrgb.useGlobalBrightness !== false ? 210 : entry.v);
    const name = layerNames[i] ? `L${i} · ${layerNames[i]}` : `Layer ${i}`;

    const row = document.createElement('div');
    row.className = `layer-rgb-row ${entry.enabled ? 'active' : ''}`;
    row.innerHTML = `
      <label class="toggle-chip" style="min-width:130px; color:var(--text); font-weight:600;">
        <input type="checkbox" ${entry.enabled ? 'checked' : ''} />
        <span>${escapeHtml(name)}</span>
      </label>
      <div class="lrgb-swatch" style="background:${hex}; box-shadow: 0 0 12px ${entry.enabled ? hex : 'transparent'};"></div>
      <input type="color" class="lrgb-color-input" value="${hex}" title="Pick color for ${escapeHtml(name)}" />
      <span class="mono-dim lrgb-hsv">H:${entry.h} S:${entry.s} V:${entry.v}</span>
      <div class="lrgb-val-wrap ${lrgb.useGlobalBrightness !== false ? 'hidden' : ''}">
        <input type="range" min="10" max="255" step="5" value="${entry.v}" title="Layer Brightness" />
      </div>
      <span class="pill ${entry.enabled ? 'pill-cyan' : 'pill-amber'}">${entry.enabled ? 'CUSTOM' : 'KEEP EFFECT'}</span>
    `;

    row.querySelector('input[type="checkbox"]').addEventListener('change', (e) => {
      entry.enabled = e.target.checked;
      renderLayerRgbSection(layerNames, layerCount);
      setDirty(true);
    });
    row.querySelector('input[type="color"]').addEventListener('input', (e) => {
      const hsv = hexToHsv255(e.target.value);
      entry.h = hsv.h;
      entry.s = hsv.s;
      if (lrgb.useGlobalBrightness === false) entry.v = hsv.v;
      entry.enabled = true;
      renderLayerRgbSection(layerNames, layerCount);
      setDirty(true);
    });
    row.querySelector('input[type="range"]')?.addEventListener('input', (e) => {
      entry.v = Number(e.target.value);
      renderLayerRgbSection(layerNames, layerCount);
      setDirty(true);
    });
    grid.appendChild(row);
  }
}

// Cirque Pinnacle Trackpad tab renderer (completely decoupled from Trackball)
  const pt = Studio.settings.pointing = Studio.settings.pointing || {
    driver: ['trackpad', 'dual_trackpad'].includes(Studio.activeBoardInfo?.pointingType) ? 'cirque_pinnacle_spi' : ['single_trackball', 'dual_trackball'].includes(Studio.activeBoardInfo?.pointingType) ? 'pmw3389' : 'none',
    side: ['dual_trackball', 'dual_trackpad'].includes(Studio.activeBoardInfo?.pointingType) ? 'combined' : 'right',
    trackballEnabled: ['single_trackball', 'dual_trackball'].includes(Studio.activeBoardInfo?.pointingType),
    trackpadEnabled: ['trackpad', 'dual_trackpad'].includes(Studio.activeBoardInfo?.pointingType),
  };
  if ($('tbHardwareEnable')) $('tbHardwareEnable').checked = Boolean(pt.trackballEnabled);
  if ($('tbHardwareSide')) $('tbHardwareSide').value = pt.side || 'right';
  if ($('tpHardwareEnable')) $('tpHardwareEnable').checked = Boolean(pt.trackpadEnabled);
  if ($('tpHardwareSide')) $('tpHardwareSide').value = pt.side || 'right';

  const isTrackpad = Boolean(pt.trackpadEnabled);
  const isRightOnlyTp = pt.side === 'right';
  $('tbTrackpadRedirectBanner')?.classList.toggle('hidden', !isTrackpad);
  $('tpNonTrackpadBanner')?.classList.toggle('hidden', isTrackpad);
  Studio.settings.trackpad = Studio.settings.trackpad || {
    diameterMm: 23,
    attenuation: '4X',
    tappingTerm: 200,
    tapEnable: true,
    secondaryTapEnable: true,
    circularScrollEnable: true,
    cursorGlideEnable: false,
    leftDefaultMode: isRightOnlyTp ? 'disabled' : 'scroll',
    rightDefaultMode: 'cursor',
    leftLayerOverridesEnable: false,
    leftLayerModes: {},
    rightLayerOverridesEnable: false,
    rightLayerModes: {},
    leftCpi: 800,
    rightCpi: 1000,
    leftLayerCpiEnable: false,
    leftLayerCpis: {},
    rightLayerCpiEnable: false,
    rightLayerCpis: {},
    snipeCpi: 400,
    cpiStep: 200,
    scrollDivisorV: 24,
    scrollDivisorH: 24,
    scrollInvertV: true,
    scrollInvertH: false,
    scrollHorizontalEnable: true,
    scrollAxisLock: false,
    rightScrollDivisorV: 24,
    rightScrollDivisorH: 24,
    rightScrollInvertV: true,
    rightScrollInvertH: false,
    rightScrollHorizontalEnable: true,
    rightScrollAxisLock: false,
    leftRotation: 0,
    leftInvertX: false,
    leftInvertY: false,
    rightRotation: 180,
    rightInvertX: false,
    rightInvertY: false,
  };
  const tp = Studio.settings.trackpad;
  const tpLeftBase = tp.leftDefaultMode || (isRightOnlyTp ? 'disabled' : 'scroll');
  const tpRightBase = tp.rightDefaultMode || 'cursor';
  if ($('tpHardwarePill')) {
    $('tpHardwarePill').textContent = isTrackpad
      ? (isRightOnlyTp ? 'RIGHT TRACKPAD ONLY' : pt.side === 'left' ? 'LEFT TRACKPAD ONLY' : 'DUAL TRACKPAD (L + R)')
      : 'TRACKPAD DISABLED (INDEPENDENT CONFIG)';
  }
  if ($('tpSumDiameter')) $('tpSumDiameter').textContent = `${tp.diameterMm || 23} mm`;
  if ($('tpSumAtten')) $('tpSumAtten').textContent = tp.attenuation || '4X';
  if ($('tpSumGestures')) $('tpSumGestures').textContent = `Tap ${tp.tapEnable !== false ? 'ON' : 'OFF'} · Scroll ${tp.circularScrollEnable !== false ? 'ON' : 'OFF'}`;
  if ($('tpSumAutoMouse')) $('tpSumAutoMouse').textContent = am.enabled !== false ? `Layer ${am.defaultLayer ?? 4} · ${am.timeoutMs ?? 650}ms` : 'Disabled';
  if ($('tpDiameterMm')) $('tpDiameterMm').value = String(tp.diameterMm || 23);
  if ($('tpAttenuation')) $('tpAttenuation').value = tp.attenuation || '4X';
  if ($('tpTappingTerm')) $('tpTappingTerm').value = tp.tappingTerm ?? 200;
  if ($('tpTapEnable')) $('tpTapEnable').checked = tp.tapEnable !== false;
  if ($('tpSecondaryTapEnable')) $('tpSecondaryTapEnable').checked = tp.secondaryTapEnable !== false;
  if ($('tpCircularScrollEnable')) $('tpCircularScrollEnable').checked = tp.circularScrollEnable !== false;
  if ($('tpCursorGlideEnable')) $('tpCursorGlideEnable').checked = Boolean(tp.cursorGlideEnable);
  if ($('tpLeftSideCard')) $('tpLeftSideCard').classList.toggle('hidden', isRightOnlyTp);
  if ($('tpSideGrid')) $('tpSideGrid').classList.toggle('single-side', isRightOnlyTp);

  renderModeSelector('tpLeftDefaultModeSelector', 'left', tpLeftBase);
  if ($('tpLeftModeBadge')) {
    $('tpLeftModeBadge').textContent = MODE_META[tpLeftBase]?.label || 'SCROLL ONLY';
    $('tpLeftModeBadge').className = `pill ${MODE_META[tpLeftBase]?.pill || 'pill-cyan'}`;
  }
  if ($('tpLeftLayerOverridesEnable')) $('tpLeftLayerOverridesEnable').checked = Boolean(tp.leftLayerOverridesEnable);
  renderLayerModeGrid('tpLeftLayerModeGrid', 'left', tp, layerCount, layerNames, 'trackpad');
  if ($('tpLeftCpi')) $('tpLeftCpi').value = tp.leftCpi ?? 800;
  if ($('valTpLeftCpi')) $('valTpLeftCpi').textContent = tp.leftCpi ?? 800;
  if ($('tpLeftLayerCpiEnable')) $('tpLeftLayerCpiEnable').checked = Boolean(tp.leftLayerCpiEnable);
  renderLayerCpiGrid('tpLeftLayerCpiGrid', 'left', tp, layerCount, layerNames, 'trackpad');
  if ($('tpScrollDivisorV')) $('tpScrollDivisorV').value = tp.scrollDivisorV ?? 24;
  if ($('valTpScrollDivisorV')) $('valTpScrollDivisorV').textContent = tp.scrollDivisorV ?? 24;
  if ($('tpScrollDivisorH')) $('tpScrollDivisorH').value = tp.scrollDivisorH ?? 24;
  if ($('valTpScrollDivisorH')) $('valTpScrollDivisorH').textContent = tp.scrollDivisorH ?? 24;
  if ($('tpScrollInvertV')) $('tpScrollInvertV').checked = tp.scrollInvertV !== false;
  if ($('tpScrollInvertH')) $('tpScrollInvertH').checked = Boolean(tp.scrollInvertH);
  if ($('tpScrollHorizontalEnable')) $('tpScrollHorizontalEnable').checked = tp.scrollHorizontalEnable !== false;
  if ($('tpScrollAxisLock')) $('tpScrollAxisLock').checked = Boolean(tp.scrollAxisLock);
  if ($('tpLeftRotation')) $('tpLeftRotation').value = String(tp.leftRotation ?? 0);
  if ($('tpLeftInvertX')) $('tpLeftInvertX').checked = Boolean(tp.leftInvertX);
  if ($('tpLeftInvertY')) $('tpLeftInvertY').checked = Boolean(tp.leftInvertY);

  renderModeSelector('tpRightDefaultModeSelector', 'right', tpRightBase);
  if ($('tpRightModeBadge')) {
    $('tpRightModeBadge').textContent = MODE_META[tpRightBase]?.label || 'CURSOR ONLY';
    $('tpRightModeBadge').className = `pill ${MODE_META[tpRightBase]?.pill || 'pill-emerald'}`;
  }
  if ($('tpRightLayerOverridesEnable')) $('tpRightLayerOverridesEnable').checked = Boolean(tp.rightLayerOverridesEnable);
  renderLayerModeGrid('tpRightLayerModeGrid', 'right', tp, layerCount, layerNames, 'trackpad');
  if ($('tpRightCpi')) $('tpRightCpi').value = tp.rightCpi ?? 1000;
  if ($('valTpRightCpi')) $('valTpRightCpi').textContent = tp.rightCpi ?? 1000;
  if ($('tpRightLayerCpiEnable')) $('tpRightLayerCpiEnable').checked = Boolean(tp.rightLayerCpiEnable);
  renderLayerCpiGrid('tpRightLayerCpiGrid', 'right', tp, layerCount, layerNames, 'trackpad');
  if ($('tpRightScrollDivisorV')) $('tpRightScrollDivisorV').value = tp.rightScrollDivisorV ?? tp.scrollDivisorV ?? 24;
  if ($('valTpRightScrollDivisorV')) $('valTpRightScrollDivisorV').textContent = tp.rightScrollDivisorV ?? tp.scrollDivisorV ?? 24;
  if ($('tpRightScrollDivisorH')) $('tpRightScrollDivisorH').value = tp.rightScrollDivisorH ?? tp.scrollDivisorH ?? 24;
  if ($('valTpRightScrollDivisorH')) $('valTpRightScrollDivisorH').textContent = tp.rightScrollDivisorH ?? tp.scrollDivisorH ?? 24;
  if ($('tpRightScrollInvertV')) $('tpRightScrollInvertV').checked = tp.rightScrollInvertV !== false;
  if ($('tpRightScrollInvertH')) $('tpRightScrollInvertH').checked = Boolean(tp.rightScrollInvertH);
  if ($('tpRightScrollHorizontalEnable')) $('tpRightScrollHorizontalEnable').checked = tp.rightScrollHorizontalEnable !== false;
  if ($('tpRightScrollAxisLock')) $('tpRightScrollAxisLock').checked = Boolean(tp.rightScrollAxisLock);
  if ($('tpRightRotation')) $('tpRightRotation').value = String(tp.rightRotation ?? 180);
  if ($('tpRightInvertX')) $('tpRightInvertX').checked = Boolean(tp.rightInvertX);
  if ($('tpRightInvertY')) $('tpRightInvertY').checked = Boolean(tp.rightInvertY);

  const tpCad = Studio.settings.cad || { profile: 0, releaseMs: 140, invertOrbitX: false, invertOrbitY: false, invertPan: false };
  const tpCadProf = CAD_PROFILES[Number(tpCad.profile) || 0] || CAD_PROFILES[0];
  if ($('tpCadProfileSelect')) $('tpCadProfileSelect').value = String(tpCadProf.id);
  if ($('tpCadReleaseMs')) $('tpCadReleaseMs').value = String(tpCad.releaseMs ?? 140);
  if ($('valTpCadReleaseMs')) $('valTpCadReleaseMs').textContent = String(tpCad.releaseMs ?? 140);
  if ($('tpCadInvertOrbitX')) $('tpCadInvertOrbitX').checked = Boolean(tpCad.invertOrbitX);
  if ($('tpCadInvertOrbitY')) $('tpCadInvertOrbitY').checked = Boolean(tpCad.invertOrbitY);
  if ($('tpCadInvertPan')) $('tpCadInvertPan').checked = Boolean(tpCad.invertPan);
  if ($('tpCadChordHint')) $('tpCadChordHint').innerHTML = `Orbit: <code>${escapeHtml(tpCadProf.orbit)}</code> · Pan: <code>${escapeHtml(tpCadProf.pan)}</code>`;

  if ($('tpAmEnabled')) $('tpAmEnabled').checked = am.enabled !== false;
  if ($('tpAmDefaultLayer')) $('tpAmDefaultLayer').value = am.defaultLayer ?? 4;
  if ($('tpAmTimeoutMs')) $('tpAmTimeoutMs').value = am.timeoutMs ?? 650;
  if ($('tpAmThreshold')) $('tpAmThreshold').value = am.threshold ?? 10;
  if ($('tpAmScrollTriggers')) $('tpAmScrollTriggers').checked = Boolean(am.scrollTriggersAutoMouse);
  if ($('tpAmToggleComboEnabled')) $('tpAmToggleComboEnabled').checked = Boolean(am.toggleComboEnabled);
  if ($('tpAmToggleKey1Row')) $('tpAmToggleKey1Row').value = am.toggleKey1Row ?? 4;
  if ($('tpAmToggleKey1Col')) $('tpAmToggleKey1Col').value = am.toggleKey1Col ?? 6;
  if ($('tpAmToggleKey2Row')) $('tpAmToggleKey2Row').value = am.toggleKey2Row ?? 4;
  if ($('tpAmToggleKey2Col')) $('tpAmToggleKey2Col').value = am.toggleKey2Col ?? 4;
  if ($('tpAmToggleComboFields')) $('tpAmToggleComboFields').style.opacity = am.toggleComboEnabled ? '1' : '0.45';
  if ($('tpSnipeCpi')) $('tpSnipeCpi').value = tp.snipeCpi ?? 400;
  if ($('valTpSnipeCpi')) $('valTpSnipeCpi').textContent = tp.snipeCpi ?? 400;
  if ($('tpCpiStep')) $('tpCpiStep').value = tp.cpiStep ?? 200;
  if ($('valTpCpiStep')) $('valTpCpiStep').textContent = tp.cpiStep ?? 200;

  renderLayerRgbSection(layerNames, layerCount);

  // Simulator Layer Switcher Pills
  const simPills = $('simLayerPills');
  simPills.innerHTML = '';
  for (let i = 0; i < Math.min(6, Math.max(6, layerCount)); i++) {
    const p = document.createElement('button');
    p.type = 'button';
    p.className = `sim-layer-pill ${Studio.simLayer === i ? 'active' : ''}`;
    p.textContent = `L${i}`;
    p.title = `Preview Layer ${i} (${layerNames[i] || ''})`;
    p.addEventListener('click', () => {
      Studio.simLayer = i;
      renderAll();
    });
    simPills.appendChild(p);
  }

  const leftEff = getSideEffectiveMode(tb, 'left', Studio.simLayer);
  const rightEff = getSideEffectiveMode(tb, 'right', Studio.simLayer);

  $('visLeftRole').textContent = `LEFT · ${MODE_META[leftEff].short} (L${Studio.simLayer})`;
  $('visLeftRole').className = `pill ${MODE_META[leftEff].pill}`;
  $('visRightRole').textContent = `RIGHT · ${MODE_META[rightEff].short} (L${Studio.simLayer})`;
  $('visRightRole').className = `pill ${MODE_META[rightEff].pill}`;
  $('visLeftCpi').textContent = `${tb.leftCpi ?? 800} CPI`;
  $('visRightCpi').textContent = `${tb.rightCpi ?? 1000} CPI`;
  $('visSnipeCpi').textContent = `${tb.snipeCpi ?? 400} CPI`;
  $('visAutoMouse').textContent = am.enabled !== false ? `Layer ${am.defaultLayer ?? 4} · ${am.timeoutMs ?? 650}ms` : 'Disabled';
  $('visDivisor').textContent = `L:${tb.scrollDivisorV ?? 24} / R:${tb.rightScrollDivisorV ?? 24}`;

  // Trackpad Preview Layer Switcher Pills
  const tpSimPills = $('tpSimLayerPills');
  if (tpSimPills) {
    tpSimPills.innerHTML = '';
    for (let i = 0; i < Math.min(6, Math.max(6, layerCount)); i++) {
      const p = document.createElement('button');
      p.type = 'button';
      p.className = `sim-layer-pill ${Studio.simLayer === i ? 'active' : ''}`;
      p.textContent = `L${i}`;
      p.title = `Preview Layer ${i} (${layerNames[i] || ''})`;
      p.addEventListener('click', () => {
        Studio.simLayer = i;
        renderAll();
      });
      tpSimPills.appendChild(p);
    }
  }

  // Render Live Interactive SVG Visual Demos (Trackball & Trackpad)
  const leftCpiInfo = getSideEffectiveCpi(tb, 'left', Studio.simLayer);
  const rightCpiInfo = getSideEffectiveCpi(tb, 'right', Studio.simLayer);
  const isRightOnlyTb = Studio.activeBoardInfo?.pointingType === 'single_trackball';
  if ($('studioTbDemoLeft')) $('studioTbDemoLeft').classList.toggle('hidden', isRightOnlyTb);
  if ($('studioTbVisualDemoGrid')) $('studioTbVisualDemoGrid').classList.toggle('single-side', isRightOnlyTb);
  if ($('studioTpDemoLeft')) $('studioTpDemoLeft').classList.toggle('hidden', isRightOnlyTp);
  if ($('studioTpVisualDemoGrid')) $('studioTpVisualDemoGrid').classList.toggle('single-side', isRightOnlyTp);

  const sharedDemoLeft = {
    side: 'left',
    layer: Studio.simLayer,
    mode: leftEff,
    cpi: leftCpiInfo.cpi,
    cpiOverride: leftCpiInfo.isOverride,
    scrollInvertV: tb.scrollInvertV !== false,
    scrollInvertH: Boolean(tb.scrollInvertH),
    scrollHorizontal: tb.scrollHorizontalEnable !== false,
    scrollAxisLock: Boolean(tb.scrollAxisLock),
    rotation: Number(tb.leftRotation ?? 90),
    invertX: Boolean(tb.leftInvertX),
    invertY: tb.leftInvertY !== false,
    cadOrbitChord: tpCadProf.orbit,
    cadPanChord: tpCadProf.pan,
    cadInvertOrbitX: Boolean(tpCad.invertOrbitX),
    cadInvertOrbitY: Boolean(tpCad.invertOrbitY),
    cadInvertPan: Boolean(tpCad.invertPan),
    autoMouseEnabled: am.enabled !== false,
    autoMouseLayer: Number(am.defaultLayer ?? 4),
  };
  const sharedDemoRight = {
    side: 'right',
    layer: Studio.simLayer,
    mode: rightEff,
    cpi: rightCpiInfo.cpi,
    cpiOverride: rightCpiInfo.isOverride,
    scrollInvertV: tb.rightScrollInvertV !== false,
    scrollInvertH: Boolean(tb.rightScrollInvertH),
    scrollHorizontal: tb.rightScrollHorizontalEnable !== false,
    scrollAxisLock: Boolean(tb.rightScrollAxisLock),
    rotation: Number(tb.rightRotation ?? 270),
    invertX: Boolean(tb.rightInvertX),
    invertY: tb.rightInvertY !== false,
    cadOrbitChord: tpCadProf.orbit,
    cadPanChord: tpCadProf.pan,
    cadInvertOrbitX: Boolean(tpCad.invertOrbitX),
    cadInvertOrbitY: Boolean(tpCad.invertOrbitY),
    cadInvertPan: Boolean(tpCad.invertPan),
    autoMouseEnabled: am.enabled !== false,
    autoMouseLayer: Number(am.defaultLayer ?? 4),
  };

  renderPointingDemoCard($('studioTbDemoLeft'), { ...sharedDemoLeft, uid: 'st-tb-l', kind: 'trackball' });
  renderPointingDemoCard($('studioTbDemoRight'), { ...sharedDemoRight, uid: 'st-tb-r', kind: 'trackball' });
  const tpLeftEff = getSideEffectiveMode(tp, 'left', Studio.simLayer);
  const tpRightEff = getSideEffectiveMode(tp, 'right', Studio.simLayer);
  const tpLeftCpiInfo = getSideEffectiveCpi(tp, 'left', Studio.simLayer);
  const tpRightCpiInfo = getSideEffectiveCpi(tp, 'right', Studio.simLayer);
  renderPointingDemoCard($('studioTpDemoLeft'), {
    uid: 'st-tp-l',
    kind: 'trackpad',
    side: 'left',
    layer: Studio.simLayer,
    mode: tpLeftEff,
    cpi: tpLeftCpiInfo.cpi,
    cpiOverride: tpLeftCpiInfo.isOverride,
    scrollInvertV: tp.scrollInvertV !== false,
    scrollInvertH: Boolean(tp.scrollInvertH),
    scrollHorizontal: tp.scrollHorizontalEnable !== false,
    scrollAxisLock: Boolean(tp.scrollAxisLock),
    rotation: Number(tp.leftRotation ?? 0),
    invertX: Boolean(tp.leftInvertX),
    invertY: Boolean(tp.leftInvertY),
    cadOrbitChord: tpCadProf.orbit,
    cadPanChord: tpCadProf.pan,
    cadInvertOrbitX: Boolean(tpCad.invertOrbitX),
    cadInvertOrbitY: Boolean(tpCad.invertOrbitY),
    cadInvertPan: Boolean(tpCad.invertPan),
    autoMouseEnabled: am.enabled !== false,
    autoMouseLayer: Number(am.defaultLayer ?? 4),
    diameterMm: Number(tp.diameterMm || 23),
    tapEnable: tp.tapEnable !== false,
    secondaryTapEnable: tp.secondaryTapEnable !== false,
    circularScroll: tp.circularScrollEnable !== false,
    cursorGlide: Boolean(tp.cursorGlideEnable),
  });
  renderPointingDemoCard($('studioTpDemoRight'), {
    uid: 'st-tp-r',
    kind: 'trackpad',
    side: 'right',
    layer: Studio.simLayer,
    mode: tpRightEff,
    cpi: tpRightCpiInfo.cpi,
    cpiOverride: tpRightCpiInfo.isOverride,
    scrollInvertV: tp.rightScrollInvertV !== false,
    scrollInvertH: Boolean(tp.rightScrollInvertH),
    scrollHorizontal: tp.rightScrollHorizontalEnable !== false,
    scrollAxisLock: Boolean(tp.rightScrollAxisLock),
    rotation: Number(tp.rightRotation ?? 180),
    invertX: Boolean(tp.rightInvertX),
    invertY: Boolean(tp.rightInvertY),
    cadOrbitChord: tpCadProf.orbit,
    cadPanChord: tpCadProf.pan,
    cadInvertOrbitX: Boolean(tpCad.invertOrbitX),
    cadInvertOrbitY: Boolean(tpCad.invertOrbitY),
    cadInvertPan: Boolean(tpCad.invertPan),
    autoMouseEnabled: am.enabled !== false,
    autoMouseLayer: Number(am.defaultLayer ?? 4),
    diameterMm: Number(tp.diameterMm || 23),
    tapEnable: tp.tapEnable !== false,
    secondaryTapEnable: tp.secondaryTapEnable !== false,
    circularScroll: tp.circularScrollEnable !== false,
    cursorGlide: Boolean(tp.cursorGlideEnable),
  });

  $('mdKeyboardName').value = md.keyboardName || 'EKCorne TB';
  $('mdManufacturer').value = md.manufacturer || 'ergokeeb';
  $('mdVid').value = md.vid || '0x4653';
  $('mdPid').value = md.pid || '0x0004';
  $('mdDeviceVersion').value = md.deviceVersion || '4.1.0';
  if ($('mdVialUid')) $('mdVialUid').value = Studio.activeBoardInfo?.vialUid || 'Not set';
  $('mdLayerCount').value = md.layerCount ?? 6;
  $('mdRgbMaxBrightness').value = md.rgbMaxBrightness ?? 50;
  $('valRgbBrightness').textContent = md.rgbMaxBrightness ?? 50;
  $('mdHandednessMode').value = md.handednessMode || 'pin';
  $('mdHandednessPin').value = md.handednessPin || 'GP21';
  $('handednessPinGroup').classList.toggle('hidden', $('mdHandednessMode').value !== 'pin');
  $('eeHandsNotice')?.classList.toggle('hidden', $('mdHandednessMode').value !== 'ee_hands');
  $('buildEeHandsHint')?.classList.toggle('hidden', $('mdHandednessMode').value !== 'ee_hands');
  $('mdUnlockR0').value = md.vialUnlockRows?.[0] ?? 0;
  $('mdUnlockR1').value = md.vialUnlockRows?.[1] ?? 0;
  $('mdUnlockC0').value = md.vialUnlockCols?.[0] ?? 0;
  $('mdUnlockC1').value = md.vialUnlockCols?.[1] ?? 1;

  renderBuiltinFeatures();
  renderCustomFeatures();
  renderPresets();
  renderCodePreview();
  updateEeHandsFlashUi();
}
window.renderAll = renderAll;

function renderBuiltinFeatures() {
  const grid = $('builtinFeaturesGrid');
  const f = Studio.settings.features || {};
  grid.innerHTML = '';
  for (const item of BUILTIN_FEATURES) {
    const enabled = Boolean(f[item.key]);
    const card = document.createElement('div');
    card.className = `feat-card ${enabled ? 'enabled' : ''}`;
    card.innerHTML = `
      <div>
        <div class="feat-card-title">${item.title}</div>
        <div class="feat-card-desc">${item.desc}</div>
      </div>
      <label class="switch">
        <input type="checkbox" ${enabled ? 'checked' : ''} />
        <span class="slider"></span>
      </label>
    `;
    card.querySelector('input').addEventListener('change', (e) => {
      Studio.settings.features[item.key] = e.target.checked;
      card.classList.toggle('enabled', e.target.checked);
      setDirty(true);
    });
    grid.appendChild(card);
  }
}

function renderCustomFeatures() {
  const list = $('customFeaturesList');
  const items = Studio.settings.customFeatures || [];
  $('customFeatCount').textContent = String(items.filter((x) => x.enabled).length);
  list.innerHTML = '';

  if (!items.length) {
    list.innerHTML = '<div class="empty-muted">No custom features added yet. Click "+ Add Custom Feature" to create one.</div>';
    return;
  }

  for (const feat of items) {
    const el = document.createElement('div');
    el.className = `custom-feat-item ${feat.enabled ? 'enabled' : ''}`;
    const snippetParts = [];
    if (feat.configDefines?.trim()) snippetParts.push(`/* config.h */\n${feat.configDefines.trim()}`);
    if (feat.rulesFlags?.trim()) snippetParts.push(`# rules.mk\n${feat.rulesFlags.trim()}`);
    if (feat.cCode?.trim()) snippetParts.push(`/* C hook */\n${feat.cCode.trim()}`);

    el.innerHTML = `
      <div style="flex:1; min-width:0;">
        <div class="custom-feat-meta">
          <span class="custom-feat-name">${escapeHtml(feat.name)}</span>
          <span class="pill pill-violet">${escapeHtml(feat.category || 'Custom')}</span>
        </div>
        <div class="card-desc" style="margin-bottom:0;">${escapeHtml(feat.description || 'No description')}</div>
        ${snippetParts.length ? `<div class="custom-feat-code">${escapeHtml(snippetParts.join('\n\n'))}</div>` : ''}
      </div>
      <div class="custom-feat-actions">
        <label class="switch"><input type="checkbox" class="feat-toggle" ${feat.enabled ? 'checked' : ''} /><span class="slider"></span></label>
        <button class="btn btn-sm btn-secondary feat-edit">Edit</button>
        <button class="btn btn-sm btn-danger feat-del">Delete</button>
      </div>
    `;

    el.querySelector('.feat-toggle').addEventListener('change', async (e) => {
      try {
        const res = await api(`/api/features/${encodeURIComponent(feat.id)}`, {
          method: 'PUT',
          body: JSON.stringify({ keyboard: Studio.keyboard, keymap: Studio.keymap, feature: { enabled: e.target.checked } }),
        });
        Studio.settings = res.settings;
        Studio.previews = res.previews;
        renderCustomFeatures();
        renderCodePreview();
        showToast(`${feat.name} ${e.target.checked ? 'enabled' : 'disabled'}.`, 'success');
      } catch (err) {
        showToast(err.message, 'error');
      }
    });
    el.querySelector('.feat-edit').addEventListener('click', () => openFeatureModal(feat));
    el.querySelector('.feat-del').addEventListener('click', async () => {
      const ok = await studioConfirm(`Delete custom feature "${feat.name}"?`, {
        title: 'Delete Custom Feature',
        confirmLabel: 'Delete',
      });
      if (!ok) return;
      try {
        const res = await api(
          `/api/features/${encodeURIComponent(feat.id)}?keyboard=${encodeURIComponent(Studio.keyboard)}&keymap=${encodeURIComponent(Studio.keymap)}`,
          { method: 'DELETE' }
        );
        Studio.settings = res.settings;
        Studio.previews = res.previews;
        renderCustomFeatures();
        renderCodePreview();
        showToast(`Deleted "${feat.name}".`, 'info');
      } catch (err) {
        showToast(err.message, 'error');
      }
    });
    list.appendChild(el);
  }
}

function renderPresets() {
  const presets = Studio.settings.presets || [];
  const quick = $('presetQuickSelect');
  quick.innerHTML = '<option value="">Load Preset...</option>';
  for (const p of presets) {
    const opt = document.createElement('option');
    opt.value = p.name;
    opt.textContent = p.name;
    if (p.name === Studio.settings.activePreset) opt.selected = true;
    quick.appendChild(opt);
  }

  const list = $('presetsList');
  list.innerHTML = '';
  if (!presets.length) {
    list.innerHTML = '<div class="empty-muted">No saved presets for this board yet.</div>';
    return;
  }

  for (const p of presets) {
    const el = document.createElement('div');
    el.className = `preset-item ${p.name === Studio.settings.activePreset ? 'active' : ''}`;
    el.innerHTML = `
      <div>
        <div class="preset-name">${escapeHtml(p.name)}</div>
        <div class="preset-desc">${escapeHtml(p.description || '')}</div>
      </div>
      <div class="inline-actions">
        <button class="btn btn-sm btn-secondary preset-load">Apply</button>
        <button class="btn btn-sm btn-danger preset-del">Delete</button>
      </div>
    `;
    el.querySelector('.preset-load').addEventListener('click', () => applyPresetByName(p.name));
    el.querySelector('.preset-del').addEventListener('click', async () => {
      Studio.settings.presets = Studio.settings.presets.filter((x) => x.name !== p.name);
      await saveSettings('Preset deleted.');
    });
    list.appendChild(el);
  }
}

function applyPresetByName(name) {
  const p = (Studio.settings.presets || []).find((x) => x.name === name);
  if (!p) return;
  Studio.settings.activePreset = p.name;
  if (p.trackball) Studio.settings.trackball = { ...Studio.settings.trackball, ...p.trackball };
  if (p.autoMouse) Studio.settings.autoMouse = { ...Studio.settings.autoMouse, ...p.autoMouse };
  if (p.features) Studio.settings.features = { ...Studio.settings.features, ...p.features };
  renderAll();
  setDirty(true);
  showToast(`Loaded preset "${p.name}". Click Save & Apply to write files.`, 'info');
}

function renderCodePreview() {
  const tabsEl = $('codePreviewTabs');
  const contentEl = $('codePreviewContent');
  const keys = Object.keys(Studio.previews || {});
  tabsEl.innerHTML = '';
  if (!keys.length) { contentEl.textContent = ''; return; }
  if (!keys.includes(Studio.activePreviewFile)) Studio.activePreviewFile = keys[0];

  for (const file of keys) {
    const btn = document.createElement('button');
    btn.className = `code-tab ${file === Studio.activePreviewFile ? 'active' : ''}`;
    btn.textContent = file;
    btn.addEventListener('click', () => { Studio.activePreviewFile = file; renderCodePreview(); });
    tabsEl.appendChild(btn);
  }
  contentEl.textContent = Studio.previews[Studio.activePreviewFile] || '';
}
window.renderCodePreview = renderCodePreview;

async function refreshPreviewFromServer() {
  if (!Studio.settings) return;
  try {
    const res = await api('/api/preview', { method: 'POST', body: JSON.stringify({ settings: Studio.settings }) });
    Studio.previews = res.previews;
    renderCodePreview();
  } catch { /* ignore */ }
}

function bindFormControls() {
  const bind = (id, handler) => {
    const el = $(id);
    if (!el) return;
    const fn = () => { if (!Studio.settings) return; handler(el); renderAll(); setDirty(true); };
    el.addEventListener('input', fn);
    el.addEventListener('change', fn);
  };

  $('leftDefaultModeSelector').querySelectorAll('.mode-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (!Studio.settings) return;
      Studio.settings.trackball.leftDefaultMode = btn.dataset.mode;
      renderAll();
      setDirty(true);
    });
  });
  $('rightDefaultModeSelector').querySelectorAll('.mode-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (!Studio.settings) return;
      Studio.settings.trackball.rightDefaultMode = btn.dataset.mode;
      renderAll();
      setDirty(true);
    });
  });
  $('btnResetLeftLayerModes').addEventListener('click', () => {
    if (!Studio.settings) return;
    Studio.settings.trackball.leftLayerModes = {};
    Studio.settings.trackball.leftLayerOverridesEnable = false;
    renderAll();
    setDirty(true);
  });
  $('btnResetRightLayerModes').addEventListener('click', () => {
    if (!Studio.settings) return;
    Studio.settings.trackball.rightLayerModes = {};
    Studio.settings.trackball.rightLayerOverridesEnable = false;
    renderAll();
    setDirty(true);
  });

  bind('tbLeftLayerOverridesEnable', (el) => (Studio.settings.trackball.leftLayerOverridesEnable = el.checked));
  bind('tbLeftLayerCpiEnable', (el) => (Studio.settings.trackball.leftLayerCpiEnable = el.checked));
  $('btnResetLeftLayerCpis')?.addEventListener('click', () => {
    if (!Studio.settings) return;
    Studio.settings.trackball.leftLayerCpis = {};
    Studio.settings.trackball.leftLayerCpiEnable = false;
    renderAll(); setDirty(true);
  });
  bind('tbRightLayerCpiEnable', (el) => (Studio.settings.trackball.rightLayerCpiEnable = el.checked));
  $('btnResetRightLayerCpis')?.addEventListener('click', () => {
    if (!Studio.settings) return;
    Studio.settings.trackball.rightLayerCpis = {};
    Studio.settings.trackball.rightLayerCpiEnable = false;
    renderAll(); setDirty(true);
  });
  bind('tbLeftCpi', (el) => (Studio.settings.trackball.leftCpi = Number(el.value)));
  bind('tbScrollDivisorV', (el) => (Studio.settings.trackball.scrollDivisorV = Number(el.value)));
  bind('tbScrollDivisorH', (el) => (Studio.settings.trackball.scrollDivisorH = Number(el.value)));
  bind('tbScrollInvertV', (el) => (Studio.settings.trackball.scrollInvertV = el.checked));
  bind('tbScrollInvertH', (el) => (Studio.settings.trackball.scrollInvertH = el.checked));
  bind('tbScrollHorizontalEnable', (el) => (Studio.settings.trackball.scrollHorizontalEnable = el.checked));
  bind('tbScrollAxisLock', (el) => (Studio.settings.trackball.scrollAxisLock = el.checked));
  bind('tbHiresScrollEnable', (el) => (Studio.settings.trackball.hiresScrollEnable = el.checked));
  bind('tbLeftRotation', (el) => (Studio.settings.trackball.leftRotation = Number(el.value)));
  bind('tbLeftInvertX', (el) => (Studio.settings.trackball.leftInvertX = el.checked));
  bind('tbLeftInvertY', (el) => (Studio.settings.trackball.leftInvertY = el.checked));

  bind('tbRightLayerOverridesEnable', (el) => (Studio.settings.trackball.rightLayerOverridesEnable = el.checked));
  bind('tbRightCpi', (el) => (Studio.settings.trackball.rightCpi = Number(el.value)));
  bind('tbSnipeCpi', (el) => (Studio.settings.trackball.snipeCpi = Number(el.value)));
  bind('tbCpiStep', (el) => (Studio.settings.trackball.cpiStep = Number(el.value)));
  bind('tbRightScrollDivisorV', (el) => (Studio.settings.trackball.rightScrollDivisorV = Number(el.value)));
  bind('tbRightScrollDivisorH', (el) => (Studio.settings.trackball.rightScrollDivisorH = Number(el.value)));
  bind('tbRightScrollInvertV', (el) => (Studio.settings.trackball.rightScrollInvertV = el.checked));
  bind('tbRightScrollInvertH', (el) => (Studio.settings.trackball.rightScrollInvertH = el.checked));
  bind('tbRightScrollHorizontalEnable', (el) => (Studio.settings.trackball.rightScrollHorizontalEnable = el.checked));
  bind('tbRightScrollAxisLock', (el) => (Studio.settings.trackball.rightScrollAxisLock = el.checked));
  bind('tbRightRotation', (el) => (Studio.settings.trackball.rightRotation = Number(el.value)));
  bind('tbRightInvertX', (el) => (Studio.settings.trackball.rightInvertX = el.checked));
  bind('tbRightInvertY', (el) => (Studio.settings.trackball.rightInvertY = el.checked));

  bind('amEnabled', (el) => (Studio.settings.autoMouse.enabled = el.checked));
  bind('amDefaultLayer', (el) => (Studio.settings.autoMouse.defaultLayer = Number(el.value)));
  bind('amTimeoutMs', (el) => (Studio.settings.autoMouse.timeoutMs = Number(el.value)));
  bind('amThreshold', (el) => (Studio.settings.autoMouse.threshold = Number(el.value)));
  bind('amScrollTriggers', (el) => (Studio.settings.autoMouse.scrollTriggersAutoMouse = el.checked));
  bind('amToggleComboEnabled', (el) => (Studio.settings.autoMouse.toggleComboEnabled = el.checked));
  bind('amToggleKey1Row', (el) => (Studio.settings.autoMouse.toggleKey1Row = Math.max(0, Math.min(15, Number(el.value) || 0))));
  bind('amToggleKey1Col', (el) => (Studio.settings.autoMouse.toggleKey1Col = Math.max(0, Math.min(15, Number(el.value) || 0))));
  bind('amToggleKey2Row', (el) => (Studio.settings.autoMouse.toggleKey2Row = Math.max(0, Math.min(15, Number(el.value) || 0))));
  bind('amToggleKey2Col', (el) => (Studio.settings.autoMouse.toggleKey2Col = Math.max(0, Math.min(15, Number(el.value) || 0))));

  const ensureCad = () => {
    Studio.settings.cad = Studio.settings.cad || { profile: 0, releaseMs: 140, invertOrbitX: false, invertOrbitY: false, invertPan: false };
    return Studio.settings.cad;
  };
  bind('cadProfileSelect', (el) => (ensureCad().profile = Number(el.value) || 0));
  bind('cadReleaseMs', (el) => (ensureCad().releaseMs = Number(el.value) || 140));
  bind('cadInvertOrbitX', (el) => (ensureCad().invertOrbitX = el.checked));
  bind('cadInvertOrbitY', (el) => (ensureCad().invertOrbitY = el.checked));
  bind('cadInvertPan', (el) => (ensureCad().invertPan = el.checked));

  const ensureTp = () => {
    Studio.settings.trackpad = Studio.settings.trackpad || {};
    return Studio.settings.trackpad;
  };
  const ensurePt = () => {
    Studio.settings.pointing = Studio.settings.pointing || { driver: 'pmw3389', side: 'right', trackballEnabled: true, trackpadEnabled: false };
    return Studio.settings.pointing;
  };
  $('tbHardwareEnable')?.addEventListener('change', (e) => {
    const pt = ensurePt();
    if (e.target.checked) {
      pt.trackballEnabled = true;
      pt.trackpadEnabled = false;
      pt.driver = 'pmw3389';
    } else {
      pt.trackballEnabled = false;
      pt.driver = pt.trackpadEnabled ? 'cirque_pinnacle_spi' : 'none';
    }
    renderAll(); setDirty(true);
  });
  $('tpHardwareEnable')?.addEventListener('change', (e) => {
    const pt = ensurePt();
    if (e.target.checked) {
      pt.trackpadEnabled = true;
      pt.trackballEnabled = false;
      pt.driver = 'cirque_pinnacle_spi';
    } else {
      pt.trackpadEnabled = false;
      pt.driver = pt.trackballEnabled ? 'pmw3389' : 'none';
    }
    renderAll(); setDirty(true);
  });
  $('tbHardwareSide')?.addEventListener('change', (e) => { ensurePt().side = e.target.value; renderAll(); setDirty(true); });
  $('tpHardwareSide')?.addEventListener('change', (e) => { ensurePt().side = e.target.value; renderAll(); setDirty(true); });

  bind('tpDiameterMm', (el) => (ensureTp().diameterMm = Number(el.value)));
  bind('tpAttenuation', (el) => (ensureTp().attenuation = el.value));
  bind('tpTappingTerm', (el) => (ensureTp().tappingTerm = Math.max(50, Math.min(500, Number(el.value) || 200))));
  bind('tpTapEnable', (el) => (ensureTp().tapEnable = el.checked));
  bind('tpSecondaryTapEnable', (el) => (ensureTp().secondaryTapEnable = el.checked));
  bind('tpCircularScrollEnable', (el) => (ensureTp().circularScrollEnable = el.checked));
  bind('tpCursorGlideEnable', (el) => (ensureTp().cursorGlideEnable = el.checked));

  $('tpLeftDefaultModeSelector')?.querySelectorAll('.mode-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (!Studio.settings) return;
      ensureTp().leftDefaultMode = btn.dataset.mode;
      renderAll(); setDirty(true);
    });
  });
  $('tpRightDefaultModeSelector')?.querySelectorAll('.mode-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (!Studio.settings) return;
      ensureTp().rightDefaultMode = btn.dataset.mode;
      renderAll(); setDirty(true);
    });
  });
  $('btnTpResetLeftLayerModes')?.addEventListener('click', () => {
    if (!Studio.settings) return;
    ensureTp().leftLayerModes = {};
    ensureTp().leftLayerOverridesEnable = false;
    renderAll(); setDirty(true);
  });
  $('btnTpResetRightLayerModes')?.addEventListener('click', () => {
    if (!Studio.settings) return;
    ensureTp().rightLayerModes = {};
    ensureTp().rightLayerOverridesEnable = false;
    renderAll(); setDirty(true);
  });
  $('btnTpResetLeftLayerCpis')?.addEventListener('click', () => {
    if (!Studio.settings) return;
    ensureTp().leftLayerCpis = {};
    ensureTp().leftLayerCpiEnable = false;
    renderAll(); setDirty(true);
  });
  $('btnTpResetRightLayerCpis')?.addEventListener('click', () => {
    if (!Studio.settings) return;
    ensureTp().rightLayerCpis = {};
    ensureTp().rightLayerCpiEnable = false;
    renderAll(); setDirty(true);
  });

  bind('tpLeftLayerOverridesEnable', (el) => (ensureTp().leftLayerOverridesEnable = el.checked));
  bind('tpLeftCpi', (el) => (ensureTp().leftCpi = Number(el.value)));
  bind('tpLeftLayerCpiEnable', (el) => (ensureTp().leftLayerCpiEnable = el.checked));
  bind('tpScrollDivisorV', (el) => (ensureTp().scrollDivisorV = Number(el.value)));
  bind('tpScrollDivisorH', (el) => (ensureTp().scrollDivisorH = Number(el.value)));
  bind('tpScrollInvertV', (el) => (ensureTp().scrollInvertV = el.checked));
  bind('tpScrollInvertH', (el) => (ensureTp().scrollInvertH = el.checked));
  bind('tpScrollHorizontalEnable', (el) => (ensureTp().scrollHorizontalEnable = el.checked));
  bind('tpScrollAxisLock', (el) => (ensureTp().scrollAxisLock = el.checked));
  bind('tpLeftRotation', (el) => (ensureTp().leftRotation = Number(el.value)));
  bind('tpLeftInvertX', (el) => (ensureTp().leftInvertX = el.checked));
  bind('tpLeftInvertY', (el) => (ensureTp().leftInvertY = el.checked));

  bind('tpRightLayerOverridesEnable', (el) => (ensureTp().rightLayerOverridesEnable = el.checked));
  bind('tpRightCpi', (el) => (ensureTp().rightCpi = Number(el.value)));
  bind('tpRightLayerCpiEnable', (el) => (ensureTp().rightLayerCpiEnable = el.checked));
  bind('tpRightScrollDivisorV', (el) => (ensureTp().rightScrollDivisorV = Number(el.value)));
  bind('tpRightScrollDivisorH', (el) => (ensureTp().rightScrollDivisorH = Number(el.value)));
  bind('tpRightScrollInvertV', (el) => (ensureTp().rightScrollInvertV = el.checked));
  bind('tpRightScrollInvertH', (el) => (ensureTp().rightScrollInvertH = el.checked));
  bind('tpRightScrollHorizontalEnable', (el) => (ensureTp().rightScrollHorizontalEnable = el.checked));
  bind('tpRightScrollAxisLock', (el) => (ensureTp().rightScrollAxisLock = el.checked));
  bind('tpRightRotation', (el) => (ensureTp().rightRotation = Number(el.value)));
  bind('tpRightInvertX', (el) => (ensureTp().rightInvertX = el.checked));
  bind('tpRightInvertY', (el) => (ensureTp().rightInvertY = el.checked));

  bind('tpCadProfileSelect', (el) => (ensureCad().profile = Number(el.value) || 0));
  bind('tpCadReleaseMs', (el) => (ensureCad().releaseMs = Number(el.value) || 140));
  bind('tpCadInvertOrbitX', (el) => (ensureCad().invertOrbitX = el.checked));
  bind('tpCadInvertOrbitY', (el) => (ensureCad().invertOrbitY = el.checked));
  bind('tpCadInvertPan', (el) => (ensureCad().invertPan = el.checked));

  bind('tpAmEnabled', (el) => (Studio.settings.autoMouse.enabled = el.checked));
  bind('tpAmDefaultLayer', (el) => (Studio.settings.autoMouse.defaultLayer = Number(el.value)));
  bind('tpAmTimeoutMs', (el) => (Studio.settings.autoMouse.timeoutMs = Number(el.value)));
  bind('tpAmThreshold', (el) => (Studio.settings.autoMouse.threshold = Number(el.value)));
  bind('tpAmScrollTriggers', (el) => (Studio.settings.autoMouse.scrollTriggersAutoMouse = el.checked));
  bind('tpAmToggleComboEnabled', (el) => (Studio.settings.autoMouse.toggleComboEnabled = el.checked));
  bind('tpAmToggleKey1Row', (el) => (Studio.settings.autoMouse.toggleKey1Row = Math.max(0, Math.min(15, Number(el.value) || 0))));
  bind('tpAmToggleKey1Col', (el) => (Studio.settings.autoMouse.toggleKey1Col = Math.max(0, Math.min(15, Number(el.value) || 0))));
  bind('tpAmToggleKey2Row', (el) => (Studio.settings.autoMouse.toggleKey2Row = Math.max(0, Math.min(15, Number(el.value) || 0))));
  bind('tpAmToggleKey2Col', (el) => (Studio.settings.autoMouse.toggleKey2Col = Math.max(0, Math.min(15, Number(el.value) || 0))));
  bind('tpSnipeCpi', (el) => (ensureTp().snipeCpi = Number(el.value)));
  bind('tpCpiStep', (el) => (ensureTp().cpiStep = Number(el.value)));
  $('btnGoToTrackpadTab')?.addEventListener('click', () => switchTab('trackpad'));

  const ensureLrgb = () => {
    Studio.settings.layerRgb = Studio.settings.layerRgb || { enabled: false, tintOnly: false, useGlobalBrightness: true, layers: {} };
    return Studio.settings.layerRgb;
  };
  bind('lrgbEnabled', (el) => (ensureLrgb().enabled = el.checked));
  bind('lrgbModeSelect', (el) => (ensureLrgb().tintOnly = el.value === 'tint'));
  bind('lrgbUseGlobalVal', (el) => (ensureLrgb().useGlobalBrightness = el.checked));
  $('btnStudioLrgbPalette')?.addEventListener('click', () => {
    const lrgb = ensureLrgb();
    ERGOKEEB_LRGB_PALETTE.forEach((p, idx) => { lrgb.layers[String(idx)] = { ...p }; });
    lrgb.enabled = true;
    renderAll();
    setDirty(true);
    showToast('Applied ErgoKeeb layer color palette.', 'info');
  });
  $('btnStudioLrgbClear')?.addEventListener('click', () => {
    const lrgb = ensureLrgb();
    for (let i = 0; i < 8; i++) {
      lrgb.layers[String(i)] = { ...(lrgb.layers[String(i)] || ERGOKEEB_LRGB_PALETTE[i]), enabled: false };
    }
    renderAll();
    setDirty(true);
  });

  bind('mdKeyboardName', (el) => (Studio.settings.metadata.keyboardName = el.value));
  bind('mdManufacturer', (el) => (Studio.settings.metadata.manufacturer = el.value));
  bind('mdVid', (el) => (Studio.settings.metadata.vid = el.value));
  bind('mdPid', (el) => (Studio.settings.metadata.pid = el.value));
  bind('mdDeviceVersion', (el) => (Studio.settings.metadata.deviceVersion = el.value));
  bind('mdLayerCount', (el) => (Studio.settings.metadata.layerCount = Number(el.value)));
  bind('mdRgbMaxBrightness', (el) => (Studio.settings.metadata.rgbMaxBrightness = Number(el.value)));
  bind('mdHandednessMode', (el) => {
    Studio.settings.metadata.handednessMode = el.value;
    $('handednessPinGroup')?.classList.toggle('hidden', el.value !== 'pin');
    $('eeHandsNotice')?.classList.toggle('hidden', el.value !== 'ee_hands');
    $('buildEeHandsHint')?.classList.toggle('hidden', el.value !== 'ee_hands');
    updateEeHandsFlashUi();
  });
  bind('mdHandednessPin', (el) => (Studio.settings.metadata.handednessPin = el.value));
  bind('mdUnlockR0', (el) => (Studio.settings.metadata.vialUnlockRows[0] = Number(el.value)));
  bind('mdUnlockR1', (el) => (Studio.settings.metadata.vialUnlockRows[1] = Number(el.value)));
  bind('mdUnlockC0', (el) => (Studio.settings.metadata.vialUnlockCols[0] = Number(el.value)));
  bind('mdUnlockC1', (el) => (Studio.settings.metadata.vialUnlockCols[1] = Number(el.value)));

  $('presetQuickSelect').addEventListener('change', (e) => {
    if (e.target.value) applyPresetByName(e.target.value);
  });
}

function initScrollSimulator() {
  const pad = $('scrollSimPad');
  const knob = $('scrollSimKnob');
  const onMove = (clientX, clientY) => {
    if (!Studio.sim.dragging || !Studio.settings) return;
    const dx = clientX - Studio.sim.lastX;
    const dy = clientY - Studio.sim.lastY;
    Studio.sim.lastX = clientX;
    Studio.sim.lastY = clientY;

    const tb = Studio.settings.trackball;
    const scale = (tb.leftCpi || 800) / 400;
    let lx = Math.round(dx * scale);
    let ly = Math.round(dy * scale);
    knob.style.transform = `translate(${Math.max(-24, Math.min(24, dx * 2))}px, ${Math.max(-24, Math.min(24, dy * 2))}px)`;

    const effMode = getSideEffectiveMode(tb, 'left', Studio.simLayer);
    if (effMode === 'disabled') {
      $('simLastDelta').textContent = 'disabled (0,0)';
      return;
    }
    if (effMode === 'cursor') {
      $('simLastDelta').textContent = `cursor x:${lx} y:${ly}`;
      return;
    }
    if (effMode === 'cad_orbit' || effMode === 'cad_orbit_only' || effMode === 'cad_pan') {
      const p = CAD_PROFILES[Number(Studio.settings.cad?.profile) || 0] || CAD_PROFILES[0];
      if (effMode === 'cad_orbit') {
        if (Math.abs(ly) > Math.abs(lx)) {
          const dir = ly < 0 ? 'ZOOM IN (+v)' : 'ZOOM OUT (-v)';
          $('simLastDelta').textContent = `${dir} · stop resets`;
        } else {
          $('simLastDelta').textContent = `ORBIT [${p.orbit}] x:${lx} · stop resets`;
        }
      } else if (effMode === 'cad_orbit_only') {
        $('simLastDelta').textContent = `ORBIT [${p.orbit}] x:${lx} y:${ly} · stop resets`;
      } else {
        $('simLastDelta').textContent = `PAN [${p.pan}] x:${lx} y:${ly}`;
      }
      return;
    }
    if (tb.scrollAxisLock && lx !== 0 && ly !== 0) {
      if (Math.abs(lx) > Math.abs(ly)) ly = 0;
      else lx = 0;
    }
    const divH = Math.max(1, Number(tb.scrollDivisorH) || 24);
    const divV = Math.max(1, Number(tb.scrollDivisorV) || 24);
    Studio.sim.accumX = tb.scrollHorizontalEnable !== false ? Studio.sim.accumX + lx / divH : 0;
    Studio.sim.accumY += ly / divV;

    const hTicks = Math.trunc(Studio.sim.accumX);
    const vTicks = Math.trunc(Studio.sim.accumY);
    Studio.sim.accumX -= hTicks;
    Studio.sim.accumY -= vTicks;

    const hOut = tb.scrollInvertH ? -hTicks : hTicks;
    const vOut = tb.scrollInvertV !== false ? -vTicks : vTicks;
    if (effMode === 'arrows') {
      const arrows = [];
      if (hTicks > 0) arrows.push(`→×${hTicks}`);
      if (hTicks < 0) arrows.push(`←×${-hTicks}`);
      if (vTicks > 0) arrows.push(`↓×${vTicks}`);
      if (vTicks < 0) arrows.push(`↑×${-vTicks}`);
      if (arrows.length) $('simLastDelta').textContent = `arrows: ${arrows.join(' ')}`;
      return;
    }
    if (hOut !== 0 || vOut !== 0) {
      Studio.sim.totalH += hOut;
      Studio.sim.totalV += vOut;
      $('simHTicks').textContent = String(Studio.sim.totalH);
      $('simVTicks').textContent = String(Studio.sim.totalV);
      $('simLastDelta').textContent = effMode === 'both'
        ? `c(${lx},${ly}) s(v:${vOut},h:${hOut})`
        : `v:${vOut >= 0 ? '+' : ''}${vOut} h:${hOut >= 0 ? '+' : ''}${hOut}`;
    } else if (effMode === 'both') {
      $('simLastDelta').textContent = `c(${lx},${ly}) s(0,0)`;
    }
  };

  pad.addEventListener('pointerdown', (e) => {
    Studio.sim.dragging = true;
    Studio.sim.lastX = e.clientX;
    Studio.sim.lastY = e.clientY;
    pad.setPointerCapture(e.pointerId);
  });
  pad.addEventListener('pointermove', (e) => onMove(e.clientX, e.clientY));
  const end = () => { Studio.sim.dragging = false; knob.style.transform = 'translate(0px, 0px)'; };
  pad.addEventListener('pointerup', end);
  pad.addEventListener('pointercancel', end);
  $('btnSimReset').addEventListener('click', () => {
    Studio.sim.accumX = Studio.sim.accumY = Studio.sim.totalH = Studio.sim.totalV = 0;
    $('simHTicks').textContent = '0';
    $('simVTicks').textContent = '0';
    $('simLastDelta').textContent = 'v:0 h:0';
  });
}

// Feature Modal
function openFeatureModal(feat = null) {
  $('featureModalTitle').textContent = feat ? 'Update Custom Feature' : 'Add Custom Feature';
  $('featEditId').value = feat ? feat.id : '';
  $('featName').value = feat ? feat.name : '';
  $('featCategory').value = feat ? feat.category || 'Custom' : 'Custom';
  $('featDescription').value = feat ? feat.description || '' : '';
  $('featEnabled').checked = feat ? Boolean(feat.enabled) : true;
  $('featConfigDefines').value = feat ? feat.configDefines || '' : '';
  $('featRulesFlags').value = feat ? feat.rulesFlags || '' : '';
  $('featCCode').value = feat ? feat.cCode || '' : '';
  $('featureModal').classList.remove('hidden');
  $('featName').focus();
}
function closeFeatureModal() { $('featureModal').classList.add('hidden'); }

async function saveFeatureFromModal() {
  const id = $('featEditId').value.trim();
  const payload = {
    keyboard: Studio.keyboard,
    keymap: Studio.keymap,
    feature: {
      name: $('featName').value.trim(),
      category: $('featCategory').value,
      description: $('featDescription').value.trim(),
      enabled: $('featEnabled').checked,
      configDefines: $('featConfigDefines').value,
      rulesFlags: $('featRulesFlags').value,
      cCode: $('featCCode').value,
    },
  };
  if (!payload.feature.name) return showToast('Please enter a feature name.', 'error');
  try {
    const res = id
      ? await api(`/api/features/${encodeURIComponent(id)}`, { method: 'PUT', body: JSON.stringify(payload) })
      : await api('/api/features', { method: 'POST', body: JSON.stringify(payload) });
    Studio.settings = res.settings;
    Studio.previews = res.previews;
    renderCustomFeatures();
    renderCodePreview();
    closeFeatureModal();
    showToast(id ? `Updated "${payload.feature.name}".` : `Added "${payload.feature.name}".`, 'success');
  } catch (err) {
    showToast(err.message, 'error');
  }
}

async function saveSettings(successMsg = 'Settings saved and firmware headers updated.') {
  try {
    const res = await api('/api/settings', {
      method: 'PUT',
      body: JSON.stringify({ keyboard: Studio.keyboard, keymap: Studio.keymap, settings: Studio.settings }),
    });
    Studio.previews = res.previews;
    if (Array.isArray(res.boards)) {
      Studio.boards = res.boards;
      renderBoardSelectors();
    }
    setDirty(false);
    renderAll();
    showToast(successMsg, 'success');
    return true;
  } catch (err) {
    showToast(err.message, 'error');
    return false;
  }
}
window.saveSettings = saveSettings;

// Build & Test
function appendTerminalLine(entry) {
  const term = $('buildTerminal');
  const div = document.createElement('div');
  div.className = `term-line term-${entry.stream || 'stdout'}`;
  div.textContent = entry.text;
  term.appendChild(div);
  term.scrollTop = term.scrollHeight;
}

function updateBuildUiStatus(status) {
  Studio.buildRunning = status === 'running';
  const pill = $('buildStatusPill');
  pill.textContent = status.toUpperCase();
  pill.className = `status-pill ${status}`;
  $('buildNavBadge').textContent = status.toUpperCase();
  $('btnBuildIncremental').disabled = Studio.buildRunning;
  $('btnBuildEeHandsBoth') && ($('btnBuildEeHandsBoth').disabled = Studio.buildRunning);
  $('btnQuickBuildEeHands') && ($('btnQuickBuildEeHands').disabled = Studio.buildRunning);
  $('btnBuildClean').disabled = Studio.buildRunning;
  $('btnQuickBuild').disabled = Studio.buildRunning;
}

function renderBuildHistory(history) {
  const el = $('buildHistoryList');
  if (!history || !history.length) {
    el.innerHTML = '<div class="empty-muted">No builds run in this session yet.</div>';
    return;
  }
  el.innerHTML = '';
  for (const h of history) {
    const row = document.createElement('div');
    row.className = 'history-row';
    const sideBadge =
      h.eeHandsSide === 'both'
        ? '<span class="pill pill-emerald">EE_HANDS L+R</span>'
        : h.eeHandsSide === 'left'
          ? '<span class="pill pill-cyan">LEFT</span>'
          : h.eeHandsSide === 'right'
            ? '<span class="pill pill-violet">RIGHT</span>'
            : '';
    row.innerHTML = `
      <div><strong class="mono">#${h.id}</strong> ${escapeHtml(h.keyboard)}:${escapeHtml(h.keymap)} ${sideBadge} ${h.clean ? '<span class="pill pill-amber">CLEAN</span>' : ''}</div>
      <div class="inline-actions"><span class="mono-dim">${h.durationSec}s</span><span class="status-pill ${h.status}">${h.status.toUpperCase()}</span></div>
    `;
    el.appendChild(row);
  }
}

async function triggerBuild(clean = false, eeHandsSide = 'standard') {
  switchTab('build');
  const saved = await saveSettings(`Settings applied for ${Studio.keyboard}. Starting QMK build...`);
  if (!saved) return;
  $('buildTerminal').innerHTML = '';
  updateBuildUiStatus('running');
  try {
    await api('/api/build', {
      method: 'POST',
      body: JSON.stringify({ keyboard: Studio.keyboard, keymap: Studio.keymap, clean, eeHandsSide }),
    });
  } catch (err) {
    updateBuildUiStatus('error');
    appendTerminalLine({ stream: 'error', text: err.message });
    showToast(err.message, 'error');
  }
}

async function runUnitTests() {
  switchTab('build');
  const pill = $('testStatusPill');
  pill.textContent = 'RUNNING';
  pill.className = 'status-pill running';
  try {
    const res = await api('/api/test', {
      method: 'POST',
      body: JSON.stringify({ keyboard: Studio.keyboard, keymap: Studio.keymap }),
    });
    pill.textContent = res.ok ? `PASS (${res.tests.length}/${res.tests.length})` : 'FAILED';
    pill.className = `status-pill ${res.ok ? 'success' : 'error'}`;
    const list = $('testResultsList');
    list.innerHTML = '';
    if (res.tests?.length) {
      for (const t of res.tests) {
        const row = document.createElement('div');
        row.className = 'test-row';
        row.innerHTML = `<span>${escapeHtml(t.name)}</span><span class="${t.status === 'PASS' ? 'test-pass' : 'test-fail'}">${t.status}</span>`;
        list.appendChild(row);
      }
    } else {
      list.innerHTML = `<pre class="code-preview mono">${escapeHtml(res.output || res.error || '')}</pre>`;
    }
    showToast(res.ok ? `All ${res.tests.length} C scroll unit tests passed!` : 'Unit tests failed!', res.ok ? 'success' : 'error');
  } catch (err) {
    pill.textContent = 'ERROR';
    pill.className = 'status-pill error';
    showToast(err.message, 'error');
  }
}

function connectBuildStream() {
  const es = new EventSource('/api/build/stream');
  es.addEventListener('status', (e) => updateBuildUiStatus(JSON.parse(e.data).status));
  es.addEventListener('log', (e) => appendTerminalLine(JSON.parse(e.data)));
  es.addEventListener('done', async (e) => {
    const record = JSON.parse(e.data);
    updateBuildUiStatus(record.status);
    showToast(
      record.status === 'success' ? `Firmware built in ${record.durationSec}s!` : `Build failed (exit ${record.exitCode}).`,
      record.status === 'success' ? 'success' : 'error'
    );
    const statusRes = await api('/api/build/status').catch(() => null);
    if (statusRes) renderBuildHistory(statusRes.history);
    loadArtifacts();
    loadPublishedReleases();
  });
}

function defaultReleaseVersionTag() {
  const d = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  return `v${d.getFullYear()}.${pad(d.getMonth() + 1)}.${pad(d.getDate())}`;
}

function getArtifactPublishStatus(sha256) {
  if (!sha256 || !Studio.releasesData?.manifest?.releases) return null;
  for (const rel of Studio.releasesData.manifest.releases) {
    if ((rel.files || []).some((f) => f.sha256 === sha256)) return 'latest';
    if ((rel.history || []).some((h) => (h.files || []).some((f) => f.sha256 === sha256))) return 'history';
  }
  return null;
}

function syncPublishFormFields(forceMeta = false) {
  const selEl = $('pubSelectedArtifact');
  if (selEl) selEl.textContent = Studio.selectedArtifact || 'None';
  const nameEl = $('pubDisplayName');
  const verEl = $('pubVersion');
  const eeEl = $('pubIncludeEeHands');
  const boardName = Studio.activeBoardInfo?.displayName || Studio.settings?.metadata?.keyboardName || '';
  if (nameEl && (forceMeta || !nameEl.value.trim())) nameEl.value = boardName;
  if (verEl && (forceMeta || !verEl.value.trim())) verEl.value = defaultReleaseVersionTag();
  if (eeEl && forceMeta) eeEl.checked = Studio.settings?.metadata?.handednessMode === 'ee_hands';
  const btnMark = $('btnMarkAsLatest');
  const btnMarkUp = $('btnMarkAndUploadLatest');
  if (btnMark) btnMark.disabled = !Studio.selectedArtifact;
  if (btnMarkUp) btnMarkUp.disabled = !Studio.selectedArtifact;
}

function renderPublishedReleases() {
  const data = Studio.releasesData;
  const list = $('publishedReleasesList');
  const pill = $('publishSyncPill');
  const uploadBtn = $('btnUploadLatestToSite');
  if (!list) return;

  const releases = data?.manifest?.releases || [];
  const pendingFw = (data?.pendingFirmwareFiles || []).length;
  const pendingUi = (data?.pendingUiFiles || []).length;
  const ahead = Number(data?.aheadCommits || 0);
  const includeUi = Boolean($('pubIncludeUi')?.checked);
  const effectivePending = pendingFw + (includeUi ? pendingUi : 0) + ahead;

  if (pill) {
    if (effectivePending > 0) {
      pill.textContent = `PENDING UPLOAD (${pendingFw} FW${includeUi && pendingUi ? ` · ${pendingUi} UI` : ''}${ahead ? ` · ${ahead} COMMIT` : ''})`;
      pill.className = 'pill pill-amber';
    } else {
      pill.textContent = 'SYNCED WITH GITHUB';
      pill.className = 'pill pill-emerald';
    }
  }
  if (uploadBtn) {
    uploadBtn.textContent = effectivePending > 0
      ? `↑ Upload Pending Changes (${pendingFw} FW${includeUi && pendingUi ? `, ${pendingUi} UI` : ''}${ahead ? `, ${ahead} commit` : ''}) to config.ergokeeb.com`
      : '↑ Push Latest Firmware to config.ergokeeb.com';
  }

  list.innerHTML = '';
  if (!releases.length) {
    list.innerHTML = '<div class="empty-muted">No firmware releases published yet. Select a compiled .uf2 and click ★ Mark as Latest.</div>';
    return;
  }

  for (const rel of releases) {
    const card = document.createElement('div');
    card.className = 'published-release-card';
    const files = Array.isArray(rel.files) ? rel.files : [];
    const primary = files[0];
    const totalKb = files.reduce((acc, f) => acc + (f.sizeBytes || 0), 0) / 1024;
    const filesLabel = !files.length ? 'Manual only' : rel.eeHands ? `${files.length} files (EE_HANDS)` : '1 file';
    const historyList = Array.isArray(rel.history) ? rel.history : [];
    const hasManual = Boolean(rel.manual && (rel.manual.htmlUrl || rel.manual.mdUrl));

    card.innerHTML = `
      <div class="published-release-row">
        <div style="min-width:0;">
          <div class="published-release-title">
            <span>${escapeHtml(rel.displayName || rel.keyboard)}</span>
            <span class="pill pill-cyan">${escapeHtml(rel.version || 'latest')}</span>
            ${rel.eeHands ? '<span class="pill pill-violet">L+R</span>' : ''}
            ${hasManual ? '<span class="pill pill-emerald">📘 MANUAL</span>' : ''}
            ${historyList.length ? `<span class="pill pill-amber">${historyList.length} OLD</span>` : ''}
          </div>
          <div class="published-release-meta mono">
            ${escapeHtml(rel.keyboard)}:${escapeHtml(rel.keymap)} · ${filesLabel}${files.length ? ` · ${totalKb.toFixed(1)} KB` : ''}${primary?.sha256Short ? ` · ${primary.sha256Short}` : ''}
          </div>
        </div>
        <div class="artifact-actions">
          ${hasManual ? '<button type="button" class="btn btn-xs btn-secondary btn-remove-manual">Remove Manual</button>' : ''}
          <button type="button" class="btn btn-xs btn-danger btn-remove-release">Remove</button>
        </div>
      </div>
      ${historyList.length ? `
        <details class="pub-history-details">
          <summary><span>Previous Versions (${historyList.length})</span><span>▾</span></summary>
          <div class="pub-history-list"></div>
        </details>
      ` : ''}
    `;

    const removeManualBtn = card.querySelector('.btn-remove-manual');
    removeManualBtn?.addEventListener('click', async () => {
      const ok = await studioConfirm(
        `Remove the published manual for "${rel.displayName}" from config.ergokeeb.com?`,
        { title: 'Remove Published Manual', confirmLabel: 'Remove Manual' }
      );
      if (!ok) return;
      removeManualBtn.disabled = true;
      try {
        const res = await api(`/api/releases/${encodeURIComponent(rel.id)}/manual`, { method: 'DELETE' });
        Studio.releasesData = res;
        renderPublishedReleases();
        showToast(`Removed manual for ${rel.displayName}.`, 'info');
      } catch (err) {
        showToast(err.message, 'error');
        removeManualBtn.disabled = false;
      }
    });

    const removeRelBtn = card.querySelector('.btn-remove-release');
    removeRelBtn.addEventListener('click', async () => {
      const ok = await studioConfirm(
        `Remove "${rel.displayName}" (and its archived history & manual) from config.ergokeeb.com downloads?`,
        { title: 'Remove Published Release', confirmLabel: 'Remove' }
      );
      if (!ok) return;
      removeRelBtn.disabled = true;
      try {
        const res = await api(`/api/releases/${encodeURIComponent(rel.id)}`, { method: 'DELETE' });
        Studio.releasesData = res;
        renderPublishedReleases();
        renderArtifacts();
        showToast(`Removed ${rel.displayName} from published downloads.`, 'info');
      } catch (err) {
        showToast(err.message, 'error');
        removeRelBtn.disabled = false;
      }
    });

    if (historyList.length) {
      const hContainer = card.querySelector('.pub-history-list');
      for (const h of historyList) {
        const hPrimary = (h.files || [])[0];
        const hKb = (h.files || []).reduce((acc, f) => acc + (f.sizeBytes || 0), 0) / 1024;
        const hRow = document.createElement('div');
        hRow.className = 'pub-history-row';
        hRow.innerHTML = `
          <div style="min-width:0;">
            <div class="published-release-title" style="font-size:12px;">
              <span class="pill pill-violet">${escapeHtml(h.version || 'prev')}</span>
              <span class="mono-dim">${h.publishedAt ? escapeHtml(new Date(h.publishedAt).toLocaleDateString()) : '—'}</span>
              <span class="mono-dim">${hKb.toFixed(1)} KB${hPrimary?.sha256Short ? ` · ${hPrimary.sha256Short}` : ''}</span>
            </div>
            ${h.notes ? `<div class="published-release-meta">${escapeHtml(h.notes)}</div>` : ''}
          </div>
          <div class="artifact-actions">
            <button type="button" class="btn btn-xs btn-secondary btn-promote-history">Promote</button>
            <button type="button" class="btn btn-xs btn-danger btn-del-history">Delete</button>
          </div>
        `;
        hRow.querySelector('.btn-promote-history').addEventListener('click', async () => {
          try {
            const res = await api(`/api/releases/${encodeURIComponent(rel.id)}/history/${encodeURIComponent(h.historyId)}/promote`, { method: 'POST' });
            Studio.releasesData = res;
            renderPublishedReleases();
            renderArtifacts();
            showToast(`Rolled back ${rel.displayName} to ${h.version} (previous Latest archived).`, 'success');
          } catch (err) {
            showToast(`Promote failed: ${err.message}`, 'error');
          }
        });
        const delHistBtn = hRow.querySelector('.btn-del-history');
        delHistBtn.addEventListener('click', async () => {
          const ok = await studioConfirm(
            `Delete archived version ${h.version} of ${rel.displayName}?`,
            { title: 'Delete Archived Version', confirmLabel: 'Delete' }
          );
          if (!ok) return;
          delHistBtn.disabled = true;
          try {
            const res = await api(`/api/releases/${encodeURIComponent(rel.id)}/history/${encodeURIComponent(h.historyId)}`, { method: 'DELETE' });
            Studio.releasesData = res;
            renderPublishedReleases();
            renderArtifacts();
            showToast(`Deleted archived ${h.version}.`, 'info');
          } catch (err) {
            showToast(`Delete failed: ${err.message}`, 'error');
            delHistBtn.disabled = false;
          }
        });
        hContainer.appendChild(hRow);
      }
    }

    list.appendChild(card);
  }
}

async function loadPublishedReleases() {
  try {
    const res = await api('/api/releases');
    Studio.releasesData = res;
    syncPublishFormFields(false);
    renderPublishedReleases();
    renderArtifacts();
  } catch (err) {
    if ($('publishSyncPill')) {
      $('publishSyncPill').textContent = 'OFFLINE';
      $('publishSyncPill').className = 'pill pill-rose';
    }
    showToast(`Failed to load published releases: ${err.message}`, 'error');
  }
}
window.loadPublishedReleases = loadPublishedReleases;

function appendPublishLog(lines) {
  const pre = $('publishUploadLog');
  if (!pre) return;
  pre.classList.remove('hidden');
  pre.textContent = (lines || []).map((l) => `[${l.ok ? 'OK' : 'ERR'}] ${l.step}: ${l.text}`).join('\n');
}

async function markSelectedArtifactAsLatest(andUpload = false) {
  if (!Studio.selectedArtifact) return showToast('Select a compiled .uf2 artifact first.', 'error');
  const btnMark = $('btnMarkAsLatest');
  const btnMarkUp = $('btnMarkAndUploadLatest');
  if (btnMark) btnMark.disabled = true;
  if (btnMarkUp) btnMarkUp.disabled = true;
  try {
    const payload = {
      filename: Studio.selectedArtifact,
      keyboard: Studio.keyboard,
      keymap: Studio.keymap,
      displayName: $('pubDisplayName')?.value.trim() || undefined,
      version: $('pubVersion')?.value.trim() || defaultReleaseVersionTag(),
      notes: $('pubReleaseNotes')?.value.trim() || '',
      includeEeHandsPair: Boolean($('pubIncludeEeHands')?.checked),
      archivePrevious: Boolean($('pubArchivePrevious')?.checked),
    };
    const res = await api('/api/releases/mark-latest', { method: 'POST', body: JSON.stringify(payload) });
    Studio.releasesData = res;
    renderPublishedReleases();
    renderArtifacts();
    showToast(`Marked ${res.release.displayName} (${res.release.version}) as LATEST!`, 'success');
    if (andUpload) {
      await uploadLatestFirmwareToConfigurator();
    }
  } catch (err) {
    showToast(`Mark as Latest failed: ${err.message}`, 'error');
  } finally {
    syncPublishFormFields(false);
  }
}

async function uploadLatestFirmwareToConfigurator() {
  const btn = $('btnUploadLatestToSite');
  const prevText = btn ? btn.textContent : '';
  if (btn) { btn.disabled = true; btn.textContent = 'Uploading to GitHub / config.ergokeeb.com…'; }
  try {
    const res = await api('/api/releases/upload', {
      method: 'POST',
      body: JSON.stringify({
        includeConfiguratorUi: Boolean($('pubIncludeUi')?.checked),
      }),
    });
    Studio.releasesData = res;
    renderPublishedReleases();
    renderArtifacts();
    appendPublishLog(res.logs || []);
    showToast(`Uploaded to ${res.remote}/${res.branch}! config.ergokeeb.com will update shortly.`, 'success');
  } catch (err) {
    appendPublishLog([{ ok: false, step: 'upload', text: err.message }]);
    showToast(`Upload failed: ${err.message}`, 'error');
  } finally {
    if (btn) { btn.disabled = false; btn.textContent = prevText; renderPublishedReleases(); }
  }
}

// Artifacts & Flash
async function loadArtifacts() {
  try {
    const res = await api(`/api/artifacts?keyboard=${encodeURIComponent(Studio.keyboard)}`);
    Studio.artifacts = res.artifacts || [];
    const exactName = `${Studio.keyboard.replace(/\//g, '_')}_${Studio.keymap}.uf2`;
    const match = Studio.artifacts.find((a) => a.filename === exactName) || Studio.artifacts.find((a) => a.isTargetMatch) || Studio.artifacts[0];
    Studio.selectedArtifact = match ? match.filename : null;
    renderArtifacts();
  } catch (err) {
    showToast(err.message, 'error');
  }
}

function getEeHandsArtifacts() {
  const safeName = `${String(Studio.keyboard || '').replace(/\//g, '_')}_${Studio.keymap}`;
  const leftName = `${safeName}_left.uf2`;
  const rightName = `${safeName}_right.uf2`;
  const leftArtifact = (Studio.artifacts || []).find((a) => a.filename === leftName) || null;
  const rightArtifact = (Studio.artifacts || []).find((a) => a.filename === rightName) || null;
  return { leftName, rightName, leftArtifact, rightArtifact };
}

function updateEeHandsFlashUi() {
  const banner = $('eeHandsFlashBanner');
  const textEl = $('eeHandsFlashStatusText');
  const btnLeft = $('btnFlashLeft');
  const btnRight = $('btnFlashRight');
  const isEeHands = Studio.settings?.metadata?.handednessMode === 'ee_hands';
  const { leftArtifact, rightArtifact } = getEeHandsArtifacts();

  if (banner) {
    banner.classList.toggle('hidden', !isEeHands);
    banner.style.display = isEeHands ? 'flex' : 'none';
    if (isEeHands && textEl) {
      if (leftArtifact && rightArtifact) {
        banner.classList.remove('warn');
        banner.classList.add('ok');
        textEl.innerHTML = '<strong>EE_HANDS (Either Side USB) ready:</strong> Both <code>_left.uf2</code> and <code>_right.uf2</code> are built. Flash each half once; then USB-C works on either side.';
      } else {
        banner.classList.remove('ok');
        banner.classList.add('warn');
        const missing = [!leftArtifact ? '_left.uf2' : null, !rightArtifact ? '_right.uf2' : null].filter(Boolean).join(' &amp; ');
        textEl.innerHTML = `<strong>EE_HANDS (Either Side USB):</strong> Missing ${missing}. Click <strong>Build L+R UF2s</strong> to generate both halves.`;
      }
    }
  }

  if (btnLeft) {
    btnLeft.textContent = isEeHands && leftArtifact ? 'Flash _left.uf2' : 'Flash to Left';
    btnLeft.disabled = !Studio.selectedDrive || !(isEeHands && leftArtifact ? leftArtifact : Studio.selectedArtifact);
  }
  if (btnRight) {
    btnRight.textContent = isEeHands && rightArtifact ? 'Flash _right.uf2' : 'Flash to Right';
    btnRight.disabled = !Studio.selectedDrive || !(isEeHands && rightArtifact ? rightArtifact : Studio.selectedArtifact);
  }
}

function renderArtifacts() {
  $('selectedArtifactName').textContent = Studio.selectedArtifact || 'None';
  const list = $('artifactsList');
  list.innerHTML = '';
  if (!Studio.artifacts.length) {
    list.innerHTML = '<div class="empty-muted">No .uf2 firmware files found. Build firmware first.</div>';
    updateEeHandsFlashUi();
    return;
  }
  const exactBase = `${String(Studio.keyboard || '').replace(/\//g, '_')}_${Studio.keymap}`;
  const artifactNames = new Set(Studio.artifacts.map((x) => x.filename));
  for (const a of Studio.artifacts) {
    const isExactLeft = a.filename === `${exactBase}_left.uf2`;
    const isExactRight = a.filename === `${exactBase}_right.uf2`;
    const pairBase = a.filename.replace(/_(left|right)\.uf2$/i, '');
    const isPairedSide =
      /_(left|right)\.uf2$/i.test(a.filename) &&
      artifactNames.has(`${pairBase}_left.uf2`) &&
      artifactNames.has(`${pairBase}_right.uf2`);
    const sideTag = isExactLeft || (isPairedSide && /_left\.uf2$/i.test(a.filename))
      ? '<span class="pill pill-cyan" style="margin-left:5px;">LEFT</span>'
      : isExactRight || (isPairedSide && /_right\.uf2$/i.test(a.filename))
        ? '<span class="pill pill-violet" style="margin-left:5px;">RIGHT</span>'
        : '';
    const pubStatus = getArtifactPublishStatus(a.sha256);
    const pubBadge = pubStatus === 'latest'
      ? '<span class="pill pill-amber" style="margin-left:5px;">★ LATEST</span>'
      : pubStatus === 'history'
        ? '<span class="pill pill-violet" style="margin-left:5px;">HISTORY</span>'
        : '';
    const el = document.createElement('div');
    el.className = `artifact-item ${a.filename === Studio.selectedArtifact ? 'selected' : ''}`;
    el.innerHTML = `
      <div style="min-width:0;">
        <div class="artifact-name">${escapeHtml(a.filename)} ${sideTag} ${a.isTargetMatch ? '<span class="pill pill-emerald" style="margin-left:5px;">MATCH</span>' : ''} ${pubBadge}</div>
        <div class="artifact-meta">${(a.sizeBytes / 1024).toFixed(1)} KB · ${new Date(a.modifiedAt).toLocaleString()} · <span class="mono">${a.sha256Short}</span></div>
      </div>
      <div class="artifact-actions">
        <button type="button" class="btn btn-xs btn-primary btn-pick-latest">Mark Latest</button>
        <a class="btn btn-xs btn-secondary" href="/api/artifacts/${encodeURIComponent(a.filename)}/download" onclick="event.stopPropagation()">Download</a>
      </div>
    `;
    el.querySelector('.btn-pick-latest').addEventListener('click', (e) => {
      e.stopPropagation();
      Studio.selectedArtifact = a.filename;
      renderArtifacts();
      syncPublishFormFields(true);
      $('publishLatestCard')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    });
    el.addEventListener('click', () => { Studio.selectedArtifact = a.filename; renderArtifacts(); syncPublishFormFields(false); });
    list.appendChild(el);
  }
  syncPublishFormFields(false);
  updateEeHandsFlashUi();
}

async function scanDrives(manual = false) {
  if (Studio.scanningDrives && !manual) return;
  Studio.scanningDrives = true;
  const btn = $('btnRefreshDrives');
  if (manual && btn) {
    btn.disabled = true;
    btn.textContent = 'Scanning...';
  }
  try {
    const res = await api(`/api/drives?t=${Date.now()}`);
    Studio.drives = res.drives || [];
    Studio.lastDriveScanAt = res.checkedAt || new Date().toISOString();
    $('driveNavBadge').textContent = String(Studio.drives.length);
    if (!Studio.selectedDrive || !Studio.drives.some((d) => d.root === Studio.selectedDrive)) {
      Studio.selectedDrive = Studio.drives[0]?.root || null;
    }
    renderDrives();
    if (manual) {
      if (Studio.drives.length > 0) {
        const listStr = Studio.drives.map((d) => `${d.root} (${d.volumeName || 'RPI-RP2'})`).join(', ');
        showToast(`Detected ${Studio.drives.length} RP2040 drive: ${listStr}`, 'success');
      } else {
        showToast('Scanned drives: no RPI-RP2 bootloader drive detected.', 'info');
      }
    }
  } catch (err) {
    if (manual) showToast(`Drive scan failed: ${err.message}`, 'error');
  } finally {
    Studio.scanningDrives = false;
    if (btn) {
      btn.disabled = false;
      btn.textContent = 'Scan Now';
    }
  }
}

function renderDrives() {
  const list = $('drivesList');
  list.innerHTML = '';
  const tsNote = Studio.lastDriveScanAt
    ? `<div class="mono-dim" style="margin-top:6px; font-size:11px;">Last scanned: ${new Date(Studio.lastDriveScanAt).toLocaleTimeString()}</div>`
    : '';
  if (!Studio.drives.length) {
    list.innerHTML = `<div class="empty-muted">No RP2040 bootloader drive (<code>RPI-RP2</code>) detected right now.<br/>Put a keyboard half into bootloader mode to flash.${tsNote}</div>`;
  } else {
    for (const d of Studio.drives) {
      const card = document.createElement('div');
      card.className = `drive-card ${d.root === Studio.selectedDrive ? 'selected' : ''}`;
      card.innerHTML = `
        <div><div style="font-weight:700;" class="mono">${escapeHtml(d.root)} (${escapeHtml(d.volumeName || 'RPI-RP2')})</div>
        <div class="mono-dim">${escapeHtml((d.infoUf2 || '').split(/\r?\n/)[0] || d.model || 'RP2040 Bootloader')}</div></div>
        <span class="pill pill-emerald">${d.hasInfoUf2 ? 'UF2 READY' : 'UNVERIFIED'}</span>
      `;
      card.addEventListener('click', () => { Studio.selectedDrive = d.root; renderDrives(); });
      list.appendChild(card);
    }
  }
  document.querySelectorAll('.flash-side-btn').forEach((btn) => {
    btn.disabled = !Studio.selectedDrive || !Studio.selectedArtifact;
  });
  updateEeHandsFlashUi();
}

async function flashSelectedSide(side) {
  const isEeHands = Studio.settings?.metadata?.handednessMode === 'ee_hands';
  const { leftArtifact, rightArtifact } = getEeHandsArtifacts();
  const targetFilename =
    isEeHands && side === 'left' && leftArtifact
      ? leftArtifact.filename
      : isEeHands && side === 'right' && rightArtifact
        ? rightArtifact.filename
        : Studio.selectedArtifact;

  if (!Studio.selectedDrive || !targetFilename) return showToast('Select UF2 artifact and RPI-RP2 drive.', 'error');
  try {
    const res = await api('/api/flash', {
      method: 'POST',
      body: JSON.stringify({ filename: targetFilename, driveRoot: Studio.selectedDrive, side }),
    });
    const tracker = side === 'left' ? $('trackerLeft') : $('trackerRight');
    const statusEl = side === 'left' ? $('trackerLeftStatus') : $('trackerRightStatus');
    tracker.classList.add('done');
    statusEl.textContent = `Flashed ${res.flashedFile} at ${new Date(res.flashedAt).toLocaleTimeString()}`;
    showToast(`Flashed ${res.flashedFile} to ${side.toUpperCase()} half!`, 'success');
    setTimeout(scanDrives, 1500);
  } catch (err) {
    showToast(err.message, 'error');
  }
}

function applyStudioTheme(theme) {
  const t = theme === 'light' ? 'light' : 'dark';
  document.documentElement.dataset.theme = t;
  try { localStorage.setItem('ergokeeb_studio_theme', t); } catch {}
  const btn = $('btnThemeToggle');
  if (btn) btn.textContent = t === 'light' ? '🌙 Dark' : '☀️ Light';
}

function initTheme() {
  let saved = 'dark';
  try { saved = localStorage.getItem('ergokeeb_studio_theme') || 'dark'; } catch {}
  applyStudioTheme(saved);
  $('btnThemeToggle')?.addEventListener('click', () => {
    const next = document.documentElement.dataset.theme === 'light' ? 'dark' : 'light';
    applyStudioTheme(next);
  });
}

async function autoAssignAllUniqueIds() {
  const btn = $('btnAutoAssignIds');
  if (btn) btn.disabled = true;
  try {
    const res = await api('/api/boards/assign-unique-ids', { method: 'POST' });
    Studio.boards = res.boards || Studio.boards;
    await selectBoardAndKeymap(Studio.keyboard, Studio.keymap);
    showToast(`Unique IDs verified! Updated ${res.boardsChanged} board PIDs and ${res.keymapsChanged} Vial UIDs.`, 'success');
  } catch (err) {
    showToast(`Auto-assign failed: ${err.message}`, 'error');
  } finally {
    if (btn) btn.disabled = false;
  }
}

async function initApp() {
  initTheme();
  document.querySelectorAll('.nav-item').forEach((btn) => {
    btn.addEventListener('click', () => switchTab(btn.dataset.tab));
  });

  $('boardSelect').addEventListener('change', (e) => selectBoardAndKeymap(e.target.value, null));
  $('keymapSelect').addEventListener('change', (e) => selectBoardAndKeymap(Studio.keyboard, e.target.value));
  $('btnOpenCloneModal').addEventListener('click', openCloneModal);
  $('cloneSourceSelect')?.addEventListener('change', (e) => populateCloneKeymaps(e.target.value));
  $('btnCloseCloneModal').addEventListener('click', closeCloneModal);
  $('btnCancelCloneModal').addEventListener('click', closeCloneModal);
  $('btnConfirmClone').addEventListener('click', confirmCloneKeyboard);

  $('btnOpenRenameModal')?.addEventListener('click', openRenameModal);
  $('btnCloseRenameModal')?.addEventListener('click', closeRenameModal);
  $('btnCancelRenameModal')?.addEventListener('click', closeRenameModal);
  $('btnConfirmRename')?.addEventListener('click', confirmRenameKeyboard);
  $('renameNewSlug')?.addEventListener('input', updateRenamePreview);

  $('btnOpenDeleteModal')?.addEventListener('click', openDeleteModal);
  $('btnCloseDeleteModal')?.addEventListener('click', closeDeleteModal);
  $('btnCancelDeleteModal')?.addEventListener('click', closeDeleteModal);
  $('btnConfirmDelete')?.addEventListener('click', confirmDeleteKeyboard);
  $('deleteConfirmInput')?.addEventListener('input', (e) => {
    $('btnConfirmDelete').disabled = e.target.value.trim() !== _deleteConfirmExpectedSlug;
  });
  $('btnAutoAssignIds')?.addEventListener('click', autoAssignAllUniqueIds);

  $('btnSave').addEventListener('click', () => saveSettings());
  $('btnQuickBackup').addEventListener('click', () => switchTab('backup'));
  $('btnQuickBuild').addEventListener('click', () => triggerBuild(false));
  $('btnBuildIncremental').addEventListener('click', () => triggerBuild(false));
  $('btnBuildEeHandsBoth')?.addEventListener('click', () => triggerBuild(false, 'both'));
  $('btnQuickBuildEeHands')?.addEventListener('click', () => triggerBuild(false, 'both'));
  $('btnBuildClean').addEventListener('click', () => triggerBuild(true));
  $('btnRunTests').addEventListener('click', () => runUnitTests());
  $('btnClearLog').addEventListener('click', () => ($('buildTerminal').innerHTML = ''));

  $('btnAddFeature').addEventListener('click', () => openFeatureModal(null));
  $('btnCloseFeatureModal').addEventListener('click', closeFeatureModal);
  $('btnCancelFeatureModal').addEventListener('click', closeFeatureModal);
  $('btnSaveFeatureModal').addEventListener('click', saveFeatureFromModal);

  $('btnSavePreset').addEventListener('click', async () => {
    const name = $('newPresetName').value.trim();
    if (!name) return showToast('Enter a preset name first.', 'error');
    const desc = $('newPresetDesc').value.trim();
    const presetObj = { name, description: desc || 'Custom ErgoKeeb preset', trackball: { ...Studio.settings.trackball }, autoMouse: { ...Studio.settings.autoMouse } };
    Studio.settings.presets = Studio.settings.presets || [];
    const idx = Studio.settings.presets.findIndex((p) => p.name === name);
    if (idx >= 0) Studio.settings.presets[idx] = presetObj;
    else Studio.settings.presets.push(presetObj);
    Studio.settings.activePreset = name;
    $('newPresetName').value = '';
    $('newPresetDesc').value = '';
    await saveSettings(`Saved preset "${name}".`);
  });

  $('btnRefreshDrives').addEventListener('click', () => scanDrives(true));
  $('btnRefreshArtifacts').addEventListener('click', () => { loadArtifacts(); loadPublishedReleases(); });
  $('btnRefreshReleases')?.addEventListener('click', () => loadPublishedReleases());
  $('btnMarkAsLatest')?.addEventListener('click', () => markSelectedArtifactAsLatest(false));
  $('btnMarkAndUploadLatest')?.addEventListener('click', () => markSelectedArtifactAsLatest(true));
  $('btnUploadLatestToSite')?.addEventListener('click', () => uploadLatestFirmwareToConfigurator());
  $('pubIncludeUi')?.addEventListener('change', () => renderPublishedReleases());
  document.querySelectorAll('.flash-side-btn').forEach((btn) => {
    btn.addEventListener('click', () => flashSelectedSide(btn.dataset.side));
  });

  bindFormControls();
  initCollapsibleCards();
  initScrollSimulator();
  connectBuildStream();

  Studio.driveTimer = setInterval(() => {
    if ($('chkAutoScanDrives').checked && Studio.activeTab === 'flash') scanDrives();
  }, 3000);

  try {
    const info = await api('/api/info');
    Studio.boards = info.boards || [];
    Studio.keyboard = info.defaultKeyboard;
    Studio.keymap = info.defaultKeymap;
    $('toolchainPill').textContent = info.toolchain.qmkMsysAvailable ? 'QMK MSYS OK' : 'NO QMK MSYS';
    $('toolchainPill').className = `pill ${info.toolchain.qmkMsysAvailable ? 'pill-emerald' : 'pill-rose'}`;
    updateBuildUiStatus(info.build.status || 'idle');
    renderBuildHistory(info.build.history || []);

    await selectBoardAndKeymap(Studio.keyboard, Studio.keymap);
    await scanDrives();
  } catch (err) {
    showToast(`Failed to initialize Studio: ${err.message}`, 'error');
  }
}

function initCollapsibleCards() {
  const STORAGE_KEY = 'ergokeeb_studio_collapsed_cards';
  let saved = {};
  try { saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}') || {}; } catch {}

  const saveState = () => {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(saved)); } catch {}
  };

  const syncToggleAllBtn = (tabId, btnId) => {
    const btn = $(btnId);
    if (!btn) return;
    const cards = Array.from(document.querySelectorAll(`#${tabId} .collapsible-card`));
    const anyExpanded = cards.some((c) => !c.classList.contains('collapsed'));
    btn.textContent = anyExpanded ? 'Collapse All Sections' : 'Expand All Sections';
  };

  const setCardCollapsed = (card, collapsed) => {
    card.classList.toggle('collapsed', collapsed);
    const btn = card.querySelector(':scope > .card-header .card-collapse-btn');
    if (btn) btn.setAttribute('aria-expanded', String(!collapsed));
    const key = card.dataset.collapseKey;
    if (key) {
      if (collapsed) saved[key] = true;
      else delete saved[key];
      saveState();
    }
    syncToggleAllBtn('tab-trackball', 'btnTbToggleCollapseAll');
    syncToggleAllBtn('tab-trackpad', 'btnTpToggleCollapseAll');
  };

  document.querySelectorAll('.collapsible-card').forEach((card) => {
    const header = card.querySelector(':scope > .card-header');
    if (!header || header.querySelector('.card-collapse-btn')) return;

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'card-collapse-btn';
    btn.setAttribute('aria-label', 'Toggle section');
    btn.textContent = '▾';

    let rightWrap = header.querySelector(':scope > .header-right');
    if (!rightWrap) {
      rightWrap = document.createElement('div');
      rightWrap.className = 'header-right';
      if (header.children.length >= 2) {
        rightWrap.appendChild(header.lastElementChild);
      }
      header.appendChild(rightWrap);
    }
    rightWrap.appendChild(btn);

    const initialCollapsed = Boolean(card.dataset.collapseKey && saved[card.dataset.collapseKey]);
    card.classList.toggle('collapsed', initialCollapsed);
    btn.setAttribute('aria-expanded', String(!initialCollapsed));

    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      setCardCollapsed(card, !card.classList.contains('collapsed'));
    });
    header.addEventListener('click', (e) => {
      if (e.target.closest('button, input, select, label, a, textarea')) return;
      setCardCollapsed(card, !card.classList.contains('collapsed'));
    });
  });

  const wireToggleAll = (tabId, btnId) => {
    const btn = $(btnId);
    if (!btn) return;
    btn.addEventListener('click', () => {
      const cards = Array.from(document.querySelectorAll(`#${tabId} .collapsible-card`));
      const anyExpanded = cards.some((c) => !c.classList.contains('collapsed'));
      cards.forEach((c) => setCardCollapsed(c, anyExpanded));
    });
    syncToggleAllBtn(tabId, btnId);
  };

  wireToggleAll('tab-trackball', 'btnTbToggleCollapseAll');
  wireToggleAll('tab-trackpad', 'btnTpToggleCollapseAll');
}

window.addEventListener('DOMContentLoaded', initApp);
