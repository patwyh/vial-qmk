// ErgoKeeb Firmware Studio v2 - Enhanced UI Modules:
// 1) RP2040 MCU Pinout Manager
// 2) Display Content Manager (OLED & TFT LVGL)
// 3) Visual Keyboard Layout & Keymap Editor
// 4) Firmware Typing Test + Switch QC + Physical Trackball Tester

(function () {
  // =========================================================================
  // 1. MCU PINOUT MANAGER
  // =========================================================================
  const pinState = {
    data: null,
    activeSide: 'left',
  };

  function pinSelectHtml(currentVal, extraClass = '', dataAttrs = '') {
    const pins = pinState.data?.allPins || Array.from({ length: 30 }, (_, i) => `GP${i}`);
    let opts = `<option value="">-- Unassigned --</option>`;
    for (const p of pins) {
      opts += `<option value="${p}" ${currentVal === p ? 'selected' : ''}>${p}</option>`;
    }
    return `<select class="${extraClass}" ${dataAttrs}>${opts}</select>`;
  }

  function pinCategoryClass(cat) {
    if (!cat) return '';
    if (cat === 'Matrix') return 'cat-matrix';
    if (cat.includes('SPI')) return 'cat-spi';
    if (cat.includes('I2C')) return 'cat-i2c';
    if (cat.includes('Split')) return 'cat-split';
    if (cat.includes('Light')) return 'cat-light';
    return '';
  }

  function renderPinsUI() {
    const d = pinState.data;
    if (!d) return;

    // Conflict summary
    const errs = (d.conflicts || []).filter((c) => c.severity === 'error');
    const warns = (d.conflicts || []).filter((c) => c.severity === 'warning');
    const badge = $('pinConflictBadge');
    const box = $('pinConflictBox');

    if (errs.length > 0) {
      badge.textContent = `${errs.length} ERR`;
      box.className = 'conflict-banner err';
      box.innerHTML = `<strong>Pin Conflicts Detected:</strong> ` +
        errs.map((c) => `<code>${c.pin}</code> (${c.side}: ${c.roles.join(' + ')})`).join(' · ');
    } else if (warns.length > 0) {
      badge.textContent = `${warns.length} SHARED`;
      box.className = 'conflict-banner warn';
      box.innerHTML = `<strong>Shared Bus Pins Noted:</strong> ` +
        warns.map((c) => `<code>${c.pin}</code> (${c.side}: ${c.roles.join(' / ')})`).join(' · ');
    } else {
      badge.textContent = 'OK';
      box.className = 'conflict-banner ok';
      box.textContent = `All RP2040 GPIO assignments for ${d.keyboard} look clean with zero conflicts.`;
    }

    // Visual 30-GPIO Pin Map
    const grid = $('rp2040PinGrid');
    grid.innerHTML = '';
    const usageMap = pinState.activeSide === 'left' ? d.leftUsage : d.rightUsage;
    const sideConflicts = new Map(
      (d.conflicts || []).filter((c) => c.side === pinState.activeSide).map((c) => [c.pin, c.severity])
    );

    for (const pin of d.allPins) {
      const uses = usageMap[pin] || [];
      const sev = sideConflicts.get(pin);
      const chip = document.createElement('div');
      const catCls = uses[0] ? pinCategoryClass(uses[0].category) : 'free';
      const confCls = sev === 'error' ? 'conflict-err' : sev === 'warning' ? 'conflict-warn' : '';
      chip.className = `pin-chip ${catCls} ${confCls}`;
      chip.innerHTML = `
        <div class="pin-chip-id">${pin}</div>
        <div class="pin-chip-role">${uses.length ? escapeHtml(uses.map((u) => u.role).join(' + ')) : 'Available'}</div>
      `;
      grid.appendChild(chip);
    }

    // Peripheral Pins Form
    const pForm = $('peripheralPinsForm');
    pForm.innerHTML = '';
    for (const def of d.peripheralDefs) {
      const wrap = document.createElement('div');
      wrap.className = 'form-group';
      wrap.style.marginBottom = '4px';
      wrap.innerHTML = `
        <label>${escapeHtml(def.label)} <span class="mono-dim">(${escapeHtml(def.group)})</span></label>
        ${pinSelectHtml(d.peripherals[def.key] || '', 'periph-pin-select', `data-pkey="${def.key}"`)}
      `;
      wrap.querySelector('select').addEventListener('change', (e) => {
        d.peripherals[def.key] = e.target.value;
      });
      pForm.appendChild(wrap);
    }

    // Switch Matrix Pins Editor
    const mEl = $('matrixPinsEditor');
    const m = d.matrix;
    $('matrixTypePill').textContent = m.type === 'direct' ? 'DIRECT PINS' : 'ROW × COL';
    $('matrixTypeDesc').textContent =
      m.type === 'direct'
        ? `Direct-pin switch matrix (${pinState.activeSide.toUpperCase()} half). Each switch connects directly to a GPIO pin.`
        : `Diode matrix (${m.diodeDirection}, ${pinState.activeSide.toUpperCase()} half).`;

    if (m.type === 'direct') {
      const gridData = pinState.activeSide === 'left' ? m.leftDirect : m.rightDirect;
      const maxCols = Math.max(...gridData.map((r) => r.length));
      let html = `<table class="matrix-table"><thead><tr><th>Row</th>`;
      for (let c = 0; c < maxCols; c++) html += `<th>C${c}</th>`;
      html += `</tr></thead><tbody>`;
      gridData.forEach((row, rIdx) => {
        html += `<tr><th>R${rIdx}</th>`;
        row.forEach((pin, cIdx) => {
          html += `<td>${pinSelectHtml(pin, 'direct-pin-sel', `data-r="${rIdx}" data-c="${cIdx}"`)}</td>`;
        });
        html += `</tr>`;
      });
      html += `</tbody></table>`;
      mEl.innerHTML = html;
      mEl.querySelectorAll('.direct-pin-sel').forEach((sel) => {
        sel.addEventListener('change', (e) => {
          const r = Number(e.target.dataset.r);
          const c = Number(e.target.dataset.c);
          gridData[r][c] = e.target.value;
        });
      });
    } else {
      const rows = pinState.activeSide === 'left' ? m.leftRows : m.rightRows;
      const cols = pinState.activeSide === 'left' ? m.leftCols : m.rightCols;
      let html = `
        <div class="form-group">
          <label>Diode Direction</label>
          <select id="pinDiodeDir">
            <option value="COL2ROW" ${m.diodeDirection === 'COL2ROW' ? 'selected' : ''}>COL2ROW</option>
            <option value="ROW2COL" ${m.diodeDirection === 'ROW2COL' ? 'selected' : ''}>ROW2COL</option>
          </select>
        </div>
        <div class="form-group"><label>Row Pins (${pinState.activeSide.toUpperCase()})</label>
          <div class="pins-form-grid">
            ${rows.map((p, i) => `<div><span class="mono-dim">Row ${i}</span>${pinSelectHtml(p, 'rc-row-sel', `data-i="${i}"`)}</div>`).join('')}
          </div>
        </div>
        <div class="form-group"><label>Column Pins (${pinState.activeSide.toUpperCase()})</label>
          <div class="pins-form-grid">
            ${cols.map((p, i) => `<div><span class="mono-dim">Col ${i}</span>${pinSelectHtml(p, 'rc-col-sel', `data-i="${i}"`)}</div>`).join('')}
          </div>
        </div>
      `;
      mEl.innerHTML = html;
      $('pinDiodeDir')?.addEventListener('change', (e) => (m.diodeDirection = e.target.value));
      mEl.querySelectorAll('.rc-row-sel').forEach((sel) => {
        sel.addEventListener('change', (e) => (rows[Number(e.target.dataset.i)] = e.target.value));
      });
      mEl.querySelectorAll('.rc-col-sel').forEach((sel) => {
        sel.addEventListener('change', (e) => (cols[Number(e.target.dataset.i)] = e.target.value));
      });
    }
  }

  async function loadPins(silent = false) {
    try {
      pinState.data = await api(
        `/api/pins?keyboard=${encodeURIComponent(Studio.keyboard)}&keymap=${encodeURIComponent(Studio.keymap)}`
      );
      renderPinsUI();
    } catch (err) {
      if (!silent) showToast(`Pins load error: ${err.message}`, 'error');
    }
  }

  async function savePins() {
    if (!pinState.data) return;
    try {
      pinState.data = await api('/api/pins', {
        method: 'PUT',
        body: JSON.stringify({
          keyboard: Studio.keyboard,
          keymap: Studio.keymap,
          peripherals: pinState.data.peripherals,
          matrix: pinState.data.matrix,
        }),
      });
      renderPinsUI();
      showToast('MCU pin assignments saved to config.h & keyboard.json!', 'success');
    } catch (err) {
      showToast(err.message, 'error');
    }
  }

  // =========================================================================
  // 2. DISPLAY CONTENT MANAGER
  // =========================================================================
  const dispState = {
    data: null,
    pendingFiles: [],
    pendingPreviewUrl: null,
    previewLayer: 0,
    slidePreviewIdx: 0,
    slideTimer: null,
  };

  function clearSlidePreviewTimer() {
    if (dispState.slideTimer) {
      clearInterval(dispState.slideTimer);
      dispState.slideTimer = null;
    }
  }

  function resolvePreviewMediaItem(media) {
    if (!media || !media.enabled || !Array.isArray(media.items) || !media.items.length) return null;
    if (media.playMode === 'slideshow') {
      const idx = dispState.slidePreviewIdx % media.items.length;
      return media.items[idx] || null;
    }
    if (media.playMode === 'per_layer') {
      const mappedId = media.layerMap?.[String(dispState.previewLayer)];
      if (mappedId) {
        const hit = media.items.find((it) => it.id === mappedId);
        if (hit) return hit;
      }
      if (media.fallbackItemId) {
        return media.items.find((it) => it.id === media.fallbackItemId) || null;
      }
      return null; // fall back to normal HUD
    }
    return media.items.find((it) => it.id === media.activeItemId) || media.items[0] || null;
  }

  function syncSlideshowTimer() {
    clearSlidePreviewTimer();
    const d = dispState.data?.display;
    const media = d?.media;
    if (!d?.enabled || d.type === 'none' || !media?.enabled || media.playMode !== 'slideshow' || (media.items || []).length <= 1) {
      return;
    }
    if (dispState.pendingPreviewUrl) return;
    const interval = Math.max(800, Math.min(60000, Number(media.slideIntervalMs) || 5000));
    dispState.slideTimer = setInterval(() => {
      if (Studio.activeTab !== 'display') return;
      dispState.slidePreviewIdx = (dispState.slidePreviewIdx + 1) % media.items.length;
      renderDisplayPreview();
    }, interval);
  }

  function renderDisplayPreview() {
    const d = dispState.data?.display;
    if (!d) return;

    const mEl = $('oledPreviewMaster');
    const sEl = $('oledPreviewSlave');
    const layers = Array.isArray(d.layerNames) && d.layerNames.length ? d.layerNames : ['BASE'];
    const w = d.widgets || {};
    const media = d.media || { items: [] };
    const previewItem = resolvePreviewMediaItem(media);
    const activeMediaUrl = dispState.pendingPreviewUrl || previewItem?.previewDataUrl || null;
    const activeMediaSide = dispState.pendingPreviewUrl
      ? ($('dispMediaSide')?.value || (d.type === 'tft_lvgl' ? 'master' : 'slave'))
      : (media.side || (d.type === 'tft_lvgl' ? 'master' : 'slave'));
    const showOnMaster = Boolean(activeMediaUrl && (activeMediaSide === 'master' || activeMediaSide === 'both'));
    const showOnSlave = Boolean(activeMediaUrl && (activeMediaSide === 'slave' || activeMediaSide === 'both'));

    // Update preview controls strip (per-layer pills / slideshow indicator)
    const ctrlBar = $('dispPreviewControls');
    const layerWrap = $('dispPreviewLayerWrap');
    const slideWrap = $('dispPreviewSlideWrap');
    const showLayerCtrl = Boolean(d.enabled && d.type !== 'none' && media.enabled && media.playMode === 'per_layer' && media.items.length);
    const showSlideCtrl = Boolean(d.enabled && d.type !== 'none' && media.enabled && media.playMode === 'slideshow' && media.items.length);
    ctrlBar?.classList.toggle('hidden', !showLayerCtrl && !showSlideCtrl);
    layerWrap?.classList.toggle('hidden', !showLayerCtrl);
    slideWrap?.classList.toggle('hidden', !showSlideCtrl);
    if (showLayerCtrl && $('dispPreviewLayerPills')) {
      const pEl = $('dispPreviewLayerPills');
      pEl.innerHTML = '';
      const count = Math.max(6, Math.min(8, layers.length));
      for (let i = 0; i < count; i++) {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = `sim-layer-pill ${dispState.previewLayer === i ? 'active' : ''}`;
        b.textContent = `L${i}`;
        b.title = `Preview Layer ${i} (${layers[i] || ''})`;
        b.addEventListener('click', () => {
          dispState.previewLayer = i;
          renderDisplayPreview();
        });
        pEl.appendChild(b);
      }
    }
    if (showSlideCtrl && $('dispPreviewSlideInfo')) {
      const idx = (dispState.slidePreviewIdx % media.items.length) + 1;
      $('dispPreviewSlideInfo').textContent = `Slide ${idx} / ${media.items.length} · ${((media.slideIntervalMs || 5000) / 1000).toFixed(1)}s`;
    }

    if (!d.enabled || d.type === 'none') {
      mEl.className = 'oled-screen';
      sEl.className = 'oled-screen';
      mEl.textContent = '[ Display Disabled ]';
      sEl.textContent = '[ Display Disabled ]';
      return;
    }

    const previewLyr = showLayerCtrl ? dispState.previewLayer : 0;
    const previewLyrName = layers[previewLyr] || `L${previewLyr}`;

    if (d.type === 'tft_lvgl') {
      if (showOnMaster) {
        mEl.className = 'oled-screen tft-mode has-media';
        mEl.innerHTML = `<img class="tft-media-img" src="${escapeHtml(activeMediaUrl)}" alt="TFT Master Media Preview" />`;
      } else {
        mEl.className = 'oled-screen tft-mode';
        mEl.innerHTML = `
          <div style="text-align:center;font-weight:700;color:#67e8f9;">${escapeHtml(d.brandTitle || 'ERGOKEEB')}</div>
          <div class="tft-layer-pill">${previewLyr} ${escapeHtml(previewLyrName)}</div>
          <div class="tft-wpm-ring"><strong>78</strong><span style="color:#64748b">WPM</span></div>
          <div style="text-align:center;font-size:11px;color:#94a3b8">${d.tft?.width || 172}×${d.tft?.height || 320} ST7789</div>
          <div class="tft-mods-row">
            <div class="tft-mod-pill on">SFT</div><div class="tft-mod-pill">CTL</div>
            <div class="tft-mod-pill">ALT</div><div class="tft-mod-pill">GUI</div>
          </div>
        `;
      }
      if (showOnSlave) {
        sEl.className = 'oled-screen tft-mode has-media';
        sEl.innerHTML = `<img class="tft-media-img" src="${escapeHtml(activeMediaUrl)}" alt="TFT Slave Media Preview" />`;
      } else {
        sEl.className = 'oled-screen tft-mode';
        sEl.innerHTML = `
          <div style="text-align:center;font-weight:700;color:#10b981;margin-top:20px;">${escapeHtml(d.brandTitle || 'ERGOKEEB')}</div>
          <div style="text-align:center;font-size:12px;color:#cbd5e1;">${escapeHtml(d.customSubtitle || '')}</div>
          <div style="text-align:center;font-size:11px;color:#64748b;">${escapeHtml(d.slaveCustomText || 'LVGL Display')}</div>
          <div style="text-align:center;font-size:10px;color:#38bdf8;margin-bottom:10px;">BL LVL: ${d.tft?.backlightLevel ?? 3}</div>
        `;
      }
      return;
    }

    // OLED 128x32 preview
    const cpi = Studio.settings?.trackball?.rightCpi || 1000;
    const leftScroll = Studio.settings?.trackball?.leftScrollDefault !== false;
    const mLines = [];
    if (w.showBrand !== false) mLines.push((d.brandTitle || 'ERGOKEEB').slice(0, 16));
    if (w.showLayer !== false) mLines.push(`LYR: ${previewLyrName.slice(0, 12)}`);
    if (w.showTrackballMode !== false || w.showCpi !== false) {
      const sideStr = leftScroll ? 'L:SCRL ' : 'L:CURS ';
      mLines.push(w.showCpi !== false ? `${sideStr}C:${cpi}` : sideStr);
    }
    if (w.showMods !== false) mLines.push('SFT --- ALT ---');
    else if (w.showAutoMouse !== false) mLines.push('AM: ON');

    if (showOnMaster) {
      mEl.className = 'oled-screen has-media';
      mEl.innerHTML = `<img class="oled-media-img" src="${escapeHtml(activeMediaUrl)}" alt="OLED Master Media Preview" />`;
    } else {
      mEl.className = 'oled-screen';
      mEl.textContent = mLines.join('\n') || '(blank)';
    }

    if (showOnSlave) {
      sEl.className = 'oled-screen has-media';
      sEl.innerHTML = `<img class="oled-media-img" src="${escapeHtml(activeMediaUrl)}" alt="OLED Slave Media Preview" />`;
    } else {
      sEl.className = 'oled-screen';
      sEl.textContent = [
        (d.brandTitle || 'ERGOKEEB').slice(0, 16),
        (d.customSubtitle || 'EKCorne TB').slice(0, 20),
        (d.slaveCustomText || 'Dual Trackball').slice(0, 20),
        `AM: ${Studio.settings?.autoMouse?.enabled !== false ? 'ON' : 'OFF'}`,
      ].join('\n');
    }
  }

  function renderDisplayForm() {
    const res = dispState.data;
    if (!res) return;
    const d = res.display;
    const w = d.widgets || {};

    $('displayModePill').textContent =
      d.type === 'tft_lvgl' ? `TFT ST7789 (${d.tft?.width || 172}×${d.tft?.height || 320})` : d.type === 'oled' ? 'OLED 128×32' : 'NO DISPLAY';
    $('displayDetectDesc').textContent =
      d.type === 'tft_lvgl'
        ? `Detected Quantum Painter / LVGL TFT display (${res.displayCPath || 'display.c'}).`
        : d.type === 'oled'
        ? 'Detected SSD1306 I2C OLED display. Studio generates ergokeeb_display_generated.h cleanly.'
        : 'No display enabled on this keyboard yet. Toggle OLED in Features to enable.';

    $('dispEnabled').checked = Boolean(d.enabled);
    $('dispManagedOled').checked = Boolean(d.managedOled);
    $('dispManagedOledRow').classList.toggle('hidden', d.type !== 'oled');
    $('dispBrandTitle').value = d.brandTitle || 'ERGOKEEB';
    $('dispSubtitle').value = d.customSubtitle || '';
    $('dispSlaveText').value = d.slaveCustomText || '';
    $('dispLayerNames').value = (d.layerNames || ['BASE', 'NAV', 'NUM', 'SYM', 'MOUSE', 'EXTRA']).join(', ');
    $('dispMasterRot').value = String(d.masterRotation ?? 0);
    $('dispSlaveRot').value = String(d.slaveRotation ?? 180);
    $('dispTimeoutMs').value = d.timeoutMs ?? 30000;
    $('dispBrightness').value = d.brightness ?? 255;
    $('valDispBrightness').textContent = d.brightness ?? 255;

    $('dispWBrand').checked = w.showBrand !== false;
    $('dispWLayer').checked = w.showLayer !== false;
    $('dispWTbMode').checked = w.showTrackballMode !== false;
    $('dispWCpi').checked = w.showCpi !== false;
    $('dispWMods').checked = w.showMods !== false;
    $('dispWAutoMouse').checked = w.showAutoMouse !== false;
    $('dispWWpm').checked = Boolean(w.showWpm);

    const isTft = d.type === 'tft_lvgl';
    $('tftConfigCard').classList.toggle('hidden', !isTft);
    if (isTft && d.tft) {
      $('tftWidth').value = d.tft.width ?? 172;
      $('tftHeight').value = d.tft.height ?? 320;
      $('tftOffsetX').value = d.tft.offsetX ?? 34;
      $('tftOffsetY').value = d.tft.offsetY ?? 0;
      $('tftBacklight').value = d.tft.backlightLevel ?? 3;
      $('tftDisplayC').value = res.displayCSource || '';
    }

    // Show Display Media library ONLY when display is enabled
    const mediaVisible = Boolean(d.enabled && d.type !== 'none');
    $('dispMediaCard')?.classList.toggle('hidden', !mediaVisible);
    $('dispMediaTftOpts')?.classList.toggle('hidden', !isTft);
    $('dispMediaOledOpts')?.classList.toggle('hidden', isTft);

    const media = d.media || { items: [], layerMap: {}, playMode: 'single', side: isTft ? 'master' : 'slave', slideIntervalMs: 5000 };
    const items = Array.isArray(media.items) ? media.items : [];
    const playMode = media.playMode || 'single';

    if ($('dispMediaPlayMode')) $('dispMediaPlayMode').value = playMode;
    if ($('dispMediaSide')) $('dispMediaSide').value = media.side || (isTft ? 'master' : 'slave');
    if ($('dispMediaSlideMs')) $('dispMediaSlideMs').value = media.slideIntervalMs ?? 5000;
    $('dispMediaSlideMsGroup')?.classList.toggle('hidden', playMode !== 'slideshow');
    $('dispMediaFallbackGroup')?.classList.toggle('hidden', playMode !== 'per_layer');
    $('dispMediaLayerMapSection')?.classList.toggle('hidden', playMode !== 'per_layer');

    // Populate Fallback dropdown
    const fbSel = $('dispMediaFallbackId');
    if (fbSel) {
      fbSel.innerHTML = '<option value="">Normal Text / HUD</option>';
      items.forEach((it, idx) => {
        const opt = document.createElement('option');
        opt.value = it.id;
        opt.textContent = `#${idx + 1} ${it.originalName}`;
        if (it.id === media.fallbackItemId) opt.selected = true;
        fbSel.appendChild(opt);
      });
    }

    const totalKb = items.reduce((acc, it) => acc + (Number(it.bytes) || 0), 0) / 1024;
    const badge = $('dispMediaBadge');
    const metaEl = $('dispMediaMeta');
    const totalEl = $('dispMediaTotalKb');
    const rmBtn = $('btnRemoveDisplayMedia');
    if (totalEl) totalEl.textContent = `${totalKb.toFixed(1)} KB total (${items.length} item${items.length === 1 ? '' : 's'})`;
    if (items.length > 0) {
      if (badge) {
        const modeTag = playMode === 'slideshow' ? 'SLIDESHOW' : playMode === 'per_layer' ? 'PER-LAYER' : 'SINGLE';
        badge.textContent = `${modeTag} · ${items.length} ITEM${items.length === 1 ? '' : 'S'}`;
        badge.className = 'pill pill-emerald';
      }
      if (metaEl) metaEl.textContent = `${totalKb.toFixed(1)} KB flash · ${isTft ? 'ergokeeb_tft_media.h' : 'ergokeeb_oled_media.h'}`;
      rmBtn?.classList.remove('hidden');
    } else {
      if (badge) {
        badge.textContent = '0 ITEMS';
        badge.className = 'pill pill-violet';
      }
      if (metaEl) metaEl.textContent = 'No custom media installed.';
      rmBtn?.classList.add('hidden');
    }
    if ($('btnUploadDisplayMedia')) {
      $('btnUploadDisplayMedia').disabled = !dispState.pendingFiles.length;
    }

    // Render Media Library Grid
    const libEl = $('dispMediaLibrary');
    if (libEl) {
      libEl.innerHTML = '';
      if (!items.length) {
        libEl.innerHTML = '<div class="empty-muted" style="grid-column:1 / -1;">No images/GIFs uploaded yet. Drop one or more files above and click Upload &amp; Add to Library.</div>';
      } else {
        items.forEach((it, idx) => {
          const isAct = playMode === 'single' && it.id === media.activeItemId;
          const card = document.createElement('div');
          card.className = `media-lib-item ${isAct ? 'active' : ''}`;
          const kb = ((it.bytes || 0) / 1024).toFixed(1);
          card.innerHTML = `
            <div class="media-lib-thumb">
              ${it.previewDataUrl ? `<img src="${escapeHtml(it.previewDataUrl)}" alt="${escapeHtml(it.originalName)}" />` : '<span class="half-meta">No preview</span>'}
            </div>
            <div class="media-lib-name" title="${escapeHtml(it.originalName)}">#${idx + 1} ${escapeHtml(it.originalName)}</div>
            <div class="media-lib-meta">${it.isAnimated ? `GIF ${it.frames}F` : 'IMG'} · ${it.width}×${it.height} · ${kb} KB</div>
            <div class="media-lib-actions">
              <button type="button" class="btn btn-xs ${isAct ? 'btn-emerald' : 'btn-secondary'} ml-use">${isAct ? 'Active' : 'Use'}</button>
              <button type="button" class="btn btn-xs btn-ghost ml-up" ${idx === 0 ? 'disabled' : ''} title="Move earlier">↑</button>
              <button type="button" class="btn btn-xs btn-ghost ml-down" ${idx === items.length - 1 ? 'disabled' : ''} title="Move later">↓</button>
              <button type="button" class="btn btn-xs btn-danger ml-del" title="Delete item">×</button>
            </div>
          `;
          card.querySelector('.ml-use').addEventListener('click', () => saveMediaConfigPatch({ activeItemId: it.id, playMode: 'single' }));
          card.querySelector('.ml-up').addEventListener('click', () => {
            const ids = items.map((x) => x.id);
            [ids[idx - 1], ids[idx]] = [ids[idx], ids[idx - 1]];
            saveMediaConfigPatch({ itemOrder: ids });
          });
          card.querySelector('.ml-down').addEventListener('click', () => {
            const ids = items.map((x) => x.id);
            [ids[idx + 1], ids[idx]] = [ids[idx], ids[idx + 1]];
            saveMediaConfigPatch({ itemOrder: ids });
          });
          card.querySelector('.ml-del').addEventListener('click', async () => {
            const ok = await window.studioConfirm(`Remove "${it.originalName}" from the Display Media Library?`, {
              title: 'Delete Media Item',
              confirmLabel: 'Delete',
              danger: true,
            });
            if (!ok) return;
            try {
              dispState.data = await api(
                `/api/display/media?keyboard=${encodeURIComponent(Studio.keyboard)}&keymap=${encodeURIComponent(Studio.keymap)}&id=${encodeURIComponent(it.id)}`,
                { method: 'DELETE' }
              );
              if (Studio.settings) Studio.settings.display = dispState.data.display;
              renderDisplayForm();
              showToast(`Removed "${it.originalName}".`, 'info');
            } catch (err) {
              showToast(err.message, 'error');
            }
          });
          libEl.appendChild(card);
        });
      }
    }

    // Render Per-Layer Assignment Grid
    const lmEl = $('dispMediaLayerMapGrid');
    if (lmEl) {
      lmEl.innerHTML = '';
      const layerNames = Array.isArray(d.layerNames) && d.layerNames.length ? d.layerNames : ['BASE', 'NAV', 'NUM', 'SYM', 'MOUSE', 'EXTRA'];
      const count = Math.max(6, Math.min(8, layerNames.length));
      for (let l = 0; l < count; l++) {
        const row = document.createElement('div');
        row.className = 'media-layer-row';
        const curVal = media.layerMap?.[String(l)] || '';
        const optionsHtml = [
          `<option value="">${media.fallbackItemId ? '(Use Fallback Image)' : 'Normal Text / HUD'}</option>`,
          ...items.map((it, idx) => `<option value="${escapeHtml(it.id)}" ${curVal === it.id ? 'selected' : ''}>#${idx + 1} ${escapeHtml(it.originalName)}</option>`),
        ].join('');
        row.innerHTML = `<label>L${l} ${escapeHtml(layerNames[l] || '')}</label><select data-layer="${l}">${optionsHtml}</select>`;
        row.querySelector('select').addEventListener('change', (e) => {
          const nextMap = { ...(dispState.data.display.media.layerMap || {}) };
          if (e.target.value) nextMap[String(l)] = e.target.value;
          else delete nextMap[String(l)];
          dispState.data.display.media.layerMap = nextMap;
          dispState.previewLayer = l;
          renderDisplayPreview();
        });
        lmEl.appendChild(row);
      }
    }

    renderDisplayPreview();
    syncSlideshowTimer();
  }

  async function saveMediaConfigPatch(patch = {}) {
    if (!dispState.data) return;
    const media = dispState.data.display.media || {};
    try {
      dispState.data = await api('/api/display/media/config', {
        method: 'PUT',
        body: JSON.stringify({
          keyboard: Studio.keyboard,
          keymap: Studio.keymap,
          playMode: patch.playMode ?? $('dispMediaPlayMode')?.value ?? media.playMode ?? 'single',
          side: patch.side ?? $('dispMediaSide')?.value ?? media.side ?? 'slave',
          slideIntervalMs: Number(patch.slideIntervalMs ?? $('dispMediaSlideMs')?.value ?? media.slideIntervalMs ?? 5000),
          activeItemId: patch.activeItemId ?? media.activeItemId ?? '',
          fallbackItemId: patch.fallbackItemId ?? $('dispMediaFallbackId')?.value ?? media.fallbackItemId ?? '',
          layerMap: patch.layerMap ?? media.layerMap ?? {},
          ...(patch.itemOrder ? { itemOrder: patch.itemOrder } : {}),
        }),
      });
      if (Studio.settings) Studio.settings.display = dispState.data.display;
      renderDisplayForm();
      showToast('Display media mode & layer mapping applied!', 'success');
    } catch (err) {
      showToast(`Failed saving media config: ${err.message}`, 'error');
    }
  }

  function bindDisplayControls() {
    const sync = () => {
      if (!dispState.data) return;
      const d = dispState.data.display;
      d.enabled = $('dispEnabled').checked;
      d.managedOled = $('dispManagedOled').checked;
      d.brandTitle = $('dispBrandTitle').value;
      d.customSubtitle = $('dispSubtitle').value;
      d.slaveCustomText = $('dispSlaveText').value;
      d.layerNames = $('dispLayerNames').value.split(',').map((x) => x.trim()).filter(Boolean);
      d.masterRotation = Number($('dispMasterRot').value);
      d.slaveRotation = Number($('dispSlaveRot').value);
      d.timeoutMs = Number($('dispTimeoutMs').value);
      d.brightness = Number($('dispBrightness').value);
      $('valDispBrightness').textContent = d.brightness;
      d.widgets = {
        ...d.widgets,
        showBrand: $('dispWBrand').checked,
        showLayer: $('dispWLayer').checked,
        showTrackballMode: $('dispWTbMode').checked,
        showCpi: $('dispWCpi').checked,
        showMods: $('dispWMods').checked,
        showAutoMouse: $('dispWAutoMouse').checked,
        showWpm: $('dispWWpm').checked,
      };
      if (d.type === 'tft_lvgl' && d.tft) {
        d.tft.width = Number($('tftWidth').value);
        d.tft.height = Number($('tftHeight').value);
        d.tft.offsetX = Number($('tftOffsetX').value);
        d.tft.offsetY = Number($('tftOffsetY').value);
        d.tft.backlightLevel = Number($('tftBacklight').value);
      }
      $('dispMediaCard')?.classList.toggle('hidden', !(d.enabled && d.type !== 'none'));
      renderDisplayPreview();
    };

    [
      'dispEnabled', 'dispManagedOled', 'dispBrandTitle', 'dispSubtitle', 'dispSlaveText',
      'dispLayerNames', 'dispMasterRot', 'dispSlaveRot', 'dispTimeoutMs', 'dispBrightness',
      'dispWBrand', 'dispWLayer', 'dispWTbMode', 'dispWCpi', 'dispWMods', 'dispWAutoMouse', 'dispWWpm',
      'tftWidth', 'tftHeight', 'tftOffsetX', 'tftOffsetY', 'tftBacklight', 'dispMediaSide',
    ].forEach((id) => {
      const el = $(id);
      if (el) {
        el.addEventListener('input', sync);
        el.addEventListener('change', sync);
      }
    });

    $('dispMediaPlayMode')?.addEventListener('change', (e) => {
      if (!dispState.data?.display?.media) return;
      dispState.data.display.media.playMode = e.target.value;
      renderDisplayForm();
    });
    $('dispMediaFallbackId')?.addEventListener('change', (e) => {
      if (!dispState.data?.display?.media) return;
      dispState.data.display.media.fallbackItemId = e.target.value;
      renderDisplayPreview();
    });
    $('btnDispNextSlide')?.addEventListener('click', () => {
      const items = dispState.data?.display?.media?.items || [];
      if (!items.length) return;
      dispState.slidePreviewIdx = (dispState.slidePreviewIdx + 1) % items.length;
      renderDisplayPreview();
    });
    $('btnSaveDisplayMediaCfg')?.addEventListener('click', () => saveMediaConfigPatch());

    function selectPendingMediaFiles(fileList) {
      const files = Array.from(fileList || []).filter(Boolean);
      if (!files.length) return;
      const valid = [];
      for (const f of files) {
        if (f.size > 5 * 1024 * 1024) {
          showToast(`Skipped "${f.name}" (max 5 MB).`, 'error');
          continue;
        }
        valid.push(f);
      }
      if (!valid.length) return;

      Promise.all(
        valid.map(
          (file) =>
            new Promise((resolve) => {
              const reader = new FileReader();
              reader.onload = () => resolve({ name: file.name, size: file.size, dataUrl: String(reader.result || '') });
              reader.readAsDataURL(file);
            })
        )
      ).then((loaded) => {
        dispState.pendingFiles = loaded;
        dispState.pendingPreviewUrl = loaded[0].dataUrl;
        if ($('dispMediaFileInfo')) {
          const totalKb = (loaded.reduce((a, x) => a + x.size, 0) / 1024).toFixed(1);
          $('dispMediaFileInfo').textContent =
            loaded.length === 1
              ? `Selected: ${loaded[0].name} (${totalKb} KB) — click Upload & Add to Library`
              : `Selected ${loaded.length} files (${totalKb} KB total) — click Upload & Add to Library`;
        }
        if ($('btnUploadDisplayMedia')) $('btnUploadDisplayMedia').disabled = false;
        clearSlidePreviewTimer();
        renderDisplayPreview();
      });
    }

    $('dispMediaFileInput')?.addEventListener('change', (e) => {
      selectPendingMediaFiles(e.target.files);
    });

    const dz = $('dispMediaDropzone');
    if (dz) {
      dz.addEventListener('dragover', (e) => { e.preventDefault(); dz.classList.add('dragover'); });
      dz.addEventListener('dragleave', () => dz.classList.remove('dragover'));
      dz.addEventListener('drop', (e) => {
        e.preventDefault();
        dz.classList.remove('dragover');
        selectPendingMediaFiles(e.dataTransfer?.files);
      });
    }

    $('btnUploadDisplayMedia')?.addEventListener('click', async () => {
      if (!dispState.pendingFiles.length) return showToast('Choose one or more image/GIF files first.', 'error');
      const btn = $('btnUploadDisplayMedia');
      const prevTxt = btn.textContent;
      btn.disabled = true;
      let uploadedCount = 0;
      try {
        for (let i = 0; i < dispState.pendingFiles.length; i++) {
          const pf = dispState.pendingFiles[i];
          btn.textContent = dispState.pendingFiles.length > 1 ? `Converting ${i + 1}/${dispState.pendingFiles.length}…` : 'Converting…';
          dispState.data = await api('/api/display/media', {
            method: 'POST',
            body: JSON.stringify({
              keyboard: Studio.keyboard,
              keymap: Studio.keymap,
              filename: pf.name,
              dataBase64: pf.dataUrl,
              side: $('dispMediaSide')?.value || 'slave',
              fit: $('dispMediaFit')?.value || 'contain',
              maxFrames: Number($('dispMediaMaxFrames')?.value || 24),
              delayOverride: Number($('dispMediaDelayOverride')?.value || 0),
              format: $('dispMediaFormat')?.value || 'rgb565',
              dither: $('dispMediaDither')?.value || 'floyd',
              threshold: Number($('dispMediaThreshold')?.value || 128),
              invert: Boolean($('dispMediaInvert')?.checked),
            }),
          });
          uploadedCount++;
        }
        if (Studio.settings) Studio.settings.display = dispState.data.display;
        dispState.pendingFiles = [];
        dispState.pendingPreviewUrl = null;
        if ($('dispMediaFileInput')) $('dispMediaFileInput').value = '';
        if ($('dispMediaFileInfo')) $('dispMediaFileInfo').textContent = `Added ${uploadedCount} file(s) to library! Rebuild UF2 to flash.`;
        renderDisplayForm();
        showToast(`Converted & added ${uploadedCount} image/GIF item(s) to Display Media Library!`, 'success');
      } catch (err) {
        showToast(`Upload failed: ${err.message}`, 'error');
      } finally {
        btn.textContent = prevTxt;
        btn.disabled = !dispState.pendingFiles.length;
      }
    });

    $('btnRemoveDisplayMedia')?.addEventListener('click', async () => {
      const ok = await window.studioConfirm(
        'Clear ALL custom images/GIFs from this keyboard display and restore the default renderer?',
        { title: 'Clear All Display Media', confirmLabel: 'Clear All', danger: true }
      );
      if (!ok) return;
      try {
        dispState.data = await api(
          `/api/display/media?keyboard=${encodeURIComponent(Studio.keyboard)}&keymap=${encodeURIComponent(Studio.keymap)}`,
          { method: 'DELETE' }
        );
        if (Studio.settings) Studio.settings.display = dispState.data.display;
        dispState.pendingFiles = [];
        dispState.pendingPreviewUrl = null;
        dispState.slidePreviewIdx = 0;
        if ($('dispMediaFileInfo')) $('dispMediaFileInfo').textContent = 'Max 5 MB each · Supports PNG, JPG, WebP, BMP, animated GIF (multi-select enabled)';
        renderDisplayForm();
        showToast('Cleared all custom display media.', 'info');
      } catch (err) {
        showToast(err.message, 'error');
      }
    });

    $('btnSaveDisplay').addEventListener('click', async () => {
      if (!dispState.data) return;
      sync();
      try {
        const body = {
          keyboard: Studio.keyboard,
          keymap: Studio.keymap,
          display: dispState.data.display,
        };
        if (dispState.data.display.type === 'tft_lvgl' && dispState.data.hasDisplayC) {
          body.displayCSource = $('tftDisplayC').value;
        }
        dispState.data = await api('/api/display', { method: 'PUT', body: JSON.stringify(body) });
        if (Studio.settings) Studio.settings.display = dispState.data.display;
        renderDisplayForm();
        showToast('Display content saved and header generated!', 'success');
      } catch (err) {
        showToast(err.message, 'error');
      }
    });
  }

  async function loadDisplay(silent = false) {
    try {
      clearSlidePreviewTimer();
      dispState.pendingFiles = [];
      dispState.pendingPreviewUrl = null;
      dispState.slidePreviewIdx = 0;
      dispState.data = await api(
        `/api/display?keyboard=${encodeURIComponent(Studio.keyboard)}&keymap=${encodeURIComponent(Studio.keymap)}`
      );
      renderDisplayForm();
    } catch (err) {
      if (!silent) showToast(`Display load error: ${err.message}`, 'error');
    }
  }

  // =========================================================================
  // 3. VISUAL KEYBOARD LAYOUT & KEYMAP EDITOR
  // =========================================================================
  const KEYCODE_CATEGORIES = {
    'Alphas & Nums': [
      'KC_Q','KC_W','KC_E','KC_R','KC_T','KC_Y','KC_U','KC_I','KC_O','KC_P',
      'KC_A','KC_S','KC_D','KC_F','KC_G','KC_H','KC_J','KC_K','KC_L','KC_SCLN',
      'KC_Z','KC_X','KC_C','KC_V','KC_B','KC_N','KC_M','KC_COMM','KC_DOT','KC_SLSH',
      'KC_1','KC_2','KC_3','KC_4','KC_5','KC_6','KC_7','KC_8','KC_9','KC_0',
    ],
    'Mods & Nav': [
      'KC_SPC','KC_ENT','KC_BSPC','KC_DEL','KC_TAB','KC_ESC','KC_CAPS','KC_PSCR',
      'KC_LSFT','KC_LCTL','KC_LALT','KC_LGUI','KC_RSFT','KC_RCTL','KC_RALT','KC_RGUI',
      'KC_UP','KC_DOWN','KC_LEFT','KC_RGHT','KC_HOME','KC_END','KC_PGUP','KC_PGDN',
      'LCTL(KC_Z)','LCTL(KC_X)','LCTL(KC_C)','LCTL(KC_V)',
    ],
    'Mouse & Trackball': [
      'KC_MS_BTN1','KC_MS_BTN2','KC_MS_BTN3','KC_MS_BTN4','KC_MS_BTN5',
      'KC_MS_WH_UP','KC_MS_WH_DOWN','KC_MS_WH_LEFT','KC_MS_WH_RIGHT',
      'KC_MS_UP','KC_MS_DOWN','KC_MS_LEFT','KC_MS_RIGHT',
    ],
    'ErgoKeeb Custom': [
      'AM_TOGGLE','SCROLL_TOGGLE','SCROLL_TOGGLE_R','SNIPE_MODE','CPI_UP','CPI_DOWN',
    ],
    'Layers': [
      'MO(0)','MO(1)','MO(2)','MO(3)','MO(4)','MO(5)',
      'TG(0)','TG(1)','TG(2)','TG(3)','TG(4)','TG(5)',
      'TT(0)','TT(1)','TT(2)','TT(3)','TT(4)','TT(5)',
      'TO(0)','TO(1)','TO(2)','TO(3)','TO(4)','TO(5)',
      'OSL(0)','OSL(1)','OSL(2)','OSL(3)','OSL(4)','OSL(5)',
      'DF(0)','DF(1)','DF(2)','DF(3)','DF(4)','DF(5)',
      'PDF(0)','PDF(1)','PDF(2)','PDF(3)','PDF(4)','PDF(5)',
      'LM(1, MOD_LSFT)','LT(1, KC_SPC)','TL_LOWR','TL_UPPR','QK_LLCK',
    ],
    'System & Media': [
      '_______','XXXXXXX','QK_BOOT','EE_CLR','CW_TOGG',
      'RGB_TOG','RGB_MOD','RGB_VAI','RGB_VAD','KC_VOLU','KC_VOLD','KC_MUTE','KC_MPLY','KC_MNXT','KC_MPRV',
      'KC_F1','KC_F2','KC_F3','KC_F4','KC_F5','KC_F6','KC_F7','KC_F8','KC_F9','KC_F10','KC_F11','KC_F12',
    ],
  };

  const layoutState = {
    data: null,
    activeLayerIdx: 0,
    selectedKeyIdx: 0,
    mode: 'keymap', // keymap | physical
    pickerCategory: 'Alphas & Nums',
    physicalDirty: false,
  };

  function findNextFreeMatrix(physicalKeys, nearMatrix = [0, 0], matrixRows = 8, matrixCols = 6) {
    const used = new Set((physicalKeys || []).map((k) => `${Number(k.matrix?.[0] ?? 0)},${Number(k.matrix?.[1] ?? 0)}`));
    const startR = Number(nearMatrix?.[0] ?? 0);
    const startC = Number(nearMatrix?.[1] ?? 0);
    for (let c = startC + 1; c < matrixCols; c++) {
      if (!used.has(`${startR},${c}`)) return [startR, c];
    }
    for (let r = 0; r < matrixRows; r++) {
      for (let c = 0; c < matrixCols; c++) {
        if (!used.has(`${r},${c}`)) return [r, c];
      }
    }
    return [startR, startC + 1];
  }

  function addPhysicalKey() {
    const d = layoutState.data;
    if (!d) return;
    d.physicalKeys = d.physicalKeys || [];
    const sel = d.physicalKeys[layoutState.selectedKeyIdx] || d.physicalKeys[d.physicalKeys.length - 1];
    const nextX = sel ? Math.round((Number(sel.x || 0) + Number(sel.w || 1)) * 100) / 100 : 0;
    const nextY = sel ? Number(sel.y || 0) : 0;
    const nextMatrix = findNextFreeMatrix(
      d.physicalKeys,
      sel ? sel.matrix : [0, -1],
      d.matrixRows || 8,
      d.matrixCols || 6
    );
    const newIdx = d.physicalKeys.length;
    d.physicalKeys.push({
      index: newIdx,
      matrix: nextMatrix,
      x: nextX,
      y: nextY,
      w: 1,
      h: 1,
      r: 0,
    });
    for (let l = 0; l < (d.layers || []).length; l++) {
      d.layers[l].keycodes = d.layers[l].keycodes || [];
      d.layers[l].keycodes.push(l === 0 ? 'KC_NO' : '_______');
    }
    layoutState.selectedKeyIdx = newIdx;
    layoutState.physicalDirty = true;
    layoutState.mode = 'physical';
    $('layoutModeToggle').querySelectorAll('.seg-btn').forEach((b) => b.classList.toggle('active', b.dataset.mode === 'physical'));
    if (d.hasVialJson && $('chkSyncVialJson')) $('chkSyncVialJson').checked = true;
    renderLayoutCanvas();
    renderKeyInspector();
    showToast(`Added Key #${newIdx} at [${nextMatrix[0]}, ${nextMatrix[1]}]. Adjust geometry, then click "Save Layout & Keymap".`, 'info');
  }

  async function removeSelectedKey() {
    const d = layoutState.data;
    if (!d || !Array.isArray(d.physicalKeys) || d.physicalKeys.length <= 1) {
      return showToast('Cannot remove the last remaining key.', 'error');
    }
    const idx = Math.min(layoutState.selectedKeyIdx, d.physicalKeys.length - 1);
    const k = d.physicalKeys[idx];
    const kc = d.layers?.[layoutState.activeLayerIdx]?.keycodes?.[idx] || 'KC_NO';
    const ok = await window.studioConfirm(
      `Remove Key #${idx} (Matrix [${k.matrix[0]}, ${k.matrix[1]}], "${kc}") from the physical layout and all ${d.layers.length} layer(s)?\n\nClick "Save Layout & Keymap" afterwards to write keyboard.json, keymap.c${d.hasVialJson ? ', and vial.json' : ''}.`,
      { title: 'Remove Key from Layout', confirmLabel: 'Remove Key', danger: true }
    );
    if (!ok) return;

    d.physicalKeys.splice(idx, 1);
    d.physicalKeys.forEach((pk, i) => { pk.index = i; });
    for (const layer of d.layers || []) {
      if (Array.isArray(layer.keycodes) && idx < layer.keycodes.length) {
        layer.keycodes.splice(idx, 1);
      }
    }
    layoutState.selectedKeyIdx = Math.max(0, Math.min(idx, d.physicalKeys.length - 1));
    layoutState.physicalDirty = true;
    if (d.hasVialJson && $('chkSyncVialJson')) $('chkSyncVialJson').checked = true;
    renderLayoutCanvas();
    renderKeyInspector();
    showToast(`Removed Key #${idx} (${d.physicalKeys.length} keys left). Remember to Save Layout & Keymap.`, 'info');
  }

  function shortKeyLabel(kc) {
    if (!kc || kc === 'XXXXXXX' || kc === 'KC_NO') return '';
    if (kc === '_______' || kc === 'KC_TRNS') return '▽';
    if (kc.startsWith('KC_MS_BTN')) return 'MB' + kc.slice(9);
    if (kc === 'KC_MS_WH_UP') return 'WH↑';
    if (kc === 'KC_MS_WH_DOWN') return 'WH↓';
    if (kc.startsWith('KC_')) return kc.slice(3);
    if (kc === 'LCTL(KC_Z)') return 'Undo';
    if (kc === 'LCTL(KC_X)') return 'Cut';
    if (kc === 'LCTL(KC_C)') return 'Copy';
    if (kc === 'LCTL(KC_V)') return 'Paste';
    return kc.length > 9 ? kc.slice(0, 8) + '…' : kc;
  }

  function renderLayoutCanvas() {
    const d = layoutState.data;
    if (!d) return;
    $('layoutLayerBadge').textContent = `${d.layers.length}L`;

    // Layer tabs
    const tabs = $('layoutLayerTabs');
    tabs.innerHTML = '';
    d.layers.forEach((layer, idx) => {
      const btn = document.createElement('button');
      btn.className = `layer-tab ${idx === layoutState.activeLayerIdx ? 'active' : ''}`;
      btn.textContent = `${idx}: ${layer.label}`;
      btn.addEventListener('click', () => {
        layoutState.activeLayerIdx = idx;
        renderLayoutCanvas();
        renderKeyInspector();
      });
      tabs.appendChild(btn);
    });

    // Keyboard visual canvas
    const canvas = $('layoutKeyboardCanvas');
    canvas.innerHTML = '';
    const UNIT = 54;
    const GAP = 4;
    const keys = d.physicalKeys || [];
    const activeLayer = d.layers[layoutState.activeLayerIdx];
    const codes = activeLayer?.keycodes || [];

    if (!keys.length) {
      canvas.innerHTML = '<div class="empty-muted">No physical layout coordinates found in keyboard.json for this board.</div>';
      return;
    }

    let maxX = 0;
    let maxY = 0;
    keys.forEach((k) => {
      maxX = Math.max(maxX, k.x + (k.w || 1));
      maxY = Math.max(maxY, k.y + (k.h || 1));
    });
    canvas.style.width = `${Math.ceil(maxX * UNIT) + 12}px`;
    canvas.style.height = `${Math.ceil(maxY * UNIT) + 16}px`;

    const customNames = new Set((d.customKeycodes || []).map((c) => c.name));

    keys.forEach((k, idx) => {
      const kc = codes[idx] || 'XXXXXXX';
      const el = document.createElement('div');
      let extraCls = '';
      if (kc === 'XXXXXXX' || kc === 'KC_NO') extraCls = 'kc-empty';
      else if (customNames.has(kc) || ['AM_TOGGLE', 'SCROLL_TOGGLE', 'SNIPE_MODE', 'CPI_UP', 'CPI_DOWN'].includes(kc)) extraCls = 'kc-custom';
      else if (
        /^(MO|TG|TT|TO|DF|PDF|OSL|LM|LT)\(/.test(kc) ||
        ['TL_LOWR', 'TL_UPPR', 'QK_LLCK', 'NAV_SPC', 'NUM_ENT', 'SYM_BSP', 'MSE_TAB', 'EXT_ESC'].includes(kc)
      ) extraCls = 'kc-layer';

      el.className = `keycap ${extraCls} ${idx === layoutState.selectedKeyIdx ? 'selected' : ''}`;
      el.style.left = `${k.x * UNIT}px`;
      el.style.top = `${k.y * UNIT}px`;
      el.style.width = `${(k.w || 1) * UNIT - GAP}px`;
      el.style.height = `${(k.h || 1) * UNIT - GAP}px`;
      if (k.r) el.style.transform = `rotate(${k.r}deg)`;
      el.title = `Key #${idx} [${k.matrix[0]},${k.matrix[1]}]: ${kc}`;

      el.innerHTML = `
        <span>${escapeHtml(shortKeyLabel(kc))}</span>
        <span class="keycap-sub">${layoutState.mode === 'physical' ? `${k.matrix[0]},${k.matrix[1]}` : ''}</span>
      `;
      el.addEventListener('click', () => {
        layoutState.selectedKeyIdx = idx;
        renderLayoutCanvas();
        renderKeyInspector();
      });
      canvas.appendChild(el);
    });
  }

  function renderKeyInspector() {
    const d = layoutState.data;
    if (!d || !d.physicalKeys.length) return;
    const idx = Math.min(layoutState.selectedKeyIdx, d.physicalKeys.length - 1);
    const k = d.physicalKeys[idx];
    const layer = d.layers[layoutState.activeLayerIdx];
    const kc = layer?.keycodes?.[idx] || 'XXXXXXX';

    $('selectedKeyHeading').textContent = `Key #${idx} / ${d.physicalKeys.length} — Layer ${layoutState.activeLayerIdx} (${layer?.label || ''})`;
    $('selectedKeyMatrix').textContent = `Matrix: [${k.matrix[0]}, ${k.matrix[1]}]`;
    $('keyCodeInput').value = kc;

    $('physX').value = k.x;
    $('physY').value = k.y;
    if ($('physR')) $('physR').value = k.r || 0;
    $('physW').value = k.w || 1;
    $('physH').value = k.h || 1;
    $('physRow').value = k.matrix[0];
    $('physCol').value = k.matrix[1];

    const canRemove = d.physicalKeys.length > 1;
    if ($('btnRemoveKey')) $('btnRemoveKey').disabled = !canRemove;
    if ($('btnRemoveKeyInline')) $('btnRemoveKeyInline').disabled = !canRemove;

    const hintEl = $('physMatrixHint');
    if (hintEl) {
      const mRows = d.matrixRows || 8;
      const mCols = d.matrixCols || 6;
      const dupIdx = d.physicalKeys.findIndex(
        (other, oi) => oi !== idx && Number(other.matrix[0]) === Number(k.matrix[0]) && Number(other.matrix[1]) === Number(k.matrix[1])
      );
      const outOfBounds = Number(k.matrix[0]) >= mRows || Number(k.matrix[1]) >= mCols || Number(k.matrix[0]) < 0 || Number(k.matrix[1]) < 0;
      if (dupIdx >= 0) {
        hintEl.style.color = 'var(--rose)';
        hintEl.textContent = `⚠ Duplicate matrix [${k.matrix[0]}, ${k.matrix[1]}] — also used by Key #${dupIdx}. Change Row/Col before saving.`;
      } else if (outOfBounds) {
        hintEl.style.color = 'var(--amber)';
        hintEl.textContent = `⚠ Matrix [${k.matrix[0]}, ${k.matrix[1]}] exceeds declared ${mRows}×${mCols} matrix (${d.physicalKeys.length} keys total).`;
      } else {
        hintEl.style.color = '';
        hintEl.textContent = `${d.physicalKeys.length} keys · Matrix bounds: ${mRows}×${mCols}${layoutState.physicalDirty ? ' · Unsaved physical layout edits' : ''}`;
      }
    }

    $('keymapInspectorPanel').classList.toggle('hidden', layoutState.mode !== 'keymap');
    $('physicalInspectorPanel').classList.toggle('hidden', layoutState.mode !== 'physical');

    // Picker categories
    const pTabs = $('keycodePickerTabs');
    pTabs.innerHTML = '';
    for (const cat of Object.keys(KEYCODE_CATEGORIES)) {
      const btn = document.createElement('button');
      btn.className = `code-tab ${cat === layoutState.pickerCategory ? 'active' : ''}`;
      btn.textContent = cat;
      btn.addEventListener('click', () => {
        layoutState.pickerCategory = cat;
        renderKeyInspector();
      });
      pTabs.appendChild(btn);
    }

    const palette = $('keycodePalette');
    palette.innerHTML = '';
    for (const code of KEYCODE_CATEGORIES[layoutState.pickerCategory] || []) {
      const btn = document.createElement('button');
      btn.className = 'kc-pill';
      btn.textContent = code;
      btn.addEventListener('click', () => assignKeycodeToSelected(code));
      palette.appendChild(btn);
    }

    // Defined aliases & Vial custom keys
    const aliasesEl = $('keymapAliasesList');
    aliasesEl.innerHTML = '';
    const aliasEntries = Object.entries(d.aliases || {});
    for (const [name, expr] of aliasEntries) {
      const btn = document.createElement('button');
      btn.className = 'kc-pill';
      btn.title = `${name} = ${expr}`;
      btn.textContent = name;
      btn.addEventListener('click', () => assignKeycodeToSelected(name));
      aliasesEl.appendChild(btn);
    }
    for (const ck of d.customKeycodes || []) {
      const btn = document.createElement('button');
      btn.className = 'kc-pill';
      btn.style.borderColor = 'rgba(167,139,250,0.5)';
      btn.title = ck.title || ck.name;
      btn.textContent = ck.name;
      btn.addEventListener('click', () => assignKeycodeToSelected(ck.name));
      aliasesEl.appendChild(btn);
    }
    if (!aliasesEl.children.length) {
      aliasesEl.innerHTML = '<div class="empty-muted">No custom #define aliases found in keymap.c.</div>';
    }
  }

  function assignKeycodeToSelected(code) {
    const d = layoutState.data;
    if (!d || !d.layers[layoutState.activeLayerIdx]) return;
    d.layers[layoutState.activeLayerIdx].keycodes[layoutState.selectedKeyIdx] = code;
    $('keyCodeInput').value = code;
    renderLayoutCanvas();
  }

  function bindLayoutControls() {
    $('layoutModeToggle').querySelectorAll('.seg-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        layoutState.mode = btn.dataset.mode;
        $('layoutModeToggle').querySelectorAll('.seg-btn').forEach((b) => b.classList.toggle('active', b === btn));
        renderLayoutCanvas();
        renderKeyInspector();
      });
    });

    $('btnApplyKeycode').addEventListener('click', () => {
      const val = $('keyCodeInput').value.trim();
      if (!val) return;
      assignKeycodeToSelected(val);
      showToast(`Assigned ${val} to Key #${layoutState.selectedKeyIdx}`, 'info');
    });
    $('btnClearKeycode').addEventListener('click', () => assignKeycodeToSelected('XXXXXXX'));
    $('btnTransKeycode').addEventListener('click', () => assignKeycodeToSelected('_______'));

    $('btnAddKey')?.addEventListener('click', addPhysicalKey);
    $('btnAddKeyInline')?.addEventListener('click', addPhysicalKey);
    $('btnRemoveKey')?.addEventListener('click', removeSelectedKey);
    $('btnRemoveKeyInline')?.addEventListener('click', removeSelectedKey);

    $('btnApplyPhysicalKey').addEventListener('click', () => {
      const d = layoutState.data;
      if (!d) return;
      const k = d.physicalKeys[layoutState.selectedKeyIdx];
      k.x = Number($('physX').value);
      k.y = Number($('physY').value);
      k.r = Number($('physR')?.value) || 0;
      k.w = Number($('physW').value) || 1;
      k.h = Number($('physH').value) || 1;
      k.matrix = [Number($('physRow').value), Number($('physCol').value)];
      layoutState.physicalDirty = true;
      if (d.hasVialJson && $('chkSyncVialJson')) $('chkSyncVialJson').checked = true;
      renderLayoutCanvas();
      renderKeyInspector();
      showToast(`Updated Key #${layoutState.selectedKeyIdx} geometry.`, 'info');
    });

    $('btnAddLayer').addEventListener('click', () => {
      const d = layoutState.data;
      if (!d || !d.layers.length) return;
      const idx = d.layers.length;
      const count = d.physicalKeys.length || d.layers[0].keycodes.length;
      d.layers.push({
        index: idx,
        key: String(idx),
        label: `LAYER_${idx}`,
        macro: d.layers[0].macro,
        keycodes: Array(count).fill('_______'),
      });
      layoutState.activeLayerIdx = idx;
      renderLayoutCanvas();
      renderKeyInspector();
      showToast(`Added Layer ${idx}. Click "Save to keymap.c" to write.`, 'info');
    });

    $('btnSaveLayout').addEventListener('click', async () => {
      if (!layoutState.data) return;
      try {
        const syncVial = Boolean($('chkSyncVialJson')?.checked);
        layoutState.data = await api('/api/layout', {
          method: 'PUT',
          body: JSON.stringify({
            keyboard: Studio.keyboard,
            keymap: Studio.keymap,
            layoutName: layoutState.data.layoutName,
            physicalKeys: layoutState.data.physicalKeys,
            layers: layoutState.data.layers,
            syncVialJson: syncVial,
          }),
        });
        layoutState.physicalDirty = false;
        if ($('chkSyncVialJson')) $('chkSyncVialJson').checked = false;
        renderLayoutCanvas();
        renderKeyInspector();
        showToast(`Layout & keymap saved to keymap.c, keyboard.json${syncVial && layoutState.data.hasVialJson ? ', and vial.json' : ''}!`, 'success');
      } catch (err) {
        showToast(err.message, 'error');
      }
    });
  }

  async function loadLayout(silent = false) {
    try {
      layoutState.data = await api(
        `/api/layout?keyboard=${encodeURIComponent(Studio.keyboard)}&keymap=${encodeURIComponent(Studio.keymap)}`
      );
      if (layoutState.activeLayerIdx >= layoutState.data.layers.length) layoutState.activeLayerIdx = 0;
      layoutState.selectedKeyIdx = 0;
      layoutState.physicalDirty = false;
      if ($('chkSyncVialJson')) $('chkSyncVialJson').checked = false;
      renderLayoutCanvas();
      renderKeyInspector();
    } catch (err) {
      if (!silent) showToast(`Layout load error: ${err.message}`, 'error');
    }
  }

  // =========================================================================
  // 4. TYPING TEST + LIVE SWITCH QC + PHYSICAL TRACKBALL HARDWARE TESTER
  // =========================================================================
  const TYPING_PROMPTS = {
    words: [
      'ergokeeb split corne dual trackball smooth scroll custom firmware vial keymap home row mods ergonomic typing flow precision sensor rp2040',
      'build flash test verify left scroll wheel right cursor speed snipe layer combo tap dance tactile switches sculpted keycaps desk setup',
    ],
    symbols: [
      'const scroll = (dx, dy) => ({ h: dx / 24, v: -dy / 24 }); if (a != b && c >= 0) { arr[i] = obj?.val ?? 42; }',
      '#define PMW3389_CPI 1000; static float accum_y = 0.0f; return (x > 0) ? (x | 0x0F) : ~x; /* !@#$%^&*()_+{}[] */',
    ],
    numbers: [
      '1024 + 2048 = 3072 | 800 * 1.5 = 1200 | 0x4653 0x0004 | 9876543210 - 1234567890 = 8641975320 | 3.14159 / 24.0',
      '400 600 800 1000 1200 1600 2000 3200 | 192.168.1.1:4173 | 2026-12-22 14:30:00 | 7+8+9=24 4*5*6=120',
    ],
    pangrams: [
      'The quick brown fox jumps over the lazy dog. Pack my box with five dozen liquor jugs. Sphinx of black quartz, judge my vow.',
    ],
  };

  const QC_KEYS = [
    ['Escape','ESC'], ['KeyQ','Q'], ['KeyW','W'], ['KeyE','E'], ['KeyR','R'], ['KeyT','T'],
    ['KeyY','Y'], ['KeyU','U'], ['KeyI','I'], ['KeyO','O'], ['KeyP','P'], ['Backspace','BKSP'],
    ['Tab','TAB'], ['KeyA','A'], ['KeyS','S'], ['KeyD','D'], ['KeyF','F'], ['KeyG','G'],
    ['KeyH','H'], ['KeyJ','J'], ['KeyK','K'], ['KeyL','L'], ['Semicolon',';'], ['Enter','ENT'],
    ['ShiftLeft','LSFT'], ['KeyZ','Z'], ['KeyX','X'], ['KeyC','C'], ['KeyV','V'], ['KeyB','B'],
    ['KeyN','N'], ['KeyM','M'], ['Comma',','], ['Period','.'], ['Slash','/'], ['ShiftRight','RSFT'],
    ['ControlLeft','LCTL'], ['AltLeft','LALT'], ['MetaLeft','LGUI'], ['Space','SPC'],
    ['ArrowLeft','←'], ['ArrowDown','↓'], ['ArrowUp','↑'], ['ArrowRight','→'],
  ];

  const testerState = {
    promptText: '',
    startedAt: null,
    timerId: null,
    timeLeft: 30,
    duration: 30,
    finished: false,
    bestWpm: 0,
    qcTested: new Set(),
    qcDownTimes: new Map(),
    hwScrollV: 0,
    hwScrollH: 0,
    hwTrail: [],
    hwBtnsVerified: new Set(),
  };

  function setupTypingTest() {
    clearInterval(testerState.timerId);
    const mode = $('typingModeSelect').value;
    const pool = TYPING_PROMPTS[mode] || TYPING_PROMPTS.words;
    testerState.promptText = pool[Math.floor(Math.random() * pool.length)];
    testerState.startedAt = null;
    testerState.finished = false;
    testerState.duration = Number($('typingTimeSelect').value);
    testerState.timeLeft = testerState.duration;

    $('typingInput').value = '';
    $('typingInput').disabled = false;
    $('statWpm').textContent = '0';
    $('statAcc').textContent = '100%';
    $('statErr').textContent = '0';
    $('statTime').textContent = testerState.duration > 0 ? `${testerState.duration}s` : 'Free';
    renderTypingPrompt('');
  }

  function renderTypingPrompt(typed) {
    const target = testerState.promptText;
    let html = '';
    let errors = 0;
    for (let i = 0; i < target.length; i++) {
      const ch = escapeHtml(target[i]);
      if (i < typed.length) {
        if (typed[i] === target[i]) {
          html += `<span class="ch-ok">${ch}</span>`;
        } else {
          errors++;
          html += `<span class="ch-err">${ch}</span>`;
        }
      } else if (i === typed.length) {
        html += `<span class="ch-cur">${ch}</span>`;
      } else {
        html += ch;
      }
    }
    $('typingPromptBox').innerHTML = html;

    const total = typed.length;
    const correct = Math.max(0, total - errors);
    const acc = total > 0 ? Math.round((correct / total) * 100) : 100;
    $('statErr').textContent = String(errors);
    $('statAcc').textContent = `${acc}%`;

    if (testerState.startedAt && total > 0) {
      const elapsedMin = Math.max(0.02, (Date.now() - testerState.startedAt) / 60000);
      const wpm = Math.round((correct / 5) / elapsedMin);
      $('statWpm').textContent = String(wpm);
      if (wpm > testerState.bestWpm && total >= 15) {
        testerState.bestWpm = wpm;
        $('statBestWpm').textContent = String(wpm);
      }
    }

    if (total >= target.length && !testerState.finished) {
      finishTypingTest();
    }
  }

  function finishTypingTest() {
    testerState.finished = true;
    clearInterval(testerState.timerId);
    $('typingInput').disabled = true;
    showToast(`Typing test complete! ${$('statWpm').textContent} WPM · ${$('statAcc').textContent} accuracy.`, 'success');
  }

  function renderQcGrid() {
    const grid = $('qcKeyGrid');
    grid.innerHTML = '';
    for (const [code, label] of QC_KEYS) {
      const el = document.createElement('div');
      el.className = `qc-key ${testerState.qcTested.has(code) ? 'tested' : ''}`;
      el.dataset.code = code;
      el.textContent = label;
      grid.appendChild(el);
    }
    $('qcVerifiedCount').textContent = `${testerState.qcTested.size} / ${QC_KEYS.length} verified`;
  }

  function drawTrackballCanvas() {
    const canvas = $('tbHwCanvas');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    // Subtle grid
    ctx.strokeStyle = 'rgba(255,255,255,0.05)';
    ctx.lineWidth = 1;
    for (let x = 0; x < w; x += 30) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke(); }
    for (let y = 0; y < h; y += 30) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke(); }

    // Draw cursor path trail
    if (testerState.hwTrail.length > 1) {
      ctx.beginPath();
      testerState.hwTrail.forEach((pt, idx) => {
        if (idx === 0) ctx.moveTo(pt.x, pt.y);
        else ctx.lineTo(pt.x, pt.y);
      });
      ctx.strokeStyle = '#10b981';
      ctx.lineWidth = 2.5;
      ctx.stroke();

      const last = testerState.hwTrail[testerState.hwTrail.length - 1];
      ctx.fillStyle = '#22d3ee';
      ctx.beginPath();
      ctx.arc(last.x, last.y, 5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function initTesterModule() {
    $('typingModeSelect').addEventListener('change', setupTypingTest);
    $('typingTimeSelect').addEventListener('change', setupTypingTest);
    $('btnRestartTyping').addEventListener('click', () => { setupTypingTest(); $('typingInput').focus(); });
    $('typingPromptBox').addEventListener('click', () => $('typingInput').focus());

    $('typingInput').addEventListener('input', (e) => {
      if (testerState.finished) return;
      const val = e.target.value;
      if (!testerState.startedAt && val.length > 0) {
        testerState.startedAt = Date.now();
        if (testerState.duration > 0) {
          testerState.timerId = setInterval(() => {
            testerState.timeLeft -= 1;
            $('statTime').textContent = `${Math.max(0, testerState.timeLeft)}s`;
            if (testerState.timeLeft <= 0) finishTypingTest();
          }, 1000);
        }
      }
      renderTypingPrompt(val);
    });

    // Global key listener when Tester tab is active
    window.addEventListener('keydown', (e) => {
      if (Studio.activeTab !== 'tester') return;
      testerState.qcTested.add(e.code);
      if (!testerState.qcDownTimes.has(e.code)) testerState.qcDownTimes.set(e.code, performance.now());
      const tile = document.querySelector(`.qc-key[data-code="${CSS.escape(e.code)}"]`);
      if (tile) { tile.classList.add('pressed', 'tested'); }
      $('qcLastEvent').textContent = `KEYDOWN: key="${e.key}" | code=${e.code} | mods=${e.shiftKey ? 'S' : '-'}${e.ctrlKey ? 'C' : '-'}${e.altKey ? 'A' : '-'}${e.metaKey ? 'G' : '-'}`;
      $('qcVerifiedCount').textContent = `${testerState.qcTested.size} / ${QC_KEYS.length} verified`;
    });

    window.addEventListener('keyup', (e) => {
      if (Studio.activeTab !== 'tester') return;
      const tile = document.querySelector(`.qc-key[data-code="${CSS.escape(e.code)}"]`);
      if (tile) tile.classList.remove('pressed');
      const t0 = testerState.qcDownTimes.get(e.code);
      if (t0 !== undefined) {
        const dur = Math.round(performance.now() - t0);
        testerState.qcDownTimes.delete(e.code);
        $('qcLastEvent').textContent = `KEYUP: key="${e.key}" | code=${e.code} | hold=${dur}ms`;
      }
    });

    $('btnResetQc').addEventListener('click', () => {
      testerState.qcTested.clear();
      renderQcGrid();
      $('qcLastEvent').textContent = 'QC Reset — press keys on your keyboard to verify.';
    });

    // Physical Trackball Scroll & Cursor Zone
    const zone = $('tbHwZone');
    zone.addEventListener('wheel', (e) => {
      e.preventDefault();
      const vDir = e.deltaY > 0 ? 'DOWN ↓' : e.deltaY < 0 ? 'UP ↑' : 'idle';
      const hDir = e.deltaX > 0 ? 'RIGHT →' : e.deltaX < 0 ? 'LEFT ←' : 'idle';
      if (e.deltaY !== 0) testerState.hwScrollV += e.deltaY > 0 ? -1 : 1;
      if (e.deltaX !== 0) testerState.hwScrollH += e.deltaX > 0 ? 1 : -1;
      $('hwScrollV').textContent = `${testerState.hwScrollV} (${vDir})`;
      $('hwScrollH').textContent = `${testerState.hwScrollH} (${hDir})`;
    }, { passive: false });

    zone.addEventListener('mousemove', (e) => {
      const rect = zone.getBoundingClientRect();
      const canvas = $('tbHwCanvas');
      const x = ((e.clientX - rect.left) / rect.width) * canvas.width;
      const y = ((e.clientY - rect.top) / rect.height) * canvas.height;
      testerState.hwTrail.push({ x, y });
      if (testerState.hwTrail.length > 60) testerState.hwTrail.shift();
      $('hwCursorDelta').textContent = `dx:${e.movementX} dy:${e.movementY}`;
      drawTrackballCanvas();
    });

    zone.addEventListener('contextmenu', (e) => e.preventDefault());
    zone.addEventListener('mousedown', (e) => {
      e.preventDefault();
      testerState.hwBtnsVerified.add(e.button);
      const pill = document.querySelector(`.mbtn[data-btn="${e.button}"]`);
      if (pill) pill.classList.add('down', 'verified');
    });
    window.addEventListener('mouseup', (e) => {
      const pill = document.querySelector(`.mbtn[data-btn="${e.button}"]`);
      if (pill) pill.classList.remove('down');
    });

    $('btnResetTbTest').addEventListener('click', () => {
      testerState.hwScrollV = 0;
      testerState.hwScrollH = 0;
      testerState.hwTrail = [];
      testerState.hwBtnsVerified.clear();
      $('hwScrollV').textContent = '0 (idle)';
      $('hwScrollH').textContent = '0 (idle)';
      $('hwCursorDelta').textContent = 'dx:0 dy:0';
      document.querySelectorAll('.mbtn').forEach((el) => el.classList.remove('verified', 'down'));
      drawTrackballCanvas();
    });

    setupTypingTest();
    renderQcGrid();
    drawTrackballCanvas();
  }

  // =========================================================================
  // 5. GITHUB BACKUP & RESTORE
  // =========================================================================
  const backupState = {
    status: null,
    selectedFiles: new Set(),
    running: false,
  };

  function appendBackupLog(text, cls = 'stdout') {
    const box = $('bkLogBox');
    const div = document.createElement('div');
    div.className = `term-line term-${cls}`;
    div.textContent = text;
    box.appendChild(div);
    box.scrollTop = box.scrollHeight;
  }

  function populateBackupUf2Options() {
    const sel = $('bkUf2Select');
    if (!sel) return;
    const arts = Studio.artifacts || [];
    sel.innerHTML = '';
    if (!arts.length) {
      sel.innerHTML = '<option value="">No .uf2 artifacts built yet</option>';
      return;
    }
    for (const a of arts) {
      const opt = document.createElement('option');
      opt.value = a.filename;
      opt.textContent = `${a.filename} (${(a.sizeBytes / 1024).toFixed(1)} KB)`;
      if (a.filename === Studio.selectedArtifact) opt.selected = true;
      sel.appendChild(opt);
    }
  }

  function renderBackupStatus() {
    const s = backupState.status;
    if (!s) return;

    const pendingCount = (s.changedFiles || []).length;
    $('backupNavBadge').textContent = String(pendingCount);
    $('bkPendingPill').textContent = `${pendingCount} file${pendingCount === 1 ? '' : 's'} changed`;

    // Summary boxes
    const activeRemObj = (s.remotes || []).find((r) => r.name === s.activeRemote) || s.remotes?.[0];
    $('bkRemoteName').textContent = s.activeRemote || 'origin';
    $('bkRemoteUrl').textContent = activeRemObj?.url || 'No remote configured';
    $('bkBranchName').textContent = s.currentBranch || 'vial';
    $('bkSyncState').textContent = `${s.ahead || 0} ahead · ${s.behind || 0} behind`;
    $('bkGitAuthor').textContent = s.gitUser?.name ? `${s.gitUser.name} <${s.gitUser.email || ''}>` : 'No git user.name';

    if (s.ghAuth?.loggedIn) {
      $('bkGhAuth').innerHTML = `<span style="color:#6ee7b7">Connected (@${escapeHtml(s.ghAuth.account || 'github')})</span>`;
    } else if (s.ghAuth?.installed) {
      $('bkGhAuth').innerHTML = `<span style="color:#fcd34d">gh CLI not logged in</span>`;
    } else {
      $('bkGhAuth').innerHTML = `<span style="color:#94a3b8">Git push only (no gh CLI)</span>`;
    }

    const repoLink = $('ghRepoLink');
    if (s.webUrl) {
      repoLink.href = s.webUrl;
      repoLink.classList.remove('hidden');
    } else {
      repoLink.classList.add('hidden');
    }

    if (s.prefs?.lastBackupAt) {
      $('bkLastBackup').textContent = new Date(s.prefs.lastBackupAt).toLocaleString();
      $('bkLastBackupLink').innerHTML = s.prefs.lastBackupUrl
        ? `<a href="${escapeHtml(s.prefs.lastBackupUrl)}" target="_blank" rel="noopener" class="commit-hash">${escapeHtml(s.prefs.lastBackupCommit || 'View on GitHub')}</a>`
        : escapeHtml(s.prefs.lastBackupCommit || '-');
    } else {
      $('bkLastBackup').textContent = 'Not yet';
      $('bkLastBackupLink').textContent = 'Run your first backup below';
    }

    // Remote select
    const remSel = $('bkRemoteSelect');
    remSel.innerHTML = '';
    for (const r of s.remotes || []) {
      const opt = document.createElement('option');
      opt.value = r.name;
      opt.textContent = `${r.name} (${r.url})`;
      if (r.name === (s.prefs?.remote || s.activeRemote)) opt.selected = true;
      remSel.appendChild(opt);
    }

    if (!$('bkScope').dataset.touched && s.prefs?.scope) {
      $('bkScope').value = s.prefs.scope;
    }
    if (!$('bkTargetBranch').dataset.touched && s.prefs?.branch !== undefined) {
      $('bkTargetBranch').value = s.prefs.branch;
    }
    if (!$('bkCreateTag').dataset.touched) {
      $('bkCreateTag').checked = Boolean(s.prefs?.createTag);
    }
    if (!$('bkCreateRelease').dataset.touched) {
      $('bkCreateRelease').checked = Boolean(s.prefs?.createReleaseWithUf2);
    }
    $('bkUf2SelectGroup').classList.toggle('hidden', !$('bkCreateRelease').checked);
    populateBackupUf2Options();

    // Changed files list
    const filesEl = $('bkChangedFilesList');
    filesEl.innerHTML = '';
    const files = s.changedFiles || [];
    if (!files.length) {
      filesEl.innerHTML = '<div class="empty-muted">Working tree is clean! No uncommitted local changes.</div>';
    } else {
      // Auto-select ergokeeb & studio files initially if empty
      if (backupState.selectedFiles.size === 0) {
        for (const f of files) {
          if (f.category === 'active_keyboard' || f.category === 'ergokeeb' || f.category === 'studio') {
            backupState.selectedFiles.add(f.path);
          }
        }
      }
      for (const f of files) {
        const row = document.createElement('label');
        row.className = 'changed-file-row';
        const stCls = f.status === '??' ? 'st-Q' : f.status === 'D' ? 'st-D' : f.status === 'A' ? 'st-A' : 'st-M';
        const checked = backupState.selectedFiles.has(f.path);
        row.innerHTML = `
          <input type="checkbox" class="bk-file-chk" ${checked ? 'checked' : ''} />
          <span class="file-status-tag ${stCls}">${escapeHtml(f.status)}</span>
          <span class="file-path-txt" title="${escapeHtml(f.path)}">${escapeHtml(f.path)}</span>
        `;
        row.querySelector('input').addEventListener('change', (e) => {
          if (e.target.checked) backupState.selectedFiles.add(f.path);
          else backupState.selectedFiles.delete(f.path);
        });
        filesEl.appendChild(row);
      }
    }

    // Recent commits list
    const commitsEl = $('bkCommitsList');
    commitsEl.innerHTML = '';
    for (const c of s.commits || []) {
      const row = document.createElement('div');
      row.className = 'commit-row';
      row.innerHTML = `
        <div style="min-width:0; flex:1;">
          <div class="commit-msg">${escapeHtml(c.subject)}</div>
          <div class="commit-meta">
            ${c.url ? `<a class="commit-hash" href="${escapeHtml(c.url)}" target="_blank" rel="noopener">${escapeHtml(c.shortHash)}</a>` : `<span class="mono">${escapeHtml(c.shortHash)}</span>`}
            · ${escapeHtml(c.author)} · ${escapeHtml(c.relDate)}
          </div>
        </div>
        <div class="inline-actions">
          <button class="btn btn-xs btn-secondary bk-inspect-btn">Inspect</button>
          <button class="btn btn-xs btn-ghost bk-restore-btn" title="Restore active keyboard folder from this commit">Restore KB</button>
        </div>
      `;
      row.querySelector('.bk-inspect-btn').addEventListener('click', async () => {
        try {
          const res = await api(`/api/backup/commit?hash=${encodeURIComponent(c.hash)}`);
          const box = $('bkCommitInspectBox');
          box.textContent = res.details;
          box.classList.remove('hidden');
        } catch (err) {
          showToast(err.message, 'error');
        }
      });
      row.querySelector('.bk-restore-btn').addEventListener('click', async () => {
        const kbPath = `keyboards/${Studio.keyboard}`;
        const ok = await window.studioConfirm(
          `Restore ${kbPath} from commit ${c.shortHash} ("${c.subject}")?\n\nThis overwrites working-tree files in ${kbPath} (you can review before committing).`,
          { title: 'Restore From GitHub Commit', confirmLabel: 'Restore', danger: true }
        );
        if (!ok) {
          return;
        }
        try {
          const res = await api('/api/backup/restore', {
            method: 'POST',
            body: JSON.stringify({ hash: c.hash, path: kbPath, keyboard: Studio.keyboard }),
          });
          backupState.status = res.status;
          renderBackupStatus();
          showToast(res.message, 'success');
        } catch (err) {
          showToast(err.message, 'error');
        }
      });
      commitsEl.appendChild(row);
    }

    // Snapshot tags list
    const tagsEl = $('bkTagsList');
    tagsEl.innerHTML = '';
    const tags = s.tags || [];
    if (!tags.length) {
      tagsEl.innerHTML = '<div class="empty-muted">No <code>backup-*</code> snapshot tags yet. Enable "Create Snapshot Tag" when backing up.</div>';
    } else {
      for (const t of tags) {
        const row = document.createElement('div');
        row.className = 'commit-row';
        row.innerHTML = `
          <span class="mono" style="font-size:12px;">${escapeHtml(t.name)}</span>
          ${t.url ? `<a class="btn btn-xs btn-secondary" href="${escapeHtml(t.url)}" target="_blank" rel="noopener">View</a>` : ''}
        `;
        tagsEl.appendChild(row);
      }
    }
  }

  async function loadBackup(silent = false) {
    try {
      backupState.status = await api(`/api/backup/status?keyboard=${encodeURIComponent(Studio.keyboard)}`);
      renderBackupStatus();
    } catch (err) {
      if (!silent) showToast(`GitHub status error: ${err.message}`, 'error');
    }
  }

  function bindBackupControls() {
    ['bkScope', 'bkTargetBranch', 'bkCreateTag', 'bkCreateRelease'].forEach((id) => {
      const el = $(id);
      if (el) el.addEventListener('change', () => { el.dataset.touched = '1'; });
    });

    $('bkCreateRelease').addEventListener('change', (e) => {
      $('bkUf2SelectGroup').classList.toggle('hidden', !e.target.checked);
      if (e.target.checked) {
        $('bkCreateTag').checked = true;
        populateBackupUf2Options();
      }
    });

    $('btnAutoCommitMsg').addEventListener('click', () => {
      const slug = Studio.keyboard.replace(/^ergokeeb\//, '');
      const stamp = new Date().toISOString().replace('T', ' ').slice(0, 16);
      $('bkCommitMsg').value = `backup(ergokeeb): ${slug} firmware & studio settings (${stamp})`;
    });

    $('btnRefreshBackup').addEventListener('click', () => loadBackup(false));

    $('btnFetchGitHub').addEventListener('click', async () => {
      const remote = $('bkRemoteSelect').value || 'origin';
      $('btnFetchGitHub').disabled = true;
      try {
        const res = await api('/api/backup/fetch', {
          method: 'POST',
          body: JSON.stringify({ remote, keyboard: Studio.keyboard }),
        });
        backupState.status = res.status;
        renderBackupStatus();
        showToast(`Fetched latest refs & tags from ${remote}.`, 'success');
      } catch (err) {
        showToast(err.message, 'error');
      } finally {
        $('btnFetchGitHub').disabled = false;
      }
    });

    $('btnSaveBackupPrefs').addEventListener('click', async () => {
      try {
        await api('/api/backup/prefs', {
          method: 'PUT',
          body: JSON.stringify({
            remote: $('bkRemoteSelect').value || 'origin',
            branch: $('bkTargetBranch').value.trim(),
            scope: $('bkScope').value,
            createTag: $('bkCreateTag').checked,
            createReleaseWithUf2: $('bkCreateRelease').checked,
          }),
        });
        showToast('Saved default GitHub backup settings.', 'success');
      } catch (err) {
        showToast(err.message, 'error');
      }
    });

    const selectByFilter = (predicate) => {
      backupState.selectedFiles.clear();
      for (const f of backupState.status?.changedFiles || []) {
        if (predicate(f)) backupState.selectedFiles.add(f.path);
      }
      $('bkScope').value = 'custom';
      $('bkScope').dataset.touched = '1';
      renderBackupStatus();
    };
    $('btnSelErgoKeeb').addEventListener('click', () => selectByFilter((f) => f.category !== 'other'));
    $('btnSelActiveKb').addEventListener('click', () => selectByFilter((f) => f.category === 'active_keyboard'));
    $('btnSelAllFiles').addEventListener('click', () => selectByFilter(() => true));
    $('btnSelNoneFiles').addEventListener('click', () => selectByFilter(() => false));

    $('btnRunBackup').addEventListener('click', async () => {
      if (backupState.running) return;
      const scope = $('bkScope').value;
      const remote = $('bkRemoteSelect').value || 'origin';
      const branch = $('bkTargetBranch').value.trim();
      const message = $('bkCommitMsg').value.trim();
      const createTag = $('bkCreateTag').checked;
      const createReleaseWithUf2 = $('bkCreateRelease').checked;
      const uf2Filename = $('bkUf2Select').value;

      if (scope === 'custom' && backupState.selectedFiles.size === 0) {
        return showToast('Check at least one file in Pending Local Changes.', 'error');
      }

      backupState.running = true;
      $('btnRunBackup').disabled = true;
      $('bkLogBox').innerHTML = '';
      $('bkResultBanner').classList.add('hidden');
      appendBackupLog(`Starting GitHub backup to ${remote}${branch ? '/' + branch : ''} (scope: ${scope})...`, 'meta');

      try {
        const res = await api('/api/backup/run', {
          method: 'POST',
          body: JSON.stringify({
            keyboard: Studio.keyboard,
            remote,
            branch,
            scope,
            files: Array.from(backupState.selectedFiles),
            message,
            createTag,
            createReleaseWithUf2,
            uf2Filename,
          }),
        });
        for (const entry of res.logs || []) {
          appendBackupLog(entry.text, entry.ok ? 'stdout' : 'error');
        }
        appendBackupLog('GitHub backup completed successfully!', 'success');

        const linkUrl = res.releaseUrl || res.commitUrl;
        const banner = $('bkResultBanner');
        banner.innerHTML = `
          <span>Backed up to <strong>${escapeHtml(res.remote)}/${escapeHtml(res.branch)}</strong> (${escapeHtml(res.shortHash || '')})${res.tagName ? ` · Tag: <code>${escapeHtml(res.tagName)}</code>` : ''}</span>
          ${linkUrl ? `<a href="${escapeHtml(linkUrl)}" target="_blank" rel="noopener">Open on GitHub →</a>` : ''}
        `;
        banner.classList.remove('hidden');

        backupState.selectedFiles.clear();
        backupState.status = res.status;
        $('bkCommitMsg').value = '';
        renderBackupStatus();
        showToast('Backup pushed to GitHub!', 'success');
      } catch (err) {
        appendBackupLog(`ERROR: ${err.message}`, 'error');
        showToast(err.message, 'error');
      } finally {
        backupState.running = false;
        $('btnRunBackup').disabled = false;
      }
    });
  }

  // Register hooks onto global Studio object
  window.addEventListener('DOMContentLoaded', () => {
    $('pinSideToggle').querySelectorAll('.seg-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        pinState.activeSide = btn.dataset.side;
        $('pinSideToggle').querySelectorAll('.seg-btn').forEach((b) => b.classList.toggle('active', b === btn));
        renderPinsUI();
      });
    });
    $('btnReloadPins').addEventListener('click', () => loadPins(false));
    $('btnSavePins').addEventListener('click', savePins);

    bindDisplayControls();
    bindLayoutControls();
    initTesterModule();
    bindBackupControls();

    Studio.hooks.loadPins = loadPins;
    Studio.hooks.loadDisplay = loadDisplay;
    Studio.hooks.loadLayout = loadLayout;
    Studio.hooks.loadBackup = loadBackup;
    Studio.hooks.onOpenTester = () => drawTrackballCanvas();
  });
})();
