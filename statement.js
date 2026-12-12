/* ==========================================================================
   Meridian Ledger — Bank-Style Monthly Statement Generator (Bills, Refunds, i18n)
   ========================================================================== */

(function (global) {
  'use strict';

  function getMonthBounds(ym) {
    const [y, m] = ym.split('-').map(Number);
    const lastDay = new Date(Date.UTC(y, m, 0)).getUTCDate();
    const pad = (n) => String(n).padStart(2, '0');
    const I18n = global.LedgerM2.I18n;
    const zh = I18n && I18n.getLang() === 'zh-HK';
    return {
      ym,
      start: `${ym}-01`,
      end: `${ym}-${pad(lastDay)}`,
      displayStart: zh ? `${y}年${m}月1日` : `01 ${global.LedgerM2.Analytics.formatMonthShort(ym).replace("'", '20')}`,
      displayEnd: zh ? `${y}年${m}月${lastDay}日` : `${pad(lastDay)} ${global.LedgerM2.Analytics.formatMonthShort(ym).replace("'", '20')}`,
      monthLabel: global.LedgerM2.Analytics.formatMonthLong(ym)
    };
  }

  function buildStatementModel(state, options) {
    const FX = global.LedgerM2.FX;
    const Analytics = global.LedgerM2.Analytics;
    const I18n = global.LedgerM2.I18n;
    const zh = I18n && I18n.getLang() === 'zh-HK';
    const opts = options || {};
    const ym = opts.ym || global.LedgerM2.Store.currentYearMonth();
    const baseCurrency = opts.baseCurrency || state.profile.baseCurrency || 'USD';
    const scope = opts.scope || 'ALL';
    const rates = state.fx.rates;
    const bounds = getMonthBounds(ym);

    let scopedAccounts = state.accounts.slice();
    let scopeTitle = zh ? '全部戶口綜合月結單' : 'All Accounts Consolidated';
    let isSingleAccount = false;
    let singleAccount = null;

    if (scope.startsWith('ACC:')) {
      const accId = scope.slice(4);
      scopedAccounts = state.accounts.filter((a) => a.id === accId);
      if (scopedAccounts.length) {
        isSingleAccount = true;
        singleAccount = scopedAccounts[0];
        scopeTitle = `${singleAccount.institution} — ${singleAccount.name} (${singleAccount.maskedNumber || ''})`;
      }
    } else if (scope.startsWith('COUNTRY:')) {
      const cCode = scope.slice(8);
      scopedAccounts = state.accounts.filter((a) => a.country === cCode);
      const cMeta = global.LedgerM2.Icons.getCountry(cCode);
      scopeTitle = zh ? `${cMeta.flag} ${cMeta.name}戶口綜合` : `${cMeta.flag} ${cMeta.name} Accounts Consolidated`;
    }

    const scopedIds = new Set(scopedAccounts.map((a) => a.id));

    let totalOpenBase = 0;
    let totalCloseBase = 0;
    let totalCreditsBase = 0;
    let totalDebitsBase = 0;

    const accountRows = scopedAccounts.map((acc) => {
      const openNative = Analytics.getAccountBalance(acc, state.transactions, { beforeDate: bounds.start });
      const closeNative = Analytics.getAccountBalance(acc, state.transactions, { throughDate: bounds.end });
      let creditsNative = 0;
      let debitsNative = 0;

      state.transactions.forEach((tx) => {
        if (tx.date < bounds.start || tx.date > bounds.end) return;
        const delta = Analytics.getTxSignedDeltaForAccount(tx, acc.id);
        if (delta > 0) creditsNative += delta;
        else if (delta < 0) debitsNative += Math.abs(delta);
      });

      const rateToBase = FX.getRate(acc.currency, baseCurrency, rates);
      const openBase = openNative * rateToBase;
      const closeBase = closeNative * rateToBase;
      const creditsBase = creditsNative * rateToBase;
      const debitsBase = debitsNative * rateToBase;

      totalOpenBase += openBase;
      totalCloseBase += closeBase;
      totalCreditsBase += creditsBase;
      totalDebitsBase += debitsBase;

      return {
        account: acc,
        openNative,
        creditsNative,
        debitsNative,
        closeNative,
        rateToBase,
        openBase,
        creditsBase,
        debitsBase,
        closeBase
      };
    });

    const periodTxs = state.transactions
      .filter((tx) => {
        if (tx.date < bounds.start || tx.date > bounds.end) return false;
        return scopedIds.has(tx.accountId) || (tx.type === 'transfer' && scopedIds.has(tx.toAccountId));
      })
      .slice()
      .sort((a, b) => (a.date === b.date ? a.id.localeCompare(b.id) : a.date.localeCompare(b.date)));

    const ledgerCurrency = isSingleAccount ? singleAccount.currency : baseCurrency;
    let runningBalance = isSingleAccount
      ? (accountRows[0] ? accountRows[0].openNative : 0)
      : totalOpenBase;

    let ledgerCredits = 0;
    let ledgerDebits = 0;

    const ledgerRows = periodTxs.map((tx) => {
      const fromAcc = state.accounts.find((a) => a.id === tx.accountId);
      const toAcc = tx.toAccountId ? state.accounts.find((a) => a.id === tx.toAccountId) : null;

      let credit = 0;
      let debit = 0;
      let accountDisplay = fromAcc ? fromAcc.name : 'Account';
      let nativeDisplay = FX.formatMoney(tx.amount, tx.currency, { codeSuffix: true });
      if (tx.billCurrency && tx.billCurrency !== tx.currency && Number(tx.billAmount) > 0) {
        nativeDisplay = `${FX.formatMoney(tx.billAmount, tx.billCurrency, { codeSuffix: true })} → ${FX.formatMoney(tx.amount, tx.currency, { codeSuffix: true })}`;
      }
      let rateDisplay = tx.currency === ledgerCurrency
        ? '1.0000'
        : FX.getRate(tx.currency, ledgerCurrency, rates).toFixed(4);

      if (isSingleAccount) {
        const delta = Analytics.getTxSignedDeltaForAccount(tx, singleAccount.id);
        if (delta >= 0) credit = delta;
        else debit = Math.abs(delta);
        if (tx.type === 'transfer') {
          if (tx.toAccountId === singleAccount.id) {
            nativeDisplay = FX.formatMoney(tx.toAmount || tx.amount, singleAccount.currency, { codeSuffix: true });
            accountDisplay = `${zh ? '轉入自' : 'From'} ${fromAcc ? fromAcc.name : 'External'}`;
          } else {
            accountDisplay = `${zh ? '轉出至' : 'To'} ${toAcc ? toAcc.name : 'External'}`;
          }
        }
      } else {
        if (tx.type === 'income' || tx.type === 'refund' || tx.type === 'adjustment') {
          const val = FX.txAmountInCurrency(tx, baseCurrency, rates);
          if (val >= 0) credit = val;
          else debit = Math.abs(val);
          rateDisplay = tx.currency === baseCurrency ? '1.0000' : (val / (Number(tx.amount) || 1)).toFixed(4);
        } else if (tx.type === 'expense') {
          const val = FX.txAmountInCurrency(tx, baseCurrency, rates);
          debit = Math.abs(val);
          rateDisplay = tx.currency === baseCurrency ? '1.0000' : (val / (Number(tx.amount) || 1)).toFixed(4);
        } else if (tx.type === 'transfer') {
          const outInScope = scopedIds.has(tx.accountId);
          const inInScope = scopedIds.has(tx.toAccountId);
          const outBase = outInScope ? FX.txAmountInCurrency(tx, baseCurrency, rates) : 0;
          const inBase = inInScope ? FX.convert(tx.toAmount || tx.amount, tx.toCurrency || (toAcc && toAcc.currency) || tx.currency, baseCurrency, rates) : 0;
          accountDisplay = `${fromAcc ? fromAcc.name : 'Out'} → ${toAcc ? toAcc.name : 'In'}`;
          if (outInScope && inInScope) {
            const netDelta = inBase - outBase;
            if (netDelta >= 0) credit = netDelta;
            else debit = Math.abs(netDelta);
            nativeDisplay = `${FX.formatMoney(tx.amount, tx.currency)} → ${FX.formatMoney(tx.toAmount || tx.amount, tx.toCurrency || tx.currency)}`;
          } else if (inInScope) {
            credit = inBase;
          } else {
            debit = outBase;
          }
        }
      }

      ledgerCredits += credit;
      ledgerDebits += debit;
      runningBalance += credit - debit;

      return {
        tx,
        accountDisplay,
        nativeDisplay,
        rateDisplay,
        credit,
        debit,
        runningBalance
      };
    });

    const scopedAssets = state.assets.filter((ast) => {
      if (isSingleAccount) return ast.accountId === singleAccount.id;
      if (scope.startsWith('COUNTRY:')) return ast.country === scope.slice(8);
      return true;
    }).map((ast) => ({
      asset: ast,
      baseValue: FX.convert(ast.currentValue, ast.currency, baseCurrency, rates),
      baseCost: FX.convert(ast.costBasis, ast.currency, baseCurrency, rates)
    }));

    const totalAssetsBase = scopedAssets.reduce((s, a) => s + a.baseValue, 0);

    const usedCurrencies = new Set([baseCurrency]);
    scopedAccounts.forEach((a) => usedCurrencies.add(a.currency));
    scopedAssets.forEach((a) => usedCurrencies.add(a.asset.currency));
    periodTxs.forEach((t) => {
      usedCurrencies.add(t.currency);
      if (t.toCurrency) usedCurrencies.add(t.toCurrency);
      if (t.billCurrency) usedCurrencies.add(t.billCurrency);
    });

    const fxSnapshot = Array.from(usedCurrencies)
      .filter((c) => c !== baseCurrency)
      .map((c) => ({
        currency: c,
        rateToBase: FX.getRate(c, baseCurrency, rates)
      }));

    const snapshot = Analytics.computeSnapshot(state, ym);

    const openSummaryVal = isSingleAccount ? (accountRows[0] ? accountRows[0].openNative : 0) : totalOpenBase;
    const closeSummaryVal = isSingleAccount ? (accountRows[0] ? accountRows[0].closeNative : 0) : totalCloseBase;
    const creditsSummaryVal = isSingleAccount ? (accountRows[0] ? accountRows[0].creditsNative : 0) : totalCreditsBase;
    const debitsSummaryVal = isSingleAccount ? (accountRows[0] ? accountRows[0].debitsNative : 0) : totalDebitsBase;

    const statementRef = `ML-${ym.replace('-', '')}-${scope.replace(/[^A-Z0-9]/gi, '').slice(0, 8).toUpperCase()}`;

    return {
      bounds,
      ym,
      baseCurrency,
      ledgerCurrency,
      scope,
      scopeTitle,
      isSingleAccount,
      singleAccount,
      statementRef,
      generatedAt: new Date().toLocaleString(),
      openSummaryVal,
      creditsSummaryVal,
      debitsSummaryVal,
      netChangeVal: closeSummaryVal - openSummaryVal,
      closeSummaryVal,
      totalOpenBase,
      totalCreditsBase,
      totalDebitsBase,
      totalCloseBase,
      accountRows,
      ledgerRows,
      ledgerCredits,
      ledgerDebits,
      ledgerEndBalance: runningBalance,
      fxTranslationDiff: closeSummaryVal - runningBalance,
      scopedAssets,
      totalAssetsBase,
      fxSnapshot,
      snapshot
    };
  }

  function renderStatementHTML(state, options) {
    const FX = global.LedgerM2.FX;
    const Icons = global.LedgerM2.Icons;
    const I18n = global.LedgerM2.I18n;
    const zh = I18n && I18n.getLang() === 'zh-HK';
    const esc = Icons.escapeHtml;
    const m = buildStatementModel(state, options);

    const cur = m.ledgerCurrency;
    const netClass = m.netChangeVal >= 0 ? 'amount-pos' : 'amount-neg';
    const sys = state.system || { appName: 'Meridian Ledger', logoDataUrl: '' };

    const logoHtml = sys.logoDataUrl
      ? `<img src="${esc(sys.logoDataUrl)}" alt="${esc(sys.appName)}"/>`
      : Icons.icon('bank', 22);

    const accountSummaryRows = m.accountRows.map((r) => {
      const cMeta = Icons.getCountry(r.account.country);
      return `
        <tr>
          <td>
            <div style="display:flex;align-items:center;gap:8px;">
              ${Icons.renderBankLogo(r.account, true)}
              <div>
                <strong>${esc(r.account.name)}</strong><br/>
                <span style="color:#5f6368;font-size:10.5px;">${esc(r.account.institution)} · ${esc(r.account.maskedNumber || '')}</span>
              </div>
            </div>
          </td>
          <td>${cMeta.flag} ${esc(r.account.country)}</td>
          <td class="mono">${esc(r.account.currency)}</td>
          <td class="num">${FX.formatMoney(r.openNative, r.account.currency)}</td>
          <td class="num amount-pos">${FX.formatMoney(r.creditsNative, r.account.currency)}</td>
          <td class="num amount-neg">${FX.formatMoney(r.debitsNative, r.account.currency)}</td>
          <td class="num"><strong>${FX.formatMoney(r.closeNative, r.account.currency)}</strong></td>
          <td class="num">${r.rateToBase.toFixed(4)}</td>
          <td class="num"><strong>${FX.formatMoney(r.closeBase, m.baseCurrency)}</strong></td>
        </tr>
      `;
    }).join('');

    const ledgerHtml = m.ledgerRows.length
      ? m.ledgerRows.map((row) => {
          const tx = row.tx;
          const catLabel = I18n ? I18n.tGroup('categories', tx.category) : tx.category;
          const refundBadge = tx.type === 'refund'
            ? `<span style="display:inline-block;padding:1px 6px;border-radius:10px;background:#f3e5f5;color:#7b1fa2;font-size:9.5px;font-weight:600;margin-left:4px;">${zh ? '退款' : 'REFUND'}</span>`
            : '';
          return `
            <tr>
              <td class="mono" style="white-space:nowrap;">${esc(tx.date)}</td>
              <td>
                <strong>${esc(tx.merchant || catLabel)}</strong>${refundBadge}
                ${tx.description ? `<br/><span style="color:#5f6368;font-size:10.5px;">${esc(tx.description)}</span>` : ''}
              </td>
              <td>${esc(row.accountDisplay)}<br/><span style="color:#80868b;font-size:10px;">${esc(catLabel)} · <span class="mono" style="white-space:nowrap;">${esc(tx.reference || '')}</span></span></td>
              <td class="num">${esc(row.nativeDisplay)}</td>
              <td class="num">${esc(row.rateDisplay)}</td>
              <td class="num amount-neg">${row.debit > 0 ? FX.formatMoney(row.debit, cur) : '—'}</td>
              <td class="num amount-pos">${row.credit > 0 ? FX.formatMoney(row.credit, cur) : '—'}</td>
              <td class="num"><strong>${FX.formatMoney(row.runningBalance, cur)}</strong></td>
            </tr>
          `;
        }).join('')
      : `<tr><td colspan="8" style="text-align:center;padding:24px;color:#5f6368;">${zh ? `此範圍於 ${esc(m.bounds.monthLabel)} 暫無交易紀錄。` : `No transactions recorded for ${esc(m.bounds.monthLabel)} in this scope.`}</td></tr>`;

    const assetsSection = m.scopedAssets.length ? `
      <div class="stmt-section">
        <div class="stmt-section-title">
          <span>${zh ? '資產與投資持倉估值' : 'Assets & Investment Holdings Valuation'}</span>
          <span class="mono">${zh ? '總值' : 'Total'}: ${FX.formatMoney(m.totalAssetsBase, m.baseCurrency)}</span>
        </div>
        <table class="stmt-table">
          <thead>
            <tr>
              <th>${zh ? '資產／證券名稱' : 'Asset / Instrument'}</th>
              <th>${zh ? '類別' : 'Class'}</th>
              <th>${zh ? '地區' : 'Country'}</th>
              <th class="num">${zh ? '單位' : 'Units'}</th>
              <th class="num">${zh ? '原幣市值' : 'Native Value'}</th>
              <th class="num">${zh ? '成本' : 'Base Cost'} (${esc(m.baseCurrency)})</th>
              <th class="num">${zh ? '折算市值' : 'Base Value'} (${esc(m.baseCurrency)})</th>
            </tr>
          </thead>
          <tbody>
            ${m.scopedAssets.map((a) => `
              <tr>
                <td><strong>${esc(a.asset.name)}</strong></td>
                <td>${esc(I18n ? I18n.tGroup('assetClasses', a.asset.assetClass) : a.asset.assetClass)}</td>
                <td>${Icons.getCountry(a.asset.country).flag} ${esc(a.asset.country)}</td>
                <td class="num">${Number(a.asset.units || 1).toLocaleString()}</td>
                <td class="num">${FX.formatMoney(a.asset.currentValue, a.asset.currency, { codeSuffix: true })}</td>
                <td class="num">${FX.formatMoney(a.baseCost, m.baseCurrency)}</td>
                <td class="num"><strong>${FX.formatMoney(a.baseValue, m.baseCurrency)}</strong></td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    ` : '';

    const fxHtml = m.fxSnapshot.length ? `
      <div class="stmt-section">
        <div class="stmt-section-title">
          <span>${zh ? `外幣參考匯率（兌 ${esc(m.baseCurrency)}）` : `FX Valuation Reference Rates (vs ${esc(m.baseCurrency)})`}</span>
          <span style="font-weight:400;font-size:10px;color:#5f6368;">${zh ? '來源' : 'Source'}: ${esc(state.fx.source || 'Configured')}</span>
        </div>
        <div class="stmt-fx-grid">
          ${m.fxSnapshot.map((f) => `
            <div class="stmt-fx-chip">
              <span>1 ${esc(f.currency)}</span>
              <span>= ${f.rateToBase.toFixed(4)} ${esc(m.baseCurrency)}</span>
            </div>
          `).join('')}
        </div>
      </div>
    ` : '';

    return `
      <article class="statement-sheet" id="printableStatement">
        <header class="stmt-header">
          <div class="stmt-brand">
            <div class="stmt-logo">${logoHtml}</div>
            <div>
              <div class="stmt-institution">${esc(sys.appName || 'Meridian Ledger')}</div>
              <div class="stmt-doc-type">${zh ? '財務綜合月結單（Monthly Account Statement）' : 'Monthly Financial Account Statement'}</div>
            </div>
          </div>
          <div class="stmt-meta-right">
            <div>${zh ? '結單週期' : 'Statement Period'}: <strong>${esc(m.bounds.displayStart)} – ${esc(m.bounds.displayEnd)}</strong></div>
            <div>${zh ? '結單編號' : 'Statement ID'}: <strong class="mono">${esc(m.statementRef)}</strong></div>
            <div>${zh ? '結算基準幣別' : 'Reporting Currency'}: <strong class="mono">${esc(m.baseCurrency)}</strong></div>
            <div>${zh ? '列印日期' : 'Generated'}: <span>${esc(m.generatedAt)}</span></div>
          </div>
        </header>

        <section class="stmt-holder-grid">
          <div class="stmt-holder-block">
            <h4>${zh ? '帳戶持有人' : 'Account Holder'}</h4>
            <div class="stmt-holder-name">${esc(state.profile.holderName)}</div>
            <div class="stmt-holder-sub">${esc(state.profile.holderSubtitle || '')}</div>
          </div>
          <div class="stmt-period-block">
            <h4>${zh ? '結單範圍與幣別' : 'Statement Scope & Currency'}</h4>
            <div class="stmt-holder-name" style="font-size:13.5px;">${esc(m.scopeTitle)}</div>
            <div class="stmt-holder-sub">${zh ? '明細幣別' : 'Ledger Figures in'} <strong class="mono">${esc(cur)}</strong>${m.isSingleAccount && cur !== m.baseCurrency ? ` · ${zh ? '綜合折算' : 'Base'} <strong class="mono">${esc(m.baseCurrency)}</strong>` : ''}</div>
          </div>
        </section>

        <section class="stmt-summary-grid">
          <div class="stmt-sum-box">
            <div class="stmt-sum-label">${zh ? '承前結餘' : 'Opening Balance'}</div>
            <div class="stmt-sum-value">${FX.formatMoney(m.openSummaryVal, cur)}</div>
            <div class="stmt-sum-sub">${zh ? '截至' : 'As of'} ${esc(m.bounds.start)}</div>
          </div>
          <div class="stmt-sum-box">
            <div class="stmt-sum-label">${zh ? '存入及退款總額' : 'Total Credits'}</div>
            <div class="stmt-sum-value amount-pos">+${FX.formatMoney(m.creditsSummaryVal, cur)}</div>
            <div class="stmt-sum-sub">${zh ? '存款、收入及退款' : 'Deposits, income & refunds'}</div>
          </div>
          <div class="stmt-sum-box">
            <div class="stmt-sum-label">${zh ? '支出總額' : 'Total Debits'}</div>
            <div class="stmt-sum-value amount-neg">-${FX.formatMoney(m.debitsSummaryVal, cur)}</div>
            <div class="stmt-sum-sub">${zh ? '消費及轉出款項' : 'Payments & outflows'}</div>
          </div>
          <div class="stmt-sum-box">
            <div class="stmt-sum-label">${zh ? '本期淨變動' : 'Net Period Change'}</div>
            <div class="stmt-sum-value ${netClass}">${FX.formatMoney(m.netChangeVal, cur, { showPlus: true })}</div>
            <div class="stmt-sum-sub">${zh ? '存入減支出' : 'Credits minus debits'}</div>
          </div>
          <div class="stmt-sum-box highlight">
            <div class="stmt-sum-label">${zh ? '期末結餘' : 'Closing Balance'}</div>
            <div class="stmt-sum-value">${FX.formatMoney(m.closeSummaryVal, cur)}</div>
            <div class="stmt-sum-sub">${zh ? '截至' : 'As of'} ${esc(m.bounds.end)}</div>
          </div>
        </section>

        <section class="stmt-section">
          <div class="stmt-section-title">
            <span>${zh ? '戶口結餘摘要' : 'Account Summary'}</span>
            <span class="mono">${m.accountRows.length} ${zh ? '個戶口' : 'Account(s)'}</span>
          </div>
          <table class="stmt-table">
            <thead>
              <tr>
                <th>${zh ? '戶口／銀行機構' : 'Account / Institution'}</th>
                <th>${zh ? '地區' : 'Country'}</th>
                <th>${zh ? '幣別' : 'CCY'}</th>
                <th class="num">${zh ? '期初' : 'Opening'}</th>
                <th class="num">${zh ? '存入' : 'Credits'}</th>
                <th class="num">${zh ? '支出' : 'Debits'}</th>
                <th class="num">${zh ? '期末 (原幣)' : 'Closing (Native)'}</th>
                <th class="num">${zh ? '匯率' : 'FX Rate'}</th>
                <th class="num">${zh ? '期末' : 'Closing'} (${esc(m.baseCurrency)})</th>
              </tr>
            </thead>
            <tbody>
              ${accountSummaryRows || `<tr><td colspan="9" style="text-align:center;color:#5f6368;">—</td></tr>`}
            </tbody>
            <tfoot>
              <tr>
                <td colspan="8">${zh ? `戶口綜合結餘總計 (${esc(m.baseCurrency)})` : `Total Consolidated Account Balances (${esc(m.baseCurrency)})`}</td>
                <td class="num">${FX.formatMoney(m.totalCloseBase, m.baseCurrency)}</td>
              </tr>
            </tfoot>
          </table>
        </section>

        <section class="stmt-section allow-break">
          <div class="stmt-section-title">
            <span>${zh ? `交易帳目明細 (${esc(m.bounds.monthLabel)})` : `Itemized Transaction Activity (${esc(m.bounds.monthLabel)})`}</span>
            <span class="mono">${m.ledgerRows.length} ${zh ? '筆紀錄' : 'Entry(s)'}</span>
          </div>
          <table class="stmt-table">
            <thead>
              <tr>
                <th>${zh ? '日期' : 'Date'}</th>
                <th>${zh ? '商戶／說明' : 'Description / Merchant'}</th>
                <th>${zh ? '戶口／分類' : 'Account / Category'}</th>
                <th class="num">${zh ? '帳單／原幣' : 'Native / Bill'}</th>
                <th class="num">${zh ? '匯率' : 'FX'}</th>
                <th class="num">${zh ? '支出' : 'Debit'} (${esc(cur)})</th>
                <th class="num">${zh ? '存入' : 'Credit'} (${esc(cur)})</th>
                <th class="num">${zh ? '結餘' : 'Balance'} (${esc(cur)})</th>
              </tr>
            </thead>
            <tbody>
              <tr style="background:#f8f9fa;font-style:italic;">
                <td class="mono">${esc(m.bounds.start)}</td>
                <td colspan="6"><strong>${zh ? '承前結餘 (Balance Brought Forward)' : 'Balance Brought Forward'}</strong></td>
                <td class="num"><strong>${FX.formatMoney(m.openSummaryVal, cur)}</strong></td>
              </tr>
              ${ledgerHtml}
            </tbody>
            <tfoot>
              ${Math.abs(m.fxTranslationDiff) >= 0.01 ? `
              <tr>
                <td colspan="7" style="font-weight:500;color:#5f6368;">${zh ? '匯率估值換算差異（鎖定匯率 vs 即期匯率）' : 'FX Valuation Translation Adjustment (Locked vs Spot Rates)'}</td>
                <td class="num">${FX.formatMoney(m.fxTranslationDiff, cur, { showPlus: true })}</td>
              </tr>` : ''}
              <tr>
                <td colspan="5">${zh ? `本期交易合計 (${esc(cur)})` : `Period Activity Totals (${esc(cur)})`}</td>
                <td class="num amount-neg">${FX.formatMoney(m.ledgerDebits, cur)}</td>
                <td class="num amount-pos">${FX.formatMoney(m.ledgerCredits, cur)}</td>
                <td class="num">${FX.formatMoney(m.closeSummaryVal, cur)}</td>
              </tr>
            </tfoot>
          </table>
        </section>

        ${assetsSection}

        <section class="stmt-section">
          <div class="stmt-section-title">
            <span>${zh ? '本月財務健康度摘要' : 'Monthly Financial Wellbeing Summary'}</span>
            <span class="mono">${zh ? '評分' : 'Score'}: ${m.snapshot.wellbeing.total} / 100 (${esc(m.snapshot.wellbeing.band)})</span>
          </div>
          <div class="stmt-wellbeing-strip">
            <div>
              <div class="stmt-sum-label">${zh ? '總資產淨值' : 'Consolidated Net Worth'}</div>
              <div class="stmt-sum-value" style="font-size:14px;">${FX.formatMoney(m.snapshot.netWorthBase, m.baseCurrency)}</div>
            </div>
            <div>
              <div class="stmt-sum-label">${zh ? '本月儲蓄率' : 'Monthly Savings Rate'}</div>
              <div class="stmt-sum-value" style="font-size:14px;">${m.snapshot.savingsRate.toFixed(1)}%</div>
            </div>
            <div>
              <div class="stmt-sum-label">${zh ? '流動現金儲備' : 'Liquid Cash Runway'}</div>
              <div class="stmt-sum-value" style="font-size:14px;">${m.snapshot.runwayMonths.toFixed(1)} ${zh ? '個月' : 'Months'}</div>
            </div>
            <div>
              <div class="stmt-sum-label">${zh ? '負債資產比率' : 'Debt-to-Asset Ratio'}</div>
              <div class="stmt-sum-value" style="font-size:14px;">${m.snapshot.wellbeing.debtRatio.toFixed(1)}%</div>
            </div>
          </div>
        </section>

        ${fxHtml}

        <footer class="stmt-footer">
          <div>${esc(state.profile.statementFooterNote || '')}</div>
          <div class="mono" style="white-space:nowrap;">REF: ${esc(m.statementRef)}</div>
        </footer>
      </article>
    `;
  }

  global.LedgerM2 = global.LedgerM2 || {};
  global.LedgerM2.Statement = {
    getMonthBounds,
    buildStatementModel,
    renderStatementHTML
  };
})(window);
