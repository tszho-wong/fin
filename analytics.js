/* ==========================================================================
   Meridian Ledger — Financial Analytics, Refund Math & Wellbeing Engine
   ========================================================================== */

(function (global) {
  'use strict';

  function getTxSignedDeltaForAccount(tx, accountId) {
    let delta = 0;
    const amt = Number(tx.amount) || 0;
    if (tx.accountId === accountId) {
      if (tx.type === 'income' || tx.type === 'refund' || tx.type === 'adjustment') {
        delta += amt;
      } else if (tx.type === 'expense' || tx.type === 'transfer') {
        delta -= amt;
      }
    }
    if (tx.type === 'transfer' && tx.toAccountId === accountId) {
      delta += Number(tx.toAmount) || amt;
    }
    return delta;
  }

  function getAccountBalance(account, transactions, options) {
    const opts = options || {};
    let bal = Number(account.openingBalance) || 0;
    for (let i = 0; i < transactions.length; i++) {
      const tx = transactions[i];
      if (opts.beforeDate && tx.date >= opts.beforeDate) continue;
      if (opts.throughDate && tx.date > opts.throughDate) continue;
      bal += getTxSignedDeltaForAccount(tx, account.id);
    }
    return bal;
  }

  function computeSnapshot(state, targetMonthYM) {
    const FX = global.LedgerM2.FX;
    const Store = global.LedgerM2.Store;
    const base = state.profile.baseCurrency || 'USD';
    const rates = state.fx.rates;
    const ym = targetMonthYM || Store.currentYearMonth();

    let positiveAccountsBase = 0;
    let liabilitiesBase = 0;
    let liquidCashBase = 0;

    const currencyExposure = {};
    const countryExposure = {};

    const accountSummaries = state.accounts.map((acc) => {
      const nativeBal = getAccountBalance(acc, state.transactions);
      const baseBal = FX.convert(nativeBal, acc.currency, base, rates);
      const typeMeta = Store.ACCOUNT_TYPES[acc.type] || { isLiquid: false, isLiability: false };

      if (acc.includeInNetWorth !== false) {
        if (baseBal >= 0) {
          positiveAccountsBase += baseBal;
          if (typeMeta.isLiquid) liquidCashBase += baseBal;
          currencyExposure[acc.currency] = (currencyExposure[acc.currency] || 0) + baseBal;
          countryExposure[acc.country || 'US'] = (countryExposure[acc.country || 'US'] || 0) + baseBal;
        } else {
          liabilitiesBase += Math.abs(baseBal);
        }
      }

      return {
        account: acc,
        nativeBalance: nativeBal,
        baseBalance: baseBal,
        fxRateToBase: FX.getRate(acc.currency, base, rates)
      };
    });

    let assetsBase = 0;
    let assetsCostBase = 0;
    const assetClassBreakdown = {};

    const assetSummaries = state.assets.map((ast) => {
      const curValBase = FX.convert(ast.currentValue, ast.currency, base, rates);
      const costBase = FX.convert(ast.costBasis, ast.currency, base, rates);
      assetsBase += curValBase;
      assetsCostBase += costBase;
      assetClassBreakdown[ast.assetClass] = (assetClassBreakdown[ast.assetClass] || 0) + curValBase;
      currencyExposure[ast.currency] = (currencyExposure[ast.currency] || 0) + curValBase;
      countryExposure[ast.country || 'US'] = (countryExposure[ast.country || 'US'] || 0) + curValBase;

      return {
        asset: ast,
        baseValue: curValBase,
        baseCostBasis: costBase,
        unrealizedGainBase: curValBase - costBase,
        unrealizedPct: costBase > 0 ? ((curValBase - costBase) / costBase) * 100 : 0
      };
    });

    const grossAssetsBase = positiveAccountsBase + assetsBase;
    const netWorthBase = grossAssetsBase - liabilitiesBase;

    const monthTxs = state.transactions.filter((tx) => (tx.date || '').startsWith(ym));
    let monthIncome = 0;
    let monthGrossExpense = 0;
    let monthRefunds = 0;
    let monthEssentialExpense = 0;
    const rawCatNet = {};

    monthTxs.forEach((tx) => {
      const valBase = FX.txAmountInCurrency(tx, base, rates);
      const catMeta = Store.CATEGORIES.find((c) => c.id === tx.category);
      if (tx.type === 'income') {
        monthIncome += valBase;
      } else if (tx.type === 'expense') {
        monthGrossExpense += valBase;
        rawCatNet[tx.category] = (rawCatNet[tx.category] || 0) + valBase;
        if (catMeta && catMeta.essential) monthEssentialExpense += valBase;
      } else if (tx.type === 'refund') {
        monthRefunds += valBase;
        rawCatNet[tx.category] = (rawCatNet[tx.category] || 0) - valBase;
        if (catMeta && catMeta.essential) monthEssentialExpense -= valBase;
      }
    });

    const monthExpense = Math.max(0, monthGrossExpense - monthRefunds);
    monthEssentialExpense = Math.max(0, monthEssentialExpense);

    const expenseByCategory = {};
    Object.keys(rawCatNet).forEach((k) => {
      if (rawCatNet[k] > 0.005) expenseByCategory[k] = rawCatNet[k];
    });

    const monthNetCashflow = monthIncome - monthExpense;
    const savingsRate = monthIncome > 0 ? (monthNetCashflow / monthIncome) * 100 : 0;

    // 6-month trend series ending at ym
    const [yNum, mNum] = ym.split('-').map(Number);
    const monthlySeries = [];
    for (let offset = -5; offset <= 0; offset++) {
      const mKey = Store.shiftMonth(yNum, mNum, offset);
      const txsInM = state.transactions.filter((tx) => (tx.date || '').startsWith(mKey));
      let inc = 0;
      let exp = 0;
      let ref = 0;
      txsInM.forEach((tx) => {
        const v = FX.txAmountInCurrency(tx, base, rates);
        if (tx.type === 'income') inc += v;
        else if (tx.type === 'expense') exp += v;
        else if (tx.type === 'refund') ref += v;
      });
      const netExp = Math.max(0, exp - ref);
      const endOfM = Store.dateInMonth(mKey, 31);
      let accNetAtEnd = 0;
      state.accounts.forEach((acc) => {
        if (acc.includeInNetWorth === false) return;
        const b = getAccountBalance(acc, state.transactions, { throughDate: endOfM });
        accNetAtEnd += FX.convert(b, acc.currency, base, rates);
      });
      monthlySeries.push({
        ym: mKey,
        label: formatMonthShort(mKey),
        income: inc,
        expense: netExp,
        net: inc - netExp,
        netWorthApprox: accNetAtEnd + assetsBase
      });
    }

    const activeExpMonths = monthlySeries.filter((m) => m.expense > 0);
    const avgMonthlyExpense = activeExpMonths.length
      ? activeExpMonths.reduce((s, m) => s + m.expense, 0) / activeExpMonths.length
      : monthExpense;

    const activeIncMonths = monthlySeries.filter((m) => m.income > 0);
    const avgMonthlyIncome = activeIncMonths.length
      ? activeIncMonths.reduce((s, m) => s + m.income, 0) / activeIncMonths.length
      : monthIncome;
    const avgMonthlySurplus = avgMonthlyIncome - avgMonthlyExpense;

    const burnBaseline = monthEssentialExpense > 0
      ? Math.max(monthEssentialExpense, avgMonthlyExpense * 0.65)
      : avgMonthlyExpense;
    const runwayMonths = burnBaseline > 0 ? liquidCashBase / burnBaseline : (liquidCashBase > 0 ? 12 : 0);

    const wellbeing = computeWellbeingScore({
      grossAssetsBase,
      liabilitiesBase,
      liquidCashBase,
      monthIncome,
      monthExpense,
      monthEssentialExpense,
      savingsRate,
      runwayMonths,
      currencyExposure
    });

    return {
      baseCurrency: base,
      ym,
      grossAssetsBase,
      positiveAccountsBase,
      assetsBase,
      assetsCostBase,
      liabilitiesBase,
      netWorthBase,
      liquidCashBase,
      monthIncome,
      monthExpense,
      monthGrossExpense,
      monthRefunds,
      monthEssentialExpense,
      monthNetCashflow,
      savingsRate,
      avgMonthlyExpense,
      avgMonthlySurplus,
      burnBaseline,
      runwayMonths,
      accountSummaries,
      assetSummaries,
      assetClassBreakdown,
      expenseByCategory,
      currencyExposure,
      countryExposure,
      monthlySeries,
      wellbeing
    };
  }

  function computeWellbeingScore(ctx) {
    const I18n = global.LedgerM2.I18n;
    const zh = I18n && I18n.getLang() === 'zh-HK';

    let savingsPts = 0;
    if (ctx.monthIncome <= 0 && ctx.monthExpense <= 0) savingsPts = 12;
    else if (ctx.savingsRate >= 30) savingsPts = 25;
    else if (ctx.savingsRate >= 20) savingsPts = 20 + ((ctx.savingsRate - 20) / 10) * 5;
    else if (ctx.savingsRate >= 10) savingsPts = 13 + ((ctx.savingsRate - 10) / 10) * 7;
    else if (ctx.savingsRate >= 0) savingsPts = 5 + (ctx.savingsRate / 10) * 8;
    else savingsPts = Math.max(0, 5 + ctx.savingsRate / 10);

    let runwayPts = 0;
    if (ctx.runwayMonths >= 6) runwayPts = 25;
    else if (ctx.runwayMonths >= 3) runwayPts = 16 + ((ctx.runwayMonths - 3) / 3) * 9;
    else if (ctx.runwayMonths >= 1) runwayPts = 7 + ((ctx.runwayMonths - 1) / 2) * 9;
    else runwayPts = Math.max(0, ctx.runwayMonths * 7);

    const debtRatio = ctx.grossAssetsBase > 0 ? (ctx.liabilitiesBase / ctx.grossAssetsBase) * 100 : (ctx.liabilitiesBase > 0 ? 100 : 0);
    let debtPts = 20;
    if (debtRatio <= 5) debtPts = 20;
    else if (debtRatio <= 20) debtPts = 16 + ((20 - debtRatio) / 15) * 4;
    else if (debtRatio <= 40) debtPts = 10 + ((40 - debtRatio) / 20) * 6;
    else if (debtRatio <= 70) debtPts = 4 + ((70 - debtRatio) / 30) * 6;
    else debtPts = 2;

    const curEntries = Object.entries(ctx.currencyExposure).filter(([, v]) => v > 0);
    const totalCur = curEntries.reduce((s, [, v]) => s + v, 0);
    const meaningfulCurs = curEntries.filter(([, v]) => totalCur > 0 && v / totalCur >= 0.05);
    const maxCurShare = totalCur > 0 ? Math.max(...curEntries.map(([, v]) => (v / totalCur) * 100), 0) : 100;
    let fxPts = 6;
    if (meaningfulCurs.length >= 3 && maxCurShare <= 75) fxPts = 15;
    else if (meaningfulCurs.length >= 3) fxPts = 13;
    else if (meaningfulCurs.length === 2) fxPts = 11;

    const essentialShare = ctx.monthExpense > 0 ? (ctx.monthEssentialExpense / ctx.monthExpense) * 100 : 60;
    const discretionaryShare = Math.max(0, 100 - essentialShare);
    let disciplinePts = 12;
    if (ctx.monthExpense === 0 && ctx.monthIncome === 0) disciplinePts = 10;
    else if (discretionaryShare <= 35) disciplinePts = 15;
    else if (discretionaryShare <= 50) disciplinePts = 12;
    else if (discretionaryShare <= 65) disciplinePts = 8;
    else disciplinePts = 5;

    const total = Math.round(savingsPts + runwayPts + debtPts + fxPts + disciplinePts);
    let bandKey = 'attention';
    let bandColor = '#c5221f';
    if (total >= 82) {
      bandKey = 'thriving';
      bandColor = '#137333';
    } else if (total >= 65) {
      bandKey = 'healthy';
      bandColor = '#1a73e8';
    } else if (total >= 48) {
      bandKey = 'moderate';
      bandColor = '#b06000';
    }
    const band = I18n ? I18n.tGroup('wellbeingBands', bandKey) : bandKey;

    const pillars = [
      {
        name: zh ? '每月儲蓄率' : 'Monthly Savings Rate',
        score: Math.round(savingsPts),
        max: 25,
        metric: `${ctx.savingsRate.toFixed(1)}%`,
        detail: zh
          ? (ctx.savingsRate >= 20 ? '高於 20% 的健康儲蓄目標。' : '建議將每月淨儲蓄比率提升至 20% 以上。')
          : (ctx.savingsRate >= 20 ? 'Exceeds the 20% target savings benchmark.' : 'Aim to widen monthly surplus above 20%.')
      },
      {
        name: zh ? '應急現金儲備' : 'Emergency Liquidity Runway',
        score: Math.round(runwayPts),
        max: 25,
        metric: zh ? `${ctx.runwayMonths.toFixed(1)} 個月` : `${ctx.runwayMonths.toFixed(1)} mo`,
        detail: zh
          ? (ctx.runwayMonths >= 6 ? '流動現金足以應付 6 個月以上開支。' : '建議儲備至少 6 個月基本生活費。')
          : (ctx.runwayMonths >= 6 ? 'Strong 6+ month liquid cash buffer.' : 'Target 6 months of liquid reserves.')
      },
      {
        name: zh ? '負債資產比率' : 'Debt-to-Asset Ratio',
        score: Math.round(debtPts),
        max: 20,
        metric: `${debtRatio.toFixed(1)}%`,
        detail: zh
          ? (debtRatio <= 10 ? '負債槓桿極低，財務結構穩健。' : '請持續留意信用卡及貸款餘額佔比。')
          : (debtRatio <= 10 ? 'Very low leverage across liabilities.' : 'Monitor credit & loan obligations vs gross assets.')
      },
      {
        name: zh ? '多幣別分散韌性' : 'Multi-Currency Resilience',
        score: Math.round(fxPts),
        max: 15,
        metric: zh ? `${meaningfulCurs.length} 種貨幣` : `${meaningfulCurs.length} currencies`,
        detail: zh
          ? (maxCurShare > 75 ? `最大單一貨幣佔總資產 ${maxCurShare.toFixed(0)}%。` : `資產均衡分佈於 ${meaningfulCurs.length} 種貨幣。`)
          : (maxCurShare > 75 ? `Top currency represents ${maxCurShare.toFixed(0)}% of wealth.` : `Well-balanced across ${meaningfulCurs.length} currencies.`)
      },
      {
        name: zh ? '消費紀律與結構' : 'Expenditure Discipline',
        score: Math.round(disciplinePts),
        max: 15,
        metric: zh ? `${discretionaryShare.toFixed(0)}% 非必要支出` : `${discretionaryShare.toFixed(0)}% discretionary`,
        detail: zh
          ? (discretionaryShare <= 40 ? '必要與彈性消費比例控制得宜。' : '本月非必要彈性開支高於 40%。')
          : (discretionaryShare <= 40 ? 'Controlled discretionary vs essential split.' : 'Discretionary spend exceeds 40% this month.')
      }
    ];

    const insights = [];
    if (ctx.savingsRate >= 25) {
      insights.push({
        level: 'good',
        title: zh ? '每月現金盈餘充裕' : 'Strong Surplus Generation',
        text: zh
          ? `本月保留了 ${ctx.savingsRate.toFixed(1)}% 收入作儲蓄及投資用途。`
          : `You retained ${ctx.savingsRate.toFixed(1)}% of monthly income before asset appreciation.`
      });
    } else if (ctx.monthIncome > 0 && ctx.savingsRate < 10) {
      insights.push({
        level: 'warn',
        title: zh ? '本月現金結餘空間較緊' : 'Tight Monthly Cash Margin',
        text: zh
          ? `目前儲蓄率為 ${ctx.savingsRate.toFixed(1)}%，建議檢視彈性開支類別。`
          : `Savings rate is ${ctx.savingsRate.toFixed(1)}%. Reviewing discretionary categories could boost reserves.`
      });
    }

    if (ctx.runwayMonths >= 6) {
      insights.push({
        level: 'good',
        title: zh ? '流動資金緩衝充足' : 'Healthy Cash Runway',
        text: zh
          ? `現有銀行流動現金可支撐約 ${ctx.runwayMonths.toFixed(1)} 個月開支。`
          : `Liquid bank balances cover ${ctx.runwayMonths.toFixed(1)} months of baseline expenses.`
      });
    } else {
      insights.push({
        level: 'warn',
        title: zh ? '建議增厚應急儲備' : 'Build Liquid Buffer',
        text: zh
          ? `目前流動現金約可支撐 ${ctx.runwayMonths.toFixed(1)} 個月，逐步累積至 6 個月會更穩妥。`
          : `Liquid cash covers ${ctx.runwayMonths.toFixed(1)} months. Building toward 6 months strengthens resilience.`
      });
    }

    if (meaningfulCurs.length >= 2) {
      insights.push({
        level: 'info',
        title: zh ? '跨地區多幣別配置' : 'Cross-Border FX Footprint',
        text: zh
          ? `您的資產分佈於 ${meaningfulCurs.length} 種主要貨幣（${meaningfulCurs.map(([c]) => c).join('、')}），最高單一幣別佔 ${maxCurShare.toFixed(1)}%。`
          : `Wealth spans ${meaningfulCurs.length} currencies (${meaningfulCurs.map(([c]) => c).join(', ')}). Largest exposure is ${maxCurShare.toFixed(1)}%.`
      });
    }

    return {
      total,
      band,
      bandColor,
      debtRatio,
      maxCurShare,
      meaningfulCurrencyCount: meaningfulCurs.length,
      pillars,
      insights
    };
  }

  function formatMonthShort(ym) {
    return global.LedgerM2.I18n ? global.LedgerM2.I18n.formatMonthLabel(ym, true) : ym;
  }

  function formatMonthLong(ym) {
    return global.LedgerM2.I18n ? global.LedgerM2.I18n.formatMonthLabel(ym, false) : ym;
  }

  global.LedgerM2 = global.LedgerM2 || {};
  global.LedgerM2.Analytics = {
    getTxSignedDeltaForAccount,
    getAccountBalance,
    computeSnapshot,
    formatMonthShort,
    formatMonthLong
  };
})(window);
