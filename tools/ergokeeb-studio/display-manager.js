// ErgoKeeb Firmware Studio - Display Content & Multi-Media Manager (OLED SSD1306 & TFT LVGL)
const fs = require('fs');
const path = require('path');
const { execFile } = require('child_process');
const { loadOrSynthesizeSettings } = require('./keyboard-manager');

const QMK_MSYS_BASH = 'C:\\QMK_MSYS\\usr\\bin\\bash.exe';
const CONVERTER_SCRIPT = path.join(__dirname, 'display-media-converter.py');
const MAX_MEDIA_BYTES = 5 * 1024 * 1024; // 5 MB
const LAYER_MAP_SLOTS = 8;

function toMsysPath(winPath) {
    return String(winPath || '')
        .replace(/\\/g, '/')
        .replace(/^([a-zA-Z]):\//, (_, drv) => `/${drv.toLowerCase()}/`);
}

function shellQuote(s) {
    return `'${String(s || '').replace(/'/g, `'\\''`)}'`;
}

function runMsysCommand(repoRoot, bashCmd, timeoutMs = 120000) {
    return new Promise((resolve, reject) => {
        execFile(
            QMK_MSYS_BASH,
            ['-lc', bashCmd],
            {
                cwd: repoRoot,
                env: { ...process.env, MSYSTEM: 'MINGW64' },
                timeout: timeoutMs,
                maxBuffer: 8 * 1024 * 1024,
                windowsHide: true,
            },
            (err, stdout, stderr) => {
                if (err) {
                    const detail = String(stderr || stdout || err.message || '').trim();
                    return reject(new Error(detail || err.message));
                }
                resolve({ stdout: String(stdout || ''), stderr: String(stderr || '') });
            }
        );
    });
}

function escapeCString(str, maxLen = 21) {
    return String(str || '')
        .replace(/\\/g, '\\\\')
        .replace(/"/g, '\\"')
        .replace(/[\r\n]/g, ' ')
        .slice(0, maxLen);
}

function clampInt(v, min, max, fb) {
    const n = Number(v);
    if (!Number.isFinite(n)) return fb;
    return Math.max(min, Math.min(max, Math.round(n)));
}

function rotationEnum(deg) {
    const d = Number(deg);
    if (d === 90) return 'OLED_ROTATION_90';
    if (d === 180) return 'OLED_ROTATION_180';
    if (d === 270) return 'OLED_ROTATION_270';
    return 'OLED_ROTATION_0';
}

function normalizeDisplayMedia(rawMedia, displayType = 'oled') {
    const isTft = displayType === 'tft_lvgl';
    const defSide = isTft ? 'master' : 'slave';
    if (!rawMedia || typeof rawMedia !== 'object') {
        return {
            enabled: false,
            playMode: 'single',
            side: defSide,
            slideIntervalMs: 5000,
            activeItemId: '',
            fallbackItemId: '',
            layerMap: {},
            items: [],
        };
    }

    // Legacy single-item format migration
    let items = Array.isArray(rawMedia.items) ? rawMedia.items.filter((x) => x && x.id) : [];
    if (!items.length && rawMedia.enabled && (rawMedia.headerRelPath || rawMedia.qgfCRelPath || rawMedia.previewRelPath)) {
        const legacyId = 'legacy';
        items = [{
            id: legacyId,
            assetName: 'ergokeeb_media',
            originalName: rawMedia.originalName || 'media',
            mode: rawMedia.mode || displayType,
            fit: rawMedia.fit || 'contain',
            format: rawMedia.format || 'rgb565',
            dither: rawMedia.dither || 'floyd',
            threshold: rawMedia.threshold ?? 128,
            invert: Boolean(rawMedia.invert),
            maxFrames: rawMedia.maxFrames ?? 24,
            delayOverride: rawMedia.delayOverride ?? 0,
            width: rawMedia.width || (isTft ? 172 : 128),
            height: rawMedia.height || (isTft ? 320 : 32),
            frames: rawMedia.frames || 1,
            isAnimated: Boolean(rawMedia.isAnimated),
            bytes: rawMedia.bytes || 0,
            binRelPath: rawMedia.binRelPath || '',
            metaRelPath: rawMedia.metaRelPath || '',
            qgfCRelPath: rawMedia.qgfCRelPath || '',
            qgfHRelPath: rawMedia.qgfHRelPath || '',
            previewRelPath: rawMedia.previewRelPath || '',
            addedAt: rawMedia.updatedAt || new Date().toISOString(),
        }];
    }

    const validIds = new Set(items.map((x) => x.id));
    const playMode = ['single', 'slideshow', 'per_layer'].includes(rawMedia.playMode) ? rawMedia.playMode : 'single';
    const side = ['slave', 'master', 'both'].includes(rawMedia.side) ? rawMedia.side : defSide;
    const slideIntervalMs = clampInt(rawMedia.slideIntervalMs, 500, 60000, 5000);
    const activeItemId = validIds.has(rawMedia.activeItemId) ? rawMedia.activeItemId : (items[0]?.id || '');
    const fallbackItemId = validIds.has(rawMedia.fallbackItemId) ? rawMedia.fallbackItemId : '';

    const layerMap = {};
    if (rawMedia.layerMap && typeof rawMedia.layerMap === 'object') {
        for (const [k, v] of Object.entries(rawMedia.layerMap)) {
            if (validIds.has(v)) layerMap[String(k)] = v;
        }
    }

    return {
        enabled: items.length > 0 && rawMedia.enabled !== false,
        playMode,
        side,
        slideIntervalMs,
        activeItemId,
        fallbackItemId,
        layerMap,
        items,
    };
}

function makeMediaId() {
    return `m_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
}

function stripPreviewUrls(media) {
    if (!media) return media;
    return {
        ...media,
        items: (media.items || []).map(({ previewDataUrl, ...rest }) => rest),
    };
}

function generateOledDisplayHeader(displayCfg) {
    const d = displayCfg || {};
    const w = d.widgets || {};
    const layers = Array.isArray(d.layerNames) && d.layerNames.length ? d.layerNames : ['BASE', 'NAV', 'NUM', 'SYM', 'MOUSE', 'EXTRA'];
    const media = normalizeDisplayMedia(d.media, 'oled');
    const hasMedia = media.enabled && media.items.length > 0;

    const layerCases = layers
        .map((name, idx) => `        case ${idx}: return PSTR("${escapeCString(name, 12)}");`)
        .join('\n');

    const lines = [
        '// Auto-generated by ErgoKeeb Firmware Studio (Display Content Manager)',
        '#pragma once',
        '',
        `#define ERGOKEEB_OLED_BRAND_TITLE "${escapeCString(d.brandTitle || 'ERGOKEEB', 16)}"`,
        `#define ERGOKEEB_OLED_SUBTITLE "${escapeCString(d.customSubtitle || 'EKCorne TB', 20)}"`,
        `#define ERGOKEEB_OLED_SLAVE_TEXT "${escapeCString(d.slaveCustomText || 'Dual Trackball', 20)}"`,
        `#define ERGOKEEB_OLED_MASTER_ROTATION ${rotationEnum(d.masterRotation)}`,
        `#define ERGOKEEB_OLED_SLAVE_ROTATION ${rotationEnum(d.slaveRotation)}`,
        `#define ERGOKEEB_OLED_SHOW_BRAND ${w.showBrand !== false ? 1 : 0}`,
        `#define ERGOKEEB_OLED_SHOW_LAYER ${w.showLayer !== false ? 1 : 0}`,
        `#define ERGOKEEB_OLED_SHOW_TB_MODE ${w.showTrackballMode !== false ? 1 : 0}`,
        `#define ERGOKEEB_OLED_SHOW_CPI ${w.showCpi !== false ? 1 : 0}`,
        `#define ERGOKEEB_OLED_SHOW_AUTOMOUSE ${w.showAutoMouse !== false ? 1 : 0}`,
        `#define ERGOKEEB_OLED_SHOW_MODS ${w.showMods !== false ? 1 : 0}`,
        `#define ERGOKEEB_OLED_SHOW_WPM ${w.showWpm ? 1 : 0}`,
        `#define ERGOKEEB_OLED_SHOW_LOGO_SLAVE ${w.showLogoOnSlave !== false ? 1 : 0}`,
        '',
        '#if defined(OLED_ENABLE) && defined(ERGOKEEB_MANAGED_OLED)',
        '',
        ...(hasMedia
            ? [
                '#if defined(__has_include)',
                '#  if __has_include("ergokeeb_oled_media.h")',
                '#    include "ergokeeb_oled_media.h"',
                '#  endif',
                '#endif',
                '',
            ]
            : []),
        'static const char *ergokeeb_oled_layer_name(uint8_t layer) {',
        '    switch (layer) {',
        layerCases,
        '        default: return PSTR("LAYER");',
        '    }',
        '}',
        '',
        'static inline oled_rotation_t ergokeeb_oled_init(oled_rotation_t rotation) {',
        '    (void)rotation;',
        '    return is_keyboard_master() ? ERGOKEEB_OLED_MASTER_ROTATION : ERGOKEEB_OLED_SLAVE_ROTATION;',
        '}',
        '',
        'static inline bool ergokeeb_oled_render(bool left_scroll, uint16_t right_cpi, bool snipe_active, bool auto_mouse_on) {',
        '    uint8_t _ek_active_layer = get_highest_layer(layer_state | default_layer_state);',
        '#    if defined(POINTING_DEVICE_ENABLE) && defined(ERGOKEEB_CAP2_LIVE_OLED)',
        '    extern bool ergokeeb_live_oled_render_active(uint8_t active_layer);',
        '    if (ergokeeb_live_oled_render_active(_ek_active_layer)) return false;',
        '#    endif',
        '    if (is_keyboard_master()) {',
        '#    if defined(ERGOKEEB_OLED_MEDIA_ENABLED) && (ERGOKEEB_OLED_MEDIA_SIDE == 1 || ERGOKEEB_OLED_MEDIA_SIDE == 2)',
        '        if (ergokeeb_oled_render_media(_ek_active_layer)) return false;',
        '#    endif',
        '#    if ERGOKEEB_OLED_SHOW_BRAND',
        '        oled_write_ln_P(PSTR(ERGOKEEB_OLED_BRAND_TITLE), false);',
        '#    endif',
        '#    if ERGOKEEB_OLED_SHOW_LAYER',
        '        oled_write_P(PSTR("LYR: "), false);',
        '        oled_write_ln_P(ergokeeb_oled_layer_name(_ek_active_layer), false);',
        '#    endif',
        '#    if ERGOKEEB_OLED_SHOW_TB_MODE || ERGOKEEB_OLED_SHOW_CPI',
        '        oled_write_P(left_scroll ? PSTR("L:SCRL ") : PSTR("L:CURS "), false);',
        '#        if ERGOKEEB_OLED_SHOW_CPI',
        '        if (snipe_active) {',
        '            oled_write_ln_P(PSTR("SNIPE"), false);',
        '        } else {',
        '            oled_write_P(PSTR("C:"), false);',
        '            oled_write_ln(get_u16_str(right_cpi, \' \'), false);',
        '        }',
        '#        else',
        '        oled_advance_page(true);',
        '#        endif',
        '#    endif',
        '#    if ERGOKEEB_OLED_SHOW_MODS',
        '        uint8_t mods = get_mods() | get_oneshot_mods();',
        '        oled_write_P((mods & MOD_MASK_SHIFT) ? PSTR("SFT ") : PSTR("--- "), false);',
        '        oled_write_P((mods & MOD_MASK_CTRL)  ? PSTR("CTL ") : PSTR("--- "), false);',
        '        oled_write_P((mods & MOD_MASK_ALT)   ? PSTR("ALT ") : PSTR("--- "), false);',
        '        oled_write_ln_P((mods & MOD_MASK_GUI) ? PSTR("GUI") : PSTR("---"), false);',
        '#    elif ERGOKEEB_OLED_SHOW_AUTOMOUSE',
        '        oled_write_P(PSTR("AM: "), false);',
        '        oled_write_ln_P(auto_mouse_on ? PSTR("ON") : PSTR("OFF"), false);',
        '#    endif',
        '    } else {',
        '#    if defined(ERGOKEEB_OLED_MEDIA_ENABLED) && (ERGOKEEB_OLED_MEDIA_SIDE == 0 || ERGOKEEB_OLED_MEDIA_SIDE == 2)',
        '        if (ergokeeb_oled_render_media(_ek_active_layer)) return false;',
        '#    endif',
        '        oled_write_ln_P(PSTR(ERGOKEEB_OLED_BRAND_TITLE), false);',
        '        oled_write_ln_P(PSTR(ERGOKEEB_OLED_SUBTITLE), false);',
        '        oled_write_ln_P(PSTR(ERGOKEEB_OLED_SLAVE_TEXT), false);',
        '        oled_write_P(PSTR("AM:"), false);',
        '        oled_write_ln_P(auto_mouse_on ? PSTR("ON ") : PSTR("OFF"), false);',
        '    }',
        '    return false;',
        '}',
        '',
        '#endif // OLED_ENABLE && ERGOKEEB_MANAGED_OLED',
        '',
    ];

    return lines.join('\n');
}

function generateOledMediaHeader(repoRoot, paths, disp) {
    const media = normalizeDisplayMedia(disp.media, 'oled');
    const hdrPath = path.join(paths.settingsDir, 'ergokeeb_oled_media.h');
    if (!media.enabled || !media.items.length) {
        try { if (fs.existsSync(hdrPath)) fs.unlinkSync(hdrPath); } catch {}
        return;
    }

    const validItems = [];
    const allDelays = [];
    const allFrames = [];
    const itemStarts = [];
    const itemCounts = [];

    for (const item of media.items) {
        if (!item.binRelPath || !item.metaRelPath) continue;
        const binAbs = path.join(repoRoot, item.binRelPath);
        const metaAbs = path.join(repoRoot, item.metaRelPath);
        if (!fs.existsSync(binAbs) || !fs.existsSync(metaAbs)) continue;

        const meta = JSON.parse(fs.readFileSync(metaAbs, 'utf8'));
        const bin = fs.readFileSync(binAbs);
        const fBytes = Number(meta.frameBytes || 512);
        const fCount = Math.max(1, Math.floor(bin.length / fBytes));

        itemStarts.push(allFrames.length);
        itemCounts.push(fCount);
        validItems.push(item);

        for (let i = 0; i < fCount; i++) {
            allFrames.push(bin.subarray(i * fBytes, (i + 1) * fBytes));
            allDelays.push(clampInt(meta.delays?.[i], 30, 5000, 100));
        }
    }

    if (!validItems.length) {
        try { if (fs.existsSync(hdrPath)) fs.unlinkSync(hdrPath); } catch {}
        return;
    }

    const idToIdx = new Map(validItems.map((it, idx) => [it.id, idx]));
    const sideCode = media.side === 'master' ? 1 : (media.side === 'both' ? 2 : 0);
    const modeCode = media.playMode === 'slideshow' ? 1 : (media.playMode === 'per_layer' ? 2 : 0);
    const activeIdx = idToIdx.has(media.activeItemId) ? idToIdx.get(media.activeItemId) : 0;
    const fallbackIdx = idToIdx.has(media.fallbackItemId) ? idToIdx.get(media.fallbackItemId) : -1;

    const layerSlots = [];
    for (let l = 0; l < LAYER_MAP_SLOTS; l++) {
        const mappedId = media.layerMap[String(l)];
        layerSlots.push(idToIdx.has(mappedId) ? idToIdx.get(mappedId) : -1);
    }

    const lines = [
        '// Auto-generated by ErgoKeeb Firmware Studio (OLED Multi-Media Library)',
        '#pragma once',
        '',
        '#define ERGOKEEB_OLED_MEDIA_ENABLED 1',
        `#define ERGOKEEB_OLED_MEDIA_SIDE ${sideCode} // 0=slave, 1=master, 2=both`,
        `#define ERGOKEEB_OLED_MEDIA_MODE ${modeCode} // 0=single, 1=slideshow, 2=per_layer`,
        `#define ERGOKEEB_OLED_MEDIA_SLIDE_MS ${clampInt(media.slideIntervalMs, 500, 60000, 5000)}U`,
        `#define ERGOKEEB_OLED_MEDIA_ITEM_COUNT ${validItems.length}`,
        `#define ERGOKEEB_OLED_MEDIA_ACTIVE_ITEM ${activeIdx}`,
        `#define ERGOKEEB_OLED_MEDIA_FALLBACK_ITEM ${fallbackIdx}`,
        `#define ERGOKEEB_OLED_MEDIA_TOTAL_FRAMES ${allFrames.length}`,
        '',
        '#if defined(OLED_ENABLE)',
        '',
        `static const uint16_t PROGMEM ergokeeb_oled_item_start[${validItems.length}] = { ${itemStarts.join(', ')} };`,
        `static const uint16_t PROGMEM ergokeeb_oled_item_count[${validItems.length}] = { ${itemCounts.join(', ')} };`,
        `static const int8_t   PROGMEM ergokeeb_oled_layer_map[${LAYER_MAP_SLOTS}] = { ${layerSlots.join(', ')} };`,
        `static const uint16_t PROGMEM ergokeeb_oled_frame_delays[${allFrames.length}] = { ${allDelays.join(', ')} };`,
        '',
        `static const char PROGMEM ergokeeb_oled_frames[${allFrames.length}][512] = {`,
    ];

    for (let f = 0; f < allFrames.length; f++) {
        const buf = allFrames[f];
        lines.push(`    { // Global Frame ${f}`);
        for (let off = 0; off < buf.length; off += 16) {
            const chunk = [];
            for (let j = off; j < Math.min(off + 16, buf.length); j++) {
                chunk.push(`0x${buf[j].toString(16).toUpperCase().padStart(2, '0')}`);
            }
            lines.push(`        ${chunk.join(', ')},`);
        }
        lines.push('    },');
    }

    lines.push(
        '};',
        '',
        'static inline bool ergokeeb_oled_render_media(uint8_t active_layer) {',
        '    static int8_t   s_ek_last_item   = -1;',
        '    static uint16_t s_ek_anim_offset = 0;',
        '    static uint32_t s_ek_anim_timer  = 0;',
        '    static uint8_t  s_ek_slide_idx   = 0;',
        '    static uint32_t s_ek_slide_timer = 0;',
        '',
        '    int8_t target_item = ERGOKEEB_OLED_MEDIA_ACTIVE_ITEM;',
        '#if ERGOKEEB_OLED_MEDIA_MODE == 1',
        '    if (s_ek_slide_timer == 0) s_ek_slide_timer = timer_read32();',
        '    if (ERGOKEEB_OLED_MEDIA_ITEM_COUNT > 1 && timer_elapsed32(s_ek_slide_timer) >= ERGOKEEB_OLED_MEDIA_SLIDE_MS) {',
        '        s_ek_slide_timer = timer_read32();',
        '        s_ek_slide_idx = (uint8_t)((s_ek_slide_idx + 1) % ERGOKEEB_OLED_MEDIA_ITEM_COUNT);',
        '    }',
        '    target_item = (int8_t)s_ek_slide_idx;',
        '#elif ERGOKEEB_OLED_MEDIA_MODE == 2',
        `    int8_t mapped = (active_layer < ${LAYER_MAP_SLOTS}) ? (int8_t)pgm_read_byte(&ergokeeb_oled_layer_map[active_layer]) : -1;`,
        '    target_item = (mapped >= 0) ? mapped : (int8_t)ERGOKEEB_OLED_MEDIA_FALLBACK_ITEM;',
        '#else',
        '    (void)active_layer;',
        '#endif',
        '',
        '    if (target_item < 0 || target_item >= ERGOKEEB_OLED_MEDIA_ITEM_COUNT) {',
        '        s_ek_last_item = -1;',
        '        return false;',
        '    }',
        '',
        '    uint16_t start = pgm_read_word(&ergokeeb_oled_item_start[target_item]);',
        '    uint16_t count = pgm_read_word(&ergokeeb_oled_item_count[target_item]);',
        '    if (target_item != s_ek_last_item) {',
        '        s_ek_last_item   = target_item;',
        '        s_ek_anim_offset = 0;',
        '        s_ek_anim_timer  = timer_read32();',
        '    } else if (count > 1) {',
        '        uint16_t delay = pgm_read_word(&ergokeeb_oled_frame_delays[start + s_ek_anim_offset]);',
        '        if (timer_elapsed32(s_ek_anim_timer) >= delay) {',
        '            s_ek_anim_timer  = timer_read32();',
        '            s_ek_anim_offset = (uint16_t)((s_ek_anim_offset + 1) % count);',
        '        }',
        '    }',
        '',
        '    oled_write_raw_P(ergokeeb_oled_frames[start + s_ek_anim_offset], 512);',
        '    return true;',
        '}',
        '',
        '#endif // OLED_ENABLE',
        ''
    );

    fs.writeFileSync(hdrPath, lines.join('\n'), 'utf8');
}

function syncTftRulesMk(rulesMkPath, items) {
    if (!fs.existsSync(rulesMkPath)) return;
    let rmk = fs.readFileSync(rulesMkPath, 'utf8');
    // Remove previous managed block or legacy single SRC line
    rmk = rmk.replace(/\r?\n?# ERGOKEEB_MEDIA_SRC_START[\s\S]*?# ERGOKEEB_MEDIA_SRC_END\r?\n?/g, '\n');
    rmk = rmk.replace(/^\s*SRC\s*\+?=\s*image\/ergokeeb_media[^\s]*\.qgf\.c\s*\r?\n?/gm, '');

    const qgfItems = (items || []).filter((it) => it.qgfCRelPath);
    if (qgfItems.length > 0) {
        const block = [
            '# ERGOKEEB_MEDIA_SRC_START',
            ...qgfItems.map((it) => `SRC += image/${it.assetName}.qgf.c`),
            '# ERGOKEEB_MEDIA_SRC_END',
        ].join('\n');
        rmk = rmk.trimEnd() + '\n' + block + '\n';
    }
    fs.writeFileSync(rulesMkPath, rmk, 'utf8');
}

function syncTftKeymapAndHeader(repoRoot, paths, disp) {
    const media = normalizeDisplayMedia(disp.media, 'tft_lvgl');
    const hdrPath = path.join(paths.keymapDir, 'ergokeeb_tft_media.h');
    const validItems = media.items.filter((it) => it.qgfCRelPath && fs.existsSync(path.join(repoRoot, it.qgfCRelPath)));

    syncTftRulesMk(paths.keymapRulesMkPath, validItems);

    if (!media.enabled || !validItems.length) {
        try { if (fs.existsSync(hdrPath)) fs.unlinkSync(hdrPath); } catch {}
        restoreTftKeymapAfterMediaRemoval(paths.keymapCPath);
        return;
    }

    // Ensure pal256 support in config.h if any item uses pal256
    if (validItems.some((it) => it.format === 'pal256') && fs.existsSync(paths.configHPath)) {
        let cfg = fs.readFileSync(paths.configHPath, 'utf8');
        if (!/QUANTUM_PAINTER_SUPPORTS_256_PALETTE/.test(cfg)) {
            cfg = cfg.trimEnd() + '\n#define QUANTUM_PAINTER_SUPPORTS_256_PALETTE TRUE\n';
            fs.writeFileSync(paths.configHPath, cfg, 'utf8');
        }
    }

    const idToIdx = new Map(validItems.map((it, idx) => [it.id, idx]));
    const modeCode = media.playMode === 'slideshow' ? 1 : (media.playMode === 'per_layer' ? 2 : 0);
    const activeIdx = idToIdx.has(media.activeItemId) ? idToIdx.get(media.activeItemId) : 0;
    const fallbackIdx = idToIdx.has(media.fallbackItemId) ? idToIdx.get(media.fallbackItemId) : -1;

    const layerSlots = [];
    for (let l = 0; l < LAYER_MAP_SLOTS; l++) {
        const mappedId = media.layerMap[String(l)];
        layerSlots.push(idToIdx.has(mappedId) ? idToIdx.get(mappedId) : -1);
    }

    const hdrLines = [
        '// Auto-generated by ErgoKeeb Firmware Studio (TFT Multi-Media Library)',
        '#pragma once',
        '#include <qp.h>',
        ...validItems.map((it) => `#include "image/${it.assetName}.qgf.h"`),
        '',
        `#define ERGOKEEB_TFT_MEDIA_MODE ${modeCode} // 0=single, 1=slideshow, 2=per_layer`,
        `#define ERGOKEEB_TFT_MEDIA_SLIDE_MS ${clampInt(media.slideIntervalMs, 500, 60000, 5000)}U`,
        `#define ERGOKEEB_TFT_MEDIA_ITEM_COUNT ${validItems.length}`,
        `#define ERGOKEEB_TFT_MEDIA_ACTIVE_ITEM ${activeIdx}`,
        `#define ERGOKEEB_TFT_MEDIA_FALLBACK_ITEM ${fallbackIdx}`,
        '',
        'typedef struct {',
        '    const uint8_t *gfx;',
        '    bool           is_animated;',
        '} ergokeeb_tft_media_item_t;',
        '',
        `static const ergokeeb_tft_media_item_t ergokeeb_tft_media_items[${validItems.length}] = {`,
        ...validItems.map((it) => `    { gfx_${it.assetName}, ${it.isAnimated ? 'true' : 'false'} },`),
        '};',
        '',
        `static const int8_t ergokeeb_tft_layer_map[${LAYER_MAP_SLOTS}] = { ${layerSlots.join(', ')} };`,
        '',
        'static painter_image_handle_t s_ek_tft_img   = NULL;',
        'static deferred_token         s_ek_tft_anim  = INVALID_DEFERRED_TOKEN;',
        'static int8_t                 s_ek_tft_idx   = -2;',
        'static uint8_t                s_ek_tft_slide = 0;',
        'static uint32_t               s_ek_tft_timer = 0;',
        '',
        'static inline void ergokeeb_tft_media_show(painter_device_t dev, int8_t idx) {',
        '    if (dev == NULL || idx == s_ek_tft_idx) return;',
        '    if (s_ek_tft_anim != INVALID_DEFERRED_TOKEN) {',
        '        qp_stop_animation(s_ek_tft_anim);',
        '        s_ek_tft_anim = INVALID_DEFERRED_TOKEN;',
        '    }',
        '    if (s_ek_tft_img != NULL) {',
        '        qp_close_image(s_ek_tft_img);',
        '        s_ek_tft_img = NULL;',
        '    }',
        '    s_ek_tft_idx = idx;',
        '    if (idx < 0 || idx >= ERGOKEEB_TFT_MEDIA_ITEM_COUNT) {',
        '        qp_rect(dev, LCD_OFFSETX, LCD_OFFSETY, LCD_OFFSETX + LCD_WIDTH, LCD_OFFSETY + LCD_HEIGHT, 0, 0, 0, true);',
        '        qp_flush(dev);',
        '        return;',
        '    }',
        '    const ergokeeb_tft_media_item_t *item = &ergokeeb_tft_media_items[idx];',
        '    s_ek_tft_img = qp_load_image_mem(item->gfx);',
        '    if (s_ek_tft_img != NULL) {',
        '        if (item->is_animated) {',
        '            s_ek_tft_anim = qp_animate(dev, LCD_OFFSETX, LCD_OFFSETY, s_ek_tft_img);',
        '        } else {',
        '            qp_drawimage(dev, LCD_OFFSETX, LCD_OFFSETY, s_ek_tft_img);',
        '            qp_flush(dev);',
        '        }',
        '    }',
        '}',
        '',
        'static inline void ergokeeb_tft_media_init(painter_device_t dev) {',
        '    s_ek_tft_idx   = -2;',
        '    s_ek_tft_slide = 0;',
        '    s_ek_tft_timer = timer_read32();',
        '#if ERGOKEEB_TFT_MEDIA_MODE == 2',
        '    uint8_t lyr = get_highest_layer(layer_state | default_layer_state);',
        `    int8_t mapped = (lyr < ${LAYER_MAP_SLOTS}) ? ergokeeb_tft_layer_map[lyr] : -1;`,
        '    ergokeeb_tft_media_show(dev, mapped >= 0 ? mapped : (int8_t)ERGOKEEB_TFT_MEDIA_FALLBACK_ITEM);',
        '#elif ERGOKEEB_TFT_MEDIA_MODE == 1',
        '    ergokeeb_tft_media_show(dev, 0);',
        '#else',
        '    ergokeeb_tft_media_show(dev, ERGOKEEB_TFT_MEDIA_ACTIVE_ITEM);',
        '#endif',
        '}',
        '',
        'static inline void ergokeeb_tft_media_task(painter_device_t dev) {',
        '    if (dev == NULL) return;',
        '#if ERGOKEEB_TFT_MEDIA_MODE == 1',
        '    if (ERGOKEEB_TFT_MEDIA_ITEM_COUNT > 1 && timer_elapsed32(s_ek_tft_timer) >= ERGOKEEB_TFT_MEDIA_SLIDE_MS) {',
        '        s_ek_tft_timer = timer_read32();',
        '        s_ek_tft_slide = (uint8_t)((s_ek_tft_slide + 1) % ERGOKEEB_TFT_MEDIA_ITEM_COUNT);',
        '        ergokeeb_tft_media_show(dev, (int8_t)s_ek_tft_slide);',
        '    }',
        '#elif ERGOKEEB_TFT_MEDIA_MODE == 2',
        '    uint8_t lyr = get_highest_layer(layer_state | default_layer_state);',
        `    int8_t mapped = (lyr < ${LAYER_MAP_SLOTS}) ? ergokeeb_tft_layer_map[lyr] : -1;`,
        '    int8_t target = (mapped >= 0) ? mapped : (int8_t)ERGOKEEB_TFT_MEDIA_FALLBACK_ITEM;',
        '    ergokeeb_tft_media_show(dev, target);',
        '#endif',
        '}',
        '',
    ];
    fs.writeFileSync(hdrPath, hdrLines.join('\n'), 'utf8');

    // Wire keymap.c
    if (!fs.existsSync(paths.keymapCPath)) return;
    let src = fs.readFileSync(paths.keymapCPath, 'utf8');
    src = src.replace(/\r?\n#include\s+"image\/ergokeeb_media\.qgf\.h"/g, '');
    if (!src.includes('"ergokeeb_tft_media.h"')) {
        if (src.includes('#include "image/ekbox.qgf.h"')) {
            src = src.replace('#include "image/ekbox.qgf.h"', '#include "image/ekbox.qgf.h"\n#include "ergokeeb_tft_media.h"');
        } else if (src.includes('#include <qp.h>')) {
            src = src.replace('#include <qp.h>', '#include <qp.h>\n#include "ergokeeb_tft_media.h"');
        }
    }

    const managedBlock = [
        '/* ERGOKEEB_MEDIA_START */',
        '    ergokeeb_tft_media_init(display);',
        '    /* ERGOKEEB_MEDIA_END */',
    ].join('\n');

    const managedRe = /\/\* ERGOKEEB_MEDIA_START \*\/[\s\S]*?\/\* ERGOKEEB_MEDIA_END \*\//;
    const defaultBlockRe = /testimg\s*=\s*qp_load_image_mem\s*\(\s*gfx_ekbox\s*\)\s*;\s*if\s*\(\s*testimg\s*!=\s*NULL\s*\)\s*\{\s*qp_(?:drawimage|animate)\s*\([^;]*\)\s*;\s*\}/;
    if (managedRe.test(src)) {
        src = src.replace(managedRe, managedBlock);
    } else if (defaultBlockRe.test(src)) {
        src = src.replace(defaultBlockRe, managedBlock);
    }

    // Manage housekeeping_task_user hook for slideshow & per_layer modes
    const hookRe = /\r?\n?\/\* ERGOKEEB_MEDIA_HOOK_START \*\/[\s\S]*?\/\* ERGOKEEB_MEDIA_HOOK_END \*\/\r?\n?/g;
    src = src.replace(hookRe, '\n');
    if (modeCode === 1 || modeCode === 2) {
        if (!/\bvoid\s+housekeeping_task_user\s*\(/.test(src)) {
            src = src.trimEnd() + '\n\n/* ERGOKEEB_MEDIA_HOOK_START */\nvoid housekeeping_task_user(void) {\n    if (is_keyboard_left() && display != NULL) {\n        ergokeeb_tft_media_task(display);\n    }\n}\n/* ERGOKEEB_MEDIA_HOOK_END */\n';
        }
    }

    fs.writeFileSync(paths.keymapCPath, src, 'utf8');
}

function restoreTftKeymapAfterMediaRemoval(keymapPath) {
    if (!fs.existsSync(keymapPath)) return;
    let src = fs.readFileSync(keymapPath, 'utf8');
    src = src.replace(/\r?\n#include\s+"image\/ergokeeb_media\.qgf\.h"/g, '');
    src = src.replace(/\r?\n#include\s+"ergokeeb_tft_media\.h"/g, '');
    src = src.replace(/\r?\n?\/\* ERGOKEEB_MEDIA_HOOK_START \*\/[\s\S]*?\/\* ERGOKEEB_MEDIA_HOOK_END \*\/\r?\n?/g, '\n');
    const managedRe = /\/\* ERGOKEEB_MEDIA_START \*\/[\s\S]*?\/\* ERGOKEEB_MEDIA_END \*\//;
    if (managedRe.test(src)) {
        const restoreBlock = [
            'testimg = qp_load_image_mem(gfx_ekbox);',
            '    if (testimg != NULL) {',
            '        qp_drawimage(display, LCD_OFFSETX, LCD_OFFSETY, testimg);',
            '    }',
        ].join('\n');
        src = src.replace(managedRe, restoreBlock);
    }
    fs.writeFileSync(keymapPath, src, 'utf8');
}

function attachPreviewUrls(repoRoot, media) {
    if (!media || !Array.isArray(media.items)) return media;
    return {
        ...media,
        items: media.items.map((item) => {
            if (!item.previewRelPath) return item;
            const previewAbs = path.join(repoRoot, item.previewRelPath);
            if (!fs.existsSync(previewAbs)) return item;
            const ext = path.extname(previewAbs).toLowerCase();
            const mime = ext === '.gif' ? 'image/gif' : 'image/png';
            return {
                ...item,
                previewDataUrl: `data:${mime};base64,${fs.readFileSync(previewAbs).toString('base64')}`,
            };
        }),
    };
}

function readDisplayConfig(repoRoot, keyboard, keymap) {
    const { paths, settings } = loadOrSynthesizeSettings(repoRoot, keyboard, keymap);
    const displayCSource = paths.displayCPath && fs.existsSync(paths.displayCPath) ? fs.readFileSync(paths.displayCPath, 'utf8') : null;
    const oledHeaderPath = path.join(paths.settingsDir, 'ergokeeb_display_generated.h');

    // Extract layer names from display.c if TFT board
    if (displayCSource && settings.display.type === 'tft_lvgl') {
        const matches = [...displayCSource.matchAll(/case\s+(\d+)\s*:\s*return\s+"([^"]+)"/g)];
        if (matches.length > 0) {
            const extracted = [];
            for (const m of matches) extracted[Number(m[1])] = m[2];
            const defM = displayCSource.match(/default\s*:\s*return\s+"([^"]+)"/);
            if (defM) extracted.push(defM[1]);
            if (extracted.filter(Boolean).length) {
                settings.display.layerNames = extracted.map((x) => x || 'LAYER');
            }
        }
    }

    settings.display.media = attachPreviewUrls(
        repoRoot,
        normalizeDisplayMedia(settings.display.media, settings.display.type)
    );
    const oledPreview = generateOledDisplayHeader(settings.display);

    return {
        keyboard: paths.keyboard,
        keymap: paths.keymap,
        display: settings.display,
        hasDisplayC: Boolean(displayCSource),
        displayCPath: paths.displayCPath,
        displayCSource,
        hasManagedOledHeader: fs.existsSync(oledHeaderPath),
        oledHeaderPreview: oledPreview,
    };
}

function upsertConfigMacroNum(content, macro, numVal) {
    const regex = new RegExp(`^([ \\t]*#define[ \\t]+${macro}[ \\t]+)([^\\r\\n/]+)(.*)$`, 'm');
    if (regex.test(content)) {
        return content.replace(regex, `$1${numVal}$3`);
    }
    return content.trimEnd() + `\n#define ${macro} ${numVal}\n`;
}

function saveDisplayConfig(repoRoot, keyboard, keymap, payload) {
    const { paths, settings } = loadOrSynthesizeSettings(repoRoot, keyboard, keymap);
    const disp = payload.display || settings.display;
    // Strip ephemeral previewDataUrl blobs before persisting settings JSON
    if (disp.media) {
        disp.media = stripPreviewUrls(normalizeDisplayMedia(disp.media, disp.type));
    }
    settings.display = disp;

    fs.writeFileSync(paths.settingsPath, JSON.stringify(settings, null, 2) + '\n', 'utf8');

    const oledHeaderPath = path.join(paths.settingsDir, 'ergokeeb_display_generated.h');
    fs.writeFileSync(oledHeaderPath, generateOledDisplayHeader(disp), 'utf8');

    const genCfgPath = path.join(paths.settingsDir, 'ergokeeb_generated_config.h');
    if (fs.existsSync(genCfgPath)) {
        let genCfg = fs.readFileSync(genCfgPath, 'utf8');
        genCfg = genCfg.replace(/\n\/\* Managed Display Settings \*\/[\s\S]*?(?=\n\/\* Custom Feature:|$)/, '');
        const dispBlock = [
            '',
            '/* Managed Display Settings */',
            disp.enabled && disp.type === 'oled' && disp.managedOled ? '#define ERGOKEEB_MANAGED_OLED' : '// #define ERGOKEEB_MANAGED_OLED',
            `#define OLED_TIMEOUT ${clampInt(disp.timeoutMs, 0, 600000, 30000)}`,
            `#define OLED_BRIGHTNESS ${clampInt(disp.brightness, 1, 255, 255)}`,
        ].join('\n');
        const cfIdx = genCfg.indexOf('\n/* Custom Feature:');
        if (cfIdx !== -1) {
            genCfg = genCfg.slice(0, cfIdx) + dispBlock + '\n' + genCfg.slice(cfIdx);
        } else {
            genCfg = genCfg.trimEnd() + '\n' + dispBlock + '\n';
        }
        fs.writeFileSync(genCfgPath, genCfg, 'utf8');
    }

    if (disp.type === 'tft_lvgl') {
        if (fs.existsSync(paths.configHPath) && disp.tft) {
            let cfg = fs.readFileSync(paths.configHPath, 'utf8');
            cfg = upsertConfigMacroNum(cfg, 'LCD_WIDTH', clampInt(disp.tft.width, 64, 480, 172));
            cfg = upsertConfigMacroNum(cfg, 'LCD_HEIGHT', clampInt(disp.tft.height, 64, 480, 320));
            cfg = upsertConfigMacroNum(cfg, 'LCD_OFFSETX', clampInt(disp.tft.offsetX, 0, 200, 34));
            cfg = upsertConfigMacroNum(cfg, 'LCD_OFFSETY', clampInt(disp.tft.offsetY, 0, 200, 0));
            cfg = upsertConfigMacroNum(cfg, 'QUANTUM_PAINTER_DISPLAY_TIMEOUT', clampInt(disp.tft.timeoutMs, 0, 600000, 0));
            cfg = upsertConfigMacroNum(cfg, 'BACKLIGHT_DEFAULT_LEVEL', clampInt(disp.tft.backlightLevel, 0, 10, 3));
            fs.writeFileSync(paths.configHPath, cfg, 'utf8');
        }
        if (payload.displayCSource && paths.displayCPath && fs.existsSync(paths.displayCPath)) {
            fs.writeFileSync(paths.displayCPath, String(payload.displayCSource), 'utf8');
        }
    }

    return readDisplayConfig(repoRoot, keyboard, keymap);
}

function regenerateMediaArtifacts(repoRoot, paths, disp) {
    if (disp.type === 'tft_lvgl') {
        syncTftKeymapAndHeader(repoRoot, paths, disp);
    } else if (disp.type === 'oled') {
        generateOledMediaHeader(repoRoot, paths, disp);
    }
}

async function uploadDisplayMedia(repoRoot, keyboard, keymap, payload = {}) {
    const { paths, settings } = loadOrSynthesizeSettings(repoRoot, keyboard, keymap);
    const disp = settings.display || {};
    if (!disp.enabled || disp.type === 'none') {
        throw new Error('Enable the display first before uploading an image or GIF.');
    }

    const rawB64 = String(payload.dataBase64 || '').replace(/^data:[^;]+;base64,/, '').trim();
    if (!rawB64) throw new Error('Missing image/GIF file data.');
    const buf = Buffer.from(rawB64, 'base64');
    if (!buf.length || buf.length > MAX_MEDIA_BYTES) {
        throw new Error(`Invalid file size (must be between 1 byte and ${Math.round(MAX_MEDIA_BYTES / (1024 * 1024))} MB).`);
    }

    const originalName = String(payload.filename || 'upload.png').trim();
    const ext = path.extname(originalName).toLowerCase() || '.png';
    if (!['.png', '.jpg', '.jpeg', '.webp', '.bmp', '.gif'].includes(ext)) {
        throw new Error(`Unsupported file type "${ext}". Use PNG, JPG, WebP, BMP, or GIF.`);
    }

    const isTft = disp.type === 'tft_lvgl';
    const outDir = isTft ? path.join(paths.keymapDir, 'image') : paths.settingsDir;
    fs.mkdirSync(outDir, { recursive: true });

    const id = makeMediaId();
    const assetName = `ergokeeb_media_${id}`;
    const tmpInputPath = path.join(outDir, `_upload_src_${id}${ext}`);
    fs.writeFileSync(tmpInputPath, buf);

    const media = normalizeDisplayMedia(disp.media, disp.type);
    const side = ['slave', 'master', 'both'].includes(payload.side) ? payload.side : media.side;
    const fit = ['contain', 'cover', 'stretch'].includes(payload.fit) ? payload.fit : 'contain';
    const dither = payload.dither === 'threshold' ? 'threshold' : 'floyd';
    const threshold = clampInt(payload.threshold, 0, 255, 128);
    const invert = payload.invert ? 1 : 0;
    const maxFrames = clampInt(payload.maxFrames, 1, 60, 24);
    const delayOverride = clampInt(payload.delayOverride, 0, 5000, 0);
    const format = ['rgb565', 'pal256', 'pal16'].includes(payload.format) ? payload.format : 'rgb565';
    const width = isTft ? clampInt(disp.tft?.width, 32, 480, 172) : 128;
    const height = isTft ? clampInt(disp.tft?.height, 32, 480, 320) : 32;

    try {
        const cmdParts = [
            'python3',
            shellQuote(toMsysPath(CONVERTER_SCRIPT)),
            '--mode', isTft ? 'tft' : 'oled',
            '--input', shellQuote(toMsysPath(tmpInputPath)),
            '--out-dir', shellQuote(toMsysPath(outDir)),
            '--asset-name', shellQuote(assetName),
            '--width', String(width),
            '--height', String(height),
            '--fit', fit,
            '--dither', dither,
            '--threshold', String(threshold),
            '--invert', String(invert),
            '--max-frames', String(maxFrames),
            '--delay-override', String(delayOverride),
            '--side', side,
            '--format', format,
            '--repo-root', shellQuote(toMsysPath(repoRoot)),
        ];
        const { stdout } = await runMsysCommand(repoRoot, cmdParts.join(' '), 120000);
        const jsonLine = stdout.split(/\r?\n/).map((l) => l.trim()).reverse().find((l) => l.startsWith('{') && l.endsWith('}'));
        if (!jsonLine) {
            throw new Error(`Converter returned unexpected output: ${stdout.slice(0, 400)}`);
        }
        const conv = JSON.parse(jsonLine);
        if (!conv.ok) throw new Error(conv.error || 'Image conversion failed.');

        const newItem = {
            id,
            assetName: conv.assetName || assetName,
            originalName,
            mode: conv.mode,
            fit,
            format,
            dither,
            threshold,
            invert: Boolean(invert),
            maxFrames,
            delayOverride,
            width: conv.width,
            height: conv.height,
            frames: conv.frames,
            isAnimated: conv.isAnimated,
            bytes: conv.bytes,
            binRelPath: conv.binPath ? path.relative(repoRoot, conv.binPath).replace(/\\/g, '/') : '',
            metaRelPath: conv.metaPath ? path.relative(repoRoot, conv.metaPath).replace(/\\/g, '/') : '',
            qgfCRelPath: conv.qgfCPath ? path.relative(repoRoot, conv.qgfCPath).replace(/\\/g, '/') : '',
            qgfHRelPath: conv.qgfHPath ? path.relative(repoRoot, conv.qgfHPath).replace(/\\/g, '/') : '',
            previewRelPath: path.relative(repoRoot, conv.previewPath).replace(/\\/g, '/'),
            addedAt: new Date().toISOString(),
        };

        media.enabled = true;
        media.side = side;
        media.items.push(newItem);
        if (!media.activeItemId || payload.setActive) {
            media.activeItemId = newItem.id;
        }
        if (payload.assignLayer !== undefined && payload.assignLayer !== null && payload.assignLayer !== '') {
            media.layerMap[String(payload.assignLayer)] = newItem.id;
        }
        if (!isTft) disp.managedOled = true;
        disp.media = media;

        regenerateMediaArtifacts(repoRoot, paths, disp);
        saveDisplayConfig(repoRoot, keyboard, keymap, { display: disp });
    } finally {
        try { if (fs.existsSync(tmpInputPath)) fs.unlinkSync(tmpInputPath); } catch {}
    }

    return readDisplayConfig(repoRoot, keyboard, keymap);
}

function updateDisplayMediaConfig(repoRoot, keyboard, keymap, payload = {}) {
    const { paths, settings } = loadOrSynthesizeSettings(repoRoot, keyboard, keymap);
    const disp = settings.display || {};
    const media = normalizeDisplayMedia(disp.media, disp.type);

    if (Array.isArray(payload.itemOrder) && payload.itemOrder.length > 0) {
        const byId = new Map(media.items.map((it) => [it.id, it]));
        const reordered = [];
        for (const id of payload.itemOrder) {
            if (byId.has(id)) {
                reordered.push(byId.get(id));
                byId.delete(id);
            }
        }
        for (const rest of byId.values()) reordered.push(rest);
        media.items = reordered;
    }

    if (['single', 'slideshow', 'per_layer'].includes(payload.playMode)) media.playMode = payload.playMode;
    if (['slave', 'master', 'both'].includes(payload.side)) media.side = payload.side;
    if (payload.slideIntervalMs !== undefined) media.slideIntervalMs = clampInt(payload.slideIntervalMs, 500, 60000, 5000);

    const validIds = new Set(media.items.map((it) => it.id));
    if (payload.activeItemId !== undefined) {
        media.activeItemId = validIds.has(payload.activeItemId) ? payload.activeItemId : (media.items[0]?.id || '');
    }
    if (payload.fallbackItemId !== undefined) {
        media.fallbackItemId = validIds.has(payload.fallbackItemId) ? payload.fallbackItemId : '';
    }
    if (payload.layerMap && typeof payload.layerMap === 'object') {
        const nextMap = {};
        for (const [k, v] of Object.entries(payload.layerMap)) {
            if (v && validIds.has(v)) nextMap[String(k)] = v;
        }
        media.layerMap = nextMap;
    }

    media.enabled = media.items.length > 0;
    disp.media = media;
    regenerateMediaArtifacts(repoRoot, paths, disp);
    saveDisplayConfig(repoRoot, keyboard, keymap, { display: disp });
    return readDisplayConfig(repoRoot, keyboard, keymap);
}

function unlinkRelPaths(repoRoot, item) {
    for (const key of ['binRelPath', 'metaRelPath', 'qgfCRelPath', 'qgfHRelPath', 'previewRelPath']) {
        const rp = item?.[key];
        if (!rp) continue;
        const abs = path.join(repoRoot, rp);
        try { if (fs.existsSync(abs)) fs.unlinkSync(abs); } catch {}
        // Also unlink sibling .png/.gif prepared TFT source
        if (key === 'qgfCRelPath') {
            const base = abs.replace(/\.qgf\.c$/i, '');
            for (const ext of ['.png', '.gif']) {
                try { if (fs.existsSync(base + ext)) fs.unlinkSync(base + ext); } catch {}
            }
        }
    }
}

function removeDisplayMedia(repoRoot, keyboard, keymap, itemId = null) {
    const { paths, settings } = loadOrSynthesizeSettings(repoRoot, keyboard, keymap);
    const disp = settings.display || {};
    const media = normalizeDisplayMedia(disp.media, disp.type);

    if (itemId) {
        const target = media.items.find((it) => it.id === itemId);
        if (target) unlinkRelPaths(repoRoot, target);
        media.items = media.items.filter((it) => it.id !== itemId);
        for (const k of Object.keys(media.layerMap)) {
            if (media.layerMap[k] === itemId) delete media.layerMap[k];
        }
        if (media.activeItemId === itemId) media.activeItemId = media.items[0]?.id || '';
        if (media.fallbackItemId === itemId) media.fallbackItemId = '';
        media.enabled = media.items.length > 0;
        disp.media = media;
    } else {
        for (const it of media.items) unlinkRelPaths(repoRoot, it);
        // Clean legacy single-item files too
        for (const f of ['ergokeeb_oled_media.h', 'ergokeeb_media_preview.png', 'ergokeeb_media_preview.gif']) {
            try {
                const p = path.join(paths.settingsDir, f);
                if (fs.existsSync(p)) fs.unlinkSync(p);
            } catch {}
        }
        const imgDir = path.join(paths.keymapDir, 'image');
        for (const f of ['ergokeeb_media.png', 'ergokeeb_media.gif', 'ergokeeb_media.qgf.c', 'ergokeeb_media.qgf.h']) {
            try {
                const p = path.join(imgDir, f);
                if (fs.existsSync(p)) fs.unlinkSync(p);
            } catch {}
        }
        disp.media = normalizeDisplayMedia(null, disp.type);
    }

    regenerateMediaArtifacts(repoRoot, paths, disp);
    saveDisplayConfig(repoRoot, keyboard, keymap, { display: disp });
    return readDisplayConfig(repoRoot, keyboard, keymap);
}

module.exports = {
    generateOledDisplayHeader,
    readDisplayConfig,
    saveDisplayConfig,
    uploadDisplayMedia,
    updateDisplayMediaConfig,
    removeDisplayMedia,
};
