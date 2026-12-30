// ErgoKeeb Public Configurator - Client-Side Custom Display Media Library
// Supports PNG/JPG/WebP/BMP/animated GIF decoding, Single / Slideshow / Per-Layer modes,
// OLED 128x32 cyan dithering + WebHID live streaming, C header export, and JSON Pack import/export.
(function (global) {
  const STORAGE_KEY = 'ergokeeb_cfg_display_v1';
  const MAX_FILE_BYTES = 5 * 1024 * 1024;
  const OLED_W = 128;
  const OLED_H = 32;
  const TFT_W = 172;
  const TFT_H = 320;
  const LIVE_MAX_FRAMES = 8;
  const LIVE_MAX_ITEMS = 8;

  const LAYER_NAMES = ['BASE', 'NAV', 'NUM', 'SYM', 'MOUSE', 'EXTRA', 'L6', 'L7'];

  const ctx = {
    hid: null,
    showToast: (m) => console.log(m),
    getState: () => ({}),
    pendingFiles: [],
    previewLayer: 0,
    slideIdx: 0,
    slideTimer: null,
    animTimer: null,
    animFrameIdx: 0,
    active: false,
    media: {
      displayType: 'oled', // oled | tft_lvgl
      playMode: 'single',  // single | slideshow | per_layer
      side: 'slave',       // slave | master | both
      slideIntervalMs: 5000,
      activeItemId: '',
      fallbackItemId: '',
      layerMap: {},
      items: [], // { id, name, width, height, frames, delays, isAnimated, bytes, oledBinsB64[], previewUrls[] }
    },
  };

  function $(id) {
    return document.getElementById(id);
  }

  function escapeHtml(s) {
    return String(s ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function bytesToBase64(bytes) {
    let bin = '';
    for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    return btoa(bin);
  }

  function base64ToBytes(b64) {
    const bin = atob(String(b64 || ''));
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }

  function loadPersisted() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (parsed && Array.isArray(parsed.items)) {
        ctx.media = { ...ctx.media, ...parsed };
      }
    } catch {
      // ignore corrupt storage
    }
  }

  function savePersisted() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(ctx.media));
    } catch {
      // Quota exceeded when many GIF frames stored; keep in memory cleanly
    }
  }

  function clearTimers() {
    if (ctx.slideTimer) {
      clearInterval(ctx.slideTimer);
      ctx.slideTimer = null;
    }
    if (ctx.animTimer) {
      clearTimeout(ctx.animTimer);
      ctx.animTimer = null;
    }
  }

  function fitDrawToCanvas(source, width, height, fitMode) {
    const c = document.createElement('canvas');
    c.width = width;
    c.height = height;
    const g = c.getContext('2d', { willReadFrequently: true });
    g.fillStyle = '#000000';
    g.fillRect(0, 0, width, height);

    const sw = source.displayWidth || source.naturalWidth || source.width;
    const sh = source.displayHeight || source.naturalHeight || source.height;
    if (!sw || !sh) return c;

    if (fitMode === 'stretch') {
      g.drawImage(source, 0, 0, width, height);
    } else if (fitMode === 'cover') {
      const scale = Math.max(width / sw, height / sh);
      const dw = sw * scale;
      const dh = sh * scale;
      g.drawImage(source, (width - dw) / 2, (height - dh) / 2, dw, dh);
    } else {
      const scale = Math.min(width / sw, height / sh);
      const dw = sw * scale;
      const dh = sh * scale;
      g.drawImage(source, (width - dw) / 2, (height - dh) / 2, dw, dh);
    }
    return c;
  }

  function convertCanvasToOled(canvas, ditherMode, threshold, invert) {
    const w = OLED_W;
    const h = OLED_H;
    const g = canvas.getContext('2d', { willReadFrequently: true });
    const imgData = g.getImageData(0, 0, w, h);
    const d = imgData.data;
    const lum = new Float32Array(w * h);

    for (let i = 0; i < w * h; i++) {
      let v = 0.299 * d[i * 4] + 0.587 * d[i * 4 + 1] + 0.114 * d[i * 4 + 2];
      if (invert) v = 255 - v;
      lum[i] = v;
    }

    const mono = new Uint8Array(w * h);
    if (ditherMode === 'floyd') {
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const idx = y * w + x;
          const oldP = lum[idx];
          const newP = oldP >= 128 ? 255 : 0;
          mono[idx] = newP ? 1 : 0;
          const err = oldP - newP;
          if (x + 1 < w) lum[idx + 1] += err * (7 / 16);
          if (y + 1 < h) {
            if (x > 0) lum[idx + w - 1] += err * (3 / 16);
            lum[idx + w] += err * (5 / 16);
            if (x + 1 < w) lum[idx + w + 1] += err * (1 / 16);
          }
        }
      }
    } else {
      const thr = Math.max(0, Math.min(255, Number(threshold) || 128));
      for (let i = 0; i < w * h; i++) mono[i] = lum[i] >= thr ? 1 : 0;
    }

    // Pack 512 bytes (4 vertical 8px pages * 128 cols)
    const packed = new Uint8Array(512);
    for (let page = 0; page < h / 8; page++) {
      for (let x = 0; x < w; x++) {
        let b = 0;
        for (let bit = 0; bit < 8; bit++) {
          if (mono[(page * 8 + bit) * w + x]) b |= 1 << bit;
        }
        packed[page * w + x] = b;
      }
    }

    // Render cyan-on-black preview
    const pc = document.createElement('canvas');
    pc.width = w;
    pc.height = h;
    const pg = pc.getContext('2d');
    const pImg = pg.createImageData(w, h);
    for (let i = 0; i < w * h; i++) {
      if (mono[i]) {
        pImg.data[i * 4 + 0] = 103;
        pImg.data[i * 4 + 1] = 232;
        pImg.data[i * 4 + 2] = 249;
        pImg.data[i * 4 + 3] = 255;
      } else {
        pImg.data[i * 4 + 0] = 2;
        pImg.data[i * 4 + 1] = 4;
        pImg.data[i * 4 + 2] = 8;
        pImg.data[i * 4 + 3] = 255;
      }
    }
    pg.putImageData(pImg, 0, 0);
    return { packed, previewUrl: pc.toDataURL('image/png') };
  }

  async function decodeFramesFromFile(file, maxFrames, delayOverride) {
    const isAnimType = /image\/(gif|webp)/i.test(file.type) || /\.(gif|webp)$/i.test(file.name);
    if (isAnimType && typeof global.ImageDecoder === 'function') {
      try {
        const buf = await file.arrayBuffer();
        const dec = new global.ImageDecoder({ data: buf, type: file.type || 'image/gif' });
        await dec.tracks.ready;
        const track = dec.tracks.selectedTrack;
        const total = Math.max(1, track?.frameCount || 1);
        const target = Math.min(total, maxFrames);
        const step = total / target;
        const out = [];
        for (let i = 0; i < target; i++) {
          const idx = Math.min(total - 1, Math.round(i * step));
          const { image } = await dec.decode({ frameIndex: idx });
          const rawDur = image.duration ? Math.round(image.duration / 1000) : 100;
          const dur = delayOverride > 0
            ? Math.max(30, delayOverride)
            : Math.max(30, Math.min(5000, Math.round(rawDur * (total / target))));
          const tmp = document.createElement('canvas');
          tmp.width = image.displayWidth;
          tmp.height = image.displayHeight;
          tmp.getContext('2d').drawImage(image, 0, 0);
          image.close();
          out.push({ canvas: tmp, delay: dur });
        }
        dec.close();
        if (out.length) return out;
      } catch {
        // fallback to static <img> decode below
      }
    }

    const url = URL.createObjectURL(file);
    try {
      const img = await new Promise((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error(`Could not decode "${file.name}".`));
        el.src = url;
      });
      return [{ canvas: img, delay: delayOverride > 0 ? Math.max(30, delayOverride) : 100 }];
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  async function processFileToItem(file, opts) {
    const rawFrames = await decodeFramesFromFile(file, opts.maxFrames, opts.delayOverride);
    const isTft = opts.displayType === 'tft_lvgl';
    const w = isTft ? TFT_W : OLED_W;
    const h = isTft ? TFT_H : OLED_H;

    const oledBinsB64 = [];
    const previewUrls = [];
    const delays = [];

    for (const fr of rawFrames) {
      const resized = fitDrawToCanvas(fr.canvas, w, h, opts.fit);
      if (isTft) {
        previewUrls.push(resized.toDataURL('image/png'));
      } else {
        const conv = convertCanvasToOled(resized, opts.dither, opts.threshold, opts.invert);
        oledBinsB64.push(bytesToBase64(conv.packed));
        previewUrls.push(conv.previewUrl);
      }
      delays.push(fr.delay);
    }

    return {
      id: `cm_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
      name: file.name,
      mode: isTft ? 'tft_lvgl' : 'oled',
      width: w,
      height: h,
      frames: previewUrls.length,
      delays,
      isAnimated: previewUrls.length > 1,
      bytes: isTft ? previewUrls.length * w * h * 2 : oledBinsB64.length * 512,
      oledBinsB64,
      previewUrls,
    };
  }

  function resolveCurrentItem() {
    const items = ctx.media.items || [];
    if (!items.length) return null;
    if (ctx.media.playMode === 'slideshow') {
      return items[ctx.slideIdx % items.length] || null;
    }
    if (ctx.media.playMode === 'per_layer') {
      const mapped = ctx.media.layerMap?.[String(ctx.previewLayer)];
      if (mapped) {
        const hit = items.find((x) => x.id === mapped);
        if (hit) return hit;
      }
      if (ctx.media.fallbackItemId) {
        return items.find((x) => x.id === ctx.media.fallbackItemId) || null;
      }
      return null;
    }
    return items.find((x) => x.id === ctx.media.activeItemId) || items[0] || null;
  }

  function renderPreview() {
    const mEl = $('cfgOledPreviewMaster');
    const sEl = $('cfgOledPreviewSlave');
    if (!mEl || !sEl) return;

    const isTft = ctx.media.displayType === 'tft_lvgl';
    const items = ctx.media.items || [];
    const item = resolveCurrentItem();
    const frameUrl = item?.previewUrls?.[ctx.animFrameIdx % Math.max(1, item.previewUrls.length)] || null;
    const showOnMaster = Boolean(frameUrl && (ctx.media.side === 'master' || ctx.media.side === 'both'));
    const showOnSlave = Boolean(frameUrl && (ctx.media.side === 'slave' || ctx.media.side === 'both'));

    const ctrlBar = $('cfgDispPreviewControls');
    const lyrWrap = $('cfgDispPreviewLayerWrap');
    const sldWrap = $('cfgDispPreviewSlideWrap');
    const showLyr = items.length > 0 && ctx.media.playMode === 'per_layer';
    const showSld = items.length > 0 && ctx.media.playMode === 'slideshow';
    ctrlBar?.classList.toggle('hidden', !showLyr && !showSld);
    lyrWrap?.classList.toggle('hidden', !showLyr);
    sldWrap?.classList.toggle('hidden', !showSld);

    if (showLyr && $('cfgDispPreviewLayerPills')) {
      const p = $('cfgDispPreviewLayerPills');
      p.innerHTML = '';
      const count = Math.max(6, Math.min(8, ctx.getState().layerCount || 6));
      for (let i = 0; i < count; i++) {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = `sim-layer-pill ${ctx.previewLayer === i ? 'active' : ''}`;
        b.textContent = `L${i}`;
        b.addEventListener('click', () => {
          ctx.previewLayer = i;
          ctx.animFrameIdx = 0;
          renderPreview();
          scheduleTimers();
        });
        p.appendChild(b);
      }
    }
    if (showSld && $('cfgDispPreviewSlideInfo')) {
      const idx = (ctx.slideIdx % items.length) + 1;
      $('cfgDispPreviewSlideInfo').textContent = `Slide ${idx} / ${items.length} · ${((ctx.media.slideIntervalMs || 5000) / 1000).toFixed(1)}s`;
    }

    const lName = LAYER_NAMES[showLyr ? ctx.previewLayer : 0] || 'BASE';
    if (isTft) {
      if (showOnMaster) {
        mEl.className = 'oled-screen tft-mode has-media';
        mEl.innerHTML = `<img class="tft-media-img" src="${frameUrl}" alt="TFT Master Preview" />`;
      } else {
        mEl.className = 'oled-screen tft-mode';
        mEl.innerHTML = `<div style="text-align:center;font-weight:700;color:#67e8f9;">ERGOKEEB</div><div class="tft-layer-pill">${showLyr ? ctx.previewLayer : 0} ${lName}</div><div class="tft-wpm-ring"><strong>78</strong><span style="color:#64748b">WPM</span></div><div style="text-align:center;font-size:11px;color:#94a3b8;">172×320 ST7789</div>`;
      }
      if (showOnSlave) {
        sEl.className = 'oled-screen tft-mode has-media';
        sEl.innerHTML = `<img class="tft-media-img" src="${frameUrl}" alt="TFT Slave Preview" />`;
      } else {
        sEl.className = 'oled-screen tft-mode';
        sEl.innerHTML = `<div style="text-align:center;font-weight:700;color:#10b981;margin-top:24px;">ERGOKEEB</div><div style="text-align:center;font-size:12px;color:#cbd5e1;">Custom Display</div><div style="text-align:center;font-size:11px;color:#64748b;">ST7789 TFT LCD</div>`;
      }
      return;
    }

    if (showOnMaster) {
      mEl.className = 'oled-screen has-media';
      mEl.innerHTML = `<img class="oled-media-img" src="${frameUrl}" alt="OLED Master Preview" />`;
    } else {
      mEl.className = 'oled-screen';
      mEl.textContent = `ERGOKEEB\nLYR: ${lName}\nL:SCRL C:1000\nSFT --- ALT ---`;
    }
    if (showOnSlave) {
      sEl.className = 'oled-screen has-media';
      sEl.innerHTML = `<img class="oled-media-img" src="${frameUrl}" alt="OLED Slave Preview" />`;
    } else {
      sEl.className = 'oled-screen';
      sEl.textContent = 'ERGOKEEB\nCustom Split\nOLED 128x32\nAM: ON';
    }
  }

  function scheduleTimers() {
    clearTimers();
    if (!ctx.active) return;
    const items = ctx.media.items || [];
    if (ctx.media.playMode === 'slideshow' && items.length > 1) {
      const ms = Math.max(800, Math.min(60000, Number(ctx.media.slideIntervalMs) || 5000));
      ctx.slideTimer = setInterval(() => {
        if (!ctx.active) return;
        ctx.slideIdx = (ctx.slideIdx + 1) % items.length;
        ctx.animFrameIdx = 0;
        renderPreview();
      }, ms);
    }
    const tickAnim = () => {
      if (!ctx.active) return;
      const item = resolveCurrentItem();
      if (item && item.frames > 1) {
        ctx.animFrameIdx = (ctx.animFrameIdx + 1) % item.frames;
        renderPreview();
        const dly = Math.max(40, Number(item.delays?.[ctx.animFrameIdx] || 120));
        ctx.animTimer = setTimeout(tickAnim, dly);
      }
    };
    const cur = resolveCurrentItem();
    if (cur && cur.frames > 1) {
      ctx.animTimer = setTimeout(tickAnim, Math.max(40, Number(cur.delays?.[0] || 120)));
    }
  }

  function buildOledMediaHeaderC() {
    const m = ctx.media;
    const items = (m.items || []).filter((it) => it.oledBinsB64 && it.oledBinsB64.length > 0);
    if (!items.length) return '';

    const allFrames = [];
    const allDelays = [];
    const itemStarts = [];
    const itemCounts = [];
    for (const it of items) {
      itemStarts.push(allFrames.length);
      itemCounts.push(it.oledBinsB64.length);
      for (let i = 0; i < it.oledBinsB64.length; i++) {
        allFrames.push(base64ToBytes(it.oledBinsB64[i]));
        allDelays.push(Math.max(30, Math.min(5000, Math.round(Number(it.delays?.[i] || 100)))));
      }
    }

    const idToIdx = new Map(items.map((it, idx) => [it.id, idx]));
    const sideCode = m.side === 'master' ? 1 : (m.side === 'both' ? 2 : 0);
    const modeCode = m.playMode === 'slideshow' ? 1 : (m.playMode === 'per_layer' ? 2 : 0);
    const activeIdx = idToIdx.has(m.activeItemId) ? idToIdx.get(m.activeItemId) : 0;
    const fbIdx = idToIdx.has(m.fallbackItemId) ? idToIdx.get(m.fallbackItemId) : -1;
    const slots = [];
    for (let l = 0; l < 8; l++) {
      const mid = m.layerMap?.[String(l)];
      slots.push(idToIdx.has(mid) ? idToIdx.get(mid) : -1);
    }

    const lines = [
      '// Generated by config.ergokeeb.com (Custom Display Media Library)',
      '#pragma once',
      '',
      '#define ERGOKEEB_OLED_MEDIA_ENABLED 1',
      `#define ERGOKEEB_OLED_MEDIA_SIDE ${sideCode} // 0=slave, 1=master, 2=both`,
      `#define ERGOKEEB_OLED_MEDIA_MODE ${modeCode} // 0=single, 1=slideshow, 2=per_layer`,
      `#define ERGOKEEB_OLED_MEDIA_SLIDE_MS ${Math.max(500, Math.min(60000, Number(m.slideIntervalMs || 5000)))}U`,
      `#define ERGOKEEB_OLED_MEDIA_ITEM_COUNT ${items.length}`,
      `#define ERGOKEEB_OLED_MEDIA_ACTIVE_ITEM ${activeIdx}`,
      `#define ERGOKEEB_OLED_MEDIA_FALLBACK_ITEM ${fbIdx}`,
      `#define ERGOKEEB_OLED_MEDIA_TOTAL_FRAMES ${allFrames.length}`,
      '',
      '#if defined(OLED_ENABLE)',
      `static const uint16_t PROGMEM ergokeeb_oled_item_start[${items.length}] = { ${itemStarts.join(', ')} };`,
      `static const uint16_t PROGMEM ergokeeb_oled_item_count[${items.length}] = { ${itemCounts.join(', ')} };`,
      `static const int8_t   PROGMEM ergokeeb_oled_layer_map[8] = { ${slots.join(', ')} };`,
      `static const uint16_t PROGMEM ergokeeb_oled_frame_delays[${allFrames.length}] = { ${allDelays.join(', ')} };`,
      `static const char PROGMEM ergokeeb_oled_frames[${allFrames.length}][512] = {`,
    ];
    for (let f = 0; f < allFrames.length; f++) {
      lines.push(`    { // Frame ${f}`);
      const buf = allFrames[f];
      for (let off = 0; off < buf.length; off += 16) {
        const row = [];
        for (let j = off; j < Math.min(off + 16, buf.length); j++) {
          row.push(`0x${buf[j].toString(16).toUpperCase().padStart(2, '0')}`);
        }
        lines.push(`        ${row.join(', ')},`);
      }
      lines.push('    },');
    }
    lines.push(
      '};',
      '',
      'static inline bool ergokeeb_oled_render_media(uint8_t active_layer) {',
      '    static int8_t s_ek_last = -1; static uint16_t s_ek_off = 0; static uint32_t s_ek_at = 0;',
      '    static uint8_t s_ek_slide = 0; static uint32_t s_ek_st = 0;',
      '    int8_t target = ERGOKEEB_OLED_MEDIA_ACTIVE_ITEM;',
      '#if ERGOKEEB_OLED_MEDIA_MODE == 1',
      '    if (s_ek_st == 0) s_ek_st = timer_read32();',
      '    if (ERGOKEEB_OLED_MEDIA_ITEM_COUNT > 1 && timer_elapsed32(s_ek_st) >= ERGOKEEB_OLED_MEDIA_SLIDE_MS) {',
      '        s_ek_st = timer_read32(); s_ek_slide = (uint8_t)((s_ek_slide + 1) % ERGOKEEB_OLED_MEDIA_ITEM_COUNT);',
      '    }',
      '    target = (int8_t)s_ek_slide;',
      '#elif ERGOKEEB_OLED_MEDIA_MODE == 2',
      '    int8_t mapped = (active_layer < 8) ? (int8_t)pgm_read_byte(&ergokeeb_oled_layer_map[active_layer]) : -1;',
      '    target = (mapped >= 0) ? mapped : (int8_t)ERGOKEEB_OLED_MEDIA_FALLBACK_ITEM;',
      '#else',
      '    (void)active_layer;',
      '#endif',
      '    if (target < 0 || target >= ERGOKEEB_OLED_MEDIA_ITEM_COUNT) { s_ek_last = -1; return false; }',
      '    uint16_t start = pgm_read_word(&ergokeeb_oled_item_start[target]);',
      '    uint16_t count = pgm_read_word(&ergokeeb_oled_item_count[target]);',
      '    if (target != s_ek_last) { s_ek_last = target; s_ek_off = 0; s_ek_at = timer_read32(); }',
      '    else if (count > 1 && timer_elapsed32(s_ek_at) >= pgm_read_word(&ergokeeb_oled_frame_delays[start + s_ek_off])) {',
      '        s_ek_at = timer_read32(); s_ek_off = (uint16_t)((s_ek_off + 1) % count);',
      '    }',
      '    oled_write_raw_P(ergokeeb_oled_frames[start + s_ek_off], 512);',
      '    return true;',
      '}',
      '#endif // OLED_ENABLE',
      ''
    );
    return lines.join('\n');
  }

  function updateConnectionBanner() {
    const banner = $('cfgDisplayStatusBanner');
    const st = ctx.getState();
    const canLive = Boolean(ctx.hid?.connected && st.hasTrackballHid && st.hasLiveOled);
    if ($('btnCfgDispSendLive')) $('btnCfgDispSendLive').disabled = !canLive || !(ctx.media.items || []).some((it) => it.oledBinsB64?.length);
    if ($('btnCfgDispClearLive')) $('btnCfgDispClearLive').disabled = !canLive;
    if (!banner) return;
    if (canLive) {
      banner.className = 'banner banner-ok';
      banner.innerHTML = '<span><strong>Live WebHID OLED Ready!</strong> Stream up to 8 frames (single, slideshow, or per-layer) directly to your connected keyboard OLED — or export <code>ergokeeb_oled_media.h</code> for unlimited flash frames.</span>';
    } else if (ctx.hid?.connected) {
      banner.className = 'banner banner-warn';
      banner.innerHTML = '<span><strong>Connected keyboard does not advertise Live WebHID OLED streaming.</strong> You can still design &amp; preview your slideshow/per-layer setup here, download <code>ergokeeb_oled_media.h</code>, or export a Display Pack JSON for ErgoKeeb Firmware Studio (TFT &amp; OLED).</span>';
    } else {
      banner.className = 'banner banner-info';
      banner.innerHTML = '<span><strong>Demo / Offline Display Studio:</strong> Upload images or animated GIFs to preview Single, Slideshow, and Per-Layer modes. Connect an OLED ErgoKeeb with Live Display firmware to stream instantly over USB-C, or export <code>ergokeeb_oled_media.h</code> / Pack JSON.</span>';
    }
  }

  function renderAll() {
    const m = ctx.media;
    const items = m.items || [];
    const isTft = m.displayType === 'tft_lvgl';

    if ($('cfgDispType')) $('cfgDispType').value = m.displayType;
    if ($('cfgDispPlayMode')) $('cfgDispPlayMode').value = m.playMode;
    if ($('cfgDispSide')) $('cfgDispSide').value = m.side;
    if ($('cfgDispSlideMs')) $('cfgDispSlideMs').value = m.slideIntervalMs;
    $('cfgDispSlideMsGroup')?.classList.toggle('hidden', m.playMode !== 'slideshow');
    $('cfgDispFallbackGroup')?.classList.toggle('hidden', m.playMode !== 'per_layer');
    $('cfgDispLayerMapSection')?.classList.toggle('hidden', m.playMode !== 'per_layer');
    $('cfgDispOledOpts')?.classList.toggle('hidden', isTft);

    const totalFrames = items.reduce((a, x) => a + (x.oledBinsB64?.length || 0), 0);
    const totalKb = items.reduce((a, x) => a + (x.bytes || 0), 0) / 1024;
    if ($('cfgDispBadge')) {
      if (!items.length) {
        $('cfgDispBadge').textContent = '0 ITEMS';
        $('cfgDispBadge').className = 'pill pill-violet';
      } else {
        const tag = m.playMode === 'slideshow' ? 'SLIDESHOW' : m.playMode === 'per_layer' ? 'PER-LAYER' : 'SINGLE';
        $('cfgDispBadge').textContent = `${tag} · ${items.length} ITEM${items.length === 1 ? '' : 'S'}`;
        $('cfgDispBadge').className = 'pill pill-emerald';
      }
    }
    if ($('cfgDispBudgetInfo')) {
      $('cfgDispBudgetInfo').textContent = isTft
        ? `${totalKb.toFixed(1)} KB est. · Use Studio for QGF TFT flash`
        : `${totalFrames}/${LIVE_MAX_FRAMES} live OLED frames · ${totalKb.toFixed(1)} KB`;
    }

    const fbSel = $('cfgDispFallbackId');
    if (fbSel) {
      fbSel.innerHTML = '<option value="">Normal Text / HUD</option>';
      items.forEach((it, idx) => {
        const opt = document.createElement('option');
        opt.value = it.id;
        opt.textContent = `#${idx + 1} ${it.name}`;
        if (it.id === m.fallbackItemId) opt.selected = true;
        fbSel.appendChild(opt);
      });
    }

    // Library grid
    const lib = $('cfgDispLibrary');
    if (lib) {
      lib.innerHTML = '';
      if (!items.length) {
        lib.innerHTML = '<div class="empty-note" style="grid-column:1 / -1;margin:0;">No images/GIFs yet. Drop one or more files above and click <strong>Add to Library</strong>.</div>';
      } else {
        items.forEach((it, idx) => {
          const isAct = m.playMode === 'single' && it.id === m.activeItemId;
          const card = document.createElement('div');
          card.className = `media-lib-item ${isAct ? 'active' : ''}`;
          card.innerHTML = `
            <div class="media-lib-thumb"><img src="${it.previewUrls?.[0] || ''}" alt="${escapeHtml(it.name)}" /></div>
            <div class="media-lib-name" title="${escapeHtml(it.name)}">#${idx + 1} ${escapeHtml(it.name)}</div>
            <div class="media-lib-meta">${it.isAnimated ? `GIF ${it.frames}F` : 'IMG'} · ${it.width}×${it.height} · ${((it.bytes || 0) / 1024).toFixed(1)} KB</div>
            <div class="media-lib-actions">
              <button type="button" class="btn btn-xs ${isAct ? 'btn-emerald' : 'btn-secondary'} cd-use">${isAct ? 'Active' : 'Use'}</button>
              <button type="button" class="btn btn-xs btn-ghost cd-up" ${idx === 0 ? 'disabled' : ''}>↑</button>
              <button type="button" class="btn btn-xs btn-ghost cd-down" ${idx === items.length - 1 ? 'disabled' : ''}>↓</button>
              <button type="button" class="btn btn-xs btn-danger cd-del">×</button>
            </div>
          `;
          card.querySelector('.cd-use').addEventListener('click', () => {
            ctx.media.activeItemId = it.id;
            ctx.media.playMode = 'single';
            ctx.animFrameIdx = 0;
            savePersisted();
            renderAll();
          });
          card.querySelector('.cd-up').addEventListener('click', () => {
            [items[idx - 1], items[idx]] = [items[idx], items[idx - 1]];
            savePersisted();
            renderAll();
          });
          card.querySelector('.cd-down').addEventListener('click', () => {
            [items[idx + 1], items[idx]] = [items[idx], items[idx + 1]];
            savePersisted();
            renderAll();
          });
          card.querySelector('.cd-del').addEventListener('click', () => {
            ctx.media.items = items.filter((x) => x.id !== it.id);
            for (const k of Object.keys(ctx.media.layerMap)) {
              if (ctx.media.layerMap[k] === it.id) delete ctx.media.layerMap[k];
            }
            if (ctx.media.activeItemId === it.id) ctx.media.activeItemId = ctx.media.items[0]?.id || '';
            if (ctx.media.fallbackItemId === it.id) ctx.media.fallbackItemId = '';
            savePersisted();
            renderAll();
          });
          lib.appendChild(card);
        });
      }
    }

    // Per-layer mapping grid
    const lm = $('cfgDispLayerMapGrid');
    if (lm) {
      lm.innerHTML = '';
      const count = Math.max(6, Math.min(8, ctx.getState().layerCount || 6));
      for (let l = 0; l < count; l++) {
        const row = document.createElement('div');
        row.className = 'media-layer-row';
        const curVal = m.layerMap?.[String(l)] || '';
        row.innerHTML = `
          <label>L${l} ${LAYER_NAMES[l] || ''}</label>
          <select data-layer="${l}">
            <option value="">${m.fallbackItemId ? '(Fallback Image)' : 'Normal Text / HUD'}</option>
            ${items.map((it, idx) => `<option value="${escapeHtml(it.id)}" ${curVal === it.id ? 'selected' : ''}>#${idx + 1} ${escapeHtml(it.name)}</option>`).join('')}
          </select>
        `;
        row.querySelector('select').addEventListener('change', (e) => {
          if (e.target.value) ctx.media.layerMap[String(l)] = e.target.value;
          else delete ctx.media.layerMap[String(l)];
          ctx.previewLayer = l;
          ctx.animFrameIdx = 0;
          savePersisted();
          renderPreview();
          scheduleTimers();
        });
        lm.appendChild(row);
      }
    }

    if ($('btnCfgDispExportH')) $('btnCfgDispExportH').disabled = !items.some((x) => x.oledBinsB64?.length);
    if ($('btnCfgDispClearAll')) $('btnCfgDispClearAll').disabled = !items.length;
    updateConnectionBanner();
    renderPreview();
    scheduleTimers();
  }

  function bindEvents() {
    $('cfgDispType')?.addEventListener('change', (e) => { ctx.media.displayType = e.target.value; savePersisted(); renderAll(); });
    $('cfgDispPlayMode')?.addEventListener('change', (e) => { ctx.media.playMode = e.target.value; ctx.slideIdx = 0; ctx.animFrameIdx = 0; savePersisted(); renderAll(); });
    $('cfgDispSide')?.addEventListener('change', (e) => { ctx.media.side = e.target.value; savePersisted(); renderAll(); });
    $('cfgDispSlideMs')?.addEventListener('input', (e) => { ctx.media.slideIntervalMs = Math.max(500, Math.min(60000, Number(e.target.value) || 5000)); savePersisted(); scheduleTimers(); renderPreview(); });
    $('cfgDispFallbackId')?.addEventListener('change', (e) => { ctx.media.fallbackItemId = e.target.value; savePersisted(); renderAll(); });
    $('btnCfgDispNextSlide')?.addEventListener('click', () => {
      if (!ctx.media.items.length) return;
      ctx.slideIdx = (ctx.slideIdx + 1) % ctx.media.items.length;
      ctx.animFrameIdx = 0;
      renderPreview();
      scheduleTimers();
    });

    const stageFiles = (list) => {
      const files = Array.from(list || []).filter((f) => f && f.size <= MAX_FILE_BYTES);
      ctx.pendingFiles = files;
      if ($('cfgDispFileInfo')) {
        $('cfgDispFileInfo').textContent = files.length
          ? `Selected ${files.length} file(s) — click Add to Library`
          : 'Max 5 MB each · Supports PNG, JPG, WebP, BMP, animated GIF (multi-select enabled)';
      }
      if ($('btnCfgDispAdd')) $('btnCfgDispAdd').disabled = !files.length;
    };

    $('cfgDispFileInput')?.addEventListener('change', (e) => stageFiles(e.target.files));
    const dz = $('cfgDispDropzone');
    if (dz) {
      dz.addEventListener('dragover', (e) => { e.preventDefault(); dz.classList.add('dragover'); });
      dz.addEventListener('dragleave', () => dz.classList.remove('dragover'));
      dz.addEventListener('drop', (e) => { e.preventDefault(); dz.classList.remove('dragover'); stageFiles(e.dataTransfer?.files); });
    }

    $('btnCfgDispAdd')?.addEventListener('click', async () => {
      if (!ctx.pendingFiles.length) return;
      const btn = $('btnCfgDispAdd');
      btn.disabled = true;
      const opts = {
        displayType: $('cfgDispType')?.value || 'oled',
        fit: $('cfgDispFit')?.value || 'contain',
        maxFrames: Math.max(1, Math.min(24, Number($('cfgDispMaxFrames')?.value || 8))),
        delayOverride: Math.max(0, Number($('cfgDispDelayOverride')?.value || 0)),
        dither: $('cfgDispDither')?.value || 'floyd',
        threshold: Number($('cfgDispThreshold')?.value || 128),
        invert: Boolean($('cfgDispInvert')?.checked),
      };
      try {
        for (const f of ctx.pendingFiles) {
          const item = await processFileToItem(f, opts);
          ctx.media.items.push(item);
          if (!ctx.media.activeItemId) ctx.media.activeItemId = item.id;
        }
        ctx.pendingFiles = [];
        if ($('cfgDispFileInput')) $('cfgDispFileInput').value = '';
        if ($('cfgDispFileInfo')) $('cfgDispFileInfo').textContent = 'Added to library! Send Live to Keyboard or Export.';
        savePersisted();
        renderAll();
        ctx.showToast('Converted and added image/GIF to Display Library!', 'success');
      } catch (err) {
        ctx.showToast(`Image conversion failed: ${err.message}`, 'error');
      } finally {
        btn.disabled = !ctx.pendingFiles.length;
      }
    });

    $('btnCfgDispSendLive')?.addEventListener('click', async () => {
      const oledItems = (ctx.media.items || []).filter((it) => it.oledBinsB64?.length).slice(0, LIVE_MAX_ITEMS);
      if (!oledItems.length) return ctx.showToast('Add at least one OLED image/GIF first.', 'error');
      const frames = [];
      const delays = [];
      const itemStart = [];
      const itemFrames = [];
      const includedItems = [];

      for (const it of oledItems) {
        if (frames.length >= LIVE_MAX_FRAMES) break;
        const start = frames.length;
        const take = Math.min(it.oledBinsB64.length, LIVE_MAX_FRAMES - frames.length);
        for (let i = 0; i < take; i++) {
          frames.push(base64ToBytes(it.oledBinsB64[i]));
          delays.push(it.delays?.[i] || 100);
        }
        itemStart.push(start);
        itemFrames.push(take);
        includedItems.push(it);
      }

      const idToIdx = new Map(includedItems.map((it, idx) => [it.id, idx]));
      const layerMap = [];
      for (let l = 0; l < 8; l++) {
        const mid = ctx.media.layerMap?.[String(l)];
        layerMap.push(idToIdx.has(mid) ? idToIdx.get(mid) : -1);
      }

      const btn = $('btnCfgDispSendLive');
      const prev = btn.textContent;
      btn.disabled = true;
      try {
        await ctx.hid.sendLiveOledMedia(
          {
            enabled: true,
            playMode: ctx.media.playMode,
            side: ctx.media.side,
            slideIntervalMs: ctx.media.slideIntervalMs,
            itemCount: includedItems.length,
            activeItemIdx: idToIdx.get(ctx.media.activeItemId) ?? 0,
            fallbackItemIdx: idToIdx.get(ctx.media.fallbackItemId) ?? -1,
            layerMap,
            itemStart,
            itemFrames,
            frames,
            delays,
          },
          (done, total) => { btn.textContent = `Streaming ${Math.round((done / total) * 100)}%…`; }
        );
        ctx.showToast(`Streamed ${frames.length} frame(s) across ${includedItems.length} item(s) live to OLED!`, 'success');
        window.ErgoKeebAnalytics?.trackFeature('display_live_push', { mode: ctx.media.playMode, items: includedItems.length, frames: frames.length });
      } catch (err) {
        ctx.showToast(`Live OLED stream failed: ${err.message}`, 'error');
      } finally {
        btn.textContent = prev;
        updateConnectionBanner();
      }
    });

    $('btnCfgDispClearLive')?.addEventListener('click', async () => {
      try {
        await ctx.hid.clearLiveOledMedia();
        ctx.showToast('Cleared live image/GIF from keyboard OLED.', 'info');
        window.ErgoKeebAnalytics?.trackFeature('display_clear_live');
      } catch (err) {
        ctx.showToast(err.message, 'error');
      }
    });

    $('btnCfgDispExportH')?.addEventListener('click', () => {
      const hdr = buildOledMediaHeaderC();
      if (!hdr) return ctx.showToast('No OLED items in library.', 'error');
      const blob = new Blob([hdr], { type: 'text/plain;charset=utf-8' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'ergokeeb_oled_media.h';
      a.click();
      URL.revokeObjectURL(a.href);
      ctx.showToast('Downloaded ergokeeb_oled_media.h!', 'success');
      window.ErgoKeebAnalytics?.trackFeature('display_export_header', { mode: ctx.media.playMode, items: (ctx.media.items || []).length });
    });

    $('btnCfgDispExportJson')?.addEventListener('click', () => {
      const blob = new Blob([JSON.stringify(ctx.media, null, 2)], { type: 'application/json' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'ergokeeb-display-pack.json';
      a.click();
      URL.revokeObjectURL(a.href);
    });

    $('btnCfgDispImportJson')?.addEventListener('click', () => $('cfgDispImportInput')?.click());
    $('cfgDispImportInput')?.addEventListener('change', async (e) => {
      const f = e.target.files?.[0];
      if (!f) return;
      try {
        const parsed = JSON.parse(await f.text());
        if (!parsed || !Array.isArray(parsed.items)) throw new Error('Invalid display pack JSON.');
        ctx.media = { ...ctx.media, ...parsed };
        savePersisted();
        renderAll();
        ctx.showToast(`Imported ${parsed.items.length} display item(s)!`, 'success');
      } catch (err) {
        ctx.showToast(`Import failed: ${err.message}`, 'error');
      } finally {
        e.target.value = '';
      }
    });

    $('btnCfgDispClearAll')?.addEventListener('click', () => {
      ctx.media.items = [];
      ctx.media.layerMap = {};
      ctx.media.activeItemId = '';
      ctx.media.fallbackItemId = '';
      ctx.slideIdx = 0;
      ctx.animFrameIdx = 0;
      savePersisted();
      renderAll();
      ctx.showToast('Cleared Display Media Library.', 'info');
    });
  }

  global.ErgoKeebDisplayUI = {
    init(opts) {
      ctx.hid = opts.hid;
      ctx.showToast = opts.showToast || ctx.showToast;
      ctx.getState = opts.getState || ctx.getState;
      loadPersisted();
      bindEvents();
      renderAll();
    },
    onConnectionChange() {
      updateConnectionBanner();
    },
    onTabActivated() {
      ctx.active = true;
      renderAll();
    },
    onTabDeactivated() {
      ctx.active = false;
      clearTimers();
    },
  };
})(window);
