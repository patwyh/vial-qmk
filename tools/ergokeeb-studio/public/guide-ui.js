// ErgoKeeb Firmware Studio - AI Quick Setup Guide UI Module
(function () {
  const guideState = {
    spec: null,
    saved: null,
    config: null,
    markdown: '',
    html: '',
    engineUsed: 'local',
    provider: 'local',
    viewMode: 'preview', // preview | markdown
    generating: false,
    dirtyMd: false,
  };

  function el(id) {
    return document.getElementById(id);
  }

  function renderProviderHints() {
    const prov = el('aiProvider')?.value || 'auto';
    const modelInput = el('aiModel');
    const baseInput = el('aiBaseUrl');
    const keyInput = el('aiApiKey');
    if (!modelInput || !baseInput || !keyInput) return;

    if (prov === 'gemini') {
      modelInput.placeholder = 'gemini-2.5-flash';
      baseInput.placeholder = 'https://generativelanguage.googleapis.com/v1beta (optional)';
      keyInput.placeholder = 'Gemini API Key (or set GEMINI_API_KEY env)';
    } else if (prov === 'openai') {
      modelInput.placeholder = 'gpt-4o-mini (or llama3.1 for Ollama)';
      baseInput.placeholder = 'https://api.openai.com/v1 (or http://localhost:11434/v1)';
      keyInput.placeholder = 'API Key (optional for local Ollama)';
    } else if (prov === 'local') {
      modelInput.placeholder = 'Built-in Smart Local Engine';
      baseInput.placeholder = 'Not required (works 100% offline)';
      keyInput.placeholder = 'Not required';
    } else {
      modelInput.placeholder = 'Auto (gemini-2.5-flash / configured LLM / local)';
      baseInput.placeholder = 'Optional custom base URL';
      keyInput.placeholder = 'Optional API key (leave blank for Smart Local)';
    }
  }

  function renderAiConfigStatus() {
    const cfg = guideState.config;
    if (!cfg) return;
    const pill = el('aiKeyStatusPill');
    if (!pill) return;

    if (cfg.hasApiKey) {
      pill.textContent = `KEY SAVED (${cfg.apiKeyHint})`;
      pill.className = 'pill pill-emerald';
    } else if (cfg.envGeminiAvailable || cfg.envOpenAiAvailable) {
      const which = cfg.envGeminiAvailable ? 'GEMINI ENV' : 'OPENAI ENV';
      pill.textContent = which;
      pill.className = 'pill pill-cyan';
    } else {
      pill.textContent = 'SMART LOCAL ($0)';
      pill.className = 'pill pill-violet';
    }
  }

  function renderSpecSummary() {
    const spec = guideState.spec;
    const grid = el('guideSpecGrid');
    const savedBanner = el('guideSavedBanner');
    if (!grid) return;

    if (!spec) {
      grid.innerHTML = '<div class="empty-muted" style="grid-column:span 2;">Loading keyboard specification…</div>';
      return;
    }

    const usbShort =
      spec.handednessMode === 'ee_hands'
        ? 'Either Side (EE_HANDS)'
        : spec.handednessMode === 'master_left'
          ? 'Left Half Only'
          : spec.handednessMode === 'master_right'
            ? 'Right Half Only'
            : `Pin ${spec.handednessPin}`;

    const tbShort =
      spec.pointingMode === 'combined'
        ? `Dual ${spec.sensor}`
        : spec.pointingMode === 'right_only'
          ? `Right ${spec.sensor}`
          : spec.pointingMode === 'left_only'
            ? `Left ${spec.sensor}`
            : 'None';

    const dispShort =
      spec.displayType === 'tft_lvgl'
        ? 'ST7789 TFT LCD'
        : spec.displayType === 'oled'
          ? 'OLED (I2C)'
          : 'None';

    const unlockShort = (spec.vialUnlockKeys || [])
      .map((k) => `(${k.row},${k.col})${k.label ? ` ${k.label}` : ''}`)
      .join(' + ');

    const amShort = spec.autoMouse?.enabled
      ? `L${spec.autoMouse.defaultLayer} · ${spec.autoMouse.timeoutMs}ms${spec.autoMouse.toggleComboEnabled ? ` · 2-Key (${spec.autoMouse.toggleKey1.row},${spec.autoMouse.toggleKey1.col})+(${spec.autoMouse.toggleKey2.row},${spec.autoMouse.toggleKey2.col})` : ''}`
      : 'Disabled';

    const items = [
      ['Model', `${spec.keyboardName}`],
      ['USB ID', `${spec.vid}:${spec.pid}`],
      ['USB-C Side', usbShort],
      ['Matrix / Keys', `${spec.totalKeys} keys (${spec.rows}×${spec.cols}, ${spec.layerCount}L)`],
      ['Trackball', tbShort],
      ['Auto-Mouse', amShort],
      ['Display', dispShort],
      ['Vial Unlock', unlockShort || 'N/A'],
    ];

    grid.innerHTML = items
      .map(
        ([k, v]) => `
        <div class="guide-spec-item">
          <div class="guide-spec-label">${escapeHtml(k)}</div>
          <div class="guide-spec-val mono">${escapeHtml(v)}</div>
        </div>`
      )
      .join('');

    if (savedBanner) {
      const hasSaved = Boolean(guideState.saved?.exists);
      savedBanner.classList.toggle('hidden', !hasSaved);
      if (hasSaved) {
        el('guideSavedMeta').textContent = `Saved QUICK_SETUP_GUIDE.md (${new Date(guideState.saved.updatedAt).toLocaleString()})`;
      }
    }
  }

  function renderPreview() {
    const frame = el('guidePreviewFrame');
    const editor = el('guideMarkdownEditor');
    const btnPrev = el('btnGuideViewPreview');
    const btnMd = el('btnGuideViewMarkdown');

    const isPreview = guideState.viewMode === 'preview';
    if (frame) frame.classList.toggle('hidden', !isPreview);
    if (editor) editor.classList.toggle('hidden', isPreview);
    if (btnPrev) btnPrev.classList.toggle('active', isPreview);
    if (btnMd) btnMd.classList.toggle('active', !isPreview);

    if (frame) {
      frame.srcdoc =
        guideState.html ||
        `<!DOCTYPE html><html><body style="font-family:system-ui,sans-serif;padding:48px;text-align:center;color:#475569;background:#f4f6fa;">
          <h2 style="color:#004aad;margin-bottom:8px;">Ready to Generate Quick Setup Guide</h2>
          <p>Click <strong>Generate Quick Setup Guide</strong> on the left to build a branded, printable guide directly from this keyboard's real QMK firmware settings.</p>
        </body></html>`;
    }
    if (editor && editor.value !== guideState.markdown) {
      editor.value = guideState.markdown;
    }
  }

  async function refreshHtmlFromMarkdown() {
    if (!guideState.markdown.trim()) return;
    try {
      const res = await api('/api/guide/render-html', {
        method: 'POST',
        body: JSON.stringify({
          keyboard: Studio.keyboard,
          keymap: Studio.keymap,
          markdown: guideState.markdown,
          language: el('guideLanguage')?.value || 'en',
          configuratorUrl: el('guideConfiguratorUrl')?.value.trim() || 'https://config.ergokeeb.com/',
        }),
      });
      guideState.html = res.html;
      guideState.dirtyMd = false;
      renderPreview();
    } catch (err) {
      showToast(`Preview render failed: ${err.message}`, 'error');
    }
  }

  async function loadGuide(silent = false) {
    try {
      const [cfg, specRes] = await Promise.all([
        api('/api/guide/config'),
        api(`/api/guide/spec?keyboard=${encodeURIComponent(Studio.keyboard)}&keymap=${encodeURIComponent(Studio.keymap)}`),
      ]);
      guideState.config = cfg;
      guideState.spec = specRes.spec;
      guideState.saved = specRes.saved;

      if (el('aiProvider')) el('aiProvider').value = cfg.provider || 'auto';
      if (el('aiModel')) el('aiModel').value = cfg.model || '';
      if (el('aiBaseUrl')) el('aiBaseUrl').value = cfg.baseUrl || '';
      if (el('guideLanguage') && !silent) el('guideLanguage').value = cfg.defaultLanguage || 'en';
      if (el('guideStyle') && !silent) el('guideStyle').value = cfg.defaultStyle || 'customer_card';
      if (el('guideInterconnect') && !silent) el('guideInterconnect').value = cfg.defaultInterconnect || 'usbc';
      if (el('guideConfiguratorUrl') && !el('guideConfiguratorUrl').value) {
        el('guideConfiguratorUrl').value = cfg.configuratorUrl || 'https://config.ergokeeb.com/';
      }
      if (el('guideStoreUrl') && !el('guideStoreUrl').value) {
        el('guideStoreUrl').value = cfg.storeUrl || '';
      }
      if (el('guideSupportEmail') && !el('guideSupportEmail').value) {
        el('guideSupportEmail').value = cfg.supportEmail || '';
      }

      renderProviderHints();
      renderAiConfigStatus();
      renderSpecSummary();
      renderPreview();
    } catch (err) {
      if (!silent) showToast(`Failed loading guide spec: ${err.message}`, 'error');
    }
  }

  async function saveAiSettings() {
    const payload = {
      provider: el('aiProvider').value,
      model: el('aiModel').value.trim(),
      baseUrl: el('aiBaseUrl').value.trim(),
      defaultLanguage: el('guideLanguage').value,
      defaultStyle: el('guideStyle').value,
      defaultInterconnect: el('guideInterconnect')?.value || 'usbc',
      configuratorUrl: el('guideConfiguratorUrl').value.trim(),
      storeUrl: el('guideStoreUrl').value.trim(),
      supportEmail: el('guideSupportEmail').value.trim(),
    };
    const keyVal = el('aiApiKey').value.trim();
    if (keyVal) payload.apiKey = keyVal;

    try {
      const res = await api('/api/guide/config', { method: 'PUT', body: JSON.stringify(payload) });
      guideState.config = res.config;
      el('aiApiKey').value = '';
      renderAiConfigStatus();
      showToast('AI provider settings saved locally (gitignored).', 'success');
    } catch (err) {
      showToast(`Failed to save AI settings: ${err.message}`, 'error');
    }
  }

  async function clearAiKey() {
    try {
      const res = await api('/api/guide/config', { method: 'PUT', body: JSON.stringify({ clearApiKey: true }) });
      guideState.config = res.config;
      el('aiApiKey').value = '';
      renderAiConfigStatus();
      showToast('Stored API key removed.', 'info');
    } catch (err) {
      showToast(err.message, 'error');
    }
  }

  async function generateGuide() {
    if (guideState.generating) return;
    guideState.generating = true;
    const btn = el('btnGenerateGuide');
    if (btn) {
      btn.disabled = true;
      btn.textContent = 'Generating Guide…';
    }

    try {
      const res = await api('/api/guide/generate', {
        method: 'POST',
        body: JSON.stringify({
          keyboard: Studio.keyboard,
          keymap: Studio.keymap,
          provider: el('aiProvider').value,
          style: el('guideStyle').value,
          language: el('guideLanguage').value,
          interconnect: el('guideInterconnect')?.value || 'usbc',
          configuratorUrl: el('guideConfiguratorUrl').value.trim() || 'https://config.ergokeeb.com/',
          storeUrl: el('guideStoreUrl').value.trim(),
          supportEmail: el('guideSupportEmail').value.trim(),
          customNotes: el('guideCustomNotes').value.trim(),
          includeKeymapTables: Boolean(el('guideIncludeKeymaps').checked),
          includeTroubleshooting: Boolean(el('guideIncludeTroubleshooting').checked),
        }),
      });

      guideState.spec = res.spec;
      guideState.markdown = res.markdown;
      guideState.html = res.html;
      guideState.engineUsed = res.engineUsed || 'local';
      guideState.provider = res.provider || 'local';
      guideState.dirtyMd = false;
      guideState.viewMode = 'preview';

      const badge = el('guideEngineBadge');
      if (badge) {
        if (res.engineUsed === 'ai') {
          badge.textContent = `AI · ${res.provider.toUpperCase()} (${res.model})`;
          badge.className = 'pill pill-emerald';
        } else {
          badge.textContent = 'SMART LOCAL ENGINE';
          badge.className = 'pill pill-violet';
        }
      }

      renderSpecSummary();
      renderPreview();

      if (res.fallbackReason) {
        showToast(`AI fallback to Smart Local: ${res.fallbackReason}`, 'info');
      } else {
        showToast(`Quick Setup Guide generated via ${res.provider}!`, 'success');
      }
    } catch (err) {
      showToast(`Guide generation failed: ${err.message}`, 'error');
    } finally {
      guideState.generating = false;
      if (btn) {
        btn.disabled = false;
        btn.textContent = '✨ Generate Quick Setup Guide';
      }
    }
  }

  function downloadFile(filename, content, mime) {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  function safeSlug() {
    return String(Studio.keyboard || 'ergokeeb').replace(/\//g, '_');
  }

  function bindGuideEvents() {
    el('aiProvider')?.addEventListener('change', renderProviderHints);
    el('btnRefreshGuideSpec')?.addEventListener('click', () => loadGuide(false));
    el('btnSaveAiConfig')?.addEventListener('click', saveAiSettings);
    el('btnClearAiKey')?.addEventListener('click', clearAiKey);
    el('btnGenerateGuide')?.addEventListener('click', generateGuide);

    el('btnLoadSavedGuide')?.addEventListener('click', async () => {
      if (!guideState.saved?.exists) return;
      guideState.markdown = guideState.saved.markdown || '';
      guideState.viewMode = 'preview';
      await refreshHtmlFromMarkdown();
      const badge = el('guideEngineBadge');
      if (badge) {
        badge.textContent = 'SAVED FILE';
        badge.className = 'pill pill-cyan';
      }
      showToast('Loaded saved QUICK_SETUP_GUIDE.md from board folder.', 'info');
    });

    el('btnGuideViewPreview')?.addEventListener('click', async () => {
      guideState.viewMode = 'preview';
      if (guideState.dirtyMd) {
        await refreshHtmlFromMarkdown();
      } else {
        renderPreview();
      }
    });

    el('btnGuideViewMarkdown')?.addEventListener('click', () => {
      guideState.viewMode = 'markdown';
      renderPreview();
    });

    el('guideMarkdownEditor')?.addEventListener('input', (e) => {
      guideState.markdown = e.target.value;
      guideState.dirtyMd = true;
    });

    el('btnCopyGuideMd')?.addEventListener('click', async () => {
      if (!guideState.markdown) return showToast('Generate a guide first.', 'error');
      await navigator.clipboard.writeText(guideState.markdown);
      showToast('Markdown copied to clipboard!', 'success');
    });

    el('btnDownloadGuideMd')?.addEventListener('click', () => {
      if (!guideState.markdown) return showToast('Generate a guide first.', 'error');
      downloadFile(`${safeSlug()}_quick_setup_guide.md`, guideState.markdown, 'text/markdown;charset=utf-8');
    });

    el('btnDownloadGuideHtml')?.addEventListener('click', async () => {
      if (!guideState.markdown) return showToast('Generate a guide first.', 'error');
      if (guideState.dirtyMd || !guideState.html) await refreshHtmlFromMarkdown();
      downloadFile(`${safeSlug()}_quick_setup_guide.html`, guideState.html, 'text/html;charset=utf-8');
    });

    el('btnPrintGuidePdf')?.addEventListener('click', async () => {
      if (!guideState.markdown) return showToast('Generate a guide first.', 'error');
      if (guideState.dirtyMd || !guideState.html) await refreshHtmlFromMarkdown();
      const win = window.open('', '_blank', 'width=900,height=920');
      if (!win) return showToast('Popup blocked. Allow popups to print PDF.', 'error');
      win.document.open();
      win.document.write(guideState.html);
      win.document.close();
      win.focus();
      setTimeout(() => win.print(), 350);
    });

    el('btnSaveGuideToBoard')?.addEventListener('click', async () => {
      if (!guideState.markdown) return showToast('Generate a guide first.', 'error');
      if (guideState.dirtyMd || !guideState.html) await refreshHtmlFromMarkdown();
      try {
        await api('/api/guide/save', {
          method: 'POST',
          body: JSON.stringify({
            keyboard: Studio.keyboard,
            keymap: Studio.keymap,
            markdown: guideState.markdown,
            html: guideState.html,
          }),
        });
        showToast('Saved QUICK_SETUP_GUIDE.md & .html into keyboard folder!', 'success');
        await loadGuide(true);
      } catch (err) {
        showToast(`Save failed: ${err.message}`, 'error');
      }
    });

    async function publishGuide(uploadNow) {
      if (!guideState.markdown) return showToast('Generate or load a guide first.', 'error');
      if (guideState.dirtyMd || !guideState.html) await refreshHtmlFromMarkdown();

      const btn = el(uploadNow ? 'btnPublishAndUploadGuide' : 'btnPublishGuideToSite');
      const prevText = btn ? btn.textContent : '';
      if (btn) {
        btn.disabled = true;
        btn.textContent = uploadNow ? 'Publishing & Uploading…' : 'Publishing…';
      }
      try {
        const res = await api('/api/releases/publish-manual', {
          method: 'POST',
          body: JSON.stringify({
            keyboard: Studio.keyboard,
            keymap: Studio.keymap,
            markdown: guideState.markdown,
            html: guideState.html,
            language: el('guideLanguage')?.value || 'en',
            style: el('guideStyle')?.value || 'customer_card',
            engine: guideState.engineUsed === 'ai' ? guideState.provider : 'local',
            configuratorUrl: el('guideConfiguratorUrl')?.value.trim() || 'https://config.ergokeeb.com/',
            saveToBoard: true,
            uploadNow: Boolean(uploadNow),
          }),
        });
        showToast(
          uploadNow
            ? `Published & pushed manual for ${res.release?.displayName || Studio.keyboard} to config.ergokeeb.com!`
            : `Published manual for ${res.release?.displayName || Studio.keyboard} to Firmware Downloads (ready to upload).`,
          'success'
        );
        await loadGuide(true);
        if (typeof window.loadPublishedReleases === 'function') {
          await window.loadPublishedReleases();
        }
      } catch (err) {
        showToast(`Publish failed: ${err.message}`, 'error');
      } finally {
        if (btn) {
          btn.disabled = false;
          btn.textContent = prevText;
        }
      }
    }

    el('btnPublishGuideToSite')?.addEventListener('click', () => publishGuide(false));
    el('btnPublishAndUploadGuide')?.addEventListener('click', () => publishGuide(true));
  }

  window.addEventListener('DOMContentLoaded', () => {
    bindGuideEvents();
    Studio.hooks.loadGuide = loadGuide;
  });
})();
