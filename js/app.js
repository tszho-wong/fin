/* ==========================================================================
   Meridian Ledger — Main Material 2 UI Controller & Views
   ========================================================================== */

(function (global) {
  'use strict';

  const { I18n, Icons, FX, Store, Analytics, Charts, Statement, Export } = global.LedgerM2;
  const esc = Icons.escapeHtml;
  const t = (k, v) => I18n.t(k, v);

  const ui = {
    view: 'overview',
    wellbeingMonth: Store.currentYearMonth(),
    txFilters: {
      search: '',
      month: 'ALL',
      accountId: 'ALL',
      country: 'ALL',
      type: 'ALL'
    },
    statementOpts: {
      ym: Store.currentYearMonth(),
      scope: 'ALL',
      baseCurrency: ''
    },
    scenarioDraft: null,
    fxBusy: false
  };

  /* ------------------------------------------------------------------------
     THEME, BRANDING & IMAGE HELPERS
     ------------------------------------------------------------------------ */
  function shadeHex(hex, percent) {
    const clean = String(hex || '#1a73e8').replace('#', '');
    if (clean.length !== 6) return '#1557b0';
    const num = parseInt(clean, 16);
    const r = Math.min(255, Math.max(0, Math.round(((num >> 16) & 255) * (1 + percent))));
    const g = Math.min(255, Math.max(0, Math.round(((num >> 8) & 255) * (1 + percent))));
    const b = Math.min(255, Math.max(0, Math.round((num & 255) * (1 + percent))));
    return `#${((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1)}`;
  }

  function hexToSoftTint(hex) {
    const clean = String(hex || '#1a73e8').replace('#', '');
    if (clean.length !== 6) return '#e8f0fe';
    const num = parseInt(clean, 16);
    const r = Math.round(((num >> 16) & 255) * 0.14 + 255 * 0.86);
    const g = Math.round(((num >> 8) & 255) * 0.14 + 255 * 0.86);
    const b = Math.round((num & 255) * 0.14 + 255 * 0.86);
    return `#${((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1)}`;
  }

  function applySystemThemeAndBrand(state) {
    const sys = state.system || {};
    I18n.setLang(sys.language || 'en');

    const primary = sys.themeColor || '#1a73e8';
    const preset = Store.THEME_PRESETS.find((p) => p.primary.toLowerCase() === primary.toLowerCase());
    const dark = preset ? preset.dark : shadeHex(primary, -0.18);
    const light = preset ? preset.light : hexToSoftTint(primary);

    if (typeof document !== 'undefined' && document.documentElement) {
      const rootStyle = document.documentElement.style;
      rootStyle.setProperty('--md-primary', primary);
      rootStyle.setProperty('--md-primary-hover', shadeHex(primary, -0.08));
      rootStyle.setProperty('--md-primary-dark', dark);
      rootStyle.setProperty('--md-primary-light', light);
    }

    const brandTitle = document.getElementById('brandTitleText');
    const brandSub = document.getElementById('brandSubtitleText');
    const brandIcon = document.getElementById('brandIconBox');
    if (brandTitle) brandTitle.textContent = sys.appName || 'Meridian Ledger';
    if (brandSub) brandSub.textContent = sys.appSubtitle || '';
    if (brandIcon) {
      brandIcon.innerHTML = sys.logoDataUrl
        ? `<img src="${esc(sys.logoDataUrl)}" alt="${esc(sys.appName)}"/>`
        : Icons.icon('bank', 20);
    }
    if (typeof document !== 'undefined') {
      document.title = `${sys.appName || 'Meridian Ledger'} — ${t('navStatement')}`;
    }

    // Update topbar static labels
    const langSel = document.getElementById('globalLangSelect');
    if (langSel) langSel.value = sys.language || 'en';
    const langLbl = document.getElementById('langPillLabel');
    if (langLbl) langLbl.textContent = t('langLabel');
    const baseLbl = document.getElementById('basePillLabel');
    if (baseLbl) baseLbl.textContent = t('baseLabel');
    const stmtBtnLbl = document.getElementById('quickStatementLabel');
    if (stmtBtnLbl) stmtBtnLbl.textContent = t('monthlyStatement');
    const fabLbl = document.getElementById('fabLabel');
    if (fabLbl) fabLbl.textContent = t('recordEntry');
  }

  function renderNavDrawer() {
    const navWrap = document.getElementById('navDrawerContent');
    const metaCard = document.getElementById('drawerMetaCard');
    if (!navWrap) return;

    const groups = [
      {
        label: t('navWorkspace'),
        items: [
          { view: 'overview', icon: 'overview', text: t('navOverview') },
          { view: 'accounts', icon: 'bank', text: t('navAccounts') },
          { view: 'transactions', icon: 'receipt', text: t('navTransactions') },
          { view: 'assets', icon: 'trendingUp', text: t('navAssets') }
        ]
      },
      {
        label: t('navIntelligence'),
        items: [
          { view: 'wellbeing', icon: 'heart', text: t('navWellbeing') },
          { view: 'scenarios', icon: 'calculator', text: t('navScenarios') },
          { view: 'statement', icon: 'statement', text: t('navStatement') }
        ]
      },
      {
        label: t('navSystem'),
        items: [
          { view: 'branding', icon: 'palette', text: t('navBranding') },
          { view: 'settings', icon: 'fx', text: t('navSettings') }
        ]
      }
    ];

    navWrap.innerHTML = groups.map((g) => `
      <div class="nav-section-label">${esc(g.label)}</div>
      ${g.items.map((it) => `
        <button class="nav-item ${ui.view === it.view ? 'active' : ''}" data-view="${it.view}">
          ${Icons.icon(it.icon, 20)}
          <span>${esc(it.text)}</span>
        </button>
      `).join('')}
    `).join('');

    navWrap.querySelectorAll('.nav-item').forEach((btn) => {
      btn.addEventListener('click', () => navigate(btn.dataset.view));
    });

    if (metaCard) {
      metaCard.innerHTML = `<strong>${esc(t('drawerLocalTitle'))}</strong><span>${esc(t('drawerLocalDesc'))}</span>`;
    }
  }

  function readImageAsDataUrl(file, maxDim, callback) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || '');
      if (file.type === 'image/svg+xml' || typeof Image === 'undefined') {
        callback(result);
        return;
      }
      const img = new Image();
      img.onload = () => {
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height, 1));
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, w, h);
        callback(canvas.toDataURL('image/png', 0.9));
      };
      img.onerror = () => callback(result);
      img.src = result;
    };
    reader.readAsDataURL(file);
  }

  /* ------------------------------------------------------------------------
     DROPDOWN MONTH OPTIONS (No Typing Required)
     ------------------------------------------------------------------------ */
  function getMonthChoices(state, selectedYM) {
    const set = new Set();
    const curYM = Store.currentYearMonth();
    const [cy, cm] = curYM.split('-').map(Number);
    for (let i = -12; i <= 1; i++) {
      set.add(Store.shiftMonth(cy, cm, i));
    }
    state.transactions.forEach((tx) => {
      if (tx.date && /^\d{4}-\d{2}/.test(tx.date)) set.add(tx.date.slice(0, 7));
    });
    if (selectedYM && /^\d{4}-\d{2}$/.test(selectedYM)) set.add(selectedYM);
    return Array.from(set).sort().reverse();
  }

  function renderMonthDropdown(id, state, selectedYM, includeAllOption) {
    const choices = getMonthChoices(state, selectedYM);
    return `
      <select id="${esc(id)}" style="height:36px;padding:0 12px;border:1px solid var(--md-border);border-radius:4px;background:var(--md-surface);font-family:var(--font-sans);font-size:13px;color:var(--md-text-primary);">
        ${includeAllOption ? `<option value="ALL" ${selectedYM === 'ALL' ? 'selected' : ''}>${esc(t('allMonths'))}</option>` : ''}
        ${choices.map((ym) => `<option value="${ym}" ${ym === selectedYM ? 'selected' : ''}>${esc(I18n.formatMonthLabel(ym, false))}</option>`).join('')}
      </select>
    `;
  }

  function showSnackbar(msg) {
    const el = document.getElementById('snackbar');
    if (!el) return;
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(showSnackbar._timer);
    showSnackbar._timer = setTimeout(() => el.classList.remove('show'), 3200);
  }

  function openModal(title, bodyHtml, actionsHtml) {
    document.getElementById('modalTitle').textContent = title;
    document.getElementById('modalBody').innerHTML = bodyHtml;
    document.getElementById('modalActions').innerHTML = actionsHtml;
    document.getElementById('modalBackdrop').classList.add('open');
  }

  function closeModal() {
    document.getElementById('modalBackdrop').classList.remove('open');
  }

  function navigate(view) {
    ui.view = view;
    document.getElementById('navDrawer').classList.remove('open');
    document.getElementById('drawerBackdrop').classList.remove('open');
    render();
    document.getElementById('appRoot').focus({ preventScroll: true });
  }

  function populateTopbarCurrency(state) {
    const sel = document.getElementById('globalBaseCurrency');
    if (!sel) return;
    const base = state.profile.baseCurrency || 'USD';
    sel.innerHTML = Object.keys(FX.CURRENCIES)
      .map((c) => `<option value="${c}" ${c === base ? 'selected' : ''}>${c} (${FX.CURRENCIES[c].symbol.trim()})</option>`)
      .join('');
  }

  function render() {
    const state = Store.getState();
    applySystemThemeAndBrand(state);
    renderNavDrawer();
    populateTopbarCurrency(state);

    const root = document.getElementById('appRoot');
    if (!root) return;

    const fab = document.getElementById('fabAddTx');
    if (fab) {
      fab.style.display = (ui.view === 'statement' || ui.view === 'branding') ? 'none' : 'inline-flex';
    }

    if (ui.view === 'overview') root.innerHTML = renderOverviewView(state);
    else if (ui.view === 'accounts') root.innerHTML = renderAccountsView(state);
    else if (ui.view === 'transactions') root.innerHTML = renderTransactionsView(state);
    else if (ui.view === 'assets') root.innerHTML = renderAssetsView(state);
    else if (ui.view === 'wellbeing') root.innerHTML = renderWellbeingView(state);
    else if (ui.view === 'scenarios') root.innerHTML = renderScenariosView(state);
    else if (ui.view === 'statement') root.innerHTML = renderStatementView(state);
    else if (ui.view === 'branding') root.innerHTML = renderBrandingView(state);
    else if (ui.view === 'settings') root.innerHTML = renderSettingsView(state);

    bindViewEvents(state);

     root.onclick = async (e) => {
  const el = e.target.closest('[data-action]');
  if (!el || !root.contains(el)) return;
  const action = el.dataset.action;
  const id = el.dataset.id;

  if (action === 'go-statement') navigate('statement');
  else if (action === 'go-wellbeing') navigate('wellbeing');
  else if (action === 'go-transactions') navigate('transactions');
  else if (action === 'go-accounts') navigate('accounts');
  else if (action === 'go-scenarios') navigate('scenarios');
  else if (action === 'open-tx-modal') openTransactionModal(null, 'expense');
  else if (action === 'open-refund-modal') openTransactionModal(null, 'refund');
  else if (action === 'open-transfer-modal') openTransactionModal(null, 'transfer');
  else if (action === 'open-tx-detail') openTransactionDetailModal(id);
  else if (action === 'open-account-modal') openAccountModal(null);
  else if (action === 'open-asset-modal') openAssetModal(null);
  else if (action === 'open-csv-import') openCsvImportModal();
  else if (action === 'edit-account') openAccountModal(state.accounts.find((a) => a.id === id));
  else if (action === 'delete-account') {
    if (confirm('Delete this bank account and its associated entries?')) {
      Store.deleteAccount(id);
      showSnackbar('Account deleted.');
    }
  } else if (action === 'view-acc-statement') {
    ui.statementOpts.scope = `ACC:${id}`;
    navigate('statement');
  } else if (action === 'edit-asset') {
    openAssetModal(state.assets.find((a) => a.id === id));
  } else if (action === 'delete-asset') {
    if (confirm('Remove this asset holding?')) {
      Store.deleteAsset(id);
      showSnackbar('Asset removed.');
    }
  } else if (action === 'print-statement') {
    global.print();
  } else if (action === 'export-stmt-excel') {
    Export.exportStatementWorkbook(state, ui.statementOpts);
    showSnackbar('Excel workbook (.xls) downloaded.');
  } else if (action === 'export-tx-csv') {
    Export.exportTransactionsCsv(state);
    showSnackbar('CSV downloaded.');
  } else if (action === 'export-json') {
    Export.exportJsonBackup(state);
    showSnackbar('JSON backup exported.');
  } else if (action === 'trigger-json-import') {
    document.getElementById('jsonImportInput').click();
  } else if (action === 'reset-demo') {
    if (confirm('Reload demo dataset?')) {
      Store.resetDemo();
      showSnackbar('Demo data reloaded.');
    }
  } else if (action === 'clear-all') {
    if (confirm('Clear all data to start clean?')) {
      Store.clearAll();
      showSnackbar('Ledger cleared.');
    }
  } else if (action === 'save-fx-table') {
    const nextRates = {};
    root.querySelectorAll('[data-fx-code]').forEach((inp) => {
      const v = Number(inp.value);
      if (v > 0) nextRates[inp.dataset.fxCode] = v;
    });
    Store.updateFxRates(nextRates, 'Manual Edit');
    showSnackbar('FX rates saved.');
  } else if (action === 'fetch-live-fx') {
    ui.fxBusy = true;
    render();
    try {
      const res = await FX.fetchLiveUsdRates();
      Store.updateFxRates(res.rates, res.source, res.updatedAt);
      showSnackbar('Live FX rates updated.');
    } catch (err) {
      showSnackbar('Could not fetch live FX rates.');
    } finally {
      ui.fxBusy = false;
      render();
    }
  } else if (action === 'trigger-sys-logo') {
    document.getElementById('sysLogoUpload').click();
  } else if (action === 'reset-sys-logo') {
    Store.updateSystem({ logoDataUrl: '' });
    showSnackbar('Logo reset.');
  } else if (action === 'pick-theme-color') {
    Store.updateSystem({ themeColor: el.dataset.color });
    showSnackbar('Theme updated.');
  } else if (action === 'add-scn-item') {
    const d = ensureScenarioDraft(state);
    d.items = d.items || [];
    d.items.push({ label: '', amount: 0 });
    render();
  } else if (action === 'del-scn-item') {
    const d = ensureScenarioDraft(state);
    d.items.splice(Number(el.dataset.idx), 1);
    render();
  } else if (action === 'save-scenario') {
    const d = ensureScenarioDraft(state);
    Store.upsertScenario(Object.assign({}, d, { id: d.id || undefined }));
    showSnackbar('Scenario saved.');
  } else if (action === 'load-scenario') {
    const found = (state.scenarios || []).find((s) => s.id === id);
    if (found) {
      ui.scenarioDraft = JSON.parse(JSON.stringify(found));
      render();
    }
  } else if (action === 'delete-scenario') {
    Store.deleteScenario(id);
    showSnackbar('Scenario removed.');
  }
};

  /* ------------------------------------------------------------------------
     VIEW 1: CURRENT FINANCIAL STATUS OVERVIEW
     ------------------------------------------------------------------------ */
  function renderOverviewView(state) {
    const curYM = Store.currentYearMonth();
    const snap = Analytics.computeSnapshot(state, curYM);
    const base = snap.baseCurrency;
    const todayStr = new Date().toISOString().slice(0, 10);
    const curMonthLabel = I18n.formatMonthLabel(curYM, false);

    const recentTxs = state.transactions
      .slice()
      .sort((a, b) => (b.date === a.date ? b.id.localeCompare(a.id) : b.date.localeCompare(a.date)))
      .slice(0, 6);

    const countryCount = new Set([
      ...state.accounts.map((a) => a.country),
      ...state.assets.map((a) => a.country)
    ]).size;

    const totalGain = snap.assetsBase - snap.assetsCostBase;

    return `
      <div class="page-header">
        <div>
          <h1 class="page-title">${esc(t('overviewTitle'))}</h1>
          <p class="page-subtitle">${esc(t('overviewSub', { accounts: state.accounts.length, countries: countryCount, base }))}</p>
        </div>
        <div class="page-actions">
          <button class="btn btn-outlined" data-action="go-scenarios">${Icons.icon('calculator', 18)}<span>${esc(t('runScenario'))}</span></button>
          <button class="btn btn-outlined" data-action="go-statement">${Icons.icon('statement', 18)}<span>${esc(t('generateStatement'))}</span></button>
          <button class="btn btn-contained" data-action="open-tx-modal">${Icons.icon('add', 18)}<span>${esc(t('addEntry'))}</span></button>
        </div>
      </div>

      <!-- Current Status Hero Banner -->
      <div class="status-banner">
        <div>
          <div class="status-banner-title">${esc(t('currentBannerTitle', { date: todayStr }))}</div>
          <div class="status-banner-sub">${esc(t('currentBannerSub', { month: curMonthLabel }))}</div>
        </div>
        <div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center;">
          <span class="chip chip-primary mono">${esc(base)}</span>
          <span class="chip chip-positive">${esc(t('moRunway', { mo: snap.runwayMonths.toFixed(1) }))}</span>
          <span class="chip chip-purple">${esc(t('wellbeingTitle'))}: ${snap.wellbeing.total}/100</span>
        </div>
      </div>

      <!-- Color-Accented KPI Row -->
      <section class="grid grid-4">
        <div class="md-card kpi-card kpi-blue">
          <div class="kpi-top">
            <span class="kpi-label">${esc(t('netWorth'))}</span>
            <span class="kpi-icon-badge" style="background:var(--md-primary-light);color:var(--md-primary);">${Icons.icon('wallet', 18)}</span>
          </div>
          <div class="kpi-value">${FX.formatMoney(snap.netWorthBase, base)}</div>
          <div class="kpi-meta">${esc(t('gross'))} ${FX.formatCompact(snap.grossAssetsBase, base)} · ${esc(t('debt'))} ${FX.formatCompact(snap.liabilitiesBase, base)}</div>
        </div>

        <div class="md-card kpi-card kpi-teal">
          <div class="kpi-top">
            <span class="kpi-label">${esc(t('liquidCash'))}</span>
            <span class="kpi-icon-badge" style="background:var(--md-secondary-light);color:var(--md-secondary);">${Icons.icon('bank', 18)}</span>
          </div>
          <div class="kpi-value">${FX.formatMoney(snap.liquidCashBase, base)}</div>
          <div class="kpi-meta"><span class="chip chip-teal">${esc(t('moRunway', { mo: snap.runwayMonths.toFixed(1) }))}</span></div>
        </div>

        <div class="md-card kpi-card ${snap.monthNetCashflow >= 0 ? 'kpi-green' : 'kpi-red'}">
          <div class="kpi-top">
            <span class="kpi-label">${esc(t('mtdCashflow', { month: I18n.formatMonthLabel(curYM, true) }))}</span>
            <span class="kpi-icon-badge" style="background:${snap.monthNetCashflow >= 0 ? 'var(--md-positive-bg)' : 'var(--md-negative-bg)'};color:${snap.monthNetCashflow >= 0 ? 'var(--md-positive)' : 'var(--md-negative)'};">${Icons.icon('trendingUp', 18)}</span>
          </div>
          <div class="kpi-value ${snap.monthNetCashflow >= 0 ? 'amount-pos' : 'amount-neg'}">${FX.formatMoney(snap.monthNetCashflow, base, { showPlus: true })}</div>
          <div class="kpi-meta">+${FX.formatCompact(snap.monthIncome, base)} · -${FX.formatCompact(snap.monthExpense, base)}</div>
        </div>

        <div class="md-card kpi-card kpi-purple">
          <div class="kpi-top">
            <span class="kpi-label">${esc(t('holdingsAssets'))}</span>
            <span class="kpi-icon-badge" style="background:var(--md-accent-purple-bg);color:var(--md-accent-purple);">${Icons.icon('shield', 18)}</span>
          </div>
          <div class="kpi-value">${FX.formatMoney(snap.assetsBase, base)}</div>
          <div class="kpi-meta">${esc(t('trackedPositions', { n: state.assets.length, gain: FX.formatMoney(totalGain, base, { showPlus: true }) }))}</div>
        </div>
      </section>

      <!-- Live Account Balances Strip -->
      <section class="mt-24">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;">
          <h2 class="md-card-title">${esc(t('liveAccountsStrip'))}</h2>
          <button class="btn btn-text" data-action="go-accounts">${esc(t('navAccounts'))}</button>
        </div>
        <div class="mini-account-strip">
          ${snap.accountSummaries.map((item) => {
            const acc = item.account;
            return `
              <div class="mini-account-tile" style="border-left-color:${esc(acc.color || '#1a73e8')};" data-action="view-acc-statement" data-id="${esc(acc.id)}">
                <div style="display:flex;align-items:center;gap:10px;min-width:0;">
                  ${Icons.renderBankLogo(acc, true)}
                  <div style="min-width:0;">
                    <div style="font-weight:500;font-size:13px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${esc(acc.name)}</div>
                    <div style="font-size:11px;color:var(--md-text-muted);">${Icons.getCountry(acc.country).flag} ${esc(acc.currency)}</div>
                  </div>
                </div>
                <div style="text-align:right;flex-shrink:0;">
                  <div class="mono ${item.nativeBalance < 0 ? 'amount-neg' : ''}" style="font-weight:600;font-size:13.5px;">${FX.formatMoney(item.nativeBalance, acc.currency)}</div>
                  ${acc.currency !== base ? `<div class="mono" style="font-size:11px;color:var(--md-text-muted);">${FX.formatMoney(item.baseBalance, base)}</div>` : ''}
                </div>
              </div>
            `;
          }).join('')}
        </div>
      </section>

      <!-- Charts & Wellbeing -->
      <section class="grid grid-asym mt-24">
        <div class="md-card">
          <div class="md-card-header">
            <div>
              <h2 class="md-card-title">${esc(t('sixMonthTrend'))}</h2>
              <p class="md-card-subtitle">${esc(t('sixMonthSub', { base }))}</p>
            </div>
            <span class="chip ${snap.savingsRate >= 20 ? 'chip-positive' : 'chip-neutral'}">${esc(t('savingsRate', { pct: snap.savingsRate.toFixed(1) }))}</span>
          </div>
          <div class="md-card-body">
            ${Charts.renderCashflowBarChart(snap.monthlySeries, base)}
          </div>
        </div>

        <div class="md-card">
          <div class="md-card-header">
            <div>
              <h2 class="md-card-title">${esc(t('wellbeingTitle'))}</h2>
              <p class="md-card-subtitle">${esc(t('wellbeingSub'))}</p>
            </div>
            <button class="btn btn-text" data-action="go-wellbeing">${esc(t('deepDive'))}</button>
          </div>
          <div class="md-card-body">
            ${Charts.renderWellbeingGauge(snap.wellbeing.total, snap.wellbeing.band, snap.wellbeing.bandColor)}
            <div class="pillar-list mt-16">
              ${snap.wellbeing.pillars.slice(0, 3).map((p) => `
                <div>
                  <div class="pillar-item-head">
                    <span>${esc(p.name)}</span>
                    <span class="mono"><strong>${p.score}/${p.max}</strong> · ${esc(p.metric)}</span>
                  </div>
                  <div class="progress-track">
                    <div class="progress-fill" style="width:${(p.score / p.max) * 100}%;background:var(--md-primary);"></div>
                  </div>
                </div>
              `).join('')}
            </div>
          </div>
        </div>
      </section>

      <!-- Current Expenditure Donut & Currency Exposure -->
      <section class="grid grid-2 mt-24">
        <div class="md-card">
          <div class="md-card-header">
            <div>
              <h2 class="md-card-title">${esc(t('expenseBreakdown', { month: curMonthLabel }))}</h2>
              <p class="md-card-subtitle">${esc(t('expenseBreakdownSub', { base }))}</p>
            </div>
          </div>
          <div class="md-card-body">
            ${Charts.renderDonutChart(snap.expenseByCategory, base, null, (k) => I18n.tGroup('categories', k))}
          </div>
        </div>

        <div class="md-card">
          <div class="md-card-header">
            <div>
              <h2 class="md-card-title">${esc(t('currencyExposure'))}</h2>
              <p class="md-card-subtitle">${esc(t('currencyExposureSub'))}</p>
            </div>
          </div>
          <div class="md-card-body">
            ${Charts.renderExposureBars(snap.currencyExposure, base, (code) => `${code} — ${FX.getCurrencyMeta(code).name}`)}
          </div>
        </div>
      </section>

      <!-- Recent Activity (Tap to View Details) -->
      <section class="md-card mt-24">
        <div class="md-card-header">
          <div>
            <h2 class="md-card-title">${esc(t('recentActivity'))}</h2>
            <p class="md-card-subtitle">${esc(t('recentActivitySub'))}</p>
          </div>
          <button class="btn btn-text" data-action="go-transactions">${esc(t('viewAllLedger'))}</button>
        </div>
        <div class="table-scroll">
          ${renderPrioritizedTxTable(state, recentTxs, base)}
        </div>
      </section>
    `;
  }

  /* ------------------------------------------------------------------------
     VIEW 2: BANK ACCOUNTS (With Custom Bank Logos)
     ------------------------------------------------------------------------ */
  function renderAccountsView(state) {
    const snap = Analytics.computeSnapshot(state, Store.currentYearMonth());
    const base = snap.baseCurrency;

    return `
      <div class="page-header">
        <div>
          <h1 class="page-title">${esc(t('accountsTitle'))}</h1>
          <p class="page-subtitle">${esc(t('accountsSub', { base }))}</p>
        </div>
        <div class="page-actions">
          <button class="btn btn-outlined" data-action="open-transfer-modal">${Icons.icon('swap', 18)}<span>${esc(t('fxTransfer'))}</span></button>
          <button class="btn btn-contained" data-action="open-account-modal">${Icons.icon('add', 18)}<span>${esc(t('addAccount'))}</span></button>
        </div>
      </div>

      <section class="grid grid-3">
        ${snap.accountSummaries.length ? snap.accountSummaries.map((item) => {
          const acc = item.account;
          const country = Icons.getCountry(acc.country);
          const typeLabel = I18n.tGroup('accountTypes', acc.type);
          const isNeg = item.nativeBalance < 0;
          return `
            <article class="md-card interactive account-card" style="border-top-color:${esc(acc.color || '#1a73e8')};">
              <div class="account-card-head">
                <div style="display:flex;align-items:center;gap:12px;">
                  ${Icons.renderBankLogo(acc, false)}
                  <div>
                    <div class="account-name">${esc(acc.name)}</div>
                    <div class="account-inst">${country.flag} ${esc(acc.institution)} · ${esc(acc.maskedNumber || '')}</div>
                  </div>
                </div>
                <span class="chip chip-neutral mono">${esc(acc.currency)}</span>
              </div>

              <div style="display:flex;gap:6px;flex-wrap:wrap;">
                <span class="chip chip-primary">${esc(typeLabel)}</span>
                <span class="chip chip-neutral">${esc(country.name)}</span>
              </div>

              <div class="account-balances">
                <div>
                  <div style="font-size:11px;color:var(--md-text-muted);text-transform:uppercase;">${esc(t('nativeBalance'))}</div>
                  <div class="account-native-bal ${isNeg ? 'amount-neg' : ''}">${FX.formatMoney(item.nativeBalance, acc.currency)}</div>
                </div>
                <div style="text-align:right;">
                  <div style="font-size:11px;color:var(--md-text-muted);text-transform:uppercase;">${esc(t('inBase', { base }))}</div>
                  <div class="account-base-bal">${FX.formatMoney(item.baseBalance, base)}</div>
                </div>
              </div>

              <div style="display:flex;justify-content:space-between;align-items:center;padding-top:6px;border-top:1px solid var(--md-border-subtle);">
                <span class="mono" style="font-size:11px;color:var(--md-text-muted);">1 ${esc(acc.currency)} = ${item.fxRateToBase.toFixed(4)} ${esc(base)}</span>
                <div style="display:flex;gap:4px;">
                  <button class="btn btn-text" data-action="view-acc-statement" data-id="${esc(acc.id)}">${esc(t('statementShort'))}</button>
                  <button class="icon-btn" title="${esc(t('editBtn'))}" data-action="edit-account" data-id="${esc(acc.id)}">${Icons.icon('edit', 18)}</button>
                  <button class="icon-btn" title="${esc(t('deleteBtn'))}" data-action="delete-account" data-id="${esc(acc.id)}">${Icons.icon('delete', 18)}</button>
                </div>
              </div>
            </article>
          `;
        }).join('') : `
          <div class="md-card" style="grid-column:1/-1;">
            <div class="empty-state">
              ${Icons.icon('bank', 40)}
              <h3>${esc(t('noAccounts'))}</h3>
              <p>${esc(t('noAccountsDesc'))}</p>
              <button class="btn btn-contained mt-16" data-action="open-account-modal">${esc(t('addAccount'))}</button>
            </div>
          </div>
        `}
      </section>
    `;
  }

  /* ------------------------------------------------------------------------
     VIEW 3: PRIORITIZED LEDGER & EXPENDITURE (Tap Entry for Details + Refunds)
     ------------------------------------------------------------------------ */
  function renderTransactionsView(state) {
    const base = state.profile.baseCurrency || 'USD';
    const f = ui.txFilters;
    const countries = Array.from(new Set(state.accounts.map((a) => a.country)));

    const filtered = state.transactions.filter((tx) => {
      if (f.month !== 'ALL' && !(tx.date || '').startsWith(f.month)) return false;
      if (f.type !== 'ALL' && tx.type !== f.type) return false;
      if (f.accountId !== 'ALL' && tx.accountId !== f.accountId && tx.toAccountId !== f.accountId) return false;
      if (f.country !== 'ALL') {
        const acc = state.accounts.find((a) => a.id === tx.accountId);
        if (!acc || acc.country !== f.country) return false;
      }
      if (f.search) {
        const q = f.search.toLowerCase();
        const catLoc = I18n.tGroup('categories', tx.category).toLowerCase();
        const hay = `${tx.merchant || ''} ${tx.description || ''} ${tx.category || ''} ${catLoc} ${tx.reference || ''} ${tx.currency || ''} ${tx.billCurrency || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    }).sort((a, b) => (b.date === a.date ? b.id.localeCompare(a.id) : b.date.localeCompare(a.date)));

    let sumIn = 0;
    let sumOut = 0;
    filtered.forEach((tx) => {
      const val = FX.txAmountInCurrency(tx, base, state.fx.rates);
      if (tx.type === 'income' || tx.type === 'refund') sumIn += val;
      else if (tx.type === 'expense') sumOut += val;
    });

    return `
      <div class="page-header">
        <div>
          <h1 class="page-title">${esc(t('ledgerTitle'))}</h1>
          <p class="page-subtitle">${esc(t('ledgerSub'))}</p>
        </div>
        <div class="page-actions">
          <button class="btn btn-refund" data-action="open-refund-modal">${Icons.icon('refund', 18)}<span>${esc(t('issueRefund'))}</span></button>
          <button class="btn btn-outlined" data-action="open-transfer-modal">${Icons.icon('swap', 18)}<span>${esc(t('fxTransfer'))}</span></button>
          <button class="btn btn-contained" data-action="open-tx-modal">${Icons.icon('add', 18)}<span>${esc(t('recordEntry'))}</span></button>
        </div>
      </div>

      <div class="filter-bar mb-16">
        <div class="search-wrap">
          ${Icons.icon('search', 18)}
          <input type="text" id="txSearchInput" placeholder="${esc(t('searchPlaceholder'))}" value="${esc(f.search)}"/>
        </div>
        ${renderMonthDropdown('txMonthFilter', state, f.month, true)}
        <select id="txAccountFilter" aria-label="Filter by account">
          <option value="ALL">${esc(t('allAccounts'))}</option>
          ${state.accounts.map((a) => `<option value="${esc(a.id)}" ${f.accountId === a.id ? 'selected' : ''}>${esc(a.name)} (${esc(a.currency)})</option>`).join('')}
        </select>
        <select id="txCountryFilter" aria-label="Filter by country">
          <option value="ALL">${esc(t('allCountries'))}</option>
          ${countries.map((c) => `<option value="${esc(c)}" ${f.country === c ? 'selected' : ''}>${Icons.getCountry(c).flag} ${esc(Icons.getCountry(c).name)}</option>`).join('')}
        </select>
        <select id="txTypeFilter" aria-label="Filter by type">
          <option value="ALL">${esc(t('allTypes'))}</option>
          <option value="expense" ${f.type === 'expense' ? 'selected' : ''}>${esc(t('typeExpense'))}</option>
          <option value="income" ${f.type === 'income' ? 'selected' : ''}>${esc(t('typeIncome'))}</option>
          <option value="refund" ${f.type === 'refund' ? 'selected' : ''}>${esc(t('typeRefund'))}</option>
          <option value="transfer" ${f.type === 'transfer' ? 'selected' : ''}>${esc(t('typeTransfer'))}</option>
        </select>
      </div>

      <div style="display:flex;gap:10px;flex-wrap:wrap;margin-bottom:14px;align-items:center;">
        <span class="chip chip-neutral">${esc(t('matchingEntries', { n: filtered.length }))}</span>
        <span class="chip chip-positive">${esc(t('filteredIn', { val: FX.formatMoney(sumIn, base) }))}</span>
        <span class="chip chip-negative">${esc(t('filteredOut', { val: FX.formatMoney(sumOut, base) }))}</span>
        <span style="margin-left:auto;font-size:12px;color:var(--md-text-muted);">${esc(t('tapDetailHint'))}</span>
      </div>

      <div class="md-card">
        <div class="table-scroll">
          ${renderPrioritizedTxTable(state, filtered, base)}
        </div>
      </div>
    `;
  }

  function renderPrioritizedTxTable(state, txs, base) {
    if (!txs.length) {
      return `<div class="empty-state">${esc(t('noTxMatch'))}</div>`;
    }

    return `
      <table class="md-table">
        <thead>
          <tr>
            <th>${esc(t('colDate'))}</th>
            <th>${esc(t('colEntry'))}</th>
            <th>${esc(t('colAccount'))}</th>
            <th class="num">${esc(t('colAmount'))}</th>
          </tr>
        </thead>
        <tbody>
          ${txs.map((tx) => {
            const acc = state.accounts.find((a) => a.id === tx.accountId);
            const toAcc = tx.toAccountId ? state.accounts.find((a) => a.id === tx.toAccountId) : null;
            const catMeta = Store.CATEGORIES.find((c) => c.id === tx.category) || { color: '#5f6368' };
            const catLabel = I18n.tGroup('categories', tx.category);
            const baseVal = FX.txAmountInCurrency(tx, base, state.fx.rates);

            const isInflow = tx.type === 'income' || tx.type === 'refund';
            const signClass = tx.type === 'refund' ? 'amount-refund' : (isInflow ? 'amount-pos' : (tx.type === 'expense' ? 'amount-neg' : ''));
            const prefix = isInflow ? '+' : (tx.type === 'expense' ? '-' : '');

            const primaryAmt = tx.type === 'transfer' && toAcc
              ? `${FX.formatMoney(tx.amount, tx.currency)} → ${FX.formatMoney(tx.toAmount || tx.amount, toAcc.currency)}`
              : `${prefix}${FX.formatMoney(tx.amount, tx.currency, { codeSuffix: true })}`;

            const hasDiffBill = tx.billCurrency && tx.billCurrency !== tx.currency && Number(tx.billAmount) > 0;
            const billBadge = hasDiffBill
              ? `<span class="chip chip-warning mono" style="font-size:11px;padding:1px 8px;">${esc(FX.formatMoney(tx.billAmount, tx.billCurrency, { codeSuffix: true }))}</span>`
              : '';
            const refundBadge = tx.type === 'refund'
              ? `<span class="chip chip-purple" style="font-size:11px;padding:1px 8px;">${esc(t('typeRefund'))}</span>`
              : '';

            return `
              <tr class="clickable-row" data-action="open-tx-detail" data-id="${esc(tx.id)}">
                <td class="mono" style="white-space:nowrap;color:var(--md-text-secondary);">${esc(tx.date)}</td>
                <td>
                  <div style="font-weight:500;font-size:14px;">${esc(tx.merchant || catLabel)}</div>
                  <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:4px;align-items:center;">
                    <span class="chip chip-neutral" style="font-size:11px;padding:1px 8px;">
                      <span class="legend-dot" style="background:${esc(catMeta.color)};width:7px;height:7px;margin-right:4px;"></span>
                      ${esc(catLabel)}
                    </span>
                    ${refundBadge}
                    ${billBadge}
                  </div>
                </td>
                <td>
                  <div style="display:flex;align-items:center;gap:8px;">
                    ${Icons.renderBankLogo(acc, true)}
                    <span>${esc(acc ? acc.name : '—')}${toAcc ? ` → ${esc(toAcc.name)}` : ''}</span>
                  </div>
                </td>
                <td class="num">
                  <div class="mono ${signClass}" style="font-size:14px;">${esc(primaryAmt)}</div>
                  ${tx.currency !== base && tx.type !== 'transfer' ? `<div class="mono" style="font-size:11px;color:var(--md-text-muted);">${prefix}${FX.formatMoney(baseVal, base)}</div>` : ''}
                </td>
              </tr>
            `;
          }).join('')}
        </tbody>
      </table>
    `;
  }

  /* ------------------------------------------------------------------------
     VIEW 4: ASSETS & HOLDINGS
     ------------------------------------------------------------------------ */
  function renderAssetsView(state) {
    const snap = Analytics.computeSnapshot(state, Store.currentYearMonth());
    const base = snap.baseCurrency;
    const totalGain = snap.assetsBase - snap.assetsCostBase;
    const gainPct = snap.assetsCostBase > 0 ? (totalGain / snap.assetsCostBase) * 100 : 0;

    return `
      <div class="page-header">
        <div>
          <h1 class="page-title">${esc(t('assetsTitle'))}</h1>
          <p class="page-subtitle">${esc(t('assetsSub'))}</p>
        </div>
        <div class="page-actions">
          <button class="btn btn-contained" data-action="open-asset-modal">${Icons.icon('add', 18)}<span>${esc(t('addAsset'))}</span></button>
        </div>
      </div>

      <section class="grid grid-3 mb-24">
        <div class="md-card kpi-card kpi-blue">
          <div class="kpi-label">${esc(t('totalValuation'))}</div>
          <div class="kpi-value">${FX.formatMoney(snap.assetsBase, base)}</div>
          <div class="kpi-meta">${state.assets.length}</div>
        </div>
        <div class="md-card kpi-card kpi-teal">
          <div class="kpi-label">${esc(t('totalCostBasis'))}</div>
          <div class="kpi-value">${FX.formatMoney(snap.assetsCostBase, base)}</div>
          <div class="kpi-meta">${esc(base)}</div>
        </div>
        <div class="md-card kpi-card ${totalGain >= 0 ? 'kpi-green' : 'kpi-red'}">
          <div class="kpi-label">${esc(t('unrealizedGain'))}</div>
          <div class="kpi-value ${totalGain >= 0 ? 'amount-pos' : 'amount-neg'}">${FX.formatMoney(totalGain, base, { showPlus: true })}</div>
          <div class="kpi-meta"><span class="chip ${totalGain >= 0 ? 'chip-positive' : 'chip-negative'}">${gainPct >= 0 ? '+' : ''}${gainPct.toFixed(2)}%</span></div>
        </div>
      </section>

      <section class="grid grid-2">
        <div class="md-card">
          <div class="md-card-header"><h2 class="md-card-title">${esc(t('allocByClass'))}</h2></div>
          <div class="md-card-body">
            ${Charts.renderDonutChart(snap.assetClassBreakdown, base, null, (k) => I18n.tGroup('assetClasses', k))}
          </div>
        </div>

        <div class="md-card">
          <div class="md-card-header"><h2 class="md-card-title">${esc(t('holdingsByCur', { base }))}</h2></div>
          <div class="md-card-body">
            ${Charts.renderExposureBars(
              snap.assetSummaries.reduce((m, s) => {
                m[s.asset.currency] = (m[s.asset.currency] || 0) + s.baseValue;
                return m;
              }, {}),
              base,
              (c) => `${c} — ${FX.getCurrencyMeta(c).name}`
            )}
          </div>
        </div>
      </section>

      <section class="md-card mt-24">
        <div class="md-card-header"><h2 class="md-card-title">${esc(t('holdingsRegister'))}</h2></div>
        <div class="table-scroll">
          <table class="md-table">
            <thead>
              <tr>
                <th>${esc(t('assetName'))}</th>
                <th>${esc(t('assetClass'))}</th>
                <th class="num">${esc(t('unitsLabel'))}</th>
                <th class="num">${esc(t('nativeCol'))}</th>
                <th class="num">${esc(base)}</th>
                <th class="num">${esc(t('unrealizedGain'))}</th>
                <th class="num"></th>
              </tr>
            </thead>
            <tbody>
              ${snap.assetSummaries.length ? snap.assetSummaries.map((item) => {
                const a = item.asset;
                const c = Icons.getCountry(a.country);
                const cls = item.unrealizedGainBase >= 0 ? 'amount-pos' : 'amount-neg';
                return `
                  <tr>
                    <td>
                      <div style="font-weight:500;">${esc(a.name)}</div>
                      <div style="font-size:11px;color:var(--md-text-secondary);">${esc(a.valuationDate || '—')}</div>
                    </td>
                    <td>${c.flag} ${esc(I18n.tGroup('assetClasses', a.assetClass))}</td>
                    <td class="num mono">${Number(a.units || 1).toLocaleString()}</td>
                    <td class="num mono">${FX.formatMoney(a.currentValue, a.currency, { codeSuffix: true })}</td>
                    <td class="num mono"><strong>${FX.formatMoney(item.baseValue, base)}</strong></td>
                    <td class="num mono ${cls}">${FX.formatMoney(item.unrealizedGainBase, base, { showPlus: true })} (${item.unrealizedPct.toFixed(1)}%)</td>
                    <td class="num" style="white-space:nowrap;">
                      <button class="icon-btn" data-action="edit-asset" data-id="${esc(a.id)}">${Icons.icon('edit', 18)}</button>
                      <button class="icon-btn" data-action="delete-asset" data-id="${esc(a.id)}">${Icons.icon('delete', 18)}</button>
                    </td>
                  </tr>
                `;
              }).join('') : '<tr><td colspan="7" class="empty-state">—</td></tr>'}
            </tbody>
          </table>
        </div>
      </section>
    `;
  }

  /* ------------------------------------------------------------------------
     VIEW 5: FINANCIAL WELLBEING ANALYSIS (Dropdown Month Selector)
     ------------------------------------------------------------------------ */
  function renderWellbeingView(state) {
    const snap = Analytics.computeSnapshot(state, ui.wellbeingMonth);
    const base = snap.baseCurrency;
    const wb = snap.wellbeing;

    return `
      <div class="page-header">
        <div>
          <h1 class="page-title">${esc(t('wellbeingPageTitle'))}</h1>
          <p class="page-subtitle">${esc(t('wellbeingPageSub'))}</p>
        </div>
        <div class="page-actions">
          ${renderMonthDropdown('wellbeingMonthPicker', state, ui.wellbeingMonth, false)}
        </div>
      </div>

      <section class="grid grid-asym">
        <div class="md-card">
          <div class="md-card-header">
            <div>
              <h2 class="md-card-title">${esc(t('wellbeingScoreBreakdown'))}</h2>
              <p class="md-card-subtitle">${esc(I18n.formatMonthLabel(snap.ym, false))}</p>
            </div>
          </div>
          <div class="md-card-body">
            ${Charts.renderWellbeingGauge(wb.total, wb.band, wb.bandColor)}
            <div class="pillar-list mt-24">
              ${wb.pillars.map((p) => {
                const ratio = (p.score / p.max) * 100;
                const fillColor = ratio >= 75 ? '#137333' : (ratio >= 50 ? 'var(--md-primary)' : '#e37400');
                return `
                  <div>
                    <div class="pillar-item-head">
                      <strong>${esc(p.name)}</strong>
                      <span class="mono"><strong>${p.score} / ${p.max}</strong> · ${esc(p.metric)}</span>
                    </div>
                    <div class="progress-track">
                      <div class="progress-fill" style="width:${ratio.toFixed(1)}%;background:${fillColor};"></div>
                    </div>
                    <div class="pillar-item-sub">${esc(p.detail)}</div>
                  </div>
                `;
              }).join('')}
            </div>
          </div>
        </div>

        <div style="display:flex;flex-direction:column;gap:18px;">
          <div class="md-card">
            <div class="md-card-header"><h2 class="md-card-title">${esc(t('actionableInsights'))}</h2></div>
            <div class="md-card-body">
              <div class="insight-list">
                ${wb.insights.map((ins) => {
                  const ic = ins.level === 'good' ? 'check' : (ins.level === 'warn' ? 'warning' : 'info');
                  const icColor = ins.level === 'good' ? 'var(--md-positive)' : (ins.level === 'warn' ? 'var(--md-warning)' : 'var(--md-info)');
                  return `
                    <div class="insight-item ${ins.level}">
                      <span style="color:${icColor};">${Icons.icon(ic, 20)}</span>
                      <div>
                        <div style="font-weight:500;font-size:13px;">${esc(ins.title)}</div>
                        <div style="font-size:12px;color:var(--md-text-secondary);margin-top:2px;">${esc(ins.text)}</div>
                      </div>
                    </div>
                  `;
                }).join('')}
              </div>
            </div>
          </div>

          <div class="md-card">
            <div class="md-card-header"><h2 class="md-card-title">${esc(t('countryExposureTitle', { base }))}</h2></div>
            <div class="md-card-body">
              ${Charts.renderExposureBars(snap.countryExposure, base, (c) => {
                const m = Icons.getCountry(c);
                return `${m.flag} ${m.name}`;
              })}
            </div>
          </div>
        </div>
      </section>
    `;
  }

  /* ------------------------------------------------------------------------
     VIEW 6: WHAT-IF & SCENARIO AFFORDABILITY CALCULATOR
     ------------------------------------------------------------------------ */
  function ensureScenarioDraft(state) {
    if (!ui.scenarioDraft) {
      if (state.scenarios && state.scenarios.length) {
        ui.scenarioDraft = JSON.parse(JSON.stringify(state.scenarios[0]));
      } else {
        ui.scenarioDraft = {
          id: '',
          name: I18n.getLang() === 'zh-HK' ? '東京秋季 7 天之旅' : 'Tokyo Autumn Trip',
          currency: 'JPY',
          baseCost: 300000,
          bufferPct: 10,
          fundingAccountId: 'ALL_LIQUID',
          monthsAhead: 2,
          items: []
        };
      }
    }
    return ui.scenarioDraft;
  }

  function computeScenarioEvaluation(state, draft) {
    const snap = Analytics.computeSnapshot(state, Store.currentYearMonth());
    const base = snap.baseCurrency;
    const rates = state.fx.rates;

    const itemsTotal = (draft.items || []).reduce((s, it) => s + (Number(it.amount) || 0), 0);
    const rawCost = itemsTotal > 0 ? itemsTotal : (Number(draft.baseCost) || 0);
    const totalEventCost = rawCost * (1 + (Number(draft.bufferPct) || 0) / 100);
    const totalCostBase = FX.convert(totalEventCost, draft.currency, base, rates);

    let availableBeforeBase = snap.liquidCashBase;
    let fundingNativeCurrency = base;
    let fundingNativeBefore = snap.liquidCashBase;

    if (draft.fundingAccountId && draft.fundingAccountId !== 'ALL_LIQUID') {
      const found = snap.accountSummaries.find((s) => s.account.id === draft.fundingAccountId);
      if (found) {
        availableBeforeBase = Math.max(0, found.baseBalance);
        fundingNativeCurrency = found.account.currency;
        fundingNativeBefore = found.nativeBalance;
      }
    }

    const months = Math.max(0, Number(draft.monthsAhead) || 0);
    const projectedSavingsBase = months * Math.max(0, snap.avgMonthlySurplus);
    const projectedPoolBase = availableBeforeBase + projectedSavingsBase;
    const remainingAfterBase = projectedPoolBase - totalCostBase;

    const costInFundingNative = FX.convert(totalEventCost, draft.currency, fundingNativeCurrency, rates);
    const projectedSavingsNative = FX.convert(projectedSavingsBase, base, fundingNativeCurrency, rates);
    const remainingFundingNative = fundingNativeBefore + projectedSavingsNative - costInFundingNative;

    const totalLiquidAfterBase = Math.max(0, snap.liquidCashBase + projectedSavingsBase - totalCostBase);
    const runwayAfter = snap.burnBaseline > 0 ? totalLiquidAfterBase / snap.burnBaseline : snap.runwayMonths;

    let status = 'affordable';
    if (remainingAfterBase < 0) status = 'shortfall';
    else if (runwayAfter < 3 || remainingAfterBase < totalCostBase * 0.25) status = 'caution';

    return {
      base,
      rawCost,
      totalEventCost,
      totalCostBase,
      availableBeforeBase,
      projectedSavingsBase,
      remainingAfterBase,
      fundingNativeCurrency,
      costInFundingNative,
      remainingFundingNative,
      runwayBefore: snap.runwayMonths,
      runwayAfter,
      status
    };
  }

  function renderScenariosView(state) {
    const draft = ensureScenarioDraft(state);
    const ev = computeScenarioEvaluation(state, draft);

    const statusMeta = {
      affordable: { label: t('verdictAffordable'), chip: 'chip-positive', cls: 'affordable' },
      caution: { label: t('verdictCaution'), chip: 'chip-warning', cls: 'caution' },
      shortfall: { label: t('verdictShortfall'), chip: 'chip-negative', cls: 'shortfall' }
    }[ev.status];

    return `
      <div class="page-header">
        <div>
          <h1 class="page-title">${esc(t('scenarioTitle'))}</h1>
          <p class="page-subtitle">${esc(t('scenarioSub'))}</p>
        </div>
        <div class="page-actions">
          <button class="btn btn-contained" data-action="save-scenario">${Icons.icon('add', 18)}<span>${esc(t('saveScenario'))}</span></button>
        </div>
      </div>

      <section class="grid grid-asym">
        <div class="md-card">
          <div class="md-card-header"><h2 class="md-card-title">${esc(t('scenarioBuilder'))}</h2></div>
          <div class="md-card-body">
            <div class="form-grid">
              <div class="field full">
                <label for="scnName">${esc(t('scenarioName'))}</label>
                <input id="scnName" value="${esc(draft.name)}" placeholder="${esc(t('scenarioNamePlaceholder'))}"/>
              </div>

              <div class="field">
                <label for="scnCurrency">${esc(t('scenarioCurrency'))}</label>
                <select id="scnCurrency">
                  ${Object.keys(FX.CURRENCIES).map((c) => `<option value="${c}" ${c === draft.currency ? 'selected' : ''}>${c} — ${esc(FX.getCurrencyMeta(c).name)}</option>`).join('')}
                </select>
              </div>

              <div class="field">
                <label for="scnBaseCost">${esc(t('scenarioBaseCost'))} (${esc(draft.currency)})</label>
                <input type="number" step="0.01" min="0" id="scnBaseCost" value="${Number(draft.baseCost || 0)}" ${(draft.items && draft.items.length) ? 'disabled' : ''}/>
              </div>

              <div class="field">
                <label for="scnBuffer">${esc(t('scenarioBuffer'))}</label>
                <input type="number" step="1" min="0" max="100" id="scnBuffer" value="${Number(draft.bufferPct || 0)}"/>
              </div>

              <div class="field">
                <label for="scnMonths">${esc(t('scenarioMonthsAhead'))}</label>
                <select id="scnMonths">
                  ${[0, 1, 2, 3, 4, 6, 9, 12, 18, 24].map((m) => `<option value="${m}" ${Number(draft.monthsAhead) === m ? 'selected' : ''}>${m}</option>`).join('')}
                </select>
              </div>

              <div class="field full">
                <label for="scnFunding">${esc(t('scenarioFunding'))}</label>
                <select id="scnFunding">
                  <option value="ALL_LIQUID" ${draft.fundingAccountId === 'ALL_LIQUID' ? 'selected' : ''}>${esc(t('scenarioAllLiquid'))}</option>
                  ${state.accounts.filter((a) => Store.ACCOUNT_TYPES[a.type] && !Store.ACCOUNT_TYPES[a.type].isLiability).map((a) => {
                    const b = Analytics.getAccountBalance(a, state.transactions);
                    return `<option value="${esc(a.id)}" ${draft.fundingAccountId === a.id ? 'selected' : ''}>${esc(a.name)} (${FX.formatMoney(b, a.currency, { codeSuffix: true })})</option>`;
                  }).join('')}
                </select>
              </div>

              <div class="field full">
                <div style="display:flex;justify-content:space-between;align-items:center;">
                  <label>${esc(t('scenarioLineItems'))}</label>
                  <button type="button" class="btn btn-text" data-action="add-scn-item">${Icons.icon('add', 16)}<span>${esc(t('addLineItem'))}</span></button>
                </div>
                <div style="display:flex;flex-direction:column;gap:8px;margin-top:6px;">
                  ${(draft.items || []).map((it, idx) => `
                    <div style="display:flex;gap:8px;align-items:center;">
                      <input type="text" data-scn-item-lbl="${idx}" value="${esc(it.label)}" placeholder="Item" style="flex:1;min-height:36px;padding:6px 10px;border:1px solid var(--md-border);border-radius:4px;"/>
                      <input type="number" step="0.01" data-scn-item-amt="${idx}" value="${Number(it.amount || 0)}" style="width:130px;min-height:36px;padding:6px 10px;border:1px solid var(--md-border);border-radius:4px;font-family:var(--font-mono);text-align:right;"/>
                      <button type="button" class="icon-btn" data-action="del-scn-item" data-idx="${idx}">${Icons.icon('delete', 18)}</button>
                    </div>
                  `).join('')}
                </div>
              </div>
            </div>
          </div>
        </div>

        <!-- Live Verdict & Remaining Funds -->
        <div style="display:flex;flex-direction:column;gap:18px;">
          <div class="scenario-verdict ${statusMeta.cls}">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;">
              <span class="chip ${statusMeta.chip}">${esc(statusMeta.label)}</span>
              <span class="mono" style="font-size:12px;color:var(--md-text-secondary);">${FX.formatMoney(ev.totalEventCost, draft.currency, { codeSuffix: true })}</span>
            </div>

            <div style="margin-top:14px;">
              <div style="font-size:12px;color:var(--md-text-secondary);">${esc(t('cashRemainingAfter'))} (${esc(ev.base)})</div>
              <div class="mono ${ev.remainingAfterBase >= 0 ? 'amount-pos' : 'amount-neg'}" style="font-size:30px;font-weight:700;margin-top:2px;">
                ${FX.formatMoney(ev.remainingAfterBase, ev.base)}
              </div>
              ${ev.fundingNativeCurrency !== ev.base ? `
                <div class="mono" style="font-size:13px;color:var(--md-text-secondary);margin-top:4px;">
                  ${esc(t('nativeFundingImpact', { cur: ev.fundingNativeCurrency }))}: <strong>${FX.formatMoney(ev.remainingFundingNative, ev.fundingNativeCurrency, { codeSuffix: true })}</strong>
                </div>
              ` : ''}
            </div>

            <div class="detail-kv-grid">
              <div class="detail-kv-item">
                <div class="detail-kv-label">${esc(t('cashAvailableBefore'))}</div>
                <div class="detail-kv-value mono">${FX.formatMoney(ev.availableBeforeBase, ev.base)}</div>
              </div>
              <div class="detail-kv-item">
                <div class="detail-kv-label">${esc(t('projectedSavingsAdded'))}</div>
                <div class="detail-kv-value mono amount-pos">+${FX.formatMoney(ev.projectedSavingsBase, ev.base)}</div>
              </div>
              <div class="detail-kv-item">
                <div class="detail-kv-label">${esc(t('totalScenarioCost'))}</div>
                <div class="detail-kv-value mono amount-neg">-${FX.formatMoney(ev.totalCostBase, ev.base)}</div>
              </div>
              <div class="detail-kv-item">
                <div class="detail-kv-label">${esc(t('runwayImpact'))}</div>
                <div class="detail-kv-value mono">${ev.runwayBefore.toFixed(1)} → <strong>${ev.runwayAfter.toFixed(1)}</strong></div>
              </div>
            </div>
          </div>

          <div class="md-card">
            <div class="md-card-header"><h2 class="md-card-title">${esc(t('savedScenarios'))}</h2></div>
            <div class="md-card-body">
              ${(state.scenarios && state.scenarios.length) ? `
                <div style="display:flex;flex-direction:column;gap:10px;">
                  ${state.scenarios.map((s) => {
                    const res = computeScenarioEvaluation(state, s);
                    return `
                      <div style="display:flex;justify-content:space-between;align-items:center;padding:10px 12px;border:1px solid var(--md-border-subtle);border-radius:8px;background:var(--md-bg);">
                        <div style="cursor:pointer;flex:1;" data-action="load-scenario" data-id="${esc(s.id)}">
                          <div style="font-weight:500;">${esc(s.name)}</div>
                          <div class="mono" style="font-size:12px;color:var(--md-text-secondary);">
                            ${FX.formatMoney(res.totalEventCost, s.currency, { codeSuffix: true })} · ${esc(t('cashRemainingAfter'))}: <strong class="${res.remainingAfterBase >= 0 ? 'amount-pos' : 'amount-neg'}">${FX.formatMoney(res.remainingAfterBase, res.base)}</strong>
                          </div>
                        </div>
                        <button class="icon-btn" data-action="delete-scenario" data-id="${esc(s.id)}">${Icons.icon('delete', 18)}</button>
                      </div>
                    `;
                  }).join('')}
                </div>
              ` : '<div class="empty-state">—</div>'}
            </div>
          </div>
        </div>
      </section>
    `;
  }

  /* ------------------------------------------------------------------------
     VIEW 7: MONTHLY STATEMENT (Dropdown Month Picker)
     ------------------------------------------------------------------------ */
  function renderStatementView(state) {
    const base = ui.statementOpts.baseCurrency || state.profile.baseCurrency || 'USD';
    const countries = Array.from(new Set(state.accounts.map((a) => a.country)));
    const opts = {
      ym: ui.statementOpts.ym || Store.currentYearMonth(),
      scope: ui.statementOpts.scope || 'ALL',
      baseCurrency: base
    };

    return `
      <div class="page-header no-print">
        <div>
          <h1 class="page-title">${esc(t('stmtPageTitle'))}</h1>
          <p class="page-subtitle">${esc(t('stmtPageSub'))}</p>
        </div>
        <div class="page-actions">
          <button class="btn btn-secondary" data-action="export-stmt-excel">${Icons.icon('excel', 18)}<span>${esc(t('exportExcel'))}</span></button>
          <button class="btn btn-contained" data-action="print-statement">${Icons.icon('print', 18)}<span>${esc(t('printPdf'))}</span></button>
        </div>
      </div>

      <div class="statement-controls no-print">
        <div class="field">
          <label for="stmtMonthInput">${esc(t('stmtMonthLabel'))}</label>
          ${renderMonthDropdown('stmtMonthInput', state, opts.ym, false)}
        </div>

        <div class="field" style="min-width:240px;flex:1;">
          <label for="stmtScopeSelect">${esc(t('stmtScopeLabel'))}</label>
          <select id="stmtScopeSelect">
            <option value="ALL" ${opts.scope === 'ALL' ? 'selected' : ''}>${esc(t('allAccountsConsolidated'))}</option>
            ${countries.map((c) => {
              const cm = Icons.getCountry(c);
              return `<option value="COUNTRY:${esc(c)}" ${opts.scope === `COUNTRY:${c}` ? 'selected' : ''}>${cm.flag} ${esc(t('countryGroupPrefix'))}: ${esc(cm.name)}</option>`;
            }).join('')}
            ${state.accounts.map((a) => `<option value="ACC:${esc(a.id)}" ${opts.scope === `ACC:${a.id}` ? 'selected' : ''}>${esc(t('bankAccountPrefix'))}: ${esc(a.name)} (${esc(a.currency)})</option>`).join('')}
          </select>
        </div>

        <div class="field">
          <label for="stmtBaseCurrency">${esc(t('stmtCurrencyLabel'))}</label>
          <select id="stmtBaseCurrency">
            ${Object.keys(FX.CURRENCIES).map((c) => `<option value="${c}" ${c === base ? 'selected' : ''}>${c} — ${esc(FX.getCurrencyMeta(c).name)}</option>`).join('')}
          </select>
        </div>
      </div>

      ${Statement.renderStatementHTML(state, opts)}
    `;
  }

  /* ------------------------------------------------------------------------
     VIEW 8: SYSTEM & BRANDING CUSTOMIZATION PANEL
     ------------------------------------------------------------------------ */
  function renderBrandingView(state) {
    const sys = state.system || {};
    const curColor = (sys.themeColor || '#1a73e8').toLowerCase();

    return `
      <div class="page-header">
        <div>
          <h1 class="page-title">${esc(t('brandingTitle'))}</h1>
          <p class="page-subtitle">${esc(t('brandingSub'))}</p>
        </div>
      </div>

      <section class="grid grid-2">
        <div class="md-card">
          <div class="md-card-header"><h2 class="md-card-title">${esc(t('platformIdentity'))}</h2></div>
          <div class="md-card-body">
            <form id="brandingForm" class="form-grid">
              <div class="field full">
                <label for="sysAppName">${esc(t('platformNameLabel'))}</label>
                <input id="sysAppName" value="${esc(sys.appName || 'Meridian Ledger')}" required/>
              </div>
              <div class="field full">
                <label for="sysAppSub">${esc(t('platformSubLabel'))}</label>
                <input id="sysAppSub" value="${esc(sys.appSubtitle || '')}"/>
              </div>
              <div class="field">
                <label for="sysHolderName">${esc(t('holderNameLabel'))}</label>
                <input id="sysHolderName" value="${esc(state.profile.holderName || '')}"/>
              </div>
              <div class="field">
                <label for="sysHolderSub">${esc(t('holderSubLabel'))}</label>
                <input id="sysHolderSub" value="${esc(state.profile.holderSubtitle || '')}"/>
              </div>
              <div class="field full">
                <label for="sysFooterNote">${esc(t('stmtFooterLabel'))}</label>
                <textarea id="sysFooterNote">${esc(state.profile.statementFooterNote || '')}</textarea>
              </div>
              <div class="field full">
                <label for="sysLangPref">${esc(t('langLabel'))}</label>
                <select id="sysLangPref">
                  <option value="en" ${sys.language === 'en' ? 'selected' : ''}>English</option>
                  <option value="zh-HK" ${sys.language === 'zh-HK' ? 'selected' : ''}>繁體中文（香港）</option>
                </select>
              </div>
              <div class="full" style="display:flex;justify-content:flex-end;">
                <button type="submit" class="btn btn-contained">${esc(t('saveBrandingBtn'))}</button>
              </div>
            </form>
          </div>
        </div>

        <div style="display:flex;flex-direction:column;gap:18px;">
          <div class="md-card">
            <div class="md-card-header"><h2 class="md-card-title">${esc(t('platformLogoLabel'))}</h2></div>
            <div class="md-card-body">
              <div style="display:flex;align-items:center;gap:16px;margin-bottom:14px;">
                <div class="brand-icon" style="width:56px;height:56px;background:var(--md-primary);border:none;">
                  ${sys.logoDataUrl ? `<img src="${esc(sys.logoDataUrl)}" alt="Logo"/>` : Icons.icon('bank', 28)}
                </div>
                <div style="font-size:12.5px;color:var(--md-text-secondary);">${esc(t('uploadLogoHint'))}</div>
              </div>
              <div style="display:flex;gap:10px;flex-wrap:wrap;">
                <input type="file" id="sysLogoUpload" accept="image/*" hidden/>
                <button type="button" class="btn btn-outlined" data-action="trigger-sys-logo">${Icons.icon('upload', 18)}<span>${esc(t('platformLogoLabel'))}</span></button>
                ${sys.logoDataUrl ? `<button type="button" class="btn btn-text" data-action="reset-sys-logo">${esc(t('resetLogo'))}</button>` : ''}
              </div>
            </div>
          </div>

          <div class="md-card">
            <div class="md-card-header">
              <div>
                <h2 class="md-card-title">${esc(t('themeColorTitle'))}</h2>
                <p class="md-card-subtitle">${esc(t('themeColorSub'))}</p>
              </div>
            </div>
            <div class="md-card-body">
              <div class="swatch-row">
                ${Store.THEME_PRESETS.map((p) => `
                  <button type="button" class="theme-swatch ${curColor === p.primary.toLowerCase() ? 'active' : ''}"
                    style="background:${p.primary};"
                    title="${esc(p.name)}"
                    data-action="pick-theme-color"
                    data-color="${p.primary}"></button>
                `).join('')}
                <input type="color" id="sysCustomColor" value="${esc(sys.themeColor || '#1a73e8')}" style="width:40px;height:34px;border:1px solid var(--md-border);border-radius:6px;padding:2px;cursor:pointer;"/>
              </div>
            </div>
          </div>
        </div>
      </section>
    `;
  }

  /* ------------------------------------------------------------------------
     VIEW 9: FX RATES & DATA MANAGEMENT (Secondary CSV Tools Here)
     ------------------------------------------------------------------------ */
  function renderSettingsView(state) {
    const base = state.profile.baseCurrency || 'USD';
    const rates = state.fx.rates || FX.DEFAULT_RATES_PER_USD;

    return `
      <div class="page-header">
        <div>
          <h1 class="page-title">${esc(t('settingsTitle'))}</h1>
          <p class="page-subtitle">${esc(t('settingsSub'))}</p>
        </div>
        <div class="page-actions">
          <button class="btn btn-outlined" data-action="fetch-live-fx" ${ui.fxBusy ? 'disabled' : ''}>
            ${Icons.icon('refresh', 18)}<span>${esc(ui.fxBusy ? t('fetchingLiveFx') : t('fetchLiveFx'))}</span>
          </button>
        </div>
      </div>

      <section class="grid grid-asym">
        <div class="md-card">
          <div class="md-card-header">
            <div>
              <h2 class="md-card-title">${esc(t('fxTableTitle'))}</h2>
              <p class="md-card-subtitle">${esc(state.fx.source)} · ${new Date(state.fx.updatedAt).toLocaleString()}</p>
            </div>
            <button class="btn btn-contained" data-action="save-fx-table">${esc(t('saveManualRates'))}</button>
          </div>
          <div class="table-scroll">
            <table class="md-table">
              <thead>
                <tr>
                  <th>CCY</th>
                  <th>Name</th>
                  <th class="num">1 USD =</th>
                  <th class="num">${esc(base)}</th>
                </tr>
              </thead>
              <tbody>
                ${Object.keys(FX.CURRENCIES).map((code) => {
                  const meta = FX.getCurrencyMeta(code);
                  const val = rates[code] || FX.DEFAULT_RATES_PER_USD[code] || 1;
                  const toBase = FX.getRate(code, base, rates);
                  return `
                    <tr>
                      <td class="mono"><strong>${esc(code)}</strong></td>
                      <td>${esc(meta.name)}</td>
                      <td class="num">
                        <input type="number" step="0.0001" min="0.0001" data-fx-code="${esc(code)}" value="${val}"
                          ${code === 'USD' ? 'disabled' : ''}
                          style="width:120px;text-align:right;padding:5px 8px;border:1px solid var(--md-border);border-radius:4px;font-family:var(--font-mono);"/>
                      </td>
                      <td class="num mono">1 ${esc(code)} = ${toBase.toFixed(4)} ${esc(base)}</td>
                    </tr>
                  `;
                }).join('')}
              </tbody>
            </table>
          </div>
        </div>

        <div class="md-card">
          <div class="md-card-header"><h2 class="md-card-title">${esc(t('dataToolsTitle'))}</h2></div>
          <div class="md-card-body" style="display:flex;flex-direction:column;gap:10px;">
            <button class="btn btn-outlined" data-action="export-json">${Icons.icon('download', 18)}<span>${esc(t('exportJson'))}</span></button>
            <button class="btn btn-outlined" data-action="trigger-json-import">${Icons.icon('upload', 18)}<span>${esc(t('restoreJson'))}</span></button>
            <input type="file" id="jsonImportInput" accept=".json,application/json" hidden/>
            <hr style="border:none;border-top:1px solid var(--md-border-subtle);width:100%;margin:4px 0;"/>
            <button class="btn btn-text" data-action="export-tx-csv">${Icons.icon('download', 18)}<span>${esc(t('exportAllTxCsv'))}</span></button>
            <button class="btn btn-text" data-action="open-csv-import">${Icons.icon('upload', 18)}<span>${esc(t('importBankCsv'))}</span></button>
            <hr style="border:none;border-top:1px solid var(--md-border-subtle);width:100%;margin:4px 0;"/>
            <button class="btn btn-outlined" data-action="reset-demo">${Icons.icon('refresh', 18)}<span>${esc(t('reloadDemo'))}</span></button>
            <button class="btn btn-danger-outlined" data-action="clear-all">${Icons.icon('delete', 18)}<span>${esc(t('startClean'))}</span></button>
          </div>
        </div>
      </section>
    `;
  }

  /* ------------------------------------------------------------------------
     MODALS: ENTRY DETAILS (TAP ROW), ENTRY / REFUND / BILLS, ACCOUNT LOGO, ASSET
     ------------------------------------------------------------------------ */
  function openTransactionDetailModal(txId) {
    const state = Store.getState();
    const tx = state.transactions.find((x) => x.id === txId);
    if (!tx) return;

     const safeEsc = (Icons && typeof Icons.escapeHtml === 'function')
  ? Icons.escapeHtml
  : (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const safeIcon = (name, size) => (Icons && typeof Icons.icon === 'function') ? Icons.icon(name, size) : '';
const safeLogo = (account, small) => (Icons && typeof Icons.renderBankLogo === 'function') ? Icons.renderBankLogo(account, small) : '';


    const base = state.profile.baseCurrency || 'USD';
    const acc = state.accounts.find((a) => a.id === tx.accountId);
    const toAcc = tx.toAccountId ? state.accounts.find((a) => a.id === tx.toAccountId) : null;
    const linked = tx.linkedTxId ? state.transactions.find((x) => x.id === tx.linkedTxId) : null;
    const catLabel = I18n.tGroup('categories', tx.category);
    const baseVal = FX.txAmountInCurrency(tx, base, state.fx.rates);

    const hasBillDiff = tx.billCurrency && tx.billCurrency !== tx.currency && Number(tx.billAmount) > 0;
    const billText = hasBillDiff
      ? FX.formatMoney(tx.billAmount, tx.billCurrency, { codeSuffix: true })
      : FX.formatMoney(tx.amount, tx.currency, { codeSuffix: true });

    const settledText = tx.type === 'transfer' && toAcc
      ? `${FX.formatMoney(tx.amount, tx.currency, { codeSuffix: true })} → ${FX.formatMoney(tx.toAmount || tx.amount, toAcc.currency, { codeSuffix: true })}`
      : FX.formatMoney(tx.amount, tx.currency, { codeSuffix: true });

    const body = `
      <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;padding-bottom:14px;border-bottom:1px solid var(--md-border-subtle);">
        <div style="display:flex;align-items:center;gap:12px;">
          ${Icons.renderBankLogo(acc, false)}
          <div>
            <div style="font-size:17px;font-weight:600;">${esc(tx.merchant || catLabel)}</div>
            <div style="font-size:12px;color:var(--md-text-secondary);">${esc(tx.date)} · ${esc(catLabel)}</div>
          </div>
        </div>
        <div class="mono" style="font-size:20px;font-weight:700;color:${tx.type === 'refund' ? 'var(--md-accent-purple)' : (tx.type === 'income' ? 'var(--md-positive)' : (tx.type === 'expense' ? 'var(--md-negative)' : 'var(--md-text-primary)'))};">
          ${tx.type === 'income' || tx.type === 'refund' ? '+' : (tx.type === 'expense' ? '-' : '')}${esc(FX.formatMoney(tx.amount, tx.currency, { codeSuffix: true }))}
        </div>
      </div>

      <div class="detail-kv-grid">
        <div class="detail-kv-item">
          <div class="detail-kv-label">${esc(t('billOriginal'))}</div>
          <div class="detail-kv-value mono">${esc(billText)}</div>
        </div>
        <div class="detail-kv-item">
          <div class="detail-kv-label">${esc(t('settledAccount'))}</div>
          <div class="detail-kv-value mono">${esc(settledText)}</div>
        </div>
        <div class="detail-kv-item">
          <div class="detail-kv-label">${esc(t('colAccount'))}</div>
          <div class="detail-kv-value">${esc(acc ? acc.name : '—')}${toAcc ? ` → ${esc(toAcc.name)}` : ''}</div>
        </div>
        <div class="detail-kv-item">
          <div class="detail-kv-label">${esc(t('baseEquivalent', { base }))}</div>
          <div class="detail-kv-value mono">${esc(FX.formatMoney(baseVal, base, { codeSuffix: true }))}</div>
        </div>
        <div class="detail-kv-item">
          <div class="detail-kv-label">${esc(t('lockedFx'))}</div>
          <div class="detail-kv-value mono">1 ${esc(tx.currency)} = ${Number(tx.fxRateToBaseLocked || FX.getRate(tx.currency, base, state.fx.rates)).toFixed(4)} ${esc(tx.lockedBaseCurrency || base)}</div>
        </div>
        <div class="detail-kv-item">
          <div class="detail-kv-label">${esc(t('referenceLabel'))}</div>
          <div class="detail-kv-value mono">${esc(tx.reference || '—')}</div>
        </div>
        ${linked ? `
          <div class="detail-kv-item" style="grid-column:1/-1;">
            <div class="detail-kv-label">${esc(t('linkedExpense'))}</div>
            <div class="detail-kv-value">${esc(linked.date)} · ${esc(linked.merchant || linked.category)} (${esc(FX.formatMoney(linked.amount, linked.currency, { codeSuffix: true }))})</div>
          </div>
        ` : ''}
        <div class="detail-kv-item" style="grid-column:1/-1;">
          <div class="detail-kv-label">${esc(t('memoLabel'))}</div>
          <div class="detail-kv-value">${esc(tx.description || '—')}</div>
        </div>
      </div>
    `;

    const actions = `
      <button type="button" class="btn btn-danger-outlined" id="detailDeleteBtn">${Icons.icon('delete', 16)}<span>${esc(t('deleteBtn'))}</span></button>
      ${tx.type === 'expense' ? `<button type="button" class="btn btn-refund" id="detailRefundBtn">${Icons.icon('refund', 16)}<span>${esc(t('refundThisBtn'))}</span></button>` : ''}
      <button type="button" class="btn btn-outlined" id="detailEditBtn">${Icons.icon('edit', 16)}<span>${esc(t('editBtn'))}</span></button>
      <button type="button" class="btn btn-contained" id="detailCloseBtn">${esc(t('cancelBtn'))}</button>
    `;

    openModal(t('entryDetails'), body, actions);
    document.getElementById('detailCloseBtn').onclick = closeModal;
    document.getElementById('detailEditBtn').onclick = () => openTransactionModal(tx, null);
    if (tx.type === 'expense') {
      document.getElementById('detailRefundBtn').onclick = () => openTransactionModal(null, 'refund', tx);
    }
    document.getElementById('detailDeleteBtn').onclick = () => {
      if (confirm('Delete this entry?')) {
        Store.deleteTransaction(tx.id);
        closeModal();
        showSnackbar('Entry removed.');
      }
    };
  }

  function openTransactionModal(existingTx, forcedMode, linkedExpense) {
    const state = Store.getState();
    if (!state.accounts.length) {
      openAccountModal(null);
      return;
    }

    const base = state.profile.baseCurrency || 'USD';
    const initType = existingTx ? existingTx.type : (forcedMode || 'expense');
    const initAcc = linkedExpense
      ? (state.accounts.find((a) => a.id === linkedExpense.accountId) || state.accounts[0])
      : (existingTx ? (state.accounts.find((a) => a.id === existingTx.accountId) || state.accounts[0]) : state.accounts[0]);

    const tx = existingTx || {
      date: new Date().toISOString().slice(0, 10),
      type: initType,
      accountId: initAcc.id,
      toAccountId: state.accounts[1] ? state.accounts[1].id : state.accounts[0].id,
      amount: linkedExpense ? linkedExpense.amount : '',
      toAmount: '',
      billAmount: linkedExpense ? (linkedExpense.billAmount || linkedExpense.amount) : '',
      billCurrency: linkedExpense ? (linkedExpense.billCurrency || linkedExpense.currency) : initAcc.currency,
      linkedTxId: linkedExpense ? linkedExpense.id : '',
      category: linkedExpense ? linkedExpense.category : (initType === 'transfer' ? 'FX Transfer' : (initType === 'refund' ? 'Merchant Refund' : 'Food & Dining')),
      merchant: linkedExpense ? linkedExpense.merchant : '',
      description: linkedExpense ? `Refund: ${linkedExpense.merchant || linkedExpense.category}` : '',
      reference: `REF-${Math.random().toString(36).slice(2, 7).toUpperCase()}`
    };

    const expensesList = state.transactions
      .filter((x) => x.type === 'expense')
      .slice()
      .sort((a, b) => b.date.localeCompare(a.date))
      .slice(0, 30);

    const initRate = tx.fxRateToBaseLocked || FX.getRate(initAcc.currency, base, state.fx.rates).toFixed(6);

    const body = `
      <form id="txModalForm" class="form-grid">
        <div class="field">
          <label for="txType">${esc(t('allTypes'))}</label>
          <select id="txType">
            <option value="expense" ${tx.type === 'expense' ? 'selected' : ''}>${esc(t('typeExpense'))}</option>
            <option value="income" ${tx.type === 'income' ? 'selected' : ''}>${esc(t('typeIncome'))}</option>
            <option value="refund" ${tx.type === 'refund' ? 'selected' : ''}>${esc(t('typeRefund'))}</option>
            <option value="transfer" ${tx.type === 'transfer' ? 'selected' : ''}>${esc(t('typeTransfer'))}</option>
            <option value="adjustment" ${tx.type === 'adjustment' ? 'selected' : ''}>${esc(t('typeAdjustment'))}</option>
          </select>
        </div>
        <div class="field">
          <label for="txDate">${esc(t('colDate'))}</label>
          <input type="date" id="txDate" value="${esc(tx.date)}" required/>
        </div>

        <div class="field full" id="txRefundLinkWrap" style="display:${tx.type === 'refund' ? 'flex' : 'none'};">
          <label for="txLinkedExpense">${esc(t('refundTargetLabel'))}</label>
          <select id="txLinkedExpense">
            <option value="">${esc(t('refundNoneOption'))}</option>
            ${expensesList.map((e) => `<option value="${esc(e.id)}" ${tx.linkedTxId === e.id ? 'selected' : ''}>${esc(e.date)} · ${esc(e.merchant || e.category)} (${FX.formatMoney(e.amount, e.currency, { codeSuffix: true })})</option>`).join('')}
          </select>
          <span class="field-hint">${esc(t('refundAmountHint'))}</span>
        </div>

        <div class="field">
          <label for="txAccount">${esc(t('colAccount'))}</label>
          <select id="txAccount">
            ${state.accounts.map((a) => `<option value="${esc(a.id)}" ${a.id === tx.accountId ? 'selected' : ''}>${esc(a.name)} (${esc(a.currency)})</option>`).join('')}
          </select>
        </div>
        <div class="field" id="txToAccountWrap" style="display:${tx.type === 'transfer' ? 'flex' : 'none'};">
          <label for="txToAccount">${esc(t('colAccount'))} (→)</label>
          <select id="txToAccount">
            ${state.accounts.map((a) => `<option value="${esc(a.id)}" ${a.id === tx.toAccountId ? 'selected' : ''}>${esc(a.name)} (${esc(a.currency)})</option>`).join('')}
          </select>
        </div>

        <!-- Bill Currency & Bill Amount (Different from Source Account supported!) -->
        <div class="field" id="txBillCurrencyWrap">
          <label for="txBillCurrency">${esc(t('billCurrencyLabel'))}</label>
          <select id="txBillCurrency">
            ${Object.keys(FX.CURRENCIES).map((c) => `<option value="${c}" ${c === (tx.billCurrency || initAcc.currency) ? 'selected' : ''}>${c} — ${esc(FX.getCurrencyMeta(c).name)}</option>`).join('')}
          </select>
        </div>
        <div class="field" id="txBillAmountWrap">
          <label for="txBillAmount">${esc(t('billAmountLabel'))}</label>
          <input type="number" step="0.01" id="txBillAmount" value="${esc(tx.billAmount !== undefined && tx.billAmount !== '' ? tx.billAmount : tx.amount)}" placeholder="0.00"/>
        </div>

        <div class="field">
          <label for="txAmount" id="txSettledLabel">${esc(t('accountSettlementLabel', { cur: initAcc.currency }))}</label>
          <input type="number" step="0.01" id="txAmount" value="${esc(tx.amount)}" placeholder="0.00" required/>
          <span class="field-hint">${esc(t('settlementHint'))}</span>
        </div>

        <div class="field" id="txToAmountWrap" style="display:${tx.type === 'transfer' ? 'flex' : 'none'};">
          <label for="txToAmount">→ (<span id="txToCurrencySpan"></span>)</label>
          <input type="number" step="0.01" id="txToAmount" value="${esc(tx.toAmount || '')}" placeholder="Auto"/>
        </div>

        <div class="field">
          <label for="txCategory">${esc(t('categoryLabel'))}</label>
          <select id="txCategory">
            ${Store.CATEGORIES.map((c) => `<option value="${esc(c.id)}" ${c.id === tx.category ? 'selected' : ''}>${esc(I18n.tGroup('categories', c.id))}</option>`).join('')}
          </select>
        </div>
        <div class="field">
          <label for="txLockedRate">${esc(t('lockedFx'))} (${esc(base)})</label>
          <input type="number" step="0.000001" min="0.000001" id="txLockedRate" value="${esc(initRate)}"/>
          <span class="field-hint" id="txBasePreview"></span>
        </div>

        <div class="field">
          <label for="txMerchant">${esc(t('merchantLabel'))}</label>
          <input id="txMerchant" value="${esc(tx.merchant || '')}"/>
        </div>
        <div class="field">
          <label for="txRef">${esc(t('referenceLabel'))}</label>
          <input id="txRef" value="${esc(tx.reference || '')}"/>
        </div>
        <div class="field full">
          <label for="txDesc">${esc(t('memoLabel'))}</label>
          <input id="txDesc" value="${esc(tx.description || '')}"/>
        </div>
      </form>
    `;

    const actions = `
      <button type="button" class="btn btn-text" id="modalCancelBtn">${esc(t('cancelBtn'))}</button>
      <button type="submit" form="txModalForm" class="btn btn-contained">${esc(existingTx ? t('updateEntryBtn') : t('saveEntryBtn'))}</button>
    `;

    openModal(existingTx ? t('editModalTitle') : t('recordModalTitle'), body, actions);

    const typeEl = document.getElementById('txType');
    const accEl = document.getElementById('txAccount');
    const toAccEl = document.getElementById('txToAccount');
    const billCurEl = document.getElementById('txBillCurrency');
    const billAmtEl = document.getElementById('txBillAmount');
    const amtEl = document.getElementById('txAmount');
    const toAmtEl = document.getElementById('txToAmount');
    const rateEl = document.getElementById('txLockedRate');
    const prevEl = document.getElementById('txBasePreview');
    const linkEl = document.getElementById('txLinkedExpense');

    function syncVisibilityAndRate(recomputeRate, resetBillToAcc) {
      const fromA = state.accounts.find((a) => a.id === accEl.value) || state.accounts[0];
      const toA = state.accounts.find((a) => a.id === toAccEl.value) || state.accounts[0];
      const isTransfer = typeEl.value === 'transfer';
      const isRefund = typeEl.value === 'refund';

      document.getElementById('txToAccountWrap').style.display = isTransfer ? 'flex' : 'none';
      document.getElementById('txToAmountWrap').style.display = isTransfer ? 'flex' : 'none';
      document.getElementById('txRefundLinkWrap').style.display = isRefund ? 'flex' : 'none';
      document.getElementById('txBillCurrencyWrap').style.display = isTransfer ? 'none' : 'flex';
      document.getElementById('txBillAmountWrap').style.display = isTransfer ? 'none' : 'flex';
      document.getElementById('txSettledLabel').textContent = t('accountSettlementLabel', { cur: fromA.currency });
      document.getElementById('txToCurrencySpan').textContent = toA.currency;

      if (resetBillToAcc) {
        billCurEl.value = fromA.currency;
      }
      if (recomputeRate) {
        rateEl.value = FX.getRate(fromA.currency, base, state.fx.rates).toFixed(6);
      }

      const amt = Number(amtEl.value) || 0;
      const locked = Number(rateEl.value) || 1;
      prevEl.textContent = `${t('baseEquivalent', { base })}: ${FX.formatMoney(amt * locked, base)}`;
    }

    function autoConvertBillToAccount() {
      if (typeEl.value === 'transfer') return;
      const fromA = state.accounts.find((a) => a.id === accEl.value) || state.accounts[0];
      const bAmt = Number(billAmtEl.value);
      if (!Number.isFinite(bAmt) || billAmtEl.value === '') return;
      const dec = FX.getCurrencyMeta(fromA.currency).decimals;
      amtEl.value = FX.convert(bAmt, billCurEl.value, fromA.currency, state.fx.rates).toFixed(dec);
      syncVisibilityAndRate(false, false);
    }

    typeEl.addEventListener('change', () => syncVisibilityAndRate(true, false));
    accEl.addEventListener('change', () => {
      syncVisibilityAndRate(true, true);
      autoConvertBillToAccount();
    });
    toAccEl.addEventListener('change', () => syncVisibilityAndRate(true, false));
    billCurEl.addEventListener('change', autoConvertBillToAccount);
    billAmtEl.addEventListener('input', autoConvertBillToAccount);

    amtEl.addEventListener('input', () => {
      const fromA = state.accounts.find((a) => a.id === accEl.value);
      const toA = state.accounts.find((a) => a.id === toAccEl.value);
      if (billCurEl.value === fromA.currency) {
        billAmtEl.value = amtEl.value;
      }
      if (typeEl.value === 'transfer' && fromA && toA && !existingTx) {
        toAmtEl.value = FX.convert(Number(amtEl.value) || 0, fromA.currency, toA.currency, state.fx.rates).toFixed(FX.getCurrencyMeta(toA.currency).decimals);
      }
      syncVisibilityAndRate(false, false);
    });

    if (linkEl) {
      linkEl.addEventListener('change', () => {
        const orig = state.transactions.find((x) => x.id === linkEl.value);
        if (!orig) return;
        accEl.value = orig.accountId;
        document.getElementById('txCategory').value = orig.category;
        document.getElementById('txMerchant').value = orig.merchant || '';
        document.getElementById('txDesc').value = `Refund: ${orig.merchant || orig.category}`;
        billCurEl.value = orig.billCurrency || orig.currency;
        billAmtEl.value = orig.billAmount || orig.amount;
        amtEl.value = orig.amount;
        syncVisibilityAndRate(true, false);
      });
    }

    rateEl.addEventListener('input', () => syncVisibilityAndRate(false, false));
    syncVisibilityAndRate(false, false);

    document.getElementById('modalCancelBtn').onclick = closeModal;
    document.getElementById('txModalForm').onsubmit = (e) => {
      e.preventDefault();
      const fromA = state.accounts.find((a) => a.id === accEl.value);
      const toA = state.accounts.find((a) => a.id === toAccEl.value);
      const isTransfer = typeEl.value === 'transfer';
      const amountVal = Number(amtEl.value);
      if (!Number.isFinite(amountVal) || (typeEl.value !== 'adjustment' && amountVal <= 0)) {
        showSnackbar('Please enter a valid positive amount.');
        return;
      }
      if (isTransfer && fromA.id === toA.id) {
        showSnackbar('Source and destination accounts must differ.');
        return;
      }

      const bAmt = Number(billAmtEl.value);
      Store.upsertTransaction({
        id: existingTx ? existingTx.id : undefined,
        date: document.getElementById('txDate').value,
        type: typeEl.value,
        accountId: fromA.id,
        toAccountId: isTransfer ? toA.id : '',
        amount: amountVal,
        toAmount: isTransfer ? (Number(toAmtEl.value) || amountVal) : 0,
        currency: fromA.currency,
        toCurrency: isTransfer ? toA.currency : '',
        billAmount: isTransfer ? amountVal : (Number.isFinite(bAmt) && bAmt > 0 ? bAmt : amountVal),
        billCurrency: isTransfer ? fromA.currency : billCurEl.value,
        linkedTxId: typeEl.value === 'refund' && linkEl ? linkEl.value : '',
        fxRateToBaseLocked: Number(rateEl.value) || FX.getRate(fromA.currency, base, state.fx.rates),
        lockedBaseCurrency: base,
        category: document.getElementById('txCategory').value,
        merchant: document.getElementById('txMerchant').value.trim(),
        description: document.getElementById('txDesc').value.trim(),
        reference: document.getElementById('txRef').value.trim()
      });

      closeModal();
      showSnackbar(existingTx ? 'Updated.' : 'Saved.');
    };
  }

  function openAccountModal(existing) {
    const acc = existing || {
      name: '',
      institution: '',
      country: 'HK',
      type: 'checking',
      currency: 'HKD',
      maskedNumber: '•••• 0000',
      openingBalance: 0,
      includeInNetWorth: true,
      color: '#1a73e8',
      logoDataUrl: '',
      notes: ''
    };
    let pendingLogo = acc.logoDataUrl || '';

    const body = `
      <form id="accModalForm" class="form-grid">
        <div class="field">
          <label for="accName">${esc(t('accName'))}</label>
          <input id="accName" value="${esc(acc.name)}" required/>
        </div>
        <div class="field">
          <label for="accInst">${esc(t('accInst'))}</label>
          <input id="accInst" value="${esc(acc.institution)}" required/>
        </div>
        <div class="field">
          <label for="accCountry">${esc(t('accCountry'))}</label>
          <select id="accCountry">
            ${Icons.COUNTRIES.map((c) => `<option value="${c.code}" ${c.code === acc.country ? 'selected' : ''}>${c.flag} ${esc(I18n.tGroup('countries', c.code))}</option>`).join('')}
          </select>
        </div>
        <div class="field">
          <label for="accCurrency">${esc(t('accCurrency'))}</label>
          <select id="accCurrency">
            ${Object.keys(FX.CURRENCIES).map((c) => `<option value="${c}" ${c === acc.currency ? 'selected' : ''}>${c} — ${esc(FX.getCurrencyMeta(c).name)}</option>`).join('')}
          </select>
        </div>
        <div class="field">
          <label for="accType">${esc(t('accType'))}</label>
          <select id="accType">
            ${Object.keys(Store.ACCOUNT_TYPES).map((k) => `<option value="${k}" ${k === acc.type ? 'selected' : ''}>${esc(I18n.tGroup('accountTypes', k))}</option>`).join('')}
          </select>
        </div>
        <div class="field">
          <label for="accMask">${esc(t('accMask'))}</label>
          <input id="accMask" value="${esc(acc.maskedNumber || '')}"/>
        </div>
        <div class="field">
          <label for="accOpenBal">${esc(t('accOpenBal'))}</label>
          <input type="number" step="0.01" id="accOpenBal" value="${Number(acc.openingBalance || 0)}"/>
          <span class="field-hint">${esc(t('accOpenHint'))}</span>
        </div>
        <div class="field">
          <label for="accColor">${esc(t('accColor'))}</label>
          <input type="color" id="accColor" value="${esc(acc.color || '#1a73e8')}" style="padding:2px;height:40px;"/>
        </div>

        <div class="field full">
          <label>${esc(t('accLogo'))}</label>
          <div style="display:flex;align-items:center;gap:12px;flex-wrap:wrap;">
            <span id="accLogoPreview">${Icons.renderBankLogo(Object.assign({}, acc, { logoDataUrl: pendingLogo }), false)}</span>
            <input type="file" id="accLogoInput" accept="image/*" hidden/>
            <button type="button" class="btn btn-outlined" id="accLogoUploadBtn">${Icons.icon('upload', 16)}<span>${esc(t('accLogo'))}</span></button>
            <button type="button" class="btn btn-text" id="accLogoClearBtn" style="display:${pendingLogo ? 'inline-flex' : 'none'};">${esc(t('accRemoveLogo'))}</button>
          </div>
          <span class="field-hint">${esc(t('accLogoHint'))}</span>
        </div>

        <div class="field full">
          <label style="display:flex;align-items:center;gap:8px;cursor:pointer;">
            <input type="checkbox" id="accInclude" ${acc.includeInNetWorth !== false ? 'checked' : ''} style="width:auto;min-height:auto;"/>
            <span>${esc(t('accIncludeNetWorth'))}</span>
          </label>
        </div>
      </form>
    `;

    const actions = `
      <button type="button" class="btn btn-text" id="modalCancelBtn">${esc(t('cancelBtn'))}</button>
      <button type="submit" form="accModalForm" class="btn btn-contained">${esc(existing ? t('updateEntryBtn') : t('createAccount'))}</button>
    `;

    openModal(existing ? t('editAccount') : t('createAccount'), body, actions);

    document.getElementById('accLogoUploadBtn').onclick = () => document.getElementById('accLogoInput').click();
    document.getElementById('accLogoInput').addEventListener('change', (e) => {
      readImageAsDataUrl(e.target.files[0], 96, (dataUrl) => {
        pendingLogo = dataUrl;
        document.getElementById('accLogoPreview').innerHTML = Icons.renderBankLogo({ institution: document.getElementById('accInst').value, logoDataUrl: pendingLogo }, false);
        document.getElementById('accLogoClearBtn').style.display = 'inline-flex';
      });
    });
    document.getElementById('accLogoClearBtn').onclick = () => {
      pendingLogo = '';
      document.getElementById('accLogoPreview').innerHTML = Icons.renderBankLogo({ institution: document.getElementById('accInst').value, color: document.getElementById('accColor').value }, false);
      document.getElementById('accLogoClearBtn').style.display = 'none';
    };

    if (!existing) {
      document.getElementById('accCountry').addEventListener('change', (e) => {
        const cm = Icons.getCountry(e.target.value);
        if (cm && FX.CURRENCIES[cm.defaultCurrency]) {
          document.getElementById('accCurrency').value = cm.defaultCurrency;
        }
      });
    }

    document.getElementById('modalCancelBtn').onclick = closeModal;
    document.getElementById('accModalForm').onsubmit = (e) => {
      e.preventDefault();
      Store.upsertAccount({
        id: existing ? existing.id : undefined,
        name: document.getElementById('accName').value.trim(),
        institution: document.getElementById('accInst').value.trim(),
        country: document.getElementById('accCountry').value,
        currency: document.getElementById('accCurrency').value,
        type: document.getElementById('accType').value,
        maskedNumber: document.getElementById('accMask').value.trim(),
        openingBalance: Number(document.getElementById('accOpenBal').value) || 0,
        color: document.getElementById('accColor').value,
        logoDataUrl: pendingLogo,
        includeInNetWorth: document.getElementById('accInclude').checked
      });
      closeModal();
      showSnackbar('Saved.');
    };
  }

  function openAssetModal(existing) {
    const state = Store.getState();
    const ast = existing || {
      name: '',
      assetClass: Store.ASSET_CLASSES[0],
      country: 'US',
      currency: state.profile.baseCurrency || 'USD',
      accountId: state.accounts[0] ? state.accounts[0].id : '',
      units: 1,
      costBasis: 0,
      currentValue: 0,
      valuationDate: new Date().toISOString().slice(0, 10)
    };

    const body = `
      <form id="astModalForm" class="form-grid">
        <div class="field full">
          <label for="astName">${esc(t('assetName'))}</label>
          <input id="astName" value="${esc(ast.name)}" required/>
        </div>
        <div class="field">
          <label for="astClass">${esc(t('assetClass'))}</label>
          <select id="astClass">
            ${Store.ASSET_CLASSES.map((c) => `<option value="${esc(c)}" ${c === ast.assetClass ? 'selected' : ''}>${esc(I18n.tGroup('assetClasses', c))}</option>`).join('')}
          </select>
        </div>
        <div class="field">
          <label for="astCountry">${esc(t('accCountry'))}</label>
          <select id="astCountry">
            ${Icons.COUNTRIES.map((c) => `<option value="${c.code}" ${c.code === ast.country ? 'selected' : ''}>${c.flag} ${esc(I18n.tGroup('countries', c.code))}</option>`).join('')}
          </select>
        </div>
        <div class="field">
          <label for="astCurrency">${esc(t('accCurrency'))}</label>
          <select id="astCurrency">
            ${Object.keys(FX.CURRENCIES).map((c) => `<option value="${c}" ${c === ast.currency ? 'selected' : ''}>${c}</option>`).join('')}
          </select>
        </div>
        <div class="field">
          <label for="astUnits">${esc(t('unitsLabel'))}</label>
          <input type="number" step="0.0001" id="astUnits" value="${Number(ast.units || 1)}"/>
        </div>
        <div class="field">
          <label for="astCost">${esc(t('costBasisLabel'))}</label>
          <input type="number" step="0.01" id="astCost" value="${Number(ast.costBasis || 0)}"/>
        </div>
        <div class="field">
          <label for="astVal">${esc(t('marketValueLabel'))}</label>
          <input type="number" step="0.01" id="astVal" value="${Number(ast.currentValue || 0)}" required/>
        </div>
        <div class="field">
          <label for="astAcc">${esc(t('custodianLabel'))}</label>
          <select id="astAcc">
            <option value="">—</option>
            ${state.accounts.map((a) => `<option value="${esc(a.id)}" ${a.id === ast.accountId ? 'selected' : ''}>${esc(a.name)}</option>`).join('')}
          </select>
        </div>
        <div class="field">
          <label for="astDate">${esc(t('valuationDateLabel'))}</label>
          <input type="date" id="astDate" value="${esc(ast.valuationDate || new Date().toISOString().slice(0, 10))}"/>
        </div>
      </form>
    `;

    const actions = `
      <button type="button" class="btn btn-text" id="modalCancelBtn">${esc(t('cancelBtn'))}</button>
      <button type="submit" form="astModalForm" class="btn btn-contained">${esc(t('saveEntryBtn'))}</button>
    `;

    openModal(t('addAsset'), body, actions);
    document.getElementById('modalCancelBtn').onclick = closeModal;
    document.getElementById('astModalForm').onsubmit = (e) => {
      e.preventDefault();
      Store.upsertAsset({
        id: existing ? existing.id : undefined,
        name: document.getElementById('astName').value.trim(),
        assetClass: document.getElementById('astClass').value,
        country: document.getElementById('astCountry').value,
        currency: document.getElementById('astCurrency').value,
        units: Number(document.getElementById('astUnits').value) || 1,
        costBasis: Number(document.getElementById('astCost').value) || 0,
        currentValue: Number(document.getElementById('astVal').value) || 0,
        accountId: document.getElementById('astAcc').value,
        valuationDate: document.getElementById('astDate').value
      });
      closeModal();
      showSnackbar('Saved.');
    };
  }

  function openCsvImportModal() {
    const state = Store.getState();
    if (!state.accounts.length) {
      showSnackbar('Add a bank account first.');
      return;
    }

    const body = `
      <div class="form-grid">
        <div class="field full">
          <label for="csvFileInput">CSV File</label>
          <input type="file" id="csvFileInput" accept=".csv,text/csv"/>
        </div>
        <div class="field">
          <label for="csvTargetAcc">${esc(t('colAccount'))}</label>
          <select id="csvTargetAcc">
            ${state.accounts.map((a) => `<option value="${esc(a.id)}">${esc(a.name)} (${esc(a.currency)})</option>`).join('')}
          </select>
        </div>
        <div class="field">
          <label for="csvDefaultCat">Category</label>
          <select id="csvDefaultCat">
            ${Store.CATEGORIES.filter((c) => c.kind !== 'transfer').map((c) => `<option value="${esc(c.id)}">${esc(I18n.tGroup('categories', c.id))}</option>`).join('')}
          </select>
        </div>
        <div class="full" id="csvMappingArea" style="display:none;"></div>
      </div>
    `;

    openModal(
      t('importBankCsv'),
      body,
      `<button class="btn btn-text" id="modalCancelBtn">${esc(t('cancelBtn'))}</button>
       <button class="btn btn-contained" id="csvConfirmBtn" disabled>${esc(t('saveEntryBtn'))}</button>`
    );

    let parsedRows = [];
    document.getElementById('modalCancelBtn').onclick = closeModal;
    document.getElementById('csvFileInput').addEventListener('change', (e) => {
      const file = e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        parsedRows = Export.parseCsvText(String(reader.result || ''));
        if (parsedRows.length < 2) return;
        const headers = parsedRows[0];
        const guess = (re, fallback) => {
          const idx = headers.findIndex((h) => re.test(h));
          return idx >= 0 ? idx : fallback;
        };
        const dIdx = guess(/date/i, 0);
        const descIdx = guess(/desc|merchant|memo/i, Math.min(1, headers.length - 1));
        const amtIdx = guess(/amount|amt|value/i, Math.min(2, headers.length - 1));
        const area = document.getElementById('csvMappingArea');
        area.style.display = 'block';
        area.innerHTML = `
          <div class="form-grid">
            <div class="field"><label>Date</label><select id="mapDate">${headers.map((h, i) => `<option value="${i}" ${i === dIdx ? 'selected' : ''}>${esc(h)}</option>`).join('')}</select></div>
            <div class="field"><label>Description</label><select id="mapDesc">${headers.map((h, i) => `<option value="${i}" ${i === descIdx ? 'selected' : ''}>${esc(h)}</option>`).join('')}</select></div>
            <div class="field"><label>Amount</label><select id="mapAmt">${headers.map((h, i) => `<option value="${i}" ${i === amtIdx ? 'selected' : ''}>${esc(h)}</option>`).join('')}</select></div>
          </div>
        `;
        document.getElementById('csvConfirmBtn').disabled = false;
      };
      reader.readAsText(file);
    });

    document.getElementById('csvConfirmBtn').onclick = () => {
      const acc = state.accounts.find((a) => a.id === document.getElementById('csvTargetAcc').value);
      const cat = document.getElementById('csvDefaultCat').value;
      const dI = Number(document.getElementById('mapDate').value);
      const mI = Number(document.getElementById('mapDesc').value);
      const aI = Number(document.getElementById('mapAmt').value);
      const base = state.profile.baseCurrency || 'USD';
      const lockedRate = FX.getRate(acc.currency, base, state.fx.rates);

      for (let r = 1; r < parsedRows.length; r++) {
        const cols = parsedRows[r];
        const rawDate = (cols[dI] || '').slice(0, 10);
        const rawAmt = Number(String(cols[aI] || '').replace(/[^0-9.-]/g, ''));
        if (!rawDate || !Number.isFinite(rawAmt) || rawAmt === 0) continue;
        Store.upsertTransaction({
          date: /^\d{4}-\d{2}-\d{2}$/.test(rawDate) ? rawDate : new Date().toISOString().slice(0, 10),
          type: rawAmt > 0 ? 'income' : 'expense',
          accountId: acc.id,
          toAccountId: '',
          amount: Math.abs(rawAmt),
          toAmount: 0,
          currency: acc.currency,
          toCurrency: '',
          billAmount: Math.abs(rawAmt),
          billCurrency: acc.currency,
          fxRateToBaseLocked: lockedRate,
          lockedBaseCurrency: base,
          category: rawAmt > 0 ? 'Salary & Income' : cat,
          merchant: cols[mI] || 'CSV Import',
          description: 'CSV Import',
          reference: `CSV-${r}`
        });
      }
      closeModal();
      showSnackbar('CSV imported.');
    };
  }

  /* ------------------------------------------------------------------------
     EVENT BINDINGS
     ------------------------------------------------------------------------ */
  function bindViewEvents(state) {
    const root = document.getElementById('appRoot');

    root.querySelectorAll('[data-action]').forEach((el) => {
      el.addEventListener('click', async () => {
        const action = el.dataset.action;
        const id = el.dataset.id;

        if (action === 'go-statement') navigate('statement');
        else if (action === 'go-wellbeing') navigate('wellbeing');
        else if (action === 'go-transactions') navigate('transactions');
        else if (action === 'go-accounts') navigate('accounts');
        else if (action === 'go-scenarios') navigate('scenarios');
        else if (action === 'open-tx-modal') openTransactionModal(null, 'expense');
        else if (action === 'open-refund-modal') openTransactionModal(null, 'refund');
        else if (action === 'open-transfer-modal') openTransactionModal(null, 'transfer');
        else if (action === 'open-tx-detail') openTransactionDetailModal(id);
        else if (action === 'open-account-modal') openAccountModal(null);
        else if (action === 'open-asset-modal') openAssetModal(null);
        else if (action === 'open-csv-import') openCsvImportModal();
        else if (action === 'edit-account') openAccountModal(state.accounts.find((a) => a.id === id));
        else if (action === 'delete-account') {
          if (confirm('Delete this bank account and its associated entries?')) {
            Store.deleteAccount(id);
            showSnackbar('Account deleted.');
          }
        } else if (action === 'view-acc-statement') {
          ui.statementOpts.scope = `ACC:${id}`;
          navigate('statement');
        } else if (action === 'edit-asset') {
          openAssetModal(state.assets.find((a) => a.id === id));
        } else if (action === 'delete-asset') {
          if (confirm('Remove this asset holding?')) {
            Store.deleteAsset(id);
            showSnackbar('Asset removed.');
          }
        } else if (action === 'print-statement') {
          global.print();
        } else if (action === 'export-stmt-excel') {
          Export.exportStatementWorkbook(state, ui.statementOpts);
          showSnackbar('Excel workbook (.xls) downloaded.');
        } else if (action === 'export-tx-csv') {
          Export.exportTransactionsCsv(state);
          showSnackbar('CSV downloaded.');
        } else if (action === 'export-json') {
          Export.exportJsonBackup(state);
          showSnackbar('JSON backup exported.');
        } else if (action === 'trigger-json-import') {
          document.getElementById('jsonImportInput').click();
        } else if (action === 'reset-demo') {
          if (confirm('Reload demo dataset?')) {
            Store.resetDemo();
            showSnackbar('Demo data reloaded.');
          }
        } else if (action === 'clear-all') {
          if (confirm('Clear all data to start clean?')) {
            Store.clearAll();
            showSnackbar('Ledger cleared.');
          }
        } else if (action === 'save-fx-table') {
          const nextRates = {};
          root.querySelectorAll('[data-fx-code]').forEach((inp) => {
            const v = Number(inp.value);
            if (v > 0) nextRates[inp.dataset.fxCode] = v;
          });
          Store.updateFxRates(nextRates, 'Manual Edit');
          showSnackbar('FX rates saved.');
        } else if (action === 'fetch-live-fx') {
          ui.fxBusy = true;
          render();
          try {
            const res = await FX.fetchLiveUsdRates();
            Store.updateFxRates(res.rates, res.source, res.updatedAt);
            showSnackbar('Live FX rates updated.');
          } catch (err) {
            showSnackbar('Could not fetch live FX rates.');
          } finally {
            ui.fxBusy = false;
            render();
          }
        } else if (action === 'trigger-sys-logo') {
          document.getElementById('sysLogoUpload').click();
        } else if (action === 'reset-sys-logo') {
          Store.updateSystem({ logoDataUrl: '' });
          showSnackbar('Logo reset.');
        } else if (action === 'pick-theme-color') {
          Store.updateSystem({ themeColor: el.dataset.color });
          showSnackbar('Theme updated.');
        } else if (action === 'add-scn-item') {
          const d = ensureScenarioDraft(state);
          d.items = d.items || [];
          d.items.push({ label: '', amount: 0 });
          render();
        } else if (action === 'del-scn-item') {
          const d = ensureScenarioDraft(state);
          d.items.splice(Number(el.dataset.idx), 1);
          render();
        } else if (action === 'save-scenario') {
          const d = ensureScenarioDraft(state);
          Store.upsertScenario(Object.assign({}, d, { id: d.id || undefined }));
          showSnackbar('Scenario saved.');
        } else if (action === 'load-scenario') {
          const found = (state.scenarios || []).find((s) => s.id === id);
          if (found) {
            ui.scenarioDraft = JSON.parse(JSON.stringify(found));
            render();
          }
        } else if (action === 'delete-scenario') {
          Store.deleteScenario(id);
          showSnackbar('Scenario removed.');
        }
      });
    });

    // Wellbeing Dropdown Month
    const wbMonth = document.getElementById('wellbeingMonthPicker');
    if (wbMonth) wbMonth.addEventListener('change', (e) => { ui.wellbeingMonth = e.target.value; render(); });

    // Transaction filters
    const txSearch = document.getElementById('txSearchInput');
    if (txSearch) {
      txSearch.addEventListener('input', (e) => {
        const pos = e.target.selectionStart;
        ui.txFilters.search = e.target.value;
        render();
        const nextInp = document.getElementById('txSearchInput');
        if (nextInp) {
          nextInp.focus();
          nextInp.setSelectionRange(pos, pos);
        }
      });
    }
    const txM = document.getElementById('txMonthFilter');
    if (txM) txM.addEventListener('change', (e) => { ui.txFilters.month = e.target.value; render(); });
    const txA = document.getElementById('txAccountFilter');
    if (txA) txA.addEventListener('change', (e) => { ui.txFilters.accountId = e.target.value; render(); });
    const txC = document.getElementById('txCountryFilter');
    if (txC) txC.addEventListener('change', (e) => { ui.txFilters.country = e.target.value; render(); });
    const txT = document.getElementById('txTypeFilter');
    if (txT) txT.addEventListener('change', (e) => { ui.txFilters.type = e.target.value; render(); });

    // Statement controls
    const sM = document.getElementById('stmtMonthInput');
    if (sM) sM.addEventListener('change', (e) => { ui.statementOpts.ym = e.target.value; render(); });
    const sS = document.getElementById('stmtScopeSelect');
    if (sS) sS.addEventListener('change', (e) => { ui.statementOpts.scope = e.target.value; render(); });
    const sB = document.getElementById('stmtBaseCurrency');
    if (sB) sB.addEventListener('change', (e) => { ui.statementOpts.baseCurrency = e.target.value; render(); });

    // Scenario Calculator Live Inputs
    const scnName = document.getElementById('scnName');
    if (scnName) {
      const bindScn = (elId, key, numeric, reRender) => {
        const node = document.getElementById(elId);
        if (!node) return;
        node.addEventListener(node.tagName === 'SELECT' ? 'change' : 'input', (e) => {
          const d = ensureScenarioDraft(state);
          d[key] = numeric ? Number(e.target.value) : e.target.value;
          if (reRender) render();
        });
      };
      bindScn('scnName', 'name', false, false);
      bindScn('scnCurrency', 'currency', false, true);
      bindScn('scnBaseCost', 'baseCost', true, true);
      bindScn('scnBuffer', 'bufferPct', true, true);
      bindScn('scnMonths', 'monthsAhead', true, true);
      bindScn('scnFunding', 'fundingAccountId', false, true);

      root.querySelectorAll('[data-scn-item-lbl]').forEach((inp) => {
        inp.addEventListener('input', (e) => {
          const d = ensureScenarioDraft(state);
          d.items[Number(inp.dataset.scnItemLbl)].label = e.target.value;
        });
      });
      root.querySelectorAll('[data-scn-item-amt]').forEach((inp) => {
        inp.addEventListener('change', (e) => {
          const d = ensureScenarioDraft(state);
          d.items[Number(inp.dataset.scnItemAmt)].amount = Number(e.target.value) || 0;
          render();
        });
      });
    }

    // Branding & System Form
const brandingForm = document.getElementById('brandingForm');
if (brandingForm) {
  brandingForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const appName = document.getElementById('sysAppName').value.trim() || 'Meridian Ledger';
    const appSubtitle = document.getElementById('sysAppSub').value.trim();
    const language = document.getElementById('sysLangPref').value;
    const holderName = document.getElementById('sysHolderName').value.trim() || 'Account Holder';
    const holderSubtitle = document.getElementById('sysHolderSub').value.trim();
    const statementFooterNote = document.getElementById('sysFooterNote').value.trim();

    Store.updateSystem({ appName, appSubtitle, language });
    Store.updateProfile({ holderName, holderSubtitle, statementFooterNote });
    showSnackbar('System settings saved.');
  });
}

    const sysLogoUp = document.getElementById('sysLogoUpload');
    if (sysLogoUp) {
      sysLogoUp.addEventListener('change', (e) => {
        readImageAsDataUrl(e.target.files[0], 128, (dataUrl) => {
          Store.updateSystem({ logoDataUrl: dataUrl });
          showSnackbar('Custom logo updated.');
        });
      });
    }

    const sysCol = document.getElementById('sysCustomColor');
    if (sysCol) {
      sysCol.addEventListener('change', (e) => {
        Store.updateSystem({ themeColor: e.target.value });
        showSnackbar('Theme color updated.');
      });
    }

    const jsonInp = document.getElementById('jsonImportInput');
    if (jsonInp) {
      jsonInp.addEventListener('change', (e) => {
        const file = e.target.files[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = () => {
          try {
            Store.importState(JSON.parse(String(reader.result || '{}')));
            showSnackbar('Backup restored.');
          } catch (err) {
            showSnackbar('Invalid JSON file.');
          }
        };
        reader.readAsText(file);
      });
    }
  }

  function init() {
    Store.subscribe(() => render());

    document.getElementById('globalLangSelect').addEventListener('change', (e) => {
      Store.updateSystem({ language: e.target.value });
      showSnackbar(e.target.value === 'zh-HK' ? '已切換至繁體中文（香港）' : 'Switched to English');
    });

    document.getElementById('globalBaseCurrency').addEventListener('change', (e) => {
      Store.setBaseCurrency(e.target.value);
      showSnackbar(`${e.target.value}`);
    });

    document.getElementById('quickStatementBtn').addEventListener('click', () => navigate('statement'));
    document.getElementById('fabAddTx').addEventListener('click', () => openTransactionModal(null, 'expense'));
    document.getElementById('modalCloseBtn').addEventListener('click', closeModal);
    document.getElementById('modalBackdrop').addEventListener('click', (e) => {
      if (e.target === e.currentTarget) closeModal();
    });

    document.getElementById('mobileMenuBtn').addEventListener('click', () => {
      document.getElementById('navDrawer').classList.add('open');
      document.getElementById('drawerBackdrop').classList.add('open');
    });
    document.getElementById('drawerBackdrop').addEventListener('click', () => {
      document.getElementById('navDrawer').classList.remove('open');
      document.getElementById('drawerBackdrop').classList.remove('open');
    });

    render();
  }

  document.addEventListener('DOMContentLoaded', init);
})(window);
